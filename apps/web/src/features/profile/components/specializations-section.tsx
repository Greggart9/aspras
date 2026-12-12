"use client";

import { useEffect, useState, type KeyboardEvent } from "react";
import { Compass, Pencil, Plus, X } from "lucide-react";
import { toast } from "sonner";
import { FormActions } from "@/components/forms/form-actions";
import { FormError } from "@/components/forms/form-error";
import { EmptyState } from "@/components/shared/empty-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useUpdateSpecializations } from "@/features/profile/hooks/use-profile";
import { MAX_SPECIALIZATIONS, PROFILE_TAG_MAX_LENGTH } from "@/features/profile/schemas";
import { ApiError } from "@/services/api-client";

export interface SpecializationsSectionProps {
  specializations: string[];
  forceEditSignal?: number;
}

export function SpecializationsSection({
  specializations,
  forceEditSignal = 0
}: SpecializationsSectionProps) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<string[]>(specializations);
  const [inputValue, setInputValue] = useState("");
  const [inputError, setInputError] = useState<string | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);
  const updateMutation = useUpdateSpecializations();

  useEffect(() => {
    if (forceEditSignal > 0) {
      setDraft(specializations);
      setInputValue("");
      setInputError(null);
      setServerError(null);
      setEditing(true);
    }
  }, [forceEditSignal, specializations]);

  function openEditor() {
    setDraft(specializations);
    setInputValue("");
    setInputError(null);
    setServerError(null);
    setEditing(true);
  }

  function closeEditor() {
    if (updateMutation.isPending) return;
    setEditing(false);
    setInputError(null);
    setServerError(null);
  }

  function addEntry() {
    const cleaned = inputValue.trim().replace(/\s+/g, " ");
    if (!cleaned) return;
    if (cleaned.length > PROFILE_TAG_MAX_LENGTH) {
      setInputError(`Each specialization must be at most ${PROFILE_TAG_MAX_LENGTH} characters.`);
      return;
    }
    if (draft.length >= MAX_SPECIALIZATIONS) {
      setInputError(`You can list up to ${MAX_SPECIALIZATIONS} areas of specialization.`);
      return;
    }
    if (draft.some((item) => item.toLowerCase() === cleaned.toLowerCase())) {
      setInputError("This specialization is already listed.");
      return;
    }
    setDraft((prev) => [...prev, cleaned]);
    setInputValue("");
    setInputError(null);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Enter") {
      event.preventDefault();
      addEntry();
    }
  }

  function removeEntry(target: string) {
    setDraft((prev) => prev.filter((item) => item !== target));
    setInputError(null);
  }

  async function handleSave() {
    setServerError(null);
    const pending = inputValue.trim().replace(/\s+/g, " ");
    const nextList = [...draft];
    if (pending) {
      if (pending.length > PROFILE_TAG_MAX_LENGTH) {
        setInputError(`Each specialization must be at most ${PROFILE_TAG_MAX_LENGTH} characters.`);
        return;
      }
      if (!nextList.some((item) => item.toLowerCase() === pending.toLowerCase())) {
        if (nextList.length >= MAX_SPECIALIZATIONS) {
          setInputError(`You can list up to ${MAX_SPECIALIZATIONS} areas of specialization.`);
          return;
        }
        nextList.push(pending);
      }
    }

    try {
      await updateMutation.mutateAsync(nextList);
      toast.success("Areas of specialization updated.");
      setInputValue("");
      setEditing(false);
    } catch (error) {
      setServerError(
        error instanceof ApiError
          ? error.message
          : "Unable to save areas of specialization. Please try again."
      );
    }
  }

  return (
    <Card id="profile-section-specializations">
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <CardTitle className="text-heading-sm">Areas of specialization</CardTitle>
          <CardDescription>
            Core academic disciplines, subject-matter specialties, and professional competencies
            that describe your expertise.
          </CardDescription>
        </div>
        {!editing && specializations.length > 0 && (
          <Button type="button" variant="outline" size="sm" onClick={openEditor}>
            <Pencil aria-hidden="true" className="size-4" />
            Edit specializations
          </Button>
        )}
      </CardHeader>
      <CardContent>
        {editing ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleSave();
            }}
            className="space-y-4"
            noValidate
          >
            <div className="space-y-2">
              <Label htmlFor="specialization-input">Add an area of specialization</Label>
              <div className="flex flex-col gap-2 sm:flex-row">
                <Input
                  id="specialization-input"
                  value={inputValue}
                  onChange={(e) => {
                    setInputValue(e.target.value);
                    if (inputError) setInputError(null);
                  }}
                  onKeyDown={handleKeyDown}
                  placeholder="e.g., Distributed Systems, Structural Engineering, Clinical Pharmacy"
                  maxLength={PROFILE_TAG_MAX_LENGTH}
                  disabled={updateMutation.isPending}
                />
                <Button
                  type="button"
                  variant="outline"
                  onClick={addEntry}
                  disabled={updateMutation.isPending || !inputValue.trim()}
                >
                  <Plus aria-hidden="true" className="size-4" />
                  Add
                </Button>
              </div>
              <p className="text-caption text-muted-foreground">
                Press Enter or click Add to include an item. {draft.length} of {MAX_SPECIALIZATIONS}{" "}
                added.
              </p>
              {inputError && <FormError>{inputError}</FormError>}
            </div>

            {draft.length > 0 && (
              <div className="flex flex-wrap gap-2" aria-label="Selected areas of specialization">
                {draft.map((item) => (
                  <Badge key={item} variant="secondary" className="gap-1.5 py-1 pr-1.5 font-normal">
                    <span>{item}</span>
                    <button
                      type="button"
                      onClick={() => removeEntry(item)}
                      disabled={updateMutation.isPending}
                      aria-label={`Remove ${item}`}
                      className="rounded-sm p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <X aria-hidden="true" className="size-3" />
                    </button>
                  </Badge>
                ))}
              </div>
            )}

            {serverError && <FormError>{serverError}</FormError>}

            <FormActions
              submitLabel="Save specializations"
              cancelLabel="Cancel"
              onCancel={closeEditor}
              isLoading={updateMutation.isPending}
            />
          </form>
        ) : specializations.length > 0 ? (
          <div className="flex flex-wrap gap-2" aria-label="Areas of specialization">
            {specializations.map((item) => (
              <Badge key={item} variant="secondary" className="font-normal">
                {item}
              </Badge>
            ))}
          </div>
        ) : (
          <EmptyState
            icon={<Compass aria-hidden="true" className="size-5" />}
            title="No areas of specialization listed"
            description="Add your primary academic specialties so students, colleagues, and visitors can understand your domain expertise."
            primaryAction={
              <Button type="button" size="sm" onClick={openEditor}>
                Add specializations
              </Button>
            }
          />
        )}
      </CardContent>
    </Card>
  );
}
