import { invoke } from "@tauri-apps/api/core";
import { isTauriRuntime } from "@/services/tauri";
import type {
  AutoSyncSummary,
  DriveSpreadsheetItem,
  GoogleAuthStatus,
  GoogleSheetSourceSummary,
  GoogleSheetsMapping,
  GoogleSheetsSource,
  SpreadsheetTabsInfo,
  SyncChangeReviewItem,
  SyncExecutionResult,
  SyncLogRecord,
} from "@/types/googleSheets";

export async function getGoogleAuthStatus(): Promise<GoogleAuthStatus> {
  if (!isTauriRuntime()) {
    return {
      hasClientConfig: false,
      connected: false,
      email: null,
      expiresAt: null,
    };
  }
  return invoke<GoogleAuthStatus>("get_google_auth_status");
}

export async function saveGoogleOAuthClient(
  clientId: string,
  clientSecret: string
): Promise<GoogleAuthStatus> {
  return invoke<GoogleAuthStatus>("save_google_oauth_client", {
    clientId,
    clientSecret,
  });
}

export async function connectGoogleAccount(): Promise<GoogleAuthStatus> {
  return invoke<GoogleAuthStatus>("connect_google_account");
}

export async function disconnectGoogleAccount(): Promise<GoogleAuthStatus> {
  return invoke<GoogleAuthStatus>("disconnect_google_account");
}

export async function listDriveSpreadsheets(): Promise<DriveSpreadsheetItem[]> {
  if (!isTauriRuntime()) return [];
  return invoke<DriveSpreadsheetItem[]>("list_drive_spreadsheets");
}

export async function fetchSpreadsheetTabs(
  spreadsheetIdOrUrl: string
): Promise<SpreadsheetTabsInfo> {
  return invoke<SpreadsheetTabsInfo>("fetch_spreadsheet_tabs", {
    spreadsheetIdOrUrl,
  });
}

export async function registerGoogleSheetSource(input: {
  spreadsheetIdOrUrl: string;
  displayName: string;
  controlYear: number;
  status?: "active" | "archived" | "future";
  defaultTabName?: string;
}): Promise<GoogleSheetsSource> {
  return invoke<GoogleSheetsSource>("register_google_sheet_source", { input });
}

export async function updateGoogleSheetSourceStatus(
  sourceId: string,
  status: "active" | "archived" | "future"
): Promise<void> {
  await invoke("update_google_sheet_source_status", { sourceId, status });
}

export async function listGoogleSheetSources(): Promise<
  GoogleSheetSourceSummary[]
> {
  if (!isTauriRuntime()) return [];
  return invoke<GoogleSheetSourceSummary[]>("list_google_sheet_sources");
}

export async function saveGoogleSheetMapping(input: {
  sourceId: string;
  tabName: string;
  headerRow: number;
  dataStartRow: number;
  prNumberCol: string;
  requestingOfficeCol?: string;
  particularsCol?: string;
  amountCol?: string;
  dateCol?: string;
  statusCol?: string;
  remarksCol?: string;
}): Promise<GoogleSheetsMapping> {
  return invoke<GoogleSheetsMapping>("save_google_sheet_mapping", { input });
}

export async function syncGoogleSheetSource(
  sourceId: string,
  triggeredBy?: string
): Promise<SyncExecutionResult> {
  return invoke<SyncExecutionResult>("sync_google_sheet_source", {
    sourceId,
    triggeredBy: triggeredBy ?? "BAC Staff",
  });
}

export async function syncAllActiveSources(): Promise<AutoSyncSummary | null> {
  if (!isTauriRuntime()) return null;
  return invoke<AutoSyncSummary>("sync_all_active_sources");
}

export async function openSpreadsheetInBrowser(
  spreadsheetId: string
): Promise<void> {
  if (!isTauriRuntime()) {
    window.open(
      `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`,
      "_blank",
      "noopener,noreferrer"
    );
    return;
  }
  await invoke("open_spreadsheet_in_browser", { spreadsheetId });
}

export async function listPendingChangeReviews(): Promise<
  SyncChangeReviewItem[]
> {
  if (!isTauriRuntime()) return [];
  return invoke<SyncChangeReviewItem[]>("list_pending_change_reviews");
}

export async function resolveChangeReview(
  reviewId: string,
  action: "approve" | "reject",
  reviewedBy?: string
): Promise<void> {
  await invoke("resolve_change_review", {
    reviewId,
    action,
    reviewedBy: reviewedBy ?? "BAC Administrator",
  });
}

export async function listSyncLogs(params?: {
  sourceId?: string;
  limit?: number;
}): Promise<SyncLogRecord[]> {
  if (!isTauriRuntime()) return [];
  return invoke<SyncLogRecord[]>("list_sync_logs", {
    sourceId: params?.sourceId ?? null,
    limit: params?.limit ?? 50,
  });
}
