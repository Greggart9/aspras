"use client";

import { useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowDown, ArrowUp, Plus, Trash2, UserPlus, Users } from "lucide-react";
import { useForm } from "react-hook-form";
import { FormError } from "@/components/forms/form-error";
import { SearchField } from "@/components/forms/search-field";
import { TextField } from "@/components/forms/text-field";
import { EmptyState } from "@/components/shared/empty-state";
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
import { useInternalAuthorOptions } from "@/features/publications/hooks/use-publications";
import {
  externalAuthorFormSchema,
  type ExternalAuthorFormValues
} from "@/features/publications/schemas";
import type {
  InternalAuthorOption,
  PublicationAuthorDraft
} from "@/features/publications/types";

export interface PublicationAuthorsEditorProps {
  authors: PublicationAuthorDraft[];
  onChange: (next: PublicationAuthorDraft[]) => void;
  submitterStaffId: string | null;
  error?: string;
  disabled?: boolean;
}

export function PublicationAuthorsEditor({
  authors,
  onChange,
  submitterStaffId,
  error,
  disabled = false
}: PublicationAuthorsEditorProps) {
  const [internalDialogOpen, setInternalDialogOpen] = useState(false);
  const [externalDialogOpen, setExternalDialogOpen] = useState(false);
  const [search, setSearch] = useState("");

  const authorOptionsQuery = useInternalAuthorOptions(search, internalDialogOpen);
  const selectedInternalIds = new Set(
    authors
      .filter((a): a is Extract<PublicationAuthorDraft, { kind: "INTERNAL" }> => a.kind === "INTERNAL")
      .map((a) => a.academicStaffId)
  );

  const externalForm = useForm<ExternalAuthorFormValues>({
    resolver: zodResolver(externalAuthorFormSchema),
    defaultValues: { displayName: "", affiliation: "" }
  });

  function moveAuthor(index: number, direction: -1 | 1) {
    const target = index + direction;
    if (target < 0 || target >= authors.length) return;
    const next = [...authors];
    const [item] = next.splice(index, 1);
    next.splice(target, 0, item);
    onChange(next);
  }

  function removeAuthor(index: number) {
    const target = authors[index];
    if (!target) return;
    if (
      target.kind === "INTERNAL" &&
      submitterStaffId &&
      target.academicStaffId === submitterStaffId
    ) {
      return;
    }
    onChange(authors.filter((_, idx) => idx !== index));
  }

  function toggleCorresponding(index: number, checked: boolean) {
    onChange(
      authors.map((author, idx) =>
        idx === index ? { ...author, isCorresponding: checked } : author
      )
    );
  }

  function addInternalAuthor(option: InternalAuthorOption) {
    if (selectedInternalIds.has(option.academicStaffId)) return;
    onChange([
      ...authors,
      {
        localId: `internal-${option.academicStaffId}`,
        kind: "INTERNAL",
        academicStaffId: option.academicStaffId,
        displayName: option.displayName,
        departmentName: option.departmentName,
        academicRank: option.academicRank,
        isCorresponding: false
      }
    ]);
    setInternalDialogOpen(false);
    setSearch("");
  }

  function addExternalAuthor(values: ExternalAuthorFormValues) {
    onChange([
      ...authors,
      {
        localId: `external-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        kind: "EXTERNAL",
        displayName: values.displayName.trim(),
        affiliation: values.affiliation.trim() ? values.affiliation.trim() : null,
        isCorresponding: false
      }
    ]);
    externalForm.reset({ displayName: "", affiliation: "" });
    setExternalDialogOpen(false);
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={disabled}
          onClick={() => setInternalDialogOpen(true)}
        >
          <Users aria-hidden="true" className="size-4" />
          Add internal author
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={disabled}
          onClick={() => setExternalDialogOpen(true)}
        >
          <UserPlus aria-hidden="true" className="size-4" />
          Add external author
        </Button>
      </div>

      {authors.length === 0 ? (
        <EmptyState
          title="No authors added"
          description="Include yourself and any internal or external co-authors in publication order."
        />
      ) : (
        <ol className="divide-y divide-border rounded-lg border border-border" aria-label="Publication authors">
          {authors.map((author, index) => {
            const isSubmitter =
              author.kind === "INTERNAL" &&
              submitterStaffId !== null &&
              author.academicStaffId === submitterStaffId;
            const checkboxId = `corresponding-${author.localId}`;

            return (
              <li
                key={author.localId}
                className="flex flex-col gap-3 p-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-caption font-semibold text-muted-foreground">
                      #{index + 1}
                    </span>
                    <span className="text-body-sm font-medium text-foreground">
                      {author.displayName}
                    </span>
                    <Badge variant={author.kind === "INTERNAL" ? "secondary" : "outline"}>
                      {author.kind === "INTERNAL" ? "Internal staff" : "External"}
                    </Badge>
                    {isSubmitter && <Badge variant="info">You (submitter)</Badge>}
                  </div>
                  {author.kind === "INTERNAL" && author.departmentName && (
                    <p className="text-caption text-muted-foreground">
                      {author.academicRank ? `${author.academicRank} · ` : ""}
                      {author.departmentName}
                    </p>
                  )}
                  {author.kind === "EXTERNAL" && author.affiliation && (
                    <p className="text-caption text-muted-foreground">{author.affiliation}</p>
                  )}
                  <div className="flex items-center gap-2 pt-1">
                    <Checkbox
                      id={checkboxId}
                      checked={author.isCorresponding}
                      disabled={disabled}
                      onCheckedChange={(checked) => toggleCorresponding(index, checked === true)}
                    />
                    <label
                      htmlFor={checkboxId}
                      className="cursor-pointer text-caption text-muted-foreground"
                    >
                      Corresponding author
                    </label>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-1">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    disabled={disabled || index === 0}
                    aria-label={`Move ${author.displayName} up`}
                    onClick={() => moveAuthor(index, -1)}
                  >
                    <ArrowUp aria-hidden="true" className="size-4" />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    disabled={disabled || index === authors.length - 1}
                    aria-label={`Move ${author.displayName} down`}
                    onClick={() => moveAuthor(index, 1)}
                  >
                    <ArrowDown aria-hidden="true" className="size-4" />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    disabled={disabled || isSubmitter}
                    aria-label={
                      isSubmitter
                        ? "Submitting author cannot be removed"
                        : `Remove ${author.displayName}`
                    }
                    title={isSubmitter ? "Submitting author must remain in the author list" : undefined}
                    onClick={() => removeAuthor(index)}
                  >
                    <Trash2 aria-hidden="true" className="size-4 text-destructive" />
                  </Button>
                </div>
              </li>
            );
          })}
        </ol>
      )}

      {error && <FormError>{error}</FormError>}

      <Dialog open={internalDialogOpen} onOpenChange={setInternalDialogOpen}>
        <DialogContent className="sm:max-w-lg max-h-[85dvh] flex flex-col">
          <DialogHeader>
            <DialogTitle>Add internal academic staff author</DialogTitle>
            <DialogDescription>
              Search active university academic staff to attribute co-authorship without creating duplicate records.
            </DialogDescription>
          </DialogHeader>

          <SearchField
            label="Search staff"
            placeholder="Search by name or department..."
            value={search}
            onValueChange={setSearch}
          />

          <div className="min-h-40 flex-1 overflow-y-auto rounded-md border border-border">
            {authorOptionsQuery.isLoading ? (
              <div className="space-y-2 p-3">
                <Skeleton className="h-10 w-full" />
                <Skeleton className="h-10 w-full" />
                <Skeleton className="h-10 w-full" />
              </div>
            ) : !authorOptionsQuery.data || authorOptionsQuery.data.length === 0 ? (
              <EmptyState
                title="No matching staff found"
                description="Try a different name or department search term."
              />
            ) : (
              <ul className="divide-y divide-border" aria-label="Internal academic staff options">
                {authorOptionsQuery.data.map((option) => {
                  const alreadyAdded = selectedInternalIds.has(option.academicStaffId);
                  return (
                    <li
                      key={option.academicStaffId}
                      className="flex items-center justify-between gap-3 px-3 py-2.5"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-body-sm font-medium text-foreground">
                          {option.displayName}
                        </p>
                        <p className="truncate text-caption text-muted-foreground">
                          {option.academicRank} · {option.departmentName} ({option.departmentCode})
                        </p>
                      </div>
                      <Button
                        type="button"
                        variant={alreadyAdded ? "outline" : "secondary"}
                        size="sm"
                        disabled={alreadyAdded}
                        onClick={() => addInternalAuthor(option)}
                      >
                        {alreadyAdded ? (
                          "Added"
                        ) : (
                          <>
                            <Plus aria-hidden="true" className="size-3.5" />
                            Select
                          </>
                        )}
                      </Button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setInternalDialogOpen(false)}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={externalDialogOpen} onOpenChange={setExternalDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Add external co-author</DialogTitle>
            <DialogDescription>
              External collaborators do not need an ASPRAS account. Enter their bibliographic display name and optional institutional affiliation.
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={externalForm.handleSubmit(addExternalAuthor)}
            className="space-y-4"
            noValidate
          >
            <TextField
              label="Full display name"
              required
              placeholder="e.g., Dr. Claire Moreau"
              error={externalForm.formState.errors.displayName?.message}
              {...externalForm.register("displayName")}
            />
            <TextField
              label="Institutional affiliation"
              placeholder="Optional — e.g., Harborview Research Institute"
              error={externalForm.formState.errors.affiliation?.message}
              {...externalForm.register("affiliation")}
            />
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setExternalDialogOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit">Add external author</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
