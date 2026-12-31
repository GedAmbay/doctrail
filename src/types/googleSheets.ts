export interface GoogleAuthStatus {
  hasClientConfig: boolean;
  connected: boolean;
  email: string | null;
  expiresAt: string | null;
}

export interface DriveSpreadsheetItem {
  spreadsheetId: string;
  name: string;
  modifiedTime: string | null;
}

export interface SpreadsheetTabsInfo {
  spreadsheetId: string;
  title: string;
  tabs: string[];
}

export interface GoogleSheetsSource {
  id: string;
  spreadsheetId: string;
  displayName: string;
  controlYear: number;
  status: "active" | "archived" | "future";
  defaultTabName: string | null;
  lastSyncedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface GoogleSheetsMapping {
  id: string;
  sourceId: string;
  tabName: string;
  headerRow: number;
  dataStartRow: number;
  prNumberCol: string;
  requestingOfficeCol: string | null;
  particularsCol: string | null;
  amountCol: string | null;
  dateCol: string | null;
  statusCol: string | null;
  remarksCol: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface GoogleSheetSourceSummary {
  source: GoogleSheetsSource;
  importedCount: number;
  activeMapping: GoogleSheetsMapping | null;
}

export interface SyncLogRecord {
  id: string;
  sourceId: string | null;
  spreadsheetId: string | null;
  tabName: string | null;
  startedAt: string;
  completedAt: string | null;
  status: "running" | "success" | "partial" | "failed" | "offline";
  recordsScanned: number;
  recordsImported: number;
  duplicatesDetected: number;
  changesFlagged: number;
  errorMessage: string | null;
  triggeredBy: string | null;
}

export interface SyncExecutionResult {
  syncLog: SyncLogRecord;
  offline: boolean;
  message: string;
}

export interface AutoSyncSummary {
  syncedSources: number;
  totalImported: number;
  totalChangesFlagged: number;
  offline: boolean;
  skippedUnauthenticated: boolean;
  syncedAt: string;
}

export interface SyncChangeReviewItem {
  id: string;
  documentId: string;
  sourceId: string | null;
  syncLogId: string | null;
  prNumber: string;
  sourceRowReference: string | null;
  incomingRequestingOffice: string;
  incomingParticulars: string;
  incomingAmount: number | null;
  currentRequestingOffice: string;
  currentParticulars: string;
  currentAmount: number | null;
  status: "pending" | "approved" | "rejected";
  reviewedBy: string | null;
  reviewedAt: string | null;
  createdAt: string;
}
