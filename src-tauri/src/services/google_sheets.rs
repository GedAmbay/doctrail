//! Dedicated Google Sheets PR Control Integration Service.
//!
//! - Uses Google OAuth 2.0 (loopback + PKCE) with private read-only scopes.
//! - Stores OAuth client config and access/refresh tokens securely in Windows Credential Manager (`keyring`).
//! - Permanently identifies spreadsheets by immutable Google Spreadsheet IDs (never display names).
//! - Synchronizes controlled PRs into SQLite with duplicate detection and a non-destructive
//!   change-review workflow (`sync_change_reviews`) so local tracking history is never overwritten.

use std::io::{BufRead, BufReader, Write};
use std::net::TcpListener;
use std::time::Duration;

use base64::engine::general_purpose::URL_SAFE_NO_PAD;
use base64::Engine;
use chrono::{DateTime, Utc};
use keyring::Entry;
use reqwest::blocking::Client;
use rusqlite::{params, Connection};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use uuid::Uuid;

use crate::db::documents_repo::find_document_by_pr_or_barcode;
use crate::db::repositories::append_audit_log;
use crate::db::DbError;
use crate::models::{GoogleSheetsMapping, GoogleSheetsSource, SyncLog};
use crate::validation::parse_pr_number;

const KEYRING_SERVICE: &str = "DocTrail.GoogleSheets";
const KEYRING_CLIENT_KEY: &str = "oauth_client_config";
const KEYRING_TOKENS_KEY: &str = "oauth_tokens";

const GOOGLE_SCOPES: &str = "https://www.googleapis.com/auth/spreadsheets.readonly https://www.googleapis.com/auth/drive.metadata.readonly https://www.googleapis.com/auth/userinfo.email";

#[derive(Debug, Clone, Serialize, Deserialize)]
struct StoredOAuthClient {
    client_id: String,
    client_secret: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
struct StoredOAuthTokens {
    access_token: String,
    refresh_token: Option<String>,
    expires_at: String,
    email: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct GoogleAuthStatus {
    pub has_client_config: bool,
    pub connected: bool,
    pub email: Option<String>,
    pub expires_at: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DriveSpreadsheetItem {
    pub spreadsheet_id: String,
    pub name: String,
    pub modified_time: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SpreadsheetTabsInfo {
    pub spreadsheet_id: String,
    pub title: String,
    pub tabs: Vec<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct GoogleSheetSourceSummary {
    pub source: GoogleSheetsSource,
    pub imported_count: i64,
    pub active_mapping: Option<GoogleSheetsMapping>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RegisterSheetSourceInput {
    pub spreadsheet_id_or_url: String,
    pub display_name: String,
    pub control_year: i32,
    pub status: Option<String>,
    pub default_tab_name: Option<String>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SaveSheetMappingInput {
    pub source_id: String,
    pub tab_name: String,
    pub header_row: i32,
    pub data_start_row: i32,
    pub pr_number_col: String,
    pub requesting_office_col: Option<String>,
    pub particulars_col: Option<String>,
    pub amount_col: Option<String>,
    pub date_col: Option<String>,
    pub status_col: Option<String>,
    pub remarks_col: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SyncChangeReviewItem {
    pub id: String,
    pub document_id: String,
    pub source_id: Option<String>,
    pub sync_log_id: Option<String>,
    pub pr_number: String,
    pub source_row_reference: Option<String>,
    pub incoming_requesting_office: String,
    pub incoming_particulars: String,
    pub incoming_amount: Option<f64>,
    pub current_requesting_office: String,
    pub current_particulars: String,
    pub current_amount: Option<f64>,
    pub status: String,
    pub reviewed_by: Option<String>,
    pub reviewed_at: Option<String>,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SyncExecutionResult {
    pub sync_log: SyncLog,
    pub offline: bool,
    pub message: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AutoSyncSummary {
    pub synced_sources: usize,
    pub total_imported: i32,
    pub total_changes_flagged: i32,
    pub offline: bool,
    pub skipped_unauthenticated: bool,
    pub synced_at: String,
}

/// Extracts an immutable Google Spreadsheet ID from either a full Google Sheets URL
/// (`https://docs.google.com/spreadsheets/d/<ID>/edit...`) or a raw ID string.
pub fn extract_spreadsheet_id(input: &str) -> Result<String, String> {
    let trimmed = input.trim();
    if trimmed.is_empty() {
        return Err("Google Spreadsheet ID or URL is required.".to_string());
    }

    if let Some(pos) = trimmed.find("/spreadsheets/d/") {
        let rest = &trimmed[pos + "/spreadsheets/d/".len()..];
        let id = rest
            .split(['/', '?', '#'])
            .next()
            .unwrap_or("")
            .trim();
        if id.len() < 10 {
            return Err("Could not extract a valid Google Spreadsheet ID from URL.".to_string());
        }
        return Ok(id.to_string());
    }

    if trimmed.contains(' ') || trimmed.len() < 10 {
        return Err(
            "Invalid Google Spreadsheet ID. Paste the Spreadsheet ID or full Google Sheets URL."
                .to_string(),
        );
    }

    Ok(trimmed.to_string())
}

/// Converts a spreadsheet column letter (e.g. `A`, `B`, `AA`) to a 0-based column index.
pub fn column_letter_to_index(col: &str) -> Result<usize, String> {
    let cleaned = col.trim().to_uppercase();
    if cleaned.is_empty() || !cleaned.chars().all(|c| c.is_ascii_alphabetic()) {
        return Err(format!(
            "Invalid column letter '{col}'. Use spreadsheet letters like A, B, C, or AA."
        ));
    }

    let mut idx: usize = 0;
    for ch in cleaned.chars() {
        idx = idx * 26 + ((ch as usize) - ('A' as usize) + 1);
    }
    Ok(idx - 1)
}

fn keyring_entry(key: &str) -> Result<Entry, String> {
    Entry::new(KEYRING_SERVICE, key)
        .map_err(|e| format!("Windows Credential Manager error: {e}"))
}

fn load_oauth_client() -> Result<Option<StoredOAuthClient>, String> {
    let entry = keyring_entry(KEYRING_CLIENT_KEY)?;
    match entry.get_password() {
        Ok(raw) => serde_json::from_str(&raw)
            .map(Some)
            .map_err(|e| format!("Failed to parse stored OAuth client config: {e}")),
        Err(keyring::Error::NoEntry) => Ok(None),
        Err(e) => Err(format!("Failed to read OAuth client config: {e}")),
    }
}

fn load_oauth_tokens() -> Result<Option<StoredOAuthTokens>, String> {
    let entry = keyring_entry(KEYRING_TOKENS_KEY)?;
    match entry.get_password() {
        Ok(raw) => serde_json::from_str(&raw)
            .map(Some)
            .map_err(|e| format!("Failed to parse stored OAuth tokens: {e}")),
        Err(keyring::Error::NoEntry) => Ok(None),
        Err(e) => Err(format!("Failed to read OAuth tokens: {e}")),
    }
}

fn save_oauth_tokens(tokens: &StoredOAuthTokens) -> Result<(), String> {
    let entry = keyring_entry(KEYRING_TOKENS_KEY)?;
    let raw = serde_json::to_string(tokens).map_err(|e| e.to_string())?;
    entry
        .set_password(&raw)
        .map_err(|e| format!("Failed to save tokens in Windows Credential Manager: {e}"))
}

pub fn save_google_oauth_client(client_id: &str, client_secret: &str) -> Result<GoogleAuthStatus, String> {
    let cid = client_id.trim().to_string();
    let csec = client_secret.trim().to_string();
    if cid.is_empty() || csec.is_empty() {
        return Err("Both Google OAuth Client ID and Client Secret are required.".to_string());
    }

    let entry = keyring_entry(KEYRING_CLIENT_KEY)?;
    let raw = serde_json::to_string(&StoredOAuthClient {
        client_id: cid,
        client_secret: csec,
    })
    .map_err(|e| e.to_string())?;
    entry
        .set_password(&raw)
        .map_err(|e| format!("Failed to save OAuth client in Windows Credential Manager: {e}"))?;

    get_google_auth_status()
}

pub fn get_google_auth_status() -> Result<GoogleAuthStatus, String> {
    let client = load_oauth_client()?;
    let tokens = load_oauth_tokens()?;

    Ok(GoogleAuthStatus {
        has_client_config: client.is_some(),
        connected: tokens.is_some(),
        email: tokens.as_ref().and_then(|t| t.email.clone()),
        expires_at: tokens.as_ref().map(|t| t.expires_at.clone()),
    })
}

pub fn disconnect_google_account() -> Result<GoogleAuthStatus, String> {
    let entry = keyring_entry(KEYRING_TOKENS_KEY)?;
    match entry.delete_credential() {
        Ok(()) | Err(keyring::Error::NoEntry) => {}
        Err(e) => return Err(format!("Failed to clear Windows Credential Manager tokens: {e}")),
    }
    get_google_auth_status()
}

fn http_client() -> Result<Client, String> {
    Client::builder()
        .timeout(Duration::from_secs(20))
        .build()
        .map_err(|e| format!("HTTP client error: {e}"))
}

/// Runs a native desktop Google OAuth 2.0 loopback flow (127.0.0.1 ephemeral port + PKCE)
/// and stores tokens securely in Windows Credential Manager.
pub fn connect_google_account() -> Result<GoogleAuthStatus, String> {
    let client_cfg = load_oauth_client()?.ok_or_else(|| {
        "Configure your Google OAuth Desktop Client ID and Client Secret first.".to_string()
    })?;

    let listener = TcpListener::bind("127.0.0.1:0")
        .map_err(|e| format!("Failed to start local OAuth callback listener: {e}"))?;
    let port = listener
        .local_addr()
        .map_err(|e| e.to_string())?
        .port();
    let redirect_uri = format!("http://127.0.0.1:{port}/oauth2callback");

    // PKCE code_verifier & S256 challenge
    let verifier = format!(
        "{}{}",
        Uuid::new_v4().simple(),
        Uuid::new_v4().simple()
    );
    let mut hasher = Sha256::new();
    hasher.update(verifier.as_bytes());
    let challenge = URL_SAFE_NO_PAD.encode(hasher.finalize());
    let state = Uuid::new_v4().simple().to_string();

    let auth_url = format!(
        "https://accounts.google.com/o/oauth2/v2/auth?client_id={}&redirect_uri={}&response_type=code&scope={}&access_type=offline&prompt=consent&code_challenge={}&code_challenge_method=S256&state={}",
        urlencoding::encode(&client_cfg.client_id),
        urlencoding::encode(&redirect_uri),
        urlencoding::encode(GOOGLE_SCOPES),
        urlencoding::encode(&challenge),
        urlencoding::encode(&state),
    );

    open_system_browser(&auth_url)?;

    listener
        .set_nonblocking(false)
        .map_err(|e| e.to_string())?;
    let (mut stream, _) = listener
        .accept()
        .map_err(|e| format!("OAuth callback wait failed: {e}"))?;

    let mut reader = BufReader::new(&stream);
    let mut request_line = String::new();
    reader
        .read_line(&mut request_line)
        .map_err(|e| format!("Failed to read OAuth callback request: {e}"))?;

    let query_part = request_line
        .split_whitespace()
        .nth(1)
        .and_then(|path| path.split('?').nth(1))
        .unwrap_or("");

    let mut code = None;
    let mut returned_state = None;
    let mut oauth_error = None;
    for pair in query_part.split('&') {
        let mut kv = pair.splitn(2, '=');
        let k = kv.next().unwrap_or("");
        let v = urlencoding::decode(kv.next().unwrap_or(""))
            .unwrap_or_default()
            .to_string();
        match k {
            "code" => code = Some(v),
            "state" => returned_state = Some(v),
            "error" => oauth_error = Some(v),
            _ => {}
        }
    }

    let html = if oauth_error.is_some() || code.is_none() {
        "<html><body style='font-family:Segoe UI,sans-serif;padding:32px'><h2>Google Sign-In Cancelled</h2><p>You may close this tab and return to DocTrail.</p></body></html>"
    } else {
        "<html><body style='font-family:Segoe UI,sans-serif;padding:32px'><h2>Google Account Connected to DocTrail</h2><p>Authentication succeeded. You may close this browser tab and return to DocTrail.</p></body></html>"
    };

    let response = format!(
        "HTTP/1.1 200 OK\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{}",
        html.len(),
        html
    );
    let _ = stream.write_all(response.as_bytes());
    let _ = stream.flush();

    if let Some(err) = oauth_error {
        return Err(format!("Google OAuth returned error: {err}"));
    }
    if returned_state.as_deref() != Some(state.as_str()) {
        return Err("OAuth state verification failed.".to_string());
    }
    let auth_code = code.ok_or_else(|| "No authorization code received from Google.".to_string())?;

    // Exchange authorization code for tokens
    #[derive(Deserialize)]
    struct TokenResponse {
        access_token: String,
        refresh_token: Option<String>,
        expires_in: Option<i64>,
    }

    let client = http_client()?;
    let token_res = client
        .post("https://oauth2.googleapis.com/token")
        .form(&[
            ("code", auth_code.as_str()),
            ("client_id", client_cfg.client_id.as_str()),
            ("client_secret", client_cfg.client_secret.as_str()),
            ("redirect_uri", redirect_uri.as_str()),
            ("grant_type", "authorization_code"),
            ("code_verifier", verifier.as_str()),
        ])
        .send()
        .map_err(|e| format!("Network error exchanging Google OAuth code: {e}"))?;

    if !token_res.status().is_success() {
        let body = token_res.text().unwrap_or_default();
        return Err(format!("Google token exchange failed: {body}"));
    }

    let parsed: TokenResponse = token_res
        .json()
        .map_err(|e| format!("Invalid token response from Google: {e}"))?;

    let expires_at = (Utc::now() + chrono::Duration::seconds(parsed.expires_in.unwrap_or(3600) - 60))
        .to_rfc3339();

    // Fetch Google account email
    #[derive(Deserialize)]
    struct UserInfo {
        email: Option<String>,
    }
    let email = client
        .get("https://www.googleapis.com/oauth2/v2/userinfo")
        .bearer_auth(&parsed.access_token)
        .send()
        .ok()
        .and_then(|r| r.json::<UserInfo>().ok())
        .and_then(|u| u.email);

    save_oauth_tokens(&StoredOAuthTokens {
        access_token: parsed.access_token,
        refresh_token: parsed.refresh_token,
        expires_at,
        email,
    })?;

    get_google_auth_status()
}

fn open_system_browser(url: &str) -> Result<(), String> {
    #[cfg(target_os = "windows")]
    {
        // Use rundll32 directly instead of `cmd /C start` so `&` query parameters
        // in the OAuth URL are never truncated by cmd.exe.
        std::process::Command::new("rundll32")
            .args(["url.dll,FileProtocolHandler", url])
            .spawn()
            .map_err(|e| format!("Failed to open browser for Google sign-in: {e}"))?;
        Ok(())
    }

    #[cfg(not(target_os = "windows"))]
    {
        let _ = url;
        Err("Browser OAuth launch is configured for Windows desktop.".to_string())
    }
}

fn get_valid_access_token() -> Result<String, String> {
    let mut tokens = load_oauth_tokens()?.ok_or_else(|| {
        "Not connected to Google. Connect your Google account in PR Control Sources first."
            .to_string()
    })?;

    let is_expired = DateTime::parse_from_rfc3339(&tokens.expires_at)
        .map(|dt| dt.with_timezone(&Utc) <= Utc::now())
        .unwrap_or(true);

    if !is_expired {
        return Ok(tokens.access_token);
    }

    let refresh_token = tokens.refresh_token.clone().ok_or_else(|| {
        "Google session expired and no refresh token is available. Please reconnect your Google account."
            .to_string()
    })?;

    let client_cfg = load_oauth_client()?.ok_or_else(|| {
        "Google OAuth client configuration missing in Windows Credential Manager.".to_string()
    })?;

    #[derive(Deserialize)]
    struct RefreshResponse {
        access_token: String,
        expires_in: Option<i64>,
    }

    let client = http_client()?;
    let res = client
        .post("https://oauth2.googleapis.com/token")
        .form(&[
            ("client_id", client_cfg.client_id.as_str()),
            ("client_secret", client_cfg.client_secret.as_str()),
            ("refresh_token", refresh_token.as_str()),
            ("grant_type", "refresh_token"),
        ])
        .send()
        .map_err(|e| format!("OFFLINE: Unable to reach Google OAuth server ({e})"))?;

    if !res.status().is_success() {
        let body = res.text().unwrap_or_default();
        return Err(format!("Failed to refresh Google access token: {body}"));
    }

    let refreshed: RefreshResponse = res
        .json()
        .map_err(|e| format!("Invalid token refresh response: {e}"))?;

    tokens.access_token = refreshed.access_token;
    tokens.expires_at =
        (Utc::now() + chrono::Duration::seconds(refreshed.expires_in.unwrap_or(3600) - 60))
            .to_rfc3339();
    save_oauth_tokens(&tokens)?;

    Ok(tokens.access_token)
}

pub fn list_drive_spreadsheets() -> Result<Vec<DriveSpreadsheetItem>, String> {
    let token = get_valid_access_token()?;
    let client = http_client()?;

    #[derive(Deserialize)]
    #[serde(rename_all = "camelCase")]
    struct DriveFile {
        id: String,
        name: String,
        modified_time: Option<String>,
    }
    #[derive(Deserialize)]
    struct DriveListResponse {
        files: Option<Vec<DriveFile>>,
    }

    let res = client
        .get("https://www.googleapis.com/drive/v3/files")
        .bearer_auth(&token)
        .query(&[
            (
                "q",
                "mimeType='application/vnd.google-apps.spreadsheet' and trashed=false",
            ),
            ("fields", "files(id,name,modifiedTime)"),
            ("orderBy", "modifiedTime desc"),
            ("pageSize", "50"),
        ])
        .send()
        .map_err(|e| format!("Unable to reach Google Drive API (check internet): {e}"))?;

    if !res.status().is_success() {
        let body = res.text().unwrap_or_default();
        return Err(format!("Google Drive API error: {body}"));
    }

    let parsed: DriveListResponse = res.json().map_err(|e| e.to_string())?;
    Ok(parsed
        .files
        .unwrap_or_default()
        .into_iter()
        .map(|f| DriveSpreadsheetItem {
            spreadsheet_id: f.id,
            name: f.name,
            modified_time: f.modified_time,
        })
        .collect())
}

pub fn fetch_spreadsheet_tabs(spreadsheet_id_or_url: &str) -> Result<SpreadsheetTabsInfo, String> {
    let spreadsheet_id = extract_spreadsheet_id(spreadsheet_id_or_url)?;
    let token = get_valid_access_token()?;
    let client = http_client()?;

    #[derive(Deserialize)]
    struct SheetProps {
        title: String,
    }
    #[derive(Deserialize)]
    struct SheetItem {
        properties: SheetProps,
    }
    #[derive(Deserialize)]
    struct MetaResponse {
        properties: SheetProps,
        sheets: Option<Vec<SheetItem>>,
    }

    let url = format!(
        "https://sheets.googleapis.com/v4/spreadsheets/{}",
        urlencoding::encode(&spreadsheet_id)
    );
    let res = client
        .get(&url)
        .bearer_auth(&token)
        .query(&[("fields", "properties.title,sheets.properties.title")])
        .send()
        .map_err(|e| format!("Unable to reach Google Sheets API (check internet): {e}"))?;

    if !res.status().is_success() {
        let body = res.text().unwrap_or_default();
        return Err(format!("Google Sheets metadata error: {body}"));
    }

    let meta: MetaResponse = res.json().map_err(|e| e.to_string())?;
    Ok(SpreadsheetTabsInfo {
        spreadsheet_id,
        title: meta.properties.title,
        tabs: meta
            .sheets
            .unwrap_or_default()
            .into_iter()
            .map(|s| s.properties.title)
            .collect(),
    })
}

pub fn register_google_sheet_source(
    conn: &mut Connection,
    input: RegisterSheetSourceInput,
) -> Result<GoogleSheetsSource, DbError> {
    let spreadsheet_id =
        extract_spreadsheet_id(&input.spreadsheet_id_or_url).map_err(DbError::Validation)?;
    let display_name = input.display_name.trim().to_string();
    if display_name.is_empty() {
        return Err(DbError::Validation("Display name is required.".to_string()));
    }
    if !(2000..=2100).contains(&input.control_year) {
        return Err(DbError::Validation(
            "Control year must be between 2000 and 2100.".to_string(),
        ));
    }

    let status = match input.status.as_deref() {
        Some("archived") => "archived",
        Some("future") => "future",
        _ => "active",
    }
    .to_string();

    let id = Uuid::new_v4().to_string();
    let now = Utc::now().to_rfc3339();

    conn.execute(
        "INSERT INTO google_sheets_sources (
            id, spreadsheet_id, display_name, control_year, status,
            default_tab_name, last_synced_at, created_at, updated_at
        ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, NULL, ?7, ?7)",
        params![
            id,
            spreadsheet_id,
            display_name,
            input.control_year,
            status,
            input.default_tab_name,
            now
        ],
    )?;

    append_audit_log(
        conn,
        "google_sheets_source",
        &id,
        "register_source",
        "BAC Administrator",
        Some(&format!(
            "Registered {} ({}) [ID: {}]",
            display_name, input.control_year, spreadsheet_id
        )),
    )?;

    Ok(GoogleSheetsSource {
        id,
        spreadsheet_id,
        display_name,
        control_year: input.control_year,
        status,
        default_tab_name: input.default_tab_name,
        last_synced_at: None,
        created_at: now.clone(),
        updated_at: now,
    })
}

pub fn update_google_sheet_source_status(
    conn: &mut Connection,
    source_id: &str,
    status: &str,
) -> Result<(), DbError> {
    let normalized = match status.trim().to_lowercase().as_str() {
        "active" => "active",
        "archived" => "archived",
        "future" => "future",
        _ => {
            return Err(DbError::Validation(
                "Status must be active, archived, or future.".to_string(),
            ))
        }
    };

    conn.execute(
        "UPDATE google_sheets_sources SET status = ?1, updated_at = ?2 WHERE id = ?3",
        params![normalized, Utc::now().to_rfc3339(), source_id],
    )?;
    Ok(())
}

pub fn list_google_sheet_sources(
    conn: &Connection,
) -> Result<Vec<GoogleSheetSourceSummary>, DbError> {
    let mut stmt = conn.prepare(
        "SELECT id, spreadsheet_id, display_name, control_year, status,
                default_tab_name, last_synced_at, created_at, updated_at
         FROM google_sheets_sources
         ORDER BY control_year DESC, display_name ASC",
    )?;

    let sources = stmt
        .query_map([], |row| {
            Ok(GoogleSheetsSource {
                id: row.get(0)?,
                spreadsheet_id: row.get(1)?,
                display_name: row.get(2)?,
                control_year: row.get(3)?,
                status: row.get(4)?,
                default_tab_name: row.get(5)?,
                last_synced_at: row.get(6)?,
                created_at: row.get(7)?,
                updated_at: row.get(8)?,
            })
        })?
        .collect::<Result<Vec<_>, _>>()?;

    let mut summaries = Vec::with_capacity(sources.len());
    for source in sources {
        let imported_count: i64 = conn.query_row(
            "SELECT COUNT(*) FROM documents WHERE source_sheet_id = ?1",
            params![source.spreadsheet_id],
            |r| r.get(0),
        )?;

        let active_mapping = get_active_mapping_for_source(conn, &source.id)?;
        summaries.push(GoogleSheetSourceSummary {
            source,
            imported_count,
            active_mapping,
        });
    }

    Ok(summaries)
}

pub fn get_active_mapping_for_source(
    conn: &Connection,
    source_id: &str,
) -> Result<Option<GoogleSheetsMapping>, DbError> {
    let mut stmt = conn.prepare(
        "SELECT id, source_id, tab_name, header_row, data_start_row,
                pr_number_col, requesting_office_col, particulars_col,
                amount_col, date_col, status_col, remarks_col,
                is_active, created_at, updated_at
         FROM google_sheets_mappings
         WHERE source_id = ?1 AND is_active = 1
         ORDER BY updated_at DESC
         LIMIT 1",
    )?;

    let mut rows = stmt.query(params![source_id])?;
    if let Some(row) = rows.next()? {
        Ok(Some(GoogleSheetsMapping {
            id: row.get(0)?,
            source_id: row.get(1)?,
            tab_name: row.get(2)?,
            header_row: row.get(3)?,
            data_start_row: row.get(4)?,
            pr_number_col: row.get(5)?,
            requesting_office_col: row.get(6)?,
            particulars_col: row.get(7)?,
            amount_col: row.get(8)?,
            date_col: row.get(9)?,
            status_col: row.get(10)?,
            remarks_col: row.get(11)?,
            is_active: row.get::<_, i32>(12)? == 1,
            created_at: row.get(13)?,
            updated_at: row.get(14)?,
        }))
    } else {
        Ok(None)
    }
}

pub fn save_google_sheet_mapping(
    conn: &mut Connection,
    input: SaveSheetMappingInput,
) -> Result<GoogleSheetsMapping, DbError> {
    let tab_name = input.tab_name.trim().to_string();
    if tab_name.is_empty() {
        return Err(DbError::Validation("Worksheet / tab name is required.".to_string()));
    }
    column_letter_to_index(&input.pr_number_col).map_err(DbError::Validation)?;
    for opt_col in [
        &input.requesting_office_col,
        &input.particulars_col,
        &input.amount_col,
        &input.date_col,
        &input.status_col,
        &input.remarks_col,
    ] {
        if let Some(col) = opt_col.as_deref().filter(|s| !s.trim().is_empty()) {
            column_letter_to_index(col).map_err(DbError::Validation)?;
        }
    }

    let now = Utc::now().to_rfc3339();
    let id = Uuid::new_v4().to_string();
    let tx = conn.transaction()?;

    tx.execute(
        "UPDATE google_sheets_mappings SET is_active = 0 WHERE source_id = ?1",
        params![input.source_id],
    )?;

    tx.execute(
        "INSERT INTO google_sheets_mappings (
            id, source_id, tab_name, header_row, data_start_row,
            pr_number_col, requesting_office_col, particulars_col,
            amount_col, date_col, status_col, remarks_col,
            is_active, created_at, updated_at
        ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, 1, ?13, ?13)
        ON CONFLICT(source_id, tab_name) DO UPDATE SET
            header_row = excluded.header_row,
            data_start_row = excluded.data_start_row,
            pr_number_col = excluded.pr_number_col,
            requesting_office_col = excluded.requesting_office_col,
            particulars_col = excluded.particulars_col,
            amount_col = excluded.amount_col,
            date_col = excluded.date_col,
            status_col = excluded.status_col,
            remarks_col = excluded.remarks_col,
            is_active = 1,
            updated_at = excluded.updated_at",
        params![
            id,
            input.source_id,
            tab_name,
            input.header_row.max(1),
            input.data_start_row.max(1),
            input.pr_number_col.trim().to_uppercase(),
            input.requesting_office_col.as_deref().map(|s| s.trim().to_uppercase()).filter(|s| !s.is_empty()),
            input.particulars_col.as_deref().map(|s| s.trim().to_uppercase()).filter(|s| !s.is_empty()),
            input.amount_col.as_deref().map(|s| s.trim().to_uppercase()).filter(|s| !s.is_empty()),
            input.date_col.as_deref().map(|s| s.trim().to_uppercase()).filter(|s| !s.is_empty()),
            input.status_col.as_deref().map(|s| s.trim().to_uppercase()).filter(|s| !s.is_empty()),
            input.remarks_col.as_deref().map(|s| s.trim().to_uppercase()).filter(|s| !s.is_empty()),
            now
        ],
    )?;

    tx.execute(
        "UPDATE google_sheets_sources SET default_tab_name = ?1, updated_at = ?2 WHERE id = ?3",
        params![tab_name, now, input.source_id],
    )?;

    tx.commit()?;

    get_active_mapping_for_source(conn, &input.source_id)?
        .ok_or_else(|| DbError::Validation("Mapping not found after save.".to_string()))
}

fn parse_amount(raw: &str) -> Option<f64> {
    let cleaned: String = raw
        .chars()
        .filter(|c| c.is_ascii_digit() || *c == '.' || *c == '-')
        .collect();
    if cleaned.is_empty() {
        None
    } else {
        cleaned.parse::<f64>().ok()
    }
}

fn amounts_differ(a: Option<f64>, b: Option<f64>) -> bool {
    match (a, b) {
        (None, None) => false,
        (Some(x), Some(y)) => (x - y).abs() > 0.009,
        _ => true,
    }
}

/// Core row synchronization engine: imports new PRs, detects duplicates, and flags
/// changed upstream metadata into `sync_change_reviews` without silently overwriting
/// existing local documents or tracking history.
pub fn apply_sheet_rows(
    conn: &mut Connection,
    source: &GoogleSheetsSource,
    mapping: &GoogleSheetsMapping,
    rows: &[Vec<String>],
    triggered_by: &str,
) -> Result<SyncLog, DbError> {
    let pr_idx = column_letter_to_index(&mapping.pr_number_col).map_err(DbError::Validation)?;
    let office_idx = mapping
        .requesting_office_col
        .as_deref()
        .map(column_letter_to_index)
        .transpose()
        .map_err(DbError::Validation)?;
    let particulars_idx = mapping
        .particulars_col
        .as_deref()
        .map(column_letter_to_index)
        .transpose()
        .map_err(DbError::Validation)?;
    let amount_idx = mapping
        .amount_col
        .as_deref()
        .map(column_letter_to_index)
        .transpose()
        .map_err(DbError::Validation)?;

    let started_at = Utc::now().to_rfc3339();
    let sync_log_id = Uuid::new_v4().to_string();

    let mut records_scanned: i32 = 0;
    let mut records_imported: i32 = 0;
    let mut duplicates_detected: i32 = 0;
    let mut changes_flagged: i32 = 0;
    let mut row_errors: Vec<String> = Vec::new();

    let tx = conn.transaction()?;

    // Create initial sync_log row so FK from sync_change_reviews is valid
    tx.execute(
        "INSERT INTO sync_logs (
            id, source_id, spreadsheet_id, tab_name, started_at, completed_at,
            status, records_scanned, records_imported, duplicates_detected,
            changes_flagged, error_message, triggered_by
        ) VALUES (?1, ?2, ?3, ?4, ?5, NULL, 'running', 0, 0, 0, 0, NULL, ?6)",
        params![
            sync_log_id,
            source.id,
            source.spreadsheet_id,
            mapping.tab_name,
            started_at,
            triggered_by
        ],
    )?;

    for (offset, row) in rows.iter().enumerate() {
        let sheet_row_num = mapping.data_start_row + (offset as i32);
        let row_ref = format!("Row {sheet_row_num}");
        let raw_pr = row.get(pr_idx).map(String::as_str).unwrap_or("").trim();
        if raw_pr.is_empty() {
            continue;
        }

        records_scanned += 1;

        let parsed_pr = match parse_pr_number(raw_pr) {
            Ok(p) => p,
            Err(err) => {
                row_errors.push(format!("{row_ref}: {err}"));
                continue;
            }
        };

        let incoming_office = office_idx
            .and_then(|i| row.get(i))
            .map(|s| s.trim().to_string())
            .unwrap_or_default();
        let incoming_particulars = particulars_idx
            .and_then(|i| row.get(i))
            .map(|s| s.trim().to_string())
            .unwrap_or_default();
        let incoming_amount = amount_idx
            .and_then(|i| row.get(i))
            .and_then(|s| parse_amount(s));

        let now = Utc::now().to_rfc3339();

        if let Some(existing) = find_document_by_pr_or_barcode(&tx, &parsed_pr.canonical)? {
            duplicates_detected += 1;

            let office_changed =
                !incoming_office.is_empty() && incoming_office != existing.requesting_office;
            let particulars_changed =
                !incoming_particulars.is_empty() && incoming_particulars != existing.particulars;
            let amount_changed =
                incoming_amount.is_some() && amounts_differ(incoming_amount, existing.amount);

            let has_existing_info = !existing.requesting_office.trim().is_empty()
                || !existing.particulars.trim().is_empty()
                || existing.amount.is_some();

            if office_changed || particulars_changed || amount_changed {
                let next_office = if incoming_office.is_empty() {
                    existing.requesting_office.clone()
                } else {
                    incoming_office.clone()
                };
                let next_particulars = if incoming_particulars.is_empty() {
                    existing.particulars.clone()
                } else {
                    incoming_particulars.clone()
                };
                let next_amount = incoming_amount.or(existing.amount);

                if !has_existing_info {
                    // First time details are filled in for a previously blank PR row — populate directly
                    tx.execute(
                        "UPDATE documents
                         SET requesting_office = ?1,
                             particulars = ?2,
                             amount = ?3,
                             last_synced_at = ?4,
                             updated_at = ?4
                         WHERE id = ?5",
                        params![next_office, next_particulars, next_amount, now, existing.id],
                    )?;
                } else {
                    // Never silently overwrite existing info — check if an identical pending review already exists
                    let same_pending_exists: bool = tx
                        .query_row(
                            "SELECT EXISTS(
                                SELECT 1 FROM sync_change_reviews
                                WHERE document_id = ?1
                                  AND status = 'pending'
                                  AND incoming_requesting_office = ?2
                                  AND incoming_particulars = ?3
                                  AND COALESCE(incoming_amount, -1) = COALESCE(?4, -1)
                             )",
                            params![existing.id, next_office, next_particulars, next_amount],
                            |r| r.get(0),
                        )
                        .unwrap_or(false);

                    if !same_pending_exists {
                        tx.execute(
                            "DELETE FROM sync_change_reviews WHERE document_id = ?1 AND status = 'pending'",
                            params![existing.id],
                        )?;

                        tx.execute(
                            "INSERT INTO sync_change_reviews (
                                id, document_id, source_id, sync_log_id, pr_number, source_row_reference,
                                incoming_requesting_office, incoming_particulars, incoming_amount,
                                current_requesting_office, current_particulars, current_amount,
                                status, created_at
                            ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, 'pending', ?13)",
                            params![
                                Uuid::new_v4().to_string(),
                                existing.id,
                                source.id,
                                sync_log_id,
                                existing.pr_number,
                                row_ref,
                                next_office,
                                next_particulars,
                                next_amount,
                                existing.requesting_office,
                                existing.particulars,
                                existing.amount,
                                now
                            ],
                        )?;
                        changes_flagged += 1;
                    }
                }
            } else {
                tx.execute(
                    "UPDATE documents SET last_synced_at = ?1 WHERE id = ?2",
                    params![now, existing.id],
                )?;
            }
        } else {
            let doc_id = Uuid::new_v4().to_string();
            tx.execute(
                "INSERT INTO documents (
                    id, pr_number, control_year, control_month, sequence_number,
                    requesting_office, particulars, amount, barcode_value,
                    source_sheet_id, source_tab_name, source_row_reference, last_synced_at,
                    current_location_id, current_location_name, current_holder_id, current_holder_name,
                    status, registered_by, created_at, updated_at
                ) VALUES (
                    ?1, ?2, ?3, ?4, ?5,
                    ?6, ?7, ?8, ?9,
                    ?10, ?11, ?12, ?13,
                    NULL, 'BAC Office', NULL, 'BAC Secretariat',
                    'pending', ?14, ?13, ?13
                )",
                params![
                    doc_id,
                    parsed_pr.canonical,
                    parsed_pr.control_year,
                    parsed_pr.control_month,
                    parsed_pr.sequence_number,
                    incoming_office,
                    incoming_particulars,
                    incoming_amount,
                    parsed_pr.canonical,
                    source.spreadsheet_id,
                    mapping.tab_name,
                    row_ref,
                    now,
                    format!("Google Sheets Sync ({triggered_by})")
                ],
            )?;
            records_imported += 1;
        }
    }

    let completed_at = Utc::now().to_rfc3339();
    let final_status = if row_errors.is_empty() {
        "success"
    } else {
        "partial"
    }
    .to_string();
    let error_message = if row_errors.is_empty() {
        None
    } else {
        Some(row_errors.join("; "))
    };

    tx.execute(
        "UPDATE sync_logs
         SET completed_at = ?1, status = ?2, records_scanned = ?3,
             records_imported = ?4, duplicates_detected = ?5,
             changes_flagged = ?6, error_message = ?7
         WHERE id = ?8",
        params![
            completed_at,
            final_status,
            records_scanned,
            records_imported,
            duplicates_detected,
            changes_flagged,
            error_message,
            sync_log_id
        ],
    )?;

    tx.execute(
        "UPDATE google_sheets_sources SET last_synced_at = ?1, updated_at = ?1 WHERE id = ?2",
        params![completed_at, source.id],
    )?;

    tx.commit()?;

    Ok(SyncLog {
        id: sync_log_id,
        source_id: Some(source.id.clone()),
        spreadsheet_id: Some(source.spreadsheet_id.clone()),
        tab_name: Some(mapping.tab_name.clone()),
        started_at,
        completed_at: Some(completed_at),
        status: final_status,
        records_scanned,
        records_imported,
        duplicates_detected,
        changes_flagged,
        error_message,
        triggered_by: Some(triggered_by.to_string()),
    })
}

pub fn sync_google_sheet_source(
    conn: &mut Connection,
    source_id: &str,
    triggered_by: &str,
) -> Result<SyncExecutionResult, DbError> {
    let source = conn
        .query_row(
            "SELECT id, spreadsheet_id, display_name, control_year, status,
                    default_tab_name, last_synced_at, created_at, updated_at
             FROM google_sheets_sources WHERE id = ?1",
            params![source_id],
            |row| {
                Ok(GoogleSheetsSource {
                    id: row.get(0)?,
                    spreadsheet_id: row.get(1)?,
                    display_name: row.get(2)?,
                    control_year: row.get(3)?,
                    status: row.get(4)?,
                    default_tab_name: row.get(5)?,
                    last_synced_at: row.get(6)?,
                    created_at: row.get(7)?,
                    updated_at: row.get(8)?,
                })
            },
        )
        .map_err(|_| DbError::Validation("Google Sheets source not found.".to_string()))?;

    let mapping = get_active_mapping_for_source(conn, source_id)?.ok_or_else(|| {
        DbError::Validation(
            "Configure worksheet/tab and column mapping for this spreadsheet before syncing."
                .to_string(),
        )
    })?;

    let token = match get_valid_access_token() {
        Ok(t) => t,
        Err(err) => {
            let is_offline = err.starts_with("OFFLINE:");
            let log = record_failed_sync_log(
                conn,
                &source,
                &mapping.tab_name,
                if is_offline { "offline" } else { "failed" },
                &err,
                triggered_by,
            )?;
            return Ok(SyncExecutionResult {
                sync_log: log,
                offline: is_offline,
                message: err,
            });
        }
    };

    let range = format!("'{}'!A{}:ZZ", mapping.tab_name.replace('\'', "''"), mapping.data_start_row);
    let url = format!(
        "https://sheets.googleapis.com/v4/spreadsheets/{}/values/{}",
        urlencoding::encode(&source.spreadsheet_id),
        urlencoding::encode(&range)
    );

    let client = http_client().map_err(DbError::Validation)?;
    let response = match client.get(&url).bearer_auth(&token).send() {
        Ok(r) => r,
        Err(err) => {
            let msg = format!(
                "Internet connection unavailable — unable to reach Google Sheets API ({err}). Local tracking continues to work offline; retry sync once connected."
            );
            let log = record_failed_sync_log(
                conn,
                &source,
                &mapping.tab_name,
                "offline",
                &msg,
                triggered_by,
            )?;
            return Ok(SyncExecutionResult {
                sync_log: log,
                offline: true,
                message: msg,
            });
        }
    };

    if !response.status().is_success() {
        let body = response.text().unwrap_or_default();
        let msg = format!("Google Sheets API error: {body}");
        let log = record_failed_sync_log(
            conn,
            &source,
            &mapping.tab_name,
            "failed",
            &msg,
            triggered_by,
        )?;
        return Ok(SyncExecutionResult {
            sync_log: log,
            offline: false,
            message: msg,
        });
    }

    #[derive(Deserialize)]
    struct ValuesResponse {
        values: Option<Vec<Vec<String>>>,
    }
    let parsed: ValuesResponse = response
        .json()
        .map_err(|e| DbError::Validation(format!("Invalid Google Sheets response: {e}")))?;

    let rows = parsed.values.unwrap_or_default();
    let sync_log = apply_sheet_rows(conn, &source, &mapping, &rows, triggered_by)?;

    let message = format!(
        "Sync complete: {} scanned, {} imported, {} duplicate(s) skipped, {} change(s) flagged for review.",
        sync_log.records_scanned,
        sync_log.records_imported,
        sync_log.duplicates_detected,
        sync_log.changes_flagged
    );

    Ok(SyncExecutionResult {
        sync_log,
        offline: false,
        message,
    })
}

/// Opens a Google Spreadsheet in the user's default browser by its immutable Spreadsheet ID.
pub fn open_spreadsheet_in_browser(spreadsheet_id: &str) -> Result<(), String> {
    let id = extract_spreadsheet_id(spreadsheet_id)?;
    let url = format!("https://docs.google.com/spreadsheets/d/{id}/edit");
    open_system_browser(&url)
}

/// Automatically synchronizes all `active` Google Sheets sources that have an
/// active worksheet/column mapping configured. Silently skips if Google OAuth
/// is not connected yet, and deletes no-op auto-sync log rows (0 imported,
/// 0 changes, no errors) so `sync_logs` stays clean.
pub fn sync_all_active_sources(conn: &mut Connection) -> Result<AutoSyncSummary, DbError> {
    let now = Utc::now().to_rfc3339();

    let auth = get_google_auth_status().unwrap_or(GoogleAuthStatus {
        has_client_config: false,
        connected: false,
        email: None,
        expires_at: None,
    });
    if !auth.connected {
        return Ok(AutoSyncSummary {
            synced_sources: 0,
            total_imported: 0,
            total_changes_flagged: 0,
            offline: false,
            skipped_unauthenticated: true,
            synced_at: now,
        });
    }

    let active_source_ids: Vec<String> = {
        let mut stmt = conn.prepare(
            "SELECT s.id
             FROM google_sheets_sources s
             INNER JOIN google_sheets_mappings m
               ON m.source_id = s.id AND m.is_active = 1
             WHERE s.status = 'active'",
        )?;
        let ids = stmt
            .query_map([], |row| row.get(0))?
            .collect::<Result<Vec<String>, _>>()?;
        ids
    };

    let mut synced_sources = 0usize;
    let mut total_imported = 0i32;
    let mut total_changes_flagged = 0i32;
    let mut offline = false;

    for source_id in active_source_ids {
        let result = sync_google_sheet_source(conn, &source_id, "Auto-Sync")?;
        if result.offline {
            offline = true;
            // Don't flood sync_logs with repeated offline auto-sync attempts
            let _ = conn.execute("DELETE FROM sync_logs WHERE id = ?1", params![result.sync_log.id]);
            break;
        }

        synced_sources += 1;
        total_imported += result.sync_log.records_imported;
        total_changes_flagged += result.sync_log.changes_flagged;

        // Keep sync_logs clean: remove no-op background auto-sync rows
        if result.sync_log.records_imported == 0
            && result.sync_log.changes_flagged == 0
            && result.sync_log.error_message.is_none()
            && result.sync_log.status == "success"
        {
            let _ = conn.execute("DELETE FROM sync_logs WHERE id = ?1", params![result.sync_log.id]);
        }
    }

    Ok(AutoSyncSummary {
        synced_sources,
        total_imported,
        total_changes_flagged,
        offline,
        skipped_unauthenticated: false,
        synced_at: Utc::now().to_rfc3339(),
    })
}

fn record_failed_sync_log(
    conn: &Connection,
    source: &GoogleSheetsSource,
    tab_name: &str,
    status: &str,
    error_message: &str,
    triggered_by: &str,
) -> Result<SyncLog, DbError> {
    let id = Uuid::new_v4().to_string();
    let now = Utc::now().to_rfc3339();
    conn.execute(
        "INSERT INTO sync_logs (
            id, source_id, spreadsheet_id, tab_name, started_at, completed_at,
            status, records_scanned, records_imported, duplicates_detected,
            changes_flagged, error_message, triggered_by
        ) VALUES (?1, ?2, ?3, ?4, ?5, ?5, ?6, 0, 0, 0, 0, ?7, ?8)",
        params![
            id,
            source.id,
            source.spreadsheet_id,
            tab_name,
            now,
            status,
            error_message,
            triggered_by
        ],
    )?;

    Ok(SyncLog {
        id,
        source_id: Some(source.id.clone()),
        spreadsheet_id: Some(source.spreadsheet_id.clone()),
        tab_name: Some(tab_name.to_string()),
        started_at: now.clone(),
        completed_at: Some(now),
        status: status.to_string(),
        records_scanned: 0,
        records_imported: 0,
        duplicates_detected: 0,
        changes_flagged: 0,
        error_message: Some(error_message.to_string()),
        triggered_by: Some(triggered_by.to_string()),
    })
}

pub fn list_pending_change_reviews(
    conn: &Connection,
) -> Result<Vec<SyncChangeReviewItem>, DbError> {
    let mut stmt = conn.prepare(
        "SELECT id, document_id, source_id, sync_log_id, pr_number, source_row_reference,
                incoming_requesting_office, incoming_particulars, incoming_amount,
                current_requesting_office, current_particulars, current_amount,
                status, reviewed_by, reviewed_at, created_at
         FROM sync_change_reviews
         WHERE status = 'pending'
         ORDER BY created_at DESC",
    )?;

    let rows = stmt.query_map([], |row| {
        Ok(SyncChangeReviewItem {
            id: row.get(0)?,
            document_id: row.get(1)?,
            source_id: row.get(2)?,
            sync_log_id: row.get(3)?,
            pr_number: row.get(4)?,
            source_row_reference: row.get(5)?,
            incoming_requesting_office: row.get(6)?,
            incoming_particulars: row.get(7)?,
            incoming_amount: row.get(8)?,
            current_requesting_office: row.get(9)?,
            current_particulars: row.get(10)?,
            current_amount: row.get(11)?,
            status: row.get(12)?,
            reviewed_by: row.get(13)?,
            reviewed_at: row.get(14)?,
            created_at: row.get(15)?,
        })
    })?;

    let mut items = Vec::new();
    for r in rows {
        items.push(r?);
    }
    Ok(items)
}

/// Approves or rejects a flagged Google Sheets metadata change.
/// Approving updates ONLY metadata fields and preserves PR number, barcode,
/// movement history, and print logs.
pub fn resolve_change_review(
    conn: &mut Connection,
    review_id: &str,
    action: &str,
    reviewed_by: &str,
) -> Result<(), DbError> {
    let normalized = match action.trim().to_lowercase().as_str() {
        "approve" | "approved" => "approved",
        "reject" | "rejected" => "rejected",
        _ => {
            return Err(DbError::Validation(
                "Action must be 'approve' or 'reject'.".to_string(),
            ))
        }
    };

    let now = Utc::now().to_rfc3339();
    let tx = conn.transaction()?;

    let (document_id, pr_number, inc_office, inc_part, inc_amount): (
        String,
        String,
        String,
        String,
        Option<f64>,
    ) = tx
        .query_row(
            "SELECT document_id, pr_number, incoming_requesting_office, incoming_particulars, incoming_amount
             FROM sync_change_reviews WHERE id = ?1 AND status = 'pending'",
            params![review_id],
            |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?, row.get(3)?, row.get(4)?)),
        )
        .map_err(|_| DbError::Validation("Pending change review not found.".to_string()))?;

    if normalized == "approved" {
        tx.execute(
            "UPDATE documents
             SET requesting_office = ?1,
                 particulars = ?2,
                 amount = ?3,
                 last_synced_at = ?4,
                 updated_at = ?4
             WHERE id = ?5",
            params![inc_office, inc_part, inc_amount, now, document_id],
        )?;
    }

    tx.execute(
        "UPDATE sync_change_reviews
         SET status = ?1, reviewed_by = ?2, reviewed_at = ?3
         WHERE id = ?4",
        params![normalized, reviewed_by, now, review_id],
    )?;

    append_audit_log(
        &tx,
        "sync_change_review",
        review_id,
        &format!("review_{normalized}"),
        reviewed_by,
        Some(&format!("PR {pr_number} source change {normalized}")),
    )?;

    tx.commit()?;
    Ok(())
}

pub fn list_sync_logs(
    conn: &Connection,
    source_id: Option<&str>,
    limit: i64,
) -> Result<Vec<SyncLog>, DbError> {
    let lim = limit.clamp(1, 200);
    let mut items = Vec::new();

    if let Some(sid) = source_id.filter(|s| !s.trim().is_empty()) {
        let mut stmt = conn.prepare(
            "SELECT id, source_id, spreadsheet_id, tab_name, started_at, completed_at,
                    status, records_scanned, records_imported, duplicates_detected,
                    changes_flagged, error_message, triggered_by
             FROM sync_logs
             WHERE source_id = ?1
             ORDER BY started_at DESC
             LIMIT ?2",
        )?;
        let rows = stmt.query_map(params![sid, lim], map_sync_log)?;
        for r in rows {
            items.push(r?);
        }
    } else {
        let mut stmt = conn.prepare(
            "SELECT id, source_id, spreadsheet_id, tab_name, started_at, completed_at,
                    status, records_scanned, records_imported, duplicates_detected,
                    changes_flagged, error_message, triggered_by
             FROM sync_logs
             ORDER BY started_at DESC
             LIMIT ?1",
        )?;
        let rows = stmt.query_map(params![lim], map_sync_log)?;
        for r in rows {
            items.push(r?);
        }
    }

    Ok(items)
}

fn map_sync_log(row: &rusqlite::Row<'_>) -> Result<SyncLog, rusqlite::Error> {
    Ok(SyncLog {
        id: row.get(0)?,
        source_id: row.get(1)?,
        spreadsheet_id: row.get(2)?,
        tab_name: row.get(3)?,
        started_at: row.get(4)?,
        completed_at: row.get(5)?,
        status: row.get(6)?,
        records_scanned: row.get(7)?,
        records_imported: row.get(8)?,
        duplicates_detected: row.get(9)?,
        changes_flagged: row.get(10)?,
        error_message: row.get(11)?,
        triggered_by: row.get(12)?,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::documents_repo::{get_document_by_id, record_movement, RecordMovementInput};
    use crate::db::Database;

    #[test]
    fn extracts_spreadsheet_ids_and_column_indices() {
        let url = "https://docs.google.com/spreadsheets/d/1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms/edit#gid=0";
        assert_eq!(
            extract_spreadsheet_id(url).unwrap(),
            "1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms"
        );
        assert_eq!(column_letter_to_index("A").unwrap(), 0);
        assert_eq!(column_letter_to_index("Z").unwrap(), 25);
        assert_eq!(column_letter_to_index("AA").unwrap(), 26);
    }

    #[test]
    fn sync_imports_detects_duplicates_and_flags_changes_without_overwriting() {
        let db = Database::open_in_memory().unwrap();
        db.with_conn(|conn| {
            let source = register_google_sheet_source(
                conn,
                RegisterSheetSourceInput {
                    spreadsheet_id_or_url: "1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms"
                        .to_string(),
                    display_name: "PR Control 2027".to_string(),
                    control_year: 2027,
                    status: Some("active".to_string()),
                    default_tab_name: Some("PR Control".to_string()),
                },
            )?;

            let mapping = save_google_sheet_mapping(
                conn,
                SaveSheetMappingInput {
                    source_id: source.id.clone(),
                    tab_name: "PR Control".to_string(),
                    header_row: 1,
                    data_start_row: 2,
                    pr_number_col: "A".to_string(),
                    requesting_office_col: Some("B".to_string()),
                    particulars_col: Some("C".to_string()),
                    amount_col: Some("D".to_string()),
                    date_col: None,
                    status_col: None,
                    remarks_col: None,
                },
            )?;

            // First sync imports 2 PRs
            let initial_rows = vec![
                vec![
                    "27-01-001".to_string(),
                    "Engineering Office".to_string(),
                    "Office Equipment".to_string(),
                    "25000".to_string(),
                ],
                vec![
                    "27-01-002".to_string(),
                    "Health Office".to_string(),
                    "Medical Kits".to_string(),
                    "40000".to_string(),
                ],
            ];

            let log1 = apply_sheet_rows(conn, &source, &mapping, &initial_rows, "Admin")?;
            assert_eq!(log1.records_imported, 2);
            assert_eq!(log1.duplicates_detected, 0);
            assert_eq!(log1.changes_flagged, 0);

            // Record a movement on PR 27-01-001 to verify history is preserved
            let doc1 = find_document_by_pr_or_barcode(conn, "27-01-001")?.unwrap();
            record_movement(
                conn,
                RecordMovementInput {
                    document_id: doc1.id.clone(),
                    movement_type: "OUT".to_string(),
                    origin: "BAC Office".to_string(),
                    destination: "Budget Office".to_string(),
                    released_by: "Admin".to_string(),
                    received_by: "Budget Staff".to_string(),
                    remarks: None,
                    recorded_by: "Admin".to_string(),
                },
            )?;

            // Second sync: 27-01-001 changed amount/particulars; 27-01-002 unchanged
            let updated_rows = vec![
                vec![
                    "27-01-001".to_string(),
                    "Engineering Office".to_string(),
                    "Office Equipment (Revised)".to_string(),
                    "27500".to_string(),
                ],
                vec![
                    "27-01-002".to_string(),
                    "Health Office".to_string(),
                    "Medical Kits".to_string(),
                    "40000".to_string(),
                ],
            ];

            let log2 = apply_sheet_rows(conn, &source, &mapping, &updated_rows, "Admin")?;
            assert_eq!(log2.records_imported, 0);
            assert_eq!(log2.duplicates_detected, 2);
            assert_eq!(log2.changes_flagged, 1);

            // Confirm local document was NOT silently overwritten
            let before_review = get_document_by_id(conn, &doc1.id)?.unwrap();
            assert_eq!(before_review.particulars, "Office Equipment");
            assert_eq!(before_review.amount, Some(25000.0));

            // Approve review -> updates metadata while keeping movement history intact
            let reviews = list_pending_change_reviews(conn)?;
            assert_eq!(reviews.len(), 1);
            resolve_change_review(conn, &reviews[0].id, "approve", "Admin")?;

            let after_review = get_document_by_id(conn, &doc1.id)?.unwrap();
            assert_eq!(after_review.particulars, "Office Equipment (Revised)");
            assert_eq!(after_review.amount, Some(27500.0));
            assert_eq!(after_review.status, "out");
            assert_eq!(after_review.current_location_name, "Budget Office");

            Ok(())
        })
        .unwrap();
    }
}
