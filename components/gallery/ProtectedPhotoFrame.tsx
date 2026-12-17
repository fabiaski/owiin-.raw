'use client';

import React, { useEffect, useRef, useState } from 'react';
import { ImageOff } from 'lucide-react';

interface ProtectedPhotoFrameProps {
  src: string;
  alt: string;
  protectedMode: boolean;
  watermarkLabel: string;
  className?: string;
  imgClassName?: string;
}

export function ProtectedPhotoFrame({
  src,
  alt,
  protectedMode,
  watermarkLabel,
  className = '',
  imgClassName = 'h-full w-full object-cover',
}: ProtectedPhotoFrameProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [readySrc, setReadySrc] = useState<string | null>(null);
  const [failedSrc, setFailedSrc] = useState<string | null>(null);

  const canvasReady = readySrc === src;
  const loadFailed = failedSrc === src;

  useEffect(() => {
    if (!protectedMode || !src) return;
    let cancelled = false;
    const img = new Image();
    img.referrerPolicy = 'no-referrer';
    img.crossOrigin = 'anonymous';

    const paintCanvas = (sourceImg: HTMLImageElement) => {
      const canvas = canvasRef.current;
      if (!canvas || cancelled) return;
      const w = sourceImg.naturalWidth || 1200;
      const h = sourceImg.naturalHeight || 900;
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.clearRect(0, 0, w, h);
      ctx.drawImage(sourceImg, 0, 0, w, h);

      // Dynamic client-specific repeating watermark painted directly onto canvas
      const fontSize = Math.max(14, Math.round(w * 0.028));
      const stepX = Math.max(160, Math.round(fontSize * 9.5));
      const stepY = Math.max(115, Math.round(fontSize * 5.6));
      const diag = Math.hypot(w, h);

      ctx.save();
      ctx.translate(w / 2, h / 2);
      ctx.rotate((-26 * Math.PI) / 180);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `700 ${fontSize}px monospace`;

      for (let y = -diag; y <= diag; y += stepY) {
        for (let x = -diag; x <= diag; x += stepX) {
          const stagger = Math.round(y / stepY) % 2 === 0 ? 0 : stepX / 2;
          ctx.lineWidth = Math.max(2, Math.round(fontSize * 0.1));
          ctx.strokeStyle = 'rgba(43, 1, 11, 0.44)';
          ctx.strokeText(watermarkLabel, x + stagger, y);
          ctx.fillStyle = 'rgba(255, 231, 234, 0.34)';
          ctx.fillText(watermarkLabel, x + stagger, y);
        }
      }
      ctx.restore();

      setReadySrc(src);
    };

    img.onload = () => paintCanvas(img);
    img.onerror = () => {
      if (!cancelled) {
        setReadySrc(null);
        setFailedSrc(src);
      }
    };
    img.src = src;

    return () => {
      cancelled = true;
    };
  }, [src, protectedMode, watermarkLabel]);

  if (!protectedMode) {
    return (
      <div className={`relative overflow-hidden ${className}`}>
        {loadFailed ? (
          <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-[#2B010B] p-4 text-center text-[#FFE7EA]/70">
            <ImageOff className="h-6 w-6 text-[#FF6B7A]" />
            <p className="font-mono text-[11px]">
              Archivo temporal anterior no disponible · Resubir desde el estudio
            </p>
          </div>
        ) : (
          <img
            src={src}
            alt={alt}
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            onError={() => setFailedSrc(src)}
            className={imgClassName}
          />
        )}
      </div>
    );
  }

  return (
    <div
      onContextMenu={(e) => e.preventDefault()}
      onDragStart={(e) => e.preventDefault()}
      className={`owiin-protected-media relative overflow-hidden select-none ${className}`}
    >
      {loadFailed ? (
        <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-[#2B010B] p-6 text-center text-[#FFE7EA]/75">
          <ImageOff className="h-6 w-6 text-[#FF6B7A]" />
          <p className="font-mono text-xs text-[#FF6B7A]">{alt}</p>
          <p className="font-mono text-[11px] text-[#FFE7EA]/65">
            Imagen pendiente de resubida por el estudio
          </p>
        </div>
      ) : (
        <img
          src={src}
          alt={alt}
          loading="lazy"
          decoding="async"
          draggable={false}
          referrerPolicy="no-referrer"
          onError={() => setFailedSrc(src)}
          className={`${imgClassName} pointer-events-none ${canvasReady ? 'opacity-0' : 'opacity-100'}`}
        />
      )}

      {/* Canvas-rendered image stamped with client-identifying watermark */}
      <canvas
        ref={canvasRef}
        aria-label={alt}
        className={`pointer-events-none absolute inset-0 ${imgClassName} ${
          canvasReady && !loadFailed ? 'opacity-100' : 'opacity-0'
        }`}
      />

      {/* Fallback visual diagonal watermark grid when canvas couldn't taint-draw CORS asset */}
      {!canvasReady && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 grid grid-cols-2 place-items-center gap-6 -rotate-24 scale-125 overflow-hidden opacity-45"
        >
          {[0, 1, 2, 3, 4, 5].map((cell) => (
            <span
              key={cell}
              className="whitespace-nowrap font-mono text-xs font-bold tracking-wider text-[#FFE7EA] drop-shadow-[0_1px_2px_rgba(43,1,11,0.95)]"
            >
              {watermarkLabel}
            </span>
          ))}
        </div>
      )}

      {/* Invisible pointer shield blocks long-press "Save Image" on mobile & desktop drag */}
      <div
        aria-hidden="true"
        onContextMenu={(e) => e.preventDefault()}
        className="absolute inset-0 z-10 bg-transparent"
      />
    </div>
  );
}
