import type { CookieOptions, Response } from "express";
import { env } from "./env";

export const SESSION_ACTIVITY_UPDATE_THRESHOLD_MS = 15 * 60 * 1000;

export function getSessionTtlMs(): number {
  return env.SESSION_TTL_HOURS * 60 * 60 * 1000;
}

export function getSessionIdleTimeoutMs(): number {
  return env.SESSION_IDLE_TIMEOUT_HOURS * 60 * 60 * 1000;
}

export function getActivationTokenTtlMs(): number {
  return env.ACTIVATION_TOKEN_TTL_HOURS * 60 * 60 * 1000;
}

export function getPasswordResetTokenTtlMs(): number {
  return env.PASSWORD_RESET_TOKEN_TTL_MINUTES * 60 * 1000;
}

function getBaseCookieOptions(httpOnly: boolean): CookieOptions {
  return {
    httpOnly,
    secure: env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/"
    // Host-only cookie: intentionally omit `domain` so browsers scope strictly to the issuing host
  };
}

export function setSessionCookie(res: Response, rawToken: string, expiresAt: Date): void {
  res.cookie(env.SESSION_COOKIE_NAME, rawToken, {
    ...getBaseCookieOptions(true),
    expires: expiresAt
  });
}

export function clearSessionCookie(res: Response): void {
  res.clearCookie(env.SESSION_COOKIE_NAME, getBaseCookieOptions(true));
}

export function setCsrfCookie(res: Response, csrfToken: string, expiresAt?: Date): void {
  res.cookie(env.CSRF_COOKIE_NAME, csrfToken, {
    ...getBaseCookieOptions(false),
    ...(expiresAt ? { expires: expiresAt } : {})
  });
}

export function clearCsrfCookie(res: Response): void {
  res.clearCookie(env.CSRF_COOKIE_NAME, getBaseCookieOptions(false));
}
