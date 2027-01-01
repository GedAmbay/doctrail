import { useEffect, useState } from "react";
import type { UserRecord } from "@/types/admin";

export type AuthTransitionMode = "signin" | "signout";

interface AuthLoadingScreenProps {
  mode: AuthTransitionMode;
  user: UserRecord;
  onComplete: () => void;
}

const BARCODE_WEIGHTS = [
  3, 1, 2, 1, 4, 1, 2, 2, 1, 3, 1, 1, 4, 2, 1, 2, 3, 1, 2, 1, 3, 2, 1, 4, 1, 2,
  1, 3, 2, 1, 2, 3, 1, 2, 1, 3, 2, 1, 4, 1, 2, 1, 3, 1, 2, 3, 1, 2,
];

export function AuthLoadingScreen({
  mode,
  user,
  onComplete,
}: AuthLoadingScreenProps) {
  const [fadingOut, setFadingOut] = useState(false);
  const isSignOut = mode === "signout";

  useEffect(() => {
    const fadeDelay = isSignOut ? 1700 : 2400;
    const doneDelay = isSignOut ? 2150 : 2850;

    const fadeTimer = window.setTimeout(() => {
      setFadingOut(true);
    }, fadeDelay);

    const doneTimer = window.setTimeout(() => {
      onComplete();
    }, doneDelay);

    return () => {
      window.clearTimeout(fadeTimer);
      window.clearTimeout(doneTimer);
    };
  }, [isSignOut, onComplete]);

  return (
    <div
      data-tauri-drag-region
      className={`fixed inset-0 z-50 flex flex-col items-center justify-center p-8 select-none transition-opacity duration-450 ease-out ${
        fadingOut ? "pointer-events-none opacity-0" : "opacity-100"
      }`}
      style={{
        background:
          "radial-gradient(75% 65% at 15% 12%, rgba(26, 109, 245, 0.24) 0%, transparent 58%), radial-gradient(70% 65% at 88% 90%, rgba(15, 58, 138, 0.36) 0%, transparent 62%), linear-gradient(140deg, #040711 0%, #071024 46%, #0a1b3d 82%, #0e2859 100%)",
      }}
    >
      {/* Commanding Centered Stage */}
      <div className="relative flex w-full max-w-2xl flex-col items-center">
        {/* Soft Breathing Ambient Halo */}
        <div
          aria-hidden="true"
          className="animate-dt-glow-breathe pointer-events-none absolute -top-16 h-80 w-80 rounded-full bg-[#1a6df5]/25 blur-3xl"
        />

        {/* Big Wordmark Logo + Tagline Below */}
        <div className="relative flex flex-col items-center text-center">
          <img
            src="/doctrail-logo-dark-bg.png?v=3"
            alt="DocTrail"
            className="animate-dt-logo-float h-auto w-[480px] max-w-[82vw] object-contain drop-shadow-[0_18px_46px_rgba(26,109,245,0.38)]"
          />
          <p className="mt-4 text-base font-medium uppercase tracking-[0.34em] text-blue-200/70">
            Document Tracking System
          </p>
        </div>

        {/* Large Glassmorphic Barcode Scanner Stage with Corner Reticles */}
        <div className="relative mt-14 h-32 w-full max-w-[580px] overflow-hidden rounded-2xl border border-white/15 bg-white/[0.045] px-10 py-6 shadow-[0_28px_70px_rgba(2,6,18,0.55),inset_0_1px_0_rgba(255,255,255,0.14)] backdrop-blur-xl">
          {/* Scanner Corner Reticles */}
          <span className="pointer-events-none absolute left-4 top-4 h-5 w-5 rounded-tl border-l-2 border-t-2 border-[#60a5fa]/80" />
          <span className="pointer-events-none absolute right-4 top-4 h-5 w-5 rounded-tr border-r-2 border-t-2 border-[#60a5fa]/80" />
          <span className="pointer-events-none absolute bottom-4 left-4 h-5 w-5 rounded-bl border-b-2 border-l-2 border-[#60a5fa]/80" />
          <span className="pointer-events-none absolute bottom-4 right-4 h-5 w-5 rounded-br border-b-2 border-r-2 border-[#60a5fa]/80" />

          {/* Code 128 Barcode Motif */}
          <div className="flex h-full items-stretch justify-between gap-[3.5px] opacity-75">
            {BARCODE_WEIGHTS.map((w, idx) => (
              <span
                key={idx}
                className="rounded-[0.5px] bg-blue-100/85"
                style={{ width: `${w}px` }}
              />
            ))}
          </div>

          {/* Glowing Electric-Blue Laser Beam */}
          <div className="animate-dt-laser-sweep pointer-events-none absolute inset-x-5 top-0">
            <div className="h-[3.5px] w-full rounded-full bg-[#60a5fa] shadow-[0_0_24px_6px_rgba(26,109,245,0.95)]" />
          </div>
        </div>

        {/* Wide Sleek Progress Bar */}
        <div className="mt-9 h-2 w-full max-w-[580px] overflow-hidden rounded-full bg-white/12">
          <div
            className={`${
              isSignOut
                ? "animate-dt-progress-fill-fast"
                : "animate-dt-progress-fill"
            } h-full w-full rounded-full bg-gradient-to-r from-[#1a6df5] via-[#60a5fa] to-white shadow-[0_0_18px_rgba(96,165,250,0.8)]`}
          />
        </div>

        {/* Status Text */}
        <p className="mt-6 text-xl font-medium tracking-wide text-white/95">
          {isSignOut ? "Signing out..." : `Welcome back, ${user.username}`}
        </p>
        <p className="mt-1.5 text-base text-blue-200/65">
          {isSignOut
            ? "Securing your session"
            : "Preparing your workspace"}
        </p>
      </div>
    </div>
  );
}
