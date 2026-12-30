use serde::Serialize;
use tauri::State;

use crate::db::repositories;
use crate::db::Database;
use crate::models::DatabaseHealth;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AppStatus {
    pub app_name: String,
    pub version: String,
    pub database_ready: bool,
    pub database_path: String,
    pub schema_version: i32,
    pub integrity_ok: bool,
    pub offline_mode_supported: bool,
}

#[tauri::command]
pub fn get_app_status(db: State<'_, Database>) -> Result<AppStatus, String> {
    let path_str = db.path().to_string_lossy().to_string();
    let health = db
        .with_conn(|conn| repositories::get_database_health(conn, &path_str))
        .map_err(|e| e.to_string())?;

    Ok(AppStatus {
        app_name: "DocTrail".to_string(),
        version: env!("CARGO_PKG_VERSION").to_string(),
        database_ready: true,
        database_path: health.database_path,
        schema_version: health.schema_version,
        integrity_ok: health.integrity_ok,
        offline_mode_supported: true,
    })
}

#[tauri::command]
pub fn get_database_health(db: State<'_, Database>) -> Result<DatabaseHealth, String> {
    let path_str = db.path().to_string_lossy().to_string();
    db.with_conn(|conn| repositories::get_database_health(conn, &path_str))
        .map_err(|e| e.to_string())
}
