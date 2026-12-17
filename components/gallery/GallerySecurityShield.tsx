'use client';

import React, { useEffect, useRef, useState } from 'react';
import { ShieldAlert, ShieldCheck, Eye } from 'lucide-react';

interface GallerySecurityShieldProps {
  active: boolean;
  clientEmail?: string;
  lang: 'es' | 'en';
  children: React.ReactNode;
}

export function GallerySecurityShield({
  active,
  clientEmail,
  lang,
  children,
}: GallerySecurityShieldProps) {
  const [curtainReason, setCurtainReason] = useState<'focus' | 'capture' | null>(null);
  const [alertMessage, setAlertMessage] = useState<string | null>(null);
  const captureTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!active) return;

    const triggerCaptureCurtain = (reasonText: string) => {
      setCurtainReason('capture');
      setAlertMessage(reasonText);
      if (captureTimerRef.current) clearTimeout(captureTimerRef.current);
      captureTimerRef.current = setTimeout(() => {
        setCurtainReason((prev) => (prev === 'capture' ? null : prev));
      }, 2600);
    };

    const handleVisibility = () => {
      if (document.hidden) {
        setCurtainReason('focus');
      } else {
        setCurtainReason((prev) => (prev === 'focus' ? null : prev));
      }
    };

    const handleBlur = () => {
      setCurtainReason('focus');
    };

    const handleFocus = () => {
      setCurtainReason((prev) => (prev === 'focus' ? null : prev));
    };

    const handleKeyGuard = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      const mod = e.ctrlKey || e.metaKey;

      const isPrintScreen = key === 'printscreen' || e.code === 'PrintScreen';
      const isMacScreenshotChord = e.metaKey && e.shiftKey && ['3', '4', '5'].includes(key);
      const isWinSnipChord = e.metaKey && e.shiftKey && key === 's';
      const isBlockedShortcut =
        isPrintScreen ||
        isMacScreenshotChord ||
        isWinSnipChord ||
        key === 'f12' ||
        (mod && ['p', 's', 'u'].includes(key)) ||
        (mod && e.shiftKey && ['i', 'j', 'c', 's'].includes(key));

      if (!isBlockedShortcut) return;

      e.preventDefault();
      e.stopPropagation();

      if (isPrintScreen && navigator.clipboard?.writeText) {
        void navigator.clipboard
          .writeText('Contenido protegido por owiin.raw — descarga y captura deshabilitadas.')
          .catch(() => null);
      }

      triggerCaptureCurtain(
        lang === 'es'
          ? 'Acción bloqueada: esta galería está protegida contra descargas, impresión y capturas.'
          : 'Blocked action: this gallery is protected against downloads, printing, and capture.'
      );
    };

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('blur', handleBlur);
    window.addEventListener('focus', handleFocus);
    window.addEventListener('keydown', handleKeyGuard, true);
    window.addEventListener('keyup', handleKeyGuard, true);

    return () => {
      if (captureTimerRef.current) clearTimeout(captureTimerRef.current);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('blur', handleBlur);
      window.removeEventListener('focus', handleFocus);
      window.removeEventListener('keydown', handleKeyGuard, true);
      window.removeEventListener('keyup', handleKeyGuard, true);
    };
  }, [active, lang]);

  const handleContextMenu = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!active) return;
    const target = e.target as HTMLElement | null;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
    e.preventDefault();
    setAlertMessage(
      lang === 'es'
        ? 'Clic derecho deshabilitado en fotografías protegidas.'
        : 'Right-click is disabled on protected photographs.'
    );
  };

  if (!active) {
    return <>{children}</>;
  }

  return (
    <>
      {/* Print-safe replacement shown only if someone triggers browser print */}
      <div className="hidden owiin-print-notice p-12 text-center font-mono text-sm text-[#2B010B]">
        {lang === 'es'
          ? 'Galería privada owiin.raw — La impresión y exportación están deshabilitadas por el estudio.'
          : 'owiin.raw private gallery — Printing and exporting are disabled by the studio.'}
      </div>

      <div
        onContextMenu={handleContextMenu}
        onDragStart={(e) => e.preventDefault()}
        className="owiin-no-print owiin-protected-media relative"
      >
        {/* Active Protection Status Notice */}
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#8F001A] bg-[#540012]/45 px-4 py-3 text-xs">
          <div className="flex items-center gap-2.5 text-[#FFE7EA]/90">
            <ShieldCheck className="h-4 w-4 text-[#FF6B7A] shrink-0" />
            <span>
              {lang === 'es'
                ? 'Modo protegido activo: marca de agua dinámica, clic derecho, arrastrar, impresión y descargas bloqueadas.'
                : 'Protected mode active: dynamic watermark, right-click, drag, print, and downloads locked.'}
            </span>
          </div>
          {clientEmail && (
            <span className="font-mono text-[11px] text-[#FF6B7A] truncate max-w-[260px]">
              {clientEmail}
            </span>
          )}
        </div>

        {alertMessage && (
          <div className="mb-5 flex items-center justify-between gap-3 rounded-xl border border-[#FF6B7A] bg-[#D4193C]/25 px-4 py-3 text-xs text-[#FFE7EA]">
            <div className="flex items-center gap-2">
              <ShieldAlert className="h-4 w-4 text-[#FF6B7A] shrink-0" />
              <span>{alertMessage}</span>
            </div>
            <button
              type="button"
              onClick={() => setAlertMessage(null)}
              className="font-mono text-[11px] text-[#FF6B7A] hover:underline shrink-0"
            >
              {lang === 'es' ? 'Entendido' : 'Dismiss'}
            </button>
          </div>
        )}

        <div className={curtainReason ? 'blur-2xl opacity-10 pointer-events-none transition-opacity duration-75' : ''}>
          {children}
        </div>

        {/* Instant Privacy Blackout Curtain on Focus Loss / Screenshot Key */}
        {curtainReason && (
          <div
            role="alert"
            onClick={() => setCurtainReason(null)}
            className="fixed inset-0 z-[60] flex flex-col items-center justify-center gap-4 bg-[#2B010B]/95 backdrop-blur-2xl p-6 text-center"
          >
            <ShieldAlert className="h-10 w-10 text-[#FF6B7A]" />
            <div className="max-w-md space-y-2">
              <h2 className="text-xl font-bold text-[#FFE7EA]">
                {lang === 'es' ? 'Vista protegida owiin.raw' : 'owiin.raw Protected View'}
              </h2>
              <p className="text-sm text-[#FFE7EA]/80">
                {curtainReason === 'capture'
                  ? lang === 'es'
                    ? 'Se detectó un intento de captura o exportación. Las fotografías permanecen ocultas en modo solo visualización.'
                    : 'Capture or export shortcut detected. Photographs stay hidden in view-only mode.'
                  : lang === 'es'
                    ? 'La galería se ocultó automáticamente al salir de la ventana para proteger los archivos.'
                    : 'The gallery was automatically hidden on window blur to protect the artwork.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setCurtainReason(null)}
              className="inline-flex items-center gap-2 rounded-lg bg-[#D4193C] px-5 py-2.5 text-xs font-semibold text-[#FFE7EA] hover:bg-[#FF6B7A] hover:text-[#2B010B]"
            >
              <Eye className="h-4 w-4" />
              <span>{lang === 'es' ? 'Reanudar visualización' : 'Resume viewing'}</span>
            </button>
          </div>
        )}
      </div>
    </>
  );
}
