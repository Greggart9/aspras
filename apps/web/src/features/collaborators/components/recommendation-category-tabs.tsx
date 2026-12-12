"use client";

import type { CollaboratorCategory } from "@/features/collaborators/types";
import { cn } from "@/lib/utils";

export interface RecommendationCategoryTabsProps {
  value: CollaboratorCategory;
  onChange: (next: CollaboratorCategory) => void;
}

const CATEGORY_OPTIONS: Array<{ value: CollaboratorCategory; label: string }> = [
  { value: "all", label: "All recommendations" },
  { value: "new", label: "New collaborators" },
  { value: "previous_coauthors", label: "Previous co-authors" },
  { value: "cross_department", label: "Cross-department" },
  { value: "cross_faculty", label: "Cross-faculty" }
];

export function RecommendationCategoryTabs({
  value,
  onChange
}: RecommendationCategoryTabsProps) {
  return (
    <div
      role="radiogroup"
      aria-label="Collaborator recommendation categories"
      className="flex flex-wrap items-center gap-1.5 rounded-lg border border-border bg-surface p-1.5"
    >
      {CATEGORY_OPTIONS.map((option) => {
        const selected = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={selected}
            onClick={() => onChange(option.value)}
            className={cn(
              "rounded-md px-3 py-1.5 text-body-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              selected
                ? "bg-primary text-primary-foreground shadow-xs"
                : "text-muted-foreground hover:bg-accent hover:text-foreground"
            )}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
