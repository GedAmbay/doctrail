import { useCallback, useEffect, useState } from "react";
import { Search } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { formatDateTime, listMovementHistory } from "@/services/documents";
import type { MovementHistoryItem } from "@/types/documents";

interface MovementHistoryPageProps {
  onOpenDocument: (documentId: string) => void;
}

export function MovementHistoryPage({
  onOpenDocument,
}: MovementHistoryPageProps) {
  const [search, setSearch] = useState("");
  const [movementType, setMovementType] = useState("");
  const [items, setItems] = useState<MovementHistoryItem[]>([]);
  const [loading, setLoading] = useState(false);

  const loadHistory = useCallback(async () => {
    setLoading(true);
    try {
      const data = await listMovementHistory({
        search: search || undefined,
        movementType: movementType || undefined,
        limit: 200,
      });
      setItems(data);
    } finally {
      setLoading(false);
    }
  }, [search, movementType]);

  useEffect(() => {
    void loadHistory();
  }, [loadHistory]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[260px] flex-1 max-w-md">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search PR no., office, origin, destination..."
            className="h-10 w-full rounded-md border border-slate-200 bg-white pr-3 pl-8.5 text-sm"
          />
        </div>

        <select
          value={movementType}
          onChange={(e) => setMovementType(e.target.value)}
          className="h-10 rounded-md border border-slate-200 bg-white px-2.5 text-sm text-slate-700"
        >
          <option value="">All Types</option>
          <option value="IN">IN · Received</option>
          <option value="OUT">OUT · Released</option>
          <option value="VOID">Voided</option>
        </select>
      </div>

      <Card>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200/90 bg-slate-50/70 text-xs font-medium uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-4 py-2.5">Date &amp; Time</th>
                <th className="px-4 py-2.5">PR No.</th>
                <th className="px-4 py-2.5">Type</th>
                <th className="px-4 py-2.5">Origin → Destination</th>
                <th className="px-4 py-2.5">Released By</th>
                <th className="px-4 py-2.5">Received By</th>
                <th className="px-4 py-2.5">Remarks</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td
                    colSpan={7}
                    className="px-4 py-10 text-center text-sm text-slate-400"
                  >
                    Loading movement history...
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="px-4 py-12 text-center text-sm text-slate-400"
                  >
                    No movements recorded yet. Open a document or scan a barcode
                    to log custody transfers.
                  </td>
                </tr>
              ) : (
                items.map((item) => (
                  <tr
                    key={item.id}
                    onClick={() => onOpenDocument(item.documentId)}
                    className={`cursor-pointer transition-colors hover:bg-slate-50/90 ${
                      item.isVoided ? "bg-slate-50/60 text-slate-400" : ""
                    }`}
                  >
                    <td className="px-4 py-2.5 text-xs text-slate-500 tabular-nums whitespace-nowrap">
                      {formatDateTime(item.createdAt)}
                    </td>
                    <td className="px-4 py-2.5 font-mono font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                      {item.prNumber}
                    </td>
                    <td className="px-4 py-2.5 whitespace-nowrap">
                      <div className="flex items-center gap-1.5">
                        <StatusBadge status={item.movementType} />
                        {item.isVoided && (
                          <Badge variant="neutral">Voided</Badge>
                        )}
                      </div>
                    </td>
                    <td
                      className={`px-4 py-2.5 ${item.isVoided ? "line-through" : "text-slate-700"}`}
                    >
                      {item.origin} → {item.destination}
                    </td>
                    <td className="px-4 py-2.5 text-slate-600">
                      {item.releasedBy || "—"}
                    </td>
                    <td className="px-4 py-2.5 text-slate-600">
                      {item.receivedBy || "—"}
                    </td>
                    <td className="max-w-lg truncate px-4 py-2.5 text-slate-500">
                      {item.remarks || "—"}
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
