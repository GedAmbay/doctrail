import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export type BadgeVariant =
  | "neutral"
  | "in"
  | "out"
  | "pending"
  | "attention"
  | "navy";

const variantStyles: Record<BadgeVariant, string> = {
  neutral: "bg-slate-100 text-slate-700 border-slate-200",
  in: "bg-emerald-50 text-emerald-700 border-emerald-200",
  out: "bg-amber-50 text-amber-800 border-amber-200",
  pending: "bg-blue-50 text-blue-700 border-blue-200",
  attention: "bg-red-50 text-red-700 border-red-200",
  navy: "bg-[#0f2942] text-white border-[#0f2942]",
};

interface BadgeProps {
  children: ReactNode;
  variant?: BadgeVariant;
  className?: string;
}

export function Badge({
  children,
  variant = "neutral",
  className,
}: BadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium",
        variantStyles[variant],
        className
      )}
    >
      {children}
    </span>
  );
}
