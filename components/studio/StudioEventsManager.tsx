'use client';

import React, { useCallback, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Calendar,
  CheckCircle2,
  Copy,
  ExternalLink,
  FolderPlus,
  Image as ImageIcon,
  KeyRound,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  UserPlus,
  X,
} from 'lucide-react';
import {
  assignEventPhotographer,
  createClient,
  createEvent,
  createGallery,
  createNotification,
  toggleGalleryPublish,
  updateEventStatus,
  updateGalleryPermissions,
  updateGalleryPin,
} from '@/services/platform.service';
import {
  EVENT_STATUS_OPTIONS,
  type ClientRecord,
  type EventRecord,
  type EventStatusCode,
  type EventType,
  type GalleryRecord,
  type GalleryType,
  type PhotographerRecord,
} from '@/types/platform';

function generatePinCode(): string {
  return String(Math.floor(100000 + Math.random() * 900000));
}

function getEventTimeMs(ev: EventRecord): number {
  const raw = ev.createdAt;
  if (typeof raw === 'number') return raw;
  if (raw && typeof raw === 'object') {
    if ('toMillis' in raw && typeof (raw as { toMillis?: unknown }).toMillis === 'function') {
      return (raw as { toMillis: () => number }).toMillis();
    }
    if ('seconds' in raw && typeof (raw as { seconds?: unknown }).seconds === 'number') {
      return (raw as { seconds: number }).seconds * 1000;
    }
  }
  const parts = ev.id.split('_');
  if (parts.length >= 2) {
    const parsed = parseInt(parts[1], 36);
    if (!Number.isNaN(parsed) && parsed > 1_000_000_000_000) return parsed;
  }
  return 0;
}

function isFinalizedEvent(statusCode: EventStatusCode): boolean {
  return statusCode === 'finished' || statusCode === 'archived';
}

const EVENT_TYPE_LABELS: Record<EventType, string> = {
  bodas: 'Bodas',
  retratos: 'Retratos',
  eventos: 'Eventos',
};

export interface StudioEventsManagerProps {
  userUid: string;
  userEmail: string;
  actingRole: 'admin' | 'photographer';
  canAssignPhotographer: boolean;
  defaultPhotographer?: { id: string; email: string } | null;
  clients: ClientRecord[];
  photographers: PhotographerRecord[];
  events: EventRecord[];
  galleries: GalleryRecord[];
  loading: boolean;
  onRefresh: () => Promise<void>;
  onFeedback: (msg: string) => void;
  onOpenGalleryUpload: (galleryId: string) => void;
  onCopySharePin: (gal: GalleryRecord) => Promise<void>;
}

export function StudioEventsManager({
  userUid,
  userEmail,
  actingRole,
  canAssignPhotographer,
  defaultPhotographer,
  clients,
  photographers,
  events,
  galleries,
  loading,
  onRefresh,
  onFeedback,
  onOpenGalleryUpload,
  onCopySharePin,
}: StudioEventsManagerProps) {
  const [viewMode, setViewMode] = useState<'active' | 'finished'>('active');
  const [searchQuery, setSearchQuery] = useState('');
  const [composer, setComposer] = useState<'none' | 'event' | 'gallery'>('none');

  // Quick inline client creation inside event composer
  const [showQuickClient, setShowQuickClient] = useState(false);
  const [quickCliName, setQuickCliName] = useState('');
  const [quickCliEmail, setQuickCliEmail] = useState('');
  const [quickCliPhone, setQuickCliPhone] = useState('+57 ');
  const [savingQuickClient, setSavingQuickClient] = useState(false);

  // New event form
  const [evtClientId, setEvtClientId] = useState('');
  const [evtPhotographerId, setEvtPhotographerId] = useState('');
  const [evtTitle, setEvtTitle] = useState('');
  const [evtType, setEvtType] = useState<EventType>('bodas');
  const [evtDate, setEvtDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [evtLocation, setEvtLocation] = useState('Bogotá, Colombia');
  const [evtMaxSel, setEvtMaxSel] = useState(40);
  const [creatingEvent, setCreatingEvent] = useState(false);

  // New gallery form
  const [galEventId, setGalEventId] = useState('');
  const [galTitle, setGalTitle] = useState('');
  const [galType, setGalType] = useState<GalleryType>('proofing');
  const [galPin, setGalPin] = useState(() => generatePinCode());
  const [galAllowSel, setGalAllowSel] = useState(true);
  const [galAllowDown, setGalAllowDown] = useState(false);
  const [creatingGallery, setCreatingGallery] = useState(false);

  const [pinDrafts, setPinDrafts] = useState<Record<string, string>>({});

  const activePhotographers = useMemo(
    () => photographers.filter((p) => p.isActive),
    [photographers]
  );

  // Strictly enforce newest-first ordering so new events always appear at the top
  const sortedEvents = useMemo(
    () => [...events].sort((a, b) => getEventTimeMs(b) - getEventTimeMs(a)),
    [events]
  );

  const activeEvents = useMemo(
    () => sortedEvents.filter((ev) => !isFinalizedEvent(ev.statusCode)),
    [sortedEvents]
  );

  const finalizedEvents = useMemo(
    () => sortedEvents.filter((ev) => isFinalizedEvent(ev.statusCode)),
    [sortedEvents]
  );

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const matchesSearch = useCallback(
    (ev: EventRecord) => {
      if (!normalizedQuery) return true;
      const evGalleries = galleries.filter((g) => g.eventId === ev.id);
      const clientMatch = clients.find((c) => c.id === ev.clientId);
      const haystack = [
        ev.title,
        ev.clientEmail,
        clientMatch?.fullName || '',
        ev.location,
        ev.eventDate,
        ev.photographerEmail || '',
        EVENT_TYPE_LABELS[ev.eventType] || ev.eventType,
        ...evGalleries.flatMap((g) => [g.title, g.slug, g.accessCode]),
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(normalizedQuery);
    },
    [normalizedQuery, galleries, clients]
  );

  const displayedEvents = useMemo(() => {
    const pool = viewMode === 'active' ? activeEvents : finalizedEvents;
    return pool.filter(matchesSearch);
  }, [viewMode, activeEvents, finalizedEvents, matchesSearch]);

  const hiddenMatchCount = useMemo(() => {
    if (!normalizedQuery) return 0;
    const otherPool = viewMode === 'active' ? finalizedEvents : activeEvents;
    return otherPool.filter(matchesSearch).length;
  }, [viewMode, activeEvents, finalizedEvents, matchesSearch, normalizedQuery]);

  const effectiveClientId = evtClientId || clients[0]?.id || '';
  const effectiveGalEventId = galEventId || activeEvents[0]?.id || sortedEvents[0]?.id || '';

  const handleCreateQuickClient = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickCliName.trim() || !quickCliEmail.trim()) return;
    setSavingQuickClient(true);
    try {
      const created = await createClient({
        fullName: quickCliName,
        email: quickCliEmail,
        phone: quickCliPhone,
        notes: '',
        adminUid: userUid,
      });
      setEvtClientId(created.id);
      setQuickCliName('');
      setQuickCliEmail('');
      setQuickCliPhone('+57 ');
      setShowQuickClient(false);
      onFeedback(`Cliente ${created.fullName} registrado.`);
      await onRefresh();
    } finally {
      setSavingQuickClient(false);
    }
  };

  const handleCreateEventSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!effectiveClientId || !evtTitle.trim()) return;
    const client = clients.find((c) => c.id === effectiveClientId);
    if (!client) return;

    setCreatingEvent(true);
    try {
      const chosenPhotographer = canAssignPhotographer
        ? photographers.find((p) => p.id === evtPhotographerId) || null
        : null;

      const created = await createEvent({
        clientId: client.id,
        clientEmail: client.email,
        adminUid: userUid,
        photographerId: canAssignPhotographer
          ? chosenPhotographer?.id || ''
          : defaultPhotographer?.id || '',
        photographerEmail: canAssignPhotographer
          ? chosenPhotographer?.email || ''
          : defaultPhotographer?.email || userEmail.toLowerCase(),
        title: evtTitle,
        eventType: evtType,
        eventDate: evtDate,
        location: evtLocation || 'Bogotá, Colombia',
        maxSelections: Number(evtMaxSel) || 30,
      });

      setEvtTitle('');
      setEvtLocation('Bogotá, Colombia');
      setGalEventId(created.id);
      setViewMode('active');
      setComposer('none');
      onFeedback(`Evento "${created.title}" creado arriba en tu lista.`);
      await onRefresh();
    } finally {
      setCreatingEvent(false);
    }
  };

  const handleCreateGallerySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!effectiveGalEventId || !galTitle.trim()) return;
    const cleanPin = galPin.trim();
    if (cleanPin.length < 4) {
      onFeedback('El PIN obligatorio debe tener mínimo 4 caracteres.');
      return;
    }
    const evt = sortedEvents.find((item) => item.id === effectiveGalEventId);
    if (!evt) return;

    setCreatingGallery(true);
    try {
      const created = await createGallery({
        eventId: evt.id,
        clientEmail: evt.clientEmail,
        adminUid: userUid,
        photographerId: evt.photographerId || defaultPhotographer?.id || '',
        photographerEmail:
          evt.photographerEmail || defaultPhotographer?.email || userEmail.toLowerCase(),
        title: galTitle,
        galleryType: galType,
        accessCode: cleanPin,
        allowSelection: galAllowSel,
        allowDownload: galAllowDown,
        isPublished: true,
        actingRole,
      });

      await createNotification({
        recipientRole: 'client',
        recipientEmail: evt.clientEmail,
        eventId: evt.id,
        galleryId: created.id,
        type: 'gallery_shared',
        title: `Nueva galería disponible · ${created.title}`,
        message: `Ingresa con tu PIN privado: ${created.accessCode}.`,
      }).catch(() => null);

      await fetch('/api/notify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          to: evt.clientEmail,
          subject: `Nueva galería disponible · ${created.title}`,
          message: `Tu galería privada ya está disponible. PIN de acceso obligatorio: ${created.accessCode}`,
          actionUrl: `${window.location.origin}/g/${created.slug}`,
          actionLabel: 'Abrir galería con PIN',
        }),
      }).catch(() => null);

      setGalTitle('');
      setGalPin(generatePinCode());
      setComposer('none');
      onFeedback(
        `Galería "${created.title}" montada. Acceso: /g/${created.slug} · PIN ${created.accessCode}.`
      );
      await onRefresh();
      onOpenGalleryUpload(created.id);
    } finally {
      setCreatingGallery(false);
    }
  };

  const handleStatusChange = async (ev: EventRecord, nextCode: EventStatusCode) => {
    await updateEventStatus(ev, nextCode);
    if (isFinalizedEvent(nextCode)) {
      onFeedback(
        `Evento "${ev.title}" marcado como Finalizado y ocultado de la vista activa.`
      );
    } else if (isFinalizedEvent(ev.statusCode)) {
      onFeedback(`Evento "${ev.title}" reactivado en eventos activos.`);
    }
    await onRefresh();
  };

  return (
    <div className="space-y-6">
      {/* TOP WORKSPACE CONTROLS: Search + Active/Finalized Toggle + Quick Composers */}
      <div className="rounded-2xl border border-[#8F001A]/60 bg-[#540012]/30 p-4 sm:p-5 space-y-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          {/* Search Input */}
          <div className="relative flex-1 max-w-xl">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#FF6B7A]/80" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar por evento, cliente, lugar, galería o PIN..."
              className="w-full rounded-xl border border-[#8F001A] bg-[#2B010B] py-2.5 pl-10 pr-9 text-sm text-[#FFE7EA] placeholder:text-[#FFE7EA]/45 focus:border-[#FF6B7A] focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                aria-label="Limpiar búsqueda"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-[#FFE7EA]/60 hover:text-[#FF6B7A]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {/* Segmented View + Primary Creation Buttons */}
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="inline-flex items-center rounded-xl border border-[#8F001A] bg-[#2B010B] p-1">
              <button
                type="button"
                onClick={() => setViewMode('active')}
                className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  viewMode === 'active'
                    ? 'bg-[#D4193C] text-[#FFE7EA]'
                    : 'text-[#FFE7EA]/70 hover:text-[#FFE7EA]'
                }`}
              >
                Activos ({activeEvents.length})
              </button>
              <button
                type="button"
                onClick={() => setViewMode('finished')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  viewMode === 'finished'
                    ? 'bg-[#D4193C] text-[#FFE7EA]'
                    : 'text-[#FFE7EA]/70 hover:text-[#FFE7EA]'
                }`}
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>Ver finalizados ({finalizedEvents.length})</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => setComposer((prev) => (prev === 'event' ? 'none' : 'event'))}
              className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                composer === 'event'
                  ? 'bg-[#FF6B7A] text-[#2B010B]'
                  : 'border border-[#8F001A] bg-[#2B010B] text-[#FFE7EA] hover:border-[#FF6B7A]'
              }`}
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Nuevo evento</span>
            </button>

            <button
              type="button"
              onClick={() => setComposer((prev) => (prev === 'gallery' ? 'none' : 'gallery'))}
              className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                composer === 'gallery'
                  ? 'bg-[#FF6B7A] text-[#2B010B]'
                  : 'bg-[#D4193C] text-[#FFE7EA] hover:bg-[#FF6B7A] hover:text-[#2B010B]'
              }`}
            >
              <FolderPlus className="h-3.5 w-3.5" />
              <span>Montar galería</span>
            </button>
          </div>
        </div>

        {/* COLLAPSIBLE COMPOSER: NEW EVENT */}
        {composer === 'event' && (
          <div className="border-t border-[#8F001A]/45 pt-5 space-y-4">
            <div className="flex items-center justify-between">
              <div className="space-y-0.5">
                <h2 className="text-base font-bold">Crear nuevo evento fotográfico</h2>
                <p className="text-xs text-[#FFE7EA]/70">
                  Los eventos nuevos se posicionan automáticamente arriba de la lista.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setComposer('none')}
                className="rounded-lg border border-[#8F001A]/60 px-2.5 py-1 text-xs text-[#FFE7EA]/75 hover:border-[#FF6B7A]"
              >
                Cerrar
              </button>
            </div>

            {showQuickClient && (
              <form
                onSubmit={(e) => void handleCreateQuickClient(e)}
                className="rounded-xl border border-[#FF6B7A]/50 bg-[#2B010B]/90 p-4 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold text-[#FF6B7A]">Registrar cliente rápido</p>
                  <button
                    type="button"
                    onClick={() => setShowQuickClient(false)}
                    className="text-xs text-[#FFE7EA]/60 hover:text-[#FFE7EA]"
                  >
                    Cancelar
                  </button>
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <input
                    type="text"
                    required
                    value={quickCliName}
                    onChange={(e) => setQuickCliName(e.target.value)}
                    placeholder="Nombre del cliente"
                    className="rounded-lg border border-[#8F001A] bg-[#540012]/40 px-3 py-2 text-xs text-[#FFE7EA]"
                  />
                  <input
                    type="email"
                    required
                    value={quickCliEmail}
                    onChange={(e) => setQuickCliEmail(e.target.value)}
                    placeholder="Correo electrónico"
                    className="rounded-lg border border-[#8F001A] bg-[#540012]/40 px-3 py-2 text-xs text-[#FFE7EA]"
                  />
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={quickCliPhone}
                      onChange={(e) => setQuickCliPhone(e.target.value)}
                      placeholder="WhatsApp"
                      className="min-w-0 flex-1 rounded-lg border border-[#8F001A] bg-[#540012]/40 px-3 py-2 text-xs text-[#FFE7EA]"
                    />
                    <button
                      type="submit"
                      disabled={savingQuickClient}
                      className="rounded-lg bg-[#D4193C] px-3.5 py-2 text-xs font-semibold text-[#FFE7EA] hover:bg-[#FF6B7A] hover:text-[#2B010B] whitespace-nowrap"
                    >
                      {savingQuickClient ? 'Guardando...' : 'Guardar'}
                    </button>
                  </div>
                </div>
              </form>
            )}

            <form
              onSubmit={(e) => void handleCreateEventSubmit(e)}
              className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3"
            >
              <div className="flex gap-2">
                <select
                  value={effectiveClientId}
                  onChange={(e) => setEvtClientId(e.target.value)}
                  className="min-w-0 flex-1 rounded-lg border border-[#8F001A] bg-[#2B010B] px-3 py-2.5 text-sm text-[#FFE7EA]"
                >
                  <option value="">Selecciona un cliente...</option>
                  {clients.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.fullName} ({c.email})
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  title="Nuevo cliente rápido"
                  onClick={() => setShowQuickClient((prev) => !prev)}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#8F001A] bg-[#2B010B] px-3 text-xs font-medium text-[#FF6B7A] hover:border-[#FF6B7A] shrink-0"
                >
                  <UserPlus className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Cliente</span>
                </button>
              </div>

              <input
                type="text"
                required
                value={evtTitle}
                onChange={(e) => setEvtTitle(e.target.value)}
                placeholder="Título (ej. Boda Sofía & Andrés)"
                className="rounded-lg border border-[#8F001A] bg-[#2B010B] px-3 py-2.5 text-sm text-[#FFE7EA]"
              />

              {canAssignPhotographer ? (
                <select
                  value={evtPhotographerId}
                  onChange={(e) => setEvtPhotographerId(e.target.value)}
                  className="rounded-lg border border-[#8F001A] bg-[#2B010B] px-3 py-2.5 text-sm text-[#FFE7EA]"
                >
                  <option value="">Asignar fotógrafo (opcional)...</option>
                  {activePhotographers.map((ph) => (
                    <option key={ph.id} value={ph.id}>
                      {ph.fullName} ({ph.email})
                    </option>
                  ))}
                </select>
              ) : (
                <select
                  value={evtType}
                  onChange={(e) => setEvtType(e.target.value as EventType)}
                  className="rounded-lg border border-[#8F001A] bg-[#2B010B] px-3 py-2.5 text-sm text-[#FFE7EA]"
                >
                  <option value="bodas">Bodas</option>
                  <option value="retratos">Retratos</option>
                  <option value="eventos">Eventos</option>
                </select>
              )}

              {canAssignPhotographer && (
                <select
                  value={evtType}
                  onChange={(e) => setEvtType(e.target.value as EventType)}
                  className="rounded-lg border border-[#8F001A] bg-[#2B010B] px-3 py-2.5 text-sm text-[#FFE7EA]"
                >
                  <option value="bodas">Bodas</option>
                  <option value="retratos">Retratos</option>
                  <option value="eventos">Eventos</option>
                </select>
              )}

              <input
                type="date"
                value={evtDate}
                onChange={(e) => setEvtDate(e.target.value)}
                className="rounded-lg border border-[#8F001A] bg-[#2B010B] px-3 py-2.5 text-sm text-[#FFE7EA]"
              />

              <input
                type="text"
                value={evtLocation}
                onChange={(e) => setEvtLocation(e.target.value)}
                placeholder="Ubicación"
                className="rounded-lg border border-[#8F001A] bg-[#2B010B] px-3 py-2.5 text-sm text-[#FFE7EA]"
              />

              <div className="flex gap-2 sm:col-span-2 lg:col-span-1">
                <input
                  type="number"
                  min={0}
                  value={evtMaxSel}
                  onChange={(e) => setEvtMaxSel(Number(e.target.value))}
                  placeholder="Máx. selecciones"
                  aria-label="Máximo de selecciones"
                  className="w-28 rounded-lg border border-[#8F001A] bg-[#2B010B] px-3 py-2.5 text-sm text-[#FFE7EA]"
                />
                <button
                  type="submit"
                  disabled={!effectiveClientId || creatingEvent}
                  className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg bg-[#D4193C] px-4 py-2.5 text-xs font-semibold text-[#FFE7EA] disabled:opacity-40 hover:bg-[#FF6B7A] hover:text-[#2B010B]"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>{creatingEvent ? 'Creando...' : 'Crear evento'}</span>
                </button>
              </div>
            </form>
          </div>
        )}

        {/* COLLAPSIBLE COMPOSER: MOUNT GALLERY */}
        {composer === 'gallery' && (
          <div className="border-t border-[#8F001A]/45 pt-5 space-y-4">
            <div className="flex items-center justify-between">
              <div className="space-y-0.5">
                <h2 className="text-base font-bold">Montar galería con PIN obligatorio</h2>
                <p className="text-xs text-[#FFE7EA]/70">
                  El cliente ingresa usando el enlace y PIN obligatorio para ver o elegir sus fotos.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setComposer('none')}
                className="rounded-lg border border-[#8F001A]/60 px-2.5 py-1 text-xs text-[#FFE7EA]/75 hover:border-[#FF6B7A]"
              >
                Cerrar
              </button>
            </div>

            <form
              onSubmit={(e) => void handleCreateGallerySubmit(e)}
              className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4"
            >
              <select
                value={effectiveGalEventId}
                onChange={(e) => setGalEventId(e.target.value)}
                className="rounded-lg border border-[#8F001A] bg-[#2B010B] px-3 py-2.5 text-sm text-[#FFE7EA]"
              >
                <option value="">Selecciona evento...</option>
                {sortedEvents.map((ev) => (
                  <option key={ev.id} value={ev.id}>
                    {ev.title} ({ev.eventDate})
                  </option>
                ))}
              </select>

              <input
                type="text"
                required
                value={galTitle}
                onChange={(e) => setGalTitle(e.target.value)}
                placeholder="Nombre galería (ej. Ceremonia)"
                className="rounded-lg border border-[#8F001A] bg-[#2B010B] px-3 py-2.5 text-sm text-[#FFE7EA]"
              />

              <select
                value={galType}
                onChange={(e) => setGalType(e.target.value as GalleryType)}
                className="rounded-lg border border-[#8F001A] bg-[#2B010B] px-3 py-2.5 text-sm text-[#FFE7EA]"
              >
                <option value="proofing">Pre-selección</option>
                <option value="final">Entrega Final</option>
              </select>

              <div className="flex gap-1.5">
                <input
                  type="text"
                  required
                  minLength={4}
                  value={galPin}
                  onChange={(e) => setGalPin(e.target.value)}
                  placeholder="PIN"
                  className="min-w-0 flex-1 rounded-lg border border-[#8F001A] bg-[#2B010B] px-3 py-2.5 font-mono text-sm text-[#FFE7EA]"
                />
                <button
                  type="button"
                  onClick={() => setGalPin(generatePinCode())}
                  className="rounded-lg border border-[#8F001A] bg-[#2B010B] px-3 text-xs font-mono text-[#FF6B7A] hover:border-[#FF6B7A] shrink-0"
                >
                  Auto
                </button>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4 sm:col-span-2 lg:col-span-4">
                <div className="flex flex-wrap gap-5 text-xs">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={galAllowSel}
                      onChange={(e) => setGalAllowSel(e.target.checked)}
                      className="accent-[#D4193C]"
                    />
                    <span>Permitir selección</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={galAllowDown}
                      onChange={(e) => setGalAllowDown(e.target.checked)}
                      className="accent-[#D4193C]"
                    />
                    <span>Permitir descarga</span>
                  </label>
                </div>

                <button
                  type="submit"
                  disabled={!effectiveGalEventId || galPin.trim().length < 4 || creatingGallery}
                  className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#D4193C] px-5 py-2.5 text-xs font-semibold text-[#FFE7EA] disabled:opacity-40 hover:bg-[#FF6B7A] hover:text-[#2B010B]"
                >
                  <KeyRound className="h-3.5 w-3.5" />
                  <span>{creatingGallery ? 'Montando...' : 'Montar galería con PIN'}</span>
                </button>
              </div>
            </form>
          </div>
        )}
      </div>

      {/* EVENTS & GALLERIES EDITORIAL LIST */}
      {loading ? (
        <div className="rounded-2xl border border-[#8F001A]/45 bg-[#540012]/25 p-10 text-center font-mono text-xs text-[#FFE7EA]/65">
          Cargando eventos y galerías...
        </div>
      ) : displayedEvents.length === 0 ? (
        <div className="rounded-2xl border border-[#8F001A]/50 bg-[#540012]/25 p-10 text-center space-y-3">
          <Calendar className="mx-auto h-7 w-7 text-[#FF6B7A]/80" />
          <div className="space-y-1">
            <p className="text-base font-semibold">
              {normalizedQuery
                ? `No se encontraron resultados para "${searchQuery}"`
                : viewMode === 'finished'
                  ? 'No tienes eventos finalizados todavía'
                  : 'No tienes eventos activos en este momento'}
            </p>
            <p className="text-xs text-[#FFE7EA]/65">
              {normalizedQuery && hiddenMatchCount > 0
                ? `Hay ${hiddenMatchCount} coincidencia(s) en ${
                    viewMode === 'active' ? 'Finalizados' : 'Activos'
                  }.`
                : viewMode === 'active'
                  ? 'Crea un nuevo evento o revisa tus eventos finalizados.'
                  : 'Cuando marques un evento como Finalizado aparecerá aquí.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
            {normalizedQuery && hiddenMatchCount > 0 && (
              <button
                type="button"
                onClick={() => setViewMode(viewMode === 'active' ? 'finished' : 'active')}
                className="rounded-xl bg-[#D4193C] px-4 py-2 text-xs font-semibold text-[#FFE7EA] hover:bg-[#FF6B7A] hover:text-[#2B010B]"
              >
                Ver {hiddenMatchCount} en {viewMode === 'active' ? 'Finalizados' : 'Activos'}
              </button>
            )}
            {viewMode === 'active' && !normalizedQuery && (
              <button
                type="button"
                onClick={() => setComposer('event')}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#D4193C] px-4 py-2 text-xs font-semibold text-[#FFE7EA] hover:bg-[#FF6B7A] hover:text-[#2B010B]"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Crear primer evento</span>
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {displayedEvents.map((ev) => {
            const evGalleries = galleries.filter((g) => g.eventId === ev.id);
            const assignedPh = photographers.find(
              (p) =>
                p.id === ev.photographerId ||
                (ev.photographerEmail &&
                  p.email.toLowerCase() === ev.photographerEmail.toLowerCase())
            );
            const clientRecord = clients.find((c) => c.id === ev.clientId);
            const isDone = isFinalizedEvent(ev.statusCode);

            return (
              <article
                key={ev.id}
                className="rounded-2xl border border-[#8F001A]/55 bg-[#540012]/25 p-5 sm:p-6 space-y-5 transition-colors hover:border-[#FF6B7A]/45"
              >
                {/* Event Header */}
                <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 font-mono text-xs text-[#FF6B7A]">
                      <span>{EVENT_TYPE_LABELS[ev.eventType] || ev.eventType}</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">{ev.eventDate}</span>
                      <span aria-hidden="true">·</span>
                      <span>{ev.location}</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">Máx. {ev.maxSelections} selecciones</span>
                    </div>

                    <h3 className="text-xl font-bold tracking-tight text-[#FFE7EA]">
                      {ev.title}
                    </h3>

                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#FFE7EA]/70">
                      <span>
                        Cliente:{' '}
                        <strong className="font-medium text-[#FFE7EA]/90">
                          {clientRecord?.fullName
                            ? `${clientRecord.fullName} (${ev.clientEmail})`
                            : ev.clientEmail}
                        </strong>
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>
                        Fotógrafo:{' '}
                        <strong className="font-medium text-[#FFE7EA]/90">
                          {assignedPh?.fullName || ev.photographerEmail || 'Estudio owiin.raw'}
                        </strong>
                      </span>
                    </div>
                  </div>

                  {/* Event Controls */}
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {canAssignPhotographer && (
                      <select
                        aria-label={`Fotógrafo para ${ev.title}`}
                        value={ev.photographerId || ''}
                        onChange={(e) => {
                          const ph =
                            photographers.find((p) => p.id === e.target.value) || null;
                          void assignEventPhotographer(ev, ph).then(async () => {
                            onFeedback(
                              ph
                                ? `${ev.title} asignado a ${ph.fullName}.`
                                : `Fotógrafo removido de ${ev.title}.`
                            );
                            await onRefresh();
                          });
                        }}
                        className="rounded-lg border border-[#8F001A] bg-[#2B010B] px-3 py-2 text-xs text-[#FFE7EA]"
                      >
                        <option value="">Sin fotógrafo</option>
                        {photographers.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.fullName}
                            {!p.isActive ? ' (Susp.)' : ''}
                          </option>
                        ))}
                      </select>
                    )}

                    <select
                      aria-label={`Estado de ${ev.title}`}
                      value={ev.statusCode}
                      onChange={(e) => {
                        void handleStatusChange(ev, e.target.value as EventStatusCode);
                      }}
                      className="rounded-lg border border-[#8F001A] bg-[#2B010B] px-3 py-2 text-xs font-medium text-[#FFE7EA]"
                    >
                      {EVENT_STATUS_OPTIONS.map((st) => (
                        <option key={st.code} value={st.code}>
                          {st.labelEs}
                        </option>
                      ))}
                    </select>

                    <button
                      type="button"
                      onClick={() => {
                        setGalEventId(ev.id);
                        setComposer('gallery');
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#8F001A] bg-[#2B010B] px-3 py-2 text-xs font-semibold text-[#FFE7EA] hover:border-[#FF6B7A] whitespace-nowrap"
                    >
                      <FolderPlus className="h-3.5 w-3.5 text-[#FF6B7A]" />
                      <span>+ Galería</span>
                    </button>

                    {!isDone ? (
                      <button
                        type="button"
                        onClick={() => void handleStatusChange(ev, 'finished')}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#FF6B7A]/60 bg-[#2B010B] px-3 py-2 text-xs font-semibold text-[#FF6B7A] hover:bg-[#D4193C] hover:text-[#FFE7EA] hover:border-[#D4193C] whitespace-nowrap"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>Finalizado</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void handleStatusChange(ev, 'published')}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#D4193C] px-3 py-2 text-xs font-semibold text-[#FFE7EA] hover:bg-[#FF6B7A] hover:text-[#2B010B] whitespace-nowrap"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        <span>Reactivar</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Galleries Hairline List (Zero nested card clutter) */}
                <div className="border-t border-[#8F001A]/40 pt-4">
                  {evGalleries.length === 0 ? (
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#FFE7EA]/60">
                      <span>Sin galerías montadas en este evento.</span>
                      <button
                        type="button"
                        onClick={() => {
                          setGalEventId(ev.id);
                          setComposer('gallery');
                        }}
                        className="font-semibold text-[#FF6B7A] hover:underline"
                      >
                        Montar primera galería →
                      </button>
                    </div>
                  ) : (
                    <div className="divide-y divide-[#8F001A]/30">
                      {evGalleries.map((gal) => {
                        const draftPin = pinDrafts[gal.id] ?? gal.accessCode;
                        const pinDirty = draftPin.trim() !== gal.accessCode;

                        return (
                          <div
                            key={gal.id}
                            className="flex flex-col gap-3 py-3.5 first:pt-0 last:pb-0 xl:flex-row xl:items-center xl:justify-between"
                          >
                            {/* Gallery Info */}
                            <div className="min-w-0 space-y-1">
                              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                                <span className="text-sm font-semibold text-[#FFE7EA]">
                                  {gal.title}
                                </span>
                                <span className="font-mono text-xs text-[#FF6B7A] tabular-nums">
                                  · {gal.galleryType === 'final' ? 'Entrega Final' : 'Pre-selección'} ·{' '}
                                  {gal.photoCount} fotos
                                </span>
                              </div>
                              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-[11px] text-[#FFE7EA]/60">
                                <span>/g/{gal.slug}</span>
                                <span aria-hidden="true">·</span>
                                <span>{gal.isPublished ? 'Publicada' : 'Oculta'}</span>
                                <span aria-hidden="true">·</span>
                                <span>
                                  {gal.allowDownload ? 'Descargas activas' : 'Protegida · Solo ver'}
                                </span>
                              </div>
                            </div>

                            {/* Gallery Controls */}
                            <div className="flex flex-wrap items-center gap-2">
                              <div className="flex items-center gap-1 rounded-lg border border-[#8F001A]/70 bg-[#2B010B] p-1">
                                <span className="pl-1.5 font-mono text-[11px] text-[#FFE7EA]/55">
                                  PIN
                                </span>
                                <input
                                  type="text"
                                  aria-label={`PIN de ${gal.title}`}
                                  value={draftPin}
                                  onChange={(e) =>
                                    setPinDrafts((prev) => ({
                                      ...prev,
                                      [gal.id]: e.target.value,
                                    }))
                                  }
                                  className="w-20 bg-transparent px-1.5 py-0.5 font-mono text-xs text-[#FFE7EA] focus:outline-none"
                                />
                                <button
                                  type="button"
                                  disabled={draftPin.trim().length < 4 || !pinDirty}
                                  onClick={() =>
                                    void updateGalleryPin(gal, draftPin, actingRole).then(
                                      async () => {
                                        onFeedback(
                                          `PIN actualizado para ${gal.title}: ${draftPin.trim()}`
                                        );
                                        await onRefresh();
                                      }
                                    )
                                  }
                                  className="rounded-md bg-[#540012] px-2 py-1 text-[11px] font-semibold text-[#FFE7EA] hover:bg-[#D4193C] disabled:opacity-35 whitespace-nowrap"
                                >
                                  Guardar
                                </button>
                              </div>

                              <button
                                type="button"
                                onClick={() => onOpenGalleryUpload(gal.id)}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-[#8F001A] bg-[#2B010B] px-3 py-1.5 text-xs font-medium text-[#FFE7EA] hover:border-[#FF6B7A] whitespace-nowrap"
                              >
                                <ImageIcon className="h-3.5 w-3.5 text-[#FF6B7A]" />
                                <span>Subir fotos</span>
                              </button>

                              <button
                                type="button"
                                onClick={() =>
                                  void updateGalleryPermissions(
                                    gal,
                                    { allowDownload: !gal.allowDownload },
                                    actingRole
                                  ).then(onRefresh)
                                }
                                className="rounded-lg border border-[#8F001A] bg-[#2B010B] px-3 py-1.5 text-xs text-[#FFE7EA]/85 hover:border-[#FF6B7A] whitespace-nowrap"
                              >
                                {gal.allowDownload ? 'Descargas: Sí' : 'Solo ver'}
                              </button>

                              <button
                                type="button"
                                onClick={() =>
                                  void toggleGalleryPublish(
                                    gal,
                                    !gal.isPublished,
                                    actingRole
                                  ).then(onRefresh)
                                }
                                className="rounded-lg border border-[#8F001A] bg-[#2B010B] px-3 py-1.5 text-xs text-[#FFE7EA]/85 hover:border-[#FF6B7A] whitespace-nowrap"
                              >
                                {gal.isPublished ? 'Ocultar' : 'Publicar'}
                              </button>

                              <button
                                type="button"
                                onClick={() => void onCopySharePin(gal)}
                                className="inline-flex items-center gap-1 rounded-lg border border-[#FF6B7A]/60 bg-[#540012]/60 px-3 py-1.5 text-xs font-medium text-[#FFE7EA] hover:bg-[#D4193C] whitespace-nowrap"
                              >
                                <Copy className="h-3.5 w-3.5" />
                                <span>Copiar PIN</span>
                              </button>

                              <Link
                                href={`/g/${encodeURIComponent(gal.slug)}`}
                                className="inline-flex items-center gap-1 rounded-lg bg-[#D4193C] px-3 py-1.5 text-xs font-semibold text-[#FFE7EA] hover:bg-[#FF6B7A] hover:text-[#2B010B] whitespace-nowrap"
                              >
                                <span>Abrir</span>
                                <ExternalLink className="h-3 w-3" />
                              </Link>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
