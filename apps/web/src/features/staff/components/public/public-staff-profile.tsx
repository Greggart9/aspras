"use client";

import { useState } from "react";
import {
  ArrowRight,
  Award,
  BookOpen,
  Briefcase,
  Building2,
  Compass,
  ExternalLink,
  FlaskConical,
  Globe,
  GraduationCap,
  Mail,
  MapPin
} from "lucide-react";
import Link from "@/components/motion/curtain-link";
import { PageContainer } from "@/components/layout/page-container";
import { PublicationCard } from "@/components/public/publication-card";
import { EmptyState } from "@/components/shared/empty-state";
import { ErrorState } from "@/components/shared/error-state";
import { UserAvatar } from "@/components/shared/user-avatar";
import { Badge } from "@/components/ui/badge";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator
} from "@/components/ui/breadcrumb";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Pagination } from "@/components/ui/pagination";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  buildPublicPublicationFilterHref,
  buildPublicStaffFilterHref
} from "@/config/navigation";
import { routes } from "@/config/routes";
import type { AchievementCategory } from "@/features/profile/types";
import { usePublicStaffPublications } from "@/features/staff/hooks/use-public-staff";
import type { PublicStaffProfile } from "@/features/staff/public-types";
import { ProfileResearchSummary } from "./profile-research-summary";
import { PublicationDerivedResearchAreas } from "./publication-derived-research-areas";

const ACHIEVEMENT_LABELS: Record<AchievementCategory, string> = {
  AWARD: "Award",
  RECOGNITION: "Recognition",
  CERTIFICATION: "Certification",
  MEMBERSHIP: "Membership",
  HONOR: "Honor",
  OTHER: "Achievement"
};

export interface PublicStaffProfileViewProps {
  profile: PublicStaffProfile;
}

export function PublicStaffProfileView({ profile }: PublicStaffProfileViewProps) {
  const [publicationsPage, setPublicationsPage] = useState(1);

  const publicationsQuery = usePublicStaffPublications(
    profile.id,
    publicationsPage,
    profile.publications.meta.limit,
    profile.publications
  );

  const hasLinks = Boolean(
    profile.professionalLinks.orcidUrl ||
      profile.professionalLinks.googleScholarUrl ||
      profile.professionalLinks.websiteUrl
  );

  const hasContact = Boolean(
    profile.contact.institutionalEmail || profile.contact.officeLocation
  );

  function formatExperienceRange(exp: PublicStaffProfile["experiences"][number]): string {
    if (exp.isCurrent) return `${exp.startYear} – Present`;
    if (exp.endYear) return `${exp.startYear} – ${exp.endYear}`;
    return String(exp.startYear);
  }

  return (
    <div className="bg-background py-8 md:py-10">
      <PageContainer className="space-y-6">
        <Breadcrumb>
          <BreadcrumbList>
            <BreadcrumbItem>
              <BreadcrumbLink asChild>
                <Link href={routes.home}>Home</Link>
              </BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator />
            <BreadcrumbItem>
              <BreadcrumbLink asChild>
                <Link href={routes.staffDirectory}>Academic Staff</Link>
              </BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator />
            <BreadcrumbItem>
              <BreadcrumbPage>{profile.displayName}</BreadcrumbPage>
            </BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>

        {/* Identity-First Profile Header */}
        <header className="rounded-lg border border-border bg-surface-raised p-6 shadow-xs">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-start">
            <UserAvatar
              name={profile.displayName}
              src={profile.photoUrl}
              className="size-20 shrink-0 text-heading-4 sm:size-24"
            />

            <div className="min-w-0 flex-1 space-y-3">
              <div className="space-y-1">
                <h1 className="wrap-anywhere font-serif text-heading-1 font-medium tracking-tight text-foreground md:text-display-sm">
                  {profile.displayName}
                </h1>
                <p className="text-body-lg font-medium text-foreground">{profile.academicRank}</p>
                <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-body-sm text-muted-foreground">
                  <Building2 aria-hidden="true" className="size-4 shrink-0" />
                  <Link
                    href={buildPublicStaffFilterHref({
                      facultyId: profile.faculty.id,
                      departmentId: profile.department.id
                    })}
                    className="underline-offset-4 hover:text-primary hover:underline"
                  >
                    {profile.department.name}
                  </Link>
                  <span aria-hidden="true">·</span>
                  <Link
                    href={buildPublicStaffFilterHref({ facultyId: profile.faculty.id })}
                    className="underline-offset-4 hover:text-primary hover:underline"
                  >
                    {profile.faculty.name}
                  </Link>
                </p>
              </div>

              {profile.specializations.length > 0 && (
                <div className="flex flex-wrap gap-1.5" aria-label="Areas of specialization">
                  {profile.specializations.slice(0, 6).map((item) => (
                    <Link
                      key={item}
                      href={buildPublicStaffFilterHref({ specialization: item })}
                      className="whitespace-nowrap rounded-full border border-border bg-surface px-2.5 py-0.5 text-caption text-foreground transition-interactive duration-fast hover:border-border-strong hover:bg-hover-background"
                    >
                      {item}
                    </Link>
                  ))}
                  {profile.specializations.length > 6 && (
                    <Badge variant="outline" className="font-normal">
                      +{profile.specializations.length - 6} more
                    </Badge>
                  )}
                </div>
              )}

              {(hasContact || hasLinks) && (
                <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-border pt-3 text-body-sm">
                  {profile.contact.institutionalEmail && (
                    <a
                      href={`mailto:${profile.contact.institutionalEmail}`}
                      className="inline-flex items-center gap-1.5 font-medium text-primary underline-offset-4 hover:underline"
                    >
                      <Mail aria-hidden="true" className="size-4 shrink-0" />
                      <span className="break-all">{profile.contact.institutionalEmail}</span>
                    </a>
                  )}

                  {profile.contact.officeLocation && (
                    <span className="inline-flex items-center gap-1.5 text-muted-foreground">
                      <MapPin aria-hidden="true" className="size-4 shrink-0" />
                      <span>{profile.contact.officeLocation}</span>
                    </span>
                  )}

                  {profile.professionalLinks.orcid && profile.professionalLinks.orcidUrl && (
                    <a
                      href={profile.professionalLinks.orcidUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-medium text-primary underline-offset-4 hover:underline"
                    >
                      <span>ORCID: {profile.professionalLinks.orcid}</span>
                      <ExternalLink aria-hidden="true" className="size-3.5 shrink-0" />
                      <span className="sr-only">(opens in a new tab)</span>
                    </a>
                  )}

                  {profile.professionalLinks.googleScholarUrl && (
                    <a
                      href={profile.professionalLinks.googleScholarUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-medium text-primary underline-offset-4 hover:underline"
                    >
                      <span>Google Scholar</span>
                      <ExternalLink aria-hidden="true" className="size-3.5 shrink-0" />
                      <span className="sr-only">(opens in a new tab)</span>
                    </a>
                  )}

                  {profile.professionalLinks.websiteUrl && (
                    <a
                      href={profile.professionalLinks.websiteUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-medium text-primary underline-offset-4 hover:underline"
                    >
                      <Globe aria-hidden="true" className="size-3.5 shrink-0" />
                      <span>Academic website</span>
                      <ExternalLink aria-hidden="true" className="size-3.5 shrink-0" />
                      <span className="sr-only">(opens in a new tab)</span>
                    </a>
                  )}
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Tabbed Profile Sections */}
        <Tabs defaultValue="overview" className="space-y-6">
          <TabsList className="flex h-auto w-full flex-wrap justify-start gap-1">
            <TabsTrigger value="overview">Overview</TabsTrigger>
            <TabsTrigger value="qualifications">
              Qualifications ({profile.qualifications.length})
            </TabsTrigger>
            <TabsTrigger value="teaching">
              Teaching ({profile.teachingInterests.length + profile.coursesTaught.length})
            </TabsTrigger>
            <TabsTrigger value="experience">
              Experience &amp; Achievements (
              {profile.experiences.length + profile.achievements.length})
            </TabsTrigger>
            <TabsTrigger value="research">
              Research &amp; Activity ({profile.researchSummary.verifiedPublicationCount})
            </TabsTrigger>
          </TabsList>

          {/* OVERVIEW TAB */}
          <TabsContent value="overview" className="space-y-6">
            <div className="grid gap-6 lg:grid-cols-[2fr_1fr] lg:items-start">
              <div className="space-y-6">
                <Card>
                  <CardHeader>
                    <CardTitle className="text-heading-5">Professional biography</CardTitle>
                  </CardHeader>
                  <CardContent>
                    {profile.biography ? (
                      <p className="whitespace-pre-line wrap-anywhere text-body-md text-foreground">
                        {profile.biography}
                      </p>
                    ) : (
                      <p className="text-body-sm text-muted-foreground">
                        No professional biography has been provided yet.
                      </p>
                    )}
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2 text-heading-5">
                      <Compass aria-hidden="true" className="size-4 text-primary" />
                      Areas of specialization
                    </CardTitle>
                    <CardDescription>
                      Self-declared academic disciplines and subject-matter specialties.
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    {profile.specializations.length > 0 ? (
                      <div className="flex flex-wrap gap-2">
                        {profile.specializations.map((item) => (
                          <Link
                            key={item}
                            href={buildPublicStaffFilterHref({ specialization: item })}
                            className="rounded-md border border-border bg-surface px-3 py-1 text-body-sm text-foreground transition-colors hover:border-primary/40 hover:bg-accent"
                          >
                            {item}
                          </Link>
                        ))}
                      </div>
                    ) : (
                      <p className="text-body-sm text-muted-foreground">
                        No areas of specialization listed.
                      </p>
                    )}
                  </CardContent>
                </Card>
              </div>

              {/* Quick Academic Summary Sidebar */}
              <div className="space-y-6">
                <Card>
                  <CardHeader>
                    <CardTitle className="text-heading-5">Academic profile summary</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-3 text-body-sm">
                    <dl className="space-y-2.5">
                      <div>
                        <dt className="text-caption font-medium text-muted-foreground">
                          Official rank
                        </dt>
                        <dd className="font-medium text-foreground">{profile.academicRank}</dd>
                      </div>
                      <div>
                        <dt className="text-caption font-medium text-muted-foreground">
                          Department
                        </dt>
                        <dd className="text-foreground">
                          {profile.department.name} ({profile.department.code})
                        </dd>
                      </div>
                      <div>
                        <dt className="text-caption font-medium text-muted-foreground">Faculty</dt>
                        <dd className="text-foreground">
                          {profile.faculty.name} ({profile.faculty.code})
                        </dd>
                      </div>
                      {profile.qualifications[0] && (
                        <div>
                          <dt className="text-caption font-medium text-muted-foreground">
                            Most recent qualification
                          </dt>
                          <dd className="text-foreground">
                            {profile.qualifications[0].degree} in{" "}
                            {profile.qualifications[0].fieldOfStudy} (
                            {profile.qualifications[0].year})
                          </dd>
                        </div>
                      )}
                      <div>
                        <dt className="text-caption font-medium text-muted-foreground">
                          Verified research publications
                        </dt>
                        <dd className="tabular-nums text-foreground">
                          {profile.researchSummary.verifiedPublicationCount}
                        </dd>
                      </div>
                    </dl>
                  </CardContent>
                </Card>

                {profile.researchInterests.length > 0 && (
                  <Card>
                    <CardHeader>
                      <CardTitle className="flex items-center gap-2 text-heading-5">
                        <FlaskConical aria-hidden="true" className="size-4 text-primary" />
                        Declared research interests
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      <div className="flex flex-wrap gap-1.5">
                        {profile.researchInterests.map((area) => (
                          <Link
                            key={area.id}
                            href={buildPublicStaffFilterHref({ researchArea: area.id })}
                            className="rounded-md border border-border bg-surface px-2.5 py-1 text-caption text-foreground transition-colors hover:border-primary/40 hover:bg-accent"
                          >
                            {area.name}
                          </Link>
                        ))}
                      </div>
                    </CardContent>
                  </Card>
                )}
              </div>
            </div>
          </TabsContent>

          {/* QUALIFICATIONS TAB */}
          <TabsContent value="qualifications">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-heading-5">
                  <GraduationCap aria-hidden="true" className="size-5 text-primary" />
                  Academic qualifications
                </CardTitle>
                <CardDescription>
                  Academic qualifications are provided by the staff member and listed most recent
                  first.
                </CardDescription>
              </CardHeader>
              <CardContent>
                {profile.qualifications.length === 0 ? (
                  <EmptyState
                    icon={<GraduationCap aria-hidden="true" className="size-5" />}
                    title="No academic qualifications listed"
                    description="This academic staff member has not listed qualifications yet."
                  />
                ) : (
                  <ul className="divide-y divide-border" aria-label="Academic qualifications">
                    {profile.qualifications.map((item) => (
                      <li key={item.id} className="space-y-1 py-4 first:pt-0 last:pb-0">
                        <div className="flex flex-wrap items-baseline justify-between gap-2">
                          <h2 className="text-body-md font-semibold text-foreground">
                            {item.degree} in {item.fieldOfStudy}
                          </h2>
                          <Badge variant="outline" className="tabular-nums font-normal">
                            {item.year}
                          </Badge>
                        </div>
                        <p className="text-body-sm text-muted-foreground">{item.institution}</p>
                        {item.description && (
                          <p className="whitespace-pre-line wrap-anywhere text-body-sm text-foreground/90">
                            {item.description}
                          </p>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* TEACHING TAB */}
          <TabsContent value="teaching" className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle className="text-heading-5">Teaching interests</CardTitle>
                <CardDescription>
                  Subject areas and instructional focus declared by this academic staff member.
                </CardDescription>
              </CardHeader>
              <CardContent>
                {profile.teachingInterests.length === 0 ? (
                  <p className="text-body-sm text-muted-foreground">
                    No teaching interests provided.
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {profile.teachingInterests.map((interest) => (
                      <Badge key={interest} variant="secondary" className="font-normal">
                        {interest}
                      </Badge>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-heading-5">
                  <BookOpen aria-hidden="true" className="size-4 text-primary" />
                  Courses taught
                </CardTitle>
                <CardDescription>
                  Informational listing of representative courses provided by the staff member.
                </CardDescription>
              </CardHeader>
              <CardContent>
                {profile.coursesTaught.length === 0 ? (
                  <EmptyState
                    icon={<BookOpen aria-hidden="true" className="size-5" />}
                    title="No courses listed"
                    description="No courses taught have been listed on this profile yet."
                  />
                ) : (
                  <ul className="divide-y divide-border" aria-label="Courses taught">
                    {profile.coursesTaught.map((course) => (
                      <li key={course.id} className="space-y-1 py-4 first:pt-0 last:pb-0">
                        <div className="flex flex-wrap items-center gap-2">
                          {course.code && (
                            <Badge variant="outline" className="font-mono text-caption">
                              {course.code}
                            </Badge>
                          )}
                          <h2 className="text-body-md font-semibold text-foreground">
                            {course.title}
                          </h2>
                          {course.level && (
                            <Badge variant="secondary" className="font-normal">
                              {course.level}
                            </Badge>
                          )}
                        </div>
                        {course.description && (
                          <p className="whitespace-pre-line wrap-anywhere text-body-sm text-muted-foreground">
                            {course.description}
                          </p>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* EXPERIENCE & ACHIEVEMENTS TAB */}
          <TabsContent value="experience" className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-heading-5">
                  <Briefcase aria-hidden="true" className="size-4 text-primary" />
                  Academic &amp; professional experience
                </CardTitle>
                <CardDescription>
                  Self-reported academic appointments and professional positions.
                </CardDescription>
              </CardHeader>
              <CardContent>
                {profile.experiences.length === 0 ? (
                  <EmptyState
                    icon={<Briefcase aria-hidden="true" className="size-5" />}
                    title="No professional experience provided"
                    description="No academic or professional experience records have been listed yet."
                  />
                ) : (
                  <ol
                    className="divide-y divide-border"
                    aria-label="Academic and professional experience"
                  >
                    {profile.experiences.map((exp) => (
                      <li key={exp.id} className="space-y-1 py-4 first:pt-0 last:pb-0">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <h2 className="text-body-md font-semibold text-foreground">
                              {exp.role}
                            </h2>
                            <Badge variant="outline" className="font-normal">
                              {exp.category === "ACADEMIC" ? "Academic" : "Professional"}
                            </Badge>
                          </div>
                          <span className="text-caption font-medium tabular-nums text-muted-foreground">
                            {formatExperienceRange(exp)}
                          </span>
                        </div>
                        <p className="text-body-sm text-muted-foreground">{exp.institution}</p>
                        {exp.description && (
                          <p className="whitespace-pre-line wrap-anywhere text-body-sm text-foreground/90">
                            {exp.description}
                          </p>
                        )}
                      </li>
                    ))}
                  </ol>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-heading-5">
                  <Award aria-hidden="true" className="size-4 text-primary" />
                  Professional achievements &amp; memberships
                </CardTitle>
                <CardDescription>
                  Self-reported academic awards, honors, certifications, and society memberships.
                </CardDescription>
              </CardHeader>
              <CardContent>
                {profile.achievements.length === 0 ? (
                  <p className="text-body-sm text-muted-foreground">
                    No professional achievements or memberships listed.
                  </p>
                ) : (
                  <ul
                    className="divide-y divide-border"
                    aria-label="Professional achievements and memberships"
                  >
                    {profile.achievements.map((item) => (
                      <li key={item.id} className="space-y-1 py-4 first:pt-0 last:pb-0">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <h2 className="text-body-md font-semibold text-foreground">
                              {item.title}
                            </h2>
                            <Badge variant="outline" className="font-normal">
                              {ACHIEVEMENT_LABELS[item.category]}
                            </Badge>
                          </div>
                          {item.year && (
                            <span className="text-caption font-medium tabular-nums text-muted-foreground">
                              {item.year}
                            </span>
                          )}
                        </div>
                        <p className="text-body-sm text-muted-foreground">{item.issuer}</p>
                        {item.description && (
                          <p className="whitespace-pre-line wrap-anywhere text-body-sm text-foreground/90">
                            {item.description}
                          </p>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* RESEARCH & ACTIVITY TAB */}
          <TabsContent value="research" className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-heading-5">
                  <FlaskConical aria-hidden="true" className="size-4 text-primary" />
                  Declared research interests
                </CardTitle>
                <CardDescription>
                  Research areas declared from the university taxonomy (distinct from academic
                  specializations).
                </CardDescription>
              </CardHeader>
              <CardContent>
                {profile.researchInterests.length === 0 ? (
                  <p className="text-body-sm text-muted-foreground">
                    No research interests declared yet.
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {profile.researchInterests.map((area) => (
                      <Link
                        key={area.id}
                        href={buildPublicStaffFilterHref({ researchArea: area.id })}
                        className="rounded-md border border-border bg-surface px-3 py-1 text-body-sm text-foreground transition-colors hover:border-primary/40 hover:bg-accent"
                      >
                        {area.name}
                      </Link>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>

            {profile.publicationDerivedResearchAreas &&
              profile.publicationDerivedResearchAreas.length > 0 && (
                <PublicationDerivedResearchAreas
                  staffId={profile.id}
                  areas={profile.publicationDerivedResearchAreas}
                />
              )}

            <ProfileResearchSummary summary={profile.researchSummary} />

            <Separator />

            <section aria-labelledby="verified-publications-heading" className="space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1">
                  <h2
                    id="verified-publications-heading"
                    className="text-heading-4 font-semibold text-foreground"
                  >
                    Verified research publications
                  </h2>
                  <p className="text-body-sm text-muted-foreground">
                    Administratively verified scholarly contributions authored or co-authored by{" "}
                    {profile.displayName}.
                  </p>
                </div>
                {profile.researchSummary.verifiedPublicationCount > 0 && (
                  <Button asChild variant="outline" size="sm">
                    <Link href={buildPublicPublicationFilterHref({ authorId: profile.id })}>
                      View all publications by {profile.displayName}
                      <ArrowRight aria-hidden="true" className="size-4" />
                    </Link>
                  </Button>
                )}
              </div>

              {publicationsQuery.isLoading ? (
                <div className="grid gap-4 md:grid-cols-2">
                  <Skeleton className="h-52 w-full rounded-lg" />
                  <Skeleton className="h-52 w-full rounded-lg" />
                </div>
              ) : publicationsQuery.isError || !publicationsQuery.data ? (
                <Card>
                  <CardContent className="p-0">
                    <ErrorState
                      title="Unable to load publications"
                      description="We could not retrieve verified publications for this profile right now."
                      onRetry={() => void publicationsQuery.refetch()}
                    />
                  </CardContent>
                </Card>
              ) : publicationsQuery.data.items.length === 0 ? (
                <Card>
                  <CardContent className="p-0">
                    <EmptyState
                      icon={<BookOpen aria-hidden="true" className="size-5" />}
                      title="No verified publications available"
                      description="No administratively verified research publications are currently linked to this profile."
                    />
                  </CardContent>
                </Card>
              ) : (
                <>
                  <div className="grid gap-4 md:grid-cols-2">
                    {publicationsQuery.data.items.map((pub) => (
                      <PublicationCard key={pub.id} publication={pub} />
                    ))}
                  </div>

                  {publicationsQuery.data.meta.totalPages > 1 && (
                    <div className="flex flex-col items-center justify-between gap-3 pt-2 sm:flex-row">
                      <p className="text-caption text-muted-foreground">
                        Page {publicationsQuery.data.meta.page} of{" "}
                        {publicationsQuery.data.meta.totalPages} (
                        {publicationsQuery.data.meta.total} verified{" "}
                        {publicationsQuery.data.meta.total === 1 ? "publication" : "publications"})
                      </p>
                      <Pagination
                        page={publicationsQuery.data.meta.page}
                        totalPages={publicationsQuery.data.meta.totalPages}
                        onPageChange={setPublicationsPage}
                        label="Verified publications pagination"
                      />
                    </div>
                  )}
                </>
              )}
            </section>
          </TabsContent>
        </Tabs>
      </PageContainer>
    </div>
  );
}
