import { ArrowRight, BookOpen, GraduationCap } from "lucide-react";
import Link from "next/link";
import { UserAvatar } from "@/components/shared/user-avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter, CardHeader } from "@/components/ui/card";
import type { CollaboratorRecommendationCardData } from "@/features/collaborators/types";
import { CollaboratorMatchExplanation } from "./collaborator-match-explanation";

export interface CollaboratorRecommendationCardProps {
  candidate: CollaboratorRecommendationCardData;
  compact?: boolean;
}

export function CollaboratorRecommendationCard({
  candidate,
  compact = false
}: CollaboratorRecommendationCardProps) {
  const { relationship } = candidate;
  const hasSpecializations = candidate.specializations.length > 0;
  const hasInterests = candidate.researchInterests.length > 0;

  return (
    <Card className="group flex h-full min-w-0 flex-col justify-between transition-interactive duration-normal hover:border-border-strong/50 hover:shadow-sm">
      <CardHeader className="min-w-0 space-y-3 pb-3">
        <div className="flex min-w-0 items-start gap-3">
          <UserAvatar
            name={candidate.displayName}
            src={candidate.photoUrl}
            className="size-12 shrink-0"
          />
          <div className="min-w-0 space-y-0.5">
            <h3 className="wrap-anywhere text-heading-5 text-foreground">
              <Link
                href={`/staff/${candidate.id}`}
                className="underline-offset-4 hover:text-primary hover:underline"
              >
                {candidate.displayName}
              </Link>
            </h3>
            <p className="text-body-sm font-medium text-foreground">{candidate.academicRank}</p>
            <p className="truncate text-caption text-muted-foreground">
              {candidate.department.name} · {candidate.faculty.name}
            </p>
          </div>
        </div>

        {/* Organizational & Recorded Authorship Context Badges */}
        <div className="flex flex-wrap gap-1.5" aria-label="Relationship context">
          {!relationship.sameFaculty ? (
            <Badge variant="outline" className="font-normal">
              Different faculty
            </Badge>
          ) : !relationship.sameDepartment ? (
            <Badge variant="outline" className="font-normal">
              Different department
            </Badge>
          ) : null}

          {relationship.sharedVerifiedPublicationCount > 0 ? (
            <Badge variant="secondary" className="font-normal">
              Previous co-author · {relationship.sharedVerifiedPublicationCount} shared verified{" "}
              {relationship.sharedVerifiedPublicationCount === 1 ? "publication" : "publications"}
            </Badge>
          ) : (
            <Badge variant="outline" className="font-normal text-muted-foreground">
              No recorded co-authorship
            </Badge>
          )}
        </div>
      </CardHeader>

      <CardContent className="flex-1 space-y-3 pt-0">
        {!compact && candidate.qualifications.length > 0 && (
          <ul
            className="space-y-1 text-caption text-muted-foreground"
            aria-label="Academic qualifications"
          >
            {candidate.qualifications.slice(0, 1).map((item, idx) => (
              <li key={`${item.degree}-${item.year}-${idx}`} className="flex items-start gap-1.5">
                <GraduationCap
                  aria-hidden="true"
                  className="mt-0.5 size-3.5 shrink-0 text-primary"
                />
                <span className="line-clamp-1">
                  {item.degree} in {item.fieldOfStudy}
                </span>
              </li>
            ))}
          </ul>
        )}

        {hasSpecializations ? (
          <div className="space-y-1.5">
            <p className="text-caption font-medium text-muted-foreground">Specializations</p>
            <div className="flex flex-wrap gap-1.5" aria-label="Areas of specialization">
              {candidate.specializations.slice(0, compact ? 2 : 3).map((item) => (
                <Badge key={item} variant="secondary" className="font-normal">
                  {item}
                </Badge>
              ))}
              {candidate.additionalSpecializationCount > 0 && (
                <Badge variant="outline" className="font-normal">
                  +{candidate.additionalSpecializationCount} more
                </Badge>
              )}
            </div>
          </div>
        ) : hasInterests ? (
          <div className="space-y-1.5">
            <p className="text-caption font-medium text-muted-foreground">Research interests</p>
            <div className="flex flex-wrap gap-1.5" aria-label="Research interests">
              {candidate.researchInterests.slice(0, compact ? 2 : 3).map((interest) => (
                <Badge key={interest.id} variant="outline" className="font-normal">
                  {interest.name}
                </Badge>
              ))}
              {candidate.additionalInterestCount > 0 && (
                <Badge variant="outline" className="font-normal">
                  +{candidate.additionalInterestCount} more
                </Badge>
              )}
            </div>
          </div>
        ) : null}

        <CollaboratorMatchExplanation
          items={compact ? candidate.matchEvidence.slice(0, 2) : candidate.matchEvidence}
        />

        {candidate.verifiedPublicationCount > 0 && (
          <p className="flex items-center gap-1.5 text-caption text-muted-foreground">
            <BookOpen aria-hidden="true" className="size-3.5 shrink-0" />
            <span>
              {candidate.verifiedPublicationCount} verified{" "}
              {candidate.verifiedPublicationCount === 1 ? "publication" : "publications"}
            </span>
          </p>
        )}
      </CardContent>

      <CardFooter className="border-t border-border pt-3">
        <Button
          asChild
          variant="ghost"
          size="sm"
          className="px-0 text-primary hover:bg-transparent"
        >
          <Link href={`/staff/${candidate.id}`} className="group/link">
            View academic profile
            <ArrowRight aria-hidden="true" className="size-4 transition-transform duration-fast group-hover/link:translate-x-0.5" />
          </Link>
        </Button>
      </CardFooter>
    </Card>
  );
}
