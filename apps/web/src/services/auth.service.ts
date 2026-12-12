import type {
  ActivateAccountPayload,
  AuthUser,
  ChangePasswordPayload,
  ForgotPasswordPayload,
  LoginPayload,
  ResetPasswordPayload
} from "@/features/auth/types";
import { apiClient, ApiError } from "@/services/api-client";
import type { ApiSuccessResponse } from "@/types/api";

export async function fetchCurrentUser(): Promise<AuthUser | null> {
  try {
    const response = await apiClient.get<ApiSuccessResponse<{ user: AuthUser }>>("/auth/me");
    return response.data.user;
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) {
      return null;
    }
    throw error;
  }
}

export async function loginRequest(payload: LoginPayload): Promise<AuthUser> {
  const response = await apiClient.post<ApiSuccessResponse<{ user: AuthUser }>>(
    "/auth/login",
    payload
  );
  return response.data.user;
}

export async function logoutRequest(): Promise<void> {
  const response = await apiClient.post<ApiSuccessResponse<{ loggedOut: boolean }>>("/auth/logout");
  if (response?.success !== true || response.data?.loggedOut !== true) {
    throw new Error("The server did not confirm sign-out.");
  }
}

export async function forgotPasswordRequest(
  payload: ForgotPasswordPayload
): Promise<{ message: string }> {
  const response = await apiClient.post<ApiSuccessResponse<{ message: string }>>(
    "/auth/forgot-password",
    payload
  );
  return response.data;
}

export async function resetPasswordRequest(
  payload: ResetPasswordPayload
): Promise<{ message: string }> {
  const response = await apiClient.post<ApiSuccessResponse<{ message: string }>>(
    "/auth/reset-password",
    payload
  );
  return response.data;
}

export async function activateAccountRequest(
  payload: ActivateAccountPayload
): Promise<{ message: string }> {
  const response = await apiClient.post<ApiSuccessResponse<{ message: string }>>(
    "/auth/activate-account",
    payload
  );
  return response.data;
}

export async function changePasswordRequest(
  payload: ChangePasswordPayload
): Promise<{ message: string }> {
  const response = await apiClient.post<ApiSuccessResponse<{ message: string }>>(
    "/auth/change-password",
    payload
  );
  return response.data;
}
