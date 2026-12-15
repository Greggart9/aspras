import { BarChart3, Compass, UserCheck } from "lucide-react";
import { PublicSection } from "@/components/public/public-section";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export function AboutSection() {
  return (
    <PublicSection
      id="about"
      title="About ASPRAS"
      description="ASPRAS centralizes university academic staff profiles, organizes verified scholarly contributions, and provides institutional research analytics and expertise discovery."
    >
      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardHeader className="space-y-2 pb-3">
            <UserCheck aria-hidden="true" className="size-4.5 text-primary" />
            <CardTitle className="text-heading-5">Academic staff profiling</CardTitle>
          </CardHeader>
          <CardContent className="text-body-sm leading-relaxed text-muted-foreground">
            Explore official academic identities, qualifications, areas of specialization, teaching
            interests, career experience, and departmental affiliations across the university.
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="space-y-2 pb-3">
            <BarChart3 aria-hidden="true" className="size-4.5 text-primary" />
            <CardTitle className="text-heading-5">Research and analytics</CardTitle>
          </CardHeader>
          <CardContent className="text-body-sm leading-relaxed text-muted-foreground">
            Track administratively verified research publications, co-author relationships, and
            institutional research participation linked to official staff records.
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="space-y-2 pb-3">
            <Compass aria-hidden="true" className="size-4.5 text-primary" />
            <CardTitle className="text-heading-5">Intelligent expertise discovery</CardTitle>
          </CardHeader>
          <CardContent className="text-body-sm leading-relaxed text-muted-foreground">
            Supports natural-language academic staff search, semantic publication classification,
            keyword extraction, and colleague collaborator recommendations.
          </CardContent>
        </Card>
      </div>
    </PublicSection>
  );
}
