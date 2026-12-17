const ALLOWED_IMAGE_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
]);

const MAX_IMAGE_FILE_BYTES = 50 * 1024 * 1024; // 50 MB per original file

export function generateRandomToken(byteLength = 16): string {
  const bytes = new Uint8Array(byteLength);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export async function hashPin(pin: string, salt: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(`owiin.raw:${salt}:${pin}`);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

export async function hashPhotographerEmail(email: string): Promise<string> {
  const clean = email.trim().toLowerCase();
  const encoder = new TextEncoder();
  const data = encoder.encode(`owiin.raw:photographer:${clean}`);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

export async function verifyGalleryPin(params: {
  enteredPin: string;
  salt: string;
  storedHash?: string;
  fallbackAccessCode?: string;
}): Promise<boolean> {
  const clean = params.enteredPin.trim();
  if (!clean) return false;
  if (params.storedHash) {
    const computed = await hashPin(clean, params.salt);
    return computed === params.storedHash;
  }
  return Boolean(params.fallbackAccessCode && clean === params.fallbackAccessCode);
}

export function validateImageFile(file: File): { valid: boolean; reason?: string } {
  const mime = (file.type || '').toLowerCase();
  const ext = file.name.split('.').pop()?.toLowerCase() || '';
  const validExt = ['jpg', 'jpeg', 'png', 'webp', 'heic', 'heif'].includes(ext);

  if (!ALLOWED_IMAGE_MIME_TYPES.has(mime) && !validExt) {
    return {
      valid: false,
      reason: `Formato no permitido (${file.name}). Usa JPG, PNG, WebP o HEIC.`,
    };
  }
  if (file.size <= 0 || file.size > MAX_IMAGE_FILE_BYTES) {
    return {
      valid: false,
      reason: `Tamaño inválido en ${file.name}. Máximo permitido: 50 MB por fotografía.`,
    };
  }
  return { valid: true };
}
