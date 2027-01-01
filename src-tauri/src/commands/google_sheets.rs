use tauri::State;

use crate::db::Database;
use crate::models::{GoogleSheetsMapping, GoogleSheetsSource, SyncLog};
use crate::services::google_sheets::{
    self, AutoSyncSummary, DriveSpreadsheetItem, GoogleAuthStatus, GoogleSheetSourceSummary,
    RegisterSheetSourceInput, SaveSheetMappingInput, SpreadsheetTabsInfo, SyncChangeReviewItem,
    SyncExecutionResult,
};

#[tauri::command]
pub fn get_google_auth_status() -> Result<GoogleAuthStatus, String> {
    google_sheets::get_google_auth_status()
}

#[tauri::command]
pub fn save_google_oauth_client(
    client_id: String,
    client_secret: String,
) -> Result<GoogleAuthStatus, String> {
    google_sheets::save_google_oauth_client(&client_id, &client_secret)
}

#[tauri::command]
pub async fn connect_google_account() -> Result<GoogleAuthStatus, String> {
    tauri::async_runtime::spawn_blocking(google_sheets::connect_google_account)
        .await
        .map_err(|e| format!("OAuth task failed: {e}"))?
}

#[tauri::command]
pub fn disconnect_google_account() -> Result<GoogleAuthStatus, String> {
    google_sheets::disconnect_google_account()
}

#[tauri::command]
pub async fn list_drive_spreadsheets() -> Result<Vec<DriveSpreadsheetItem>, String> {
    tauri::async_runtime::spawn_blocking(google_sheets::list_drive_spreadsheets)
        .await
        .map_err(|e| format!("Drive listing failed: {e}"))?
}

#[tauri::command]
pub async fn fetch_spreadsheet_tabs(
    spreadsheet_id_or_url: String,
) -> Result<SpreadsheetTabsInfo, String> {
    tauri::async_runtime::spawn_blocking(move || {
        google_sheets::fetch_spreadsheet_tabs(&spreadsheet_id_or_url)
    })
    .await
    .map_err(|e| format!("Tab fetch failed: {e}"))?
}

#[tauri::command]
pub fn register_google_sheet_source(
    db: State<'_, Database>,
    input: RegisterSheetSourceInput,
) -> Result<GoogleSheetsSource, String> {
    db.with_conn(|conn| google_sheets::register_google_sheet_source(conn, input))
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn update_google_sheet_source_status(
    db: State<'_, Database>,
    source_id: String,
    status: String,
) -> Result<(), String> {
    db.with_conn(|conn| google_sheets::update_google_sheet_source_status(conn, &source_id, &status))
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn list_google_sheet_sources(
    db: State<'_, Database>,
) -> Result<Vec<GoogleSheetSourceSummary>, String> {
    db.with_conn(|conn| google_sheets::list_google_sheet_sources(conn))
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn save_google_sheet_mapping(
    db: State<'_, Database>,
    input: SaveSheetMappingInput,
) -> Result<GoogleSheetsMapping, String> {
    db.with_conn(|conn| google_sheets::save_google_sheet_mapping(conn, input))
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn sync_google_sheet_source(
    db: State<'_, Database>,
    source_id: String,
    triggered_by: Option<String>,
) -> Result<SyncExecutionResult, String> {
    let actor = triggered_by.unwrap_or_else(|| "BAC Staff".to_string());
    db.with_conn(|conn| google_sheets::sync_google_sheet_source(conn, &source_id, &actor))
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn sync_all_active_sources(db: State<'_, Database>) -> Result<AutoSyncSummary, String> {
    db.with_conn(google_sheets::sync_all_active_sources)
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn open_spreadsheet_in_browser(spreadsheet_id: String) -> Result<(), String> {
    google_sheets::open_spreadsheet_in_browser(&spreadsheet_id)
}

#[tauri::command]
pub fn list_pending_change_reviews(
    db: State<'_, Database>,
) -> Result<Vec<SyncChangeReviewItem>, String> {
    db.with_conn(|conn| google_sheets::list_pending_change_reviews(conn))
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn resolve_change_review(
    db: State<'_, Database>,
    review_id: String,
    action: String,
    reviewed_by: Option<String>,
) -> Result<(), String> {
    let actor = reviewed_by.unwrap_or_else(|| "BAC Administrator".to_string());
    db.with_conn(|conn| google_sheets::resolve_change_review(conn, &review_id, &action, &actor))
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn list_sync_logs(
    db: State<'_, Database>,
    source_id: Option<String>,
    limit: Option<i64>,
) -> Result<Vec<SyncLog>, String> {
    db.with_conn(|conn| {
        google_sheets::list_sync_logs(conn, source_id.as_deref(), limit.unwrap_or(50))
    })
    .map_err(|e| e.to_string())
}
