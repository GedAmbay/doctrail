import { useState, type ComponentType } from "react";
import {
  Archive,
  BarChart3,
  ChevronsLeft,
  ChevronsRight,
  FileSpreadsheet,
  FileText,
  LayoutDashboard,
  Moon,
  ScanBarcode,
  Settings,
  Sun,
} from "lucide-react";
import type { AppStatus, NavSectionId } from "@/types/navigation";
import { useTheme } from "@/lib/theme";
import { cn } from "@/lib/utils";

interface SidebarLink {
  id: NavSectionId;
  label: string;
  icon: ComponentType<{ className?: string }>;
}

const PRIMARY_LINKS: SidebarLink[] = [
  { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
  { id: "documents", label: "Documents", icon: FileText },
  { id: "scan-barcode", label: "Scan Barcode", icon: ScanBarcode },
];

const SECONDARY_LINKS: SidebarLink[] = [
  { id: "pr-control-sources", label: "Google Sheets", icon: FileSpreadsheet },
  { id: "archives", label: "Archives", icon: Archive },
  { id: "reports", label: "Reports", icon: BarChart3 },
];

interface SidebarProps {
  activeSection: NavSectionId;
  onSelectSection: (section: NavSectionId) => void;
  isOnline: boolean;
  appStatus: AppStatus | null;
}

export function Sidebar({
  activeSection,
  onSelectSection,
  isOnline,
}: SidebarProps) {
  const [collapsed, setCollapsed] = useState(false);
  const { theme, toggleTheme } = useTheme();

  const isDocumentsActive =
    activeSection === "documents" ||
    activeSection === "movement-history" ||
    activeSection === "tracking-slip-printing";

  const isSettingsActive =
    activeSection === "settings" ||
    activeSection === "user-management" ||
    activeSection === "backup-restore";

  const isLightSidebar = theme === "dark";

  const renderLink = (item: SidebarLink) => {
    const Icon = item.icon;
    const isActive =
      item.id === "documents" ? isDocumentsActive : activeSection === item.id;

    return (
      <li key={item.id}>
        <button
          type="button"
          title={collapsed ? item.label : undefined}
          onClick={() => onSelectSection(item.id)}
          className={cn(
            "group relative flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-left text-[14px] transition-all duration-150",
            collapsed && "justify-center px-0",
            isActive
              ? "sidebar-item-active bg-[#24242c] font-medium text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]"
              : "sidebar-item-idle text-[#8e909e] hover:bg-[#1c1c23] hover:text-white"
          )}
        >
          {isActive && !collapsed ? (
            <span className="flex h-4 w-4 shrink-0 items-center justify-center">
              <span className="h-1.5 w-1.5 rounded-full bg-[#1a6df5] shadow-[0_0_8px_rgba(26,109,245,0.9)]" />
            </span>
          ) : (
            <Icon
              className={cn(
                "h-4 w-4 shrink-0 transition-colors",
                isActive
                  ? "text-[#1a6df5]"
                  : "sidebar-icon-idle text-[#636574] group-hover:text-[#b4b6c4]"
              )}
            />
          )}
          {!collapsed && <span className="truncate">{item.label}</span>}
        </button>
      </li>
    );
  };

  return (
    <aside
      className={cn(
        "flex h-full shrink-0 flex-col rounded-2xl bg-[#141418] text-white transition-all duration-200 select-none shadow-[0_8px_30px_rgba(0,0,0,0.12)]",
        isLightSidebar && "doctrail-sidebar-light",
        collapsed ? "w-[72px]" : "w-[232px]"
      )}
    >
      {/* Brand mark */}
      <div
        className={cn(
          "flex h-16 shrink-0 items-center gap-3 px-5",
          collapsed && "justify-center px-0"
        )}
      >
        <img
          src="/doctrail-icon.png"
          alt="DocTrail"
          className="h-8 w-8 shrink-0 rounded-lg object-contain shadow-sm"
        />
        {!collapsed && (
          <span className="sidebar-brand-text text-[18px] font-bold tracking-tight text-white">
            DocTrail
          </span>
        )}
      </div>

      {/* Primary + Secondary navigation */}
      <nav
        aria-label="Main Navigation"
        className="sidebar-scroll flex-1 overflow-y-auto px-3 py-1"
      >
        <ul className="space-y-1">{PRIMARY_LINKS.map(renderLink)}</ul>

        <div className="sidebar-divider my-3.5 mx-2 border-t border-[#23232c]" />

        <ul className="space-y-1">{SECONDARY_LINKS.map(renderLink)}</ul>
      </nav>

      {/* Bottom Settings + Collapse + quiet connection dot */}
      <div className="sidebar-divider border-t border-[#23232c] px-3 py-3 space-y-1">
        <button
          type="button"
          title={collapsed ? "Settings" : undefined}
          onClick={() => onSelectSection("settings")}
          className={cn(
            "group relative flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-left text-[14px] transition-all duration-150",
            collapsed && "justify-center px-0",
            isSettingsActive
              ? "sidebar-item-active bg-[#24242c] font-medium text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]"
              : "sidebar-item-idle text-[#8e909e] hover:bg-[#1c1c23] hover:text-white"
          )}
        >
          {isSettingsActive && !collapsed ? (
            <span className="flex h-4 w-4 shrink-0 items-center justify-center">
              <span className="h-1.5 w-1.5 rounded-full bg-[#1a6df5] shadow-[0_0_8px_rgba(26,109,245,0.9)]" />
            </span>
          ) : (
            <Settings
              className={cn(
                "h-4 w-4 shrink-0 transition-colors",
                isSettingsActive
                  ? "text-[#1a6df5]"
                  : "sidebar-icon-idle text-[#636574] group-hover:text-[#b4b6c4]"
              )}
            />
          )}
          {!collapsed && <span>Settings</span>}
        </button>

        <div
          className={cn(
            "flex items-center justify-between px-3.5 pt-1.5",
            collapsed && "flex-col justify-center gap-1 px-0"
          )}
        >
          {!collapsed && (
            <span className="sidebar-muted inline-flex items-center gap-2 text-xs text-[#8e909e]">
              <span
                className={cn(
                  "h-1.5 w-1.5 rounded-full",
                  isOnline ? "bg-emerald-500" : "bg-amber-500"
                )}
              />
              {isOnline ? "Online" : "Offline"}
            </span>
          )}
          <div className="flex items-center gap-0.5">
            <button
              type="button"
              onClick={toggleTheme}
              title={
                theme === "dark"
                  ? "Switch to Light Mode"
                  : "Switch to Dark Mode"
              }
              aria-label={
                theme === "dark"
                  ? "Switch to Light Mode"
                  : "Switch to Dark Mode"
              }
              className="sidebar-utility-btn rounded-lg p-1.5 text-[#8e909e] transition-colors hover:bg-[#1c1c23] hover:text-white"
            >
              {theme === "dark" ? (
                <Sun className="h-4 w-4 text-amber-500" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </button>
            <button
              type="button"
              onClick={() => setCollapsed((prev) => !prev)}
              title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
              className="sidebar-utility-btn rounded-lg p-1.5 text-[#636574] transition-colors hover:bg-[#1c1c23] hover:text-white"
            >
              {collapsed ? (
                <ChevronsRight className="h-4 w-4" />
              ) : (
                <ChevronsLeft className="h-4 w-4" />
              )}
            </button>
          </div>
        </div>
      </div>
    </aside>
  );
}
