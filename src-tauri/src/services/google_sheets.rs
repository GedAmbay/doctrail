//! Dedicated Google Sheets PR Control Integration Service.
//!
//! Responsibilities (implemented in Step 5):
//! - Google OAuth 2.0 authentication with Windows Credential Manager token storage
//! - Spreadsheet discovery & selection using immutable Google Spreadsheet IDs
//! - Worksheet/tab & column mapping management
//! - Controlled PR synchronization into SQLite with duplicate detection
//! - Change-review workflow (never silently overwrites local document records)
//! - Sync history & error logging (`sync_logs`)
