import type {
  CreateFacultyData,
  FacultyDto,
  FacultyListParams,
  OrganizationSortField,
  OrganizationStatus,
  OrganizationStatusFilter,
  SortOrder,
  UpdateFacultyData
} from "../faculties/faculty.types";

export interface DepartmentFacultySummary {
  id: string;
  name: string;
  code: string;
  status: OrganizationStatus;
}

export interface DepartmentDto {
  id: string;
  name: string;
  code: string;
  description: string | null;
  status: OrganizationStatus;
  facultyId: string;
  faculty: DepartmentFacultySummary;
  /** All historical and current academic staff linked to this department. */
  totalStaff: number;
  /** Currently assigned staff whose user account is ACTIVE or INVITED (blocks archival). */
  currentStaff: number;
  createdAt: string;
  updatedAt: string;
}

export interface OrganizationSummaryDto {
  totalFaculties: number;
  activeFaculties: number;
  archivedFaculties: number;
  totalDepartments: number;
  activeDepartments: number;
  archivedDepartments: number;
}

export interface DepartmentListParams {
  page: number;
  limit: number;
  search?: string;
  facultyId?: string;
  status: OrganizationStatusFilter;
  sortBy: OrganizationSortField;
  sortOrder: SortOrder;
}

export interface CreateDepartmentData {
  name: string;
  code: string;
  facultyId: string;
  description: string | null;
}

export interface UpdateDepartmentData {
  name?: string;
  code?: string;
  facultyId?: string;
  description?: string | null;
}

export interface PaginatedRecords<T> {
  items: T[];
  total: number;
}

export interface OrganizationRepository {
  getSummary(): Promise<OrganizationSummaryDto>;

  listFaculties(params: FacultyListParams): Promise<PaginatedRecords<FacultyDto>>;
  findFacultyById(id: string): Promise<FacultyDto | null>;
  createFaculty(data: CreateFacultyData): Promise<FacultyDto>;
  updateFaculty(id: string, data: UpdateFacultyData): Promise<FacultyDto>;
  archiveFaculty(id: string): Promise<FacultyDto>;
  restoreFaculty(id: string): Promise<FacultyDto>;

  listDepartments(params: DepartmentListParams): Promise<PaginatedRecords<DepartmentDto>>;
  findDepartmentById(id: string): Promise<DepartmentDto | null>;
  createDepartment(data: CreateDepartmentData): Promise<DepartmentDto>;
  updateDepartment(id: string, data: UpdateDepartmentData): Promise<DepartmentDto>;
  archiveDepartment(id: string): Promise<DepartmentDto>;
  restoreDepartment(id: string): Promise<DepartmentDto>;
}
