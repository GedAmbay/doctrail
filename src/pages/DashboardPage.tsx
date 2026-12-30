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
} from "lucide-react";
import { Card, CardContent, CardHeader } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { getDatabaseHealth } from "@/services/tauri";
import type {
  AppStatus,
  DatabaseHealth,
  NavSectionId,
} from "@/types/navigation";

interface DashboardPageProps {
  appStatus: AppStatus | null;
  onNavigate: (section: NavSectionId) => void;
}

export function DashboardPage({ appStatus, onNavigate }: DashboardPageProps) {
  const [dbHealth, setDbHealth] = useState<DatabaseHealth | null>(null);

  useEffect(() => {
    let mounted = true;
    getDatabaseHealth()
      .then((health) => {
        if (mounted) setDbHealth(health);
      })
      .catch(() => {
        // Handled gracefully if running in browser preview
      });
    return () => {
      mounted = false;
    };
  }, []);

  const summaryCards = [
    {
      label: "Total Documents",
      value: dbHealth ? String(dbHealth.documentCount) : "—",
      badge: "SQLite",
      variant: "neutral" as const,
      icon: FolderOpen,
    },
    {
      label: "Movement Logs",
      value: dbHealth ? String(dbHealth.movementLogCount) : "—",
      badge: "Append-Only",
      variant: "out" as const,
      icon: ArrowUpRight,
    },
    {
      label: "Tracking Slips Printed",
      value: dbHealth ? String(dbHealth.printLogCount) : "—",
      badge: "print_logs",
      variant: "in" as const,
      icon: CheckCircle2,
    },
    {
      label: "PR Control Sources",
      value: dbHealth ? String(dbHealth.sheetSourceCount) : "—",
      badge: "Google Sheets",
      variant: "pending" as const,
      icon: Clock,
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
              ? `Live counts from local SQLite database (schema v${dbHealth.schemaVersion}, integrity: ${dbHealth.integrityMessage}).`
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
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {summaryCards.map((card) => {
          const Icon = card.icon;
          return (
            <Card key={card.label}>
              <CardContent className="p-5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-slate-500">
                    {card.label}
                  </span>
                  <Icon className="h-4 w-4 text-slate-400" />
                </div>
                <div className="mt-3 flex items-baseline justify-between">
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
                : "Step 2 · SQLite Initialized"}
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
