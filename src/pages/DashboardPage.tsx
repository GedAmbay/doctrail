import { useEffect, useState } from "react";
import { ArrowRight, Check, Printer, ScanBarcode } from "lucide-react";
import { Card, CardHeader } from "@/components/ui/Card";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { formatDateTime, getDashboardSummary } from "@/services/documents";
import type { DashboardSummary } from "@/types/documents";
import type { NavSectionId } from "@/types/navigation";

interface DashboardPageProps {
  onNavigate: (section: NavSectionId) => void;
  onOpenDocument: (documentId: string) => void;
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
      tag: "Registry",
    },
    {
      label: "Released",
      value: summary?.currentlyOut ?? null,
      accent: "text-[#e39a3b]",
      tag: "In Transit",
    },
    {
      label: "Received",
      value: summary?.receivedReturned ?? null,
      accent: "text-[#28b473]",
      tag: "In BAC",
    },
    {
      label: "Pending",
      value: summary?.pendingInProcess ?? null,
      accent: "text-[#1a6df5]",
      tag: "Review",
    },
  ];

  return (
    <div className="space-y-5">
      {/* Top Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm font-medium text-[#757a88]">
          Document tracking overview
        </p>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => onNavigate("tracking-slip-printing")}
            className="inline-flex h-10 items-center gap-2 rounded-full border border-[#e6e8ee] bg-white px-4 text-sm font-medium text-[#525560] shadow-[0_1px_2px_rgba(0,0,0,0.02)] transition hover:bg-[#f7f8fa]"
          >
            <Printer className="h-4 w-4 text-[#8c909c]" />
            Print Slip
          </button>
          <button
            type="button"
            onClick={() => onNavigate("scan-barcode")}
            className="inline-flex h-10 items-center gap-2 rounded-full border border-[#e6e8ee] bg-white py-1.5 pl-2 pr-4 text-sm font-medium text-[#1a6df5] shadow-[0_1px_2px_rgba(0,0,0,0.03)] transition hover:border-[#bfdbfe] hover:bg-[#eff6ff]"
          >
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#1a6df5] text-white">
              <ScanBarcode className="h-3.5 w-3.5" />
            </span>
            Scan Barcode
          </button>
        </div>
      </div>

      {/* Stat Cards */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        {metrics.map((m) => (
          <Card key={m.label} className="px-5 py-4.5">
            <div className="flex items-center justify-between">
              <p className="text-sm font-medium text-[#757a88]">{m.label}</p>
              <span className="text-xs font-medium text-[#9ca0ac]">
                {m.tag}
              </span>
            </div>
            <p
              className={`mt-2 text-3xl font-bold tracking-tight tabular-nums ${m.accent}`}
            >
              {m.value !== null ? m.value : "—"}
            </p>
          </Card>
        ))}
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
              onClick={() => onNavigate("documents")}
              className="inline-flex items-center gap-1 text-sm font-medium text-[#1a6df5] hover:text-[#1a6df5]"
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
              summary.documentsOutside.map((doc) => (
                <div
                  key={doc.id}
                  onClick={() => onOpenDocument(doc.id)}
                  className="flex cursor-pointer items-center justify-between px-5 py-3.5 text-sm transition-colors hover:bg-[#f9fafb]"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-[#e2e4ec] text-[#9ca0ac]">
                      <Check className="h-3 w-3" />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate font-medium text-[#141418]">
                        {doc.currentLocationName || "External Office"}
                      </p>
                      <p className="font-mono text-xs text-[#8c909c] tabular-nums">
                        {doc.prNumber}
                      </p>
                    </div>
                  </div>
                  <span className="ml-3 shrink-0 text-sm font-medium text-[#e39a3b]">
                    {doc.currentHolderName}
                  </span>
                </div>
              ))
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
              onClick={() => onNavigate("documents")}
              className="inline-flex items-center gap-1 text-sm font-medium text-[#1a6df5] hover:text-[#1a6df5]"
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
              summary.latestRegistered.map((doc) => (
                <div
                  key={doc.id}
                  onClick={() => onOpenDocument(doc.id)}
                  className="flex cursor-pointer items-center justify-between px-5 py-3.5 text-sm transition-colors hover:bg-[#f9fafb]"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-[#e2e4ec] text-[#9ca0ac]">
                      <Check className="h-3 w-3" />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate font-medium text-[#141418]">
                        {doc.particulars || doc.requestingOffice || "—"}
                      </p>
                      <p className="font-mono text-xs text-[#8c909c] tabular-nums">
                        {doc.prNumber}
                      </p>
                    </div>
                  </div>
                  <span className="ml-3 shrink-0 text-xs text-[#757a88] tabular-nums">
                    {formatDateTime(doc.createdAt)}
                  </span>
                </div>
              ))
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
            className="inline-flex items-center gap-1 text-sm font-medium text-[#1a6df5] hover:text-[#1a6df5]"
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
            summary.recentMovements.map((m) => (
              <div
                key={m.id}
                onClick={() => onOpenDocument(m.documentId)}
                className="flex cursor-pointer items-center justify-between px-5 py-3.5 text-sm transition-colors hover:bg-[#f9fafb]"
              >
                <div className="flex min-w-0 items-center gap-3.5">
                  <StatusBadge status={m.movementType} />
                  <span className="font-mono font-medium text-[#141418] tabular-nums">
                    {m.prNumber}
                  </span>
                  <span className="truncate text-[#6b7080]">
                    {m.origin} → {m.destination}
                  </span>
                </div>
                <span className="ml-3 shrink-0 text-xs text-[#757a88] tabular-nums">
                  {formatDateTime(m.createdAt)}
                </span>
              </div>
            ))
          )}
        </div>
      </Card>
    </div>
  );
}
