'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { motion } from 'motion/react';
import {
  ArrowDown,
  ArrowRight,
  Camera,
  Sliders,
  Layers,
  Sparkles,
  Instagram,
  MessageCircle,
  Lock,
  Expand,
  Heart,
  LayoutGrid,
  Film,
} from 'lucide-react';
import { SiteHeader } from '@/components/layout/SiteHeader';
import { HeroCollageDeck } from '@/components/portfolio/HeroCollageDeck';
import { RawComparisonSlider } from '@/components/portfolio/RawComparisonSlider';
import { LightboxModal } from '@/components/portfolio/LightboxModal';
import { useLanguage } from '@/components/providers/LanguageProvider';
import {
  DEFAULT_PORTFOLIO_PHOTOS,
  STUDIO_PORTRAIT_IMAGE,
} from '@/lib/portfolio-data';
import { listPublicPortfolioItems } from '@/services/platform.service';
import type { EventType, PortfolioPhoto } from '@/types/platform';

type CategoryFilter = 'all' | EventType;
type ViewLayout = 'bento' | 'contact';

export function PortfolioExperience() {
  const { lang, setLang } = useLanguage();
  const [photos, setPhotos] = useState<PortfolioPhoto[]>(DEFAULT_PORTFOLIO_PHOTOS);
  const [category, setCategory] = useState<CategoryFilter>('all');
  const [viewLayout, setViewLayout] = useState<ViewLayout>('bento');
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [favoriteIds, setFavoriteIds] = useState<string[]>([]);
  const [activeToolIndex, setActiveToolIndex] = useState(0);
  const [inquiryType, setInquiryType] = useState<EventType>('bodas');
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

  useEffect(() => {
    void listPublicPortfolioItems().then((items) => {
      if (items.length > 0) setPhotos(items);
    });
  }, []);

  const categoryPhotos =
    category === 'all' ? photos : photos.filter((photo) => photo.category === category);

  const visiblePhotos = favoritesOnly
    ? categoryPhotos.filter((photo) => favoriteIds.includes(photo.id))
    : categoryPhotos;

  const toggleFavorite = (photoId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setFavoriteIds((prev) =>
      prev.includes(photoId) ? prev.filter((id) => id !== photoId) : [...prev, photoId]
    );
  };

  const openPhotoInLightbox = (photoId: string) => {
    const idxInVisible = visiblePhotos.findIndex((p) => p.id === photoId);
    if (idxInVisible >= 0) {
      setLightboxIndex(idxInVisible);
      return;
    }
    setCategory('all');
    setFavoritesOnly(false);
    const idxAll = photos.findIndex((p) => p.id === photoId);
    setLightboxIndex(idxAll >= 0 ? idxAll : 0);
  };

  const jumpToCategory = (nextCat: EventType) => {
    setCategory(nextCat);
    setFavoritesOnly(false);
    setInquiryType(nextCat);
    const section = document.getElementById('portafolio');
    if (section) section.scrollIntoView({ behavior: 'smooth' });
  };

  const copy = {
    es: {
      heroKicker: '(Fotografía · 2026)',
      headlineLine1: 'Imágenes',
      headlineLine2: 'que',
      headlineAccent: 'se quedan.',
      heroSubtitle:
        'Bodas, retratos y eventos. Luz, gesto y momento: fotografío lo que no se repite.',
      ctaPortfolio: 'Ver portafolio',
      ctaPrivate: 'Galerías privadas',
      services: [
        {
          key: 'bodas' as const,
          num: '01.',
          name: 'Bodas',
          desc: 'Cobertura documental íntima, luz natural y narrativa honesta del día completo.',
        },
        {
          key: 'retratos' as const,
          num: '02.',
          name: 'Retratos',
          desc: 'Sesiones editoriales en estudio o locación enfocadas en el gesto y la presencia.',
        },
        {
          key: 'eventos' as const,
          num: '03.',
          name: 'Eventos',
          desc: 'Conciertos, exhibiciones y encuentros culturales con atmósfera nocturna.',
        },
      ],
      marqueeItems: [
        'Bodas',
        'Retratos',
        'Eventos',
        'Luz y gesto',
        'Revelado RAW',
        'owiin.raw',
        'Galerías privadas',
      ],
      portfolioHeading: 'Portafolio en movimiento',
      portfolioSub:
        'Filtra por serie, guarda tus favoritas con el corazón, alterna entre mosaico editorial o tira de contacto y abre cualquier imagen en pantalla completa.',
      categories: [
        { key: 'all' as const, label: 'Todas' },
        { key: 'bodas' as const, label: 'Bodas' },
        { key: 'retratos' as const, label: 'Retratos' },
        { key: 'eventos' as const, label: 'Eventos' },
      ],
      aboutHeading: 'Sobre mí y laboratorio',
      aboutQuote:
        '«Soy fotógrafo y diseñador gráfico. Me interesa la luz, el gesto y el instante que cuenta toda la historia.»',
      aboutBody:
        'Cada imagen atraviesa un proceso artesanal completo: desde la lectura de la luz en cámara hasta la curva cromática en Lightroom y el acabado gráfico en Photoshop. Arrastra el comparador para ver el salto del archivo RAW al revelado final.',
      toolsHeading: 'Explora mis herramientas',
      tools: [
        {
          name: 'Fotografía',
          stage: 'Captura en vivo · 35mm y 85mm',
          desc: 'Dirección cercana sin poses rígidas: busco la mirada genuina, la textura del ambiente y el instante irrepetible.',
          detail: 'Luz disponible, flash rebotado discreto y composición editorial dinámica.',
          icon: Camera,
        },
        {
          name: 'Edición fotográfica',
          stage: 'Curaduría y ritmo visual',
          desc: 'Selección narrativa de principio a fin para que toda la serie respire con coherencia emocional.',
          detail: 'Secuenciación por energía, blanco y negro contrastado y ritmo de entrega.',
          icon: Sparkles,
        },
        {
          name: 'Lightroom',
          stage: 'Revelado RAW y color carmesí',
          desc: 'Calibración de tonos de piel, altas luces suaves y profundidad tonal fiel al momento vivido.',
          detail: 'Perfiles propios owiin.raw, balance por lote y consistencia entre cámaras.',
          icon: Sliders,
        },
        {
          name: 'Photoshop',
          stage: 'Retoque fino y diseño gráfico',
          desc: 'Limpieza sutil sin perder textura real de piel, acabados editoriales y piezas gráficas para redes o impresión.',
          detail: 'Separación de frecuencias natural, tipografía y preparación de entrega final.',
          icon: Layers,
        },
      ],
      contactHeading: 'Hablemos de tu sesión',
      contactLead:
        'Elige el tipo de cobertura que buscas y abre WhatsApp con el mensaje listo para cotizar fecha y crear tu galería.',
      whatsappLabel: 'Enviar WhatsApp ahora',
      instagramLabel: 'Instagram @owiin.raw',
      privatePortalTitle: 'Plataforma de clientes owiin.raw',
      privatePortalDesc:
        '¿Ya realizaste una sesión? Entra a tu galería privada para seleccionar favoritas, dejar comentarios y descargar tu entrega final en ZIP.',
      privatePortalBtn: 'Ir a mis galerías',
    },
    en: {
      heroKicker: '(Photography · 2026)',
      headlineLine1: 'Images',
      headlineLine2: 'that',
      headlineAccent: 'stay.',
      heroSubtitle:
        'Weddings, portraits, and events. Light, gesture, and the moment: capturing what never repeats.',
      ctaPortfolio: 'Explore portfolio',
      ctaPrivate: 'Private galleries',
      services: [
        {
          key: 'bodas' as const,
          num: '01.',
          name: 'Weddings',
          desc: 'Intimate documentary coverage, natural light, and honest storytelling throughout the day.',
        },
        {
          key: 'retratos' as const,
          num: '02.',
          name: 'Portraits',
          desc: 'Editorial sessions in studio or on location centered around gesture and presence.',
        },
        {
          key: 'eventos' as const,
          num: '03.',
          name: 'Events',
          desc: 'Concerts, exhibitions, and live cultural gatherings captured in their true atmosphere.',
        },
      ],
      marqueeItems: [
        'Weddings',
        'Portraits',
        'Events',
        'Light & Gesture',
        'RAW Grading',
        'owiin.raw',
        'Client Portals',
      ],
      portfolioHeading: 'Interactive Portfolio',
      portfolioSub:
        'Filter by series, heart your favorite frames, switch between dynamic bento and contact sheet layouts, and open any shot fullscreen.',
      categories: [
        { key: 'all' as const, label: 'All' },
        { key: 'bodas' as const, label: 'Weddings' },
        { key: 'retratos' as const, label: 'Portraits' },
        { key: 'eventos' as const, label: 'Events' },
      ],
      aboutHeading: 'About Me & Darkroom',
      aboutQuote:
        '"I am a photographer and graphic designer. I care about light, gesture, and the instant that tells the whole story."',
      aboutBody:
        'Every photograph goes through a complete studio workflow: from reading light in-camera to custom color curves in Lightroom and graphic polish in Photoshop. Drag the slider to compare flat RAW capture against the final owiin.raw grade.',
      toolsHeading: 'Inspect my craft & tools',
      tools: [
        {
          name: 'Photography',
          stage: 'Live capture · 35mm & 85mm',
          desc: 'Close, unforced direction focused on real expressions, movement, and decisive framing.',
          detail: 'Natural light, subtle bounced flash, and energetic editorial framing.',
          icon: Camera,
        },
        {
          name: 'Photo Editing',
          stage: 'Curation & visual pacing',
          desc: 'Narrative sequencing from opening frame to finale so the entire series flows with emotion.',
          detail: 'Energy pacing, high-contrast monochrome selects, and cohesive storytelling.',
          icon: Sparkles,
        },
        {
          name: 'Lightroom',
          stage: 'RAW color & deep wine tones',
          desc: 'Balanced skin tones, gentle highlights, and rich atmospheric depth tailored to every venue.',
          detail: 'Custom owiin.raw tonal profiles and multi-camera color matching.',
          icon: Sliders,
        },
        {
          name: 'Photoshop',
          stage: 'Fine retouch & graphic craft',
          desc: 'Organic detail polish without plastic skin, print prep, and editorial typography layouts.',
          detail: 'Natural texture cleanup, print sizing, and graphic deliverables.',
          icon: Layers,
        },
      ],
      contactHeading: "Let's plan your shoot",
      contactLead:
        'Pick your session type below and jump straight into WhatsApp with your message and favorite frames pre-filled.',
      whatsappLabel: 'Message on WhatsApp',
      instagramLabel: 'Instagram @owiin.raw',
      privatePortalTitle: 'owiin.raw Client Platform',
      privatePortalDesc:
        'Already had a session? Open your private gallery to pick favorites, leave comments, and download your final ZIP delivery.',
      privatePortalBtn: 'Open client galleries',
    },
  }[lang];

  const activeTool = copy.tools[activeToolIndex] || copy.tools[0];
  const ActiveToolIcon = activeTool.icon;

  const favoriteTitles = photos
    .filter((p) => favoriteIds.includes(p.id))
    .map((p) => (lang === 'es' ? p.titleEs : p.titleEn));

  const sessionLabels: Record<EventType, { es: string; en: string }> = {
    bodas: { es: 'Boda', en: 'Wedding' },
    retratos: { es: 'Sesión de Retratos', en: 'Portrait Session' },
    eventos: { es: 'Cobertura de Evento', en: 'Event Coverage' },
  };

  const whatsappMessage =
    lang === 'es'
      ? `Hola owiin.raw! Me interesa cotizar una ${sessionLabels[inquiryType].es}.${
          favoriteTitles.length > 0
            ? ` Mis fotos favoritas de tu portafolio son: ${favoriteTitles.join(', ')}.`
            : ''
        }`
      : `Hi owiin.raw! I'd love to inquire about a ${sessionLabels[inquiryType].en}.${
          favoriteTitles.length > 0
            ? ` My favorite shots from your portfolio: ${favoriteTitles.join(', ')}.`
            : ''
        }`;

  const whatsappHref = `https://wa.me/573000000000?text=${encodeURIComponent(whatsappMessage)}`;

  return (
    <div className="min-h-screen bg-[#2B010B] text-[#FFE7EA]">
      <SiteHeader />

      <main>
        {/* HERO SECTION — High-impact radial wine studio + interactive 5-print collage */}
        <section
          id="inicio"
          className="relative overflow-hidden bg-[radial-gradient(circle_at_76%_42%,rgba(143,0,26,0.62)_0%,rgba(84,0,18,0.34)_38%,rgba(43,1,11,1)_78%)]"
        >
          <div className="mx-auto max-w-[1440px] px-6 pt-6 pb-16 md:px-10 md:pt-8 md:pb-20">
            {/* Compact Hero Control Bar (Language toggle + quick status count) */}
            <div className="mb-8 flex flex-wrap items-center justify-between gap-4 border-b border-[#8F001A]/40 pb-4">
              <div className="flex flex-wrap items-center gap-3 font-mono text-xs text-[#FF6B7A]">
                <span>{copy.heroKicker}</span>
                <span aria-hidden="true" className="text-[#FFE7EA]/30">
                  ·
                </span>
                <span className="text-[#FFE7EA]/75 tabular-nums">
                  {photos.length} {lang === 'es' ? 'obras en archivo' : 'curated works'}
                </span>
              </div>

              <div
                className="inline-flex items-center rounded-full border border-[#8F001A] bg-[#540012]/80 p-1"
                role="group"
                aria-label={lang === 'es' ? 'Idioma' : 'Language'}
              >
                <button
                  type="button"
                  onClick={() => setLang('es')}
                  className={`rounded-full px-3.5 py-1 font-mono text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    lang === 'es'
                      ? 'bg-[#D4193C] text-[#FFE7EA]'
                      : 'text-[#FFE7EA]/70 hover:text-[#FFE7EA]'
                  }`}
                >
                  ES
                </button>
                <button
                  type="button"
                  onClick={() => setLang('en')}
                  className={`rounded-full px-3.5 py-1 font-mono text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    lang === 'en'
                      ? 'bg-[#D4193C] text-[#FFE7EA]'
                      : 'text-[#FFE7EA]/70 hover:text-[#FFE7EA]'
                  }`}
                >
                  EN
                </button>
              </div>
            </div>

            {/* Main Hero Split */}
            <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12">
              {/* Left Typographic Impact Column */}
              <motion.div
                initial={{ opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
                className="flex flex-col justify-center gap-7 lg:col-span-5"
              >
                <h1 className="text-balance text-5xl font-bold tracking-tight leading-[0.98] sm:text-6xl lg:text-7xl">
                  <span className="block text-[#FFE7EA]">{copy.headlineLine1}</span>
                  <span className="block text-[#FFE7EA]">{copy.headlineLine2}</span>
                  <span className="block text-[#FF6B7A]">{copy.headlineAccent}</span>
                </h1>

                <p className="max-w-md font-mono text-sm leading-relaxed text-[#FFE7EA]/85">
                  {copy.heroSubtitle}
                </p>

                <div className="flex flex-wrap items-center gap-4 pt-1">
                  <motion.a
                    href="#portafolio"
                    whileHover={{ scale: 1.04, y: -2 }}
                    whileTap={{ scale: 0.96 }}
                    className="inline-flex items-center gap-2.5 rounded-full bg-[#D4193C] px-7 py-3.5 text-sm font-semibold text-[#FFE7EA] shadow-[0_14px_30px_rgba(212,25,60,0.4)] whitespace-nowrap shrink-0 transition-colors hover:bg-[#FF6B7A] hover:text-[#2B010B]"
                  >
                    <span>{copy.ctaPortfolio}</span>
                    <ArrowDown className="h-4 w-4" />
                  </motion.a>

                  <Link
                    href="/galerias"
                    className="inline-flex items-center gap-2 rounded-full border border-[#8F001A] bg-[#540012]/60 px-5 py-3.5 text-sm font-medium text-[#FFE7EA] whitespace-nowrap shrink-0 transition-all hover:-translate-y-0.5 hover:border-[#FF6B7A] hover:text-[#FF6B7A]"
                  >
                    <Lock className="h-4 w-4" />
                    <span>{copy.ctaPrivate}</span>
                  </Link>
                </div>
              </motion.div>

              {/* Right Interactive 5-Print Scattered Collage */}
              <div className="lg:col-span-7">
                <HeroCollageDeck
                  photos={[
                    ...photos.filter((p) => p.featured),
                    ...photos.filter((p) => !p.featured),
                  ].slice(0, 5)}
                  lang={lang}
                  onOpenPhoto={openPhotoInLightbox}
                />
              </div>
            </div>

            {/* Full-Width Interactive Service Strip below Hero Split */}
            <div className="mt-12 grid grid-cols-1 gap-4 border-t border-[#8F001A]/50 pt-8 md:grid-cols-3">
              {copy.services.map((srv) => (
                <motion.button
                  key={srv.key}
                  type="button"
                  onClick={() => jumpToCategory(srv.key)}
                  whileHover={{ y: -4 }}
                  whileTap={{ scale: 0.98 }}
                  className="group flex flex-col justify-between gap-2 rounded-2xl border border-[#8F001A]/70 bg-[#540012]/45 p-5 text-left transition-colors hover:border-[#FF6B7A] hover:bg-[#540012]/80"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-baseline gap-2.5">
                      <span className="font-mono text-xs text-[#FF6B7A] tabular-nums">{srv.num}</span>
                      <span className="text-lg font-bold text-[#FFE7EA]">{srv.name}</span>
                    </div>
                    <ArrowRight className="h-4 w-4 text-[#FF6B7A] transition-transform duration-150 group-hover:translate-x-1" />
                  </div>
                  <p className="text-sm leading-relaxed text-[#FFE7EA]/75">{srv.desc}</p>
                </motion.button>
              ))}
            </div>
          </div>
        </section>

        {/* KINETIC MARQUEE DIVIDER */}
        <div
          className="marquee-pause overflow-hidden border-y border-[#8F001A]/70 bg-[#D4193C] py-3 text-[#FFE7EA]"
          aria-hidden="true"
        >
          <div className="animate-owiin-marquee items-center gap-8 font-mono text-xs font-bold tracking-wider uppercase">
            {[...copy.marqueeItems, ...copy.marqueeItems, ...copy.marqueeItems].map((word, i) => (
              <span key={`${word}-${i}`} className="inline-flex items-center gap-8 whitespace-nowrap">
                <span>{word}</span>
                <span className="text-[#2B010B]">✦</span>
              </span>
            ))}
          </div>
        </div>

        {/* INTERACTIVE PORTFOLIO GALLERY SECTION */}
        <section id="portafolio" className="bg-[#540012]/30 py-16 md:py-24">
          <div className="mx-auto max-w-[1440px] px-6 md:px-10">
            <div className="mb-10 flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
              <div className="max-w-2xl space-y-3">
                <h2 className="text-balance text-3xl font-bold tracking-tight text-[#FFE7EA] sm:text-4xl">
                  {copy.portfolioHeading}
                </h2>
                <p className="text-sm leading-relaxed text-[#FFE7EA]/80">{copy.portfolioSub}</p>
              </div>

              {/* Interactive Controls: Category Animated Tabs + Favorites + View Mode */}
              <div className="flex flex-wrap items-center gap-3">
                <div
                  className="inline-flex flex-wrap items-center gap-1 rounded-full border border-[#8F001A] bg-[#2B010B] p-1"
                  role="tablist"
                  aria-label={lang === 'es' ? 'Categorías de portafolio' : 'Portfolio categories'}
                >
                  {copy.categories.map((cat) => {
                    const active = category === cat.key && !favoritesOnly;
                    return (
                      <button
                        key={cat.key}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => {
                          setCategory(cat.key);
                          setFavoritesOnly(false);
                        }}
                        className={`relative rounded-full px-4 py-2 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                          active ? 'text-[#FFE7EA]' : 'text-[#FFE7EA]/70 hover:text-[#FFE7EA]'
                        }`}
                      >
                        {active && (
                          <motion.span
                            layoutId="categoryActivePill"
                            transition={{ type: 'spring', stiffness: 360, damping: 28 }}
                            className="absolute inset-0 rounded-full bg-[#D4193C]"
                          />
                        )}
                        <span className="relative z-10">{cat.label}</span>
                      </button>
                    );
                  })}
                </div>

                {/* Favorites Filter Toggle */}
                <button
                  type="button"
                  onClick={() => setFavoritesOnly((prev) => !prev)}
                  className={`inline-flex items-center gap-2 rounded-full border px-4 py-2 font-mono text-xs font-semibold whitespace-nowrap shrink-0 transition-all ${
                    favoritesOnly
                      ? 'border-[#FF6B7A] bg-[#FF6B7A] text-[#2B010B]'
                      : 'border-[#8F001A] bg-[#2B010B] text-[#FFE7EA] hover:border-[#FF6B7A]'
                  }`}
                >
                  <Heart className={`h-3.5 w-3.5 ${favoriteIds.length > 0 ? 'fill-current' : ''}`} />
                  <span className="tabular-nums">
                    {lang === 'es' ? 'Favoritas' : 'Favorites'} ({favoriteIds.length})
                  </span>
                </button>

                {/* View Mode Toggle */}
                <div className="inline-flex items-center rounded-full border border-[#8F001A] bg-[#2B010B] p-1">
                  <button
                    type="button"
                    onClick={() => setViewLayout('bento')}
                    aria-label={lang === 'es' ? 'Vista mosaico' : 'Bento view'}
                    className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 font-mono text-xs whitespace-nowrap shrink-0 transition-colors ${
                      viewLayout === 'bento'
                        ? 'bg-[#8F001A] text-[#FFE7EA]'
                        : 'text-[#FFE7EA]/65 hover:text-[#FFE7EA]'
                    }`}
                  >
                    <LayoutGrid className="h-3.5 w-3.5" />
                    <span>{lang === 'es' ? 'Mosaico' : 'Grid'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewLayout('contact')}
                    aria-label={lang === 'es' ? 'Tira de contacto' : 'Contact sheet'}
                    className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 font-mono text-xs whitespace-nowrap shrink-0 transition-colors ${
                      viewLayout === 'contact'
                        ? 'bg-[#8F001A] text-[#FFE7EA]'
                        : 'text-[#FFE7EA]/65 hover:text-[#FFE7EA]'
                    }`}
                  >
                    <Film className="h-3.5 w-3.5" />
                    <span>{lang === 'es' ? 'Contacto' : 'Sheet'}</span>
                  </button>
                </div>
              </div>
            </div>

            {visiblePhotos.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-4 rounded-2xl border border-[#8F001A] bg-[#2B010B]/80 p-12 text-center">
                <Heart className="h-8 w-8 text-[#FF6B7A]" />
                <p className="text-base font-medium text-[#FFE7EA]">
                  {lang === 'es'
                    ? 'Aún no marcas fotografías favoritas en esta categoría.'
                    : 'No favorite photographs selected in this category yet.'}
                </p>
                <button
                  type="button"
                  onClick={() => setFavoritesOnly(false)}
                  className="rounded-full bg-[#D4193C] px-5 py-2 text-xs font-semibold text-[#FFE7EA] hover:bg-[#FF6B7A] hover:text-[#2B010B]"
                >
                  {lang === 'es' ? 'Ver todas las fotografías' : 'Show all photographs'}
                </button>
              </div>
            ) : (
              <div
                className={
                  viewLayout === 'bento'
                    ? 'grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3'
                    : 'grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5'
                }
              >
                {visiblePhotos.map((photo, idx) => {
                  const isWide = viewLayout === 'bento' && idx === 0 && visiblePhotos.length >= 4;
                  const isFav = favoriteIds.includes(photo.id);
                  return (
                    <motion.article
                      key={photo.id}
                      layout
                      initial={{ opacity: 0, y: 18 }}
                      whileInView={{ opacity: 1, y: 0 }}
                      viewport={{ once: true, amount: 0.15 }}
                      whileHover={{ y: -6 }}
                      transition={{ type: 'spring', stiffness: 260, damping: 22 }}
                      className={`group relative overflow-hidden rounded-2xl border border-[#8F001A]/75 bg-[#2B010B] transition-colors hover:border-[#FF6B7A] ${
                        isWide ? 'md:col-span-2' : ''
                      }`}
                    >
                      <div
                        role="button"
                        tabIndex={0}
                        onClick={() => setLightboxIndex(idx)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setLightboxIndex(idx);
                          }
                        }}
                        className="block w-full cursor-pointer text-left focus-visible:outline-2 focus-visible:outline-[#FF6B7A]"
                      >
                        <div
                          className={`relative overflow-hidden bg-[#540012] ${
                            viewLayout === 'contact'
                              ? 'aspect-[4/5]'
                              : isWide
                                ? 'aspect-[16/9]'
                                : 'aspect-[4/3]'
                          }`}
                        >
                          <img
                            src={photo.imageUrl}
                            alt={lang === 'es' ? photo.titleEs : photo.titleEn}
                            referrerPolicy="no-referrer"
                            className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-105"
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-[#2B010B]/95 via-[#2B010B]/20 to-transparent opacity-80 transition-opacity duration-200 group-hover:opacity-100" />

                          {/* Top Floating Controls: Frame Index + Heart + Expand */}
                          <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2">
                            <span className="rounded bg-[#2B010B]/80 px-2 py-0.5 font-mono text-[11px] text-[#FF6B7A] tabular-nums">
                              #{String(idx + 1).padStart(2, '0')}
                            </span>

                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={(e) => toggleFavorite(photo.id, e)}
                                aria-label={
                                  isFav
                                    ? lang === 'es'
                                      ? 'Quitar de favoritas'
                                      : 'Remove from favorites'
                                    : lang === 'es'
                                      ? 'Marcar como favorita'
                                      : 'Mark as favorite'
                                }
                                className={`inline-flex h-9 w-9 items-center justify-center rounded-full border transition-transform hover:scale-110 ${
                                  isFav
                                    ? 'border-[#FF6B7A] bg-[#D4193C] text-[#FFE7EA]'
                                    : 'border-[#8F001A] bg-[#2B010B]/80 text-[#FFE7EA] hover:border-[#FF6B7A]'
                                }`}
                              >
                                <Heart className={`h-4 w-4 ${isFav ? 'fill-current' : ''}`} />
                              </button>

                              <span className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-[#8F001A] bg-[#2B010B]/80 text-[#FFE7EA] opacity-0 transition-opacity duration-150 group-hover:opacity-100">
                                <Expand className="h-4 w-4" />
                              </span>
                            </div>
                          </div>

                          <div className="absolute bottom-4 left-4 right-4 space-y-1">
                            <h3
                              className={`font-semibold text-[#FFE7EA] ${
                                viewLayout === 'contact' ? 'text-sm truncate' : 'text-lg'
                              }`}
                            >
                              {lang === 'es' ? photo.titleEs : photo.titleEn}
                            </h3>
                            <div className="flex flex-wrap items-center gap-2 font-mono text-xs text-[#FF6B7A] tabular-nums">
                              <span>{photo.location}</span>
                              {viewLayout === 'bento' && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span>{photo.year}</span>
                                  <span aria-hidden="true">·</span>
                                  <span className="text-[#FFE7EA]/75">{photo.cameraSpec}</span>
                                </>
                              )}
                            </div>
                          </div>
                        </div>
                      </div>
                    </motion.article>
                  );
                })}
              </div>
            )}
          </div>
        </section>

        {/* ABOUT + INTERACTIVE RAW COMPARISON + TOOL WORKFLOW */}
        <section id="sobre-mi" className="mx-auto max-w-[1440px] px-6 py-16 md:px-10 md:py-24">
          <div className="grid grid-cols-1 items-start gap-12 lg:grid-cols-12">
            {/* Interactive Before/After RAW Slider */}
            <div className="lg:col-span-5">
              <RawComparisonSlider
                imageUrl={STUDIO_PORTRAIT_IMAGE}
                alt="owiin.raw"
                lang={lang}
              />
            </div>

            {/* Bio + Interactive 4-Tool Selector */}
            <div className="flex flex-col justify-between gap-8 lg:col-span-7">
              <div className="space-y-4">
                <p className="font-mono text-xs text-[#FF6B7A]">{copy.aboutHeading}</p>
                <blockquote className="text-balance text-2xl font-bold leading-snug text-[#FFE7EA] sm:text-3xl">
                  {copy.aboutQuote}
                </blockquote>
                <p className="max-w-2xl text-base leading-relaxed text-[#FFE7EA]/80">
                  {copy.aboutBody}
                </p>
              </div>

              <div className="space-y-5 border-t border-[#8F001A]/50 pt-6">
                <p className="font-mono text-xs text-[#FF6B7A]">{copy.toolsHeading}</p>

                {/* Interactive Tool Selector Tabs */}
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {copy.tools.map((tool, idx) => {
                    const Icon = tool.icon;
                    const active = idx === activeToolIndex;
                    return (
                      <button
                        key={tool.name}
                        type="button"
                        onClick={() => setActiveToolIndex(idx)}
                        className={`flex flex-col items-start gap-2 rounded-xl border p-4 text-left transition-all duration-150 ${
                          active
                            ? 'border-[#FF6B7A] bg-[#D4193C] text-[#FFE7EA] shadow-[0_10px_24px_rgba(212,25,60,0.35)] -translate-y-0.5'
                            : 'border-[#8F001A]/70 bg-[#540012]/40 text-[#FFE7EA]/85 hover:border-[#FF6B7A]/70 hover:bg-[#540012]/80'
                        }`}
                      >
                        <Icon className="h-4 w-4 shrink-0" />
                        <span className="text-sm font-semibold leading-tight">{tool.name}</span>
                      </button>
                    );
                  })}
                </div>

                {/* Active Tool Spotlight Card */}
                <motion.div
                  key={activeTool.name}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.2 }}
                  className="rounded-2xl border border-[#8F001A] bg-[#540012]/55 p-6"
                >
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 text-[#FF6B7A]">
                      <ActiveToolIcon className="h-4 w-4" />
                      <h3 className="text-base font-bold text-[#FFE7EA]">{activeTool.name}</h3>
                    </div>
                    <span className="font-mono text-xs text-[#FF6B7A]">{activeTool.stage}</span>
                  </div>
                  <p className="text-sm leading-relaxed text-[#FFE7EA]/85">{activeTool.desc}</p>
                  <p className="mt-3 font-mono text-xs text-[#FFE7EA]/65">{activeTool.detail}</p>
                </motion.div>
              </div>
            </div>
          </div>
        </section>

        {/* INTERACTIVE CONTACT + PRIVATE CLIENT PORTAL */}
        <section
          id="contacto"
          className="border-t border-[#8F001A]/50 bg-[#540012]/35 py-16 md:py-24"
        >
          <div className="mx-auto grid max-w-[1440px] grid-cols-1 gap-10 px-6 md:px-10 lg:grid-cols-12">
            {/* Left: Interactive WhatsApp Inquiry Builder */}
            <div className="space-y-6 lg:col-span-7">
              <p className="font-mono text-xs text-[#FF6B7A]">{copy.contactHeading}</p>
              <h2 className="text-balance text-3xl font-bold tracking-tight text-[#FFE7EA] sm:text-4xl">
                {copy.contactLead}
              </h2>

              {/* Interactive Session Selector */}
              <div className="flex flex-wrap items-center gap-2">
                {(['bodas', 'retratos', 'eventos'] as const).map((typeKey) => {
                  const selected = inquiryType === typeKey;
                  return (
                    <button
                      key={typeKey}
                      type="button"
                      onClick={() => setInquiryType(typeKey)}
                      className={`rounded-full border px-4 py-2 font-mono text-xs font-semibold whitespace-nowrap shrink-0 transition-all ${
                        selected
                          ? 'border-[#FF6B7A] bg-[#FF6B7A] text-[#2B010B]'
                          : 'border-[#8F001A] bg-[#2B010B] text-[#FFE7EA]/80 hover:border-[#FF6B7A]'
                      }`}
                    >
                      {lang === 'es' ? sessionLabels[typeKey].es : sessionLabels[typeKey].en}
                    </button>
                  );
                })}
              </div>

              {/* Message Preview */}
              <div className="rounded-xl border border-[#8F001A]/70 bg-[#2B010B]/85 p-4 font-mono text-xs leading-relaxed text-[#FFE7EA]/80">
                {whatsappMessage}
              </div>

              <div className="flex flex-wrap items-center gap-4">
                <motion.a
                  href={whatsappHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  whileHover={{ scale: 1.03, y: -2 }}
                  whileTap={{ scale: 0.97 }}
                  className="inline-flex items-center gap-2.5 rounded-full bg-[#D4193C] px-6 py-3.5 text-sm font-semibold text-[#FFE7EA] whitespace-nowrap shrink-0 transition-colors hover:bg-[#FF6B7A] hover:text-[#2B010B]"
                >
                  <MessageCircle className="h-4 w-4" />
                  <span>{copy.whatsappLabel}</span>
                </motion.a>

                <a
                  href="https://instagram.com/owiin.raw"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2.5 rounded-full border border-[#8F001A] bg-[#2B010B] px-6 py-3.5 text-sm font-medium text-[#FFE7EA] whitespace-nowrap shrink-0 transition-all hover:-translate-y-0.5 hover:border-[#FF6B7A] hover:text-[#FF6B7A]"
                >
                  <Instagram className="h-4 w-4" />
                  <span>{copy.instagramLabel}</span>
                </a>
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-2 font-mono text-xs text-[#FFE7EA]/70">
                <span>fabiaski13@gmail.com</span>
                <span aria-hidden="true">·</span>
                <span>@owiin.raw</span>
                <span aria-hidden="true">·</span>
                <span>
                  {lang === 'es'
                    ? 'Colombia · Disponible para bodas y sesiones destino'
                    : 'Colombia · Available for destination commissions'}
                </span>
              </div>
            </div>

            {/* Right: Firebase Client Portal Card */}
            <motion.div
              whileHover={{ y: -4 }}
              transition={{ type: 'spring', stiffness: 240, damping: 22 }}
              className="flex flex-col justify-between gap-6 rounded-2xl border border-[#8F001A] bg-[#2B010B]/95 p-8 lg:col-span-5"
            >
              <div className="space-y-3">
                <div className="flex items-center gap-2 font-mono text-xs text-[#FF6B7A]">
                  <Lock className="h-3.5 w-3.5" />
                  <span>{lang === 'es' ? 'Área privada de clientes' : 'Private Client Portal'}</span>
                </div>
                <h3 className="text-2xl font-bold text-[#FFE7EA]">{copy.privatePortalTitle}</h3>
                <p className="text-sm leading-relaxed text-[#FFE7EA]/75">{copy.privatePortalDesc}</p>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <Link
                  href="/galerias"
                  className="inline-flex items-center gap-2 rounded-full bg-[#D4193C] px-5 py-2.5 text-sm font-semibold text-[#FFE7EA] whitespace-nowrap shrink-0 transition-colors hover:bg-[#FF6B7A] hover:text-[#2B010B]"
                >
                  <span>{copy.privatePortalBtn}</span>
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <Link
                  href="/estudio"
                  className="inline-flex items-center gap-2 rounded-full border border-[#8F001A] px-5 py-2.5 text-sm font-medium text-[#FFE7EA]/80 whitespace-nowrap shrink-0 transition-colors hover:border-[#FF6B7A] hover:text-[#FFE7EA]"
                >
                  <span>{lang === 'es' ? 'Acceso Estudio' : 'Studio Access'}</span>
                </Link>
              </div>
            </motion.div>
          </div>
        </section>
      </main>

      {/* Quiet Editorial Footer */}
      <footer className="border-t border-[#8F001A]/50 bg-[#2B010B] py-8">
        <div className="mx-auto flex max-w-[1440px] flex-col items-start justify-between gap-4 px-6 text-xs text-[#FFE7EA]/60 sm:flex-row sm:items-center md:px-10">
          <p className="font-mono">© {new Date().getFullYear()} owiin.raw</p>
          <div className="flex flex-wrap items-center gap-4">
            <Link href="/galerias" className="hover:text-[#FF6B7A]">
              {lang === 'es' ? 'Galerías privadas' : 'Private galleries'}
            </Link>
            <span aria-hidden="true">·</span>
            <Link href="/estudio" className="hover:text-[#FF6B7A]">
              {lang === 'es' ? 'Acceso Estudio' : 'Studio Access'}
            </Link>
          </div>
        </div>
      </footer>

      <LightboxModal
        photos={visiblePhotos}
        activeIndex={lightboxIndex}
        onClose={() => setLightboxIndex(null)}
        onNavigate={(nextIndex) => setLightboxIndex(nextIndex)}
      />
    </div>
  );
}
