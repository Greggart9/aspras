"use client";

import { useEffect, useState } from "react";
import { FilterBar } from "@/components/shared/filter-bar";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from "@/components/ui/select";
import type {
  AdminAnalyticsFilterOptions,
  AdminAnalyticsFilterState,
  AnalyticsAccountStatusFilter
} from "@/features/analytics/types";
import {
  countActiveAdminFilters,
  getAnalyticsMaxYear,
  validateYearRangeInputs
} from "@/features/analytics/utils";
import { PUBLICATION_TYPE_LABELS, type PublicationType } from "@/features/publications/constants";

const ALL_VALUE = "__all__";

export interface AnalyticsFilterBarProps {
  state: AdminAnalyticsFilterState;
  options?: AdminAnalyticsFilterOptions;
  onApply: (next: AdminAnalyticsFilterState) => void;
  onClear: () => void;
}

export function AnalyticsFilterBar({
  state,
  options,
  onApply,
  onClear
}: AnalyticsFilterBarProps) {
  const [startYearInput, setStartYearInput] = useState(
    state.startYear !== undefined ? String(state.startYear) : ""
  );
  const [endYearInput, setEndYearInput] = useState(
    state.endYear !== undefined ? String(state.endYear) : ""
  );
  const [yearError, setYearError] = useState<string | null>(null);

  useEffect(() => {
    setStartYearInput(state.startYear !== undefined ? String(state.startYear) : "");
    setEndYearInput(state.endYear !== undefined ? String(state.endYear) : "");
  }, [state.startYear, state.endYear]);

  const filteredDepartments = (options?.departments ?? []).filter(
    (dept) => !state.facultyId || dept.facultyId === state.facultyId
  );

  const isStaffTab = state.tab === "staff";
  const isIntelligenceTab = state.tab === "intelligence";
  const activeCount = countActiveAdminFilters(state);

  function handleApplyYears(e: React.FormEvent) {
    e.preventDefault();
    const checked = validateYearRangeInputs(startYearInput, endYearInput);
    if (!checked.ok) {
      setYearError(checked.message);
      return;
    }
    setYearError(null);
    onApply({
      ...state,
      startYear: checked.startYear,
      endYear: checked.endYear
    });
  }

  return (
    <Card>
      <CardContent className="space-y-3 pt-card-padding">
        <FilterBar
          activeCount={activeCount}
          onClear={() => {
            setYearError(null);
            onClear();
          }}
        >
          {/* Faculty Selector */}
          <div className="min-w-48 space-y-1.5">
            <Label htmlFor="admin-analytics-faculty">Faculty</Label>
            <Select
              value={state.facultyId ?? ALL_VALUE}
              onValueChange={(value) => {
                const nextFaculty = value === ALL_VALUE ? undefined : value;
                const deptStillValid =
                  !state.departmentId ||
                  (options?.departments ?? []).some(
                    (d) => d.id === state.departmentId && (!nextFaculty || d.facultyId === nextFaculty)
                  );
                onApply({
                  ...state,
                  facultyId: nextFaculty,
                  departmentId: deptStillValid ? state.departmentId : undefined
                });
              }}
              disabled={isIntelligenceTab}
            >
              <SelectTrigger id="admin-analytics-faculty">
                <SelectValue placeholder="All faculties" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL_VALUE}>All faculties</SelectItem>
                {(options?.faculties ?? []).map((fac) => (
                  <SelectItem key={fac.id} value={fac.id}>
                    {fac.name}
                    {!fac.isActive ? " (Archived)" : ""}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Dependent Department Selector */}
          <div className="min-w-48 space-y-1.5">
            <Label htmlFor="admin-analytics-department">Department</Label>
            <Select
              value={state.departmentId ?? ALL_VALUE}
              onValueChange={(value) =>
                onApply({
                  ...state,
                  departmentId: value === ALL_VALUE ? undefined : value
                })
              }
              disabled={isIntelligenceTab || filteredDepartments.length === 0}
            >
              <SelectTrigger id="admin-analytics-department">
                <SelectValue placeholder="All departments" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL_VALUE}>All departments</SelectItem>
                {filteredDepartments.map((dept) => (
                  <SelectItem key={dept.id} value={dept.id}>
                    {dept.name}
                    {!dept.isActive ? " (Archived)" : ""}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Academic Rank */}
          <div className="min-w-44 space-y-1.5">
            <Label htmlFor="admin-analytics-rank">Academic rank</Label>
            <Select
              value={state.rank ?? ALL_VALUE}
              onValueChange={(value) =>
                onApply({
                  ...state,
                  rank: value === ALL_VALUE ? undefined : value
                })
              }
              disabled={isIntelligenceTab}
            >
              <SelectTrigger id="admin-analytics-rank">
                <SelectValue placeholder="All ranks" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL_VALUE}>All ranks</SelectItem>
                {(options?.ranks ?? []).map((rank) => (
                  <SelectItem key={rank} value={rank}>
                    {rank}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Account Status (Staff Tab) */}
          {isStaffTab && (
            <div className="min-w-40 space-y-1.5">
              <Label htmlFor="admin-analytics-status">Account status</Label>
              <Select
                value={state.accountStatus}
                onValueChange={(value) =>
                  onApply({
                    ...state,
                    accountStatus: value as AnalyticsAccountStatusFilter
                  })
                }
              >
                <SelectTrigger id="admin-analytics-status">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All statuses</SelectItem>
                  <SelectItem value="ACTIVE">Active</SelectItem>
                  <SelectItem value="INVITED">Invited</SelectItem>
                  <SelectItem value="INACTIVE">Inactive</SelectItem>
                </SelectContent>
              </Select>
            </div>
          )}

          {/* Research Filters (Research / Areas / Collaboration Tabs) */}
          {!isStaffTab && !isIntelligenceTab && (
            <>
              <div className="min-w-44 space-y-1.5">
                <Label htmlFor="admin-analytics-pub-type">Publication type</Label>
                <Select
                  value={state.publicationType ?? ALL_VALUE}
                  onValueChange={(value) =>
                    onApply({
                      ...state,
                      publicationType:
                        value === ALL_VALUE ? undefined : (value as PublicationType)
                    })
                  }
                >
                  <SelectTrigger id="admin-analytics-pub-type">
                    <SelectValue placeholder="All types" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={ALL_VALUE}>All types</SelectItem>
                    {(options?.publicationTypes ?? []).map((t) => (
                      <SelectItem key={t} value={t}>
                        {PUBLICATION_TYPE_LABELS[t] ?? t}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {state.tab !== "research-areas" && (
                <div className="min-w-48 space-y-1.5">
                  <Label htmlFor="admin-analytics-area">Confirmed research area</Label>
                  <Select
                    value={state.researchAreaId ?? ALL_VALUE}
                    onValueChange={(value) =>
                      onApply({
                        ...state,
                        researchAreaId: value === ALL_VALUE ? undefined : value
                      })
                    }
                  >
                    <SelectTrigger id="admin-analytics-area">
                      <SelectValue placeholder="All confirmed areas" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={ALL_VALUE}>All confirmed areas</SelectItem>
                      {(options?.researchAreas ?? []).map((area) => (
                        <SelectItem key={area.id} value={area.id}>
                          {area.name}
                          {!area.isActive ? " (Archived)" : ""}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}

              <form onSubmit={handleApplyYears} className="flex flex-wrap items-end gap-2">
                <div className="w-28 space-y-1.5">
                  <Label htmlFor="admin-analytics-start-year">From year</Label>
                  <Input
                    id="admin-analytics-start-year"
                    type="number"
                    inputMode="numeric"
                    min={1900}
                    max={getAnalyticsMaxYear()}
                    placeholder="Start"
                    value={startYearInput}
                    onChange={(e) => setStartYearInput(e.target.value)}
                  />
                </div>
                <div className="w-28 space-y-1.5">
                  <Label htmlFor="admin-analytics-end-year">To year</Label>
                  <Input
                    id="admin-analytics-end-year"
                    type="number"
                    inputMode="numeric"
                    min={1900}
                    max={getAnalyticsMaxYear()}
                    placeholder="End"
                    value={endYearInput}
                    onChange={(e) => setEndYearInput(e.target.value)}
                  />
                </div>
                <Button type="submit" size="sm" variant="outline">
                  Apply years
                </Button>
              </form>
            </>
          )}
        </FilterBar>

        {yearError && (
          <p role="alert" className="text-body-sm text-destructive">
            {yearError}
          </p>
        )}

        <p className="text-caption text-muted-foreground">
          {isStaffTab
            ? "Academic staff counts reflect current provisioned personnel matching the active organizational, rank, and status filters (publication-year ranges are not applied to current staff headcounts)."
            : isIntelligenceTab
              ? "Intelligence coverage diagnostics inspect stored PostgreSQL representations, background processing jobs, and classification review queues independently of Python runtime availability."
              : "Combined faculty, department, and rank filters require the same internal author to satisfy all active constraints. Research participation is attributed using current recorded staff affiliations."}
        </p>
      </CardContent>
    </Card>
  );
}
