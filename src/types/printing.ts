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
