"use client";

import { useState } from "react";
import { toast } from "sonner";
import { FormError } from "@/components/forms/form-error";
import { ErrorState } from "@/components/shared/error-state";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { useMyProfile, useUpdateProfilePreferences } from "@/features/profile/hooks/use-profile";
import { ApiError } from "@/services/api-client";

export function ProfileVisibilitySettings() {
  const profileQuery = useMyProfile();
  const updatePreferences = useUpdateProfilePreferences();
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  async function handleToggle(field: "isProfilePublic" | "publicEmail", checked: boolean) {
    setErrorMessage(null);
    try {
      await updatePreferences.mutateAsync({ [field]: checked });
      if (field === "isProfilePublic") {
        toast.success(
          checked
            ? "Public academic profile preference enabled."
            : "Your academic profile is now private."
        );
      } else {
        toast.success(
          checked
            ? "Institutional email visibility preference enabled."
            : "Institutional email will remain hidden on your public profile."
        );
      }
    } catch (error) {
      setErrorMessage(
        error instanceof ApiError
          ? error.message
          : "Unable to save your privacy preference. Previous setting was preserved."
      );
    }
  }

  if (profileQuery.isLoading) {
    return (
      <div className="space-y-4" aria-label="Loading profile visibility settings">
        <Skeleton className="h-36 w-full rounded-lg" />
        <Skeleton className="h-36 w-full rounded-lg" />
      </div>
    );
  }

  if (profileQuery.isError || !profileQuery.data) {
    return (
      <ErrorState
        title="Unable to load visibility settings"
        description="Your current profile visibility preferences could not be loaded."
        onRetry={() => void profileQuery.refetch()}
      />
    );
  }

  const { preferences, officialInfo } = profileQuery.data;

  return (
    <div className="space-y-dashboard-gap">
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle className="text-heading-sm">Profile visibility</CardTitle>
            <Badge variant={preferences.isProfilePublic ? "secondary" : "outline"}>
              {preferences.isProfilePublic ? "Public enabled" : "Private"}
            </Badge>
          </div>
          <CardDescription>
            Control whether your academic profile is eligible to appear in the university&apos;s public research directory when it becomes available.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex items-start justify-between gap-4">
            <div className="space-y-1">
              <Label htmlFor="switch-public-profile" className="text-body-sm font-medium">
                Public academic profile
              </Label>
              <p id="switch-public-profile-desc" className="text-body-sm text-muted-foreground">
                Allow your academic profile to be discoverable through the university&apos;s public research directory when it becomes available. Making your profile private does not delete verified publications or authorship credit.
              </p>
            </div>
            <Switch
              id="switch-public-profile"
              aria-describedby="switch-public-profile-desc"
              checked={preferences.isProfilePublic}
              disabled={updatePreferences.isPending}
              onCheckedChange={(checked) => void handleToggle("isProfilePublic", checked)}
            />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle className="text-heading-sm">Contact privacy</CardTitle>
            <Badge variant="outline">
              {!preferences.isProfilePublic
                ? "Hidden (profile private)"
                : preferences.publicEmail
                  ? "Visible when public"
                  : "Hidden"}
            </Badge>
          </div>
          <CardDescription>
            Choose whether your institutional email ({officialInfo.email}) appears on your public profile. This setting never changes your sign-in email or account recovery address.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex items-start justify-between gap-4">
            <div className="space-y-1">
              <Label htmlFor="switch-public-email" className="text-body-sm font-medium">
                Display institutional email
              </Label>
              <p id="switch-public-email-desc" className="text-body-sm text-muted-foreground">
                Allow your institutional email address to appear on your public academic profile.
              </p>
              {!preferences.isProfilePublic && (
                <p className="text-caption text-muted-foreground">
                  Your full profile is currently private, so your email has no effective public exposure even if this preference is saved as enabled.
                </p>
              )}
            </div>
            <Switch
              id="switch-public-email"
              aria-describedby="switch-public-email-desc"
              checked={preferences.publicEmail}
              disabled={updatePreferences.isPending}
              onCheckedChange={(checked) => void handleToggle("publicEmail", checked)}
            />
          </div>
          {errorMessage && <FormError>{errorMessage}</FormError>}
        </CardContent>
      </Card>
    </div>
  );
}
