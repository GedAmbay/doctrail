import { useEffect, useState } from "react";
import {
  FileSpreadsheet,
  FileText,
  Printer,
  ScanBarcode,
  ArrowUpRight,
  Clock,
  CheckCircle2,
  FolderOpen,
  Activity,
} from "lucide-react";
import { Card, CardContent, CardHeader } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { getDatabaseHealth } from "@/services/tauri";
import { formatDateTime, getDashboardSummary } from "@/services/documents";
import type { DashboardSummary } from "@/types/documents";
import type {
  AppStatus,
  DatabaseHealth,
  NavSectionId,
} from "@/types/navigation";

interface DashboardPageProps {
  appStatus: AppStatus | null;
  onNavigate: (section: NavSectionId) => void;
  onOpenDocument: (documentId: string) => void;
}

export function DashboardPage({
  appStatus,
  onNavigate,
  onOpenDocument,
}: DashboardPageProps) {
  const [dbHealth, setDbHealth] = useState<DatabaseHealth | null>(null);
  const [summary, setSummary] = useState<DashboardSummary | null>(null);

  useEffect(() => {
    let mounted = true;
    Promise.all([getDatabaseHealth(), getDashboardSummary()])
      .then(([health, dash]) => {
        if (!mounted) return;
        setDbHealth(health);
        setSummary(dash);
      })
      .catch(() => {
        // Handled gracefully in browser preview
      });
    return () => {
      mounted = false;
    };
  }, []);

  const summaryCards = [
    {
      label: "Total Documents",
      value: summary ? String(summary.totalDocuments) : "—",
      badge: "Registry",
      variant: "neutral" as const,
      icon: FolderOpen,
    },
    {
      label: "Currently Out",
      value: summary ? String(summary.currentlyOut) : "—",
      badge: "OUT / Released",
      variant: "out" as const,
      icon: ArrowUpRight,
    },
    {
      label: "Received / Returned",
      value: summary ? String(summary.receivedReturned) : "—",
      badge: "IN / Received",
      variant: "in" as const,
      icon: CheckCircle2,
    },
    {
      label: "Pending / In Process",
      value: summary ? String(summary.pendingInProcess) : "—",
      badge: "Pending",
      variant: "pending" as const,
      icon: Clock,
    },
    {
      label: "Recently Updated (7d)",
      value: summary ? String(summary.recentlyUpdated) : "—",
      badge: "Activity",
      variant: "navy" as const,
      icon: Activity,
    },
  ];

  return (
    <div className="space-y-6">
      {/* Quick actions */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Operations Overview
          </h2>
          <p className="text-xs text-slate-500">
            {dbHealth
              ? `Live statistics from local SQLite database (schema v${dbHealth.schemaVersion}, integrity: ${dbHealth.integrityMessage}).`
              : "Connect via Tauri desktop runtime to inspect live SQLite database metrics."}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onNavigate("scan-barcode")}
            className="inline-flex items-center gap-2 rounded-md bg-[#1d4ed8] px-3.5 py-2 text-sm font-medium text-white shadow-xs transition hover:bg-[#1e40af]"
          >
            <ScanBarcode className="h-4 w-4" />
            Scan Barcode
          </button>
          <button
            type="button"
            onClick={() => onNavigate("tracking-slip-printing")}
            className="inline-flex items-center gap-2 rounded-md border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 shadow-xs transition hover:bg-slate-50"
          >
            <Printer className="h-4 w-4" />
            Print Tracking Slip
          </button>
          <button
            type="button"
            onClick={() => onNavigate("pr-control-sources")}
            className="inline-flex items-center gap-2 rounded-md border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 shadow-xs transition hover:bg-slate-50"
          >
            <FileSpreadsheet className="h-4 w-4" />
            PR Control Sources
          </button>
          <button
            type="button"
            onClick={() => onNavigate("documents")}
            className="inline-flex items-center gap-2 rounded-md border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 shadow-xs transition hover:bg-slate-50"
          >
            <FileText className="h-4 w-4" />
            View Documents
          </button>
        </div>
      </div>

      {/* Live SQLite summary cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        {summaryCards.map((card) => {
          const Icon = card.icon;
          return (
            <Card key={card.label}>
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-slate-500">
                    {card.label}
                  </span>
                  <Icon className="h-4 w-4 text-slate-400" />
                </div>
                <div className="mt-3 flex items-baseline justify-between gap-2">
                  <span className="text-2xl font-bold text-slate-900">
                    {card.value}
                  </span>
                  <Badge variant={card.variant}>{card.badge}</Badge>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Documents Outside + Latest Registered */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <h3 className="text-sm font-semibold text-slate-900">
              Documents Currently Outside BAC Office
            </h3>
          </CardHeader>
          <div className="divide-y divide-slate-100">
            {!summary || summary.documentsOutside.length === 0 ? (
              <p className="px-5 py-8 text-center text-xs text-slate-500">
                No documents are currently marked OUT.
              </p>
            ) : (
              summary.documentsOutside.map((doc) => (
                <div
                  key={doc.id}
                  onClick={() => onOpenDocument(doc.id)}
                  className="flex cursor-pointer items-center justify-between px-5 py-3 hover:bg-blue-50/50"
                >
                  <div className="min-w-0">
                    <p className="font-mono text-sm font-semibold text-[#0f2942]">
                      {doc.prNumber}
                    </p>
                    <p className="truncate text-xs text-slate-600">
                      {doc.currentLocationName} · Holder:{" "}
                      {doc.currentHolderName}
                    </p>
                  </div>
                  <StatusBadge status={doc.status} />
                </div>
              ))
            )}
          </div>
        </Card>

        <Card>
          <CardHeader>
            <h3 className="text-sm font-semibold text-slate-900">
              Latest Registered PRs
            </h3>
          </CardHeader>
          <div className="divide-y divide-slate-100">
            {!summary || summary.latestRegistered.length === 0 ? (
              <p className="px-5 py-8 text-center text-xs text-slate-500">
                No PRs registered yet. Register a PR in Documents or sync from
                Google Sheets.
              </p>
            ) : (
              summary.latestRegistered.map((doc) => (
                <div
                  key={doc.id}
                  onClick={() => onOpenDocument(doc.id)}
                  className="flex cursor-pointer items-center justify-between px-5 py-3 hover:bg-blue-50/50"
                >
                  <div className="min-w-0">
                    <p className="font-mono text-sm font-semibold text-[#0f2942]">
                      {doc.prNumber}
                    </p>
                    <p className="truncate text-xs text-slate-600">
                      {doc.requestingOffice} — {doc.particulars}
                    </p>
                  </div>
                  <span className="ml-3 shrink-0 text-xs text-slate-500">
                    {formatDateTime(doc.createdAt)}
                  </span>
                </div>
              ))
            )}
          </div>
        </Card>
      </div>

      {/* Recent Document Activity */}
      <Card>
        <CardHeader>
          <h3 className="text-sm font-semibold text-slate-900">
            Recent Document Activity
          </h3>
        </CardHeader>
        <div className="divide-y divide-slate-100">
          {!summary || summary.recentMovements.length === 0 ? (
            <p className="px-5 py-8 text-center text-xs text-slate-500">
              No movement activity recorded yet.
            </p>
          ) : (
            summary.recentMovements.map((m) => (
              <div
                key={m.id}
                onClick={() => onOpenDocument(m.documentId)}
                className="flex cursor-pointer items-center justify-between px-5 py-3 text-sm hover:bg-blue-50/50"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <StatusBadge status={m.movementType} />
                  <span className="font-mono font-semibold text-[#0f2942]">
                    {m.prNumber}
                  </span>
                  <span className="truncate text-xs text-slate-600">
                    {m.origin} → {m.destination} (Rec: {m.receivedBy || "—"})
                  </span>
                </div>
                <span className="ml-3 shrink-0 text-xs text-slate-500">
                  {formatDateTime(m.createdAt)}
                </span>
              </div>
            ))
          )}
        </div>
      </Card>

      {/* System & Database Health */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">
              System &amp; Database Health
            </h3>
            <Badge variant={dbHealth?.integrityOk ? "in" : "navy"}>
              {dbHealth?.integrityOk
                ? `SQLite Ready · Schema v${dbHealth.schemaVersion}`
                : "SQLite Local Mode"}
            </Badge>
          </div>
        </CardHeader>
        <CardContent className="grid gap-4 text-sm sm:grid-cols-3">
          <div>
            <p className="text-xs font-medium text-slate-500">
              Database Location
            </p>
            <p className="mt-1 font-mono text-xs text-slate-800 break-all">
              {appStatus?.databasePath ??
                "%APPDATA%\\DocTrail\\database\\doctrail.db"}
            </p>
          </div>
          <div>
            <p className="text-xs font-medium text-slate-500">
              Foreign Keys &amp; Integrity
            </p>
            <p className="mt-1 text-slate-800">
              {dbHealth
                ? `FK: ${dbHealth.foreignKeysEnabled ? "ON" : "OFF"} · Check: ${dbHealth.integrityMessage.toUpperCase()}`
                : "WAL mode · Foreign keys enforced"}
            </p>
          </div>
          <div>
            <p className="text-xs font-medium text-slate-500">
              PR Control &amp; Printing
            </p>
            <p className="mt-1 text-slate-800">
              Google Sheets API (by ID) · Local Code 128 A4 Printing
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
