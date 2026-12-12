"use client";

import { useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Plus } from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { DepartmentDetailsSheet } from "@/features/departments/components/department-details";
import { DepartmentFormDialog } from "@/features/departments/components/department-form-dialog";
import { DepartmentTable } from "@/features/departments/components/department-table";
import { FacultyDetailsSheet } from "@/features/departments/components/faculty-details";
import { FacultyFormDialog } from "@/features/departments/components/faculty-form-dialog";
import { FacultyTable } from "@/features/departments/components/faculty-table";
import { OrganizationSummary } from "@/features/departments/components/organization-summary";
import type { Department, Faculty } from "@/features/departments/types";

type OrganizationTab = "departments" | "faculties";

export function OrganizationManagement() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const tabParam = searchParams.get("tab");
  const activeTab: OrganizationTab = tabParam === "faculties" ? "faculties" : "departments";

  const [facultyDialogOpen, setFacultyDialogOpen] = useState(false);
  const [editingFaculty, setEditingFaculty] = useState<Faculty | null>(null);
  const [viewingFacultyId, setViewingFacultyId] = useState<string | null>(null);

  const [departmentDialogOpen, setDepartmentDialogOpen] = useState(false);
  const [editingDepartment, setEditingDepartment] = useState<Department | null>(null);
  const [viewingDepartmentId, setViewingDepartmentId] = useState<string | null>(null);

  function handleTabChange(nextValue: string) {
    const nextTab: OrganizationTab = nextValue === "faculties" ? "faculties" : "departments";
    const params = new URLSearchParams(searchParams.toString());
    if (nextTab === "departments") {
      params.delete("tab");
    } else {
      params.set("tab", nextTab);
    }
    const query = params.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  }

  function openAddFaculty() {
    setEditingFaculty(null);
    setFacultyDialogOpen(true);
  }

  function openAddDepartment() {
    setEditingDepartment(null);
    setDepartmentDialogOpen(true);
  }

  return (
    <section className="space-y-dashboard-gap">
      <PageHeader
        title="Academic structure"
        description="Manage your university's faculties and academic departments."
        primaryAction={
          activeTab === "faculties" ? (
            <Button onClick={openAddFaculty} leadingIcon={<Plus aria-hidden="true" className="size-4" />}>
              Add faculty
            </Button>
          ) : (
            <Button onClick={openAddDepartment} leadingIcon={<Plus aria-hidden="true" className="size-4" />}>
              Add department
            </Button>
          )
        }
      />

      <OrganizationSummary />

      <Tabs value={activeTab} onValueChange={handleTabChange}>
        <TabsList aria-label="Organizational sections">
          <TabsTrigger value="departments">Departments</TabsTrigger>
          <TabsTrigger value="faculties">Faculties</TabsTrigger>
        </TabsList>

        <TabsContent value="departments">
          <DepartmentTable
            onAddDepartment={openAddDepartment}
            onAddFaculty={openAddFaculty}
            onViewDepartment={(dept) => setViewingDepartmentId(dept.id)}
            onEditDepartment={(dept) => {
              setEditingDepartment(dept);
              setDepartmentDialogOpen(true);
            }}
          />
        </TabsContent>

        <TabsContent value="faculties">
          <FacultyTable
            onAddFaculty={openAddFaculty}
            onViewFaculty={(faculty) => setViewingFacultyId(faculty.id)}
            onEditFaculty={(faculty) => {
              setEditingFaculty(faculty);
              setFacultyDialogOpen(true);
            }}
          />
        </TabsContent>
      </Tabs>

      <FacultyFormDialog
        open={facultyDialogOpen}
        onOpenChange={(open) => {
          setFacultyDialogOpen(open);
          if (!open) setEditingFaculty(null);
        }}
        faculty={editingFaculty}
      />

      <DepartmentFormDialog
        open={departmentDialogOpen}
        onOpenChange={(open) => {
          setDepartmentDialogOpen(open);
          if (!open) setEditingDepartment(null);
        }}
        department={editingDepartment}
        onRequestCreateFaculty={() => {
          setDepartmentDialogOpen(false);
          openAddFaculty();
        }}
      />

      <FacultyDetailsSheet
        facultyId={viewingFacultyId}
        onOpenChange={(open) => {
          if (!open) setViewingFacultyId(null);
        }}
        onEdit={(faculty) => {
          setEditingFaculty(faculty);
          setFacultyDialogOpen(true);
        }}
      />

      <DepartmentDetailsSheet
        departmentId={viewingDepartmentId}
        onOpenChange={(open) => {
          if (!open) setViewingDepartmentId(null);
        }}
        onEdit={(department) => {
          setEditingDepartment(department);
          setDepartmentDialogOpen(true);
        }}
      />
    </section>
  );
}
