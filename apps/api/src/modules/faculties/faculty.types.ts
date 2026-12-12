export type OrganizationStatus = "active" | "archived";
export type OrganizationStatusFilter = "all" | OrganizationStatus;
export type OrganizationSortField = "name" | "code" | "createdAt" | "updatedAt";
export type SortOrder = "asc" | "desc";

export interface FacultyDto {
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

export interface FacultyListParams {
  page: number;
  limit: number;
  search?: string;
  status: OrganizationStatusFilter;
  sortBy: OrganizationSortField;
  sortOrder: SortOrder;
}

export interface CreateFacultyData {
  name: string;
  code: string;
  description: string | null;
}

export interface UpdateFacultyData {
  name?: string;
  code?: string;
  description?: string | null;
}
