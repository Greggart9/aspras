"use client";

import { useEffect, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { ExternalLink, Globe, Link2, MapPin, Pencil } from "lucide-react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { FormActions } from "@/components/forms/form-actions";
import { FormError } from "@/components/forms/form-error";
import { TextField } from "@/components/forms/text-field";
import { EmptyState } from "@/components/shared/empty-state";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useUpdateProfile } from "@/features/profile/hooks/use-profile";
import {
  professionalLinksFormSchema,
  type ProfessionalLinksFormValues
} from "@/features/profile/schemas";
import { ApiError } from "@/services/api-client";

export interface ProfessionalLinksSectionProps {
  orcid: string | null;
  orcidUrl: string | null;
  googleScholarUrl: string | null;
  websiteUrl: string | null;
  officeLocation: string | null;
  forceEditSignal?: number;
}

export function ProfessionalLinksSection({
  orcid,
  orcidUrl,
  googleScholarUrl,
  websiteUrl,
  officeLocation,
  forceEditSignal = 0
}: ProfessionalLinksSectionProps) {
  const [editing, setEditing] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const updateMutation = useUpdateProfile();

  const form = useForm<ProfessionalLinksFormValues>({
    resolver: zodResolver(professionalLinksFormSchema),
    defaultValues: {
      orcid: orcid ?? "",
      googleScholarUrl: googleScholarUrl ?? "",
      websiteUrl: websiteUrl ?? "",
      officeLocation: officeLocation ?? ""
    }
  });

  useEffect(() => {
    if (forceEditSignal > 0) {
      form.reset({
        orcid: orcid ?? "",
        googleScholarUrl: googleScholarUrl ?? "",
        websiteUrl: websiteUrl ?? "",
        officeLocation: officeLocation ?? ""
      });
      setServerError(null);
      setEditing(true);
    }
  }, [forceEditSignal, orcid, googleScholarUrl, websiteUrl, officeLocation, form]);

  const hasAnyInfo = Boolean(orcid || googleScholarUrl || websiteUrl || officeLocation);

  function openEditor() {
    form.reset({
      orcid: orcid ?? "",
      googleScholarUrl: googleScholarUrl ?? "",
      websiteUrl: websiteUrl ?? "",
      officeLocation: officeLocation ?? ""
    });
    setServerError(null);
    setEditing(true);
  }

  function closeEditor() {
    if (updateMutation.isPending) return;
    setServerError(null);
    setEditing(false);
  }

  async function onSubmit(values: ProfessionalLinksFormValues) {
    setServerError(null);
    try {
      await updateMutation.mutateAsync({
        orcid: values.orcid.trim() ? values.orcid.trim() : null,
        googleScholarUrl: values.googleScholarUrl.trim() ? values.googleScholarUrl.trim() : null,
        websiteUrl: values.websiteUrl.trim() ? values.websiteUrl.trim() : null,
        officeLocation: values.officeLocation.trim() ? values.officeLocation.trim() : null
      });
      toast.success("Professional links and office details saved.");
      setEditing(false);
    } catch (error) {
      setServerError(
        error instanceof ApiError
          ? error.message
          : "Unable to save professional details. Please try again."
      );
    }
  }

  return (
    <Card id="profile-section-links">
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <CardTitle className="text-heading-sm">Professional links &amp; office details</CardTitle>
          <CardDescription>
            Optional self-reported scholarly identifiers, academic homepage, and campus office
            location. Office visibility on your public profile is controlled in Settings.
          </CardDescription>
        </div>
        {!editing && hasAnyInfo && (
          <Button type="button" variant="outline" size="sm" onClick={openEditor}>
            <Pencil aria-hidden="true" className="size-4" />
            Edit links &amp; office
          </Button>
        )}
      </CardHeader>
      <CardContent>
        {editing ? (
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4" noValidate>
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField
                label="ORCID identifier"
                placeholder="0000-0002-1825-0097 or https://orcid.org/..."
                description="Optional. Validated for ORCID format and checksum."
                error={form.formState.errors.orcid?.message}
                disabled={updateMutation.isPending}
                {...form.register("orcid")}
              />
              <TextField
                label="Google Scholar profile URL"
                type="url"
                placeholder="https://scholar.google.com/citations?user=..."
                description="Optional. Must be an HTTPS Google Scholar /citations profile link."
                error={form.formState.errors.googleScholarUrl?.message}
                disabled={updateMutation.isPending}
                {...form.register("googleScholarUrl")}
              />
              <TextField
                label="Academic or departmental website"
                type="url"
                placeholder="https://faculty.university.edu/your-page"
                description="Optional HTTPS link to your personal academic or laboratory website."
                error={form.formState.errors.websiteUrl?.message}
                disabled={updateMutation.isPending}
                {...form.register("websiteUrl")}
              />
              <TextField
                label="Campus office location"
                placeholder="e.g., Room 304, Faculty of Computing Building"
                description="Optional. Hidden publicly unless enabled under Contact Privacy in Settings."
                error={form.formState.errors.officeLocation?.message}
                disabled={updateMutation.isPending}
                {...form.register("officeLocation")}
              />
            </div>
            {serverError && <FormError>{serverError}</FormError>}
            <FormActions
              submitLabel="Save changes"
              cancelLabel="Cancel"
              onCancel={closeEditor}
              isLoading={updateMutation.isPending}
            />
          </form>
        ) : hasAnyInfo ? (
          <dl className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1 rounded-md border border-border p-3">
              <dt className="text-caption font-medium text-muted-foreground">ORCID</dt>
              <dd className="text-body-sm">
                {orcid && orcidUrl ? (
                  <a
                    href={orcidUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 font-medium text-primary underline-offset-4 hover:underline break-all"
                  >
                    <span>{orcid}</span>
                    <ExternalLink aria-hidden="true" className="size-3.5 shrink-0" />
                    <span className="sr-only">(opens in a new tab)</span>
                  </a>
                ) : (
                  <span className="text-muted-foreground">Not added</span>
                )}
              </dd>
            </div>

            <div className="space-y-1 rounded-md border border-border p-3">
              <dt className="text-caption font-medium text-muted-foreground">Google Scholar</dt>
              <dd className="text-body-sm">
                {googleScholarUrl ? (
                  <a
                    href={googleScholarUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 font-medium text-primary underline-offset-4 hover:underline break-all"
                  >
                    <span>View Google Scholar profile</span>
                    <ExternalLink aria-hidden="true" className="size-3.5 shrink-0" />
                    <span className="sr-only">(opens in a new tab)</span>
                  </a>
                ) : (
                  <span className="text-muted-foreground">Not added</span>
                )}
              </dd>
            </div>

            <div className="space-y-1 rounded-md border border-border p-3">
              <dt className="text-caption font-medium text-muted-foreground">Academic website</dt>
              <dd className="text-body-sm">
                {websiteUrl ? (
                  <a
                    href={websiteUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 font-medium text-primary underline-offset-4 hover:underline break-all"
                  >
                    <Globe aria-hidden="true" className="size-3.5 shrink-0" />
                    <span>{websiteUrl}</span>
                    <ExternalLink aria-hidden="true" className="size-3.5 shrink-0" />
                    <span className="sr-only">(opens in a new tab)</span>
                  </a>
                ) : (
                  <span className="text-muted-foreground">Not added</span>
                )}
              </dd>
            </div>

            <div className="space-y-1 rounded-md border border-border p-3">
              <dt className="text-caption font-medium text-muted-foreground">
                Campus office location
              </dt>
              <dd className="text-body-sm">
                {officeLocation ? (
                  <span className="inline-flex items-center gap-1.5 text-foreground">
                    <MapPin aria-hidden="true" className="size-3.5 shrink-0 text-muted-foreground" />
                    <span>{officeLocation}</span>
                  </span>
                ) : (
                  <span className="text-muted-foreground">Not added</span>
                )}
              </dd>
            </div>
          </dl>
        ) : (
          <EmptyState
            icon={<Link2 aria-hidden="true" className="size-5" />}
            title="No professional links or office details added"
            description="Optionally add your ORCID identifier, Google Scholar URL, academic homepage, or campus office location."
            primaryAction={
              <Button type="button" size="sm" onClick={openEditor}>
                Add links &amp; office details
              </Button>
            }
          />
        )}
      </CardContent>
    </Card>
  );
}
