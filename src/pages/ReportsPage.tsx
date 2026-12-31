import { useCallback, useEffect, useState } from "react";
import { BarChart3, Download, RefreshCw } from "lucide-react";
import { Card, CardContent, CardHeader } from "@/components/ui/Card";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { getReportsSummary } from "@/services/admin";
import { exportDocumentsToCsv, formatDateTime } from "@/services/documents";
import type { CountBucket, ReportsSummary } from "@/types/admin";

interface ReportsPageProps {
  onOpenDocument: (documentId: string) => void;
}

function BucketCard({
  title,
  buckets,
}: {
  title: string;
  buckets: CountBucket[];
}) {
  const max = Math.max(1, ...buckets.map((b) => b.count));
  return (
    <Card>
      <CardHeader>
        <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
      </CardHeader>
      <CardContent className="space-y-3">
        {buckets.length === 0 ? (
          <p className="py-4 text-center text-sm text-slate-500">
            No records available yet.
          </p>
        ) : (
          buckets.map((b) => (
            <div key={b.label} className="space-y-1">
              <div className="flex items-center justify-between text-sm">
                <span className="truncate font-medium text-slate-700">
                  {b.label}
                </span>
                <span className="ml-2 font-semibold text-[#141418]">
                  {b.count}
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full rounded-full bg-[#1a6df5]"
                  style={{ width: `${Math.round((b.count / max) * 100)}%` }}
                />
              </div>
            </div>
          ))
        )}
      </CardContent>
    </Card>
  );
}

export function ReportsPage({ onOpenDocument }: ReportsPageProps) {
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [summary, setSummary] = useState<ReportsSummary | null>(null);
  const [loading, setLoading] = useState(false);

  const loadReports = useCallback(async () => {
    setLoading(true);
    try {
      const data = await getReportsSummary({
        dateFrom: dateFrom || undefined,
        dateTo: dateTo || undefined,
      });
      setSummary(data);
    } finally {
      setLoading(false);
    }
  }, [dateFrom, dateTo]);

  useEffect(() => {
    void loadReports();
  }, [loadReports]);

  return (
    <div className="space-y-6">
      {/* Filter bar */}
      <Card>
        <CardContent className="flex flex-wrap items-end justify-between gap-4 p-4">
          <div className="flex flex-wrap items-end gap-3">
            <div>
              <label className="block text-sm font-medium text-slate-600">
                Movement Date From
              </label>
              <input
                type="date"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
                className="mt-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-600">
                Movement Date To
              </label>
              <input
                type="date"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
                className="mt-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
              />
            </div>
            <button
              type="button"
              onClick={() => void loadReports()}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#141418] px-3.5 py-2 text-sm font-semibold text-white hover:bg-[#24242c]"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`}
              />
              Refresh Reports
            </button>
          </div>

          <button
            type="button"
            disabled={!summary || summary.documentsOutside.length === 0}
            onClick={() =>
              summary &&
              exportDocumentsToCsv(
                summary.documentsOutside,
                "doctrail-documents-outside.csv"
              )
            }
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5" />
            Export Outside-Office CSV
          </button>
        </CardContent>
      </Card>

      {/* Summary Buckets */}
      <div className="grid gap-6 lg:grid-cols-2">
        <BucketCard
          title="Total Registered PRs by Year"
          buckets={summary?.byYear ?? []}
        />
        <BucketCard
          title="Documents by Status"
          buckets={summary?.byStatus ?? []}
        />
        <BucketCard
          title="PRs by Requesting Office"
          buckets={summary?.byOffice ?? []}
        />
        <BucketCard
          title="Documents by Current Location"
          buckets={summary?.byLocation ?? []}
        />
      </div>

      {/* Documents Currently Outside BAC Office */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <BarChart3 className="h-4 w-4 text-[#141418]" />
            <h3 className="text-sm font-semibold text-slate-900">
              Documents Currently Outside BAC Office (
              {summary?.documentsOutside.length ?? 0})
            </h3>
          </div>
        </CardHeader>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-sm font-semibold uppercase text-slate-600">
              <tr>
                <th className="px-4 py-2.5">PR No.</th>
                <th className="px-4 py-2.5">Requesting Office</th>
                <th className="px-4 py-2.5">Current Location</th>
                <th className="px-4 py-2.5">Current Holder</th>
                <th className="px-4 py-2.5">Last Updated</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {!summary || summary.documentsOutside.length === 0 ? (
                <tr>
                  <td
                    colSpan={5}
                    className="px-4 py-8 text-center text-sm text-slate-500"
                  >
                    No documents currently outside the BAC office.
                  </td>
                </tr>
              ) : (
                summary.documentsOutside.map((doc) => (
                  <tr
                    key={doc.id}
                    onClick={() => onOpenDocument(doc.id)}
                    className="cursor-pointer hover:bg-blue-50/50"
                  >
                    <td className="px-4 py-2.5 font-mono font-semibold text-[#141418]">
                      {doc.prNumber}
                    </td>
                    <td className="px-4 py-2.5 text-slate-800">
                      {doc.requestingOffice}
                    </td>
                    <td className="px-4 py-2.5 text-slate-700">
                      {doc.currentLocationName}
                    </td>
                    <td className="px-4 py-2.5 text-slate-700">
                      {doc.currentHolderName}
                    </td>
                    <td className="px-4 py-2.5 text-sm text-slate-500">
                      {formatDateTime(doc.updatedAt)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Movement Activity by Date Range */}
      <Card>
        <CardHeader>
          <h3 className="text-sm font-semibold text-slate-900">
            Movement Activity in Range ({summary?.movementsInRange.length ?? 0})
          </h3>
        </CardHeader>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-sm font-semibold uppercase text-slate-600">
              <tr>
                <th className="px-4 py-2.5">Timestamp</th>
                <th className="px-4 py-2.5">PR No.</th>
                <th className="px-4 py-2.5">Type</th>
                <th className="px-4 py-2.5">Origin â†’ Destination</th>
                <th className="px-4 py-2.5">Received By</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {!summary || summary.movementsInRange.length === 0 ? (
                <tr>
                  <td
                    colSpan={5}
                    className="px-4 py-8 text-center text-sm text-slate-500"
                  >
                    No movements recorded in the selected date range.
                  </td>
                </tr>
              ) : (
                summary.movementsInRange.map((m) => (
                  <tr
                    key={m.id}
                    onClick={() => onOpenDocument(m.documentId)}
                    className="cursor-pointer hover:bg-blue-50/50"
                  >
                    <td className="px-4 py-2.5 text-sm whitespace-nowrap">
                      {formatDateTime(m.createdAt)}
                    </td>
                    <td className="px-4 py-2.5 font-mono font-semibold text-[#141418]">
                      {m.prNumber}
                    </td>
                    <td className="px-4 py-2.5">
                      <StatusBadge status={m.movementType} />
                    </td>
                    <td className="px-4 py-2.5 text-slate-700">
                      {m.origin} â†’ {m.destination}
                    </td>
                    <td className="px-4 py-2.5 text-slate-700">
                      {m.receivedBy || "â€”"}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
