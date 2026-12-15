import { ArrowRight, Users } from "lucide-react";
import Link from "@/components/motion/curtain-link";
import { AcademicStaffCard } from "@/components/public/academic-staff-card";
import { PublicSection } from "@/components/public/public-section";
import { EmptyState } from "@/components/shared/empty-state";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { routes } from "@/config/routes";
import type { PublicAcademicStaffCardData } from "@/features/home/types";

export interface ExploreAcademicStaffSectionProps {
  academicStaff: PublicAcademicStaffCardData[];
}

export function ExploreAcademicStaffSection({
  academicStaff
}: ExploreAcademicStaffSectionProps) {
  return (
    <PublicSection
      id="academic-staff"
      title="Explore academic staff"
      description="Meet publicly discoverable university faculty members, their academic qualifications, specializations, and departmental affiliations."
      action={
        <Button asChild variant="outline" size="sm">
          <Link href={routes.staffDirectory}>
            View all academic staff
            <ArrowRight aria-hidden="true" className="size-4" />
          </Link>
        </Button>
      }
    >
      {academicStaff.length === 0 ? (
        <Card>
          <CardContent className="p-0">
            <EmptyState
              icon={<Users aria-hidden="true" className="size-5" />}
              title="No public academic staff profiles are available yet"
              description="Academic staff profiles appear here once active staff members enable public profile visibility."
            />
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {academicStaff.map((staff) => (
            <AcademicStaffCard key={staff.id} staff={staff} />
          ))}
        </div>
      )}
    </PublicSection>
  );
}
