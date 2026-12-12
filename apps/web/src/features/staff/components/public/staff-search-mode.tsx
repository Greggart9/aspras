"use client";

import { Search, Sparkles } from "lucide-react";
import type { PublicStaffSearchMode } from "@/features/staff/public-types";
import { cn } from "@/lib/utils";

export interface StaffSearchModeProps {
  value: PublicStaffSearchMode;
  onChange: (next: PublicStaffSearchMode) => void;
  compact?: boolean;
  className?: string;
}

const MODE_OPTIONS: Array<{
  value: PublicStaffSearchMode;
  label: string;
  description: string;
}> = [
  {
    value: "standard",
    label: "Standard search",
    description: "Matches exact names, departments, specializations, and keywords."
  },
  {
    value: "intelligent",
    label: "Intelligent search",
    description:
      "Understands natural-language queries across academic profiles, teaching, and verified research."
  }
];

export function StaffSearchMode({
  value,
  onChange,
  compact = false,
  className
}: StaffSearchModeProps) {
  const activeOption = MODE_OPTIONS.find((option) => option.value === value) ?? MODE_OPTIONS[0];

  return (
    <div className={cn("space-y-2", className)}>
      <div
        role="radiogroup"
        aria-label="Academic staff search mode"
        className="inline-flex flex-wrap items-center gap-1 rounded-md border border-border bg-surface p-1"
      >
        {MODE_OPTIONS.map((option) => {
          const isSelected = option.value === value;
          const Icon = option.value === "intelligent" ? Sparkles : Search;
          return (
            <button
              key={option.value}
              type="button"
              role="radio"
              aria-checked={isSelected}
              onClick={() => onChange(option.value)}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-sm px-3 py-1.5 text-caption font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                isSelected
                  ? "bg-primary text-primary-foreground shadow-xs"
                  : "text-muted-foreground hover:bg-accent hover:text-foreground"
              )}
            >
              <Icon aria-hidden="true" className="size-3.5 shrink-0" />
              <span>{option.label}</span>
            </button>
          );
        })}
      </div>

      {!compact && (
        <p className="text-caption text-muted-foreground">{activeOption.description}</p>
      )}
    </div>
  );
}
