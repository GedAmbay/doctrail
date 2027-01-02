import { useEffect, useState } from "react";
import { Copy, Minus, Printer, ScanBarcode, Square, X } from "lucide-react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { isTauriRuntime } from "@/services/tauri";
import type { UserRecord } from "@/types/admin";
import type { AppStatus, NavItem, NavSectionId } from "@/types/navigation";

interface HeaderProps {
  currentItem: NavItem;
  onSelectSection: (section: NavSectionId) => void;
  isOnline: boolean;
  appStatus: AppStatus | null;
  currentUser: UserRecord;
}

function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

function getTodayLabel(): string {
  return new Date().toLocaleDateString("en-PH", {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  });
}

export function Header({
  currentItem,
  onSelectSection,
  isOnline,
  appStatus,
  currentUser,
}: HeaderProps) {
  const [maximized, setMaximized] = useState(true);
  const inDesktop = isTauriRuntime();

  useEffect(() => {
    if (!inDesktop) return;
    const win = getCurrentWindow();
    let unlisten: (() => void) | undefined;

    win
      .isMaximized()
      .then(setMaximized)
      .catch(() => {});

    win
      .onResized(() => {
        win
          .isMaximized()
          .then(setMaximized)
          .catch(() => {});
      })
      .then((fn) => {
        unlisten = fn;
      })
      .catch(() => {});

    return () => {
      unlisten?.();
    };
  }, [inDesktop]);

  const isDashboard = currentItem.id === "dashboard";
  const firstName = currentUser.fullName.trim().split(/\s+/)[0] || "";

  const displayTitle = isDashboard
    ? firstName
      ? `${getGreeting()}, ${firstName}`
      : getGreeting()
    : currentItem.id === "tracking-slip-printing" ||
        currentItem.id === "movement-history"
      ? "Documents"
      : currentItem.id === "user-management" ||
          currentItem.id === "backup-restore"
        ? "Settings"
        : currentItem.label;

  return (
    <header
      data-tauri-drag-region
      className="no-print flex shrink-0 items-start justify-between px-6 pt-4 pb-3 select-none"
    >
      <div data-tauri-drag-region className="min-w-0 pt-1">
        <h1
          className={`truncate font-bold tracking-tight text-[#141418] ${
            isDashboard ? "text-[32px] leading-tight" : "text-[26px]"
          }`}
        >
          {displayTitle}
        </h1>
        {isDashboard && (
          <p className="mt-1 text-sm font-medium text-[#757a88]">
            {getTodayLabel()}
          </p>
        )}
      </div>

      <div className="flex items-center gap-2.5 pt-1">
        <div id="dt-header-actions" className="flex items-center gap-2.5" />
        {isDashboard && (
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => onSelectSection("tracking-slip-printing")}
              className="inline-flex h-9 items-center gap-2 rounded-full border border-[#e6e8ee] bg-white px-4 text-sm font-medium text-[#525560] shadow-[0_1px_2px_rgba(0,0,0,0.02)] transition hover:bg-[#f7f8fa]"
            >
              <Printer className="h-4 w-4 text-[#8c909c]" />
              Print Slip
            </button>
            <button
              type="button"
              onClick={() => onSelectSection("scan-barcode")}
              className="inline-flex h-9 items-center gap-2 rounded-full bg-[#141418] px-4 text-sm font-medium text-white shadow-xs transition hover:bg-[#24242c]"
            >
              <ScanBarcode className="h-4 w-4" />
              Scan Barcode
            </button>
          </div>
        )}
        {!isOnline && (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-3.5 py-1.5 text-xs font-medium text-amber-700 ring-1 ring-amber-200/70">
            <span className="h-2 w-2 rounded-full bg-amber-500" />
            Offline Mode
          </span>
        )}
        {appStatus && !appStatus.integrityOk && (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-50 px-3.5 py-1.5 text-xs font-medium text-rose-700 ring-1 ring-rose-200/70">
            <span className="h-2 w-2 rounded-full bg-rose-500" />
            Database Issue
          </span>
        )}

        {inDesktop && (
          <div className="flex items-center gap-0.5 pl-2">
            <button
              type="button"
              title="Minimize"
              onClick={() => void getCurrentWindow().minimize()}
              className="flex h-8 w-9 items-center justify-center rounded-lg text-[#6b7080] transition-colors hover:bg-[#eceef2] hover:text-[#141418]"
            >
              <Minus className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              title={maximized ? "Restore" : "Maximize"}
              onClick={() => void getCurrentWindow().toggleMaximize()}
              className="flex h-8 w-9 items-center justify-center rounded-lg text-[#6b7080] transition-colors hover:bg-[#eceef2] hover:text-[#141418]"
            >
              {maximized ? (
                <Copy className="h-3 w-3" />
              ) : (
                <Square className="h-3 w-3" />
              )}
            </button>
            <button
              type="button"
              title="Close"
              onClick={() => void getCurrentWindow().close()}
              className="flex h-8 w-9 items-center justify-center rounded-lg text-[#6b7080] transition-colors hover:bg-rose-500 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}
      </div>
    </header>
  );
}
