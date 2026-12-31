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
  neutral: "bg-[#f4f5f8] text-[#6b7080]",
  in: "bg-[#eefaf4] text-[#22a668]",
  out: "bg-[#fef7ec] text-[#d98a2b]",
  pending: "bg-[#f4f5f8] text-[#6b7080]",
  attention: "bg-[#eff6ff] text-[#1a6df5]",
  navy: "bg-[#eff6ff] text-[#1a6df5]",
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
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium",
        variantStyles[variant],
        className
      )}
    >
      {children}
    </span>
  );
}
