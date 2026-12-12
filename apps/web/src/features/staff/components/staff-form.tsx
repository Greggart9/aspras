"use client";

import { useState } from "react";
import Link from "next/link";
import { zodResolver } from "@hookform/resolvers/zod";
import { AlertCircle, Info } from "lucide-react";
import { Controller, useForm } from "react-hook-form";
import { FormActions } from "@/components/forms/form-actions";
import { SelectField, type SelectOption } from "@/components/forms/select-field";
import { TextField } from "@/components/forms/text-field";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { routes } from "@/config/routes";
import { useDepartments } from "@/features/departments/hooks/use-departments";
import { useFacultyOptions } from "@/features/departments/hooks/use-faculties";
import { ACADEMIC_RANKS, ACADEMIC_TITLES } from "@/features/staff/constants";
import {
  staffFormSchema,
  type StaffFormInput,
  type StaffFormOutput
} from "@/features/staff/schemas";
import type { StaffDetail, StaffListItem } from "@/features/staff/types";
import { ApiError } from "@/services/api-client";

const NONE_TITLE_VALUE = "__none__";
const ALL_FACULTIES_VALUE = "__all__";

interface StaffFormProps {
  mode: "create" | "edit";
  initialData?: StaffListItem | StaffDetail | null;
  submitLabel: string;
  onCancel: () => void;
  onSubmitValues: (values: StaffFormOutput) => Promise<void>;
}

export function StaffForm({
  mode,
  initialData,
  submitLabel,
  onCancel,
  onSubmitValues
}: StaffFormProps) {
  const [formError, setFormError] = useState<string | null>(null);
  const { data: activeFacultiesData, isLoading: loadingFaculties } = useFacultyOptions("active");
  const { data: activeDepartmentsData, isLoading: loadingDepartments } = useDepartments({
    page: 1,
    limit: 100,
    status: "active",
    sortBy: "name",
    sortOrder: "asc"
  });

  const activeFaculties = activeFacultiesData?.data ?? [];
  const allActiveDepartments = (activeDepartmentsData?.data ?? []).filter(
    (dept) => dept.faculty.status === "active"
  );

  const canEditEmail = mode === "create" || Boolean(initialData?.eligibility.canEditEmail);
  const isEditing = mode === "edit";

  const {
    register,
    control,
    watch,
    setValue,
    setError,
    handleSubmit,
    formState: { errors, isSubmitting }
  } = useForm<StaffFormInput, unknown, StaffFormOutput>({
    resolver: zodResolver(staffFormSchema),
    defaultValues: {
      academicTitle: (initialData?.academicTitle as (typeof ACADEMIC_TITLES)[number] | null) ?? "",
      firstName: initialData?.firstName ?? "",
      middleName: initialData?.middleName ?? "",
      lastName: initialData?.lastName ?? "",
      email: initialData?.email ?? "",
      staffCode: initialData?.staffCode ?? "",
      facultyFilterId:
        initialData?.faculty.status === "active" ? initialData.faculty.id : "",
      departmentId: initialData?.department.id ?? "",
      academicRank:
        (initialData?.academicRank as (typeof ACADEMIC_RANKS)[number] | undefined) ??
        "Lecturer I",
      sendInvitation: true
    }
  });

  const selectedFacultyId = watch("facultyFilterId") || "";
  const filteredDepartments = selectedFacultyId
    ? allActiveDepartments.filter((d) => d.facultyId === selectedFacultyId)
    : allActiveDepartments;

  const titleOptions: SelectOption[] = [
    { value: NONE_TITLE_VALUE, label: "No title" },
    ...ACADEMIC_TITLES.map((title) => ({ value: title, label: title }))
  ];

  const rankOptions: SelectOption[] = ACADEMIC_RANKS.map((rank) => ({
    value: rank,
    label: rank
  }));

  const facultyOptions: SelectOption[] = [
    { value: ALL_FACULTIES_VALUE, label: "All active faculties" },
    ...activeFaculties.map((f) => ({ value: f.id, label: `${f.name} (${f.code})` }))
  ];

  const departmentOptions: SelectOption[] = filteredDepartments.map((d) => ({
    value: d.id,
    label: selectedFacultyId ? `${d.name} (${d.code})` : `${d.name} (${d.code}) — ${d.faculty.code}`
  }));

  if (
    isEditing &&
    initialData &&
    !departmentOptions.some((opt) => opt.value === initialData.department.id)
  ) {
    departmentOptions.unshift({
      value: initialData.department.id,
      label: `${initialData.department.name} (${initialData.department.code}) — Archived`,
      disabled: true
    });
  }

  const loadingOrg = loadingFaculties || loadingDepartments;
  const noEligibleDepartments =
    mode === "create" && !loadingOrg && (activeFaculties.length === 0 || allActiveDepartments.length === 0);

  async function onSubmit(values: StaffFormOutput) {
    setFormError(null);
    try {
      await onSubmitValues(values);
    } catch (error) {
      if (error instanceof ApiError) {
        if (error.code === "EMAIL_EXISTS" || error.code === "STAFF_EMAIL_CHANGE_RESTRICTED") {
          setError("email", { message: error.message });
          return;
        }
        if (error.code === "STAFF_ID_EXISTS") {
          setError("staffCode", { message: error.message });
          return;
        }
        if (error.code === "DEPARTMENT_NOT_ELIGIBLE" || error.code === "DEPARTMENT_NOT_FOUND") {
          setError("departmentId", { message: error.message });
          return;
        }
        setFormError(error.message);
      } else {
        setFormError("Unable to save academic staff record. Please try again.");
      }
    }
  }

  if (mode === "create" && loadingOrg) {
    return (
      <div className="space-y-4" aria-busy="true">
        <Skeleton className="h-48 w-full" />
        <Skeleton className="h-48 w-full" />
      </div>
    );
  }

  if (noEligibleDepartments) {
    return (
      <Card>
        <CardContent className="space-y-4 pt-6">
          <Alert variant="info">
            <Info aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
            <div>
              <AlertTitle>Active faculty and department required</AlertTitle>
              <AlertDescription>
                Create an active faculty and department before adding academic staff.
              </AlertDescription>
            </div>
          </Alert>
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="outline" onClick={onCancel}>
              Cancel
            </Button>
            <Button asChild>
              <Link href={routes.admin.departments}>Manage faculties &amp; departments</Link>
            </Button>
          </div>
        </CardContent>
      </Card>
    );
  }

  const personalFields = (
    <div className="grid gap-form-gap sm:grid-cols-2">
      <Controller
        control={control}
        name="academicTitle"
        render={({ field }) => (
          <SelectField
            label="Title"
            placeholder="Select title (optional)"
            options={titleOptions}
            value={field.value || NONE_TITLE_VALUE}
            onValueChange={(value) => field.onChange(value === NONE_TITLE_VALUE ? "" : value)}
            disabled={isSubmitting}
            error={errors.academicTitle?.message}
          />
        )}
      />
      <TextField
        {...register("firstName")}
        label="First name"
        placeholder="Ada"
        required
        disabled={isSubmitting}
        error={errors.firstName?.message}
      />
      <TextField
        {...register("middleName")}
        label="Middle name"
        placeholder="Optional"
        disabled={isSubmitting}
        error={errors.middleName?.message}
      />
      <TextField
        {...register("lastName")}
        label="Last name"
        placeholder="Adeyemi"
        required
        disabled={isSubmitting}
        error={errors.lastName?.message}
      />
      <div className="sm:col-span-2">
        <TextField
          {...register("email")}
          label="Institutional email"
          type="email"
          placeholder="ada@university.edu"
          required
          readOnly={!canEditEmail}
          disabled={isSubmitting || !canEditEmail}
          description={
            canEditEmail
              ? isEditing
                ? "Correcting an invited account's email invalidates previous activation links."
                : "This email will be used for sign-in and account activation."
              : "Institutional email is read-only after an account has been activated."
          }
          error={errors.email?.message}
        />
      </div>
    </div>
  );

  const academicFields = (
    <div className="grid gap-form-gap sm:grid-cols-2">
      <TextField
        {...register("staffCode")}
        label="Institutional staff ID"
        placeholder="UNI-CSC-001"
        description="Enter the staff member's official university identification number."
        required
        disabled={isSubmitting}
        error={errors.staffCode?.message}
      />
      <Controller
        control={control}
        name="academicRank"
        render={({ field }) => (
          <SelectField
            label="Academic rank"
            placeholder="Select academic rank"
            options={rankOptions}
            value={field.value}
            onValueChange={field.onChange}
            required
            disabled={isSubmitting}
            error={errors.academicRank?.message}
          />
        )}
      />
      <Controller
        control={control}
        name="facultyFilterId"
        render={({ field }) => (
          <SelectField
            label="Faculty"
            description="Filters available active departments."
            placeholder="All active faculties"
            options={facultyOptions}
            value={field.value || ALL_FACULTIES_VALUE}
            onValueChange={(value) => {
              const nextFacultyId = value === ALL_FACULTIES_VALUE ? "" : value;
              field.onChange(nextFacultyId);
              const currentDeptId = watch("departmentId");
              if (
                nextFacultyId &&
                currentDeptId &&
                !allActiveDepartments.some(
                  (d) => d.id === currentDeptId && d.facultyId === nextFacultyId
                )
              ) {
                setValue("departmentId", "", { shouldValidate: true });
              }
            }}
            disabled={isSubmitting || loadingOrg}
          />
        )}
      />
      <Controller
        control={control}
        name="departmentId"
        render={({ field }) => (
          <SelectField
            label="Department"
            placeholder="Select active department"
            emptyMessage="No active departments in this faculty."
            options={departmentOptions}
            value={field.value}
            onValueChange={field.onChange}
            required
            disabled={isSubmitting || loadingOrg}
            error={errors.departmentId?.message}
          />
        )}
      />
    </div>
  );

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-6">
      {formError && (
        <Alert variant="destructive" role="alert">
          <AlertCircle aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          <div>
            <AlertTitle>Could not save academic staff</AlertTitle>
            <AlertDescription>{formError}</AlertDescription>
          </div>
        </Alert>
      )}

      {mode === "create" ? (
        <>
          <Card>
            <CardHeader>
              <CardTitle>Personal information</CardTitle>
              <CardDescription>
                Official identity details managed by university administration.
              </CardDescription>
            </CardHeader>
            <CardContent>{personalFields}</CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Academic information</CardTitle>
              <CardDescription>
                Official institutional staff identifier, active department assignment, and academic rank.
              </CardDescription>
            </CardHeader>
            <CardContent>{academicFields}</CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Account invitation</CardTitle>
              <CardDescription>
                Accounts are provisioned with the STAFF role and INVITED status until the staff
                member sets their password.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Controller
                control={control}
                name="sendInvitation"
                render={({ field }) => (
                  <div className="flex items-start justify-between gap-4">
                    <div className="space-y-1">
                      <Label htmlFor="send-activation-switch">Send account activation email</Label>
                      <p className="text-body-sm text-muted-foreground">
                        The staff member will receive an invitation to create a password and
                        activate their ASPRAS account. If disabled, the account remains pending
                        activation until you send an invitation later.
                      </p>
                    </div>
                    <Switch
                      id="send-activation-switch"
                      checked={field.value}
                      onCheckedChange={field.onChange}
                      disabled={isSubmitting}
                    />
                  </div>
                )}
              />
            </CardContent>
          </Card>
        </>
      ) : (
        <div className="space-y-5">
          {personalFields}
          {academicFields}
        </div>
      )}

      <FormActions submitLabel={submitLabel} onCancel={onCancel} isLoading={isSubmitting} />
    </form>
  );
}
