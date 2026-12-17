"use client";

import { useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { format } from "date-fns";
import {
  AlertTriangle,
  ArrowLeft,
  Camera,
  Mail,
  Pencil,
  UserCheck,
  UserX
} from "lucide-react";
import { ConfirmationDialog } from "@/components/shared/confirmation-dialog";
import { EmptyState } from "@/components/shared/empty-state";
import { ErrorState } from "@/components/shared/error-state";
import { LoadingState } from "@/components/shared/loading-state";
import { PageHeader } from "@/components/shared/page-header";
import { StatusBadge } from "@/components/shared/status-badge";
import { UserAvatar } from "@/components/shared/user-avatar";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/components/ui/sonner";
import { routes } from "@/config/routes";
import { ProfilePhotoEditor } from "@/features/profile/components/profile-photo-editor";
import { StaffEditDialog } from "@/features/staff/components/staff-edit-dialog";
import {
  useDeactivateStaff,
  useReactivateStaff,
  useRemoveStaffPhoto,
  useSendStaffInvitation,
  useStaffDetail,
  useUploadStaffPhoto
} from "@/features/staff/hooks/use-staff";
import type { InvitationDeliveryStatus, StaffAccountStatus } from "@/features/staff/types";
import { ApiError } from "@/services/api-client";

function toBadgeStatus(status: StaffAccountStatus) {
  return status.toLowerCase() as "active" | "invited" | "inactive";
}

function formatInvitationStatusLabel(status: InvitationDeliveryStatus): string {
  switch (status) {
    case "ACCEPTED":
      return "Accepted by email provider";
    case "FAILED":
      return "Email processing failed";
    case "NOT_SENT":
    default:
      return "Not sent yet";
  }
}

function formatTimestamp(value: string | null): string {
  if (!value) return "—";
  return format(new Date(value), "MMM d, yyyy 'at' h:mm a");
}

export function StaffDetails({ staffId }: { staffId: string }) {
  const searchParams = useSearchParams();
  const createdWithFailedInvite = searchParams.get("invitation") === "failed";

  const { data: staff, isLoading, isError, error, refetch, isRefetching } = useStaffDetail(staffId);
  const inviteMutation = useSendStaffInvitation();
  const deactivateMutation = useDeactivateStaff();
  const reactivateMutation = useReactivateStaff();
  const uploadPhotoMutation = useUploadStaffPhoto();
  const removePhotoMutation = useRemoveStaffPhoto();

  const [editOpen, setEditOpen] = useState(false);
  const [photoEditorOpen, setPhotoEditorOpen] = useState(false);
  const [confirmAction, setConfirmAction] = useState<"deactivate" | "reactivate" | null>(null);
  const [confirmError, setConfirmError] = useState<string | undefined>(undefined);

  if (isLoading) {
    return (
      <LoadingState label="Loading academic staff details…" className="p-0">
        <Skeleton className="h-10 w-64" />
        <div className="grid gap-4 md:grid-cols-2">
          <Skeleton className="h-44 w-full" />
          <Skeleton className="h-44 w-full" />
        </div>
        <Skeleton className="h-40 w-full" />
      </LoadingState>
    );
  }

  if (isError && error instanceof ApiError && error.status === 404) {
    return (
      <EmptyState
        title="Academic staff record not found"
        description="This academic staff record does not exist or could not be found."
        primaryAction={
          <Button asChild>
            <Link href={routes.admin.staff}>Return to academic staff</Link>
          </Button>
        }
      />
    );
  }

  if (isError || !staff) {
    return (
      <ErrorState
        title="Unable to load staff details"
        description="Could not retrieve this academic staff record. Try again."
        onRetry={() => void refetch()}
        isRetrying={isRefetching}
        alternativeAction={
          <Button asChild variant="outline">
            <Link href={routes.admin.staff}>Back to academic staff</Link>
          </Button>
        }
      />
    );
  }

  async function handleSendInvitation() {
    if (!staff) return;
    try {
      const result = await inviteMutation.mutateAsync(staff.id);
      toast.success(result.invitation.message);
    } catch (err) {
      toast.error(
        err instanceof ApiError
          ? err.message
          : "Unable to send the activation invitation. Try again."
      );
    }
  }

  return (
    <section className="space-y-dashboard-gap">
      <div className="flex items-center">
        <Button
          asChild
          variant="ghost"
          size="sm"
          leadingIcon={<ArrowLeft aria-hidden="true" className="size-4" />}
        >
          <Link href={routes.admin.staff}>Back to academic staff</Link>
        </Button>
      </div>

      <PageHeader
        title={
          <span className="flex flex-wrap items-center gap-3">
            <UserAvatar name={staff.displayName} src={staff.avatarUrl} size="lg" decorative />
            <span>{staff.displayName}</span>
            <StatusBadge status={toBadgeStatus(staff.status)} />
          </span>
        }
        description={`${staff.academicRank} · ${staff.department.name} · ${staff.staffCode}`}
        secondaryAction={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              onClick={() => setPhotoEditorOpen(true)}
              leadingIcon={<Camera aria-hidden="true" className="size-4" />}
            >
              {staff.avatarUrl ? "Update photo" : "Upload photo"}
            </Button>
            <Button
              variant="outline"
              onClick={() => setEditOpen(true)}
              leadingIcon={<Pencil aria-hidden="true" className="size-4" />}
            >
              Edit information
            </Button>
          </div>
        }
        primaryAction={
          staff.eligibility.canResendInvitation ? (
            <Button
              onClick={() => void handleSendInvitation()}
              isLoading={inviteMutation.isPending}
              leadingIcon={<Mail aria-hidden="true" className="size-4" />}
            >
              {staff.invitationStatus === "NOT_SENT" ? "Send invitation" : "Resend invitation"}
            </Button>
          ) : undefined
        }
      />

      {(createdWithFailedInvite ||
        (staff.status === "INVITED" && staff.invitationStatus === "FAILED")) && (
        <Alert variant="warning" role="alert">
          <AlertTriangle aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          <div className="space-y-2">
            <AlertTitle>Activation email could not be processed</AlertTitle>
            <AlertDescription>
              The academic staff record exists and remains pending activation. Use{" "}
              <strong>Resend invitation</strong> to submit a fresh activation email without
              creating a duplicate account.
            </AlertDescription>
          </div>
        </Alert>
      )}

      {staff.eligibility.reactivationBlockedReason && (
        <Alert variant="warning">
          <AlertTriangle aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          <div className="space-y-2">
            <AlertTitle>Reactivation requires an active department</AlertTitle>
            <AlertDescription>{staff.eligibility.reactivationBlockedReason}</AlertDescription>
            <div className="pt-1">
              <Button variant="outline" size="sm" onClick={() => setEditOpen(true)}>
                Edit department assignment
              </Button>
            </div>
          </div>
        </Alert>
      )}

      <div className="grid gap-dashboard-gap lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Personal information</CardTitle>
            <CardDescription>Official identity managed by administration.</CardDescription>
          </CardHeader>
          <CardContent>
            <dl className="grid gap-3 text-body-sm sm:grid-cols-2">
              <div>
                <dt className="text-muted-foreground">Title</dt>
                <dd className="mt-0.5 font-medium text-foreground">
                  {staff.academicTitle ?? "—"}
                </dd>
              </div>
              <div>
                <dt className="text-muted-foreground">First name</dt>
                <dd className="mt-0.5 font-medium text-foreground">{staff.firstName}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Middle name</dt>
                <dd className="mt-0.5 font-medium text-foreground">{staff.middleName ?? "—"}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Last name</dt>
                <dd className="mt-0.5 font-medium text-foreground">{staff.lastName}</dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-muted-foreground">Institutional email</dt>
                <dd className="mt-0.5 font-medium text-foreground">{staff.email}</dd>
              </div>
            </dl>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Academic information</CardTitle>
            <CardDescription>Official institutional staff code, rank, and unit.</CardDescription>
          </CardHeader>
          <CardContent>
            <dl className="grid gap-3 text-body-sm sm:grid-cols-2">
              <div>
                <dt className="text-muted-foreground">Staff identifier</dt>
                <dd className="mt-0.5 font-mono font-medium text-foreground">{staff.staffCode}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Academic rank</dt>
                <dd className="mt-0.5 font-medium text-foreground">{staff.academicRank}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Faculty</dt>
                <dd className="mt-0.5 flex flex-wrap items-center gap-1.5 font-medium text-foreground">
                  <span>
                    {staff.faculty.name} ({staff.faculty.code})
                  </span>
                  {staff.faculty.status === "archived" && <StatusBadge status="archived" />}
                </dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Department</dt>
                <dd className="mt-0.5 flex flex-wrap items-center gap-1.5 font-medium text-foreground">
                  <span>
                    {staff.department.name} ({staff.department.code})
                  </span>
                  {staff.department.status === "archived" && <StatusBadge status="archived" />}
                </dd>
              </div>
            </dl>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Account &amp; lifecycle management</CardTitle>
          <CardDescription>
            Authentication status, invitation tracking, and administrative account controls.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <dl className="grid gap-4 text-body-sm sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <dt className="text-muted-foreground">Account status</dt>
              <dd className="mt-1">
                <StatusBadge status={toBadgeStatus(staff.status)} />
              </dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Invitation delivery</dt>
              <dd className="mt-1 font-medium text-foreground">
                {formatInvitationStatusLabel(staff.invitationStatus)}
              </dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Last invitation attempt</dt>
              <dd className="mt-1 text-foreground">{formatTimestamp(staff.lastInvitedAt)}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Account created</dt>
              <dd className="mt-1 text-foreground">{formatTimestamp(staff.createdAt)}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Account activated</dt>
              <dd className="mt-1 text-foreground">{formatTimestamp(staff.emailVerifiedAt)}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Last sign-in</dt>
              <dd className="mt-1 text-foreground">{formatTimestamp(staff.lastLoginAt)}</dd>
            </div>
          </dl>

          <div className="flex flex-wrap items-center gap-3 border-t border-border pt-4">
            {staff.eligibility.canResendInvitation && (
              <Button
                variant="outline"
                onClick={() => void handleSendInvitation()}
                isLoading={inviteMutation.isPending}
                leadingIcon={<Mail aria-hidden="true" className="size-4" />}
              >
                {staff.invitationStatus === "NOT_SENT" ? "Send invitation" : "Resend invitation"}
              </Button>
            )}

            {staff.eligibility.canDeactivate && (
              <Button
                variant="destructive"
                onClick={() => {
                  setConfirmError(undefined);
                  setConfirmAction("deactivate");
                }}
                leadingIcon={<UserX aria-hidden="true" className="size-4" />}
              >
                Deactivate account
              </Button>
            )}

            {staff.status === "INACTIVE" && (
              <Button
                onClick={() => {
                  setConfirmError(undefined);
                  setConfirmAction("reactivate");
                }}
                disabled={!staff.eligibility.canReactivate}
                leadingIcon={<UserCheck aria-hidden="true" className="size-4" />}
              >
                Reactivate account
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      <StaffEditDialog open={editOpen} onOpenChange={setEditOpen} staff={staff} />

      <ProfilePhotoEditor
        open={photoEditorOpen}
        onOpenChange={setPhotoEditorOpen}
        displayName={staff.displayName}
        currentPhotoUrl={staff.avatarUrl}
        hasPhoto={Boolean(staff.avatarUrl)}
        onUploadFile={async (file) => {
          await uploadPhotoMutation.mutateAsync({ id: staff.id, file });
        }}
        onRemoveFile={async () => {
          await removePhotoMutation.mutateAsync(staff.id);
        }}
      />

      <ConfirmationDialog
        open={Boolean(confirmAction)}
        onOpenChange={(open) => {
          if (!open) {
            setConfirmAction(null);
            setConfirmError(undefined);
          }
        }}
        title={
          confirmAction === "deactivate"
            ? "Deactivate academic staff account?"
            : "Reactivate academic staff account?"
        }
        description={
          confirmAction === "deactivate"
            ? "This staff member will no longer be able to sign in and all active sessions and pending tokens will be revoked. Existing academic information and research records will be preserved."
            : staff.eligibility.previouslyActivated
              ? "The staff member will be able to sign in again using their existing valid credentials. Previously revoked sessions will remain invalid."
              : "The staff member will return to pending activation (INVITED) and must activate their account via a new invitation before signing in."
        }
        confirmLabel={
          confirmAction === "deactivate" ? "Deactivate account" : "Reactivate account"
        }
        variant={confirmAction === "deactivate" ? "destructive" : "default"}
        failureMessage={confirmError ?? "The action could not be completed. Try again."}
        onConfirm={async () => {
          setConfirmError(undefined);
          try {
            if (confirmAction === "deactivate") {
              await deactivateMutation.mutateAsync(staff.id);
              toast.success("Academic staff account deactivated.");
            } else if (confirmAction === "reactivate") {
              const updated = await reactivateMutation.mutateAsync(staff.id);
              toast.success(
                updated.status === "ACTIVE"
                  ? "Academic staff account reactivated."
                  : "Account restored to pending activation (INVITED)."
              );
            }
          } catch (err) {
            const message =
              err instanceof ApiError
                ? err.message
                : "The action could not be completed. Try again.";
            setConfirmError(message);
            throw err;
          }
        }}
      />
    </section>
  );
}
