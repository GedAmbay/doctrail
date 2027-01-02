import { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  Download,
  Loader2,
  MapPin,
  Plus,
  RefreshCw,
  Save,
  Trash2,
  Users,
} from "lucide-react";
import { getVersion } from "@tauri-apps/api/app";
import { check, type Update } from "@tauri-apps/plugin-updater";
import { relaunch } from "@tauri-apps/plugin-process";
import { Card, CardContent, CardHeader } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { FloatingInput } from "@/components/ui/FloatingField";
import { isTauriRuntime } from "@/services/tauri";
import {
  addBacStaff,
  createAppLocation,
  deleteAppLocation,
  listAppLocations,
  listBacStaff,
  removeBacStaff,
} from "@/services/admin";
import {
  getTrackingSlipSettings,
  saveTrackingSlipSettings,
} from "@/services/printing";
import type { LocationRecord } from "@/types/admin";
import type { TrackingSlipSettings } from "@/types/printing";

export function SettingsPage() {
  const [slipSettings, setSlipSettings] = useState<TrackingSlipSettings | null>(
    null
  );
  const [locations, setLocations] = useState<LocationRecord[]>([]);
  const [staffList, setStaffList] = useState<string[]>([]);
  const [locName, setLocName] = useState("");
  const [newStaffName, setNewStaffName] = useState("");
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // App Updates state
  const [appVersion, setAppVersion] = useState("0.1.0");
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [installingUpdate, setInstallingUpdate] = useState(false);
  const [downloadProgress, setDownloadProgress] = useState<number | null>(null);
  const [availableUpdate, setAvailableUpdate] = useState<Update | null>(null);
  const [updateStatus, setUpdateStatus] = useState<string | null>(null);
  const [updateError, setUpdateError] = useState<string | null>(null);

  useEffect(() => {
    if (!isTauriRuntime()) return;
    getVersion()
      .then(setAppVersion)
      .catch(() => {});
  }, []);

  const handleCheckForUpdates = async () => {
    if (!isTauriRuntime()) {
      setUpdateError("Update checks are only available in the desktop app.");
      return;
    }
    setCheckingUpdate(true);
    setUpdateError(null);
    setUpdateStatus(null);
    setAvailableUpdate(null);
    try {
      const update = await check();
      if (update) {
        setAvailableUpdate(update);
        setUpdateStatus(`Version ${update.version} is available.`);
      } else {
        setUpdateStatus("DocTrail is up to date.");
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setUpdateError(
        msg.toLowerCase().includes("network") ||
          msg.toLowerCase().includes("dns") ||
          msg.toLowerCase().includes("connect")
          ? "Unable to reach the update server. Check your internet connection and try again."
          : `Could not check for updates: ${msg}`
      );
    } finally {
      setCheckingUpdate(false);
    }
  };

  const handleInstallUpdate = async () => {
    if (!availableUpdate) return;
    setInstallingUpdate(true);
    setUpdateError(null);
    setDownloadProgress(0);
    try {
      let downloaded = 0;
      let contentLength = 0;
      await availableUpdate.downloadAndInstall((event) => {
        if (event.event === "Started") {
          contentLength = event.data.contentLength ?? 0;
          downloaded = 0;
          setDownloadProgress(0);
        } else if (event.event === "Progress") {
          downloaded += event.data.chunkLength;
          if (contentLength > 0) {
            setDownloadProgress(
              Math.min(100, Math.round((downloaded / contentLength) * 100))
            );
          }
        } else if (event.event === "Finished") {
          setDownloadProgress(100);
        }
      });
      await relaunch();
    } catch (err) {
      setUpdateError(
        err instanceof Error ? err.message : "Failed to install update."
      );
      setInstallingUpdate(false);
    }
  };

  const loadAll = useCallback(async () => {
    try {
      const [s, locs, staff] = await Promise.all([
        getTrackingSlipSettings(),
        listAppLocations(),
        listBacStaff(),
      ]);
      setSlipSettings(s);
      setLocations(locs);
      setStaffList(staff);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!slipSettings) return;
    setSaving(true);
    setError(null);
    setFeedback(null);
    try {
      await saveTrackingSlipSettings(slipSettings);
      setFeedback("Settings saved.");
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  };

  const handleAddLocation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!locName.trim()) return;
    setError(null);
    try {
      await createAppLocation({
        name: locName.trim(),
        locationType: "destination",
      });
      setLocName("");
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  const handleRemoveLocation = async (id: string) => {
    setError(null);
    try {
      await deleteAppLocation(id);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  const handleAddStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newStaffName.trim()) return;
    setError(null);
    try {
      const updated = await addBacStaff(newStaffName.trim());
      setStaffList(updated);
      setNewStaffName("");
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  const handleRemoveStaff = async (name: string) => {
    setError(null);
    try {
      const updated = await removeBacStaff(name);
      setStaffList(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  return (
    <div className="space-y-5">
      {feedback && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          {feedback}
        </div>
      )}
      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {/* Top Full-Width Card: Tracking Slip & Office */}
      {slipSettings && (
        <Card className="overflow-hidden">
          <form onSubmit={handleSaveSettings}>
            <CardHeader className="flex items-center justify-between gap-3 bg-[#fafbfc]">
              <h3 className="text-[15px] font-semibold text-[#141418]">
                Tracking Slip &amp; Office
              </h3>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex h-9 items-center gap-2 rounded-full bg-[#141418] px-4.5 text-sm font-medium text-white shadow-xs transition hover:bg-[#24242c] disabled:opacity-40"
              >
                <Save className="h-3.5 w-3.5" />
                {saving ? "Saving..." : "Save Changes"}
              </button>
            </CardHeader>
            <CardContent className="grid gap-4 p-5 lg:grid-cols-12">
              <div className="lg:col-span-4">
                <FloatingInput
                  label="Office / Organization Name"
                  value={slipSettings.officeName}
                  onChange={(value) =>
                    setSlipSettings({ ...slipSettings, officeName: value })
                  }
                />
              </div>

              <div className="lg:col-span-3">
                <FloatingInput
                  label="Tracking Slip Heading"
                  value={slipSettings.heading}
                  onChange={(value) =>
                    setSlipSettings({ ...slipSettings, heading: value })
                  }
                />
              </div>

              <div className="lg:col-span-5">
                <FloatingInput
                  label="Footer Reminder"
                  value={slipSettings.footerNote}
                  onChange={(value) =>
                    setSlipSettings({ ...slipSettings, footerNote: value })
                  }
                />
              </div>
            </CardContent>
          </form>
        </Card>
      )}

      {/* Bottom 2-Column Directory Grid: Offices & Destinations + BAC Staff */}
      <div className="grid items-start gap-5 lg:grid-cols-2">
        {/* Offices & Destinations */}
        <Card className="overflow-hidden">
          <CardHeader className="flex items-center justify-between bg-[#fafbfc]">
            <div className="flex items-center gap-2">
              <MapPin className="h-4 w-4 text-[#757a88]" />
              <h3 className="text-[15px] font-semibold text-[#141418]">
                Offices &amp; Destinations
              </h3>
            </div>
            <span className="text-xs font-medium text-[#8c909c] tabular-nums">
              {locations.length}
            </span>
          </CardHeader>
          <CardContent className="space-y-4 p-5">
            <form
              onSubmit={handleAddLocation}
              className="flex items-center gap-2.5"
            >
              <div className="flex-1">
                <FloatingInput
                  label="Add office or supplier"
                  value={locName}
                  onChange={setLocName}
                />
              </div>
              <button
                type="submit"
                disabled={!locName.trim()}
                className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full bg-[#141418] px-4.5 text-sm font-medium text-white transition hover:bg-[#24242c] disabled:opacity-40"
              >
                <Plus className="h-4 w-4" />
                Add
              </button>
            </form>

            <div className="divide-y divide-[#f2f3f7] rounded-xl border border-[#eceef2]">
              {locations.map((loc) => (
                <div
                  key={loc.id}
                  className="flex items-center justify-between px-4 py-2.5 text-sm"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="truncate font-medium text-[#141418]">
                      {loc.name}
                    </span>
                    {loc.code && (
                      <span className="font-mono text-xs text-[#8c909c]">
                        ({loc.code})
                      </span>
                    )}
                    {loc.isDefault && <Badge variant="navy">Default</Badge>}
                  </div>
                  {!loc.isDefault && (
                    <button
                      type="button"
                      onClick={() => void handleRemoveLocation(loc.id)}
                      className="rounded-lg p-1.5 text-[#9ca0ac] transition hover:bg-rose-50 hover:text-rose-600"
                      title="Remove office"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        {/* BAC Staff */}
        <Card className="overflow-hidden">
          <CardHeader className="flex items-center justify-between bg-[#fafbfc]">
            <div className="flex items-center gap-2">
              <Users className="h-4 w-4 text-[#757a88]" />
              <h3 className="text-[15px] font-semibold text-[#141418]">
                BAC Staff
              </h3>
            </div>
            <span className="text-xs font-medium text-[#8c909c] tabular-nums">
              {staffList.length}
            </span>
          </CardHeader>
          <CardContent className="space-y-4 p-5">
            <form
              onSubmit={handleAddStaff}
              className="flex items-center gap-2.5"
            >
              <div className="flex-1">
                <FloatingInput
                  label="Add staff name"
                  value={newStaffName}
                  onChange={setNewStaffName}
                />
              </div>
              <button
                type="submit"
                disabled={!newStaffName.trim()}
                className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full bg-[#141418] px-4.5 text-sm font-medium text-white transition hover:bg-[#24242c] disabled:opacity-40"
              >
                <Plus className="h-4 w-4" />
                Add
              </button>
            </form>

            {staffList.length === 0 ? (
              <div className="rounded-xl border border-[#eceef2] px-4 py-8 text-center text-sm text-[#8c909c]">
                No BAC staff added yet.
              </div>
            ) : (
              <div className="divide-y divide-[#f2f3f7] rounded-xl border border-[#eceef2]">
                {staffList.map((name) => (
                  <div
                    key={name}
                    className="flex items-center justify-between px-4 py-2.5 text-sm"
                  >
                    <span className="truncate font-medium text-[#141418]">
                      {name}
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleRemoveStaff(name)}
                      className="rounded-lg p-1.5 text-[#9ca0ac] transition hover:bg-rose-50 hover:text-rose-600"
                      title="Remove staff member"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Software Updates */}
      <Card className="overflow-hidden">
        <CardHeader className="flex flex-wrap items-center justify-between gap-3 bg-[#fafbfc]">
          <div className="flex items-center gap-2">
            <RefreshCw className="h-4 w-4 text-[#757a88]" />
            <div>
              <h3 className="text-[15px] font-semibold text-[#141418]">
                Software Updates
              </h3>
              <p className="text-xs text-[#757a88]">
                Installed version: <span className="font-mono font-medium">v{appVersion}</span>
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void handleCheckForUpdates()}
            disabled={checkingUpdate || installingUpdate}
            className="inline-flex h-9 items-center gap-2 rounded-full border border-[#e6e8ee] bg-white px-4 text-xs font-semibold text-[#141418] transition hover:bg-[#f7f8fa] disabled:opacity-50"
          >
            {checkingUpdate ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <RefreshCw className="h-3.5 w-3.5" />
            )}
            {checkingUpdate ? "Checking..." : "Check for Updates"}
          </button>
        </CardHeader>
        <CardContent className="space-y-3 p-5">
          <p className="text-xs text-[#757a88]">
            Updates install safely in-place without affecting your local database
            or backups. Internet is only required when checking for or downloading
            a new version.
          </p>

          {updateError && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700">
              {updateError}
            </div>
          )}

          {updateStatus && !availableUpdate && (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-800">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{updateStatus}</span>
            </div>
          )}

          {availableUpdate && (
            <div className="space-y-3 rounded-xl border border-blue-200 bg-blue-50/50 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-semibold text-[#141418]">
                    DocTrail v{availableUpdate.version} is available
                  </p>
                  {availableUpdate.body && (
                    <p className="mt-1 whitespace-pre-line text-xs text-[#525560]">
                      {availableUpdate.body}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => void handleInstallUpdate()}
                  disabled={installingUpdate}
                  className="inline-flex h-9 items-center gap-2 rounded-full bg-[#1a6df5] px-4 text-xs font-semibold text-white transition hover:bg-[#1456cc] disabled:opacity-50"
                >
                  {installingUpdate ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Download className="h-3.5 w-3.5" />
                  )}
                  {installingUpdate
                    ? downloadProgress !== null
                      ? `Downloading (${downloadProgress}%)...`
                      : "Installing..."
                    : "Download & Install"}
                </button>
              </div>

              {installingUpdate && downloadProgress !== null && (
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-blue-100">
                  <div
                    className="h-full bg-[#1a6df5] transition-all duration-150"
                    style={{ width: `${downloadProgress}%` }}
                  />
                </div>
              )}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
