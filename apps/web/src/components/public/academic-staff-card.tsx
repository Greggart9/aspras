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

const MAX_CARD_TAGS = 3;

export function AcademicStaffCard({ staff }: AcademicStaffCardProps) {
  const hasSpecializations = staff.specializations.length > 0;
  const visibleSpecializations = staff.specializations.slice(0, MAX_CARD_TAGS);
  const extraSpecializations =
    staff.additionalSpecializationCount + Math.max(0, staff.specializations.length - visibleSpecializations.length);

  const hasInterests = staff.researchInterests.length > 0;
  const visibleInterests = staff.researchInterests.slice(0, MAX_CARD_TAGS);
  const extraInterests =
    staff.additionalInterestCount + Math.max(0, staff.researchInterests.length - visibleInterests.length);

  return (
    <Card className="group flex h-full min-w-0 flex-col justify-between transition-interactive duration-normal hover:-translate-y-0.5 hover:border-border-strong/50 hover:shadow-sm">
      <CardHeader className="space-y-3 pb-3">
        <div className="flex items-start gap-3.5">
          <UserAvatar
            name={staff.displayName}
            src={staff.photoUrl}
            className="size-12 shrink-0 ring-1 ring-border"
          />
          <div className="min-w-0 space-y-0.5">
            <h3 className="wrap-anywhere font-serif text-heading-5 font-medium tracking-tight text-foreground">
              <Link
                href={`/staff/${staff.id}`}
                className="transition-colors duration-fast hover:text-accent-editorial-ink"
              >
                {staff.displayName}
              </Link>
            </h3>
            <p className="text-body-sm font-medium text-foreground/85">{staff.academicRank}</p>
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
            {staff.qualifications.slice(0, 2).map((item, idx) => (
              <li key={`${item.degree}-${item.year}-${idx}`} className="flex items-start gap-1.5">
                <GraduationCap
                  aria-hidden="true"
                  className="mt-0.5 size-3.5 shrink-0 text-accent-editorial-ink"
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
            <p className="text-[0.6875rem] font-medium uppercase tracking-[0.06em] text-muted-foreground">
              Specializations
            </p>
            <ul className="flex flex-wrap gap-1.5" role="list" aria-label="Areas of specialization">
              {visibleSpecializations.map((item) => (
                <li key={item} className="min-w-0 max-w-full">
                  <Badge variant="secondary" className="max-w-44 truncate font-normal">
                    {item}
                  </Badge>
                </li>
              ))}
              {extraSpecializations > 0 && (
                <li>
                  <Badge variant="muted" className="font-normal">+{extraSpecializations}</Badge>
                </li>
              )}
            </ul>
          </div>
        ) : hasInterests ? (
          <div className="space-y-1.5">
            <p className="text-[0.6875rem] font-medium uppercase tracking-[0.06em] text-muted-foreground">
              Research interests
            </p>
            <ul className="flex flex-wrap gap-1.5" role="list" aria-label="Research interests">
              {visibleInterests.map((interest) => (
                <li key={interest.id} className="min-w-0 max-w-full">
                  <Badge variant="outline" className="max-w-44 truncate font-normal">
                    {interest.name}
                  </Badge>
                </li>
              ))}
              {extraInterests > 0 && (
                <li>
                  <Badge variant="muted" className="font-normal">+{extraInterests}</Badge>
                </li>
              )}
            </ul>
          </div>
        ) : null}

        {staff.verifiedPublicationCount > 0 && (
          <p className="flex items-center gap-1.5 text-caption text-muted-foreground">
            <BookOpen aria-hidden="true" className="size-3.5 shrink-0" />
            <span>
              {staff.verifiedPublicationCount}{" "}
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
          className="px-0 text-foreground hover:bg-transparent hover:text-accent-editorial-ink"
        >
          <Link href={`/staff/${staff.id}`} className="group/link">
            View profile
            <ArrowRight aria-hidden="true" className="size-4 transition-transform duration-fast group-hover/link:translate-x-0.5" />
          </Link>
        </Button>
      </CardFooter>
    </Card>
  );
}
