import {
  Archive,
  ArrowLeftRight,
  BarChart3,
  DatabaseBackup,
  FileSpreadsheet,
  FileText,
  Printer,
  ScanBarcode,
  Settings,
  Users,
} from "lucide-react";
import { ModulePlaceholder } from "@/components/ui/ModulePlaceholder";
import { DashboardPage } from "@/pages/DashboardPage";
import type { AppStatus, NavSectionId } from "@/types/navigation";

interface ModuleViewProps {
  section: NavSectionId;
  appStatus: AppStatus | null;
  onNavigate: (section: NavSectionId) => void;
}

export function ModuleView({
  section,
  appStatus,
  onNavigate,
}: ModuleViewProps) {
  switch (section) {
    case "dashboard":
      return <DashboardPage appStatus={appStatus} onNavigate={onNavigate} />;

    case "documents":
      return (
        <ModulePlaceholder
          icon={<FileText className="h-5 w-5" />}
          title="Documents Registry"
          description="Central registry of controlled Purchase Requests with official YY-MM-001 PR numbers."
          plannedStep="Step 3"
          capabilities={[
            "Search by PR number, requesting office, particulars, holder, or location",
            "Filter by control year, month, status, location, and date",
            "Document Details view with movement form and direct Tracking Slip printing",
            "Strict duplicate PR prevention across all control years",
          ]}
        />
      );

    case "scan-barcode":
      return (
        <ModulePlaceholder
          icon={<ScanBarcode className="h-5 w-5" />}
          title="Scan Barcode"
          description="Keyboard-wedge USB HID barcode scanner workflow for fast document lookup and movement logging."
          plannedStep="Step 3"
          capabilities={[
            "Auto-focused scanner input with Enter suffix handling",
            "Automatic PR lookup by Code 128 barcode value (e.g. 27-01-001)",
            "Duplicate scan debouncing and clear unregistered barcode prompts",
            "Manual PR number search fallback",
          ]}
        />
      );

    case "tracking-slip-printing":
      return (
        <ModulePlaceholder
          icon={<Printer className="h-5 w-5" />}
          title="Tracking Slip Printing"
          description="Core A4 document tracking slip generator, previewer, and Windows printing module."
          plannedStep="Step 4"
          capabilities={[
            "Local Code 128 barcode generation from existing official PR numbers",
            "A4 printable tracking slip preview with office header and movement table",
            "Windows printer selection, direct printing, reprinting, and batch printing",
            "Separate print_logs history (reprints never duplicate records or barcodes)",
          ]}
        />
      );

    case "movement-history":
      return (
        <ModulePlaceholder
          icon={<ArrowLeftRight className="h-5 w-5" />}
          title="Movement History"
          description="Append-only custody log for IN and OUT physical document movements."
          plannedStep="Step 3"
          capabilities={[
            "Transactional movement recording updating document location and holder together",
            "Automatic system timestamps and logged-in employee attribution",
            "Non-destructive correction and void workflow preserving original records",
            "Strictly separated from tracking slip print_logs",
          ]}
        />
      );

    case "pr-control-sources":
      return (
        <ModulePlaceholder
          icon={<FileSpreadsheet className="h-5 w-5" />}
          title="PR Control Sources (Google Sheets)"
          description="Native Google Sheets API integration for annual PR Control spreadsheets."
          plannedStep="Step 5"
          capabilities={[
            "Google OAuth 2.0 sign-in with Windows Credential Manager token storage",
            "Multi-year spreadsheet registry keyed by immutable Google Spreadsheet ID",
            "Worksheet/tab selection and configurable column mappings",
            "Sync new PRs, detect duplicates, review source changes (no silent overwrites), and log sync_logs",
          ]}
        />
      );

    case "archives":
      return (
        <ModulePlaceholder
          icon={<Archive className="h-5 w-5" />}
          title="Archives"
          description="Browse and export historical PR records from previous annual control years."
          plannedStep="Step 3"
          capabilities={[
            "Filter by archived control years (e.g. PR Control 2026 — Archived)",
            "Full read access to historical barcodes, movement logs, and print logs",
            "Preserves all records permanently when a new annual spreadsheet becomes active",
            "Export historical summaries to CSV/Excel",
          ]}
        />
      );

    case "reports":
      return (
        <ModulePlaceholder
          icon={<BarChart3 className="h-5 w-5" />}
          title="Reports"
          description="Operational and compliance reporting backed directly by SQLite queries."
          plannedStep="Step 6"
          capabilities={[
            "Total registered PRs by year and by requesting office",
            "Documents currently outside the BAC office",
            "Movement activity by date range, location, and status",
            "Exportable report outputs",
          ]}
        />
      );

    case "user-management":
      return (
        <ModulePlaceholder
          icon={<Users className="h-5 w-5" />}
          title="User Management"
          description="Single-computer BAC office accounts, roles, password hashing, and audit logs."
          plannedStep="Step 6"
          capabilities={[
            "Administrator and Employee roles with active/inactive controls",
            "Secure password hashing (Argon2) and local session handling",
            "Audit logs for PR registrations, edits, and movement corrections",
            "Attribution for Released By, Recorded By, and Printed By fields",
          ]}
        />
      );

    case "settings":
      return (
        <ModulePlaceholder
          icon={<Settings className="h-5 w-5" />}
          title="Settings"
          description="Application preferences, office configuration, and customizable tracking slip layout."
          plannedStep="Step 6"
          capabilities={[
            "Office / organization name and default BAC office location",
            "Managed list of requesting offices and document destinations",
            "Tracking slip layout customization (header, fields, signature blocks)",
            "Barcode, printer, and backup directory configuration",
          ]}
        />
      );

    case "backup-restore":
      return (
        <ModulePlaceholder
          icon={<DatabaseBackup className="h-5 w-5" />}
          title="Backup and Restore"
          description="Local and external USB SQLite backup management with integrity verification."
          plannedStep="Step 6"
          capabilities={[
            "Automatic daily SQLite backups to %APPDATA%\\DocTrail\\backups\\",
            "Manual backup and export to external USB drive",
            "SQLite PRAGMA integrity_check validation",
            "Confirmed safe restore with pre-restore safety snapshot",
          ]}
        />
      );
  }
}
