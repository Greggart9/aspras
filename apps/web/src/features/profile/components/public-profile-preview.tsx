"use client";

import { ExternalLink, Eye, Globe, Lock, Mail } from "lucide-react";
import { ErrorState } from "@/components/shared/error-state";
import { UserAvatar } from "@/components/shared/user-avatar";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle
} from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { useMyProfilePreview } from "@/features/profile/hooks/use-profile";

export interface PublicProfilePreviewSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function PublicProfilePreviewSheet({
  open,
  onOpenChange
}: PublicProfilePreviewSheetProps) {
  const previewQuery = useMyProfilePreview(open);
  const preview = previewQuery.data;

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full sm:max-w-xl">
        <SheetHeader>
          <SheetTitle className="flex items-center gap-2">
            <Eye aria-hidden="true" className="size-4" />
            Public profile preview
          </SheetTitle>
          <SheetDescription>
            Private preview of what the future public academic directory would display. Opening this preview does not publish your profile.
          </SheetDescription>
        </SheetHeader>

        {previewQuery.isLoading ? (
          <div className="space-y-4">
            <Skeleton className="h-20 w-full" />
            <Skeleton className="h-28 w-full" />
            <Skeleton className="h-24 w-full" />
          </div>
        ) : previewQuery.isError || !preview ? (
          <ErrorState
            title="Unable to load preview"
            description="Could not generate your public profile preview right now."
            onRetry={() => void previewQuery.refetch()}
          />
        ) : (
          <div className="space-y-5">
            <Alert>
              {preview.isPubliclyEligible ? (
                <Globe aria-hidden="true" className="size-4" />
              ) : (
                <Lock aria-hidden="true" className="size-4" />
              )}
              <AlertTitle>
                {preview.isPubliclyEligible
                  ? "Eligible for future public directory"
                  : "Currently private (not publicly eligible)"}
              </AlertTitle>
              <AlertDescription>
                {preview.isPubliclyEligible
                  ? "Your visibility setting is enabled. The public academic directory itself will be introduced in a later phase."
                  : preview.publicEligibilityReason ??
                    "Your profile is currently hidden from public directory discovery."}
              </AlertDescription>
            </Alert>

            <div className="flex items-center gap-4">
              <UserAvatar name={preview.displayName} src={preview.photoUrl} className="size-16" />
              <div className="min-w-0 space-y-1">
                <h3 className="text-heading-sm font-semibold text-foreground">
                  {preview.displayName}
                </h3>
                <p className="text-body-sm font-medium text-foreground">{preview.academicRank}</p>
                <p className="text-body-sm text-muted-foreground">
                  {preview.department.name} · {preview.faculty.name}
                </p>
              </div>
            </div>

            {preview.institutionalEmail && (
              <p className="flex items-center gap-2 text-body-sm text-foreground">
                <Mail aria-hidden="true" className="size-4 text-muted-foreground" />
                <span>{preview.institutionalEmail}</span>
              </p>
            )}

            <Separator />

            <div className="space-y-2">
              <h4 className="text-body-sm font-semibold text-foreground">Biography</h4>
              {preview.biography ? (
                <p className="whitespace-pre-line wrap-anywhere text-body-sm text-muted-foreground">
                  {preview.biography}
                </p>
              ) : (
                <p className="text-body-sm text-muted-foreground">No biography provided.</p>
              )}
            </div>

            <div className="space-y-2">
              <h4 className="text-body-sm font-semibold text-foreground">Research interests</h4>
              {preview.researchInterests.length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {preview.researchInterests.map((interest) => (
                    <Badge key={interest.areaId} variant="secondary" className="font-normal">
                      {interest.name}
                    </Badge>
                  ))}
                </div>
              ) : (
                <p className="text-body-sm text-muted-foreground">No research interests declared.</p>
              )}
            </div>

            <div className="space-y-2">
              <h4 className="text-body-sm font-semibold text-foreground">Academic qualifications</h4>
              {preview.qualifications.length > 0 ? (
                <ul className="space-y-2 text-body-sm">
                  {preview.qualifications.map((item) => (
                    <li key={item.id} className="space-y-0.5">
                      <p className="font-medium text-foreground">
                        {item.degree} in {item.fieldOfStudy} ({item.year})
                      </p>
                      <p className="text-muted-foreground">{item.institution}</p>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-body-sm text-muted-foreground">No qualifications listed.</p>
              )}
            </div>

            {(preview.orcidUrl || preview.googleScholarUrl) && (
              <div className="space-y-2">
                <h4 className="text-body-sm font-semibold text-foreground">Professional links</h4>
                <div className="flex flex-wrap gap-4 text-body-sm">
                  {preview.orcid && preview.orcidUrl && (
                    <a
                      href={preview.orcidUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-medium text-primary underline-offset-4 hover:underline"
                    >
                      ORCID: {preview.orcid}
                      <ExternalLink aria-hidden="true" className="size-3.5" />
                    </a>
                  )}
                  {preview.googleScholarUrl && (
                    <a
                      href={preview.googleScholarUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-medium text-primary underline-offset-4 hover:underline"
                    >
                      Google Scholar
                      <ExternalLink aria-hidden="true" className="size-3.5" />
                    </a>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}
