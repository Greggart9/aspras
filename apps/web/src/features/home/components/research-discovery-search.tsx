"use client";

import { useState, type FormEvent } from "react";
import { Search } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  buildPublicSearchHref,
  buildPublicStaffFilterHref,
  PUBLIC_SEARCH_MAX_LENGTH,
  type PublicSearchMode
} from "@/config/navigation";
import type { PublicResearchArea } from "@/features/home/types";

export interface ResearchDiscoverySearchProps {
  shortcutAreas?: PublicResearchArea[];
}

export function ResearchDiscoverySearch({ shortcutAreas = [] }: ResearchDiscoverySearchProps) {
  const router = useRouter();
  const [mode, setMode] = useState<PublicSearchMode>("researchers");
  const [query, setQuery] = useState("");

  const placeholder =
    mode === "researchers"
      ? "Search by name or research interest..."
      : "Search publication titles or keywords...";

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const destination = buildPublicSearchHref(mode, query);
    router.push(destination);
  }

  const visibleShortcuts = shortcutAreas.slice(0, 4);

  return (
    <div className="space-y-4">
      <form
        onSubmit={handleSubmit}
        role="search"
        aria-label="Research discovery search"
        className="space-y-3 rounded-lg border border-border bg-card p-3 shadow-xs sm:p-4"
      >
        <div
          role="group"
          aria-label="Search category"
          className="inline-flex rounded-md border border-border bg-surface p-1"
        >
          <button
            type="button"
            aria-pressed={mode === "researchers"}
            onClick={() => setMode("researchers")}
            className={`rounded-sm px-3 py-1.5 text-body-sm font-medium transition-surface ${
              mode === "researchers"
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            Researchers
          </button>
          <button
            type="button"
            aria-pressed={mode === "publications"}
            onClick={() => setMode("publications")}
            className={`rounded-sm px-3 py-1.5 text-body-sm font-medium transition-surface ${
              mode === "publications"
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            Publications
          </button>
        </div>

        <div className="flex flex-col gap-2 sm:flex-row">
          <div className="relative flex-1">
            <label htmlFor="public-discovery-search" className="sr-only">
              {mode === "researchers"
                ? "Search academic researchers"
                : "Search verified publications"}
            </label>
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
            />
            <Input
              id="public-discovery-search"
              type="search"
              value={query}
              maxLength={PUBLIC_SEARCH_MAX_LENGTH}
              placeholder={placeholder}
              onChange={(event) => setQuery(event.target.value)}
              className="pl-9"
            />
          </div>
          <Button type="submit" className="shrink-0">
            Search {mode === "researchers" ? "researchers" : "publications"}
          </Button>
        </div>
      </form>

      {visibleShortcuts.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 text-body-sm">
          <span className="text-caption font-medium text-muted-foreground">
            Explore research areas:
          </span>
          {visibleShortcuts.map((area) => (
            <Link
              key={area.id}
              href={buildPublicStaffFilterHref({ researchArea: area.id })}
              className="focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-full"
            >
              <Badge variant="outline" className="font-normal hover:bg-hover-background">
                {area.name}
              </Badge>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
