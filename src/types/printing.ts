import type { DocumentRecord } from "@/types/documents";

export interface TrackingSlipSettings {
  officeName: string;
  heading: string;
  paperSize: string;
  showAmount: boolean;
  movementRows: number;
  footerNote: string;
  defaultPrinterName: string;
}

export interface TrackingSlipData {
  document: DocumentRecord;
  barcodeSvg: string;
  nextPrintType: "Original" | "Reprint";
  previousPrintCount: number;
  settings: TrackingSlipSettings;
}

export interface WindowsPrinterInfo {
  name: string;
  isDefault: boolean;
  status: string;
  driverName: string;
}

export interface PrintLogItem {
  id: string;
  documentId: string;
  prNumber: string;
  requestingOffice: string;
  printedAt: string;
  printedBy: string;
  printerName: string;
  printType: "Original" | "Reprint";
  printResult: "success" | "failed" | "cancelled";
  errorMessage: string | null;
}

export interface DirectPrintResult {
  success: boolean;
  printedCount: number;
  printerName: string;
  message: string;
}
