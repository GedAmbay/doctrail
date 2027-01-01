import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  CalendarRange,
  ChevronRight,
  Download,
  RefreshCw,
  X,
} from "lucide-react";
import {
  ComboBarSplineCard,
  OfficeMonthlyReportCard,
  SteppedDonutChartCard,
} from "@/components/reports/ReportCharts";
import { Card, CardHeader } from "@/components/ui/Card";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { getReportsSummary } from "@/services/admin";
import { exportDocumentsToCsv, formatDateTime } from "@/services/documents";
import type { ReportsSummary } from "@/types/admin";

interface ReportsPageProps {
  onOpenDocument: (documentId: string) => void;
}

type DatePreset = "all" | "today" | "7d" | "30d" | "year" | "custom";
type MovementFilter = "ALL" | "IN" | "OUT";

function toIsoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function formatDaysOut(updatedAt: string): { label: string; overdue: boolean } {
  const updated = new Date(updatedAt);
  if (Number.isNaN(updated.getTime())) {
    return { label: "—", overdue: false };
  }
  const diffDays = Math.floor(
    (Date.now() - updated.getTime()) / (1000 * 60 * 60 * 24)
  );
  if (diffDays <= 0) return { label: "Today", overdue: false };
  if (diffDays === 1) return { label: "1d out", overdue: false };
  return { label: `${diffDays}d out`, overdue: diffDays >= 3 };
}

export function ReportsPage({ onOpenDocument }: ReportsPageProps) {
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [activePreset, setActivePreset] = useState<DatePreset>("all");
  const [movementFilter, setMovementFilter] = useState<MovementFilter>("ALL");
  const [summary, setSummary] = useState<ReportsSummary | null>(null);
  const [loading, setLoading] = useState(false);

  const loadReports = useCallback(async () => {
    setLoading(true);
    try {
      const data = await getReportsSummary({
        dateFrom: dateFrom || undefined,
        dateTo: dateTo || undefined,
      });
      setSummary(data);
    } finally {
      setLoading(false);
    }
  }, [dateFrom, dateTo]);

  useEffect(() => {
    void loadReports();
  }, [loadReports]);

  const applyPreset = (preset: DatePreset) => {
    setActivePreset(preset);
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

  const filteredMovements = useMemo(() => {
    const list = summary?.movementsInRange ?? [];
    if (movementFilter === "ALL") return list;
    return list.filter(
      (m) => m.movementType.toUpperCase() === movementFilter
    );
  }, [summary, movementFilter]);

  const hasDateFilter = Boolean(dateFrom || dateTo);

  const presets: { id: DatePreset; label: string }[] = [
    { id: "all", label: "All Time" },
    { id: "today", label: "Today" },
    { id: "7d", label: "7D" },
    { id: "30d", label: "30D" },
    { id: "year", label: "This Year" },
  ];

  const actorColumnHeader =
    movementFilter === "OUT"
      ? "Released By"
      : movementFilter === "IN"
        ? "Received By"
        : "Released / Received By";

  return (
    <div className="space-y-5">
      {/* Filter & Actions Toolbar */}
      <Card className="p-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            {/* Quick Range Presets */}
            <div className="inline-flex items-center rounded-xl border border-[#eceef2] bg-[#f7f8fa] p-1 dark:border-[#272a36] dark:bg-[#1c1e26]">
              {presets.map((p) => {
                const active = activePreset === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => applyPreset(p.id)}
                    className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                      active
                        ? "bg-[#1a6df5] text-white shadow-[0_2px_8px_rgba(26,109,245,0.35)]"
                        : "text-[#757a88] hover:text-[#141418] dark:hover:text-white"
                    }`}
                  >
                    {p.label}
                  </button>
                );
              })}
            </div>

            {/* Custom Date Inputs */}
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1.5 rounded-xl border border-[#e6e8ee] bg-white px-2.5 py-1.5 text-xs dark:border-[#272a36] dark:bg-[#16171d]">
                <CalendarRange className="h-3.5 w-3.5 text-[#1a6df5]" />
                <span className="font-medium text-[#757a88]">From</span>
                <input
                  type="date"
                  aria-label="Movement Date From"
                  value={dateFrom}
                  onChange={(e) => {
                    setDateFrom(e.target.value);
                    setActivePreset("custom");
                  }}
                  className="bg-transparent text-xs font-medium text-[#141418] focus:shadow-none"
                />
              </div>
              <div className="flex items-center gap-1.5 rounded-xl border border-[#e6e8ee] bg-white px-2.5 py-1.5 text-xs dark:border-[#272a36] dark:bg-[#16171d]">
                <span className="font-medium text-[#757a88]">To</span>
                <input
                  type="date"
                  aria-label="Movement Date To"
                  value={dateTo}
                  onChange={(e) => {
                    setDateTo(e.target.value);
                    setActivePreset("custom");
                  }}
                  className="bg-transparent text-xs font-medium text-[#141418] focus:shadow-none"
                />
              </div>
              {hasDateFilter && (
                <button
                  type="button"
                  onClick={() => applyPreset("all")}
                  title="Clear date filter"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-[#eceef2] bg-white text-[#757a88] transition hover:bg-[#f7f8fa] hover:text-[#141418]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Right Actions */}
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => void loadReports()}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#141418] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-[#24242c] disabled:opacity-60"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`}
              />
              Refresh
            </button>
            <button
              type="button"
              disabled={!summary || summary.documentsOutside.length === 0}
              onClick={() =>
                summary &&
                exportDocumentsToCsv(
                  summary.documentsOutside,
                  "doctrail-documents-outside.csv"
                )
              }
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#e6e8ee] bg-white px-3.5 py-2 text-xs font-semibold text-[#525560] transition hover:bg-[#f7f8fa] hover:text-[#141418] disabled:cursor-not-allowed disabled:opacity-45"
            >
              <Download className="h-3.5 w-3.5" />
              Export Outside-Office CSV
            </button>
          </div>
        </div>
      </Card>

      {/* Focused Essential Analytics (Obsidian-Blue & Metallic-Silver) */}
      <div className="space-y-4">
        {/* Top Hero: PRs by Requesting Office & Month */}
        <OfficeMonthlyReportCard
          byOfficeMonth={summary?.byOfficeMonth ?? []}
          byOffice={summary?.byOffice ?? []}
        />

        {/* Bottom Row: Movement Activity (7/12) + Status/Location Donut (5/12) */}
        <div className="grid gap-4 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <ComboBarSplineCard movements={summary?.movementsInRange ?? []} />
          </div>
          <div className="lg:col-span-5">
            <SteppedDonutChartCard
              byStatus={summary?.byStatus ?? []}
              byLocation={summary?.byLocation ?? []}
            />
          </div>
        </div>
      </div>

      {/* Documents Currently Outside BAC Office */}
      <Card className="overflow-hidden">
        <CardHeader className="flex items-center justify-between bg-[#fafbfc]">
          <div className="flex items-center gap-2.5">
            <h3 className="text-[15px] font-semibold text-[#141418]">
              Documents Currently Outside BAC Office
            </h3>
            <span className="rounded-full bg-[#eff6ff] px-2.5 py-0.5 text-xs font-semibold text-[#1a6df5] tabular-nums dark:bg-blue-500/15 dark:text-blue-300">
              {summary?.documentsOutside.length ?? 0}
            </span>
          </div>
        </CardHeader>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[#eceef2] bg-[#fafbfc] text-[11px] font-semibold uppercase tracking-wider text-[#757a88]">
              <tr>
                <th className="px-5 py-3">PR No.</th>
                <th className="px-5 py-3">Requesting Office</th>
                <th className="px-5 py-3">Current Location</th>
                <th className="px-5 py-3">Remarks</th>
                <th className="px-5 py-3">Elapsed</th>
                <th className="px-5 py-3 text-right">Last Updated</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#f2f3f7]">
              {!summary || summary.documentsOutside.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-5 py-10 text-center text-sm text-[#8c909c]"
                  >
                    All tracked documents are currently inside the BAC office.
                  </td>
                </tr>
              ) : (
                summary.documentsOutside.map((doc) => {
                  const elapsed = formatDaysOut(doc.updatedAt);
                  const remarks = summary.outsideRemarks?.[doc.id]?.trim();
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
                        {doc.requestingOffice || "—"}
                      </td>
                      <td className="px-5 py-3 text-[#525560]">
                        {doc.currentLocationName}
                      </td>
                      <td
                        className="max-w-[260px] truncate px-5 py-3 text-[#525560]"
                        title={remarks || undefined}
                      >
                        {remarks || "—"}
                      </td>
                      <td className="px-5 py-3">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold tabular-nums ${
                            elapsed.overdue
                              ? "bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300"
                              : "bg-[#eff6ff] text-[#1a6df5] dark:bg-blue-500/15 dark:text-blue-300"
                          }`}
                        >
                          {elapsed.label}
                        </span>
                      </td>
                      <td className="px-5 py-3 text-right text-xs text-[#757a88] tabular-nums">
                        <span className="inline-flex items-center gap-1.5">
                          {formatDateTime(doc.updatedAt)}
                          <ChevronRight className="h-3.5 w-3.5 text-[#b4b7c2] transition-transform group-hover:translate-x-0.5 group-hover:text-[#1a6df5]" />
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

      {/* Movement Activity by Date Range */}
      <Card className="overflow-hidden">
        <CardHeader className="flex flex-wrap items-center justify-between gap-3 bg-[#fafbfc]">
          <div className="flex items-center gap-2.5">
            <h3 className="text-[15px] font-semibold text-[#141418]">
              Movement Activity in Range
            </h3>
            <span className="rounded-full bg-[#eff6ff] px-2.5 py-0.5 text-xs font-semibold text-[#1a6df5] tabular-nums dark:bg-blue-500/15 dark:text-blue-300">
              {filteredMovements.length}
            </span>
          </div>

          {/* Movement Type Filter Pills */}
          <div className="inline-flex items-center rounded-xl border border-[#eceef2] bg-white p-0.5 dark:border-[#272a36] dark:bg-[#16171d]">
            {(["ALL", "IN", "OUT"] as const).map((type) => {
              const active = movementFilter === type;
              return (
                <button
                  key={type}
                  type="button"
                  onClick={() => setMovementFilter(type)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                    active
                      ? "bg-[#1a6df5] text-white shadow-[0_2px_8px_rgba(26,109,245,0.3)]"
                      : "text-[#757a88] hover:text-[#141418] dark:hover:text-white"
                  }`}
                >
                  {type === "ALL" ? "All" : type}
                </button>
              );
            })}
          </div>
        </CardHeader>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[#eceef2] bg-[#fafbfc] text-[11px] font-semibold uppercase tracking-wider text-[#757a88]">
              <tr>
                <th className="px-5 py-3">Timestamp</th>
                <th className="px-5 py-3">PR No.</th>
                <th className="px-5 py-3">Type</th>
                <th className="px-5 py-3">Route</th>
                <th className="px-5 py-3 text-right">{actorColumnHeader}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#f2f3f7]">
              {filteredMovements.length === 0 ? (
                <tr>
                  <td
                    colSpan={5}
                    className="px-5 py-10 text-center text-sm text-[#8c909c]"
                  >
                    No movements match the current filters.
                  </td>
                </tr>
              ) : (
                filteredMovements.map((m) => {
                  const typeUpper = m.movementType.toUpperCase();
                  const isOut = typeUpper === "OUT";
                  const isIn = typeUpper === "IN";
                  const actorName = isOut
                    ? m.releasedBy?.trim() || "—"
                    : isIn
                      ? m.receivedBy?.trim() || "—"
                      : m.recordedBy?.trim() ||
                        m.receivedBy?.trim() ||
                        m.releasedBy?.trim() ||
                        "—";

                  return (
                    <tr
                      key={m.id}
                      onClick={() => onOpenDocument(m.documentId)}
                      className="group cursor-pointer transition-colors hover:bg-[#f7f9fc] dark:hover:bg-[#1f222d]"
                    >
                      <td className="whitespace-nowrap px-5 py-3 text-xs text-[#757a88] tabular-nums">
                        {formatDateTime(m.createdAt)}
                      </td>
                      <td className="px-5 py-3 font-mono font-semibold text-[#141418] tabular-nums">
                        {m.prNumber}
                      </td>
                      <td className="px-5 py-3">
                        <StatusBadge status={m.movementType} />
                      </td>
                      <td className="px-5 py-3 text-[#525560]">
                        <span className="inline-flex items-center gap-1.5">
                          <span>{m.origin}</span>
                          <ArrowRight className="h-3 w-3 shrink-0 text-[#9ca0ac]" />
                          <span className="font-medium text-[#141418]">
                            {m.destination}
                          </span>
                        </span>
                      </td>
                      <td className="px-5 py-3 text-right text-[#525560]">
                        <span className="inline-flex items-center justify-end gap-1.5">
                          {movementFilter === "ALL" && (isOut || isIn) && (
                            <span className="text-[11px] text-[#8c909c]">
                              {isOut ? "Released by" : "Received by"}
                            </span>
                          )}
                          <span className="font-medium text-[#141418]">
                            {actorName}
                          </span>
                          <ChevronRight className="h-3.5 w-3.5 text-[#b4b7c2] transition-transform group-hover:translate-x-0.5 group-hover:text-[#1a6df5]" />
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
    </div>
  );
}
