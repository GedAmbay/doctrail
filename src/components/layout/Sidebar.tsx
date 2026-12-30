import type { ComponentType } from "react";
import {
  Archive,
  ArrowLeftRight,
  BarChart3,
  DatabaseBackup,
  FileSpreadsheet,
  FileText,
  LayoutDashboard,
  Printer,
  ScanBarcode,
  Settings,
  Users,
} from "lucide-react";
import { NAV_ITEMS, type NavSectionId } from "@/types/navigation";
import { cn } from "@/lib/utils";

const NAV_ICONS: Record<NavSectionId, ComponentType<{ className?: string }>> = {
  dashboard: LayoutDashboard,
  documents: FileText,
  "scan-barcode": ScanBarcode,
  "tracking-slip-printing": Printer,
  "movement-history": ArrowLeftRight,
  "pr-control-sources": FileSpreadsheet,
  archives: Archive,
  reports: BarChart3,
  "user-management": Users,
  settings: Settings,
  "backup-restore": DatabaseBackup,
};

interface SidebarProps {
  activeSection: NavSectionId;
  onSelectSection: (section: NavSectionId) => void;
}

export function Sidebar({ activeSection, onSelectSection }: SidebarProps) {
  return (
    <aside className="flex h-screen w-64 shrink-0 flex-col bg-[#0f2942] text-slate-100 select-none">
      {/* Brand header */}
      <div className="flex h-16 items-center gap-3 border-b border-white/10 px-5">
        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-600 font-bold text-white shadow-xs">
          DT
        </div>
        <div className="min-w-0">
          <p className="truncate text-sm font-bold tracking-wider text-white">
            DOCTRAIL
          </p>
          <p className="truncate text-[11px] text-slate-300">
            BAC Document Tracking
          </p>
        </div>
      </div>

      {/* 11-item ordered navigation */}
      <nav
        aria-label="Primary Navigation"
        className="flex-1 overflow-y-auto px-3 py-4"
      >
        <ul className="space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = NAV_ICONS[item.id];
            const isActive = activeSection === item.id;

            return (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() => onSelectSection(item.id)}
                  className={cn(
                    "flex w-full items-center gap-3 rounded-md px-3 py-2.5 text-left text-sm font-medium transition-colors",
                    isActive
                      ? "bg-[#1e4b75] text-white shadow-xs"
                      : "text-slate-200 hover:bg-[#173a5c] hover:text-white"
                  )}
                >
                  <Icon
                    className={cn(
                      "h-4 w-4 shrink-0",
                      isActive ? "text-blue-300" : "text-slate-400"
                    )}
                  />
                  <span className="truncate">{item.label}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </nav>

      {/* Footer note */}
      <div className="border-t border-white/10 px-4 py-3 text-[11px] text-slate-400">
        <p className="font-medium text-slate-300">Standalone Desktop Mode</p>
        <p className="mt-0.5">Local SQLite · Offline-first tracking</p>
      </div>
    </aside>
  );
}
