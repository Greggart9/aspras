"use client";

import { BookOpenCheck } from "lucide-react";
import Link from "@/components/motion/curtain-link";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { buildPublicPublicationFilterHref } from "@/config/navigation";

export interface PublicationDerivedResearchAreasProps {
  staffId: string;
  areas: Array<{
    id: string;
    name: string;
    slug: string;
    verifiedPublicationCount: number;
  }>;
}

export function PublicationDerivedResearchAreas({
  staffId,
  areas
}: PublicationDerivedResearchAreasProps) {
  if (areas.length === 0) {
    return null;
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-heading-5">
          <BookOpenCheck aria-hidden="true" className="size-4 text-primary" />
          Publication-derived research areas
        </CardTitle>
        <CardDescription>
          Confirmed research classifications derived from verified authored and co-authored
          publications. Counts represent distinct verified publications per area and may overlap
          for interdisciplinary work.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="flex flex-wrap gap-2">
          {areas.map((area) => (
            <Link
              key={area.id}
              href={buildPublicPublicationFilterHref({
                authorId: staffId,
                researchArea: area.id
              })}
              className="inline-flex items-center gap-2 rounded-md border border-border bg-surface px-3 py-1.5 text-body-sm text-foreground transition-colors hover:border-primary/40 hover:bg-accent"
            >
              <span>{area.name}</span>
              <Badge variant="secondary" className="tabular-nums text-caption font-normal">
                {area.verifiedPublicationCount}{" "}
                {area.verifiedPublicationCount === 1 ? "pub" : "pubs"}
              </Badge>
            </Link>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}
