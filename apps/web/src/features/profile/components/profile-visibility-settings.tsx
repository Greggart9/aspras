"use client";

import { useState } from "react";
import { toast } from "sonner";
import { FormError } from "@/components/forms/form-error";
import { ErrorState } from "@/components/shared/error-state";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { useMyProfile, useUpdateProfilePreferences } from "@/features/profile/hooks/use-profile";
import { ApiError } from "@/services/api-client";

export function ProfileVisibilitySettings() {
  const profileQuery = useMyProfile();
  const updatePreferences = useUpdateProfilePreferences();
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  async function handleToggle(
    field: "isProfilePublic" | "publicEmail" | "publicOfficeLocation",
    checked: boolean
  ) {
    setErrorMessage(null);
    try {
      await updatePreferences.mutateAsync({ [field]: checked });
      if (field === "isProfilePublic") {
        toast.success(
          checked
            ? "Public academic profile visibility enabled."
            : "Your academic profile is now private."
        );
      } else if (field === "publicEmail") {
        toast.success(
          checked
            ? "Institutional email visibility enabled."
            : "Institutional email will remain hidden on your public profile."
        );
      } else {
        toast.success(
          checked
            ? "Campus office location visibility enabled."
            : "Campus office location will remain hidden on your public profile."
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
      <div role="status" className="space-y-4" aria-label="Loading profile visibility settings">
        <Skeleton className="h-36 w-full rounded-lg" />
        <Skeleton className="h-44 w-full rounded-lg" />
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

  const { preferences, officialInfo, professionalInfo } = profileQuery.data;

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
            Control whether your academic profile is discoverable in the university&apos;s public
            academic staff directory.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex items-start justify-between gap-4">
            <div className="space-y-1">
              <Label htmlFor="switch-public-profile" className="text-body-sm font-medium">
                Public academic profile
              </Label>
              <p id="switch-public-profile-desc" className="text-body-sm text-muted-foreground">
                Allow your academic profile to appear in public university discovery. Making your
                profile private does not delete verified publications or authorship credit.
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
                : preferences.publicEmail || preferences.publicOfficeLocation
                  ? "Selective visibility"
                  : "All contact details hidden"}
            </Badge>
          </div>
          <CardDescription>
            Control whether your institutional email ({officialInfo.email}) or campus office
            location appear on your public academic profile.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-start justify-between gap-4">
            <div className="space-y-1">
              <Label htmlFor="switch-public-email" className="text-body-sm font-medium">
                Display institutional email
              </Label>
              <p id="switch-public-email-desc" className="text-body-sm text-muted-foreground">
                Allow your institutional email address to appear on your public academic profile.
                This never changes your sign-in email.
              </p>
            </div>
            <Switch
              id="switch-public-email"
              aria-describedby="switch-public-email-desc"
              checked={preferences.publicEmail}
              disabled={updatePreferences.isPending}
              onCheckedChange={(checked) => void handleToggle("publicEmail", checked)}
            />
          </div>

          <Separator />

          <div className="flex items-start justify-between gap-4">
            <div className="space-y-1">
              <Label htmlFor="switch-public-office" className="text-body-sm font-medium">
                Display campus office location
              </Label>
              <p id="switch-public-office-desc" className="text-body-sm text-muted-foreground">
                {professionalInfo.officeLocation
                  ? `Allow your saved office location (${professionalInfo.officeLocation}) to appear on your public profile.`
                  : "Allow your campus office location (when added on My Profile) to appear on your public profile."}
              </p>
            </div>
            <Switch
              id="switch-public-office"
              aria-describedby="switch-public-office-desc"
              checked={preferences.publicOfficeLocation}
              disabled={updatePreferences.isPending}
              onCheckedChange={(checked) => void handleToggle("publicOfficeLocation", checked)}
            />
          </div>

          {!preferences.isProfilePublic && (
            <p className="text-caption text-muted-foreground">
              Your full profile is currently private, so neither your email nor office location has
              any public exposure even if enabled above.
            </p>
          )}
          {errorMessage && <FormError>{errorMessage}</FormError>}
        </CardContent>
      </Card>
    </div>
  );
}
