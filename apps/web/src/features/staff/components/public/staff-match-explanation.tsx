import { Badge } from "@/components/ui/badge";
import type { StaffMatchEvidenceItem } from "@/features/home/types";

export interface StaffMatchExplanationProps {
  items?: StaffMatchEvidenceItem[];
}

export function StaffMatchExplanation({ items }: StaffMatchExplanationProps) {
  if (!items || items.length === 0) {
    return null;
  }

  return (
    <div
      className="space-y-1.5 rounded-md border border-border bg-surface p-2.5"
      aria-label="Why this staff member matches"
    >
      <p className="text-caption font-medium text-foreground">Why this staff member matches</p>
      <ul className="space-y-1 text-caption text-muted-foreground">
        {items.map((item) => (
          <li key={`${item.kind}-${item.detail}`} className="flex flex-wrap items-baseline gap-1.5">
            <Badge variant="outline" className="shrink-0 px-1.5 py-0 text-caption font-normal">
              {item.label}
            </Badge>
            <span className="min-w-0 break-words text-foreground">{item.detail}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
