import { createHash, randomUUID } from "node:crypto";
import { mkdir, readFile, rename, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import type { AppEnv } from "../../config/env";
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

export interface CloudinaryProfilePhotoStorageConfig {
  cloudName: string;
  apiKey: string;
  apiSecret: string;
  folder?: string;
}

export type FetchLike = (input: string | URL | Request, init?: RequestInit) => Promise<Response>;

export function isValidProfilePhotoKey(key: string): boolean {
  return STORAGE_KEY_PATTERN.test(key);
}

/**
 * Computes Cloudinary's REST API SHA-1 request signature over sorted non-empty
 * parameters (`param1=value1&param2=value2<apiSecret>`).
 */
export function signCloudinaryParams(
  params: Record<string, string | number | boolean | undefined>,
  apiSecret: string
): string {
  const excluded = new Set(["file", "api_key", "resource_type", "signature"]);
  const serialized = Object.keys(params)
    .filter((key) => !excluded.has(key) && params[key] !== undefined && String(params[key]) !== "")
    .sort()
    .map((key) => `${key}=${String(params[key])}`)
    .join("&");

  return createHash("sha1").update(`${serialized}${apiSecret}`).digest("hex");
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

/**
 * Cloudinary adapter storing normalized WebP photos as private authenticated
 * assets so Express continues to enforce all visibility/account access controls.
 */
export function createCloudinaryProfilePhotoStorage(
  config: CloudinaryProfilePhotoStorageConfig,
  fetchImpl: FetchLike = fetch
): ProfilePhotoStorage {
  const cloudName = encodeURIComponent(config.cloudName.trim());
  const folder = (config.folder ?? "aspras/profile-photos").replace(/^\/+|\/+$/g, "");
  const baseUrl = `https://api.cloudinary.com/v1_1/${cloudName}/image`;
  const deliveryTypes = ["authenticated", "private"] as const;

  function signedParams(params: Record<string, string | number>): URLSearchParams {
    const query = new URLSearchParams();
    for (const [name, value] of Object.entries(params)) query.set(name, String(value));
    query.set("api_key", config.apiKey);
    query.set("signature", signCloudinaryParams(params, config.apiSecret));
    return query;
  }

  function toPublicId(key: string): string {
    if (!isValidProfilePhotoKey(key)) {
      throw new AppError(400, "INVALID_IMAGE", "Invalid profile photograph reference.");
    }
    const stem = key.replace(/\.webp$/i, "");
    return folder ? `${folder}/${stem}` : stem;
  }

  return {
    generateKey(): string {
      return `${randomUUID()}.webp`;
    },

    isValidKey(key: string): boolean {
      return isValidProfilePhotoKey(key);
    },

    async save(key: string, data: Buffer): Promise<void> {
      const publicId = toPublicId(key);
      const timestamp = Math.floor(Date.now() / 1000);
      const form = new FormData();
      form.append("file", new Blob([new Uint8Array(data)], { type: "image/webp" }), key);
      for (const [name, value] of signedParams({
        format: "webp",
        overwrite: "true",
        public_id: publicId,
        timestamp,
        type: "authenticated"
      })) form.append(name, value);

      let response: Response;
      try {
        response = await fetchImpl(`${baseUrl}/upload`, {
          method: "POST",
          body: form,
          signal: AbortSignal.timeout(10000)
        });
      } catch {
        throw new AppError(
          500,
          "MEDIA_STORAGE_ERROR",
          "Unable to store the profile photograph right now. Please try again."
        );
      }

      if (!response.ok) {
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
      const publicId = toPublicId(key);
      const timestamp = Math.floor(Date.now() / 1000);
      try {
        for (const type of deliveryTypes) {
          const query = signedParams({
            expires_at: timestamp + 300,
            format: "webp",
            public_id: publicId,
            timestamp,
            type
          });
          const response = await fetchImpl(`${baseUrl}/download?${query}`, {
            method: "GET",
            signal: AbortSignal.timeout(10000)
          });
          if (response.ok) return Buffer.from(await response.arrayBuffer());
          await response.body?.cancel();
          if (response.status !== 404) throw new Error("Cloudinary download failed");
        }
        return null;
      } catch {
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
      const publicId = toPublicId(key);
      const timestamp = Math.floor(Date.now() / 1000);
      try {
        for (const type of deliveryTypes) {
          const response = await fetchImpl(`${baseUrl}/destroy`, {
            method: "POST",
            body: signedParams({ invalidate: "true", public_id: publicId, timestamp, type }),
            signal: AbortSignal.timeout(10000)
          });
          if (response.status === 404) {
            await response.body?.cancel();
            continue;
          }
          if (!response.ok) {
            await response.body?.cancel();
            throw new Error("Cloudinary deletion failed");
          }
          const { result } = await response.json() as { result?: string };
          if (result === "ok") return;
          if (result !== "not found") throw new Error("Unexpected Cloudinary deletion result");
        }
      } catch {
        throw new AppError(
          500,
          "MEDIA_STORAGE_ERROR",
          "Unable to remove the stored profile photograph."
        );
      }

    }
  };
}

export function createProfilePhotoStorageFromEnv(appEnv: AppEnv): ProfilePhotoStorage {
  if (appEnv.PROFILE_IMAGE_STORAGE_PROVIDER === "cloudinary") {
    if (!appEnv.CLOUDINARY_CLOUD_NAME || !appEnv.CLOUDINARY_API_KEY || !appEnv.CLOUDINARY_API_SECRET) {
      throw new Error(
        "CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET are required for Cloudinary storage"
      );
    }
    return createCloudinaryProfilePhotoStorage({
      cloudName: appEnv.CLOUDINARY_CLOUD_NAME,
      apiKey: appEnv.CLOUDINARY_API_KEY,
      apiSecret: appEnv.CLOUDINARY_API_SECRET,
      folder: appEnv.CLOUDINARY_FOLDER
    });
  }

  const baseDir = path.isAbsolute(appEnv.PROFILE_IMAGE_STORAGE_PATH)
    ? appEnv.PROFILE_IMAGE_STORAGE_PATH
    : path.resolve(process.cwd(), appEnv.PROFILE_IMAGE_STORAGE_PATH);
  return createLocalProfilePhotoStorage(baseDir);
}
