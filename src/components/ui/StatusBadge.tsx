import { Badge, type BadgeVariant } from "@/components/ui/Badge";

const STATUS_MAP: Record<string, { label: string; variant: BadgeVariant }> = {
  in: { label: "IN / Received", variant: "in" },
  out: { label: "OUT / Released", variant: "out" },
  pending: { label: "Pending", variant: "pending" },
  completed: { label: "Completed", variant: "in" },
  archived: { label: "Archived", variant: "neutral" },
  attention: { label: "Attention", variant: "attention" },
  IN: { label: "IN", variant: "in" },
  OUT: { label: "OUT", variant: "out" },
  VOID: { label: "VOID", variant: "attention" },
  CORRECTION: { label: "CORRECTION", variant: "pending" },
};

export function StatusBadge({ status }: { status: string }) {
  const entry = STATUS_MAP[status] ?? {
    label: status.toUpperCase(),
    variant: "neutral" as const,
  };
  return <Badge variant={entry.variant}>{entry.label}</Badge>;
}
