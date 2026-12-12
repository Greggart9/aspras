"use client";

import { ExternalLink, Eye, Globe, Lock, Mail, MapPin } from "lucide-react";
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
      <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-xl">
        <SheetHeader>
          <SheetTitle className="flex items-center gap-2">
            <Eye aria-hidden="true" className="size-4" />
            Public academic profile preview
          </SheetTitle>
          <SheetDescription>
            Private preview of what the public academic staff directory displays when your profile
            is public. Opening this preview does not change your visibility setting.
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
          <div className="space-y-5 pb-6">
            <Alert>
              {preview.isPubliclyEligible ? (
                <Globe aria-hidden="true" className="size-4" />
              ) : (
                <Lock aria-hidden="true" className="size-4" />
              )}
              <AlertTitle>
                {preview.isPubliclyEligible
                  ? "Eligible for public academic staff discovery"
                  : "Currently private (not publicly discoverable)"}
              </AlertTitle>
              <AlertDescription>
                {preview.isPubliclyEligible
                  ? "Your visibility setting is enabled and your academic profile can appear in public university discovery."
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

            {(preview.institutionalEmail || preview.officeLocation) && (
              <div className="space-y-1.5 text-body-sm text-foreground">
                {preview.institutionalEmail && (
                  <p className="flex items-center gap-2">
                    <Mail aria-hidden="true" className="size-4 text-muted-foreground" />
                    <span>{preview.institutionalEmail}</span>
                  </p>
                )}
                {preview.officeLocation && (
                  <p className="flex items-center gap-2">
                    <MapPin aria-hidden="true" className="size-4 text-muted-foreground" />
                    <span>{preview.officeLocation}</span>
                  </p>
                )}
              </div>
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

            {preview.specializations.length > 0 && (
              <div className="space-y-2">
                <h4 className="text-body-sm font-semibold text-foreground">
                  Areas of specialization
                </h4>
                <div className="flex flex-wrap gap-1.5">
                  {preview.specializations.map((item) => (
                    <Badge key={item} variant="secondary" className="font-normal">
                      {item}
                    </Badge>
                  ))}
                </div>
              </div>
            )}

            <div className="space-y-2">
              <h4 className="text-body-sm font-semibold text-foreground">
                Academic qualifications
              </h4>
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

            {(preview.teachingInterests.length > 0 || preview.coursesTaught.length > 0) && (
              <div className="space-y-2">
                <h4 className="text-body-sm font-semibold text-foreground">
                  Teaching &amp; courses taught
                </h4>
                {preview.teachingInterests.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {preview.teachingInterests.map((item) => (
                      <Badge key={item} variant="outline" className="font-normal">
                        {item}
                      </Badge>
                    ))}
                  </div>
                )}
                {preview.coursesTaught.length > 0 && (
                  <ul className="space-y-1 text-body-sm text-muted-foreground">
                    {preview.coursesTaught.map((course) => (
                      <li key={course.id}>
                        <span className="font-medium text-foreground">
                          {course.code ? `${course.code}: ` : ""}
                          {course.title}
                        </span>
                        {course.level ? ` (${course.level})` : ""}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            {preview.experiences.length > 0 && (
              <div className="space-y-2">
                <h4 className="text-body-sm font-semibold text-foreground">
                  Academic &amp; professional experience
                </h4>
                <ul className="space-y-2 text-body-sm">
                  {preview.experiences.map((exp) => (
                    <li key={exp.id}>
                      <p className="font-medium text-foreground">{exp.role}</p>
                      <p className="text-muted-foreground">
                        {exp.institution} ·{" "}
                        {exp.isCurrent
                          ? `${exp.startYear} – Present`
                          : exp.endYear
                            ? `${exp.startYear} – ${exp.endYear}`
                            : exp.startYear}
                      </p>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {preview.achievements.length > 0 && (
              <div className="space-y-2">
                <h4 className="text-body-sm font-semibold text-foreground">
                  Achievements &amp; memberships
                </h4>
                <ul className="space-y-1.5 text-body-sm">
                  {preview.achievements.map((item) => (
                    <li key={item.id}>
                      <span className="font-medium text-foreground">{item.title}</span>
                      <span className="text-muted-foreground">
                        {" "}
                        — {item.issuer}
                        {item.year ? ` (${item.year})` : ""}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="space-y-2">
              <h4 className="text-body-sm font-semibold text-foreground">
                Research interests &amp; contributions
              </h4>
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
              {preview.verifiedPublicationCount > 0 && (
                <p className="text-caption text-muted-foreground">
                  {preview.verifiedPublicationCount} verified{" "}
                  {preview.verifiedPublicationCount === 1 ? "publication" : "publications"} linked to
                  this profile.
                </p>
              )}
            </div>

            {(preview.orcidUrl || preview.googleScholarUrl || preview.websiteUrl) && (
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
                  {preview.websiteUrl && (
                    <a
                      href={preview.websiteUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-medium text-primary underline-offset-4 hover:underline"
                    >
                      Academic website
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
