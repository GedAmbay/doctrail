import { useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import {
  CheckSquare,
  Printer,
  Search,
  SlidersHorizontal,
  Square,
  AlertCircle,
} from "lucide-react";
import { Card, CardContent, CardHeader } from "@/components/ui/Card";
import { TrackingSlipPreview } from "@/components/print/TrackingSlipPreview";
import { listDocuments } from "@/services/documents";
import {
  getTrackingSlipData,
  getTrackingSlipSettings,
  recordPrintLog,
  saveTrackingSlipSettings,
} from "@/services/printing";
import type { DocumentRecord } from "@/types/documents";
import type {
  TrackingSlipData,
  TrackingSlipSettings,
} from "@/types/printing";

interface TrackingSlipPrintingPageProps {
  initialDocumentId?: string | null;
  onOpenDocument: (documentId: string) => void;
  actionsContainer?: HTMLElement | null;
}

export function TrackingSlipPrintingPage({
  initialDocumentId,
  actionsContainer,
}: TrackingSlipPrintingPageProps) {
  const [search, setSearch] = useState("");
  const [documents, setDocuments] = useState<DocumentRecord[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>(() =>
    initialDocumentId ? [initialDocumentId] : []
  );
  const [slips, setSlips] = useState<TrackingSlipData[]>([]);
  const [loadingSlips, setLoadingSlips] = useState(false);

  const [error, setError] = useState<string | null>(null);
  const [showLayoutSettings, setShowLayoutSettings] = useState(false);
  const [settings, setSettings] = useState<TrackingSlipSettings | null>(null);
  const [savingSettings, setSavingSettings] = useState(false);

  useEffect(() => {
    if (initialDocumentId) {
      setSelectedIds([initialDocumentId]);
    }
  }, [initialDocumentId]);

  const loadDocuments = useCallback(async () => {
    try {
      const res = await listDocuments({
        search: search || undefined,
        sortBy: "updatedAt",
        sortDir: "desc",
        page: 1,
        pageSize: 50,
      });
      setDocuments(res.items);
      if (res.items.length > 0 && selectedIds.length === 0 && !initialDocumentId) {
        setSelectedIds([res.items[0].id]);
      }
    } catch {
      // Handled gracefully in browser preview
    }
  }, [search, initialDocumentId, selectedIds.length]);

  const loadSettings = useCallback(async () => {
    try {
      const slipSettings = await getTrackingSlipSettings();
      setSettings(slipSettings);
    } catch {
      // Handled gracefully
    }
  }, []);

  const loadSelectedSlips = useCallback(async () => {
    if (selectedIds.length === 0) {
      setSlips([]);
      return;
    }
    setLoadingSlips(true);
    setError(null);
    try {
      const loaded = await Promise.all(
        selectedIds.map((id) => getTrackingSlipData(id))
      );
      setSlips(loaded);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoadingSlips(false);
    }
  }, [selectedIds]);

  useEffect(() => {
    void loadDocuments();
  }, [loadDocuments]);

  useEffect(() => {
    void loadSettings();
  }, [loadSettings]);

  useEffect(() => {
    void loadSelectedSlips();
  }, [loadSelectedSlips]);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handlePrint = async () => {
    if (selectedIds.length === 0) return;
    setError(null);
    window.print();

    try {
      for (const docId of selectedIds) {
        await recordPrintLog({
          documentId: docId,
          printedBy: "BAC Staff",
          printerName: "Print Dialog",
          printResult: "success",
        });
      }
    } catch {
      // Non-blocking audit log
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settings) return;
    setSavingSettings(true);
    setError(null);
    try {
      const saved = await saveTrackingSlipSettings(settings);
      setSettings(saved);
      setShowLayoutSettings(false);
      await loadSelectedSlips();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSavingSettings(false);
    }
  };

  const actionButtons = (
    <div className="no-print flex items-center justify-end gap-2.5">
      <button
        type="button"
        onClick={() => setShowLayoutSettings((v) => !v)}
        className="inline-flex h-9 items-center gap-2 rounded-full border border-[#e6e8ee] bg-white px-4 text-sm font-medium text-[#525560] transition hover:bg-[#f7f8fa]"
      >
        <SlidersHorizontal className="h-4 w-4 text-[#8c909c]" />
        Customize Layout
      </button>
      <button
        type="button"
        disabled={selectedIds.length === 0}
        onClick={() => void handlePrint()}
        className="inline-flex h-9 items-center gap-2 rounded-full bg-[#1a6df5] px-5 text-sm font-medium text-white shadow-xs transition hover:bg-[#1456cc] disabled:opacity-40"
      >
        <Printer className="h-4 w-4" />
        Print{selectedIds.length > 1 ? ` (${selectedIds.length})` : ""}
      </button>
    </div>
  );

  return (
    <>
      {actionsContainer && createPortal(actionButtons, actionsContainer)}
      <div className="grid items-start gap-5 lg:grid-cols-12">
        {/* Left PR Selector Rail (no-print) */}
        <Card className="no-print lg:col-span-4">
          <CardHeader>
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">
                Select PRs ({selectedIds.length})
              </h3>
              {selectedIds.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSelectedIds([])}
                  className="text-xs font-medium text-[#1a6df5] hover:underline"
                >
                  Clear
                </button>
              )}
            </div>
            <div className="relative mt-2.5">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter PR number or office..."
                className="w-full rounded-md border border-slate-200 bg-white py-1.5 pr-3 pl-8 text-sm"
              />
            </div>
          </CardHeader>
          <div className="max-h-[580px] divide-y divide-slate-100 overflow-y-auto">
            {documents.length === 0 ? (
              <p className="p-5 text-center text-sm text-slate-500">
                No PR documents yet. Sync from Google Sheets to generate tracking
                slips.
              </p>
            ) : (
              documents.map((doc) => {
                const checked = selectedIds.includes(doc.id);
                return (
                  <button
                    key={doc.id}
                    type="button"
                    onClick={() => toggleSelect(doc.id)}
                    className={`flex w-full items-start gap-2.5 px-4 py-3 text-left transition ${checked ? "bg-[#eff6ff]" : "hover:bg-slate-50"
                      }`}
                  >
                    {checked ? (
                      <CheckSquare className="mt-0.5 h-4 w-4 shrink-0 text-[#1a6df5]" />
                    ) : (
                      <Square className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="font-mono text-sm font-semibold text-[#141418]">
                        {doc.prNumber}
                      </p>
                      {doc.requestingOffice && (
                        <p className="truncate text-sm text-slate-600">
                          {doc.requestingOffice}
                        </p>
                      )}
                      {doc.particulars && (
                        <p className="truncate text-xs text-slate-500">
                          {doc.particulars}
                        </p>
                      )}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </Card>

        {/* Right Column: Half-A4 Preview(s) */}
        <div className="space-y-4 print:space-y-0 lg:col-span-8">
          {!actionsContainer && actionButtons}

          {error && (
            <div className="no-print flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {showLayoutSettings && settings && (
            <Card className="no-print">
              <CardHeader>
                <h3 className="text-sm font-semibold text-slate-900">
                  Tracking Slip Layout
                </h3>
              </CardHeader>
              <CardContent>
                <form
                  onSubmit={handleSaveSettings}
                  className="grid gap-4 sm:grid-cols-2"
                >
                  <div>
                    <label className="block text-xs font-medium text-slate-700">
                      Office / Organization Name
                    </label>
                    <input
                      type="text"
                      value={settings.officeName}
                      onChange={(e) =>
                        setSettings({ ...settings, officeName: e.target.value })
                      }
                      className="mt-1 h-9 w-full rounded-md border border-slate-300 px-3 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700">
                      Slip Heading
                    </label>
                    <input
                      type="text"
                      value={settings.heading}
                      onChange={(e) =>
                        setSettings({ ...settings, heading: e.target.value })
                      }
                      className="mt-1 h-9 w-full rounded-md border border-slate-300 px-3 text-sm"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-slate-700">
                      Footer Reminder
                    </label>
                    <input
                      type="text"
                      value={settings.footerNote}
                      onChange={(e) =>
                        setSettings({ ...settings, footerNote: e.target.value })
                      }
                      className="mt-1 h-9 w-full rounded-md border border-slate-300 px-3 text-sm"
                    />
                  </div>
                  <div className="flex justify-end gap-2 sm:col-span-2">
                    <button
                      type="button"
                      onClick={() => setShowLayoutSettings(false)}
                      className="h-9 rounded-full border border-slate-300 bg-white px-4 text-xs font-medium text-slate-700"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={savingSettings}
                      className="h-9 rounded-full bg-[#141418] px-5 text-xs font-medium text-white hover:bg-[#24242c]"
                    >
                      {savingSettings ? "Saving..." : "Save Layout"}
                    </button>
                  </div>
                </form>
              </CardContent>
            </Card>
          )}

          {loadingSlips ? (
            <Card className="no-print">
              <CardContent className="py-16 text-center text-sm text-slate-500">
                Generating tracking slip...
              </CardContent>
            </Card>
          ) : slips.length === 0 ? (
            <Card className="no-print">
              <CardContent className="py-16 text-center text-sm text-slate-500">
                Select one or more PR documents on the left to preview and print
                their tracking slips.
              </CardContent>
            </Card>
          ) : (
            slips.map((slip) => (
              <TrackingSlipPreview key={slip.document.id} slip={slip} />
            ))
          )}
        </div>
      </div>
    </>
  );
}
