import { Wifi, WifiOff, Database } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import type { AppStatus, NavItem } from "@/types/navigation";

interface HeaderProps {
  currentItem: NavItem;
  isOnline: boolean;
  appStatus: AppStatus | null;
}

export function Header({ currentItem, isOnline, appStatus }: HeaderProps) {
  return (
    <header className="flex h-16 shrink-0 items-center justify-between border-b border-slate-200 bg-white px-6">
      <div className="min-w-0">
        <h1 className="truncate text-lg font-semibold text-slate-900">
          {currentItem.label}
        </h1>
        <p className="truncate text-xs text-slate-500">
          {currentItem.description}
        </p>
      </div>

      <div className="flex items-center gap-3">
        <Badge
          variant={
            appStatus?.databaseReady
              ? appStatus.integrityOk
                ? "in"
                : "attention"
              : "pending"
          }
        >
          <Database className="h-3.5 w-3.5" />
          {appStatus?.databaseReady
            ? `SQLite v${appStatus.schemaVersion} · ${appStatus.integrityOk ? "Healthy" : "Check Required"}`
            : "Browser Preview"}
        </Badge>

        <Badge
          variant={isOnline ? "in" : "out"}
          className="cursor-default"
        >
          {isOnline ? (
            <>
              <Wifi className="h-3.5 w-3.5" />
              Online · Sync Ready
            </>
          ) : (
            <>
              <WifiOff className="h-3.5 w-3.5" />
              Offline · Local Mode
            </>
          )}
        </Badge>
      </div>
    </header>
  );
}
