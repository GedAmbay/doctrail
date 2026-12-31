import { useCallback, useEffect, useRef, useState } from "react";
import { AlertCircle } from "lucide-react";
import { Card, CardContent } from "@/components/ui/Card";
import { findDocumentByBarcode } from "@/services/documents";

interface ScanBarcodePageProps {
  onOpenDocument: (documentId: string) => void;
}

const PR_PATTERN = /^\d{2}-\d{2}-\d{3,}$/;

function AnimatedBarcodeGraphic() {
  const bars = [
    { x: 4, w: 3 },
    { x: 10, w: 2 },
    { x: 15, w: 5 },
    { x: 23, w: 2 },
    { x: 28, w: 4 },
    { x: 35, w: 2 },
    { x: 40, w: 5 },
    { x: 48, w: 2 },
    { x: 53, w: 3 },
    { x: 59, w: 4 },
    { x: 66, w: 2 },
    { x: 71, w: 5 },
    { x: 79, w: 3 },
  ];

  return (
    <div className="relative flex h-24 w-44 items-center justify-center">
      {/* Subtle corner viewfinder brackets */}
      <span className="absolute top-0 left-0 h-4 w-4 rounded-tl-lg border-t-2 border-l-2 border-[#c8cdd8]" />
      <span className="absolute top-0 right-0 h-4 w-4 rounded-tr-lg border-t-2 border-r-2 border-[#c8cdd8]" />
      <span className="absolute bottom-0 left-0 h-4 w-4 rounded-bl-lg border-b-2 border-l-2 border-[#c8cdd8]" />
      <span className="absolute right-0 bottom-0 h-4 w-4 rounded-br-lg border-r-2 border-b-2 border-[#c8cdd8]" />

      {/* Minimalist barcode SVG */}
      <svg
        width="138"
        height="64"
        viewBox="0 0 86 42"
        fill="none"
        aria-hidden="true"
      >
        {bars.map((b) => (
          <rect
            key={b.x}
            x={b.x}
            y="2"
            width={b.w}
            height="38"
            rx="0.75"
            fill="#2c303a"
          />
        ))}
      </svg>

      {/* Smooth blue scanning beam */}
      <div className="animate-scan-beam pointer-events-none absolute top-2.5 right-3 left-3 h-[2.5px] rounded-full bg-[#1a6df5] shadow-[0_0_12px_2px_rgba(26,109,245,0.6)]" />
    </div>
  );
}

export function ScanBarcodePage({ onOpenDocument }: ScanBarcodePageProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const lastScanRef = useRef<{ value: string; at: number }>({
    value: "",
    at: 0,
  });
  const autoSubmitTimerRef = useRef<number | null>(null);

  const [scanInput, setScanInput] = useState("");
  const [searching, setSearching] = useState(false);
  const [notFoundCode, setNotFoundCode] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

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
      setScanInput("");

      try {
        const doc = await findDocumentByBarcode(raw);
        if (!doc) {
          setNotFoundCode(raw);
          return;
        }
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
    <div className="w-full pt-2">
      <Card>
        <CardContent className="flex min-h-[540px] flex-col items-center justify-center px-10 py-16 sm:px-16">
          <div className="flex flex-col items-center text-center">
            <AnimatedBarcodeGraphic />
            <h2 className="mt-7 text-2xl font-semibold tracking-tight text-[#141418]">
              Waiting for barcode input
            </h2>
            <p className="mt-2 text-base text-[#757a88]">
              Scan the barcode attached to your document.
            </p>
          </div>

          <form
            onSubmit={handleScanSubmit}
            className="mt-10 w-full max-w-2xl space-y-5"
          >
            <input
              ref={inputRef}
              type="text"
              autoFocus
              autoComplete="off"
              value={scanInput}
              onChange={(e) => setScanInput(e.target.value)}
              placeholder="27-01-001"
              className="h-14 w-full rounded-full border border-[#dcdfe6] bg-white px-8 text-center font-mono text-lg tracking-widest text-[#141418] placeholder:text-[#9ca0ac]"
            />

            <div className="flex justify-center">
              <button
                type="submit"
                disabled={searching}
                className="h-11 min-w-[180px] rounded-full bg-[#1a6df5] px-9 text-sm font-medium text-white shadow-xs transition hover:bg-[#1456cc] disabled:opacity-40"
              >
                {searching ? "Opening..." : "Open"}
              </button>
            </div>
          </form>

          {notFoundCode && (
            <div className="mx-auto mt-6 flex max-w-md items-center justify-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-900">
              <AlertCircle className="h-4 w-4 shrink-0 text-amber-600" />
              <span>
                No PR found for{" "}
                <strong className="font-mono">{notFoundCode}</strong>
              </span>
            </div>
          )}

          {error && (
            <div className="mx-auto mt-6 max-w-md rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-center text-xs text-rose-700">
              {error}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
