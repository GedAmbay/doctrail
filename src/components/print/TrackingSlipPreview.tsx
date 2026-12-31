import { formatCurrency } from "@/services/documents";
import type { TrackingSlipData } from "@/types/printing";

interface TrackingSlipPreviewProps {
  slip: TrackingSlipData;
}

export function TrackingSlipPreview({ slip }: TrackingSlipPreviewProps) {
  const { document: doc, settings, barcodeSvg } = slip;

  return (
    <div className="doctrail-a4-sheet mx-auto flex w-full max-w-[794px] min-h-[520px] flex-col justify-between rounded-md border border-slate-300 bg-white p-8 text-slate-900 shadow-sm">
      <div>
        {/* Header */}
        <div className="border-b-2 border-slate-900 pb-3 text-center">
          <p className="text-xs font-bold uppercase tracking-wider text-slate-700">
            {settings.officeName}
          </p>
          <h2 className="mt-1 text-xl font-extrabold tracking-wide text-slate-950">
            {settings.heading}
          </h2>
        </div>

        {/* PR Details Box (Top) */}
        <div className="mt-5 overflow-hidden rounded border border-slate-800 text-xs">
          <div className="grid grid-cols-12 border-b border-slate-300">
            <div className="col-span-5 border-r border-slate-300 p-3">
              <span className="block text-[10px] font-bold uppercase text-slate-500">
                PR Number
              </span>
              <span className="mt-0.5 block font-mono text-base font-bold text-slate-950">
                {doc.prNumber}
              </span>
            </div>
            <div className="col-span-7 p-3">
              <span className="block text-[10px] font-bold uppercase text-slate-500">
                End User / Requesting Office
              </span>
              <span className="mt-0.5 block text-sm font-semibold text-slate-900">
                {doc.requestingOffice || "—"}
              </span>
            </div>
          </div>

          {settings.showAmount && (
            <div className="border-b border-slate-300 p-3">
              <span className="block text-[10px] font-bold uppercase text-slate-500">
                ABC / Amount
              </span>
              <span className="mt-0.5 block text-sm font-semibold text-slate-900">
                {formatCurrency(doc.amount)}
              </span>
            </div>
          )}

          <div className="p-3">
            <span className="block text-[10px] font-bold uppercase text-slate-500">
              Project Title / Particulars
            </span>
            <p className="mt-1 min-h-[48px] text-sm leading-relaxed text-slate-900">
              {doc.particulars || "—"}
            </p>
          </div>
        </div>
      </div>

      {/* Bottom: Code 128 Barcode + Reminder Footer */}
      <div className="mt-6">
        <div className="flex flex-col items-center">
          <div
            className="w-full max-w-[380px] rounded border border-slate-200 bg-white px-4 py-2.5"
            dangerouslySetInnerHTML={{ __html: barcodeSvg }}
          />
          <p className="mt-1.5 font-mono text-base font-bold tracking-widest text-slate-950">
            {doc.prNumber}
          </p>
        </div>

        <div className="mt-5 border-t border-slate-300 pt-2.5 text-center text-[11px] font-semibold uppercase tracking-wide text-slate-700">
          {settings.footerNote ||
            "REMINDER: Do not detach this slip from the Purchase Request folder."}
        </div>
      </div>
    </div>
  );
}
