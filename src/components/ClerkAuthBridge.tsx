import { useAuth, useClerk, useUser } from '@clerk/react';
import { useEffect, useRef } from 'react';
import { publishAuthUser, registerClerkActions } from '../lib/authBridge';
import { setSupabaseTokenGetter } from '../lib/supabase';

/**
 * Connects Clerk to the rest of the app:
 *  - gives the Supabase client the Clerk session token (for RLS)
 *  - publishes the signed-in user to lib/authBridge
 *  - exposes open-sign-in / sign-out actions to non-React code
 */
export function ClerkAuthBridge() {
  const { isLoaded, user } = useUser();
  const { getToken } = useAuth();
  const clerk = useClerk();
  const getTokenRef = useRef(getToken);
  getTokenRef.current = getToken;

  useEffect(() => {
    setSupabaseTokenGetter(() => getTokenRef.current());
    registerClerkActions({
      openSignIn: () => clerk.openSignIn(),
      signOut: () => clerk.signOut(),
    });
    return () => {
      registerClerkActions(null);
    };
  }, [clerk]);

  const email = user?.primaryEmailAddress?.emailAddress ?? null;
  const emailVerified = user?.primaryEmailAddress?.verification?.status === 'verified';
  const displayName = user ? user.fullName || user.username || email : null;

  useEffect(() => {
    if (!isLoaded) return;
    if (!user) {
      publishAuthUser(null);
      return;
    }
    publishAuthUser({
      uid: user.id,
      email,
      displayName,
      emailVerified,
      photoURL: user.imageUrl || null,
      getIdToken: async () => (await getTokenRef.current()) ?? '',
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLoaded, user?.id, email, displayName, emailVerified]);

  return null;
}
