# DocTrail — Development & Architecture Guide

DocTrail is a standalone Windows desktop application for the Bids and Awards Committee (BAC) office to track the physical movement, custody, barcode-assisted scanning, and tracking-slip printing of Purchase Requests (PRs), synchronized with official annual **Google Sheets** PR Control spreadsheets.

---

## 1. Architecture Overview

DocTrail follows a **local-first, offline-capable desktop architecture**:

- **Desktop Framework:** Tauri 2 (Windows MSI / NSIS installer)
- **Frontend:** React 19 + TypeScript (strict) + Vite + Tailwind CSS + Lucide React
- **Backend:** Rust (`src-tauri/`) with modular commands, repositories, and dedicated services
- **Local Database:** SQLite (bundled via `rusqlite`), stored permanently in `%APPDATA%\DocTrail\database\doctrail.db` so application updates never delete or overwrite records
- **External PR Control Source:** Native **Google Sheets API** via OAuth 2.0 (replaces the earlier Excel VBA / local HTTP bridge concept)
- **Printing & Barcodes:** Local **Code 128** barcode generation and **A4 Tracking Slip** printing via Windows printer services (works completely offline)

### Key Architectural Principles

1. **Google Sheets is the official source of PR numbers (`YY-MM-001`):**
   - Examples: `26-01-001`, `26-01-002`, `26-02-001`, `27-01-001`.
   - DocTrail never independently generates or modifies official PR numbers.
   - Spreadsheets are identified permanently by immutable **Google Spreadsheet IDs**, not by display name.
   - Multiple annual spreadsheets are supported concurrently (e.g., `PR Control 2026 — Archived`, `PR Control 2027 — Active`, `PR Control 2028 — Future`).
2. **Offline-First Local Operations:**
   - All normal daily tracking (document lookup, USB barcode scanning, IN/OUT movement recording, tracking slip preview & printing, reports, archives) runs locally against SQLite with **no internet required**.
   - Internet is only required when synchronizing with Google Sheets. If offline, DocTrail displays a clear connection state and lets the user retry later.
3. **No Silent Overwrites:**
   - When a synced Google Sheets record changes upstream, DocTrail flags it for review instead of silently overwriting local document records, preserving full tracking history.
4. **Strict Separation of Movement History and Print History:**
   - `movement_logs` is append-only custody history (IN / OUT).
   - `print_logs` tracks Original and Reprint tracking-slip jobs.
   - Printing or reprinting never creates a document movement, never duplicates a document record, and never generates a new barcode.
5. **Future Next.js Procurement System Compatibility:**
   - Business logic and database access are isolated from the UI layer.
   - Stable UUID primary keys and clean SQLite schema design allow future migration to PostgreSQL or integration with a Next.js procurement system.

---

## 2. Project Directory Structure

```text
doctrail/
├── DEVELOPMENT.md
├── index.html
├── package.json
├── tsconfig.json
├── vite.config.ts
├── src/
│   ├── App.tsx
│   ├── main.tsx
│   ├── index.css
│   ├── components/
│   │   ├── layout/
│   │   │   ├── AppShell.tsx
│   │   │   ├── Header.tsx
│   │   │   └── Sidebar.tsx
│   │   └── ui/
│   │       ├── Badge.tsx
│   │       ├── Card.tsx
│   │       └── ModulePlaceholder.tsx
│   ├── lib/
│   │   └── utils.ts
│   ├── pages/
│   │   ├── DashboardPage.tsx
│   │   └── ModuleView.tsx
│   ├── services/
│   │   └── tauri.ts
│   └── types/
│       └── navigation.ts
└── src-tauri/
    ├── Cargo.toml
    ├── build.rs
    ├── tauri.conf.json
    ├── capabilities/
    │   └── default.json
    └── src/
        ├── main.rs
        ├── lib.rs
        ├── commands/
        │   ├── mod.rs
        │   └── system.rs
        ├── db/
        │   ├── mod.rs             # SQLite connection manager & %APPDATA%\DocTrail paths
        │   ├── migrations.rs      # Versioned transactional schema migrations (0001_initial_schema)
        │   └── repositories.rs    # Decoupled SQLite repository queries & unit tests
        ├── models/
        │   └── mod.rs             # Shared domain entities & DatabaseHealth
        ├── validation.rs          # Official YY-MM-001 PR number parser & validator
        └── services/
            ├── mod.rs
            ├── google_sheets.rs   # Dedicated Google Sheets PR Control service
            └── tracking_slip.rs   # Dedicated Tracking Slip & Windows Printing service
```

---

## 3. Sidebar Navigation (11 Modules)

1. **Dashboard** — Live SQLite metrics, documents currently out, recent activity, quick actions
2. **Documents** — Central PR registry, search/filter/sort/pagination, Document Details
3. **Scan Barcode** — USB HID keyboard-wedge scanner workflow (auto-focus, Enter suffix, debounce)
4. **Tracking Slip Printing** — Code 128 barcode generation, A4 preview, Windows printing, reprinting, batch printing, print history
5. **Movement History** — Append-only IN/OUT custody log with non-destructive correction/void workflow
6. **PR Control Sources** — Google OAuth 2.0, multi-year spreadsheets by ID, tab/column mapping, sync & change review
7. **Archives** — Browse and export historical annual PR records without data loss
8. **Reports** — Year, office, location, status, and date-range operational reports
9. **User Management** — Single-computer BAC office accounts, roles, password hashing, audit logs
10. **Settings** — Office details, destinations, tracking slip layout customization, barcode & backup settings
11. **Backup and Restore** — Automatic daily backups, manual & USB backups, SQLite integrity checks, safe restore

---

## 4. Revised Database Schema (Planned for Step 2)

Database path: `%APPDATA%\DocTrail\database\doctrail.db`
Backups path: `%APPDATA%\DocTrail\backups\`

### Core Tables
- `documents` — Master PR records (`id`, `pr_number UNIQUE`, `control_year`, `control_month`, `sequence_number`, `requesting_office`, `particulars`, `amount`, `barcode_value`, `source_sheet_id`, `source_tab_name`, `source_row_reference`, `last_synced_at`, `current_location_id`, `current_holder_id`, `status`, `created_at`, `updated_at`)
- `movement_logs` — Append-only IN/OUT custody history (updated transactionally with `documents.current_location_id` and `current_holder_id`)
- `print_logs` — Tracking slip print history (`id`, `document_id`, `printed_at`, `printed_by`, `printer_name`, `print_type` [`Original` | `Reprint`], `print_result`)
- `google_sheets_sources` — Annual PR Control spreadsheets keyed by Google Spreadsheet ID, control year, and lifecycle status (`Active` | `Archived` | `Future`)
- `google_sheets_mappings` — Configurable worksheet/tab and column mappings per spreadsheet source
- `sync_logs` — Synchronization history, imported/duplicate/changed counts, and error details
- `users` — Local BAC office accounts and roles
- `locations` — Managed requesting offices and document destinations
- `app_settings` — Office name, tracking slip layout configuration, default printer, backup schedule
- `audit_logs` — Attribution for registrations, edits, and movement corrections/voids

---

## 5. Security & Credential Handling

- **Google OAuth 2.0 tokens** are stored securely in **Windows Credential Manager** (never in frontend source code, localStorage, or plaintext config files).
- Google Sheets remain **private** (never made publicly accessible).
- Passwords use strong modern hashing (Argon2).

---

## 6. Local Development Setup

### Prerequisites
- **Node.js** 20+ (verified: Node `v24.15.0`, npm `11.12.1`)
- **Rust toolchain** (`rustup`, `rustc`, `cargo`) + **Microsoft C++ Build Tools** (Desktop development with C++) + **WebView2** (included in Windows 10/11)

To install Rust on Windows if not yet installed:
```powershell
winget install Rustlang.Rustup
```
Then restart your terminal so `%USERPROFILE%\.cargo\bin` is in `PATH`.

### Commands
```powershell
# Install frontend dependencies
npm install

# Run frontend typecheck & production build
npm run typecheck
npm run build

# Run frontend dev server (browser preview)
npm run dev

# Run full Tauri desktop app (requires Rust toolchain)
npm run tauri dev
```

---

## 7. Incremental Implementation Progress

- [x] **Step 1 — Foundation & Architecture Docs:** Tauri 2 + React + TypeScript + Tailwind CSS project scaffold, 11-item sidebar navigation shell, offline/online status indicator, modular Rust backend service stubs, and `DEVELOPMENT.md`.
- [x] **Step 2 — Database Schema & Migrations:** SQLite connection manager (`%APPDATA%\DocTrail\database\doctrail.db`, WAL mode, `PRAGMA foreign_keys = ON`), versioned transactional migrations (`0001_initial_schema`), all 10 tables (`documents`, `movement_logs`, `print_logs`, `google_sheets_sources`, `google_sheets_mappings`, `sync_logs`, `users`, `locations`, `app_settings`, `audit_logs`), indexes, `YY-MM-001` PR number validator, repository unit tests, and live SQLite health IPC wired to the Dashboard & Header.
- [x] **Step 3 — Core Local Document Tracking & Barcode Scanning:** Documents registry (search, filters, sorting, pagination, CSV export, manual PR registration with `YY-MM-001` validation & duplicate detection), Document Details with transactional IN/OUT movement recording and non-destructive VOID workflow, USB HID keyboard-wedge Scan Barcode page, Movement History, live SQLite Dashboard metrics, and year-based Archives.
- [x] **Step 4 — Tracking Slip Generation & Printing Service:** Dedicated Rust `services/tracking_slip.rs` with local ISO/IEC 15417 Code 128B SVG & module encoder (zero internet required), A4 preview & `@media print` stylesheet, Windows printer discovery (`Win32_Printer`), direct Windows A4 printing (`System.Drawing.Printing.PrintDocument`), batch multi-slip printing, Original/Reprint tracking in `print_logs` (strictly separate from `movement_logs`, never duplicating documents or barcodes), Document Details printing shortcut, and persisted layout customization.
- [x] **Step 5 — PR Control Sources (Google Sheets Integration):** Dedicated Rust `services/google_sheets.rs` with Google OAuth 2.0 loopback + PKCE flow, secure Windows Credential Manager (`keyring`) storage for OAuth client credentials & tokens, multi-year annual spreadsheet registry keyed by immutable Google Spreadsheet ID, Google Drive picker + live worksheet/tab discovery, configurable column mappings (`google_sheets_mappings`), controlled PR synchronization with duplicate detection, non-destructive `sync_change_reviews` workflow (Migration `0002`, never silently overwriting local documents or tracking history), `sync_logs`, and clear offline/online retry handling.
- [x] **Step 6 — Reports, User Management, Settings & Backup/Restore:** Live SQLite Reports (by year, office, location, status, documents outside BAC office, date-range movements, CSV export), User Management with Argon2 password hashing & `audit_logs` viewer, Settings (office name, managed locations/destinations, tracking slip layout, default printer, daily backup toggle), and WAL-safe SQLite Backup & Restore (`VACUUM INTO`, automatic daily startup backups, external USB drive export, `PRAGMA integrity_check`, and pre-restore safety snapshots).
