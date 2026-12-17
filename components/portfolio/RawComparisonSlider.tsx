'use client';

import React, { useRef, useState } from 'react';
import { MoveHorizontal } from 'lucide-react';

interface RawComparisonSliderProps {
  imageUrl: string;
  alt: string;
  lang: 'es' | 'en';
}

export function RawComparisonSlider({ imageUrl, alt, lang }: RawComparisonSliderProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [splitPercent, setSplitPercent] = useState(52);
  const [dragging, setDragging] = useState(false);

  const updateFromClientX = (clientX: number) => {
    if (!containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const raw = ((clientX - rect.left) / rect.width) * 100;
    const clamped = Math.max(8, Math.min(92, Math.round(raw)));
    setSplitPercent(clamped);
  };

  return (
    <div className="space-y-3">
      <div
        ref={containerRef}
        onPointerDown={(e) => {
          setDragging(true);
          updateFromClientX(e.clientX);
        }}
        onPointerMove={(e) => {
          if (dragging) updateFromClientX(e.clientX);
        }}
        onPointerUp={() => setDragging(false)}
        onPointerLeave={() => setDragging(false)}
        className="relative aspect-[4/5] w-full cursor-ew-resize select-none overflow-hidden rounded-2xl border-2 border-[#FFE7EA]/80 bg-[#540012] shadow-[0_24px_48px_rgba(0,0,0,0.55)]"
      >
        {/* Graded Final Image (Right / Base) */}
        <img
          src={imageUrl}
          alt={alt}
          referrerPolicy="no-referrer"
          draggable={false}
          className="h-full w-full object-cover contrast-105 saturate-110"
        />

        {/* Neutral Unedited RAW Preview (Left Clipped Layer) */}
        <div
          className="pointer-events-none absolute inset-0"
          style={{ clipPath: `inset(0 ${100 - splitPercent}% 0 0)` }}
        >
          <img
            src={imageUrl}
            alt=""
            referrerPolicy="no-referrer"
            draggable={false}
            className="h-full w-full object-cover brightness-95 contrast-80 saturate-50 sepia-[0.12]"
          />
        </div>

        {/* Contrast scrim for legibility */}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-[#2B010B]/90 to-transparent" />

        {/* Labels */}
        <span className="pointer-events-none absolute top-4 left-4 rounded-md bg-[#2B010B]/80 px-2.5 py-1 font-mono text-[11px] text-[#FFE7EA]/85">
          {lang === 'es' ? 'Archivo RAW' : 'RAW Capture'}
        </span>
        <span className="pointer-events-none absolute top-4 right-4 rounded-md bg-[#D4193C]/90 px-2.5 py-1 font-mono text-[11px] font-semibold text-[#FFE7EA]">
          {lang === 'es' ? 'Revelado owiin.raw' : 'owiin.raw Grade'}
        </span>

        {/* Divider line + interactive handle positioned with transform */}
        <div
          className="pointer-events-none absolute inset-y-0 left-0 w-full"
          style={{ transform: `translateX(${splitPercent}%)` }}
        >
          <div className="h-full w-[2px] -translate-x-1/2 bg-[#FFE7EA] shadow-[0_0_16px_rgba(255,231,234,0.8)]" />
          <div className="absolute top-1/2 left-0 flex h-10 w-10 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-[#FFE7EA] bg-[#D4193C] text-[#FFE7EA] shadow-lg">
            <MoveHorizontal className="h-4 w-4" />
          </div>
        </div>

        {/* Accessible range control */}
        <input
          type="range"
          min={8}
          max={92}
          value={splitPercent}
          onChange={(e) => setSplitPercent(Number(e.target.value))}
          aria-label={
            lang === 'es'
              ? 'Comparar archivo RAW contra revelado final'
              : 'Compare RAW file against final grade'
          }
          className="absolute inset-0 h-full w-full cursor-ew-resize opacity-0"
        />

        <div className="pointer-events-none absolute bottom-4 left-4 right-4 flex items-center justify-between font-mono text-xs text-[#FFE7EA]/85">
          <span>{lang === 'es' ? 'Desliza para revelar el color' : 'Slide to reveal color grade'}</span>
          <span className="text-[#FF6B7A] tabular-nums">{splitPercent}%</span>
        </div>
      </div>
    </div>
  );
}
