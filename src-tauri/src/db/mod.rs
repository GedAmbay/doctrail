pub mod admin_repo;
pub mod documents_repo;
pub mod migrations;
pub mod repositories;

use std::fs;
use std::path::{Path, PathBuf};
use std::sync::Mutex;

use rusqlite::Connection;
use thiserror::Error;

#[derive(Debug, Error)]
pub enum DbError {
    #[error("Failed to create application data directory: {0}")]
    Io(#[from] std::io::Error),
    #[error("SQLite error: {0}")]
    Sqlite(#[from] rusqlite::Error),
    #[error("Database mutex lock poisoned")]
    LockPoisoned,
    #[error("Validation error: {0}")]
    Validation(String),
}

pub struct Database {
    conn: Mutex<Connection>,
    path: PathBuf,
}

impl Database {
    /// Opens (or creates) the permanent SQLite database at `%APPDATA%\DocTrail\database\doctrail.db`,
    /// configures SQLite PRAGMAs, and runs all pending schema migrations.
    pub fn open_default() -> Result<Self, DbError> {
        let path = default_database_path();
        Self::open_at(&path)
    }

    /// Opens (or creates) a SQLite database at a specific file path.
    pub fn open_at(path: &Path) -> Result<Self, DbError> {
        ensure_app_directories()?;

        if let Some(parent) = path.parent() {
            fs::create_dir_all(parent)?;
        }

        let mut conn = Connection::open(path)?;
        configure_connection(&conn)?;
        migrations::run_migrations(&mut conn)?;

        Ok(Self {
            conn: Mutex::new(conn),
            path: path.to_path_buf(),
        })
    }

    /// Opens an in-memory SQLite database with all migrations applied (for unit testing).
    #[cfg(test)]
    pub fn open_in_memory() -> Result<Self, DbError> {
        let mut conn = Connection::open_in_memory()?;
        configure_connection(&conn)?;
        migrations::run_migrations(&mut conn)?;

        Ok(Self {
            conn: Mutex::new(conn),
            path: PathBuf::from(":memory:"),
        })
    }

    pub fn path(&self) -> &Path {
        &self.path
    }

    pub fn with_conn<F, T>(&self, f: F) -> Result<T, DbError>
    where
        F: FnOnce(&mut Connection) -> Result<T, DbError>,
    {
        let mut guard = self.conn.lock().map_err(|_| DbError::LockPoisoned)?;
        f(&mut guard)
    }
}

fn configure_connection(conn: &Connection) -> Result<(), rusqlite::Error> {
    conn.execute_batch(
        "
        PRAGMA foreign_keys = ON;
        PRAGMA journal_mode = WAL;
        PRAGMA synchronous = NORMAL;
        PRAGMA busy_timeout = 5000;
        ",
    )
}

/// Returns `%APPDATA%\DocTrail` on Windows (falls back to `.doctrail` if unset).
pub fn app_data_root() -> PathBuf {
    std::env::var_os("APPDATA")
        .map(PathBuf::from)
        .unwrap_or_else(|| PathBuf::from("."))
        .join("DocTrail")
}

/// Returns `%APPDATA%\DocTrail\database\doctrail.db`.
pub fn default_database_path() -> PathBuf {
    app_data_root().join("database").join("doctrail.db")
}

/// Returns `%APPDATA%\DocTrail\backups`.
pub fn default_backups_dir() -> PathBuf {
    app_data_root().join("backups")
}

/// Returns `%APPDATA%\DocTrail\logs`.
pub fn default_logs_dir() -> PathBuf {
    app_data_root().join("logs")
}

fn ensure_app_directories() -> Result<(), std::io::Error> {
    let root = app_data_root();
    fs::create_dir_all(root.join("database"))?;
    fs::create_dir_all(root.join("backups"))?;
    fs::create_dir_all(root.join("logs"))?;
    Ok(())
}
