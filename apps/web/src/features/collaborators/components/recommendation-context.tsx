import { ArrowRight, BookOpen, CheckCircle2, Info, Sparkles } from "lucide-react";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { routes } from "@/config/routes";
import type { CollaboratorSubjectContext } from "@/features/collaborators/types";

export interface RecommendationContextProps {
  context: CollaboratorSubjectContext;
}

export function RecommendationContext({ context }: RecommendationContextProps) {
  const hasSpecs = context.specializations.length > 0;
  const hasInterests = context.declaredResearchInterests.length > 0;

  return (
    <Card>
      <CardHeader className="flex flex-col gap-3 pb-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <CardTitle className="flex items-center gap-2 text-heading-5">
            <Sparkles aria-hidden="true" className="size-4 text-primary" />
            <span>Your recommendation profile context</span>
          </CardTitle>
          <p className="text-caption text-muted-foreground">
            {context.departmentName} · {context.facultyName}
          </p>
        </div>
        <Button asChild variant="outline" size="sm">
          <Link href={routes.dashboard.profile}>
            Edit academic profile
            <ArrowRight aria-hidden="true" className="size-3.5" />
          </Link>
        </Button>
      </CardHeader>

      <CardContent className="space-y-4">
        <div className="grid gap-4 md:grid-cols-3">
          <div className="space-y-1.5">
            <p className="text-caption font-medium text-muted-foreground">
              Declared specializations
            </p>
            {hasSpecs ? (
              <div className="flex flex-wrap gap-1.5">
                {context.specializations.slice(0, 4).map((spec) => (
                  <Badge key={spec} variant="secondary" className="font-normal">
                    {spec}
                  </Badge>
                ))}
                {context.specializations.length > 4 && (
                  <Badge variant="outline" className="font-normal">
                    +{context.specializations.length - 4} more
                  </Badge>
                )}
              </div>
            ) : (
              <p className="text-caption text-muted-foreground">None added yet</p>
            )}
          </div>

          <div className="space-y-1.5">
            <p className="text-caption font-medium text-muted-foreground">
              Declared research interests
            </p>
            {hasInterests ? (
              <div className="flex flex-wrap gap-1.5">
                {context.declaredResearchInterests.slice(0, 4).map((interest) => (
                  <Badge key={interest.id} variant="outline" className="font-normal">
                    {interest.name}
                  </Badge>
                ))}
                {context.declaredResearchInterests.length > 4 && (
                  <Badge variant="outline" className="font-normal">
                    +{context.declaredResearchInterests.length - 4} more
                  </Badge>
                )}
              </div>
            ) : (
              <p className="text-caption text-muted-foreground">None selected yet</p>
            )}
          </div>

          <div className="space-y-1.5">
            <p className="text-caption font-medium text-muted-foreground">
              Available academic signals
            </p>
            <ul className="space-y-1 text-caption text-foreground">
              <li className="flex items-center gap-1.5">
                {context.hasProfileEmbedding ? (
                  <CheckCircle2 aria-hidden="true" className="size-3.5 shrink-0 text-primary" />
                ) : (
                  <Info aria-hidden="true" className="size-3.5 shrink-0 text-muted-foreground" />
                )}
                <span>
                  {context.hasProfileEmbedding
                    ? "Academic profile representation ready"
                    : context.isProfilePublic
                      ? "Academic profile representation pending"
                      : "Profile is private (metadata overlap only)"}
                </span>
              </li>
              <li className="flex items-center gap-1.5">
                <BookOpen aria-hidden="true" className="size-3.5 shrink-0 text-muted-foreground" />
                <span>
                  {context.verifiedPublicationCount > 0
                    ? `${context.verifiedPublicationCount} verified ${context.verifiedPublicationCount === 1 ? "publication" : "publications"} available`
                    : "No verified publications required"}
                </span>
              </li>
            </ul>
          </div>
        </div>

        {context.profileImprovementSuggestions.length > 0 && (
          <div className="rounded-md border border-border bg-surface px-3 py-2.5">
            <p className="text-caption font-medium text-foreground">
              Strengthen your recommendation context
            </p>
            <p className="mt-1 text-caption text-muted-foreground">
              Consider updating your profile:{" "}
              {context.profileImprovementSuggestions.slice(0, 3).join(" · ")}.
            </p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
