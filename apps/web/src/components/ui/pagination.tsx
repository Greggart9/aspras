"use client";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export interface PaginationProps {
  page: number;
  totalPages: number;
  onPageChange: (page: number) => void;
  label?: string;
  disabled?: boolean;
  className?: string;
}

export function Pagination({
  page, totalPages, onPageChange, label = "Pagination", disabled, className
}: PaginationProps) {
  if (totalPages < 1) return null;

  const current = Math.max(1, Math.min(page, totalPages));
  const pages = totalPages <= 5
    ? Array.from({ length: totalPages }, (_, index) => index + 1)
    : [...new Set([1, current - 1, current, current + 1, totalPages])]
        .filter((number) => number > 0 && number <= totalPages)
        .sort((a, b) => a - b);

  return (
    <nav aria-label={label} className={className}>
      <ul className="flex flex-wrap items-center gap-1">
        <li><Button variant="outline" size="sm" disabled={disabled || current === 1} onClick={() => onPageChange(current - 1)}>Previous</Button></li>
        {pages.map((number, index) => (
          <li key={number} className="flex items-center gap-1">
            {index > 0 && number - pages[index - 1] > 1 && <span className="px-1 text-muted-foreground" aria-hidden="true">…</span>}
            <Button
              size="icon"
              variant={number === current ? "default" : "ghost"}
              aria-label={`Page ${number}`}
              aria-current={number === current ? "page" : undefined}
              className={cn(number === current && "underline")}
              disabled={disabled}
              onClick={number === current ? undefined : () => onPageChange(number)}
            >
              {number}
            </Button>
          </li>
        ))}
        <li><Button variant="outline" size="sm" disabled={disabled || current === totalPages} onClick={() => onPageChange(current + 1)}>Next</Button></li>
      </ul>
    </nav>
  );
}
