import { cn } from "@/lib/utils";

const STATUS_MAP: Record<string, { label: string; text: string }> = {
  in: { label: "Received", text: "text-[#28b473]" },
  out: { label: "Released", text: "text-[#e39a3b]" },
  pending: { label: "Pending", text: "text-[#8c909c]" },
  completed: { label: "Completed", text: "text-[#28b473]" },
  archived: { label: "Archived", text: "text-[#9ca0ac]" },
  attention: { label: "Attention", text: "text-[#1a6df5]" },
  IN: { label: "IN", text: "text-[#28b473]" },
  OUT: { label: "OUT", text: "text-[#e39a3b]" },
  VOID: { label: "Void", text: "text-[#1a6df5]" },
  CORRECTION: { label: "Correction", text: "text-[#8b5cf6]" },
};

export function StatusBadge({ status }: { status: string }) {
  const entry = STATUS_MAP[status] ?? {
    label: status,
    text: "text-[#6b7080]",
  };
  return (
    <span
      className={cn(
        "inline-flex items-center text-[13px] font-semibold",
        entry.text
      )}
    >
      {entry.label}
    </span>
  );
}
