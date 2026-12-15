"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, BookOpen } from "lucide-react";
import { ErrorState } from "@/components/shared/error-state";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { routes } from "@/config/routes";
import { useMyProfile } from "@/features/profile/hooks/use-profile";
import type { ProfileCompletenessKey } from "@/features/profile/types";
import { AchievementsSection } from "./achievements-section";
import { BiographySection } from "./biography-section";
import { ExperienceSection } from "./experience-section";
import { OfficialInformation } from "./official-information";
import { ProfessionalLinksSection } from "./professional-links-section";
import { ProfileCompletenessCard } from "./profile-completeness";
import { ProfileHeader } from "./profile-header";
import { ProfilePhotoEditor } from "./profile-photo-editor";
import { PublicProfilePreviewSheet } from "./public-profile-preview";
import { QualificationsSection } from "./qualifications-section";
import { ResearchInterestsSection } from "./research-interests-section";
import { SpecializationsSection } from "./specializations-section";
import { TeachingSection } from "./teaching-section";

type ProfileTab = "overview" | "qualifications" | "teaching" | "experience" | "research";

export function AcademicProfile() {
  const profileQuery = useMyProfile();
  const [activeTab, setActiveTab] = useState<ProfileTab>("overview");
  const [photoDialogOpen, setPhotoDialogOpen] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);

  const [biographyEditSignal, setBiographyEditSignal] = useState(0);
  const [qualificationAddSignal, setQualificationAddSignal] = useState(0);
  const [specializationsEditSignal, setSpecializationsEditSignal] = useState(0);
  const [teachingEditSignal, setTeachingEditSignal] = useState(0);
  const [experienceAddSignal, setExperienceAddSignal] = useState(0);
  const [interestsEditSignal, setInterestsEditSignal] = useState(0);
  const [linksEditSignal, setLinksEditSignal] = useState(0);

  function handleSelectCompletenessSection(section: ProfileCompletenessKey) {
    switch (section) {
      case "photo":
        setPhotoDialogOpen(true);
        return;
      case "biography":
        setActiveTab("overview");
        setBiographyEditSignal((count) => count + 1);
        return;
      case "qualifications":
        setActiveTab("qualifications");
        setQualificationAddSignal((count) => count + 1);
        return;
      case "specializations":
        setActiveTab("teaching");
        setSpecializationsEditSignal((count) => count + 1);
        return;
      case "teaching":
        setActiveTab("teaching");
        setTeachingEditSignal((count) => count + 1);
        return;
      case "experience":
        setActiveTab("experience");
        setExperienceAddSignal((count) => count + 1);
        return;
      case "researchInterests":
        setActiveTab("research");
        setInterestsEditSignal((count) => count + 1);
        return;
      case "professionalLinks":
        setActiveTab("overview");
        setLinksEditSignal((count) => count + 1);
        return;
    }
  }

  return (
    <section className="space-y-dashboard-gap">
      <PageHeader
        title="My Profile"
        description="Manage your academic identity, qualifications, specializations, teaching focus, career history, and research interests."
      />

      {profileQuery.isLoading ? (
        <div role="status" className="space-y-dashboard-gap" aria-label="Loading academic profile">
          <Skeleton className="h-32 w-full rounded-lg" />
          <Skeleton className="h-44 w-full rounded-lg" />
          <Skeleton className="h-10 w-full max-w-2xl rounded-md" />
          <Skeleton className="h-48 w-full rounded-lg" />
        </div>
      ) : profileQuery.isError || !profileQuery.data ? (
        <ErrorState
          title="Unable to load your academic profile"
          description="We could not retrieve your profile details from the server. Please try again."
          onRetry={() => void profileQuery.refetch()}
        />
      ) : (
        <div className="space-y-dashboard-gap">
          <ProfileHeader
            profile={profileQuery.data}
            onEditPhoto={() => setPhotoDialogOpen(true)}
            onOpenPreview={() => setPreviewOpen(true)}
          />

          <ProfileCompletenessCard
            completeness={profileQuery.data.profileCompleteness}
            onSelectSection={handleSelectCompletenessSection}
          />

          <Tabs
            value={activeTab}
            onValueChange={(value) => setActiveTab(value as ProfileTab)}
            className="space-y-dashboard-gap"
          >
            <TabsList className="flex h-auto w-full flex-wrap justify-start gap-1">
              <TabsTrigger value="overview">Overview</TabsTrigger>
              <TabsTrigger value="qualifications">
                Qualifications ({profileQuery.data.professionalInfo.qualifications.length})
              </TabsTrigger>
              <TabsTrigger value="teaching">Teaching &amp; Expertise</TabsTrigger>
              <TabsTrigger value="experience">Experience &amp; Achievements</TabsTrigger>
              <TabsTrigger value="research">Research</TabsTrigger>
            </TabsList>

            <TabsContent value="overview" className="space-y-dashboard-gap">
              <OfficialInformation profile={profileQuery.data} />

              <BiographySection
                biography={profileQuery.data.professionalInfo.biography}
                forceEditSignal={biographyEditSignal}
              />

              <ProfessionalLinksSection
                orcid={profileQuery.data.professionalInfo.orcid}
                orcidUrl={profileQuery.data.professionalInfo.orcidUrl}
                googleScholarUrl={profileQuery.data.professionalInfo.googleScholarUrl}
                websiteUrl={profileQuery.data.professionalInfo.websiteUrl}
                officeLocation={profileQuery.data.professionalInfo.officeLocation}
                forceEditSignal={linksEditSignal}
              />
            </TabsContent>

            <TabsContent value="qualifications" className="space-y-dashboard-gap">
              <QualificationsSection
                qualifications={profileQuery.data.professionalInfo.qualifications}
                forceAddSignal={qualificationAddSignal}
              />
            </TabsContent>

            <TabsContent value="teaching" className="space-y-dashboard-gap">
              <SpecializationsSection
                specializations={profileQuery.data.professionalInfo.specializations}
                forceEditSignal={specializationsEditSignal}
              />

              <TeachingSection
                teachingInterests={profileQuery.data.professionalInfo.teachingInterests}
                coursesTaught={profileQuery.data.professionalInfo.coursesTaught}
                forceEditSignal={teachingEditSignal}
              />
            </TabsContent>

            <TabsContent value="experience" className="space-y-dashboard-gap">
              <ExperienceSection
                experiences={profileQuery.data.professionalInfo.experiences}
                forceAddSignal={experienceAddSignal}
              />

              <AchievementsSection
                achievements={profileQuery.data.professionalInfo.achievements}
              />
            </TabsContent>

            <TabsContent value="research" className="space-y-dashboard-gap">
              <ResearchInterestsSection
                interests={profileQuery.data.professionalInfo.researchInterests}
                forceEditSignal={interestsEditSignal}
              />

              <Card>
                <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <CardTitle className="text-heading-sm">
                      Verified research publications
                    </CardTitle>
                    <CardDescription>
                      Verified scholarly publications enrich your academic staff profile and support
                      institutional research analytics.
                    </CardDescription>
                  </div>
                  <Button asChild variant="outline" size="sm">
                    <Link href={routes.dashboard.publications}>
                      <BookOpen aria-hidden="true" className="size-4" />
                      Manage My Publications
                      <ArrowRight aria-hidden="true" className="size-4" />
                    </Link>
                  </Button>
                </CardHeader>
                <CardContent>
                  <p className="text-body-sm text-muted-foreground">
                    {profileQuery.data.professionalInfo.verifiedPublicationCount > 0 ? (
                      <>
                        You currently have{" "}
                        <span className="font-semibold text-foreground">
                          {profileQuery.data.professionalInfo.verifiedPublicationCount}
                        </span>{" "}
                        verified{" "}
                        {profileQuery.data.professionalInfo.verifiedPublicationCount === 1
                          ? "publication"
                          : "publications"}{" "}
                        associated with your academic profile.
                      </>
                    ) : (
                      "No verified publications are linked to your profile yet. Your academic profile remains fully discoverable based on your qualifications, specializations, and teaching profile."
                    )}
                  </p>
                </CardContent>
              </Card>
            </TabsContent>
          </Tabs>

          <ProfilePhotoEditor
            open={photoDialogOpen}
            onOpenChange={setPhotoDialogOpen}
            displayName={profileQuery.data.displayName}
            currentPhotoUrl={profileQuery.data.professionalInfo.photoUrl}
            hasPhoto={profileQuery.data.professionalInfo.hasPhoto}
          />

          <PublicProfilePreviewSheet open={previewOpen} onOpenChange={setPreviewOpen} />
        </div>
      )}
    </section>
  );
}
