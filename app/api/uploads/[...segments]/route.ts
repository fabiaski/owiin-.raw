import fs from 'node:fs/promises';
import path from 'node:path';
import { NextRequest, NextResponse } from 'next/server';
import firebaseConfig from '@/firebase-applet-config.json';
import {
  getUploadsRootDir,
  isSafeFileSegment,
  isSafeIdSegment,
} from '@/lib/storage/studio-disk';

const MIME_BY_EXT: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  heic: 'image/heic',
  heif: 'image/heif',
};

interface FirestorePhotoBlobResponse {
  fields?: {
    webBase64?: { stringValue?: string };
    thumbBase64?: { stringValue?: string };
    mimeType?: { stringValue?: string };
  };
}

async function fetchPersistentPhotoVariant(
  segments: string[]
): Promise<{ buffer: Buffer; mimeType: string } | null> {
  // Expected path: events/{eventId}/galleries/{galleryId}/{web|thumbs}/{photoId}.webp
  if (segments.length < 6) return null;
  const variant = segments[4];
  const filename = segments[5];
  if (variant !== 'web' && variant !== 'thumbs') return null;
  if (!filename.endsWith('.webp')) return null;

  const photoId = filename.slice(0, -5);
  if (!isSafeIdSegment(photoId)) return null;

  const dbId = firebaseConfig.firestoreDatabaseId || '(default)';
  const docUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(firebaseConfig.projectId)}/databases/${encodeURIComponent(dbId)}/documents/photoBlobs/${encodeURIComponent(photoId)}`;

  try {
    const res = await fetch(docUrl, { cache: 'no-store' });
    if (!res.ok) return null;
    const json = (await res.json()) as FirestorePhotoBlobResponse;
    const base64Str =
      variant === 'thumbs'
        ? json.fields?.thumbBase64?.stringValue
        : json.fields?.webBase64?.stringValue;
    if (!base64Str) return null;
    return {
      buffer: Buffer.from(base64Str, 'base64'),
      mimeType: json.fields?.mimeType?.stringValue || 'image/webp',
    };
  } catch {
    return null;
  }
}

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ segments: string[] }> }
) {
  try {
    const { segments } = await context.params;
    if (!Array.isArray(segments) || segments.length === 0 || segments.length > 10) {
      return NextResponse.json({ error: 'Ruta inválida.' }, { status: 400 });
    }

    for (const seg of segments) {
      if (!isSafeFileSegment(seg)) {
        return NextResponse.json({ error: 'Segmento de ruta no permitido.' }, { status: 400 });
      }
    }

    const rootDir = await getUploadsRootDir();
    const resolvedRoot = path.resolve(rootDir);
    const targetPath = path.resolve(rootDir, ...segments);

    if (!targetPath.startsWith(resolvedRoot + path.sep)) {
      return NextResponse.json({ error: 'Acceso denegado.' }, { status: 403 });
    }

    try {
      const fileBuffer = await fs.readFile(targetPath);
      const ext = path.extname(targetPath).slice(1).toLowerCase();
      const contentType = MIME_BY_EXT[ext] || 'application/octet-stream';

      return new NextResponse(fileBuffer, {
        status: 200,
        headers: {
          'Content-Type': contentType,
          'Cache-Control': 'public, max-age=31536000, immutable',
        },
      });
    } catch {
      const restored = await fetchPersistentPhotoVariant(segments);
      if (!restored) {
        return NextResponse.json({ error: 'Archivo no encontrado.' }, { status: 404 });
      }

      // Re-hydrate local disk cache silently for subsequent requests
      void fs
        .mkdir(path.dirname(targetPath), { recursive: true })
        .then(() => fs.writeFile(targetPath, restored.buffer))
        .catch(() => null);

      return new NextResponse(new Uint8Array(restored.buffer), {
        status: 200,
        headers: {
          'Content-Type': restored.mimeType,
          'Cache-Control': 'public, max-age=31536000, immutable',
        },
      });
    }
  } catch {
    return NextResponse.json({ error: 'Archivo no encontrado.' }, { status: 404 });
  }
}
