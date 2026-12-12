"use client";

import { Camera, Eye, Globe, Lock } from "lucide-react";
import { UserAvatar } from "@/components/shared/user-avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import type { SelfProfile } from "@/features/profile/types";

export interface ProfileHeaderProps {
  profile: SelfProfile;
  onEditPhoto: () => void;
  onOpenPreview: () => void;
}

export function ProfileHeader({ profile, onEditPhoto, onOpenPreview }: ProfileHeaderProps) {
  const { officialInfo, professionalInfo, preferences } = profile;

  return (
    <Card>
      <CardContent className="flex flex-col gap-5 p-card-padding sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
          <div className="relative shrink-0 self-start">
            <UserAvatar
              name={profile.displayName}
              src={professionalInfo.photoUrl}
              className="size-20 text-heading-sm"
            />
          </div>
          <div className="min-w-0 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-heading-md font-semibold text-foreground">
                {profile.displayName}
              </h2>
              <Badge variant={preferences.isProfilePublic ? "secondary" : "outline"} className="gap-1">
                {preferences.isProfilePublic ? (
                  <>
                    <Globe aria-hidden="true" className="size-3" />
                    Public profile enabled
                  </>
                ) : (
                  <>
                    <Lock aria-hidden="true" className="size-3" />
                    Private profile
                  </>
                )}
              </Badge>
            </div>
            <p className="text-body-sm font-medium text-foreground">
              {officialInfo.academicRank}
            </p>
            <p className="text-body-sm text-muted-foreground">
              {officialInfo.department.name} · {officialInfo.faculty.name}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 sm:justify-end">
          <Button type="button" variant="outline" size="sm" onClick={onEditPhoto}>
            <Camera aria-hidden="true" className="size-4" />
            {professionalInfo.hasPhoto ? "Change photograph" : "Add photograph"}
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={onOpenPreview}>
            <Eye aria-hidden="true" className="size-4" />
            Preview public profile
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
