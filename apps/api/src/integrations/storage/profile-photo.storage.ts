import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { AppError } from "../../utils/api-error";

export const STORAGE_KEY_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.webp$/i;

export interface ProfilePhotoStorage {
  generateKey(): string;
  isValidKey(key: string): boolean;
  save(key: string, data: Buffer): Promise<void>;
  read(key: string): Promise<Buffer | null>;
  remove(key: string): Promise<void>;
}

export function isValidProfilePhotoKey(key: string): boolean {
  return STORAGE_KEY_PATTERN.test(key);
}

export function createLocalProfilePhotoStorage(baseDir: string): ProfilePhotoStorage {
  const resolvedRoot = path.resolve(baseDir);
  const rootPrefix = resolvedRoot.endsWith(path.sep) ? resolvedRoot : `${resolvedRoot}${path.sep}`;

  function resolveSafePath(key: string): string {
    if (!isValidProfilePhotoKey(key)) {
      throw new AppError(400, "INVALID_IMAGE", "Invalid profile photograph reference.");
    }
    const targetPath = path.resolve(resolvedRoot, key);
    if (!targetPath.startsWith(rootPrefix)) {
      throw new AppError(400, "INVALID_IMAGE", "Invalid profile photograph reference.");
    }
    return targetPath;
  }

  return {
    generateKey(): string {
      return `${randomUUID()}.webp`;
    },

    isValidKey(key: string): boolean {
      return isValidProfilePhotoKey(key);
    },

    async save(key: string, data: Buffer): Promise<void> {
      const targetPath = resolveSafePath(key);
      const tempPath = `${targetPath}.${randomUUID()}.tmp`;
      try {
        await mkdir(resolvedRoot, { recursive: true, mode: 0o700 });
        await writeFile(tempPath, data, { mode: 0o600 });
        await rename(tempPath, targetPath);
      } catch (error) {
        await unlink(tempPath).catch(() => undefined);
        if (error instanceof AppError) throw error;
        throw new AppError(
          500,
          "MEDIA_STORAGE_ERROR",
          "Unable to store the profile photograph right now. Please try again."
        );
      }
    },

    async read(key: string): Promise<Buffer | null> {
      if (!isValidProfilePhotoKey(key)) {
        return null;
      }
      const targetPath = resolveSafePath(key);
      try {
        return await readFile(targetPath);
      } catch (error) {
        const code = (error as NodeJS.ErrnoException | undefined)?.code;
        if (code === "ENOENT") {
          return null;
        }
        throw new AppError(
          500,
          "MEDIA_STORAGE_ERROR",
          "Unable to retrieve the profile photograph right now."
        );
      }
    },

    async remove(key: string): Promise<void> {
      if (!isValidProfilePhotoKey(key)) {
        return;
      }
      const targetPath = resolveSafePath(key);
      try {
        await unlink(targetPath);
      } catch (error) {
        const code = (error as NodeJS.ErrnoException | undefined)?.code;
        if (code === "ENOENT") {
          return;
        }
        throw new AppError(
          500,
          "MEDIA_STORAGE_ERROR",
          "Unable to remove the stored profile photograph."
        );
      }
    }
  };
}
