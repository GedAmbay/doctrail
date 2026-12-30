import { useCallback, useEffect, useState } from "react";
import {
  ArrowUpDown,
  Download,
  FilePlus2,
  Search,
  X,
  AlertTriangle,
  ExternalLink,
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
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, [search, controlYear, controlMonth, status, sortBy, sortDir, page]);

  useEffect(() => {
    void loadDocuments();
  }, [loadDocuments]);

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
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-1 flex-wrap items-center gap-2">
          <div className="relative min-w-[260px] flex-1 max-w-md">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search PR no., office, particulars, holder, or location..."
              className="w-full rounded-md border border-slate-300 bg-white py-2 pr-3 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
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
            className="w-24 rounded-md border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
          />

          <select
            value={controlMonth}
            onChange={(e) => {
              setControlMonth(e.target.value);
              setPage(1);
            }}
            className="rounded-md border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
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
            className="rounded-md border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
          >
            <option value="">All Statuses</option>
            <option value="pending">Pending</option>
            <option value="in">IN / Received</option>
            <option value="out">OUT / Released</option>
            <option value="completed">Completed</option>
            <option value="attention">Attention</option>
          </select>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={data.items.length === 0}
            onClick={() => exportDocumentsToCsv(data.items)}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 shadow-xs transition hover:bg-slate-50 disabled:opacity-50"
          >
            <Download className="h-4 w-4" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={() => {
              resetForm();
              setShowRegister(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-md bg-[#1d4ed8] px-3.5 py-2 text-sm font-medium text-white shadow-xs transition hover:bg-[#1e40af]"
          >
            <FilePlus2 className="h-4 w-4" />
            Register PR
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* Registry Table */}
      <Card>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-600">
              <tr>
                <th className="px-4 py-3">
                  <button
                    type="button"
                    onClick={() => handleSort("prNumber")}
                    className="inline-flex items-center gap-1 hover:text-slate-900"
                  >
                    PR No.
                    <ArrowUpDown className="h-3.5 w-3.5" />
                  </button>
                </th>
                <th className="px-4 py-3">
                  <button
                    type="button"
                    onClick={() => handleSort("requestingOffice")}
                    className="inline-flex items-center gap-1 hover:text-slate-900"
                  >
                    Requesting Office
                    <ArrowUpDown className="h-3.5 w-3.5" />
                  </button>
                </th>
                <th className="px-4 py-3">Particulars / Purpose</th>
                <th className="px-4 py-3 text-right">
                  <button
                    type="button"
                    onClick={() => handleSort("amount")}
                    className="inline-flex items-center gap-1 hover:text-slate-900"
                  >
                    Amount
                    <ArrowUpDown className="h-3.5 w-3.5" />
                  </button>
                </th>
                <th className="px-4 py-3">Current Location</th>
                <th className="px-4 py-3">Current Holder</th>
                <th className="px-4 py-3">
                  <button
                    type="button"
                    onClick={() => handleSort("status")}
                    className="inline-flex items-center gap-1 hover:text-slate-900"
                  >
                    Status
                    <ArrowUpDown className="h-3.5 w-3.5" />
                  </button>
                </th>
                <th className="px-4 py-3">
                  <button
                    type="button"
                    onClick={() => handleSort("updatedAt")}
                    className="inline-flex items-center gap-1 hover:text-slate-900"
                  >
                    Last Updated
                    <ArrowUpDown className="h-3.5 w-3.5" />
                  </button>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td
                    colSpan={8}
                    className="px-4 py-10 text-center text-sm text-slate-500"
                  >
                    Loading documents...
                  </td>
                </tr>
              ) : data.items.length === 0 ? (
                <tr>
                  <td
                    colSpan={8}
                    className="px-4 py-12 text-center text-sm text-slate-500"
                  >
                    No documents found. Click <strong>Register PR</strong> to
                    register an official Purchase Request (e.g.{" "}
                    <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs">
                      26-01-001
                    </code>
                    ) or sync from Google Sheets in Step 5.
                  </td>
                </tr>
              ) : (
                data.items.map((doc) => (
                  <tr
                    key={doc.id}
                    onClick={() => onOpenDocument(doc.id)}
                    className="cursor-pointer transition-colors hover:bg-blue-50/50"
                  >
                    <td className="px-4 py-3 font-mono font-semibold text-[#0f2942]">
                      {doc.prNumber}
                    </td>
                    <td className="px-4 py-3 text-slate-800">
                      {doc.requestingOffice}
                    </td>
                    <td className="max-w-xs truncate px-4 py-3 text-slate-600">
                      {doc.particulars}
                    </td>
                    <td className="px-4 py-3 text-right font-medium text-slate-800">
                      {formatCurrency(doc.amount)}
                    </td>
                    <td className="px-4 py-3 text-slate-700">
                      {doc.currentLocationName}
                    </td>
                    <td className="px-4 py-3 text-slate-700">
                      {doc.currentHolderName}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={doc.status} />
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500 whitespace-nowrap">
                      {formatDateTime(doc.updatedAt)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="flex items-center justify-between border-t border-slate-100 px-4 py-3 text-xs text-slate-600">
          <span>
            Showing <strong>{data.items.length}</strong> of{" "}
            <strong>{data.total}</strong> documents
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="rounded border border-slate-300 bg-white px-2.5 py-1 font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
            >
              Previous
            </button>
            <span>
              Page {page} of {totalPages}
            </span>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="rounded border border-slate-300 bg-white px-2.5 py-1 font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      </Card>

      {/* Register PR Modal */}
      {showRegister && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <Card className="w-full max-w-lg shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  Register Controlled Purchase Request
                </h3>
                <p className="text-xs text-slate-500">
                  Enter the official PR number from the PR Control spreadsheet
                  (format: YY-MM-001).
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowRegister(false)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <CardContent className="p-5">
              <form onSubmit={handleRegisterSubmit} className="space-y-4">
                {formError && (
                  <div className="rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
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
                            className="mt-2 inline-flex items-center gap-1 font-semibold text-blue-700 underline hover:text-blue-900"
                          >
                            Open Existing PR {duplicateDoc.prNumber}
                            <ExternalLink className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-medium text-slate-700">
                      Official PR Number *
                    </label>
                    <input
                      type="text"
                      required
                      value={prNumber}
                      onChange={(e) => setPrNumber(e.target.value)}
                      placeholder="e.g. 26-01-001"
                      className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-sm focus:border-blue-600 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700">
                      Amount (PHP, optional)
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={amount}
                      onChange={(e) => setAmount(e.target.value)}
                      placeholder="0.00"
                      className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Requesting Office *
                  </label>
                  <input
                    type="text"
                    required
                    value={requestingOffice}
                    onChange={(e) => setRequestingOffice(e.target.value)}
                    placeholder="e.g. Municipal Engineering Office"
                    className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Particulars / Purpose *
                  </label>
                  <textarea
                    required
                    rows={3}
                    value={particulars}
                    onChange={(e) => setParticulars(e.target.value)}
                    placeholder="Describe the procurement item or purpose..."
                    className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  />
                </div>

                <div className="grid gap-4 sm:grid-cols-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700">
                      Initial Location
                    </label>
                    <input
                      type="text"
                      value={initialLocation}
                      onChange={(e) => setInitialLocation(e.target.value)}
                      className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700">
                      Initial Holder
                    </label>
                    <input
                      type="text"
                      value={initialHolder}
                      onChange={(e) => setInitialHolder(e.target.value)}
                      className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700">
                      Registered By
                    </label>
                    <input
                      type="text"
                      value={registeredBy}
                      onChange={(e) => setRegisteredBy(e.target.value)}
                      className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                    />
                  </div>
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowRegister(false)}
                    className="rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="rounded-md bg-[#1d4ed8] px-4 py-2 text-sm font-medium text-white hover:bg-[#1e40af] disabled:opacity-50"
                  >
                    {submitting ? "Registering..." : "Register Document"}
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
