import fs from 'node:fs/promises';
import path from 'node:path';
import { NextRequest, NextResponse } from 'next/server';
import firebaseConfig from '@/firebase-applet-config.json';
import {
  getUploadsRootDir,
  isSafeIdSegment,
  sanitizeUploadFilename,
} from '@/lib/storage/studio-disk';

const MAX_BYTES = 50 * 1024 * 1024;
const ALLOWED_EXTENSIONS = new Set(['jpg', 'jpeg', 'png', 'webp', 'heic', 'heif']);
const BOOTSTRAP_ADMIN_EMAIL = 'fabiaski13@gmail.com';

interface LookupResponse {
  users?: Array<{
    localId?: string;
    email?: string;
    emailVerified?: boolean;
  }>;
}

interface FirestoreDocResponse {
  fields?: Record<
    string,
    {
      stringValue?: string;
      booleanValue?: boolean;
    }
  >;
}

async function verifyStudioUploaderToken(
  idToken: string,
  galleryId: string
): Promise<{ uid: string; email: string; role: 'admin' | 'photographer' } | null> {
  const res = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(firebaseConfig.apiKey)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idToken }),
      cache: 'no-store',
    }
  );
  if (!res.ok) return null;
  const data = (await res.json()) as LookupResponse;
  const user = data.users?.[0];
  if (!user?.localId || !user?.email || !user.emailVerified) return null;

  const email = user.email.toLowerCase();
  if (email === BOOTSTRAP_ADMIN_EMAIL) {
    return { uid: user.localId, email, role: 'admin' };
  }

  const dbId = firebaseConfig.firestoreDatabaseId || '(default)';
  const baseDocUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(firebaseConfig.projectId)}/databases/${encodeURIComponent(dbId)}/documents`;

  // Check active photographer session + gallery assignment
  const sessionRes = await fetch(
    `${baseDocUrl}/photographerSessions/${encodeURIComponent(user.localId)}`,
    {
      headers: { Authorization: `Bearer ${idToken}` },
      cache: 'no-store',
    }
  );
  if (!sessionRes.ok) return null;
  const sessionJson = (await sessionRes.json()) as FirestoreDocResponse;
  const isSessionActive = sessionJson.fields?.isActive?.booleanValue === true;
  const sessionEmail = (sessionJson.fields?.email?.stringValue || '').toLowerCase();
  const photographerId = sessionJson.fields?.photographerId?.stringValue || '';
  if (!isSessionActive || sessionEmail !== email || !isSafeIdSegment(photographerId)) {
    return null;
  }

  const photographerRes = await fetch(
    `${baseDocUrl}/photographers/${encodeURIComponent(photographerId)}`,
    {
      headers: { Authorization: `Bearer ${idToken}` },
      cache: 'no-store',
    }
  );
  if (!photographerRes.ok) return null;
  const photographerJson = (await photographerRes.json()) as FirestoreDocResponse;
  if (
    photographerJson.fields?.isActive?.booleanValue !== true ||
    (photographerJson.fields?.email?.stringValue || '').toLowerCase() !== email
  ) {
    return null;
  }

  // Verify gallery exists if uploading to a private event gallery
  if (isSafeIdSegment(galleryId) && galleryId !== 'public') {
    const galleryRes = await fetch(`${baseDocUrl}/galleries/${encodeURIComponent(galleryId)}`, {
      headers: { Authorization: `Bearer ${idToken}` },
      cache: 'no-store',
    });
    if (!galleryRes.ok) return null;
  }

  return { uid: user.localId, email, role: 'photographer' };
}

export async function POST(req: NextRequest) {
  try {
    const authHeader = req.headers.get('authorization') || '';
    const tokenMatch = /^Bearer\s+(.+)$/i.exec(authHeader);
    if (!tokenMatch) {
      return NextResponse.json({ error: 'Token de autenticación requerido.' }, { status: 401 });
    }

    const form = await req.formData();
    const eventId = String(form.get('eventId') || '');
    const galleryId = String(form.get('galleryId') || '');
    const photoId = String(form.get('photoId') || '');
    const originalFile = form.get('original');
    const webFile = form.get('web');
    const thumbFile = form.get('thumb');

    if (!isSafeIdSegment(eventId) || !isSafeIdSegment(galleryId) || !isSafeIdSegment(photoId)) {
      return NextResponse.json({ error: 'Identificadores de galería inválidos.' }, { status: 400 });
    }

    const verifiedUploader = await verifyStudioUploaderToken(tokenMatch[1], galleryId);
    if (!verifiedUploader) {
      return NextResponse.json(
        { error: 'Solo administradores o fotógrafos activos asignados pueden subir archivos.' },
        { status: 403 }
      );
    }

    if (!(originalFile instanceof File) || !(webFile instanceof File) || !(thumbFile instanceof File)) {
      return NextResponse.json({ error: 'Faltan variantes de imagen (original, web o thumb).' }, { status: 400 });
    }

    if (originalFile.size <= 0 || originalFile.size > MAX_BYTES) {
      return NextResponse.json({ error: 'Archivo fuera del límite permitido (50 MB).' }, { status: 400 });
    }

    const ext = originalFile.name.split('.').pop()?.toLowerCase() || '';
    if (!ALLOWED_EXTENSIONS.has(ext)) {
      return NextResponse.json({ error: 'Extensión de archivo no permitida.' }, { status: 400 });
    }

    const safeName = sanitizeUploadFilename(originalFile.name);
    const rootDir = await getUploadsRootDir();
    const baseRel = path.posix.join('events', eventId, 'galleries', galleryId);
    const relOriginal = path.posix.join(baseRel, 'originals', `${photoId}_${safeName}`);
    const relWeb = path.posix.join(baseRel, 'web', `${photoId}.webp`);
    const relThumb = path.posix.join(baseRel, 'thumbs', `${photoId}.webp`);

    const absOriginal = path.join(rootDir, relOriginal);
    const absWeb = path.join(rootDir, relWeb);
    const absThumb = path.join(rootDir, relThumb);

    await Promise.all([
      fs.mkdir(path.dirname(absOriginal), { recursive: true }),
      fs.mkdir(path.dirname(absWeb), { recursive: true }),
      fs.mkdir(path.dirname(absThumb), { recursive: true }),
    ]);

    const [origBuf, webBuf, thumbBuf] = await Promise.all([
      originalFile.arrayBuffer().then((b) => Buffer.from(b)),
      webFile.arrayBuffer().then((b) => Buffer.from(b)),
      thumbFile.arrayBuffer().then((b) => Buffer.from(b)),
    ]);

    await Promise.all([
      fs.writeFile(absOriginal, origBuf),
      fs.writeFile(absWeb, webBuf),
      fs.writeFile(absThumb, thumbBuf),
    ]);

    return NextResponse.json({
      storageProvider: 'local-asset',
      storageKeyOriginal: relOriginal,
      storageKeyWeb: relWeb,
      storageKeyThumb: relThumb,
      urlOriginal: `/api/uploads/${relOriginal}`,
      urlWeb: `/api/uploads/${relWeb}`,
      urlThumb: `/api/uploads/${relThumb}`,
    });
  } catch (err) {
    console.error('Studio upload error:', err);
    return NextResponse.json(
      { error: 'Error al guardar las variantes de imagen en el servidor.' },
      { status: 500 }
    );
  }
}
