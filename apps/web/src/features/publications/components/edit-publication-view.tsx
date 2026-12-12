"use client";

import { useState } from "react";
import { ArrowLeft, Info, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { PageContainer } from "@/components/layout/page-container";
import { ConfirmationDialog } from "@/components/shared/confirmation-dialog";
import { ErrorState } from "@/components/shared/error-state";
import { PageHeader } from "@/components/shared/page-header";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { routes } from "@/config/routes";
import { useAuth } from "@/features/auth/hooks/use-auth";
import {
  useDeletePublicationDraft,
  useMyPublicationDetail
} from "@/features/publications/hooks/use-publications";
import { ApiError } from "@/services/api-client";
import { PublicationDetails } from "./publication-details";
import { PublicationForm } from "./publication-form";
import { PublicationRejectionAlert } from "./publication-rejection-alert";
import { PublicationReviewHistory } from "./publication-review-history";

export interface EditPublicationViewProps {
  publicationId: string;
}

export function EditPublicationView({ publicationId }: EditPublicationViewProps) {
  const router = useRouter();
  const auth = useAuth();
  const detailQuery = useMyPublicationDetail(publicationId);
  const deleteMutation = useDeletePublicationDraft();
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);

  const publication = detailQuery.data;

  async function confirmDeleteDraft() {
    try {
      await deleteMutation.mutateAsync(publicationId);
      toast.success("Publication draft removed.");
      router.push(routes.dashboard.publications);
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : "Unable to remove draft.");
      throw error;
    }
  }

  return (
    <section className="space-y-dashboard-gap">
      <PageHeader
        title={
          publication?.eligibility.canEdit
            ? publication.status === "REJECTED"
              ? "Correct and resubmit publication"
              : "Edit publication draft"
            : "Publication details"
        }
        description={
          publication?.eligibility.canEdit
            ? "Update publication metadata and authorship, then save or submit for verification."
            : "Read-only view of publication metadata and verification status."
        }
        secondaryAction={
          <div className="flex flex-wrap items-center gap-2">
            {publication?.eligibility.canDeleteDraft && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setDeleteDialogOpen(true)}
              >
                <Trash2 aria-hidden="true" className="size-4 text-destructive" />
                Remove draft
              </Button>
            )}
            <Button asChild variant="outline" size="sm">
              <Link href={routes.dashboard.publications}>
                <ArrowLeft aria-hidden="true" className="size-4" />
                Back to publications
              </Link>
            </Button>
          </div>
        }
      />

      <PageContainer width="reading" padding="none" className="mx-0 max-w-4xl">
        {detailQuery.isLoading || auth.isLoading ? (
          <div className="space-y-4">
            <Skeleton className="h-40 w-full rounded-lg" />
            <Skeleton className="h-56 w-full rounded-lg" />
          </div>
        ) : detailQuery.isError || !publication ? (
          <ErrorState
            title="This publication could not be found or is unavailable"
            description="It may have been removed or you may not have permission to view it."
            onRetry={() => void detailQuery.refetch()}
          />
        ) : publication.eligibility.canEdit ? (
          <div className="space-y-dashboard-gap">
            {publication.status === "REJECTED" && publication.latestRejectionReason && (
              <PublicationRejectionAlert reason={publication.latestRejectionReason} />
            )}

            <PublicationForm
              mode="edit"
              publication={publication}
              submitterStaffId={auth.user?.academicStaffId ?? null}
              submitterDisplayName={auth.user?.displayName ?? publication.submittedBy.displayName}
            />

            {publication.reviews.length > 0 && (
              <PublicationReviewHistory reviews={publication.reviews} />
            )}
          </div>
        ) : (
          <div className="space-y-dashboard-gap">
            <Alert>
              <Info aria-hidden="true" className="size-4" />
              <AlertTitle>Read-only publication</AlertTitle>
              <AlertDescription>
                {!publication.eligibility.isSubmitter
                  ? "You are listed as an internal co-author on this publication. Only the submitting staff member can manage editable submissions."
                  : publication.status === "PENDING"
                    ? "This publication is currently awaiting administrative review and cannot be edited until a decision is recorded."
                    : "Verified publications are locked to preserve the integrity of the administrative verification record."}
              </AlertDescription>
            </Alert>

            <PublicationDetails
              publication={publication}
              showReviewHistory={publication.eligibility.isSubmitter}
            />
          </div>
        )}
      </PageContainer>

      <ConfirmationDialog
        open={deleteDialogOpen}
        onOpenChange={setDeleteDialogOpen}
        title="Remove publication draft?"
        description="This unpublished draft and its draft author list will be permanently removed."
        confirmLabel="Remove draft"
        variant="destructive"
        onConfirm={confirmDeleteDraft}
      />
    </section>
  );
}
