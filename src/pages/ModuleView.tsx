import {
  BarChart3,
  DatabaseBackup,
  Settings,
  Users,
} from "lucide-react";
import { ModulePlaceholder } from "@/components/ui/ModulePlaceholder";
import { DashboardPage } from "@/pages/DashboardPage";
import { DocumentsPage } from "@/pages/DocumentsPage";
import { DocumentDetailPage } from "@/pages/DocumentDetailPage";
import { ScanBarcodePage } from "@/pages/ScanBarcodePage";
import { TrackingSlipPrintingPage } from "@/pages/TrackingSlipPrintingPage";
import { MovementHistoryPage } from "@/pages/MovementHistoryPage";
import { PrControlSourcesPage } from "@/pages/PrControlSourcesPage";
import { ArchivesPage } from "@/pages/ArchivesPage";
import type { AppStatus, NavSectionId } from "@/types/navigation";

interface ModuleViewProps {
  section: NavSectionId;
  selectedDocumentId: string | null;
  printDocumentId: string | null;
  isOnline: boolean;
  appStatus: AppStatus | null;
  onNavigate: (section: NavSectionId) => void;
  onOpenDocument: (documentId: string) => void;
  onCloseDocument: () => void;
  onOpenPrintSlip: (documentId: string) => void;
}

export function ModuleView({
  section,
  selectedDocumentId,
  printDocumentId,
  isOnline,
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
        <TrackingSlipPrintingPage
          initialDocumentId={printDocumentId}
          onOpenDocument={onOpenDocument}
        />
      );

    case "movement-history":
      return <MovementHistoryPage onOpenDocument={onOpenDocument} />;

    case "pr-control-sources":
      return (
        <PrControlSourcesPage
          isOnline={isOnline}
          onOpenDocument={onOpenDocument}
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
