import { invoke } from "@tauri-apps/api/core";
import { isTauriRuntime } from "@/services/tauri";
import type {
  DirectPrintResult,
  PrintLogItem,
  TrackingSlipData,
  TrackingSlipSettings,
  WindowsPrinterInfo,
} from "@/types/printing";

export async function getTrackingSlipData(
  documentId: string
): Promise<TrackingSlipData> {
  if (!isTauriRuntime()) {
    throw new Error("Tracking slip generation requires the DocTrail desktop app.");
  }
  return invoke<TrackingSlipData>("get_tracking_slip_data", { documentId });
}

export async function getTrackingSlipSettings(): Promise<TrackingSlipSettings> {
  if (!isTauriRuntime()) {
    return {
      officeName: "Bids and Awards Committee (BAC) Office",
      heading: "DOCUMENT TRACKING SLIP",
      paperSize: "A4",
      showAmount: true,
      movementRows: 8,
      footerNote:
        "Attach this slip to the Purchase Request folder. Scan the barcode on every IN/OUT handover.",
      defaultPrinterName: "",
    };
  }
  return invoke<TrackingSlipSettings>("get_tracking_slip_settings");
}

export async function saveTrackingSlipSettings(
  settings: TrackingSlipSettings
): Promise<TrackingSlipSettings> {
  if (!isTauriRuntime()) {
    return settings;
  }
  return invoke<TrackingSlipSettings>("save_tracking_slip_settings", {
    settings,
  });
}

export async function listWindowsPrinters(): Promise<WindowsPrinterInfo[]> {
  if (!isTauriRuntime()) {
    return [];
  }
  return invoke<WindowsPrinterInfo[]>("list_windows_printers");
}

export async function directPrintTrackingSlips(input: {
  documentIds: string[];
  printerName: string;
  printedBy: string;
}): Promise<DirectPrintResult> {
  if (!isTauriRuntime()) {
    throw new Error("Direct Windows printing requires the DocTrail desktop app.");
  }
  return invoke<DirectPrintResult>("direct_print_tracking_slips", { input });
}

export async function recordPrintLog(input: {
  documentId: string;
  printedBy: string;
  printerName: string;
  printResult?: "success" | "failed" | "cancelled";
  errorMessage?: string | null;
}): Promise<void> {
  if (!isTauriRuntime()) return;
  await invoke("record_print_log", { input });
}

export async function listPrintLogs(params?: {
  documentId?: string;
  limit?: number;
}): Promise<PrintLogItem[]> {
  if (!isTauriRuntime()) return [];
  return invoke<PrintLogItem[]>("list_print_logs", {
    documentId: params?.documentId ?? null,
    limit: params?.limit ?? 100,
  });
}
