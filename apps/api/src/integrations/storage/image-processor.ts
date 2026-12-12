import sharp from "sharp";
import { AppError } from "../../utils/api-error";

export const PROFILE_PHOTO_MAX_DIMENSION = 8000;
export const PROFILE_PHOTO_MIN_DIMENSION = 16;
export const PROFILE_PHOTO_OUTPUT_SIZE = 512;
export const PROFILE_PHOTO_MAX_INPUT_PIXELS = 25_000_000;

type SupportedMagicFormat = "jpeg" | "png" | "webp";

export interface ProcessedProfilePhoto {
  buffer: Buffer;
  mimeType: "image/webp";
  width: number;
  height: number;
}

export function detectSupportedImageMagic(buffer: Buffer): SupportedMagicFormat | null {
  if (buffer.length < 12) {
    return null;
  }

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return "jpeg";
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return "png";
  }

  // WebP: "RIFF" <4 bytes size> "WEBP"
  if (
    buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
    buffer.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return "webp";
  }

  return null;
}

export async function processProfilePhoto(
  input: Buffer,
  maxBytes: number
): Promise<ProcessedProfilePhoto> {
  if (!Buffer.isBuffer(input) || input.length === 0) {
    throw new AppError(400, "INVALID_IMAGE", "Select a valid JPG, PNG, or WebP image file.");
  }

  if (input.length > maxBytes) {
    throw new AppError(
      413,
      "FILE_TOO_LARGE",
      `Profile photograph must not exceed ${Math.round(maxBytes / (1024 * 1024))} MB.`
    );
  }

  const magicFormat = detectSupportedImageMagic(input);
  if (!magicFormat) {
    throw new AppError(
      400,
      "INVALID_IMAGE",
      "Unsupported image format. Upload a valid JPG, PNG, or WebP photograph."
    );
  }

  try {
    const pipeline = sharp(input, {
      limitInputPixels: PROFILE_PHOTO_MAX_INPUT_PIXELS,
      failOn: "error"
    });

    const metadata = await pipeline.metadata();
    if (
      !metadata.format ||
      !["jpeg", "png", "webp"].includes(metadata.format) ||
      metadata.format !== magicFormat
    ) {
      throw new AppError(
        400,
        "INVALID_IMAGE",
        "Uploaded file content is not a valid JPG, PNG, or WebP image."
      );
    }

    const width = metadata.width ?? 0;
    const height = metadata.height ?? 0;
    if (width < PROFILE_PHOTO_MIN_DIMENSION || height < PROFILE_PHOTO_MIN_DIMENSION) {
      throw new AppError(
        400,
        "INVALID_IMAGE",
        `Profile photograph must be at least ${PROFILE_PHOTO_MIN_DIMENSION}×${PROFILE_PHOTO_MIN_DIMENSION} pixels.`
      );
    }

    if (width > PROFILE_PHOTO_MAX_DIMENSION || height > PROFILE_PHOTO_MAX_DIMENSION) {
      throw new AppError(
        400,
        "INVALID_IMAGE",
        `Profile photograph dimensions must not exceed ${PROFILE_PHOTO_MAX_DIMENSION}×${PROFILE_PHOTO_MAX_DIMENSION} pixels.`
      );
    }

    // Auto-orient EXIF, crop to a centered square up to 512x512 without upscaling,
    // and re-encode to WebP (stripping all EXIF/XMP/GPS metadata by default).
    const targetSize = Math.min(width, height, PROFILE_PHOTO_OUTPUT_SIZE);
    const { data, info } = await sharp(input, {
      limitInputPixels: PROFILE_PHOTO_MAX_INPUT_PIXELS,
      failOn: "error"
    })
      .rotate()
      .resize(targetSize, targetSize, {
        fit: "cover",
        position: "centre",
        withoutEnlargement: true
      })
      .webp({ quality: 84 })
      .toBuffer({ resolveWithObject: true });

    return {
      buffer: data,
      mimeType: "image/webp",
      width: info.width,
      height: info.height
    };
  } catch (error) {
    if (error instanceof AppError) {
      throw error;
    }
    throw new AppError(
      400,
      "INVALID_IMAGE",
      "The uploaded image could not be decoded. Please upload a valid JPG, PNG, or WebP photograph."
    );
  }
}
