'use client';

import React, { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  Heart,
  MessageSquare,
  Send,
  CheckCircle2,
  Download,
  LogIn,
  X,
  ChevronLeft,
  ChevronRight,
  Expand,
  Archive,
  KeyRound,
  UserCheck,
  ShieldCheck,
} from 'lucide-react';
import { SiteHeader } from '@/components/layout/SiteHeader';
import { StudioEmailLoginForm } from '@/components/auth/StudioEmailLoginForm';
import { GallerySecurityShield } from '@/components/gallery/GallerySecurityShield';
import { ProtectedPhotoFrame } from '@/components/gallery/ProtectedPhotoFrame';
import { useFirebase } from '@/components/providers/FirebaseProvider';
import { useLanguage } from '@/components/providers/LanguageProvider';
import {
  getGalleryBySlug,
  listPhotographerGalleries,
  listPhotosForGallery,
  listPhotographerPhotosForGallery,
  listSelectionsForGallery,
  togglePhotoSelection,
  submitGallerySelections,
  listCommentsForGallery,
  createComment,
  listRepliesForGallery,
  createCommentReply,
  listFinalDeliveries,
  listPhotographerDeliveries,
  incrementDeliveryDownload,
  resolveGuestGalleryAccess,
  listGuestGalleryBundle,
  toggleGuestPhotoSelection,
  submitGuestSelections,
  createGuestComment,
} from '@/services/platform.service';
import { downloadPhotosAsZip } from '@/lib/storage/image-processor';
import { verifyGalleryPin } from '@/lib/utils/security';
import {
  ADMIN_BOOTSTRAPPED_EMAIL,
  type GalleryRecord,
  type PhotoRecord,
  type SelectionRecord,
  type CommentRecord,
  type CommentReplyRecord,
  type FinalDeliveryRecord,
  type GuestGalleryRecord,
  type GuestPhotoRecord,
  type GuestSelectionRecord,
  type GuestCommentRecord,
} from '@/types/platform';

const PAGE_BLOCK_SIZE = 18;
const STUDIO_WHATSAPP_NUMBER = '573000000000';
const PIN_HANDOFF_TTL_MS = 20_000;

function getPinHandoffStorageKey(slug: string): string {
  return `owiin_pin_handoff_${slug.trim().toLowerCase()}`;
}

interface DisplayPhoto {
  id: string;
  originalFilename: string;
  urlOriginal: string;
  urlWeb: string;
  urlThumb: string;
  width: number;
  height: number;
}

interface DisplaySelection {
  id: string;
  photoId: string;
  isFavorite: boolean;
  clientNote: string;
  status: 'draft' | 'submitted' | 'approved';
  guestName?: string;
}

interface DisplayComment {
  id: string;
  photoId: string;
  authorName: string;
  authorRole?: 'guest' | 'admin' | 'photographer' | 'client';
  body: string;
  isResolved: boolean;
}

export function PrivateGalleryView({ slug }: { slug: string; token?: string }) {
  const {
    user,
    authReady,
    isAdmin,
    isPhotographer,
  } = useFirebase();
  const { lang } = useLanguage();

  const [showStaffLogin, setShowStaffLogin] = useState(false);
  const [accessMode, setAccessMode] = useState<'none' | 'auth' | 'guest'>('none');
  const [resolvedKey, setResolvedKey] = useState<string | null>(null);
  const [isAssignedPhotographer, setIsAssignedPhotographer] = useState(false);

  // Auth mode state
  const [gallery, setGallery] = useState<GalleryRecord | null>(null);
  const [photos, setPhotos] = useState<PhotoRecord[]>([]);
  const [selections, setSelections] = useState<SelectionRecord[]>([]);
  const [comments, setComments] = useState<CommentRecord[]>([]);
  const [replies, setReplies] = useState<CommentReplyRecord[]>([]);
  const [deliveries, setDeliveries] = useState<FinalDeliveryRecord[]>([]);

  // Guest mode state (acceso obligatorio por PIN)
  const [guestToken, setGuestToken] = useState<string>('');
  const [guestGallery, setGuestGallery] = useState<GuestGalleryRecord | null>(null);
  const [guestPhotos, setGuestPhotos] = useState<GuestPhotoRecord[]>([]);
  const [guestSelections, setGuestSelections] = useState<GuestSelectionRecord[]>([]);
  const [guestComments, setGuestComments] = useState<GuestCommentRecord[]>([]);
  const [guestName, setGuestName] = useState<string>('Cliente');

  // Gate & UI state
  const [pinInput, setPinInput] = useState('');
  const [pinVerified, setPinVerified] = useState(false);
  const [pinChecking, setPinChecking] = useState(false);
  const [pinError, setPinError] = useState('');
  const [showAllOrFavorites, setShowAllOrFavorites] = useState<'all' | 'favorites'>('all');
  const [visibleCount, setVisibleCount] = useState(PAGE_BLOCK_SIZE);
  const [zipProgress, setZipProgress] = useState<number | null>(null);

  const [activePhotoIndex, setActivePhotoIndex] = useState<number | null>(null);
  const [noteInput, setNoteInput] = useState('');
  const [commentInput, setCommentInput] = useState('');
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [statusFeedback, setStatusFeedback] = useState<string | null>(null);
  const [submittedWhatsappUrl, setSubmittedWhatsappUrl] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (!active) return;
      try {
        const saved = window.localStorage.getItem('owiin_guest_name');
        if (saved) setGuestName(saved);
      } catch {
        // Ignore storage access restrictions
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const currentResolveKey = `${slug}:${user?.email || 'anon'}:${isAdmin ? 'admin' : isPhotographer ? 'photographer' : 'client'}`;
  const loading = !authReady || resolvedKey !== currentResolveKey;
  const isStaffViewer = isAdmin || isAssignedPhotographer;

  const hydrateGuestBundle = useCallback(async (accessToken: string) => {
    const bundle = await listGuestGalleryBundle(accessToken);
    if (!bundle) return false;
    setAccessMode('guest');
    setGuestToken(accessToken);
    setGuestGallery(bundle.gallery);
    setGuestPhotos(bundle.photos);
    setGuestSelections(bundle.selections);
    setGuestComments(bundle.comments);
    setPinVerified(true);
    return true;
  }, []);

  useEffect(() => {
    if (!authReady) return;
    let active = true;

    async function load() {
      // 1. Studio staff preview: Owner Admin OR active assigned Photographer
      if (user?.emailVerified && user.email && (isAdmin || isPhotographer)) {
        const email = user.email.toLowerCase();
        let staffGallery: GalleryRecord | null = null;
        let actingAsPhotographer = false;

        if (isAdmin) {
          staffGallery = await getGalleryBySlug(slug, true, email);
        } else if (isPhotographer) {
          const phGals = await listPhotographerGalleries(email);
          staffGallery = phGals.find((g) => g.slug === slug) || null;
          actingAsPhotographer = Boolean(staffGallery);
        }

        if (!active) return;
        if (staffGallery) {
          const [phs, sels, coms, reps, dels] = actingAsPhotographer
            ? await Promise.all([
                listPhotographerPhotosForGallery(staffGallery.id, email),
                Promise.resolve([] as SelectionRecord[]),
                Promise.resolve([] as CommentRecord[]),
                Promise.resolve([] as CommentReplyRecord[]),
                listPhotographerDeliveries(email, staffGallery.eventId),
              ])
            : await Promise.all([
                listPhotosForGallery(staffGallery.id, true, email),
                listSelectionsForGallery(staffGallery.id, true, email),
                listCommentsForGallery(staffGallery.id, true, email),
                listRepliesForGallery(staffGallery.id, true, email),
                listFinalDeliveries(true, email, staffGallery.eventId),
              ]);

          // Also sync guest bundle so staff sees passwordless client selections & comments
          let gSel: GuestSelectionRecord[] = [];
          let gCom: GuestCommentRecord[] = [];
          if (staffGallery.accessToken) {
            const gBundle = await listGuestGalleryBundle(staffGallery.accessToken);
            if (gBundle) {
              gSel = gBundle.selections;
              gCom = gBundle.comments;
            }
          }

          if (!active) return;
          setAccessMode('auth');
          setIsAssignedPhotographer(actingAsPhotographer);
          setGallery(staffGallery);
          setPhotos(phs);
          setSelections(sels);
          setComments(coms);
          setReplies(reps);
          setDeliveries(dels);
          setGuestSelections(gSel);
          setGuestComments(gCom);
          setPinVerified(true);
          setResolvedKey(currentResolveKey);
          return;
        }
      }

      // 2. Non-staff (clients & guests): NEVER auto-unlock via URL query params (?t=).
      // Only honor a one-shot sessionStorage handoff if the user just verified their PIN in /galerias.
      let oneShotToken = '';
      try {
        const key = getPinHandoffStorageKey(slug);
        const raw = window.sessionStorage.getItem(key);
        if (raw) {
          window.sessionStorage.removeItem(key);
          const parsed = JSON.parse(raw) as { accessToken?: string; ts?: number };
          if (
            parsed.accessToken &&
            typeof parsed.ts === 'number' &&
            Date.now() - parsed.ts < PIN_HANDOFF_TTL_MS
          ) {
            oneShotToken = parsed.accessToken;
          }
        }
      } catch {
        oneShotToken = '';
      }

      if (oneShotToken) {
        const resolved = await resolveGuestGalleryAccess({ token: oneShotToken, slug });
        if (!active) return;
        if (resolved) {
          const ok = await hydrateGuestBundle(resolved.accessToken);
          if (!active) return;
          if (ok) {
            setIsAssignedPhotographer(false);
            setResolvedKey(currentResolveKey);
            return;
          }
        }
      }

      if (!active) return;
      // Stay strictly locked behind PIN verification with zero pre-loaded photos
      setAccessMode('none');
      setIsAssignedPhotographer(false);
      setGallery(null);
      setPhotos([]);
      setSelections([]);
      setComments([]);
      setReplies([]);
      setDeliveries([]);
      setGuestGallery(null);
      setGuestPhotos([]);
      setGuestSelections([]);
      setGuestComments([]);
      setPinVerified(false);
      setResolvedKey(currentResolveKey);
    }

    void load();
    return () => {
      active = false;
    };
  }, [authReady, slug, user, isAdmin, isPhotographer, currentResolveKey, hydrateGuestBundle]);

  const activeTitle = accessMode === 'auth' ? gallery?.title || '' : guestGallery?.title || '';
  const activeType = accessMode === 'auth' ? gallery?.galleryType : guestGallery?.galleryType;
  const allowSelection =
    accessMode === 'auth' ? Boolean(gallery?.allowSelection) : Boolean(guestGallery?.allowSelection);
  const allowDownload =
    accessMode === 'auth' ? Boolean(gallery?.allowDownload) : Boolean(guestGallery?.allowDownload);

  const displayPhotos: DisplayPhoto[] =
    accessMode === 'auth'
      ? photos.map((p) => ({
          id: p.id,
          originalFilename: p.originalFilename,
          urlOriginal: p.urlOriginal,
          urlWeb: p.urlWeb,
          urlThumb: p.urlThumb,
          width: p.width,
          height: p.height,
        }))
      : guestPhotos.map((p) => ({
          id: p.id,
          originalFilename: p.originalFilename,
          urlOriginal: p.urlOriginal,
          urlWeb: p.urlWeb,
          urlThumb: p.urlThumb,
          width: p.width,
          height: p.height,
        }));

  const displaySelections: DisplaySelection[] =
    accessMode === 'auth'
      ? [
          ...selections.map((s) => ({
            id: s.id,
            photoId: s.photoId,
            isFavorite: s.isFavorite,
            clientNote: s.clientNote,
            status: s.status,
          })),
          ...guestSelections.map((gs) => ({
            id: `guest_${gs.id}`,
            photoId: gs.photoId,
            isFavorite: gs.isFavorite,
            clientNote: gs.clientNote,
            status: gs.status,
            guestName: gs.guestName,
          })),
        ]
      : guestSelections.map((s) => ({
          id: s.id,
          photoId: s.photoId,
          isFavorite: s.isFavorite,
          clientNote: s.clientNote,
          status: s.status,
          guestName: s.guestName,
        }));

  const displayComments: DisplayComment[] =
    accessMode === 'auth'
      ? [
          ...comments.map((c) => ({
            id: c.id,
            photoId: c.photoId,
            authorName: c.authorName,
            body: c.body,
            isResolved: c.isResolved,
          })),
          ...guestComments.map((gc) => ({
            id: `guest_${gc.id}`,
            photoId: gc.photoId,
            authorName: gc.authorName,
            authorRole: gc.authorRole,
            body: gc.body,
            isResolved: gc.isResolved,
          })),
        ]
      : guestComments.map((c) => ({
          id: c.id,
          photoId: c.photoId,
          authorName: c.authorName,
          authorRole: c.authorRole,
          body: c.body,
          isResolved: c.isResolved,
        }));

  const filteredPhotos =
    showAllOrFavorites === 'favorites'
      ? displayPhotos.filter((ph) =>
          displaySelections.some((s) => s.photoId === ph.id && s.isFavorite)
        )
      : displayPhotos;

  const activePhoto = activePhotoIndex !== null ? filteredPhotos[activePhotoIndex] ?? null : null;

  const openPhotoAt = (idx: number) => {
    const target = filteredPhotos[idx];
    if (target) {
      const existingSel = displaySelections.find((s) => s.photoId === target.id);
      setNoteInput(existingSel?.clientNote || '');
    }
    setActivePhotoIndex(idx);
  };

  const persistGuestName = (val: string) => {
    setGuestName(val);
    try {
      window.localStorage.setItem('owiin_guest_name', val);
    } catch {
      // Ignore storage restrictions
    }
  };

  const handleMandatoryPinUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    const entered = pinInput.trim();
    if (!entered) return;
    setPinChecking(true);
    setPinError('');

    // If signed in as the registered client owner, verify PIN and unlock authenticated client view
    if (user?.emailVerified && user.email) {
      try {
        const clientGal = await getGalleryBySlug(slug, false, user.email.toLowerCase());
        if (clientGal) {
          const valid = await verifyGalleryPin({
            enteredPin: entered,
            salt: clientGal.slug,
            storedHash: clientGal.accessCodeHash,
            fallbackAccessCode: clientGal.accessCode,
          });
          if (!valid) {
            setPinChecking(false);
            setPinError(lang === 'es' ? 'PIN incorrecto.' : 'Incorrect PIN.');
            return;
          }
          const email = user.email.toLowerCase();
          const [phs, sels, coms, reps, dels] = await Promise.all([
            listPhotosForGallery(clientGal.id, false, email),
            listSelectionsForGallery(clientGal.id, false, email),
            listCommentsForGallery(clientGal.id, false, email),
            listRepliesForGallery(clientGal.id, false, email),
            listFinalDeliveries(false, email, clientGal.eventId),
          ]);
          setAccessMode('auth');
          setGallery(clientGal);
          setPhotos(phs);
          setSelections(sels);
          setComments(coms);
          setReplies(reps);
          setDeliveries(dels);
          setPinVerified(true);
          setPinChecking(false);
          return;
        }
      } catch {
        // Fall through to PIN lookup index
      }
    }

    // Standard mandatory PIN access (works without login for any client)
    const resolved = await resolveGuestGalleryAccess({ slug, pin: entered });
    if (!resolved) {
      setPinChecking(false);
      setPinError(
        lang === 'es'
          ? 'PIN incorrecto o la galería aún no está publicada.'
          : 'Incorrect PIN or gallery is not published yet.'
      );
      return;
    }

    const ok = await hydrateGuestBundle(resolved.accessToken);
    setPinChecking(false);
    if (!ok) {
      setPinError(
        lang === 'es' ? 'No se pudo cargar la galería.' : 'Unable to load gallery.'
      );
    }
  };

  const handleToggleSelect = async (photo: DisplayPhoto) => {
    if (!allowSelection) return;

    if (accessMode === 'auth' && gallery && user?.email) {
      if (isStaffViewer && gallery.accessToken) {
        const existingG = guestSelections.find((s) => s.photoId === photo.id);
        await toggleGuestPhotoSelection({
          accessToken: gallery.accessToken,
          galleryId: gallery.id,
          eventId: gallery.eventId,
          photoId: photo.id,
          originalFilename: photo.originalFilename,
          guestName: user.displayName || 'Estudio',
          existing: existingG,
          isFavorite: !existingG?.isFavorite,
          clientNote: noteInput,
        });
        const gBundle = await listGuestGalleryBundle(gallery.accessToken);
        if (gBundle) setGuestSelections(gBundle.selections);
        return;
      }

      const existing = selections.find((s) => s.photoId === photo.id);
      if (existing?.status === 'approved' && !isAdmin) return;
      await togglePhotoSelection({
        existing,
        eventId: gallery.eventId,
        galleryId: gallery.id,
        photoId: photo.id,
        clientUid: user.uid,
        clientEmail: gallery.clientEmail,
        isFavorite: !existing?.isFavorite,
        clientNote: noteInput,
      });
      const updated = await listSelectionsForGallery(gallery.id, isAdmin, user.email.toLowerCase());
      setSelections(updated);
      return;
    }

    if (accessMode === 'guest' && guestGallery && guestToken) {
      const existing = guestSelections.find((s) => s.photoId === photo.id);
      if (existing?.status === 'approved') return;
      await toggleGuestPhotoSelection({
        accessToken: guestToken,
        galleryId: guestGallery.galleryId,
        eventId: guestGallery.eventId,
        photoId: photo.id,
        originalFilename: photo.originalFilename,
        guestName: guestName.trim() || 'Cliente',
        existing,
        isFavorite: !existing?.isFavorite,
        clientNote: noteInput,
      });
      const bundle = await listGuestGalleryBundle(guestToken);
      if (bundle) setGuestSelections(bundle.selections);
    }
  };

  const handleSaveNote = async (photo: DisplayPhoto) => {
    if (!allowSelection) return;

    if (accessMode === 'auth' && gallery && user?.email) {
      if (isStaffViewer && gallery.accessToken) {
        const existingG = guestSelections.find((s) => s.photoId === photo.id);
        await toggleGuestPhotoSelection({
          accessToken: gallery.accessToken,
          galleryId: gallery.id,
          eventId: gallery.eventId,
          photoId: photo.id,
          originalFilename: photo.originalFilename,
          guestName: user.displayName || 'Estudio',
          existing: existingG,
          isFavorite: true,
          clientNote: noteInput,
        });
        const gBundle = await listGuestGalleryBundle(gallery.accessToken);
        if (gBundle) setGuestSelections(gBundle.selections);
        setStatusFeedback(lang === 'es' ? 'Nota guardada en la selección.' : 'Selection note saved.');
        return;
      }

      const existing = selections.find((s) => s.photoId === photo.id);
      await togglePhotoSelection({
        existing,
        eventId: gallery.eventId,
        galleryId: gallery.id,
        photoId: photo.id,
        clientUid: user.uid,
        clientEmail: gallery.clientEmail,
        isFavorite: true,
        clientNote: noteInput,
      });
      const updated = await listSelectionsForGallery(gallery.id, isAdmin, user.email.toLowerCase());
      setSelections(updated);
      setStatusFeedback(lang === 'es' ? 'Nota guardada en tu selección.' : 'Selection note saved.');
      return;
    }

    if (accessMode === 'guest' && guestGallery && guestToken) {
      const existing = guestSelections.find((s) => s.photoId === photo.id);
      if (existing?.status === 'approved') return;
      await toggleGuestPhotoSelection({
        accessToken: guestToken,
        galleryId: guestGallery.galleryId,
        eventId: guestGallery.eventId,
        photoId: photo.id,
        originalFilename: photo.originalFilename,
        guestName: guestName.trim() || 'Cliente',
        existing,
        isFavorite: true,
        clientNote: noteInput,
      });
      const bundle = await listGuestGalleryBundle(guestToken);
      if (bundle) setGuestSelections(bundle.selections);
      setStatusFeedback(
        lang === 'es'
          ? `Nota guardada en ${photo.originalFilename}.`
          : `Note saved for ${photo.originalFilename}.`
      );
    }
  };

  const handleSubmitSelections = async () => {
    const favoriteOnes = displaySelections.filter((s) => s.isFavorite);
    if (favoriteOnes.length === 0) return;

    const summaryLines = favoriteOnes.map((s) => {
      const ph = displayPhotos.find((p) => p.id === s.photoId);
      const fname = ph?.originalFilename || s.photoId;
      return s.clientNote ? `• ${fname} — "${s.clientNote}"` : `• ${fname}`;
    });

    if (accessMode === 'auth' && gallery && user?.email && !isStaffViewer) {
      const draftOnes = selections.filter((s) => s.status === 'draft');
      if (draftOnes.length === 0) return;

      await submitGallerySelections({
        selections: draftOnes,
        eventId: gallery.eventId,
        galleryId: gallery.id,
        galleryTitle: gallery.title,
        clientEmail: gallery.clientEmail,
      });
      await fetch('/api/notify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          to: gallery.photographerEmail || ADMIN_BOOTSTRAPPED_EMAIL,
          subject: `Selección enviada · ${gallery.title}`,
          message: `${gallery.clientEmail} eligió ${favoriteOnes.length} fotografías:\n${summaryLines.join('\n')}`,
        }),
      }).catch(() => null);

      const updated = await listSelectionsForGallery(gallery.id, false, user.email.toLowerCase());
      setSelections(updated);
    } else if (accessMode === 'guest' && guestGallery && guestToken) {
      const draftOnes = guestSelections.filter((s) => s.status === 'draft' && s.isFavorite);
      if (draftOnes.length > 0) {
        await submitGuestSelections({
          accessToken: guestToken,
          selections: draftOnes,
          guestName: guestName.trim() || 'Cliente',
        });
      }
      await fetch('/api/notify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          to: ADMIN_BOOTSTRAPPED_EMAIL,
          subject: `Selección de cliente (${guestName.trim() || 'Cliente'}) · ${guestGallery.title}`,
          message: `${guestName.trim() || 'Cliente'} eligió ${favoriteOnes.length} fotografías con PIN:\n${summaryLines.join('\n')}`,
          actionUrl: `${window.location.origin}/fotografo`,
          actionLabel: 'Revisar en Panel Fotógrafo',
        }),
      }).catch(() => null);

      const bundle = await listGuestGalleryBundle(guestToken);
      if (bundle) setGuestSelections(bundle.selections);
    }

    const waText = encodeURIComponent(
      `Hola owiin.raw, soy ${guestName.trim() || user?.displayName || 'cliente'}. Estas son las ${favoriteOnes.length} fotografías que me gustaría quedarme de "${activeTitle}":\n\n${summaryLines.join('\n')}`
    );
    setSubmittedWhatsappUrl(`https://wa.me/${STUDIO_WHATSAPP_NUMBER}?text=${waText}`);
    setStatusFeedback(
      lang === 'es'
        ? `¡Listo! Guardamos tus ${favoriteOnes.length} fotografías elegidas para el estudio owiin.raw.`
        : `Done! Saved your ${favoriteOnes.length} chosen photographs for owiin.raw studio.`
    );
  };

  const handleCreateComment = async (photoId: string) => {
    const text = commentInput.trim();
    if (!text) return;

    if (accessMode === 'auth' && gallery && user?.email) {
      if (isStaffViewer && gallery.accessToken) {
        await createGuestComment({
          accessToken: gallery.accessToken,
          galleryId: gallery.id,
          eventId: gallery.eventId,
          photoId,
          authorRole: isAdmin ? 'admin' : 'photographer',
          authorName: user.displayName || (isAdmin ? 'Admin owiin.raw' : 'Fotógrafo owiin.raw'),
          body: text,
        });
        setCommentInput('');
        const gBundle = await listGuestGalleryBundle(gallery.accessToken);
        if (gBundle) setGuestComments(gBundle.comments);
        return;
      }

      await createComment({
        eventId: gallery.eventId,
        galleryId: gallery.id,
        photoId,
        authorUid: user.uid,
        clientEmail: gallery.clientEmail,
        authorName: user.displayName || user.email,
        body: text,
        isAdminAuthor: isAdmin,
      });
      await fetch('/api/notify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          to: isAdmin ? gallery.clientEmail : gallery.photographerEmail || ADMIN_BOOTSTRAPPED_EMAIL,
          subject: `Nuevo comentario · ${gallery.title}`,
          message: `${user.displayName || user.email}: "${text}"`,
          actionUrl: `${window.location.origin}/g/${gallery.slug}`,
        }),
      }).catch(() => null);
      setCommentInput('');
      const updated = await listCommentsForGallery(gallery.id, isAdmin, user.email.toLowerCase());
      setComments(updated);
      return;
    }

    if (accessMode === 'guest' && guestGallery && guestToken) {
      await createGuestComment({
        accessToken: guestToken,
        galleryId: guestGallery.galleryId,
        eventId: guestGallery.eventId,
        photoId,
        authorRole: 'guest',
        authorName: guestName.trim() || 'Cliente',
        body: text,
      });
      await fetch('/api/notify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          to: ADMIN_BOOTSTRAPPED_EMAIL,
          subject: `Nuevo comentario · ${guestGallery.title}`,
          message: `${guestName.trim() || 'Cliente'}: "${text}"`,
          actionUrl: `${window.location.origin}/fotografo`,
        }),
      }).catch(() => null);
      setCommentInput('');
      const bundle = await listGuestGalleryBundle(guestToken);
      if (bundle) setGuestComments(bundle.comments);
    }
  };

  const handleSendReply = async (comment: CommentRecord) => {
    if (accessMode !== 'auth' || !gallery || !user?.email) return;
    const body = (replyDrafts[comment.id] || '').trim();
    if (!body) return;
    const authorRole: 'admin' | 'photographer' | 'client' = isAdmin
      ? 'admin'
      : isAssignedPhotographer
        ? 'photographer'
        : 'client';
    await createCommentReply({
      commentId: comment.id,
      eventId: gallery.eventId,
      galleryId: gallery.id,
      clientEmail: gallery.clientEmail,
      authorUid: user.uid,
      authorRole,
      authorName: user.displayName || user.email,
      body,
    });
    await fetch('/api/notify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        to: isStaffViewer
          ? gallery.clientEmail
          : gallery.photographerEmail || ADMIN_BOOTSTRAPPED_EMAIL,
        subject: `Nueva respuesta · ${gallery.title}`,
        message: `${user.displayName || user.email} respondió: "${body}"`,
        actionUrl: `${window.location.origin}/g/${gallery.slug}`,
      }),
    }).catch(() => null);
    setReplyDrafts((prev) => ({ ...prev, [comment.id]: '' }));
    const updated = await listRepliesForGallery(gallery.id, isAdmin, user.email.toLowerCase());
    setReplies(updated);
  };

  const handleDownloadAllZip = async () => {
    if (!allowDownload || displayPhotos.length === 0) return;
    setZipProgress(1);
    try {
      const targetList =
        accessMode === 'auth'
          ? photos
          : guestPhotos.map((gp) => ({
              ...gp,
              clientEmail: '',
              adminUid: '',
              storageProvider: 'external-url' as const,
              storageKeyOriginal: '',
              storageKeyWeb: '',
              storageKeyThumb: '',
              mimeType: 'image/jpeg',
              fileSizeBytes: 0,
              processingStatus: 'ready' as const,
            }));
      const packaged = await downloadPhotosAsZip(targetList, `${slug}.zip`, (pct) =>
        setZipProgress(pct)
      );
      if (accessMode === 'auth' && gallery) {
        const matchingDel = deliveries.find((d) => d.galleryId === gallery.id);
        if (matchingDel) {
          await incrementDeliveryDownload(matchingDel);
          setDeliveries((prev) =>
            prev.map((d) =>
              d.id === matchingDel.id ? { ...d, downloadCount: d.downloadCount + 1 } : d
            )
          );
        }
      }
      setStatusFeedback(
        lang === 'es'
          ? `ZIP generado con ${packaged} fotografías.`
          : `ZIP downloaded with ${packaged} photographs.`
      );
    } catch (err) {
      setStatusFeedback(err instanceof Error ? err.message : 'Error generando ZIP');
    } finally {
      setZipProgress(null);
    }
  };

  const selectedCount = displaySelections.filter((s) => s.isFavorite).length;
  const draftCount = displaySelections.filter((s) => s.status === 'draft' && s.isFavorite).length;
  const hasUnlockedGallery =
    (accessMode === 'auth' && Boolean(gallery) && pinVerified) ||
    (accessMode === 'guest' && Boolean(guestGallery) && pinVerified);

  return (
    <div className="min-h-screen bg-[#2B010B] text-[#FFE7EA]">
      <SiteHeader />

      <main className="mx-auto max-w-[1440px] px-6 py-10 md:px-10">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
          <Link
            href="/galerias"
            className="inline-flex items-center gap-2 font-mono text-xs text-[#FF6B7A] hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>{lang === 'es' ? 'Volver a galerías' : 'Back to galleries'}</span>
          </Link>

          {hasUnlockedGallery && isStaffViewer && (
            <div className="inline-flex items-center gap-2 rounded-lg border border-[#FF6B7A]/50 bg-[#540012]/60 px-3 py-1.5 font-mono text-[11px] text-[#FF6B7A]">
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>
                {isAdmin
                  ? 'Vista previa Admin · Clientes siempre ingresan con PIN'
                  : 'Vista previa Fotógrafo asignado · Clientes siempre ingresan con PIN'}
              </span>
            </div>
          )}

          {hasUnlockedGallery && accessMode === 'guest' && (
            <span className="font-mono text-[11px] text-[#FF6B7A]/85">
              {lang === 'es' ? 'Acceso validado con PIN obligatorio' : 'Mandatory PIN access verified'}
            </span>
          )}
        </div>

        {loading ? (
          <div className="rounded-2xl border border-[#8F001A]/50 bg-[#540012]/30 p-10 text-center font-mono text-sm text-[#FFE7EA]/70">
            {lang === 'es' ? 'Verificando acceso de la galería...' : 'Checking gallery access...'}
          </div>
        ) : !hasUnlockedGallery ? (
          <div className="mx-auto max-w-lg rounded-2xl border border-[#8F001A] bg-[#540012]/45 p-8 space-y-6">
            <div className="space-y-2 text-center">
              <KeyRound className="mx-auto h-8 w-8 text-[#FF6B7A]" />
              <p className="font-mono text-xs text-[#FF6B7A]">{slug}</p>
              <h1 className="text-2xl font-bold">
                {lang === 'es'
                  ? 'Ingresa el PIN para ver tu galería'
                  : 'Enter your PIN to view this gallery'}
              </h1>
              <p className="text-sm text-[#FFE7EA]/75">
                {lang === 'es'
                  ? 'Acceso exclusivo con PIN. No necesitas crear cuenta: escribe el PIN que te compartió el fotógrafo o estudio.'
                  : 'Mandatory PIN access. No account needed — enter the PIN shared by your photographer.'}
              </p>
            </div>

            <form onSubmit={(e) => void handleMandatoryPinUnlock(e)} className="space-y-4">
              <div>
                <label className="mb-1.5 block font-mono text-xs text-[#FFE7EA]/70">
                  {lang === 'es' ? 'Tu nombre (opcional)' : 'Your name (optional)'}
                </label>
                <input
                  type="text"
                  value={guestName}
                  onChange={(e) => persistGuestName(e.target.value)}
                  placeholder={lang === 'es' ? 'Ej. Elena & Mateo' : 'e.g. Elena & Mateo'}
                  className="w-full rounded-lg border border-[#8F001A] bg-[#2B010B] px-4 py-2.5 text-sm text-[#FFE7EA] focus:border-[#FF6B7A] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1.5 block font-mono text-xs text-[#FFE7EA]/70">
                  PIN de acceso obligatorio
                </label>
                <input
                  type="password"
                  required
                  value={pinInput}
                  onChange={(e) => setPinInput(e.target.value)}
                  placeholder="••••••"
                  autoFocus
                  className="w-full rounded-lg border border-[#8F001A] bg-[#2B010B] px-4 py-2.5 font-mono text-sm tracking-widest text-[#FFE7EA] focus:border-[#FF6B7A] focus:outline-none"
                />
              </div>

              {pinError && <p className="font-mono text-xs text-[#FF6B7A]">{pinError}</p>}

              <button
                type="submit"
                disabled={pinChecking}
                className="w-full rounded-lg bg-[#D4193C] px-4 py-3 text-sm font-semibold text-[#FFE7EA] hover:bg-[#FF6B7A] hover:text-[#2B010B] disabled:opacity-60"
              >
                {pinChecking
                  ? lang === 'es'
                    ? 'Verificando PIN...'
                    : 'Verifying PIN...'
                  : lang === 'es'
                    ? 'Entrar y ver fotografías'
                    : 'Unlock and view photographs'}
              </button>
            </form>

            {!user && (
              <div className="border-t border-[#8F001A]/50 pt-5 space-y-4">
                <div className="text-center space-y-2">
                  <p className="text-xs text-[#FFE7EA]/60">
                    {lang === 'es'
                      ? '¿Eres parte del equipo del estudio?'
                      : 'Are you part of the studio team?'}
                  </p>
                  <button
                    type="button"
                    onClick={() => setShowStaffLogin((prev) => !prev)}
                    className="inline-flex items-center gap-2 rounded-lg border border-[#8F001A] bg-[#2B010B] px-4 py-2 text-xs font-semibold text-[#FFE7EA] hover:border-[#FF6B7A]"
                  >
                    <LogIn className="h-3.5 w-3.5" />
                    <span>
                      {showStaffLogin
                        ? lang === 'es'
                          ? 'Ocultar acceso estudio'
                          : 'Hide studio login'
                        : lang === 'es'
                          ? 'Acceso Estudio (Correo y contraseña)'
                          : 'Studio Login (Email & Password)'}
                    </span>
                  </button>
                </div>

                {showStaffLogin && (
                  <div className="rounded-xl border border-[#8F001A]/70 bg-[#2B010B]/70 p-4">
                    <StudioEmailLoginForm
                      compact
                      title={lang === 'es' ? 'Acceso Estudio' : 'Studio Sign-In'}
                      subtitle={
                        lang === 'es'
                          ? 'Ingresa con tu correo y contraseña autorizados.'
                          : 'Sign in with your authorized studio email and password.'
                      }
                    />
                  </div>
                )}
              </div>
            )}
          </div>
        ) : (
          <GallerySecurityShield
            active={!allowDownload}
            clientEmail={
              accessMode === 'auth'
                ? user?.email || gallery?.clientEmail
                : guestName.trim() || slug
            }
            lang={lang}
          >
            <div className="space-y-8">
              {/* Gallery Header */}
              <div className="flex flex-col gap-5 border-b border-[#8F001A]/50 pb-6 md:flex-row md:items-end md:justify-between">
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-2 font-mono text-xs text-[#FF6B7A] tabular-nums">
                    <span>{activeType === 'final' ? 'Entrega Final' : 'Pre-selección'}</span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {displayPhotos.length}{' '}
                      {activeType === 'final'
                        ? lang === 'es'
                          ? 'fotografías entregadas'
                          : 'delivered photographs'
                        : lang === 'es'
                          ? 'fotografías'
                          : 'photographs'}
                    </span>
                    {allowSelection && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>
                          {selectedCount}
                          {guestGallery?.maxSelections
                            ? ` / ${guestGallery.maxSelections}`
                            : ''}{' '}
                          elegidas
                        </span>
                      </>
                    )}
                    <span aria-hidden="true">·</span>
                    <span>
                      {allowDownload
                        ? lang === 'es'
                          ? 'Descarga habilitada'
                          : 'Downloads enabled'
                        : lang === 'es'
                          ? 'Protegida · Solo visualización'
                          : 'Protected · View only'}
                    </span>
                  </div>
                  <h1 className="text-3xl font-bold tracking-tight">{activeTitle}</h1>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  {allowSelection && selectedCount > 0 && !isStaffViewer && (
                    <button
                      type="button"
                      onClick={() => void handleSubmitSelections()}
                      className="inline-flex items-center gap-2 rounded-lg bg-[#D4193C] px-5 py-2.5 text-sm font-semibold text-[#FFE7EA] hover:bg-[#FF6B7A] hover:text-[#2B010B]"
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      <span>
                        {draftCount > 0
                          ? lang === 'es'
                            ? `Enviar mis ${selectedCount} fotos elegidas`
                            : `Submit ${selectedCount} chosen photos`
                          : lang === 'es'
                            ? `Reenviar resumen (${selectedCount})`
                            : `Resend summary (${selectedCount})`}
                      </span>
                    </button>
                  )}

                  {allowDownload && displayPhotos.length > 0 && (
                    <button
                      type="button"
                      disabled={zipProgress !== null}
                      onClick={() => void handleDownloadAllZip()}
                      className="inline-flex items-center gap-2 rounded-lg bg-[#D4193C] px-5 py-2.5 text-sm font-semibold text-[#FFE7EA] hover:bg-[#FF6B7A] hover:text-[#2B010B] disabled:opacity-60"
                    >
                      <Archive className="h-4 w-4" />
                      <span>
                        {zipProgress !== null
                          ? `${lang === 'es' ? 'Empaquetando ZIP' : 'Creating ZIP'} (${zipProgress}%)`
                          : lang === 'es'
                            ? 'Descargar todas (ZIP)'
                            : 'Download all (ZIP)'}
                      </span>
                    </button>
                  )}

                  {accessMode === 'auth' &&
                    allowDownload &&
                    deliveries
                      .filter((del) => Boolean(del.archiveUrl))
                      .map((del) => (
                        <button
                          key={del.id}
                          type="button"
                          onClick={async () => {
                            await incrementDeliveryDownload(del);
                            if (del.archiveUrl) {
                              window.open(del.archiveUrl, '_blank', 'noopener,noreferrer');
                            }
                          }}
                          className="inline-flex items-center gap-2 rounded-lg border border-[#FF6B7A] bg-[#540012] px-4 py-2.5 text-xs font-semibold text-[#FFE7EA] hover:bg-[#D4193C]"
                        >
                          <Download className="h-3.5 w-3.5" />
                          <span>{del.title}</span>
                        </button>
                      ))}
                </div>
              </div>

              {/* Client Selection Bar (Guest Identity + Filter) */}
              {allowSelection && (
                <div className="flex flex-col gap-4 rounded-2xl border border-[#8F001A]/70 bg-[#540012]/40 p-5 md:flex-row md:items-center md:justify-between">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                    {accessMode === 'guest' && (
                      <div className="flex items-center gap-2">
                        <UserCheck className="h-4 w-4 shrink-0 text-[#FF6B7A]" />
                        <input
                          type="text"
                          value={guestName}
                          onChange={(e) => persistGuestName(e.target.value)}
                          placeholder="Tu nombre"
                          aria-label="Tu nombre"
                          className="w-44 rounded-lg border border-[#8F001A] bg-[#2B010B] px-3 py-1.5 text-xs text-[#FFE7EA] focus:border-[#FF6B7A] focus:outline-none"
                        />
                      </div>
                    )}
                    <p className="text-xs text-[#FFE7EA]/80">
                      {lang === 'es'
                        ? 'Toca el corazón en las fotografías que te gustaría quedarte y luego presiona "Enviar mis fotos elegidas".'
                        : 'Tap the heart on the photos you want to keep, then click Submit.'}
                    </p>
                  </div>

                  <div className="inline-flex items-center gap-1 rounded-lg border border-[#8F001A] bg-[#2B010B] p-1 shrink-0 self-start md:self-auto">
                    <button
                      type="button"
                      onClick={() => setShowAllOrFavorites('all')}
                      className={`rounded-md px-3 py-1 text-xs font-semibold transition-colors ${
                        showAllOrFavorites === 'all'
                          ? 'bg-[#D4193C] text-[#FFE7EA]'
                          : 'text-[#FFE7EA]/70 hover:text-[#FFE7EA]'
                      }`}
                    >
                      Todas ({displayPhotos.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowAllOrFavorites('favorites')}
                      className={`rounded-md px-3 py-1 text-xs font-semibold transition-colors ${
                        showAllOrFavorites === 'favorites'
                          ? 'bg-[#D4193C] text-[#FFE7EA]'
                          : 'text-[#FFE7EA]/70 hover:text-[#FFE7EA]'
                      }`}
                    >
                      Elegidas ({selectedCount})
                    </button>
                  </div>
                </div>
              )}

              {statusFeedback && (
                <div className="flex flex-col gap-3 rounded-xl border border-[#FF6B7A]/60 bg-[#540012]/70 px-5 py-4 text-sm text-[#FFE7EA] sm:flex-row sm:items-center sm:justify-between">
                  <span>{statusFeedback}</span>
                  {submittedWhatsappUrl && (
                    <a
                      href={submittedWhatsappUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#D4193C] px-4 py-2 text-xs font-semibold text-[#FFE7EA] hover:bg-[#FF6B7A] hover:text-[#2B010B] shrink-0"
                    >
                      <Send className="h-3.5 w-3.5" />
                      <span>
                        {lang === 'es'
                          ? 'También avisar por WhatsApp'
                          : 'Also notify via WhatsApp'}
                      </span>
                    </a>
                  )}
                </div>
              )}

              {/* Photo Grid */}
              {filteredPhotos.length === 0 ? (
                <div className="rounded-2xl border border-[#8F001A]/50 bg-[#540012]/30 p-10 text-center text-sm text-[#FFE7EA]/70">
                  {showAllOrFavorites === 'favorites'
                    ? lang === 'es'
                      ? 'Aún no has marcado fotografías favoritas.'
                      : 'You have not marked any favorite photographs yet.'
                    : lang === 'es'
                      ? 'Aún no hay fotografías en esta galería.'
                      : 'There are no photographs in this gallery yet.'}
                </div>
              ) : (
                <div className="space-y-8">
                  <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
                    {filteredPhotos.slice(0, visibleCount).map((photo, idx) => {
                      const sel = displaySelections.find((s) => s.photoId === photo.id);
                      const photoComments = displayComments.filter((c) => c.photoId === photo.id);
                      return (
                        <div
                          key={photo.id}
                          className={`group overflow-hidden rounded-2xl border transition-colors ${
                            sel?.isFavorite
                              ? 'border-[#FF6B7A] bg-[#540012]/65'
                              : 'border-[#8F001A]/60 bg-[#540012]/35'
                          }`}
                        >
                          <div className="relative aspect-[4/3] overflow-hidden bg-[#2B010B]">
                            <ProtectedPhotoFrame
                              src={photo.urlThumb || photo.urlWeb}
                              alt={photo.originalFilename}
                              protectedMode={!allowDownload}
                              watermarkLabel="owiin.raw-owiin.raw"
                              className="h-full w-full"
                              imgClassName="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                            />
                            <button
                              type="button"
                              onClick={() => openPhotoAt(idx)}
                              aria-label="Ver en pantalla completa"
                              className="absolute inset-0 z-20 flex items-end justify-end p-3 bg-gradient-to-t from-[#2B010B]/70 via-transparent to-transparent"
                            >
                              <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-[#2B010B]/80 text-[#FFE7EA]">
                                <Expand className="h-4 w-4" />
                              </span>
                            </button>
                          </div>

                          <div className="flex items-center justify-between gap-3 px-4 py-3">
                            <div className="min-w-0">
                              <p className="truncate font-mono text-xs text-[#FFE7EA]">
                                {photo.originalFilename}
                              </p>
                              <p className="truncate font-mono text-[11px] text-[#FFE7EA]/60 tabular-nums">
                                {sel?.clientNote
                                  ? `Nota: ${sel.clientNote}`
                                  : `${photo.width}×${photo.height} · ${photoComments.length} com.`}
                              </p>
                            </div>

                            <div className="flex items-center gap-2 shrink-0">
                              {allowDownload && photo.urlOriginal && (
                                <a
                                  href={photo.urlOriginal}
                                  download={photo.originalFilename}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  aria-label="Descargar original"
                                  className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#8F001A] text-[#FFE7EA]/80 hover:border-[#FF6B7A] hover:text-[#FF6B7A]"
                                >
                                  <Download className="h-4 w-4" />
                                </a>
                              )}

                              {allowSelection && (
                                <button
                                  type="button"
                                  onClick={() => void handleToggleSelect(photo)}
                                  aria-label="Me la quedo"
                                  className={`inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-colors ${
                                    sel?.isFavorite
                                      ? 'bg-[#D4193C] text-[#FFE7EA]'
                                      : 'border border-[#8F001A] text-[#FFE7EA]/80 hover:border-[#FF6B7A]'
                                  }`}
                                >
                                  <Heart
                                    className={`h-3.5 w-3.5 ${sel?.isFavorite ? 'fill-current' : ''}`}
                                  />
                                  <span>
                                    {sel?.status === 'approved'
                                      ? 'Aprobada'
                                      : sel?.isFavorite
                                        ? 'Elegida'
                                        : 'Me la quedo'}
                                  </span>
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {visibleCount < filteredPhotos.length && (
                    <div className="flex justify-center">
                      <button
                        type="button"
                        onClick={() => setVisibleCount((prev) => prev + PAGE_BLOCK_SIZE)}
                        className="rounded-lg border border-[#8F001A] bg-[#540012]/60 px-6 py-2.5 text-sm font-medium text-[#FFE7EA] hover:border-[#FF6B7A]"
                      >
                        {lang === 'es'
                          ? `Cargar más fotografías (${filteredPhotos.length - visibleCount} restantes)`
                          : `Load more photographs (${filteredPhotos.length - visibleCount} remaining)`}
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* Gallery Comments & Replies Thread */}
              <section className="rounded-2xl border border-[#8F001A]/70 bg-[#540012]/35 p-6 md:p-8 space-y-6">
                <div className="flex items-center gap-2">
                  <MessageSquare className="h-5 w-5 text-[#FF6B7A]" />
                  <h2 className="text-xl font-bold">
                    {lang === 'es' ? 'Comentarios y notas de edición' : 'Comments & Editing Notes'}
                  </h2>
                </div>

                <div className="flex flex-col gap-3 sm:flex-row">
                  <input
                    type="text"
                    value={commentInput}
                    onChange={(e) => setCommentInput(e.target.value)}
                    placeholder={
                      lang === 'es'
                        ? 'Escribe un comentario general sobre la galería...'
                        : 'Write a general comment about this gallery...'
                    }
                    className="flex-1 rounded-lg border border-[#8F001A] bg-[#2B010B] px-4 py-2.5 text-sm text-[#FFE7EA] placeholder:text-[#FFE7EA]/40 focus:border-[#FF6B7A] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => void handleCreateComment('')}
                    className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#D4193C] px-5 py-2.5 text-sm font-semibold text-[#FFE7EA] hover:bg-[#FF6B7A] hover:text-[#2B010B]"
                  >
                    <Send className="h-4 w-4" />
                    <span>{lang === 'es' ? 'Enviar' : 'Send'}</span>
                  </button>
                </div>

                <div className="space-y-4">
                  {displayComments.map((com) => {
                    const isAuthComment = accessMode === 'auth' && !com.id.startsWith('guest_');
                    const thread = isAuthComment
                      ? replies.filter((r) => r.commentId === com.id)
                      : [];
                    const photoMatch = displayPhotos.find((p) => p.id === com.photoId);
                    const authCom = isAuthComment
                      ? comments.find((c) => c.id === com.id)
                      : undefined;
                    return (
                      <div
                        key={com.id}
                        className="rounded-xl border border-[#8F001A]/60 bg-[#2B010B]/80 p-5 space-y-3"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2 text-xs">
                            <span className="font-semibold text-[#FFE7EA]">{com.authorName}</span>
                            {com.authorRole && (
                              <span className="font-mono text-[11px] text-[#FF6B7A]">
                                ·{' '}
                                {com.authorRole === 'admin'
                                  ? 'Estudio'
                                  : com.authorRole === 'photographer'
                                    ? 'Fotógrafo'
                                    : 'Cliente'}
                              </span>
                            )}
                            {photoMatch && (
                              <span className="font-mono text-[#FF6B7A]">
                                · {photoMatch.originalFilename}
                              </span>
                            )}
                          </div>
                          <span className="font-mono text-xs text-[#FFE7EA]/60">
                            {com.isResolved ? 'Resuelto' : 'Abierto'}
                          </span>
                        </div>
                        <p className="text-sm text-[#FFE7EA]/85">{com.body}</p>

                        {thread.length > 0 && (
                          <div className="space-y-2 border-t border-[#8F001A]/40 pt-3 pl-4">
                            {thread.map((rep) => (
                              <div key={rep.id} className="text-xs space-y-0.5">
                                <span className="font-semibold text-[#FF6B7A]">
                                  {rep.authorName} (
                                  {rep.authorRole === 'admin'
                                    ? 'Estudio'
                                    : rep.authorRole === 'photographer'
                                      ? 'Fotógrafo'
                                      : 'Cliente'}
                                  ):
                                </span>{' '}
                                <span className="text-[#FFE7EA]/85">{rep.body}</span>
                              </div>
                            ))}
                          </div>
                        )}

                        {authCom && (
                          <div className="flex items-center gap-2 pt-2">
                            <input
                              type="text"
                              value={replyDrafts[com.id] || ''}
                              onChange={(e) =>
                                setReplyDrafts((prev) => ({ ...prev, [com.id]: e.target.value }))
                              }
                              placeholder={lang === 'es' ? 'Responder...' : 'Reply...'}
                              className="flex-1 rounded-lg border border-[#8F001A]/70 bg-[#540012]/40 px-3 py-1.5 text-xs text-[#FFE7EA] focus:border-[#FF6B7A] focus:outline-none"
                            />
                            <button
                              type="button"
                              onClick={() => void handleSendReply(authCom)}
                              className="rounded-lg border border-[#8F001A] px-3 py-1.5 text-xs font-medium text-[#FFE7EA] hover:bg-[#D4193C]"
                            >
                              {lang === 'es' ? 'Responder' : 'Reply'}
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            </div>

            {/* Private Lightbox Modal with Selection & Photo-Specific Notes */}
            {activePhoto && activePhotoIndex !== null && (
              <div className="fixed inset-0 z-50 flex flex-col justify-between bg-[#2B010B]/95 backdrop-blur-md p-4 md:p-6">
                <div className="flex items-center justify-between gap-4">
                  <p className="font-mono text-xs text-[#FF6B7A] tabular-nums">
                    {String(activePhotoIndex + 1).padStart(2, '0')} /{' '}
                    {String(filteredPhotos.length).padStart(2, '0')} ·{' '}
                    {activePhoto.originalFilename}
                  </p>
                  <button
                    type="button"
                    onClick={() => setActivePhotoIndex(null)}
                    className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-[#8F001A] bg-[#540012] text-[#FFE7EA] hover:bg-[#D4193C]"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>

                <div className="relative my-3 flex flex-1 items-center justify-center overflow-hidden">
                  <button
                    type="button"
                    onClick={() =>
                      openPhotoAt(
                        (activePhotoIndex - 1 + filteredPhotos.length) % filteredPhotos.length
                      )
                    }
                    className="absolute left-2 z-20 inline-flex h-10 w-10 items-center justify-center rounded-lg border border-[#8F001A] bg-[#2B010B]/80 text-[#FFE7EA] hover:bg-[#D4193C]"
                  >
                    <ChevronLeft className="h-5 w-5" />
                  </button>
                  <ProtectedPhotoFrame
                    src={
                      allowDownload
                        ? activePhoto.urlWeb || activePhoto.urlOriginal
                        : activePhoto.urlWeb || activePhoto.urlThumb
                    }
                    alt={activePhoto.originalFilename}
                    protectedMode={!allowDownload}
                    watermarkLabel="owiin.raw-owiin.raw"
                    className="flex items-center justify-center rounded-xl"
                    imgClassName="max-h-[66vh] max-w-full rounded-xl object-contain"
                  />
                  <button
                    type="button"
                    onClick={() => openPhotoAt((activePhotoIndex + 1) % filteredPhotos.length)}
                    className="absolute right-2 z-20 inline-flex h-10 w-10 items-center justify-center rounded-lg border border-[#8F001A] bg-[#2B010B]/80 text-[#FFE7EA] hover:bg-[#D4193C]"
                  >
                    <ChevronRight className="h-5 w-5" />
                  </button>
                </div>

                <div className="mx-auto flex w-full max-w-4xl flex-col gap-3 border-t border-[#8F001A]/60 pt-4 sm:flex-row sm:items-center">
                  {allowSelection && (
                    <>
                      <button
                        type="button"
                        onClick={() => void handleToggleSelect(activePhoto)}
                        className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold shrink-0 ${
                          displaySelections.find((s) => s.photoId === activePhoto.id)?.isFavorite
                            ? 'bg-[#D4193C] text-[#FFE7EA]'
                            : 'border border-[#8F001A] text-[#FFE7EA]'
                        }`}
                      >
                        <Heart className="h-3.5 w-3.5" />
                        <span>
                          {displaySelections.find((s) => s.photoId === activePhoto.id)?.isFavorite
                            ? lang === 'es'
                              ? 'Elegida'
                              : 'Chosen'
                            : lang === 'es'
                              ? 'Me la quedo'
                              : 'Keep photo'}
                        </span>
                      </button>
                      <input
                        type="text"
                        value={noteInput}
                        onChange={(e) => setNoteInput(e.target.value)}
                        placeholder={
                          lang === 'es'
                            ? 'Nota sobre esta foto (ej. blanco y negro, retoque...) '
                            : 'Note for this photo...'
                        }
                        className="flex-1 rounded-lg border border-[#8F001A] bg-[#540012]/50 px-3 py-2 text-xs text-[#FFE7EA]"
                      />
                      <button
                        type="button"
                        onClick={() => void handleSaveNote(activePhoto)}
                        className="rounded-lg border border-[#FF6B7A] px-3 py-2 text-xs font-medium text-[#FF6B7A] hover:bg-[#D4193C] hover:text-[#FFE7EA]"
                      >
                        {lang === 'es' ? 'Guardar nota' : 'Save note'}
                      </button>
                    </>
                  )}
                </div>
              </div>
            )}
          </GallerySecurityShield>
        )}
      </main>
    </div>
  );
}
