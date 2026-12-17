'use client';

import React, { createContext, useContext, useEffect, useState, useCallback, useRef } from 'react';
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  sendPasswordResetEmail,
  sendEmailVerification,
  signOut,
  type User,
} from 'firebase/auth';
import { auth, testConnection } from '@/lib/firebase/client';
import {
  ensureAdminRecord,
  resolveAndClaimPhotographerSession,
  hasAdminCreatedClientRecord,
} from '@/services/platform.service';
import { ADMIN_BOOTSTRAPPED_EMAIL, type PhotographerRecord } from '@/types/platform';

interface FirebaseContextValue {
  user: User | null;
  authReady: boolean;
  isAdmin: boolean;
  isPhotographer: boolean;
  photographerProfile: PhotographerRecord | null;
  signingIn: boolean;
  authError: string | null;
  authNotice: string | null;
  needsEmailVerification: boolean;
  unverifiedEmail: string | null;
  signInWithEmail: (email: string, password: string) => Promise<User | null>;
  sendPasswordReset: (email: string) => Promise<boolean>;
  resendVerificationEmail: () => Promise<boolean>;
  refreshVerificationStatus: () => Promise<boolean>;
  signOutUser: () => Promise<void>;
}

const FirebaseContext = createContext<FirebaseContextValue | undefined>(undefined);

function formatAuthError(err: unknown): string {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: string }).code || '')
      : '';

  if (code === 'auth/operation-not-allowed') {
    return 'El proveedor Correo/Contraseña aún no está habilitado en Firebase Console. Actívalo en Authentication → Sign-in method → Email/Password.';
  }
  if (
    code === 'auth/invalid-credential' ||
    code === 'auth/wrong-password' ||
    code === 'auth/user-not-found'
  ) {
    return 'Correo o contraseña incorrectos. Si es tu primer ingreso, usa «Configurar o restablecer contraseña por correo».';
  }
  if (code === 'auth/invalid-email') {
    return 'El formato del correo electrónico no es válido.';
  }
  if (code === 'auth/too-many-requests') {
    return 'Demasiados intentos seguidos. Espera un minuto antes de volver a intentar.';
  }
  if (code === 'auth/user-disabled') {
    return 'Esta cuenta ha sido deshabilitada.';
  }
  return err instanceof Error ? err.message : 'No se pudo iniciar sesión.';
}

export function FirebaseProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [photographerProfile, setPhotographerProfile] = useState<PhotographerRecord | null>(null);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const [needsEmailVerification, setNeedsEmailVerification] = useState(false);
  const [unverifiedEmail, setUnverifiedEmail] = useState<string | null>(null);
  const signingInRef = useRef(false);

  const evaluateUser = useCallback(async (nextUser: User | null) => {
    if (!nextUser) {
      setUser(null);
      setIsAdmin(false);
      setPhotographerProfile(null);
      setNeedsEmailVerification(false);
      setUnverifiedEmail(null);
      setAuthReady(true);
      return;
    }

    if (!nextUser.email || !nextUser.emailVerified) {
      setUser(null);
      setIsAdmin(false);
      setPhotographerProfile(null);
      setNeedsEmailVerification(Boolean(nextUser.email));
      setUnverifiedEmail(nextUser.email || null);
      setAuthReady(true);
      return;
    }

    setNeedsEmailVerification(false);
    setUnverifiedEmail(null);

    const cleanEmail = nextUser.email.trim().toLowerCase();
    const isOwnerEmail = cleanEmail === ADMIN_BOOTSTRAPPED_EMAIL.toLowerCase();

    if (isOwnerEmail) {
      const [adminOk, photoProfile] = await Promise.all([
        ensureAdminRecord(nextUser).catch(() => true),
        resolveAndClaimPhotographerSession(nextUser).catch(() => null),
      ]);
      setUser(nextUser);
      setIsAdmin(adminOk);
      setPhotographerProfile(photoProfile);
      setAuthReady(true);
      return;
    }

    const [photoProfile, isRegisteredClient] = await Promise.all([
      resolveAndClaimPhotographerSession(nextUser).catch(() => null),
      hasAdminCreatedClientRecord(nextUser).catch(() => false),
    ]);

    if (!photoProfile && !isRegisteredClient) {
      setUser(null);
      setIsAdmin(false);
      setPhotographerProfile(null);
      setAuthError(
        `La cuenta ${nextUser.email} no está autorizada para ingresar al estudio. Si eres cliente, entra con el PIN de tu galería.`
      );
      setAuthReady(true);
      await signOut(auth).catch(() => null);
      return;
    }

    setUser(nextUser);
    setIsAdmin(false);
    setPhotographerProfile(photoProfile);
    setAuthReady(true);
  }, []);

  useEffect(() => {
    void testConnection();
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      void evaluateUser(nextUser);
    });
    return unsubscribe;
  }, [evaluateUser]);

  const signInWithEmail = useCallback(async (email: string, password: string) => {
    if (signingInRef.current) return null;
    signingInRef.current = true;
    setSigningIn(true);
    setAuthError(null);
    setAuthNotice(null);
    try {
      const cred = await signInWithEmailAndPassword(auth, email.trim().toLowerCase(), password);
      if (!cred.user.emailVerified) {
        await sendEmailVerification(cred.user).catch(() => null);
        setAuthNotice(
          `Tu correo (${cred.user.email}) aún no está verificado. Te enviamos un enlace de verificación; ábrelo y luego pulsa "Ya verifiqué mi correo".`
        );
      }
      return cred.user;
    } catch (err) {
      setAuthError(formatAuthError(err));
      return null;
    } finally {
      signingInRef.current = false;
      setSigningIn(false);
    }
  }, []);

  const sendPasswordReset = useCallback(async (email: string) => {
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail) {
      setAuthError('Escribe tu correo electrónico primero.');
      return false;
    }
    setAuthError(null);
    setAuthNotice(null);
    try {
      await sendPasswordResetEmail(auth, cleanEmail);
      setAuthNotice(
        `Enviamos un correo a ${cleanEmail} para configurar o restablecer tu contraseña. Revisa tu bandeja o spam.`
      );
      return true;
    } catch (err) {
      setAuthError(formatAuthError(err));
      return false;
    }
  }, []);

  const resendVerificationEmail = useCallback(async () => {
    const current = auth.currentUser;
    if (!current) return false;
    setAuthError(null);
    try {
      await sendEmailVerification(current);
      setAuthNotice(
        `Reenviamos el enlace de verificación a ${current.email}. Revisa tu correo y luego pulsa "Ya verifiqué mi correo".`
      );
      return true;
    } catch (err) {
      setAuthError(formatAuthError(err));
      return false;
    }
  }, []);

  const refreshVerificationStatus = useCallback(async () => {
    const current = auth.currentUser;
    if (!current) return false;
    setAuthError(null);
    setAuthNotice(null);
    try {
      await current.reload();
      await current.getIdToken(true);
      await evaluateUser(auth.currentUser);
      if (!auth.currentUser?.emailVerified) {
        setAuthError(
          'El correo todavía aparece como no verificado. Abre el enlace que llegó a tu bandeja y vuelve a intentarlo.'
        );
        return false;
      }
      return true;
    } catch (err) {
      setAuthError(formatAuthError(err));
      return false;
    }
  }, [evaluateUser]);

  const signOutUser = useCallback(async () => {
    setAuthError(null);
    setAuthNotice(null);
    setNeedsEmailVerification(false);
    setUnverifiedEmail(null);
    await signOut(auth);
  }, []);

  const isPhotographer = Boolean(photographerProfile && photographerProfile.isActive);

  return (
    <FirebaseContext.Provider
      value={{
        user,
        authReady,
        isAdmin,
        isPhotographer,
        photographerProfile,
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
      }}
    >
      {children}
    </FirebaseContext.Provider>
  );
}

export function useFirebase() {
  const ctx = useContext(FirebaseContext);
  if (!ctx) throw new Error('useFirebase must be used inside FirebaseProvider');
  return ctx;
}
