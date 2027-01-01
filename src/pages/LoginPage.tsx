import { useEffect, useId, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowRight,
  Copy,
  Eye,
  EyeOff,
  Loader2,
  Minus,
  Square,
  X,
} from "lucide-react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { isTauriRuntime } from "@/services/tauri";
import { hasAnyUsers, loginUser, setupInitialAdmin } from "@/services/auth";
import type { AppStatus } from "@/types/navigation";
import type { UserRecord } from "@/types/admin";

interface LoginPageProps {
  isOnline: boolean;
  appStatus: AppStatus | null;
  onAuthenticated: (user: UserRecord, remember: boolean) => void;
}

interface GlassFloatingInputProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: string;
  required?: boolean;
  minLength?: number;
  autoComplete?: string;
  inputRef?: React.RefObject<HTMLInputElement | null>;
  endAdornment?: React.ReactNode;
}

function GlassFloatingInput({
  label,
  value,
  onChange,
  type = "text",
  required = false,
  minLength,
  autoComplete,
  inputRef,
  endAdornment,
}: GlassFloatingInputProps) {
  const id = useId();
  const [focused, setFocused] = useState(false);
  const isFloated = focused || value.length > 0;

  return (
    <div className="relative">
      <input
        ref={inputRef}
        id={id}
        type={type}
        required={required}
        minLength={minLength}
        autoComplete={autoComplete}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        placeholder=" "
        className={`h-[52px] w-full rounded-xl border bg-white/92 text-sm text-[#0f172a] outline-none transition-all duration-150 ${
          endAdornment ? "pl-4 pr-11" : "px-4"
        } pt-4 pb-1 ${
          focused
            ? "border-[#60a5fa] bg-white shadow-[0_0_0_3px_rgba(26,109,245,0.22)]"
            : "border-white/30 hover:border-white/50"
        }`}
      />
      <label
        htmlFor={id}
        className={`pointer-events-none absolute left-4 origin-left transition-all duration-150 ease-out ${
          isFloated
            ? "top-1.5 text-[11px] font-medium leading-none"
            : "top-1/2 -translate-y-1/2 text-sm leading-none"
        } ${
          focused
            ? "text-[#1a6df5]"
            : isFloated
              ? "text-[#64748b]"
              : "text-[#6b7280]"
        }`}
      >
        {label}
      </label>
      {endAdornment && (
        <div className="absolute right-2.5 top-1/2 -translate-y-1/2">
          {endAdornment}
        </div>
      )}
    </div>
  );
}

export function LoginPage({ onAuthenticated }: LoginPageProps) {
  const inDesktop = isTauriRuntime();
  const [maximized, setMaximized] = useState(true);

  const [checkingUsers, setCheckingUsers] = useState(true);
  const [isInitialSetup, setIsInitialSetup] = useState(false);
  const [showCard, setShowCard] = useState(false);

  const usernameInputRef = useRef<HTMLInputElement>(null);

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [remember, setRemember] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const passwordStrength = useMemo(() => {
    const missing: string[] = [];
    if (password.length < 8) missing.push("8+ chars");
    if (!/[A-Z]/.test(password)) missing.push("uppercase");
    if (!/[a-z]/.test(password)) missing.push("lowercase");
    if (!/[0-9]/.test(password)) missing.push("number");
    if (!/[^A-Za-z0-9]/.test(password)) missing.push("symbol");

    const score = 5 - missing.length; // 0..5
    const level =
      score <= 2
        ? "Weak"
        : score === 3
          ? "Fair"
          : score === 4
            ? "Almost there"
            : "Strong";
    const barColor =
      score <= 2
        ? "bg-rose-400"
        : score === 3
          ? "bg-amber-400"
          : score === 4
            ? "bg-sky-400"
            : "bg-emerald-400";
    const textColor =
      score <= 2
        ? "text-rose-300"
        : score === 3
          ? "text-amber-300"
          : score === 4
            ? "text-sky-300"
            : "text-emerald-300";

    return {
      score,
      missing,
      level,
      barColor,
      textColor,
      isStrong: missing.length === 0,
    };
  }, [password]);

  useEffect(() => {
    let active = true;
    hasAnyUsers()
      .then((exists) => {
        if (active) {
          setIsInitialSetup(!exists);
          setCheckingUsers(false);
        }
      })
      .catch(() => {
        if (active) {
          setIsInitialSetup(false);
          setCheckingUsers(false);
        }
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!inDesktop) return;
    const win = getCurrentWindow();
    let unlisten: (() => void) | undefined;

    win
      .isMaximized()
      .then(setMaximized)
      .catch(() => {});

    win
      .onResized(() => {
        win
          .isMaximized()
          .then(setMaximized)
          .catch(() => {});
      })
      .then((fn) => {
        unlisten = fn;
      })
      .catch(() => {});

    return () => {
      unlisten?.();
    };
  }, [inDesktop]);

  useEffect(() => {
    if (!showCard) return;
    const timer = window.setTimeout(() => {
      usernameInputRef.current?.focus();
    }, 320);
    return () => window.clearTimeout(timer);
  }, [showCard]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (isInitialSetup) {
      if (!passwordStrength.isStrong) {
        setError(
          "Password must be at least 8 characters and include uppercase, lowercase, a number, and a symbol."
        );
        return;
      }
      if (password !== confirmPassword) {
        setError("Passwords do not match.");
        return;
      }
    }

    setSubmitting(true);
    try {
      const user = isInitialSetup
        ? await setupInitialAdmin({ username, password })
        : await loginUser(username, password);
      onAuthenticated(user, remember);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      setError(message.replace(/^Validation error:\s*/i, ""));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="relative flex h-screen w-screen flex-col items-center justify-center overflow-hidden p-6 select-none"
      style={{
        background:
          "radial-gradient(75% 65% at 15% 12%, rgba(26, 109, 245, 0.22) 0%, transparent 58%), radial-gradient(70% 65% at 88% 90%, rgba(15, 58, 138, 0.34) 0%, transparent 62%), linear-gradient(140deg, #040711 0%, #071024 46%, #0a1b3d 82%, #0e2859 100%)",
      }}
    >
      {/* Top invisible drag region + minimal desktop window controls */}
      <div
        data-tauri-drag-region
        className="fixed inset-x-0 top-0 z-30 flex h-12 items-center justify-end px-4"
      >
        {inDesktop && (
          <div className="flex items-center gap-0.5">
            <button
              type="button"
              title="Minimize"
              onClick={() => void getCurrentWindow().minimize()}
              className="flex h-8 w-9 items-center justify-center rounded-lg text-white/60 transition-colors hover:bg-white/10 hover:text-white"
            >
              <Minus className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              title={maximized ? "Restore" : "Maximize"}
              onClick={() => void getCurrentWindow().toggleMaximize()}
              className="flex h-8 w-9 items-center justify-center rounded-lg text-white/60 transition-colors hover:bg-white/10 hover:text-white"
            >
              {maximized ? (
                <Copy className="h-3 w-3" />
              ) : (
                <Square className="h-3 w-3" />
              )}
            </button>
            <button
              type="button"
              title="Close"
              onClick={() => void getCurrentWindow().close()}
              className="flex h-8 w-9 items-center justify-center rounded-lg text-white/60 transition-colors hover:bg-rose-500/90 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}
      </div>

      {/* Wordmark Logo + Tagline — Big on Landing, Smoothly Shrinks & Moves Up When Card Opens */}
      <div
        className={`flex flex-col items-center text-center transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          showCard ? "mb-6" : "mb-12"
        }`}
      >
        <img
          src="/doctrail-logo-dark-bg.png?v=3"
          alt="DocTrail"
          className={`h-auto object-contain drop-shadow-[0_18px_44px_rgba(26,109,245,0.32)] transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
            showCard ? "w-[250px] max-w-[65vw]" : "w-[540px] max-w-[82vw]"
          }`}
        />
        <p
          className={`font-medium uppercase text-blue-200/70 transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
            showCard
              ? "mt-2 text-[11px] tracking-[0.28em]"
              : "mt-4 text-base tracking-[0.34em]"
          }`}
        >
          Document Tracking System
        </p>
      </div>

      {/* Stage 1: Initial Splash Button (collapses away when clicked) */}
      <div
        className={`overflow-hidden transition-all duration-400 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          showCard
            ? "pointer-events-none max-h-0 scale-90 opacity-0"
            : "max-h-28 scale-100 opacity-100"
        }`}
      >
        {checkingUsers ? (
          <div className="py-4">
            <Loader2 className="h-7 w-7 animate-spin text-white/85" />
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setShowCard(true)}
            className="group inline-flex h-16 items-center justify-center gap-3.5 rounded-full bg-white/95 px-16 text-sm font-semibold uppercase tracking-[0.24em] text-[#071024] shadow-[0_18px_46px_rgba(2,6,18,0.55)] transition hover:bg-white hover:shadow-[0_22px_54px_rgba(26,109,245,0.4)] active:scale-[0.98]"
          >
            {isInitialSetup ? "Create Account" : "Sign In"}
            <ArrowRight className="h-5 w-5 transition-transform duration-200 group-hover:translate-x-1.5" />
          </button>
        )}
      </div>

      {/* Stage 2: Wide Minimalist Frosted Glassmorphism Card (expands in when button is clicked) */}
      <div
        className={`relative z-10 w-full max-w-[520px] overflow-hidden transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          showCard
            ? "max-h-[640px] translate-y-0 scale-100 opacity-100"
            : "pointer-events-none max-h-0 translate-y-6 scale-95 opacity-0"
        }`}
      >
        <div className="rounded-[28px] border border-white/18 bg-white/[0.08] px-10 py-10 shadow-[0_28px_72px_-16px_rgba(2,6,18,0.75),inset_0_1px_0_rgba(255,255,255,0.24)] backdrop-blur-2xl sm:px-12 sm:py-11">
          <div className="mb-7 text-center">
            <h2 className="text-[24px] font-light tracking-[0.22em] text-white">
              {isInitialSetup ? "CREATE ACCOUNT" : "LOGIN"}
            </h2>
            {isInitialSetup && (
              <p className="mt-2 text-xs text-blue-100/70">
                Set up your first account to get started.
              </p>
            )}
          </div>

          {error && (
            <div className="mb-5 flex items-start gap-2 rounded-xl border border-rose-300/35 bg-rose-500/20 px-3.5 py-2.5 text-xs text-rose-100 backdrop-blur-md">
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-200" />
              <span className="leading-snug">{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <GlassFloatingInput
              label="Username"
              value={username}
              onChange={setUsername}
              required
              inputRef={usernameInputRef}
              autoComplete="username"
            />

            <div>
              <GlassFloatingInput
                label="Password"
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={setPassword}
                required
                minLength={isInitialSetup ? 8 : 1}
                autoComplete={
                  isInitialSetup ? "new-password" : "current-password"
                }
                endAdornment={
                  <button
                    type="button"
                    tabIndex={-1}
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={
                      showPassword ? "Hide password" : "Show password"
                    }
                    className="flex h-7 w-7 items-center justify-center rounded-lg text-[#525560] transition hover:text-[#141418]"
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                }
              />

              {isInitialSetup && password.length > 0 && (
                <div className="mt-2.5 space-y-1.5 px-0.5">
                  <div className="grid grid-cols-5 gap-1.5">
                    {[1, 2, 3, 4, 5].map((step) => (
                      <div
                        key={step}
                        className={`h-[3px] rounded-full transition-colors duration-200 ${
                          step <= passwordStrength.score
                            ? passwordStrength.barColor
                            : "bg-white/15"
                        }`}
                      />
                    ))}
                  </div>
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span
                      className={`font-medium ${passwordStrength.textColor}`}
                    >
                      {passwordStrength.level}
                    </span>
                    {passwordStrength.missing.length > 0 && (
                      <span className="truncate text-blue-100/55">
                        Needs {passwordStrength.missing.join(", ")}
                      </span>
                    )}
                  </div>
                </div>
              )}
            </div>

            {isInitialSetup && (
              <GlassFloatingInput
                label="Confirm Password"
                type={showPassword ? "text" : "password"}
                value={confirmPassword}
                onChange={setConfirmPassword}
                required
                minLength={8}
                autoComplete="new-password"
              />
            )}

            <div className="flex items-center justify-between pt-1">
              <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-blue-100/80">
                <input
                  type="checkbox"
                  checked={remember}
                  onChange={(e) => setRemember(e.target.checked)}
                  className="h-4 w-4 rounded border-white/40 accent-[#1a6df5]"
                />
                Remember me
              </label>
            </div>

            <div className="flex justify-center pt-4">
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex h-11 min-w-[210px] items-center justify-center gap-2 rounded-full bg-white/95 px-8 text-xs font-semibold tracking-[0.18em] text-[#071024] uppercase shadow-[0_10px_28px_rgba(2,6,18,0.45)] transition hover:bg-white active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {submitting ? (
                  <Loader2 className="h-4 w-4 animate-spin text-[#1a6df5]" />
                ) : isInitialSetup ? (
                  "Create Account"
                ) : (
                  "Sign In"
                )}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
