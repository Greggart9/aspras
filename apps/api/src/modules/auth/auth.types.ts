import type { AccountTokenPurpose, Role, UserStatus } from "@prisma/client";

export interface AuthUser {
  id: string;
  email: string;
  role: Role;
  status: UserStatus;
  displayName: string;
  academicStaffId: string | null;
  avatarUrl: string | null;
}

export interface AuthPrincipal {
  sessionId: string;
  user: AuthUser;
}

export interface AuthUserRecord {
  id: string;
  email: string;
  passwordHash: string | null;
  role: Role;
  status: UserStatus;
  staff: {
    id: string;
    firstName: string;
    lastName: string;
    academicTitle: string | null;
    photoUrl: string | null;
  } | null;
}

export interface SessionWithUserRecord {
  id: string;
  userId: string;
  tokenHash: string;
  expiresAt: Date;
  lastActivityAt: Date;
  revokedAt: Date | null;
  user: AuthUserRecord;
}

export interface AccountTokenRecord {
  id: string;
  userId: string;
  purpose: AccountTokenPurpose;
  tokenHash: string;
  expiresAt: Date;
  consumedAt: Date | null;
}

export function formatDisplayName(record: AuthUserRecord): string {
  if (record.staff) {
    const parts = [record.staff.academicTitle, record.staff.firstName, record.staff.lastName]
      .map((part) => part?.trim())
      .filter(Boolean);
    if (parts.length > 0) return parts.join(" ");
  }
  return record.role === "ADMIN" ? "University Administrator" : record.email;
}

export function formatSelfPhotoUrl(photoKey: string | null | undefined): string | null {
  if (!photoKey) return null;
  const tag = photoKey.replace(/[^A-Za-z0-9]/g, "").slice(0, 12);
  return tag ? `/api/v1/staff/me/photo?v=${tag}` : "/api/v1/staff/me/photo";
}

export function toAuthUser(record: AuthUserRecord): AuthUser {
  return {
    id: record.id,
    email: record.email,
    role: record.role,
    status: record.status,
    displayName: formatDisplayName(record),
    academicStaffId: record.staff?.id ?? null,
    avatarUrl: formatSelfPhotoUrl(record.staff?.photoUrl)
  };
}

export type AtomicActivationResult =
  | { ok: true; userId: string }
  | { ok: false; reason: "INVALID_TOKEN" | "INELIGIBLE_ACCOUNT" };

export type AtomicPasswordResetResult =
  | { ok: true; userId: string }
  | { ok: false; reason: "INVALID_TOKEN" | "INELIGIBLE_ACCOUNT" };

export interface AuthRepository {
  findUserByEmail(normalizedEmail: string): Promise<AuthUserRecord | null>;
  findUserById(userId: string): Promise<AuthUserRecord | null>;
  updateLastLogin(userId: string, at: Date): Promise<void>;

  createSession(input: {
    userId: string;
    tokenHash: string;
    userAgent: string | null;
    expiresAt: Date;
    now: Date;
  }): Promise<{ id: string; expiresAt: Date }>;
  findSessionWithUserByTokenHash(tokenHash: string): Promise<SessionWithUserRecord | null>;
  touchSessionActivity(sessionId: string, at: Date): Promise<void>;
  revokeSessionById(sessionId: string, at: Date): Promise<void>;
  revokeSessionByTokenHash(tokenHash: string, at: Date): Promise<void>;
  revokeAllUserSessions(userId: string, at: Date): Promise<number>;

  replaceAccountToken(input: {
    userId: string;
    purpose: AccountTokenPurpose;
    tokenHash: string;
    expiresAt: Date;
    now: Date;
  }): Promise<{ id: string; expiresAt: Date }>;

  consumeActivationTokenAndActivateUser(input: {
    tokenHash: string;
    passwordHash: string;
    now: Date;
  }): Promise<AtomicActivationResult>;

  consumeResetTokenAndUpdatePassword(input: {
    tokenHash: string;
    passwordHash: string;
    now: Date;
  }): Promise<AtomicPasswordResetResult>;

  updatePasswordAndRevokeSessions(input: {
    userId: string;
    passwordHash: string;
    now: Date;
  }): Promise<void>;

  cleanupExpiredRecords(now: Date): Promise<{ sessionsDeleted: number; tokensDeleted: number }>;
}
