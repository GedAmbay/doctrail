pub mod commands;
pub mod db;
pub mod models;
pub mod services;
pub mod validation;

use commands::admin::{
    add_bac_staff, authenticate_user, create_app_location, create_manual_backup, create_user,
    delete_app_location, get_auto_backup_enabled, get_backups_directory, get_reports_summary,
    list_app_locations, list_audit_logs, list_bac_staff, list_backups, list_users,
    remove_bac_staff, reset_user_password, restore_from_backup, set_auto_backup_enabled,
    toggle_user_active,
};
use commands::documents::{
    find_document_by_barcode, get_dashboard_summary, get_document_detail, list_archive_years,
    list_documents, list_movement_history, record_movement, register_document, void_movement,
};
use commands::google_sheets::{
    connect_google_account, disconnect_google_account, fetch_spreadsheet_tabs,
    get_google_auth_status, list_drive_spreadsheets, list_google_sheet_sources,
    list_pending_change_reviews, list_sync_logs, open_spreadsheet_in_browser,
    register_google_sheet_source, resolve_change_review, save_google_oauth_client,
    save_google_sheet_mapping, sync_all_active_sources, sync_google_sheet_source,
    update_google_sheet_source_status,
};
use commands::printing::{
    direct_print_tracking_slips, get_tracking_slip_data, get_tracking_slip_settings,
    list_print_logs, list_windows_printers, record_print_log, save_tracking_slip_settings,
};
use commands::system::{get_app_status, get_database_health};
use db::Database;
use services::backup::run_daily_auto_backup_if_needed;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let database =
        Database::open_default().expect("failed to initialize DocTrail SQLite database");

    // Automatically create a daily backup if enabled in settings
    run_daily_auto_backup_if_needed(&database);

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
            get_dashboard_summary,
            get_tracking_slip_data,
            get_tracking_slip_settings,
            save_tracking_slip_settings,
            list_windows_printers,
            direct_print_tracking_slips,
            record_print_log,
            list_print_logs,
            get_google_auth_status,
            save_google_oauth_client,
            connect_google_account,
            disconnect_google_account,
            list_drive_spreadsheets,
            fetch_spreadsheet_tabs,
            register_google_sheet_source,
            update_google_sheet_source_status,
            list_google_sheet_sources,
            save_google_sheet_mapping,
            sync_all_active_sources,
            sync_google_sheet_source,
            list_pending_change_reviews,
            resolve_change_review,
            list_sync_logs,
            open_spreadsheet_in_browser,
            get_reports_summary,
            list_users,
            create_user,
            toggle_user_active,
            reset_user_password,
            authenticate_user,
            list_audit_logs,
            list_app_locations,
            create_app_location,
            delete_app_location,
            list_bac_staff,
            add_bac_staff,
            remove_bac_staff,
            get_auto_backup_enabled,
            set_auto_backup_enabled,
            get_backups_directory,
            list_backups,
            create_manual_backup,
            restore_from_backup
        ])
        .run(tauri::generate_context!())
        .expect("error while running DocTrail application");
}
