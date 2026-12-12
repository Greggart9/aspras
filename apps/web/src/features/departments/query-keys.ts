import type {
  DepartmentListQueryParams,
  FacultyListQueryParams
} from "@/features/departments/types";

export const organizationKeys = {
  all: ["organization"] as const,
  summary: () => ["organization", "summary"] as const,
  faculties: () => ["faculties"] as const,
  facultyLists: () => ["faculties", "list"] as const,
  facultyList: (params: FacultyListQueryParams) => ["faculties", "list", params] as const,
  facultyOptions: (status: "all" | "active") => ["faculties", "options", status] as const,
  facultyDetail: (id: string) => ["faculties", "detail", id] as const,
  departments: () => ["departments"] as const,
  departmentLists: () => ["departments", "list"] as const,
  departmentList: (params: DepartmentListQueryParams) => ["departments", "list", params] as const,
  departmentDetail: (id: string) => ["departments", "detail", id] as const
};
