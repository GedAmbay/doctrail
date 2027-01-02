import { invoke } from "@tauri-apps/api/core";
import { isTauriRuntime } from "@/services/tauri";
import type {
  AuditLogRecord,
  BackupFileInfo,
  BackupOperationResult,
  LocationRecord,
  ReportsSummary,
  RestoreOperationResult,
  UserRecord,
} from "@/types/admin";

export async function getReportsSummary(params?: {
  dateFrom?: string;
  dateTo?: string;
}): Promise<ReportsSummary> {
  if (!isTauriRuntime()) {
    return {
      byYear: [],
      byOffice: [],
      byOfficeMonth: [],
      byLocation: [],
      byStatus: [],
      documentsOutside: [],
      outsideRemarks: {},
      movementsInRange: [],
      turnaroundByOffice: [],
    };
  }
  return invoke<ReportsSummary>("get_reports_summary", {
    dateFrom: params?.dateFrom || null,
    dateTo: params?.dateTo || null,
  });
}

export async function listUsers(): Promise<UserRecord[]> {
  if (!isTauriRuntime()) return [];
  return invoke<UserRecord[]>("list_users");
}

export async function createUser(input: {
  username: string;
  fullName: string;
  role: "admin" | "employee";
  password: string;
  actor?: string;
}): Promise<UserRecord> {
  return invoke<UserRecord>("create_user", { input });
}

export async function toggleUserActive(
  userId: string,
  isActive: boolean,
  actor?: string
): Promise<void> {
  await invoke("toggle_user_active", { userId, isActive, actor: actor ?? null });
}

export async function resetUserPassword(
  userId: string,
  newPassword: string,
  actor?: string
): Promise<void> {
  await invoke("reset_user_password", {
    userId,
    newPassword,
    actor: actor ?? null,
  });
}

export async function listAuditLogs(limit = 100): Promise<AuditLogRecord[]> {
  if (!isTauriRuntime()) return [];
  return invoke<AuditLogRecord[]>("list_audit_logs", { limit });
}

export async function pruneAuditLogs(olderThanDays = 90): Promise<number> {
  if (!isTauriRuntime()) return 0;
  return invoke<number>("prune_audit_logs", { olderThanDays });
}

export async function listAppLocations(): Promise<LocationRecord[]> {
  if (!isTauriRuntime()) return [];
  return invoke<LocationRecord[]>("list_app_locations");
}

export async function createAppLocation(input: {
  name: string;
  code?: string;
  locationType?: "bac_office" | "requesting_office" | "destination" | "office";
}): Promise<LocationRecord> {
  return invoke<LocationRecord>("create_app_location", { input });
}

export async function deleteAppLocation(locationId: string): Promise<void> {
  await invoke("delete_app_location", { locationId });
}

export async function listBacStaff(): Promise<string[]> {
  if (!isTauriRuntime()) return [];
  return invoke<string[]>("list_bac_staff");
}

export async function addBacStaff(name: string): Promise<string[]> {
  return invoke<string[]>("add_bac_staff", { name });
}

export async function removeBacStaff(name: string): Promise<string[]> {
  return invoke<string[]>("remove_bac_staff", { name });
}

export async function getAutoBackupEnabled(): Promise<boolean> {
  if (!isTauriRuntime()) return true;
  return invoke<boolean>("get_auto_backup_enabled");
}

export async function setAutoBackupEnabled(enabled: boolean): Promise<boolean> {
  if (!isTauriRuntime()) return enabled;
  return invoke<boolean>("set_auto_backup_enabled", { enabled });
}

export async function getBackupsDirectory(): Promise<string> {
  if (!isTauriRuntime()) return "%APPDATA%\\DocTrail\\backups";
  return invoke<string>("get_backups_directory");
}

export async function listBackups(): Promise<BackupFileInfo[]> {
  if (!isTauriRuntime()) return [];
  return invoke<BackupFileInfo[]>("list_backups");
}

export async function createManualBackup(params?: {
  customDir?: string;
  actor?: string;
}): Promise<BackupOperationResult> {
  return invoke<BackupOperationResult>("create_manual_backup", {
    customDir: params?.customDir || null,
    actor: params?.actor ?? "BAC Administrator",
  });
}

export async function restoreFromBackup(
  backupFilePath: string,
  actor?: string
): Promise<RestoreOperationResult> {
  return invoke<RestoreOperationResult>("restore_from_backup", {
    backupFilePath,
    actor: actor ?? "BAC Administrator",
  });
}
