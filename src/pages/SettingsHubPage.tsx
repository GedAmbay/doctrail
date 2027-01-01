import { useState } from "react";
import { SettingsPage } from "@/pages/SettingsPage";
import { UserManagementPage } from "@/pages/UserManagementPage";
import { BackupRestorePage } from "@/pages/BackupRestorePage";

type SettingsTab = "general" | "users" | "backup";

interface SettingsHubPageProps {
  initialTab?: SettingsTab;
}

const TABS: { id: SettingsTab; label: string }[] = [
  { id: "general", label: "General & Offices" },
  { id: "users", label: "Users & Audit" },
  { id: "backup", label: "Backup & Restore" },
];

export function SettingsHubPage({
  initialTab = "general",
}: SettingsHubPageProps) {
  const [tab, setTab] = useState<SettingsTab>(initialTab);

  return (
    <div className="space-y-5">
      <div className="flex gap-6 border-b border-[#e6e8ee]">
        {TABS.map((t) => {
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`border-b-2 pb-3 text-sm font-semibold transition-colors ${
                active
                  ? "border-[#141418] text-[#141418] dark:border-[#f1f3f7]"
                  : "border-transparent text-[#8c909c] hover:text-[#141418]"
              }`}
            >
              {t.label}
            </button>
          );
        })}
      </div>

      {tab === "general" && <SettingsPage />}
      {tab === "users" && <UserManagementPage />}
      {tab === "backup" && <BackupRestorePage />}
    </div>
  );
}
