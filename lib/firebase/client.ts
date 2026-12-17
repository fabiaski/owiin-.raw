import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getAuth,
  createUserWithEmailAndPassword,
  sendEmailVerification,
  signOut,
} from 'firebase/auth';
import { getFirestore, doc, getDocFromServer } from 'firebase/firestore';
import { getStorage } from 'firebase/storage';
import firebaseConfig from '@/firebase-applet-config.json';

const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);

export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const storage = getStorage(app);
storage.maxUploadRetryTime = 5000;

let connectionTested = false;

export async function testConnection(): Promise<void> {
  if (connectionTested) return;
  connectionTested = true;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

export async function provisionUserWithEmailPassword(
  email: string,
  password: string
): Promise<{ uid: string; emailSent: boolean; alreadyExisted: boolean }> {
  const cleanEmail = email.trim().toLowerCase();
  const secondaryName = 'studio-user-provisioner';
  const secondaryApp =
    getApps().find((item) => item.name === secondaryName) ||
    initializeApp(firebaseConfig, secondaryName);
  const secondaryAuth = getAuth(secondaryApp);

  try {
    const cred = await createUserWithEmailAndPassword(secondaryAuth, cleanEmail, password);
    let emailSent = false;
    try {
      await sendEmailVerification(cred.user);
      emailSent = true;
    } catch {
      emailSent = false;
    }
    await signOut(secondaryAuth).catch(() => null);
    return { uid: cred.user.uid, emailSent, alreadyExisted: false };
  } catch (err) {
    await signOut(secondaryAuth).catch(() => null);
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code?: string }).code || '')
        : '';
    if (code === 'auth/email-already-in-use') {
      return { uid: '', emailSent: false, alreadyExisted: true };
    }
    if (code === 'auth/operation-not-allowed') {
      throw new Error(
        'Habilita "Email/Password" en Firebase Console (Authentication → Sign-in method) para crear cuentas con contraseña.'
      );
    }
    if (code === 'auth/weak-password') {
      throw new Error('La contraseña inicial debe tener al menos 6 caracteres.');
    }
    throw err;
  }
}
