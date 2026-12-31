import { DashboardPage } from "@/pages/DashboardPage";
import { DocumentsPage } from "@/pages/DocumentsPage";
import { DocumentDetailPage } from "@/pages/DocumentDetailPage";
import { ScanBarcodePage } from "@/pages/ScanBarcodePage";
import { TrackingSlipPrintingPage } from "@/pages/TrackingSlipPrintingPage";
import { MovementHistoryPage } from "@/pages/MovementHistoryPage";
import { PrControlSourcesPage } from "@/pages/PrControlSourcesPage";
import { ArchivesPage } from "@/pages/ArchivesPage";
import { ReportsPage } from "@/pages/ReportsPage";
import { UserManagementPage } from "@/pages/UserManagementPage";
import { SettingsPage } from "@/pages/SettingsPage";
import { BackupRestorePage } from "@/pages/BackupRestorePage";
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
      return <ReportsPage onOpenDocument={onOpenDocument} />;

    case "user-management":
      return <UserManagementPage />;

    case "settings":
      return <SettingsPage />;

    case "backup-restore":
      return <BackupRestorePage />;
  }
}
