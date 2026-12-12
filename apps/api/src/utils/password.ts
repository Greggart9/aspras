import argon2, { type HashOptions } from "argon2";

export const PASSWORD_MIN_LENGTH = 15;
export const PASSWORD_MAX_LENGTH = 128;

// OWASP-aligned Argon2id parameters suitable for interactive web authentication
export const ARGON2ID_OPTIONS: HashOptions & { raw?: false } = {
  type: argon2.argon2id,
  memoryCost: 19456, // 19 MiB
  timeCost: 2,
  parallelism: 1,
  hashLength: 32,
  raw: false
};

// Local blocklist of obviously weak or commonly compromised phrases/patterns (15+ chars)
const BLOCKED_COMMON_PASSWORDS = new Set([
  "passwordpassword",
  "password1234567",
  "password12345678",
  "123456789012345",
  "1234567890123456",
  "qwertyuiopasdfg",
  "qwertyuiop12345",
  "letmeinletmein1",
  "welcome12345678",
  "adminadminadmin",
  "administrator12",
  "aspraspassword1",
  "university12345",
  "changeme1234567",
  "000000000000000",
  "111111111111111",
  "aaaaaaaaaaaaaaa"
]);

export interface PasswordPolicyResult {
  valid: boolean;
  errors: string[];
}

/**
 * Validates the ASPRAS MVP password policy:
 * - 15 to 128 characters (no trimming or truncation; spaces and Unicode allowed)
 * - Rejects obvious repetitive patterns, known weak phrases, and email reuse
 */
export function validatePasswordPolicy(
  password: string,
  context?: { email?: string }
): PasswordPolicyResult {
  const errors: string[] = [];

  if (password.length < PASSWORD_MIN_LENGTH) {
    errors.push(`Password must be at least ${PASSWORD_MIN_LENGTH} characters long.`);
  }
  if (password.length > PASSWORD_MAX_LENGTH) {
    errors.push(`Password must be at most ${PASSWORD_MAX_LENGTH} characters long.`);
  }

  const lowered = password.toLowerCase();
  const compact = lowered.replace(/\s+/g, "");

  if (password.length >= PASSWORD_MIN_LENGTH) {
    if (BLOCKED_COMMON_PASSWORDS.has(lowered) || BLOCKED_COMMON_PASSWORDS.has(compact)) {
      errors.push("Choose a less common password that is not easily guessed.");
    } else if (new Set(compact).size <= 2) {
      errors.push("Password cannot consist solely of repeated characters.");
    }
  }

  if (context?.email) {
    const normalizedEmail = context.email.trim().toLowerCase();
    const localPart = normalizedEmail.split("@")[0] ?? "";
    if (
      normalizedEmail.length >= 6 &&
      (lowered === normalizedEmail || (localPart.length >= 6 && lowered === localPart))
    ) {
      errors.push("Password must not match your email address.");
    }
  }

  return {
    valid: errors.length === 0,
    errors
  };
}

export async function hashPassword(password: string): Promise<string> {
  return argon2.hash(password, ARGON2ID_OPTIONS);
}

export async function verifyPassword(storedHash: string, candidatePassword: string): Promise<boolean> {
  if (!storedHash || !storedHash.startsWith("$argon2")) {
    return false;
  }
  try {
    return await argon2.verify(storedHash, candidatePassword);
  } catch {
    return false;
  }
}

let dummyHashPromise: Promise<string> | undefined;

/**
 * Executes a real Argon2id verification against a process-local dummy hash to reduce
 * timing differences when rejecting unknown or ineligible accounts during sign-in.
 */
export async function verifyDummyPassword(candidatePassword: string): Promise<void> {
  dummyHashPromise ??= hashPassword("aspras-timing-equalization-dummy-value-not-used");
  const dummyHash = await dummyHashPromise;
  await verifyPassword(dummyHash, candidatePassword);
}
