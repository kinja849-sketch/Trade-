import { getCurrentUser } from './authBridge';

/**
 * Wrapper around `fetch` that automatically attaches the active Clerk session JWT
 * as `Authorization: Bearer <token>` when a user is signed in.
 */
export async function authFetch(input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers);
  if (!headers.has('Authorization')) {
    const user = getCurrentUser();
    if (user) {
      try {
        const token = await user.getIdToken();
        if (token) {
          headers.set('Authorization', `Bearer ${token}`);
        }
      } catch {
        // Fall through without token; server will return 401 if auth is required.
      }
    }
  }
  return fetch(input, { ...init, headers });
}
