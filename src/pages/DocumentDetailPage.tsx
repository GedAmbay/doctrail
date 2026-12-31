import { useCallback, useEffect, useState } from "react";
import { ArrowLeft, Ban, Printer } from "lucide-react";
import { Card, CardContent, CardHeader } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { StatusBadge } from "@/components/ui/StatusBadge";
import {
  formatCurrency,
  formatDateTime,
  getDocumentDetail,
  recordMovement,
  voidMovement,
} from "@/services/documents";
import { listAppLocations } from "@/services/admin";
import type { DocumentDetail } from "@/types/documents";
import type { LocationRecord } from "@/types/admin";

interface DocumentDetailPageProps {
  documentId: string;
  onBack: () => void;
  onOpenPrintSlip: (documentId: string) => void;
}

export function DocumentDetailPage({
  documentId,
  onBack,
  onOpenPrintSlip,
}: DocumentDetailPageProps) {
  const [detail, setDetail] = useState<DocumentDetail | null>(null);
  const [locations, setLocations] = useState<LocationRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Movement form state
  const [movementType, setMovementType] = useState<"IN" | "OUT">("OUT");
  const [origin, setOrigin] = useState("BAC Office");
  const [destination, setDestination] = useState("");
  const [releasedBy, setReleasedBy] = useState("BAC Staff");
  const [receivedBy, setReceivedBy] = useState("");
  const [remarks, setRemarks] = useState("");
  const [savingMovement, setSavingMovement] = useState(false);
  const [movementError, setMovementError] = useState<string | null>(null);

  // Void movement modal state
  const [voidTargetId, setVoidTargetId] = useState<string | null>(null);
  const [voidReason, setVoidReason] = useState("");
  const [voidActor, setVoidActor] = useState("BAC Administrator");
  const [voiding, setVoiding] = useState(false);

  const loadDetail = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await getDocumentDetail(documentId);
      setDetail(data);
      setOrigin(data.document.currentLocationName || "BAC Office");
      setMovementType(data.document.status === "out" ? "IN" : "OUT");
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, [documentId]);

  useEffect(() => {
    void loadDetail();
  }, [loadDetail]);

  useEffect(() => {
    listAppLocations()
      .then(setLocations)
      .catch(() => {});
  }, []);

  const handleRecordMovement = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingMovement(true);
    setMovementError(null);
    try {
      const updated = await recordMovement({
        documentId,
        movementType,
        origin,
        destination,
        releasedBy,
        receivedBy,
        remarks: remarks || undefined,
        recordedBy: releasedBy || "BAC Staff",
      });
      setDetail(updated);
      setOrigin(updated.document.currentLocationName || "BAC Office");
      setDestination("");
      setReceivedBy("");
      setRemarks("");
      setMovementType(updated.document.status === "out" ? "IN" : "OUT");
    } catch (err) {
      setMovementError(err instanceof Error ? err.message : String(err));
    } finally {
      setSavingMovement(false);
    }
  };

  const handleConfirmVoid = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!voidTargetId) return;
    setVoiding(true);
    try {
      const updated = await voidMovement({
        movementId: voidTargetId,
        reason: voidReason,
        correctedBy: voidActor,
      });
      setDetail(updated);
      setVoidTargetId(null);
      setVoidReason("");
    } catch (err) {
      setMovementError(err instanceof Error ? err.message : String(err));
    } finally {
      setVoiding(false);
    }
  };

  if (loading) {
    return (
      <div className="py-12 text-center text-sm text-slate-400">
        Loading document...
      </div>
    );
  }

  if (error || !detail) {
    return (
      <div className="space-y-4">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Documents
        </button>
        <div className="rounded-md border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
          {error ?? "Document not found."}
        </div>
      </div>
    );
  }

  const { document: doc, movements } = detail;

  return (
    <div className="space-y-5">
      {/* Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex h-10 items-center gap-1.5 rounded-full border border-[#e6e8ee] bg-white px-3.5 text-sm font-medium text-[#525560] hover:bg-[#f7f8fa]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back
          </button>
          <div className="flex items-center gap-2.5">
            <h2 className="font-mono text-lg font-semibold text-slate-900 tabular-nums">
              PR {doc.prNumber}
            </h2>
            <StatusBadge status={doc.status} />
          </div>
        </div>

        <button
          type="button"
          onClick={() => onOpenPrintSlip(doc.id)}
          className="inline-flex h-10 items-center gap-2 rounded-full border border-[#e6e8ee] bg-white py-1 pl-1.5 pr-4 text-sm font-medium text-[#1a6df5] shadow-[0_1px_2px_rgba(0,0,0,0.03)] transition hover:border-[#bfdbfe] hover:bg-[#eff6ff]"
        >
          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#1a6df5] text-white">
            <Printer className="h-3.5 w-3.5" />
          </span>
          Print Tracking Slip
        </button>
      </div>

      {/* Info + Current Custody */}
      <div className="grid gap-5 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <h3 className="text-[15px] font-semibold text-slate-900">
              Document Information
            </h3>
          </CardHeader>
          <CardContent className="grid gap-4 text-sm sm:grid-cols-2">
            <div>
              <p className="text-xs font-medium text-slate-400">
                End User / Requesting Office
              </p>
              <p className="mt-1 text-sm font-medium text-slate-900">
                {doc.requestingOffice || "—"}
              </p>
            </div>
            <div>
              <p className="text-xs font-medium text-slate-400">
                ABC / Amount
              </p>
              <p className="mt-1 text-sm font-medium text-slate-900 tabular-nums">
                {formatCurrency(doc.amount)}
              </p>
            </div>
            <div className="sm:col-span-2">
              <p className="text-xs font-medium text-slate-400">
                Project Title / Particulars
              </p>
              <p className="mt-1 text-sm text-slate-800">
                {doc.particulars || "—"}
              </p>
            </div>
            <div>
              <p className="text-xs font-medium text-slate-400">
                Date Registered
              </p>
              <p className="mt-1 text-slate-700 tabular-nums">
                {formatDateTime(doc.createdAt)}
              </p>
            </div>
            <div>
              <p className="text-xs font-medium text-slate-400">Source</p>
              <p className="mt-1 text-slate-700">
                {doc.sourceSheetId
                  ? `Google Sheets · ${doc.sourceTabName ?? "Synced"} (${doc.sourceRowReference ?? "—"})`
                  : "Manual Registration"}
              </p>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <h3 className="text-[15px] font-semibold text-slate-900">
              Current Custody
            </h3>
          </CardHeader>
          <CardContent className="space-y-3.5 text-sm">
            <div>
              <p className="text-xs font-medium text-slate-400">Location</p>
              <p className="mt-0.5 text-sm font-medium text-slate-900">
                {doc.currentLocationName || "—"}
              </p>
            </div>
            <div className="border-t border-slate-100 pt-3">
              <p className="text-xs font-medium text-slate-400">
                Current Holder
              </p>
              <p className="mt-0.5 text-sm font-medium text-slate-900">
                {doc.currentHolderName || "—"}
              </p>
            </div>
            <div className="border-t border-slate-100 pt-3">
              <p className="text-xs font-medium text-slate-400">
                Last Updated
              </p>
              <p className="mt-0.5 text-slate-700 tabular-nums">
                {formatDateTime(doc.updatedAt)}
              </p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Record Movement Form */}
      <Card>
        <CardHeader>
          <h3 className="text-[15px] font-semibold text-slate-900">
            Record Movement
          </h3>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleRecordMovement} className="space-y-4">
            {movementError && (
              <div className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
                {movementError}
              </div>
            )}

            <div className="grid gap-3.5 sm:grid-cols-3">
              <div>
                <label className="block text-sm font-medium text-slate-700">
                  Movement Type
                </label>
                <div className="mt-1 grid grid-cols-2 rounded-md border border-slate-200 bg-slate-50 p-0.5">
                  <button
                    type="button"
                    onClick={() => setMovementType("OUT")}
                    className={`h-8 rounded text-sm font-medium transition ${
                      movementType === "OUT"
                        ? "bg-white text-amber-800 shadow-2xs ring-1 ring-slate-200"
                        : "text-slate-500 hover:text-slate-800"
                    }`}
                  >
                    OUT · Release
                  </button>
                  <button
                    type="button"
                    onClick={() => setMovementType("IN")}
                    className={`h-8 rounded text-sm font-medium transition ${
                      movementType === "IN"
                        ? "bg-white text-emerald-700 shadow-2xs ring-1 ring-slate-200"
                        : "text-slate-500 hover:text-slate-800"
                    }`}
                  >
                    IN · Receive
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700">
                  Origin *
                </label>
                <input
                  type="text"
                  required
                  list="doctrail-offices-list"
                  value={origin}
                  onChange={(e) => setOrigin(e.target.value)}
                  className="mt-1 h-10 w-full rounded-md border border-slate-200 px-3 text-sm"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700">
                  Destination *
                </label>
                <input
                  type="text"
                  required
                  list="doctrail-offices-list"
                  value={destination}
                  onChange={(e) => setDestination(e.target.value)}
                  placeholder={
                    movementType === "IN"
                      ? "BAC Office"
                      : "e.g. Budget Office / Mayor's Office"
                  }
                  className="mt-1 h-10 w-full rounded-md border border-slate-200 px-3 text-sm"
                />
                <datalist id="doctrail-offices-list">
                  {locations.map((loc) => (
                    <option key={loc.id} value={loc.name} />
                  ))}
                </datalist>
              </div>
            </div>

            <div className="grid gap-3.5 sm:grid-cols-3">
              <div>
                <label className="block text-sm font-medium text-slate-700">
                  Released By *
                </label>
                <input
                  type="text"
                  required
                  value={releasedBy}
                  onChange={(e) => setReleasedBy(e.target.value)}
                  className="mt-1 h-10 w-full rounded-md border border-slate-200 px-3 text-sm"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700">
                  Received By *
                </label>
                <input
                  type="text"
                  required
                  value={receivedBy}
                  onChange={(e) => setReceivedBy(e.target.value)}
                  placeholder="Receiving employee"
                  className="mt-1 h-10 w-full rounded-md border border-slate-200 px-3 text-sm"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700">
                  Remarks
                </label>
                <input
                  type="text"
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                  placeholder="Optional notes"
                  className="mt-1 h-10 w-full rounded-md border border-slate-200 px-3 text-sm"
                />
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={savingMovement}
                className="h-10 rounded-full bg-[#141418] px-5 text-sm font-medium text-white transition hover:bg-[#24242c] disabled:opacity-50"
              >
                {savingMovement
                  ? "Recording..."
                  : `Record ${movementType} Movement`}
              </button>
            </div>
          </form>
        </CardContent>
      </Card>

      {/* Movement History */}
      <Card>
        <CardHeader>
          <h3 className="text-[15px] font-semibold text-slate-900">
            Movement History ({movements.length})
          </h3>
        </CardHeader>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200/90 bg-slate-50/70 text-xs font-medium uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-4 py-2.5">Date &amp; Time</th>
                <th className="px-4 py-2.5">Type</th>
                <th className="px-4 py-2.5">Route</th>
                <th className="px-4 py-2.5">Personnel</th>
                <th className="px-4 py-2.5">Remarks</th>
                <th className="px-4 py-2.5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {movements.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-4 py-10 text-center text-sm text-slate-400"
                  >
                    No movements recorded for PR {doc.prNumber}.
                  </td>
                </tr>
              ) : (
                movements.map((m) => (
                  <tr
                    key={m.id}
                    className={m.isVoided ? "bg-slate-50/60 text-slate-400" : ""}
                  >
                    <td className="px-4 py-2.5 text-xs tabular-nums whitespace-nowrap">
                      {formatDateTime(m.createdAt)}
                    </td>
                    <td className="px-4 py-2.5 whitespace-nowrap">
                      <div className="flex items-center gap-1.5">
                        <StatusBadge status={m.movementType} />
                        {m.isVoided && <Badge variant="neutral">Voided</Badge>}
                      </div>
                    </td>
                    <td
                      className={`px-4 py-2.5 ${m.isVoided ? "line-through" : "text-slate-800"}`}
                    >
                      {m.origin} → {m.destination}
                    </td>
                    <td className="px-4 py-2.5 text-xs text-slate-600">
                      <div>Rel: {m.releasedBy || "—"}</div>
                      <div>Rec: {m.receivedBy || "—"}</div>
                    </td>
                    <td className="px-4 py-2.5 text-slate-600">
                      {m.remarks || "—"}
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      {!m.isVoided &&
                        (m.movementType === "IN" ||
                          m.movementType === "OUT") && (
                          <button
                            type="button"
                            onClick={() => setVoidTargetId(m.id)}
                            className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-rose-700 hover:bg-rose-50"
                          >
                            <Ban className="h-3 w-3" />
                            Void
                          </button>
                        )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Void Modal */}
      {voidTargetId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[1px]">
          <Card className="w-full max-w-md shadow-lg">
            <CardHeader>
              <h3 className="text-sm font-semibold text-slate-900">
                Void Movement Record
              </h3>
              <p className="mt-0.5 text-xs text-slate-500">
                The original entry stays in the log as voided and a VOID entry
                is appended.
              </p>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleConfirmVoid} className="space-y-3.5">
                <div>
                  <label className="block text-sm font-medium text-slate-700">
                    Reason *
                  </label>
                  <textarea
                    required
                    rows={3}
                    value={voidReason}
                    onChange={(e) => setVoidReason(e.target.value)}
                    placeholder="Explain why this entry is being voided..."
                    className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700">
                    Recorded By *
                  </label>
                  <input
                    type="text"
                    required
                    value={voidActor}
                    onChange={(e) => setVoidActor(e.target.value)}
                    className="mt-1 h-10 w-full rounded-md border border-slate-200 px-3 text-sm"
                  />
                </div>
                <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
                  <button
                    type="button"
                    onClick={() => setVoidTargetId(null)}
                    className="h-10 rounded-md border border-slate-200 bg-white px-3.5 text-sm font-medium text-slate-700"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={voiding}
                    className="h-10 rounded-full bg-[#1a6df5] px-4 text-sm font-medium text-white hover:bg-[#1456cc] disabled:opacity-50"
                  >
                    {voiding ? "Voiding..." : "Confirm Void"}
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
