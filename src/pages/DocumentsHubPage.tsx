import { useEffect, useState } from "react";
import { DocumentsPage } from "@/pages/DocumentsPage";
import { MovementHistoryPage } from "@/pages/MovementHistoryPage";
import { TrackingSlipPrintingPage } from "@/pages/TrackingSlipPrintingPage";

export type DocumentsTab = "registry" | "movements" | "slips";

interface DocumentsHubPageProps {
  initialTab?: DocumentsTab;
  printDocumentId?: string | null;
  onOpenDocument: (documentId: string) => void;
}

const TABS: { id: DocumentsTab; label: string }[] = [
  { id: "registry", label: "Registry" },
  { id: "movements", label: "Movement Log" },
  { id: "slips", label: "Tracking Slips" },
];

export function DocumentsHubPage({
  initialTab = "registry",
  printDocumentId,
  onOpenDocument,
}: DocumentsHubPageProps) {
  const [tab, setTab] = useState<DocumentsTab>(initialTab);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab, printDocumentId]);

  return (
    <div className="space-y-5">
      <div className="no-print flex gap-6 border-b border-[#eceef2]">
        {TABS.map((t) => {
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`border-b-2 pb-2.5 text-sm font-medium transition-colors ${
                active
                  ? "border-[#1a6df5] text-[#141418]"
                  : "border-transparent text-[#8c909c] hover:text-[#141418]"
              }`}
            >
              {t.label}
            </button>
          );
        })}
      </div>

      {tab === "registry" && <DocumentsPage onOpenDocument={onOpenDocument} />}
      {tab === "movements" && (
        <MovementHistoryPage onOpenDocument={onOpenDocument} />
      )}
      {tab === "slips" && (
        <TrackingSlipPrintingPage
          initialDocumentId={printDocumentId}
          onOpenDocument={onOpenDocument}
        />
      )}
    </div>
  );
}
