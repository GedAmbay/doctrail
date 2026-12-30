import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  CloudOff,
  FileSpreadsheet,
  KeyRound,
  Link2,
  LogOut,
  Plus,
  RefreshCw,
  Settings2,
  ShieldCheck,
  X,
} from "lucide-react";
import { Card, CardContent, CardHeader } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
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
  const [syncLogs, setSyncLogs] = useState<SyncLogRecord[]>([]);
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
  const [controlYear, setControlYear] = useState(String(new Date().getFullYear()));
  const [sourceStatus, setSourceStatus] = useState<"active" | "archived" | "future">("active");

  // Mapping modal
  const [mappingSource, setMappingSource] = useState<GoogleSheetSourceSummary | null>(null);
  const [availableTabs, setAvailableTabs] = useState<string[]>([]);
  const [loadingTabs, setLoadingTabs] = useState(false);
  const [tabName, setTabName] = useState("");
  const [headerRow, setHeaderRow] = useState("1");
  const [dataStartRow, setDataStartRow] = useState("2");
  const [prCol, setPrCol] = useState("A");
  const [officeCol, setOfficeCol] = useState("B");
  const [particularsCol, setParticularsCol] = useState("C");
  const [amountCol, setAmountCol] = useState("D");
  const [dateCol, setDateCol] = useState("");
  const [remarksCol, setRemarksCol] = useState("");

  const [syncingSourceId, setSyncingSourceId] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    try {
      const [authRes, sourcesRes, reviewsRes, logsRes] = await Promise.all([
        getGoogleAuthStatus(),
        listGoogleSheetSources(),
        listPendingChangeReviews(),
        listSyncLogs({ limit: 40 }),
      ]);
      setAuth(authRes);
      setSources(sourcesRes);
      setReviews(reviewsRes);
      setSyncLogs(logsRes);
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
        text: "Google OAuth 2.0 desktop credentials saved securely in Windows Credential Manager.",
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
        text: "Internet connection is required to sign in with Google OAuth 2.0.",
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
        text: `Connected Google account${status.email ? ` (${status.email})` : ""}. Tokens stored in Windows Credential Manager.`,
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
        text: "Disconnected Google account and removed tokens from Windows Credential Manager.",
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
        text: "PR Control Google Spreadsheet registered by Spreadsheet ID.",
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
    setHeaderRow(String(m?.headerRow ?? 1));
    setDataStartRow(String(m?.dataStartRow ?? 2));
    setPrCol(m?.prNumberCol ?? "A");
    setOfficeCol(m?.requestingOfficeCol ?? "B");
    setParticularsCol(m?.particularsCol ?? "C");
    setAmountCol(m?.amountCol ?? "D");
    setDateCol(m?.dateCol ?? "");
    setRemarksCol(m?.remarksCol ?? "");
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
        // User can still type tab name manually if offline or unauthorized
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
        headerRow: Number(headerRow) || 1,
        dataStartRow: Number(dataStartRow) || 2,
        prNumberCol: prCol,
        requestingOfficeCol: officeCol || undefined,
        particularsCol: particularsCol || undefined,
        amountCol: amountCol || undefined,
        dateCol: dateCol || undefined,
        remarksCol: remarksCol || undefined,
      });
      setMappingSource(null);
      await loadAll();
      setFeedback({
        type: "success",
        text: "Worksheet/tab and column mappings saved.",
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
            ? "Approved Google Sheets change and updated local PR metadata (tracking history preserved)."
            : "Kept existing local PR information and dismissed source change.",
      });
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : String(err),
      });
    }
  };

  return (
    <div className="space-y-6">
      {/* Offline Banner */}
      {!isOnline && (
        <div className="flex items-start gap-3 rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
          <CloudOff className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
          <div>
            <p className="font-semibold">
              Offline Mode — Google Sheets Synchronization Unavailable
            </p>
            <p className="mt-0.5 text-xs text-amber-900">
              Previously synchronized PR records, barcode scanning, movement
              tracking, and tracking slip printing remain fully accessible
              locally. Retry synchronization once internet connectivity returns.
            </p>
          </div>
        </div>
      )}

      {feedback && (
        <div
          className={`flex items-start gap-2.5 rounded-md border px-4 py-3 text-sm ${
            feedback.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : feedback.type === "offline"
                ? "border-amber-200 bg-amber-50 text-amber-900"
                : "border-red-200 bg-red-50 text-red-700"
          }`}
        >
          {feedback.type === "success" ? (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          ) : (
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Google OAuth 2.0 Account Card */}
      <Card>
        <CardContent className="flex flex-wrap items-center justify-between gap-4 p-5">
          <div className="flex items-start gap-3.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#0f2942] text-white">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-semibold text-slate-900">
                  Google Sheets OAuth 2.0 Connection
                </h2>
                <Badge variant={auth.connected ? "in" : "neutral"}>
                  {auth.connected ? "Connected" : "Not Connected"}
                </Badge>
              </div>
              <p className="mt-0.5 text-xs text-slate-600">
                {auth.connected
                  ? `Signed in as ${auth.email ?? "Google Account"} · Tokens stored securely in Windows Credential Manager (private read-only access).`
                  : "Connect a Google account with private access to your annual PR Control spreadsheets. Credentials are stored in Windows Credential Manager, never in frontend code."}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowOAuthModal(true)}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <KeyRound className="h-3.5 w-3.5" />
              {auth.hasClientConfig
                ? "Update OAuth Client"
                : "Configure OAuth Client"}
            </button>

            {auth.connected ? (
              <button
                type="button"
                onClick={() => void handleDisconnectGoogle()}
                className="inline-flex items-center gap-1.5 rounded-md border border-red-200 bg-white px-3 py-2 text-xs font-medium text-red-700 hover:bg-red-50"
              >
                <LogOut className="h-3.5 w-3.5" />
                Disconnect
              </button>
            ) : (
              <button
                type="button"
                disabled={!auth.hasClientConfig || connecting || !isOnline}
                onClick={() => void handleConnectGoogle()}
                className="inline-flex items-center gap-1.5 rounded-md bg-[#1d4ed8] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#1e40af] disabled:opacity-50"
              >
                <Link2 className="h-3.5 w-3.5" />
                {connecting ? "Waiting for Browser..." : "Connect Google Account"}
              </button>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Annual PR Control Spreadsheets */}
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Registered Annual PR Control Spreadsheets ({sources.length})
              </h3>
              <p className="text-xs text-slate-500">
                Tracked permanently by immutable Google Spreadsheet ID (e.g. PR
                Control 2026 — Archived, PR Control 2027 — Active).
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowAddSource(true)}
              className="inline-flex items-center gap-1.5 rounded-md bg-[#0f2942] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#173a5c]"
            >
              <Plus className="h-4 w-4" />
              Add PR Control Spreadsheet
            </button>
          </div>
        </CardHeader>

        <div className="divide-y divide-slate-100">
          {sources.length === 0 ? (
            <div className="flex flex-col items-center gap-2 py-12 text-center">
              <FileSpreadsheet className="h-8 w-8 text-slate-400" />
              <p className="text-sm font-medium text-slate-700">
                No Google Spreadsheets Registered Yet
              </p>
              <p className="max-w-md text-xs text-slate-500">
                Click <strong>Add PR Control Spreadsheet</strong> to select an
                existing Google Sheet from Drive or paste its Spreadsheet URL/ID.
              </p>
            </div>
          ) : (
            sources.map((item) => {
              const { source, importedCount, activeMapping } = item;
              const isSyncing = syncingSourceId === source.id;
              return (
                <div
                  key={source.id}
                  className="flex flex-wrap items-center justify-between gap-4 px-5 py-4"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-slate-900">
                        {source.displayName}
                      </span>
                      <Badge variant="navy">{source.controlYear}</Badge>
                      <select
                        value={source.status}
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
                        className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-xs font-medium text-slate-700"
                      >
                        <option value="active">Active</option>
                        <option value="archived">Archived</option>
                        <option value="future">Future</option>
                      </select>
                    </div>
                    <p className="font-mono text-[11px] text-slate-500 break-all">
                      Spreadsheet ID: {source.spreadsheetId}
                    </p>
                    <p className="text-xs text-slate-600">
                      Imported PRs: <strong>{importedCount}</strong> · Tab:{" "}
                      <strong>
                        {activeMapping
                          ? `${activeMapping.tabName} (PR Col ${activeMapping.prNumberCol}, start row ${activeMapping.dataStartRow})`
                          : "Not mapped yet"}
                      </strong>{" "}
                      · Last Sync:{" "}
                      <strong>{formatDateTime(source.lastSyncedAt)}</strong>
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void openMappingModal(item)}
                      className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      <Settings2 className="h-3.5 w-3.5" />
                      Map Tab &amp; Columns
                    </button>
                    <button
                      type="button"
                      disabled={!activeMapping || isSyncing}
                      onClick={() => void handleSyncSource(source.id)}
                      className="inline-flex items-center gap-1.5 rounded-md bg-[#1d4ed8] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#1e40af] disabled:opacity-50"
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

      {/* Pending Source Changes Review (No Silent Overwrites!) */}
      {reviews.length > 0 && (
        <Card className="border-amber-300">
          <CardHeader className="bg-amber-50/60">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 text-amber-700" />
                <h3 className="text-sm font-semibold text-amber-950">
                  Source Changes Requiring Review ({reviews.length})
                </h3>
              </div>
              <span className="text-xs text-amber-800">
                DocTrail never silently overwrites local PR records. Review
                below before applying changes.
              </span>
            </div>
          </CardHeader>
          <div className="divide-y divide-slate-100">
            {reviews.map((rev) => (
              <div key={rev.id} className="space-y-3 p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <button
                      type="button"
                      onClick={() => onOpenDocument(rev.documentId)}
                      className="font-mono text-sm font-bold text-[#0f2942] hover:underline"
                    >
                      PR {rev.prNumber}
                    </button>
                    <span className="ml-2 text-xs text-slate-500">
                      {rev.sourceRowReference ?? ""} · Detected{" "}
                      {formatDateTime(rev.createdAt)}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleResolveReview(rev.id, "reject")}
                      className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      <X className="h-3.5 w-3.5" />
                      Keep Local
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void handleResolveReview(rev.id, "approve")
                      }
                      className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                    >
                      <Check className="h-3.5 w-3.5" />
                      Approve &amp; Update Metadata
                    </button>
                  </div>
                </div>

                <div className="grid gap-3 text-xs sm:grid-cols-2">
                  <div className="rounded border border-slate-200 bg-slate-50 p-3">
                    <p className="font-semibold text-slate-600">
                      Current Local Record
                    </p>
                    <p className="mt-1">
                      <strong>Office:</strong> {rev.currentRequestingOffice}
                    </p>
                    <p>
                      <strong>Particulars:</strong> {rev.currentParticulars}
                    </p>
                    <p>
                      <strong>Amount:</strong>{" "}
                      {formatCurrency(rev.currentAmount)}
                    </p>
                  </div>
                  <div className="rounded border border-amber-200 bg-amber-50/50 p-3">
                    <p className="font-semibold text-amber-900">
                      Incoming Google Sheet Record
                    </p>
                    <p className="mt-1">
                      <strong>Office:</strong> {rev.incomingRequestingOffice}
                    </p>
                    <p>
                      <strong>Particulars:</strong> {rev.incomingParticulars}
                    </p>
                    <p>
                      <strong>Amount:</strong>{" "}
                      {formatCurrency(rev.incomingAmount)}
                    </p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* Synchronization History (sync_logs) */}
      <Card>
        <CardHeader>
          <h3 className="text-sm font-semibold text-slate-900">
            Synchronization History (`sync_logs`)
          </h3>
        </CardHeader>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-600">
              <tr>
                <th className="px-4 py-2.5">Started</th>
                <th className="px-4 py-2.5">Tab</th>
                <th className="px-4 py-2.5">Status</th>
                <th className="px-4 py-2.5 text-right">Scanned</th>
                <th className="px-4 py-2.5 text-right">Imported</th>
                <th className="px-4 py-2.5 text-right">Duplicates</th>
                <th className="px-4 py-2.5 text-right">Flagged</th>
                <th className="px-4 py-2.5">Notes / Errors</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {syncLogs.length === 0 ? (
                <tr>
                  <td
                    colSpan={8}
                    className="px-4 py-8 text-center text-xs text-slate-500"
                  >
                    No synchronization runs recorded yet.
                  </td>
                </tr>
              ) : (
                syncLogs.map((log) => (
                  <tr key={log.id}>
                    <td className="px-4 py-2.5 text-xs whitespace-nowrap">
                      {formatDateTime(log.startedAt)}
                    </td>
                    <td className="px-4 py-2.5 text-xs text-slate-700">
                      {log.tabName ?? "—"}
                    </td>
                    <td className="px-4 py-2.5">
                      <Badge
                        variant={
                          log.status === "success"
                            ? "in"
                            : log.status === "offline" || log.status === "partial"
                              ? "out"
                              : "attention"
                        }
                      >
                        {log.status.toUpperCase()}
                      </Badge>
                    </td>
                    <td className="px-4 py-2.5 text-right text-xs">
                      {log.recordsScanned}
                    </td>
                    <td className="px-4 py-2.5 text-right text-xs font-semibold text-emerald-700">
                      {log.recordsImported}
                    </td>
                    <td className="px-4 py-2.5 text-right text-xs text-slate-600">
                      {log.duplicatesDetected}
                    </td>
                    <td className="px-4 py-2.5 text-right text-xs font-semibold text-amber-700">
                      {log.changesFlagged}
                    </td>
                    <td className="max-w-xs truncate px-4 py-2.5 text-xs text-slate-600">
                      {log.errorMessage ?? "OK"}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* OAuth Client Configuration Modal */}
      {showOAuthModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <Card className="w-full max-w-md shadow-xl">
            <CardHeader>
              <h3 className="text-base font-semibold text-slate-900">
                Google OAuth 2.0 Desktop Client
              </h3>
              <p className="mt-1 text-xs text-slate-500">
                Enter your Google Cloud Desktop OAuth Client ID and Client
                Secret. They are stored securely in Windows Credential Manager.
              </p>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSaveOAuthClient} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Google OAuth Client ID *
                  </label>
                  <input
                    type="text"
                    required
                    value={clientId}
                    onChange={(e) => setClientId(e.target.value)}
                    placeholder="xxxx.apps.googleusercontent.com"
                    className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Google OAuth Client Secret *
                  </label>
                  <input
                    type="password"
                    required
                    value={clientSecret}
                    onChange={(e) => setClientSecret(e.target.value)}
                    className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-xs"
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowOAuthModal(false)}
                    className="rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="rounded-md bg-[#0f2942] px-4 py-2 text-xs font-semibold text-white"
                  >
                    Save to Credential Manager
                  </button>
                </div>
              </form>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Add PR Control Spreadsheet Modal */}
      {showAddSource && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <Card className="w-full max-w-lg shadow-xl">
            <CardHeader>
              <h3 className="text-base font-semibold text-slate-900">
                Add Annual PR Control Google Spreadsheet
              </h3>
              <p className="mt-1 text-xs text-slate-500">
                Select an existing private spreadsheet from Google Drive or
                paste its Google Sheets URL / Spreadsheet ID.
              </p>
            </CardHeader>
            <CardContent className="space-y-4">
              {auth.connected && isOnline && (
                <div className="space-y-2 rounded-md border border-slate-200 bg-slate-50 p-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-700">
                      Pick from Connected Google Drive
                    </span>
                    <button
                      type="button"
                      disabled={loadingDrive}
                      onClick={() => void handleFetchDriveFiles()}
                      className="text-xs font-medium text-blue-700 hover:underline"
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
                      className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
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
                  <label className="block text-xs font-medium text-slate-700">
                    Google Spreadsheet URL or ID *
                  </label>
                  <input
                    type="text"
                    required
                    value={sheetInput}
                    onChange={(e) => setSheetInput(e.target.value)}
                    placeholder="https://docs.google.com/spreadsheets/d/1BxiMVs.../edit"
                    className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-xs"
                  />
                </div>
                <div className="grid gap-3 sm:grid-cols-3">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-slate-700">
                      Display Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder="e.g. PR Control 2027"
                      className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700">
                      Control Year *
                    </label>
                    <input
                      type="number"
                      required
                      min={2020}
                      max={2099}
                      value={controlYear}
                      onChange={(e) => setControlYear(e.target.value)}
                      className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Lifecycle Status
                  </label>
                  <select
                    value={sourceStatus}
                    onChange={(e) =>
                      setSourceStatus(
                        e.target.value as "active" | "archived" | "future"
                      )
                    }
                    className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    <option value="active">Active</option>
                    <option value="archived">Archived</option>
                    <option value="future">Future</option>
                  </select>
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowAddSource(false)}
                    className="rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="rounded-md bg-[#1d4ed8] px-4 py-2 text-xs font-semibold text-white"
                  >
                    Save Spreadsheet Source
                  </button>
                </div>
              </form>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Worksheet & Column Mapping Modal */}
      {mappingSource && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <Card className="w-full max-w-lg shadow-xl">
            <CardHeader>
              <h3 className="text-base font-semibold text-slate-900">
                Configure Worksheet &amp; Column Mapping
              </h3>
              <p className="mt-1 text-xs text-slate-500">
                {mappingSource.source.displayName} (ID:{" "}
                <span className="font-mono">
                  {mappingSource.source.spreadsheetId}
                </span>
                )
              </p>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSaveMapping} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Worksheet / Tab Name *{" "}
                    {loadingTabs && (
                      <span className="text-blue-600">(fetching tabs...)</span>
                    )}
                  </label>
                  {availableTabs.length > 0 ? (
                    <select
                      value={tabName}
                      onChange={(e) => setTabName(e.target.value)}
                      className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm"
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
                      placeholder="e.g. Sheet1 or PR Control"
                      className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                    />
                  )}
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700">
                      Header Row #
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={headerRow}
                      onChange={(e) => setHeaderRow(e.target.value)}
                      className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700">
                      Data Start Row #
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={dataStartRow}
                      onChange={(e) => setDataStartRow(e.target.value)}
                      className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700">
                      PR No. Col *
                    </label>
                    <input
                      type="text"
                      required
                      value={prCol}
                      onChange={(e) => setPrCol(e.target.value)}
                      placeholder="A"
                      className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-sm uppercase"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700">
                      Office Col
                    </label>
                    <input
                      type="text"
                      value={officeCol}
                      onChange={(e) => setOfficeCol(e.target.value)}
                      placeholder="B"
                      className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-sm uppercase"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700">
                      Particulars Col
                    </label>
                    <input
                      type="text"
                      value={particularsCol}
                      onChange={(e) => setParticularsCol(e.target.value)}
                      placeholder="C"
                      className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-sm uppercase"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700">
                      Amount Col
                    </label>
                    <input
                      type="text"
                      value={amountCol}
                      onChange={(e) => setAmountCol(e.target.value)}
                      placeholder="D"
                      className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-sm uppercase"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700">
                      Date Col
                    </label>
                    <input
                      type="text"
                      value={dateCol}
                      onChange={(e) => setDateCol(e.target.value)}
                      placeholder="E"
                      className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-sm uppercase"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700">
                      Remarks Col
                    </label>
                    <input
                      type="text"
                      value={remarksCol}
                      onChange={(e) => setRemarksCol(e.target.value)}
                      placeholder="F"
                      className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-sm uppercase"
                    />
                  </div>
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setMappingSource(null)}
                    className="rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="rounded-md bg-[#1d4ed8] px-4 py-2 text-xs font-semibold text-white"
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
