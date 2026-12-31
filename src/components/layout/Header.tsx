import { ArrowUpLeft } from "lucide-react";
import type { AppStatus, NavItem } from "@/types/navigation";

interface HeaderProps {
  currentItem: NavItem;
  isOnline: boolean;
  appStatus: AppStatus | null;
}

export function Header({ currentItem, isOnline, appStatus }: HeaderProps) {
  const displayTitle =
    currentItem.id === "tracking-slip-printing" ||
    currentItem.id === "movement-history"
      ? "Documents"
      : currentItem.id === "user-management" ||
          currentItem.id === "backup-restore"
        ? "Settings"
        : currentItem.label;

  return (
    <header className="flex shrink-0 items-end justify-between px-6 pt-5 pb-3">
      <div className="min-w-0">
        <div className="mb-1 flex items-center gap-1.5 text-xs font-medium text-[#757a88]">
          <ArrowUpLeft className="h-3.5 w-3.5 text-[#141418]" />
          <span>{currentItem.group}</span>
        </div>
        <h1 className="truncate text-[26px] font-bold tracking-tight text-[#141418]">
          {displayTitle}
        </h1>
      </div>

      <div className="flex items-center gap-3 text-sm">
        {!isOnline && (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-3.5 py-1.5 text-xs font-medium text-amber-700 ring-1 ring-amber-200/70">
            <span className="h-2 w-2 rounded-full bg-amber-500" />
            Offline Mode
          </span>
        )}
        {appStatus && !appStatus.integrityOk && (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-50 px-3.5 py-1.5 text-xs font-medium text-[#1a6df5] ring-1 ring-rose-200/70">
            <span className="h-2 w-2 rounded-full bg-[#1a6df5]" />
            Database Issue
          </span>
        )}
      </div>
    </header>
  );
}
