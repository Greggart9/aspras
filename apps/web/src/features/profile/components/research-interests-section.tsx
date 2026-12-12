"use client";

import { useEffect, useState } from "react";
import { Compass, Pencil } from "lucide-react";
import { EmptyState } from "@/components/shared/empty-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { StaffResearchInterestItem } from "@/features/profile/types";
import { ResearchInterestsEditor } from "./research-interests-editor";

export interface ResearchInterestsSectionProps {
  interests: StaffResearchInterestItem[];
  forceEditSignal?: number;
}

export function ResearchInterestsSection({
  interests,
  forceEditSignal = 0
}: ResearchInterestsSectionProps) {
  const [editorOpen, setEditorOpen] = useState(false);

  useEffect(() => {
    if (forceEditSignal > 0) {
      setEditorOpen(true);
    }
  }, [forceEditSignal]);

  return (
    <>
      <Card id="profile-section-research-interests">
        <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <CardTitle className="text-heading-sm">Research interests</CardTitle>
            <CardDescription>
              Manually declared research areas selected from the university taxonomy.
            </CardDescription>
          </div>
          {interests.length > 0 && (
            <Button type="button" variant="outline" size="sm" onClick={() => setEditorOpen(true)}>
              <Pencil aria-hidden="true" className="size-4" />
              Edit research interests
            </Button>
          )}
        </CardHeader>
        <CardContent>
          {interests.length === 0 ? (
            <EmptyState
              icon={<Compass aria-hidden="true" className="size-5" />}
              title="Add your research interests"
              description="Select the areas that best represent your academic interests and expertise."
              primaryAction={
                <Button type="button" size="sm" onClick={() => setEditorOpen(true)}>
                  Select research interests
                </Button>
              }
            />
          ) : (
            <ul className="flex flex-wrap gap-2" aria-label="Declared research interests">
              {interests.map((interest) => (
                <li key={interest.areaId}>
                  <Badge variant="secondary" className="font-normal">
                    {interest.name}
                  </Badge>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <ResearchInterestsEditor
        open={editorOpen}
        onOpenChange={setEditorOpen}
        initialInterests={interests}
      />
    </>
  );
}
