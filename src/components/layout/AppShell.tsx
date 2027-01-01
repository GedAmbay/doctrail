import type { ReactNode } from "react";
import { Sidebar } from "@/components/layout/Sidebar";
import { Header } from "@/components/layout/Header";
import type { UserRecord } from "@/types/admin";
import { NAV_ITEMS, type AppStatus, type NavSectionId } from "@/types/navigation";

interface AppShellProps {
  activeSection: NavSectionId;
  onSelectSection: (section: NavSectionId) => void;
  isOnline: boolean;
  appStatus: AppStatus | null;
  currentUser: UserRecord;
  onLogout: () => void;
  children: ReactNode;
}

export function AppShell({
  activeSection,
  onSelectSection,
  isOnline,
  appStatus,
  currentUser,
  onLogout,
  children,
}: AppShellProps) {
  const currentItem =
    NAV_ITEMS.find((item) => item.id === activeSection) ?? NAV_ITEMS[0];

  return (
    <div className="flex h-screen overflow-hidden bg-[#f5f6f8] p-2.5 gap-2.5">
      <Sidebar
        activeSection={activeSection}
        onSelectSection={onSelectSection}
        isOnline={isOnline}
        currentUser={currentUser}
        onLogout={onLogout}
      />
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden rounded-2xl bg-[#f5f6f8]">
        <Header
          currentItem={currentItem}
          onSelectSection={onSelectSection}
          isOnline={isOnline}
          appStatus={appStatus}
          currentUser={currentUser}
        />
        <main className="flex-1 overflow-y-auto px-6 pb-6 pt-2">
          <div className="w-full">{children}</div>
        </main>
      </div>
    </div>
  );
}
