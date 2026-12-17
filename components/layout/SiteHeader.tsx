'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { motion, useScroll, useSpring } from 'motion/react';
import { Menu, X } from 'lucide-react';
import { useLanguage } from '@/components/providers/LanguageProvider';

export function SiteHeader() {
  const { lang } = useLanguage();
  const [mobileOpen, setMobileOpen] = useState(false);
  const { scrollYProgress } = useScroll();
  const progressScale = useSpring(scrollYProgress, {
    stiffness: 220,
    damping: 30,
    restDelta: 0.001,
  });

  const navLinks = [
    { href: '/#inicio', label: lang === 'es' ? 'Inicio' : 'Home' },
    { href: '/#portafolio', label: lang === 'es' ? 'Portafolio' : 'Portfolio' },
    { href: '/galerias', label: lang === 'es' ? 'Galerías PIN' : 'PIN Galleries' },
    { href: '/#contacto', label: lang === 'es' ? 'Contacto' : 'Contact' },
  ];

  return (
    <header className="sticky top-0 z-40 border-b border-[#8F001A]/50 bg-[#2B010B]/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-8 px-6 py-3.5 md:px-10">
        {/* Zone 1: Single-element wordmark */}
        <Link
          href="/"
          className="group inline-flex items-baseline text-xl font-bold tracking-tight text-[#FFE7EA] whitespace-nowrap shrink-0 transition-transform duration-150 hover:scale-[1.03]"
        >
          <span>owiin</span>
          <span className="text-[#FF6B7A] transition-colors duration-150 group-hover:text-[#D4193C]">
            .raw
          </span>
        </Link>

        {/* Zone 2: 5 concise single-line navigation links */}
        <nav className="hidden md:flex items-center gap-6 font-mono text-xs tracking-wider text-[#FFE7EA]/80">
          {navLinks.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="rounded-md border border-transparent px-2.5 py-1.5 whitespace-nowrap shrink-0 transition-all duration-150 hover:border-[#FF6B7A]/60 hover:bg-[#540012]/60 hover:text-[#FFE7EA] focus-visible:outline-2 focus-visible:outline-[#FF6B7A]"
            >
              {item.label}
            </Link>
          ))}
        </nav>

        {/* Zone 3: 1 primary action */}
        <div className="flex items-center gap-3 shrink-0">
          <Link
            href="/estudio"
            className="hidden sm:inline-flex items-center justify-center rounded-full bg-[#D4193C] px-4 py-2 text-xs font-semibold text-[#FFE7EA] whitespace-nowrap shrink-0 transition-all duration-150 hover:-translate-y-0.5 hover:bg-[#FF6B7A] hover:text-[#2B010B] focus-visible:outline-2 focus-visible:outline-[#FF6B7A]"
          >
            {lang === 'es' ? 'Acceso Estudio' : 'Studio Access'}
          </Link>
          <button
            type="button"
            aria-label={mobileOpen ? 'Cerrar menú' : 'Abrir menú'}
            onClick={() => setMobileOpen((prev) => !prev)}
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-[#8F001A] text-[#FFE7EA] transition-colors hover:border-[#FF6B7A] md:hidden"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Live scroll progress hairline */}
      <motion.div
        style={{ scaleX: progressScale }}
        className="h-[2px] w-full origin-left bg-gradient-to-r from-[#D4193C] via-[#FF6B7A] to-[#FFE7EA]"
        aria-hidden="true"
      />

      {mobileOpen && (
        <div className="border-t border-[#8F001A]/50 bg-[#540012] px-6 py-4 md:hidden">
          <nav className="flex flex-col gap-2">
            {navLinks.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className="rounded-lg px-3 py-2 text-sm font-medium text-[#FFE7EA] hover:bg-[#2B010B]/60 hover:text-[#FF6B7A]"
              >
                {item.label}
              </Link>
            ))}
            <Link
              href="/estudio"
              onClick={() => setMobileOpen(false)}
              className="mt-2 inline-flex items-center justify-center rounded-full bg-[#D4193C] px-4 py-2.5 text-sm font-semibold text-[#FFE7EA]"
            >
              {lang === 'es' ? 'Acceso Estudio' : 'Studio Access'}
            </Link>
          </nav>
        </div>
      )}
    </header>
  );
}
