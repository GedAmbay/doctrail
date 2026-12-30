import {
  BarChart3,
  DatabaseBackup,
  FileSpreadsheet,
  Printer,
  Settings,
  Users,
} from "lucide-react";
import { ModulePlaceholder } from "@/components/ui/ModulePlaceholder";
import { DashboardPage } from "@/pages/DashboardPage";
import { DocumentsPage } from "@/pages/DocumentsPage";
import { DocumentDetailPage } from "@/pages/DocumentDetailPage";
import { ScanBarcodePage } from "@/pages/ScanBarcodePage";
import { MovementHistoryPage } from "@/pages/MovementHistoryPage";
import { ArchivesPage } from "@/pages/ArchivesPage";
import type { AppStatus, NavSectionId } from "@/types/navigation";

interface ModuleViewProps {
  section: NavSectionId;
  selectedDocumentId: string | null;
  appStatus: AppStatus | null;
  onNavigate: (section: NavSectionId) => void;
  onOpenDocument: (documentId: string) => void;
  onCloseDocument: () => void;
  onOpenPrintSlip: (documentId: string) => void;
}

export function ModuleView({
  section,
  selectedDocumentId,
  appStatus,
  onNavigate,
  onOpenDocument,
  onCloseDocument,
  onOpenPrintSlip,
}: ModuleViewProps) {
  if (selectedDocumentId) {
    return (
      <DocumentDetailPage
        documentId={selectedDocumentId}
        onBack={onCloseDocument}
        onOpenPrintSlip={onOpenPrintSlip}
      />
    );
  }

  switch (section) {
    case "dashboard":
      return (
        <DashboardPage
          appStatus={appStatus}
          onNavigate={onNavigate}
          onOpenDocument={onOpenDocument}
        />
      );

    case "documents":
      return <DocumentsPage onOpenDocument={onOpenDocument} />;

    case "scan-barcode":
      return <ScanBarcodePage onOpenDocument={onOpenDocument} />;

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
      return <MovementHistoryPage onOpenDocument={onOpenDocument} />;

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
      return <ArchivesPage onOpenDocument={onOpenDocument} />;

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
