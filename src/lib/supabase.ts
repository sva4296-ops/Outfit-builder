import { createClient } from '@supabase/supabase-js';
import * as ExpoCrypto from 'expo-crypto';
import Storage from 'expo-sqlite/kv-store';
import { AppState } from 'react-native';

// Without Web Crypto, supabase-js falls back to Math.random and an unhashed PKCE challenge.
if (!globalThis.crypto?.subtle) {
  Object.defineProperty(globalThis, 'crypto', {
    configurable: true,
    value: {
      getRandomValues: ExpoCrypto.getRandomValues,
      randomUUID: ExpoCrypto.randomUUID,
      subtle: {
        digest: (_algorithm: 'SHA-256', data: BufferSource) =>
          ExpoCrypto.digest(ExpoCrypto.CryptoDigestAlgorithm.SHA256, data),
      },
    },
  });
}

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const publishableKey = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

export const SESSION_STORAGE_KEY = 'supabase-session';

// Opens the storage before the client does: its own async opening would overlap with the sync read
// in `useUser`, and each would break the other's transaction.
Storage.getItemSync(SESSION_STORAGE_KEY);

/** Null until the project keys are set in `.env.local`, so the rest of the app still runs. */
export const supabase =
  url && publishableKey
    ? createClient(url, publishableKey, {
        auth: {
          storage: Storage,
          storageKey: SESSION_STORAGE_KEY,
          flowType: 'pkce',
          autoRefreshToken: true,
          persistSession: true,
          detectSessionInUrl: false,
        },
      })
    : null;

// Timers stop in the background, so token refresh follows the app state.
AppState.addEventListener('change', (state) => {
  if (state === 'active') {
    supabase?.auth.startAutoRefresh();
  } else {
    supabase?.auth.stopAutoRefresh();
  }
});
