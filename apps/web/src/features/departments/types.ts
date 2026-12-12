export type OrganizationStatus = "active" | "archived";
export type OrganizationStatusFilter = "all" | OrganizationStatus;
export type OrganizationSortField = "name" | "code" | "createdAt" | "updatedAt";
export type SortOrder = "asc" | "desc";

export interface Faculty {
  id: string;
  name: string;
  code: string;
  description: string | null;
  status: OrganizationStatus;
  totalDepartments: number;
  activeDepartments: number;
  createdAt: string;
  updatedAt: string;
}

export interface DepartmentFacultySummary {
  id: string;
  name: string;
  code: string;
  status: OrganizationStatus;
}

export interface Department {
  id: string;
  name: string;
  code: string;
  description: string | null;
  status: OrganizationStatus;
  facultyId: string;
  faculty: DepartmentFacultySummary;
  totalStaff: number;
  currentStaff: number;
  createdAt: string;
  updatedAt: string;
}

export interface OrganizationSummary {
  totalFaculties: number;
  activeFaculties: number;
  archivedFaculties: number;
  totalDepartments: number;
  activeDepartments: number;
  archivedDepartments: number;
}

export interface FacultyListQueryParams {
  page?: number;
  limit?: number;
  search?: string;
  status?: OrganizationStatusFilter;
  sortBy?: OrganizationSortField;
  sortOrder?: SortOrder;
}

export interface DepartmentListQueryParams {
  page?: number;
  limit?: number;
  search?: string;
  facultyId?: string;
  status?: OrganizationStatusFilter;
  sortBy?: OrganizationSortField;
  sortOrder?: SortOrder;
}

export interface FacultyPayload {
  name: string;
  code: string;
  description: string | null;
}

export interface DepartmentPayload {
  name: string;
  code: string;
  facultyId: string;
  description: string | null;
}
