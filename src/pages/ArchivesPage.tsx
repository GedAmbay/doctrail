import { useCallback, useEffect, useState } from "react";
import { Download, Search } from "lucide-react";
import { Card, CardContent } from "@/components/ui/Card";
import { StatusBadge } from "@/components/ui/StatusBadge";
import {
  exportDocumentsToCsv,
  formatCurrency,
  formatDateTime,
  listArchiveYears,
  listDocuments,
} from "@/services/documents";
import type { ArchiveYearSummary, DocumentRecord } from "@/types/documents";

interface ArchivesPageProps {
  onOpenDocument: (documentId: string) => void;
}

export function ArchivesPage({ onOpenDocument }: ArchivesPageProps) {
  const [years, setYears] = useState<ArchiveYearSummary[]>([]);
  const [selectedYear, setSelectedYear] = useState<number | null>(null);
  const [search, setSearch] = useState("");
  const [docs, setDocs] = useState<DocumentRecord[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    listArchiveYears()
      .then((res) => {
        setYears(res);
        if (res.length > 0) {
          setSelectedYear(res[0].controlYear);
        }
      })
      .catch(() => {
        // Handled in browser preview
      });
  }, []);

  const loadYearDocs = useCallback(async () => {
    if (selectedYear === null) {
      setDocs([]);
      return;
    }
    setLoading(true);
    try {
      const res = await listDocuments({
        controlYear: selectedYear,
        search: search || undefined,
        sortBy: "prNumber",
        sortDir: "asc",
        page: 1,
        pageSize: 100,
      });
      setDocs(res.items);
    } finally {
      setLoading(false);
    }
  }, [selectedYear, search]);

  useEffect(() => {
    void loadYearDocs();
  }, [loadYearDocs]);

  if (years.length === 0) {
    return (
      <Card>
        <CardContent className="py-14 text-center">
          <p className="text-sm font-medium text-slate-700">
            No Control Years Yet
          </p>
          <p className="mx-auto mt-1 max-w-sm text-sm text-slate-400">
            Records synced from annual PR Control spreadsheets appear here
            grouped by control year.
          </p>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      {/* Control Year Selector */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {years.map((y) => {
          const active = selectedYear === y.controlYear;
          return (
            <button
              key={y.controlYear}
              type="button"
              onClick={() => setSelectedYear(y.controlYear)}
              className={`rounded-lg border px-4 py-3.5 text-left transition ${
                active
                  ? "border-[#1a6df5] bg-white ring-1 ring-[#1a6df5]/30"
                  : "border-slate-200/90 bg-white hover:border-slate-300"
              }`}
            >
              <div className="flex items-baseline justify-between">
                <span className="text-sm font-semibold text-slate-900 tabular-nums">
                  {y.controlYear}
                </span>
                <span className="text-sm font-medium text-slate-500 tabular-nums">
                  {y.totalDocuments} PRs
                </span>
              </div>
              <div className="mt-1.5 flex gap-3 text-xs text-slate-400 tabular-nums">
                <span>In {y.receivedIn}</span>
                <span>Out {y.currentlyOut}</span>
                <span>Pending {y.pending}</span>
              </div>
            </button>
          );
        })}
      </div>

      {/* Filter & Export */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="relative min-w-[260px] flex-1 max-w-md">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={`Search ${selectedYear ?? ""} PR records...`}
            className="h-10 w-full rounded-md border border-slate-200 bg-white pr-3 pl-8.5 text-sm"
          />
        </div>

        <button
          type="button"
          disabled={docs.length === 0}
          onClick={() =>
            exportDocumentsToCsv(
              docs,
              `doctrail-archive-${selectedYear ?? "all"}.csv`
            )
          }
          className="inline-flex h-10 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
        >
          <Download className="h-3.5 w-3.5 text-slate-500" />
          Export {selectedYear} CSV
        </button>
      </div>

      {/* Year Table */}
      <Card>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200/90 bg-slate-50/70 text-xs font-medium uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-4 py-2.5">PR No.</th>
                <th className="px-4 py-2.5">End User / Office</th>
                <th className="px-4 py-2.5">Project Title</th>
                <th className="px-4 py-2.5 text-right">ABC / Amount</th>
                <th className="px-4 py-2.5">Location</th>
                <th className="px-4 py-2.5">Status</th>
                <th className="px-4 py-2.5">Updated</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td
                    colSpan={7}
                    className="px-4 py-10 text-center text-sm text-slate-400"
                  >
                    Loading records...
                  </td>
                </tr>
              ) : docs.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="px-4 py-10 text-center text-sm text-slate-400"
                  >
                    No matching records for {selectedYear}.
                  </td>
                </tr>
              ) : (
                docs.map((doc) => (
                  <tr
                    key={doc.id}
                    onClick={() => onOpenDocument(doc.id)}
                    className="cursor-pointer hover:bg-slate-50/90"
                  >
                    <td className="px-4 py-2.5 font-mono font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                      {doc.prNumber}
                    </td>
                    <td className="px-4 py-2.5 text-slate-700">
                      {doc.requestingOffice || "â€”"}
                    </td>
                    <td className="max-w-lg truncate px-4 py-2.5 text-slate-600">
                      {doc.particulars || "â€”"}
                    </td>
                    <td className="px-4 py-2.5 text-right font-medium text-slate-800 tabular-nums whitespace-nowrap">
                      {formatCurrency(doc.amount)}
                    </td>
                    <td className="px-4 py-2.5 text-slate-600">
                      {doc.currentLocationName || "â€”"}
                    </td>
                    <td className="px-4 py-2.5 whitespace-nowrap">
                      <StatusBadge status={doc.status} />
                    </td>
                    <td className="px-4 py-2.5 text-xs text-slate-400 tabular-nums whitespace-nowrap">
                      {formatDateTime(doc.updatedAt)}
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
