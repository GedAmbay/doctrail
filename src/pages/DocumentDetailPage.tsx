import { useCallback, useEffect, useState } from "react";
import { ArrowLeft, Ban, Printer } from "lucide-react";
import { Card, CardContent, CardHeader } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { FloatingCombobox, FloatingInput } from "@/components/ui/FloatingField";
import {
  formatCurrency,
  formatDateTime,
  getDocumentDetail,
  recordMovement,
  voidMovement,
} from "@/services/documents";
import {
  addBacStaff,
  createAppLocation,
  listAppLocations,
  listBacStaff,
} from "@/services/admin";
import { getTrackingSlipSettings } from "@/services/printing";
import type { DocumentDetail } from "@/types/documents";
import type { LocationRecord } from "@/types/admin";

interface DocumentDetailPageProps {
  documentId: string;
  onBack: () => void;
  onOpenPrintSlip: (documentId: string) => void;
}

const OUT_REMARKS = [
  "For Signatory of Acceptance",
  "For Budget Verification / Appropriation",
  "For Mayor's Signature / Approval",
  "For BAC Resolution / Signature",
  "Sent Hard Copy of RFQ",
  "For Purchase Order (PO) Preparation",
  "For NOA / NTP",
  "For Inspection & Delivery",
  "For Payment / Disbursement",
  "Returned for Revision / Compliance",
];

const IN_REMARKS = [
  "Accomplished",
  "Signed / Approved",
  "Returned Unsigned",
  "Returned for Revision / Compliance",
  "Incomplete Supporting Documents",
  "Returned Signed RFQ / Quotation",
  "Returned — No Quotation / Declined",
  "Pending Signatory Availability",
];

export function DocumentDetailPage({
  documentId,
  onBack,
  onOpenPrintSlip,
}: DocumentDetailPageProps) {
  const [detail, setDetail] = useState<DocumentDetail | null>(null);
  const [locations, setLocations] = useState<LocationRecord[]>([]);
  const [staffList, setStaffList] = useState<string[]>([]);
  const [officeOrigin, setOfficeOrigin] = useState(
    "Bids and Awards Committee (BAC) Office"
  );
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Movement form state
  const [movementType, setMovementType] = useState<"IN" | "OUT">("OUT");
  const [destination, setDestination] = useState("");
  const [releasedBy, setReleasedBy] = useState("");
  const [receivedBy, setReceivedBy] = useState("");
  const [remarks, setRemarks] = useState("");
  const [savingMovement, setSavingMovement] = useState(false);
  const [movementError, setMovementError] = useState<string | null>(null);

  // Void movement modal state
  const [voidTargetId, setVoidTargetId] = useState<string | null>(null);
  const [voidReason, setVoidReason] = useState("");
  const [voidActor, setVoidActor] = useState("BAC Administrator");
  const [voiding, setVoiding] = useState(false);

  const loadLocationsAndStaff = useCallback(async () => {
    try {
      const [list, staff] = await Promise.all([
        listAppLocations(),
        listBacStaff(),
      ]);
      setLocations(list);
      setStaffList(staff);
    } catch {
      // Handled gracefully
    }
  }, []);

  const loadDetail = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [data, slipSettings] = await Promise.all([
        getDocumentDetail(documentId),
        getTrackingSlipSettings(),
      ]);
      setDetail(data);
      const resolvedOrigin = slipSettings.officeName.trim() || officeOrigin;
      if (slipSettings.officeName.trim()) {
        setOfficeOrigin(slipSettings.officeName.trim());
      }
      const nextType = data.document.status === "out" ? "IN" : "OUT";
      setMovementType(nextType);
      if (
        nextType === "IN" &&
        data.document.currentLocationName &&
        data.document.currentLocationName.toLowerCase() !==
          resolvedOrigin.toLowerCase()
      ) {
        setDestination(data.document.currentLocationName);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, [documentId]);

  useEffect(() => {
    void loadDetail();
    void loadLocationsAndStaff();
  }, [loadDetail, loadLocationsAndStaff]);

  const handleRecordMovement = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingMovement(true);
    setMovementError(null);

    try {
      const resolvedDestination = destination.trim();

      if (!resolvedDestination) {
        setMovementError("Please select or enter a destination office/supplier.");
        setSavingMovement(false);
        return;
      }

      const resolvedReleasedBy = releasedBy.trim();
      const resolvedReceivedBy = receivedBy.trim();

      if (movementType === "OUT" && !resolvedReleasedBy) {
        setMovementError("Released By is required when recording an OUT movement.");
        setSavingMovement(false);
        return;
      }

      if (movementType === "IN" && !resolvedReceivedBy) {
        setMovementError("Received By is required when recording an IN movement.");
        setSavingMovement(false);
        return;
      }

      const rawRemarks = remarks.trim();
      if (movementType === "OUT" && !rawRemarks) {
        setMovementError(
          "Action / Remarks is required when releasing a document."
        );
        setSavingMovement(false);
        return;
      }

      // Automatically save new office/supplier to Offices & Destinations if not already listed
      const destExists = locations.some(
        (l) => l.name.toLowerCase() === resolvedDestination.toLowerCase()
      );
      if (!destExists) {
        try {
          await createAppLocation({
            name: resolvedDestination,
            locationType: "destination",
          });
        } catch {
          // Non-blocking
        }
      }

      // Automatically save new BAC staff name to Settings -> BAC Staff
      if (movementType === "OUT" && resolvedReleasedBy) {
        const staffExists = staffList.some(
          (s) => s.toLowerCase() === resolvedReleasedBy.toLowerCase()
        );
        if (!staffExists) {
          try {
            await addBacStaff(resolvedReleasedBy);
          } catch {
            // Non-blocking
          }
        }
      }
      if (movementType === "IN" && resolvedReceivedBy) {
        const staffExists = staffList.some(
          (s) => s.toLowerCase() === resolvedReceivedBy.toLowerCase()
        );
        if (!staffExists) {
          try {
            await addBacStaff(resolvedReceivedBy);
          } catch {
            // Non-blocking
          }
        }
      }
      await loadLocationsAndStaff();

      const latestOutRemark = detail?.movements.find(
        (m) => !m.isVoided && m.movementType === "OUT"
      )?.remarks;

      const resolvedRemarks =
        movementType === "IN" && !rawRemarks
          ? latestOutRemark
            ? `Accomplished — ${latestOutRemark}`
            : "Accomplished"
          : rawRemarks;

      const updated = await recordMovement({
        documentId,
        movementType,
        origin: officeOrigin,
        destination: resolvedDestination,
        releasedBy: resolvedReleasedBy,
        receivedBy: resolvedReceivedBy,
        remarks: resolvedRemarks || undefined,
        recordedBy:
          movementType === "OUT"
            ? resolvedReleasedBy || "BAC Staff"
            : resolvedReceivedBy || "BAC Staff",
      });

      setDetail(updated);
      const nextType = updated.document.status === "out" ? "IN" : "OUT";
      setMovementType(nextType);
      setDestination(
        nextType === "IN" &&
          updated.document.currentLocationName &&
          updated.document.currentLocationName.toLowerCase() !==
            officeOrigin.toLowerCase()
          ? updated.document.currentLocationName
          : ""
      );
      setReleasedBy("");
      setReceivedBy("");
      setRemarks("");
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
      <div className="py-12 text-center text-sm text-[#8c909c]">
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
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[#525560] hover:text-[#141418]"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Documents
        </button>
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
          {error ?? "Document not found."}
        </div>
      </div>
    );
  }

  const { document: doc, movements } = detail;

  // Exclude the default BAC Office from destination options if it matches origin
  const destinationOptions = locations
    .filter((loc) => loc.name.toLowerCase() !== officeOrigin.toLowerCase())
    .map((loc) => loc.name);

  const latestActiveMovement = movements.find(
    (m) => !m.isVoided && (m.movementType === "IN" || m.movementType === "OUT")
  );

  return (
    <div className="space-y-5">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[#e6e8ee] bg-white px-3.5 text-sm font-medium text-[#525560] transition hover:bg-[#f7f8fa]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back
          </button>
          <div className="flex items-center gap-2.5">
            <h2 className="font-mono text-lg font-bold text-[#141418] tabular-nums">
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

      {/* Document Information + Current Status */}
      <div className="grid gap-5 lg:grid-cols-5">
        <Card className="overflow-hidden lg:col-span-3">
          <CardHeader className="bg-[#fafbfc]">
            <h3 className="text-[15px] font-semibold text-[#141418]">
              Document Information
            </h3>
          </CardHeader>
          <CardContent className="grid gap-5 p-5 text-sm sm:grid-cols-2">
            <div>
              <p className="text-xs font-medium text-[#8c909c]">
                End User / Requesting Office
              </p>
              <p className="mt-1 font-semibold text-[#141418]">
                {doc.requestingOffice || "—"}
              </p>
            </div>
            <div>
              <p className="text-xs font-medium text-[#8c909c]">ABC / Amount</p>
              <p className="mt-1 font-semibold text-[#141418] tabular-nums">
                {formatCurrency(doc.amount)}
              </p>
            </div>
            <div className="sm:col-span-2 border-t border-[#f2f3f7] pt-4">
              <p className="text-xs font-medium text-[#8c909c]">
                Project Title / Particulars
              </p>
              <p className="mt-1 leading-relaxed text-[#141418]">
                {doc.particulars || "—"}
              </p>
            </div>
          </CardContent>
        </Card>

        <Card className="overflow-hidden lg:col-span-2">
          <CardHeader className="bg-[#fafbfc]">
            <h3 className="text-[15px] font-semibold text-[#141418]">
              Current Status
            </h3>
          </CardHeader>
          <CardContent className="grid gap-5 p-5 text-sm sm:grid-cols-2">
            <div>
              <p className="text-xs font-medium text-[#8c909c]">Location</p>
              <p className="mt-1 font-semibold text-[#141418]">
                {doc.currentLocationName || "—"}
              </p>
            </div>
            <div>
              <p className="text-xs font-medium text-[#8c909c]">Last Updated</p>
              <p className="mt-1 font-medium text-[#525560] tabular-nums">
                {formatDateTime(doc.updatedAt)}
              </p>
            </div>
            <div className="sm:col-span-2 border-t border-[#f2f3f7] pt-4">
              <p className="text-xs font-medium text-[#8c909c]">
                Action / Remarks
              </p>
              <p className="mt-1 leading-relaxed text-[#141418]">
                {latestActiveMovement?.remarks || "—"}
              </p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Record Movement Form */}
      <Card className="overflow-visible">
        <CardHeader className="flex flex-wrap items-center justify-between gap-2 rounded-t-2xl bg-[#fafbfc]">
          <h3 className="text-[15px] font-semibold text-[#141418]">
            Record Movement
          </h3>
          <div className="inline-flex rounded-full border border-[#e6e8ee] bg-white p-0.5">
            <button
              type="button"
              onClick={() => {
                setMovementType("OUT");
                setRemarks("");
                setMovementError(null);
              }}
              className={`h-8 rounded-full px-4 text-xs font-semibold transition ${movementType === "OUT"
                  ? "bg-amber-500 text-white shadow-2xs"
                  : "text-[#757a88] hover:text-[#141418]"
                }`}
            >
              OUT · Release
            </button>
            <button
              type="button"
              onClick={() => {
                setMovementType("IN");
                setRemarks("");
                setMovementError(null);
              }}
              className={`h-8 rounded-full px-4 text-xs font-semibold transition ${movementType === "IN"
                  ? "bg-emerald-600 text-white shadow-2xs"
                  : "text-[#757a88] hover:text-[#141418]"
                }`}
            >
              IN · Receive
            </button>
          </div>
        </CardHeader>

        <CardContent className="p-5">
          <form onSubmit={handleRecordMovement} className="space-y-5">
            {movementError && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700">
                {movementError}
              </div>
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              <FloatingCombobox
                label={
                  movementType === "OUT"
                    ? "Destination Office / Supplier"
                    : "Returned From Office / Supplier"
                }
                value={destination}
                onChange={setDestination}
                options={destinationOptions}
                required
                allowCreate
                createHint="Saves to Offices"
                emptyMessage="Type to add a new office or supplier"
              />

              <FloatingCombobox
                label="Action / Remarks"
                value={remarks}
                onChange={setRemarks}
                options={movementType === "OUT" ? OUT_REMARKS : IN_REMARKS}
                required={movementType === "OUT"}
                optionalHint={movementType === "IN"}
                emptyMessage={
                  movementType === "OUT"
                    ? "Type custom release action or remarks"
                    : "Leave blank for Accomplished, or type custom remarks"
                }
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              {movementType === "OUT" ? (
                <FloatingCombobox
                  label="Released By"
                  value={releasedBy}
                  onChange={setReleasedBy}
                  options={staffList}
                  required
                  allowCreate
                  createHint="Saves to BAC Staff"
                  emptyMessage="Type to add a BAC staff member"
                />
              ) : (
                <FloatingInput
                  label="Released By"
                  value={releasedBy}
                  onChange={setReleasedBy}
                  optionalHint
                />
              )}

              {movementType === "IN" ? (
                <FloatingCombobox
                  label="Received By"
                  value={receivedBy}
                  onChange={setReceivedBy}
                  options={staffList}
                  required
                  allowCreate
                  createHint="Saves to BAC Staff"
                  emptyMessage="Type to add a BAC staff member"
                />
              ) : (
                <FloatingInput
                  label="Received By"
                  value={receivedBy}
                  onChange={setReceivedBy}
                  optionalHint
                />
              )}
            </div>

            <div className="flex justify-end pt-1">
              <button
                type="submit"
                disabled={savingMovement}
                className="h-10 rounded-full bg-[#1a6df5] px-6 text-sm font-medium text-white shadow-xs transition hover:bg-[#1456cc] disabled:opacity-40"
              >
                {savingMovement
                  ? "Saving..."
                  : movementType === "OUT"
                    ? "Release Document"
                    : "Receive Document"}
              </button>
            </div>
          </form>
        </CardContent>
      </Card>

      {/* Movement History */}
      <Card className="overflow-hidden">
        <CardHeader className="bg-[#fafbfc]">
          <h3 className="text-[15px] font-semibold text-[#141418]">
            Movement History ({movements.length})
          </h3>
        </CardHeader>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[#eceef2] bg-[#f7f8fa] text-xs font-medium text-[#757a88]">
              <tr>
                <th className="px-5 py-3">Date &amp; Time</th>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3">Route</th>
                <th className="px-4 py-3">Personnel</th>
                <th className="px-4 py-3">Action / Remarks</th>
                <th className="px-5 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#f2f3f7] text-xs">
              {movements.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-5 py-10 text-center text-sm text-[#8c909c]"
                  >
                    No movements recorded yet.
                  </td>
                </tr>
              ) : (
                movements.map((m) => (
                  <tr
                    key={m.id}
                    className={
                      m.isVoided
                        ? "bg-slate-50/60 text-slate-400"
                        : "hover:bg-[#fafbfc]"
                    }
                  >
                    <td className="px-5 py-3 text-[#525560] tabular-nums whitespace-nowrap">
                      {formatDateTime(m.createdAt)}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <div className="flex items-center gap-1.5">
                        <StatusBadge status={m.movementType} />
                        {m.isVoided && <Badge variant="neutral">Voided</Badge>}
                      </div>
                    </td>
                    <td
                      className={`px-4 py-3 ${m.isVoided ? "line-through" : "font-medium text-[#141418]"
                        }`}
                    >
                      {m.movementType === "IN"
                        ? `${m.destination} → ${m.origin}`
                        : `${m.origin} → ${m.destination}`}
                    </td>
                    <td className="px-4 py-3 text-[#525560]">
                      {m.releasedBy && <div>Released: {m.releasedBy}</div>}
                      {m.receivedBy && <div>Received: {m.receivedBy}</div>}
                      {!m.releasedBy && !m.receivedBy && "—"}
                    </td>
                    <td className="px-4 py-3 text-[#525560]">
                      {m.remarks || "—"}
                    </td>
                    <td className="px-5 py-3 text-right">
                      {!m.isVoided &&
                        (m.movementType === "IN" ||
                          m.movementType === "OUT") && (
                          <button
                            type="button"
                            onClick={() => setVoidTargetId(m.id)}
                            className="inline-flex items-center gap-1 rounded-full border border-[#e6e8ee] bg-white px-2.5 py-1 text-xs font-medium text-rose-600 transition hover:bg-rose-50"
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
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#141418]/45 p-4 backdrop-blur-[2px]">
          <Card className="w-full max-w-md shadow-xl">
            <CardHeader>
              <h3 className="text-base font-semibold text-[#141418]">
                Void Movement Record
              </h3>
              <p className="mt-0.5 text-xs text-[#8c909c]">
                The original entry stays in the log as voided and a VOID entry
                is appended.
              </p>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleConfirmVoid} className="space-y-3.5">
                <div>
                  <label className="block text-xs font-medium text-[#525560]">
                    Reason *
                  </label>
                  <textarea
                    required
                    rows={3}
                    value={voidReason}
                    onChange={(e) => setVoidReason(e.target.value)}
                    placeholder="Explain why this entry is being voided..."
                    className="mt-1 w-full rounded-xl border border-[#e6e8ee] px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#525560]">
                    Recorded By *
                  </label>
                  <input
                    type="text"
                    required
                    value={voidActor}
                    onChange={(e) => setVoidActor(e.target.value)}
                    className="mt-1 h-10 w-full rounded-xl border border-[#e6e8ee] px-3 text-sm"
                  />
                </div>
                <div className="flex justify-end gap-2 border-t border-[#f2f3f7] pt-3">
                  <button
                    type="button"
                    onClick={() => setVoidTargetId(null)}
                    className="h-9 rounded-full border border-[#e6e8ee] bg-white px-4 text-xs font-medium text-[#525560]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={voiding}
                    className="h-9 rounded-full bg-rose-600 px-4 text-xs font-medium text-white hover:bg-rose-700 disabled:opacity-50"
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
