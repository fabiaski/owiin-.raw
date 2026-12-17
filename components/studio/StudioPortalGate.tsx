'use client';

import React from 'react';
import Link from 'next/link';
import { Lock } from 'lucide-react';
import { SiteHeader } from '@/components/layout/SiteHeader';
import { StudioEmailLoginForm } from '@/components/auth/StudioEmailLoginForm';
import { AdminDashboard } from '@/components/admin/AdminDashboard';
import { PhotographerDashboard } from '@/components/photographer/PhotographerDashboard';
import { useFirebase } from '@/components/providers/FirebaseProvider';

export function StudioPortalGate() {
  const { user, authReady, isAdmin, isPhotographer, signOutUser } = useFirebase();

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#2B010B] text-[#FFE7EA]">
        <SiteHeader />
        <div className="mx-auto max-w-[1440px] px-4 py-12 sm:px-6 lg:px-10">
          <div className="rounded-2xl border border-[#8F001A]/50 bg-[#540012]/35 p-10 text-center font-mono text-sm text-[#FFE7EA]/70">
            Verificando acceso al estudio...
          </div>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen bg-[#2B010B] text-[#FFE7EA]">
        <SiteHeader />
        <div className="mx-auto max-w-[1440px] px-4 py-12 sm:px-6 lg:px-10">
          <StudioEmailLoginForm
            title="Acceso Estudio · owiin.raw"
            subtitle="Ingresa con tu correo y contraseña autorizados para abrir tu panel de trabajo."
          />
        </div>
      </div>
    );
  }

  if (isAdmin) {
    return <AdminDashboard />;
  }

  if (isPhotographer) {
    return <PhotographerDashboard />;
  }

  return (
    <div className="min-h-screen bg-[#2B010B] text-[#FFE7EA]">
      <SiteHeader />
      <div className="mx-auto max-w-[1440px] px-4 py-12 sm:px-6 lg:px-10">
        <div className="mx-auto max-w-lg rounded-2xl border border-[#8F001A] bg-[#540012]/45 p-8 space-y-4">
          <h1 className="text-2xl font-bold">Cuenta sin acceso al panel del estudio</h1>
          <p className="text-sm text-[#FFE7EA]/75">
            La cuenta ({user.email}) no tiene permisos de gestión del estudio. Si eres cliente,
            ingresa con el PIN de tu galería.
          </p>
          <div className="flex flex-wrap gap-3">
            <Link
              href="/galerias"
              className="inline-flex items-center gap-2 rounded-lg bg-[#D4193C] px-5 py-2.5 text-sm font-semibold text-[#FFE7EA]"
            >
              <Lock className="h-4 w-4" />
              <span>Ir a Galerías PIN</span>
            </Link>
            <button
              type="button"
              onClick={() => void signOutUser()}
              className="rounded-lg border border-[#8F001A] bg-[#2B010B] px-4 py-2.5 text-sm font-medium text-[#FFE7EA]"
            >
              Cerrar sesión
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
