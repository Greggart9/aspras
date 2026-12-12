import { BookOpen, Sparkles, UserCheck } from "lucide-react";
import { PublicSection } from "@/components/public/public-section";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export function AboutSection() {
  return (
    <PublicSection
      id="about"
      title="About ASPRAS"
      description="ASPRAS is an academic research information system designed to organize university academic staff profiles, manage verified research publications and improve access to scholarly expertise."
      muted
    >
      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardHeader className="space-y-2">
            <UserCheck aria-hidden="true" className="size-5 text-primary" />
            <CardTitle className="text-heading-5">Academic staff profiling</CardTitle>
          </CardHeader>
          <CardContent className="text-body-sm text-muted-foreground">
            Discover academic backgrounds, institutional affiliations, qualifications, and manually declared research interests across active university departments.
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="space-y-2">
            <BookOpen aria-hidden="true" className="size-5 text-primary" />
            <CardTitle className="text-heading-5">Research publication discovery</CardTitle>
          </CardHeader>
          <CardContent className="text-body-sm text-muted-foreground">
            Explore administratively verified publication records, bibliographic authorship credits, and scholarly contributions without duplicate multi-author counting.
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <Sparkles aria-hidden="true" className="size-5 text-primary" />
              <Badge variant="outline">Planned</Badge>
            </div>
            <CardTitle className="text-heading-5">Research intelligence</CardTitle>
          </CardHeader>
          <CardContent className="text-body-sm text-muted-foreground">
            Planned capabilities for upcoming phases include automated research classification, semantic expertise search, and collaborator recommendations built on verified institutional data.
          </CardContent>
        </Card>
      </div>
    </PublicSection>
  );
}
