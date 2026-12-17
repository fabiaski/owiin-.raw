'use client';

import React, { useRef, useState } from 'react';
import { motion, useMotionValue, useReducedMotion, useSpring } from 'motion/react';
import { Camera, Expand, Layers, Shuffle } from 'lucide-react';
import type { PortfolioPhoto } from '@/types/platform';

interface HeroCollageDeckProps {
  photos: PortfolioPhoto[];
  lang: 'es' | 'en';
  onOpenPhoto: (photoId: string) => void;
}

interface CardGeometry {
  colClass: string;
  rotate: number;
  offsetX: number;
  offsetY: number;
  fanRotate: number;
  fanX: number;
  fanY: number;
  aspect: string;
  zBase: number;
  bwOnIdle?: boolean;
}

const COLLAGE_SLOTS: CardGeometry[] = [
  {
    colClass: 'col-span-4 col-start-1 row-start-1',
    rotate: -6,
    offsetX: -6,
    offsetY: 16,
    fanRotate: -16,
    fanX: -28,
    fanY: 24,
    aspect: 'aspect-[3/4]',
    zBase: 12,
    bwOnIdle: true,
  },
  {
    colClass: 'col-span-5 col-start-5 row-start-1',
    rotate: 3,
    offsetX: -8,
    offsetY: -8,
    fanRotate: -4,
    fanX: -8,
    fanY: -12,
    aspect: 'aspect-[3/4]',
    zBase: 22,
  },
  {
    colClass: 'col-span-4 col-start-9 row-start-1',
    rotate: -3.5,
    offsetX: 6,
    offsetY: 28,
    fanRotate: 9,
    fanX: 16,
    fanY: 14,
    aspect: 'aspect-[3/4]',
    zBase: 16,
  },
  {
    colClass: 'col-span-5 col-start-2 row-start-2',
    rotate: 4.5,
    offsetX: -4,
    offsetY: -22,
    fanRotate: -10,
    fanX: -14,
    fanY: -30,
    aspect: 'aspect-[4/5]',
    zBase: 18,
  },
  {
    colClass: 'col-span-5 col-start-7 row-start-2',
    rotate: -4,
    offsetX: 10,
    offsetY: -10,
    fanRotate: 14,
    fanX: 22,
    fanY: -20,
    aspect: 'aspect-[4/5]',
    zBase: 20,
    bwOnIdle: true,
  },
];

export function HeroCollageDeck({ photos, lang, onOpenPhoto }: HeroCollageDeckProps) {
  const prefersReducedMotion = useReducedMotion();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const didDragRef = useRef(false);

  const [order, setOrder] = useState<number[]>([0, 1, 2, 3, 4]);
  const [hoveredSlot, setHoveredSlot] = useState<number | null>(null);
  const [deckMode, setDeckMode] = useState<'scatter' | 'fan'>('scatter');
  const [stampSpin, setStampSpin] = useState(0);

  const mouseX = useMotionValue(0);
  const mouseY = useMotionValue(0);
  const springX = useSpring(mouseX, { stiffness: 140, damping: 20 });
  const springY = useSpring(mouseY, { stiffness: 140, damping: 20 });

  const deckPhotos = photos.slice(0, 5);
  if (deckPhotos.length === 0) return null;

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (prefersReducedMotion || !containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width - 0.5;
    const ny = (e.clientY - rect.top) / rect.height - 0.5;
    mouseX.set(nx * 18);
    mouseY.set(ny * 14);
  };

  const handlePointerLeave = () => {
    mouseX.set(0);
    mouseY.set(0);
  };

  const handleShuffle = () => {
    setOrder((prev) => {
      const next = [...prev];
      for (let i = next.length - 1; i > 0; i -= 1) {
        const j = Math.floor(Math.random() * (i + 1));
        [next[i], next[j]] = [next[j], next[i]];
      }
      return next;
    });
    setStampSpin((s) => s + 180);
  };

  const handleToggleMode = () => {
    setDeckMode((prev) => (prev === 'scatter' ? 'fan' : 'scatter'));
    setStampSpin((s) => s + 360);
  };

  return (
    <div
      ref={containerRef}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      className="relative flex flex-col justify-between py-2"
    >
      {/* Top-right interactive controls + expressive crimson stamp */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 font-mono text-xs text-[#FFE7EA]/70">
          <span>
            {lang === 'es'
              ? 'Arrastra, pasa el cursor o haz clic en cualquier foto'
              : 'Drag, hover, or click any print'}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleShuffle}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#8F001A] bg-[#540012]/80 px-3.5 py-1.5 font-mono text-xs text-[#FFE7EA] whitespace-nowrap shrink-0 transition-all duration-150 hover:-translate-y-0.5 hover:border-[#FF6B7A] hover:text-[#FF6B7A] active:scale-95"
          >
            <Shuffle className="h-3.5 w-3.5" />
            <span>{lang === 'es' ? 'Barajar' : 'Shuffle'}</span>
          </button>

          <button
            type="button"
            onClick={handleToggleMode}
            aria-label={lang === 'es' ? 'Cambiar disposición del collage' : 'Switch collage layout'}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#8F001A] bg-[#540012]/80 px-3.5 py-1.5 font-mono text-xs text-[#FFE7EA] whitespace-nowrap shrink-0 transition-all duration-150 hover:-translate-y-0.5 hover:border-[#FF6B7A] hover:text-[#FF6B7A] active:scale-95"
          >
            <Layers className="h-3.5 w-3.5" />
            <span>
              {deckMode === 'scatter'
                ? lang === 'es'
                  ? 'Abanico'
                  : 'Fan deck'
                : lang === 'es'
                  ? 'Collage'
                  : 'Scatter'}
            </span>
          </button>

          <motion.button
            type="button"
            onClick={handleToggleMode}
            animate={prefersReducedMotion ? undefined : { rotate: stampSpin }}
            transition={{ type: 'spring', stiffness: 260, damping: 18 }}
            whileHover={prefersReducedMotion ? undefined : { scale: 1.1, rotate: stampSpin + 12 }}
            whileTap={prefersReducedMotion ? undefined : { scale: 0.92 }}
            title={lang === 'es' ? 'Sello owiin.raw · Cambiar vista' : 'owiin.raw stamp · Toggle layout'}
            aria-label={lang === 'es' ? 'Sello interactivo owiin.raw' : 'Interactive owiin.raw stamp'}
            className="inline-flex h-11 w-11 items-center justify-center rounded-full border-2 border-[#FFE7EA] bg-[#D4193C] text-[#FFE7EA] shadow-[0_10px_25px_rgba(212,25,60,0.45)] transition-colors hover:bg-[#FF6B7A] hover:text-[#2B010B] shrink-0"
          >
            <Camera className="h-5 w-5" />
          </motion.button>
        </div>
      </div>

      {/* Scattered 5-Print Interactive Stack */}
      <motion.div
        style={prefersReducedMotion ? undefined : { x: springX, y: springY }}
        className="relative grid grid-cols-12 grid-rows-2 gap-2 px-1 py-4 sm:px-3"
      >
        {COLLAGE_SLOTS.slice(0, deckPhotos.length).map((slot, slotIdx) => {
          const photoIndex = order[slotIdx] % deckPhotos.length;
          const photo = deckPhotos[photoIndex];
          const isHovered = hoveredSlot === slotIdx;
          const targetRotate = deckMode === 'fan' ? slot.fanRotate : slot.rotate;
          const targetX = deckMode === 'fan' ? slot.fanX : slot.offsetX;
          const targetY = deckMode === 'fan' ? slot.fanY : slot.offsetY;

          return (
            <motion.div
              key={`${slotIdx}-${photo.id}`}
              layout
              drag={!prefersReducedMotion}
              dragSnapToOrigin
              dragElastic={0.22}
              onDragStart={() => {
                didDragRef.current = true;
              }}
              onDragEnd={() => {
                setTimeout(() => {
                  didDragRef.current = false;
                }, 120);
              }}
              onHoverStart={() => setHoveredSlot(slotIdx)}
              onHoverEnd={() => setHoveredSlot((cur) => (cur === slotIdx ? null : cur))}
              onClick={() => {
                if (!didDragRef.current) onOpenPhoto(photo.id);
              }}
              initial={
                prefersReducedMotion
                  ? false
                  : { opacity: 0, scale: 0.9, rotate: targetRotate * 1.5, y: 24 }
              }
              animate={{
                opacity: 1,
                scale: isHovered ? 1.07 : 1,
                rotate: isHovered ? 0 : targetRotate,
                x: isHovered ? 0 : targetX,
                y: isHovered ? targetY - 12 : targetY,
              }}
              transition={{ type: 'spring', stiffness: 260, damping: 22 }}
              whileTap={prefersReducedMotion ? undefined : { scale: 1.03 }}
              style={{ zIndex: isHovered ? 40 : slot.zBase }}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onOpenPhoto(photo.id);
                }
              }}
              aria-label={`${lang === 'es' ? 'Abrir fotografía' : 'Open photograph'}: ${
                lang === 'es' ? photo.titleEs : photo.titleEn
              }`}
              className={`${slot.colClass} group relative cursor-grab active:cursor-grabbing select-none rounded-sm bg-[#FFE7EA] p-1.5 sm:p-2 shadow-[0_22px_45px_rgba(0,0,0,0.65)] transition-shadow duration-200 hover:shadow-[0_28px_60px_rgba(212,25,60,0.4)] focus-visible:outline-2 focus-visible:outline-[#FF6B7A]`}
            >
              <div className={`relative w-full overflow-hidden bg-[#540012] ${slot.aspect}`}>
                <img
                  src={photo.imageUrl}
                  alt={lang === 'es' ? photo.titleEs : photo.titleEn}
                  referrerPolicy="no-referrer"
                  draggable={false}
                  className={`h-full w-full object-cover transition-all duration-300 ${
                    slot.bwOnIdle && !isHovered
                      ? 'grayscale contrast-110 group-hover:grayscale-0'
                      : ''
                  }`}
                />
                <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#2B010B]/85 via-transparent to-transparent opacity-0 transition-opacity duration-200 group-hover:opacity-100" />
                <div className="pointer-events-none absolute top-2 right-2 inline-flex h-7 w-7 items-center justify-center rounded-full bg-[#2B010B]/80 text-[#FFE7EA] opacity-0 transition-opacity duration-200 group-hover:opacity-100">
                  <Expand className="h-3.5 w-3.5" />
                </div>
                <div className="pointer-events-none absolute bottom-2 left-2 right-2 opacity-0 transition-opacity duration-200 group-hover:opacity-100">
                  <p className="truncate text-xs font-semibold text-[#FFE7EA]">
                    {lang === 'es' ? photo.titleEs : photo.titleEn}
                  </p>
                  <p className="truncate font-mono text-[10px] text-[#FF6B7A] tabular-nums">
                    {photo.location}
                  </p>
                </div>
              </div>
            </motion.div>
          );
        })}
      </motion.div>
    </div>
  );
}
