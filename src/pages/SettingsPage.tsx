import { useCallback, useEffect, useState } from "react";
import { MapPin, Plus, Save, Trash2 } from "lucide-react";
import { Card, CardContent, CardHeader } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import {
  createAppLocation,
  deleteAppLocation,
  getAutoBackupEnabled,
  getBackupsDirectory,
  listAppLocations,
  setAutoBackupEnabled,
} from "@/services/admin";
import {
  getTrackingSlipSettings,
  listWindowsPrinters,
  saveTrackingSlipSettings,
} from "@/services/printing";
import type { LocationRecord } from "@/types/admin";
import type { TrackingSlipSettings, WindowsPrinterInfo } from "@/types/printing";

export function SettingsPage() {
  const [slipSettings, setSlipSettings] = useState<TrackingSlipSettings | null>(
    null
  );
  const [printers, setPrinters] = useState<WindowsPrinterInfo[]>([]);
  const [locations, setLocations] = useState<LocationRecord[]>([]);
  const [autoBackup, setAutoBackup] = useState(true);
  const [backupDir, setBackupDir] = useState("");
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Add location form
  const [locName, setLocName] = useState("");
  const [locCode, setLocCode] = useState("");
  const [locType, setLocType] = useState<
    "requesting_office" | "destination" | "office"
  >("office");

  const loadAll = useCallback(async () => {
    try {
      const [s, p, locs, autoB, bDir] = await Promise.all([
        getTrackingSlipSettings(),
        listWindowsPrinters(),
        listAppLocations(),
        getAutoBackupEnabled(),
        getBackupsDirectory(),
      ]);
      setSlipSettings(s);
      setPrinters(p);
      setLocations(locs);
      setAutoBackup(autoB);
      setBackupDir(bDir);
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
      await Promise.all([
        saveTrackingSlipSettings(slipSettings),
        setAutoBackupEnabled(autoBackup),
      ]);
      setFeedback("Application and tracking slip settings saved to SQLite.");
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  };

  const handleAddLocation = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await createAppLocation({
        name: locName,
        code: locCode || undefined,
        locationType: locType,
      });
      setLocName("");
      setLocCode("");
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

  return (
    <div className="space-y-6">
      {feedback && (
        <div className="rounded-md border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          {feedback}
        </div>
      )}
      {error && (
        <div className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* Office, Tracking Slip Layout, Printer & Backup Settings */}
      {slipSettings && (
        <Card>
          <CardHeader>
            <h3 className="text-sm font-semibold text-slate-900">
              Office, Tracking Slip Layout &amp; System Preferences
            </h3>
          </CardHeader>
          <CardContent>
            <form
              onSubmit={handleSaveSettings}
              className="grid gap-4 sm:grid-cols-2"
            >
              <div>
                <label className="block text-sm font-medium text-slate-700">
                  Office / Organization Name
                </label>
                <input
                  type="text"
                  value={slipSettings.officeName}
                  onChange={(e) =>
                    setSlipSettings({
                      ...slipSettings,
                      officeName: e.target.value,
                    })
                  }
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700">
                  Tracking Slip Heading
                </label>
                <input
                  type="text"
                  value={slipSettings.heading}
                  onChange={(e) =>
                    setSlipSettings({
                      ...slipSettings,
                      heading: e.target.value,
                    })
                  }
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700">
                  Default Windows Printer
                </label>
                <select
                  value={slipSettings.defaultPrinterName}
                  onChange={(e) =>
                    setSlipSettings({
                      ...slipSettings,
                      defaultPrinterName: e.target.value,
                    })
                  }
                  className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="">Use System Default Printer</option>
                  {printers.map((p) => (
                    <option key={p.name} value={p.name}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700">
                  Tracking Slip Movement Rows (A4)
                </label>
                <input
                  type="number"
                  min={4}
                  max={12}
                  value={slipSettings.movementRows}
                  onChange={(e) =>
                    setSlipSettings({
                      ...slipSettings,
                      movementRows: Number(e.target.value) || 8,
                    })
                  }
                  className="mt-1 w-32 rounded-md border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-sm font-medium text-slate-700">
                  Tracking Slip Footer Note
                </label>
                <input
                  type="text"
                  value={slipSettings.footerNote}
                  onChange={(e) =>
                    setSlipSettings({
                      ...slipSettings,
                      footerNote: e.target.value,
                    })
                  }
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div className="flex items-center gap-2">
                <input
                  id="settings-show-amount"
                  type="checkbox"
                  checked={slipSettings.showAmount}
                  onChange={(e) =>
                    setSlipSettings({
                      ...slipSettings,
                      showAmount: e.target.checked,
                    })
                  }
                  className="h-4 w-4 rounded border-slate-300"
                />
                <label
                  htmlFor="settings-show-amount"
                  className="text-sm text-slate-700"
                >
                  Show Amount on printed tracking slips
                </label>
              </div>

              <div className="flex items-center gap-2">
                <input
                  id="settings-auto-backup"
                  type="checkbox"
                  checked={autoBackup}
                  onChange={(e) => setAutoBackup(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300"
                />
                <label
                  htmlFor="settings-auto-backup"
                  className="text-sm text-slate-700"
                >
                  Enable automatic daily SQLite backup on startup
                </label>
              </div>

              <div className="sm:col-span-2 rounded-md bg-slate-50 px-3.5 py-2.5 text-sm text-slate-600">
                <span className="font-semibold">Local Backups Directory:</span>{" "}
                <span className="font-mono">{backupDir}</span>
              </div>

              <div className="flex justify-end sm:col-span-2">
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#141418] px-4 py-2 text-sm font-medium text-white hover:bg-[#24242c] disabled:opacity-50"
                >
                  <Save className="h-4 w-4" />
                  {saving ? "Saving..." : "Save Settings"}
                </button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {/* Offices & Destinations Registry */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <MapPin className="h-4 w-4 text-[#141418]" />
            <h3 className="text-sm font-semibold text-slate-900">
              Offices &amp; Document Destinations ({locations.length})
            </h3>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <form
            onSubmit={handleAddLocation}
            className="flex flex-wrap items-center gap-2"
          >
            <input
              type="text"
              required
              value={locName}
              onChange={(e) => setLocName(e.target.value)}
              placeholder="Office or destination name (e.g. Budget Office)"
              className="min-w-[240px] flex-1 rounded-md border border-slate-300 px-3 py-2 text-sm"
            />
            <input
              type="text"
              value={locCode}
              onChange={(e) => setLocCode(e.target.value)}
              placeholder="Code (optional)"
              className="w-32 rounded-md border border-slate-300 px-3 py-2 text-sm"
            />
            <select
              value={locType}
              onChange={(e) =>
                setLocType(
                  e.target.value as
                    | "requesting_office"
                    | "destination"
                    | "office"
                )
              }
              className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="office">General Office</option>
              <option value="requesting_office">Requesting Office</option>
              <option value="destination">Document Destination</option>
            </select>
            <button
              type="submit"
              className="inline-flex items-center gap-1 rounded-full bg-[#141418] px-3.5 py-2 text-sm font-medium text-white hover:bg-[#24242c]"
            >
              <Plus className="h-4 w-4" />
              Add Office
            </button>
          </form>

          <div className="divide-y divide-slate-100 rounded-md border border-slate-200">
            {locations.map((loc) => (
              <div
                key={loc.id}
                className="flex items-center justify-between px-4 py-2.5 text-sm"
              >
                <div className="flex items-center gap-2">
                  <span className="font-medium text-slate-800">{loc.name}</span>
                  {loc.code && (
                    <span className="font-mono text-sm text-slate-500">
                      ({loc.code})
                    </span>
                  )}
                  {loc.isDefault && <Badge variant="navy">Default</Badge>}
                </div>
                {!loc.isDefault && (
                  <button
                    type="button"
                    onClick={() => void handleRemoveLocation(loc.id)}
                    className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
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
    </div>
  );
}
