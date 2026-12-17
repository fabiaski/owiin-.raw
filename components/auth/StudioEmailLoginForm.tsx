'use client';

import React, { useState } from 'react';
import { Eye, EyeOff, KeyRound, LogIn, MailCheck, RefreshCw, ShieldCheck } from 'lucide-react';
import { useFirebase } from '@/components/providers/FirebaseProvider';
import firebaseConfig from '@/firebase-applet-config.json';

export function StudioEmailLoginForm({
  title,
  subtitle,
  lockedEmail,
  compact = false,
}: {
  title: string;
  subtitle: string;
  lockedEmail?: string;
  compact?: boolean;
}) {
  const {
    signingIn,
    authError,
    authNotice,
    needsEmailVerification,
    unverifiedEmail,
    signInWithEmail,
    sendPasswordReset,
    resendVerificationEmail,
    refreshVerificationStatus,
    signOutUser,
  } = useFirebase();

  const [email, setEmail] = useState(lockedEmail || '');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const effectiveEmail = lockedEmail || email;
  const showEnableGuide = Boolean(
    authError && authError.toLowerCase().includes('firebase console')
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!effectiveEmail.trim() || !password) return;
    await signInWithEmail(effectiveEmail, password);
  };

  if (needsEmailVerification && unverifiedEmail) {
    return (
      <div
        className={
          compact
            ? 'rounded-xl border border-[#8F001A] bg-[#540012]/45 p-5 space-y-4 text-left'
            : 'mx-auto max-w-lg rounded-2xl border border-[#8F001A] bg-[#540012]/45 p-8 space-y-5'
        }
      >
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#FF6B7A]/50 bg-[#2B010B] shrink-0">
            <MailCheck className="h-5 w-5 text-[#FF6B7A]" />
          </div>
          <div>
            <h2 className="text-lg font-bold">Verifica tu correo electrónico</h2>
            <p className="font-mono text-xs text-[#FF6B7A]">{unverifiedEmail}</p>
          </div>
        </div>

        <p className="text-xs leading-relaxed text-[#FFE7EA]/80">
          Por seguridad, tu correo debe estar verificado para acceder al estudio. Abre el enlace de
          verificación enviado a tu correo (revisa spam si no aparece) y luego haz clic en el botón
          de confirmación.
        </p>

        {authNotice && (
          <div className="rounded-xl border border-[#FF6B7A]/50 bg-[#2B010B]/80 p-3 font-mono text-xs text-[#FFE7EA]">
            {authNotice}
          </div>
        )}
        {authError && (
          <div className="rounded-xl border border-[#FF6B7A]/60 bg-[#2B010B]/80 p-3 font-mono text-xs text-[#FF6B7A]">
            {authError}
          </div>
        )}

        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={() => void refreshVerificationStatus()}
            className="inline-flex items-center gap-2 rounded-lg bg-[#D4193C] px-4 py-2.5 text-xs font-semibold text-[#FFE7EA] hover:bg-[#FF6B7A] hover:text-[#2B010B]"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Ya verifiqué mi correo</span>
          </button>
          <button
            type="button"
            onClick={() => void resendVerificationEmail()}
            className="inline-flex items-center gap-2 rounded-lg border border-[#8F001A] bg-[#2B010B] px-4 py-2.5 text-xs font-semibold text-[#FFE7EA] hover:border-[#FF6B7A]"
          >
            <span>Reenviar enlace</span>
          </button>
          <button
            type="button"
            onClick={() => void signOutUser()}
            className="rounded-lg border border-[#8F001A]/60 px-3.5 py-2.5 text-xs text-[#FFE7EA]/75 hover:border-[#FF6B7A]"
          >
            Usar otro correo
          </button>
        </div>
      </div>
    );
  }

  return (
    <form
      onSubmit={(e) => void handleSubmit(e)}
      className={
        compact
          ? 'space-y-4 text-left'
          : 'mx-auto max-w-lg rounded-2xl border border-[#8F001A] bg-[#540012]/45 p-8 space-y-5'
      }
    >
      <div className={compact ? 'space-y-1.5' : 'text-center space-y-2'}>
        {!compact && (
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-[#FF6B7A]/50 bg-[#2B010B]">
            <ShieldCheck className="h-6 w-6 text-[#FF6B7A]" />
          </div>
        )}
        <h2 className={compact ? 'text-xl font-bold' : 'text-2xl font-bold'}>{title}</h2>
        <p className="text-xs sm:text-sm text-[#FFE7EA]/75">{subtitle}</p>
      </div>

      {authError && (
        <div className="rounded-xl border border-[#FF6B7A]/60 bg-[#2B010B]/85 p-3 font-mono text-xs text-[#FF6B7A] space-y-2">
          <p>{authError}</p>
          {showEnableGuide && (
            <p className="text-[#FFE7EA]/80">
              Proyecto Firebase: <strong>{firebaseConfig.projectId}</strong> → Authentication →
              Sign-in method → Agregar nuevo proveedor → <strong>Correo electrónico/contraseña</strong>.
            </p>
          )}
        </div>
      )}

      {authNotice && (
        <div className="rounded-xl border border-[#FF6B7A]/50 bg-[#2B010B]/80 p-3 font-mono text-xs text-[#FFE7EA]">
          {authNotice}
        </div>
      )}

      <div className="space-y-3">
        <div>
          <label className="mb-1 block font-mono text-[11px] uppercase tracking-wider text-[#FFE7EA]/70">
            Correo autorizado
          </label>
          <input
            type="email"
            required
            readOnly={Boolean(lockedEmail)}
            value={effectiveEmail}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="correo@estudio.com"
            className="w-full rounded-lg border border-[#8F001A] bg-[#2B010B] px-4 py-2.5 text-sm text-[#FFE7EA] placeholder:text-[#FFE7EA]/40 focus:border-[#FF6B7A] focus:outline-none read-only:text-[#FF6B7A]"
          />
        </div>

        <div>
          <label className="mb-1 block font-mono text-[11px] uppercase tracking-wider text-[#FFE7EA]/70">
            Contraseña
          </label>
          <div className="relative">
            <input
              type={showPassword ? 'text' : 'password'}
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full rounded-lg border border-[#8F001A] bg-[#2B010B] px-4 py-2.5 pr-11 text-sm text-[#FFE7EA] placeholder:text-[#FFE7EA]/40 focus:border-[#FF6B7A] focus:outline-none"
            />
            <button
              type="button"
              aria-label={showPassword ? 'Ocultar contraseña' : 'Ver contraseña'}
              onClick={() => setShowPassword((prev) => !prev)}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-[#FFE7EA]/65 hover:text-[#FF6B7A]"
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
        </div>
      </div>

      <div className="space-y-2.5">
        <button
          type="submit"
          disabled={signingIn}
          className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#D4193C] px-5 py-3 text-sm font-semibold text-[#FFE7EA] transition-colors hover:bg-[#FF6B7A] hover:text-[#2B010B] disabled:opacity-60"
        >
          <LogIn className="h-4 w-4" />
          <span>{signingIn ? 'Verificando acceso...' : 'Iniciar sesión'}</span>
        </button>

        <button
          type="button"
          onClick={() => void sendPasswordReset(effectiveEmail)}
          className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-[#8F001A]/70 bg-[#2B010B]/70 px-4 py-2 text-xs font-medium text-[#FFE7EA]/80 hover:border-[#FF6B7A] hover:text-[#FFE7EA]"
        >
          <KeyRound className="h-3.5 w-3.5 text-[#FF6B7A]" />
          <span>Configurar o restablecer contraseña por correo</span>
        </button>
      </div>
    </form>
  );
}
