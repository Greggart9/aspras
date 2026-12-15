"use client";

import { useEffect, useState } from "react";
import { Download } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from "@/components/ui/select";
import { useAnalyticsCsvDownload } from "@/features/analytics/hooks/use-analytics";
import type {
  AdminAnalyticsExportType,
  AdminAnalyticsFilterState,
  AdminAnalyticsTab
} from "@/features/analytics/types";
import { buildAdminAnalyticsExportPath } from "@/features/analytics/utils";

const ADMIN_EXPORT_OPTIONS: ReadonlyArray<{
  value: AdminAnalyticsExportType;
  label: string;
}> = [
  { value: "academic_staff_summary", label: "Academic staff summary (CSV)" },
  { value: "verified_publications_summary", label: "Verified publications summary (CSV)" },
  { value: "research_area_distribution", label: "Research area distribution (CSV)" },
  { value: "faculty_participation", label: "Faculty research participation (CSV)" },
  { value: "department_participation", label: "Department research participation (CSV)" },
  { value: "coauthorship_summary", label: "Recorded co-authorship summary (CSV)" }
];

const DEFAULT_REPORT_BY_TAB: Record<AdminAnalyticsTab, AdminAnalyticsExportType> = {
  staff: "academic_staff_summary",
  research: "verified_publications_summary",
  "research-areas": "research_area_distribution",
  collaboration: "coauthorship_summary",
  intelligence: "verified_publications_summary"
};

export interface AnalyticsExportMenuProps {
  state: AdminAnalyticsFilterState;
}

export function AnalyticsExportMenu({ state }: AnalyticsExportMenuProps) {
  const [reportType, setReportType] = useState<AdminAnalyticsExportType>(
    DEFAULT_REPORT_BY_TAB[state.tab]
  );
  const exportMutation = useAnalyticsCsvDownload();

  useEffect(() => {
    setReportType(DEFAULT_REPORT_BY_TAB[state.tab]);
  }, [state.tab]);

  async function handleExport() {
    const apiPath = buildAdminAnalyticsExportPath(reportType, state);
    try {
      const outcome = await exportMutation.mutateAsync({
        apiRelativePath: apiPath,
        fallbackFilename: `aspras-institutional-${reportType}.csv`
      });
      toast.success(
        outcome.truncated
          ? `Downloaded ${outcome.filename} (${outcome.rowCount} rows, capped at export limit).`
          : `Downloaded ${outcome.filename} (${outcome.rowCount} rows).`
      );
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to export institutional CSV.");
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Select
        value={reportType}
        onValueChange={(value) => setReportType(value as AdminAnalyticsExportType)}
      >
        <SelectTrigger aria-label="Select institutional CSV report" className="w-64">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {ADMIN_EXPORT_OPTIONS.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Button
        type="button"
        size="sm"
        onClick={() => void handleExport()}
        isLoading={exportMutation.isPending}
      >
        <Download aria-hidden="true" className="size-4" />
        Export CSV
      </Button>
    </div>
  );
}
