use chrono::Utc;
use rusqlite::{params, Connection};
use uuid::Uuid;

use crate::db::DbError;
use crate::models::{DatabaseHealth, Location};

pub fn get_database_health(
    conn: &Connection,
    database_path: &str,
) -> Result<DatabaseHealth, DbError> {
    let schema_version: i32 = conn
        .query_row(
            "SELECT COALESCE(MAX(version), 0) FROM schema_migrations",
            [],
            |row| row.get(0),
        )?;

    let integrity_message: String =
        conn.query_row("PRAGMA integrity_check;", [], |row| row.get(0))?;
    let integrity_ok = integrity_message.eq_ignore_ascii_case("ok");

    let fk_flag: i32 = conn.query_row("PRAGMA foreign_keys;", [], |row| row.get(0))?;

    let document_count: i64 =
        conn.query_row("SELECT COUNT(*) FROM documents", [], |row| row.get(0))?;
    let movement_log_count: i64 =
        conn.query_row("SELECT COUNT(*) FROM movement_logs", [], |row| row.get(0))?;
    let print_log_count: i64 =
        conn.query_row("SELECT COUNT(*) FROM print_logs", [], |row| row.get(0))?;
    let sheet_source_count: i64 = conn.query_row(
        "SELECT COUNT(*) FROM google_sheets_sources",
        [],
        |row| row.get(0),
    )?;
    let sync_log_count: i64 =
        conn.query_row("SELECT COUNT(*) FROM sync_logs", [], |row| row.get(0))?;

    Ok(DatabaseHealth {
        database_path: database_path.to_string(),
        schema_version,
        integrity_ok,
        integrity_message,
        foreign_keys_enabled: fk_flag == 1,
        document_count,
        movement_log_count,
        print_log_count,
        sheet_source_count,
        sync_log_count,
    })
}

pub fn get_setting(conn: &Connection, key: &str) -> Result<Option<String>, DbError> {
    let mut stmt = conn.prepare("SELECT value FROM app_settings WHERE key = ?1")?;
    let mut rows = stmt.query(params![key])?;
    if let Some(row) = rows.next()? {
        Ok(Some(row.get(0)?))
    } else {
        Ok(None)
    }
}

pub fn set_setting(conn: &Connection, key: &str, value: &str) -> Result<(), DbError> {
    let now = Utc::now().to_rfc3339();
    conn.execute(
        "INSERT INTO app_settings (key, value, updated_at)
         VALUES (?1, ?2, ?3)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at",
        params![key, value, now],
    )?;
    Ok(())
}

pub fn list_locations(conn: &Connection) -> Result<Vec<Location>, DbError> {
    let mut stmt = conn.prepare(
        "SELECT id, name, code, location_type, is_default, is_active, created_at, updated_at
         FROM locations
         WHERE is_active = 1
         ORDER BY is_default DESC, name ASC",
    )?;

    let rows = stmt.query_map([], |row| {
        Ok(Location {
            id: row.get(0)?,
            name: row.get(1)?,
            code: row.get(2)?,
            location_type: row.get(3)?,
            is_default: row.get::<_, i32>(4)? == 1,
            is_active: row.get::<_, i32>(5)? == 1,
            created_at: row.get(6)?,
            updated_at: row.get(7)?,
        })
    })?;

    let mut locations = Vec::new();
    for item in rows {
        locations.push(item?);
    }
    Ok(locations)
}

const MAX_AUDIT_LOG_ROWS: i64 = 2000;

pub fn append_audit_log(
    conn: &Connection,
    entity_type: &str,
    entity_id: &str,
    action: &str,
    actor: &str,
    details: Option<&str>,
) -> Result<(), DbError> {
    conn.execute(
        "INSERT INTO audit_logs (id, entity_type, entity_id, action, actor, details, created_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
        params![
            Uuid::new_v4().to_string(),
            entity_type,
            entity_id,
            action,
            actor,
            details,
            Utc::now().to_rfc3339()
        ],
    )?;

    // Rolling retention cap: keep the latest 2,000 entries (< 1 MB) so storage never grows unbounded
    let _ = conn.execute(
        "DELETE FROM audit_logs
         WHERE id NOT IN (
             SELECT id FROM audit_logs ORDER BY created_at DESC LIMIT ?1
         )",
        params![MAX_AUDIT_LOG_ROWS],
    );

    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::Database;

    #[test]
    fn migrations_create_schema_and_pass_integrity_check() {
        let db = Database::open_in_memory().expect("in-memory DB should open");
        let health = db
            .with_conn(|conn| get_database_health(conn, ":memory:"))
            .expect("health query should succeed");

        assert_eq!(health.schema_version, 2);
        assert!(health.integrity_ok);
        assert!(health.foreign_keys_enabled);
        assert_eq!(health.document_count, 0);
        assert_eq!(health.movement_log_count, 0);
        assert_eq!(health.print_log_count, 0);
    }

    #[test]
    fn duplicate_pr_number_is_rejected() {
        let db = Database::open_in_memory().unwrap();
        let now = Utc::now().to_rfc3339();

        db.with_conn(|conn| {
            conn.execute(
                "INSERT INTO documents (
                    id, pr_number, control_year, control_month, sequence_number,
                    requesting_office, particulars, barcode_value, status, created_at, updated_at
                 ) VALUES (?1, '26-01-001', 2026, 1, 1, 'Engineering', 'Supplies', '26-01-001', 'pending', ?2, ?2)",
                params![Uuid::new_v4().to_string(), now],
            )?;

            let dup = conn.execute(
                "INSERT INTO documents (
                    id, pr_number, control_year, control_month, sequence_number,
                    requesting_office, particulars, barcode_value, status, created_at, updated_at
                 ) VALUES (?1, '26-01-001', 2026, 1, 1, 'Engineering', 'Supplies', '26-01-001', 'pending', ?2, ?2)",
                params![Uuid::new_v4().to_string(), now],
            );

            assert!(dup.is_err(), "Duplicate PR number must fail UNIQUE constraint");
            Ok(())
        })
        .unwrap();
    }

    #[test]
    fn print_logs_and_movement_logs_are_independent() {
        let db = Database::open_in_memory().unwrap();
        let now = Utc::now().to_rfc3339();
        let doc_id = Uuid::new_v4().to_string();

        let health = db
            .with_conn(|conn| {
                conn.execute(
                    "INSERT INTO documents (
                        id, pr_number, control_year, control_month, sequence_number,
                        requesting_office, particulars, barcode_value, status, created_at, updated_at
                     ) VALUES (?1, '27-01-001', 2027, 1, 1, 'BAC', 'Printers', '27-01-001', 'pending', ?2, ?2)",
                    params![doc_id, now],
                )?;

                conn.execute(
                    "INSERT INTO print_logs (id, document_id, printed_at, printed_by, printer_name, print_type, print_result)
                     VALUES (?1, ?2, ?3, 'Admin', 'HP LaserJet', 'Original', 'success')",
                    params![Uuid::new_v4().to_string(), doc_id, now],
                )?;

                get_database_health(conn, ":memory:")
            })
            .unwrap();

        assert_eq!(health.document_count, 1);
        assert_eq!(health.print_log_count, 1);
        assert_eq!(health.movement_log_count, 0);
    }
}
