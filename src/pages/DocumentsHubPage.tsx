import { useEffect, useState } from "react";
import { DocumentsPage } from "@/pages/DocumentsPage";
import { MovementHistoryPage } from "@/pages/MovementHistoryPage";
import { TrackingSlipPrintingPage } from "@/pages/TrackingSlipPrintingPage";

type DocumentsTab = "registry" | "movements" | "slips";

interface DocumentsHubPageProps {
  initialTab?: DocumentsTab;
  initialStatus?: string;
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
  initialStatus,
  printDocumentId,
  onOpenDocument,
}: DocumentsHubPageProps) {
  const [tab, setTab] = useState<DocumentsTab>(initialTab);
  const [actionsEl, setActionsEl] = useState<HTMLDivElement | null>(null);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab, printDocumentId]);

  return (
    <div className="space-y-5">
      <div className="no-print flex flex-wrap items-center justify-between gap-3 border-b border-[#eceef2]">
        <div className="flex gap-6">
          {TABS.map((t) => {
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`border-b-2 pb-2.5 text-sm font-medium transition-colors ${
                  active
                    ? "border-[#141418] text-[#141418] dark:border-[#f1f3f7]"
                    : "border-transparent text-[#8c909c] hover:text-[#141418]"
                }`}
              >
                {t.label}
              </button>
            );
          })}
        </div>

        <div ref={setActionsEl} className="pb-2" />
      </div>

      {tab === "registry" && (
        <DocumentsPage
          initialStatus={initialStatus}
          onOpenDocument={onOpenDocument}
        />
      )}
      {tab === "movements" && (
        <MovementHistoryPage onOpenDocument={onOpenDocument} />
      )}
      {tab === "slips" && (
        <TrackingSlipPrintingPage
          initialDocumentId={printDocumentId}
          actionsContainer={actionsEl}
        />
      )}
    </div>
  );
}
