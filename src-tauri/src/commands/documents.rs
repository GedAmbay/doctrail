use tauri::State;

use crate::db::documents_repo::{
    self, ArchiveYearSummary, DashboardSummary, DocumentDetail, ListDocumentsQuery,
    MovementHistoryItem, PagedDocuments, RecordMovementInput, RegisterDocumentInput,
    RegisterDocumentResult, VoidMovementInput,
};
use crate::db::Database;
use crate::models::Document;

#[tauri::command]
pub fn register_document(
    db: State<'_, Database>,
    input: RegisterDocumentInput,
) -> Result<RegisterDocumentResult, String> {
    db.with_conn(|conn| documents_repo::register_document(conn, input))
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn list_documents(
    db: State<'_, Database>,
    query: Option<ListDocumentsQuery>,
) -> Result<PagedDocuments, String> {
    let q = query.unwrap_or_default();
    db.with_conn(|conn| documents_repo::list_documents(conn, &q))
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn get_document_detail(
    db: State<'_, Database>,
    document_id: String,
) -> Result<DocumentDetail, String> {
    db.with_conn(|conn| documents_repo::get_document_detail(conn, &document_id))
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn find_document_by_barcode(
    db: State<'_, Database>,
    code: String,
) -> Result<Option<Document>, String> {
    db.with_conn(|conn| documents_repo::find_document_by_pr_or_barcode(conn, &code))
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn record_movement(
    db: State<'_, Database>,
    input: RecordMovementInput,
) -> Result<DocumentDetail, String> {
    db.with_conn(|conn| documents_repo::record_movement(conn, input))
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn void_movement(
    db: State<'_, Database>,
    input: VoidMovementInput,
) -> Result<DocumentDetail, String> {
    db.with_conn(|conn| documents_repo::void_movement(conn, input))
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn list_movement_history(
    db: State<'_, Database>,
    search: Option<String>,
    movement_type: Option<String>,
    limit: Option<i64>,
) -> Result<Vec<MovementHistoryItem>, String> {
    db.with_conn(|conn| {
        documents_repo::list_movement_history(
            conn,
            search.as_deref(),
            movement_type.as_deref(),
            limit.unwrap_or(100),
        )
    })
    .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn list_archive_years(db: State<'_, Database>) -> Result<Vec<ArchiveYearSummary>, String> {
    db.with_conn(|conn| documents_repo::list_archive_years(conn))
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn get_dashboard_summary(db: State<'_, Database>) -> Result<DashboardSummary, String> {
    db.with_conn(|conn| documents_repo::get_dashboard_summary(conn))
        .map_err(|e| e.to_string())
}
