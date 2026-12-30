export interface DocumentRecord {
  id: string;
  prNumber: string;
  controlYear: number;
  controlMonth: number;
  sequenceNumber: number;
  requestingOffice: string;
  particulars: string;
  amount: number | null;
  barcodeValue: string;
  sourceSheetId: string | null;
  sourceTabName: string | null;
  sourceRowReference: string | null;
  lastSyncedAt: string | null;
  currentLocationId: string | null;
  currentLocationName: string;
  currentHolderId: string | null;
  currentHolderName: string;
  status: "pending" | "in" | "out" | "completed" | "archived" | "attention";
  registeredBy: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface MovementLogRecord {
  id: string;
  documentId: string;
  movementType: "IN" | "OUT" | "CORRECTION" | "VOID";
  origin: string;
  destination: string;
  releasedBy: string;
  receivedBy: string;
  remarks: string | null;
  recordedBy: string;
  isVoided: boolean;
  correctsMovementId: string | null;
  createdAt: string;
}

export interface MovementHistoryItem extends MovementLogRecord {
  prNumber: string;
  requestingOffice: string;
}

export interface DocumentDetail {
  document: DocumentRecord;
  movements: MovementLogRecord[];
  printCount: number;
}

export interface RegisterDocumentInput {
  prNumber: string;
  requestingOffice: string;
  particulars: string;
  amount?: number | null;
  initialLocation?: string;
  initialHolder?: string;
  registeredBy?: string;
}

export interface RegisterDocumentResult {
  created: boolean;
  duplicate: boolean;
  document: DocumentRecord;
  message: string;
}

export interface ListDocumentsQuery {
  search?: string;
  controlYear?: number;
  controlMonth?: number;
  status?: string;
  location?: string;
  dateFrom?: string;
  dateTo?: string;
  sortBy?: "prNumber" | "requestingOffice" | "amount" | "status" | "updatedAt" | "createdAt";
  sortDir?: "asc" | "desc";
  page?: number;
  pageSize?: number;
}

export interface PagedDocuments {
  items: DocumentRecord[];
  total: number;
  page: number;
  pageSize: number;
}

export interface RecordMovementInput {
  documentId: string;
  movementType: "IN" | "OUT";
  origin: string;
  destination: string;
  releasedBy: string;
  receivedBy: string;
  remarks?: string;
  recordedBy: string;
}

export interface VoidMovementInput {
  movementId: string;
  reason: string;
  correctedBy: string;
}

export interface ArchiveYearSummary {
  controlYear: number;
  totalDocuments: number;
  currentlyOut: number;
  receivedIn: number;
  pending: number;
}

export interface DashboardSummary {
  totalDocuments: number;
  currentlyOut: number;
  receivedReturned: number;
  pendingInProcess: number;
  recentlyUpdated: number;
  documentsOutside: DocumentRecord[];
  latestRegistered: DocumentRecord[];
  recentMovements: MovementHistoryItem[];
}
