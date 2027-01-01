use chrono::Utc;
use rusqlite::{params, Connection};

use crate::db::DbError;

struct Migration {
    version: i32,
    name: &'static str,
    sql: &'static str,
}

const MIGRATIONS: &[Migration] = &[Migration {
    version: 1,
    name: "0001_initial_schema",
    sql: r#"
        -- Users (single-computer BAC office accounts)
        CREATE TABLE IF NOT EXISTS users (
            id TEXT PRIMARY KEY,
            username TEXT NOT NULL UNIQUE,
            full_name TEXT NOT NULL,
            role TEXT NOT NULL CHECK (role IN ('admin', 'employee')),
            password_hash TEXT NOT NULL,
            is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL
        );

        -- Locations (BAC office, requesting offices, document destinations)
        CREATE TABLE IF NOT EXISTS locations (
            id TEXT PRIMARY KEY,
            name TEXT NOT NULL UNIQUE,
            code TEXT,
            location_type TEXT NOT NULL DEFAULT 'office'
                CHECK (location_type IN ('bac_office', 'requesting_office', 'destination', 'office')),
            is_default INTEGER NOT NULL DEFAULT 0 CHECK (is_default IN (0, 1)),
            is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL
        );

        -- Google Sheets PR Control Sources (identified by immutable Google Spreadsheet ID)
        CREATE TABLE IF NOT EXISTS google_sheets_sources (
            id TEXT PRIMARY KEY,
            spreadsheet_id TEXT NOT NULL UNIQUE,
            display_name TEXT NOT NULL,
            control_year INTEGER NOT NULL CHECK (control_year >= 2000 AND control_year <= 2100),
            status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'archived', 'future')),
            default_tab_name TEXT,
            last_synced_at TEXT,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL
        );

        -- Configurable worksheet/tab and column mappings per Google Sheets source
        CREATE TABLE IF NOT EXISTS google_sheets_mappings (
            id TEXT PRIMARY KEY,
            source_id TEXT NOT NULL,
            tab_name TEXT NOT NULL,
            header_row INTEGER NOT NULL DEFAULT 1 CHECK (header_row >= 1),
            data_start_row INTEGER NOT NULL DEFAULT 2 CHECK (data_start_row >= 1),
            pr_number_col TEXT NOT NULL,
            requesting_office_col TEXT,
            particulars_col TEXT,
            amount_col TEXT,
            date_col TEXT,
            status_col TEXT,
            remarks_col TEXT,
            is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL,
            UNIQUE (source_id, tab_name),
            FOREIGN KEY (source_id) REFERENCES google_sheets_sources(id) ON DELETE CASCADE
        );

        -- Master Purchase Request (PR) Documents
        CREATE TABLE IF NOT EXISTS documents (
            id TEXT PRIMARY KEY,
            pr_number TEXT NOT NULL UNIQUE,
            control_year INTEGER NOT NULL CHECK (control_year >= 2000 AND control_year <= 2100),
            control_month INTEGER NOT NULL CHECK (control_month BETWEEN 1 AND 12),
            sequence_number INTEGER NOT NULL CHECK (sequence_number >= 1),
            requesting_office TEXT NOT NULL DEFAULT '',
            particulars TEXT NOT NULL DEFAULT '',
            amount REAL,
            barcode_value TEXT NOT NULL UNIQUE,
            source_sheet_id TEXT,
            source_tab_name TEXT,
            source_row_reference TEXT,
            last_synced_at TEXT,
            current_location_id TEXT,
            current_location_name TEXT NOT NULL DEFAULT '',
            current_holder_id TEXT,
            current_holder_name TEXT NOT NULL DEFAULT '',
            status TEXT NOT NULL DEFAULT 'pending'
                CHECK (status IN ('pending', 'in', 'out', 'completed', 'archived', 'attention')),
            registered_by TEXT,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL,
            FOREIGN KEY (current_location_id) REFERENCES locations(id) ON DELETE SET NULL,
            FOREIGN KEY (current_holder_id) REFERENCES users(id) ON DELETE SET NULL
        );

        -- Append-only Physical Document Movement History (strictly separate from print_logs)
        CREATE TABLE IF NOT EXISTS movement_logs (
            id TEXT PRIMARY KEY,
            document_id TEXT NOT NULL,
            movement_type TEXT NOT NULL CHECK (movement_type IN ('IN', 'OUT', 'CORRECTION', 'VOID')),
            origin TEXT NOT NULL DEFAULT '',
            destination TEXT NOT NULL DEFAULT '',
            released_by TEXT NOT NULL DEFAULT '',
            received_by TEXT NOT NULL DEFAULT '',
            remarks TEXT,
            recorded_by TEXT NOT NULL,
            is_voided INTEGER NOT NULL DEFAULT 0 CHECK (is_voided IN (0, 1)),
            corrects_movement_id TEXT,
            created_at TEXT NOT NULL,
            FOREIGN KEY (document_id) REFERENCES documents(id) ON DELETE RESTRICT,
            FOREIGN KEY (corrects_movement_id) REFERENCES movement_logs(id) ON DELETE RESTRICT
        );

        -- Tracking Slip Print History (strictly separate from movement_logs)
        CREATE TABLE IF NOT EXISTS print_logs (
            id TEXT PRIMARY KEY,
            document_id TEXT NOT NULL,
            printed_at TEXT NOT NULL,
            printed_by TEXT NOT NULL,
            printer_name TEXT NOT NULL,
            print_type TEXT NOT NULL CHECK (print_type IN ('Original', 'Reprint')),
            print_result TEXT NOT NULL DEFAULT 'success'
                CHECK (print_result IN ('success', 'failed', 'cancelled')),
            error_message TEXT,
            FOREIGN KEY (document_id) REFERENCES documents(id) ON DELETE RESTRICT
        );

        -- Google Sheets Synchronization History & Error Logs
        CREATE TABLE IF NOT EXISTS sync_logs (
            id TEXT PRIMARY KEY,
            source_id TEXT,
            spreadsheet_id TEXT,
            tab_name TEXT,
            started_at TEXT NOT NULL,
            completed_at TEXT,
            status TEXT NOT NULL CHECK (status IN ('running', 'success', 'partial', 'failed', 'offline')),
            records_scanned INTEGER NOT NULL DEFAULT 0,
            records_imported INTEGER NOT NULL DEFAULT 0,
            duplicates_detected INTEGER NOT NULL DEFAULT 0,
            changes_flagged INTEGER NOT NULL DEFAULT 0,
            error_message TEXT,
            triggered_by TEXT,
            FOREIGN KEY (source_id) REFERENCES google_sheets_sources(id) ON DELETE SET NULL
        );

        -- Application Settings (office name, tracking slip layout, default printer, backup prefs)
        CREATE TABLE IF NOT EXISTS app_settings (
            key TEXT PRIMARY KEY,
            value TEXT NOT NULL,
            updated_at TEXT NOT NULL
        );

        -- User Activity & Correction Audit Logs
        CREATE TABLE IF NOT EXISTS audit_logs (
            id TEXT PRIMARY KEY,
            entity_type TEXT NOT NULL,
            entity_id TEXT NOT NULL,
            action TEXT NOT NULL,
            actor TEXT NOT NULL,
            details TEXT,
            created_at TEXT NOT NULL
        );

        -- Performance Indexes
        CREATE INDEX IF NOT EXISTS idx_documents_year_month
            ON documents (control_year, control_month, sequence_number);
        CREATE INDEX IF NOT EXISTS idx_documents_status
            ON documents (status);
        CREATE INDEX IF NOT EXISTS idx_documents_source_sheet
            ON documents (source_sheet_id);
        CREATE INDEX IF NOT EXISTS idx_documents_location
            ON documents (current_location_id);
        CREATE INDEX IF NOT EXISTS idx_movement_logs_document_created
            ON movement_logs (document_id, created_at DESC);
        CREATE INDEX IF NOT EXISTS idx_print_logs_document_printed
            ON print_logs (document_id, printed_at DESC);
        CREATE INDEX IF NOT EXISTS idx_sync_logs_source_started
            ON sync_logs (source_id, started_at DESC);
        CREATE INDEX IF NOT EXISTS idx_audit_logs_entity_created
            ON audit_logs (entity_type, entity_id, created_at DESC);
    "#,
},
Migration {
    version: 2,
    name: "0002_sync_change_reviews",
    sql: r#"
        -- Pending Google Sheets metadata changes requiring user review (never silently overwrite)
        CREATE TABLE IF NOT EXISTS sync_change_reviews (
            id TEXT PRIMARY KEY,
            document_id TEXT NOT NULL,
            source_id TEXT,
            sync_log_id TEXT,
            pr_number TEXT NOT NULL,
            source_row_reference TEXT,
            incoming_requesting_office TEXT NOT NULL DEFAULT '',
            incoming_particulars TEXT NOT NULL DEFAULT '',
            incoming_amount REAL,
            current_requesting_office TEXT NOT NULL DEFAULT '',
            current_particulars TEXT NOT NULL DEFAULT '',
            current_amount REAL,
            status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
            reviewed_by TEXT,
            reviewed_at TEXT,
            created_at TEXT NOT NULL,
            FOREIGN KEY (document_id) REFERENCES documents(id) ON DELETE CASCADE,
            FOREIGN KEY (source_id) REFERENCES google_sheets_sources(id) ON DELETE SET NULL,
            FOREIGN KEY (sync_log_id) REFERENCES sync_logs(id) ON DELETE SET NULL
        );

        CREATE INDEX IF NOT EXISTS idx_sync_change_reviews_status
            ON sync_change_reviews (status, created_at DESC);
        CREATE INDEX IF NOT EXISTS idx_sync_change_reviews_document
            ON sync_change_reviews (document_id);
    "#,
}];

/// Runs all unapplied migrations inside transactions and seeds essential
/// non-document application defaults (office location and settings).
pub fn run_migrations(conn: &mut Connection) -> Result<(), DbError> {
    conn.execute_batch(
        "
        CREATE TABLE IF NOT EXISTS schema_migrations (
            version INTEGER PRIMARY KEY,
            name TEXT NOT NULL,
            applied_at TEXT NOT NULL
        );
        ",
    )?;

    for migration in MIGRATIONS {
        let already_applied: bool = conn.query_row(
            "SELECT EXISTS(SELECT 1 FROM schema_migrations WHERE version = ?1)",
            params![migration.version],
            |row| row.get(0),
        )?;

        if !already_applied {
            let tx = conn.transaction()?;
            tx.execute_batch(migration.sql)?;
            tx.execute(
                "INSERT INTO schema_migrations (version, name, applied_at) VALUES (?1, ?2, ?3)",
                params![migration.version, migration.name, Utc::now().to_rfc3339()],
            )?;
            tx.commit()?;
        }
    }

    seed_essential_defaults(conn)?;
    Ok(())
}

/// Seeds only essential system configuration (never sample PR documents).
fn seed_essential_defaults(conn: &mut Connection) -> Result<(), DbError> {
    let now = Utc::now().to_rfc3339();
    let tx = conn.transaction()?;

    tx.execute(
        "INSERT OR IGNORE INTO locations (id, name, code, location_type, is_default, is_active, created_at, updated_at)
         VALUES (?1, ?2, ?3, 'bac_office', 1, 1, ?4, ?4)",
        params!["loc-bac-office", "BAC Office", "BAC", now],
    )?;

    let default_settings = [
        ("office_name", "Bids and Awards Committee (BAC) Office"),
        ("default_location_id", "loc-bac-office"),
        ("tracking_slip_heading", "DOCUMENT TRACKING SLIP"),
        ("tracking_slip_paper_size", "A4"),
        ("tracking_slip_show_amount", "true"),
        ("tracking_slip_movement_rows", "8"),
        ("auto_backup_enabled", "true"),
    ];

    for (key, value) in default_settings {
        tx.execute(
            "INSERT OR IGNORE INTO app_settings (key, value, updated_at) VALUES (?1, ?2, ?3)",
            params![key, value, now],
        )?;
    }

    // Restore original capitalization for accounts created before case-sensitive usernames
    tx.execute(
        "UPDATE users
         SET username = full_name
         WHERE username = LOWER(full_name) AND username != full_name",
        [],
    )?;

    tx.commit()?;
    Ok(())
}
