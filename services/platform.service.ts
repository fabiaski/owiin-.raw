import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  limit,
  serverTimestamp,
  writeBatch,
  increment,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { db } from '@/lib/firebase/client';
import { handleFirestoreError, OperationType } from '@/lib/firebase/errors';
import {
  ADMIN_BOOTSTRAPPED_EMAIL,
  type ClientRecord,
  type PhotographerRecord,
  type EventRecord,
  type EventStatusCode,
  type EventType,
  type GalleryRecord,
  type GalleryType,
  type PhotoRecord,
  type SelectionRecord,
  type CommentRecord,
  type CommentReplyRecord,
  type NotificationRecord,
  type FinalDeliveryRecord,
  type PortfolioPhoto,
  type StorageProviderType,
  type GuestGalleryRecord,
  type GuestPhotoRecord,
  type GuestSelectionRecord,
  type GuestCommentRecord,
} from '@/types/platform';
import { DEFAULT_PORTFOLIO_PHOTOS, SAMPLE_GALLERY_ASSET_URLS } from '@/lib/portfolio-data';
import { generateRandomToken, hashPhotographerEmail, hashPin } from '@/lib/utils/security';

function makeSafeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now().toString(36)}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

export function toSlug(input: string): string {
  const normalized = input
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 100);
  return normalized || `item-${Date.now().toString(36)}`;
}

function trunc(val: string, max: number): string {
  return val.trim().slice(0, max);
}

function extractRecordTimestampMs(record: {
  id: string;
  createdAt?: unknown;
  deliveredAt?: unknown;
}): number {
  const raw = record.createdAt ?? record.deliveredAt;
  if (typeof raw === 'number') return raw;
  if (raw && typeof raw === 'object') {
    if ('toMillis' in raw && typeof (raw as { toMillis?: unknown }).toMillis === 'function') {
      return (raw as { toMillis: () => number }).toMillis();
    }
    if ('seconds' in raw && typeof (raw as { seconds?: unknown }).seconds === 'number') {
      return (raw as { seconds: number }).seconds * 1000;
    }
  }
  const parts = record.id.split('_');
  if (parts.length >= 2) {
    const parsed = parseInt(parts[1], 36);
    if (!Number.isNaN(parsed) && parsed > 1_000_000_000_000) return parsed;
  }
  return 0;
}

function sortNewestFirst<
  T extends { id: string; createdAt?: unknown; deliveredAt?: unknown },
>(items: T[]): T[] {
  return [...items].sort((a, b) => extractRecordTimestampMs(b) - extractRecordTimestampMs(a));
}

export async function ensureAdminRecord(user: User): Promise<boolean> {
  if (!user.emailVerified || !user.email) return false;
  if (user.email.trim().toLowerCase() !== ADMIN_BOOTSTRAPPED_EMAIL) {
    return false;
  }
  const adminDocRef = doc(db, 'admins', user.uid);
  try {
    const snap = await getDoc(adminDocRef);
    if (snap.exists()) return true;
    await setDoc(adminDocRef, {
      uid: user.uid,
      name: trunc(user.displayName || 'owiin.raw Admin', 120),
      email: ADMIN_BOOTSTRAPPED_EMAIL,
      role: 'owner',
      createdAt: serverTimestamp(),
    });
    return true;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `admins/${user.uid}`);
  }
}

export async function hasAdminCreatedClientRecord(user: User): Promise<boolean> {
  if (!user.emailVerified || !user.email) return false;
  const cleanEmail = user.email.trim().toLowerCase();
  try {
    const q = query(
      collection(db, 'clients'),
      where('email', '==', cleanEmail),
      limit(1)
    );
    const snap = await getDocs(q);
    return !snap.empty;
  } catch {
    return false;
  }
}

export async function listPublicPortfolioItems(): Promise<PortfolioPhoto[]> {
  try {
    const q = query(collection(db, 'portfolioItems'), limit(60));
    const snap = await getDocs(q);
    if (snap.empty) return DEFAULT_PORTFOLIO_PHOTOS;
    const items = snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        titleEs: String(data.titleEs || ''),
        titleEn: String(data.titleEn || ''),
        category: (data.category as EventType) || 'bodas',
        location: String(data.location || ''),
        year: String(data.year || '2026'),
        cameraSpec: String(data.cameraSpec || ''),
        imageUrl: String(data.imageUrl || ''),
        aspectRatio: (data.aspectRatio as '16:9' | '4:3' | '3:4') || '4:3',
        featured: Boolean(data.featured),
        sortOrder: Number(data.sortOrder ?? 0),
      };
    });
    return items.sort((a, b) => a.sortOrder - b.sortOrder);
  } catch {
    return DEFAULT_PORTFOLIO_PHOTOS;
  }
}

export async function listStudioPortfolioState(): Promise<{
  items: PortfolioPhoto[];
  isSeeded: boolean;
}> {
  try {
    const q = query(collection(db, 'portfolioItems'), limit(60));
    const snap = await getDocs(q);
    if (snap.empty) {
      return { items: DEFAULT_PORTFOLIO_PHOTOS, isSeeded: false };
    }
    const items = snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: d.id,
          titleEs: String(data.titleEs || ''),
          titleEn: String(data.titleEn || ''),
          category: (data.category as EventType) || 'bodas',
          location: String(data.location || ''),
          year: String(data.year || '2026'),
          cameraSpec: String(data.cameraSpec || ''),
          imageUrl: String(data.imageUrl || ''),
          aspectRatio: (data.aspectRatio as '16:9' | '4:3' | '3:4') || '4:3',
          featured: Boolean(data.featured),
          sortOrder: Number(data.sortOrder ?? 0),
        };
      })
      .sort((a, b) => a.sortOrder - b.sortOrder);
    return { items, isSeeded: true };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'portfolioItems');
  }
}

export async function seedDefaultPortfolioItems(adminUid: string): Promise<PortfolioPhoto[]> {
  try {
    const existing = await getDocs(query(collection(db, 'portfolioItems'), limit(1)));
    if (!existing.empty) {
      const state = await listStudioPortfolioState();
      return state.items;
    }
    const batch = writeBatch(db);
    const created: PortfolioPhoto[] = [];
    for (let i = 0; i < DEFAULT_PORTFOLIO_PHOTOS.length; i++) {
      const item = DEFAULT_PORTFOLIO_PHOTOS[i];
      const safeId = `port_starter_${i + 1}`;
      const payload = {
        titleEs: trunc(item.titleEs, 140),
        titleEn: trunc(item.titleEn, 140),
        category: item.category,
        location: trunc(item.location, 120),
        year: trunc(item.year, 10),
        cameraSpec: trunc(item.cameraSpec, 120),
        imageUrl: trunc(item.imageUrl, 1200),
        aspectRatio: item.aspectRatio,
        featured: Boolean(item.featured),
        sortOrder: i + 1,
        adminUid,
        createdAt: serverTimestamp(),
      };
      batch.set(doc(db, 'portfolioItems', safeId), payload);
      created.push({ ...item, id: safeId, sortOrder: i + 1 });
    }
    await batch.commit();
    return created;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'portfolioItems/seed');
  }
}

export async function createPortfolioItem(params: {
  id?: string;
  titleEs: string;
  titleEn?: string;
  category: EventType;
  location: string;
  year: string;
  cameraSpec: string;
  imageUrl: string;
  aspectRatio: '16:9' | '4:3' | '3:4';
  featured: boolean;
  sortOrder: number;
  adminUid: string;
  photographerEmail?: string;
  webBase64?: string;
  thumbBase64?: string;
}): Promise<PortfolioPhoto> {
  const id = params.id && /^[a-zA-Z0-9_-]{1,128}$/.test(params.id) ? params.id : makeSafeId('port');
  const titleEs = trunc(params.titleEs || 'Fotografía Editorial', 140);
  const titleEn = trunc(params.titleEn || titleEs, 140);
  const payload = {
    titleEs,
    titleEn,
    category: params.category,
    location: trunc(params.location || 'Colombia', 120),
    year: trunc(params.year || '2026', 10),
    cameraSpec: trunc(params.cameraSpec || 'owiin.raw Studio', 120),
    imageUrl: trunc(params.imageUrl, 1200),
    aspectRatio: params.aspectRatio,
    featured: Boolean(params.featured),
    sortOrder: Math.max(0, Math.round(params.sortOrder || 0)),
    adminUid: params.adminUid,
    createdAt: serverTimestamp(),
  };

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'portfolioItems', id), payload);
    if (params.webBase64 && params.thumbBase64) {
      batch.set(doc(db, 'photoBlobs', id), {
        photoId: id,
        galleryId: 'public',
        eventId: 'portfolio',
        adminUid: params.adminUid,
        photographerEmail: trunc((params.photographerEmail || '').toLowerCase(), 200),
        webBase64: params.webBase64.slice(0, 700000),
        thumbBase64: params.thumbBase64.slice(0, 250000),
        mimeType: 'image/webp',
        createdAt: serverTimestamp(),
      });
    }
    await batch.commit();
    return {
      id,
      titleEs: payload.titleEs,
      titleEn: payload.titleEn,
      category: payload.category,
      location: payload.location,
      year: payload.year,
      cameraSpec: payload.cameraSpec,
      imageUrl: payload.imageUrl,
      aspectRatio: payload.aspectRatio,
      featured: payload.featured,
      sortOrder: payload.sortOrder,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `portfolioItems/${id}`);
  }
}

export async function updatePortfolioItem(
  item: PortfolioPhoto,
  updates: Partial<Omit<PortfolioPhoto, 'id'>>,
  blobUpload?: {
    blobId: string;
    adminUid: string;
    photographerEmail?: string;
    webBase64: string;
    thumbBase64: string;
  }
): Promise<void> {
  const cleanUpdates = {
    titleEs: trunc(updates.titleEs ?? item.titleEs, 140),
    titleEn: trunc(updates.titleEn ?? updates.titleEs ?? item.titleEn, 140),
    category: updates.category ?? item.category,
    location: trunc((updates.location ?? item.location) || 'Colombia', 120),
    year: trunc((updates.year ?? item.year) || '2026', 10),
    cameraSpec: trunc((updates.cameraSpec ?? item.cameraSpec) || 'owiin.raw Studio', 120),
    imageUrl: trunc(updates.imageUrl ?? item.imageUrl, 1200),
    aspectRatio: updates.aspectRatio ?? item.aspectRatio,
    featured: updates.featured ?? item.featured,
    sortOrder: Math.max(0, Math.round(updates.sortOrder ?? item.sortOrder)),
  };

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'portfolioItems', item.id), cleanUpdates);
    if (blobUpload && blobUpload.webBase64 && blobUpload.thumbBase64) {
      batch.set(doc(db, 'photoBlobs', blobUpload.blobId), {
        photoId: blobUpload.blobId,
        galleryId: 'public',
        eventId: 'portfolio',
        adminUid: blobUpload.adminUid,
        photographerEmail: trunc((blobUpload.photographerEmail || '').toLowerCase(), 200),
        webBase64: blobUpload.webBase64.slice(0, 700000),
        thumbBase64: blobUpload.thumbBase64.slice(0, 250000),
        mimeType: 'image/webp',
        createdAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `portfolioItems/${item.id}`);
  }
}

export async function deletePortfolioItem(item: PortfolioPhoto): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'portfolioItems', item.id));
    const match = /\/api\/uploads\/events\/portfolio\/galleries\/public\/web\/([a-zA-Z0-9_-]+)\.webp$/.exec(
      item.imageUrl
    );
    if (match?.[1]) {
      batch.delete(doc(db, 'photoBlobs', match[1]));
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `portfolioItems/${item.id}`);
  }
}

export async function listClients(isAdmin: boolean, userEmail: string): Promise<ClientRecord[]> {
  try {
    const q = isAdmin
      ? query(collection(db, 'clients'), limit(50))
      : query(collection(db, 'clients'), where('email', '==', userEmail), limit(20));
    const snap = await getDocs(q);
    return sortNewestFirst(
      snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ClientRecord, 'id'>) }))
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'clients');
  }
}

export async function createClient(params: {
  fullName: string;
  email: string;
  phone: string;
  notes: string;
  adminUid: string;
}): Promise<ClientRecord> {
  const id = makeSafeId('cli');
  const payload = {
    fullName: trunc(params.fullName, 120),
    email: trunc(params.email.toLowerCase(), 200),
    phone: trunc(params.phone, 40),
    notes: trunc(params.notes, 1000),
    createdByUid: params.adminUid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, 'clients', id), payload);
    return { id, ...payload };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `clients/${id}`);
  }
}

export async function deleteClientRecord(clientId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'clients', clientId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `clients/${clientId}`);
  }
}

export async function listPhotographers(): Promise<PhotographerRecord[]> {
  try {
    const snap = await getDocs(query(collection(db, 'photographers'), limit(50)));
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PhotographerRecord, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'photographers');
  }
}

export async function createPhotographer(params: {
  fullName: string;
  email: string;
  phone: string;
  specialty: string;
  adminUid: string;
}): Promise<PhotographerRecord> {
  const id = makeSafeId('phg');
  const cleanEmail = trunc(params.email.toLowerCase(), 200);
  const emailHash = await hashPhotographerEmail(cleanEmail);
  const payload = {
    fullName: trunc(params.fullName, 120),
    email: cleanEmail,
    phone: trunc(params.phone, 40),
    specialty: trunc(params.specialty || 'Bodas y Editorial', 120),
    isActive: true,
    linkedUid: '',
    createdByUid: params.adminUid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'photographers', id), payload);
    await setDoc(doc(db, 'photographerInvites', emailHash), {
      photographerId: id,
      email: cleanEmail,
      isActive: true,
      updatedAt: serverTimestamp(),
    });
    return { id, ...payload };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `photographers/${id}`);
  }
}

export async function togglePhotographerActive(
  photographer: PhotographerRecord,
  isActive: boolean
): Promise<void> {
  const emailHash = await hashPhotographerEmail(photographer.email);
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'photographers', photographer.id), {
      isActive,
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'photographerInvites', emailHash), {
      isActive,
      updatedAt: serverTimestamp(),
    });
    if (photographer.linkedUid) {
      batch.set(
        doc(db, 'photographerSessions', photographer.linkedUid),
        {
          uid: photographer.linkedUid,
          photographerId: photographer.id,
          email: trunc(photographer.email.toLowerCase(), 200),
          fullName: trunc(photographer.fullName, 120),
          isActive,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `photographers/${photographer.id}`);
  }
}

export async function deletePhotographerRecord(photographer: PhotographerRecord): Promise<void> {
  const emailHash = await hashPhotographerEmail(photographer.email);
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'photographers', photographer.id));
    batch.delete(doc(db, 'photographerInvites', emailHash));
    if (photographer.linkedUid) {
      batch.delete(doc(db, 'photographerSessions', photographer.linkedUid));
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `photographers/${photographer.id}`);
  }
}

export async function resolveAndClaimPhotographerSession(
  user: User
): Promise<PhotographerRecord | null> {
  if (!user.emailVerified || !user.email) return null;
  const cleanEmail = user.email.trim().toLowerCase();
  try {
    const emailHash = await hashPhotographerEmail(cleanEmail);
    const inviteSnap = await getDoc(doc(db, 'photographerInvites', emailHash));
    if (!inviteSnap.exists()) return null;
    const inviteData = inviteSnap.data() as {
      photographerId?: string;
      email?: string;
      isActive?: boolean;
    };
    if (!inviteData.isActive || !inviteData.photographerId) return null;

    const phRef = doc(db, 'photographers', inviteData.photographerId);
    const phSnap = await getDoc(phRef);
    if (!phSnap.exists()) return null;
    const phData = phSnap.data() as Omit<PhotographerRecord, 'id'>;
    if (!phData.isActive || phData.email.toLowerCase() !== cleanEmail) return null;

    if (phData.linkedUid !== user.uid) {
      await updateDoc(phRef, {
        linkedUid: user.uid,
        updatedAt: serverTimestamp(),
      });
    }

    await setDoc(doc(db, 'photographerSessions', user.uid), {
      uid: user.uid,
      photographerId: phSnap.id,
      email: cleanEmail,
      fullName: trunc(phData.fullName, 120),
      isActive: true,
      updatedAt: serverTimestamp(),
    });

    return {
      id: phSnap.id,
      ...phData,
      linkedUid: user.uid,
    };
  } catch {
    return null;
  }
}

export async function listEvents(isAdmin: boolean, userEmail: string): Promise<EventRecord[]> {
  try {
    const q = isAdmin
      ? query(collection(db, 'events'), limit(80))
      : query(collection(db, 'events'), where('clientEmail', '==', userEmail), limit(80));
    const snap = await getDocs(q);
    return sortNewestFirst(
      snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<EventRecord, 'id'>) }))
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'events');
  }
}

export async function listPhotographerEvents(photographerEmail: string): Promise<EventRecord[]> {
  try {
    const q = query(
      collection(db, 'events'),
      where('photographerEmail', '==', photographerEmail.trim().toLowerCase()),
      limit(80)
    );
    const snap = await getDocs(q);
    return sortNewestFirst(
      snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<EventRecord, 'id'>) }))
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'events?photographer');
  }
}

export async function createEvent(params: {
  clientId: string;
  clientEmail: string;
  adminUid: string;
  photographerId?: string;
  photographerEmail?: string;
  title: string;
  eventType: EventType;
  eventDate: string;
  location: string;
  maxSelections: number;
  statusCode?: EventStatusCode;
}): Promise<EventRecord> {
  const id = makeSafeId('evt');
  const slug = `${toSlug(params.title)}-${id.slice(-4)}`;
  const payload = {
    clientId: params.clientId,
    clientEmail: trunc(params.clientEmail.toLowerCase(), 200),
    adminUid: params.adminUid,
    photographerId: trunc(params.photographerId || '', 128),
    photographerEmail: trunc((params.photographerEmail || '').toLowerCase(), 200),
    statusCode: params.statusCode || ('published' as EventStatusCode),
    title: trunc(params.title, 160),
    slug: trunc(slug, 120),
    eventType: params.eventType,
    eventDate: trunc(params.eventDate, 40),
    location: trunc(params.location, 160),
    maxSelections: Math.max(0, Math.min(5000, Math.round(params.maxSelections || 0))),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, 'events', id), payload);
    return { id, ...payload };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `events/${id}`);
  }
}

export async function assignEventPhotographer(
  event: EventRecord,
  photographer: PhotographerRecord | null
): Promise<void> {
  const nextPhotographerId = photographer ? photographer.id : '';
  const nextPhotographerEmail = photographer ? trunc(photographer.email.toLowerCase(), 200) : '';
  try {
    const [galSnap, photoSnap, delSnap] = await Promise.all([
      getDocs(query(collection(db, 'galleries'), where('eventId', '==', event.id), limit(50))),
      getDocs(query(collection(db, 'photos'), where('eventId', '==', event.id), limit(250))),
      getDocs(query(collection(db, 'finalDeliveries'), where('eventId', '==', event.id), limit(50))),
    ]);

    const batch = writeBatch(db);
    batch.update(doc(db, 'events', event.id), {
      photographerId: nextPhotographerId,
      photographerEmail: nextPhotographerEmail,
      updatedAt: serverTimestamp(),
    });
    for (const g of galSnap.docs) {
      batch.update(g.ref, {
        photographerId: nextPhotographerId,
        photographerEmail: nextPhotographerEmail,
        updatedAt: serverTimestamp(),
      });
    }
    for (const p of photoSnap.docs) {
      batch.update(p.ref, {
        photographerEmail: nextPhotographerEmail,
      });
    }
    for (const d of delSnap.docs) {
      batch.update(d.ref, {
        photographerEmail: nextPhotographerEmail,
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `events/${event.id}/assignPhotographer`);
  }
}

export async function updateEventStatus(
  event: EventRecord,
  statusCode: EventStatusCode
): Promise<void> {
  try {
    await updateDoc(doc(db, 'events', event.id), {
      statusCode,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `events/${event.id}`);
  }
}

export async function listGalleries(
  isAdmin: boolean,
  userEmail: string,
  eventId?: string
): Promise<GalleryRecord[]> {
  try {
    let q;
    if (isAdmin) {
      q = eventId
        ? query(collection(db, 'galleries'), where('eventId', '==', eventId), limit(50))
        : query(collection(db, 'galleries'), limit(50));
    } else {
      q = query(
        collection(db, 'galleries'),
        where('clientEmail', '==', userEmail),
        where('isPublished', '==', true),
        limit(50)
      );
    }
    const snap = await getDocs(q);
    const items = sortNewestFirst(
      snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<GalleryRecord, 'id'>) }))
    );
    return eventId ? items.filter((g) => g.eventId === eventId) : items;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'galleries');
  }
}

export async function getGalleryBySlug(
  slug: string,
  isAdmin: boolean,
  userEmail: string
): Promise<GalleryRecord | null> {
  try {
    const q = isAdmin
      ? query(collection(db, 'galleries'), where('slug', '==', slug), limit(1))
      : query(
          collection(db, 'galleries'),
          where('slug', '==', slug),
          where('clientEmail', '==', userEmail),
          where('isPublished', '==', true),
          limit(1)
        );
    const snap = await getDocs(q);
    if (snap.empty) return null;
    const d = snap.docs[0];
    return { id: d.id, ...(d.data() as Omit<GalleryRecord, 'id'>) };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, `galleries?slug=${slug}`);
  }
}

export async function listPhotographerGalleries(
  photographerEmail: string,
  eventId?: string
): Promise<GalleryRecord[]> {
  try {
    const q = query(
      collection(db, 'galleries'),
      where('photographerEmail', '==', photographerEmail.trim().toLowerCase()),
      limit(50)
    );
    const snap = await getDocs(q);
    const items = sortNewestFirst(
      snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<GalleryRecord, 'id'>) }))
    );
    return eventId ? items.filter((g) => g.eventId === eventId) : items;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'galleries?photographer');
  }
}

export async function listPhotographerPhotosForGallery(
  galleryId: string,
  photographerEmail: string
): Promise<PhotoRecord[]> {
  try {
    const q = query(
      collection(db, 'photos'),
      where('galleryId', '==', galleryId),
      where('photographerEmail', '==', photographerEmail.trim().toLowerCase()),
      limit(200)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<PhotoRecord, 'id'>) }))
      .sort((a, b) => a.sortOrder - b.sortOrder);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, `photos?galleryId=${galleryId}&photographer`);
  }
}

export async function syncGuestGalleryMirror(
  gallery: GalleryRecord,
  options?: { maxSelections?: number; photos?: PhotoRecord[]; actingRole?: 'admin' | 'photographer' }
): Promise<string> {
  let token = gallery.accessToken && gallery.accessToken.length >= 16 ? gallery.accessToken : '';
  if (!token) {
    token = generateRandomToken(16);
    try {
      await updateDoc(doc(db, 'galleries', gallery.id), {
        accessToken: token,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `galleries/${gallery.id}`);
    }
  }

  let maxSelections = options?.maxSelections;
  if (typeof maxSelections !== 'number') {
    try {
      const evtSnap = await getDoc(doc(db, 'events', gallery.eventId));
      maxSelections = evtSnap.exists() ? Number(evtSnap.data().maxSelections ?? 40) : 40;
    } catch {
      maxSelections = 40;
    }
  }

  const photosList =
    options?.photos ?? (await listPhotosForGallery(gallery.id, true, gallery.clientEmail));
  const pinLookupId = await hashPin(gallery.accessCode, gallery.slug);

  const guestGalRef = doc(db, 'guestGalleries', token);
  const existingGuestGal = await getDoc(guestGalRef);

  const guestGalleryBase = {
    galleryId: gallery.id,
    eventId: gallery.eventId,
    slug: trunc(gallery.slug, 120),
    title: trunc(gallery.title, 160),
    galleryType: gallery.galleryType,
    allowSelection: Boolean(gallery.allowSelection),
    allowDownload: Boolean(gallery.allowDownload),
    isPublished: Boolean(gallery.isPublished),
    maxSelections: Math.max(0, Math.min(5000, Math.round(maxSelections))),
    photoCount: Math.max(0, photosList.length),
    updatedAt: serverTimestamp(),
  };

  try {
    if (existingGuestGal.exists()) {
      await updateDoc(guestGalRef, guestGalleryBase);
    } else {
      await setDoc(guestGalRef, {
        ...guestGalleryBase,
        createdAt: serverTimestamp(),
      });
    }

    await setDoc(doc(db, 'guestPinIndex', pinLookupId), {
      accessToken: token,
      galleryId: gallery.id,
      slug: trunc(gallery.slug, 120),
      isPublished: Boolean(gallery.isPublished),
      updatedAt: serverTimestamp(),
    });

    const existingPhotosSnap = await getDocs(
      query(
        collection(db, 'guestGalleries', token, 'photos'),
        where('accessToken', '==', token),
        limit(200)
      )
    );
    const existingById = new Map(existingPhotosSnap.docs.map((d) => [d.id, d.data()]));
    const sourceIds = new Set(photosList.map((p) => p.id));

    const batch = writeBatch(db);
    let ops = 0;

    for (const ph of photosList) {
      const targetOriginal = gallery.allowDownload ? trunc(ph.urlOriginal, 1200) : '';
      const targetWeb = trunc(ph.urlWeb || ph.urlThumb, 1200);
      const targetThumb = trunc(ph.urlThumb || ph.urlWeb, 1200);
      const existingData = existingById.get(ph.id);
      const guestPhotoRef = doc(db, 'guestGalleries', token, 'photos', ph.id);

      if (!existingData) {
        batch.set(guestPhotoRef, {
          accessToken: token,
          galleryId: gallery.id,
          eventId: gallery.eventId,
          originalFilename: trunc(ph.originalFilename, 255),
          urlOriginal: targetOriginal,
          urlWeb: targetWeb,
          urlThumb: targetThumb,
          width: Math.max(0, Math.round(ph.width || 0)),
          height: Math.max(0, Math.round(ph.height || 0)),
          exifLabel: trunc(ph.exifLabel || '', 120),
          sortOrder: Math.max(0, Math.round(ph.sortOrder || 0)),
          createdAt: serverTimestamp(),
        });
        ops++;
      } else if (
        existingData.urlOriginal !== targetOriginal ||
        existingData.urlWeb !== targetWeb ||
        existingData.urlThumb !== targetThumb ||
        existingData.sortOrder !== ph.sortOrder
      ) {
        batch.update(guestPhotoRef, {
          urlOriginal: targetOriginal,
          urlWeb: targetWeb,
          urlThumb: targetThumb,
          sortOrder: Math.max(0, Math.round(ph.sortOrder || 0)),
        });
        ops++;
      }
    }

    for (const d of existingPhotosSnap.docs) {
      if (!sourceIds.has(d.id)) {
        batch.delete(d.ref);
        ops++;
      }
    }

    if (ops > 0) {
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `guestGalleries/${token}`);
  }

  return token;
}

export async function createGallery(params: {
  eventId: string;
  clientEmail: string;
  adminUid: string;
  photographerId?: string;
  photographerEmail?: string;
  title: string;
  galleryType: GalleryType;
  accessCode: string;
  allowSelection: boolean;
  allowDownload: boolean;
  isPublished: boolean;
  actingRole?: 'admin' | 'photographer';
}): Promise<GalleryRecord> {
  const id = makeSafeId('gal');
  const slug = `${toSlug(params.title)}-${id.slice(-4)}`;
  const rawPin = trunc(params.accessCode || '', 32);
  if (rawPin.length < 4) {
    throw new Error('El PIN de acceso debe tener al menos 4 caracteres.');
  }
  const accessToken = generateRandomToken(16);
  const accessCodeHash = await hashPin(rawPin, slug);
  const payload = {
    eventId: params.eventId,
    clientEmail: trunc(params.clientEmail.toLowerCase(), 200),
    adminUid: params.adminUid,
    photographerId: trunc(params.photographerId || '', 128),
    photographerEmail: trunc((params.photographerEmail || '').toLowerCase(), 200),
    title: trunc(params.title, 160),
    slug: trunc(slug, 120),
    galleryType: params.galleryType,
    accessCode: rawPin,
    accessToken,
    accessCodeHash,
    allowSelection: params.allowSelection,
    allowDownload: params.allowDownload,
    isPublished: params.isPublished,
    photoCount: 0,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, 'galleries', id), payload);
    const created: GalleryRecord = { id, ...payload };
    await syncGuestGalleryMirror(created, { photos: [], actingRole: params.actingRole });
    return created;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `galleries/${id}`);
  }
}

export async function updateGalleryPin(
  gallery: GalleryRecord,
  newPin: string,
  actingRole: 'admin' | 'photographer' = 'admin'
): Promise<void> {
  const cleanPin = trunc(newPin, 32);
  if (cleanPin.length < 4) {
    throw new Error('El PIN debe tener al menos 4 caracteres.');
  }
  const newHash = await hashPin(cleanPin, gallery.slug);
  const oldLookupId = await hashPin(gallery.accessCode, gallery.slug);

  try {
    await updateDoc(doc(db, 'galleries', gallery.id), {
      accessCode: cleanPin,
      accessCodeHash: newHash,
      updatedAt: serverTimestamp(),
    });
    if (oldLookupId && oldLookupId !== newHash) {
      try {
        await deleteDoc(doc(db, 'guestPinIndex', oldLookupId));
      } catch {
        // Old index may not exist yet
      }
    }
    await syncGuestGalleryMirror(
      { ...gallery, accessCode: cleanPin, accessCodeHash: newHash },
      { actingRole }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `galleries/${gallery.id}/pin`);
  }
}

export async function toggleGalleryPublish(
  gallery: GalleryRecord,
  isPublished: boolean,
  actingRole: 'admin' | 'photographer' = 'admin'
): Promise<void> {
  try {
    await updateDoc(doc(db, 'galleries', gallery.id), {
      isPublished,
      updatedAt: serverTimestamp(),
    });
    await syncGuestGalleryMirror({ ...gallery, isPublished }, { actingRole });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `galleries/${gallery.id}`);
  }
}

export async function updateGalleryPermissions(
  gallery: GalleryRecord,
  perms: { allowDownload?: boolean; allowSelection?: boolean },
  actingRole: 'admin' | 'photographer' = 'admin'
): Promise<void> {
  try {
    const nextAllowDownload = perms.allowDownload ?? gallery.allowDownload;
    const nextAllowSelection = perms.allowSelection ?? gallery.allowSelection;
    await updateDoc(doc(db, 'galleries', gallery.id), {
      allowDownload: nextAllowDownload,
      allowSelection: nextAllowSelection,
      updatedAt: serverTimestamp(),
    });
    await syncGuestGalleryMirror(
      {
        ...gallery,
        allowDownload: nextAllowDownload,
        allowSelection: nextAllowSelection,
      },
      { actingRole }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `galleries/${gallery.id}`);
  }
}

export async function listPhotosForGallery(
  galleryId: string,
  isAdmin: boolean,
  userEmail: string
): Promise<PhotoRecord[]> {
  try {
    const q = isAdmin
      ? query(collection(db, 'photos'), where('galleryId', '==', galleryId), limit(200))
      : query(
          collection(db, 'photos'),
          where('galleryId', '==', galleryId),
          where('clientEmail', '==', userEmail),
          limit(200)
        );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<PhotoRecord, 'id'>) }))
      .sort((a, b) => a.sortOrder - b.sortOrder);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, `photos?galleryId=${galleryId}`);
  }
}

export async function createPhotoRecord(params: {
  id?: string;
  galleryId: string;
  eventId: string;
  clientEmail: string;
  adminUid: string;
  photographerEmail?: string;
  actingRole?: 'admin' | 'photographer';
  originalFilename: string;
  storageProvider: StorageProviderType;
  storageKeyOriginal: string;
  storageKeyWeb: string;
  storageKeyThumb: string;
  urlOriginal: string;
  urlWeb: string;
  urlThumb: string;
  webBase64?: string;
  thumbBase64?: string;
  mimeType: string;
  fileSizeBytes: number;
  width: number;
  height: number;
  exifLabel: string;
  sortOrder: number;
}): Promise<PhotoRecord> {
  const id = params.id || makeSafeId('ph');
  const payload = {
    galleryId: params.galleryId,
    eventId: params.eventId,
    clientEmail: trunc(params.clientEmail.toLowerCase(), 200),
    adminUid: params.adminUid,
    photographerEmail: trunc((params.photographerEmail || '').toLowerCase(), 200),
    originalFilename: trunc(params.originalFilename, 255),
    storageProvider: params.storageProvider,
    storageKeyOriginal: trunc(params.storageKeyOriginal, 500),
    storageKeyWeb: trunc(params.storageKeyWeb, 500),
    storageKeyThumb: trunc(params.storageKeyThumb, 500),
    urlOriginal: trunc(params.urlOriginal, 1200),
    urlWeb: trunc(params.urlWeb, 1200),
    urlThumb: trunc(params.urlThumb, 1200),
    mimeType: trunc(params.mimeType || 'image/jpeg', 80),
    fileSizeBytes: Math.max(0, Math.round(params.fileSizeBytes || 0)),
    width: Math.max(0, Math.round(params.width || 0)),
    height: Math.max(0, Math.round(params.height || 0)),
    exifLabel: trunc(params.exifLabel, 120),
    sortOrder: Math.max(0, Math.round(params.sortOrder || 0)),
    processingStatus: 'ready' as const,
    createdAt: serverTimestamp(),
  };

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'photos', id), payload);
    if (params.webBase64 && params.thumbBase64) {
      batch.set(doc(db, 'photoBlobs', id), {
        photoId: id,
        galleryId: params.galleryId,
        eventId: params.eventId,
        adminUid: params.adminUid,
        photographerEmail: trunc((params.photographerEmail || '').toLowerCase(), 200),
        webBase64: params.webBase64.slice(0, 700000),
        thumbBase64: params.thumbBase64.slice(0, 250000),
        mimeType: 'image/webp',
        createdAt: serverTimestamp(),
      });
    }
    batch.update(doc(db, 'galleries', params.galleryId), {
      photoCount: increment(1),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();

    const galSnap = await getDoc(doc(db, 'galleries', params.galleryId));
    if (galSnap.exists()) {
      const gal = { id: galSnap.id, ...(galSnap.data() as Omit<GalleryRecord, 'id'>) };
      await syncGuestGalleryMirror(gal, { actingRole: params.actingRole });
    }

    return { id, ...payload };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `photos/${id}`);
  }
}

export async function deletePhotoRecord(
  photo: PhotoRecord,
  actingRole: 'admin' | 'photographer' = 'admin'
): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'photos', photo.id));
    batch.delete(doc(db, 'photoBlobs', photo.id));
    batch.update(doc(db, 'galleries', photo.galleryId), {
      photoCount: increment(-1),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();

    const galSnap = await getDoc(doc(db, 'galleries', photo.galleryId));
    if (galSnap.exists()) {
      const gal = { id: galSnap.id, ...(galSnap.data() as Omit<GalleryRecord, 'id'>) };
      await syncGuestGalleryMirror(gal, { actingRole });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `photos/${photo.id}`);
  }
}

export async function listSelectionsForGallery(
  galleryId: string,
  isAdmin: boolean,
  userEmail: string
): Promise<SelectionRecord[]> {
  try {
    const q = isAdmin
      ? query(collection(db, 'selections'), where('galleryId', '==', galleryId), limit(200))
      : query(
          collection(db, 'selections'),
          where('galleryId', '==', galleryId),
          where('clientEmail', '==', userEmail),
          limit(200)
        );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SelectionRecord, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, `selections?galleryId=${galleryId}`);
  }
}

export async function togglePhotoSelection(params: {
  existing?: SelectionRecord;
  eventId: string;
  galleryId: string;
  photoId: string;
  clientUid: string;
  clientEmail: string;
  isFavorite: boolean;
  clientNote?: string;
}): Promise<void> {
  const id = params.existing?.id || `${params.galleryId}_${params.photoId}`;
  try {
    if (!params.isFavorite && params.existing && params.existing.status !== 'approved') {
      await deleteDoc(doc(db, 'selections', id));
      return;
    }
    if (params.existing) {
      await updateDoc(doc(db, 'selections', id), {
        isFavorite: params.isFavorite,
        clientNote: trunc(params.clientNote ?? params.existing.clientNote, 500),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'selections', id), {
        eventId: params.eventId,
        galleryId: params.galleryId,
        photoId: params.photoId,
        clientUid: params.clientUid,
        clientEmail: trunc(params.clientEmail.toLowerCase(), 200),
        isFavorite: params.isFavorite,
        clientNote: trunc(params.clientNote || '', 500),
        status: 'draft',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `selections/${id}`);
  }
}

export async function submitGallerySelections(params: {
  selections: SelectionRecord[];
  eventId: string;
  galleryId: string;
  galleryTitle: string;
  clientEmail: string;
}): Promise<void> {
  try {
    const batch = writeBatch(db);
    for (const sel of params.selections) {
      if (sel.status === 'draft') {
        batch.update(doc(db, 'selections', sel.id), {
          status: 'submitted',
          updatedAt: serverTimestamp(),
        });
      }
    }
    const notifId = makeSafeId('not');
    batch.set(doc(db, 'notifications', notifId), {
      recipientRole: 'admin',
      recipientEmail: ADMIN_BOOTSTRAPPED_EMAIL,
      eventId: params.eventId,
      galleryId: params.galleryId,
      type: 'selection_submitted',
      title: trunc(`Selección enviada · ${params.galleryTitle}`, 160),
      message: trunc(
        `${params.clientEmail} envió ${params.selections.length} fotografías seleccionadas.`,
        600
      ),
      isRead: false,
      emailStatus: 'queued',
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `selections/submit/${params.galleryId}`);
  }
}

export async function approveSelection(selectionId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'selections', selectionId), {
      status: 'approved',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `selections/${selectionId}`);
  }
}

export async function listCommentsForGallery(
  galleryId: string,
  isAdmin: boolean,
  userEmail: string
): Promise<CommentRecord[]> {
  try {
    const q = isAdmin
      ? query(collection(db, 'comments'), where('galleryId', '==', galleryId), limit(100))
      : query(
          collection(db, 'comments'),
          where('galleryId', '==', galleryId),
          where('clientEmail', '==', userEmail),
          limit(100)
        );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CommentRecord, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, `comments?galleryId=${galleryId}`);
  }
}

export async function createComment(params: {
  eventId: string;
  galleryId: string;
  photoId: string;
  authorUid: string;
  clientEmail: string;
  authorName: string;
  body: string;
  isAdminAuthor: boolean;
}): Promise<CommentRecord> {
  const id = makeSafeId('com');
  const payload = {
    eventId: params.eventId,
    galleryId: params.galleryId,
    photoId: trunc(params.photoId || '', 128),
    authorUid: params.authorUid,
    clientEmail: trunc(params.clientEmail.toLowerCase(), 200),
    authorName: trunc(params.authorName, 120),
    body: trunc(params.body, 1000),
    isResolved: false,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'comments', id), payload);
    const notifId = makeSafeId('not');
    batch.set(doc(db, 'notifications', notifId), {
      recipientRole: params.isAdminAuthor ? 'client' : 'admin',
      recipientEmail: params.isAdminAuthor
        ? trunc(params.clientEmail.toLowerCase(), 200)
        : ADMIN_BOOTSTRAPPED_EMAIL,
      eventId: params.eventId,
      galleryId: params.galleryId,
      type: 'new_comment',
      title: trunc(`Nuevo comentario de ${params.authorName}`, 160),
      message: trunc(params.body, 600),
      isRead: false,
      emailStatus: 'queued',
      createdAt: serverTimestamp(),
    });
    await batch.commit();
    return { id, ...payload };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `comments/${id}`);
  }
}

export async function resolveComment(commentId: string, isResolved: boolean): Promise<void> {
  try {
    await updateDoc(doc(db, 'comments', commentId), {
      isResolved,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `comments/${commentId}`);
  }
}

export async function listRepliesForGallery(
  galleryId: string,
  isAdmin: boolean,
  userEmail: string
): Promise<CommentReplyRecord[]> {
  try {
    const q = isAdmin
      ? query(collection(db, 'commentReplies'), where('galleryId', '==', galleryId), limit(150))
      : query(
          collection(db, 'commentReplies'),
          where('galleryId', '==', galleryId),
          where('clientEmail', '==', userEmail),
          limit(150)
        );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CommentReplyRecord, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, `commentReplies?galleryId=${galleryId}`);
  }
}

export async function createCommentReply(params: {
  commentId: string;
  eventId: string;
  galleryId: string;
  clientEmail: string;
  authorUid: string;
  authorRole: 'admin' | 'photographer' | 'client';
  authorName: string;
  body: string;
}): Promise<CommentReplyRecord> {
  const id = makeSafeId('rep');
  const payload = {
    commentId: params.commentId,
    eventId: params.eventId,
    galleryId: params.galleryId,
    clientEmail: trunc(params.clientEmail.toLowerCase(), 200),
    authorUid: params.authorUid,
    authorRole: params.authorRole,
    authorName: trunc(params.authorName, 120),
    body: trunc(params.body, 1000),
    createdAt: serverTimestamp(),
  };
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'commentReplies', id), payload);
    const notifId = makeSafeId('not');
    const isStaff = params.authorRole === 'admin' || params.authorRole === 'photographer';
    batch.set(doc(db, 'notifications', notifId), {
      recipientRole: isStaff ? 'client' : 'admin',
      recipientEmail: isStaff
        ? trunc(params.clientEmail.toLowerCase(), 200)
        : ADMIN_BOOTSTRAPPED_EMAIL,
      eventId: params.eventId,
      galleryId: params.galleryId,
      type: 'comment_reply',
      title: trunc(`Respuesta de ${params.authorName}`, 160),
      message: trunc(params.body, 600),
      isRead: false,
      emailStatus: 'queued',
      createdAt: serverTimestamp(),
    });
    await batch.commit();
    return { id, ...payload };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `commentReplies/${id}`);
  }
}

export async function listNotifications(
  isAdmin: boolean,
  userEmail: string
): Promise<NotificationRecord[]> {
  try {
    const q = isAdmin
      ? query(collection(db, 'notifications'), limit(50))
      : query(
          collection(db, 'notifications'),
          where('recipientRole', '==', 'client'),
          where('recipientEmail', '==', userEmail),
          limit(50)
        );
    const snap = await getDocs(q);
    return sortNewestFirst(
      snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<NotificationRecord, 'id'>) }))
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'notifications');
  }
}

export async function markNotificationRead(notificationId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'notifications', notificationId), { isRead: true });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `notifications/${notificationId}`);
  }
}

export async function createNotification(params: {
  recipientRole: 'admin' | 'client';
  recipientEmail: string;
  eventId: string;
  galleryId: string;
  type: NotificationRecord['type'];
  title: string;
  message: string;
  emailStatus?: 'queued' | 'sent' | 'skipped';
}): Promise<void> {
  const id = makeSafeId('not');
  try {
    await setDoc(doc(db, 'notifications', id), {
      recipientRole: params.recipientRole,
      recipientEmail: trunc(params.recipientEmail.toLowerCase(), 200),
      eventId: params.eventId,
      galleryId: params.galleryId,
      type: params.type,
      title: trunc(params.title, 160),
      message: trunc(params.message, 600),
      isRead: false,
      emailStatus: params.emailStatus || 'queued',
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `notifications/${id}`);
  }
}

export async function listFinalDeliveries(
  isAdmin: boolean,
  userEmail: string,
  eventId?: string
): Promise<FinalDeliveryRecord[]> {
  try {
    const q = isAdmin
      ? query(collection(db, 'finalDeliveries'), limit(50))
      : query(
          collection(db, 'finalDeliveries'),
          where('clientEmail', '==', userEmail),
          limit(50)
        );
    const snap = await getDocs(q);
    const list = sortNewestFirst(
      snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<FinalDeliveryRecord, 'id'>),
      }))
    );
    return eventId ? list.filter((d) => d.eventId === eventId) : list;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'finalDeliveries');
  }
}

export async function listPhotographerDeliveries(
  photographerEmail: string,
  eventId?: string
): Promise<FinalDeliveryRecord[]> {
  try {
    const q = query(
      collection(db, 'finalDeliveries'),
      where('photographerEmail', '==', photographerEmail.trim().toLowerCase()),
      limit(50)
    );
    const snap = await getDocs(q);
    const list = sortNewestFirst(
      snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<FinalDeliveryRecord, 'id'>),
      }))
    );
    return eventId ? list.filter((d) => d.eventId === eventId) : list;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'finalDeliveries?photographer');
  }
}

export async function createFinalDelivery(params: {
  eventId: string;
  galleryId: string;
  clientEmail: string;
  adminUid: string;
  photographerEmail?: string;
  title: string;
  deliveryNotes: string;
  archiveStorageKey: string;
  archiveUrl: string;
  totalPhotos: number;
}): Promise<FinalDeliveryRecord> {
  const id = makeSafeId('del');
  const payload = {
    eventId: params.eventId,
    galleryId: params.galleryId,
    clientEmail: trunc(params.clientEmail.toLowerCase(), 200),
    adminUid: params.adminUid,
    photographerEmail: trunc((params.photographerEmail || '').toLowerCase(), 200),
    title: trunc(params.title, 160),
    deliveryNotes: trunc(params.deliveryNotes, 1000),
    archiveStorageKey: trunc(params.archiveStorageKey, 500),
    archiveUrl: trunc(params.archiveUrl, 1200),
    totalPhotos: Math.max(0, Math.round(params.totalPhotos)),
    downloadCount: 0,
    deliveredAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'finalDeliveries', id), payload);
    batch.update(doc(db, 'events', params.eventId), {
      statusCode: 'delivered',
      updatedAt: serverTimestamp(),
    });
    const notifId = makeSafeId('not');
    batch.set(doc(db, 'notifications', notifId), {
      recipientRole: 'client',
      recipientEmail: trunc(params.clientEmail.toLowerCase(), 200),
      eventId: params.eventId,
      galleryId: params.galleryId,
      type: 'delivery_ready',
      title: trunc(`Entrega final lista · ${params.title}`, 160),
      message: trunc(
        params.deliveryNotes || 'Tus fotografías editadas ya están listas para descargar.',
        600
      ),
      isRead: false,
      emailStatus: 'queued',
      createdAt: serverTimestamp(),
    });
    await batch.commit();
    return { id, ...payload };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `finalDeliveries/${id}`);
  }
}

export async function incrementDeliveryDownload(delivery: FinalDeliveryRecord): Promise<void> {
  try {
    await updateDoc(doc(db, 'finalDeliveries', delivery.id), {
      downloadCount: delivery.downloadCount + 1,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `finalDeliveries/${delivery.id}`);
  }
}

export async function exportPlatformBackup(adminEmail: string): Promise<Record<string, unknown>> {
  const collectionNames = [
    'clients',
    'events',
    'galleries',
    'photos',
    'selections',
    'comments',
    'commentReplies',
    'finalDeliveries',
    'notifications',
  ] as const;

  const backup: Record<string, unknown> = {
    exportedAt: new Date().toISOString(),
    exportedBy: adminEmail,
    platform: 'owiin.raw',
  };

  for (const name of collectionNames) {
    try {
      const snap = await getDocs(query(collection(db, name), limit(200)));
      backup[name] = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, name);
    }
  }
  return backup;
}

export async function seedSamplePlatformData(user: User): Promise<boolean> {
  if (!user.email) return false;
  const demoEventRef = doc(db, 'events', 'evt_demo_elena_mateo');
  try {
    const existing = await getDoc(demoEventRef);
    if (existing.exists()) return false;

    const batch = writeBatch(db);
    const clientEmail = user.email.toLowerCase();
    const proofingSlug = 'boda-elena-mateo-2026';
    const finalSlug = 'boda-elena-mateo-entrega-final';
    const [proofingHash, finalHash] = await Promise.all([
      hashPin('2026', proofingSlug),
      hashPin('2026', finalSlug),
    ]);

    batch.set(doc(db, 'clients', 'cli_demo_elena'), {
      fullName: 'Elena & Mateo (Demo)',
      email: clientEmail,
      phone: '+57 300 010 2030',
      notes: 'Boda editorial en Hacienda San Gabriel — galería de prueba',
      createdByUid: user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(demoEventRef, {
      clientId: 'cli_demo_elena',
      clientEmail,
      adminUid: user.uid,
      statusCode: 'selecting',
      title: 'Boda Elena & Mateo',
      slug: proofingSlug,
      eventType: 'bodas',
      eventDate: '2026-10-18',
      location: 'Villa de Leyva, Colombia',
      maxSelections: 40,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'galleries', 'gal_demo_proofing'), {
      eventId: 'evt_demo_elena_mateo',
      clientEmail,
      adminUid: user.uid,
      title: 'Selección Editorial · Elena & Mateo',
      slug: proofingSlug,
      galleryType: 'proofing',
      accessCode: '2026',
      accessToken: generateRandomToken(12),
      accessCodeHash: proofingHash,
      allowSelection: true,
      allowDownload: false,
      isPublished: true,
      photoCount: 3,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    SAMPLE_GALLERY_ASSET_URLS.slice(0, 3).forEach((asset, idx) => {
      const pid = `ph_demo_${idx + 1}`;
      batch.set(doc(db, 'photos', pid), {
        galleryId: 'gal_demo_proofing',
        eventId: 'evt_demo_elena_mateo',
        clientEmail,
        adminUid: user.uid,
        originalFilename: asset.filename,
        storageProvider: 'local-asset',
        storageKeyOriginal: `demo/originals/${asset.filename}`,
        storageKeyWeb: `demo/web/${asset.filename}`,
        storageKeyThumb: `demo/thumbs/${asset.filename}`,
        urlOriginal: asset.url,
        urlWeb: asset.url,
        urlThumb: asset.url,
        mimeType: 'image/jpeg',
        fileSizeBytes: 4200000 + idx * 350000,
        width: asset.width,
        height: asset.height,
        exifLabel: asset.exifLabel,
        sortOrder: idx + 1,
        processingStatus: 'ready',
        createdAt: serverTimestamp(),
      });
    });

    batch.set(doc(db, 'galleries', 'gal_demo_final'), {
      eventId: 'evt_demo_elena_mateo',
      clientEmail,
      adminUid: user.uid,
      title: 'Entrega Final Editada · Elena & Mateo',
      slug: finalSlug,
      galleryType: 'final',
      accessCode: '2026',
      accessToken: generateRandomToken(12),
      accessCodeHash: finalHash,
      allowSelection: false,
      allowDownload: true,
      isPublished: true,
      photoCount: 2,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    SAMPLE_GALLERY_ASSET_URLS.slice(3, 5).forEach((asset, idx) => {
      const pid = `ph_demo_final_${idx + 1}`;
      batch.set(doc(db, 'photos', pid), {
        galleryId: 'gal_demo_final',
        eventId: 'evt_demo_elena_mateo',
        clientEmail,
        adminUid: user.uid,
        originalFilename: `FINAL_${asset.filename}`,
        storageProvider: 'local-asset',
        storageKeyOriginal: `demo/final/originals/${asset.filename}`,
        storageKeyWeb: `demo/final/web/${asset.filename}`,
        storageKeyThumb: `demo/final/thumbs/${asset.filename}`,
        urlOriginal: asset.url,
        urlWeb: asset.url,
        urlThumb: asset.url,
        mimeType: 'image/jpeg',
        fileSizeBytes: 5100000 + idx * 250000,
        width: asset.width,
        height: asset.height,
        exifLabel: asset.exifLabel,
        sortOrder: idx + 1,
        processingStatus: 'ready',
        createdAt: serverTimestamp(),
      });
    });

    batch.set(doc(db, 'finalDeliveries', 'del_demo_final'), {
      eventId: 'evt_demo_elena_mateo',
      galleryId: 'gal_demo_final',
      clientEmail,
      adminUid: user.uid,
      title: 'Entrega Final Alta Resolución · Elena & Mateo',
      deliveryNotes: 'Galería final editada lista para descarga individual o en paquete ZIP.',
      archiveStorageKey: 'demo/final/elena-mateo-final.zip',
      archiveUrl: '',
      totalPhotos: 2,
      downloadCount: 0,
      deliveredAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await batch.commit();

    const proofingGal: GalleryRecord = {
      id: 'gal_demo_proofing',
      eventId: 'evt_demo_elena_mateo',
      clientEmail,
      adminUid: user.uid,
      title: 'Selección Editorial · Elena & Mateo',
      slug: proofingSlug,
      galleryType: 'proofing',
      accessCode: '2026',
      accessToken: generateRandomToken(16),
      accessCodeHash: proofingHash,
      allowSelection: true,
      allowDownload: false,
      isPublished: true,
      photoCount: 3,
    };
    const proofingSnap = await getDoc(doc(db, 'galleries', 'gal_demo_proofing'));
    const finalSnap = await getDoc(doc(db, 'galleries', 'gal_demo_final'));
    if (proofingSnap.exists()) {
      await syncGuestGalleryMirror({
        ...proofingGal,
        accessToken: String(proofingSnap.data().accessToken || proofingGal.accessToken),
      });
    }
    if (finalSnap.exists()) {
      await syncGuestGalleryMirror({
        id: finalSnap.id,
        ...(finalSnap.data() as Omit<GalleryRecord, 'id'>),
      });
    }

    return true;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'seedSamplePlatformData');
  }
}

export async function resolveGuestGalleryAccess(params: {
  token?: string;
  slug?: string;
  pin?: string;
}): Promise<{ accessToken: string; gallery: GuestGalleryRecord } | null> {
  const cleanToken = (params.token || '').trim();
  if (cleanToken && /^[a-zA-Z0-9_-]{16,64}$/.test(cleanToken)) {
    try {
      const snap = await getDoc(doc(db, 'guestGalleries', cleanToken));
      if (snap.exists()) {
        const gallery = {
          id: snap.id,
          ...(snap.data() as Omit<GuestGalleryRecord, 'id'>),
        };
        if (gallery.isPublished) {
          return { accessToken: snap.id, gallery };
        }
      }
    } catch {
      // Permission denied or invalid token falls through gracefully
    }
  }

  const cleanSlug = (params.slug || '').trim().toLowerCase();
  const cleanPin = (params.pin || '').trim();
  if (cleanSlug && cleanPin) {
    try {
      const pinLookupId = await hashPin(cleanPin, cleanSlug);
      const pinSnap = await getDoc(doc(db, 'guestPinIndex', pinLookupId));
      if (!pinSnap.exists()) return null;
      const accessToken = String(pinSnap.data().accessToken || '');
      if (!accessToken) return null;
      const galSnap = await getDoc(doc(db, 'guestGalleries', accessToken));
      if (!galSnap.exists()) return null;
      const gallery = {
        id: galSnap.id,
        ...(galSnap.data() as Omit<GuestGalleryRecord, 'id'>),
      };
      if (!gallery.isPublished) return null;
      return { accessToken, gallery };
    } catch {
      return null;
    }
  }

  return null;
}

export async function listGuestGalleryBundle(accessToken: string): Promise<{
  gallery: GuestGalleryRecord;
  photos: GuestPhotoRecord[];
  selections: GuestSelectionRecord[];
  comments: GuestCommentRecord[];
} | null> {
  if (!/^[a-zA-Z0-9_-]{16,64}$/.test(accessToken)) return null;
  try {
    const galSnap = await getDoc(doc(db, 'guestGalleries', accessToken));
    if (!galSnap.exists()) return null;
    const gallery: GuestGalleryRecord = {
      id: galSnap.id,
      ...(galSnap.data() as Omit<GuestGalleryRecord, 'id'>),
    };
    const [photosSnap, selectionsSnap, commentsSnap] = await Promise.all([
      getDocs(
        query(
          collection(db, 'guestGalleries', accessToken, 'photos'),
          where('accessToken', '==', accessToken),
          limit(200)
        )
      ),
      getDocs(
        query(
          collection(db, 'guestGalleries', accessToken, 'selections'),
          where('accessToken', '==', accessToken),
          limit(200)
        )
      ).catch(() => null),
      getDocs(
        query(
          collection(db, 'guestGalleries', accessToken, 'comments'),
          where('accessToken', '==', accessToken),
          limit(150)
        )
      ).catch(() => null),
    ]);

    const photos = photosSnap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<GuestPhotoRecord, 'id'>) }))
      .sort((a, b) => a.sortOrder - b.sortOrder);
    const selections = selectionsSnap
      ? selectionsSnap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<GuestSelectionRecord, 'id'>),
        }))
      : [];
    const comments = commentsSnap
      ? commentsSnap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<GuestCommentRecord, 'id'>),
        }))
      : [];

    return { gallery, photos, selections, comments };
  } catch (error) {
    console.error('listGuestGalleryBundle failed:', error);
    return null;
  }
}

export async function toggleGuestPhotoSelection(params: {
  accessToken: string;
  galleryId: string;
  eventId: string;
  photoId: string;
  originalFilename: string;
  guestName: string;
  existing?: GuestSelectionRecord;
  isFavorite: boolean;
  clientNote?: string;
}): Promise<void> {
  const ref = doc(db, 'guestGalleries', params.accessToken, 'selections', params.photoId);
  try {
    if (!params.isFavorite && params.existing && params.existing.status !== 'approved') {
      await deleteDoc(ref);
      return;
    }
    if (params.existing) {
      await updateDoc(ref, {
        isFavorite: params.isFavorite,
        clientNote: trunc(params.clientNote ?? params.existing.clientNote, 500),
        guestName: trunc(params.guestName || params.existing.guestName || 'Cliente', 120),
        status: params.existing.status === 'approved' ? 'approved' : params.existing.status,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        accessToken: params.accessToken,
        galleryId: params.galleryId,
        eventId: params.eventId,
        photoId: params.photoId,
        originalFilename: trunc(params.originalFilename, 255),
        guestName: trunc(params.guestName || 'Cliente', 120),
        isFavorite: params.isFavorite,
        clientNote: trunc(params.clientNote || '', 500),
        status: 'draft',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.WRITE,
      `guestGalleries/${params.accessToken}/selections/${params.photoId}`
    );
  }
}

export async function submitGuestSelections(params: {
  accessToken: string;
  selections: GuestSelectionRecord[];
  guestName: string;
}): Promise<void> {
  try {
    const batch = writeBatch(db);
    let count = 0;
    for (const sel of params.selections) {
      if (sel.status === 'draft' && sel.isFavorite) {
        batch.update(doc(db, 'guestGalleries', params.accessToken, 'selections', sel.photoId), {
          status: 'submitted',
          guestName: trunc(params.guestName || sel.guestName || 'Cliente', 120),
          updatedAt: serverTimestamp(),
        });
        count++;
      }
    }
    if (count > 0) {
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.WRITE,
      `guestGalleries/${params.accessToken}/selections/submit`
    );
  }
}

export async function createGuestComment(params: {
  accessToken: string;
  galleryId: string;
  eventId: string;
  photoId: string;
  authorRole: 'guest' | 'admin' | 'photographer';
  authorName: string;
  body: string;
}): Promise<GuestCommentRecord> {
  const id = makeSafeId('gcom');
  const payload = {
    accessToken: params.accessToken,
    galleryId: params.galleryId,
    eventId: params.eventId,
    photoId: trunc(params.photoId || '', 128),
    authorRole: params.authorRole,
    authorName: trunc(params.authorName || 'Cliente', 120),
    body: trunc(params.body, 1000),
    isResolved: false,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, 'guestGalleries', params.accessToken, 'comments', id), payload);
    return { id, ...payload };
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.CREATE,
      `guestGalleries/${params.accessToken}/comments/${id}`
    );
  }
}

export async function listGuestSelectionsForGallery(
  accessToken?: string
): Promise<GuestSelectionRecord[]> {
  if (!accessToken || !/^[a-zA-Z0-9_-]{16,64}$/.test(accessToken)) return [];
  try {
    const snap = await getDocs(
      query(
        collection(db, 'guestGalleries', accessToken, 'selections'),
        where('accessToken', '==', accessToken),
        limit(200)
      )
    );
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<GuestSelectionRecord, 'id'>),
    }));
  } catch {
    return [];
  }
}

export async function listGuestCommentsForGallery(
  accessToken?: string
): Promise<GuestCommentRecord[]> {
  if (!accessToken || !/^[a-zA-Z0-9_-]{16,64}$/.test(accessToken)) return [];
  try {
    const snap = await getDocs(
      query(
        collection(db, 'guestGalleries', accessToken, 'comments'),
        where('accessToken', '==', accessToken),
        limit(150)
      )
    );
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<GuestCommentRecord, 'id'>),
    }));
  } catch {
    return [];
  }
}

export async function approveGuestSelection(
  accessToken: string,
  photoId: string
): Promise<void> {
  try {
    await updateDoc(doc(db, 'guestGalleries', accessToken, 'selections', photoId), {
      status: 'approved',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.UPDATE,
      `guestGalleries/${accessToken}/selections/${photoId}`
    );
  }
}

export async function resolveGuestComment(
  accessToken: string,
  commentId: string,
  isResolved: boolean
): Promise<void> {
  try {
    await updateDoc(doc(db, 'guestGalleries', accessToken, 'comments', commentId), {
      isResolved,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.UPDATE,
      `guestGalleries/${accessToken}/comments/${commentId}`
    );
  }
}
