pub mod commands;
pub mod db;
pub mod models;
pub mod services;
pub mod validation;

use commands::documents::{
    find_document_by_barcode, get_dashboard_summary, get_document_detail, list_archive_years,
    list_documents, list_movement_history, record_movement, register_document, void_movement,
};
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
            get_database_health,
            register_document,
            list_documents,
            get_document_detail,
            find_document_by_barcode,
            record_movement,
            void_movement,
            list_movement_history,
            list_archive_years,
            get_dashboard_summary
        ])
        .run(tauri::generate_context!())
        .expect("error while running DocTrail application");
}
