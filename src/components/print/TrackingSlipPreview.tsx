import { formatCurrency } from "@/services/documents";
import type { TrackingSlipData } from "@/types/printing";

interface TrackingSlipPreviewProps {
  slip: TrackingSlipData;
}

export function TrackingSlipPreview({ slip }: TrackingSlipPreviewProps) {
  const { document: doc, settings, barcodeSvg } = slip;

  return (
    <div className="doctrail-a4-sheet mx-auto flex w-full max-w-[794px] min-h-[500px] flex-col justify-between rounded-md border border-slate-200 bg-white px-10 py-8 text-slate-950 shadow-xs">
      <div>
        {/* Official Header with Double Rule */}
        <div className="border-b-[3px] border-double border-slate-900 pb-3.5 text-center">
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-600">
            {settings.officeName}
          </p>
          <h2 className="mt-1 text-lg font-extrabold tracking-[0.12em] text-slate-950">
            {settings.heading}
          </h2>
        </div>

        {/* Clean 3-Column Summary Strip (PR No. · End User · ABC) */}
        <div className="mt-6 grid grid-cols-12 gap-6 border-b border-slate-200 pb-4">
          <div className="col-span-4">
            <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500">
              PR Number
            </span>
            <span className="mt-1 block font-mono text-xl font-bold tracking-tight text-slate-950 tabular-nums">
              {doc.prNumber}
            </span>
          </div>

          <div className="col-span-5 border-l border-slate-200 pl-5">
            <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500">
              End User
            </span>
            <span className="mt-1 block text-base font-semibold text-slate-900">
              {doc.requestingOffice || "—"}
            </span>
          </div>

          <div className="col-span-3 border-l border-slate-200 pl-5 text-right">
            <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500">
              ABC
            </span>
            <span className="mt-1 block text-base font-semibold text-slate-950 tabular-nums">
              {formatCurrency(doc.amount)}
            </span>
          </div>
        </div>

        {/* Project Title / Particulars */}
        <div className="mt-4">
          <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500">
            Project Title / Particulars
          </span>
          <p className="mt-1.5 text-[15px] leading-relaxed font-medium text-slate-900">
            {doc.particulars || "—"}
          </p>
        </div>
      </div>

      {/* Bottom: Borderless Code 128 Barcode + Reminder Footer */}
      <div className="mt-8">
        <div className="flex flex-col items-center">
          <div
            className="w-full max-w-[360px]"
            dangerouslySetInnerHTML={{ __html: barcodeSvg }}
          />
          <p className="mt-1.5 font-mono text-sm font-bold tracking-[0.22em] text-slate-950 tabular-nums">
            {doc.prNumber}
          </p>
        </div>

        <div className="mt-5 border-t border-slate-300 pt-2.5 text-center text-[10px] font-semibold uppercase tracking-[0.08em] text-slate-600">
          {settings.footerNote ||
            "REMINDER: Do not detach this slip from the Purchase Request folder."}
        </div>
      </div>
    </div>
  );
}

