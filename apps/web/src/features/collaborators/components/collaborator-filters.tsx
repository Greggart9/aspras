"use client";

import { useMemo } from "react";
import { RotateCcw } from "lucide-react";
import { SelectField, type SelectOption } from "@/components/forms/select-field";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import type { CollaboratorFilterOptions } from "@/features/collaborators/types";

export interface CollaboratorFiltersValue {
  facultyId?: string;
  departmentId?: string;
  rank?: string;
  specialization?: string;
  researchArea?: string;
  publicationResearchAreaId?: string;
}

export interface CollaboratorFiltersProps {
  filters: CollaboratorFiltersValue;
  options: CollaboratorFilterOptions | undefined;
  isLoadingOptions?: boolean;
  onChange: (next: CollaboratorFiltersValue) => void;
  onClearAll: () => void;
  hasActiveFilters: boolean;
}

export function CollaboratorFilters({
  filters,
  options,
  isLoadingOptions,
  onChange,
  onClearAll,
  hasActiveFilters
}: CollaboratorFiltersProps) {
  const facultyOptions = useMemo<SelectOption[]>(() => {
    const base: SelectOption[] = [{ value: "all", label: "All faculties" }];
    for (const faculty of options?.faculties ?? []) {
      base.push({
        value: faculty.id,
        label: `${faculty.name} (${faculty.discoverableStaffCount})`
      });
    }
    return base;
  }, [options]);

  const departmentOptions = useMemo<SelectOption[]>(() => {
    const base: SelectOption[] = [{ value: "all", label: "All departments" }];
    const scopedFaculties = filters.facultyId
      ? (options?.faculties ?? []).filter((f) => f.id === filters.facultyId)
      : (options?.faculties ?? []);

    for (const faculty of scopedFaculties) {
      for (const dept of faculty.departments) {
        const suffix = filters.facultyId
          ? `(${dept.discoverableStaffCount})`
          : `(${faculty.code} · ${dept.discoverableStaffCount})`;
        base.push({
          value: dept.id,
          label: `${dept.name} ${suffix}`
        });
      }
    }
    return base;
  }, [options, filters.facultyId]);

  const rankOptions = useMemo<SelectOption[]>(() => {
    const base: SelectOption[] = [{ value: "all", label: "All academic ranks" }];
    for (const entry of options?.ranks ?? []) {
      base.push({
        value: entry.rank,
        label: `${entry.rank} (${entry.discoverableStaffCount})`
      });
    }
    return base;
  }, [options]);

  const specializationOptions = useMemo<SelectOption[]>(() => {
    const base: SelectOption[] = [{ value: "all", label: "All specializations" }];
    const seen = new Set<string>();
    for (const entry of options?.specializations ?? []) {
      seen.add(entry.name.toLowerCase());
      base.push({
        value: entry.name,
        label: `${entry.name} (${entry.discoverableStaffCount})`
      });
    }
    if (filters.specialization && !seen.has(filters.specialization.toLowerCase())) {
      base.push({ value: filters.specialization, label: filters.specialization });
    }
    return base;
  }, [options, filters.specialization]);

  const researchAreaOptions = useMemo<SelectOption[]>(() => {
    const base: SelectOption[] = [{ value: "all", label: "All declared research interests" }];
    for (const area of options?.researchAreas ?? []) {
      base.push({
        value: area.id,
        label: `${area.name} (${area.discoverableStaffCount})`
      });
    }
    return base;
  }, [options]);

  const publicationAreaOptions = useMemo<SelectOption[]>(() => {
    const base: SelectOption[] = [{ value: "all", label: "All confirmed publication areas" }];
    for (const area of options?.researchAreas ?? []) {
      base.push({
        value: area.id,
        label: area.name
      });
    }
    return base;
  }, [options]);

  function handleFacultyChange(nextValue: string) {
    const nextFacultyId = nextValue === "all" ? undefined : nextValue;
    let nextDepartmentId = filters.departmentId;
    if (nextFacultyId && nextDepartmentId) {
      const selectedFaculty = options?.faculties.find((f) => f.id === nextFacultyId);
      const stillValid = selectedFaculty?.departments.some((d) => d.id === nextDepartmentId);
      if (!stillValid) {
        nextDepartmentId = undefined;
      }
    }
    onChange({
      ...filters,
      facultyId: nextFacultyId,
      departmentId: nextDepartmentId
    });
  }

  if (isLoadingOptions && !options) {
    return (
      <div role="status" className="space-y-4" aria-label="Loading collaborator filters">
        <Skeleton className="h-14 w-full rounded-md" />
        <Skeleton className="h-14 w-full rounded-md" />
        <Skeleton className="h-14 w-full rounded-md" />
        <Skeleton className="h-14 w-full rounded-md" />
        <Skeleton className="h-14 w-full rounded-md" />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <SelectField
        label="Faculty"
        value={filters.facultyId ?? "all"}
        onValueChange={handleFacultyChange}
        options={facultyOptions}
        placeholder="All faculties"
      />

      <SelectField
        label="Department"
        value={filters.departmentId ?? "all"}
        onValueChange={(value) =>
          onChange({ ...filters, departmentId: value === "all" ? undefined : value })
        }
        options={departmentOptions}
        placeholder="All departments"
      />

      <SelectField
        label="Academic rank"
        value={filters.rank ?? "all"}
        onValueChange={(value) =>
          onChange({ ...filters, rank: value === "all" ? undefined : value })
        }
        options={rankOptions}
        placeholder="All academic ranks"
      />

      <SelectField
        label="Area of specialization"
        value={filters.specialization ?? "all"}
        onValueChange={(value) =>
          onChange({ ...filters, specialization: value === "all" ? undefined : value })
        }
        options={specializationOptions}
        placeholder="All specializations"
      />

      <SelectField
        label="Declared research interest"
        value={filters.researchArea ?? "all"}
        onValueChange={(value) =>
          onChange({ ...filters, researchArea: value === "all" ? undefined : value })
        }
        options={researchAreaOptions}
        placeholder="All declared research interests"
      />

      <SelectField
        label="Confirmed publication research area"
        value={filters.publicationResearchAreaId ?? "all"}
        onValueChange={(value) =>
          onChange({
            ...filters,
            publicationResearchAreaId: value === "all" ? undefined : value
          })
        }
        options={publicationAreaOptions}
        placeholder="All confirmed publication areas"
      />

      {hasActiveFilters && (
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="w-full"
          onClick={onClearAll}
        >
          <RotateCcw aria-hidden="true" className="size-3.5" />
          Clear all filters
        </Button>
      )}
    </div>
  );
}
