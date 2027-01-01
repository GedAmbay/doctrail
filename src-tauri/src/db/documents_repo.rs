use chrono::Utc;
use rusqlite::{params, params_from_iter, types::Value, Connection};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

use crate::db::{repositories::append_audit_log, DbError};
use crate::models::{Document, MovementLog};
use crate::validation::parse_pr_number;

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RegisterDocumentInput {
    pub pr_number: String,
    pub requesting_office: String,
    pub particulars: String,
    pub amount: Option<f64>,
    pub initial_location: Option<String>,
    pub initial_holder: Option<String>,
    pub registered_by: Option<String>,
    pub source_sheet_id: Option<String>,
    pub source_tab_name: Option<String>,
    pub source_row_reference: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RegisterDocumentResult {
    pub created: bool,
    pub duplicate: bool,
    pub document: Document,
    pub message: String,
}

#[derive(Debug, Clone, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct ListDocumentsQuery {
    pub search: Option<String>,
    pub control_year: Option<i32>,
    pub control_month: Option<i32>,
    pub status: Option<String>,
    pub location: Option<String>,
    pub date_from: Option<String>,
    pub date_to: Option<String>,
    pub sort_by: Option<String>,
    pub sort_dir: Option<String>,
    pub page: Option<i64>,
    pub page_size: Option<i64>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PagedDocuments {
    pub items: Vec<Document>,
    pub total: i64,
    pub page: i64,
    pub page_size: i64,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DocumentDetail {
    pub document: Document,
    pub movements: Vec<MovementLog>,
    pub print_count: i64,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RecordMovementInput {
    pub document_id: String,
    pub movement_type: String, // "IN" | "OUT"
    pub origin: String,
    pub destination: String,
    pub released_by: String,
    pub received_by: String,
    pub remarks: Option<String>,
    pub recorded_by: String,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct VoidMovementInput {
    pub movement_id: String,
    pub reason: String,
    pub corrected_by: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MovementHistoryItem {
    pub id: String,
    pub document_id: String,
    pub pr_number: String,
    pub requesting_office: String,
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

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ArchiveYearSummary {
    pub control_year: i32,
    pub total_documents: i64,
    pub currently_out: i64,
    pub received_in: i64,
    pub pending: i64,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DashboardSummary {
    pub total_documents: i64,
    pub currently_out: i64,
    pub received_returned: i64,
    pub pending_in_process: i64,
    pub recently_updated: i64,
    pub documents_outside: Vec<Document>,
    pub latest_registered: Vec<Document>,
    pub recent_movements: Vec<MovementHistoryItem>,
}

fn map_document_row(row: &rusqlite::Row<'_>) -> Result<Document, rusqlite::Error> {
    Ok(Document {
        id: row.get(0)?,
        pr_number: row.get(1)?,
        control_year: row.get(2)?,
        control_month: row.get(3)?,
        sequence_number: row.get(4)?,
        requesting_office: row.get(5)?,
        particulars: row.get(6)?,
        amount: row.get(7)?,
        barcode_value: row.get(8)?,
        source_sheet_id: row.get(9)?,
        source_tab_name: row.get(10)?,
        source_row_reference: row.get(11)?,
        last_synced_at: row.get(12)?,
        current_location_id: row.get(13)?,
        current_location_name: row.get(14)?,
        current_holder_id: row.get(15)?,
        current_holder_name: row.get(16)?,
        status: row.get(17)?,
        registered_by: row.get(18)?,
        created_at: row.get(19)?,
        updated_at: row.get(20)?,
    })
}

const DOC_SELECT_COLS: &str = "
    id, pr_number, control_year, control_month, sequence_number,
    requesting_office, particulars, amount, barcode_value,
    source_sheet_id, source_tab_name, source_row_reference, last_synced_at,
    current_location_id, current_location_name, current_holder_id, current_holder_name,
    status, registered_by, created_at, updated_at
";

pub fn get_document_by_id(conn: &Connection, id: &str) -> Result<Option<Document>, DbError> {
    let sql = format!("SELECT {DOC_SELECT_COLS} FROM documents WHERE id = ?1");
    let mut stmt = conn.prepare(&sql)?;
    let mut rows = stmt.query(params![id])?;
    if let Some(row) = rows.next()? {
        Ok(Some(map_document_row(row)?))
    } else {
        Ok(None)
    }
}

pub fn find_document_by_pr_or_barcode(
    conn: &Connection,
    code: &str,
) -> Result<Option<Document>, DbError> {
    let trimmed = code.trim();
    if trimmed.is_empty() {
        return Ok(None);
    }
    let sql = format!(
        "SELECT {DOC_SELECT_COLS} FROM documents
         WHERE LOWER(pr_number) = LOWER(?1) OR LOWER(barcode_value) = LOWER(?1)
         LIMIT 1"
    );
    let mut stmt = conn.prepare(&sql)?;
    let mut rows = stmt.query(params![trimmed])?;
    if let Some(row) = rows.next()? {
        Ok(Some(map_document_row(row)?))
    } else {
        Ok(None)
    }
}

pub fn register_document(
    conn: &mut Connection,
    input: RegisterDocumentInput,
) -> Result<RegisterDocumentResult, DbError> {
    let parsed = parse_pr_number(&input.pr_number)
        .map_err(|e| DbError::Validation(e.to_string()))?;

    let requesting_office = input.requesting_office.trim().to_string();
    let particulars = input.particulars.trim().to_string();
    if requesting_office.is_empty() {
        return Err(DbError::Validation(
            "Requesting office is required.".to_string(),
        ));
    }
    if particulars.is_empty() {
        return Err(DbError::Validation(
            "Particulars / purpose is required.".to_string(),
        ));
    }

    // Check for duplicate PR number across all years before inserting.
    if let Some(existing) = find_document_by_pr_or_barcode(conn, &parsed.canonical)? {
        return Ok(RegisterDocumentResult {
            created: false,
            duplicate: true,
            document: existing,
            message: format!(
                "PR {} is already registered. Duplicate document and barcode creation prevented.",
                parsed.canonical
            ),
        });
    }

    let now = Utc::now().to_rfc3339();
    let doc_id = Uuid::new_v4().to_string();
    let location_name = input
        .initial_location
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .unwrap_or("BAC Office")
        .to_string();
    let holder_name = input
        .initial_holder
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .unwrap_or("BAC Secretariat")
        .to_string();
    let registered_by = input
        .registered_by
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .unwrap_or("BAC Staff")
        .to_string();

    let tx = conn.transaction()?;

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
            NULL, ?14, NULL, ?15,
            'pending', ?16, ?17, ?17
        )",
        params![
            doc_id,
            parsed.canonical,
            parsed.control_year,
            parsed.control_month,
            parsed.sequence_number,
            requesting_office,
            particulars,
            input.amount,
            parsed.canonical,
            input.source_sheet_id,
            input.source_tab_name,
            input.source_row_reference,
            if input.source_sheet_id.is_some() {
                Some(now.clone())
            } else {
                None
            },
            location_name,
            holder_name,
            registered_by,
            now
        ],
    )?;

    append_audit_log(
        &tx,
        "document",
        &doc_id,
        "register",
        &registered_by,
        Some(&format!("Registered PR {}", parsed.canonical)),
    )?;

    tx.commit()?;

    let doc = get_document_by_id(conn, &doc_id)?
        .ok_or_else(|| DbError::Validation("Document not found after insert".to_string()))?;

    Ok(RegisterDocumentResult {
        created: true,
        duplicate: false,
        document: doc,
        message: format!("PR {} registered successfully.", parsed.canonical),
    })
}

pub fn list_documents(
    conn: &Connection,
    query: &ListDocumentsQuery,
) -> Result<PagedDocuments, DbError> {
    let mut where_clauses: Vec<String> = Vec::new();
    let mut values: Vec<Value> = Vec::new();

    if let Some(search) = query.search.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
        let pattern = format!("%{}%", search.to_lowercase());
        let idx = values.len() + 1;
        where_clauses.push(format!(
            "(LOWER(pr_number) LIKE ?{idx}
              OR LOWER(requesting_office) LIKE ?{idx}
              OR LOWER(particulars) LIKE ?{idx}
              OR LOWER(current_location_name) LIKE ?{idx}
              OR LOWER(current_holder_name) LIKE ?{idx})"
        ));
        values.push(Value::Text(pattern));
    }

    if let Some(year) = query.control_year {
        let idx = values.len() + 1;
        where_clauses.push(format!("control_year = ?{idx}"));
        values.push(Value::Integer(year as i64));
    }

    if let Some(month) = query.control_month {
        let idx = values.len() + 1;
        where_clauses.push(format!("control_month = ?{idx}"));
        values.push(Value::Integer(month as i64));
    }

    if let Some(status) = query.status.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
        let idx = values.len() + 1;
        where_clauses.push(format!("status = ?{idx}"));
        values.push(Value::Text(status.to_lowercase()));
    }

    if let Some(loc) = query.location.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
        let idx = values.len() + 1;
        where_clauses.push(format!("LOWER(current_location_name) LIKE ?{idx}"));
        values.push(Value::Text(format!("%{}%", loc.to_lowercase())));
    }

    if let Some(date_from) = query.date_from.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
        let idx = values.len() + 1;
        where_clauses.push(format!("substr(created_at, 1, 10) >= ?{idx}"));
        values.push(Value::Text(date_from.to_string()));
    }

    if let Some(date_to) = query.date_to.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
        let idx = values.len() + 1;
        where_clauses.push(format!("substr(created_at, 1, 10) <= ?{idx}"));
        values.push(Value::Text(date_to.to_string()));
    }

    let where_sql = if where_clauses.is_empty() {
        String::new()
    } else {
        format!("WHERE {}", where_clauses.join(" AND "))
    };

    let count_sql = format!("SELECT COUNT(*) FROM documents {where_sql}");
    let total: i64 = conn.query_row(&count_sql, params_from_iter(values.iter()), |row| row.get(0))?;

    let order_col = match query.sort_by.as_deref() {
        Some("prNumber") => "control_year, control_month, sequence_number",
        Some("requestingOffice") => "requesting_office",
        Some("amount") => "COALESCE(amount, 0)",
        Some("status") => "status",
        Some("createdAt") => "created_at",
        _ => "updated_at",
    };

    let order_dir = match query.sort_dir.as_deref() {
        Some("asc") => "ASC",
        _ => "DESC",
    };

    let page = query.page.unwrap_or(1).max(1);
    let page_size = query.page_size.unwrap_or(20).clamp(5, 100);
    let offset = (page - 1) * page_size;

    let limit_idx = values.len() + 1;
    let offset_idx = values.len() + 2;
    let mut query_values = values;
    query_values.push(Value::Integer(page_size));
    query_values.push(Value::Integer(offset));

    let list_sql = format!(
        "SELECT {DOC_SELECT_COLS} FROM documents {where_sql}
         ORDER BY {order_col} {order_dir}
         LIMIT ?{limit_idx} OFFSET ?{offset_idx}"
    );

    let mut stmt = conn.prepare(&list_sql)?;
    let rows = stmt.query_map(params_from_iter(query_values.iter()), map_document_row)?;

    let mut items = Vec::new();
    for item in rows {
        items.push(item?);
    }

    Ok(PagedDocuments {
        items,
        total,
        page,
        page_size,
    })
}

pub fn get_document_detail(conn: &Connection, document_id: &str) -> Result<DocumentDetail, DbError> {
    let document = get_document_by_id(conn, document_id)?
        .ok_or_else(|| DbError::Validation("Document not found.".to_string()))?;

    let mut stmt = conn.prepare(
        "SELECT id, document_id, movement_type, origin, destination,
                released_by, received_by, remarks, recorded_by,
                is_voided, corrects_movement_id, created_at
         FROM movement_logs
         WHERE document_id = ?1
         ORDER BY created_at DESC",
    )?;

    let rows = stmt.query_map(params![document_id], |row| {
        Ok(MovementLog {
            id: row.get(0)?,
            document_id: row.get(1)?,
            movement_type: row.get(2)?,
            origin: row.get(3)?,
            destination: row.get(4)?,
            released_by: row.get(5)?,
            received_by: row.get(6)?,
            remarks: row.get(7)?,
            recorded_by: row.get(8)?,
            is_voided: row.get::<_, i32>(9)? == 1,
            corrects_movement_id: row.get(10)?,
            created_at: row.get(11)?,
        })
    })?;

    let mut movements = Vec::new();
    for row in rows {
        movements.push(row?);
    }

    let print_count: i64 = conn.query_row(
        "SELECT COUNT(*) FROM print_logs WHERE document_id = ?1",
        params![document_id],
        |row| row.get(0),
    )?;

    Ok(DocumentDetail {
        document,
        movements,
        print_count,
    })
}

/// Atomically appends an IN/OUT movement record and updates the document's
/// current location, holder, and status in a single SQLite transaction.
pub fn record_movement(
    conn: &mut Connection,
    input: RecordMovementInput,
) -> Result<DocumentDetail, DbError> {
    let movement_type = input.movement_type.trim().to_uppercase();
    if movement_type != "IN" && movement_type != "OUT" {
        return Err(DbError::Validation(
            "Movement type must be IN or OUT.".to_string(),
        ));
    }

    let origin = input.origin.trim().to_string();
    let destination = input.destination.trim().to_string();
    let released_by = input.released_by.trim().to_string();
    let received_by = input.received_by.trim().to_string();
    let recorded_by = input.recorded_by.trim().to_string();

    if destination.is_empty() {
        return Err(DbError::Validation(
            "Destination office or supplier is required.".to_string(),
        ));
    }
    if movement_type == "OUT" && released_by.is_empty() {
        return Err(DbError::Validation(
            "Released By is required when recording an OUT movement.".to_string(),
        ));
    }
    if movement_type == "IN" && received_by.is_empty() {
        return Err(DbError::Validation(
            "Received By is required when recording an IN movement.".to_string(),
        ));
    }

    let new_status = if movement_type == "OUT" { "out" } else { "in" };
    let now = Utc::now().to_rfc3339();
    let movement_id = Uuid::new_v4().to_string();
    let remarks = input
        .remarks
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(String::from);

    let effective_holder = if movement_type == "IN" {
        received_by.clone()
    } else if !received_by.is_empty() {
        received_by.clone()
    } else {
        destination.clone()
    };

    let effective_location = if movement_type == "IN" {
        origin.clone()
    } else {
        destination.clone()
    };

    let actor = if !recorded_by.is_empty() {
        recorded_by.clone()
    } else if !released_by.is_empty() {
        released_by.clone()
    } else if !received_by.is_empty() {
        received_by.clone()
    } else {
        "BAC Staff".to_string()
    };

    let tx = conn.transaction()?;

    // Ensure document exists
    let exists: bool = tx.query_row(
        "SELECT EXISTS(SELECT 1 FROM documents WHERE id = ?1)",
        params![input.document_id],
        |row| row.get(0),
    )?;
    if !exists {
        return Err(DbError::Validation("Document not found.".to_string()));
    }

    tx.execute(
        "INSERT INTO movement_logs (
            id, document_id, movement_type, origin, destination,
            released_by, received_by, remarks, recorded_by,
            is_voided, corrects_movement_id, created_at
        ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, 0, NULL, ?10)",
        params![
            movement_id,
            input.document_id,
            movement_type,
            origin,
            destination,
            released_by,
            received_by,
            remarks,
            actor,
            now
        ],
    )?;

    tx.execute(
        "UPDATE documents
         SET current_location_name = ?1,
             current_holder_name = ?2,
             status = ?3,
             updated_at = ?4
         WHERE id = ?5",
        params![effective_location, effective_holder, new_status, now, input.document_id],
    )?;

    append_audit_log(
        &tx,
        "movement",
        &movement_id,
        &format!("record_{}", new_status),
        &actor,
        Some(&format!("{} -> {} ({})", origin, destination, movement_type)),
    )?;

    tx.commit()?;

    get_document_detail(conn, &input.document_id)
}

/// Non-destructive voiding of an erroneous movement log.
/// Retains the original record (`is_voided = 1`), appends a `VOID` entry
/// referencing the original movement, and restores the document's current
/// location/holder/status from the latest remaining active movement.
pub fn void_movement(
    conn: &mut Connection,
    input: VoidMovementInput,
) -> Result<DocumentDetail, DbError> {
    let reason = input.reason.trim().to_string();
    let corrected_by = input.corrected_by.trim().to_string();
    if reason.is_empty() {
        return Err(DbError::Validation(
            "A correction/void reason is required.".to_string(),
        ));
    }
    if corrected_by.is_empty() {
        return Err(DbError::Validation(
            "Name of the employee recording the void is required.".to_string(),
        ));
    }

    let now = Utc::now().to_rfc3339();
    let void_id = Uuid::new_v4().to_string();

    let tx = conn.transaction()?;

    let (document_id, orig_type, orig_origin, orig_dest, already_voided): (
        String,
        String,
        String,
        String,
        i32,
    ) = tx
        .query_row(
            "SELECT document_id, movement_type, origin, destination, is_voided
             FROM movement_logs WHERE id = ?1",
            params![input.movement_id],
            |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?, row.get(3)?, row.get(4)?)),
        )
        .map_err(|_| DbError::Validation("Movement record not found.".to_string()))?;

    if already_voided == 1 {
        return Err(DbError::Validation(
            "This movement record has already been voided.".to_string(),
        ));
    }
    if orig_type == "VOID" {
        return Err(DbError::Validation(
            "Cannot void a VOID entry.".to_string(),
        ));
    }

    // Mark original as voided (never delete!)
    tx.execute(
        "UPDATE movement_logs SET is_voided = 1 WHERE id = ?1",
        params![input.movement_id],
    )?;

    // Append VOID record referencing original movement
    tx.execute(
        "INSERT INTO movement_logs (
            id, document_id, movement_type, origin, destination,
            released_by, received_by, remarks, recorded_by,
            is_voided, corrects_movement_id, created_at
        ) VALUES (?1, ?2, 'VOID', ?3, ?4, ?5, ?5, ?6, ?5, 0, ?7, ?8)",
        params![
            void_id,
            document_id,
            orig_origin,
            orig_dest,
            corrected_by,
            format!("Voided {orig_type} movement: {reason}"),
            input.movement_id,
            now
        ],
    )?;

    // Recalculate current location/holder/status from latest active IN/OUT movement
    let latest_active: Option<(String, String, String)> = {
        let mut stmt = tx.prepare(
            "SELECT movement_type, destination, received_by
             FROM movement_logs
             WHERE document_id = ?1 AND is_voided = 0 AND movement_type IN ('IN', 'OUT')
             ORDER BY created_at DESC
             LIMIT 1",
        )?;
        let mut rows = stmt.query(params![document_id])?;
        if let Some(r) = rows.next()? {
            Some((r.get(0)?, r.get(1)?, r.get(2)?))
        } else {
            None
        }
    };

    if let Some((mtype, dest, holder)) = latest_active {
        let status = if mtype == "OUT" { "out" } else { "in" };
        tx.execute(
            "UPDATE documents
             SET current_location_name = ?1,
                 current_holder_name = ?2,
                 status = ?3,
                 updated_at = ?4
             WHERE id = ?5",
            params![dest, holder, status, now, document_id],
        )?;
    } else {
        tx.execute(
            "UPDATE documents
             SET current_location_name = 'BAC Office',
                 current_holder_name = 'BAC Secretariat',
                 status = 'pending',
                 updated_at = ?1
             WHERE id = ?2",
            params![now, document_id],
        )?;
    }

    append_audit_log(
        &tx,
        "movement",
        &input.movement_id,
        "void_movement",
        &corrected_by,
        Some(&reason),
    )?;

    tx.commit()?;

    get_document_detail(conn, &document_id)
}

pub fn list_movement_history(
    conn: &Connection,
    search: Option<&str>,
    movement_type: Option<&str>,
    limit: i64,
) -> Result<Vec<MovementHistoryItem>, DbError> {
    let mut where_clauses = Vec::new();
    let mut values: Vec<Value> = Vec::new();

    if let Some(q) = search.map(str::trim).filter(|s| !s.is_empty()) {
        let idx = values.len() + 1;
        where_clauses.push(format!(
            "(LOWER(d.pr_number) LIKE ?{idx}
              OR LOWER(d.requesting_office) LIKE ?{idx}
              OR LOWER(m.origin) LIKE ?{idx}
              OR LOWER(m.destination) LIKE ?{idx}
              OR LOWER(m.released_by) LIKE ?{idx}
              OR LOWER(m.received_by) LIKE ?{idx})"
        ));
        values.push(Value::Text(format!("%{}%", q.to_lowercase())));
    }

    if let Some(mt) = movement_type.map(str::trim).filter(|s| !s.is_empty()) {
        let idx = values.len() + 1;
        where_clauses.push(format!("m.movement_type = ?{idx}"));
        values.push(Value::Text(mt.to_uppercase()));
    }

    let where_sql = if where_clauses.is_empty() {
        String::new()
    } else {
        format!("WHERE {}", where_clauses.join(" AND "))
    };

    let limit_idx = values.len() + 1;
    values.push(Value::Integer(limit.clamp(1, 500)));

    let sql = format!(
        "SELECT m.id, m.document_id, d.pr_number, d.requesting_office,
                m.movement_type, m.origin, m.destination,
                m.released_by, m.received_by, m.remarks, m.recorded_by,
                m.is_voided, m.corrects_movement_id, m.created_at
         FROM movement_logs m
         INNER JOIN documents d ON d.id = m.document_id
         {where_sql}
         ORDER BY m.created_at DESC
         LIMIT ?{limit_idx}"
    );

    let mut stmt = conn.prepare(&sql)?;
    let rows = stmt.query_map(params_from_iter(values.iter()), |row| {
        Ok(MovementHistoryItem {
            id: row.get(0)?,
            document_id: row.get(1)?,
            pr_number: row.get(2)?,
            requesting_office: row.get(3)?,
            movement_type: row.get(4)?,
            origin: row.get(5)?,
            destination: row.get(6)?,
            released_by: row.get(7)?,
            received_by: row.get(8)?,
            remarks: row.get(9)?,
            recorded_by: row.get(10)?,
            is_voided: row.get::<_, i32>(11)? == 1,
            corrects_movement_id: row.get(12)?,
            created_at: row.get(13)?,
        })
    })?;

    let mut items = Vec::new();
    for item in rows {
        items.push(item?);
    }
    Ok(items)
}

pub fn list_archive_years(conn: &Connection) -> Result<Vec<ArchiveYearSummary>, DbError> {
    let mut stmt = conn.prepare(
        "SELECT
            control_year,
            COUNT(*) AS total_documents,
            SUM(CASE WHEN status = 'out' THEN 1 ELSE 0 END) AS currently_out,
            SUM(CASE WHEN status = 'in' THEN 1 ELSE 0 END) AS received_in,
            SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) AS pending
         FROM documents
         GROUP BY control_year
         ORDER BY control_year DESC",
    )?;

    let rows = stmt.query_map([], |row| {
        Ok(ArchiveYearSummary {
            control_year: row.get(0)?,
            total_documents: row.get(1)?,
            currently_out: row.get(2)?,
            received_in: row.get(3)?,
            pending: row.get(4)?,
        })
    })?;

    let mut years = Vec::new();
    for row in rows {
        years.push(row?);
    }
    Ok(years)
}

pub fn get_dashboard_summary(conn: &Connection) -> Result<DashboardSummary, DbError> {
    let total_documents: i64 =
        conn.query_row("SELECT COUNT(*) FROM documents", [], |r| r.get(0))?;
    let currently_out: i64 = conn.query_row(
        "SELECT COUNT(*) FROM documents WHERE status = 'out'",
        [],
        |r| r.get(0),
    )?;
    let received_returned: i64 = conn.query_row(
        "SELECT COUNT(*) FROM documents WHERE status IN ('in', 'completed')",
        [],
        |r| r.get(0),
    )?;
    let pending_in_process: i64 = conn.query_row(
        "SELECT COUNT(*) FROM documents WHERE status IN ('pending', 'attention')",
        [],
        |r| r.get(0),
    )?;

    let seven_days_ago = (Utc::now() - chrono::Duration::days(7)).to_rfc3339();
    let recently_updated: i64 = conn.query_row(
        "SELECT COUNT(*) FROM documents WHERE updated_at >= ?1",
        params![seven_days_ago],
        |r| r.get(0),
    )?;

    let outside_sql = format!(
        "SELECT {DOC_SELECT_COLS} FROM documents WHERE status = 'out' ORDER BY updated_at DESC LIMIT 8"
    );
    let mut outside_stmt = conn.prepare(&outside_sql)?;
    let documents_outside = outside_stmt
        .query_map([], map_document_row)?
        .collect::<Result<Vec<_>, _>>()?;

    let latest_sql = format!(
        "SELECT {DOC_SELECT_COLS} FROM documents ORDER BY created_at DESC LIMIT 8"
    );
    let mut latest_stmt = conn.prepare(&latest_sql)?;
    let latest_registered = latest_stmt
        .query_map([], map_document_row)?
        .collect::<Result<Vec<_>, _>>()?;

    let recent_movements = list_movement_history(conn, None, None, 10)?;

    Ok(DashboardSummary {
        total_documents,
        currently_out,
        received_returned,
        pending_in_process,
        recently_updated,
        documents_outside,
        latest_registered,
        recent_movements,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::Database;

    #[test]
    fn register_detects_duplicate_and_tracks_movements_atomically() {
        let db = Database::open_in_memory().unwrap();

        db.with_conn(|conn| {
            let first = register_document(
                conn,
                RegisterDocumentInput {
                    pr_number: "27-01-001".to_string(),
                    requesting_office: "Municipal Engineering Office".to_string(),
                    particulars: "Office equipment".to_string(),
                    amount: Some(25000.0),
                    initial_location: None,
                    initial_holder: None,
                    registered_by: Some("Maria".to_string()),
                    source_sheet_id: None,
                    source_tab_name: None,
                    source_row_reference: None,
                },
            )?;
            assert!(first.created);
            assert!(!first.duplicate);

            // Duplicate attempt returns existing record without creating a second one
            let dup = register_document(
                conn,
                RegisterDocumentInput {
                    pr_number: "27-01-001".to_string(),
                    requesting_office: "Municipal Engineering Office".to_string(),
                    particulars: "Office equipment".to_string(),
                    amount: Some(25000.0),
                    initial_location: None,
                    initial_holder: None,
                    registered_by: Some("Maria".to_string()),
                    source_sheet_id: None,
                    source_tab_name: None,
                    source_row_reference: None,
                },
            )?;
            assert!(!dup.created);
            assert!(dup.duplicate);
            assert_eq!(dup.document.id, first.document.id);

            // Record OUT movement
            let after_out = record_movement(
                conn,
                RecordMovementInput {
                    document_id: first.document.id.clone(),
                    movement_type: "OUT".to_string(),
                    origin: "BAC Office".to_string(),
                    destination: "Budget Office".to_string(),
                    released_by: "Maria".to_string(),
                    received_by: "Juan".to_string(),
                    remarks: Some("For funding verification".to_string()),
                    recorded_by: "Maria".to_string(),
                },
            )?;
            assert_eq!(after_out.document.status, "out");
            assert_eq!(after_out.document.current_location_name, "Budget Office");
            assert_eq!(after_out.document.current_holder_name, "Juan");
            assert_eq!(after_out.movements.len(), 1);

            // Void movement — original retained, document restored to pending/BAC Office
            let orig_movement_id = after_out.movements[0].id.clone();
            let after_void = void_movement(
                conn,
                VoidMovementInput {
                    movement_id: orig_movement_id,
                    reason: "Wrong destination selected".to_string(),
                    corrected_by: "Admin".to_string(),
                },
            )?;
            assert_eq!(after_void.document.status, "pending");
            assert_eq!(after_void.document.current_location_name, "BAC Office");
            assert_eq!(after_void.movements.len(), 2);
            assert!(after_void.movements.iter().any(|m| m.is_voided));
            assert!(after_void.movements.iter().any(|m| m.movement_type == "VOID"));

            Ok(())
        })
        .unwrap();
    }
}
