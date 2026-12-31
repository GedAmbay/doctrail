import { useEffect, useRef, useState } from "react";
import { AppShell } from "@/components/layout/AppShell";
import { ModuleView } from "@/pages/ModuleView";
import { getAppStatus } from "@/services/tauri";
import { syncAllActiveSources } from "@/services/googleSheets";
import type { AppStatus, NavSectionId } from "@/types/navigation";

const AUTO_SYNC_INTERVAL_MS = 60_000;

export function App() {
  const [activeSection, setActiveSection] = useState<NavSectionId>("dashboard");
  const [selectedDocumentId, setSelectedDocumentId] = useState<string | null>(
    null
  );
  const [printDocumentId, setPrintDocumentId] = useState<string | null>(null);
  const [documentsStatusFilter, setDocumentsStatusFilter] = useState<string>("");
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== "undefined" ? navigator.onLine : true
  );
  const [appStatus, setAppStatus] = useState<AppStatus | null>(null);
  const syncInFlightRef = useRef(false);

  const runBackgroundSync = async () => {
    if (syncInFlightRef.current) return;
    if (typeof navigator !== "undefined" && !navigator.onLine) return;

    syncInFlightRef.current = true;
    try {
      const summary = await syncAllActiveSources();
      if (summary && !summary.skippedUnauthenticated && !summary.offline) {
        if (summary.totalImported > 0 || summary.totalChangesFlagged > 0) {
          window.dispatchEvent(
            new CustomEvent("doctrail:synced", { detail: summary })
          );
        }
      }
    } catch {
      // Background auto-sync fails silently; manual Sync Now surfaces explicit errors
    } finally {
      syncInFlightRef.current = false;
    }
  };

  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      void runBackgroundSync();
    };
    const handleOffline = () => setIsOnline(false);

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);

    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, []);

  // Auto-sync on startup and every 60 seconds while online
  useEffect(() => {
    const startupTimer = window.setTimeout(() => {
      void runBackgroundSync();
    }, 1500);

    const intervalId = window.setInterval(() => {
      void runBackgroundSync();
    }, AUTO_SYNC_INTERVAL_MS);

    return () => {
      window.clearTimeout(startupTimer);
      window.clearInterval(intervalId);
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

  const handleSelectSection = (
    section: NavSectionId,
    statusFilter?: string
  ) => {
    setSelectedDocumentId(null);
    if (section !== "tracking-slip-printing") {
      setPrintDocumentId(null);
    }
    if (section === "documents") {
      setDocumentsStatusFilter(statusFilter ?? "");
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
        documentsStatusFilter={documentsStatusFilter}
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
