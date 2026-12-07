/**
 * ============================================================================
 * MicroLedger Product Image Processing & Storage Adapter
 * ============================================================================
 *
 * PURPOSE:
 * Validates uploaded product images by file magic bytes, enforces dimension and
 * byte limits, safely strips metadata and re-encodes into normalized WebP using sharp,
 * and abstracts persistence between a persistent local filesystem data directory
 * (`PRODUCT_IMAGES_DIR`) and an in-memory map for automated CI test runs.
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { config } from '../../config/env.js';
import { HttpError } from '../../utils/http-error.js';

/**
 * Maximum permissible raw upload size in bytes (2 MB).
 */
export const MAX_IMAGE_BYTES = 2 * 1024 * 1024;

/**
 * Maximum permissible width or height in pixels for uploaded images.
 */
export const MAX_IMAGE_DIMENSION = 4096;

/**
 * Maximum pixel count accepted by sharp before refusing decompression.
 */
const MAX_INPUT_PIXELS = MAX_IMAGE_DIMENSION * MAX_IMAGE_DIMENSION;

/**
 * Output bounding square dimension in pixels for normalized catalog images.
 */
const TARGET_IMAGE_SIZE = 800;

/**
 * Strict safe key format preventing directory traversal or malformed characters.
 */
export const SAFE_IMAGE_KEY_REGEX = /^[a-zA-Z0-9_-]{1,120}\.webp$/;

/**
 * Ephemeral in-memory image store used strictly when IMAGE_STORAGE_DRIVER=memory (CI/tests).
 */
const memoryImageStore = new Map();

/**
 * Inspects file header magic bytes to determine whether a buffer is JPEG, PNG, or WebP.
 * Rejects SVG, HTML, text, and non-image formats cleanly.
 *
 * @param {Buffer} buffer - Raw uploaded binary buffer.
 * @returns {'jpeg'|'png'|'webp'|null} Detected safe format or null if unsupported.
 */
export function detectImageFormat(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 12) {
    return null;
  }

  // JPEG signature: FF D8 FF
  const isJpeg = buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  if (isJpeg) {
    return 'jpeg';
  }

  // PNG signature: 89 50 4E 47 0D 0A 1A 0A
  const isPng =
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a;
  if (isPng) {
    return 'png';
  }

  // WebP signature: "RIFF" at 0..3 and "WEBP" at 8..11
  const riffHeader = buffer.subarray(0, 4).toString('ascii');
  const webpMarker = buffer.subarray(8, 12).toString('ascii');
  if (riffHeader === 'RIFF' && webpMarker === 'WEBP') {
    return 'webp';
  }

  return null;
}

/**
 * Validates raw uploaded image bytes and safely re-encodes to normalized WebP,
 * enforcing pixel bounds and stripping EXIF/XMP/ICC metadata.
 *
 * @param {Buffer} rawBuffer - Raw multipart upload buffer.
 * @returns {Promise<{ buffer: Buffer, width: number, height: number, size: number }>}
 * @throws {HttpError} 415 IMAGE_FILE_TYPE or 413 IMAGE_LIMIT_EXCEEDED.
 */
export async function sanitizeAndEncodeProductImage(rawBuffer) {
  if (!Buffer.isBuffer(rawBuffer) || rawBuffer.length === 0) {
    throw new HttpError(415, 'IMAGE_FILE_TYPE', 'Upload a valid JPEG, PNG, or WebP image.');
  }

  if (rawBuffer.length > MAX_IMAGE_BYTES) {
    throw new HttpError(413, 'IMAGE_LIMIT_EXCEEDED', 'Product image may not exceed 2 MB.');
  }

  const detectedFormat = detectImageFormat(rawBuffer);
  if (!detectedFormat) {
    throw new HttpError(
      415,
      'IMAGE_FILE_TYPE',
      'Only valid JPEG, PNG, and WebP images are supported.'
    );
  }

  let metadata;
  try {
    const inspector = sharp(rawBuffer, { limitInputPixels: MAX_INPUT_PIXELS });
    metadata = await inspector.metadata();
  } catch (error) {
    const isPixelLimit =
      typeof error?.message === 'string' &&
      error.message.toLowerCase().includes('pixel limit');

    if (isPixelLimit) {
      throw new HttpError(
        413,
        'IMAGE_LIMIT_EXCEEDED',
        `Image dimensions may not exceed ${MAX_IMAGE_DIMENSION} x ${MAX_IMAGE_DIMENSION} pixels.`
      );
    }

    throw new HttpError(415, 'IMAGE_FILE_TYPE', 'The uploaded image file is corrupted or invalid.');
  }

  const formatAllowed = ['jpeg', 'png', 'webp'].includes(metadata.format);
  if (!formatAllowed || !metadata.width || !metadata.height) {
    throw new HttpError(
      415,
      'IMAGE_FILE_TYPE',
      'Only valid JPEG, PNG, and WebP images are supported.'
    );
  }

  if (metadata.width > MAX_IMAGE_DIMENSION || metadata.height > MAX_IMAGE_DIMENSION) {
    throw new HttpError(
      413,
      'IMAGE_LIMIT_EXCEEDED',
      `Image dimensions may not exceed ${MAX_IMAGE_DIMENSION} x ${MAX_IMAGE_DIMENSION} pixels.`
    );
  }

  try {
    // Auto-orient according to EXIF tag before stripping all metadata and converting to WebP
    const processed = await sharp(rawBuffer, { limitInputPixels: MAX_INPUT_PIXELS })
      .rotate()
      .resize({
        width: TARGET_IMAGE_SIZE,
        height: TARGET_IMAGE_SIZE,
        fit: 'inside',
        withoutEnlargement: true,
      })
      .webp({ quality: 82 })
      .toBuffer({ resolveWithObject: true });

    return {
      buffer: processed.data,
      width: processed.info.width,
      height: processed.info.height,
      size: processed.info.size,
    };
  } catch {
    throw new HttpError(415, 'IMAGE_FILE_TYPE', 'Could not process the uploaded image file.');
  }
}

/**
 * Validates an image asset key against strict naming constraints and resolves
 * its local storage file path when using the local persistent directory driver.
 *
 * @param {string} imageKey - Safe image key ending in `.webp`.
 * @returns {string} Absolute normalized path inside PRODUCT_IMAGES_DIR.
 * @throws {HttpError} 404 NOT_FOUND if key format is invalid.
 */
export function resolveLocalImagePath(imageKey) {
  if (typeof imageKey !== 'string' || !SAFE_IMAGE_KEY_REGEX.test(imageKey)) {
    throw new HttpError(404, 'NOT_FOUND', 'Product image not found.');
  }

  const rootDir = path.resolve(config.PRODUCT_IMAGES_DIR);
  const fullPath = path.resolve(rootDir, imageKey);
  if (!fullPath.startsWith(`${rootDir}${path.sep}`)) {
    throw new HttpError(404, 'NOT_FOUND', 'Product image not found.');
  }

  return fullPath;
}

/**
 * Builds the API URL path used by frontend components to load a product image.
 *
 * @param {string|null} imageKey - Stored product image key.
 * @returns {string|null} API image route path or null if product has no image.
 */
export function buildProductImageUrl(imageKey) {
  if (!imageKey || !SAFE_IMAGE_KEY_REGEX.test(imageKey)) {
    return null;
  }
  return `/api/v1/products/images/${encodeURIComponent(imageKey)}`;
}

/**
 * Persists a processed WebP image buffer using the configured storage driver.
 *
 * @param {string} imageKey - Safe unique image filename ending in `.webp`.
 * @param {Buffer} buffer - Encoded WebP bytes.
 * @returns {Promise<void>} Resolves once written.
 */
export async function saveProductImageBinary(imageKey, buffer) {
  if (!SAFE_IMAGE_KEY_REGEX.test(imageKey)) {
    throw new Error(`Invalid product image key: ${imageKey}`);
  }

  if (config.IMAGE_STORAGE_DRIVER === 'memory') {
    memoryImageStore.set(imageKey, Buffer.from(buffer));
    return;
  }

  const targetPath = resolveLocalImagePath(imageKey);
  const targetDir = path.dirname(targetPath);
  await fs.mkdir(targetDir, { recursive: true, mode: 0o750 });
  await fs.writeFile(targetPath, buffer, { mode: 0o640 });
}

/**
 * Reads a stored WebP image buffer by key from the configured storage driver.
 *
 * @param {string} imageKey - Safe unique image filename ending in `.webp`.
 * @returns {Promise<Buffer|null>} Stored image buffer or null if missing.
 */
export async function readProductImageBinary(imageKey) {
  if (!SAFE_IMAGE_KEY_REGEX.test(imageKey)) {
    return null;
  }

  if (config.IMAGE_STORAGE_DRIVER === 'memory') {
    return memoryImageStore.get(imageKey) ?? null;
  }

  const targetPath = resolveLocalImagePath(imageKey);
  try {
    return await fs.readFile(targetPath);
  } catch (error) {
    if (error.code === 'ENOENT') {
      return null;
    }
    throw error;
  }
}

/**
 * Deletes an unused or replaced product image binary from storage.
 * Missing files are ignored cleanly so cleanup never masks primary operations.
 *
 * @param {string|null} imageKey - Safe image key to delete.
 * @returns {Promise<void>} Resolves when deletion attempt finishes.
 */
export async function deleteProductImageBinary(imageKey) {
  if (!imageKey || !SAFE_IMAGE_KEY_REGEX.test(imageKey)) {
    return;
  }

  if (config.IMAGE_STORAGE_DRIVER === 'memory') {
    memoryImageStore.delete(imageKey);
    return;
  }

  const targetPath = resolveLocalImagePath(imageKey);
  await fs.rm(targetPath, { force: true }).catch(() => {});
}
