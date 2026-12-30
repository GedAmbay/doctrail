import { invoke } from "@tauri-apps/api/core";
import type { AppStatus, DatabaseHealth } from "@/types/navigation";

export function isTauriRuntime(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

export async function getAppStatus(): Promise<AppStatus> {
  if (!isTauriRuntime()) {
    return {
      appName: "DocTrail",
      version: "0.1.0",
      databaseReady: false,
      databasePath: "%APPDATA%\\DocTrail\\database\\doctrail.db",
      schemaVersion: 1,
      integrityOk: true,
      offlineModeSupported: true,
    };
  }

  return invoke<AppStatus>("get_app_status");
}

export async function getDatabaseHealth(): Promise<DatabaseHealth | null> {
  if (!isTauriRuntime()) {
    return null;
  }

  return invoke<DatabaseHealth>("get_database_health");
}
