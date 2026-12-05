import { initializeApp } from 'firebase/app';
import { GoogleAuthProvider, getAuth } from 'firebase/auth';
import {
  doc,
  getDoc,
  getDocFromServer,
  getFirestore,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Firebase bilan ulanishda xatolik: konfiguratsiyani tekshiring.');
    }
  }
}
void testConnection();

const inFlightProfileSyncs = new Map<string, Promise<void>>();
const syncedProfileUids = new Set<string>();

export async function syncGoogleProfileToFirestore(params: {
  uid: string;
  email: string;
  displayName?: string | null;
  authMethod?: 'google' | 'gmail_code';
}): Promise<void> {
  if (syncedProfileUids.has(params.uid)) return;
  const existingPromise = inFlightProfileSyncs.get(params.uid);
  if (existingPromise) return existingPromise;

  const task = (async () => {
    const userPath = `users/${params.uid}`;
    const ref = doc(db, 'users', params.uid);
    let snap;
    try {
      snap = await getDocFromServer(ref);
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, userPath);
    }

    if (!snap.exists()) {
      const cleanName = (params.displayName || params.email.split('@')[0] || 'Player')
        .replace(/[^a-zA-Z0-9_.\- ]/g, '')
        .slice(0, 28)
        .trim();
      try {
        await setDoc(ref, {
          uid: params.uid,
          username: cleanName.length >= 2 ? cleanName : `Player_${params.uid.slice(0, 5)}`,
          email: params.email.toLowerCase(),
          authMethod: params.authMethod || 'google',
          role: 'user',
          balanceUzs: 0,
          twoFactorEnabled: false,
          skinId: 'emerald_knight',
          ramMb: 4096,
          theme: 'dark',
          plan: 'free',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, userPath);
      }
    }
    syncedProfileUids.add(params.uid);
  })().finally(() => {
    inFlightProfileSyncs.delete(params.uid);
  });

  inFlightProfileSyncs.set(params.uid, task);
  return task;
}

export async function updateFirestorePreferences(
  uid: string,
  patch: Partial<{
    username: string;
    twoFactorEnabled: boolean;
    skinId: string;
    ramMb: number;
    theme: 'dark' | 'light';
  }>,
) {
  if (!auth.currentUser || auth.currentUser.uid !== uid) return;
  const userPath = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      ...patch,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, userPath);
  }
}
