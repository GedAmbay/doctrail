import { invoke } from "@tauri-apps/api/core";
import { isTauriRuntime } from "@/services/tauri";
import type {
  ArchiveYearSummary,
  DashboardSummary,
  DocumentDetail,
  DocumentRecord,
  ListDocumentsQuery,
  MovementHistoryItem,
  PagedDocuments,
  RecordMovementInput,
  RegisterDocumentInput,
  RegisterDocumentResult,
  VoidMovementInput,
} from "@/types/documents";

function ensureDesktopRuntime(): void {
  if (!isTauriRuntime()) {
    throw new Error(
      "SQLite operations require the DocTrail desktop application (run via `npm run tauri dev`)."
    );
  }
}

export async function registerDocument(
  input: RegisterDocumentInput
): Promise<RegisterDocumentResult> {
  ensureDesktopRuntime();
  return invoke<RegisterDocumentResult>("register_document", { input });
}

export async function listDocuments(
  query: ListDocumentsQuery = {}
): Promise<PagedDocuments> {
  if (!isTauriRuntime()) {
    return { items: [], total: 0, page: 1, pageSize: 20 };
  }
  return invoke<PagedDocuments>("list_documents", { query });
}

export async function getDocumentDetail(
  documentId: string
): Promise<DocumentDetail> {
  ensureDesktopRuntime();
  return invoke<DocumentDetail>("get_document_detail", { documentId });
}

export async function findDocumentByBarcode(
  code: string
): Promise<DocumentRecord | null> {
  if (!isTauriRuntime()) {
    return null;
  }
  return invoke<DocumentRecord | null>("find_document_by_barcode", { code });
}

export async function recordMovement(
  input: RecordMovementInput
): Promise<DocumentDetail> {
  ensureDesktopRuntime();
  return invoke<DocumentDetail>("record_movement", { input });
}

export async function voidMovement(
  input: VoidMovementInput
): Promise<DocumentDetail> {
  ensureDesktopRuntime();
  return invoke<DocumentDetail>("void_movement", { input });
}

export async function listMovementHistory(params?: {
  search?: string;
  movementType?: string;
  limit?: number;
}): Promise<MovementHistoryItem[]> {
  if (!isTauriRuntime()) {
    return [];
  }
  return invoke<MovementHistoryItem[]>("list_movement_history", {
    search: params?.search ?? null,
    movementType: params?.movementType ?? null,
    limit: params?.limit ?? 100,
  });
}

export async function listArchiveYears(): Promise<ArchiveYearSummary[]> {
  if (!isTauriRuntime()) {
    return [];
  }
  return invoke<ArchiveYearSummary[]>("list_archive_years");
}

export async function getDashboardSummary(): Promise<DashboardSummary | null> {
  if (!isTauriRuntime()) {
    return null;
  }
  return invoke<DashboardSummary>("get_dashboard_summary");
}

export function formatCurrency(amount: number | null): string {
  if (amount === null || Number.isNaN(amount)) return "—";
  return new Intl.NumberFormat("en-PH", {
    style: "currency",
    currency: "PHP",
    minimumFractionDigits: 2,
  }).format(amount);
}

export function formatDateTime(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("en-PH", {
    year: "numeric",
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function exportDocumentsToCsv(
  documents: DocumentRecord[],
  filename = "doctrail-documents.csv"
): void {
  const headers = [
    "PR Number",
    "Control Year",
    "Control Month",
    "Requesting Office",
    "Particulars",
    "Amount",
    "Current Location",
    "Current Holder",
    "Status",
    "Source Sheet ID",
    "Last Updated",
  ];

  const escapeCsv = (val: string | number | null | undefined) => {
    const str = val === null || val === undefined ? "" : String(val);
    if (/[",\n]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const rows = documents.map((d) =>
    [
      d.prNumber,
      d.controlYear,
      d.controlMonth,
      d.requestingOffice,
      d.particulars,
      d.amount ?? "",
      d.currentLocationName,
      d.currentHolderName,
      d.status.toUpperCase(),
      d.sourceSheetId ?? "Manual",
      d.updatedAt,
    ]
      .map(escapeCsv)
      .join(",")
  );

  const csv = [headers.join(","), ...rows].join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}
