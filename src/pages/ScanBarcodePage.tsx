import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  ExternalLink,
  ScanBarcode,
  Search,
} from "lucide-react";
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

  // Automatically focus the HID scanner input on page open
  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const lookupCode = useCallback(
    async (rawInput: string) => {
      if (autoSubmitTimerRef.current !== null) {
        window.clearTimeout(autoSubmitTimerRef.current);
        autoSubmitTimerRef.current = null;
      }

      // Strip accidental control characters / whitespace from HID scanners
      const raw = rawInput.replace(/[\r\n\t]/g, "").trim();
      if (!raw) {
        refocusScanner();
        return;
      }

      // Prevent duplicate submissions from repeated Enter/auto events within 700ms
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

        // Automatically open the matching document record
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

  // If the scanner is NOT configured with an Enter suffix, auto-submit once a
  // complete official PR number (YY-MM-NNN) finishes arriving (220ms idle).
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

  // Capture scanner keystrokes even if the input box lost focus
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

      // Ignore if typing in another input/textarea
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
    <div className="mx-auto max-w-3xl space-y-6">
      <Card>
        <CardHeader>
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#0f2942] text-white">
              <ScanBarcode className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                USB Barcode Scanner Ready
              </h2>
              <p className="text-xs text-slate-500">
                Scan a Code 128 tracking slip barcode with your USB HID scanner
                (supports Enter, Tab, or auto-lookup without suffix), or type an
                official PR number manually.
              </p>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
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
                placeholder="Scan barcode or enter PR number (e.g. 27-01-001)..."
                className="w-full rounded-md border-2 border-[#0f2942]/30 bg-white py-3 pr-4 pl-10 font-mono text-base text-slate-900 placeholder:font-sans placeholder:text-sm placeholder:text-slate-400 focus:border-[#1d4ed8] focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={searching}
              className="rounded-md bg-[#1d4ed8] px-5 py-3 text-sm font-semibold text-white shadow-xs hover:bg-[#1e40af] disabled:opacity-50"
            >
              {searching ? "Looking up..." : "Lookup PR"}
            </button>
          </form>

          {notFoundCode && (
            <div className="flex items-start gap-3 rounded-md border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
              <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
              <div>
                <p className="font-semibold">Unregistered Barcode / PR Number</p>
                <p className="mt-0.5 text-xs">
                  No document matched{" "}
                  <code className="rounded bg-amber-100 px-1.5 py-0.5 font-mono font-semibold">
                    {notFoundCode}
                  </code>
                  . Verify that this PR has been synced from Google Sheets or
                  registered in the Documents module.
                </p>
              </div>
            </div>
          )}

          {error && (
            <div className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700">
              {error}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600">
            <span>
              Scanner Mode:{" "}
              <strong>USB HID Keyboard-Wedge (Enter / Tab / Auto)</strong>
            </span>
            <span>
              Last Received:{" "}
              <strong className="font-mono">{lastScannedCode ?? "—"}</strong>
            </span>
          </div>
        </CardContent>
      </Card>

      {recentScans.length > 0 && (
        <Card>
          <CardHeader>
            <h3 className="text-sm font-semibold text-slate-900">
              Recently Scanned This Session
            </h3>
          </CardHeader>
          <div className="divide-y divide-slate-100">
            {recentScans.map((doc) => (
              <div
                key={doc.id}
                onClick={() => onOpenDocument(doc.id)}
                className="flex cursor-pointer items-center justify-between px-5 py-3 hover:bg-blue-50/50"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-semibold text-[#0f2942]">
                      {doc.prNumber}
                    </span>
                    <StatusBadge status={doc.status} />
                  </div>
                  <p className="mt-0.5 text-xs text-slate-600">
                    {doc.requestingOffice} · {doc.currentLocationName} (
                    {doc.currentHolderName})
                  </p>
                </div>
                <div className="flex items-center gap-3 text-right">
                  <div className="text-xs text-slate-500">
                    <div>{formatCurrency(doc.amount)}</div>
                    <div>{formatDateTime(doc.updatedAt)}</div>
                  </div>
                  <ExternalLink className="h-4 w-4 text-slate-400" />
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}
