import { useMemo, useState } from "react";
import { ChevronDown } from "lucide-react";
import type { CountBucket, OfficeMonthBucket } from "@/types/admin";

// ============================================================================
// Shared Palette & SVG Geometry Helpers (Obsidian + Royal Blue + Silver)
// ============================================================================

const MONTH_SHORT = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

const DONUT_PALETTE = [
  { id: "dtSegRoyal", from: "#3b82f6", to: "#1a56db", dot: "#3b82f6" },
  { id: "dtSegSilver", from: "#f8fafc", to: "#94a3b8", dot: "#e2e8f0" },
  { id: "dtSegSky", from: "#7dd3fc", to: "#0284c7", dot: "#38bdf8" },
  { id: "dtSegSteel", from: "#cbd5e1", to: "#475569", dot: "#94a3b8" },
  { id: "dtSegIndigo", from: "#60a5fa", to: "#1e3a8a", dot: "#60a5fa" },
];

const STATUS_LABELS: Record<string, string> = {
  PENDING: "Pending",
  IN: "Received (IN)",
  OUT: "Released (OUT)",
  COMPLETED: "Completed",
  ARCHIVED: "Archived",
  ATTENTION: "Attention",
};

function formatStatusLabel(raw: string): string {
  return STATUS_LABELS[raw.trim().toUpperCase()] ?? raw;
}

function formatMonthKey(year: number, month: number): string {
  return `${year}-${String(month).padStart(2, "0")}`;
}

function formatMonthName(month: number): string {
  return MONTH_SHORT[Math.max(0, Math.min(11, month - 1))] ?? `M${month}`;
}

function formatMonthLabel(year: number, month: number): string {
  return `${formatMonthName(month)} ${year}`;
}

function formatPct(value: number, total: number): string {
  if (total <= 0) return "0%";
  const pct = (value / total) * 100;
  return pct >= 10 || pct === 0 ? `${Math.round(pct)}%` : `${pct.toFixed(1)}%`;
}

function buildNiceTicks(maxVal: number): { max: number; ticks: number[] } {
  const safeMax = Math.max(2, maxVal);
  const step = safeMax <= 4 ? 1 : Math.ceil(safeMax / 4);
  const top = step * Math.ceil(safeMax / step);
  const ticks: number[] = [];
  for (let v = 0; v <= top; v += step) {
    ticks.push(v);
  }
  return { max: top, ticks };
}

/** Smooth Catmull-Rom to cubic Bézier SVG path through points */
function buildSmoothPath(points: { x: number; y: number }[]): string {
  if (points.length === 0) return "";
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;
  if (points.length === 2) {
    const midX = (points[0].x + points[1].x) / 2;
    return `M ${points[0].x} ${points[0].y} C ${midX} ${points[0].y}, ${midX} ${points[1].y}, ${points[1].x} ${points[1].y}`;
  }

  let d = `M ${points[0].x} ${points[0].y}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[Math.max(0, i - 1)];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[Math.min(points.length - 1, i + 2)];

    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = p1.y + (p2.y - p0.y) / 6;
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = p2.y - (p3.y - p1.y) / 6;

    d += ` C ${cp1x.toFixed(2)} ${cp1y.toFixed(2)}, ${cp2x.toFixed(2)} ${cp2y.toFixed(2)}, ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`;
  }
  return d;
}

/** Rounded-top-only vertical bar SVG path (crisp even for small values) */
function roundedTopBarPath(
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number
): string {
  if (h <= 0) return "";
  const r = Math.min(radius, w / 2, h);
  const right = x + w;
  const bottom = y + h;
  return [
    `M ${x} ${bottom}`,
    `L ${x} ${y + r}`,
    `Q ${x} ${y} ${x + r} ${y}`,
    `L ${right - r} ${y}`,
    `Q ${right} ${y} ${right} ${y + r}`,
    `L ${right} ${bottom}`,
    "Z",
  ].join(" ");
}

/** Clean annular donut slice SVG path */
function describeDonutArc(
  cx: number,
  cy: number,
  innerR: number,
  outerR: number,
  startDeg: number,
  endDeg: number
): string {
  const toRad = (deg: number) => ((deg - 90) * Math.PI) / 180;
  const start = toRad(startDeg);
  const end = toRad(endDeg);

  const x1 = cx + outerR * Math.cos(start);
  const y1 = cy + outerR * Math.sin(start);
  const x2 = cx + outerR * Math.cos(end);
  const y2 = cy + outerR * Math.sin(end);

  const x3 = cx + innerR * Math.cos(end);
  const y3 = cy + innerR * Math.sin(end);
  const x4 = cx + innerR * Math.cos(start);
  const y4 = cy + innerR * Math.sin(start);

  const largeArc = endDeg - startDeg > 180 ? 1 : 0;

  return [
    `M ${x1.toFixed(2)} ${y1.toFixed(2)}`,
    `A ${outerR} ${outerR} 0 ${largeArc} 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`,
    `L ${x3.toFixed(2)} ${y3.toFixed(2)}`,
    `A ${innerR} ${innerR} 0 ${largeArc} 0 ${x4.toFixed(2)} ${y4.toFixed(2)}`,
    "Z",
  ].join(" ");
}

// ============================================================================
// 1. LEFT FULL-HEIGHT: PRs by Requesting Office
// ============================================================================

export function PrsByOfficeCard({
  byOfficeMonth,
  byOffice,
  selectedMonth,
  selectedOffice,
  onSelectOffice,
  onClearMonth,
}: {
  byOfficeMonth: OfficeMonthBucket[];
  byOffice: CountBucket[];
  selectedMonth: string;
  selectedOffice: string | null;
  onSelectOffice: (office: string | null) => void;
  onClearMonth: () => void;
}) {
  const [showAllOffices, setShowAllOffices] = useState(false);

  const activeMonthLabel = useMemo(() => {
    if (selectedMonth === "ALL") return "All Months";
    const [yStr, mStr] = selectedMonth.split("-");
    const y = Number(yStr);
    const m = Number(mStr);
    if (!Number.isNaN(y) && !Number.isNaN(m)) {
      return formatMonthName(m);
    }
    return selectedMonth;
  }, [selectedMonth]);

  const officeRows = useMemo(() => {
    if (byOfficeMonth.length === 0) {
      return [...byOffice].sort((a, b) => b.count - a.count);
    }
    const counts = new Map<string, number>();
    for (const row of byOfficeMonth) {
      const key = formatMonthKey(row.year, row.month);
      if (selectedMonth !== "ALL" && key !== selectedMonth) continue;
      counts.set(row.office, (counts.get(row.office) ?? 0) + row.count);
    }
    return Array.from(counts.entries())
      .map(([label, count]) => ({ label, count }))
      .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
  }, [byOfficeMonth, byOffice, selectedMonth]);

  const officeTotal = useMemo(
    () => officeRows.reduce((s, r) => s + r.count, 0),
    [officeRows]
  );
  const maxOfficeCount = Math.max(1, ...officeRows.map((r) => r.count));
  const visibleOffices = showAllOffices ? officeRows : officeRows.slice(0, 10);

  return (
    <div className="dt-analytics-card flex h-full flex-col p-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3 pb-4">
        <div>
          <h3 className="text-[15px] font-semibold tracking-tight text-white">
            PRs by Requesting Office
          </h3>
          <p className="mt-0.5 text-xs text-[#7c93b8]">
            {activeMonthLabel} · {officeTotal}{" "}
            {officeTotal === 1 ? "PR" : "PRs"} across {officeRows.length}{" "}
            {officeRows.length === 1 ? "office" : "offices"}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {selectedMonth !== "ALL" && (
            <button
              type="button"
              onClick={onClearMonth}
              className="rounded-lg border border-blue-400/35 bg-blue-500/20 px-2.5 py-1 text-[11px] font-semibold text-blue-200 transition hover:bg-blue-500/30"
            >
              {activeMonthLabel} ×
            </button>
          )}
          {selectedOffice && (
            <button
              type="button"
              onClick={() => onSelectOffice(null)}
              className="rounded-lg border border-blue-400/35 bg-blue-500/20 px-2.5 py-1 text-[11px] font-semibold text-blue-200 transition hover:bg-blue-500/30"
            >
              {selectedOffice} ×
            </button>
          )}
        </div>
      </div>

      <div className="flex flex-1 flex-col border-t border-white/[0.06] pt-4">
        <div className="mb-3 flex items-center justify-between">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#7c93b8]">
            By Office
          </span>
          <span className="text-[11px] font-medium text-[#647b9e] tabular-nums">
            {officeTotal} total
          </span>
        </div>

        {officeRows.length === 0 ? (
          <div className="flex flex-1 items-center justify-center py-12 text-xs text-[#647b9e]">
            No PR records for this period.
          </div>
        ) : (
          <div className="space-y-3">
            {visibleOffices.map((row) => {
              const widthPct = Math.max(
                6,
                Math.round((row.count / maxOfficeCount) * 100)
              );
              const isSelected = selectedOffice === row.label;
              const isDimmed = selectedOffice !== null && !isSelected;
              const isUnspecified = row.label
                .toLowerCase()
                .includes("unspecified");

              return (
                <button
                  key={row.label}
                  type="button"
                  onClick={() =>
                    onSelectOffice(isSelected ? null : row.label)
                  }
                  className={`group w-full rounded-xl px-2.5 py-2 text-left transition-all ${
                    isSelected
                      ? "bg-blue-500/15 ring-1 ring-blue-400/40"
                      : "hover:bg-white/[0.04]"
                  }`}
                  style={{ opacity: isDimmed ? 0.4 : 1 }}
                >
                  <div className="mb-1.5 flex items-center justify-between gap-2 text-xs">
                    <span
                      className={`truncate font-medium ${
                        isUnspecified
                          ? "italic text-[#8ea4c8]"
                          : "text-slate-100"
                      }`}
                      title={row.label}
                    >
                      {row.label}
                    </span>
                    <div className="flex shrink-0 items-center gap-2.5 tabular-nums">
                      <span className="text-[11px] text-[#7c93b8]">
                        {formatPct(row.count, officeTotal)}
                      </span>
                      <span className="min-w-[18px] text-right text-xs font-bold text-white">
                        {row.count}
                      </span>
                    </div>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-white/[0.06]">
                    <div
                      className="h-full rounded-full transition-all duration-500 ease-out"
                      style={{
                        width: `${widthPct}%`,
                        background: isUnspecified
                          ? "linear-gradient(90deg, #475569 0%, #94a3b8 100%)"
                          : "linear-gradient(90deg, #1a6df5 0%, #60a5fa 100%)",
                      }}
                    />
                  </div>
                </button>
              );
            })}

            {officeRows.length > 10 && (
              <button
                type="button"
                onClick={() => setShowAllOffices((p) => !p)}
                className="w-full rounded-lg border border-white/[0.08] py-1.5 text-[11px] font-semibold text-blue-300 transition hover:bg-white/[0.04]"
              >
                {showAllOffices
                  ? "Show top 10 offices"
                  : `Show all ${officeRows.length} offices`}
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

// ============================================================================
// 2. TOP-RIGHT: PRs by Month
// ============================================================================

export function PrsByMonthCard({
  byOfficeMonth,
  selectedMonth,
  selectedOffice,
  onSelectMonth,
}: {
  byOfficeMonth: OfficeMonthBucket[];
  selectedMonth: string;
  selectedOffice: string | null;
  onSelectMonth: (monthKey: string) => void;
}) {
  const [hoveredMonthIdx, setHoveredMonthIdx] = useState<number | null>(null);

  const availableMonths = useMemo(() => {
    const map = new Map<
      string,
      { key: string; year: number; month: number; label: string; short: string }
    >();
    for (const row of byOfficeMonth) {
      const key = formatMonthKey(row.year, row.month);
      if (!map.has(key)) {
        map.set(key, {
          key,
          year: row.year,
          month: row.month,
          label: formatMonthLabel(row.year, row.month),
          short: formatMonthName(row.month),
        });
      }
    }
    return Array.from(map.values()).sort((a, b) => a.key.localeCompare(b.key));
  }, [byOfficeMonth]);

  const monthlySeries = useMemo(() => {
    return availableMonths.map((m) => {
      let totalAll = 0;
      let totalOffice = 0;
      for (const row of byOfficeMonth) {
        if (formatMonthKey(row.year, row.month) !== m.key) continue;
        totalAll += row.count;
        if (!selectedOffice || row.office === selectedOffice) {
          totalOffice += row.count;
        }
      }
      return {
        ...m,
        count: selectedOffice ? totalOffice : totalAll,
      };
    });
  }, [availableMonths, byOfficeMonth, selectedOffice]);

  const { max: monthScaleMax, ticks: monthTicks } = useMemo(
    () => buildNiceTicks(Math.max(1, ...monthlySeries.map((m) => m.count))),
    [monthlySeries]
  );

  const mW = 560;
  const mH = 200;
  const padL = 28;
  const padR = 12;
  const padT = 22;
  const padB = 28;
  const plotW = mW - padL - padR;
  const plotH = mH - padT - padB;
  const baseY = padT + plotH;

  const monthPts = useMemo(() => {
    if (monthlySeries.length === 0) return [];
    const slotW = plotW / monthlySeries.length;
    const barW = Math.min(34, Math.max(16, slotW * 0.22));
    return monthlySeries.map((m, idx) => {
      const cx = padL + slotW * idx + slotW / 2;
      const barH = m.count > 0 ? (m.count / monthScaleMax) * plotH : 0;
      return {
        ...m,
        cx,
        barW,
        barH,
        y: baseY - barH,
      };
    });
  }, [monthlySeries, monthScaleMax, padL, plotH, plotW, baseY]);

  const monthAreaPath = useMemo(() => {
    if (monthPts.length < 2) return { line: "", area: "" };
    const line = buildSmoothPath(monthPts.map((p) => ({ x: p.cx, y: p.y })));
    const area = `${line} L ${monthPts[monthPts.length - 1].cx} ${baseY} L ${monthPts[0].cx} ${baseY} Z`;
    return { line, area };
  }, [monthPts, baseY]);

  return (
    <div className="dt-analytics-card flex shrink-0 flex-col justify-between p-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3">
        <div>
          <h3 className="text-[15px] font-semibold tracking-tight text-white">
            PRs by Month
          </h3>
          <p className="mt-0.5 text-xs text-[#7c93b8]">
            {hoveredMonthIdx !== null && monthPts[hoveredMonthIdx]
              ? `${monthPts[hoveredMonthIdx].short}: ${monthPts[hoveredMonthIdx].count} ${
                  monthPts[hoveredMonthIdx].count === 1 ? "PR" : "PRs"
                }`
              : selectedOffice
                ? `Filtered by ${selectedOffice}`
                : "Monthly PR volume"}
          </p>
        </div>

        <div className="relative">
          <select
            aria-label="Filter PRs by month"
            value={selectedMonth}
            onChange={(e) => onSelectMonth(e.target.value)}
            className="appearance-none rounded-lg border border-blue-400/25 bg-[#0b152a] py-1.5 pr-8 pl-3 text-xs font-semibold text-slate-100 transition hover:border-blue-400/45 focus:border-blue-400"
          >
            <option value="ALL" className="bg-[#0b152a] text-slate-100">
              All Months
            </option>
            {availableMonths.map((m) => (
              <option
                key={m.key}
                value={m.key}
                className="bg-[#0b152a] text-slate-100"
              >
                {m.short}
              </option>
            ))}
          </select>
          <ChevronDown className="pointer-events-none absolute top-1/2 right-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#7c93b8]" />
        </div>
      </div>

      {monthPts.length === 0 ? (
        <div className="flex h-48 items-center justify-center text-xs text-[#647b9e]">
          No monthly PR data yet.
        </div>
      ) : (
        <svg
          viewBox={`0 0 ${mW} ${mH}`}
          className="h-52 w-full shrink-0"
          role="img"
          aria-label="PRs per month chart"
        >
          <defs>
            <linearGradient id="dtMonthBar" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#60a5fa" />
              <stop offset="60%" stopColor="#1a6df5" />
              <stop offset="100%" stopColor="#123072" stopOpacity="0.85" />
            </linearGradient>
            <linearGradient
              id="dtMonthBarSilver"
              x1="0"
              y1="0"
              x2="0"
              y2="1"
            >
              <stop offset="0%" stopColor="#ffffff" />
              <stop offset="65%" stopColor="#cbd5e1" />
              <stop offset="100%" stopColor="#64748b" stopOpacity="0.85" />
            </linearGradient>
            <linearGradient id="dtMonthArea" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#3b82f6" stopOpacity="0.22" />
              <stop offset="100%" stopColor="#0a1936" stopOpacity="0.0" />
            </linearGradient>
          </defs>

          {/* Horizontal Gridlines */}
          {monthTicks.map((tick) => {
            const y = baseY - (tick / monthScaleMax) * plotH;
            return (
              <g key={tick}>
                <line
                  x1={padL}
                  y1={y}
                  x2={mW - padR}
                  y2={y}
                  stroke="rgba(148, 163, 184, 0.12)"
                />
                <text
                  x={padL - 8}
                  y={y + 3.5}
                  textAnchor="end"
                  className="fill-[#647b9e] text-[10.5px] tabular-nums"
                >
                  {tick}
                </text>
              </g>
            );
          })}

          {/* Smooth trend area when 2+ months */}
          {monthPts.length >= 2 && (
            <>
              <path d={monthAreaPath.area} fill="url(#dtMonthArea)" />
              <path
                d={monthAreaPath.line}
                fill="none"
                stroke="#60a5fa"
                strokeWidth="1.75"
                strokeOpacity="0.65"
              />
            </>
          )}

          {/* Rounded-top Vertical Bars */}
          {monthPts.map((pt, idx) => {
            const isSelected = selectedMonth === pt.key;
            const isHovered = hoveredMonthIdx === idx;
            const isDimmed =
              selectedMonth !== "ALL" && !isSelected && !isHovered;

            return (
              <g
                key={pt.key}
                onMouseEnter={() => setHoveredMonthIdx(idx)}
                onMouseLeave={() => setHoveredMonthIdx(null)}
                onClick={() =>
                  onSelectMonth(isSelected ? "ALL" : pt.key)
                }
                className="cursor-pointer"
                style={{
                  opacity: isDimmed ? 0.4 : 1,
                  transition: "opacity 160ms ease",
                }}
              >
                <rect
                  x={pt.cx - pt.barW / 2 - 12}
                  y={padT}
                  width={pt.barW + 24}
                  height={plotH}
                  rx={10}
                  fill={
                    isHovered || isSelected
                      ? "rgba(59, 130, 246, 0.1)"
                      : "transparent"
                  }
                />

                {/* Exact Value Label */}
                <text
                  x={pt.cx}
                  y={pt.y - 8}
                  textAnchor="middle"
                  className={`text-[11px] font-bold tabular-nums ${
                    isSelected || isHovered
                      ? "fill-white"
                      : "fill-blue-300"
                  }`}
                >
                  {pt.count}
                </text>

                {/* Clean Rounded-Top Column */}
                {pt.barH > 0 && (
                  <path
                    d={roundedTopBarPath(
                      pt.cx - pt.barW / 2,
                      pt.y,
                      pt.barW,
                      pt.barH,
                      7
                    )}
                    fill={
                      isSelected
                        ? "url(#dtMonthBarSilver)"
                        : "url(#dtMonthBar)"
                    }
                    style={{
                      filter:
                        isHovered || isSelected
                          ? "drop-shadow(0 0 10px rgba(96, 165, 250, 0.55))"
                          : undefined,
                    }}
                  />
                )}

                <text
                  x={pt.cx}
                  y={mH - 8}
                  textAnchor="middle"
                  className={`text-[10.5px] font-medium ${
                    isSelected || isHovered
                      ? "fill-white"
                      : "fill-[#7c93b8]"
                  }`}
                >
                  {pt.short}
                </text>
              </g>
            );
          })}
        </svg>
      )}
    </div>
  );
}

// ============================================================================
// 3. BOTTOM-RIGHT: Clean Segmented Donut (Documents by Status)
// ============================================================================

export function SteppedDonutChartCard({
  byStatus,
}: {
  byStatus: CountBucket[];
}) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const buckets = useMemo(
    () => [...byStatus].sort((a, b) => b.count - a.count),
    [byStatus]
  );

  const total = useMemo(
    () => buckets.reduce((s, b) => s + b.count, 0),
    [buckets]
  );

  const segments = useMemo(() => {
    if (total <= 0) return [];
    const gapDeg = buckets.length > 1 ? 4 : 0;
    let cursor = 0;

    return buckets.map((b, idx) => {
      const span = (b.count / total) * 360;
      const startDeg = cursor + gapDeg / 2;
      const endDeg = Math.max(startDeg + 4, cursor + span - gapDeg / 2);
      cursor += span;

      const innerR = 52;
      const outerR = 76;
      const grad = DONUT_PALETTE[idx % DONUT_PALETTE.length];

      return {
        rawLabel: b.label,
        label: formatStatusLabel(b.label),
        count: b.count,
        grad,
        path: describeDonutArc(95, 95, innerR, outerR, startDeg, endDeg),
        hoverPath: describeDonutArc(
          95,
          95,
          innerR - 1,
          outerR + 4,
          startDeg,
          endDeg
        ),
      };
    });
  }, [buckets, total]);

  const active =
    hoveredIdx !== null && segments[hoveredIdx] ? segments[hoveredIdx] : null;

  return (
    <div className="dt-analytics-card flex flex-1 flex-col justify-between p-6">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h3 className="text-[15px] font-semibold tracking-tight text-white">
            Documents by Status
          </h3>
          <p className="mt-0.5 text-xs text-[#7c93b8]">
            Current status breakdown
          </p>
        </div>
      </div>

      {segments.length === 0 ? (
        <div className="flex h-48 items-center justify-center text-xs text-[#647b9e]">
          No records available yet.
        </div>
      ) : (
        <div className="my-auto flex flex-col items-center gap-6 pt-4 sm:flex-row">
          {/* Clean Segmented Donut SVG */}
          <div className="relative flex h-44 w-44 shrink-0 items-center justify-center">
            <svg
              viewBox="0 0 190 190"
              className="h-full w-full overflow-visible"
              role="img"
              aria-label="Segmented donut chart"
            >
              <defs>
                {DONUT_PALETTE.map((g) => (
                  <linearGradient
                    key={g.id}
                    id={g.id}
                    x1="0%"
                    y1="0%"
                    x2="100%"
                    y2="100%"
                  >
                    <stop offset="0%" stopColor={g.from} />
                    <stop offset="100%" stopColor={g.to} />
                  </linearGradient>
                ))}
              </defs>

              {segments.map((seg, idx) => {
                const isHovered = hoveredIdx === idx;
                const isDimmed = hoveredIdx !== null && !isHovered;
                return (
                  <path
                    key={`${seg.rawLabel}-${idx}`}
                    d={isHovered ? seg.hoverPath : seg.path}
                    fill={`url(#${seg.grad.id})`}
                    onMouseEnter={() => setHoveredIdx(idx)}
                    onMouseLeave={() => setHoveredIdx(null)}
                    className="cursor-pointer transition-all duration-200"
                    style={{
                      opacity: isDimmed ? 0.35 : 1,
                      filter: isHovered
                        ? "drop-shadow(0 0 10px rgba(59, 130, 246, 0.55))"
                        : undefined,
                    }}
                  />
                );
              })}
            </svg>

            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-6 text-center">
              <span className="text-2xl font-bold tracking-tight text-white tabular-nums">
                {active ? active.count : total}
              </span>
              <span className="mt-0.5 max-w-[84px] truncate text-[11px] font-medium text-[#8ea4c8]">
                {active ? active.label : "Total PRs"}
              </span>
              {active && (
                <span className="mt-0.5 text-[11px] font-semibold text-blue-300 tabular-nums">
                  {formatPct(active.count, total)}
                </span>
              )}
            </div>
          </div>

          {/* Legend */}
          <div className="flex w-full flex-1 flex-col gap-2">
            {segments.slice(0, 5).map((seg, idx) => {
              const isHovered = hoveredIdx === idx;
              return (
                <div
                  key={`${seg.rawLabel}-${idx}`}
                  onMouseEnter={() => setHoveredIdx(idx)}
                  onMouseLeave={() => setHoveredIdx(null)}
                  className={`flex cursor-pointer items-center justify-between gap-2 rounded-xl px-3 py-2 transition-all ${
                    isHovered
                      ? "bg-blue-500/15 ring-1 ring-blue-400/35"
                      : "bg-white/[0.03] hover:bg-white/[0.05]"
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: seg.grad.dot }}
                    />
                    <span
                      className="truncate text-xs font-medium text-slate-200"
                      title={seg.label}
                    >
                      {seg.label}
                    </span>
                  </div>
                  <div className="flex shrink-0 items-center gap-2.5 tabular-nums">
                    <span className="text-xs font-bold text-white">
                      {seg.count}
                    </span>
                    <span className="w-9 text-right text-[11px] font-semibold text-[#7c93b8]">
                      {formatPct(seg.count, total)}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
