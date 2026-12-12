"use client";

import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, FlaskConical, Plus, RefreshCw, Sparkles, Tag, X } from "lucide-react";
import { toast } from "sonner";
import { ErrorState } from "@/components/shared/error-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { ApiError } from "@/services/api-client";
import {
  researchIntelligenceService,
  type ClassificationProcessingStatus,
  type SuggestionReviewDecision
} from "@/services/research-intelligence.service";

export interface IntelligentClassificationPanelProps {
  publicationId: string;
  publicationStatus: "DRAFT" | "PENDING" | "VERIFIED" | "REJECTED";
}

function formatStatusLabel(status: ClassificationProcessingStatus): string {
  switch (status) {
    case "NOT_ELIGIBLE":
      return "Awaiting verification";
    case "NOT_PROCESSED":
      return "Not yet classified";
    case "PENDING":
      return "Classification pending";
    case "PROCESSING":
      return "Classification processing";
    case "AWAITING_REVIEW":
      return "Suggestions awaiting review";
    case "CONFIRMED":
      return "Classifications confirmed";
    case "NO_MATCH":
      return "No suggestions met threshold";
    case "FAILED":
      return "Processing failed";
    case "STALE":
      return "Suggestions outdated";
  }
}

export function IntelligentClassificationPanel({
  publicationId,
  publicationStatus
}: IntelligentClassificationPanelProps) {
  const queryClient = useQueryClient();

  const intelQuery = useQuery({
    queryKey: ["admin", "publication-intelligence", publicationId],
    queryFn: () => researchIntelligenceService.getAdminPublicationIntelligence(publicationId),
    enabled: Boolean(publicationId)
  });

  const data = intelQuery.data;
  const run = data?.currentRun ?? null;
  const reviewableRun = run && !run.isTaxonomyOutdated &&
    (run.status === "AWAITING_REVIEW" || run.status === "NO_MATCH" || run.status === "CONFIRMED")
    ? run : null;

  const [areaDecisions, setAreaDecisions] = useState<Record<string, SuggestionReviewDecision>>({});
  const [kwDecisions, setKwDecisions] = useState<Record<string, SuggestionReviewDecision>>({});
  const [additionalAreaIds, setAdditionalAreaIds] = useState<string[]>([]);
  const [removeAreaIds, setRemoveAreaIds] = useState<string[]>([]);
  const [selectedManualAreaId, setSelectedManualAreaId] = useState<string>("");
  const [reviewNote, setReviewNote] = useState("");
  const [reviewError, setReviewError] = useState<string | null>(null);

  useEffect(() => {
    if (!run) {
      setAreaDecisions({});
      setKwDecisions({});
      setReviewNote("");
      return;
    }
    const nextAreas: Record<string, SuggestionReviewDecision> = {};
    for (const s of run.suggestions) {
      nextAreas[s.id] = s.decision;
    }
    const nextKws: Record<string, SuggestionReviewDecision> = {};
    for (const k of run.keywordSuggestions) {
      nextKws[k.id] = k.decision;
    }
    setAreaDecisions(nextAreas);
    setKwDecisions(nextKws);
    setReviewNote(run.reviewNote ?? "");
    setAdditionalAreaIds([]);
    setRemoveAreaIds([]);
    setReviewError(null);
  }, [run]);

  const reprocessMutation = useMutation({
    mutationFn: () => researchIntelligenceService.requestPublicationReprocess(publicationId),
    onSuccess: (res) => {
      toast.success(res.message);
      void queryClient.invalidateQueries({
        queryKey: ["admin", "publication-intelligence", publicationId]
      });
    },
    onError: (err) => {
      toast.error(
        err instanceof ApiError ? err.message : "Unable to schedule classification reprocessing."
      );
    }
  });

  const reviewMutation = useMutation({
    mutationFn: () => {
      const acceptedSuggestionIds = Object.entries(areaDecisions)
        .filter(([, dec]) => dec === "ACCEPTED")
        .map(([id]) => id);
      const rejectedSuggestionIds = Object.entries(areaDecisions)
        .filter(([, dec]) => dec === "REJECTED")
        .map(([id]) => id);
      const acceptedKeywordIds = Object.entries(kwDecisions)
        .filter(([, dec]) => dec === "ACCEPTED")
        .map(([id]) => id);
      const rejectedKeywordIds = Object.entries(kwDecisions)
        .filter(([, dec]) => dec === "REJECTED")
        .map(([id]) => id);

      return researchIntelligenceService.reviewPublicationClassification(publicationId, {
        runId: reviewableRun?.id ?? null,
        expectedReviewRevision: reviewableRun?.reviewRevision ?? 0,
        acceptedSuggestionIds: reviewableRun ? acceptedSuggestionIds : [],
        rejectedSuggestionIds: reviewableRun ? rejectedSuggestionIds : [],
        additionalAreaIds,
        removeAreaIds,
        acceptedKeywordIds: reviewableRun ? acceptedKeywordIds : [],
        rejectedKeywordIds: reviewableRun ? rejectedKeywordIds : [],
        reviewNote: reviewableRun ? (reviewNote.trim() || null) : null
      });
    },
    onSuccess: () => {
      toast.success("Research classifications confirmed.");
      setReviewError(null);
      setAdditionalAreaIds([]);
      setRemoveAreaIds([]);
      void queryClient.invalidateQueries({
        queryKey: ["admin", "publication-intelligence", publicationId]
      });
    },
    onError: (err) => {
      if (err instanceof ApiError && err.code === "CLASSIFICATION_REVIEW_CONFLICT") {
        setReviewError(err.message);
        void intelQuery.refetch();
        return;
      }
      setReviewError(
        err instanceof ApiError ? err.message : "Unable to save classification review decisions."
      );
    }
  });

  const selectableManualAreas = useMemo(() => {
    if (!data) return [];
    const existingIds = new Set([
      ...data.effectiveResearchAreas
        .filter((a) => !removeAreaIds.includes(a.areaId))
        .map((a) => a.areaId),
      ...additionalAreaIds
    ]);
    return data.availableResearchAreas.filter((a) => !existingIds.has(a.id));
  }, [data, additionalAreaIds, removeAreaIds]);

  if (publicationStatus !== "VERIFIED") {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-heading-5">
            <Sparkles aria-hidden="true" className="size-4 text-primary" />
            Intelligent research classification
          </CardTitle>
          <CardDescription>
            Official semantic classification and keyword extraction are available only after a
            publication is administratively verified.
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }

  if (intelQuery.isLoading) {
    return (
      <Card>
        <CardHeader>
          <Skeleton className="h-6 w-64" />
          <Skeleton className="h-4 w-96" />
        </CardHeader>
        <CardContent className="space-y-3">
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-20 w-full" />
        </CardContent>
      </Card>
    );
  }

  if (intelQuery.isError || !data) {
    return (
      <Card>
        <CardContent className="p-0">
          <ErrorState
            title="Unable to load classification details"
            description="Could not retrieve intelligent classification state for this verified publication."
            onRetry={() => void intelQuery.refetch()}
          />
        </CardContent>
      </Card>
    );
  }

  const canReprocess =
    data.processingStatus !== "PENDING" && data.processingStatus !== "PROCESSING";

  return (
    <Card>
      <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <CardTitle className="flex items-center gap-2 text-heading-5">
              <Sparkles aria-hidden="true" className="size-4 text-primary" />
              Intelligent research classification
            </CardTitle>
            <Badge
              variant={data.processingStatus === "CONFIRMED" ? "default" : "secondary"}
            >
              {formatStatusLabel(data.processingStatus)}
            </Badge>
          </div>
          <CardDescription>
            Human review is required before model-generated research areas and extracted keywords
            become public classifications.
          </CardDescription>
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={!canReprocess}
          isLoading={reprocessMutation.isPending}
          onClick={() => reprocessMutation.mutate()}
        >
          <RefreshCw aria-hidden="true" className="size-4" />
          {run ? "Request reprocessing" : "Schedule classification"}
        </Button>
      </CardHeader>

      <CardContent className="space-y-6">
        {/* Run metadata */}
        {run && (
          <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-surface p-3 text-caption text-muted-foreground">
            <span>
              Model: <strong className="text-foreground">{run.model}</strong> (
              <span className="font-mono">{run.modelRevision.slice(0, 10)}</span>)
            </span>
            <span>·</span>
            <span>
              Taxonomy: <span className="font-mono text-foreground">{run.taxonomyVersion}</span>
            </span>
            <span>·</span>
            <span className="tabular-nums">Threshold: {run.similarityThreshold.toFixed(2)}</span>
            {run.isTaxonomyOutdated && (
              <Badge variant="outline">Taxonomy updated since this run</Badge>
            )}
          </div>
        )}

        {/* Current effective confirmed classifications */}
        <div className="space-y-2">
          <h3 className="flex items-center gap-1.5 text-body-sm font-semibold text-foreground">
            <FlaskConical aria-hidden="true" className="size-4 text-primary" />
            Effective confirmed research areas
          </h3>
          {data.effectiveResearchAreas.length === 0 ? (
            <p className="text-body-sm text-muted-foreground">
              No confirmed research areas assigned yet.
            </p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {data.effectiveResearchAreas.map((area) => {
                const markedForRemoval = removeAreaIds.includes(area.areaId);
                return (
                  <div
                    key={area.areaId}
                    className="inline-flex items-center gap-2 rounded-md border border-border bg-surface px-2.5 py-1 text-caption"
                  >
                    <span className={markedForRemoval ? "line-through text-muted-foreground" : "text-foreground"}>
                      {area.name}
                    </span>
                    <Badge variant="outline" className="text-caption font-normal">
                      {area.source === "MANUAL" ? "Manual" : "Model-confirmed"}
                    </Badge>
                    <button
                      type="button"
                      className="text-muted-foreground hover:text-destructive"
                      aria-label={
                        markedForRemoval ? `Keep ${area.name}` : `Remove ${area.name}`
                      }
                      onClick={() =>
                        setRemoveAreaIds((prev) =>
                          prev.includes(area.areaId)
                            ? prev.filter((id) => id !== area.areaId)
                            : [...prev, area.areaId]
                        )
                      }
                    >
                      <X aria-hidden="true" className="size-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <Separator />

        {/* Generated Research Area Suggestions */}
        <div className="space-y-3">
          <h3 className="text-body-sm font-semibold text-foreground">
            Generated research area suggestions
          </h3>

          {run && !reviewableRun && (
            <p className="text-body-sm text-muted-foreground">
              Request reprocessing before reviewing these suggestions. You can still edit research areas manually.
            </p>
          )}
          {!run ? (
            <p className="text-body-sm text-muted-foreground">
              {data.processingStatus === "PENDING" || data.processingStatus === "PROCESSING"
                ? "Classification processing is currently queued. Refresh shortly or assign research areas manually below."
                : "No classification run has completed yet. Schedule classification or assign research areas manually below."}
            </p>
          ) : run.suggestions.length === 0 ? (
            <p className="rounded-md border border-border bg-surface p-3 text-body-sm text-muted-foreground">
              No research areas met the current classification threshold (
              {run.similarityThreshold.toFixed(2)}). Review the publication and assign appropriate
              research areas manually below.
            </p>
          ) : (
            <ul className="space-y-2.5" aria-label="Generated research area suggestions">
              {run.suggestions.map((sugg) => {
                const decision = areaDecisions[sugg.id] ?? "PENDING";
                const barWidth = Math.max(0, Math.min(100, Math.round(sugg.similarityScore * 100)));
                return (
                  <li
                    key={sugg.id}
                    className="flex flex-col gap-3 rounded-lg border border-border p-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-body-sm font-medium text-foreground">
                          {sugg.areaName}
                        </span>
                        <Badge variant="outline" className="tabular-nums text-caption font-normal">
                          Similarity score: {sugg.similarityScore.toFixed(2)}
                        </Badge>
                        {!sugg.isAreaActive && <Badge variant="outline">Archived</Badge>}
                      </div>
                      {sugg.areaDescription && (
                        <p className="text-caption text-muted-foreground">{sugg.areaDescription}</p>
                      )}
                      <div
                        className="h-1.5 w-full max-w-xs overflow-hidden rounded-full bg-muted"
                        role="meter"
                        aria-label={`${sugg.areaName} cosine similarity score`}
                        aria-valuemin={0}
                        aria-valuemax={1}
                        aria-valuenow={Number(sugg.similarityScore.toFixed(2))}
                      >
                        <div
                          className="h-full bg-primary transition-all"
                          style={{ width: `${barWidth}%` }}
                        />
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant={decision === "ACCEPTED" ? "default" : "outline"}
                        aria-pressed={decision === "ACCEPTED"}
                        disabled={!reviewableRun || !sugg.isAreaActive}
                        onClick={() =>
                          setAreaDecisions((prev) => ({
                            ...prev,
                            [sugg.id]: decision === "ACCEPTED" ? sugg.decision : "ACCEPTED"
                          }))
                        }
                      >
                        <Check aria-hidden="true" className="size-3.5" />
                        Accept
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant={decision === "REJECTED" ? "destructive" : "outline"}
                        aria-pressed={decision === "REJECTED"}
                        disabled={!reviewableRun}
                        onClick={() =>
                          setAreaDecisions((prev) => ({
                            ...prev,
                            [sugg.id]: decision === "REJECTED" ? sugg.decision : "REJECTED"
                          }))
                        }
                      >
                        <X aria-hidden="true" className="size-3.5" />
                        Reject
                      </Button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}

          {/* Manual Research Area Addition */}
          <div className="space-y-2 pt-2">
            <Label htmlFor="manual-area-select">Add manual research area from taxonomy</Label>
            <div className="flex flex-col gap-2 sm:flex-row">
              <Select value={selectedManualAreaId} onValueChange={setSelectedManualAreaId}>
                <SelectTrigger id="manual-area-select" className="flex-1">
                  <SelectValue placeholder="Select an active research area..." />
                </SelectTrigger>
                <SelectContent>
                  {selectableManualAreas.map((area) => (
                    <SelectItem key={area.id} value={area.id}>
                      {area.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button
                type="button"
                variant="outline"
                disabled={!selectedManualAreaId}
                onClick={() => {
                  if (!selectedManualAreaId) return;
                  setAdditionalAreaIds((prev) =>
                    prev.includes(selectedManualAreaId) ? prev : [...prev, selectedManualAreaId]
                  );
                  setSelectedManualAreaId("");
                }}
              >
                <Plus aria-hidden="true" className="size-4" />
                Add area
              </Button>
            </div>
            {additionalAreaIds.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {additionalAreaIds.map((id) => {
                  const area = data.availableResearchAreas.find((a) => a.id === id);
                  if (!area) return null;
                  return (
                    <Badge key={id} variant="secondary" className="gap-1.5">
                      <span>{area.name} (Manual addition)</span>
                      <button
                        type="button"
                        aria-label={`Remove pending manual addition ${area.name}`}
                        onClick={() =>
                          setAdditionalAreaIds((prev) => prev.filter((item) => item !== id))
                        }
                      >
                        <X aria-hidden="true" className="size-3" />
                      </button>
                    </Badge>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        <Separator />

        {/* Keywords: Author-provided vs Extracted Suggestions */}
        <div className="space-y-3">
          <h3 className="flex items-center gap-1.5 text-body-sm font-semibold text-foreground">
            <Tag aria-hidden="true" className="size-4 text-primary" />
            Keywords review
          </h3>

          <div className="space-y-1.5">
            <p className="text-caption font-medium text-muted-foreground">
              Original author-provided keywords (preserved unchanged)
            </p>
            {data.authorProvidedKeywords.length === 0 ? (
              <p className="text-caption text-muted-foreground">None provided by authors.</p>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {data.authorProvidedKeywords.map((kw) => (
                  <Badge key={kw} variant="outline" className="font-normal">
                    {kw}
                  </Badge>
                ))}
              </div>
            )}
          </div>

          {run && run.keywordSuggestions.length > 0 && (
            <div className="space-y-2">
              <p className="text-caption font-medium text-muted-foreground">
                Automatically extracted keyword suggestions
              </p>
              <div className="flex flex-wrap gap-2">
                {run.keywordSuggestions.map((kw) => {
                  const dec = kwDecisions[kw.id] ?? "PENDING";
                  return (
                    <div
                      key={kw.id}
                      className="inline-flex items-center gap-1.5 rounded-md border border-border bg-surface px-2.5 py-1 text-caption"
                    >
                      <span className="text-foreground">{kw.phrase}</span>
                      <span className="tabular-nums text-muted-foreground">
                        ({kw.relevanceScore.toFixed(2)})
                      </span>
                      <button
                        type="button"
                        aria-label={`Accept keyword ${kw.phrase}`}
                        aria-pressed={dec === "ACCEPTED"}
                        disabled={!reviewableRun}
                        className={`rounded p-0.5 ${
                          dec === "ACCEPTED"
                            ? "bg-primary text-primary-foreground"
                            : "text-muted-foreground hover:text-foreground"
                        }`}
                        onClick={() =>
                          setKwDecisions((prev) => ({
                            ...prev,
                            [kw.id]: dec === "ACCEPTED" ? kw.decision : "ACCEPTED"
                          }))
                        }
                      >
                        <Check aria-hidden="true" className="size-3" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Reject keyword ${kw.phrase}`}
                        aria-pressed={dec === "REJECTED"}
                        disabled={!reviewableRun}
                        className={`rounded p-0.5 ${
                          dec === "REJECTED"
                            ? "bg-destructive text-destructive-foreground"
                            : "text-muted-foreground hover:text-destructive"
                        }`}
                        onClick={() =>
                          setKwDecisions((prev) => ({
                            ...prev,
                            [kw.id]: dec === "REJECTED" ? kw.decision : "REJECTED"
                          }))
                        }
                      >
                        <X aria-hidden="true" className="size-3" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        <Separator />

        {/* Optional Review Note & Confirm Action */}
        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label htmlFor="classification-review-note">Review note (optional, admin-only)</Label>
            <Textarea
              id="classification-review-note"
              rows={2}
              value={reviewNote}
              disabled={!reviewableRun}
              onChange={(e) => setReviewNote(e.target.value)}
              placeholder="Optional internal audit note explaining classification decisions..."
            />
          </div>

          {reviewError && (
            <p role="alert" className="text-body-sm text-destructive">
              {reviewError}
            </p>
          )}

          <div className="flex justify-end">
            <Button
              type="button"
              isLoading={reviewMutation.isPending}
              disabled={!reviewableRun && additionalAreaIds.length === 0 && removeAreaIds.length === 0}
              onClick={() => reviewMutation.mutate()}
            >
              <Check aria-hidden="true" className="size-4" />
              Confirm classifications
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
