import { useCallback, useEffect, useRef, useState } from "react";
import { AppShell } from "@/components/layout/AppShell";
import {
  AuthLoadingScreen,
  type AuthTransitionMode,
} from "@/components/layout/AuthLoadingScreen";
import { LoginPage } from "@/pages/LoginPage";
import { ModuleView } from "@/pages/ModuleView";
import {
  clearSession,
  loadPersistedSession,
  persistSession,
} from "@/services/auth";
import { getAppStatus } from "@/services/tauri";
import { syncAllActiveSources } from "@/services/googleSheets";
import type { UserRecord } from "@/types/admin";
import { NAV_ITEMS, type AppStatus, type NavSectionId } from "@/types/navigation";

const AUTO_SYNC_INTERVAL_MS = 60_000;
const NAV_STORAGE_KEY = "doctrail:nav-state";

interface PersistedNavState {
  activeSection: NavSectionId;
  selectedDocumentId: string | null;
  printDocumentId: string | null;
}

const VALID_SECTIONS = new Set<string>(NAV_ITEMS.map((item) => item.id));

function loadInitialNavState(): PersistedNavState {
  if (typeof window !== "undefined") {
    try {
      const raw = window.sessionStorage.getItem(NAV_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<PersistedNavState>;
        if (
          typeof parsed.activeSection === "string" &&
          VALID_SECTIONS.has(parsed.activeSection)
        ) {
          return {
            activeSection: parsed.activeSection as NavSectionId,
            selectedDocumentId:
              typeof parsed.selectedDocumentId === "string"
                ? parsed.selectedDocumentId
                : null,
            printDocumentId:
              typeof parsed.printDocumentId === "string"
                ? parsed.printDocumentId
                : null,
          };
        }
      }
    } catch {
      // Ignore storage errors
    }
  }
  return {
    activeSection: "dashboard",
    selectedDocumentId: null,
    printDocumentId: null,
  };
}

export function App() {
  const initialNav = loadInitialNavState();
  const [currentUser, setCurrentUser] = useState<UserRecord | null>(() =>
    loadPersistedSession()
  );
  const [authTransition, setAuthTransition] =
    useState<AuthTransitionMode | null>(null);
  const [activeSection, setActiveSection] = useState<NavSectionId>(
    initialNav.activeSection
  );
  const [selectedDocumentId, setSelectedDocumentId] = useState<string | null>(
    initialNav.selectedDocumentId
  );
  const [printDocumentId, setPrintDocumentId] = useState<string | null>(
    initialNav.printDocumentId
  );
  const [documentsStatusFilter, setDocumentsStatusFilter] = useState<string>("");
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== "undefined" ? navigator.onLine : true
  );
  const [appStatus, setAppStatus] = useState<AppStatus | null>(null);
  const syncInFlightRef = useRef(false);

  useEffect(() => {
    try {
      window.sessionStorage.setItem(
        NAV_STORAGE_KEY,
        JSON.stringify({
          activeSection,
          selectedDocumentId,
          printDocumentId,
        })
      );
    } catch {
      // Ignore storage errors
    }
  }, [activeSection, selectedDocumentId, printDocumentId]);

  const runBackgroundSync = async () => {
    if (syncInFlightRef.current) return;
    if (typeof navigator !== "undefined" && !navigator.onLine) return;

    syncInFlightRef.current = true;
    try {
      const summary = await syncAllActiveSources();
      if (summary && !summary.skippedUnauthenticated && !summary.offline) {
        if (summary.syncedSources > 0) {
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

  // Auto-sync on startup and every 60 seconds while online & signed in
  useEffect(() => {
    if (!currentUser) return;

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
  }, [currentUser]);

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

  const handleAuthenticated = (user: UserRecord, remember: boolean) => {
    persistSession(user, remember);
    setAuthTransition("signin");
    setCurrentUser(user);
  };

  const handleLogout = () => {
    setAuthTransition("signout");
  };

  const handleTransitionComplete = useCallback(() => {
    setAuthTransition((currentMode) => {
      if (currentMode === "signout") {
        clearSession();
        setCurrentUser(null);
        setSelectedDocumentId(null);
        setPrintDocumentId(null);
        setActiveSection("dashboard");
      }
      return null;
    });
  }, []);

  if (!currentUser) {
    return (
      <LoginPage
        isOnline={isOnline}
        appStatus={appStatus}
        onAuthenticated={handleAuthenticated}
      />
    );
  }

  return (
    <>
      {authTransition && (
        <AuthLoadingScreen
          mode={authTransition}
          user={currentUser}
          onComplete={handleTransitionComplete}
        />
      )}
      <AppShell
        activeSection={activeSection}
        onSelectSection={handleSelectSection}
        isOnline={isOnline}
        appStatus={appStatus}
        currentUser={currentUser}
        onLogout={handleLogout}
      >
        <ModuleView
          section={activeSection}
          selectedDocumentId={selectedDocumentId}
          printDocumentId={printDocumentId}
          documentsStatusFilter={documentsStatusFilter}
          isOnline={isOnline}
          onNavigate={handleSelectSection}
          onOpenDocument={(id) => setSelectedDocumentId(id)}
          onCloseDocument={() => setSelectedDocumentId(null)}
          onOpenPrintSlip={handleOpenPrintSlip}
        />
      </AppShell>
    </>
  );
}

export default App;
