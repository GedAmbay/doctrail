import type { DocumentRecord, MovementHistoryItem } from "@/types/documents";

export interface CountBucket {
  label: string;
  count: number;
}

export interface OfficeMonthBucket {
  office: string;
  year: number;
  month: number;
  count: number;
}

export interface OfficeTurnaround {
  office: string;
  holdingNow: number;
  avgDaysToReturn: number | null;
  completedTrips: number;
}

export interface ReportsSummary {
  byYear: CountBucket[];
  byOffice: CountBucket[];
  byOfficeMonth: OfficeMonthBucket[];
  byLocation: CountBucket[];
  byStatus: CountBucket[];
  documentsOutside: DocumentRecord[];
  outsideRemarks: Record<string, string>;
  movementsInRange: MovementHistoryItem[];
  turnaroundByOffice: OfficeTurnaround[];
}

export interface UserRecord {
  id: string;
  username: string;
  fullName: string;
  role: "admin" | "employee";
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AuditLogRecord {
  id: string;
  entityType: string;
  entityId: string;
  action: string;
  actor: string;
  details: string | null;
  createdAt: string;
}

export interface LocationRecord {
  id: string;
  name: string;
  code: string | null;
  locationType: "bac_office" | "requesting_office" | "destination" | "office";
  isDefault: boolean;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface BackupFileInfo {
  fileName: string;
  fullPath: string;
  sizeBytes: number;
  modifiedAt: string;
}

export interface BackupOperationResult {
  success: boolean;
  backupPath: string;
  sizeBytes: number;
  integrityOk: boolean;
  message: string;
}

export interface RestoreOperationResult {
  success: boolean;
  safetyBackupPath: string;
  message: string;
}
