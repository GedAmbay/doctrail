import type { ReactNode } from "react";
import { Sidebar } from "@/components/layout/Sidebar";
import { Header } from "@/components/layout/Header";
import { NAV_ITEMS, type AppStatus, type NavSectionId } from "@/types/navigation";

interface AppShellProps {
  activeSection: NavSectionId;
  onSelectSection: (section: NavSectionId) => void;
  isOnline: boolean;
  appStatus: AppStatus | null;
  children: ReactNode;
}

export function AppShell({
  activeSection,
  onSelectSection,
  isOnline,
  appStatus,
  children,
}: AppShellProps) {
  const currentItem =
    NAV_ITEMS.find((item) => item.id === activeSection) ?? NAV_ITEMS[0];

  return (
    <div className="flex h-screen overflow-hidden bg-[#f4f6f9]">
      <Sidebar
        activeSection={activeSection}
        onSelectSection={onSelectSection}
      />
      <div className="flex min-w-0 flex-1 flex-col">
        <Header
          currentItem={currentItem}
          isOnline={isOnline}
          appStatus={appStatus}
        />
        <main className="flex-1 overflow-y-auto p-6">{children}</main>
      </div>
    </div>
  );
}
