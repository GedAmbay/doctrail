export type NavSectionId =
  | "dashboard"
  | "documents"
  | "scan-barcode"
  | "tracking-slip-printing"
  | "movement-history"
  | "pr-control-sources"
  | "archives"
  | "reports"
  | "user-management"
  | "settings"
  | "backup-restore";

export interface NavItem {
  id: NavSectionId;
  label: string;
  description: string;
  group: "Operations" | "Sources & Records" | "Administration";
}

export const NAV_ITEMS: NavItem[] = [
  {
    id: "dashboard",
    label: "Dashboard",
    description: "Real-time overview of document status, movements, and sync health",
    group: "Operations",
  },
  {
    id: "documents",
    label: "Documents",
    description: "Central registry of controlled Purchase Requests (PRs)",
    group: "Operations",
  },
  {
    id: "scan-barcode",
    label: "Scan Barcode",
    description: "USB HID barcode scanning for rapid lookup and IN/OUT logging",
    group: "Operations",
  },
  {
    id: "tracking-slip-printing",
    label: "Tracking Slip Printing",
    description: "Generate, preview, print, and reprint A4 PR tracking slips with Code 128 barcodes",
    group: "Operations",
  },
  {
    id: "movement-history",
    label: "Movement History",
    description: "Append-only IN/OUT audit log of physical document custody",
    group: "Operations",
  },
  {
    id: "pr-control-sources",
    label: "PR Control Sources",
    description: "Google Sheets OAuth 2.0 connection, annual spreadsheets, column mapping, and sync",
    group: "Sources & Records",
  },
  {
    id: "archives",
    label: "Archives",
    description: "Browse historical PR control years and archived tracking records",
    group: "Sources & Records",
  },
  {
    id: "reports",
    label: "Reports",
    description: "Annual, office, location, status, and movement activity summaries",
    group: "Sources & Records",
  },
  {
    id: "user-management",
    label: "User Management",
    description: "BAC office accounts, roles, passwords, and audit trail",
    group: "Administration",
  },
  {
    id: "settings",
    label: "Settings",
    description: "Office details, locations, tracking slip layout, barcode, and sync preferences",
    group: "Administration",
  },
  {
    id: "backup-restore",
    label: "Backup and Restore",
    description: "SQLite local & USB backups, integrity checks, and safe recovery",
    group: "Administration",
  },
];

export interface AppStatus {
  appName: string;
  version: string;
  databaseReady: boolean;
  databasePath: string;
  schemaVersion: number;
  integrityOk: boolean;
  offlineModeSupported: boolean;
}

export interface DatabaseHealth {
  databasePath: string;
  schemaVersion: number;
  integrityOk: boolean;
  integrityMessage: string;
  foreignKeysEnabled: boolean;
  documentCount: number;
  movementLogCount: number;
  printLogCount: number;
  sheetSourceCount: number;
  syncLogCount: number;
}
