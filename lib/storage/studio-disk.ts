import fs from 'node:fs/promises';
import path from 'node:path';

let cachedUploadsRoot: string | null = null;

export async function getUploadsRootDir(): Promise<string> {
  if (cachedUploadsRoot) return cachedUploadsRoot;

  const preferred = path.join(process.cwd(), '.owiin_uploads');
  try {
    await fs.mkdir(preferred, { recursive: true });
    cachedUploadsRoot = preferred;
    return preferred;
  } catch {
    const fallback = path.join('/tmp', 'owiin_uploads');
    await fs.mkdir(fallback, { recursive: true });
    cachedUploadsRoot = fallback;
    return fallback;
  }
}

export function isSafeIdSegment(value: string): boolean {
  return /^[a-zA-Z0-9_-]{1,128}$/.test(value);
}

export function isSafeFileSegment(value: string): boolean {
  return (
    value.length >= 1 &&
    value.length <= 200 &&
    !value.includes('..') &&
    /^[a-zA-Z0-9._-]+$/.test(value)
  );
}

export function sanitizeUploadFilename(name: string): string {
  const cleaned = name.replace(/[^a-zA-Z0-9._-]/g, '_').replace(/\.{2,}/g, '.');
  return (cleaned || 'photo.jpg').slice(0, 120);
}
