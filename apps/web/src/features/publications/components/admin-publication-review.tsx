"use client";

import { useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowLeft, CheckCircle2, XCircle } from "lucide-react";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { FormError } from "@/components/forms/form-error";
import { TextareaField } from "@/components/forms/textarea-field";
import { PageContainer } from "@/components/layout/page-container";
import { ErrorState } from "@/components/shared/error-state";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { routes } from "@/config/routes";
import {
  useAdminPublicationDetail,
  useRejectPublication,
  useVerifyPublication
} from "@/features/publications/hooks/use-publications";
import {
  rejectPublicationFormSchema,
  verifyPublicationFormSchema,
  type RejectPublicationFormValues,
  type VerifyPublicationFormValues
} from "@/features/publications/schemas";
import { ApiError } from "@/services/api-client";
import { IntelligentClassificationPanel } from "./intelligent-classification-panel";
import { PublicationDetails } from "./publication-details";

export interface AdminPublicationReviewProps {
  publicationId: string;
}

export function AdminPublicationReview({ publicationId }: AdminPublicationReviewProps) {
  const detailQuery = useAdminPublicationDetail(publicationId);
  const verifyMutation = useVerifyPublication();
  const rejectMutation = useRejectPublication();

  const [verifyOpen, setVerifyOpen] = useState(false);
  const [rejectOpen, setRejectOpen] = useState(false);
  const [reviewError, setReviewError] = useState<string | null>(null);

  const verifyForm = useForm<VerifyPublicationFormValues>({
    resolver: zodResolver(verifyPublicationFormSchema),
    defaultValues: { notes: "" }
  });

  const rejectForm = useForm<RejectPublicationFormValues>({
    resolver: zodResolver(rejectPublicationFormSchema),
    defaultValues: { reason: "" }
  });

  const publication = detailQuery.data;

  async function onConfirmVerify(values: VerifyPublicationFormValues) {
    if (!publication) return;
    setReviewError(null);
    try {
      await verifyMutation.mutateAsync({
        id: publication.id,
        expectedRevision: publication.reviewEligibility.expectedRevision,
        notes: values.notes.trim() ? values.notes.trim() : null
      });
      toast.success("Publication verified.");
      verifyForm.reset({ notes: "" });
      setVerifyOpen(false);
    } catch (error) {
      if (
        error instanceof ApiError &&
        (error.code === "PUBLICATION_REVISION_CONFLICT" ||
          error.code === "PUBLICATION_ALREADY_REVIEWED")
      ) {
        setReviewError(error.message);
        void detailQuery.refetch();
        return;
      }
      setReviewError(
        error instanceof ApiError ? error.message : "Unable to verify this publication right now."
      );
    }
  }

  async function onConfirmReject(values: RejectPublicationFormValues) {
    if (!publication) return;
    setReviewError(null);
    try {
      await rejectMutation.mutateAsync({
        id: publication.id,
        expectedRevision: publication.reviewEligibility.expectedRevision,
        reason: values.reason.trim()
      });
      toast.success("Publication rejected and returned for correction.");
      rejectForm.reset({ reason: "" });
      setRejectOpen(false);
    } catch (error) {
      if (
        error instanceof ApiError &&
        (error.code === "PUBLICATION_REVISION_CONFLICT" ||
          error.code === "PUBLICATION_ALREADY_REVIEWED")
      ) {
        setReviewError(error.message);
        void detailQuery.refetch();
        return;
      }
      setReviewError(
        error instanceof ApiError ? error.message : "Unable to reject this publication right now."
      );
    }
  }

  return (
    <section className="space-y-dashboard-gap">
      <PageHeader
        title="Publication review"
        description="Inspect submitted metadata, authorship, and duplicate indicators before recording a verification decision."
        secondaryAction={
          <Button asChild variant="outline" size="sm">
            <Link href={routes.admin.publications}>
              <ArrowLeft aria-hidden="true" className="size-4" />
              Back to review queue
            </Link>
          </Button>
        }
      />

      <PageContainer width="reading" padding="none" className="mx-0 max-w-4xl">
        {detailQuery.isLoading ? (
          <div className="space-y-4">
            <Skeleton className="h-44 w-full rounded-lg" />
            <Skeleton className="h-56 w-full rounded-lg" />
          </div>
        ) : detailQuery.isError || !publication ? (
          <ErrorState
            title="This publication could not be found or is unavailable"
            description="Private drafts are excluded from administrative review, or the requested submission does not exist."
            onRetry={() => void detailQuery.refetch()}
          />
        ) : (
          <div className="space-y-dashboard-gap">
            {publication.reviewEligibility.canReview && (
              <Card>
                <CardHeader>
                  <CardTitle className="text-heading-sm">Verification decision</CardTitle>
                  <CardDescription>
                    Revision {publication.reviewEligibility.expectedRevision} is awaiting administrative review.
                  </CardDescription>
                </CardHeader>
                <CardContent className="flex flex-wrap items-center gap-3">
                  <Button
                    type="button"
                    onClick={() => {
                      setReviewError(null);
                      verifyForm.reset({ notes: "" });
                      setVerifyOpen(true);
                    }}
                  >
                    <CheckCircle2 aria-hidden="true" className="size-4" />
                    Verify publication
                  </Button>
                  <Button
                    type="button"
                    variant="destructive"
                    onClick={() => {
                      setReviewError(null);
                      rejectForm.reset({ reason: "" });
                      setRejectOpen(true);
                    }}
                  >
                    <XCircle aria-hidden="true" className="size-4" />
                    Reject publication
                  </Button>
                </CardContent>
              </Card>
            )}

            <PublicationDetails
              publication={publication}
              potentialDuplicates={publication.potentialDuplicates}
              showReviewHistory
            />

            <IntelligentClassificationPanel
              publicationId={publication.id}
              publicationStatus={publication.status}
            />
          </div>
        )}
      </PageContainer>

      <Dialog
        open={verifyOpen}
        onOpenChange={(open) => {
          if (verifyMutation.isPending) return;
          setVerifyOpen(open);
        }}
      >
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Verify publication?</DialogTitle>
            <DialogDescription>
              This publication will become eligible for public research discovery and official verified-publication analytics.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={verifyForm.handleSubmit(onConfirmVerify)} className="space-y-4" noValidate>
            <TextareaField
              label="Approval notes (optional)"
              rows={3}
              placeholder="Optional notes confirming metadata or bibliographic checks..."
              error={verifyForm.formState.errors.notes?.message}
              disabled={verifyMutation.isPending}
              {...verifyForm.register("notes")}
            />
            {reviewError && <FormError>{reviewError}</FormError>}
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                disabled={verifyMutation.isPending}
                onClick={() => setVerifyOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" isLoading={verifyMutation.isPending}>
                Verify publication
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog
        open={rejectOpen}
        onOpenChange={(open) => {
          if (rejectMutation.isPending) return;
          setRejectOpen(open);
        }}
      >
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Reject publication</DialogTitle>
            <DialogDescription>
              Provide a clear reason explaining what needs to be corrected. The submitting staff member will see this feedback and may edit and resubmit.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={rejectForm.handleSubmit(onConfirmReject)} className="space-y-4" noValidate>
            <TextareaField
              label="Rejection reason"
              required
              rows={4}
              placeholder="Explain the information that needs to be corrected before this publication can be verified."
              error={rejectForm.formState.errors.reason?.message}
              disabled={rejectMutation.isPending}
              {...rejectForm.register("reason")}
            />
            {reviewError && <FormError>{reviewError}</FormError>}
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                disabled={rejectMutation.isPending}
                onClick={() => setRejectOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" variant="destructive" isLoading={rejectMutation.isPending}>
                Reject publication
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </section>
  );
}
