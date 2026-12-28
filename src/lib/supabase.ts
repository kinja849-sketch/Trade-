import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const metaEnv = (import.meta as { env?: Record<string, string | undefined> }).env;
const procEnv = typeof process !== 'undefined' ? process.env : undefined;

const SUPABASE_URL = metaEnv?.VITE_SUPABASE_URL || procEnv?.VITE_SUPABASE_URL;
const SUPABASE_PUBLISHABLE_KEY =
  metaEnv?.VITE_SUPABASE_PUBLISHABLE_KEY || procEnv?.VITE_SUPABASE_PUBLISHABLE_KEY;

if (typeof window !== 'undefined' && (!SUPABASE_URL || !SUPABASE_PUBLISHABLE_KEY)) {
  console.error(
    'Supabase is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY in .env.local.',
  );
}

type TokenGetter = () => Promise<string | null>;
let tokenGetter: TokenGetter | null = null;

/**
 * Registered by <ClerkAuthBridge/>: returns the current Clerk session token.
 * Supabase verifies it through the Clerk third-party auth integration, and RLS
 * policies read the Clerk user id from auth.jwt()->>'sub'.
 */
export function setSupabaseTokenGetter(fn: TokenGetter | null): void {
  tokenGetter = fn;
}

export async function getSupabaseAccessToken(): Promise<string | null> {
  if (!tokenGetter) return null;
  try {
    return (await tokenGetter()) ?? null;
  } catch {
    return null;
  }
}

export const supabase: SupabaseClient = createClient(
  SUPABASE_URL || 'https://invalid.supabase.co',
  SUPABASE_PUBLISHABLE_KEY || 'missing-key',
  {
    accessToken: async () => (await getSupabaseAccessToken()) ?? null,
  },
);
