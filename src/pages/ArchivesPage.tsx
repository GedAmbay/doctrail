import { useCallback, useEffect, useState } from "react";
import { Archive, Download, Search } from "lucide-react";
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

  return (
    <div className="space-y-6">
      {/* Control Year Selector Cards */}
      {years.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-2 py-12 text-center">
            <Archive className="h-8 w-8 text-slate-400" />
            <p className="text-sm font-medium text-slate-700">
              No Control Years Recorded Yet
            </p>
            <p className="max-w-md text-xs text-slate-500">
              As PRs are registered or synchronized from annual Google Sheets
              (e.g. 2026, 2027, 2028), each control year will appear here with
              full read access and historical export.
            </p>
          </CardContent>
        </Card>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {years.map((y) => {
              const active = selectedYear === y.controlYear;
              return (
                <button
                  key={y.controlYear}
                  type="button"
                  onClick={() => setSelectedYear(y.controlYear)}
                  className={`rounded-lg border p-4 text-left transition ${
                    active
                      ? "border-[#1d4ed8] bg-blue-50/70 shadow-xs"
                      : "border-slate-200 bg-white hover:border-slate-300"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-lg font-bold text-[#0f2942]">
                      PR Control {y.controlYear}
                    </span>
                    <span className="text-xs font-semibold text-slate-600">
                      {y.totalDocuments} PRs
                    </span>
                  </div>
                  <div className="mt-2 flex gap-3 text-xs text-slate-500">
                    <span>IN: {y.receivedIn}</span>
                    <span>OUT: {y.currentlyOut}</span>
                    <span>Pending: {y.pending}</span>
                  </div>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="relative min-w-[260px] flex-1 max-w-md">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={`Search ${selectedYear ?? ""} PR records...`}
                className="w-full rounded-md border border-slate-300 bg-white py-2 pr-3 pl-9 text-sm focus:border-blue-600 focus:outline-none"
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
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              <Download className="h-4 w-4" />
              Export {selectedYear} CSV
            </button>
          </div>

          <Card>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-600">
                  <tr>
                    <th className="px-4 py-3">PR No.</th>
                    <th className="px-4 py-3">Requesting Office</th>
                    <th className="px-4 py-3">Particulars</th>
                    <th className="px-4 py-3 text-right">Amount</th>
                    <th className="px-4 py-3">Location</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Last Updated</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loading ? (
                    <tr>
                      <td
                        colSpan={7}
                        className="px-4 py-8 text-center text-sm text-slate-500"
                      >
                        Loading records...
                      </td>
                    </tr>
                  ) : docs.length === 0 ? (
                    <tr>
                      <td
                        colSpan={7}
                        className="px-4 py-8 text-center text-sm text-slate-500"
                      >
                        No matching records for {selectedYear}.
                      </td>
                    </tr>
                  ) : (
                    docs.map((doc) => (
                      <tr
                        key={doc.id}
                        onClick={() => onOpenDocument(doc.id)}
                        className="cursor-pointer hover:bg-blue-50/50"
                      >
                        <td className="px-4 py-3 font-mono font-semibold text-[#0f2942]">
                          {doc.prNumber}
                        </td>
                        <td className="px-4 py-3 text-slate-800">
                          {doc.requestingOffice}
                        </td>
                        <td className="max-w-xs truncate px-4 py-3 text-slate-600">
                          {doc.particulars}
                        </td>
                        <td className="px-4 py-3 text-right font-medium">
                          {formatCurrency(doc.amount)}
                        </td>
                        <td className="px-4 py-3 text-slate-700">
                          {doc.currentLocationName}
                        </td>
                        <td className="px-4 py-3">
                          <StatusBadge status={doc.status} />
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-500">
                          {formatDateTime(doc.updatedAt)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      )}
    </div>
  );
}
