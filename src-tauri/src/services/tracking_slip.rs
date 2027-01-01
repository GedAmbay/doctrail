//! Dedicated Tracking Slip Generation & Local Code 128 Barcode Service.
//!
//! - Generates ISO/IEC 15417 Code 128 (Code Set B) barcodes completely locally (zero internet).
//! - Builds tracking slip payloads strictly from existing `documents` records (never duplicates records).
//! - Records print history in `print_logs`, strictly separated from `movement_logs`.

use chrono::Utc;
use rusqlite::{params, Connection};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

use crate::db::documents_repo::get_document_by_id;
use crate::db::repositories::{get_setting, set_setting};
use crate::db::DbError;
use crate::models::{Document, PrintLog};

// Standard Code 128 bar/space module patterns (values 0..=106).
// Each digit is the width (1..=4 modules) alternating Bar, Space, Bar, Space, Bar, Space
// (Stop code 106 has 7 elements ending with a 2-module termination bar).
const CODE128_PATTERNS: [&str; 107] = [
    "212222", "222122", "222221", "121223", "121322", "131222", "122213", "122312", "132212",
    "221213", "221312", "231212", "112232", "122132", "122231", "113222", "123122", "123221",
    "223211", "221132", "221231", "213212", "223112", "312131", "311222", "321122", "321221",
    "312212", "322112", "322211", "212123", "212321", "232121", "111323", "131123", "131321",
    "112313", "132113", "132311", "211313", "231113", "231311", "112133", "112331", "132131",
    "113123", "113321", "133121", "313121", "211331", "231131", "213113", "213311", "213131",
    "311123", "311321", "331121", "312113", "312311", "332111", "314111", "221411", "431111",
    "111224", "111422", "121124", "121421", "141122", "141221", "112214", "112412", "122114",
    "122411", "142112", "142211", "241211", "221114", "413111", "241112", "134111", "111242",
    "121142", "121241", "114212", "124112", "124211", "411212", "421112", "421211", "212141",
    "214121", "412121", "111143", "111341", "131141", "114113", "114311", "411113", "411311",
    "113141", "114131", "311141", "411131", "211412", "211214", "211232", "2331112",
];

const START_CODE_B: usize = 104;
const STOP_CODE: usize = 106;

/// Encodes an ASCII string (Code Set B: printable ASCII 32..=126) into a
/// vector of module widths (alternating bar, space, bar, space, ...).
pub fn encode_code128b_modules(value: &str) -> Result<Vec<u8>, String> {
    let trimmed = value.trim();
    if trimmed.is_empty() {
        return Err("Barcode value cannot be empty.".to_string());
    }

    let mut codes: Vec<usize> = Vec::with_capacity(trimmed.len() + 3);
    codes.push(START_CODE_B);

    let mut checksum: usize = START_CODE_B;
    for (idx, ch) in trimmed.chars().enumerate() {
        let ascii = ch as u32;
        if !(32..=126).contains(&ascii) {
            return Err(format!(
                "Character '{}' is not supported in Code 128B barcodes.",
                ch
            ));
        }
        let code_val = (ascii - 32) as usize;
        codes.push(code_val);
        checksum += code_val * (idx + 1);
    }

    codes.push(checksum % 103);
    codes.push(STOP_CODE);

    let mut modules = Vec::with_capacity(codes.len() * 6 + 1);
    for code in codes {
        for ch in CODE128_PATTERNS[code].chars() {
            modules.push((ch as u8) - b'0');
        }
    }

    Ok(modules)
}

/// Renders a spec-compliant Code 128B barcode as a crisp, self-contained SVG
/// with standard 10-module quiet zones on both sides.
pub fn encode_code128_svg(value: &str, bar_height: u32) -> Result<String, String> {
    let modules = encode_code128b_modules(value)?;
    let quiet_zone: u32 = 10;
    let total_symbol_modules: u32 = modules.iter().map(|&w| w as u32).sum();
    let total_width = total_symbol_modules + quiet_zone * 2;

    let mut rects = String::new();
    let mut x = quiet_zone;
    for (idx, &w) in modules.iter().enumerate() {
        let width = w as u32;
        if idx % 2 == 0 {
            // Even indices are dark bars
            rects.push_str(&format!(
                r##"<rect x="{x}" y="0" width="{width}" height="{bar_height}" fill="#000000"/>"##
            ));
        }
        x += width;
    }

    Ok(format!(
        r##"<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {total_width} {bar_height}" preserveAspectRatio="none" role="img" aria-label="Code 128 barcode for {value}"><rect width="{total_width}" height="{bar_height}" fill="#ffffff"/>{rects}</svg>"##
    ))
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TrackingSlipSettings {
    pub office_name: String,
    pub heading: String,
    pub paper_size: String,
    pub show_amount: bool,
    pub movement_rows: i32,
    pub footer_note: String,
    pub default_printer_name: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TrackingSlipData {
    pub document: Document,
    pub barcode_svg: String,
    pub next_print_type: String, // "Original" | "Reprint"
    pub previous_print_count: i64,
    pub settings: TrackingSlipSettings,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RecordPrintLogInput {
    pub document_id: String,
    pub printed_by: String,
    pub printer_name: String,
    pub print_result: Option<String>,
    pub error_message: Option<String>,
}

pub fn get_tracking_slip_settings(conn: &Connection) -> Result<TrackingSlipSettings, DbError> {
    let office_name = get_setting(conn, "office_name")?
        .unwrap_or_else(|| "Bids and Awards Committee (BAC) Office".to_string());
    let heading = get_setting(conn, "tracking_slip_heading")?
        .unwrap_or_else(|| "DOCUMENT TRACKING SLIP".to_string());
    let paper_size =
        get_setting(conn, "tracking_slip_paper_size")?.unwrap_or_else(|| "A4".to_string());
    let show_amount = get_setting(conn, "tracking_slip_show_amount")?
        .map(|v| v.eq_ignore_ascii_case("true"))
        .unwrap_or(true);
    let movement_rows = get_setting(conn, "tracking_slip_movement_rows")?
        .and_then(|v| v.parse::<i32>().ok())
        .unwrap_or(8)
        .clamp(4, 16);
    let footer_note = get_setting(conn, "tracking_slip_footer_note")?.unwrap_or_else(|| {
        "REMINDER: Do not detach this slip from the Purchase Request folder."
            .to_string()
    });
    let default_printer_name =
        get_setting(conn, "default_printer_name")?.unwrap_or_default();

    Ok(TrackingSlipSettings {
        office_name,
        heading,
        paper_size,
        show_amount,
        movement_rows,
        footer_note,
        default_printer_name,
    })
}

pub fn save_tracking_slip_settings(
    conn: &mut Connection,
    settings: &TrackingSlipSettings,
) -> Result<TrackingSlipSettings, DbError> {
    let tx = conn.transaction()?;
    set_setting(&tx, "office_name", settings.office_name.trim())?;
    set_setting(&tx, "tracking_slip_heading", settings.heading.trim())?;
    set_setting(&tx, "tracking_slip_paper_size", "A4")?;
    set_setting(
        &tx,
        "tracking_slip_show_amount",
        if settings.show_amount { "true" } else { "false" },
    )?;
    set_setting(
        &tx,
        "tracking_slip_movement_rows",
        &settings.movement_rows.clamp(4, 16).to_string(),
    )?;
    set_setting(&tx, "tracking_slip_footer_note", settings.footer_note.trim())?;
    set_setting(
        &tx,
        "default_printer_name",
        settings.default_printer_name.trim(),
    )?;
    tx.commit()?;

    get_tracking_slip_settings(conn)
}

pub fn build_tracking_slip_data(
    conn: &Connection,
    document_id: &str,
) -> Result<TrackingSlipData, DbError> {
    let document = get_document_by_id(conn, document_id)?
        .ok_or_else(|| DbError::Validation("Document not found.".to_string()))?;

    // Always encode the existing official barcode_value (never generate a new barcode)
    let barcode_svg = encode_code128_svg(&document.barcode_value, 64)
        .map_err(DbError::Validation)?;

    let previous_print_count: i64 = conn.query_row(
        "SELECT COUNT(*) FROM print_logs WHERE document_id = ?1 AND print_result = 'success'",
        params![document.id],
        |row| row.get(0),
    )?;

    let next_print_type = if previous_print_count == 0 {
        "Original".to_string()
    } else {
        "Reprint".to_string()
    };

    let settings = get_tracking_slip_settings(conn)?;

    Ok(TrackingSlipData {
        document,
        barcode_svg,
        next_print_type,
        previous_print_count,
        settings,
    })
}

/// Inserts a print log record into `print_logs` without touching `movement_logs`
/// or modifying the document's tracking state.
pub fn record_print_log(
    conn: &mut Connection,
    input: RecordPrintLogInput,
) -> Result<PrintLog, DbError> {
    let exists: bool = conn.query_row(
        "SELECT EXISTS(SELECT 1 FROM documents WHERE id = ?1)",
        params![input.document_id],
        |r| r.get(0),
    )?;
    if !exists {
        return Err(DbError::Validation("Document not found.".to_string()));
    }

    let previous_success_count: i64 = conn.query_row(
        "SELECT COUNT(*) FROM print_logs WHERE document_id = ?1 AND print_result = 'success'",
        params![input.document_id],
        |r| r.get(0),
    )?;

    let print_type = if previous_success_count == 0 {
        "Original".to_string()
    } else {
        "Reprint".to_string()
    };

    let print_result = match input.print_result.as_deref() {
        Some("failed") => "failed".to_string(),
        Some("cancelled") => "cancelled".to_string(),
        _ => "success".to_string(),
    };

    let id = Uuid::new_v4().to_string();
    let printed_at = Utc::now().to_rfc3339();
    let printed_by = if input.printed_by.trim().is_empty() {
        "BAC Staff".to_string()
    } else {
        input.printed_by.trim().to_string()
    };
    let printer_name = if input.printer_name.trim().is_empty() {
        "System Print Dialog".to_string()
    } else {
        input.printer_name.trim().to_string()
    };

    conn.execute(
        "INSERT INTO print_logs (
            id, document_id, printed_at, printed_by, printer_name,
            print_type, print_result, error_message
        ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)",
        params![
            id,
            input.document_id,
            printed_at,
            printed_by,
            printer_name,
            print_type,
            print_result,
            input.error_message
        ],
    )?;

    Ok(PrintLog {
        id,
        document_id: input.document_id,
        printed_at,
        printed_by,
        printer_name,
        print_type,
        print_result,
        error_message: input.error_message,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::documents_repo::{register_document, RegisterDocumentInput};
    use crate::db::Database;

    #[test]
    fn code128_generates_deterministic_valid_svg() {
        let svg1 = encode_code128_svg("26-01-001", 60).unwrap();
        let svg2 = encode_code128_svg("26-01-001", 60).unwrap();
        assert_eq!(svg1, svg2, "Reprinting must produce the exact same barcode");
        assert!(svg1.starts_with("<svg"));
        assert!(svg1.contains("26-01-001"));

        // Verify module count: Start(6) + 9 chars * 6 + Checksum(6) + Stop(7) = 73 elements
        let mods = encode_code128b_modules("26-01-001").unwrap();
        assert_eq!(mods.len(), 73);
    }

    #[test]
    fn print_logs_track_original_then_reprint_without_creating_movements() {
        let db = Database::open_in_memory().unwrap();
        db.with_conn(|conn| {
            let reg = register_document(
                conn,
                RegisterDocumentInput {
                    pr_number: "27-01-001".to_string(),
                    requesting_office: "Health Office".to_string(),
                    particulars: "Medical supplies".to_string(),
                    amount: Some(50000.0),
                    initial_location: None,
                    initial_holder: None,
                    registered_by: Some("Admin".to_string()),
                    source_sheet_id: None,
                    source_tab_name: None,
                    source_row_reference: None,
                },
            )?;

            let slip1 = build_tracking_slip_data(conn, &reg.document.id)?;
            assert_eq!(slip1.next_print_type, "Original");

            let log1 = record_print_log(
                conn,
                RecordPrintLogInput {
                    document_id: reg.document.id.clone(),
                    printed_by: "Maria".to_string(),
                    printer_name: "EPSON L3210".to_string(),
                    print_result: Some("success".to_string()),
                    error_message: None,
                },
            )?;
            assert_eq!(log1.print_type, "Original");

            let slip2 = build_tracking_slip_data(conn, &reg.document.id)?;
            assert_eq!(slip2.next_print_type, "Reprint");
            assert_eq!(slip2.barcode_svg, slip1.barcode_svg);

            let log2 = record_print_log(
                conn,
                RecordPrintLogInput {
                    document_id: reg.document.id.clone(),
                    printed_by: "Maria".to_string(),
                    printer_name: "EPSON L3210".to_string(),
                    print_result: Some("success".to_string()),
                    error_message: None,
                },
            )?;
            assert_eq!(log2.print_type, "Reprint");

            let movement_count: i64 = conn.query_row(
                "SELECT COUNT(*) FROM movement_logs WHERE document_id = ?1",
                params![reg.document.id],
                |r| r.get(0),
            )?;
            assert_eq!(movement_count, 0, "Printing must never create a movement log");

            Ok(())
        })
        .unwrap();
    }
}
