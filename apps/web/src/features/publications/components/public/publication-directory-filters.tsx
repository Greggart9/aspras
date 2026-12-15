"use client";

import { useMemo } from "react";
import { RotateCcw } from "lucide-react";
import { SelectField, type SelectOption } from "@/components/forms/select-field";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  PUBLICATION_TYPE_LABELS,
  type PublicationType
} from "@/features/publications/constants";
import type { PublicPublicationFilterOptions } from "@/features/publications/public-types";

export interface PublicationDirectoryFiltersValue {
  type?: PublicationType;
  year?: number;
  fromYear?: number;
  toYear?: number;
  facultyId?: string;
  departmentId?: string;
  researchArea?: string;
}

export interface PublicationDirectoryFiltersProps {
  filters: PublicationDirectoryFiltersValue;
  options: PublicPublicationFilterOptions | undefined;
  isLoadingOptions?: boolean;
  onChange: (next: PublicationDirectoryFiltersValue) => void;
  onClearAll: () => void;
  hasActiveFilters: boolean;
}

export function PublicationDirectoryFilters({
  filters,
  options,
  isLoadingOptions,
  onChange,
  onClearAll,
  hasActiveFilters
}: PublicationDirectoryFiltersProps) {
  const typeOptions = useMemo<SelectOption[]>(() => {
    const base: SelectOption[] = [{ value: "all", label: "All publication types" }];
    for (const entry of options?.types ?? []) {
      base.push({
        value: entry.type,
        label: `${PUBLICATION_TYPE_LABELS[entry.type]} (${entry.verifiedPublicationCount})`
      });
    }
    return base;
  }, [options]);

  const yearOptions = useMemo<SelectOption[]>(() => {
    const base: SelectOption[] = [{ value: "all", label: "All years" }];
    for (const entry of options?.years ?? []) {
      base.push({
        value: String(entry.year),
        label: `${entry.year} (${entry.verifiedPublicationCount})`
      });
    }
    return base;
  }, [options]);

  const facultyOptions = useMemo<SelectOption[]>(() => {
    const base: SelectOption[] = [{ value: "all", label: "All faculties" }];
    for (const faculty of options?.faculties ?? []) {
      base.push({
        value: faculty.id,
        label: `${faculty.name} (${faculty.verifiedPublicationCount})`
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
          ? `(${dept.verifiedPublicationCount})`
          : `(${faculty.code} · ${dept.verifiedPublicationCount})`;
        base.push({
          value: dept.id,
          label: `${dept.name} ${suffix}`
        });
      }
    }
    return base;
  }, [options, filters.facultyId]);

  const researchAreaOptions = useMemo<SelectOption[]>(() => {
    const base: SelectOption[] = [{ value: "all", label: "All research areas" }];
    for (const area of options?.researchAreas ?? []) {
      base.push({
        value: area.id,
        label: `${area.name} (${area.verifiedPublicationCount})`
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
      <div role="status" className="space-y-4" aria-label="Loading publication filters">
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
        label="Publication type"
        value={filters.type ?? "all"}
        onValueChange={(value) =>
          onChange({
            ...filters,
            type: value === "all" ? undefined : (value as PublicationType)
          })
        }
        options={typeOptions}
        placeholder="All publication types"
      />

      <SelectField
        label="Publication year"
        value={filters.year !== undefined ? String(filters.year) : "all"}
        onValueChange={(value) =>
          onChange({
            ...filters,
            year: value === "all" ? undefined : Number(value),
            fromYear: undefined,
            toYear: undefined
          })
        }
        options={yearOptions}
        placeholder="All years"
      />

      <SelectField
        label="Contributing faculty"
        value={filters.facultyId ?? "all"}
        onValueChange={handleFacultyChange}
        options={facultyOptions}
        placeholder="All faculties"
      />

      <SelectField
        label="Contributing department"
        value={filters.departmentId ?? "all"}
        onValueChange={(value) =>
          onChange({ ...filters, departmentId: value === "all" ? undefined : value })
        }
        options={departmentOptions}
        placeholder="All departments"
      />

      {options && options.researchAreas.length > 0 ? (
        <SelectField
          label="Research area"
          value={filters.researchArea ?? "all"}
          onValueChange={(value) =>
            onChange({ ...filters, researchArea: value === "all" ? undefined : value })
          }
          options={researchAreaOptions}
          placeholder="All research areas"
        />
      ) : (
        <p className="text-caption text-muted-foreground">
          Publication research area filters appear once manual or Phase 14 classifications are
          assigned to verified records.
        </p>
      )}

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
