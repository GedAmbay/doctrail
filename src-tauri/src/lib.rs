pub mod commands;
pub mod db;
pub mod models;
pub mod services;
pub mod validation;

use commands::system::{get_app_status, get_database_health};
use db::Database;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let database =
        Database::open_default().expect("failed to initialize DocTrail SQLite database");

    tauri::Builder::default()
        .manage(database)
        .invoke_handler(tauri::generate_handler![
            get_app_status,
            get_database_health
        ])
        .run(tauri::generate_context!())
        .expect("error while running DocTrail application");
}
