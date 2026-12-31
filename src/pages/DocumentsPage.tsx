import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpDown,
  Building2,
  Calendar,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Download,
  ExternalLink,
  FileSpreadsheet,
  Info,
  MapPin,
  MessageSquare,
  Plus,
  Search,
  Tag,
  User,
  X,
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/Card";
import { StatusBadge } from "@/components/ui/StatusBadge";
import {
  exportDocumentsToCsv,
  formatCurrency,
  formatDateTime,
  listDocuments,
  registerDocument,
} from "@/services/documents";
import type {
  DocumentRecord,
  ListDocumentsQuery,
  PagedDocuments,
} from "@/types/documents";
import { cn } from "@/lib/utils";

interface DocumentsPageProps {
  onOpenDocument: (documentId: string) => void;
}

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

const STATUS_LABELS: Record<string, string> = {
  "": "Active Registry",
  pending: "Pending Review",
  in: "Received in BAC",
  out: "Released / Out",
  completed: "Completed",
  attention: "Needs Attention",
};

export function DocumentsPage({ onOpenDocument }: DocumentsPageProps) {
  const [search, setSearch] = useState("");
  const [controlYear, setControlYear] = useState("");
  const [controlMonth, setControlMonth] = useState("");
  const [status, setStatus] = useState("");
  const [sortBy, setSortBy] =
    useState<ListDocumentsQuery["sortBy"]>("updatedAt");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  const [page, setPage] = useState(1);

  const [data, setData] = useState<PagedDocuments>({
    items: [],
    total: 0,
    page: 1,
    pageSize: 20,
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Right inspector state (matches reference design)
  const [selectedDocId, setSelectedDocId] = useState<string | null>(null);
  const [inspectorOpen, setInspectorOpen] = useState(true);
  const [detailsExpanded, setDetailsExpanded] = useState(true);
  const [notesExpanded, setNotesExpanded] = useState(true);

  // Manual registration modal state
  const [showRegister, setShowRegister] = useState(false);
  const [prNumber, setPrNumber] = useState("");
  const [requestingOffice, setRequestingOffice] = useState("");
  const [particulars, setParticulars] = useState("");
  const [amount, setAmount] = useState("");
  const [initialLocation, setInitialLocation] = useState("BAC Office");
  const [initialHolder, setInitialHolder] = useState("BAC Secretariat");
  const [registeredBy, setRegisteredBy] = useState("BAC Staff");
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [duplicateDoc, setDuplicateDoc] = useState<DocumentRecord | null>(null);

  const loadDocuments = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await listDocuments({
        search: search || undefined,
        controlYear: controlYear ? Number(controlYear) : undefined,
        controlMonth: controlMonth ? Number(controlMonth) : undefined,
        status: status || undefined,
        sortBy,
        sortDir,
        page,
        pageSize: 20,
      });
      setData(result);
      setSelectedDocId((prev) => {
        if (prev && result.items.some((item) => item.id === prev)) return prev;
        return result.items[0]?.id ?? null;
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, [search, controlYear, controlMonth, status, sortBy, sortDir, page]);

  useEffect(() => {
    void loadDocuments();
  }, [loadDocuments]);

  const selectedDoc =
    data.items.find((d) => d.id === selectedDocId) ?? data.items[0] ?? null;

  const handleSort = (col: NonNullable<ListDocumentsQuery["sortBy"]>) => {
    if (sortBy === col) {
      setSortDir((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortBy(col);
      setSortDir("asc");
    }
    setPage(1);
  };

  const resetForm = () => {
    setPrNumber("");
    setRequestingOffice("");
    setParticulars("");
    setAmount("");
    setInitialLocation("BAC Office");
    setInitialHolder("BAC Secretariat");
    setFormError(null);
    setDuplicateDoc(null);
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setFormError(null);
    setDuplicateDoc(null);

    try {
      const parsedAmount = amount.trim() ? Number(amount) : null;
      if (parsedAmount !== null && Number.isNaN(parsedAmount)) {
        setFormError("Amount must be a valid number.");
        setSubmitting(false);
        return;
      }

      const res = await registerDocument({
        prNumber: prNumber.trim(),
        requestingOffice: requestingOffice.trim(),
        particulars: particulars.trim(),
        amount: parsedAmount,
        initialLocation: initialLocation.trim() || "BAC Office",
        initialHolder: initialHolder.trim() || "BAC Secretariat",
        registeredBy: registeredBy.trim() || "BAC Staff",
      });

      if (res.duplicate) {
        setDuplicateDoc(res.document);
        setFormError(res.message);
        return;
      }

      setShowRegister(false);
      resetForm();
      await loadDocuments();
      onOpenDocument(res.document.id);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : String(err));
    } finally {
      setSubmitting(false);
    }
  };

  const totalPages = Math.max(1, Math.ceil(data.total / data.pageSize));

  return (
    <div className="flex items-start gap-5">
      {/* Main Table Column */}
      <div className="min-w-0 flex-1 space-y-4">
        {/* Compact Filter & Action Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-1 flex-wrap items-center gap-2.5">
            <div className="relative min-w-[260px] flex-1 max-w-md">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#9ca0ac]" />
              <input
                type="text"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Search PR no., office, title, holder..."
                className="h-10 w-full rounded-xl border border-[#e6e8ee] bg-white pr-3.5 pl-10 text-sm text-[#141418] placeholder:text-[#9ca0ac]"
              />
            </div>

            <input
              type="number"
              min={2020}
              max={2099}
              value={controlYear}
              onChange={(e) => {
                setControlYear(e.target.value);
                setPage(1);
              }}
              placeholder="Year"
              className="h-10 w-24 rounded-xl border border-[#e6e8ee] bg-white px-3 text-sm text-[#141418] placeholder:text-[#9ca0ac]"
            />

            <select
              value={controlMonth}
              onChange={(e) => {
                setControlMonth(e.target.value);
                setPage(1);
              }}
              className="h-10 rounded-xl border border-[#e6e8ee] bg-white px-3.5 text-sm text-[#525560]"
            >
              <option value="">All Months</option>
              {MONTHS.map((m, idx) => (
                <option key={m} value={idx + 1}>
                  {m}
                </option>
              ))}
            </select>

            <select
              value={status}
              onChange={(e) => {
                setStatus(e.target.value);
                setPage(1);
              }}
              className="h-10 rounded-xl border border-[#e6e8ee] bg-white px-3.5 text-sm text-[#525560]"
            >
              <option value="">All Statuses</option>
              <option value="pending">Pending</option>
              <option value="in">Received</option>
              <option value="out">Released</option>
              <option value="completed">Completed</option>
              <option value="attention">Attention</option>
            </select>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              disabled={data.items.length === 0}
              onClick={() => exportDocumentsToCsv(data.items)}
              className="inline-flex h-10 items-center gap-2 rounded-full border border-[#e6e8ee] bg-white px-4 text-sm font-medium text-[#525560] transition hover:bg-[#f7f8fa] disabled:opacity-40"
            >
              <Download className="h-4 w-4 text-[#8c909c]" />
              Export
            </button>
            <button
              type="button"
              onClick={() => {
                resetForm();
                setShowRegister(true);
              }}
              className="inline-flex h-10 items-center gap-2 rounded-full bg-[#141418] px-5 text-sm font-medium text-white transition hover:bg-[#24242c]"
            >
              <Plus className="h-4 w-4 text-[#1a6df5]" />
              Register PR
            </button>
          </div>
        </div>

        {error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs text-[#1a6df5]">
            {error}
          </div>
        )}

        {/* Sub-bar matching "24 files" / "In Discussion" in reference */}
        <div className="flex items-center justify-between px-1 text-sm">
          <span className="font-medium text-[#757a88] tabular-nums">
            {data.total} {data.total === 1 ? "document" : "documents"}
          </span>
          <span className="font-medium text-[#1a6df5]">
            {STATUS_LABELS[status] ?? status}
          </span>
        </div>

        {/* Reference-styled White Table Card */}
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="bg-[#f7f8fa] text-[13px] font-medium text-[#757a88]">
                  <th className="py-3.5 pl-5 pr-3">
                    <button
                      type="button"
                      onClick={() => handleSort("prNumber")}
                      className="inline-flex items-center gap-2 hover:text-[#141418]"
                    >
                      <span className="flex h-4 w-4 items-center justify-center rounded-full border border-[#d8dbe3] bg-white text-[#8c909c]">
                        <Check className="h-2.5 w-2.5" />
                      </span>
                      Title
                      <ArrowUpDown className="h-3 w-3 opacity-60" />
                    </button>
                  </th>
                  <th className="px-3 py-3.5">
                    <button
                      type="button"
                      onClick={() => handleSort("status")}
                      className="inline-flex items-center gap-1 hover:text-[#141418]"
                    >
                      Status
                      <ArrowUpDown className="h-3 w-3 opacity-60" />
                    </button>
                  </th>
                  <th className="px-3 py-3.5 text-right">
                    <button
                      type="button"
                      onClick={() => handleSort("amount")}
                      className="inline-flex items-center gap-1 hover:text-[#141418]"
                    >
                      Amount
                      <ArrowUpDown className="h-3 w-3 opacity-60" />
                    </button>
                  </th>
                  <th className="px-3 py-3.5">Location</th>
                  <th className="py-3.5 pl-3 pr-5 text-right">
                    <button
                      type="button"
                      onClick={() => handleSort("updatedAt")}
                      className="inline-flex items-center gap-1 hover:text-[#141418]"
                    >
                      Last Update
                      <ArrowUpDown className="h-3 w-3 opacity-60" />
                    </button>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#f2f3f7]">
                {loading ? (
                  <tr>
                    <td
                      colSpan={5}
                      className="px-5 py-12 text-center text-xs text-[#9ca0ac]"
                    >
                      Loading documents...
                    </td>
                  </tr>
                ) : data.items.length === 0 ? (
                  <tr>
                    <td
                      colSpan={5}
                      className="px-5 py-14 text-center text-xs text-[#8c909c]"
                    >
                      No documents found. Sync from{" "}
                      <span className="font-medium text-[#141418]">
                        Google Sheets
                      </span>{" "}
                      or click{" "}
                      <span className="font-medium text-[#141418]">
                        Register PR
                      </span>{" "}
                      to add one manually.
                    </td>
                  </tr>
                ) : (
                  data.items.map((doc) => {
                    const isSelected = selectedDoc?.id === doc.id;
                    return (
                      <tr
                        key={doc.id}
                        onClick={() => {
                          setSelectedDocId(doc.id);
                          if (!inspectorOpen) setInspectorOpen(true);
                        }}
                        onDoubleClick={() => onOpenDocument(doc.id)}
                        className={cn(
                          "group cursor-pointer transition-colors",
                          isSelected
                            ? "bg-[#faf8fa]"
                            : "hover:bg-[#f9fafb]"
                        )}
                      >
                        <td className="py-3.5 pl-5 pr-3">
                          <div className="flex items-start gap-3">
                            <span
                              className={cn(
                                "mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition-colors",
                                isSelected
                                  ? "border-[#1a6df5] bg-[#eff6ff] text-[#1a6df5]"
                                  : "border-[#e2e4ec] bg-white text-[#9ca0ac] group-hover:border-[#cfd3df]"
                              )}
                            >
                              <Check className="h-3 w-3" />
                            </span>
                            <div className="min-w-0">
                              <p className="max-w-[460px] truncate text-[14px] font-medium text-[#141418] 2xl:max-w-[640px]">
                                {doc.particulars || doc.requestingOffice || "Untitled PR"}
                              </p>
                              <p className="mt-0.5 font-mono text-xs text-[#8c909c] tabular-nums">
                                {doc.prNumber}
                                {doc.requestingOffice
                                  ? ` Â· ${doc.requestingOffice}`
                                  : ""}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="px-3 py-4 whitespace-nowrap">
                          <StatusBadge status={doc.status} />
                        </td>
                        <td className="px-3 py-4 text-right text-sm font-medium text-[#525560] tabular-nums whitespace-nowrap">
                          {formatCurrency(doc.amount)}
                        </td>
                        <td className="px-3 py-4 text-sm text-[#757a88] whitespace-nowrap">
                          {doc.currentLocationName || "â€”"}
                        </td>
                        <td className="py-4 pl-3 pr-5 text-right text-[13px] text-[#141418] tabular-nums whitespace-nowrap">
                          {formatDateTime(doc.updatedAt)}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Clean Pagination Footer */}
          <div className="flex items-center justify-between border-t border-[#f2f3f7] px-5 py-3.5 text-sm text-[#757a88]">
            <span className="tabular-nums">
              Showing {data.items.length} of {data.total}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="h-8 rounded-lg border border-[#e6e8ee] bg-white px-3.5 text-sm font-medium text-[#525560] hover:bg-[#f7f8fa] disabled:opacity-40"
              >
                Previous
              </button>
              <span className="px-1.5 text-xs tabular-nums">
                {page} / {totalPages}
              </span>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="h-8 rounded-lg border border-[#e6e8ee] bg-white px-3.5 text-sm font-medium text-[#525560] hover:bg-[#f7f8fa] disabled:opacity-40"
              >
                Next
              </button>
            </div>
          </div>
        </Card>
      </div>

      {/* Right Contextual Inspector Panel (matching reference design) */}
      <div className="relative hidden shrink-0 lg:block">
        {/* Floating dark circular toggle button perched on left edge */}
        <button
          type="button"
          onClick={() => setInspectorOpen((prev) => !prev)}
          title={inspectorOpen ? "Collapse inspector" : "Expand inspector"}
          className={cn(
            "absolute top-12 z-10 flex h-8 w-8 items-center justify-center rounded-full bg-[#141418] text-white shadow-md transition-all hover:bg-[#24242c]",
            inspectorOpen ? "-left-4" : "right-0"
          )}
        >
          {inspectorOpen ? (
            <ChevronRight className="h-4 w-4" />
          ) : (
            <ChevronLeft className="h-4 w-4" />
          )}
        </button>

        {inspectorOpen ? (
          <Card className="w-[340px] overflow-hidden xl:w-[380px]">
            {/* Top Status + Pill Action Button */}
            <div className="flex items-center justify-between border-b border-[#f1f2f6] px-5 py-4">
              <div>
                <p className="text-[15px] font-semibold text-[#141418]">
                  Status
                </p>
                {selectedDoc && (
                  <div className="mt-0.5">
                    <StatusBadge status={selectedDoc.status} />
                  </div>
                )}
              </div>

              {selectedDoc && (
                <button
                  type="button"
                  onClick={() => onOpenDocument(selectedDoc.id)}
                  className="inline-flex items-center gap-2 rounded-full border border-[#e6e8ee] bg-white py-1.5 pl-1.5 pr-4 text-sm font-medium text-[#1a6df5] shadow-[0_1px_2px_rgba(0,0,0,0.03)] transition hover:border-[#bfdbfe] hover:bg-[#eff6ff]"
                >
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#1a6df5] text-white">
                    <ArrowRight className="h-3.5 w-3.5" />
                  </span>
                  Open
                </button>
              )}
            </div>

            {!selectedDoc ? (
              <div className="px-5 py-12 text-center text-sm text-[#8c909c]">
                Select a document row to inspect details.
              </div>
            ) : (
              <div>
                {/* Collapsible Details Section */}
                <button
                  type="button"
                  onClick={() => setDetailsExpanded((v) => !v)}
                  className="flex w-full items-center justify-between bg-[#fafbfc] px-5 py-3.5 text-left text-[14px] font-semibold text-[#141418]"
                >
                  <span className="inline-flex items-center gap-2">
                    <Info className="h-4 w-4 text-[#141418]" />
                    Details
                  </span>
                  {detailsExpanded ? (
                    <ChevronUp className="h-4 w-4 text-[#525560]" />
                  ) : (
                    <ChevronDown className="h-4 w-4 text-[#525560]" />
                  )}
                </button>

                {detailsExpanded && (
                  <div className="space-y-4 border-b border-[#f1f2f6] px-5 py-4 text-sm">
                    {/* PR & Requesting Office */}
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-start gap-2.5">
                        <Building2 className="mt-0.5 h-4 w-4 shrink-0 text-[#9ca0ac]" />
                        <div>
                          <p className="text-xs text-[#8c909c]">
                            Requesting Office
                          </p>
                          <p className="mt-0.5 font-medium text-[#141418]">
                            {selectedDoc.requestingOffice || "â€”"}
                          </p>
                          <p className="mt-0.5 font-mono text-xs text-[#8c909c]">
                            PR {selectedDoc.prNumber}
                          </p>
                        </div>
                      </div>
                      <span className="shrink-0 text-xs text-[#8c909c] tabular-nums">
                        {selectedDoc.controlYear}-
                        {String(selectedDoc.controlMonth).padStart(2, "0")}
                      </span>
                    </div>

                    {/* Current Location */}
                    <div className="flex items-start gap-2.5 border-t border-[#f4f5f8] pt-3.5">
                      <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#9ca0ac]" />
                      <div>
                        <p className="text-xs text-[#8c909c]">
                          Current Location
                        </p>
                        <p className="mt-0.5 font-medium text-[#141418]">
                          {selectedDoc.currentLocationName || "â€”"}
                        </p>
                      </div>
                    </div>

                    {/* Current Holder */}
                    <div className="flex items-start gap-2.5 border-t border-[#f4f5f8] pt-3.5">
                      <User className="mt-0.5 h-4 w-4 shrink-0 text-[#9ca0ac]" />
                      <div>
                        <p className="text-xs text-[#8c909c]">
                          Current Holder
                        </p>
                        <p className="mt-0.5 font-medium text-[#141418]">
                          {selectedDoc.currentHolderName || "â€”"}
                        </p>
                      </div>
                    </div>

                    {/* 2-col row: Amount + Barcode */}
                    <div className="grid grid-cols-2 gap-3 border-t border-[#f4f5f8] pt-3.5">
                      <div className="flex items-start gap-2">
                        <Calendar className="mt-0.5 h-4 w-4 shrink-0 text-[#9ca0ac]" />
                        <div>
                          <p className="text-xs text-[#8c909c]">
                            ABC Amount
                          </p>
                          <p className="mt-0.5 font-medium text-[#141418] tabular-nums">
                            {formatCurrency(selectedDoc.amount)}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-start gap-2">
                        <Tag className="mt-0.5 h-4 w-4 shrink-0 text-[#9ca0ac]" />
                        <div className="min-w-0">
                          <p className="text-xs text-[#8c909c]">Barcode</p>
                          <span className="mt-0.5 inline-block truncate rounded-md bg-[#f2f3f7] px-2 py-0.5 font-mono text-xs font-medium text-[#525560]">
                            {selectedDoc.barcodeValue}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Source */}
                    <div className="flex items-start gap-2.5 border-t border-[#f4f5f8] pt-3.5">
                      <FileSpreadsheet className="mt-0.5 h-4 w-4 shrink-0 text-[#9ca0ac]" />
                      <div>
                        <p className="text-xs text-[#8c909c]">Source</p>
                        <p className="mt-0.5 font-medium text-[#141418]">
                          {selectedDoc.sourceSheetId
                            ? `Google Sheets Â· ${selectedDoc.sourceTabName ?? "Synced"}`
                            : "Manual Registration"}
                        </p>
                      </div>
                    </div>
                  </div>
                )}

                {/* Collapsible Particulars / Notes Section (matching Comments section) */}
                <button
                  type="button"
                  onClick={() => setNotesExpanded((v) => !v)}
                  className="flex w-full items-center justify-between bg-[#fafbfc] px-5 py-3.5 text-left text-[14px] font-semibold text-[#141418]"
                >
                  <span className="inline-flex items-center gap-2">
                    <MessageSquare className="h-4 w-4 text-[#141418]" />
                    Particulars
                  </span>
                  {notesExpanded ? (
                    <ChevronUp className="h-4 w-4 text-[#525560]" />
                  ) : (
                    <ChevronDown className="h-4 w-4 text-[#525560]" />
                  )}
                </button>

                {notesExpanded && (
                  <div className="px-5 py-5 text-sm">
                    {selectedDoc.particulars ? (
                      <p className="leading-relaxed text-[#525560]">
                        {selectedDoc.particulars}
                      </p>
                    ) : (
                      <p className="py-4 text-center font-medium text-[#141418]">
                        No particulars recorded
                      </p>
                    )}

                    <button
                      type="button"
                      onClick={() => onOpenDocument(selectedDoc.id)}
                      className="mt-4 w-full rounded-xl bg-[#f5f6f8] py-2.5 text-center text-sm font-semibold text-[#141418] transition hover:bg-[#eceef2]"
                    >
                      View Full Trail &amp; Movements
                    </button>
                  </div>
                )}
              </div>
            )}
          </Card>
        ) : (
          <div className="w-8" />
        )}
      </div>

      {/* Register PR Modal */}
      {showRegister && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#141418]/45 p-4 backdrop-blur-[2px]">
          <Card className="w-full max-w-xl shadow-xl">
            <div className="flex items-center justify-between border-b border-[#f1f2f6] px-5 py-4">
              <div>
                <h3 className="text-base font-semibold text-[#141418]">
                  Register Purchase Request
                </h3>
                <p className="text-xs text-[#8c909c]">
                  Official PR Control format: YY-MM-001
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowRegister(false)}
                className="rounded-lg p-1 text-[#9ca0ac] hover:bg-[#f5f6f8] hover:text-[#141418]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <CardContent className="p-5">
              <form onSubmit={handleRegisterSubmit} className="space-y-4">
                {formError && (
                  <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                    <div className="flex items-start gap-2">
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                      <div className="flex-1">
                        <p>{formError}</p>
                        {duplicateDoc && (
                          <button
                            type="button"
                            onClick={() => {
                              setShowRegister(false);
                              onOpenDocument(duplicateDoc.id);
                            }}
                            className="mt-1.5 inline-flex items-center gap-1 font-semibold text-[#1a6df5] underline"
                          >
                            Open Existing PR {duplicateDoc.prNumber}
                            <ExternalLink className="h-3 w-3" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                <div className="grid gap-3.5 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-medium text-[#525560]">
                      Official PR Number *
                    </label>
                    <input
                      type="text"
                      required
                      value={prNumber}
                      onChange={(e) => setPrNumber(e.target.value)}
                      placeholder="27-01-001"
                      className="mt-1 h-9 w-full rounded-xl border border-[#e6e8ee] px-3 font-mono text-xs"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#525560]">
                      ABC / Amount (PHP)
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={amount}
                      onChange={(e) => setAmount(e.target.value)}
                      placeholder="0.00"
                      className="mt-1 h-9 w-full rounded-xl border border-[#e6e8ee] px-3 text-xs tabular-nums"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#525560]">
                    End User / Requesting Office *
                  </label>
                  <input
                    type="text"
                    required
                    value={requestingOffice}
                    onChange={(e) => setRequestingOffice(e.target.value)}
                    placeholder="e.g. Municipal Engineering Office"
                    className="mt-1 h-9 w-full rounded-xl border border-[#e6e8ee] px-3 text-xs"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#525560]">
                    Project Title / Particulars *
                  </label>
                  <textarea
                    required
                    rows={3}
                    value={particulars}
                    onChange={(e) => setParticulars(e.target.value)}
                    placeholder="Describe the procurement item or purpose..."
                    className="mt-1 w-full rounded-xl border border-[#e6e8ee] px-3 py-2 text-xs"
                  />
                </div>

                <div className="grid gap-3 sm:grid-cols-3">
                  <div>
                    <label className="block text-xs font-medium text-[#525560]">
                      Initial Location
                    </label>
                    <input
                      type="text"
                      value={initialLocation}
                      onChange={(e) => setInitialLocation(e.target.value)}
                      className="mt-1 h-9 w-full rounded-xl border border-[#e6e8ee] px-3 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#525560]">
                      Initial Holder
                    </label>
                    <input
                      type="text"
                      value={initialHolder}
                      onChange={(e) => setInitialHolder(e.target.value)}
                      className="mt-1 h-9 w-full rounded-xl border border-[#e6e8ee] px-3 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#525560]">
                      Registered By
                    </label>
                    <input
                      type="text"
                      value={registeredBy}
                      onChange={(e) => setRegisteredBy(e.target.value)}
                      className="mt-1 h-9 w-full rounded-xl border border-[#e6e8ee] px-3 text-xs"
                    />
                  </div>
                </div>

                <div className="flex justify-end gap-2 border-t border-[#f1f2f6] pt-3.5">
                  <button
                    type="button"
                    onClick={() => setShowRegister(false)}
                    className="h-9 rounded-full border border-[#e6e8ee] bg-white px-4 text-xs font-medium text-[#525560] hover:bg-[#f7f8fa]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="h-9 rounded-full bg-[#141418] px-5 text-xs font-medium text-white hover:bg-[#24242c] disabled:opacity-50"
                  >
                    {submitting ? "Registering..." : "Register PR"}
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
