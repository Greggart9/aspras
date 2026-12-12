import { format } from "date-fns";
import { CheckCircle2, XCircle } from "lucide-react";
import { StatusBadge } from "@/components/shared/status-badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { PublicationReviewItem } from "@/features/publications/types";

export interface PublicationReviewHistoryProps {
  reviews: PublicationReviewItem[];
}

export function PublicationReviewHistory({ reviews }: PublicationReviewHistoryProps) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-heading-sm">Review history</CardTitle>
        <CardDescription>
          Chronological record of administrative verification decisions across submission revisions.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {reviews.length === 0 ? (
          <p className="text-body-sm text-muted-foreground">
            No administrative review decisions have been recorded yet.
          </p>
        ) : (
          <ol className="divide-y divide-border" aria-label="Publication review history">
            {reviews.map((review) => (
              <li key={review.id} className="space-y-2 py-4 first:pt-0 last:pb-0">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    {review.decision === "VERIFIED" ? (
                      <CheckCircle2 aria-hidden="true" className="size-4 text-success" />
                    ) : (
                      <XCircle aria-hidden="true" className="size-4 text-destructive" />
                    )}
                    <StatusBadge
                      status={review.decision === "VERIFIED" ? "verified" : "rejected"}
                    />
                    <span className="text-caption font-medium text-muted-foreground">
                      Revision {review.submissionRevision}
                    </span>
                  </div>
                  <time
                    dateTime={review.reviewedAt}
                    className="text-caption text-muted-foreground"
                  >
                    {format(new Date(review.reviewedAt), "PPP p")}
                  </time>
                </div>
                <p className="text-caption text-muted-foreground">
                  Reviewed by {review.reviewerDisplayName}
                </p>
                {review.reason && (
                  <div className="rounded-md border border-destructive-border bg-destructive/5 p-3 text-body-sm">
                    <p className="text-caption font-medium text-destructive">Rejection reason</p>
                    <p className="mt-1 whitespace-pre-line wrap-anywhere text-foreground">
                      {review.reason}
                    </p>
                  </div>
                )}
                {review.notes && (
                  <div className="rounded-md border border-border bg-muted/40 p-3 text-body-sm">
                    <p className="text-caption font-medium text-muted-foreground">Approval notes</p>
                    <p className="mt-1 whitespace-pre-line wrap-anywhere text-foreground">
                      {review.notes}
                    </p>
                  </div>
                )}
              </li>
            ))}
          </ol>
        )}
      </CardContent>
    </Card>
  );
}
