import { useCallback, useEffect, useState } from "react";
import {
  ArrowLeft,
  ArrowLeftRight,
  Ban,
  Printer,
  Clock,
  MapPin,
  User as UserIcon,
} from "lucide-react";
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
import type { DocumentDetail } from "@/types/documents";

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
      <div className="py-12 text-center text-sm text-slate-500">
        Loading document details...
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
          <ArrowLeft className="h-4 w-4" />
          Back to Documents
        </button>
        <div className="rounded-md border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error ?? "Document not found."}
        </div>
      </div>
    );
  }

  const { document: doc, movements, printCount } = detail;

  return (
    <div className="space-y-6">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <ArrowLeft className="h-4 w-4" />
            Back
          </button>
          <div>
            <div className="flex items-center gap-2.5">
              <h2 className="font-mono text-xl font-bold text-[#0f2942]">
                PR {doc.prNumber}
              </h2>
              <StatusBadge status={doc.status} />
            </div>
            <p className="text-xs text-slate-500">
              Control Year {doc.controlYear} · Month{" "}
              {String(doc.controlMonth).padStart(2, "0")} · Barcode:{" "}
              <span className="font-mono">{doc.barcodeValue}</span>
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onOpenPrintSlip(doc.id)}
          className="inline-flex items-center gap-2 rounded-md bg-[#0f2942] px-4 py-2 text-sm font-medium text-white shadow-xs transition hover:bg-[#173a5c]"
        >
          <Printer className="h-4 w-4" />
          Print Tracking Slip ({printCount} printed)
        </button>
      </div>

      {/* Document Info + Current Custody */}
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <h3 className="text-sm font-semibold text-slate-900">
              Document Information
            </h3>
          </CardHeader>
          <CardContent className="grid gap-4 text-sm sm:grid-cols-2">
            <div>
              <p className="text-xs font-medium text-slate-500">
                Requesting Office
              </p>
              <p className="mt-1 font-medium text-slate-900">
                {doc.requestingOffice}
              </p>
            </div>
            <div>
              <p className="text-xs font-medium text-slate-500">Amount</p>
              <p className="mt-1 font-medium text-slate-900">
                {formatCurrency(doc.amount)}
              </p>
            </div>
            <div className="sm:col-span-2">
              <p className="text-xs font-medium text-slate-500">
                Particulars / Purpose
              </p>
              <p className="mt-1 text-slate-800">{doc.particulars}</p>
            </div>
            <div>
              <p className="text-xs font-medium text-slate-500">
                Date Registered
              </p>
              <p className="mt-1 text-slate-700">
                {formatDateTime(doc.createdAt)}
              </p>
            </div>
            <div>
              <p className="text-xs font-medium text-slate-500">
                PR Control Source
              </p>
              <p className="mt-1 text-slate-700">
                {doc.sourceSheetId
                  ? `Google Sheet (${doc.sourceTabName ?? "Synced"} · Row ${doc.sourceRowReference ?? "—"})`
                  : "Manual Registration"}
              </p>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <h3 className="text-sm font-semibold text-slate-900">
              Current Custody
            </h3>
          </CardHeader>
          <CardContent className="space-y-4 text-sm">
            <div className="flex items-start gap-2.5">
              <MapPin className="mt-0.5 h-4 w-4 text-slate-400" />
              <div>
                <p className="text-xs text-slate-500">Current Location</p>
                <p className="font-semibold text-slate-900">
                  {doc.currentLocationName || "—"}
                </p>
              </div>
            </div>
            <div className="flex items-start gap-2.5">
              <UserIcon className="mt-0.5 h-4 w-4 text-slate-400" />
              <div>
                <p className="text-xs text-slate-500">Current Holder</p>
                <p className="font-semibold text-slate-900">
                  {doc.currentHolderName || "—"}
                </p>
              </div>
            </div>
            <div className="flex items-start gap-2.5">
              <Clock className="mt-0.5 h-4 w-4 text-slate-400" />
              <div>
                <p className="text-xs text-slate-500">Last Updated</p>
                <p className="text-slate-700">{formatDateTime(doc.updatedAt)}</p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Record Movement Form */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <ArrowLeftRight className="h-4 w-4 text-[#0f2942]" />
              <h3 className="text-sm font-semibold text-slate-900">
                Record Document Movement (IN / OUT)
              </h3>
            </div>
            <span className="text-xs text-slate-500">
              Timestamp is recorded automatically
            </span>
          </div>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleRecordMovement} className="space-y-4">
            {movementError && (
              <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                {movementError}
              </div>
            )}

            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Movement Type *
                </label>
                <div className="mt-1 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setMovementType("OUT")}
                    className={`rounded-md border py-2 text-sm font-semibold transition ${
                      movementType === "OUT"
                        ? "border-amber-500 bg-amber-50 text-amber-900"
                        : "border-slate-300 bg-white text-slate-600 hover:bg-slate-50"
                    }`}
                  >
                    OUT / Release
                  </button>
                  <button
                    type="button"
                    onClick={() => setMovementType("IN")}
                    className={`rounded-md border py-2 text-sm font-semibold transition ${
                      movementType === "IN"
                        ? "border-emerald-500 bg-emerald-50 text-emerald-900"
                        : "border-slate-300 bg-white text-slate-600 hover:bg-slate-50"
                    }`}
                  >
                    IN / Receive
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Origin *
                </label>
                <input
                  type="text"
                  required
                  value={origin}
                  onChange={(e) => setOrigin(e.target.value)}
                  placeholder="Office or person releasing"
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Destination *
                </label>
                <input
                  type="text"
                  required
                  value={destination}
                  onChange={(e) => setDestination(e.target.value)}
                  placeholder={
                    movementType === "IN"
                      ? "BAC Office"
                      : "e.g. Budget Office / Mayor's Office"
                  }
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Released By *
                </label>
                <input
                  type="text"
                  required
                  value={releasedBy}
                  onChange={(e) => setReleasedBy(e.target.value)}
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Received By *
                </label>
                <input
                  type="text"
                  required
                  value={receivedBy}
                  onChange={(e) => setReceivedBy(e.target.value)}
                  placeholder="Receiving employee name"
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Remarks (optional)
                </label>
                <input
                  type="text"
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                  placeholder="Notes or instructions..."
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={savingMovement}
                className="rounded-md bg-[#1d4ed8] px-4 py-2 text-sm font-medium text-white shadow-xs hover:bg-[#1e40af] disabled:opacity-50"
              >
                {savingMovement
                  ? "Saving..."
                  : `Record ${movementType} Movement`}
              </button>
            </div>
          </form>
        </CardContent>
      </Card>

      {/* Append-Only Movement History */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">
              Append-Only Movement History ({movements.length})
            </h3>
            <span className="text-xs text-slate-500">
              Original records are preserved permanently; corrections append a
              VOID entry.
            </span>
          </div>
        </CardHeader>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-600">
              <tr>
                <th className="px-4 py-2.5">Timestamp</th>
                <th className="px-4 py-2.5">Type</th>
                <th className="px-4 py-2.5">Origin → Destination</th>
                <th className="px-4 py-2.5">Released / Received</th>
                <th className="px-4 py-2.5">Remarks</th>
                <th className="px-4 py-2.5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {movements.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-4 py-8 text-center text-sm text-slate-500"
                  >
                    No movements recorded yet for PR {doc.prNumber}.
                  </td>
                </tr>
              ) : (
                movements.map((m) => (
                  <tr
                    key={m.id}
                    className={m.isVoided ? "bg-slate-50/70 text-slate-400" : ""}
                  >
                    <td className="px-4 py-3 text-xs whitespace-nowrap">
                      {formatDateTime(m.createdAt)}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1.5">
                        <StatusBadge status={m.movementType} />
                        {m.isVoided && <Badge variant="neutral">Voided</Badge>}
                      </div>
                    </td>
                    <td
                      className={`px-4 py-3 ${m.isVoided ? "line-through" : ""}`}
                    >
                      {m.origin} → {m.destination}
                    </td>
                    <td className="px-4 py-3 text-xs">
                      <div>Rel: {m.releasedBy || "—"}</div>
                      <div>Rec: {m.receivedBy || "—"}</div>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      {m.remarks || "—"}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {!m.isVoided &&
                        (m.movementType === "IN" ||
                          m.movementType === "OUT") && (
                          <button
                            type="button"
                            onClick={() => setVoidTargetId(m.id)}
                            className="inline-flex items-center gap-1 rounded border border-red-200 bg-white px-2 py-1 text-xs font-medium text-red-700 hover:bg-red-50"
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

      {/* Non-destructive Void Modal */}
      {voidTargetId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <Card className="w-full max-w-md shadow-xl">
            <CardHeader>
              <h3 className="text-base font-semibold text-slate-900">
                Void Movement Record
              </h3>
              <p className="mt-1 text-xs text-slate-500">
                The original movement record will be retained and marked as
                voided, and a VOID entry will be appended to the history.
              </p>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleConfirmVoid} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Reason for Void / Correction *
                  </label>
                  <textarea
                    required
                    rows={3}
                    value={voidReason}
                    onChange={(e) => setVoidReason(e.target.value)}
                    placeholder="Explain why this movement entry is being voided..."
                    className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Voided By *
                  </label>
                  <input
                    type="text"
                    required
                    value={voidActor}
                    onChange={(e) => setVoidActor(e.target.value)}
                    className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setVoidTargetId(null)}
                    className="rounded-md border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={voiding}
                    className="rounded-md bg-red-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-50"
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
