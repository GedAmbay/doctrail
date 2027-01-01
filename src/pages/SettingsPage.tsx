import { useCallback, useEffect, useState } from "react";
import { MapPin, Plus, Save, Trash2, Users } from "lucide-react";
import { Card, CardContent, CardHeader } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { FloatingInput } from "@/components/ui/FloatingField";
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
                className="inline-flex h-9 items-center gap-2 rounded-full bg-[#1a6df5] px-4.5 text-sm font-medium text-white shadow-xs transition hover:bg-[#1456cc] disabled:opacity-40"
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
    </div>
  );
}
