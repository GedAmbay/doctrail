use tauri::State;

use crate::db::admin_repo::{self, CreateLocationInput, CreateUserInput, ReportsSummary};
use crate::db::repositories::{get_setting, list_locations, set_setting};
use crate::db::{default_backups_dir, Database};
use crate::models::{AuditLog, Location, User};
use crate::services::backup::{
    self, BackupFileInfo, BackupOperationResult, RestoreOperationResult,
};

#[tauri::command]
pub fn get_reports_summary(
    db: State<'_, Database>,
    date_from: Option<String>,
    date_to: Option<String>,
) -> Result<ReportsSummary, String> {
    db.with_conn(|conn| {
        admin_repo::get_reports_summary(conn, date_from.as_deref(), date_to.as_deref())
    })
    .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn list_users(db: State<'_, Database>) -> Result<Vec<User>, String> {
    db.with_conn(|conn| admin_repo::list_users(conn))
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn has_any_users(db: State<'_, Database>) -> Result<bool, String> {
    db.with_conn(|conn| admin_repo::has_any_users(conn))
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn login_user(
    db: State<'_, Database>,
    username: String,
    password: String,
) -> Result<User, String> {
    db.with_conn(|conn| admin_repo::authenticate_and_audit(conn, &username, &password))
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn create_user(db: State<'_, Database>, input: CreateUserInput) -> Result<User, String> {
    db.with_conn(|conn| admin_repo::create_user(conn, input))
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn toggle_user_active(
    db: State<'_, Database>,
    user_id: String,
    is_active: bool,
    actor: Option<String>,
) -> Result<(), String> {
    let who = actor.unwrap_or_else(|| "BAC Administrator".to_string());
    db.with_conn(|conn| admin_repo::toggle_user_active(conn, &user_id, is_active, &who))
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn reset_user_password(
    db: State<'_, Database>,
    user_id: String,
    new_password: String,
    actor: Option<String>,
) -> Result<(), String> {
    let who = actor.unwrap_or_else(|| "BAC Administrator".to_string());
    db.with_conn(|conn| admin_repo::reset_user_password(conn, &user_id, &new_password, &who))
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn list_audit_logs(db: State<'_, Database>, limit: Option<i64>) -> Result<Vec<AuditLog>, String> {
    db.with_conn(|conn| admin_repo::list_audit_logs(conn, limit.unwrap_or(100)))
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn prune_audit_logs(
    db: State<'_, Database>,
    older_than_days: Option<i64>,
) -> Result<i64, String> {
    db.with_conn(|conn| admin_repo::prune_audit_logs(conn, older_than_days.unwrap_or(90)))
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn list_app_locations(db: State<'_, Database>) -> Result<Vec<Location>, String> {
    db.with_conn(|conn| list_locations(conn))
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn create_app_location(
    db: State<'_, Database>,
    input: CreateLocationInput,
) -> Result<Location, String> {
    db.with_conn(|conn| admin_repo::create_location(conn, input))
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn delete_app_location(db: State<'_, Database>, location_id: String) -> Result<(), String> {
    db.with_conn(|conn| admin_repo::delete_location(conn, &location_id))
        .map_err(|e| e.to_string())
}

fn read_bac_staff(db: &Database) -> Result<Vec<String>, String> {
    let raw = db
        .with_conn(|conn| get_setting(conn, "bac_staff_names"))
        .map_err(|e| e.to_string())?;
    let mut names: Vec<String> = raw
        .and_then(|s| serde_json::from_str::<Vec<String>>(&s).ok())
        .unwrap_or_default();
    names.sort_by_key(|a| a.to_lowercase());
    Ok(names)
}

#[tauri::command]
pub fn list_bac_staff(db: State<'_, Database>) -> Result<Vec<String>, String> {
    read_bac_staff(&db)
}

#[tauri::command]
pub fn add_bac_staff(db: State<'_, Database>, name: String) -> Result<Vec<String>, String> {
    let cleaned = name.trim().to_string();
    if cleaned.is_empty() {
        return Err("Staff name cannot be empty.".to_string());
    }
    let mut names = read_bac_staff(&db)?;
    if !names.iter().any(|n| n.eq_ignore_ascii_case(&cleaned)) {
        names.push(cleaned);
        names.sort_by_key(|a| a.to_lowercase());
        let json = serde_json::to_string(&names).map_err(|e| e.to_string())?;
        db.with_conn(|conn| set_setting(conn, "bac_staff_names", &json))
            .map_err(|e| e.to_string())?;
    }
    Ok(names)
}

#[tauri::command]
pub fn remove_bac_staff(db: State<'_, Database>, name: String) -> Result<Vec<String>, String> {
    let cleaned = name.trim();
    let mut names = read_bac_staff(&db)?;
    names.retain(|n| !n.eq_ignore_ascii_case(cleaned));
    let json = serde_json::to_string(&names).map_err(|e| e.to_string())?;
    db.with_conn(|conn| set_setting(conn, "bac_staff_names", &json))
        .map_err(|e| e.to_string())?;
    Ok(names)
}

#[tauri::command]
pub fn get_auto_backup_enabled(db: State<'_, Database>) -> Result<bool, String> {
    db.with_conn(|conn| get_setting(conn, "auto_backup_enabled"))
        .map(|opt| opt.map(|v| v.eq_ignore_ascii_case("true")).unwrap_or(true))
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn set_auto_backup_enabled(db: State<'_, Database>, enabled: bool) -> Result<bool, String> {
    db.with_conn(|conn| {
        set_setting(
            conn,
            "auto_backup_enabled",
            if enabled { "true" } else { "false" },
        )
    })
    .map_err(|e| e.to_string())?;
    Ok(enabled)
}

#[tauri::command]
pub fn get_backups_directory() -> String {
    default_backups_dir().to_string_lossy().to_string()
}

#[tauri::command]
pub fn list_backups() -> Result<Vec<BackupFileInfo>, String> {
    backup::list_backups().map_err(|e| e.to_string())
}

#[tauri::command]
pub fn create_manual_backup(
    db: State<'_, Database>,
    custom_dir: Option<String>,
    actor: Option<String>,
) -> Result<BackupOperationResult, String> {
    let who = actor.unwrap_or_else(|| "BAC Administrator".to_string());
    backup::create_manual_backup(&db, custom_dir.as_deref(), &who).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn restore_from_backup(
    db: State<'_, Database>,
    backup_file_path: String,
    actor: Option<String>,
) -> Result<RestoreOperationResult, String> {
    let who = actor.unwrap_or_else(|| "BAC Administrator".to_string());
    backup::restore_from_backup(&db, &backup_file_path, &who).map_err(|e| e.to_string())
}
