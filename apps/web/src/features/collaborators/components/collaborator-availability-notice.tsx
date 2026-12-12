import { AlertTriangle, Clock, Info } from "lucide-react";
import Link from "next/link";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { routes } from "@/config/routes";
import type {
  CollaboratorRecommendationMetadata,
  CollaboratorSubjectContext
} from "@/features/collaborators/types";

export interface CollaboratorAvailabilityNoticeProps {
  recommendation: CollaboratorRecommendationMetadata;
  subjectContext: CollaboratorSubjectContext;
}

export function CollaboratorAvailabilityNotice({
  recommendation,
  subjectContext
}: CollaboratorAvailabilityNoticeProps) {
  if (recommendation.availability === "REPRESENTATIONS_PENDING") {
    return (
      <Alert variant="info" role="status" aria-live="polite">
        <Clock aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
        <div className="space-y-1">
          <AlertTitle>Profile representations are updating</AlertTitle>
          <AlertDescription>
            Your academic information is being processed. Recommendations may be limited until your
            updated profile representation is ready.
          </AlertDescription>
        </div>
      </Alert>
    );
  }

  if (recommendation.availability === "CONVENTIONAL_FALLBACK") {
    return (
      <Alert variant="warning" role="status" aria-live="polite">
        <AlertTriangle aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
        <div className="space-y-1">
          <AlertTitle>
            {!subjectContext.isProfilePublic
              ? "Recommendations based on shared academic metadata"
              : "Using conventional metadata-overlap recommendations"}
          </AlertTitle>
          <AlertDescription>
            {!subjectContext.isProfilePublic ? (
              <>
                Your academic profile is currently private, so semantic profile embeddings are not
                generated. Recommendations below compare your declared research interests,
                specializations, and confirmed research areas against eligible public staff. You can
                review visibility preferences in{" "}
                <Link
                  href={routes.dashboard.settings}
                  className="font-medium underline underline-offset-4"
                >
                  account settings
                </Link>
                .
              </>
            ) : (
              "Semantic representations are currently unavailable for your profile. Showing matches based on shared declared research interests, specializations, and confirmed research areas."
            )}
          </AlertDescription>
        </div>
      </Alert>
    );
  }

  if (recommendation.availability === "LIMITED_EVIDENCE") {
    return (
      <Alert variant="info" role="status" aria-live="polite">
        <Info aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
        <div className="space-y-1">
          <AlertTitle>Recommendations based on available profile information</AlertTitle>
          <AlertDescription>
            These recommendations are based on your available academic profile and declared research
            interests.
          </AlertDescription>
        </div>
      </Alert>
    );
  }

  return null;
}
