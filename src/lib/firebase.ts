import { getApp, getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import { getAuth, signInAnonymously, type Auth } from 'firebase/auth';
import { getFirestore, type Firestore } from 'firebase/firestore';

export interface FirebaseServices {
  app: FirebaseApp;
  db: Firestore;
  auth: Auth;
}

const LOCAL_UID_STORAGE_KEY = 'cevirmen_local_uid_v1';

function readEnv(key: string): string {
  const value = import.meta.env[key];
  return typeof value === 'string' ? value.trim() : '';
}

const firebaseConfig = {
  apiKey: readEnv('VITE_FIREBASE_API_KEY'),
  authDomain: readEnv('VITE_FIREBASE_AUTH_DOMAIN'),
  projectId: readEnv('VITE_FIREBASE_PROJECT_ID'),
  storageBucket: readEnv('VITE_FIREBASE_STORAGE_BUCKET'),
  messagingSenderId: readEnv('VITE_FIREBASE_MESSAGING_SENDER_ID'),
  appId: readEnv('VITE_FIREBASE_APP_ID'),
};

export const isFirebaseConfigured: boolean = Boolean(
  firebaseConfig.apiKey && firebaseConfig.projectId,
);

let cachedServices: FirebaseServices | null = null;
let initAttempted = false;
let fallbackMemoryUid: string | null = null;

function generateUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  const rand = () => Math.floor(Math.random() * 0xffffffff).toString(16).padStart(8, '0');
  return `${rand()}-${rand().slice(0, 4)}-4${rand().slice(1, 4)}-${rand().slice(0, 4)}-${rand()}${rand().slice(0, 4)}`;
}

function getOrCreateLocalUid(): string {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const existing = window.localStorage.getItem(LOCAL_UID_STORAGE_KEY);
      if (existing && existing.startsWith('local_')) {
        return existing;
      }
      const nextUid = `local_${generateUuid()}`;
      window.localStorage.setItem(LOCAL_UID_STORAGE_KEY, nextUid);
      return nextUid;
    }
  } catch {
    // localStorage erişilemezse bellek içi UID kullan
  }

  if (!fallbackMemoryUid) {
    fallbackMemoryUid = `local_${generateUuid()}`;
  }
  return fallbackMemoryUid;
}

/**
 * Firebase servislerini lazy ve güvenli şekilde başlatır.
 * Ortam değişkenleri eksikse veya başlatma başarısız olursa `null` döner.
 */
export function getFirebaseServices(): FirebaseServices | null {
  if (!isFirebaseConfigured) {
    return null;
  }
  if (cachedServices) {
    return cachedServices;
  }
  if (initAttempted) {
    return null;
  }

  initAttempted = true;
  try {
    const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
    const db = getFirestore(app);
    const auth = getAuth(app);
    cachedServices = { app, db, auth };
    return cachedServices;
  } catch (error) {
    console.warn('[firebase] Başlatma başarısız, yerel moda düşülüyor:', error);
    return null;
  }
}

/**
 * Firebase aktifse anonim oturum açar (veya mevcut kullanıcı UID'sini döndürür).
 * Yerel/Fallback modda kalıcı bir `local_<uuid>` UID üretir ve saklar.
 */
export async function ensureAnonymousUser(): Promise<string> {
  const services = getFirebaseServices();
  if (!services) {
    return getOrCreateLocalUid();
  }

  try {
    if (typeof services.auth.authStateReady === 'function') {
      await services.auth.authStateReady();
    }
    if (services.auth.currentUser?.uid) {
      return services.auth.currentUser.uid;
    }
    const credential = await signInAnonymously(services.auth);
    return credential.user.uid;
  } catch (error) {
    console.warn('[firebase] Anonim giriş başarısız, yerel UID kullanılıyor:', error);
    return getOrCreateLocalUid();
  }
}
