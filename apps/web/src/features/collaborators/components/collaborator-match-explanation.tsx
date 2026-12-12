import { Badge } from "@/components/ui/badge";
import type { CollaboratorMatchEvidenceItem } from "@/features/collaborators/types";

export interface CollaboratorMatchExplanationProps {
  items: CollaboratorMatchEvidenceItem[];
}

export function CollaboratorMatchExplanation({ items }: CollaboratorMatchExplanationProps) {
  if (items.length === 0) {
    return null;
  }

  return (
    <div
      className="space-y-1.5 rounded-md border border-border bg-surface p-2.5"
      aria-label="Why you are matched"
    >
      <p className="text-caption font-medium text-foreground">Why you&apos;re matched</p>
      <ul className="space-y-1.5 text-caption text-muted-foreground">
        {items.map((item) => (
          <li key={`${item.type}-${item.detail}`} className="space-y-0.5">
            <div className="flex flex-wrap items-baseline gap-1.5">
              <Badge variant="outline" className="shrink-0 px-1.5 py-0 text-caption font-normal">
                {item.label}
              </Badge>
              <span className="min-w-0 break-words text-foreground">{item.detail}</span>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
