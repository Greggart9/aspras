"use client";

import { Compass } from "lucide-react";

export const INTELLIGENT_STAFF_SEARCH_EXAMPLES = [
  "who teaches power systems and renewable microgrids",
  "machine learning and medical imaging diagnostics",
  "cybersecurity and digital forensics expert",
  "environmental policy and water resource management"
] as const;

export interface SearchExampleQueriesProps {
  onSelect: (query: string) => void;
  examples?: readonly string[];
}

export function SearchExampleQueries({
  onSelect,
  examples = INTELLIGENT_STAFF_SEARCH_EXAMPLES
}: SearchExampleQueriesProps) {
  return (
    <div
      className="flex flex-wrap items-center gap-2 text-caption text-muted-foreground"
      aria-label="Example natural-language academic expertise queries"
    >
      <span className="inline-flex items-center gap-1.5 whitespace-nowrap font-medium text-foreground">
        <Compass aria-hidden="true" className="size-3.5 text-accent-editorial-ink" />
        Try natural-language search:
      </span>
      {examples.map((example) => (
        <button
          key={example}
          type="button"
          onClick={() => onSelect(example)}
          className="max-w-full truncate whitespace-nowrap rounded-full border border-border bg-surface-raised px-3 py-1 text-left text-caption text-foreground transition-colors duration-fast hover:border-border-strong hover:bg-hover-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          &ldquo;{example}&rdquo;
        </button>
      ))}
    </div>
  );
}
