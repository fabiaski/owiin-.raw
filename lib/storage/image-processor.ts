import { ref, uploadBytesResumable, getDownloadURL } from 'firebase/storage';
import JSZip from 'jszip';
import { storage } from '@/lib/firebase/client';
import { validateImageFile } from '@/lib/utils/security';
import type { PhotoRecord, StorageProviderType } from '@/types/platform';

export interface ProcessedPhotoUpload {
  photoId: string;
  originalFilename: string;
  mimeType: string;
  fileSizeBytes: number;
  width: number;
  height: number;
  storageProvider: StorageProviderType;
  usedFallback: boolean;
  storageKeyOriginal: string;
  storageKeyWeb: string;
  storageKeyThumb: string;
  urlOriginal: string;
  urlWeb: string;
  urlThumb: string;
  webBase64: string;
  thumbBase64: string;
}

let firebaseStorageUnavailable = false;

function sanitizeFilename(name: string): string {
  return name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 120);
}

async function loadImageFromFile(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = (err) => {
      URL.revokeObjectURL(objectUrl);
      reject(err);
    };
    img.src = objectUrl;
  });
}

async function renderResizedBlob(
  img: HTMLImageElement,
  maxLongEdge: number,
  quality: number,
  watermarkText?: string
): Promise<Blob> {
  const ratio = Math.min(1, maxLongEdge / Math.max(img.naturalWidth, img.naturalHeight));
  const targetWidth = Math.max(1, Math.round(img.naturalWidth * ratio));
  const targetHeight = Math.max(1, Math.round(img.naturalHeight * ratio));

  const canvas = document.createElement('canvas');
  canvas.width = targetWidth;
  canvas.height = targetHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable');
  ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

  if (watermarkText) {
    const baseFontSize = Math.max(14, Math.round(targetWidth * 0.032));
    const stepX = Math.max(150, Math.round(baseFontSize * 8.5));
    const stepY = Math.max(110, Math.round(baseFontSize * 5.2));
    const diagSpan = Math.hypot(targetWidth, targetHeight);

    ctx.save();
    ctx.translate(targetWidth / 2, targetHeight / 2);
    ctx.rotate((-28 * Math.PI) / 180);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `700 ${baseFontSize}px sans-serif`;

    for (let y = -diagSpan; y <= diagSpan; y += stepY) {
      for (let x = -diagSpan; x <= diagSpan; x += stepX) {
        const offsetX = Math.round(y / stepY) % 2 === 0 ? 0 : stepX / 2;
        ctx.lineWidth = Math.max(2, Math.round(baseFontSize * 0.1));
        ctx.strokeStyle = 'rgba(43, 1, 11, 0.42)';
        ctx.strokeText(watermarkText, x + offsetX, y);
        ctx.fillStyle = 'rgba(255, 231, 234, 0.36)';
        ctx.fillText(watermarkText, x + offsetX, y);
      }
    }
    ctx.restore();

    // Central protective studio stamp
    ctx.save();
    const centerFont = Math.max(18, Math.round(targetWidth * 0.045));
    ctx.font = `700 ${centerFont}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = Math.max(2, Math.round(centerFont * 0.1));
    ctx.strokeStyle = 'rgba(43, 1, 11, 0.55)';
    ctx.strokeText(watermarkText, targetWidth / 2, targetHeight / 2);
    ctx.fillStyle = 'rgba(255, 107, 122, 0.42)';
    ctx.fillText(watermarkText, targetWidth / 2, targetHeight / 2);
    ctx.restore();
  }

  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error('Failed to generate optimized image blob'));
      },
      'image/webp',
      quality
    );
  });
}

async function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const res = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = res.indexOf(',');
      resolve(commaIdx >= 0 ? res.slice(commaIdx + 1) : res);
    };
    reader.onerror = () => reject(reader.error || new Error('Base64 conversion failed'));
    reader.readAsDataURL(blob);
  });
}

async function renderBoundedWebpVariant(
  img: HTMLImageElement,
  tiers: Array<{ edge: number; quality: number }>,
  maxBase64Chars: number,
  watermarkText?: string
): Promise<{ blob: Blob; base64: string }> {
  let lastBlob: Blob | null = null;
  let lastBase64 = '';
  for (const tier of tiers) {
    const blob = await renderResizedBlob(img, tier.edge, tier.quality, watermarkText);
    const b64 = await blobToBase64(blob);
    lastBlob = blob;
    lastBase64 = b64;
    if (b64.length <= maxBase64Chars) {
      return { blob, base64: b64 };
    }
  }
  return {
    blob: lastBlob!,
    base64: lastBase64.slice(0, maxBase64Chars),
  };
}

async function uploadBlobToFirebase(
  path: string,
  blob: Blob,
  onProgress?: (pct: number) => void
): Promise<string> {
  const storageRef = ref(storage, path);
  const task = uploadBytesResumable(storageRef, blob, {
    contentType: blob.type || 'application/octet-stream',
  });

  return new Promise((resolve, reject) => {
    task.on(
      'state_changed',
      (snapshot) => {
        if (onProgress && snapshot.totalBytes > 0) {
          onProgress(Math.round((snapshot.bytesTransferred / snapshot.totalBytes) * 100));
        }
      },
      (err) => reject(err),
      async () => {
        const downloadUrl = await getDownloadURL(task.snapshot.ref);
        resolve(downloadUrl);
      }
    );
  });
}

interface StudioApiUploadResponse {
  storageProvider: StorageProviderType;
  storageKeyOriginal: string;
  storageKeyWeb: string;
  storageKeyThumb: string;
  urlOriginal: string;
  urlWeb: string;
  urlThumb: string;
  error?: string;
}

async function uploadViaStudioApi(params: {
  file: File;
  webBlob: Blob;
  thumbBlob: Blob;
  eventId: string;
  galleryId: string;
  photoId: string;
  idToken: string;
  onProgress?: (pct: number) => void;
}): Promise<StudioApiUploadResponse> {
  const form = new FormData();
  form.append('eventId', params.eventId);
  form.append('galleryId', params.galleryId);
  form.append('photoId', params.photoId);
  form.append('original', params.file, params.file.name);
  form.append('web', params.webBlob, `${params.photoId}.webp`);
  form.append('thumb', params.thumbBlob, `${params.photoId}_thumb.webp`);

  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/upload');
    xhr.setRequestHeader('Authorization', `Bearer ${params.idToken}`);

    xhr.upload.onprogress = (evt) => {
      if (params.onProgress && evt.lengthComputable && evt.total > 0) {
        params.onProgress(Math.min(99, Math.round((evt.loaded / evt.total) * 100)));
      }
    };

    xhr.onload = () => {
      try {
        const parsed = JSON.parse(xhr.responseText || '{}') as StudioApiUploadResponse;
        if (xhr.status >= 200 && xhr.status < 300 && parsed.urlOriginal) {
          if (params.onProgress) params.onProgress(100);
          resolve(parsed);
        } else {
          reject(new Error(parsed.error || `Error de servidor (${xhr.status})`));
        }
      } catch {
        reject(new Error(`Error procesando respuesta (${xhr.status})`));
      }
    };

    xhr.onerror = () => reject(new Error('Error de red al subir la fotografía al servidor.'));
    xhr.send(form);
  });
}

export async function processAndUploadPhoto(params: {
  file: File;
  eventId: string;
  galleryId: string;
  photoId: string;
  idToken?: string;
  watermarkText?: string;
  onProgress?: (pct: number) => void;
}): Promise<ProcessedPhotoUpload> {
  const { file, eventId, galleryId, photoId, idToken, watermarkText, onProgress } = params;
  const validation = validateImageFile(file);
  if (!validation.valid) {
    throw new Error(validation.reason || 'Archivo inválido');
  }

  const safeName = sanitizeFilename(file.name);
  const img = await loadImageFromFile(file);

  const [webVariant, thumbVariant] = await Promise.all([
    renderBoundedWebpVariant(
      img,
      [
        { edge: 1440, quality: 0.8 },
        { edge: 1120, quality: 0.68 },
        { edge: 880, quality: 0.56 },
      ],
      650000,
      watermarkText
    ),
    renderBoundedWebpVariant(
      img,
      [
        { edge: 480, quality: 0.76 },
        { edge: 360, quality: 0.62 },
      ],
      220000,
      watermarkText
    ),
  ]);
  const webBlob = webVariant.blob;
  const thumbBlob = thumbVariant.blob;

  const basePrefix = `events/${eventId}/galleries/${galleryId}`;
  const storageKeyOriginal = `${basePrefix}/originals/${photoId}_${safeName}`;
  const storageKeyWeb = `${basePrefix}/web/${photoId}.webp`;
  const storageKeyThumb = `${basePrefix}/thumbs/${photoId}.webp`;

  if (!firebaseStorageUnavailable) {
    try {
      const [urlOriginal, urlWeb, urlThumb] = await Promise.all([
        uploadBlobToFirebase(storageKeyOriginal, file, onProgress),
        uploadBlobToFirebase(storageKeyWeb, webBlob),
        uploadBlobToFirebase(storageKeyThumb, thumbBlob),
      ]);

      return {
        photoId,
        originalFilename: file.name.slice(0, 255),
        mimeType: (file.type || 'image/jpeg').slice(0, 80),
        fileSizeBytes: file.size,
        width: img.naturalWidth,
        height: img.naturalHeight,
        storageProvider: 'firebase-storage',
        usedFallback: false,
        storageKeyOriginal,
        storageKeyWeb,
        storageKeyThumb,
        urlOriginal,
        urlWeb,
        urlThumb,
        webBase64: webVariant.base64,
        thumbBase64: thumbVariant.base64,
      };
    } catch (storageErr) {
      firebaseStorageUnavailable = true;
      if (!idToken) {
        throw storageErr;
      }
    }
  }

  if (!idToken) {
    throw new Error('Firebase Storage no disponible y falta token de sesión para respaldo.');
  }

  const fallbackRes = await uploadViaStudioApi({
    file,
    webBlob,
    thumbBlob,
    eventId,
    galleryId,
    photoId,
    idToken,
    onProgress,
  });

  return {
    photoId,
    originalFilename: file.name.slice(0, 255),
    mimeType: (file.type || 'image/jpeg').slice(0, 80),
    fileSizeBytes: file.size,
    width: img.naturalWidth,
    height: img.naturalHeight,
    storageProvider: fallbackRes.storageProvider,
    usedFallback: true,
    storageKeyOriginal: fallbackRes.storageKeyOriginal,
    storageKeyWeb: fallbackRes.storageKeyWeb,
    storageKeyThumb: fallbackRes.storageKeyThumb,
    urlOriginal: fallbackRes.urlOriginal,
    urlWeb: fallbackRes.urlWeb,
    urlThumb: fallbackRes.urlThumb,
    webBase64: webVariant.base64,
    thumbBase64: thumbVariant.base64,
  };
}

export async function downloadPhotosAsZip(
  photos: PhotoRecord[],
  zipFilename: string,
  onProgress?: (pct: number) => void
): Promise<number> {
  if (photos.length === 0) return 0;
  const zip = new JSZip();
  const usedNames = new Map<string, number>();
  let packaged = 0;

  for (let i = 0; i < photos.length; i++) {
    const photo = photos[i];
    const sourceUrl = photo.urlOriginal || photo.urlWeb;
    if (!sourceUrl) continue;

    try {
      const response = await fetch(sourceUrl);
      if (!response.ok) continue;
      const blob = await response.blob();

      const baseName = sanitizeFilename(photo.originalFilename || `owiin_${i + 1}.jpg`);
      const count = usedNames.get(baseName) || 0;
      usedNames.set(baseName, count + 1);
      const entryName = count === 0 ? baseName : `${count}_${baseName}`;

      zip.file(entryName, blob);
      packaged++;
    } catch {
      // Skip unreachable entry without aborting the remaining bundle
    }
    if (onProgress) {
      onProgress(Math.round(((i + 1) / photos.length) * 80));
    }
  }

  if (packaged === 0) {
    throw new Error('No se pudieron descargar los archivos para crear el ZIP.');
  }

  const zipBlob = await zip.generateAsync(
    { type: 'blob', compression: 'DEFLATE', compressionOptions: { level: 6 } },
    (meta) => {
      if (onProgress) {
        onProgress(80 + Math.round(meta.percent * 0.2));
      }
    }
  );

  const objectUrl = URL.createObjectURL(zipBlob);
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = zipFilename.endsWith('.zip') ? zipFilename : `${zipFilename}.zip`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(objectUrl);
  return packaged;
}
