'use client';

import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, ChevronLeft, ChevronRight, ZoomIn, ZoomOut } from 'lucide-react';
import type { PortfolioPhoto } from '@/types/platform';
import { useLanguage } from '@/components/providers/LanguageProvider';

interface LightboxModalProps {
  photos: PortfolioPhoto[];
  activeIndex: number | null;
  onClose: () => void;
  onNavigate: (nextIndex: number) => void;
}

export function LightboxModal({
  photos,
  activeIndex,
  onClose,
  onNavigate,
}: LightboxModalProps) {
  const { lang } = useLanguage();
  const [zoomed, setZoomed] = useState(false);
  const isOpen = activeIndex !== null && photos[activeIndex] !== undefined;
  const activePhoto = activeIndex !== null ? photos[activeIndex] : null;

  const handleClose = () => {
    setZoomed(false);
    onClose();
  };

  const handleNavigate = (nextIndex: number) => {
    setZoomed(false);
    onNavigate(nextIndex);
  };

  useEffect(() => {
    if (!isOpen || activeIndex === null) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setZoomed(false);
        onClose();
      }
      if (e.key === 'ArrowRight') {
        setZoomed(false);
        onNavigate((activeIndex + 1) % photos.length);
      }
      if (e.key === 'ArrowLeft') {
        setZoomed(false);
        onNavigate((activeIndex - 1 + photos.length) % photos.length);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, activeIndex, photos.length, onClose, onNavigate]);

  return (
    <AnimatePresence>
      {isOpen && activePhoto && activeIndex !== null && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-0 z-50 flex flex-col justify-between bg-[#2B010B]/95 backdrop-blur-md p-4 md:p-6"
          role="dialog"
          aria-modal="true"
          aria-label={lang === 'es' ? activePhoto.titleEs : activePhoto.titleEn}
        >
          {/* Top bar */}
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 font-mono text-xs text-[#FF6B7A] tabular-nums">
              <span>
                {String(activeIndex + 1).padStart(2, '0')} / {String(photos.length).padStart(2, '0')}
              </span>
              <span aria-hidden="true">·</span>
              <span className="text-[#FFE7EA]/80">{activePhoto.location}</span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setZoomed((z) => !z)}
                aria-label={lang === 'es' ? 'Alternar zoom' : 'Toggle zoom'}
                className="inline-flex h-11 items-center gap-2 rounded-lg border border-[#8F001A] bg-[#540012] px-3.5 font-mono text-xs text-[#FFE7EA] transition-colors hover:border-[#FF6B7A] hover:bg-[#D4193C]"
              >
                {zoomed ? <ZoomOut className="h-4 w-4" /> : <ZoomIn className="h-4 w-4" />}
                <span className="hidden sm:inline">{zoomed ? '100%' : 'Zoom'}</span>
              </button>

              <button
                type="button"
                onClick={handleClose}
                aria-label={lang === 'es' ? 'Cerrar visor' : 'Close viewer'}
                className="inline-flex h-11 w-11 items-center justify-center rounded-lg border border-[#8F001A] bg-[#540012] text-[#FFE7EA] transition-colors hover:bg-[#D4193C]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
          </div>

          {/* Center Photo */}
          <div className="relative my-3 flex flex-1 items-center justify-center overflow-hidden">
            <button
              type="button"
              onClick={() => handleNavigate((activeIndex - 1 + photos.length) % photos.length)}
              aria-label={lang === 'es' ? 'Fotografía anterior' : 'Previous photograph'}
              className="absolute left-2 z-20 inline-flex h-11 w-11 items-center justify-center rounded-full border border-[#8F001A] bg-[#2B010B]/85 text-[#FFE7EA] transition-transform hover:scale-105 hover:bg-[#D4193C] md:left-4"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>

            <motion.img
              key={activePhoto.id}
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: zoomed ? 1.35 : 1 }}
              transition={{ type: 'spring', stiffness: 260, damping: 24 }}
              onClick={() => setZoomed((z) => !z)}
              src={activePhoto.imageUrl}
              alt={lang === 'es' ? activePhoto.titleEs : activePhoto.titleEn}
              referrerPolicy="no-referrer"
              className={`max-h-[64vh] max-w-full rounded-sm border-4 border-[#FFE7EA] bg-[#540012] object-contain shadow-2xl ${
                zoomed ? 'cursor-zoom-out' : 'cursor-zoom-in'
              }`}
            />

            <button
              type="button"
              onClick={() => handleNavigate((activeIndex + 1) % photos.length)}
              aria-label={lang === 'es' ? 'Siguiente fotografía' : 'Next photograph'}
              className="absolute right-2 z-20 inline-flex h-11 w-11 items-center justify-center rounded-full border border-[#8F001A] bg-[#2B010B]/85 text-[#FFE7EA] transition-transform hover:scale-105 hover:bg-[#D4193C] md:right-4"
            >
              <ChevronRight className="h-5 w-5" />
            </button>
          </div>

          {/* Bottom Caption + Thumbnail Filmstrip */}
          <div className="mx-auto flex w-full max-w-5xl flex-col gap-3 border-t border-[#8F001A]/60 pt-3">
            <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
              <h3 className="text-base font-semibold text-[#FFE7EA] sm:text-lg">
                {lang === 'es' ? activePhoto.titleEs : activePhoto.titleEn}
              </h3>
              <p className="font-mono text-xs text-[#FFE7EA]/70 tabular-nums">
                {activePhoto.cameraSpec}
              </p>
            </div>

            {photos.length > 1 && (
              <div className="flex items-center gap-2 overflow-x-auto pb-1">
                {photos.map((thumb, idx) => (
                  <button
                    key={thumb.id}
                    type="button"
                    onClick={() => handleNavigate(idx)}
                    aria-label={lang === 'es' ? thumb.titleEs : thumb.titleEn}
                    className={`relative h-12 w-16 shrink-0 overflow-hidden rounded border-2 transition-all ${
                      idx === activeIndex
                        ? 'scale-105 border-[#FF6B7A] opacity-100'
                        : 'border-[#8F001A]/60 opacity-55 hover:opacity-90'
                    }`}
                  >
                    <img
                      src={thumb.imageUrl}
                      alt=""
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                  </button>
                ))}
              </div>
            )}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
