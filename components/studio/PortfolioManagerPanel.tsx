'use client';

import React, { useEffect, useState, useCallback, useRef } from 'react';
import Link from 'next/link';
import {
  Star,
  Upload,
  Trash2,
  ArrowUp,
  ArrowDown,
  Pencil,
  Check,
  X,
  ExternalLink,
  RefreshCw,
  ImagePlus,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  listStudioPortfolioState,
  seedDefaultPortfolioItems,
  createPortfolioItem,
  updatePortfolioItem,
  deletePortfolioItem,
} from '@/services/platform.service';
import { processAndUploadPhoto } from '@/lib/storage/image-processor';
import type { EventType, PortfolioPhoto } from '@/types/platform';

const CATEGORY_LABELS: Record<EventType, string> = {
  bodas: 'Bodas',
  retratos: 'Retratos',
  eventos: 'Eventos',
};

function cleanTitleFromFilename(name: string): string {
  const withoutExt = name.replace(/\.[^.]+$/, '');
  const spaced = withoutExt.replace(/[_-]+/g, ' ').trim();
  return spaced ? spaced.charAt(0).toUpperCase() + spaced.slice(1) : 'Fotografía Editorial';
}

function inferAspectRatio(width: number, height: number): '16:9' | '4:3' | '3:4' {
  if (!width || !height) return '4:3';
  const ratio = width / height;
  if (ratio >= 1.45) return '16:9';
  if (ratio < 0.92) return '3:4';
  return '4:3';
}

function nextPortfolioId(suffix: string | number): string {
  return `port_${Date.now().toString(36)}_${suffix}`;
}

export function PortfolioManagerPanel({
  user,
  onFeedback,
}: {
  user: User;
  onFeedback?: (msg: string) => void;
}) {
  const [items, setItems] = useState<PortfolioPhoto[]>([]);
  const [isSeeded, setIsSeeded] = useState(false);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<'all' | 'hero' | EventType>('all');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  // Add new classified photos form
  const [newCategory, setNewCategory] = useState<EventType>('bodas');
  const [newTitle, setNewTitle] = useState('');
  const [newLocation, setNewLocation] = useState('Bogotá, Colombia');
  const [newYear, setNewYear] = useState('2026');
  const [newCamera, setNewCamera] = useState('35mm · f/1.4 · owiin.raw');
  const [newFeatured, setNewFeatured] = useState(false);
  const [uploadingNew, setUploadingNew] = useState(false);

  // Replace image or inline edit state
  const [replacingId, setReplacingId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<{
    titleEs: string;
    location: string;
    year: string;
    cameraSpec: string;
    category: EventType;
    aspectRatio: '16:9' | '4:3' | '3:4';
  } | null>(null);

  const replaceInputRef = useRef<HTMLInputElement | null>(null);
  const replaceTargetRef = useRef<PortfolioPhoto | null>(null);

  const notify = useCallback(
    (msg: string) => {
      setStatusMsg(msg);
      if (onFeedback) onFeedback(msg);
    },
    [onFeedback]
  );

  const loadPortfolio = useCallback(async () => {
    const state = await listStudioPortfolioState();
    setItems(state.items);
    setIsSeeded(state.isSeeded);
    setLoading(false);
  }, []);

  useEffect(() => {
    let active = true;
    listStudioPortfolioState()
      .then((state) => {
        if (!active) return;
        setItems(state.items);
        setIsSeeded(state.isSeeded);
        setLoading(false);
      })
      .catch(() => {
        if (!active) return;
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const ensureSeededAndResolve = useCallback(
    async (targetItem?: PortfolioPhoto): Promise<{ currentItems: PortfolioPhoto[]; resolved?: PortfolioPhoto }> => {
      if (isSeeded) {
        return { currentItems: items, resolved: targetItem };
      }
      const seededList = await seedDefaultPortfolioItems(user.uid);
      setItems(seededList);
      setIsSeeded(true);
      if (!targetItem) return { currentItems: seededList };
      const idx = items.findIndex((i) => i.id === targetItem.id);
      const matched =
        seededList[idx] ||
        seededList.find((i) => i.titleEs === targetItem.titleEs) ||
        seededList[0];
      return { currentItems: seededList, resolved: matched };
    },
    [isSeeded, items, user.uid]
  );

  const handleUploadNewPhotos = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setUploadingNew(true);
    notify(`Subiendo y clasificando ${fileList.length} fotografía(s) en ${CATEGORY_LABELS[newCategory]}...`);

    try {
      const { currentItems } = await ensureSeededAndResolve();
      const idToken = await user.getIdToken();
      let nextOrder = currentItems.reduce((max, it) => Math.max(max, it.sortOrder), 0) + 1;

      const files = Array.from(fileList);
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        const portId = nextPortfolioId(i);
        const uploaded = await processAndUploadPhoto({
          file,
          eventId: 'portfolio',
          galleryId: 'public',
          photoId: portId,
          idToken,
          // Public portfolio images stay clean without repeating proof watermark
          watermarkText: undefined,
        });

        const titleToUse =
          files.length === 1 && newTitle.trim()
            ? newTitle.trim()
            : cleanTitleFromFilename(uploaded.originalFilename);

        await createPortfolioItem({
          id: portId,
          titleEs: titleToUse,
          titleEn: titleToUse,
          category: newCategory,
          location: newLocation.trim() || 'Colombia',
          year: newYear.trim() || '2026',
          cameraSpec: newCamera.trim() || `${uploaded.width}×${uploaded.height}`,
          imageUrl: uploaded.urlWeb,
          aspectRatio: inferAspectRatio(uploaded.width, uploaded.height),
          featured: newFeatured,
          sortOrder: nextOrder++,
          adminUid: user.uid,
          photographerEmail: user.email?.toLowerCase() || '',
          webBase64: uploaded.webBase64,
          thumbBase64: uploaded.thumbBase64,
        });
      }

      setNewTitle('');
      await loadPortfolio();
      notify(
        `${files.length} fotografía(s) agregada(s) al portafolio en categoría ${CATEGORY_LABELS[newCategory]}.`
      );
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Error subiendo fotos al portafolio.');
    } finally {
      setUploadingNew(false);
    }
  };

  const triggerReplaceImage = (item: PortfolioPhoto) => {
    replaceTargetRef.current = item;
    if (replaceInputRef.current) {
      replaceInputRef.current.value = '';
      replaceInputRef.current.click();
    }
  };

  const handleReplaceFileChosen = async (fileList: FileList | null) => {
    const file = fileList?.[0];
    const target = replaceTargetRef.current;
    if (!file || !target) return;

    setReplacingId(target.id);
    notify(`Reemplazando imagen de "${target.titleEs}"...`);

    try {
      const { resolved } = await ensureSeededAndResolve(target);
      if (!resolved) throw new Error('No se encontró la tarjeta a reemplazar.');

      const idToken = await user.getIdToken();
      const blobId = nextPortfolioId('rep');
      const uploaded = await processAndUploadPhoto({
        file,
        eventId: 'portfolio',
        galleryId: 'public',
        photoId: blobId,
        idToken,
        watermarkText: undefined,
      });

      await updatePortfolioItem(
        resolved,
        {
          imageUrl: uploaded.urlWeb,
          aspectRatio: inferAspectRatio(uploaded.width, uploaded.height),
        },
        {
          blobId,
          adminUid: user.uid,
          photographerEmail: user.email?.toLowerCase() || '',
          webBase64: uploaded.webBase64,
          thumbBase64: uploaded.thumbBase64,
        }
      );

      await loadPortfolio();
      notify(`Imagen de "${resolved.titleEs}" actualizada en portada/portafolio.`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'No se pudo reemplazar la imagen.');
    } finally {
      setReplacingId(null);
      replaceTargetRef.current = null;
    }
  };

  const handleToggleHero = async (item: PortfolioPhoto) => {
    const { resolved } = await ensureSeededAndResolve(item);
    if (!resolved) return;
    await updatePortfolioItem(resolved, { featured: !resolved.featured });
    await loadPortfolio();
    notify(
      !resolved.featured
        ? `"${resolved.titleEs}" ahora está destacada en la Portada Hero.`
        : `"${resolved.titleEs}" movida solo al Portafolio de abajo.`
    );
  };

  const handleChangeCategory = async (item: PortfolioPhoto, category: EventType) => {
    const { resolved } = await ensureSeededAndResolve(item);
    if (!resolved) return;
    await updatePortfolioItem(resolved, { category });
    await loadPortfolio();
    notify(`"${resolved.titleEs}" clasificada en ${CATEGORY_LABELS[category]}.`);
  };

  const handleMoveOrder = async (item: PortfolioPhoto, direction: 'up' | 'down') => {
    const { currentItems, resolved } = await ensureSeededAndResolve(item);
    if (!resolved) return;
    const sorted = [...currentItems].sort((a, b) => a.sortOrder - b.sortOrder);
    const idx = sorted.findIndex((i) => i.id === resolved.id);
    const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
    if (idx < 0 || swapIdx < 0 || swapIdx >= sorted.length) return;

    const neighbor = sorted[swapIdx];
    await Promise.all([
      updatePortfolioItem(resolved, { sortOrder: neighbor.sortOrder }),
      updatePortfolioItem(neighbor, { sortOrder: resolved.sortOrder }),
    ]);
    await loadPortfolio();
  };

  const startEditing = (item: PortfolioPhoto) => {
    setEditingId(item.id);
    setEditDraft({
      titleEs: item.titleEs,
      location: item.location,
      year: item.year,
      cameraSpec: item.cameraSpec,
      category: item.category,
      aspectRatio: item.aspectRatio,
    });
  };

  const saveEditDraft = async (item: PortfolioPhoto) => {
    if (!editDraft) return;
    const { resolved } = await ensureSeededAndResolve(item);
    if (!resolved) return;
    await updatePortfolioItem(resolved, {
      titleEs: editDraft.titleEs,
      titleEn: editDraft.titleEs,
      location: editDraft.location,
      year: editDraft.year,
      cameraSpec: editDraft.cameraSpec,
      category: editDraft.category,
      aspectRatio: editDraft.aspectRatio,
    });
    setEditingId(null);
    setEditDraft(null);
    await loadPortfolio();
    notify(`Datos de "${editDraft.titleEs}" guardados.`);
  };

  const handleDelete = async (item: PortfolioPhoto) => {
    const { resolved } = await ensureSeededAndResolve(item);
    if (!resolved) return;
    await deletePortfolioItem(resolved);
    await loadPortfolio();
    notify(`"${resolved.titleEs}" eliminada del portafolio.`);
  };

  const heroPreview = [
    ...items.filter((p) => p.featured),
    ...items.filter((p) => !p.featured),
  ].slice(0, 5);

  const filteredItems = items.filter((it) => {
    if (filter === 'hero') return it.featured;
    if (filter === 'bodas' || filter === 'retratos' || filter === 'eventos') {
      return it.category === filter;
    }
    return true;
  });

  return (
    <div className="space-y-8">
      <input
        ref={replaceInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
        className="hidden"
        onChange={(e) => void handleReplaceFileChosen(e.target.files)}
      />

      {statusMsg && (
        <div className="rounded-xl border border-[#FF6B7A]/60 bg-[#540012]/80 px-4 py-3 text-sm text-[#FFE7EA]">
          {statusMsg}
        </div>
      )}

      {/* Top 5 Hero Cards Manager */}
      <section className="rounded-2xl border border-[#8F001A] bg-[#540012]/40 p-6 space-y-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-lg font-bold text-[#FFE7EA]">
              Fotos principales de Portada (Hero Collage · 5 tarjetas)
            </h2>
            <p className="text-xs text-[#FFE7EA]/70">
              Cambia cualquiera de las 5 fotos iniciales de la portada o marca otras abajo con la estrella ★ Hero.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {!isSeeded && (
              <button
                type="button"
                onClick={() => void ensureSeededAndResolve().then(() => notify('Fotos iniciales listas para editar.'))}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#FF6B7A]/70 bg-[#2B010B] px-3 py-2 text-xs font-semibold text-[#FFE7EA] hover:bg-[#D4193C]"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>Activar edición de portada</span>
              </button>
            )}
            <Link
              href="/#portafolio"
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#8F001A] bg-[#2B010B] px-3 py-2 text-xs font-semibold text-[#FFE7EA] hover:border-[#FF6B7A]"
            >
              <span>Ver página pública</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {heroPreview.map((slot, idx) => (
            <div
              key={slot.id}
              className="overflow-hidden rounded-xl border border-[#8F001A] bg-[#2B010B] flex flex-col justify-between"
            >
              <div>
                <div className="relative aspect-[3/4] bg-[#540012]/40">
                  <img
                    src={slot.imageUrl}
                    alt={slot.titleEs}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                  <span className="absolute top-2 left-2 rounded bg-[#2B010B]/85 px-2 py-0.5 font-mono text-[11px] font-bold text-[#FF6B7A] tabular-nums">
                    Hero #{idx + 1}
                  </span>
                </div>
                <div className="p-3 space-y-1">
                  <p className="truncate text-xs font-semibold text-[#FFE7EA]">{slot.titleEs}</p>
                  <p className="font-mono text-[11px] text-[#FF6B7A]">
                    {CATEGORY_LABELS[slot.category]} · {slot.location}
                  </p>
                </div>
              </div>

              <div className="border-t border-[#8F001A]/40 p-2.5">
                <button
                  type="button"
                  disabled={replacingId === slot.id}
                  onClick={() => triggerReplaceImage(slot)}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#D4193C] px-3 py-2 text-xs font-semibold text-[#FFE7EA] hover:bg-[#FF6B7A] hover:text-[#2B010B] disabled:opacity-60"
                >
                  <Upload className="h-3.5 w-3.5" />
                  <span>{replacingId === slot.id ? 'Subiendo...' : 'Cambiar foto'}</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Add & Classify New Photos for the Bottom Portfolio Grid */}
      <section className="rounded-2xl border border-[#8F001A] bg-[#540012]/40 p-6 space-y-5">
        <div>
          <h2 className="text-lg font-bold text-[#FFE7EA]">
            Agregar y clasificar fotos para llenar el Portafolio de abajo
          </h2>
          <p className="text-xs text-[#FFE7EA]/70">
            Elige la categoría ({CATEGORY_LABELS.bodas}, {CATEGORY_LABELS.retratos} o {CATEGORY_LABELS.eventos}) y sube una o varias fotografías para seguir ampliando la página principal.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-1.5">
            <label className="block font-mono text-xs text-[#FFE7EA]/75">
              Clasificación obligatoria
            </label>
            <div className="grid grid-cols-3 gap-1.5 rounded-lg border border-[#8F001A] bg-[#2B010B] p-1">
              {(['bodas', 'retratos', 'eventos'] as const).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setNewCategory(cat)}
                  className={`rounded-md py-2 text-xs font-semibold transition-colors ${
                    newCategory === cat
                      ? 'bg-[#D4193C] text-[#FFE7EA]'
                      : 'text-[#FFE7EA]/70 hover:text-[#FFE7EA]'
                  }`}
                >
                  {CATEGORY_LABELS[cat]}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="block font-mono text-xs text-[#FFE7EA]/75">
              Título (opcional si subes varias)
            </label>
            <input
              type="text"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="Ej. Ceremonia al atardecer"
              className="w-full rounded-lg border border-[#8F001A] bg-[#2B010B] px-3.5 py-2.5 text-sm text-[#FFE7EA] focus:border-[#FF6B7A] focus:outline-none"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block font-mono text-xs text-[#FFE7EA]/75">Locación / Ciudad</label>
            <input
              type="text"
              value={newLocation}
              onChange={(e) => setNewLocation(e.target.value)}
              placeholder="Bogotá, Colombia"
              className="w-full rounded-lg border border-[#8F001A] bg-[#2B010B] px-3.5 py-2.5 text-sm text-[#FFE7EA] focus:border-[#FF6B7A] focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div className="col-span-1 space-y-1.5">
              <label className="block font-mono text-xs text-[#FFE7EA]/75">Año</label>
              <input
                type="text"
                value={newYear}
                onChange={(e) => setNewYear(e.target.value)}
                className="w-full rounded-lg border border-[#8F001A] bg-[#2B010B] px-2.5 py-2.5 text-sm text-[#FFE7EA]"
              />
            </div>
            <div className="col-span-2 space-y-1.5">
              <label className="block font-mono text-xs text-[#FFE7EA]/75">Cámara / Lente</label>
              <input
                type="text"
                value={newCamera}
                onChange={(e) => setNewCamera(e.target.value)}
                placeholder="35mm · f/1.4"
                className="w-full rounded-lg border border-[#8F001A] bg-[#2B010B] px-3 py-2.5 text-sm text-[#FFE7EA]"
              />
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <label className="inline-flex items-center gap-2 text-xs text-[#FFE7EA]/85 cursor-pointer">
            <input
              type="checkbox"
              checked={newFeatured}
              onChange={(e) => setNewFeatured(e.target.checked)}
              className="accent-[#D4193C]"
            />
            <span>Destacar también en las 5 tarjetas principales de Portada Hero</span>
          </label>

          <label className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg bg-[#D4193C] px-5 py-3 text-sm font-semibold text-[#FFE7EA] hover:bg-[#FF6B7A] hover:text-[#2B010B]">
            <ImagePlus className="h-4 w-4" />
            <span>
              {uploadingNew
                ? 'Subiendo al portafolio...'
                : `Subir foto(s) a ${CATEGORY_LABELS[newCategory]}`}
            </span>
            <input
              type="file"
              multiple
              disabled={uploadingNew}
              accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
              onChange={(e) => {
                void handleUploadNewPhotos(e.target.files);
                e.currentTarget.value = '';
              }}
              className="hidden"
            />
          </label>
        </div>
      </section>

      {/* Complete Categorized Portfolio Inventory */}
      <section className="rounded-2xl border border-[#8F001A] bg-[#540012]/35 p-6 space-y-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-lg font-bold text-[#FFE7EA]">
              Todas las fotografías publicadas ({items.length})
            </h2>
            <p className="text-xs text-[#FFE7EA]/70">
              Clasifica cada fotografía, reordena su aparición o cambia su imagen en cualquier momento.
            </p>
          </div>

          <div className="inline-flex flex-wrap items-center gap-1 rounded-lg border border-[#8F001A] bg-[#2B010B] p-1">
            {(
              [
                { id: 'all', label: `Todas (${items.length})` },
                { id: 'hero', label: `Hero (${items.filter((i) => i.featured).length})` },
                { id: 'bodas', label: `Bodas (${items.filter((i) => i.category === 'bodas').length})` },
                { id: 'retratos', label: `Retratos (${items.filter((i) => i.category === 'retratos').length})` },
                { id: 'eventos', label: `Eventos (${items.filter((i) => i.category === 'eventos').length})` },
              ] as const
            ).map((tabItem) => (
              <button
                key={tabItem.id}
                type="button"
                onClick={() => setFilter(tabItem.id)}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                  filter === tabItem.id
                    ? 'bg-[#D4193C] text-[#FFE7EA]'
                    : 'text-[#FFE7EA]/70 hover:text-[#FFE7EA]'
                }`}
              >
                {tabItem.label}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <p className="font-mono text-sm text-[#FFE7EA]/70">Cargando catálogo público...</p>
        ) : filteredItems.length === 0 ? (
          <p className="rounded-xl border border-[#8F001A]/50 bg-[#2B010B]/60 p-6 text-center text-sm text-[#FFE7EA]/70">
            No hay fotografías en esta clasificación todavía.
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {filteredItems.map((item) => {
              const isEditing = editingId === item.id && editDraft !== null;
              return (
                <div
                  key={item.id}
                  className={`overflow-hidden rounded-xl border bg-[#2B010B] flex flex-col justify-between ${
                    item.featured ? 'border-[#FF6B7A]/70' : 'border-[#8F001A]/70'
                  }`}
                >
                  <div>
                    <div className="relative aspect-[4/3] bg-[#540012]/40">
                      <img
                        src={item.imageUrl}
                        alt={item.titleEs}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover"
                      />
                      <div className="absolute top-2 left-2 right-2 flex items-center justify-between gap-2">
                        <span className="rounded bg-[#2B010B]/85 px-2 py-0.5 font-mono text-[11px] text-[#FF6B7A] tabular-nums">
                          #{item.sortOrder} · {CATEGORY_LABELS[item.category]}
                        </span>
                        <button
                          type="button"
                          onClick={() => void handleToggleHero(item)}
                          title="Alternar en Portada Hero"
                          className={`inline-flex items-center gap-1 rounded px-2 py-0.5 font-mono text-[11px] font-semibold ${
                            item.featured
                              ? 'bg-[#D4193C] text-[#FFE7EA]'
                              : 'bg-[#2B010B]/85 text-[#FFE7EA]/70 hover:text-[#FF6B7A]'
                          }`}
                        >
                          <Star className={`h-3 w-3 ${item.featured ? 'fill-current' : ''}`} />
                          <span>Hero</span>
                        </button>
                      </div>
                    </div>

                    <div className="p-4 space-y-3">
                      {isEditing ? (
                        <div className="space-y-2">
                          <input
                            type="text"
                            value={editDraft.titleEs}
                            onChange={(e) =>
                              setEditDraft({ ...editDraft, titleEs: e.target.value })
                            }
                            className="w-full rounded border border-[#8F001A] bg-[#540012]/40 px-2.5 py-1.5 text-xs text-[#FFE7EA]"
                          />
                          <div className="grid grid-cols-2 gap-2">
                            <input
                              type="text"
                              value={editDraft.location}
                              onChange={(e) =>
                                setEditDraft({ ...editDraft, location: e.target.value })
                              }
                              className="w-full rounded border border-[#8F001A] bg-[#540012]/40 px-2.5 py-1.5 text-xs text-[#FFE7EA]"
                            />
                            <input
                              type="text"
                              value={editDraft.year}
                              onChange={(e) => setEditDraft({ ...editDraft, year: e.target.value })}
                              className="w-full rounded border border-[#8F001A] bg-[#540012]/40 px-2.5 py-1.5 text-xs text-[#FFE7EA]"
                            />
                          </div>
                          <input
                            type="text"
                            value={editDraft.cameraSpec}
                            onChange={(e) =>
                              setEditDraft({ ...editDraft, cameraSpec: e.target.value })
                            }
                            className="w-full rounded border border-[#8F001A] bg-[#540012]/40 px-2.5 py-1.5 text-xs text-[#FFE7EA]"
                          />
                          <div className="flex items-center gap-2 pt-1">
                            <button
                              type="button"
                              onClick={() => void saveEditDraft(item)}
                              className="inline-flex items-center gap-1 rounded bg-[#D4193C] px-3 py-1 text-xs font-semibold text-[#FFE7EA]"
                            >
                              <Check className="h-3 w-3" />
                              <span>Guardar</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingId(null);
                                setEditDraft(null);
                              }}
                              className="inline-flex items-center gap-1 rounded border border-[#8F001A] px-3 py-1 text-xs text-[#FFE7EA]/80"
                            >
                              <X className="h-3 w-3" />
                              <span>Cancelar</span>
                            </button>
                          </div>
                        </div>
                      ) : (
                        <>
                          <div>
                            <p className="truncate text-sm font-semibold text-[#FFE7EA]">
                              {item.titleEs}
                            </p>
                            <p className="truncate font-mono text-[11px] text-[#FFE7EA]/65">
                              {item.location} · {item.year} · {item.cameraSpec}
                            </p>
                          </div>

                          <div className="flex items-center justify-between gap-2">
                            <select
                              value={item.category}
                              onChange={(e) =>
                                void handleChangeCategory(item, e.target.value as EventType)
                              }
                              aria-label="Cambiar categoría"
                              className="rounded-lg border border-[#8F001A] bg-[#540012]/50 px-2.5 py-1 text-xs font-medium text-[#FFE7EA]"
                            >
                              <option value="bodas">Bodas</option>
                              <option value="retratos">Retratos</option>
                              <option value="eventos">Eventos</option>
                            </select>

                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => void handleMoveOrder(item, 'up')}
                                title="Mover arriba"
                                className="rounded border border-[#8F001A] p-1 text-[#FFE7EA]/80 hover:border-[#FF6B7A]"
                              >
                                <ArrowUp className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleMoveOrder(item, 'down')}
                                title="Mover abajo"
                                className="rounded border border-[#8F001A] p-1 text-[#FFE7EA]/80 hover:border-[#FF6B7A]"
                              >
                                <ArrowDown className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 border-t border-[#8F001A]/40 px-4 py-2.5">
                    <button
                      type="button"
                      disabled={replacingId === item.id}
                      onClick={() => triggerReplaceImage(item)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#D4193C] px-3 py-1.5 text-xs font-semibold text-[#FFE7EA] hover:bg-[#FF6B7A] hover:text-[#2B010B] disabled:opacity-60"
                    >
                      <Upload className="h-3.5 w-3.5" />
                      <span>{replacingId === item.id ? 'Subiendo...' : 'Cambiar foto'}</span>
                    </button>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => startEditing(item)}
                        title="Editar texto y categoría"
                        className="rounded-lg border border-[#8F001A] p-1.5 text-[#FFE7EA]/80 hover:border-[#FF6B7A]"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDelete(item)}
                        title="Eliminar del portafolio"
                        className="rounded-lg border border-[#8F001A] p-1.5 text-[#FF6B7A] hover:bg-[#D4193C] hover:text-[#FFE7EA]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
