import type { Session, User } from '@supabase/supabase-js';
import Storage from 'expo-sqlite/kv-store';
import { useEffect, useState } from 'react';

import { SESSION_STORAGE_KEY, supabase } from './supabase';

function getStoredUser(): User | null {
  const stored = supabase && Storage.getItemSync(SESSION_STORAGE_KEY);
  return stored ? (JSON.parse(stored) as Session).user : null;
}

/** The signed-in user, read synchronously at launch so there is no loading state. */
export function useUser() {
  const [user, setUser] = useState(getStoredUser);

  useEffect(() => {
    const listener = supabase?.auth.onAuthStateChange((event, session) => {
      // Offline with an expired token, the initial session is null although the user never signed out.
      if (session) setUser(session.user);
      else if (event === 'SIGNED_OUT') setUser(null);
    });
    return () => listener?.data.subscription.unsubscribe();
  }, []);

  return user;
}
