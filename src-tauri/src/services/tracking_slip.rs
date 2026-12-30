//! Dedicated Tracking Slip Generation, Local Code 128 Barcode, & Windows Printing Service.
//!
//! - Generates ISO/IEC 15417 Code 128 (Code Set B) barcodes completely locally (zero internet).
//! - Builds tracking slip payloads strictly from existing `documents` records (never duplicates records).
//! - Discovers Windows printers and supports direct A4 printing via Windows Print Spooler.
//! - Records print history in `print_logs`, strictly separated from `movement_logs`.

use std::process::Command;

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

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct WindowsPrinterInfo {
    pub name: String,
    pub is_default: bool,
    pub status: String,
    pub driver_name: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PrintLogItem {
    pub id: String,
    pub document_id: String,
    pub pr_number: String,
    pub requesting_office: String,
    pub printed_at: String,
    pub printed_by: String,
    pub printer_name: String,
    pub print_type: String,
    pub print_result: String,
    pub error_message: Option<String>,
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

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DirectPrintInput {
    pub document_ids: Vec<String>,
    pub printer_name: String,
    pub printed_by: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DirectPrintResult {
    pub success: bool,
    pub printed_count: usize,
    pub printer_name: String,
    pub message: String,
    pub logs: Vec<PrintLog>,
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
        "Attach this slip to the Purchase Request folder. Scan the barcode on every IN/OUT handover."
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

pub fn list_print_logs(
    conn: &Connection,
    document_id: Option<&str>,
    limit: i64,
) -> Result<Vec<PrintLogItem>, DbError> {
    let lim = limit.clamp(1, 500);
    let mut items = Vec::new();

    if let Some(doc_id) = document_id.filter(|s| !s.trim().is_empty()) {
        let mut stmt = conn.prepare(
            "SELECT p.id, p.document_id, d.pr_number, d.requesting_office,
                    p.printed_at, p.printed_by, p.printer_name,
                    p.print_type, p.print_result, p.error_message
             FROM print_logs p
             INNER JOIN documents d ON d.id = p.document_id
             WHERE p.document_id = ?1
             ORDER BY p.printed_at DESC
             LIMIT ?2",
        )?;
        let rows = stmt.query_map(params![doc_id, lim], map_print_log_item)?;
        for row in rows {
            items.push(row?);
        }
    } else {
        let mut stmt = conn.prepare(
            "SELECT p.id, p.document_id, d.pr_number, d.requesting_office,
                    p.printed_at, p.printed_by, p.printer_name,
                    p.print_type, p.print_result, p.error_message
             FROM print_logs p
             INNER JOIN documents d ON d.id = p.document_id
             ORDER BY p.printed_at DESC
             LIMIT ?1",
        )?;
        let rows = stmt.query_map(params![lim], map_print_log_item)?;
        for row in rows {
            items.push(row?);
        }
    }

    Ok(items)
}

fn map_print_log_item(row: &rusqlite::Row<'_>) -> Result<PrintLogItem, rusqlite::Error> {
    Ok(PrintLogItem {
        id: row.get(0)?,
        document_id: row.get(1)?,
        pr_number: row.get(2)?,
        requesting_office: row.get(3)?,
        printed_at: row.get(4)?,
        printed_by: row.get(5)?,
        printer_name: row.get(6)?,
        print_type: row.get(7)?,
        print_result: row.get(8)?,
        error_message: row.get(9)?,
    })
}

/// Discovers installed Windows printers via built-in Windows PowerShell WMI/PrintManagement.
pub fn list_windows_printers() -> Result<Vec<WindowsPrinterInfo>, String> {
    #[cfg(target_os = "windows")]
    {
        let script = r#"
            $printers = Get-CimInstance Win32_Printer | Select-Object Name, Default, PrinterStatus, DriverName
            if ($null -eq $printers) { '[]' } else { @($printers) | ConvertTo-Json -Compress }
        "#;

        let output = Command::new("powershell")
            .args(["-NoProfile", "-NonInteractive", "-Command", script])
            .output()
            .map_err(|e| format!("Failed to query Windows printers: {e}"))?;

        if !output.status.success() {
            let err = String::from_utf8_lossy(&output.stderr);
            return Err(format!("Windows printer discovery failed: {err}"));
        }

        let stdout = String::from_utf8_lossy(&output.stdout).trim().to_string();
        if stdout.is_empty() || stdout == "[]" {
            return Ok(Vec::new());
        }

        #[derive(Deserialize)]
        #[serde(rename_all = "PascalCase")]
        struct RawPrinter {
            name: String,
            default: Option<bool>,
            printer_status: Option<u32>,
            driver_name: Option<String>,
        }

        let parsed: Vec<RawPrinter> = if stdout.starts_with('[') {
            serde_json::from_str(&stdout).unwrap_or_default()
        } else {
            serde_json::from_str::<RawPrinter>(&stdout)
                .map(|p| vec![p])
                .unwrap_or_default()
        };

        Ok(parsed
            .into_iter()
            .map(|p| WindowsPrinterInfo {
                name: p.name,
                is_default: p.default.unwrap_or(false),
                status: match p.printer_status.unwrap_or(3) {
                    3 => "Ready".to_string(),
                    4 => "Printing".to_string(),
                    5 => "Warmup".to_string(),
                    _ => "Available".to_string(),
                },
                driver_name: p.driver_name.unwrap_or_default(),
            })
            .collect())
    }

    #[cfg(not(target_os = "windows"))]
    {
        Ok(Vec::new())
    }
}

/// Sends one or more A4 tracking slips directly to a selected Windows printer
/// using .NET `System.Drawing.Printing.PrintDocument` (offline, zero extra binaries)
/// and logs each print job to `print_logs`.
pub fn direct_print_tracking_slips(
    conn: &mut Connection,
    input: DirectPrintInput,
) -> Result<DirectPrintResult, DbError> {
    if input.document_ids.is_empty() {
        return Err(DbError::Validation(
            "Select at least one document to print.".to_string(),
        ));
    }
    if input.printer_name.trim().is_empty() {
        return Err(DbError::Validation(
            "Please select a Windows printer.".to_string(),
        ));
    }

    let mut slips = Vec::with_capacity(input.document_ids.len());
    for doc_id in &input.document_ids {
        slips.push(build_tracking_slip_data(conn, doc_id)?);
    }

    #[derive(Serialize)]
    struct PrintJobSlip {
        office_name: String,
        heading: String,
        pr_number: String,
        barcode_modules: Vec<u8>,
        requesting_office: String,
        particulars: String,
        amount_text: String,
        registered_date: String,
        print_type: String,
        movement_rows: i32,
        footer_note: String,
    }

    let mut payload_slips = Vec::with_capacity(slips.len());
    for slip in &slips {
        let modules = encode_code128b_modules(&slip.document.barcode_value)
            .map_err(DbError::Validation)?;
        let amount_text = if slip.settings.show_amount {
            slip.document
                .amount
                .map(|a| format!("PHP {:.2}", a))
                .unwrap_or_else(|| "N/A".to_string())
        } else {
            String::new()
        };

        payload_slips.push(PrintJobSlip {
            office_name: slip.settings.office_name.clone(),
            heading: slip.settings.heading.clone(),
            pr_number: slip.document.pr_number.clone(),
            barcode_modules: modules,
            requesting_office: slip.document.requesting_office.clone(),
            particulars: slip.document.particulars.clone(),
            amount_text,
            registered_date: slip.document.created_at.chars().take(10).collect(),
            print_type: slip.next_print_type.clone(),
            movement_rows: slip.settings.movement_rows,
            footer_note: slip.settings.footer_note.clone(),
        });
    }

    let temp_json_path = std::env::temp_dir().join(format!(
        "doctrail-print-job-{}.json",
        Uuid::new_v4()
    ));
    let json_bytes = serde_json::to_vec(&payload_slips)
        .map_err(|e| DbError::Validation(format!("Failed to serialize print job: {e}")))?;
    std::fs::write(&temp_json_path, json_bytes)?;

    let print_outcome = invoke_windows_direct_print(&input.printer_name, &temp_json_path);
    let _ = std::fs::remove_file(&temp_json_path);

    let (result_status, error_msg) = match print_outcome {
        Ok(()) => ("success".to_string(), None),
        Err(err) => ("failed".to_string(), Some(err)),
    };

    let mut logs = Vec::with_capacity(slips.len());
    for slip in &slips {
        let log = record_print_log(
            conn,
            RecordPrintLogInput {
                document_id: slip.document.id.clone(),
                printed_by: input.printed_by.clone(),
                printer_name: input.printer_name.clone(),
                print_result: Some(result_status.clone()),
                error_message: error_msg.clone(),
            },
        )?;
        logs.push(log);
    }

    if let Some(err) = error_msg {
        return Ok(DirectPrintResult {
            success: false,
            printed_count: 0,
            printer_name: input.printer_name,
            message: err,
            logs,
        });
    }

    Ok(DirectPrintResult {
        success: true,
        printed_count: slips.len(),
        printer_name: input.printer_name.clone(),
        message: format!(
            "Sent {} A4 tracking slip(s) directly to '{}'.",
            slips.len(),
            input.printer_name
        ),
        logs,
    })
}

fn invoke_windows_direct_print(
    printer_name: &str,
    payload_path: &std::path::Path,
) -> Result<(), String> {
    #[cfg(target_os = "windows")]
    {
        let escaped_printer = printer_name.replace('\'', "''");
        let escaped_path = payload_path.to_string_lossy().replace('\'', "''");

        let ps_script = format!(
            r#"
Add-Type -AssemblyName System.Drawing
$jsonText = Get-Content -LiteralPath '{escaped_path}' -Raw -Encoding UTF8
$parsed = $jsonText | ConvertFrom-Json
$slips = @($parsed)
$script:idx = 0

$pd = New-Object System.Drawing.Printing.PrintDocument
$pd.PrinterSettings.PrinterName = '{escaped_printer}'
if (-not $pd.PrinterSettings.IsValid) {{
    throw "Printer '{escaped_printer}' is not valid or unavailable."
}}
$pd.DocumentName = "DocTrail Tracking Slip"
$a4 = New-Object System.Drawing.Printing.PaperSize("A4", 827, 1169)
$pd.DefaultPageSettings.PaperSize = $a4
$pd.DefaultPageSettings.Margins = New-Object System.Drawing.Printing.Margins(50, 50, 50, 50)

$pd.add_PrintPage({{
    param($sender, $e)
    $g = $e.Graphics
    $s = $slips[$script:idx]
    $left = 55
    $right = 772
    $width = $right - $left
    $y = 55

    $fOrg = New-Object System.Drawing.Font("Segoe UI", 11, [System.Drawing.FontStyle]::Bold)
    $fHead = New-Object System.Drawing.Font("Segoe UI", 15, [System.Drawing.FontStyle]::Bold)
    $fLabel = New-Object System.Drawing.Font("Segoe UI", 8.5, [System.Drawing.FontStyle]::Bold)
    $fVal = New-Object System.Drawing.Font("Segoe UI", 9.5)
    $fMono = New-Object System.Drawing.Font("Consolas", 12, [System.Drawing.FontStyle]::Bold)
    $fSmall = New-Object System.Drawing.Font("Segoe UI", 8)
    $pen = New-Object System.Drawing.Pen([System.Drawing.Color]::Black, 1)
    $penThin = New-Object System.Drawing.Pen([System.Drawing.Color]::Gray, 0.75)

    $sfCenter = New-Object System.Drawing.StringFormat
    $sfCenter.Alignment = [System.Drawing.StringAlignment]::Center

    $g.DrawString($s.office_name, $fOrg, [System.Drawing.Brushes]::Black, (New-Object System.Drawing.RectangleF($left, $y, $width, 22)), $sfCenter)
    $y += 22
    $g.DrawString($s.heading, $fHead, [System.Drawing.Brushes]::Black, (New-Object System.Drawing.RectangleF($left, $y, $width, 28)), $sfCenter)
    $y += 30
    if ($s.print_type -eq "Reprint") {{
        $g.DrawString("REPRINT COPY", $fLabel, [System.Drawing.Brushes]::DarkRed, (New-Object System.Drawing.RectangleF($left, $y, $width, 16)), $sfCenter)
        $y += 18
    }}
    $g.DrawLine($pen, $left, $y, $right, $y)
    $y += 12

    # Code 128 Barcode centered
    $totalMods = 0
    foreach ($m in $s.barcode_modules) {{ $totalMods += [int]$m }}
    $modW = [Math]::Min(2.4, ($width - 120.0) / [Math]::Max(1, $totalMods))
    $bcW = $totalMods * $modW
    $bx = $left + ($width - $bcW) / 2.0
    $bcH = 56
    for ($i = 0; $i -lt $s.barcode_modules.Count; $i++) {{
        $mw = [double]$s.barcode_modules[$i] * $modW
        if (($i % 2) -eq 0) {{
            $g.FillRectangle([System.Drawing.Brushes]::Black, [float]$bx, [float]$y, [float]$mw, [float]$bcH)
        }}
        $bx += $mw
    }}
    $y += $bcH + 4
    $g.DrawString("PR NO.: " + $s.pr_number, $fMono, [System.Drawing.Brushes]::Black, (New-Object System.Drawing.RectangleF($left, $y, $width, 22)), $sfCenter)
    $y += 28

    # Metadata Box
    $metaTop = $y
    $g.DrawRectangle($pen, $left, $metaTop, $width, 125)
    $g.DrawString("Requesting Office:", $fLabel, [System.Drawing.Brushes]::Black, $left + 8, $y + 8)
    $g.DrawString($s.requesting_office, $fVal, [System.Drawing.Brushes]::Black, $left + 135, $y + 8)
    $g.DrawString("Date Registered:", $fLabel, [System.Drawing.Brushes]::Black, $left + 470, $y + 8)
    $g.DrawString($s.registered_date, $fVal, [System.Drawing.Brushes]::Black, $left + 585, $y + 8)
    $y += 30
    $g.DrawLine($penThin, $left, $y, $right, $y)

    if ($s.amount_text -ne "") {{
        $g.DrawString("Amount:", $fLabel, [System.Drawing.Brushes]::Black, $left + 8, $y + 6)
        $g.DrawString($s.amount_text, $fVal, [System.Drawing.Brushes]::Black, $left + 135, $y + 6)
        $y += 26
        $g.DrawLine($penThin, $left, $y, $right, $y)
    }}

    $g.DrawString("Particulars / Purpose:", $fLabel, [System.Drawing.Brushes]::Black, $left + 8, $y + 6)
    $g.DrawString($s.particulars, $fVal, [System.Drawing.Brushes]::Black, (New-Object System.Drawing.RectangleF($left + 8, $y + 22, $width - 16, 44)))
    $y = $metaTop + 140

    # Movement Table
    $g.DrawString("DOCUMENT MOVEMENT & ROUTING LOG", $fLabel, [System.Drawing.Brushes]::Black, $left, $y)
    $y += 18
    $cols = @(95, 130, 125, 125, 110, 132)
    $headers = @("Date / Time", "Office / Destination", "Released By", "Received By", "Signature", "Remarks")
    $rowH = 54
    $cx = $left
    $g.FillRectangle([System.Drawing.Brushes]::WhiteSmoke, $left, $y, $width, 24)
    $g.DrawRectangle($pen, $left, $y, $width, 24)
    for ($c = 0; $c -lt $cols.Count; $c++) {{
        $g.DrawString($headers[$c], $fLabel, [System.Drawing.Brushes]::Black, $cx + 4, $y + 5)
        if ($c -gt 0) {{ $g.DrawLine($pen, $cx, $y, $cx, $y + 24) }}
        $cx += $cols[$c]
    }}
    $y += 24

    $rowsCount = [Math]::Min(12, [Math]::Max(4, [int]$s.movement_rows))
    for ($r = 0; $r -lt $rowsCount; $r++) {{
        $g.DrawRectangle($pen, $left, $y, $width, $rowH)
        $cx = $left
        for ($c = 1; $c -lt $cols.Count; $c++) {{
            $cx += $cols[$c - 1]
            $g.DrawLine($penThin, $cx, $y, $cx, $y + $rowH)
        }}
        $y += $rowH
    }}

    $y += 14
    $g.DrawString($s.footer_note, $fSmall, [System.Drawing.Brushes]::DimGray, (New-Object System.Drawing.RectangleF($left, $y, $width, 32)))

    $script:idx++
    $e.HasMorePages = ($script:idx -lt $slips.Count)
}})

$pd.Print()
"#
        );

        let output = Command::new("powershell")
            .args(["-NoProfile", "-NonInteractive", "-Command", &ps_script])
            .output()
            .map_err(|e| format!("Failed to invoke Windows printing service: {e}"))?;

        if !output.status.success() {
            let stderr = String::from_utf8_lossy(&output.stderr).trim().to_string();
            return Err(if stderr.is_empty() {
                "Windows printing failed.".to_string()
            } else {
                stderr
            });
        }

        Ok(())
    }

    #[cfg(not(target_os = "windows"))]
    {
        let _ = (printer_name, payload_path);
        Err("Direct Windows printing is only available on Windows.".to_string())
    }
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
