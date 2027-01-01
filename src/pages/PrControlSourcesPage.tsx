import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  CloudOff,
  ExternalLink,
  FileSpreadsheet,
  KeyRound,
  Link2,
  LogOut,
  Plus,
  RefreshCw,
  Settings2,
  X,
} from "lucide-react";
import { Card, CardContent, CardHeader } from "@/components/ui/Card";
import { formatCurrency, formatDateTime } from "@/services/documents";
import {
  connectGoogleAccount,
  disconnectGoogleAccount,
  fetchSpreadsheetTabs,
  getGoogleAuthStatus,
  listDriveSpreadsheets,
  listGoogleSheetSources,
  listPendingChangeReviews,
  listSyncLogs,
  openSpreadsheetInBrowser,
  registerGoogleSheetSource,
  resolveChangeReview,
  saveGoogleOAuthClient,
  saveGoogleSheetMapping,
  syncGoogleSheetSource,
  updateGoogleSheetSourceStatus,
} from "@/services/googleSheets";
import type {
  DriveSpreadsheetItem,
  GoogleAuthStatus,
  GoogleSheetSourceSummary,
  SyncChangeReviewItem,
  SyncLogRecord,
} from "@/types/googleSheets";

interface PrControlSourcesPageProps {
  isOnline: boolean;
  onOpenDocument: (documentId: string) => void;
}

export function PrControlSourcesPage({
  isOnline,
  onOpenDocument,
}: PrControlSourcesPageProps) {
  const [auth, setAuth] = useState<GoogleAuthStatus>({
    hasClientConfig: false,
    connected: false,
    email: null,
    expiresAt: null,
  });
  const [sources, setSources] = useState<GoogleSheetSourceSummary[]>([]);
  const [reviews, setReviews] = useState<SyncChangeReviewItem[]>([]);
  const [latestErrorsBySource, setLatestErrorsBySource] = useState<
    Record<string, string>
  >({});
  const [feedback, setFeedback] = useState<{
    type: "success" | "error" | "offline";
    text: string;
  } | null>(null);

  // OAuth client modal
  const [showOAuthModal, setShowOAuthModal] = useState(false);
  const [clientId, setClientId] = useState("");
  const [clientSecret, setClientSecret] = useState("");
  const [connecting, setConnecting] = useState(false);

  // Add spreadsheet modal
  const [showAddSource, setShowAddSource] = useState(false);
  const [driveFiles, setDriveFiles] = useState<DriveSpreadsheetItem[]>([]);
  const [loadingDrive, setLoadingDrive] = useState(false);
  const [sheetInput, setSheetInput] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [controlYear, setControlYear] = useState(
    String(new Date().getFullYear())
  );
  const [sourceStatus, setSourceStatus] = useState<
    "active" | "archived" | "future"
  >("active");

  // Mapping modal
  const [mappingSource, setMappingSource] =
    useState<GoogleSheetSourceSummary | null>(null);
  const [availableTabs, setAvailableTabs] = useState<string[]>([]);
  const [loadingTabs, setLoadingTabs] = useState(false);
  const [tabName, setTabName] = useState("");
  const [headerRow, setHeaderRow] = useState("8");
  const [dataStartRow, setDataStartRow] = useState("9");
  const [prCol, setPrCol] = useState("C");
  const [officeCol, setOfficeCol] = useState("E");
  const [particularsCol, setParticularsCol] = useState("D");
  const [amountCol, setAmountCol] = useState("F");
  const [dateCol, setDateCol] = useState("B");

  const [syncingSourceId, setSyncingSourceId] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    try {
      const [authRes, sourcesRes, reviewsRes, logsRes] = await Promise.all([
        getGoogleAuthStatus(),
        listGoogleSheetSources(),
        listPendingChangeReviews(),
        listSyncLogs({ limit: 20 }),
      ]);
      setAuth(authRes);
      setSources(sourcesRes);
      setReviews(reviewsRes);

      // Keep only the most recent sync error/warning per spreadsheet (if any)
      const latestPerSource = new Map<string, SyncLogRecord>();
      for (const log of logsRes) {
        if (log.sourceId && !latestPerSource.has(log.sourceId)) {
          latestPerSource.set(log.sourceId, log);
        }
      }
      const errMap: Record<string, string> = {};
      latestPerSource.forEach((log, sid) => {
        if (
          (log.status === "failed" || log.status === "partial") &&
          log.errorMessage
        ) {
          errMap[sid] = log.errorMessage;
        }
      });
      setLatestErrorsBySource(errMap);
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : String(err),
      });
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  useEffect(() => {
    const handleSynced = () => {
      void loadAll();
    };
    window.addEventListener("doctrail:synced", handleSynced);
    return () => window.removeEventListener("doctrail:synced", handleSynced);
  }, [loadAll]);

  const handleSaveOAuthClient = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    try {
      const status = await saveGoogleOAuthClient(clientId, clientSecret);
      setAuth(status);
      setShowOAuthModal(false);
      setClientId("");
      setClientSecret("");
      setFeedback({
        type: "success",
        text: "Google OAuth credentials saved in Windows Credential Manager.",
      });
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : String(err),
      });
    }
  };

  const handleConnectGoogle = async () => {
    if (!isOnline) {
      setFeedback({
        type: "offline",
        text: "Internet connection is required to sign in with Google.",
      });
      return;
    }
    setConnecting(true);
    setFeedback(null);
    try {
      const status = await connectGoogleAccount();
      setAuth(status);
      setFeedback({
        type: "success",
        text: `Connected ${status.email ?? "Google Account"}.`,
      });
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setConnecting(false);
    }
  };

  const handleDisconnectGoogle = async () => {
    try {
      const status = await disconnectGoogleAccount();
      setAuth(status);
      setFeedback({
        type: "success",
        text: "Disconnected Google account.",
      });
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : String(err),
      });
    }
  };

  const handleFetchDriveFiles = async () => {
    setLoadingDrive(true);
    setFeedback(null);
    try {
      const files = await listDriveSpreadsheets();
      setDriveFiles(files);
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setLoadingDrive(false);
    }
  };

  const handleRegisterSource = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    try {
      await registerGoogleSheetSource({
        spreadsheetIdOrUrl: sheetInput,
        displayName,
        controlYear: Number(controlYear),
        status: sourceStatus,
      });
      setShowAddSource(false);
      setSheetInput("");
      setDisplayName("");
      await loadAll();
      setFeedback({
        type: "success",
        text: "Spreadsheet added.",
      });
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : String(err),
      });
    }
  };

  const openMappingModal = async (summary: GoogleSheetSourceSummary) => {
    setMappingSource(summary);
    const m = summary.activeMapping;
    setTabName(m?.tabName ?? summary.source.defaultTabName ?? "");
    setHeaderRow(String(m?.headerRow ?? 8));
    setDataStartRow(String(m?.dataStartRow ?? 9));
    setPrCol(m?.prNumberCol ?? "C");
    setOfficeCol(m?.requestingOfficeCol ?? "E");
    setParticularsCol(m?.particularsCol ?? "D");
    setAmountCol(m?.amountCol ?? "F");
    setDateCol(m?.dateCol ?? "B");
    setAvailableTabs([]);

    if (auth.connected && isOnline) {
      setLoadingTabs(true);
      try {
        const info = await fetchSpreadsheetTabs(summary.source.spreadsheetId);
        setAvailableTabs(info.tabs);
        if (!m?.tabName && info.tabs.length > 0) {
          setTabName(info.tabs[0]);
        }
      } catch {
        // Manual tab entry fallback
      } finally {
        setLoadingTabs(false);
      }
    }
  };

  const handleSaveMapping = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mappingSource) return;
    setFeedback(null);
    try {
      await saveGoogleSheetMapping({
        sourceId: mappingSource.source.id,
        tabName,
        headerRow: Number(headerRow) || 8,
        dataStartRow: Number(dataStartRow) || 9,
        prNumberCol: prCol,
        requestingOfficeCol: officeCol || undefined,
        particularsCol: particularsCol || undefined,
        amountCol: amountCol || undefined,
        dateCol: dateCol || undefined,
      });
      setMappingSource(null);
      await loadAll();
      setFeedback({
        type: "success",
        text: "Column mapping saved.",
      });
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : String(err),
      });
    }
  };

  const handleSyncSource = async (sourceId: string) => {
    setSyncingSourceId(sourceId);
    setFeedback(null);
    try {
      const res = await syncGoogleSheetSource(sourceId, "BAC Staff");
      setFeedback({
        type: res.offline
          ? "offline"
          : res.syncLog.status === "failed"
            ? "error"
            : "success",
        text: res.message,
      });
      await loadAll();
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setSyncingSourceId(null);
    }
  };

  const handleOpenSheet = async (spreadsheetId: string) => {
    try {
      await openSpreadsheetInBrowser(spreadsheetId);
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : String(err),
      });
    }
  };

  const handleResolveReview = async (
    reviewId: string,
    action: "approve" | "reject"
  ) => {
    setFeedback(null);
    try {
      await resolveChangeReview(reviewId, action, "BAC Administrator");
      await loadAll();
      setFeedback({
        type: "success",
        text:
          action === "approve"
            ? "Updated local PR details from Google Sheets."
            : "Kept existing local PR details.",
      });
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : String(err),
      });
    }
  };

  return (
    <div className="space-y-5">
      {/* Offline Banner */}
      {!isOnline && (
        <div className="flex items-center gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950">
          <CloudOff className="h-4 w-4 shrink-0 text-amber-700" />
          <span>
            Offline mode — Google Sheets sync will resume automatically once
            internet returns.
          </span>
        </div>
      )}

      {feedback && (
        <div
          className={`flex items-center gap-2.5 rounded-2xl border px-4 py-3 text-sm ${
            feedback.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : feedback.type === "offline"
                ? "border-amber-200 bg-amber-50 text-amber-900"
                : "border-rose-200 bg-rose-50 text-rose-700"
          }`}
        >
          {feedback.type === "success" ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          ) : (
            <AlertTriangle className="h-4 w-4 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Google Account Bar */}
      <Card>
        <CardContent className="flex flex-wrap items-center justify-between gap-4 px-5 py-4">
          <div className="flex items-center gap-3">
            <span
              className={`h-2.5 w-2.5 rounded-full ${
                auth.connected ? "bg-emerald-500" : "bg-slate-300"
              }`}
            />
            <div>
              <p className="text-sm font-semibold text-[#141418]">
                {auth.connected
                  ? auth.email ?? "Google Account Connected"
                  : "Google Account"}
              </p>
              <p className="text-xs text-[#8c909c]">
                {auth.connected
                  ? "Connected · Auto-syncs active sheets every 60s"
                  : "Connect your Google account to sync PR Control sheets"}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowOAuthModal(true)}
              className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[#e6e8ee] bg-white px-3.5 text-xs font-medium text-[#525560] transition hover:bg-[#f7f8fa]"
            >
              <KeyRound className="h-3.5 w-3.5 text-[#8c909c]" />
              {auth.hasClientConfig ? "OAuth Client" : "Configure OAuth"}
            </button>

            {auth.connected ? (
              <button
                type="button"
                onClick={() => void handleDisconnectGoogle()}
                className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[#e6e8ee] bg-white px-3.5 text-xs font-medium text-rose-600 transition hover:bg-rose-50"
              >
                <LogOut className="h-3.5 w-3.5" />
                Disconnect
              </button>
            ) : (
              <button
                type="button"
                disabled={!auth.hasClientConfig || connecting || !isOnline}
                onClick={() => void handleConnectGoogle()}
                className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[#141418] px-4 text-xs font-medium text-white transition hover:bg-[#24242c] disabled:opacity-40"
              >
                <Link2 className="h-3.5 w-3.5" />
                {connecting ? "Waiting for Browser..." : "Connect Google"}
              </button>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Spreadsheets List */}
      <Card className="overflow-hidden">
        <CardHeader className="flex items-center justify-between bg-[#fafbfc]">
          <h3 className="text-[15px] font-semibold text-[#141418]">
            Spreadsheets ({sources.length})
          </h3>
          <button
            type="button"
            onClick={() => setShowAddSource(true)}
            className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[#141418] px-4 text-xs font-medium text-white transition hover:bg-[#24242c]"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Spreadsheet
          </button>
        </CardHeader>

        <div className="divide-y divide-[#f2f3f7]">
          {sources.length === 0 ? (
            <div className="flex flex-col items-center gap-2 py-12 text-center">
              <FileSpreadsheet className="h-8 w-8 text-[#b4b7c2]" />
              <p className="text-sm font-medium text-[#525560]">
                No Spreadsheets Connected
              </p>
              <p className="max-w-sm text-xs text-[#8c909c]">
                Click Add Spreadsheet to link your PR Control Google Sheet.
              </p>
            </div>
          ) : (
            sources.map((item) => {
              const { source, activeMapping } = item;
              const isSyncing = syncingSourceId === source.id;
              return (
                <div
                  key={source.id}
                  className="flex flex-wrap items-center justify-between gap-4 px-5 py-4 transition-colors hover:bg-[#fafbfc]"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span className="text-sm font-semibold text-[#141418]">
                        {source.displayName}
                      </span>
                      <select
                        value={source.status}
                        title="Active spreadsheets auto-sync every 60 seconds; Archived and Future spreadsheets do not auto-sync."
                        onChange={(e) => {
                          const next = e.target.value as
                            | "active"
                            | "archived"
                            | "future";
                          void updateGoogleSheetSourceStatus(
                            source.id,
                            next
                          ).then(loadAll);
                        }}
                        className="h-7 rounded-full border border-[#e6e8ee] bg-[#f7f8fa] px-2.5 text-xs font-medium text-[#525560]"
                      >
                        <option value="active">Active</option>
                        <option value="archived">Archived</option>
                        <option value="future">Future</option>
                      </select>
                    </div>
                    <p className="text-xs text-[#8c909c] tabular-nums">
                      Last synced:{" "}
                      {source.lastSyncedAt
                        ? formatDateTime(source.lastSyncedAt)
                        : "Never"}
                      {!activeMapping ? " · Column mapping required" : ""}
                    </p>
                    {latestErrorsBySource[source.id] && (
                      <p className="mt-1 flex items-center gap-1.5 text-xs text-amber-700">
                        <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                        <span className="truncate max-w-xl">
                          {latestErrorsBySource[source.id]}
                        </span>
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleOpenSheet(source.spreadsheetId)}
                      className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[#e6e8ee] bg-white px-3.5 text-xs font-medium text-[#525560] transition hover:bg-[#f7f8fa]"
                    >
                      <ExternalLink className="h-3.5 w-3.5 text-[#8c909c]" />
                      Open Sheet
                    </button>
                    <button
                      type="button"
                      onClick={() => void openMappingModal(item)}
                      className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[#e6e8ee] bg-white px-3.5 text-xs font-medium text-[#525560] transition hover:bg-[#f7f8fa]"
                    >
                      <Settings2 className="h-3.5 w-3.5 text-[#8c909c]" />
                      Map Columns
                    </button>
                    <button
                      type="button"
                      disabled={!activeMapping || isSyncing}
                      onClick={() => void handleSyncSource(source.id)}
                      className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[#141418] px-4 text-xs font-medium text-white shadow-xs transition hover:bg-[#24242c] disabled:opacity-40"
                    >
                      <RefreshCw
                        className={`h-3.5 w-3.5 ${isSyncing ? "animate-spin" : ""}`}
                      />
                      {isSyncing ? "Syncing..." : "Sync Now"}
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </Card>

      {/* Pending Source Changes Review */}
      {reviews.length > 0 && (
        <Card className="overflow-hidden border-amber-200/90">
          <CardHeader className="flex items-center justify-between bg-amber-50/50">
            <div className="flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-amber-500" />
              <h3 className="text-[15px] font-semibold text-[#141418]">
                Pending Updates ({reviews.length})
              </h3>
            </div>
            <span className="text-xs text-[#757a88]">
              Review changes before updating local records
            </span>
          </CardHeader>
          <div className="divide-y divide-[#f2f3f7]">
            {reviews.map((rev) => (
              <div key={rev.id} className="space-y-3.5 p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <button
                      type="button"
                      onClick={() => onOpenDocument(rev.documentId)}
                      className="font-mono text-sm font-semibold text-[#141418] hover:underline"
                    >
                      PR {rev.prNumber}
                    </button>
                    <span className="ml-2.5 text-xs text-[#8c909c] tabular-nums">
                      {rev.sourceRowReference ?? ""} ·{" "}
                      {formatDateTime(rev.createdAt)}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleResolveReview(rev.id, "reject")}
                      className="inline-flex h-8.5 items-center gap-1 rounded-full border border-[#e6e8ee] bg-white px-3.5 text-xs font-medium text-[#525560] hover:bg-[#f7f8fa]"
                    >
                      <X className="h-3.5 w-3.5" />
                      Keep Local
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void handleResolveReview(rev.id, "approve")
                      }
                      className="inline-flex h-8.5 items-center gap-1 rounded-full bg-[#141418] px-4 text-xs font-medium text-white hover:bg-[#24242c]"
                    >
                      <Check className="h-3.5 w-3.5" />
                      Apply Update
                    </button>
                  </div>
                </div>

                <div className="grid gap-3 text-xs sm:grid-cols-2">
                  <div className="rounded-xl border border-[#eceef2] bg-[#fafbfc] p-3.5 space-y-1">
                    <p className="font-semibold text-[#757a88]">Current</p>
                    <p className="text-[#525560]">
                      <span className="text-[#8c909c]">End User:</span>{" "}
                      {rev.currentRequestingOffice || "—"}
                    </p>
                    <p className="text-[#525560]">
                      <span className="text-[#8c909c]">Title:</span>{" "}
                      {rev.currentParticulars || "—"}
                    </p>
                    <p className="text-[#525560] tabular-nums">
                      <span className="text-[#8c909c]">ABC:</span>{" "}
                      {formatCurrency(rev.currentAmount)}
                    </p>
                  </div>
                  <div className="rounded-xl border border-[#bfdbfe] bg-[#eff6ff]/60 p-3.5 space-y-1">
                    <p className="font-semibold text-[#1a6df5]">
                      Updated in Google Sheet
                    </p>
                    <p className="text-[#141418]">
                      <span className="text-[#6b7080]">End User:</span>{" "}
                      {rev.incomingRequestingOffice || "—"}
                    </p>
                    <p className="text-[#141418]">
                      <span className="text-[#6b7080]">Title:</span>{" "}
                      {rev.incomingParticulars || "—"}
                    </p>
                    <p className="text-[#141418] tabular-nums">
                      <span className="text-[#6b7080]">ABC:</span>{" "}
                      {formatCurrency(rev.incomingAmount)}
                    </p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* OAuth Client Configuration Modal */}
      {showOAuthModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#141418]/45 p-4 backdrop-blur-[2px]">
          <Card className="w-full max-w-md shadow-xl">
            <CardHeader>
              <h3 className="text-base font-semibold text-[#141418]">
                Google OAuth Desktop Client
              </h3>
              <p className="mt-1 text-xs text-[#8c909c]">
                Stored securely in Windows Credential Manager.
              </p>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSaveOAuthClient} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-[#525560]">
                    Client ID *
                  </label>
                  <input
                    type="text"
                    required
                    value={clientId}
                    onChange={(e) => setClientId(e.target.value)}
                    placeholder="xxxx.apps.googleusercontent.com"
                    className="mt-1 h-10 w-full rounded-xl border border-[#e6e8ee] px-3 font-mono text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#525560]">
                    Client Secret *
                  </label>
                  <input
                    type="password"
                    required
                    value={clientSecret}
                    onChange={(e) => setClientSecret(e.target.value)}
                    className="mt-1 h-10 w-full rounded-xl border border-[#e6e8ee] px-3 font-mono text-xs"
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowOAuthModal(false)}
                    className="h-9 rounded-full border border-[#e6e8ee] bg-white px-4 text-xs font-medium text-[#525560]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="h-9 rounded-full bg-[#141418] px-5 text-xs font-medium text-white hover:bg-[#24242c]"
                  >
                    Save
                  </button>
                </div>
              </form>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Add Spreadsheet Modal */}
      {showAddSource && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#141418]/45 p-4 backdrop-blur-[2px]">
          <Card className="w-full max-w-lg shadow-xl">
            <CardHeader>
              <h3 className="text-base font-semibold text-[#141418]">
                Add Google Spreadsheet
              </h3>
            </CardHeader>
            <CardContent className="space-y-4">
              {auth.connected && isOnline && (
                <div className="space-y-2 rounded-xl border border-[#eceef2] bg-[#fafbfc] p-3.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-[#525560]">
                      Pick from Google Drive
                    </span>
                    <button
                      type="button"
                      disabled={loadingDrive}
                      onClick={() => void handleFetchDriveFiles()}
                      className="text-xs font-medium text-[#525560] hover:text-[#141418] hover:underline"
                    >
                      {loadingDrive ? "Loading..." : "Load My Spreadsheets"}
                    </button>
                  </div>
                  {driveFiles.length > 0 && (
                    <select
                      onChange={(e) => {
                        const found = driveFiles.find(
                          (f) => f.spreadsheetId === e.target.value
                        );
                        if (found) {
                          setSheetInput(found.spreadsheetId);
                          setDisplayName(found.name);
                        }
                      }}
                      className="h-9 w-full rounded-lg border border-[#e6e8ee] bg-white px-2.5 text-xs"
                    >
                      <option value="">-- Select a Google Spreadsheet --</option>
                      {driveFiles.map((f) => (
                        <option key={f.spreadsheetId} value={f.spreadsheetId}>
                          {f.name}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              )}

              <form onSubmit={handleRegisterSource} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-[#525560]">
                    Spreadsheet URL or ID *
                  </label>
                  <input
                    type="text"
                    required
                    value={sheetInput}
                    onChange={(e) => setSheetInput(e.target.value)}
                    placeholder="https://docs.google.com/spreadsheets/d/..."
                    className="mt-1 h-10 w-full rounded-xl border border-[#e6e8ee] px-3 font-mono text-xs"
                  />
                </div>
                <div className="grid gap-3 sm:grid-cols-3">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-[#525560]">
                      Display Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder="e.g. PR Control 2027"
                      className="mt-1 h-10 w-full rounded-xl border border-[#e6e8ee] px-3 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#525560]">
                      Control Year *
                    </label>
                    <input
                      type="number"
                      required
                      min={2020}
                      max={2099}
                      value={controlYear}
                      onChange={(e) => setControlYear(e.target.value)}
                      className="mt-1 h-10 w-full rounded-xl border border-[#e6e8ee] px-3 text-sm"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#525560]">
                    Status
                  </label>
                  <select
                    value={sourceStatus}
                    onChange={(e) =>
                      setSourceStatus(
                        e.target.value as "active" | "archived" | "future"
                      )
                    }
                    className="mt-1 h-10 w-full rounded-xl border border-[#e6e8ee] bg-white px-3 text-sm"
                  >
                    <option value="active">Active (Auto-sync)</option>
                    <option value="archived">Archived</option>
                    <option value="future">Future</option>
                  </select>
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowAddSource(false)}
                    className="h-9 rounded-full border border-[#e6e8ee] bg-white px-4 text-xs font-medium text-[#525560]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="h-9 rounded-full bg-[#141418] px-5 text-xs font-medium text-white hover:bg-[#24242c]"
                  >
                    Save Spreadsheet
                  </button>
                </div>
              </form>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Worksheet & Column Mapping Modal */}
      {mappingSource && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#141418]/45 p-4 backdrop-blur-[2px]">
          <Card className="w-full max-w-lg shadow-xl">
            <CardHeader>
              <h3 className="text-base font-semibold text-[#141418]">
                Map Columns — {mappingSource.source.displayName}
              </h3>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSaveMapping} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-[#525560]">
                    Worksheet / Tab Name *{" "}
                    {loadingTabs && (
                      <span className="text-[#1a6df5]">(loading...)</span>
                    )}
                  </label>
                  {availableTabs.length > 0 ? (
                    <select
                      value={tabName}
                      onChange={(e) => setTabName(e.target.value)}
                      className="mt-1 h-10 w-full rounded-xl border border-[#e6e8ee] bg-white px-3 text-sm"
                    >
                      {availableTabs.map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      type="text"
                      required
                      value={tabName}
                      onChange={(e) => setTabName(e.target.value)}
                      placeholder="e.g. Progress Tracker"
                      className="mt-1 h-10 w-full rounded-xl border border-[#e6e8ee] px-3 text-sm"
                    />
                  )}
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-[#525560]">
                      Header Row #
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={headerRow}
                      onChange={(e) => setHeaderRow(e.target.value)}
                      className="mt-1 h-10 w-full rounded-xl border border-[#e6e8ee] px-3 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#525560]">
                      Data Start Row #
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={dataStartRow}
                      onChange={(e) => setDataStartRow(e.target.value)}
                      className="mt-1 h-10 w-full rounded-xl border border-[#e6e8ee] px-3 text-sm"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                  <div>
                    <label className="block text-xs font-medium text-[#525560]">
                      Date Col
                    </label>
                    <input
                      type="text"
                      value={dateCol}
                      onChange={(e) => setDateCol(e.target.value)}
                      placeholder="B"
                      className="mt-1 h-10 w-full rounded-xl border border-[#e6e8ee] px-3 font-mono text-sm uppercase"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#525560]">
                      PR Number Col *
                    </label>
                    <input
                      type="text"
                      required
                      value={prCol}
                      onChange={(e) => setPrCol(e.target.value)}
                      placeholder="C"
                      className="mt-1 h-10 w-full rounded-xl border border-[#e6e8ee] px-3 font-mono text-sm uppercase"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#525560]">
                      Project Title Col
                    </label>
                    <input
                      type="text"
                      value={particularsCol}
                      onChange={(e) => setParticularsCol(e.target.value)}
                      placeholder="D"
                      className="mt-1 h-10 w-full rounded-xl border border-[#e6e8ee] px-3 font-mono text-sm uppercase"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#525560]">
                      End User Col
                    </label>
                    <input
                      type="text"
                      value={officeCol}
                      onChange={(e) => setOfficeCol(e.target.value)}
                      placeholder="E"
                      className="mt-1 h-10 w-full rounded-xl border border-[#e6e8ee] px-3 font-mono text-sm uppercase"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#525560]">
                      ABC (Amount) Col
                    </label>
                    <input
                      type="text"
                      value={amountCol}
                      onChange={(e) => setAmountCol(e.target.value)}
                      placeholder="F"
                      className="mt-1 h-10 w-full rounded-xl border border-[#e6e8ee] px-3 font-mono text-sm uppercase"
                    />
                  </div>
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setMappingSource(null)}
                    className="h-9 rounded-full border border-[#e6e8ee] bg-white px-4 text-xs font-medium text-[#525560]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="h-9 rounded-full bg-[#141418] px-5 text-xs font-medium text-white hover:bg-[#24242c]"
                  >
                    Save Mapping
                  </button>
                </div>
              </form>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
