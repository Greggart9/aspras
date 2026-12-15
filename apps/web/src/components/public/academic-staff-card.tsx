import { ArrowRight, BookOpen, GraduationCap } from "lucide-react";
import Link from "@/components/motion/curtain-link";
import { UserAvatar } from "@/components/shared/user-avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter, CardHeader } from "@/components/ui/card";
import type { PublicAcademicStaffCardData } from "@/features/home/types";
import { StaffMatchExplanation } from "@/features/staff/components/public/staff-match-explanation";

export interface AcademicStaffCardProps {
  staff: PublicAcademicStaffCardData;
}

export function AcademicStaffCard({ staff }: AcademicStaffCardProps) {
  const hasSpecializations = staff.specializations.length > 0;
  const hasInterests = staff.researchInterests.length > 0;

  return (
    <Card className="group flex h-full min-w-0 flex-col justify-between transition-interactive duration-normal hover:border-border-strong/50 hover:shadow-sm">
      <CardHeader className="space-y-3 pb-3">
        <div className="flex items-start gap-3">
          <UserAvatar
            name={staff.displayName}
            src={staff.photoUrl}
            className="size-12 shrink-0"
          />
          <div className="min-w-0 space-y-0.5">
            <h3 className="wrap-anywhere text-heading-5 text-foreground">
              <Link
                href={`/staff/${staff.id}`}
                className="underline-offset-4 hover:text-primary hover:underline"
              >
                {staff.displayName}
              </Link>
            </h3>
            <p className="text-body-sm font-medium text-foreground">{staff.academicRank}</p>
            <p className="truncate text-caption text-muted-foreground">
              {staff.department.name} · {staff.faculty.name}
            </p>
          </div>
        </div>
      </CardHeader>

      <CardContent className="flex-1 space-y-3 pt-0">
        {staff.qualifications.length > 0 && (
          <ul
            className="space-y-1 text-caption text-muted-foreground"
            aria-label="Academic qualifications"
          >
            {staff.qualifications.map((item, idx) => (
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
            <ul className="flex flex-wrap gap-1.5" role="list" aria-label="Areas of specialization">
              {staff.specializations.map((item) => (
                <li key={item} className="min-w-0">
                  <Badge variant="secondary" className="wrap-anywhere font-normal">{item}</Badge>
                </li>
              ))}
              {staff.additionalSpecializationCount > 0 && (
                <li>
                  <Badge variant="outline" className="font-normal">+{staff.additionalSpecializationCount} more</Badge>
                </li>
              )}
            </ul>
          </div>
        ) : hasInterests ? (
          <div className="space-y-1.5">
            <p className="text-caption font-medium text-muted-foreground">Research interests</p>
            <ul className="flex flex-wrap gap-1.5" role="list" aria-label="Research interests">
              {staff.researchInterests.map((interest) => (
                <li key={interest.id} className="min-w-0">
                  <Badge variant="outline" className="wrap-anywhere font-normal">{interest.name}</Badge>
                </li>
              ))}
              {staff.additionalInterestCount > 0 && (
                <li>
                  <Badge variant="outline" className="font-normal">+{staff.additionalInterestCount} more</Badge>
                </li>
              )}
            </ul>
          </div>
        ) : null}

        {staff.verifiedPublicationCount > 0 && (
          <p className="flex items-center gap-1.5 text-caption text-muted-foreground">
            <BookOpen aria-hidden="true" className="size-3.5 shrink-0" />
            <span>
              {staff.verifiedPublicationCount} verified{" "}
              {staff.verifiedPublicationCount === 1 ? "publication" : "publications"}
            </span>
          </p>
        )}

        <StaffMatchExplanation items={staff.matchEvidence} />
      </CardContent>

      <CardFooter className="border-t border-border pt-3">
        <Button
          asChild
          variant="ghost"
          size="sm"
          className="px-0 text-primary hover:bg-transparent"
        >
          <Link href={`/staff/${staff.id}`} className="group/link">
            View academic profile
            <ArrowRight aria-hidden="true" className="size-4 transition-transform duration-fast group-hover/link:translate-x-0.5" />
          </Link>
        </Button>
      </CardFooter>
    </Card>
  );
}
