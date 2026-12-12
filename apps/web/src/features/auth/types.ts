export type AuthRole = "STAFF" | "ADMIN";
export type AuthUserStatus = "INVITED" | "ACTIVE" | "INACTIVE";

export interface AuthUser {
  id: string;
  email: string;
  role: AuthRole;
  status: AuthUserStatus;
  displayName: string;
  academicStaffId: string | null;
  avatarUrl: string | null;
}

export interface LoginPayload {
  email: string;
  password: string;
}

export interface ForgotPasswordPayload {
  email: string;
}

export interface ActivateAccountPayload {
  token: string;
  password: string;
  confirmPassword: string;
}

export interface ResetPasswordPayload {
  token: string;
  password: string;
  confirmPassword: string;
}

export interface ChangePasswordPayload {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
}
