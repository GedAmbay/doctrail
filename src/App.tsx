import { useEffect, useState } from "react";
import { AppShell } from "@/components/layout/AppShell";
import { ModuleView } from "@/pages/ModuleView";
import { getAppStatus } from "@/services/tauri";
import type { AppStatus, NavSectionId } from "@/types/navigation";

export function App() {
  const [activeSection, setActiveSection] = useState<NavSectionId>("dashboard");
  const [selectedDocumentId, setSelectedDocumentId] = useState<string | null>(
    null
  );
  const [printDocumentId, setPrintDocumentId] = useState<string | null>(null);
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== "undefined" ? navigator.onLine : true
  );
  const [appStatus, setAppStatus] = useState<AppStatus | null>(null);

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);

    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, []);

  useEffect(() => {
    let mounted = true;
    getAppStatus()
      .then((status) => {
        if (mounted) setAppStatus(status);
      })
      .catch(() => {
        // Fallback already handled in service for non-Tauri browser preview
      });

    return () => {
      mounted = false;
    };
  }, []);

  const handleSelectSection = (section: NavSectionId) => {
    setSelectedDocumentId(null);
    if (section !== "tracking-slip-printing") {
      setPrintDocumentId(null);
    }
    setActiveSection(section);
  };

  const handleOpenPrintSlip = (documentId: string) => {
    setSelectedDocumentId(null);
    setPrintDocumentId(documentId);
    setActiveSection("tracking-slip-printing");
  };

  return (
    <AppShell
      activeSection={activeSection}
      onSelectSection={handleSelectSection}
      isOnline={isOnline}
      appStatus={appStatus}
    >
      <ModuleView
        section={activeSection}
        selectedDocumentId={selectedDocumentId}
        printDocumentId={printDocumentId}
        isOnline={isOnline}
        appStatus={appStatus}
        onNavigate={handleSelectSection}
        onOpenDocument={(id) => setSelectedDocumentId(id)}
        onCloseDocument={() => setSelectedDocumentId(null)}
        onOpenPrintSlip={handleOpenPrintSlip}
      />
    </AppShell>
  );
}

export default App;
