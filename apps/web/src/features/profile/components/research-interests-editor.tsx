"use client";

import { useEffect, useMemo, useState } from "react";
import { X } from "lucide-react";
import { toast } from "sonner";
import { FormError } from "@/components/forms/form-error";
import { SearchField } from "@/components/forms/search-field";
import { EmptyState } from "@/components/shared/empty-state";
import { ErrorState } from "@/components/shared/error-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import {
  useResearchAreas,
  useUpdateResearchInterests
} from "@/features/profile/hooks/use-profile";
import { MAX_RESEARCH_INTERESTS } from "@/features/profile/schemas";
import type { StaffResearchInterestItem } from "@/features/profile/types";
import { ApiError } from "@/services/api-client";

export interface ResearchInterestsEditorProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialInterests: StaffResearchInterestItem[];
}

export function ResearchInterestsEditor({
  open,
  onOpenChange,
  initialInterests
}: ResearchInterestsEditorProps) {
  const [search, setSearch] = useState("");
  const [selectedMap, setSelectedMap] = useState<Map<string, string>>(new Map());
  const [serverError, setServerError] = useState<string | null>(null);

  const areasQuery = useResearchAreas({ limit: 100 });
  const updateMutation = useUpdateResearchInterests();

  useEffect(() => {
    if (open) {
      setSearch("");
      setServerError(null);
      setSelectedMap(new Map(initialInterests.map((item) => [item.areaId, item.name])));
    }
  }, [open, initialInterests]);

  const allAreas = useMemo(() => areasQuery.data?.data ?? [], [areasQuery.data?.data]);

  const filteredAreas = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return allAreas;
    return allAreas.filter(
      (area) =>
        area.name.toLowerCase().includes(term) ||
        (area.description?.toLowerCase().includes(term) ?? false)
    );
  }, [allAreas, search]);

  const selectedEntries = useMemo(() => Array.from(selectedMap.entries()), [selectedMap]);
  const limitReached = selectedMap.size >= MAX_RESEARCH_INTERESTS;

  function toggleArea(areaId: string, name: string) {
    setServerError(null);
    setSelectedMap((prev) => {
      const next = new Map(prev);
      if (next.has(areaId)) {
        next.delete(areaId);
      } else {
        if (next.size >= MAX_RESEARCH_INTERESTS) {
          setServerError(
            `You can select up to ${MAX_RESEARCH_INTERESTS} research interests.`
          );
          return prev;
        }
        next.set(areaId, name);
      }
      return next;
    });
  }

  function removeSelected(areaId: string) {
    setServerError(null);
    setSelectedMap((prev) => {
      const next = new Map(prev);
      next.delete(areaId);
      return next;
    });
  }

  function handleOpenChange(nextOpen: boolean) {
    if (updateMutation.isPending) return;
    onOpenChange(nextOpen);
  }

  async function handleSave() {
    setServerError(null);
    try {
      await updateMutation.mutateAsync(Array.from(selectedMap.keys()));
      toast.success("Research interests updated.");
      onOpenChange(false);
    } catch (error) {
      setServerError(
        error instanceof ApiError
          ? error.message
          : "Unable to save research interests. Please try again."
      );
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-xl max-h-[90dvh] flex flex-col">
        <DialogHeader>
          <DialogTitle>Edit research interests</DialogTitle>
          <DialogDescription>
            Choose up to {MAX_RESEARCH_INTERESTS} areas from the university research taxonomy that best describe your work.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 overflow-y-auto pr-1">
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2 text-caption text-muted-foreground">
              <span aria-live="polite">
                {selectedMap.size} of {MAX_RESEARCH_INTERESTS} selected
              </span>
              {selectedMap.size > 0 && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-auto px-2 py-0.5 text-caption"
                  disabled={updateMutation.isPending}
                  onClick={() => {
                    setServerError(null);
                    setSelectedMap(new Map());
                  }}
                >
                  Clear selection
                </Button>
              )}
            </div>

            {selectedEntries.length > 0 && (
              <div className="flex flex-wrap gap-1.5 rounded-md border border-border bg-muted/30 p-2.5">
                {selectedEntries.map(([areaId, name]) => (
                  <Badge key={areaId} variant="secondary" className="gap-1 pr-1">
                    <span>{name}</span>
                    <button
                      type="button"
                      aria-label={`Remove ${name}`}
                      disabled={updateMutation.isPending}
                      onClick={() => removeSelected(areaId)}
                      className="rounded-xs p-0.5 hover:bg-hover-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <X aria-hidden="true" className="size-3" />
                    </button>
                  </Badge>
                ))}
              </div>
            )}
          </div>

          <SearchField
            label="Search research areas"
            placeholder="Filter taxonomy by discipline or keyword..."
            value={search}
            onValueChange={setSearch}
            disabled={areasQuery.isLoading || updateMutation.isPending}
          />

          {areasQuery.isLoading ? (
            <div role="status" className="space-y-2" aria-label="Loading research areas">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
          ) : areasQuery.isError ? (
            <ErrorState
              title="Unable to load research areas"
              description="The research taxonomy could not be retrieved right now."
              onRetry={() => void areasQuery.refetch()}
            />
          ) : allAreas.length === 0 ? (
            <EmptyState
              title="No research areas available"
              description="The university research taxonomy does not have any active entries yet."
            />
          ) : filteredAreas.length === 0 ? (
            <EmptyState
              title="No matching research areas"
              description={`No taxonomy entries matched "${search.trim()}". Your current selections have been preserved.`}
            />
          ) : (
            <ul
              className="max-h-64 divide-y divide-border overflow-y-auto rounded-md border border-border"
              aria-label="Available research areas"
            >
              {filteredAreas.map((area) => {
                const checked = selectedMap.has(area.id);
                const checkboxId = `research-area-${area.id}`;
                const disabled = updateMutation.isPending || (!checked && limitReached);
                return (
                  <li key={area.id} className="flex items-start gap-3 px-3 py-2.5">
                    <Checkbox
                      id={checkboxId}
                      checked={checked}
                      disabled={disabled}
                      onCheckedChange={() => toggleArea(area.id, area.name)}
                      className="mt-0.5"
                    />
                    <label
                      htmlFor={checkboxId}
                      className="min-w-0 flex-1 cursor-pointer space-y-0.5 text-body-sm"
                    >
                      <span className="block font-medium text-foreground">{area.name}</span>
                      {area.description && (
                        <span className="block text-caption text-muted-foreground">
                          {area.description}
                        </span>
                      )}
                    </label>
                  </li>
                );
              })}
            </ul>
          )}

          {serverError && <FormError>{serverError}</FormError>}
        </div>

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            disabled={updateMutation.isPending}
            onClick={() => handleOpenChange(false)}
          >
            Cancel
          </Button>
          <Button
            type="button"
            disabled={areasQuery.isLoading || areasQuery.isError}
            isLoading={updateMutation.isPending}
            onClick={handleSave}
          >
            Save changes
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
