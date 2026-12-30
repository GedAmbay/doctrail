import type { ReactNode } from "react";
import { Card, CardContent } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";

interface ModulePlaceholderProps {
  icon: ReactNode;
  title: string;
  description: string;
  plannedStep: string;
  capabilities: string[];
}

export function ModulePlaceholder({
  icon,
  title,
  description,
  plannedStep,
  capabilities,
}: ModulePlaceholderProps) {
  return (
    <Card>
      <CardContent className="flex flex-col gap-5 p-6">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-start gap-4">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-[#0f2942]/10 text-[#0f2942]">
              {icon}
            </div>
            <div>
              <h2 className="text-lg font-semibold text-slate-900">{title}</h2>
              <p className="mt-1 text-sm text-slate-600">{description}</p>
            </div>
          </div>
          <Badge variant="pending">{plannedStep}</Badge>
        </div>

        <div className="rounded-md border border-slate-200 bg-slate-50/80 p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Planned Module Scope
          </p>
          <ul className="mt-2.5 grid gap-2 sm:grid-cols-2">
            {capabilities.map((item) => (
              <li
                key={item}
                className="flex items-start gap-2 text-sm text-slate-700"
              >
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#1d4ed8]" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>
      </CardContent>
    </Card>
  );
}
