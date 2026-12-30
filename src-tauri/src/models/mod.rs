use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Document {
    pub id: String,
    pub pr_number: String,
    pub control_year: i32,
    pub control_month: i32,
    pub sequence_number: i32,
    pub requesting_office: String,
    pub particulars: String,
    pub amount: Option<f64>,
    pub barcode_value: String,
    pub source_sheet_id: Option<String>,
    pub source_tab_name: Option<String>,
    pub source_row_reference: Option<String>,
    pub last_synced_at: Option<String>,
    pub current_location_id: Option<String>,
    pub current_location_name: String,
    pub current_holder_id: Option<String>,
    pub current_holder_name: String,
    pub status: String,
    pub registered_by: Option<String>,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MovementLog {
    pub id: String,
    pub document_id: String,
    pub movement_type: String,
    pub origin: String,
    pub destination: String,
    pub released_by: String,
    pub received_by: String,
    pub remarks: Option<String>,
    pub recorded_by: String,
    pub is_voided: bool,
    pub corrects_movement_id: Option<String>,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PrintLog {
    pub id: String,
    pub document_id: String,
    pub printed_at: String,
    pub printed_by: String,
    pub printer_name: String,
    pub print_type: String,
    pub print_result: String,
    pub error_message: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GoogleSheetsSource {
    pub id: String,
    pub spreadsheet_id: String,
    pub display_name: String,
    pub control_year: i32,
    pub status: String,
    pub default_tab_name: Option<String>,
    pub last_synced_at: Option<String>,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GoogleSheetsMapping {
    pub id: String,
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
    pub is_active: bool,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SyncLog {
    pub id: String,
    pub source_id: Option<String>,
    pub spreadsheet_id: Option<String>,
    pub tab_name: Option<String>,
    pub started_at: String,
    pub completed_at: Option<String>,
    pub status: String,
    pub records_scanned: i32,
    pub records_imported: i32,
    pub duplicates_detected: i32,
    pub changes_flagged: i32,
    pub error_message: Option<String>,
    pub triggered_by: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Location {
    pub id: String,
    pub name: String,
    pub code: Option<String>,
    pub location_type: String,
    pub is_default: bool,
    pub is_active: bool,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct User {
    pub id: String,
    pub username: String,
    pub full_name: String,
    pub role: String,
    pub is_active: bool,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AuditLog {
    pub id: String,
    pub entity_type: String,
    pub entity_id: String,
    pub action: String,
    pub actor: String,
    pub details: Option<String>,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DatabaseHealth {
    pub database_path: String,
    pub schema_version: i32,
    pub integrity_ok: bool,
    pub integrity_message: String,
    pub foreign_keys_enabled: bool,
    pub document_count: i64,
    pub movement_log_count: i64,
    pub print_log_count: i64,
    pub sheet_source_count: i64,
    pub sync_log_count: i64,
}
