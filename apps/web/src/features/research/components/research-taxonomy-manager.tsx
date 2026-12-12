"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Archive, Edit2, Plus, RefreshCw, RotateCcw, Search } from "lucide-react";
import { toast } from "sonner";
import { EmptyState } from "@/components/shared/empty-state";
import { ErrorState } from "@/components/shared/error-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { ApiError } from "@/services/api-client";
import {
  researchIntelligenceService,
  type AdminResearchAreaItem,
  type TaxonomyEmbeddingStatus
} from "@/services/research-intelligence.service";

function parseAliasesInput(raw: string): string[] {
  return raw
    .split(",")
    .map((part) => part.trim())
    .filter((part) => part.length >= 2);
}

function EmbeddingStatusBadge({ status }: { status: TaxonomyEmbeddingStatus }) {
  switch (status) {
    case "READY":
      return <Badge variant="secondary">Embedding ready</Badge>;
    case "STALE":
      return <Badge variant="outline">Embedding stale</Badge>;
    case "PENDING":
      return <Badge variant="outline">Embedding pending</Badge>;
    case "INSUFFICIENT_DESCRIPTION":
      return <Badge variant="destructive">Needs description</Badge>;
    case "INELIGIBLE":
      return <Badge variant="outline">Archived</Badge>;
  }
}

export function ResearchTaxonomyManager() {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "archived">("all");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingArea, setEditingArea] = useState<AdminResearchAreaItem | null>(null);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [aliasesInput, setAliasesInput] = useState("");
  const [formError, setFormError] = useState<string | null>(null);

  const taxonomyQuery = useQuery({
    queryKey: ["admin", "research-areas", search, statusFilter],
    queryFn: () =>
      researchIntelligenceService.listAdminResearchAreas({
        search: search || undefined,
        status: statusFilter
      })
  });

  const saveMutation = useMutation({
    mutationFn: async () => {
      const payload = {
        name: name.trim(),
        description: description.trim(),
        aliases: parseAliasesInput(aliasesInput)
      };
      if (editingArea) {
        return researchIntelligenceService.updateResearchArea(editingArea.id, payload);
      }
      return researchIntelligenceService.createResearchArea(payload);
    },
    onSuccess: () => {
      toast.success(editingArea ? "Research area updated." : "Research area created.");
      setDialogOpen(false);
      setEditingArea(null);
      setFormError(null);
      void queryClient.invalidateQueries({ queryKey: ["admin", "research-areas"] });
    },
    onError: (err) => {
      setFormError(err instanceof ApiError ? err.message : "Unable to save research area.");
    }
  });

  const statusMutation = useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) =>
      researchIntelligenceService.updateResearchAreaStatus(id, isActive),
    onSuccess: (_data, vars) => {
      toast.success(vars.isActive ? "Research area restored." : "Research area archived.");
      void queryClient.invalidateQueries({ queryKey: ["admin", "research-areas"] });
    },
    onError: (err) => {
      toast.error(err instanceof ApiError ? err.message : "Unable to update category status.");
    }
  });

  const syncMutation = useMutation({
    mutationFn: () => researchIntelligenceService.syncTaxonomyEmbeddings(),
    onSuccess: (res) => {
      toast.success(
        `Taxonomy embeddings synced: ${res.persisted} generated, ${res.reused} already current.`
      );
      void queryClient.invalidateQueries({ queryKey: ["admin", "research-areas"] });
    },
    onError: (err) => {
      toast.error(
        err instanceof ApiError
          ? err.message
          : "Unable to sync category embeddings. Ensure the intelligence service is running."
      );
    }
  });

  function openCreateDialog() {
    setEditingArea(null);
    setName("");
    setDescription("");
    setAliasesInput("");
    setFormError(null);
    setDialogOpen(true);
  }

  function openEditDialog(area: AdminResearchAreaItem) {
    setEditingArea(area);
    setName(area.name);
    setDescription(area.description ?? "");
    setAliasesInput(area.aliases.join(", "));
    setFormError(null);
    setDialogOpen(true);
  }

  const data = taxonomyQuery.data;

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="space-y-1">
            <CardTitle className="text-heading-5">Controlled research taxonomy</CardTitle>
            <CardDescription>
              Manage the university research areas used for academic staff interests and semantic
              publication classification. Archiving preserves existing historical classifications.
            </CardDescription>
            {data && (
              <div className="flex flex-wrap items-center gap-2 pt-1 text-caption text-muted-foreground">
                <Badge variant="outline" className="font-mono text-caption">
                  {data.taxonomyVersion}
                </Badge>
                <span className="tabular-nums">
                  {data.readyActiveCount} / {data.activeClassifiableCount} active category
                  embeddings ready
                </span>
              </div>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              isLoading={syncMutation.isPending}
              onClick={() => syncMutation.mutate()}
            >
              <RefreshCw aria-hidden="true" className="size-4" />
              Sync category embeddings
            </Button>
            <Button type="button" size="sm" onClick={openCreateDialog}>
              <Plus aria-hidden="true" className="size-4" />
              Add research area
            </Button>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row">
            <div className="relative flex-1">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
              />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search research areas by name or description..."
                className="pl-9"
                aria-label="Search research areas"
              />
            </div>
            <Select
              value={statusFilter}
              onValueChange={(val) => setStatusFilter(val as "all" | "active" | "archived")}
            >
              <SelectTrigger className="w-full sm:w-44" aria-label="Filter taxonomy status">
                <SelectValue placeholder="Status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All categories</SelectItem>
                <SelectItem value="active">Active only</SelectItem>
                <SelectItem value="archived">Archived only</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {taxonomyQuery.isLoading ? (
            <div className="space-y-2">
              <Skeleton className="h-16 w-full" />
              <Skeleton className="h-16 w-full" />
              <Skeleton className="h-16 w-full" />
            </div>
          ) : taxonomyQuery.isError ? (
            <ErrorState
              title="Unable to load research taxonomy"
              description="We could not retrieve research areas from the backend right now."
              onRetry={() => void taxonomyQuery.refetch()}
            />
          ) : !data || data.items.length === 0 ? (
            <EmptyState
              title="No matching research areas"
              description="Try adjusting your search or add a new controlled research category."
            />
          ) : (
            <ul className="divide-y divide-border rounded-lg border border-border">
              {data.items.map((area) => (
                <li
                  key={area.id}
                  className="flex flex-col gap-3 p-4 sm:flex-row sm:items-start sm:justify-between"
                >
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="wrap-anywhere text-body-sm font-semibold text-foreground">
                        {area.name}
                      </span>
                      <Badge variant={area.isActive ? "default" : "outline"}>
                        {area.isActive ? "Active" : "Archived"}
                      </Badge>
                      <EmbeddingStatusBadge status={area.embeddingStatus} />
                    </div>
                    {area.description && (
                      <p className="wrap-anywhere text-body-sm text-muted-foreground">
                        {area.description}
                      </p>
                    )}
                    {area.aliases.length > 0 && (
                      <p className="text-caption text-muted-foreground">
                        <span className="font-medium text-foreground">Related topics:</span>{" "}
                        {area.aliases.join(", ")}
                      </p>
                    )}
                    <p className="text-caption text-muted-foreground tabular-nums">
                      {area.confirmedPublicationCount} confirmed verified{" "}
                      {area.confirmedPublicationCount === 1 ? "publication" : "publications"} ·{" "}
                      {area.declaredStaffInterestCount} staff declared{" "}
                      {area.declaredStaffInterestCount === 1 ? "interest" : "interests"}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-wrap gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => openEditDialog(area)}
                    >
                      <Edit2 aria-hidden="true" className="size-3.5" />
                      Edit
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={statusMutation.isPending}
                      onClick={() =>
                        statusMutation.mutate({ id: area.id, isActive: !area.isActive })
                      }
                    >
                      {area.isActive ? (
                        <>
                          <Archive aria-hidden="true" className="size-3.5" />
                          Archive
                        </>
                      ) : (
                        <>
                          <RotateCcw aria-hidden="true" className="size-3.5" />
                          Restore
                        </>
                      )}
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <Dialog
        open={dialogOpen}
        onOpenChange={(open) => {
          if (saveMutation.isPending) return;
          setDialogOpen(open);
        }}
      >
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {editingArea ? "Edit research area" : "Add research area"}
            </DialogTitle>
            <DialogDescription>
              Provide a clear academic description and optional related terminology. Updating text
              marks the category embedding for regeneration.
            </DialogDescription>
          </DialogHeader>
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              setFormError(null);
              saveMutation.mutate();
            }}
          >
            <div className="space-y-1.5">
              <Label htmlFor="taxonomy-name">Research area name</Label>
              <Input
                id="taxonomy-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                minLength={2}
                maxLength={120}
                placeholder="e.g., Cybersecurity"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="taxonomy-desc">Academic description</Label>
              <Textarea
                id="taxonomy-desc"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                required
                minLength={15}
                maxLength={1000}
                rows={4}
                placeholder="Describe the scope and academic meaning of this research area..."
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="taxonomy-aliases">Related topics / aliases (comma-separated)</Label>
              <Input
                id="taxonomy-aliases"
                value={aliasesInput}
                onChange={(e) => setAliasesInput(e.target.value)}
                placeholder="e.g., information security, cryptography, network security"
              />
            </div>
            {formError && (
              <p role="alert" className="text-body-sm text-destructive">
                {formError}
              </p>
            )}
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                disabled={saveMutation.isPending}
                onClick={() => setDialogOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" isLoading={saveMutation.isPending}>
                {editingArea ? "Save changes" : "Create research area"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
