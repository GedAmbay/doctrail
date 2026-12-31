import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  DatabaseBackup,
  HardDriveDownload,
  RotateCcw,
  ShieldCheck,
} from "lucide-react";
import { Card, CardContent, CardHeader } from "@/components/ui/Card";
import {
  createManualBackup,
  getAutoBackupEnabled,
  getBackupsDirectory,
  listBackups,
  restoreFromBackup,
  setAutoBackupEnabled,
} from "@/services/admin";
import { getDatabaseHealth } from "@/services/tauri";
import { formatDateTime } from "@/services/documents";
import type { BackupFileInfo } from "@/types/admin";
import type { DatabaseHealth } from "@/types/navigation";

export function BackupRestorePage() {
  const [health, setHealth] = useState<DatabaseHealth | null>(null);
  const [backupDir, setBackupDir] = useState("");
  const [backups, setBackups] = useState<BackupFileInfo[]>([]);
  const [autoBackup, setAutoBackup] = useState(true);
  const [usbDir, setUsbDir] = useState("");
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  // Restore confirmation modal
  const [restoreTarget, setRestoreTarget] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    try {
      const [h, dir, list, autoB] = await Promise.all([
        getDatabaseHealth(),
        getBackupsDirectory(),
        listBackups(),
        getAutoBackupEnabled(),
      ]);
      setHealth(h);
      setBackupDir(dir);
      setBackups(list);
      setAutoBackup(autoB);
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

  const handleBackup = async (customDir?: string) => {
    setBusy(true);
    setFeedback(null);
    try {
      const res = await createManualBackup({ customDir });
      setFeedback({
        type: res.success ? "success" : "error",
        text: `${res.message} Saved to ${res.backupPath}`,
      });
      await loadAll();
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmRestore = async () => {
    if (!restoreTarget) return;
    setBusy(true);
    setFeedback(null);
    try {
      const res = await restoreFromBackup(restoreTarget);
      setRestoreTarget(null);
      setFeedback({
        type: "success",
        text: res.message,
      });
      await loadAll();
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {feedback && (
        <div
          className={`flex items-start gap-2 rounded-md border px-4 py-3 text-sm ${
            feedback.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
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

      {/* Database Integrity & Manual Backup */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-[#141418]" />
                <h3 className="text-[15px] font-semibold text-slate-900">
                  Database Health &amp; Backups
                </h3>
              </div>
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600">
                <span
                  className={`h-2 w-2 rounded-full ${
                    health?.integrityOk ? "bg-emerald-500" : "bg-rose-500"
                  }`}
                />
                {health?.integrityOk ? "Integrity Verified" : "Check Required"}
              </span>
            </div>
          </CardHeader>
          <CardContent className="space-y-3 text-sm text-slate-600">
            <div>
              <p className="font-semibold text-slate-700">Live Database Path</p>
              <p className="mt-0.5 font-mono break-all">
                {health?.databasePath ??
                  "%APPDATA%\\DocTrail\\database\\doctrail.db"}
              </p>
            </div>
            <div>
              <p className="font-semibold text-slate-700">Local Backup Folder</p>
              <p className="mt-0.5 font-mono break-all">{backupDir}</p>
            </div>
            <div className="flex flex-wrap gap-3 pt-1">
              <span>
                Documents: <strong>{health?.documentCount ?? 0}</strong>
              </span>
              <span>
                Movements: <strong>{health?.movementLogCount ?? 0}</strong>
              </span>
              <span>
                Print Logs: <strong>{health?.printLogCount ?? 0}</strong>
              </span>
              <span>
                Sync Logs: <strong>{health?.syncLogCount ?? 0}</strong>
              </span>
            </div>
            <label
              htmlFor="backup-auto-daily"
              className="flex cursor-pointer items-center gap-2.5 border-t border-slate-100 pt-3 text-xs font-medium text-slate-700"
            >
              <input
                id="backup-auto-daily"
                type="checkbox"
                checked={autoBackup}
                onChange={(e) => {
                  const next = e.target.checked;
                  setAutoBackup(next);
                  void setAutoBackupEnabled(next);
                }}
                className="h-4 w-4 rounded border-slate-300 accent-[#1a6df5]"
              />
              Automatically create a daily backup on startup
            </label>
            <div className="pt-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleBackup()}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#141418] px-4 py-2 text-sm font-semibold text-white hover:bg-[#24242c] disabled:opacity-50"
              >
                <DatabaseBackup className="h-4 w-4" />
                {busy ? "Creating Backup..." : "Create Manual Backup Now"}
              </button>
            </div>
          </CardContent>
        </Card>

        {/* Export Backup to External USB Drive */}
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <HardDriveDownload className="h-4 w-4 text-[#141418]" />
              <h3 className="text-sm font-semibold text-slate-900">
                Backup to External USB Drive / Folder
              </h3>
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            <p className="text-sm text-slate-600">
              Enter a destination directory on an external USB drive (for
              example <code className="font-mono">E:\DocTrail-Backups</code>)
              to save a verified WAL-safe SQLite snapshot.
            </p>
            <input
              type="text"
              value={usbDir}
              onChange={(e) => setUsbDir(e.target.value)}
              placeholder="e.g. E:\DocTrail-Backups"
              className="w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-sm"
            />
            <button
              type="button"
              disabled={busy || !usbDir.trim()}
              onClick={() => void handleBackup(usbDir.trim())}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#141418] px-4 py-2 text-sm font-semibold text-white hover:bg-[#24242c] disabled:opacity-50"
            >
              <HardDriveDownload className="h-4 w-4" />
              Export Verified Backup to Folder
            </button>
          </CardContent>
        </Card>
      </div>

      {/* Backup History Table */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <h3 className="text-[15px] font-semibold text-slate-900">
              Backup History ({backups.length})
            </h3>
          </div>
        </CardHeader>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-sm font-semibold uppercase text-slate-600">
              <tr>
                <th className="px-4 py-2.5">Backup Filename</th>
                <th className="px-4 py-2.5">Date Modified</th>
                <th className="px-4 py-2.5 text-right">Size</th>
                <th className="px-4 py-2.5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {backups.length === 0 ? (
                <tr>
                  <td
                    colSpan={4}
                    className="px-4 py-8 text-center text-sm text-slate-500"
                  >
                    No backups found yet. Click{" "}
                    <strong>Create Manual Backup Now</strong> above.
                  </td>
                </tr>
              ) : (
                backups.map((b) => (
                  <tr key={b.fullPath}>
                    <td className="px-4 py-2.5 font-mono text-sm font-semibold text-[#141418]">
                      {b.fileName}
                    </td>
                    <td className="px-4 py-2.5 text-sm text-slate-600">
                      {formatDateTime(b.modifiedAt)}
                    </td>
                    <td className="px-4 py-2.5 text-right text-sm text-slate-600">
                      {Math.max(1, Math.round(b.sizeBytes / 1024))} KB
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => setRestoreTarget(b.fullPath)}
                        className="inline-flex items-center gap-1 rounded border border-amber-300 bg-amber-50 px-2.5 py-1 text-sm font-semibold text-amber-900 hover:bg-amber-100"
                      >
                        <RotateCcw className="h-3 w-3" />
                        Restore
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Restore Confirmation Modal */}
      {restoreTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <Card className="w-full max-w-md shadow-xl">
            <CardHeader>
              <h3 className="text-base font-semibold text-slate-900">
                Confirm Database Restore
              </h3>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950">
                <p className="font-semibold">
                  Are you sure you want to restore the database from this backup?
                </p>
                <p className="mt-1 font-mono break-all">{restoreTarget}</p>
                <p className="mt-2">
                  DocTrail will first verify SQLite integrity and automatically
                  save a pre-restore safety backup before replacing live data.
                </p>
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setRestoreTarget(null)}
                  className="rounded-md border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleConfirmRestore()}
                  className="rounded-md bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-50"
                >
                  {busy ? "Restoring..." : "Confirm Restore"}
                </button>
              </div>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
