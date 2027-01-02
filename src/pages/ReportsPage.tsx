import { useCallback, useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronDown, ChevronRight, Download, X } from "lucide-react";
import {
  PrsByMonthCard,
  PrsByOfficeCard,
  SteppedDonutChartCard,
} from "@/components/reports/ReportCharts";
import { Card, CardHeader } from "@/components/ui/Card";
import { getReportsSummary } from "@/services/admin";
import { exportDocumentsToCsv } from "@/services/documents";
import type { ReportsSummary } from "@/types/admin";

interface ReportsPageProps {
  onOpenDocument: (documentId: string) => void;
}

type DatePreset = "all" | "today" | "7d" | "30d" | "year" | "custom";

function toIsoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function getDaysOut(updatedAt: string): number {
  const updated = new Date(updatedAt);
  if (Number.isNaN(updated.getTime())) return 0;
  return Math.max(
    0,
    Math.floor((Date.now() - updated.getTime()) / (1000 * 60 * 60 * 24))
  );
}

function formatReleasedRelative(days: number): string {
  if (days <= 0) return "Today";
  if (days === 1) return "1 day ago";
  return `${days} days ago`;
}

function formatDaysPill(days: number): { label: string; className: string } {
  const label = days === 1 ? "1 day" : `${days} days`;
  if (days >= 7) {
    return {
      label,
      className:
        "rounded-full bg-red-50 px-2.5 py-0.5 text-red-700 dark:bg-red-500/15 dark:text-red-300",
    };
  }
  if (days >= 3) {
    return {
      label,
      className:
        "rounded-full bg-amber-50 px-2.5 py-0.5 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300",
    };
  }
  return {
    label,
    className: "text-[#525560] dark:text-[#a8adba]",
  };
}

export function ReportsPage({ onOpenDocument }: ReportsPageProps) {
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [activePreset, setActivePreset] = useState<DatePreset>("all");
  const [selectedMonth, setSelectedMonth] = useState<string>("ALL");
  const [selectedOffice, setSelectedOffice] = useState<string | null>(null);
  const [summary, setSummary] = useState<ReportsSummary | null>(null);
  const [headerSlot, setHeaderSlot] = useState<HTMLElement | null>(null);

  useEffect(() => {
    setHeaderSlot(document.getElementById("dt-header-actions"));
  }, []);

  const loadReports = useCallback(async () => {
    const data = await getReportsSummary({
      dateFrom: dateFrom || undefined,
      dateTo: dateTo || undefined,
    });
    setSummary(data);
  }, [dateFrom, dateTo]);

  useEffect(() => {
    setSelectedMonth("ALL");
    setSelectedOffice(null);
    void loadReports();
  }, [loadReports]);

  const applyPreset = (preset: DatePreset) => {
    setActivePreset(preset);
    if (preset === "custom") return;

    const now = new Date();
    if (preset === "all") {
      setDateFrom("");
      setDateTo("");
      return;
    }
    const todayStr = toIsoDate(now);
    if (preset === "today") {
      setDateFrom(todayStr);
      setDateTo(todayStr);
    } else if (preset === "7d") {
      const start = new Date(now);
      start.setDate(start.getDate() - 6);
      setDateFrom(toIsoDate(start));
      setDateTo(todayStr);
    } else if (preset === "30d") {
      const start = new Date(now);
      start.setDate(start.getDate() - 29);
      setDateFrom(toIsoDate(start));
      setDateTo(todayStr);
    } else if (preset === "year") {
      setDateFrom(`${now.getFullYear()}-01-01`);
      setDateTo(todayStr);
    }
  };

  const outsideSorted = useMemo(() => {
    const list = summary?.documentsOutside ?? [];
    return [...list].sort(
      (a, b) =>
        new Date(a.updatedAt).getTime() - new Date(b.updatedAt).getTime()
    );
  }, [summary]);

  const turnaroundRows = summary?.turnaroundByOffice ?? [];

  const presets: { id: DatePreset; label: string }[] = [
    { id: "all", label: "Date: All time" },
    { id: "today", label: "Date: Today" },
    { id: "7d", label: "Date: Last 7 days" },
    { id: "30d", label: "Date: Last 30 days" },
    { id: "year", label: "Date: This year" },
    { id: "custom", label: "Date: Custom range" },
  ];

  const headerActions = (
    <>
      {activePreset === "custom" && (
        <div className="flex items-center gap-2">
          <div className="flex h-9 items-center gap-2 rounded-xl border border-[#e6e8ee] bg-white px-3 text-xs dark:border-[#272a36] dark:bg-[#16171d]">
            <span className="font-medium text-[#757a88]">From</span>
            <input
              type="date"
              aria-label="Date From"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="bg-transparent text-xs font-medium text-[#141418] focus:shadow-none dark:text-white"
            />
            <span className="h-3.5 w-px bg-[#e6e8ee] dark:bg-[#272a36]" />
            <span className="font-medium text-[#757a88]">To</span>
            <input
              type="date"
              aria-label="Date To"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="bg-transparent text-xs font-medium text-[#141418] focus:shadow-none dark:text-white"
            />
          </div>
          {(dateFrom || dateTo) && (
            <button
              type="button"
              onClick={() => applyPreset("all")}
              title="Clear date filter"
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[#e6e8ee] bg-white text-[#757a88] transition hover:bg-[#f7f8fa] hover:text-[#141418] dark:border-[#272a36] dark:bg-[#16171d] dark:hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      )}

      {/* Date Dropdown */}
      <div className="relative flex items-center">
        <select
          aria-label="Date range"
          value={activePreset}
          onChange={(e) => applyPreset(e.target.value as DatePreset)}
          className="h-9 appearance-none rounded-xl border border-[#e6e8ee] bg-white py-1.5 pr-8 pl-3.5 text-xs font-semibold text-[#141418] shadow-2xs transition hover:border-[#cfd4df] focus:border-[#1a6df5] focus:outline-none dark:border-[#272a36] dark:bg-[#16171d] dark:text-white"
        >
          {presets.map((p) => (
            <option key={p.id} value={p.id}>
              {p.label}
            </option>
          ))}
        </select>
        <ChevronDown className="pointer-events-none absolute right-2.5 h-3.5 w-3.5 text-[#757a88]" />
      </div>

      {/* Export CSV */}
      <button
        type="button"
        disabled={outsideSorted.length === 0}
        onClick={() =>
          exportDocumentsToCsv(
            outsideSorted,
            "doctrail-documents-outside.csv"
          )
        }
        className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#141418] px-4 text-xs font-semibold text-white transition hover:bg-[#24242c] disabled:cursor-not-allowed disabled:opacity-45 dark:bg-white dark:text-[#141418] dark:hover:bg-slate-200"
      >
        <Download className="h-3.5 w-3.5" />
        Export CSV
      </button>
    </>
  );

  return (
    <div className="space-y-4">
      {headerSlot ? (
        createPortal(headerActions, headerSlot)
      ) : (
        <div className="flex flex-wrap items-center justify-end gap-2.5">
          {headerActions}
        </div>
      )}

      {/* Analytics Charts: PRs by Office (left full-height) + PRs by Month & Documents by Status (right stacked) */}
      <div className="grid gap-4 lg:grid-cols-12">
        <div className="lg:col-span-6">
          <PrsByOfficeCard
            byOfficeMonth={summary?.byOfficeMonth ?? []}
            byOffice={summary?.byOffice ?? []}
            selectedMonth={selectedMonth}
            selectedOffice={selectedOffice}
            onSelectOffice={setSelectedOffice}
            onClearMonth={() => setSelectedMonth("ALL")}
          />
        </div>

        <div className="flex flex-col gap-4 lg:col-span-6">
          <PrsByMonthCard
            byOfficeMonth={summary?.byOfficeMonth ?? []}
            selectedMonth={selectedMonth}
            selectedOffice={selectedOffice}
            onSelectMonth={setSelectedMonth}
          />
          <SteppedDonutChartCard byStatus={summary?.byStatus ?? []} />
        </div>
      </div>

      {/* Documents Currently Outside BAC Office (oldest needs follow-up) */}
      <Card className="overflow-hidden">
        <CardHeader className="flex items-center justify-between bg-[#fafbfc]">
          <h3 className="text-[15px] font-semibold text-[#141418]">
            Documents Currently Outside BAC Office
          </h3>
          <span className="text-xs text-[#757a88]">
            Oldest needs follow-up
          </span>
        </CardHeader>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[#eceef2] bg-[#fafbfc] text-[11px] font-semibold uppercase tracking-wider text-[#757a88]">
              <tr>
                <th className="px-5 py-3">PR No.</th>
                <th className="px-5 py-3">Held By</th>
                <th className="px-5 py-3">Released</th>
                <th className="px-5 py-3 text-right">Days Out</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#f2f3f7]">
              {outsideSorted.length === 0 ? (
                <tr>
                  <td
                    colSpan={4}
                    className="px-5 py-10 text-center text-sm text-[#8c909c]"
                  >
                    All tracked documents are currently inside the BAC office.
                  </td>
                </tr>
              ) : (
                outsideSorted.map((doc) => {
                  const days = getDaysOut(doc.updatedAt);
                  const pill = formatDaysPill(days);
                  return (
                    <tr
                      key={doc.id}
                      onClick={() => onOpenDocument(doc.id)}
                      className="group cursor-pointer transition-colors hover:bg-[#f7f9fc] dark:hover:bg-[#1f222d]"
                    >
                      <td className="px-5 py-3 font-mono font-semibold text-[#141418] tabular-nums">
                        {doc.prNumber}
                      </td>
                      <td className="px-5 py-3 font-medium text-[#141418]">
                        {doc.currentLocationName || "—"}
                      </td>
                      <td className="px-5 py-3 text-[#525560]">
                        {formatReleasedRelative(days)}
                      </td>
                      <td className="px-5 py-3 text-right">
                        <span className="inline-flex items-center justify-end gap-2">
                          <span
                            className={`inline-flex text-xs font-semibold tabular-nums ${pill.className}`}
                          >
                            {pill.label}
                          </span>
                          <ChevronRight className="h-3.5 w-3.5 text-[#b4b7c2] transition-transform group-hover:translate-x-0.5 group-hover:text-[#141418]" />
                        </span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Turnaround by Office */}
      <Card className="overflow-hidden">
        <CardHeader className="flex items-center justify-between bg-[#fafbfc]">
          <h3 className="text-[15px] font-semibold text-[#141418]">
            Turnaround by Office
          </h3>
          <span className="text-xs text-[#757a88] tabular-nums">
            {turnaroundRows.length}{" "}
            {turnaroundRows.length === 1 ? "office" : "offices"}
          </span>
        </CardHeader>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[#eceef2] bg-[#fafbfc] text-[11px] font-semibold uppercase tracking-wider text-[#757a88]">
              <tr>
                <th className="px-5 py-3">Office / Supplier</th>
                <th className="px-5 py-3">Holding Now</th>
                <th className="px-5 py-3">Avg. Days to Return</th>
                <th className="px-5 py-3 text-right">Completed Trips</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#f2f3f7]">
              {turnaroundRows.length === 0 ? (
                <tr>
                  <td
                    colSpan={4}
                    className="px-5 py-10 text-center text-sm text-[#8c909c]"
                  >
                    No turnaround data recorded yet.
                  </td>
                </tr>
              ) : (
                turnaroundRows.map((row) => (
                  <tr
                    key={row.office}
                    className="transition-colors hover:bg-[#f7f9fc] dark:hover:bg-[#1f222d]"
                  >
                    <td className="px-5 py-3 font-medium text-[#141418]">
                      {row.office}
                    </td>
                    <td className="px-5 py-3 text-[#525560] tabular-nums">
                      {row.holdingNow}
                    </td>
                    <td className="px-5 py-3 text-[#525560] tabular-nums">
                      {row.avgDaysToReturn !== null
                        ? row.avgDaysToReturn.toFixed(1)
                        : "—"}
                    </td>
                    <td className="px-5 py-3 text-right text-[#525560] tabular-nums">
                      {row.completedTrips}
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
