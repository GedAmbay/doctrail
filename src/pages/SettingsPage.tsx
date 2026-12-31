import { useCallback, useEffect, useState } from "react";
import { MapPin, Plus, Save, Trash2 } from "lucide-react";
import { Card, CardContent, CardHeader } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import {
  createAppLocation,
  deleteAppLocation,
  listAppLocations,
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
      const [s, locs] = await Promise.all([
        getTrackingSlipSettings(),
        listAppLocations(),
      ]);
      setSlipSettings(s);
      setLocations(locs);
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

      <div className="grid items-start gap-6 lg:grid-cols-2">
        {/* Tracking Slip & Office */}
      {slipSettings && (
        <Card>
          <CardHeader>
            <h3 className="text-[15px] font-semibold text-[#141418]">
              Tracking Slip &amp; Office
            </h3>
          </CardHeader>
          <CardContent>
            <form
              onSubmit={handleSaveSettings}
              className="grid gap-4 sm:grid-cols-2"
            >
              <div>
                <label className="block text-xs font-medium text-[#525560]">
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
                  className="mt-1.5 h-10 w-full rounded-xl border border-[#e6e8ee] px-3.5 text-sm text-[#141418]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#525560]">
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
                  className="mt-1.5 h-10 w-full rounded-xl border border-[#e6e8ee] px-3.5 text-sm text-[#141418]"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-[#525560]">
                  Footer Reminder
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
                  className="mt-1.5 h-10 w-full rounded-xl border border-[#e6e8ee] px-3.5 text-sm text-[#141418]"
                />
              </div>

              <div className="flex justify-end pt-1 sm:col-span-2">
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex h-10 items-center gap-2 rounded-full bg-[#1a6df5] px-5 text-sm font-medium text-white shadow-xs transition hover:bg-[#1456cc] disabled:opacity-40"
                >
                  <Save className="h-4 w-4" />
                  {saving ? "Saving..." : "Save Changes"}
                </button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {/* Offices & Destinations Registry (powers Origin/Destination autocomplete) */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <MapPin className="h-4 w-4 text-[#141418]" />
              <h3 className="text-[15px] font-semibold text-[#141418]">
                Offices &amp; Destinations ({locations.length})
              </h3>
            </div>
            <span className="text-xs text-[#8c909c]">
              Suggested in Record Movement
            </span>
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
              placeholder="Office name (e.g. Budget Office)"
              className="h-10 min-w-[200px] flex-1 rounded-xl border border-[#e6e8ee] px-3.5 text-sm"
            />
            <input
              type="text"
              value={locCode}
              onChange={(e) => setLocCode(e.target.value)}
              placeholder="Code"
              className="h-10 w-24 rounded-xl border border-[#e6e8ee] px-3 text-sm"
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
              className="h-10 rounded-xl border border-[#e6e8ee] bg-white px-3 text-sm text-[#525560]"
            >
              <option value="office">General Office</option>
              <option value="requesting_office">Requesting Office</option>
              <option value="destination">Destination</option>
            </select>
            <button
              type="submit"
              className="inline-flex h-10 items-center gap-1.5 rounded-full bg-[#141418] px-4 text-sm font-medium text-white transition hover:bg-[#24242c]"
            >
              <Plus className="h-4 w-4" />
              Add Office
            </button>
          </form>

          <div className="divide-y divide-[#f2f3f7] rounded-xl border border-[#eceef2]">
            {locations.map((loc) => (
              <div
                key={loc.id}
                className="flex items-center justify-between px-4 py-2.5 text-sm"
              >
                <div className="flex items-center gap-2">
                  <span className="font-medium text-[#141418]">{loc.name}</span>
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
      </div>
    </div>
  );
}
