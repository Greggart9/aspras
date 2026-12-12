"use client";

import { useEffect, useState, type KeyboardEvent } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { BookOpen, Pencil, Plus, Trash2, X } from "lucide-react";
import { Controller, useForm } from "react-hook-form";
import { toast } from "sonner";
import { FormActions } from "@/components/forms/form-actions";
import { FormError } from "@/components/forms/form-error";
import { SelectField } from "@/components/forms/select-field";
import { TextField } from "@/components/forms/text-field";
import { TextareaField } from "@/components/forms/textarea-field";
import { ConfirmationDialog } from "@/components/shared/confirmation-dialog";
import { EmptyState } from "@/components/shared/empty-state";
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
import { Separator } from "@/components/ui/separator";
import {
  useCreateCourse,
  useDeleteCourse,
  useUpdateCourse,
  useUpdateProfile
} from "@/features/profile/hooks/use-profile";
import {
  COURSE_LEVEL_OPTIONS,
  courseFormSchema,
  MAX_TEACHING_INTERESTS,
  PROFILE_TAG_MAX_LENGTH,
  type CourseFormValues
} from "@/features/profile/schemas";
import type { CourseTaughtItem } from "@/features/profile/types";
import { ApiError } from "@/services/api-client";

export interface TeachingSectionProps {
  teachingInterests: string[];
  coursesTaught: CourseTaughtItem[];
  forceEditSignal?: number;
}

export function TeachingSection({
  teachingInterests,
  coursesTaught,
  forceEditSignal = 0
}: TeachingSectionProps) {
  const [editingInterests, setEditingInterests] = useState(false);
  const [draftInterests, setDraftInterests] = useState<string[]>(teachingInterests);
  const [interestInput, setInterestInput] = useState("");
  const [interestInputError, setInterestInputError] = useState<string | null>(null);
  const [interestServerError, setInterestServerError] = useState<string | null>(null);

  const [courseDialogOpen, setCourseDialogOpen] = useState(false);
  const [editingCourse, setEditingCourse] = useState<CourseTaughtItem | null>(null);
  const [deletingCourse, setDeletingCourse] = useState<CourseTaughtItem | null>(null);
  const [courseServerError, setCourseServerError] = useState<string | null>(null);

  const updateProfile = useUpdateProfile();
  const createCourse = useCreateCourse();
  const updateCourse = useUpdateCourse();
  const deleteCourse = useDeleteCourse();
  const isCoursePending = createCourse.isPending || updateCourse.isPending;

  const courseForm = useForm<CourseFormValues>({
    resolver: zodResolver(courseFormSchema),
    defaultValues: {
      title: "",
      code: "",
      level: "",
      description: ""
    }
  });

  useEffect(() => {
    if (forceEditSignal > 0) {
      setDraftInterests(teachingInterests);
      setInterestInput("");
      setInterestInputError(null);
      setInterestServerError(null);
      setEditingInterests(true);
    }
  }, [forceEditSignal, teachingInterests]);

  useEffect(() => {
    if (courseDialogOpen) {
      setCourseServerError(null);
      courseForm.reset({
        title: editingCourse?.title ?? "",
        code: editingCourse?.code ?? "",
        level: editingCourse?.level ?? "",
        description: editingCourse?.description ?? ""
      });
    }
  }, [courseDialogOpen, editingCourse, courseForm]);

  function openInterestEditor() {
    setDraftInterests(teachingInterests);
    setInterestInput("");
    setInterestInputError(null);
    setInterestServerError(null);
    setEditingInterests(true);
  }

  function addInterest() {
    const cleaned = interestInput.trim().replace(/\s+/g, " ");
    if (!cleaned) return;
    if (cleaned.length > PROFILE_TAG_MAX_LENGTH) {
      setInterestInputError(
        `Each teaching interest must be at most ${PROFILE_TAG_MAX_LENGTH} characters.`
      );
      return;
    }
    if (draftInterests.length >= MAX_TEACHING_INTERESTS) {
      setInterestInputError(`You can list up to ${MAX_TEACHING_INTERESTS} teaching interests.`);
      return;
    }
    if (draftInterests.some((item) => item.toLowerCase() === cleaned.toLowerCase())) {
      setInterestInputError("This teaching interest is already listed.");
      return;
    }
    setDraftInterests((prev) => [...prev, cleaned]);
    setInterestInput("");
    setInterestInputError(null);
  }

  function handleInterestKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Enter") {
      event.preventDefault();
      addInterest();
    }
  }

  async function saveInterests() {
    setInterestServerError(null);
    const pending = interestInput.trim().replace(/\s+/g, " ");
    const nextList = [...draftInterests];
    if (pending) {
      if (pending.length > PROFILE_TAG_MAX_LENGTH) {
        setInterestInputError(
          `Each teaching interest must be at most ${PROFILE_TAG_MAX_LENGTH} characters.`
        );
        return;
      }
      if (!nextList.some((item) => item.toLowerCase() === pending.toLowerCase())) {
        if (nextList.length >= MAX_TEACHING_INTERESTS) {
          setInterestInputError(`You can list up to ${MAX_TEACHING_INTERESTS} teaching interests.`);
          return;
        }
        nextList.push(pending);
      }
    }

    try {
      await updateProfile.mutateAsync({ teachingInterests: nextList });
      toast.success("Teaching interests saved.");
      setInterestInput("");
      setEditingInterests(false);
    } catch (error) {
      setInterestServerError(
        error instanceof ApiError
          ? error.message
          : "Unable to save teaching interests. Please try again."
      );
    }
  }

  async function onCourseSubmit(values: CourseFormValues) {
    setCourseServerError(null);
    const payload = {
      title: values.title.trim(),
      code: values.code.trim() ? values.code.trim() : null,
      level: values.level.trim() ? values.level.trim() : null,
      description: values.description.trim() ? values.description.trim() : null
    };

    try {
      if (editingCourse) {
        await updateCourse.mutateAsync({ id: editingCourse.id, data: payload });
        toast.success("Course updated.");
      } else {
        await createCourse.mutateAsync(payload);
        toast.success("Course added to your profile.");
      }
      setCourseDialogOpen(false);
    } catch (error) {
      setCourseServerError(
        error instanceof ApiError ? error.message : "Unable to save this course. Please try again."
      );
    }
  }

  async function confirmDeleteCourse() {
    if (!deletingCourse) return;
    await deleteCourse.mutateAsync(deletingCourse.id);
    toast.success("Course removed.");
    setDeletingCourse(null);
  }

  return (
    <>
      <Card id="profile-section-teaching">
        <CardHeader>
          <CardTitle className="text-heading-sm">Teaching &amp; courses taught</CardTitle>
          <CardDescription>
            Share your teaching focus areas and representative university courses for academic
            profiling.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          {/* Teaching Interests */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-body-sm font-semibold text-foreground">Teaching interests</h3>
              {!editingInterests && teachingInterests.length > 0 && (
                <Button type="button" variant="outline" size="sm" onClick={openInterestEditor}>
                  <Pencil aria-hidden="true" className="size-4" />
                  Edit teaching interests
                </Button>
              )}
            </div>

            {editingInterests ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void saveInterests();
                }}
                className="space-y-3 rounded-md border border-border p-4"
                noValidate
              >
                <div className="space-y-2">
                  <Label htmlFor="teaching-interest-input">Add a teaching interest</Label>
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <Input
                      id="teaching-interest-input"
                      value={interestInput}
                      onChange={(e) => {
                        setInterestInput(e.target.value);
                        if (interestInputError) setInterestInputError(null);
                      }}
                      onKeyDown={handleInterestKeyDown}
                      placeholder="e.g., Operating Systems, Research Methodology, Software Design"
                      maxLength={PROFILE_TAG_MAX_LENGTH}
                      disabled={updateProfile.isPending}
                    />
                    <Button
                      type="button"
                      variant="outline"
                      onClick={addInterest}
                      disabled={updateProfile.isPending || !interestInput.trim()}
                    >
                      <Plus aria-hidden="true" className="size-4" />
                      Add
                    </Button>
                  </div>
                  <p className="text-caption text-muted-foreground">
                    {draftInterests.length} of {MAX_TEACHING_INTERESTS} added.
                  </p>
                  {interestInputError && <FormError>{interestInputError}</FormError>}
                </div>

                {draftInterests.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {draftInterests.map((item) => (
                      <Badge
                        key={item}
                        variant="secondary"
                        className="gap-1.5 py-1 pr-1.5 font-normal"
                      >
                        <span>{item}</span>
                        <button
                          type="button"
                          onClick={() =>
                            setDraftInterests((prev) => prev.filter((entry) => entry !== item))
                          }
                          disabled={updateProfile.isPending}
                          aria-label={`Remove ${item}`}
                          className="rounded-sm p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          <X aria-hidden="true" className="size-3" />
                        </button>
                      </Badge>
                    ))}
                  </div>
                )}

                {interestServerError && <FormError>{interestServerError}</FormError>}

                <FormActions
                  submitLabel="Save teaching interests"
                  cancelLabel="Cancel"
                  onCancel={() => {
                    if (!updateProfile.isPending) setEditingInterests(false);
                  }}
                  isLoading={updateProfile.isPending}
                />
              </form>
            ) : teachingInterests.length > 0 ? (
              <div className="flex flex-wrap gap-2" aria-label="Teaching interests">
                {teachingInterests.map((item) => (
                  <Badge key={item} variant="outline" className="font-normal">
                    {item}
                  </Badge>
                ))}
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-dashed border-border p-4">
                <p className="text-body-sm text-muted-foreground">
                  No teaching interests added yet.
                </p>
                <Button type="button" variant="outline" size="sm" onClick={openInterestEditor}>
                  <Plus aria-hidden="true" className="size-4" />
                  Add teaching interests
                </Button>
              </div>
            )}
          </div>

          <Separator />

          {/* Courses Taught */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-body-sm font-semibold text-foreground">Courses taught</h3>
              {coursesTaught.length > 0 && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setEditingCourse(null);
                    setCourseDialogOpen(true);
                  }}
                >
                  <Plus aria-hidden="true" className="size-4" />
                  Add course
                </Button>
              )}
            </div>

            {coursesTaught.length === 0 ? (
              <EmptyState
                icon={<BookOpen aria-hidden="true" className="size-5" />}
                title="No courses listed"
                description="Add undergraduate, postgraduate, or seminar courses you teach."
                primaryAction={
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => {
                      setEditingCourse(null);
                      setCourseDialogOpen(true);
                    }}
                  >
                    Add course
                  </Button>
                }
              />
            ) : (
              <ul className="divide-y divide-border" aria-label="Courses taught">
                {coursesTaught.map((course) => (
                  <li
                    key={course.id}
                    className="flex flex-col gap-3 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-start sm:justify-between"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        {course.code && (
                          <Badge variant="outline" className="font-mono text-caption">
                            {course.code}
                          </Badge>
                        )}
                        <h4 className="text-body-sm font-semibold text-foreground">
                          {course.title}
                        </h4>
                        {course.level && (
                          <Badge variant="secondary" className="font-normal">
                            {course.level}
                          </Badge>
                        )}
                      </div>
                      {course.description && (
                        <p className="whitespace-pre-line wrap-anywhere text-body-sm text-muted-foreground">
                          {course.description}
                        </p>
                      )}
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        aria-label={`Edit ${course.title}`}
                        onClick={() => {
                          setEditingCourse(course);
                          setCourseDialogOpen(true);
                        }}
                      >
                        <Pencil aria-hidden="true" className="size-4" />
                        <span className="sr-only sm:not-sr-only">Edit</span>
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        aria-label={`Remove ${course.title}`}
                        onClick={() => setDeletingCourse(course)}
                      >
                        <Trash2 aria-hidden="true" className="size-4 text-destructive" />
                        <span className="sr-only sm:not-sr-only">Remove</span>
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </CardContent>
      </Card>

      <Dialog
        open={courseDialogOpen}
        onOpenChange={(open) => {
          if (!isCoursePending) setCourseDialogOpen(open);
        }}
      >
        <DialogContent className="sm:max-w-lg max-h-[90dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editingCourse ? "Edit course" : "Add course taught"}</DialogTitle>
            <DialogDescription>
              Courses listed here are informational profile details and do not affect student
              registration.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={courseForm.handleSubmit(onCourseSubmit)} className="space-y-4" noValidate>
            <TextField
              label="Course title"
              required
              placeholder="e.g., Distributed Systems and Cloud Computing"
              error={courseForm.formState.errors.title?.message}
              disabled={isCoursePending}
              {...courseForm.register("title")}
            />

            <div className="grid gap-4 sm:grid-cols-2">
              <TextField
                label="Course code"
                placeholder="e.g., CSC 402"
                error={courseForm.formState.errors.code?.message}
                disabled={isCoursePending}
                {...courseForm.register("code")}
              />

              <Controller
                control={courseForm.control}
                name="level"
                render={({ field }) => (
                  <SelectField
                    label="Course level"
                    value={field.value}
                    onValueChange={field.onChange}
                    options={COURSE_LEVEL_OPTIONS.map((opt) => ({
                      value: opt.value,
                      label: opt.label
                    }))}
                    placeholder="Select level"
                    error={courseForm.formState.errors.level?.message}
                    disabled={isCoursePending}
                  />
                )}
              />
            </div>

            <TextareaField
              label="Brief description"
              placeholder="Optional summary of topics covered"
              rows={3}
              error={courseForm.formState.errors.description?.message}
              disabled={isCoursePending}
              {...courseForm.register("description")}
            />

            {courseServerError && <FormError>{courseServerError}</FormError>}

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                disabled={isCoursePending}
                onClick={() => setCourseDialogOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" isLoading={isCoursePending}>
                {editingCourse ? "Save changes" : "Add course"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmationDialog
        open={Boolean(deletingCourse)}
        onOpenChange={(open) => {
          if (!open) setDeletingCourse(null);
        }}
        title="Remove course?"
        description="This course will be removed from your teaching profile."
        confirmLabel="Remove course"
        variant="destructive"
        onConfirm={confirmDeleteCourse}
      />
    </>
  );
}
