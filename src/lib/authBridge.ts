/**
 * Framework-agnostic auth state fed by Clerk (see components/ClerkAuthBridge.tsx).
 * Keeps a small Firebase-like `AppUser` shape so the rest of the app can stay
 * decoupled from Clerk hooks.
 */
export interface AppUser {
  /** Clerk user id (e.g. user_2abc...). Used as owner_id in Supabase. */
  uid: string;
  email: string | null;
  displayName: string | null;
  emailVerified: boolean;
  photoURL: string | null;
  /** Returns a fresh Clerk session JWT for calling the Express API. */
  getIdToken(): Promise<string>;
}

type Listener = (user: AppUser | null) => void;

let currentUser: AppUser | null = null;
let ready = false;
const listeners = new Set<Listener>();

export function publishAuthUser(user: AppUser | null): void {
  currentUser = user;
  ready = true;
  listeners.forEach((l) => l(user));
}

export function getCurrentUser(): AppUser | null {
  return currentUser;
}

/** Subscribe to sign-in / sign-out. Fires immediately if auth is already resolved. */
export function onAuthUserChanged(listener: Listener): () => void {
  listeners.add(listener);
  if (ready) listener(currentUser);
  return () => {
    listeners.delete(listener);
  };
}

interface ClerkActions {
  openSignIn: () => void;
  signOut: () => Promise<void>;
}

let clerkActions: ClerkActions | null = null;

export function registerClerkActions(actions: ClerkActions | null): void {
  clerkActions = actions;
}

/** Opens the Clerk sign-in modal (Google and any other enabled strategies). */
export async function openSignIn(): Promise<void> {
  if (!clerkActions) throw new Error('Authentication is still loading. Please try again in a moment.');
  clerkActions.openSignIn();
}

export async function signOutUser(): Promise<void> {
  await clerkActions?.signOut();
}
