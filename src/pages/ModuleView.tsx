import { DashboardPage } from "@/pages/DashboardPage";
import { DocumentsHubPage } from "@/pages/DocumentsHubPage";
import { DocumentDetailPage } from "@/pages/DocumentDetailPage";
import { ScanBarcodePage } from "@/pages/ScanBarcodePage";
import { PrControlSourcesPage } from "@/pages/PrControlSourcesPage";
import { ArchivesPage } from "@/pages/ArchivesPage";
import { ReportsPage } from "@/pages/ReportsPage";
import { SettingsHubPage } from "@/pages/SettingsHubPage";
import type { AppStatus, NavSectionId } from "@/types/navigation";

interface ModuleViewProps {
  section: NavSectionId;
  selectedDocumentId: string | null;
  printDocumentId: string | null;
  documentsStatusFilter?: string;
  isOnline: boolean;
  appStatus: AppStatus | null;
  onNavigate: (section: NavSectionId, statusFilter?: string) => void;
  onOpenDocument: (documentId: string) => void;
  onCloseDocument: () => void;
  onOpenPrintSlip: (documentId: string) => void;
}

export function ModuleView({
  section,
  selectedDocumentId,
  printDocumentId,
  documentsStatusFilter,
  isOnline,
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
          onNavigate={onNavigate}
          onOpenDocument={onOpenDocument}
        />
      );

    case "documents":
      return (
        <DocumentsHubPage
          initialTab="registry"
          initialStatus={documentsStatusFilter}
          onOpenDocument={onOpenDocument}
        />
      );

    case "scan-barcode":
      return <ScanBarcodePage onOpenDocument={onOpenDocument} />;

    case "tracking-slip-printing":
      return (
        <DocumentsHubPage
          initialTab="slips"
          printDocumentId={printDocumentId}
          onOpenDocument={onOpenDocument}
        />
      );

    case "movement-history":
      return (
        <DocumentsHubPage
          initialTab="movements"
          onOpenDocument={onOpenDocument}
        />
      );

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
      return <SettingsHubPage initialTab="users" />;

    case "settings":
      return <SettingsHubPage initialTab="general" />;

    case "backup-restore":
      return <SettingsHubPage initialTab="backup" />;
  }
}
