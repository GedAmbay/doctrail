import { useCallback, useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import {
  Archive,
  ArrowUpDown,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Download,
  Search,
  X,
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/Card";
import { StatusBadge } from "@/components/ui/StatusBadge";
import {
  exportDocumentsToCsv,
  formatCurrency,
  formatDateTime,
  listArchiveYears,
  listDocuments,
} from "@/services/documents";
import type { ArchiveYearSummary, DocumentRecord } from "@/types/documents";

interface ArchivesPageProps {
  onOpenDocument: (documentId: string) => void;
}

const MONTHS = [
  { value: 1, label: "January" },
  { value: 2, label: "February" },
  { value: 3, label: "March" },
  { value: 4, label: "April" },
  { value: 5, label: "May" },
  { value: 6, label: "June" },
  { value: 7, label: "July" },
  { value: 8, label: "August" },
  { value: 9, label: "September" },
  { value: 10, label: "October" },
  { value: 11, label: "November" },
  { value: 12, label: "December" },
];

const STATUS_OPTIONS = [
  { value: "", label: "All Statuses" },
  { value: "pending", label: "Pending" },
  { value: "in", label: "Received (IN)" },
  { value: "out", label: "Released (OUT)" },
  { value: "completed", label: "Completed" },
  { value: "archived", label: "Archived" },
];

type SortField = "prNumber" | "amount" | "updatedAt";

const PAGE_SIZE = 25;

export function ArchivesPage({ onOpenDocument }: ArchivesPageProps) {
  const [years, setYears] = useState<ArchiveYearSummary[]>([]);
  const [selectedYear, setSelectedYear] = useState<number | null>(null);
  const [selectedMonth, setSelectedMonth] = useState<string>("");
  const [statusFilter, setStatusFilter] = useState<string>("");
  const [search, setSearch] = useState("");
  const [sortBy, setSortBy] = useState<SortField>("prNumber");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");
  const [page, setPage] = useState(1);
  const [docs, setDocs] = useState<DocumentRecord[]>([]);
  const [totalDocs, setTotalDocs] = useState(0);
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [headerSlot, setHeaderSlot] = useState<HTMLElement | null>(null);

  useEffect(() => {
    setHeaderSlot(document.getElementById("dt-header-actions"));
  }, []);

  useEffect(() => {
    listArchiveYears()
      .then((res) => {
        setYears(res);
        if (res.length > 0) {
          setSelectedYear(res[0].controlYear);
        }
      })
      .catch(() => {
        // Handled in browser preview
      });
  }, []);

  const loadYearDocs = useCallback(async () => {
    if (selectedYear === null) {
      setDocs([]);
      setTotalDocs(0);
      return;
    }
    setLoading(true);
    try {
      const res = await listDocuments({
        controlYear: selectedYear,
        controlMonth: selectedMonth ? Number(selectedMonth) : undefined,
        status: statusFilter || undefined,
        search: search.trim() || undefined,
        sortBy,
        sortDir,
        page,
        pageSize: PAGE_SIZE,
      });
      setDocs(res.items);
      setTotalDocs(res.total);
    } finally {
      setLoading(false);
    }
  }, [
    selectedYear,
    selectedMonth,
    statusFilter,
    search,
    sortBy,
    sortDir,
    page,
  ]);

  useEffect(() => {
    void loadYearDocs();
  }, [loadYearDocs]);

  const handleSelectYear = (year: number) => {
    setSelectedYear(year);
    setPage(1);
  };

  const handleToggleSort = (field: SortField) => {
    if (sortBy === field) {
      setSortDir((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortBy(field);
      setSortDir(field === "prNumber" ? "asc" : "desc");
    }
    setPage(1);
  };

  const handleExportYear = async () => {
    if (selectedYear === null) return;
    setExporting(true);
    try {
      const res = await listDocuments({
        controlYear: selectedYear,
        controlMonth: selectedMonth ? Number(selectedMonth) : undefined,
        status: statusFilter || undefined,
        search: search.trim() || undefined,
        sortBy,
        sortDir,
        page: 1,
        pageSize: 5000,
      });
      exportDocumentsToCsv(
        res.items,
        `doctrail-archive-${selectedYear}${selectedMonth ? `-m${selectedMonth.padStart(2, "0")}` : ""}.csv`
      );
    } finally {
      setExporting(false);
    }
  };

  const hasActiveFilters = Boolean(
    search.trim() || selectedMonth || statusFilter
  );

  const clearFilters = () => {
    setSearch("");
    setSelectedMonth("");
    setStatusFilter("");
    setPage(1);
  };

  const pageTotalAmount = useMemo(
    () => docs.reduce((sum, d) => sum + (d.amount ?? 0), 0),
    [docs]
  );

  const totalPages = Math.max(1, Math.ceil(totalDocs / PAGE_SIZE));
  const startIndex = totalDocs === 0 ? 0 : (page - 1) * PAGE_SIZE + 1;
  const endIndex = Math.min(totalDocs, page * PAGE_SIZE);

  const headerActions = selectedYear !== null && (
    <button
      type="button"
      disabled={totalDocs === 0 || exporting}
      onClick={() => void handleExportYear()}
      className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#141418] px-4 text-xs font-semibold text-white transition hover:bg-[#24242c] disabled:cursor-not-allowed disabled:opacity-45 dark:bg-white dark:text-[#141418] dark:hover:bg-slate-200"
    >
      <Download className="h-3.5 w-3.5" />
      {exporting ? "Exporting..." : `Export ${selectedYear} CSV`}
    </button>
  );

  if (years.length === 0) {
    return (
      <Card>
        <CardContent className="py-16 text-center">
          <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-2xl bg-[#f5f6f8] text-[#757a88] dark:bg-[#1c1e26]">
            <Archive className="h-5 w-5" />
          </div>
          <p className="text-sm font-semibold text-[#141418] dark:text-white">
            No Control Years Yet
          </p>
          <p className="mx-auto mt-1 max-w-sm text-xs text-[#757a88]">
            Records synced from annual PR Control spreadsheets appear here
            grouped by control year.
          </p>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      {headerSlot && headerActions ? createPortal(headerActions, headerSlot) : null}

      {/* Control Year Selector Cards */}
      <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
        {years.map((y) => {
          const active = selectedYear === y.controlYear;
          return (
            <button
              key={y.controlYear}
              type="button"
              onClick={() => handleSelectYear(y.controlYear)}
              className={`group cursor-pointer text-left transition duration-200 ${
                active
                  ? "dt-analytics-card px-5 py-4"
                  : "rounded-2xl border border-[#e6e8ee] bg-white px-5 py-4 hover:border-[#cfd4df] hover:bg-[#fafbfc] dark:border-[#262934] dark:bg-[#16171d] dark:hover:border-[#343846]"
              }`}
            >
              <div className="flex items-baseline justify-between gap-2">
                <span
                  className={`text-xl font-bold tracking-tight tabular-nums ${
                    active
                      ? "text-white"
                      : "text-[#141418] dark:text-white"
                  }`}
                >
                  {y.controlYear}
                </span>
                <span
                  className={`text-xs font-semibold tabular-nums ${
                    active ? "text-blue-300" : "text-[#757a88]"
                  }`}
                >
                  {y.totalDocuments} {y.totalDocuments === 1 ? "PR" : "PRs"}
                </span>
              </div>

              <div className="mt-3 flex items-center gap-3.5 text-xs tabular-nums">
                <span
                  className={
                    active ? "text-emerald-400" : "text-emerald-600 dark:text-emerald-400"
                  }
                >
                  <span className="font-semibold">{y.receivedIn}</span>{" "}
                  <span className={active ? "text-[#8ea4c8]" : "text-[#757a88]"}>
                    Received
                  </span>
                </span>
                <span
                  className={
                    active ? "text-amber-400" : "text-amber-600 dark:text-amber-400"
                  }
                >
                  <span className="font-semibold">{y.currentlyOut}</span>{" "}
                  <span className={active ? "text-[#8ea4c8]" : "text-[#757a88]"}>
                    Released
                  </span>
                </span>
                <span
                  className={
                    active ? "text-blue-400" : "text-[#525560] dark:text-[#a8adba]"
                  }
                >
                  <span className="font-semibold">{y.pending}</span>{" "}
                  <span className={active ? "text-[#8ea4c8]" : "text-[#757a88]"}>
                    Pending
                  </span>
                </span>
              </div>
            </button>
          );
        })}
      </div>

      {/* Filter & Summary Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-[260px]">
          {/* Search Input */}
          <div className="relative min-w-[240px] flex-1 max-w-sm">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#8c909c]" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search PR no., office, or project title..."
              className="h-9 w-full rounded-xl border border-[#e6e8ee] bg-white pr-8 pl-8.5 text-xs font-medium text-[#141418] placeholder:text-[#8c909c] dark:border-[#272a36] dark:bg-[#16171d] dark:text-white"
            />
            {search && (
              <button
                type="button"
                onClick={() => {
                  setSearch("");
                  setPage(1);
                }}
                aria-label="Clear search"
                className="absolute top-1/2 right-2.5 -translate-y-1/2 text-[#8c909c] hover:text-[#141418] dark:hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {/* Month Filter */}
          <div className="relative flex items-center">
            <select
              aria-label="Filter by month"
              value={selectedMonth}
              onChange={(e) => {
                setSelectedMonth(e.target.value);
                setPage(1);
              }}
              className="h-9 appearance-none rounded-xl border border-[#e6e8ee] bg-white py-1.5 pr-8 pl-3 text-xs font-semibold text-[#141418] transition hover:border-[#cfd4df] focus:border-[#1a6df5] focus:outline-none dark:border-[#272a36] dark:bg-[#16171d] dark:text-white"
            >
              <option value="">All Months</option>
              {MONTHS.map((m) => (
                <option key={m.value} value={m.value}>
                  {m.label}
                </option>
              ))}
            </select>
            <ChevronDown className="pointer-events-none absolute right-2.5 h-3.5 w-3.5 text-[#757a88]" />
          </div>

          {/* Status Filter */}
          <div className="relative flex items-center">
            <select
              aria-label="Filter by status"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
              className="h-9 appearance-none rounded-xl border border-[#e6e8ee] bg-white py-1.5 pr-8 pl-3 text-xs font-semibold text-[#141418] transition hover:border-[#cfd4df] focus:border-[#1a6df5] focus:outline-none dark:border-[#272a36] dark:bg-[#16171d] dark:text-white"
            >
              {STATUS_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
            <ChevronDown className="pointer-events-none absolute right-2.5 h-3.5 w-3.5 text-[#757a88]" />
          </div>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={clearFilters}
              className="inline-flex h-9 items-center gap-1 rounded-xl border border-[#e6e8ee] bg-white px-3 text-xs font-medium text-[#757a88] transition hover:bg-[#f7f8fa] hover:text-[#141418] dark:border-[#272a36] dark:bg-[#16171d] dark:hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
              Reset
            </button>
          )}
        </div>

        {/* Live Filtered Count & ABC Total */}
        <div className="flex items-center gap-3 text-xs text-[#757a88] tabular-nums">
          <span>
            <span className="font-semibold text-[#141418] dark:text-white">
              {totalDocs}
            </span>{" "}
            {totalDocs === 1 ? "record" : "records"}
          </span>
          {pageTotalAmount > 0 && (
            <>
              <span className="h-3 w-px bg-[#e6e8ee] dark:bg-[#272a36]" />
              <span>
                Page ABC:{" "}
                <span className="font-semibold text-[#141418] dark:text-white">
                  {formatCurrency(pageTotalAmount)}
                </span>
              </span>
            </>
          )}
        </div>
      </div>

      {/* Year Records Table */}
      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[#eceef2] bg-[#fafbfc] text-[11px] font-semibold uppercase tracking-wider text-[#757a88]">
              <tr>
                <th className="px-5 py-3">
                  <button
                    type="button"
                    onClick={() => handleToggleSort("prNumber")}
                    className="inline-flex items-center gap-1 uppercase tracking-wider transition hover:text-[#141418] dark:hover:text-white"
                  >
                    PR No.
                    <ArrowUpDown
                      className={`h-3 w-3 ${
                        sortBy === "prNumber" ? "text-[#1a6df5]" : "opacity-45"
                      }`}
                    />
                  </button>
                </th>
                <th className="px-5 py-3">End User / Office</th>
                <th className="px-5 py-3">Project Title</th>
                <th className="px-5 py-3 text-right">
                  <button
                    type="button"
                    onClick={() => handleToggleSort("amount")}
                    className="inline-flex items-center gap-1 uppercase tracking-wider transition hover:text-[#141418] dark:hover:text-white"
                  >
                    ABC / Amount
                    <ArrowUpDown
                      className={`h-3 w-3 ${
                        sortBy === "amount" ? "text-[#1a6df5]" : "opacity-45"
                      }`}
                    />
                  </button>
                </th>
                <th className="px-5 py-3">Location</th>
                <th className="px-5 py-3">Status</th>
                <th className="px-5 py-3 text-right">
                  <button
                    type="button"
                    onClick={() => handleToggleSort("updatedAt")}
                    className="inline-flex items-center gap-1 uppercase tracking-wider transition hover:text-[#141418] dark:hover:text-white"
                  >
                    Updated
                    <ArrowUpDown
                      className={`h-3 w-3 ${
                        sortBy === "updatedAt" ? "text-[#1a6df5]" : "opacity-45"
                      }`}
                    />
                  </button>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#f2f3f7]">
              {loading ? (
                <tr>
                  <td
                    colSpan={7}
                    className="px-5 py-12 text-center text-sm text-[#8c909c]"
                  >
                    Loading {selectedYear} records...
                  </td>
                </tr>
              ) : docs.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="px-5 py-12 text-center text-sm text-[#8c909c]"
                  >
                    {hasActiveFilters
                      ? `No records match your filters for ${selectedYear}.`
                      : `No records archived for ${selectedYear}.`}
                  </td>
                </tr>
              ) : (
                docs.map((doc) => (
                  <tr
                    key={doc.id}
                    onClick={() => onOpenDocument(doc.id)}
                    className="group cursor-pointer transition-colors hover:bg-[#f7f9fc] dark:hover:bg-[#1f222d]"
                  >
                    <td className="whitespace-nowrap px-5 py-3 font-mono font-semibold text-[#141418] tabular-nums">
                      {doc.prNumber}
                    </td>
                    <td className="px-5 py-3 font-medium text-[#141418]">
                      {doc.requestingOffice || "—"}
                    </td>
                    <td
                      className="max-w-md truncate px-5 py-3 text-[#525560]"
                      title={doc.particulars || undefined}
                    >
                      {doc.particulars || "—"}
                    </td>
                    <td className="whitespace-nowrap px-5 py-3 text-right font-medium text-[#141418] tabular-nums">
                      {formatCurrency(doc.amount)}
                    </td>
                    <td className="px-5 py-3 text-[#525560]">
                      {doc.currentLocationName || "—"}
                    </td>
                    <td className="whitespace-nowrap px-5 py-3">
                      <StatusBadge status={doc.status} />
                    </td>
                    <td className="whitespace-nowrap px-5 py-3 text-right text-xs text-[#757a88] tabular-nums">
                      <span className="inline-flex items-center justify-end gap-1.5">
                        {formatDateTime(doc.updatedAt)}
                        <ChevronRight className="h-3.5 w-3.5 text-[#b4b7c2] transition-transform group-hover:translate-x-0.5 group-hover:text-[#141418]" />
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Footer */}
        {totalDocs > PAGE_SIZE && (
          <div className="flex items-center justify-between border-t border-[#eceef2] bg-[#fafbfc] px-5 py-3 text-xs text-[#757a88] dark:border-[#262934] dark:bg-[#16171d]">
            <span className="tabular-nums">
              Showing{" "}
              <span className="font-semibold text-[#141418] dark:text-white">
                {startIndex}–{endIndex}
              </span>{" "}
              of{" "}
              <span className="font-semibold text-[#141418] dark:text-white">
                {totalDocs}
              </span>
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#e6e8ee] bg-white px-2.5 font-medium text-[#525560] transition hover:bg-[#f7f8fa] disabled:cursor-not-allowed disabled:opacity-40 dark:border-[#272a36] dark:bg-[#1c1e26] dark:text-slate-200"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                Prev
              </button>
              <span className="px-2 font-medium tabular-nums">
                {page} / {totalPages}
              </span>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#e6e8ee] bg-white px-2.5 font-medium text-[#525560] transition hover:bg-[#f7f8fa] disabled:cursor-not-allowed disabled:opacity-40 dark:border-[#272a36] dark:bg-[#1c1e26] dark:text-slate-200"
              >
                Next
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}
      </Card>
    </div>
  );
}
