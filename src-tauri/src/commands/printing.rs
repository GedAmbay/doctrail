use tauri::State;

use crate::db::Database;
use crate::models::PrintLog;
use crate::services::tracking_slip::{
    self, DirectPrintInput, DirectPrintResult, PrintLogItem, RecordPrintLogInput,
    TrackingSlipData, TrackingSlipSettings, WindowsPrinterInfo,
};

#[tauri::command]
pub fn get_tracking_slip_data(
    db: State<'_, Database>,
    document_id: String,
) -> Result<TrackingSlipData, String> {
    db.with_conn(|conn| tracking_slip::build_tracking_slip_data(conn, &document_id))
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn get_tracking_slip_settings(
    db: State<'_, Database>,
) -> Result<TrackingSlipSettings, String> {
    db.with_conn(|conn| tracking_slip::get_tracking_slip_settings(conn))
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn save_tracking_slip_settings(
    db: State<'_, Database>,
    settings: TrackingSlipSettings,
) -> Result<TrackingSlipSettings, String> {
    db.with_conn(|conn| tracking_slip::save_tracking_slip_settings(conn, &settings))
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn list_windows_printers() -> Result<Vec<WindowsPrinterInfo>, String> {
    tracking_slip::list_windows_printers()
}

#[tauri::command]
pub fn direct_print_tracking_slips(
    db: State<'_, Database>,
    input: DirectPrintInput,
) -> Result<DirectPrintResult, String> {
    db.with_conn(|conn| tracking_slip::direct_print_tracking_slips(conn, input))
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn record_print_log(
    db: State<'_, Database>,
    input: RecordPrintLogInput,
) -> Result<PrintLog, String> {
    db.with_conn(|conn| tracking_slip::record_print_log(conn, input))
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn list_print_logs(
    db: State<'_, Database>,
    document_id: Option<String>,
    limit: Option<i64>,
) -> Result<Vec<PrintLogItem>, String> {
    db.with_conn(|conn| {
        tracking_slip::list_print_logs(conn, document_id.as_deref(), limit.unwrap_or(100))
    })
    .map_err(|e| e.to_string())
}
