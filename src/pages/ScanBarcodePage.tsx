import { useCallback, useEffect, useRef, useState } from "react";
import { AlertCircle, ChevronRight, Search } from "lucide-react";
import { Card, CardContent, CardHeader } from "@/components/ui/Card";
import { StatusBadge } from "@/components/ui/StatusBadge";
import {
  findDocumentByBarcode,
  formatCurrency,
  formatDateTime,
} from "@/services/documents";
import type { DocumentRecord } from "@/types/documents";

interface ScanBarcodePageProps {
  onOpenDocument: (documentId: string) => void;
}

const PR_PATTERN = /^\d{2}-\d{2}-\d{3,}$/;

export function ScanBarcodePage({ onOpenDocument }: ScanBarcodePageProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const lastScanRef = useRef<{ value: string; at: number }>({
    value: "",
    at: 0,
  });
  const autoSubmitTimerRef = useRef<number | null>(null);

  const [scanInput, setScanInput] = useState("");
  const [searching, setSearching] = useState(false);
  const [lastScannedCode, setLastScannedCode] = useState<string | null>(null);
  const [notFoundCode, setNotFoundCode] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [recentScans, setRecentScans] = useState<DocumentRecord[]>([]);

  const refocusScanner = useCallback(() => {
    requestAnimationFrame(() => {
      inputRef.current?.focus();
    });
  }, []);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const lookupCode = useCallback(
    async (rawInput: string) => {
      if (autoSubmitTimerRef.current !== null) {
        window.clearTimeout(autoSubmitTimerRef.current);
        autoSubmitTimerRef.current = null;
      }

      const raw = rawInput.replace(/[\r\n\t]/g, "").trim();
      if (!raw) {
        refocusScanner();
        return;
      }

      const now = Date.now();
      if (
        lastScanRef.current.value.toLowerCase() === raw.toLowerCase() &&
        now - lastScanRef.current.at < 700
      ) {
        setScanInput("");
        refocusScanner();
        return;
      }
      lastScanRef.current = { value: raw, at: now };

      setSearching(true);
      setError(null);
      setNotFoundCode(null);
      setLastScannedCode(raw);
      setScanInput("");

      try {
        const doc = await findDocumentByBarcode(raw);
        if (!doc) {
          setNotFoundCode(raw);
          return;
        }

        setRecentScans((prev) =>
          [doc, ...prev.filter((item) => item.id !== doc.id)].slice(0, 6)
        );
        onOpenDocument(doc.id);
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err));
      } finally {
        setSearching(false);
        refocusScanner();
      }
    },
    [onOpenDocument, refocusScanner]
  );

  useEffect(() => {
    if (autoSubmitTimerRef.current !== null) {
      window.clearTimeout(autoSubmitTimerRef.current);
      autoSubmitTimerRef.current = null;
    }

    const trimmed = scanInput.trim();
    if (PR_PATTERN.test(trimmed)) {
      autoSubmitTimerRef.current = window.setTimeout(() => {
        void lookupCode(trimmed);
      }, 220);
    }

    return () => {
      if (autoSubmitTimerRef.current !== null) {
        window.clearTimeout(autoSubmitTimerRef.current);
      }
    };
  }, [scanInput, lookupCode]);

  useEffect(() => {
    const handleWindowKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isOurInput = target === inputRef.current;

      if (isOurInput) {
        if (e.key === "Tab" && scanInput.trim()) {
          e.preventDefault();
          void lookupCode(scanInput);
        }
        return;
      }

      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable)
      ) {
        return;
      }

      if (e.key === "Enter" || e.key === "Tab") {
        if (scanInput.trim()) {
          e.preventDefault();
          void lookupCode(scanInput);
        }
        return;
      }

      if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
        inputRef.current?.focus();
        setScanInput((prev) => prev + e.key);
        e.preventDefault();
      }
    };

    window.addEventListener("keydown", handleWindowKeyDown);
    return () => window.removeEventListener("keydown", handleWindowKeyDown);
  }, [scanInput, lookupCode]);

  const handleScanSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void lookupCode(scanInput);
  };

  return (
    <div className="w-full space-y-5 pt-2">
      <Card>
        <CardContent className="space-y-4 p-6">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">
              Scan or Enter PR Number
            </h2>
            {lastScannedCode && (
              <span className="font-mono text-sm text-slate-400">
                Last: {lastScannedCode}
              </span>
            )}
          </div>

          <form onSubmit={handleScanSubmit} className="flex gap-2">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                ref={inputRef}
                type="text"
                autoFocus
                autoComplete="off"
                value={scanInput}
                onChange={(e) => setScanInput(e.target.value)}
                placeholder="27-01-001"
                className="h-10 w-full rounded-md border border-slate-300 bg-white pr-4 pl-10 font-mono text-sm text-slate-900 placeholder:text-slate-300"
              />
            </div>
            <button
              type="submit"
              disabled={searching}
              className="h-10 rounded-full bg-[#141418] px-4 text-sm font-medium text-white hover:bg-[#24242c] disabled:opacity-50"
            >
              {searching ? "..." : "Open"}
            </button>
          </form>

          {notFoundCode && (
            <div className="flex items-center gap-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
              <AlertCircle className="h-4 w-4 shrink-0 text-amber-600" />
              <span>
                No PR found for <strong className="font-mono">{notFoundCode}</strong>
              </span>
            </div>
          )}

          {error && (
            <div className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
              {error}
            </div>
          )}
        </CardContent>
      </Card>

      {recentScans.length > 0 && (
        <Card>
          <CardHeader>
            <h3 className="text-[15px] font-semibold text-slate-900">
              Scanned This Session
            </h3>
          </CardHeader>
          <div className="divide-y divide-slate-100">
            {recentScans.map((doc) => (
              <div
                key={doc.id}
                onClick={() => onOpenDocument(doc.id)}
                className="group flex cursor-pointer items-center justify-between px-5 py-3 transition-colors hover:bg-slate-50/80"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-sm font-semibold text-slate-900 tabular-nums">
                      {doc.prNumber}
                    </span>
                    <StatusBadge status={doc.status} />
                  </div>
                  <p className="mt-0.5 truncate text-sm text-slate-500">
                    {doc.requestingOffice || "—"} · {doc.currentLocationName}
                  </p>
                </div>
                <div className="flex items-center gap-3 text-right">
                  <div className="text-xs text-slate-400 tabular-nums">
                    <div className="text-slate-700">
                      {formatCurrency(doc.amount)}
                    </div>
                    <div>{formatDateTime(doc.updatedAt)}</div>
                  </div>
                  <ChevronRight className="h-3.5 w-3.5 text-slate-300 group-hover:text-slate-500" />
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}
