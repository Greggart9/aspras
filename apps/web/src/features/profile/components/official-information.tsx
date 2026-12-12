import { Info } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { SelfProfile } from "@/features/profile/types";

export interface OfficialInformationProps {
  profile: SelfProfile;
}

export function OfficialInformation({ profile }: OfficialInformationProps) {
  const { officialInfo } = profile;
  const fullName = [
    officialInfo.academicTitle,
    officialInfo.firstName,
    officialInfo.middleName,
    officialInfo.lastName
  ]
    .filter(Boolean)
    .join(" ");

  const items = [
    { label: "Institutional staff ID", value: officialInfo.staffCode },
    { label: "Official name", value: fullName },
    { label: "Institutional email", value: officialInfo.email },
    { label: "Faculty", value: `${officialInfo.faculty.name} (${officialInfo.faculty.code})` },
    { label: "Department", value: `${officialInfo.department.name} (${officialInfo.department.code})` },
    { label: "Academic rank", value: officialInfo.academicRank }
  ];

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-heading-sm">Official academic information</CardTitle>
        <CardDescription className="flex items-start gap-2">
          <Info aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
          <span>Contact your university administrator to update your official academic information.</span>
        </CardDescription>
      </CardHeader>
      <CardContent>
        <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((item) => (
            <div key={item.label} className="space-y-1">
              <dt className="text-caption font-medium text-muted-foreground">{item.label}</dt>
              <dd className="wrap-anywhere text-body-sm font-medium text-foreground">{item.value}</dd>
            </div>
          ))}
        </dl>
      </CardContent>
    </Card>
  );
}
