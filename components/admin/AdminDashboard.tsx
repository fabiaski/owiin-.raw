'use client';

import React, { useEffect, useState, useCallback, useRef } from 'react';
import Link from 'next/link';
import {
  LayoutDashboard,
  Camera,
  Users,
  Calendar,
  Image as ImageIcon,
  PackageCheck,
  LogOut,
  Plus,
  Upload,
  Trash2,
  Check,
  Bell,
  Sparkles,
  Copy,
  Download,
  UserCheck,
  UserX,
  ArrowRight,
  Lock,
  LayoutGrid,
} from 'lucide-react';
import { SiteHeader } from '@/components/layout/SiteHeader';
import { StudioEmailLoginForm } from '@/components/auth/StudioEmailLoginForm';
import { PortfolioManagerPanel } from '@/components/studio/PortfolioManagerPanel';
import { StudioEventsManager } from '@/components/studio/StudioEventsManager';
import { provisionUserWithEmailPassword } from '@/lib/firebase/client';
import { useFirebase } from '@/components/providers/FirebaseProvider';
import {
  listPhotographers,
  createPhotographer,
  togglePhotographerActive,
  deletePhotographerRecord,
  listClients,
  createClient,
  deleteClientRecord,
  listEvents,
  listGalleries,
  listPhotosForGallery,
  createPhotoRecord,
  deletePhotoRecord,
  listSelectionsForGallery,
  approveSelection,
  listCommentsForGallery,
  listRepliesForGallery,
  createCommentReply,
  resolveComment,
  listNotifications,
  markNotificationRead,
  listFinalDeliveries,
  createFinalDelivery,
  exportPlatformBackup,
  seedSamplePlatformData,
  syncGuestGalleryMirror,
  listGuestSelectionsForGallery,
  listGuestCommentsForGallery,
  approveGuestSelection,
  resolveGuestComment,
  createGuestComment,
} from '@/services/platform.service';
import { processAndUploadPhoto } from '@/lib/storage/image-processor';
import type {
  PhotographerRecord,
  ClientRecord,
  EventRecord,
  GalleryRecord,
  PhotoRecord,
  SelectionRecord,
  CommentRecord,
  CommentReplyRecord,
  NotificationRecord,
  FinalDeliveryRecord,
  GuestSelectionRecord,
  GuestCommentRecord,
} from '@/types/platform';

type AdminTab = 'overview' | 'photographers' | 'clients' | 'events' | 'storage' | 'reviews' | 'portfolio';

function generateInitialPassword(): string {
  return `Owiin${Math.floor(1000 + Math.random() * 9000)}!`;
}

export function AdminDashboard() {
  const {
    user,
    authReady,
    isAdmin,
    signOutUser,
  } = useFirebase();

  const [tab, setTab] = useState<AdminTab>('overview');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [storageWarning, setStorageWarning] = useState<string | null>(null);

  const [photographers, setPhotographers] = useState<PhotographerRecord[]>([]);
  const [clients, setClients] = useState<ClientRecord[]>([]);
  const [events, setEvents] = useState<EventRecord[]>([]);
  const [galleries, setGalleries] = useState<GalleryRecord[]>([]);
  const [notifications, setNotifications] = useState<NotificationRecord[]>([]);
  const [deliveries, setDeliveries] = useState<FinalDeliveryRecord[]>([]);

  const [selectedGalleryId, setSelectedGalleryId] = useState<string>('');
  const [photos, setPhotos] = useState<PhotoRecord[]>([]);
  const [selections, setSelections] = useState<SelectionRecord[]>([]);
  const [comments, setComments] = useState<CommentRecord[]>([]);
  const [replies, setReplies] = useState<CommentReplyRecord[]>([]);
  const [guestSelections, setGuestSelections] = useState<GuestSelectionRecord[]>([]);
  const [guestComments, setGuestComments] = useState<GuestCommentRecord[]>([]);
  const [guestAdminNote, setGuestAdminNote] = useState('');
  const syncedGalleryIdsRef = useRef<Set<string>>(new Set());

  // Photographer form
  const [phName, setPhName] = useState('');
  const [phEmail, setPhEmail] = useState('');
  const [phPassword, setPhPassword] = useState(() => generateInitialPassword());
  const [phPhone, setPhPhone] = useState('+57 ');
  const [phSpecialty, setPhSpecialty] = useState('Bodas y Editorial');
  const [creatingPh, setCreatingPh] = useState(false);

  // Client form
  const [cliName, setCliName] = useState('');
  const [cliEmail, setCliEmail] = useState('');
  const [cliPhone, setCliPhone] = useState('+57 ');
  const [cliNotes, setCliNotes] = useState('');

  // Upload state
  const [uploadQueue, setUploadQueue] = useState<
    Array<{ name: string; progress: number; status: 'uploading' | 'done' | 'error' }>
  >([]);
  const [applyWatermark, setApplyWatermark] = useState(true);
  const [extUrl, setExtUrl] = useState('');
  const [extFilename, setExtFilename] = useState('');

  // Delivery / replies
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [delTitle, setDelTitle] = useState('');
  const [delNotes, setDelNotes] = useState('');
  const [delArchiveUrl, setDelArchiveUrl] = useState('');

  const [loadedAdmin, setLoadedAdmin] = useState(false);
  const loading = Boolean(authReady && isAdmin && !loadedAdmin);

  const loadAll = useCallback(async () => {
    if (!user?.email || !isAdmin) return;
    const [phgs, clis, evts, gals, notifs, dels] = await Promise.all([
      listPhotographers(),
      listClients(true, user.email),
      listEvents(true, user.email),
      listGalleries(true, user.email),
      listNotifications(true, user.email),
      listFinalDeliveries(true, user.email),
    ]);
    setPhotographers(phgs);
    setClients(clis);
    setEvents(evts);
    setGalleries(gals);
    setNotifications(notifs);
    setDeliveries(dels);
    if (!selectedGalleryId && gals[0]) setSelectedGalleryId(gals[0].id);
    setLoadedAdmin(true);
  }, [user, isAdmin, selectedGalleryId]);

  const activeGallery = galleries.find((g) => g.id === selectedGalleryId) || null;
  const activeGalleryToken = activeGallery?.accessToken || '';

  const loadGalleryDetails = useCallback(async () => {
    if (!user?.email || !isAdmin || !selectedGalleryId) return;
    const [phs, sels, coms, reps, gsels, gcoms] = await Promise.all([
      listPhotosForGallery(selectedGalleryId, true, user.email),
      listSelectionsForGallery(selectedGalleryId, true, user.email),
      listCommentsForGallery(selectedGalleryId, true, user.email),
      listRepliesForGallery(selectedGalleryId, true, user.email),
      listGuestSelectionsForGallery(activeGalleryToken),
      listGuestCommentsForGallery(activeGalleryToken),
    ]);
    setPhotos(phs);
    setSelections(sels);
    setComments(coms);
    setReplies(reps);
    setGuestSelections(gsels);
    setGuestComments(gcoms);
  }, [user, isAdmin, selectedGalleryId, activeGalleryToken]);

  useEffect(() => {
    if (!authReady || !isAdmin || !user?.email) return;
    const email = user.email;
    let active = true;
    Promise.all([
      listPhotographers(),
      listClients(true, email),
      listEvents(true, email),
      listGalleries(true, email),
      listNotifications(true, email),
      listFinalDeliveries(true, email),
    ]).then(([phgs, clis, evts, gals, notifs, dels]) => {
      if (!active) return;
      setPhotographers(phgs);
      setClients(clis);
      setEvents(evts);
      setGalleries(gals);
      setNotifications(notifs);
      setDeliveries(dels);
      setSelectedGalleryId((prev) => prev || gals[0]?.id || '');
      setLoadedAdmin(true);

      for (const g of gals) {
        if (!syncedGalleryIdsRef.current.has(g.id)) {
          syncedGalleryIdsRef.current.add(g.id);
          void syncGuestGalleryMirror(g);
        }
      }
    });
    return () => {
      active = false;
    };
  }, [authReady, isAdmin, user]);

  useEffect(() => {
    if (!authReady || !isAdmin || !user?.email || !selectedGalleryId) return;
    const email = user.email;
    let active = true;
    Promise.all([
      listPhotosForGallery(selectedGalleryId, true, email),
      listSelectionsForGallery(selectedGalleryId, true, email),
      listCommentsForGallery(selectedGalleryId, true, email),
      listRepliesForGallery(selectedGalleryId, true, email),
      listGuestSelectionsForGallery(activeGalleryToken),
      listGuestCommentsForGallery(activeGalleryToken),
    ]).then(([phs, sels, coms, reps, gsels, gcoms]) => {
      if (!active) return;
      setPhotos(phs);
      setSelections(sels);
      setComments(coms);
      setReplies(reps);
      setGuestSelections(gsels);
      setGuestComments(gcoms);
    });
    return () => {
      active = false;
    };
  }, [authReady, isAdmin, user, selectedGalleryId, activeGalleryToken]);

  const unreadNotifs = notifications.filter((n) => !n.isRead).length;
  const activePhotographers = photographers.filter((p) => p.isActive);

  const handleSeedDemo = async () => {
    if (!user) return;
    const created = await seedSamplePlatformData(user);
    setFeedback(
      created
        ? 'Galería de demostración creada en Firestore (boda-elena-mateo-2026).'
        : 'La galería de demostración ya existía en Firestore.'
    );
    await loadAll();
  };

  const handleCreatePhotographer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !phName.trim() || !phEmail.trim()) return;
    const cleanPass = phPassword.trim();
    if (cleanPass.length < 6) {
      setFeedback('La contraseña inicial del fotógrafo debe tener al menos 6 caracteres.');
      return;
    }
    setCreatingPh(true);
    try {
      const authProvision = await provisionUserWithEmailPassword(phEmail, cleanPass);
      const created = await createPhotographer({
        fullName: phName,
        email: phEmail,
        phone: phPhone,
        specialty: phSpecialty,
        adminUid: user.uid,
      });
      setPhName('');
      setPhEmail('');
      setPhPassword(generateInitialPassword());
      setPhPhone('+57 ');
      setPhSpecialty('Bodas y Editorial');
      setFeedback(
        authProvision.alreadyExisted
          ? `Fotógrafo ${created.fullName} activado (${created.email}). Su correo ya tenía cuenta registrada; puede usar su contraseña actual o restablecerla en /fotografo.`
          : `Fotógrafo ${created.fullName} creado. Credenciales: ${created.email} · Contraseña: ${cleanPass} (se envió enlace de verificación a su correo).`
      );
      await loadAll();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'No se pudo crear la cuenta del fotógrafo.');
    } finally {
      setCreatingPh(false);
    }
  };

  const handleCreateClient = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !cliName.trim() || !cliEmail.trim()) return;
    await createClient({
      fullName: cliName,
      email: cliEmail,
      phone: cliPhone,
      notes: cliNotes,
      adminUid: user.uid,
    });
    setCliName('');
    setCliEmail('');
    setCliPhone('+57 ');
    setCliNotes('');
    setFeedback('Cliente registrado en Firestore.');
    await loadAll();
  };

  const handleMultiFileUpload = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0 || !activeGallery || !user) return;
    setStorageWarning(null);
    const files = Array.from(fileList);
    setUploadQueue(files.map((f) => ({ name: f.name, progress: 0, status: 'uploading' })));

    const idToken = await user.getIdToken();
    let usedFallbackNotice = false;
    let sortBase = photos.length + 1;

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      const photoId = `ph_${Date.now().toString(36)}_${i}`;
      try {
        const uploaded = await processAndUploadPhoto({
          file,
          eventId: activeGallery.eventId,
          galleryId: activeGallery.id,
          photoId,
          idToken,
          watermarkText: applyWatermark ? 'owiin.raw-owiin.raw' : undefined,
          onProgress: (pct) => {
            setUploadQueue((prev) =>
              prev.map((q, idx) => (idx === i ? { ...q, progress: pct } : q))
            );
          },
        });
        if (uploaded.usedFallback) {
          usedFallbackNotice = true;
        }
        await createPhotoRecord({
          id: uploaded.photoId,
          galleryId: activeGallery.id,
          eventId: activeGallery.eventId,
          clientEmail: activeGallery.clientEmail,
          adminUid: user.uid,
          photographerEmail: activeGallery.photographerEmail || '',
          actingRole: 'admin',
          originalFilename: uploaded.originalFilename,
          storageProvider: uploaded.storageProvider,
          storageKeyOriginal: uploaded.storageKeyOriginal,
          storageKeyWeb: uploaded.storageKeyWeb,
          storageKeyThumb: uploaded.storageKeyThumb,
          urlOriginal: uploaded.urlOriginal,
          urlWeb: uploaded.urlWeb,
          urlThumb: uploaded.urlThumb,
          webBase64: uploaded.webBase64,
          thumbBase64: uploaded.thumbBase64,
          mimeType: uploaded.mimeType,
          fileSizeBytes: uploaded.fileSizeBytes,
          width: uploaded.width,
          height: uploaded.height,
          exifLabel: `${uploaded.width}×${uploaded.height}`,
          sortOrder: sortBase++,
        });
        setUploadQueue((prev) =>
          prev.map((q, idx) => (idx === i ? { ...q, progress: 100, status: 'done' } : q))
        );
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        setUploadQueue((prev) =>
          prev.map((q, idx) => (idx === i ? { ...q, status: 'error' } : q))
        );
        setStorageWarning(
          `No se pudo subir la fotografía (${msg}). Verifica el formato/peso o registra una URL externa abajo.`
        );
      }
    }

    if (usedFallbackNotice) {
      setStorageWarning(
        'Almacenamiento optimizado activo: originales, vistas web con marca de agua owiin.raw-owiin.raw y miniaturas guardadas correctamente.'
      );
    }

    await loadGalleryDetails();
    await loadAll();
  };

  const handleAddExternalPhoto = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeGallery || !user || !extUrl.trim()) return;
    const filename = extFilename.trim() || `OWI_${Date.now().toString(36)}.jpg`;
    await createPhotoRecord({
      galleryId: activeGallery.id,
      eventId: activeGallery.eventId,
      clientEmail: activeGallery.clientEmail,
      adminUid: user.uid,
      photographerEmail: activeGallery.photographerEmail || '',
      actingRole: 'admin',
      originalFilename: filename,
      storageProvider: 'external-url',
      storageKeyOriginal: `external/${filename}`,
      storageKeyWeb: `external/web/${filename}`,
      storageKeyThumb: `external/thumbs/${filename}`,
      urlOriginal: extUrl.trim(),
      urlWeb: extUrl.trim(),
      urlThumb: extUrl.trim(),
      mimeType: 'image/jpeg',
      fileSizeBytes: 0,
      width: 1920,
      height: 1280,
      exifLabel: 'External Storage',
      sortOrder: photos.length + 1,
    });
    setExtUrl('');
    setExtFilename('');
    setFeedback('Fotografía registrada en Firestore.');
    await loadGalleryDetails();
    await loadAll();
  };

  const handleCreateDelivery = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeGallery || !user || !delTitle.trim()) return;
    await createFinalDelivery({
      eventId: activeGallery.eventId,
      galleryId: activeGallery.id,
      clientEmail: activeGallery.clientEmail,
      adminUid: user.uid,
      photographerEmail: activeGallery.photographerEmail || '',
      title: delTitle,
      deliveryNotes: delNotes,
      archiveStorageKey: delArchiveUrl
        ? `deliveries/${activeGallery.eventId}/final.zip`
        : '',
      archiveUrl: delArchiveUrl,
      totalPhotos: photos.length,
    });
    await fetch('/api/notify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        to: activeGallery.clientEmail,
        subject: `Entrega final lista · ${delTitle}`,
        message: delNotes || 'Tus fotografías editadas ya están disponibles en tu portal privado.',
      }),
    }).catch(() => null);
    setDelTitle('');
    setDelNotes('');
    setDelArchiveUrl('');
    setFeedback('Entrega final publicada, evento marcado como Entregado y cliente notificado.');
    await loadAll();
  };

  const copySharePin = async (gal: GalleryRecord) => {
    await syncGuestGalleryMirror(gal, { actingRole: 'admin' });
    const link = `${window.location.origin}/g/${gal.slug}`;
    const text = `Galería privada owiin.raw: ${link}\nPIN de acceso obligatorio: ${gal.accessCode}`;
    await navigator.clipboard.writeText(text).catch(() => null);
    setFeedback(`Enlace y PIN copiados (${link} · PIN ${gal.accessCode}).`);
  };

  const navItems: Array<{
    id: AdminTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
  }> = [
    { id: 'overview', label: 'Resumen', icon: LayoutDashboard },
    { id: 'photographers', label: 'Fotógrafos', icon: Camera, badge: activePhotographers.length },
    { id: 'clients', label: 'Clientes', icon: Users, badge: clients.length },
    {
      id: 'events',
      label: 'Eventos y Galerías',
      icon: Calendar,
      badge: events.filter((ev) => ev.statusCode !== 'finished' && ev.statusCode !== 'archived').length,
    },
    { id: 'storage', label: 'Carga y Fotos', icon: ImageIcon },
    { id: 'reviews', label: 'Selecciones y Entregas', icon: PackageCheck },
    { id: 'portfolio', label: 'Portafolio Web', icon: LayoutGrid },
  ];

  return (
    <div className="min-h-screen bg-[#2B010B] text-[#FFE7EA]">
      <SiteHeader />

      <div className="mx-auto max-w-[1440px] px-4 py-8 sm:px-6 lg:px-10">
        {!authReady ? (
          <div className="rounded-2xl border border-[#8F001A]/50 bg-[#540012]/35 p-10 text-center font-mono text-sm text-[#FFE7EA]/70">
            Verificando acceso al estudio...
          </div>
        ) : !user ? (
          <StudioEmailLoginForm
            title="Acceso Estudio · owiin.raw"
            subtitle="Ingresa con tu correo y contraseña autorizados para acceder a tu panel."
          />
        ) : !isAdmin ? (
          <div className="mx-auto max-w-lg rounded-2xl border border-[#8F001A] bg-[#540012]/45 p-8 space-y-4">
            <h1 className="text-2xl font-bold">Acceso restringido</h1>
            <p className="text-sm text-[#FFE7EA]/75">
              Tu cuenta ({user.email}) no tiene permisos para esta sección.
            </p>
            <div className="flex flex-wrap gap-3">
              <Link
                href="/fotografo"
                className="inline-flex items-center gap-2 rounded-lg bg-[#D4193C] px-5 py-2.5 text-sm font-semibold text-[#FFE7EA] whitespace-nowrap"
              >
                <Camera className="h-4 w-4" />
                <span>Ir al Panel Fotógrafo</span>
              </Link>
              <Link
                href="/galerias"
                className="inline-flex items-center gap-2 rounded-lg border border-[#8F001A] bg-[#2B010B] px-5 py-2.5 text-sm font-semibold text-[#FFE7EA] whitespace-nowrap"
              >
                <Lock className="h-4 w-4" />
                <span>Portal con PIN</span>
              </Link>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-[250px_1fr]">
            {/* LEFT SIDEBAR (Matches Photographer Panel) */}
            <aside className="space-y-6 lg:sticky lg:top-24 lg:self-start">
              <div className="rounded-2xl border border-[#8F001A]/70 bg-[#540012]/40 p-5 space-y-4">
                <div className="space-y-1 border-b border-[#8F001A]/50 pb-4">
                  <p className="font-mono text-[11px] uppercase tracking-wider text-[#FF6B7A]">
                    Dirección Estudio
                  </p>
                  <p className="truncate text-sm font-bold">{user.displayName || 'owiin.raw'}</p>
                  <p className="truncate font-mono text-[11px] text-[#FFE7EA]/65">{user.email}</p>
                </div>

                <nav className="flex flex-row gap-1.5 overflow-x-auto pb-1 lg:flex-col lg:overflow-visible lg:pb-0">
                  {navItems.map((item) => {
                    const Icon = item.icon;
                    const active = tab === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setTab(item.id)}
                        className={`flex items-center justify-between gap-2 rounded-xl px-3.5 py-2.5 text-left text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                          active
                            ? 'bg-[#D4193C] text-[#FFE7EA]'
                            : 'text-[#FFE7EA]/75 hover:bg-[#2B010B]/60 hover:text-[#FFE7EA]'
                        }`}
                      >
                        <span className="inline-flex items-center gap-2.5">
                          <Icon className="h-4 w-4 shrink-0" />
                          <span>{item.label}</span>
                        </span>
                        {typeof item.badge === 'number' && (
                          <span
                            className={`font-mono text-[11px] tabular-nums ${
                              active ? 'text-[#FFE7EA]' : 'text-[#FF6B7A]'
                            }`}
                          >
                            {item.badge}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </nav>

                <div className="space-y-2 border-t border-[#8F001A]/50 pt-4">
                  <Link
                    href="/fotografo"
                    className="flex w-full items-center justify-between rounded-xl border border-[#8F001A] bg-[#2B010B]/80 px-3.5 py-2 text-xs font-medium text-[#FFE7EA] hover:border-[#FF6B7A]"
                  >
                    <span>Ver Panel Fotógrafo</span>
                    <ArrowRight className="h-3.5 w-3.5 text-[#FF6B7A]" />
                  </Link>
                  <button
                    type="button"
                    onClick={() => void signOutUser()}
                    className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#8F001A]/70 bg-[#2B010B]/50 px-3.5 py-2 text-xs font-medium text-[#FFE7EA]/80 hover:border-[#FF6B7A] hover:text-[#FFE7EA]"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    <span>Cerrar sesión</span>
                  </button>
                </div>
              </div>
            </aside>

            {/* MAIN WORKSPACE */}
            <main className="min-w-0 space-y-6">
              <div className="flex flex-col gap-4 border-b border-[#8F001A]/50 pb-5 sm:flex-row sm:items-end sm:justify-between">
                <div className="space-y-1">
                  <p className="font-mono text-xs text-[#FF6B7A]">
                    owiin.raw · Gestión del Estudio
                  </p>
                  <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
                    {navItems.find((n) => n.id === tab)?.label}
                  </h1>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => void handleSeedDemo()}
                    className="inline-flex items-center gap-2 rounded-lg border border-[#FF6B7A]/60 bg-[#540012]/60 px-3.5 py-2 text-xs font-semibold text-[#FFE7EA] hover:bg-[#D4193C] whitespace-nowrap shrink-0"
                  >
                    <Sparkles className="h-3.5 w-3.5 text-[#FF6B7A]" />
                    <span>Cargar evento demo</span>
                  </button>
                </div>
              </div>

              {feedback && (
                <div className="flex items-center justify-between gap-4 rounded-xl border border-[#FF6B7A]/50 bg-[#540012]/60 px-4 py-3 text-sm text-[#FFE7EA]">
                  <span>{feedback}</span>
                  <button
                    type="button"
                    onClick={() => setFeedback(null)}
                    className="font-mono text-xs text-[#FF6B7A] hover:underline shrink-0"
                  >
                    Cerrar
                  </button>
                </div>
              )}

              {/* TAB: OVERVIEW */}
              {tab === 'overview' && (
                <div className="space-y-6">
                  <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
                    <div className="rounded-2xl border border-[#8F001A]/70 bg-[#540012]/35 p-5 space-y-1">
                      <p className="font-mono text-[11px] uppercase tracking-wider text-[#FF6B7A]">
                        Fotógrafos activos
                      </p>
                      <p className="font-mono text-3xl font-bold tabular-nums">
                        {activePhotographers.length}
                      </p>
                      <p className="text-xs text-[#FFE7EA]/65">
                        {photographers.length} registrados
                      </p>
                    </div>
                    <div className="rounded-2xl border border-[#8F001A]/70 bg-[#540012]/35 p-5 space-y-1">
                      <p className="font-mono text-[11px] uppercase tracking-wider text-[#FF6B7A]">
                        Clientes
                      </p>
                      <p className="font-mono text-3xl font-bold tabular-nums">{clients.length}</p>
                      <p className="text-xs text-[#FFE7EA]/65">Base aislada con PII</p>
                    </div>
                    <div className="rounded-2xl border border-[#8F001A]/70 bg-[#540012]/35 p-5 space-y-1">
                      <p className="font-mono text-[11px] uppercase tracking-wider text-[#FF6B7A]">
                        Eventos y Galerías
                      </p>
                      <p className="font-mono text-3xl font-bold tabular-nums">
                        {events.length} / {galleries.length}
                      </p>
                      <p className="text-xs text-[#FFE7EA]/65">Acceso por PIN obligatorio</p>
                    </div>
                    <div className="rounded-2xl border border-[#8F001A]/70 bg-[#540012]/35 p-5 space-y-1">
                      <p className="font-mono text-[11px] uppercase tracking-wider text-[#FF6B7A]">
                        Alertas / Entregas
                      </p>
                      <p className="font-mono text-3xl font-bold tabular-nums">
                        {unreadNotifs} / {deliveries.length}
                      </p>
                      <p className="text-xs text-[#FFE7EA]/65">Sin leer / Entregadas</p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                    <div className="rounded-2xl border border-[#8F001A]/70 bg-[#540012]/35 p-6 space-y-4">
                      <div className="flex items-center justify-between">
                        <h2 className="text-base font-bold">Flujo de trabajo organizado</h2>
                        <button
                          type="button"
                          onClick={() => setTab('photographers')}
                          className="font-mono text-xs text-[#FF6B7A] hover:underline"
                        >
                          Gestionar equipo →
                        </button>
                      </div>
                      <ol className="space-y-3 text-xs text-[#FFE7EA]/85">
                        <li className="rounded-xl border border-[#8F001A]/50 bg-[#2B010B]/70 p-3.5">
                          <span className="font-mono text-[#FF6B7A]">01 · </span>
                          <strong>Crea al fotógrafo</strong> con su correo y contraseña inicial en
                          la sección Fotógrafos.
                        </li>
                        <li className="rounded-xl border border-[#8F001A]/50 bg-[#2B010B]/70 p-3.5">
                          <span className="font-mono text-[#FF6B7A]">02 · </span>
                          <strong>Asigna el evento</strong> al fotógrafo para que monte la galería
                          desde su panel (`/fotografo`).
                        </li>
                        <li className="rounded-xl border border-[#8F001A]/50 bg-[#2B010B]/70 p-3.5">
                          <span className="font-mono text-[#FF6B7A]">03 · </span>
                          <strong>PIN obligatorio para el cliente</strong>: toda galería montada
                          exige su PIN sí o sí para ver o elegir fotos.
                        </li>
                      </ol>
                    </div>

                    <div className="rounded-2xl border border-[#8F001A]/70 bg-[#540012]/35 p-6 space-y-4">
                      <div className="flex items-center justify-between">
                        <h2 className="flex items-center gap-2 text-base font-bold">
                          <Bell className="h-4 w-4 text-[#FF6B7A]" />
                          <span>Notificaciones recientes</span>
                        </h2>
                        <button
                          type="button"
                          onClick={async () => {
                            if (!user?.email) return;
                            const data = await exportPlatformBackup(user.email);
                            const blob = new Blob([JSON.stringify(data, null, 2)], {
                              type: 'application/json',
                            });
                            const url = URL.createObjectURL(blob);
                            const a = document.createElement('a');
                            a.href = url;
                            a.download = `owiin-raw-backup-${new Date().toISOString().slice(0, 10)}.json`;
                            a.click();
                            URL.revokeObjectURL(url);
                            setFeedback('Copia de seguridad JSON exportada.');
                          }}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-[#FF6B7A]/60 bg-[#2B010B] px-3 py-1.5 text-xs font-semibold text-[#FFE7EA] hover:bg-[#D4193C]"
                        >
                          <Download className="h-3.5 w-3.5" />
                          <span>Respaldo JSON</span>
                        </button>
                      </div>
                      {notifications.length === 0 ? (
                        <p className="text-xs text-[#FFE7EA]/65">Sin notificaciones recientes.</p>
                      ) : (
                        <div className="space-y-2.5 max-h-60 overflow-y-auto pr-1">
                          {notifications.slice(0, 5).map((n) => (
                            <div
                              key={n.id}
                              className="flex items-center justify-between gap-3 rounded-xl border border-[#8F001A]/50 bg-[#2B010B]/75 p-3"
                            >
                              <div className="min-w-0">
                                <p className="truncate text-xs font-semibold">{n.title}</p>
                                <p className="truncate text-[11px] text-[#FFE7EA]/70">{n.message}</p>
                              </div>
                              {!n.isRead && (
                                <button
                                  type="button"
                                  onClick={() => void markNotificationRead(n.id).then(loadAll)}
                                  className="inline-flex items-center gap-1 rounded-md border border-[#8F001A] px-2 py-1 text-[11px] shrink-0 hover:border-[#FF6B7A]"
                                >
                                  <Check className="h-3 w-3" />
                                  <span>Leída</span>
                                </button>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* TAB: PHOTOGRAPHERS */}
              {tab === 'photographers' && (
                <div className="grid grid-cols-1 gap-8 xl:grid-cols-12">
                  <form
                    onSubmit={(e) => void handleCreatePhotographer(e)}
                    className="rounded-2xl border border-[#8F001A]/70 bg-[#540012]/35 p-6 space-y-4 xl:col-span-5 xl:self-start"
                  >
                    <div className="space-y-1">
                      <h2 className="text-lg font-bold">Crear nuevo fotógrafo</h2>
                      <p className="text-xs text-[#FFE7EA]/70">
                        Solo dirección del estudio crea cuentas. Asigna su correo y contraseña inicial para que entre desde <code className="text-[#FF6B7A]">/estudio</code>.
                      </p>
                    </div>

                    <div className="space-y-3">
                      <input
                        type="text"
                        required
                        value={phName}
                        onChange={(e) => setPhName(e.target.value)}
                        placeholder="Nombre del fotógrafo (ej. Camilo Ríos)"
                        className="w-full rounded-lg border border-[#8F001A] bg-[#2B010B] px-3 py-2.5 text-sm text-[#FFE7EA]"
                      />
                      <input
                        type="email"
                        required
                        value={phEmail}
                        onChange={(e) => setPhEmail(e.target.value)}
                        placeholder="Correo exacto del fotógrafo"
                        className="w-full rounded-lg border border-[#8F001A] bg-[#2B010B] px-3 py-2.5 text-sm text-[#FFE7EA]"
                      />
                      <div className="flex gap-2">
                        <input
                          type="text"
                          required
                          minLength={6}
                          value={phPassword}
                          onChange={(e) => setPhPassword(e.target.value)}
                          placeholder="Contraseña inicial (mín. 6 caracteres)"
                          className="min-w-0 flex-1 rounded-lg border border-[#8F001A] bg-[#2B010B] px-3 py-2.5 font-mono text-xs text-[#FFE7EA]"
                        />
                        <button
                          type="button"
                          onClick={() => setPhPassword(generateInitialPassword())}
                          className="rounded-lg border border-[#8F001A] bg-[#2B010B] px-3 text-xs font-mono text-[#FF6B7A] hover:border-[#FF6B7A] shrink-0"
                        >
                          Generar
                        </button>
                      </div>
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <input
                          type="text"
                          value={phPhone}
                          onChange={(e) => setPhPhone(e.target.value)}
                          placeholder="WhatsApp (+57 300...)"
                          className="w-full rounded-lg border border-[#8F001A] bg-[#2B010B] px-3 py-2.5 text-sm text-[#FFE7EA]"
                        />
                        <input
                          type="text"
                          value={phSpecialty}
                          onChange={(e) => setPhSpecialty(e.target.value)}
                          placeholder="Especialidad (Bodas, Retratos)"
                          className="w-full rounded-lg border border-[#8F001A] bg-[#2B010B] px-3 py-2.5 text-sm text-[#FFE7EA]"
                        />
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={creatingPh}
                      className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#D4193C] px-4 py-2.5 text-xs font-semibold text-[#FFE7EA] hover:bg-[#FF6B7A] hover:text-[#2B010B] disabled:opacity-50"
                    >
                      <Plus className="h-4 w-4" />
                      <span>{creatingPh ? 'Registrando...' : 'Crear cuenta de fotógrafo'}</span>
                    </button>
                  </form>

                  <div className="rounded-2xl border border-[#8F001A]/70 bg-[#540012]/35 p-6 space-y-4 xl:col-span-7">
                    <div className="flex items-center justify-between">
                      <h2 className="text-lg font-bold">
                        Equipo de fotógrafos ({photographers.length})
                      </h2>
                      <span className="font-mono text-xs text-[#FF6B7A]">
                        {activePhotographers.length} activos
                      </span>
                    </div>

                    {loading ? (
                      <p className="font-mono text-xs text-[#FFE7EA]/60">Cargando equipo...</p>
                    ) : photographers.length === 0 ? (
                      <p className="rounded-xl border border-[#8F001A]/40 bg-[#2B010B]/60 p-5 text-sm text-[#FFE7EA]/70">
                        Aún no has registrado fotógrafos. Crea el primero a la izquierda para
                        delegar eventos y montaje de galerías.
                      </p>
                    ) : (
                      <div className="space-y-3">
                        {photographers.map((ph) => {
                          const assignedCount = events.filter(
                            (e) =>
                              (e.photographerEmail || '').toLowerCase() === ph.email.toLowerCase()
                          ).length;
                          return (
                            <div
                              key={ph.id}
                              className="flex flex-col gap-3 rounded-xl border border-[#8F001A]/60 bg-[#2B010B]/85 p-4 sm:flex-row sm:items-center sm:justify-between"
                            >
                              <div className="min-w-0 space-y-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  <p className="text-sm font-bold">{ph.fullName}</p>
                                  <span className="font-mono text-[11px] text-[#FF6B7A]">
                                    · {ph.isActive ? 'Activo' : 'Suspendido'}
                                  </span>
                                  <span className="font-mono text-[11px] text-[#FFE7EA]/60">
                                    · {ph.linkedUid ? 'Cuenta vinculada' : 'Pendiente 1er ingreso'}
                                  </span>
                                </div>
                                <p className="truncate font-mono text-xs text-[#FFE7EA]/80">
                                  {ph.email} {ph.phone ? `· ${ph.phone}` : ''}
                                </p>
                                <p className="font-mono text-[11px] text-[#FFE7EA]/60">
                                  {ph.specialty} · {assignedCount} evento(s) asignado(s)
                                </p>
                              </div>

                              <div className="flex items-center gap-2 shrink-0">
                                <button
                                  type="button"
                                  onClick={() =>
                                    void togglePhotographerActive(ph, !ph.isActive).then(async () => {
                                      setFeedback(
                                        ph.isActive
                                          ? `Acceso suspendido para ${ph.fullName}.`
                                          : `Acceso reactivado para ${ph.fullName}.`
                                      );
                                      await loadAll();
                                    })
                                  }
                                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#8F001A] bg-[#540012]/60 px-3 py-1.5 text-xs font-medium hover:border-[#FF6B7A]"
                                >
                                  {ph.isActive ? (
                                    <>
                                      <UserX className="h-3.5 w-3.5 text-[#FF6B7A]" />
                                      <span>Suspender</span>
                                    </>
                                  ) : (
                                    <>
                                      <UserCheck className="h-3.5 w-3.5 text-[#FF6B7A]" />
                                      <span>Activar</span>
                                    </>
                                  )}
                                </button>
                                <button
                                  type="button"
                                  aria-label={`Eliminar a ${ph.fullName}`}
                                  onClick={() =>
                                    void deletePhotographerRecord(ph).then(async () => {
                                      setFeedback(`Fotógrafo ${ph.fullName} eliminado.`);
                                      await loadAll();
                                    })
                                  }
                                  className="rounded-lg border border-[#8F001A]/60 p-2 text-[#FF6B7A] hover:border-[#FF6B7A] hover:text-[#FFE7EA]"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* TAB: CLIENTS */}
              {tab === 'clients' && (
                <div className="grid grid-cols-1 gap-8 xl:grid-cols-12">
                  <form
                    onSubmit={(e) => void handleCreateClient(e)}
                    className="rounded-2xl border border-[#8F001A]/70 bg-[#540012]/35 p-6 space-y-4 xl:col-span-4 xl:self-start"
                  >
                    <h2 className="text-lg font-bold">Registrar cliente</h2>
                    <input
                      type="text"
                      required
                      value={cliName}
                      onChange={(e) => setCliName(e.target.value)}
                      placeholder="Nombre completo"
                      className="w-full rounded-lg border border-[#8F001A] bg-[#2B010B] px-3 py-2 text-sm text-[#FFE7EA]"
                    />
                    <input
                      type="email"
                      required
                      value={cliEmail}
                      onChange={(e) => setCliEmail(e.target.value)}
                      placeholder="Correo del cliente"
                      className="w-full rounded-lg border border-[#8F001A] bg-[#2B010B] px-3 py-2 text-sm text-[#FFE7EA]"
                    />
                    <input
                      type="text"
                      value={cliPhone}
                      onChange={(e) => setCliPhone(e.target.value)}
                      placeholder="WhatsApp (+57...)"
                      className="w-full rounded-lg border border-[#8F001A] bg-[#2B010B] px-3 py-2 text-sm text-[#FFE7EA]"
                    />
                    <textarea
                      rows={2}
                      value={cliNotes}
                      onChange={(e) => setCliNotes(e.target.value)}
                      placeholder="Notas del contrato / evento"
                      className="w-full rounded-lg border border-[#8F001A] bg-[#2B010B] px-3 py-2 text-sm text-[#FFE7EA]"
                    />
                    <button
                      type="submit"
                      className="w-full rounded-lg bg-[#D4193C] px-4 py-2.5 text-xs font-semibold text-[#FFE7EA] hover:bg-[#FF6B7A] hover:text-[#2B010B]"
                    >
                      Guardar cliente
                    </button>
                  </form>

                  <div className="rounded-2xl border border-[#8F001A]/70 bg-[#540012]/35 p-6 space-y-3 xl:col-span-8">
                    <h2 className="text-lg font-bold">Clientes registrados ({clients.length})</h2>
                    {clients.length === 0 ? (
                      <p className="text-sm text-[#FFE7EA]/70">No hay clientes aún.</p>
                    ) : (
                      clients.map((cli) => (
                        <div
                          key={cli.id}
                          className="flex items-center justify-between gap-4 rounded-xl border border-[#8F001A]/60 bg-[#2B010B] p-4"
                        >
                          <div className="min-w-0">
                            <p className="font-semibold text-sm">{cli.fullName}</p>
                            <p className="truncate font-mono text-xs text-[#FF6B7A]">
                              {cli.email} {cli.phone ? `· ${cli.phone}` : ''}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => void deleteClientRecord(cli.id).then(loadAll)}
                            className="text-[#FF6B7A] hover:text-[#FFE7EA] shrink-0"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}

              {/* TAB: EVENTS & GALLERIES */}
              {tab === 'events' && user && (
                <StudioEventsManager
                  userUid={user.uid}
                  userEmail={user.email || ''}
                  actingRole="admin"
                  canAssignPhotographer
                  clients={clients}
                  photographers={photographers}
                  events={events}
                  galleries={galleries}
                  loading={loading}
                  onRefresh={loadAll}
                  onFeedback={setFeedback}
                  onOpenGalleryUpload={(galleryId) => {
                    setSelectedGalleryId(galleryId);
                    setTab('storage');
                  }}
                  onCopySharePin={copySharePin}
                />
              )}

              {/* TAB: STORAGE & UPLOADS */}
              {tab === 'storage' && (
                <div className="space-y-6">
                  <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#8F001A]/70 bg-[#540012]/35 p-6">
                    <div className="space-y-1">
                      <h2 className="text-lg font-bold">Carga múltiple con marca de agua</h2>
                      <p className="text-xs text-[#FFE7EA]/75">
                        Original limpio guardado + vista WebP con marca «owiin.raw-owiin.raw» y miniatura.
                      </p>
                    </div>
                    <select
                      value={selectedGalleryId}
                      onChange={(e) => setSelectedGalleryId(e.target.value)}
                      className="rounded-lg border border-[#8F001A] bg-[#2B010B] px-4 py-2 text-sm text-[#FFE7EA]"
                    >
                      <option value="">Elige galería...</option>
                      {galleries.map((g) => (
                        <option key={g.id} value={g.id}>
                          {g.title} ({g.photoCount} fotos)
                        </option>
                      ))}
                    </select>
                  </div>

                  {activeGallery && (
                    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                      <div className="space-y-5 lg:col-span-5">
                        <label className="flex items-start gap-3 rounded-xl border border-[#8F001A]/70 bg-[#540012]/35 p-4 text-xs text-[#FFE7EA]/90 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={applyWatermark}
                            onChange={(e) => setApplyWatermark(e.target.checked)}
                            className="mt-0.5 accent-[#D4193C]"
                          />
                          <span className="leading-relaxed">
                            <strong className="block text-[#FFE7EA]">
                              Incrustar marca de agua «owiin.raw-owiin.raw» al subir
                            </strong>
                            <span className="text-[#FFE7EA]/70">
                              Protege las vistas web y miniaturas; el original queda listo para entrega final.
                            </span>
                          </span>
                        </label>

                        <label className="flex cursor-pointer flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-[#FF6B7A]/70 bg-[#540012]/30 p-8 text-center hover:bg-[#540012]/50">
                          <Upload className="h-8 w-8 text-[#FF6B7A]" />
                          <div>
                            <p className="text-sm font-semibold">
                              Seleccionar múltiples fotografías
                            </p>
                            <p className="text-xs text-[#FFE7EA]/65">
                              JPG, PNG o WebP · Se generan 3 variantes optimizadas
                            </p>
                          </div>
                          <input
                            type="file"
                            multiple
                            accept="image/*"
                            onChange={(e) => {
                              const selected = e.target.files;
                              void handleMultiFileUpload(selected);
                              e.target.value = '';
                            }}
                            className="hidden"
                          />
                        </label>

                        {storageWarning && (
                          <div className="rounded-xl border border-[#FF6B7A] bg-[#2B010B] p-4 text-xs text-[#FF6B7A]">
                            {storageWarning}
                          </div>
                        )}

                        {uploadQueue.length > 0 && (
                          <div className="space-y-2 rounded-xl border border-[#8F001A] bg-[#2B010B] p-4">
                            {uploadQueue.map((item) => (
                              <div key={item.name} className="space-y-1 text-xs">
                                <div className="flex justify-between font-mono">
                                  <span className="truncate">{item.name}</span>
                                  <span>
                                    {item.status === 'error' ? 'Error' : `${item.progress}%`}
                                  </span>
                                </div>
                                <div className="h-1.5 overflow-hidden rounded-full bg-[#540012]">
                                  <div
                                    className="h-full bg-[#D4193C] transition-all"
                                    style={{ width: `${item.progress}%` }}
                                  />
                                </div>
                              </div>
                            ))}
                          </div>
                        )}

                        <form
                          onSubmit={(e) => void handleAddExternalPhoto(e)}
                          className="rounded-2xl border border-[#8F001A]/70 bg-[#540012]/35 p-5 space-y-3"
                        >
                          <h3 className="text-sm font-bold">Registrar fotografía desde URL externa</h3>
                          <input
                            type="text"
                            value={extFilename}
                            onChange={(e) => setExtFilename(e.target.value)}
                            placeholder="Nombre original (ej. BODA_001.jpg)"
                            className="w-full rounded-lg border border-[#8F001A] bg-[#2B010B] px-3 py-2 text-xs text-[#FFE7EA]"
                          />
                          <input
                            type="url"
                            required
                            value={extUrl}
                            onChange={(e) => setExtUrl(e.target.value)}
                            placeholder="https://..."
                            className="w-full rounded-lg border border-[#8F001A] bg-[#2B010B] px-3 py-2 text-xs text-[#FFE7EA]"
                          />
                          <button
                            type="submit"
                            className="rounded-lg bg-[#D4193C] px-4 py-2 text-xs font-semibold text-[#FFE7EA]"
                          >
                            Registrar fotografía
                          </button>
                        </form>
                      </div>

                      <div className="rounded-2xl border border-[#8F001A]/70 bg-[#540012]/35 p-6 space-y-4 lg:col-span-7">
                        <h3 className="text-base font-bold">
                          Fotografías en {activeGallery.title} ({photos.length})
                        </h3>
                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                          {photos.map((ph) => (
                            <div
                              key={ph.id}
                              className="overflow-hidden rounded-xl border border-[#8F001A]/60 bg-[#2B010B]"
                            >
                              <img
                                src={ph.urlThumb || ph.urlWeb}
                                alt={ph.originalFilename}
                                referrerPolicy="no-referrer"
                                className="aspect-[4/3] w-full object-cover"
                              />
                              <div className="space-y-1 p-3 text-xs">
                                <div className="flex items-center justify-between gap-2">
                                  <span className="truncate font-mono font-semibold">
                                    {ph.originalFilename}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void deletePhotoRecord(ph, 'admin').then(async () => {
                                        await loadGalleryDetails();
                                        await loadAll();
                                      })
                                    }
                                    className="text-[#FF6B7A] hover:text-[#FFE7EA]"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                                <p className="truncate font-mono text-[10px] text-[#FFE7EA]/60">
                                  {ph.exifLabel}
                                </p>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* TAB: SELECTIONS & FINAL DELIVERIES */}
              {tab === 'reviews' && (
                <div className="space-y-6">
                  <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#8F001A]/70 bg-[#540012]/35 p-6">
                    <h2 className="text-lg font-bold">
                      Revisión de selecciones, notas y entregas
                    </h2>
                    <select
                      value={selectedGalleryId}
                      onChange={(e) => setSelectedGalleryId(e.target.value)}
                      className="rounded-lg border border-[#8F001A] bg-[#2B010B] px-4 py-2 text-sm text-[#FFE7EA]"
                    >
                      {galleries.map((g) => (
                        <option key={g.id} value={g.id}>
                          {g.title}
                        </option>
                      ))}
                    </select>
                  </div>

                  {activeGallery && (
                    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                      <div className="space-y-6 lg:col-span-7">
                        <div className="rounded-2xl border border-[#8F001A]/70 bg-[#540012]/35 p-6 space-y-4">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <h3 className="text-base font-bold">
                              Selecciones del cliente (
                              {guestSelections.filter((g) => g.isFavorite).length + selections.length})
                            </h3>
                            <button
                              type="button"
                              onClick={() => void copySharePin(activeGallery)}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-[#FF6B7A]/60 bg-[#2B010B] px-3 py-1.5 text-xs font-semibold text-[#FFE7EA] hover:bg-[#D4193C]"
                            >
                              <Copy className="h-3.5 w-3.5" />
                              <span>Copiar enlace + PIN</span>
                            </button>
                          </div>

                          {guestSelections.filter((g) => g.isFavorite).length === 0 &&
                          selections.length === 0 ? (
                            <p className="text-xs text-[#FFE7EA]/65">Sin selecciones aún.</p>
                          ) : (
                            <div className="space-y-3">
                              {guestSelections
                                .filter((gs) => gs.isFavorite)
                                .map((gs) => {
                                  const ph = photos.find((p) => p.id === gs.photoId);
                                  return (
                                    <div
                                      key={`guest-${gs.id}`}
                                      className="flex items-center justify-between gap-4 rounded-xl border border-[#FF6B7A]/50 bg-[#2B010B] p-3"
                                    >
                                      <div className="flex items-center gap-3 min-w-0">
                                        {ph && (
                                          <img
                                            src={ph.urlThumb || ph.urlWeb}
                                            alt={gs.originalFilename}
                                            className="h-12 w-12 rounded-lg object-cover shrink-0"
                                          />
                                        )}
                                        <div className="min-w-0">
                                          <p className="truncate font-mono text-xs text-[#FFE7EA]">
                                            {gs.originalFilename} ·{' '}
                                            <span className="text-[#FF6B7A]">
                                              {gs.guestName || 'Cliente (PIN)'}
                                            </span>
                                          </p>
                                          <p className="text-xs text-[#FFE7EA]/70">
                                            Estado:{' '}
                                            {gs.status === 'submitted'
                                              ? 'Enviada por el cliente'
                                              : gs.status === 'approved'
                                                ? 'Aprobada'
                                                : 'Borrador'}{' '}
                                            {gs.clientNote ? `· "${gs.clientNote}"` : ''}
                                          </p>
                                        </div>
                                      </div>
                                      {gs.status !== 'approved' && (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            void approveGuestSelection(
                                              gs.accessToken,
                                              gs.photoId
                                            ).then(loadGalleryDetails)
                                          }
                                          className="rounded-lg bg-[#D4193C] px-3 py-1.5 text-xs font-semibold text-[#FFE7EA] shrink-0"
                                        >
                                          Aprobar
                                        </button>
                                      )}
                                    </div>
                                  );
                                })}

                              {selections.map((sel) => {
                                const ph = photos.find((p) => p.id === sel.photoId);
                                return (
                                  <div
                                    key={sel.id}
                                    className="flex items-center justify-between gap-4 rounded-xl border border-[#8F001A]/60 bg-[#2B010B] p-3"
                                  >
                                    <div className="flex items-center gap-3 min-w-0">
                                      {ph && (
                                        <img
                                          src={ph.urlThumb || ph.urlWeb}
                                          alt={ph.originalFilename}
                                          className="h-12 w-12 rounded-lg object-cover shrink-0"
                                        />
                                      )}
                                      <div className="min-w-0">
                                        <p className="truncate font-mono text-xs">
                                          {ph?.originalFilename || sel.photoId}
                                        </p>
                                        <p className="text-xs text-[#FFE7EA]/70">
                                          Estado: {sel.status}{' '}
                                          {sel.clientNote ? `· "${sel.clientNote}"` : ''}
                                        </p>
                                      </div>
                                    </div>
                                    {sel.status !== 'approved' && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          void approveSelection(sel.id).then(loadGalleryDetails)
                                        }
                                        className="rounded-lg bg-[#D4193C] px-3 py-1.5 text-xs font-semibold text-[#FFE7EA] shrink-0"
                                      >
                                        Aprobar
                                      </button>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>

                        <div className="rounded-2xl border border-[#8F001A]/70 bg-[#540012]/35 p-6 space-y-4">
                          <h3 className="text-base font-bold">
                            Comentarios ({guestComments.length + comments.length})
                          </h3>

                          {activeGallery.accessToken && (
                            <div className="flex gap-2">
                              <input
                                type="text"
                                value={guestAdminNote}
                                onChange={(e) => setGuestAdminNote(e.target.value)}
                                placeholder="Escribir nota visible en la galería del cliente..."
                                className="flex-1 rounded-lg border border-[#8F001A] bg-[#2B010B] px-3 py-2 text-xs text-[#FFE7EA]"
                              />
                              <button
                                type="button"
                                onClick={async () => {
                                  if (!guestAdminNote.trim() || !activeGallery.accessToken) return;
                                  await createGuestComment({
                                    accessToken: activeGallery.accessToken,
                                    galleryId: activeGallery.id,
                                    eventId: activeGallery.eventId,
                                    photoId: '',
                                    authorRole: 'admin',
                                    authorName: user?.displayName || 'owiin.raw',
                                    body: guestAdminNote.trim(),
                                  });
                                  setGuestAdminNote('');
                                  await loadGalleryDetails();
                                }}
                                className="rounded-lg bg-[#D4193C] px-3.5 py-2 text-xs font-semibold text-[#FFE7EA] whitespace-nowrap"
                              >
                                Publicar nota
                              </button>
                            </div>
                          )}

                          {guestComments.map((gc) => (
                            <div
                              key={`gc-${gc.id}`}
                              className="rounded-xl border border-[#FF6B7A]/50 bg-[#2B010B] p-4 space-y-2"
                            >
                              <div className="flex items-center justify-between">
                                <span className="text-xs font-semibold">
                                  {gc.authorName}{' '}
                                  <span className="font-mono text-[#FF6B7A]">
                                    (
                                    {gc.authorRole === 'guest'
                                      ? 'Cliente PIN'
                                      : gc.authorRole === 'photographer'
                                        ? 'Fotógrafo'
                                        : 'Estudio'}
                                    )
                                  </span>
                                </span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    void resolveGuestComment(
                                      gc.accessToken,
                                      gc.id,
                                      !gc.isResolved
                                    ).then(loadGalleryDetails)
                                  }
                                  className="text-xs font-mono text-[#FF6B7A] hover:underline"
                                >
                                  {gc.isResolved ? 'Reabrir' : 'Marcar resuelto'}
                                </button>
                              </div>
                              <p className="text-sm text-[#FFE7EA]/85">{gc.body}</p>
                            </div>
                          ))}

                          {comments.map((com) => {
                            const thread = replies.filter((r) => r.commentId === com.id);
                            return (
                              <div
                                key={com.id}
                                className="rounded-xl border border-[#8F001A]/60 bg-[#2B010B] p-4 space-y-3"
                              >
                                <div className="flex items-center justify-between">
                                  <span className="text-xs font-semibold">{com.authorName}</span>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void resolveComment(com.id, !com.isResolved).then(
                                        loadGalleryDetails
                                      )
                                    }
                                    className="text-xs font-mono text-[#FF6B7A] hover:underline"
                                  >
                                    {com.isResolved ? 'Reabrir' : 'Marcar resuelto'}
                                  </button>
                                </div>
                                <p className="text-sm text-[#FFE7EA]/85">{com.body}</p>
                                {thread.map((rep) => (
                                  <p key={rep.id} className="pl-3 text-xs text-[#FFE7EA]/75">
                                    <strong className="text-[#FF6B7A]">{rep.authorName}:</strong>{' '}
                                    {rep.body}
                                  </p>
                                ))}
                                <div className="flex gap-2">
                                  <input
                                    type="text"
                                    value={replyDrafts[com.id] || ''}
                                    onChange={(e) =>
                                      setReplyDrafts((prev) => ({
                                        ...prev,
                                        [com.id]: e.target.value,
                                      }))
                                    }
                                    placeholder="Responder como estudio..."
                                    className="flex-1 rounded-lg border border-[#8F001A] bg-[#540012]/40 px-3 py-1.5 text-xs text-[#FFE7EA]"
                                  />
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      const body = (replyDrafts[com.id] || '').trim();
                                      if (!body || !user) return;
                                      await createCommentReply({
                                        commentId: com.id,
                                        eventId: com.eventId,
                                        galleryId: com.galleryId,
                                        clientEmail: com.clientEmail,
                                        authorUid: user.uid,
                                        authorRole: 'admin',
                                        authorName: user.displayName || 'owiin.raw',
                                        body,
                                      });
                                      await fetch('/api/notify', {
                                        method: 'POST',
                                        headers: { 'Content-Type': 'application/json' },
                                        body: JSON.stringify({
                                          to: com.clientEmail,
                                          subject: 'Respuesta del estudio owiin.raw',
                                          message: body,
                                        }),
                                      }).catch(() => null);
                                      setReplyDrafts((prev) => ({ ...prev, [com.id]: '' }));
                                      await loadGalleryDetails();
                                    }}
                                    className="rounded-lg bg-[#D4193C] px-3 py-1.5 text-xs font-semibold"
                                  >
                                    Responder
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      <div className="space-y-6 lg:col-span-5">
                        <form
                          onSubmit={(e) => void handleCreateDelivery(e)}
                          className="rounded-2xl border border-[#8F001A]/70 bg-[#540012]/35 p-6 space-y-4"
                        >
                          <h3 className="text-base font-bold">Publicar entrega final</h3>
                          <input
                            type="text"
                            required
                            value={delTitle}
                            onChange={(e) => setDelTitle(e.target.value)}
                            placeholder="Título (ej. Entrega Final Alta Resolución)"
                            className="w-full rounded-lg border border-[#8F001A] bg-[#2B010B] px-3 py-2 text-sm text-[#FFE7EA]"
                          />
                          <textarea
                            rows={3}
                            value={delNotes}
                            onChange={(e) => setDelNotes(e.target.value)}
                            placeholder="Notas de entrega y agradecimiento..."
                            className="w-full rounded-lg border border-[#8F001A] bg-[#2B010B] px-3 py-2 text-sm text-[#FFE7EA]"
                          />
                          <input
                            type="url"
                            value={delArchiveUrl}
                            onChange={(e) => setDelArchiveUrl(e.target.value)}
                            placeholder="URL del paquete .ZIP final (opcional)"
                            className="w-full rounded-lg border border-[#8F001A] bg-[#2B010B] px-3 py-2 text-sm text-[#FFE7EA]"
                          />
                          <button
                            type="submit"
                            className="w-full rounded-lg bg-[#D4193C] px-4 py-2.5 text-xs font-semibold text-[#FFE7EA] hover:bg-[#FF6B7A] hover:text-[#2B010B]"
                          >
                            Publicar entrega y notificar al cliente
                          </button>
                        </form>

                        <div className="rounded-2xl border border-[#8F001A]/70 bg-[#540012]/35 p-6 space-y-3">
                          <h3 className="text-sm font-bold">
                            Entregas publicadas ({deliveries.length})
                          </h3>
                          {deliveries.map((del) => (
                            <div
                              key={del.id}
                              className="rounded-xl border border-[#8F001A]/60 bg-[#2B010B] p-3 text-xs space-y-1"
                            >
                              <p className="font-semibold">{del.title}</p>
                              <p className="font-mono text-[#FF6B7A] tabular-nums">
                                {del.clientEmail} · {del.downloadCount} descargas
                              </p>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* TAB: WEB PORTFOLIO */}
              {tab === 'portfolio' && user && (
                <PortfolioManagerPanel user={user} onFeedback={setFeedback} />
              )}
            </main>
          </div>
        )}
      </div>
    </div>
  );
}
