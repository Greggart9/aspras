"use client";

import { useMemo, useState, type FormEvent } from "react";
import { ArrowRight, Search } from "lucide-react";
import Link from "@/components/motion/curtain-link";
import { useRouter } from "next/navigation";
import { SelectField, type SelectOption } from "@/components/forms/select-field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  buildPublicStaffFilterHref,
  PUBLIC_STAFF_SEARCH_MAX_LENGTH,
  type PublicStaffSearchMode
} from "@/config/navigation";
import { routes } from "@/config/routes";
import type { PublicExpertiseArea, PublicFacultyCardData } from "@/features/home/types";
import { StaffSearchMode } from "@/features/staff/components/public/staff-search-mode";

export interface AcademicStaffSearchProps {
  faculties: PublicFacultyCardData[];
  expertiseShortcuts?: PublicExpertiseArea[];
}

export function AcademicStaffSearch({
  faculties,
  expertiseShortcuts = []
}: AcademicStaffSearchProps) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [searchMode, setSearchMode] = useState<PublicStaffSearchMode>("standard");
  const [facultyId, setFacultyId] = useState("all");
  const [departmentId, setDepartmentId] = useState("all");

  const facultyOptions = useMemo<SelectOption[]>(() => {
    const base: SelectOption[] = [{ value: "all", label: "All faculties" }];
    for (const faculty of faculties) {
      base.push({ value: faculty.id, label: faculty.name });
    }
    return base;
  }, [faculties]);

  const departmentOptions = useMemo<SelectOption[]>(() => {
    const base: SelectOption[] = [{ value: "all", label: "All departments" }];
    const scopedFaculties =
      facultyId === "all" ? faculties : faculties.filter((f) => f.id === facultyId);
    for (const faculty of scopedFaculties) {
      for (const department of faculty.departments) {
        base.push({
          value: department.id,
          label:
            facultyId === "all" ? `${department.name} (${faculty.code})` : department.name
        });
      }
    }
    return base;
  }, [faculties, facultyId]);

  function handleFacultyChange(nextFacultyId: string) {
    setFacultyId(nextFacultyId);
    if (nextFacultyId !== "all" && departmentId !== "all") {
      const selectedFaculty = faculties.find((f) => f.id === nextFacultyId);
      const stillValid = selectedFaculty?.departments.some((d) => d.id === departmentId);
      if (!stillValid) {
        setDepartmentId("all");
      }
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const href = buildPublicStaffFilterHref({
      q: query,
      mode: searchMode,
      facultyId: facultyId === "all" ? undefined : facultyId,
      departmentId: departmentId === "all" ? undefined : departmentId
    });
    router.push(href);
  }

  return (
    <div className="space-y-4">
      <form
        role="search"
        aria-label="Search university academic staff"
        onSubmit={handleSubmit}
        className="space-y-4 rounded-lg border border-border bg-surface-raised p-4 shadow-sm sm:p-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
          <StaffSearchMode value={searchMode} onChange={setSearchMode} compact />
          <span className="text-caption text-muted-foreground">
            {searchMode === "intelligent"
              ? "Natural-language discovery across profiles and research."
              : "Exact matching by name, department, or keyword."}
          </span>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[1.5fr_1fr_1fr_auto] lg:items-end">
          <div className="min-w-0 space-y-1.5 sm:col-span-2 lg:col-span-1">
            <Label htmlFor="public-staff-search-input" className="text-caption font-medium">
              Search academic staff
            </Label>
            <div className="relative">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
              />
              <Input
                id="public-staff-search-input"
                type="search"
                value={query}
                maxLength={PUBLIC_STAFF_SEARCH_MAX_LENGTH}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={
                  searchMode === "intelligent"
                    ? "e.g. renewable energy systems or machine learning..."
                    : "Name, department, or specialization..."
                }
                className="pl-9"
              />
            </div>
          </div>

          <SelectField
            label="Faculty"
            value={facultyId}
            onValueChange={handleFacultyChange}
            options={facultyOptions}
            placeholder="All faculties"
          />

          <SelectField
            label="Department"
            value={departmentId}
            onValueChange={setDepartmentId}
            options={departmentOptions}
            placeholder="All departments"
          />

          <Button type="submit" className="w-full sm:col-span-2 lg:col-span-1 lg:w-auto lg:px-5">
            Find staff
          </Button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3 text-caption text-muted-foreground">
          <span>Filter directly into the academic staff directory.</span>
          <Link
            href={routes.publicPublications}
            className="inline-flex items-center gap-1 whitespace-nowrap font-medium text-foreground transition-colors duration-fast hover:text-accent-editorial-ink"
          >
            Browse verified publications
            <ArrowRight aria-hidden="true" className="size-3.5" />
          </Link>
        </div>
      </form>

      {expertiseShortcuts.length > 0 && (
        <div
          className="flex flex-wrap items-center gap-2 text-caption text-muted-foreground"
          aria-label="Quick expertise shortcuts"
        >
          <span className="font-medium text-foreground">Expertise:</span>
          {expertiseShortcuts.slice(0, 3).map((area) => (
            <Link
              key={area.name}
              href={buildPublicStaffFilterHref({ specialization: area.name })}
              className="max-w-full truncate whitespace-nowrap rounded-full border border-border bg-surface-raised px-3 py-1 text-caption text-foreground transition-interactive duration-fast hover:border-border-strong hover:bg-hover-background"
            >
              {area.name}
            </Link>
          ))}
          <Link
            href={routes.staffDirectory}
            className="inline-flex items-center gap-1 whitespace-nowrap px-1.5 py-1 text-caption font-medium text-muted-foreground transition-colors duration-fast hover:text-foreground"
          >
            View all
            <ArrowRight aria-hidden="true" className="size-3" />
          </Link>
        </div>
      )}
    </div>
  );
}
