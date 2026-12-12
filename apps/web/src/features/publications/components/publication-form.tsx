"use client";

import { useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { AlertTriangle, Plus, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { FormError } from "@/components/forms/form-error";
import { SelectField, type SelectOption } from "@/components/forms/select-field";
import { TextField } from "@/components/forms/text-field";
import { TextareaField } from "@/components/forms/textarea-field";
import { ConfirmationDialog } from "@/components/shared/confirmation-dialog";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { routes } from "@/config/routes";
import {
  PUBLICATION_LIMITS,
  PUBLICATION_TYPE_LABELS,
  PUBLICATION_TYPES,
  PUBLICATION_VENUE_LABELS
} from "@/features/publications/constants";
import {
  useCreatePublicationDraft,
  useSubmitPublication,
  useUpdatePublication
} from "@/features/publications/hooks/use-publications";
import {
  publicationFormSchema,
  validateForSubmission,
  type PublicationFormValues
} from "@/features/publications/schemas";
import type {
  PotentialDuplicateItem,
  PublicationAuthorDraft,
  PublicationMutationPayload,
  StaffPublicationDetail
} from "@/features/publications/types";
import { ApiError } from "@/services/api-client";
import { checkPublicationDuplicatesRequest } from "@/services/publication.service";
import { PublicationAuthorsEditor } from "./publication-authors-editor";

const PUBLICATION_TYPE_OPTIONS: SelectOption[] = PUBLICATION_TYPES.map((type) => ({
  value: type,
  label: PUBLICATION_TYPE_LABELS[type]
}));

export interface PublicationFormProps {
  mode: "create" | "edit";
  publication?: StaffPublicationDetail;
  submitterStaffId: string | null;
  submitterDisplayName: string;
}

function buildInitialAuthors(
  publication: StaffPublicationDetail | undefined,
  submitterStaffId: string | null,
  submitterDisplayName: string
): PublicationAuthorDraft[] {
  if (publication) {
    return publication.authors.map((a) =>
      a.kind === "INTERNAL" && a.academicStaffId
        ? {
            localId: a.id,
            kind: "INTERNAL",
            academicStaffId: a.academicStaffId,
            displayName: a.displayName,
            departmentName: a.departmentName,
            academicRank: a.academicRank,
            isCorresponding: a.isCorresponding
          }
        : {
            localId: a.id,
            kind: "EXTERNAL",
            displayName: a.displayName,
            affiliation: a.affiliation,
            isCorresponding: a.isCorresponding
          }
    );
  }

  if (submitterStaffId) {
    return [
      {
        localId: `internal-${submitterStaffId}`,
        kind: "INTERNAL",
        academicStaffId: submitterStaffId,
        displayName: submitterDisplayName,
        isCorresponding: true
      }
    ];
  }

  return [];
}

export function PublicationForm({
  mode,
  publication,
  submitterStaffId,
  submitterDisplayName
}: PublicationFormProps) {
  const router = useRouter();
  const isResubmit = publication?.status === "REJECTED";

  const [authors, setAuthors] = useState<PublicationAuthorDraft[]>(() =>
    buildInitialAuthors(publication, submitterStaffId, submitterDisplayName)
  );
  const [authorsError, setAuthorsError] = useState<string | undefined>(undefined);
  const [keywords, setKeywords] = useState<string[]>(publication?.keywords ?? []);
  const [keywordDraft, setKeywordDraft] = useState("");
  const [keywordError, setKeywordError] = useState<string | undefined>(undefined);
  const [duplicateWarnings, setDuplicateWarnings] = useState<PotentialDuplicateItem[]>([]);
  const [serverError, setServerError] = useState<string | null>(null);
  const [submitConfirmOpen, setSubmitConfirmOpen] = useState(false);
  const [createdDraftId, setCreatedDraftId] = useState<string | null>(publication?.id ?? null);

  const createMutation = useCreatePublicationDraft();
  const updateMutation = useUpdatePublication();
  const submitMutation = useSubmitPublication();
  const isBusy =
    createMutation.isPending || updateMutation.isPending || submitMutation.isPending;

  const form = useForm<PublicationFormValues>({
    resolver: zodResolver(publicationFormSchema),
    defaultValues: {
      title: publication?.title ?? "",
      publicationType: publication?.publicationType ?? "JOURNAL_ARTICLE",
      publicationYear: publication?.publicationYear ? String(publication.publicationYear) : "",
      venue: publication?.venue ?? "",
      abstract: publication?.abstract ?? "",
      doi: publication?.doi ?? "",
      publicationUrl: publication?.publicationUrl ?? ""
    }
  });

  const selectedType = form.watch("publicationType");
  const abstractValue = form.watch("abstract") ?? "";
  const abstractTrimmedLength = abstractValue.trim().length;
  const venueLabel = PUBLICATION_VENUE_LABELS[selectedType];

  function toPayload(values: PublicationFormValues): PublicationMutationPayload {
    return {
      title: values.title.trim(),
      publicationType: values.publicationType,
      abstract: values.abstract.trim() ? values.abstract : null,
      publicationYear: values.publicationYear.trim() ? Number(values.publicationYear.trim()) : null,
      venue: values.venue.trim() ? values.venue.trim() : null,
      doi: values.doi.trim() ? values.doi.trim() : null,
      publicationUrl: values.publicationUrl.trim() ? values.publicationUrl.trim() : null,
      keywords,
      authors: authors.map((author) =>
        author.kind === "INTERNAL"
          ? {
              kind: "INTERNAL",
              academicStaffId: author.academicStaffId,
              isCorresponding: author.isCorresponding
            }
          : {
              kind: "EXTERNAL",
              displayName: author.displayName,
              affiliation: author.affiliation,
              isCorresponding: author.isCorresponding
            }
      )
    };
  }

  function addKeyword() {
    setKeywordError(undefined);
    const clean = keywordDraft.trim().replace(/\s+/g, " ");
    if (!clean) return;
    if (clean.length > PUBLICATION_LIMITS.keywordMax) {
      setKeywordError(`Each keyword must be at most ${PUBLICATION_LIMITS.keywordMax} characters.`);
      return;
    }
    if (keywords.length >= PUBLICATION_LIMITS.maxKeywords) {
      setKeywordError(`You can add at most ${PUBLICATION_LIMITS.maxKeywords} keywords.`);
      return;
    }
    if (keywords.some((k) => k.toLowerCase() === clean.toLowerCase())) {
      setKeywordError("This keyword is already added.");
      return;
    }
    setKeywords([...keywords, clean]);
    setKeywordDraft("");
  }

  async function runDuplicateCheck() {
    const values = form.getValues();
    if (!values.title.trim() && !values.doi.trim()) return;
    try {
      const result = await checkPublicationDuplicatesRequest({
        title: values.title.trim() || undefined,
        publicationYear: values.publicationYear.trim()
          ? Number(values.publicationYear.trim())
          : null,
        doi: values.doi.trim() || null,
        excludePublicationId: createdDraftId ?? undefined
      });
      setDuplicateWarnings(result.potentialDuplicates);
    } catch {
      // Non-blocking advisory check
    }
  }

  async function handleSaveDraft(values: PublicationFormValues) {
    setServerError(null);
    setAuthorsError(undefined);
    const payload = toPayload(values);

    try {
      if (createdDraftId) {
        await updateMutation.mutateAsync({ id: createdDraftId, data: payload });
        toast.success(isResubmit ? "Changes saved." : "Draft saved.");
        if (mode === "create") {
          router.push(`/dashboard/publications/${createdDraftId}/edit`);
        }
      } else {
        const created = await createMutation.mutateAsync(payload);
        setCreatedDraftId(created.id);
        toast.success("Publication draft saved.");
        router.push(`/dashboard/publications/${created.id}/edit`);
      }
    } catch (error) {
      setServerError(
        error instanceof ApiError
          ? error.message
          : "Unable to save publication changes. Please try again."
      );
    }
  }

  async function prepareSubmitForVerification() {
    setServerError(null);
    setAuthorsError(undefined);
    const schemaValid = await form.trigger();
    const values = form.getValues();
    const submissionErrors = validateForSubmission(values, authors, submitterStaffId);

    for (const [field, message] of Object.entries(submissionErrors)) {
      if (field === "authors") {
        setAuthorsError(message);
      } else {
        form.setError(field as keyof PublicationFormValues, { message });
      }
    }

    if (!schemaValid || Object.keys(submissionErrors).length > 0) {
      setServerError("Complete all required submission fields before submitting for verification.");
      return;
    }

    await runDuplicateCheck();
    setSubmitConfirmOpen(true);
  }

  async function confirmSubmitForVerification() {
    setServerError(null);
    const values = form.getValues();
    const payload = toPayload(values);

    let targetId = createdDraftId;
    try {
      if (targetId) {
        await updateMutation.mutateAsync({ id: targetId, data: payload });
      } else {
        const created = await createMutation.mutateAsync(payload);
        targetId = created.id;
        setCreatedDraftId(created.id);
      }
    } catch (error) {
      setServerError(
        error instanceof ApiError
          ? error.message
          : "Unable to save your publication before submission."
      );
      throw error;
    }

    try {
      await submitMutation.mutateAsync(targetId);
      toast.success(
        isResubmit
          ? "Publication resubmitted for verification."
          : "Publication submitted for verification."
      );
      router.push(routes.dashboard.publications);
    } catch (error) {
      // Partial failure safeguard: draft was already created/saved; keep its ID so retrying won't duplicate
      const message =
        error instanceof ApiError
          ? error.message
          : "Your draft was saved, but submission failed. Fix the issues below and retry.";
      setServerError(message);
      if (mode === "create" && targetId) {
        toast.error("Draft saved, but submission could not be completed. Opening your draft.");
        router.push(`/dashboard/publications/${targetId}/edit`);
        return;
      }
      throw error;
    }
  }

  return (
    <>
      <form
        onSubmit={form.handleSubmit(handleSaveDraft)}
        className="space-y-dashboard-gap"
        noValidate
      >
        {duplicateWarnings.length > 0 && (
          <Alert variant="destructive">
            <AlertTriangle aria-hidden="true" className="size-4" />
            <AlertTitle>Potential duplicate notice</AlertTitle>
            <AlertDescription>
              <ul className="mt-1 list-disc space-y-1 pl-4">
                {duplicateWarnings.map((dup, index) => (
                  <li key={`${dup.publicationId ?? "dup"}-${index}`}>
                    <span>{dup.message}</span>
                    {dup.title && (
                      <span className="ml-1 font-medium text-foreground">
                        “{dup.title}”{dup.publicationYear ? ` (${dup.publicationYear})` : ""}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            </AlertDescription>
          </Alert>
        )}

        <Card>
          <CardHeader>
            <CardTitle className="text-heading-sm">1. Publication information</CardTitle>
            <CardDescription>
              Only title and publication type are required to save a draft. Year, venue, and abstract (at least {PUBLICATION_LIMITS.abstractSubmitMin} characters) are required before submitting for verification.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <TextField
              label="Publication title"
              required
              placeholder="Enter the full publication title"
              error={form.formState.errors.title?.message}
              disabled={isBusy}
              {...form.register("title")}
            />

            <div className="grid gap-4 sm:grid-cols-2">
              <SelectField
                label="Publication type"
                required
                options={PUBLICATION_TYPE_OPTIONS}
                value={selectedType}
                onValueChange={(value) =>
                  form.setValue("publicationType", value as PublicationFormValues["publicationType"], {
                    shouldValidate: true
                  })
                }
                error={form.formState.errors.publicationType?.message}
                disabled={isBusy}
              />

              <TextField
                label="Publication year"
                inputMode="numeric"
                placeholder={`e.g., ${new Date().getFullYear()}`}
                description="Required for submission. Cannot be in the future."
                error={form.formState.errors.publicationYear?.message}
                disabled={isBusy}
                {...form.register("publicationYear")}
              />
            </div>

            <TextField
              label={venueLabel}
              placeholder={`Enter the ${venueLabel.toLowerCase()}`}
              description="Required for submission."
              error={form.formState.errors.venue?.message}
              disabled={isBusy}
              {...form.register("venue")}
            />

            <div className="space-y-1.5">
              <TextareaField
                label="Abstract"
                rows={7}
                placeholder="Paste or write the plain-text research abstract..."
                description={`Required for submission (at least ${PUBLICATION_LIMITS.abstractSubmitMin} characters). Plain text only.`}
                error={form.formState.errors.abstract?.message}
                disabled={isBusy}
                {...form.register("abstract")}
              />
              <div className="flex justify-between text-caption text-muted-foreground">
                <span>
                  {abstractTrimmedLength > 0 && abstractTrimmedLength < PUBLICATION_LIMITS.abstractSubmitMin
                    ? `${PUBLICATION_LIMITS.abstractSubmitMin - abstractTrimmedLength} more characters required for submission`
                    : "Plain text abstract"}
                </span>
                <span>
                  {abstractTrimmedLength} / {PUBLICATION_LIMITS.abstractMax}
                </span>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-heading-sm">2. Publication details</CardTitle>
            <CardDescription>
              Optional bibliographic identifiers and author-provided keywords.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField
                label="DOI (optional)"
                placeholder="10.1234/example.2026 or https://doi.org/10.1234/example.2026"
                description="Normalized automatically. Duplicate DOIs across publications are prevented."
                error={form.formState.errors.doi?.message}
                disabled={isBusy}
                {...form.register("doi")}
                onBlur={() => void runDuplicateCheck()}
              />

              <TextField
                label="External publication URL (optional)"
                type="url"
                placeholder="https://example.edu/publications/paper"
                description="Must use HTTPS. Reference link only."
                error={form.formState.errors.publicationUrl?.message}
                disabled={isBusy}
                {...form.register("publicationUrl")}
              />
            </div>

            <div className="space-y-2">
              <label htmlFor="keyword-input" className="block text-body-sm font-medium text-foreground">
                Keywords (optional, up to {PUBLICATION_LIMITS.maxKeywords})
              </label>
              <div className="flex gap-2">
                <Input
                  id="keyword-input"
                  value={keywordDraft}
                  placeholder="Add a keyword and press Add or Enter"
                  disabled={isBusy || keywords.length >= PUBLICATION_LIMITS.maxKeywords}
                  onChange={(event) => {
                    setKeywordError(undefined);
                    setKeywordDraft(event.target.value);
                  }}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") {
                      event.preventDefault();
                      addKeyword();
                    }
                  }}
                />
                <Button
                  type="button"
                  variant="outline"
                  disabled={isBusy || !keywordDraft.trim() || keywords.length >= PUBLICATION_LIMITS.maxKeywords}
                  onClick={addKeyword}
                >
                  <Plus aria-hidden="true" className="size-4" />
                  Add
                </Button>
              </div>
              {keywordError && <FormError>{keywordError}</FormError>}
              {keywords.length > 0 && (
                <ul className="flex flex-wrap gap-1.5 pt-1" aria-label="Added keywords">
                  {keywords.map((kw) => (
                    <li key={kw}>
                      <Badge variant="secondary" className="gap-1 pr-1 font-normal">
                        <span>{kw}</span>
                        <button
                          type="button"
                          aria-label={`Remove keyword ${kw}`}
                          disabled={isBusy}
                          onClick={() => setKeywords(keywords.filter((item) => item !== kw))}
                          className="rounded-xs p-0.5 hover:bg-hover-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          <X aria-hidden="true" className="size-3" />
                        </button>
                      </Badge>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-heading-sm">3. Authors</CardTitle>
            <CardDescription>
              Order authors as published. You must remain included as an internal author, though you may place yourself in any author position.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <PublicationAuthorsEditor
              authors={authors}
              onChange={(next) => {
                setAuthorsError(undefined);
                setAuthors(next);
              }}
              submitterStaffId={submitterStaffId}
              error={authorsError}
              disabled={isBusy}
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-heading-sm">4. Verification information</CardTitle>
            <CardDescription>
              Submitted publications enter the university administrator review queue. While verification is pending—or once verified—metadata is locked to preserve audit integrity.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {serverError && <FormError>{serverError}</FormError>}
            <div className="flex flex-wrap items-center justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={isBusy}
                onClick={() => router.push(routes.dashboard.publications)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                variant="outline"
                isLoading={createMutation.isPending || updateMutation.isPending}
                disabled={submitMutation.isPending}
              >
                {isResubmit ? "Save changes" : "Save draft"}
              </Button>
              <Button
                type="button"
                isLoading={submitMutation.isPending}
                disabled={createMutation.isPending || updateMutation.isPending}
                onClick={() => void prepareSubmitForVerification()}
              >
                {isResubmit ? "Resubmit for verification" : "Submit for verification"}
              </Button>
            </div>
          </CardContent>
        </Card>
      </form>

      <ConfirmationDialog
        open={submitConfirmOpen}
        onOpenChange={setSubmitConfirmOpen}
        title={isResubmit ? "Resubmit publication for verification?" : "Submit publication for verification?"}
        description="Your publication will be reviewed by an administrator. You will not be able to edit it while verification is pending."
        confirmLabel={isResubmit ? "Resubmit for verification" : "Submit for verification"}
        onConfirm={confirmSubmitForVerification}
      />
    </>
  );
}
