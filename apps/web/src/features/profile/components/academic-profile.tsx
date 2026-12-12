"use client";

import { useState } from "react";
import { ErrorState } from "@/components/shared/error-state";
import { PageHeader } from "@/components/shared/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { useMyProfile } from "@/features/profile/hooks/use-profile";
import type { ProfileCompletenessKey } from "@/features/profile/types";
import { BiographySection } from "./biography-section";
import { OfficialInformation } from "./official-information";
import { ProfessionalLinksSection } from "./professional-links-section";
import { ProfileCompletenessCard } from "./profile-completeness";
import { ProfileHeader } from "./profile-header";
import { ProfilePhotoEditor } from "./profile-photo-editor";
import { PublicProfilePreviewSheet } from "./public-profile-preview";
import { QualificationsSection } from "./qualifications-section";
import { ResearchInterestsSection } from "./research-interests-section";

export function AcademicProfile() {
  const profileQuery = useMyProfile();
  const [photoDialogOpen, setPhotoDialogOpen] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);

  const [biographyEditSignal, setBiographyEditSignal] = useState(0);
  const [qualificationAddSignal, setQualificationAddSignal] = useState(0);
  const [interestsEditSignal, setInterestsEditSignal] = useState(0);
  const [linksEditSignal, setLinksEditSignal] = useState(0);

  function handleSelectCompletenessSection(section: ProfileCompletenessKey) {
    switch (section) {
      case "photo":
        setPhotoDialogOpen(true);
        return;
      case "biography":
        setBiographyEditSignal((count) => count + 1);
        document.getElementById("profile-section-biography")?.scrollIntoView({ behavior: "smooth" });
        return;
      case "qualifications":
        setQualificationAddSignal((count) => count + 1);
        return;
      case "researchInterests":
        setInterestsEditSignal((count) => count + 1);
        return;
      case "orcid":
      case "googleScholarUrl":
        setLinksEditSignal((count) => count + 1);
        document.getElementById("profile-section-links")?.scrollIntoView({ behavior: "smooth" });
        return;
    }
  }

  return (
    <section className="space-y-dashboard-gap">
      <PageHeader
        title="My profile"
        description="Manage your academic information, research interests and professional presence."
      />

      {profileQuery.isLoading ? (
        <div className="space-y-dashboard-gap" aria-label="Loading academic profile">
          <Skeleton className="h-32 w-full rounded-lg" />
          <Skeleton className="h-44 w-full rounded-lg" />
          <Skeleton className="h-40 w-full rounded-lg" />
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

          <OfficialInformation profile={profileQuery.data} />

          <BiographySection
            biography={profileQuery.data.professionalInfo.biography}
            forceEditSignal={biographyEditSignal}
          />

          <QualificationsSection
            qualifications={profileQuery.data.professionalInfo.qualifications}
            forceAddSignal={qualificationAddSignal}
          />

          <ResearchInterestsSection
            interests={profileQuery.data.professionalInfo.researchInterests}
            forceEditSignal={interestsEditSignal}
          />

          <ProfessionalLinksSection
            orcid={profileQuery.data.professionalInfo.orcid}
            orcidUrl={profileQuery.data.professionalInfo.orcidUrl}
            googleScholarUrl={profileQuery.data.professionalInfo.googleScholarUrl}
            forceEditSignal={linksEditSignal}
          />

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
