import { useCallback, useEffect, useState } from "react";
import {
  CheckSquare,
  Printer,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Square,
  FileCheck2,
  AlertCircle,
} from "lucide-react";
import { Card, CardContent, CardHeader } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { TrackingSlipPreview } from "@/components/print/TrackingSlipPreview";
import { formatDateTime, listDocuments } from "@/services/documents";
import {
  directPrintTrackingSlips,
  getTrackingSlipData,
  getTrackingSlipSettings,
  listPrintLogs,
  listWindowsPrinters,
  recordPrintLog,
  saveTrackingSlipSettings,
} from "@/services/printing";
import type { DocumentRecord } from "@/types/documents";
import type {
  PrintLogItem,
  TrackingSlipData,
  TrackingSlipSettings,
  WindowsPrinterInfo,
} from "@/types/printing";

interface TrackingSlipPrintingPageProps {
  initialDocumentId?: string | null;
  onOpenDocument: (documentId: string) => void;
}

export function TrackingSlipPrintingPage({
  initialDocumentId,
  onOpenDocument,
}: TrackingSlipPrintingPageProps) {
  const [search, setSearch] = useState("");
  const [documents, setDocuments] = useState<DocumentRecord[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>(() =>
    initialDocumentId ? [initialDocumentId] : []
  );
  const [slips, setSlips] = useState<TrackingSlipData[]>([]);
  const [loadingSlips, setLoadingSlips] = useState(false);

  const [printers, setPrinters] = useState<WindowsPrinterInfo[]>([]);
  const [selectedPrinter, setSelectedPrinter] = useState("");
  const [printedBy, setPrintedBy] = useState("BAC Staff");
  const [printing, setPrinting] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const [showLayoutSettings, setShowLayoutSettings] = useState(false);
  const [settings, setSettings] = useState<TrackingSlipSettings | null>(null);
  const [savingSettings, setSavingSettings] = useState(false);

  const [printLogs, setPrintLogs] = useState<PrintLogItem[]>([]);

  // Update selection if navigated here from Document Details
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

  const loadPrintersAndSettings = useCallback(async () => {
    try {
      const [printerList, slipSettings] = await Promise.all([
        listWindowsPrinters(),
        getTrackingSlipSettings(),
      ]);
      setPrinters(printerList);
      setSettings(slipSettings);

      const defaultChoice =
        slipSettings.defaultPrinterName ||
        printerList.find((p) => p.isDefault)?.name ||
        printerList[0]?.name ||
        "";
      setSelectedPrinter((prev) => prev || defaultChoice);
    } catch {
      // Handled gracefully
    }
  }, []);

  const loadPrintLogs = useCallback(async () => {
    try {
      const logs = await listPrintLogs({ limit: 50 });
      setPrintLogs(logs);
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
    try {
      const loaded = await Promise.all(
        selectedIds.map((id) => getTrackingSlipData(id))
      );
      setSlips(loaded);
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setLoadingSlips(false);
    }
  }, [selectedIds]);

  useEffect(() => {
    void loadDocuments();
  }, [loadDocuments]);

  useEffect(() => {
    void loadPrintersAndSettings();
    void loadPrintLogs();
  }, [loadPrintersAndSettings, loadPrintLogs]);

  useEffect(() => {
    void loadSelectedSlips();
  }, [loadSelectedSlips]);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleDirectPrint = async () => {
    if (selectedIds.length === 0) return;
    setPrinting(true);
    setFeedback(null);
    try {
      const result = await directPrintTrackingSlips({
        documentIds: selectedIds,
        printerName: selectedPrinter,
        printedBy: printedBy.trim() || "BAC Staff",
      });
      setFeedback({
        type: result.success ? "success" : "error",
        text: result.message,
      });
      await Promise.all([loadSelectedSlips(), loadPrintLogs()]);
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setPrinting(false);
    }
  };

  const handleSystemPrintDialog = async () => {
    if (selectedIds.length === 0) return;
    setFeedback(null);
    window.print();

    // Record print logs for each printed slip (strictly separate from movement_logs)
    try {
      for (const docId of selectedIds) {
        await recordPrintLog({
          documentId: docId,
          printedBy: printedBy.trim() || "BAC Staff",
          printerName: selectedPrinter || "Windows Print Dialog",
          printResult: "success",
        });
      }
      setFeedback({
        type: "success",
        text: `Recorded print job for ${selectedIds.length} tracking slip(s) in print_logs.`,
      });
      await Promise.all([loadSelectedSlips(), loadPrintLogs()]);
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : String(err),
      });
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settings) return;
    setSavingSettings(true);
    try {
      const saved = await saveTrackingSlipSettings({
        ...settings,
        defaultPrinterName: selectedPrinter || settings.defaultPrinterName,
      });
      setSettings(saved);
      setShowLayoutSettings(false);
      await loadSelectedSlips();
      setFeedback({
        type: "success",
        text: "Tracking slip layout settings saved.",
      });
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setSavingSettings(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Controls (hidden when printing) */}
      <div className="no-print space-y-4">
        <Card>
          <CardContent className="flex flex-wrap items-end justify-between gap-4 p-4">
            <div className="flex flex-wrap items-end gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600">
                  Windows Printer
                </label>
                <div className="mt-1 flex items-center gap-1.5">
                  <select
                    value={selectedPrinter}
                    onChange={(e) => setSelectedPrinter(e.target.value)}
                    className="min-w-[230px] rounded-md border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                  >
                    {printers.length === 0 ? (
                      <option value="">No Windows printers detected</option>
                    ) : (
                      printers.map((p) => (
                        <option key={p.name} value={p.name}>
                          {p.name}
                          {p.isDefault ? " (Default)" : ""}
                        </option>
                      ))
                    )}
                  </select>
                  <button
                    type="button"
                    onClick={() => void loadPrintersAndSettings()}
                    title="Refresh Windows printers"
                    className="rounded-md border border-slate-300 bg-white p-2 text-slate-600 hover:bg-slate-50"
                  >
                    <RefreshCw className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600">
                  Printed By
                </label>
                <input
                  type="text"
                  value={printedBy}
                  onChange={(e) => setPrintedBy(e.target.value)}
                  className="mt-1 w-40 rounded-md border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setShowLayoutSettings((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                <SlidersHorizontal className="h-4 w-4" />
                Customize Layout
              </button>
              <button
                type="button"
                disabled={selectedIds.length === 0 || printing}
                onClick={() => void handleSystemPrintDialog()}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                <Printer className="h-4 w-4" />
                Print Dialog / PDF
              </button>
              <button
                type="button"
                disabled={
                  selectedIds.length === 0 || !selectedPrinter || printing
                }
                onClick={() => void handleDirectPrint()}
                className="inline-flex items-center gap-1.5 rounded-md bg-[#1d4ed8] px-4 py-2 text-sm font-medium text-white shadow-xs hover:bg-[#1e40af] disabled:opacity-50"
              >
                <Printer className="h-4 w-4" />
                {printing
                  ? "Printing..."
                  : `Direct Print (${selectedIds.length})`}
              </button>
            </div>
          </CardContent>
        </Card>

        {feedback && (
          <div
            className={`flex items-center gap-2 rounded-md border px-4 py-3 text-sm ${
              feedback.type === "success"
                ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                : "border-red-200 bg-red-50 text-red-700"
            }`}
          >
            {feedback.type === "success" ? (
              <FileCheck2 className="h-4 w-4 shrink-0" />
            ) : (
              <AlertCircle className="h-4 w-4 shrink-0" />
            )}
            <span>{feedback.text}</span>
          </div>
        )}

        {/* Layout Customization Panel */}
        {showLayoutSettings && settings && (
          <Card>
            <CardHeader>
              <h3 className="text-sm font-semibold text-slate-900">
                Tracking Slip Layout Settings (A4)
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
                    className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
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
                    className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Movement Table Rows (4–12)
                  </label>
                  <input
                    type="number"
                    min={4}
                    max={12}
                    value={settings.movementRows}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        movementRows: Number(e.target.value) || 8,
                      })
                    }
                    className="mt-1 w-32 rounded-md border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div className="flex items-center gap-2 pt-5">
                  <input
                    id="show-amount-toggle"
                    type="checkbox"
                    checked={settings.showAmount}
                    onChange={(e) =>
                      setSettings({ ...settings, showAmount: e.target.checked })
                    }
                    className="h-4 w-4 rounded border-slate-300"
                  />
                  <label
                    htmlFor="show-amount-toggle"
                    className="text-sm text-slate-700"
                  >
                    Display Amount on Tracking Slip (when available)
                  </label>
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700">
                    Footer Instructions
                  </label>
                  <input
                    type="text"
                    value={settings.footerNote}
                    onChange={(e) =>
                      setSettings({ ...settings, footerNote: e.target.value })
                    }
                    className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div className="flex justify-end gap-2 sm:col-span-2">
                  <button
                    type="button"
                    onClick={() => setShowLayoutSettings(false)}
                    className="rounded-md border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingSettings}
                    className="rounded-md bg-[#0f2942] px-4 py-2 text-sm font-medium text-white hover:bg-[#173a5c]"
                  >
                    {savingSettings ? "Saving..." : "Save Layout"}
                  </button>
                </div>
              </form>
            </CardContent>
          </Card>
        )}
      </div>

      {/* Main Workspace: Left PR Queue (no-print) + Right A4 Preview (prints cleanly) */}
      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="no-print lg:col-span-4">
          <CardHeader>
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">
                Select PRs to Print ({selectedIds.length})
              </h3>
              {selectedIds.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSelectedIds([])}
                  className="text-xs font-medium text-blue-700 hover:underline"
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
                className="w-full rounded-md border border-slate-300 bg-white py-1.5 pr-3 pl-8 text-xs focus:border-blue-600 focus:outline-none"
              />
            </div>
          </CardHeader>
          <div className="max-h-[540px] divide-y divide-slate-100 overflow-y-auto">
            {documents.length === 0 ? (
              <p className="p-5 text-center text-xs text-slate-500">
                No registered PR documents yet. Register a PR in Documents first
                to generate its tracking slip.
              </p>
            ) : (
              documents.map((doc) => {
                const checked = selectedIds.includes(doc.id);
                return (
                  <button
                    key={doc.id}
                    type="button"
                    onClick={() => toggleSelect(doc.id)}
                    className={`flex w-full items-start gap-2.5 px-4 py-3 text-left transition ${
                      checked ? "bg-blue-50/70" : "hover:bg-slate-50"
                    }`}
                  >
                    {checked ? (
                      <CheckSquare className="mt-0.5 h-4 w-4 shrink-0 text-[#1d4ed8]" />
                    ) : (
                      <Square className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="font-mono text-sm font-semibold text-[#0f2942]">
                        {doc.prNumber}
                      </p>
                      <p className="truncate text-xs text-slate-600">
                        {doc.requestingOffice}
                      </p>
                      <p className="truncate text-[11px] text-slate-500">
                        {doc.particulars}
                      </p>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </Card>

        {/* Live A4 Slip Preview(s) */}
        <div className="space-y-6 lg:col-span-8">
          {loadingSlips ? (
            <Card className="no-print">
              <CardContent className="py-16 text-center text-sm text-slate-500">
                Generating local Code 128 barcode and A4 tracking slip...
              </CardContent>
            </Card>
          ) : slips.length === 0 ? (
            <Card className="no-print">
              <CardContent className="py-16 text-center text-sm text-slate-500">
                Select one or more PR documents on the left to preview and print
                their A4 tracking slips. Works completely offline.
              </CardContent>
            </Card>
          ) : (
            slips.map((slip) => (
              <div key={slip.document.id} className="space-y-2">
                <div className="no-print flex items-center justify-between text-xs text-slate-600">
                  <span>
                    Preview for{" "}
                    <strong className="font-mono text-[#0f2942]">
                      PR {slip.document.prNumber}
                    </strong>{" "}
                    ({slip.previousPrintCount} previous print
                    {slip.previousPrintCount === 1 ? "" : "s"})
                  </span>
                  <Badge
                    variant={
                      slip.nextPrintType === "Original" ? "in" : "out"
                    }
                  >
                    Next Print: {slip.nextPrintType}
                  </Badge>
                </div>
                <TrackingSlipPreview slip={slip} />
              </div>
            ))
          )}
        </div>
      </div>

      {/* Print History (print_logs — strictly separate from movement_logs) */}
      <Card className="no-print">
        <CardHeader>
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">
              Print History (`print_logs`)
            </h3>
            <span className="text-xs text-slate-500">
              Tracked separately from movement history — printing never creates
              a document movement.
            </span>
          </div>
        </CardHeader>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-600">
              <tr>
                <th className="px-4 py-2.5">Timestamp</th>
                <th className="px-4 py-2.5">PR No.</th>
                <th className="px-4 py-2.5">Print Type</th>
                <th className="px-4 py-2.5">Printer</th>
                <th className="px-4 py-2.5">Printed By</th>
                <th className="px-4 py-2.5">Result</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {printLogs.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-4 py-8 text-center text-xs text-slate-500"
                  >
                    No tracking slips printed yet.
                  </td>
                </tr>
              ) : (
                printLogs.map((log) => (
                  <tr
                    key={log.id}
                    onClick={() => onOpenDocument(log.documentId)}
                    className="cursor-pointer hover:bg-blue-50/50"
                  >
                    <td className="px-4 py-2.5 text-xs whitespace-nowrap">
                      {formatDateTime(log.printedAt)}
                    </td>
                    <td className="px-4 py-2.5 font-mono font-semibold text-[#0f2942]">
                      {log.prNumber}
                    </td>
                    <td className="px-4 py-2.5">
                      <Badge
                        variant={
                          log.printType === "Original" ? "in" : "pending"
                        }
                      >
                        {log.printType}
                      </Badge>
                    </td>
                    <td className="px-4 py-2.5 text-xs text-slate-700">
                      {log.printerName}
                    </td>
                    <td className="px-4 py-2.5 text-xs text-slate-700">
                      {log.printedBy}
                    </td>
                    <td className="px-4 py-2.5">
                      <Badge
                        variant={
                          log.printResult === "success" ? "in" : "attention"
                        }
                      >
                        {log.printResult.toUpperCase()}
                      </Badge>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
