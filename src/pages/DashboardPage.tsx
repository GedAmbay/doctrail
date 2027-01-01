import { useEffect, useState } from "react";
import {
  ArrowDownLeft,
  ArrowRight,
  ArrowUpRight,
  Clock,
  FileText,
} from "lucide-react";
import { Card, CardHeader } from "@/components/ui/Card";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { formatDateTime, getDashboardSummary } from "@/services/documents";
import type { DashboardSummary } from "@/types/documents";
import type { NavSectionId } from "@/types/navigation";

interface DashboardPageProps {
  onNavigate: (section: NavSectionId, statusFilter?: string) => void;
  onOpenDocument: (documentId: string) => void;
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

export function DashboardPage({
  onNavigate,
  onOpenDocument,
}: DashboardPageProps) {
  const [summary, setSummary] = useState<DashboardSummary | null>(null);

  useEffect(() => {
    let mounted = true;
    const loadSummary = () => {
      getDashboardSummary()
        .then((dash) => {
          if (mounted) setSummary(dash);
        })
        .catch(() => {});
    };

    loadSummary();
    window.addEventListener("doctrail:synced", loadSummary);
    return () => {
      mounted = false;
      window.removeEventListener("doctrail:synced", loadSummary);
    };
  }, []);

  const metrics = [
    {
      label: "Total PRs",
      value: summary?.totalDocuments ?? null,
      accent: "text-[#141418]",
      filter: "",
      icon: FileText,
    },
    {
      label: "Released",
      value: summary?.currentlyOut ?? null,
      accent: "text-[#e39a3b]",
      filter: "out",
      icon: ArrowUpRight,
    },
    {
      label: "Received",
      value: summary?.receivedReturned ?? null,
      accent: "text-[#28b473]",
      filter: "in",
      icon: ArrowDownLeft,
    },
    {
      label: "Pending",
      value: summary?.pendingInProcess ?? null,
      accent: "text-[#1a6df5]",
      filter: "pending",
      icon: Clock,
    },
  ];

  return (
    <div className="space-y-5">
      {/* Clickable Stat Cards */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        {metrics.map((m) => {
          const Icon = m.icon;
          return (
            <button
              key={m.label}
              type="button"
              onClick={() => onNavigate("documents", m.filter)}
              className="group rounded-2xl border border-[#eceef2] bg-white px-5 py-4.5 text-left shadow-[0_1px_2px_rgba(16,24,40,0.03)] transition hover:border-[#d5dae3] hover:shadow-[0_4px_12px_rgba(16,24,40,0.05)]"
            >
              <div className="flex items-center justify-between">
                <p className="text-sm font-medium text-[#757a88] group-hover:text-[#525560]">
                  {m.label}
                </p>
                <Icon className="h-4 w-4 text-[#b4b7c2] transition-colors group-hover:text-[#757a88]" />
              </div>
              <p
                className={`mt-2.5 text-3xl font-bold tracking-tight tabular-nums ${m.accent}`}
              >
                {m.value !== null ? m.value : "—"}
              </p>
            </button>
          );
        })}
      </div>

      {/* Operational Lists */}
      <div className="grid gap-5 lg:grid-cols-2">
        <Card className="overflow-hidden">
          <CardHeader className="flex items-center justify-between bg-[#fafbfc]">
            <h2 className="text-[15px] font-semibold text-[#141418]">
              Currently Released
            </h2>
            <button
              type="button"
              onClick={() => onNavigate("documents", "out")}
              className="inline-flex items-center gap-1 text-sm font-medium text-[#1a6df5] hover:text-[#1456cc]"
            >
              View all
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </CardHeader>
          <div className="divide-y divide-[#f2f3f7]">
            {!summary || summary.documentsOutside.length === 0 ? (
              <p className="px-5 py-10 text-center text-sm text-[#8c909c]">
                No released documents
              </p>
            ) : (
              summary.documentsOutside.map((doc) => {
                const elapsed = formatDaysOut(doc.updatedAt);
                const title =
                  doc.particulars?.trim() ||
                  doc.requestingOffice?.trim() ||
                  `PR ${doc.prNumber}`;
                return (
                  <div
                    key={doc.id}
                    onClick={() => onOpenDocument(doc.id)}
                    className="flex cursor-pointer items-center justify-between gap-3 px-5 py-3.5 text-sm transition-colors hover:bg-[#f9fafb]"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-medium text-[#141418]">
                        {title}
                      </p>
                      <p className="mt-0.5 truncate text-xs text-[#8c909c]">
                        <span className="font-mono tabular-nums">
                          {doc.prNumber}
                        </span>
                        {` · ${doc.currentLocationName || "External Office"}`}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 text-xs font-medium tabular-nums ${
                        elapsed.overdue
                          ? "rounded-full bg-amber-50 px-2.5 py-0.5 text-amber-700"
                          : "text-[#8c909c]"
                      }`}
                    >
                      {elapsed.label}
                    </span>
                  </div>
                );
              })
            )}
          </div>
        </Card>

        <Card className="overflow-hidden">
          <CardHeader className="flex items-center justify-between bg-[#fafbfc]">
            <h2 className="text-[15px] font-semibold text-[#141418]">
              Latest Purchase Requests
            </h2>
            <button
              type="button"
              onClick={() => onNavigate("documents", "")}
              className="inline-flex items-center gap-1 text-sm font-medium text-[#1a6df5] hover:text-[#1456cc]"
            >
              View all
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </CardHeader>
          <div className="divide-y divide-[#f2f3f7]">
            {!summary || summary.latestRegistered.length === 0 ? (
              <p className="px-5 py-10 text-center text-sm text-[#8c909c]">
                No records yet
              </p>
            ) : (
              summary.latestRegistered.map((doc) => {
                const hasDetails = Boolean(
                  doc.particulars?.trim() || doc.requestingOffice?.trim()
                );
                return (
                  <div
                    key={doc.id}
                    onClick={() => onOpenDocument(doc.id)}
                    className="flex cursor-pointer items-center justify-between gap-3 px-5 py-3.5 text-sm transition-colors hover:bg-[#f9fafb]"
                  >
                    <div className="min-w-0">
                      {hasDetails ? (
                        <>
                          <p className="truncate font-medium text-[#141418]">
                            {doc.particulars || doc.requestingOffice}
                          </p>
                          <p className="mt-0.5 truncate text-xs text-[#8c909c]">
                            <span className="font-mono tabular-nums">
                              {doc.prNumber}
                            </span>
                            {doc.requestingOffice && doc.particulars
                              ? ` · ${doc.requestingOffice}`
                              : ""}
                          </p>
                        </>
                      ) : (
                        <>
                          <p className="font-mono font-medium text-[#141418] tabular-nums">
                            {doc.prNumber}
                          </p>
                          <p className="mt-0.5 text-xs text-[#9ca0ac]">
                            Details pending
                          </p>
                        </>
                      )}
                    </div>
                    <div className="shrink-0">
                      <StatusBadge status={doc.status} />
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </Card>
      </div>

      {/* Recent Movements */}
      <Card className="overflow-hidden">
        <CardHeader className="flex items-center justify-between bg-[#fafbfc]">
          <h2 className="text-[15px] font-semibold text-[#141418]">
            Recent Movements
          </h2>
          <button
            type="button"
            onClick={() => onNavigate("movement-history")}
            className="inline-flex items-center gap-1 text-sm font-medium text-[#1a6df5] hover:text-[#1456cc]"
          >
            History
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </CardHeader>
        <div className="divide-y divide-[#f2f3f7]">
          {!summary || summary.recentMovements.length === 0 ? (
            <p className="px-5 py-10 text-center text-sm text-[#8c909c]">
              No movements yet
            </p>
          ) : (
            summary.recentMovements.map((m) => {
              const route =
                m.movementType === "IN"
                  ? `${m.destination} → ${m.origin}`
                  : `${m.origin} → ${m.destination}`;
              return (
                <div
                  key={m.id}
                  onClick={() => onOpenDocument(m.documentId)}
                  className="flex cursor-pointer items-center justify-between gap-3 px-5 py-3.5 text-sm transition-colors hover:bg-[#f9fafb]"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <StatusBadge status={m.movementType} />
                    <span className="shrink-0 font-mono font-medium text-[#141418] tabular-nums">
                      {m.prNumber}
                    </span>
                    <span className="truncate text-[#525560]">{route}</span>
                    {m.remarks && (
                      <span className="hidden truncate text-xs text-[#8c909c] md:inline">
                        · {m.remarks}
                      </span>
                    )}
                  </div>
                  <span className="shrink-0 text-xs text-[#757a88] tabular-nums">
                    {formatDateTime(m.createdAt)}
                  </span>
                </div>
              );
            })
          )}
        </div>
      </Card>
    </div>
  );
}
