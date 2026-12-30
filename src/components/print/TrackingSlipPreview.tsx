import { formatCurrency } from "@/services/documents";
import type { TrackingSlipData } from "@/types/printing";

interface TrackingSlipPreviewProps {
  slip: TrackingSlipData;
}

export function TrackingSlipPreview({ slip }: TrackingSlipPreviewProps) {
  const { document: doc, settings, barcodeSvg, nextPrintType } = slip;
  const rows = Array.from({ length: Math.max(4, Math.min(12, settings.movementRows)) });
  const registeredDate = doc.createdAt.slice(0, 10);

  return (
    <div className="doctrail-a4-sheet mx-auto w-full max-w-[794px] rounded-md border border-slate-300 bg-white p-8 text-slate-900 shadow-sm">
      {/* Header */}
      <div className="border-b-2 border-slate-900 pb-3 text-center">
        <p className="text-xs font-bold uppercase tracking-wider text-slate-700">
          {settings.officeName}
        </p>
        <h2 className="mt-1 text-xl font-extrabold tracking-wide text-slate-950">
          {settings.heading}
        </h2>
        {nextPrintType === "Reprint" && (
          <p className="mt-1 inline-block rounded border border-red-300 bg-red-50 px-2 py-0.5 text-[10px] font-bold uppercase tracking-widest text-red-700">
            Reprint Copy (Same Official Barcode)
          </p>
        )}
      </div>

      {/* Code 128 Barcode */}
      <div className="my-5 flex flex-col items-center">
        <div
          className="w-full max-w-[360px] rounded border border-slate-200 bg-white px-4 py-2"
          dangerouslySetInnerHTML={{ __html: barcodeSvg }}
        />
        <p className="mt-1.5 font-mono text-base font-bold tracking-widest text-slate-950">
          PR NO.: {doc.prNumber}
        </p>
      </div>

      {/* PR Details Box */}
      <div className="overflow-hidden rounded border border-slate-800 text-xs">
        <div className="grid grid-cols-12 border-b border-slate-300">
          <div className="col-span-8 border-r border-slate-300 p-2.5">
            <span className="block text-[10px] font-bold uppercase text-slate-500">
              Requesting Office
            </span>
            <span className="mt-0.5 block text-sm font-semibold text-slate-900">
              {doc.requestingOffice}
            </span>
          </div>
          <div className="col-span-4 p-2.5">
            <span className="block text-[10px] font-bold uppercase text-slate-500">
              Date Registered
            </span>
            <span className="mt-0.5 block font-mono text-sm font-semibold text-slate-900">
              {registeredDate}
            </span>
          </div>
        </div>

        {settings.showAmount && (
          <div className="grid grid-cols-12 border-b border-slate-300">
            <div className="col-span-6 border-r border-slate-300 p-2.5">
              <span className="block text-[10px] font-bold uppercase text-slate-500">
                Approved / Estimated Amount
              </span>
              <span className="mt-0.5 block text-sm font-semibold text-slate-900">
                {formatCurrency(doc.amount)}
              </span>
            </div>
            <div className="col-span-6 p-2.5">
              <span className="block text-[10px] font-bold uppercase text-slate-500">
                Control Year / Month
              </span>
              <span className="mt-0.5 block text-sm font-semibold text-slate-900">
                {doc.controlYear} — Month{" "}
                {String(doc.controlMonth).padStart(2, "0")}
              </span>
            </div>
          </div>
        )}

        <div className="p-2.5">
          <span className="block text-[10px] font-bold uppercase text-slate-500">
            Particulars / Purpose
          </span>
          <p className="mt-1 min-h-[36px] text-sm text-slate-900">
            {doc.particulars}
          </p>
        </div>
      </div>

      {/* Document Movement Section */}
      <div className="mt-5">
        <p className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-800">
          Document Movement &amp; Custody Routing
        </p>
        <table className="w-full border-collapse border border-slate-800 text-[11px]">
          <thead>
            <tr className="bg-slate-100 text-left font-bold text-slate-800">
              <th className="w-[14%] border border-slate-800 px-2 py-1.5">
                Date / Time
              </th>
              <th className="w-[20%] border border-slate-800 px-2 py-1.5">
                Office / Destination
              </th>
              <th className="w-[16%] border border-slate-800 px-2 py-1.5">
                Released By
              </th>
              <th className="w-[16%] border border-slate-800 px-2 py-1.5">
                Received By
              </th>
              <th className="w-[14%] border border-slate-800 px-2 py-1.5">
                Signature
              </th>
              <th className="w-[20%] border border-slate-800 px-2 py-1.5">
                Remarks
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((_, idx) => (
              <tr key={idx} className="h-11">
                <td className="border border-slate-400 px-2 py-1" />
                <td className="border border-slate-400 px-2 py-1" />
                <td className="border border-slate-400 px-2 py-1" />
                <td className="border border-slate-400 px-2 py-1" />
                <td className="border border-slate-400 px-2 py-1" />
                <td className="border border-slate-400 px-2 py-1" />
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Footer note */}
      <div className="mt-4 flex items-center justify-between border-t border-slate-300 pt-2 text-[10px] text-slate-600">
        <span>{settings.footerNote}</span>
        <span className="font-mono">A4 · Code 128</span>
      </div>
    </div>
  );
}
