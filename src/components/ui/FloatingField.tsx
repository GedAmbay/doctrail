import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, Plus, X } from "lucide-react";

interface FloatingInputProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  required?: boolean;
  optionalHint?: boolean;
  disabled?: boolean;
  type?: string;
}

export function FloatingInput({
  label,
  value,
  onChange,
  required = false,
  optionalHint = false,
  disabled = false,
  type = "text",
}: FloatingInputProps) {
  const id = useId();
  const [focused, setFocused] = useState(false);
  const isFloated = focused || value.length > 0;

  return (
    <div className="relative">
      <input
        id={id}
        type={type}
        required={required}
        disabled={disabled}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        placeholder=" "
        className={`h-11 w-full rounded-xl border bg-white px-3.5 text-sm text-[#141418] outline-none transition-colors ${
          focused
            ? "border-[#1a6df5] ring-2 ring-[#1a6df5]/15"
            : "border-[#e6e8ee] hover:border-[#cfd4df]"
        } disabled:bg-[#f7f8fa] disabled:text-[#8c909c]`}
      />
      <label
        htmlFor={id}
        className={`pointer-events-none absolute left-3 origin-left bg-white px-1 transition-all duration-150 ease-out ${
          isFloated
            ? "-top-2 text-[11px] font-medium leading-none"
            : "top-1/2 -translate-y-1/2 text-sm leading-none"
        } ${
          focused
            ? "text-[#1a6df5]"
            : isFloated
              ? "text-[#6b7280]"
              : "text-[#8c909c]"
        }`}
      >
        {label}
        {required && <span className="ml-0.5 text-rose-500">*</span>}
        {optionalHint && !required && (
          <span className="ml-1 font-normal text-[#a0a5b1]">(optional)</span>
        )}
      </label>
    </div>
  );
}

interface FloatingComboboxProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: string[];
  required?: boolean;
  optionalHint?: boolean;
  allowCreate?: boolean;
  createHint?: string;
  emptyMessage?: string;
}

export function FloatingCombobox({
  label,
  value,
  onChange,
  options,
  required = false,
  optionalHint = false,
  allowCreate = false,
  createHint = "Saves automatically",
  emptyMessage = "No matching options",
}: FloatingComboboxProps) {
  const id = useId();
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [focused, setFocused] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState(-1);

  const isFloated = focused || open || value.length > 0;
  const trimmed = value.trim();

  const filteredOptions = useMemo(() => {
    if (!trimmed) return options;
    const q = trimmed.toLowerCase();
    return options.filter((opt) => opt.toLowerCase().includes(q));
  }, [options, trimmed]);

  const exactMatch = useMemo(() => {
    if (!trimmed) return true;
    return options.some((opt) => opt.toLowerCase() === trimmed.toLowerCase());
  }, [options, trimmed]);

  const showCreateRow = allowCreate && trimmed.length > 0 && !exactMatch;

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
        setFocused(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const selectOption = (opt: string) => {
    onChange(opt);
    setOpen(false);
    setHighlightedIndex(-1);
    inputRef.current?.blur();
    setFocused(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    const total = filteredOptions.length + (showCreateRow ? 1 : 0);
    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (!open) setOpen(true);
      if (total > 0) {
        setHighlightedIndex((prev) => (prev + 1) % total);
      }
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      if (total > 0) {
        setHighlightedIndex((prev) => (prev <= 0 ? total - 1 : prev - 1));
      }
    } else if (e.key === "Enter" && open && highlightedIndex >= 0) {
      e.preventDefault();
      if (highlightedIndex < filteredOptions.length) {
        selectOption(filteredOptions[highlightedIndex]);
      } else if (showCreateRow) {
        selectOption(trimmed);
      }
    } else if (e.key === "Escape") {
      setOpen(false);
      setHighlightedIndex(-1);
    }
  };

  return (
    <div ref={containerRef} className="relative">
      <div className="relative">
        <input
          ref={inputRef}
          id={id}
          type="text"
          role="combobox"
          aria-expanded={open}
          aria-autocomplete="list"
          autoComplete="off"
          required={required}
          value={value}
          onChange={(e) => {
            onChange(e.target.value);
            setOpen(true);
            setHighlightedIndex(-1);
          }}
          onFocus={() => {
            setFocused(true);
            setOpen(true);
          }}
          onKeyDown={handleKeyDown}
          placeholder=" "
          className={`h-11 w-full rounded-xl border bg-white pl-3.5 pr-14 text-sm text-[#141418] outline-none transition-colors ${
            focused || open
              ? "border-[#1a6df5] ring-2 ring-[#1a6df5]/15"
              : "border-[#e6e8ee] hover:border-[#cfd4df]"
          }`}
        />

        <label
          htmlFor={id}
          className={`pointer-events-none absolute left-3 origin-left bg-white px-1 transition-all duration-150 ease-out ${
            isFloated
              ? "-top-2 text-[11px] font-medium leading-none"
              : "top-1/2 -translate-y-1/2 text-sm leading-none"
          } ${
            focused || open
              ? "text-[#1a6df5]"
              : isFloated
                ? "text-[#6b7280]"
                : "text-[#8c909c]"
          }`}
        >
          {label}
          {required && <span className="ml-0.5 text-rose-500">*</span>}
          {optionalHint && !required && (
            <span className="ml-1 font-normal text-[#a0a5b1]">(optional)</span>
          )}
        </label>

        <div className="absolute right-2.5 top-1/2 flex -translate-y-1/2 items-center gap-0.5">
          {value.length > 0 && (
            <button
              type="button"
              tabIndex={-1}
              onClick={() => {
                onChange("");
                inputRef.current?.focus();
                setOpen(true);
              }}
              aria-label={`Clear ${label}`}
              className="flex h-6 w-6 items-center justify-center rounded-full text-[#9ca0ac] transition hover:bg-[#f2f3f7] hover:text-[#141418]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
          <button
            type="button"
            tabIndex={-1}
            onClick={() => {
              if (open) {
                setOpen(false);
                setFocused(false);
              } else {
                inputRef.current?.focus();
                setOpen(true);
              }
            }}
            aria-label={`Toggle ${label} options`}
            className="flex h-6 w-6 items-center justify-center rounded-full text-[#8c909c] transition hover:text-[#141418]"
          >
            <ChevronDown
              className={`h-4 w-4 transition-transform duration-150 ${
                open ? "rotate-180 text-[#1a6df5]" : ""
              }`}
            />
          </button>
        </div>
      </div>

      {open && (
        <div className="absolute left-0 right-0 top-full z-30 mt-1.5 max-h-56 overflow-y-auto rounded-xl border border-[#e6e8ee] bg-white py-1 shadow-[0_8px_24px_rgba(20,20,24,0.10)]">
          {filteredOptions.length === 0 && !showCreateRow ? (
            <div className="px-3.5 py-2.5 text-xs text-[#8c909c]">
              {emptyMessage}
            </div>
          ) : (
            <>
              {filteredOptions.map((opt, idx) => {
                const isSelected =
                  opt.toLowerCase() === trimmed.toLowerCase();
                const isHighlighted = idx === highlightedIndex;
                return (
                  <button
                    key={opt}
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => selectOption(opt)}
                    onMouseEnter={() => setHighlightedIndex(idx)}
                    className={`flex w-full items-center justify-between px-3.5 py-2 text-left text-sm transition ${
                      isHighlighted
                        ? "bg-[#eff6ff] text-[#1456cc]"
                        : isSelected
                          ? "bg-[#f7f9fc] font-medium text-[#141418]"
                          : "text-[#141418] hover:bg-[#f7f8fa]"
                    }`}
                  >
                    <span className="truncate">{opt}</span>
                    {isSelected && (
                      <Check className="h-3.5 w-3.5 shrink-0 text-[#1a6df5]" />
                    )}
                  </button>
                );
              })}

              {showCreateRow && (
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => selectOption(trimmed)}
                  onMouseEnter={() =>
                    setHighlightedIndex(filteredOptions.length)
                  }
                  className={`flex w-full items-center justify-between gap-2 border-t border-[#f2f3f7] px-3.5 py-2 text-left text-sm transition ${
                    highlightedIndex === filteredOptions.length
                      ? "bg-[#eff6ff] text-[#1456cc]"
                      : "text-[#1a6df5] hover:bg-[#eff6ff]/70"
                  }`}
                >
                  <span className="flex items-center gap-1.5 truncate font-medium">
                    <Plus className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">Add &ldquo;{trimmed}&rdquo;</span>
                  </span>
                  <span className="shrink-0 text-[11px] text-[#8c909c]">
                    {createHint}
                  </span>
                </button>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
