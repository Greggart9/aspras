import { BarChart3, Sparkles, UserCheck } from "lucide-react";
import { PublicSection } from "@/components/public/public-section";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export function AboutSection() {
  return (
    <PublicSection
      id="about"
      title="About ASPRAS"
      description="ASPRAS (Intelligent Academic Staff Profiling and Research Analytics System) centralizes university academic staff profiles, organizes scholarly contributions, and establishes the institutional foundation for research analytics and intelligent expertise discovery."
    >
      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardHeader className="space-y-2">
            <UserCheck aria-hidden="true" className="size-5 text-primary" />
            <CardTitle className="text-heading-5">Academic staff profiling</CardTitle>
          </CardHeader>
          <CardContent className="text-body-sm text-muted-foreground">
            Discover official academic identities, qualifications, areas of specialization, teaching
            interests, career experience, and departmental affiliations across the university.
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="space-y-2">
            <BarChart3 aria-hidden="true" className="size-5 text-primary" />
            <CardTitle className="text-heading-5">Research and research analytics</CardTitle>
          </CardHeader>
          <CardContent className="text-body-sm text-muted-foreground">
            Track administratively verified research publications, multi-author academic
            contributions, and institutional research participation connected to official staff
            profiles.
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <Sparkles aria-hidden="true" className="size-5 text-primary" />
              <Badge variant="outline">Planned</Badge>
            </div>
            <CardTitle className="text-heading-5">Intelligent discovery</CardTitle>
          </CardHeader>
          <CardContent className="text-body-sm text-muted-foreground">
            Upcoming phases introduce natural-language academic staff discovery, semantic expertise
            search, automated publication classification, and research collaborator recommendations.
          </CardContent>
        </Card>
      </div>
    </PublicSection>
  );
}
