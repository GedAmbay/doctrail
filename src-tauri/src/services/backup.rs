//! SQLite Backup, Integrity Verification, and Safe Restore Service.
//!
//! - Stores backups in `%APPDATA%\DocTrail\backups\` (and supports exporting to USB drives).
//! - Uses `VACUUM INTO` for atomic, WAL-safe snapshots.
//! - Verifies every backup with `PRAGMA integrity_check` before restoring.
//! - Creates a pre-restore safety snapshot before overwriting the live database.

use std::fs;
use std::path::{Path, PathBuf};

use chrono::{DateTime, Local, Utc};
use rusqlite::Connection;
use serde::Serialize;

use crate::db::repositories::{append_audit_log, get_setting};
use crate::db::{default_backups_dir, Database, DbError};

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BackupFileInfo {
    pub file_name: String,
    pub full_path: String,
    pub size_bytes: u64,
    pub modified_at: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BackupOperationResult {
    pub success: bool,
    pub backup_path: String,
    pub size_bytes: u64,
    pub integrity_ok: bool,
    pub message: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RestoreOperationResult {
    pub success: bool,
    pub safety_backup_path: String,
    pub message: String,
}

/// Runs an automatic daily backup (`backup-YYYY-MM-DD.db`) if enabled in settings
/// and not yet created for today.
pub fn run_daily_auto_backup_if_needed(db: &Database) {
    let enabled = db
        .with_conn(|conn| get_setting(conn, "auto_backup_enabled"))
        .ok()
        .flatten()
        .map(|v| v.eq_ignore_ascii_case("true"))
        .unwrap_or(true);

    if !enabled {
        return;
    }

    let backups_dir = default_backups_dir();
    if fs::create_dir_all(&backups_dir).is_err() {
        return;
    }

    let today_name = format!("backup-{}.db", Local::now().format("%Y-%m-%d"));
    let target = backups_dir.join(today_name);
    if target.exists() {
        return;
    }

    let _ = create_backup_to_path(db, &target, "Automatic Daily Backup");
}

/// Creates a WAL-safe SQLite snapshot at `destination_path` using `VACUUM INTO`
/// and verifies it with `PRAGMA integrity_check`.
pub fn create_backup_to_path(
    db: &Database,
    destination_path: &Path,
    actor: &str,
) -> Result<BackupOperationResult, DbError> {
    if let Some(parent) = destination_path.parent() {
        fs::create_dir_all(parent)?;
    }

    if destination_path.exists() {
        fs::remove_file(destination_path)?;
    }

    let escaped = destination_path
        .to_string_lossy()
        .replace('\'', "''");

    db.with_conn(|conn| {
        conn.execute(&format!("VACUUM INTO '{escaped}'"), [])?;
        append_audit_log(
            conn,
            "database",
            "doctrail.db",
            "create_backup",
            actor,
            Some(&destination_path.to_string_lossy()),
        )?;
        Ok(())
    })?;

    let integrity_ok = verify_sqlite_file_integrity(destination_path)?;
    let size_bytes = fs::metadata(destination_path)?.len();

    Ok(BackupOperationResult {
        success: integrity_ok,
        backup_path: destination_path.to_string_lossy().to_string(),
        size_bytes,
        integrity_ok,
        message: if integrity_ok {
            format!(
                "Backup created and verified ({} KB).",
                (size_bytes + 1023) / 1024
            )
        } else {
            "Backup file was created but failed SQLite integrity verification.".to_string()
        },
    })
}

pub fn create_manual_backup(
    db: &Database,
    custom_dir: Option<&str>,
    actor: &str,
) -> Result<BackupOperationResult, DbError> {
    let dir = match custom_dir.map(str::trim).filter(|s| !s.is_empty()) {
        Some(custom) => PathBuf::from(custom),
        None => default_backups_dir(),
    };

    let filename = format!("backup-{}.db", Local::now().format("%Y-%m-%d-%H%M%S"));
    let target = dir.join(filename);
    create_backup_to_path(db, &target, actor)
}

pub fn list_backups() -> Result<Vec<BackupFileInfo>, DbError> {
    let dir = default_backups_dir();
    fs::create_dir_all(&dir)?;

    let mut files = Vec::new();
    for entry in fs::read_dir(&dir)? {
        let entry = entry?;
        let path = entry.path();
        if path.extension().and_then(|s| s.to_str()) != Some("db") {
            continue;
        }
        let meta = entry.metadata()?;
        let modified: DateTime<Utc> = meta
            .modified()
            .map(DateTime::<Utc>::from)
            .unwrap_or_else(|_| Utc::now());

        files.push(BackupFileInfo {
            file_name: entry.file_name().to_string_lossy().to_string(),
            full_path: path.to_string_lossy().to_string(),
            size_bytes: meta.len(),
            modified_at: modified.to_rfc3339(),
        });
    }

    files.sort_by(|a, b| b.modified_at.cmp(&a.modified_at));
    Ok(files)
}

pub fn verify_sqlite_file_integrity(path: &Path) -> Result<bool, DbError> {
    if !path.exists() {
        return Err(DbError::Validation(format!(
            "Backup file does not exist: {}",
            path.display()
        )));
    }
    let conn = Connection::open(path)?;
    let check: String = conn.query_row("PRAGMA integrity_check;", [], |r| r.get(0))?;
    Ok(check.eq_ignore_ascii_case("ok"))
}

/// Safely restores a verified backup into the live SQLite database using the
/// SQLite Online Backup API after creating a pre-restore safety snapshot.
pub fn restore_from_backup(
    db: &Database,
    backup_file_path: &str,
    actor: &str,
) -> Result<RestoreOperationResult, DbError> {
    let source_path = PathBuf::from(backup_file_path.trim());
    if !verify_sqlite_file_integrity(&source_path)? {
        return Err(DbError::Validation(
            "Selected backup file failed SQLite integrity check. Restore aborted.".to_string(),
        ));
    }

    // Create a pre-restore safety snapshot first
    let safety_name = format!(
        "pre-restore-{}.db",
        Local::now().format("%Y-%m-%d-%H%M%S")
    );
    let safety_path = default_backups_dir().join(safety_name);
    create_backup_to_path(db, &safety_path, actor)?;

    // Restore using rusqlite's Online Backup API into the live connection
    db.with_conn(|dest_conn| {
        let src_conn = Connection::open(&source_path)?;
        {
            let backup = rusqlite::backup::Backup::new(&src_conn, dest_conn)?;
            backup.run_to_completion(100, std::time::Duration::from_millis(10), None)?;
        }
        append_audit_log(
            dest_conn,
            "database",
            "doctrail.db",
            "restore_backup",
            actor,
            Some(&format!("Restored from {}", source_path.display())),
        )?;
        Ok(())
    })?;

    Ok(RestoreOperationResult {
        success: true,
        safety_backup_path: safety_path.to_string_lossy().to_string(),
        message: format!(
            "Database restored successfully from '{}'. A pre-restore safety backup was saved automatically.",
            source_path.display()
        ),
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::documents_repo::{register_document, RegisterDocumentInput};

    #[test]
    fn vacuum_backup_and_integrity_check_succeed() {
        let temp_dir = std::env::temp_dir().join(format!("doctrail-test-{}", uuid::Uuid::new_v4()));
        fs::create_dir_all(&temp_dir).unwrap();
        let db_path = temp_dir.join("live.db");
        let backup_path = temp_dir.join("snap.db");

        let db = Database::open_at(&db_path).unwrap();
        db.with_conn(|conn| {
            register_document(
                conn,
                RegisterDocumentInput {
                    pr_number: "26-01-001".to_string(),
                    requesting_office: "BAC".to_string(),
                    particulars: "Test backup".to_string(),
                    amount: Some(1000.0),
                    initial_location: None,
                    initial_holder: None,
                    registered_by: Some("Tester".to_string()),
                    source_sheet_id: None,
                    source_tab_name: None,
                    source_row_reference: None,
                },
            )?;
            Ok(())
        })
        .unwrap();

        let res = create_backup_to_path(&db, &backup_path, "Tester").unwrap();
        assert!(res.success);
        assert!(res.integrity_ok);
        assert!(res.size_bytes > 0);

        let _ = fs::remove_dir_all(&temp_dir);
    }
}
