'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { motion } from 'motion/react';
import {
  Lock,
  LogOut,
  ArrowRight,
  Download,
  Bell,
  FolderOpen,
  Check,
  KeyRound,
  ShieldCheck,
} from 'lucide-react';
import { SiteHeader } from '@/components/layout/SiteHeader';
import { StudioEmailLoginForm } from '@/components/auth/StudioEmailLoginForm';
import { useFirebase } from '@/components/providers/FirebaseProvider';
import { useLanguage } from '@/components/providers/LanguageProvider';
import {
  listEvents,
  listGalleries,
  listFinalDeliveries,
  listNotifications,
  markNotificationRead,
  incrementDeliveryDownload,
  resolveGuestGalleryAccess,
} from '@/services/platform.service';
import {
  EVENT_STATUS_OPTIONS,
  type EventRecord,
  type GalleryRecord,
  type FinalDeliveryRecord,
  type NotificationRecord,
} from '@/types/platform';

function getPinHandoffStorageKey(slug: string): string {
  return `owiin_pin_handoff_${slug.trim().toLowerCase()}`;
}

export function ClientGalleriesHub() {
  const router = useRouter();
  const {
    user,
    authReady,
    isAdmin,
    isPhotographer,
    signOutUser,
  } = useFirebase();
  const { lang } = useLanguage();

  const [loadedForEmail, setLoadedForEmail] = useState<string | null>(null);
  const [events, setEvents] = useState<EventRecord[]>([]);
  const [galleries, setGalleries] = useState<GalleryRecord[]>([]);
  const [deliveries, setDeliveries] = useState<FinalDeliveryRecord[]>([]);
  const [notifications, setNotifications] = useState<NotificationRecord[]>([]);
  const [slugInput, setSlugInput] = useState('');
  const [guestPinInput, setGuestPinInput] = useState('');
  const [guestLookupError, setGuestLookupError] = useState('');
  const [guestLookingUp, setGuestLookingUp] = useState(false);

  const loading = Boolean(authReady && user?.emailVerified && loadedForEmail !== user.email);

  useEffect(() => {
    if (!authReady || !user?.emailVerified || !user.email) return;
    const email = user.email.toLowerCase();
    let active = true;
    Promise.all([
      listEvents(isAdmin, email),
      listGalleries(isAdmin, email),
      listFinalDeliveries(isAdmin, email),
      listNotifications(isAdmin, email),
    ])
      .then(([evts, gals, dels, notifs]) => {
        if (!active) return;
        setEvents(evts);
        setGalleries(gals);
        setDeliveries(dels);
        setNotifications(notifs);
        setLoadedForEmail(user.email);
      })
      .catch(() => {
        if (!active) return;
        setLoadedForEmail(user.email);
      });
    return () => {
      active = false;
    };
  }, [authReady, user, isAdmin]);

  const getStatusLabel = (code: string) => {
    const found = EVENT_STATUS_OPTIONS.find((s) => s.code === code);
    if (!found) return code;
    return lang === 'es' ? found.labelEs : found.labelEn;
  };

  const handleDownloadDelivery = async (del: FinalDeliveryRecord) => {
    await incrementDeliveryDownload(del);
    setDeliveries((prev) =>
      prev.map((d) => (d.id === del.id ? { ...d, downloadCount: d.downloadCount + 1 } : d))
    );
    if (del.archiveUrl) {
      const anchor = document.createElement('a');
      anchor.href = del.archiveUrl;
      anchor.target = '_blank';
      anchor.rel = 'noopener noreferrer';
      anchor.click();
    }
  };

  const handleGuestOpen = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanSlug = slugInput.trim().toLowerCase();
    const cleanPin = guestPinInput.trim();
    if (!cleanSlug || !cleanPin) return;
    setGuestLookingUp(true);
    setGuestLookupError('');
    const resolved = await resolveGuestGalleryAccess({ slug: cleanSlug, pin: cleanPin });
    setGuestLookingUp(false);
    if (!resolved) {
      setGuestLookupError(
        lang === 'es'
          ? 'No encontramos una galería publicada con ese código y PIN.'
          : 'No published gallery found for that code and PIN.'
      );
      return;
    }

    try {
      window.sessionStorage.setItem(
        getPinHandoffStorageKey(resolved.gallery.slug),
        JSON.stringify({ accessToken: resolved.accessToken, ts: Date.now() })
      );
    } catch {
      // If sessionStorage is unavailable, PrivateGalleryView will prompt PIN directly
    }

    router.push(`/g/${encodeURIComponent(resolved.gallery.slug)}`);
  };

  return (
    <div className="min-h-screen bg-[#2B010B] text-[#FFE7EA]">
      <SiteHeader />

      <main className="mx-auto max-w-[1440px] px-6 py-12 md:px-10 md:py-16">
        <div className="mb-10 flex flex-col gap-6 border-b border-[#8F001A]/50 pb-8 md:flex-row md:items-end md:justify-between">
          <div className="space-y-3">
            <p className="font-mono text-xs text-[#FF6B7A]">
              owiin.raw · {lang === 'es' ? 'Portal privado con PIN obligatorio' : 'Mandatory PIN Private Portal'}
            </p>
            <h1 className="text-balance text-3xl font-bold tracking-tight sm:text-4xl">
              {lang === 'es' ? 'Tus galerías privadas' : 'Your private galleries'}
            </h1>
            <p className="max-w-2xl text-sm text-[#FFE7EA]/75">
              {lang === 'es'
                ? 'Toda galería requiere su PIN de acceso obligatorio. Escribe el código del evento y el PIN que te entregó tu fotógrafo (sin necesidad de crear cuenta).'
                : 'Every gallery requires a mandatory PIN. Enter your event code and PIN shared by your photographer (no account needed).'}
            </p>
          </div>

          {authReady && user && (
            <div className="flex flex-wrap items-center gap-4">
              {(isAdmin || isPhotographer) && (
                <Link
                  href="/estudio"
                  className="inline-flex items-center gap-2 rounded-lg bg-[#D4193C] px-4 py-2 text-xs font-semibold text-[#FFE7EA] hover:bg-[#FF6B7A] hover:text-[#2B010B]"
                >
                  <ShieldCheck className="h-3.5 w-3.5" />
                  <span>Panel Estudio</span>
                </Link>
              )}
              <div className="text-right">
                <p className="text-sm font-medium text-[#FFE7EA]">{user.displayName || user.email}</p>
                <p className="font-mono text-xs text-[#FF6B7A]">{user.email}</p>
              </div>
              <button
                type="button"
                onClick={() => void signOutUser()}
                className="inline-flex items-center gap-2 rounded-lg border border-[#8F001A] bg-[#540012]/60 px-4 py-2 text-xs font-medium text-[#FFE7EA] hover:border-[#FF6B7A]"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>{lang === 'es' ? 'Cerrar sesión' : 'Sign out'}</span>
              </button>
            </div>
          )}
        </div>

        {!authReady ? (
          <div className="rounded-2xl border border-[#8F001A]/50 bg-[#540012]/30 p-10 text-center font-mono text-sm text-[#FFE7EA]/70">
            {lang === 'es' ? 'Verificando sesión...' : 'Checking session...'}
          </div>
        ) : !user ? (
          <div className="mx-auto grid max-w-4xl grid-cols-1 gap-6 md:grid-cols-2">
            {/* Mandatory PIN Card */}
            <motion.form
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              onSubmit={(e) => void handleGuestOpen(e)}
              className="rounded-2xl border border-[#FF6B7A]/70 bg-[#540012]/55 p-8 space-y-5"
            >
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#D4193C]/25 text-[#FF6B7A]">
                <KeyRound className="h-6 w-6" />
              </div>
              <div className="space-y-2">
                <h2 className="text-2xl font-bold">
                  {lang === 'es' ? 'Entrar con código y PIN' : 'Enter with code & PIN'}
                </h2>
                <p className="text-sm text-[#FFE7EA]/75">
                  {lang === 'es'
                    ? 'Escribe el código de tu galería (ej. boda-elena-mateo-2026) y tu PIN obligatorio para ver y elegir tus fotos.'
                    : 'Enter your gallery slug and mandatory PIN to view and choose your photos.'}
                </p>
              </div>

              <div className="space-y-3">
                <input
                  type="text"
                  required
                  value={slugInput}
                  onChange={(e) => setSlugInput(e.target.value)}
                  placeholder="codigo-de-tu-galeria"
                  className="w-full rounded-lg border border-[#8F001A] bg-[#2B010B] px-4 py-2.5 text-sm text-[#FFE7EA] placeholder:text-[#FFE7EA]/40 focus:border-[#FF6B7A] focus:outline-none"
                />
                <input
                  type="password"
                  required
                  value={guestPinInput}
                  onChange={(e) => setGuestPinInput(e.target.value)}
                  placeholder="PIN de acceso obligatorio"
                  className="w-full rounded-lg border border-[#8F001A] bg-[#2B010B] px-4 py-2.5 font-mono text-sm tracking-widest text-[#FFE7EA] placeholder:font-sans placeholder:tracking-normal placeholder:text-[#FFE7EA]/40 focus:border-[#FF6B7A] focus:outline-none"
                />
              </div>

              {guestLookupError && (
                <p className="font-mono text-xs text-[#FF6B7A]">{guestLookupError}</p>
              )}

              <button
                type="submit"
                disabled={guestLookingUp}
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#D4193C] px-6 py-3 text-sm font-semibold text-[#FFE7EA] transition-colors hover:bg-[#FF6B7A] hover:text-[#2B010B] disabled:opacity-60"
              >
                <span>
                  {guestLookingUp
                    ? lang === 'es'
                      ? 'Verificando PIN...'
                      : 'Verifying PIN...'
                    : lang === 'es'
                      ? 'Abrir galería con PIN'
                      : 'Open gallery with PIN'}
                </span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </motion.form>

            {/* Authorized Studio Email/Password Card (No Google Auth, No Public Sign-Up) */}
            <motion.div
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              className="flex flex-col justify-between rounded-2xl border border-[#8F001A] bg-[#540012]/35 p-8 space-y-5"
            >
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#D4193C]/20 text-[#FF6B7A]">
                <Lock className="h-6 w-6" />
              </div>
              <StudioEmailLoginForm
                compact
                title={
                  lang === 'es'
                    ? 'Acceso Estudio (Correo y contraseña)'
                    : 'Studio & Authorized Access'
                }
                subtitle={
                  lang === 'es'
                    ? 'No hay registro público. Solo cuentas autorizadas por el estudio pueden iniciar sesión.'
                    : 'Public sign-up is disabled. Only studio-authorized accounts may sign in.'
                }
              />
            </motion.div>
          </div>
        ) : (
          <div className="space-y-12">
            {/* Direct Slug + Mandatory PIN Access */}
            <form
              onSubmit={(e) => void handleGuestOpen(e)}
              className="flex flex-col gap-4 rounded-2xl border border-[#8F001A]/60 bg-[#540012]/35 p-6 lg:flex-row lg:items-center lg:justify-between"
            >
              <div className="space-y-1">
                <h2 className="text-base font-semibold">
                  {lang === 'es' ? 'Abrir galería con código y PIN' : 'Open gallery with slug & PIN'}
                </h2>
                <p className="text-xs text-[#FFE7EA]/70">
                  {lang === 'es'
                    ? 'Ingresa el código (ej. boda-elena-mateo-2026) y el PIN obligatorio del evento.'
                    : 'Enter the gallery code and mandatory event PIN.'}
                </p>
                {guestLookupError && (
                  <p className="font-mono text-xs text-[#FF6B7A]">{guestLookupError}</p>
                )}
              </div>
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <input
                  type="text"
                  required
                  value={slugInput}
                  onChange={(e) => setSlugInput(e.target.value)}
                  placeholder="codigo-de-tu-galeria"
                  className="w-full sm:w-56 rounded-lg border border-[#8F001A] bg-[#2B010B] px-3.5 py-2 text-sm text-[#FFE7EA] placeholder:text-[#FFE7EA]/40 focus:border-[#FF6B7A] focus:outline-none"
                />
                <input
                  type="password"
                  required
                  value={guestPinInput}
                  onChange={(e) => setGuestPinInput(e.target.value)}
                  placeholder="PIN"
                  className="w-full sm:w-36 rounded-lg border border-[#8F001A] bg-[#2B010B] px-3.5 py-2 font-mono text-sm tracking-widest text-[#FFE7EA] placeholder:font-sans placeholder:tracking-normal placeholder:text-[#FFE7EA]/40 focus:border-[#FF6B7A] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={guestLookingUp}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#D4193C] px-4 py-2 text-sm font-semibold text-[#FFE7EA] whitespace-nowrap shrink-0 hover:bg-[#FF6B7A] hover:text-[#2B010B] disabled:opacity-60"
                >
                  <span>{guestLookingUp ? 'Verificando...' : lang === 'es' ? 'Entrar con PIN' : 'Open'}</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </form>

            {/* Active Galleries */}
            <section className="space-y-5">
              <div className="flex items-center justify-between">
                <h2 className="text-xl font-bold">
                  {lang === 'es' ? 'Galerías asignadas a tu correo' : 'Assigned Galleries'}
                </h2>
                <span className="font-mono text-xs text-[#FF6B7A] tabular-nums">
                  {galleries.length} {lang === 'es' ? 'disponibles' : 'available'}
                </span>
              </div>

              {loading ? (
                <p className="font-mono text-sm text-[#FFE7EA]/70">
                  {lang === 'es' ? 'Cargando galerías...' : 'Loading galleries...'}
                </p>
              ) : galleries.length === 0 ? (
                <div className="rounded-2xl border border-[#8F001A]/50 bg-[#540012]/30 p-8 space-y-3">
                  <div className="flex items-center gap-2 text-[#FF6B7A]">
                    <FolderOpen className="h-5 w-5" />
                    <h3 className="font-semibold text-[#FFE7EA]">
                      {lang === 'es'
                        ? 'No tienes galerías asignadas a este correo todavía'
                        : 'No published galleries found for this email yet'}
                    </h3>
                  </div>
                  <p className="text-sm text-[#FFE7EA]/75">
                    {isAdmin || isPhotographer
                      ? lang === 'es'
                        ? 'Puedes gestionar tus eventos y galerías desde el Panel Estudio.'
                        : 'Manage your events and galleries from the Studio Panel.'
                      : lang === 'es'
                        ? 'Si recibiste un código y PIN por WhatsApp, úsalo en el formulario de arriba para entrar de inmediato.'
                        : 'If you received a gallery code and PIN, use the form above to enter right away.'}
                  </p>
                  <div className="flex flex-wrap gap-3">
                    {(isAdmin || isPhotographer) && (
                      <Link
                        href="/estudio"
                        className="inline-flex items-center gap-2 rounded-lg bg-[#D4193C] px-4 py-2 text-xs font-semibold text-[#FFE7EA] hover:bg-[#FF6B7A] hover:text-[#2B010B]"
                      >
                        <span>Ir al Panel Estudio</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Link>
                    )}
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
                  {galleries.map((gal) => {
                    const parentEvent = events.find((ev) => ev.id === gal.eventId);
                    return (
                      <div
                        key={gal.id}
                        className="flex flex-col justify-between gap-5 rounded-2xl border border-[#8F001A] bg-[#540012]/40 p-6"
                      >
                        <div className="space-y-2">
                          <div className="flex items-center gap-2 font-mono text-xs text-[#FF6B7A] tabular-nums">
                            <span>{gal.galleryType === 'final' ? 'Entrega Final' : 'Pre-selección'}</span>
                            <span aria-hidden="true">·</span>
                            <span>{gal.photoCount} fotos</span>
                            {parentEvent && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span>{getStatusLabel(parentEvent.statusCode)}</span>
                              </>
                            )}
                          </div>
                          <h3 className="text-xl font-bold text-[#FFE7EA]">{gal.title}</h3>
                          {parentEvent && (
                            <p className="text-xs text-[#FFE7EA]/70">
                              {parentEvent.location} · {parentEvent.eventDate}
                            </p>
                          )}
                        </div>

                        <div className="flex items-center justify-between border-t border-[#8F001A]/40 pt-4">
                          <span className="font-mono text-xs text-[#FFE7EA]/60">
                            {isAdmin ? `PIN: ${gal.accessCode}` : 'Requiere PIN'}
                          </span>
                          <Link
                            href={`/g/${encodeURIComponent(gal.slug)}`}
                            className="inline-flex items-center gap-2 rounded-lg bg-[#D4193C] px-4 py-2 text-xs font-semibold text-[#FFE7EA] hover:bg-[#FF6B7A] hover:text-[#2B010B]"
                          >
                            <span>{lang === 'es' ? 'Abrir con PIN' : 'Open with PIN'}</span>
                            <ArrowRight className="h-3.5 w-3.5" />
                          </Link>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Final Deliveries */}
            {deliveries.length > 0 && (
              <section className="space-y-5">
                <h2 className="text-xl font-bold">
                  {lang === 'es' ? 'Entregas finales disponibles' : 'Available Final Deliveries'}
                </h2>
                <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                  {deliveries.map((del) => (
                    <div
                      key={del.id}
                      className="flex flex-col justify-between gap-4 rounded-2xl border border-[#8F001A] bg-[#540012]/45 p-6"
                    >
                      <div className="space-y-2">
                        <div className="flex items-center gap-2 font-mono text-xs text-[#FF6B7A] tabular-nums">
                          <span>{del.totalPhotos} fotografías</span>
                          <span aria-hidden="true">·</span>
                          <span>{del.downloadCount} descargas</span>
                        </div>
                        <h3 className="text-lg font-bold">{del.title}</h3>
                        <p className="text-sm text-[#FFE7EA]/75">{del.deliveryNotes}</p>
                      </div>
                      <div>
                        <button
                          type="button"
                          onClick={() => void handleDownloadDelivery(del)}
                          className="inline-flex items-center gap-2 rounded-lg bg-[#D4193C] px-4 py-2 text-xs font-semibold text-[#FFE7EA] hover:bg-[#FF6B7A] hover:text-[#2B010B]"
                        >
                          <Download className="h-3.5 w-3.5" />
                          <span>{lang === 'es' ? 'Descargar entrega' : 'Download delivery'}</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Notifications */}
            {notifications.length > 0 && (
              <section className="space-y-4">
                <h2 className="flex items-center gap-2 text-lg font-bold">
                  <Bell className="h-4 w-4 text-[#FF6B7A]" />
                  <span>{lang === 'es' ? 'Notificaciones recientes' : 'Recent Notifications'}</span>
                </h2>
                <div className="space-y-2">
                  {notifications.slice(0, 8).map((n) => (
                    <div
                      key={n.id}
                      className="flex items-center justify-between gap-4 rounded-xl border border-[#8F001A]/50 bg-[#540012]/30 px-4 py-3"
                    >
                      <div>
                        <p className="text-sm font-medium text-[#FFE7EA]">{n.title}</p>
                        <p className="text-xs text-[#FFE7EA]/70">{n.message}</p>
                      </div>
                      {!n.isRead && (
                        <button
                          type="button"
                          onClick={async () => {
                            await markNotificationRead(n.id);
                            setNotifications((prev) =>
                              prev.map((item) =>
                                item.id === n.id ? { ...item, isRead: true } : item
                              )
                            );
                          }}
                          className="inline-flex items-center gap-1 rounded-md border border-[#8F001A] px-2.5 py-1 text-xs text-[#FF6B7A] hover:bg-[#D4193C] hover:text-[#FFE7EA]"
                        >
                          <Check className="h-3 w-3" />
                          <span>{lang === 'es' ? 'Leída' : 'Mark read'}</span>
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </section>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
