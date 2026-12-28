import type { NextFunction, Request, Response } from 'express';
import { createRemoteJWKSet, jwtVerify } from 'jose';

export interface VerifiedAuth {
  uid: string;
  email?: string;
  emailVerified: boolean;
}

/** @deprecated Use VerifiedAuth */
export type VerifiedFirebaseAuth = VerifiedAuth;

declare global {
  namespace Express {
    interface Request {
      verifiedAuth?: VerifiedAuth;
    }
  }
}

let cachedJwks: ReturnType<typeof createRemoteJWKSet> | null = null;
let cachedIssuer: string | null = null;

/**
 * Decodes the Clerk Frontend API domain from a Clerk publishable key
 * (format: pk_test_<base64(domain$)> or pk_live_<base64(domain$)>).
 */
function resolveClerkFrontendApi(): string {
  if (process.env.CLERK_FRONTEND_API) {
    return process.env.CLERK_FRONTEND_API.trim().replace(/^https?:\/\//, '').replace(/\/+$/, '');
  }
  const pk = (process.env.VITE_CLERK_PUBLISHABLE_KEY || process.env.CLERK_PUBLISHABLE_KEY || '').trim();
  const match = pk.match(/^pk_(?:test|live)_(.+)$/);
  if (!match) {
    throw new Error(
      'Clerk publishable key is not configured. Set VITE_CLERK_PUBLISHABLE_KEY (or CLERK_JWKS_URL) in .env.local.',
    );
  }
  const decoded = Buffer.from(match[1], 'base64').toString('utf8').replace(/\$$/, '').trim();
  if (!decoded || !decoded.includes('.')) {
    throw new Error('Could not decode Clerk Frontend API domain from VITE_CLERK_PUBLISHABLE_KEY.');
  }
  return decoded;
}

function getClerkVerifierConfig(): {
  jwks: ReturnType<typeof createRemoteJWKSet>;
  issuer: string | undefined;
} {
  if (cachedJwks) {
    return { jwks: cachedJwks, issuer: cachedIssuer || undefined };
  }
  if (process.env.CLERK_JWKS_URL) {
    const jwksUrl = new URL(process.env.CLERK_JWKS_URL.trim());
    cachedJwks = createRemoteJWKSet(jwksUrl);
    cachedIssuer = process.env.CLERK_ISSUER?.trim() || `${jwksUrl.origin}`;
    return { jwks: cachedJwks, issuer: cachedIssuer };
  }
  const domain = resolveClerkFrontendApi();
  const issuer = `https://${domain}`;
  cachedIssuer = issuer;
  cachedJwks = createRemoteJWKSet(new URL(`${issuer}/.well-known/jwks.json`));
  return { jwks: cachedJwks, issuer };
}

export interface BearerTokenVerificationResult {
  ok: boolean;
  status: number;
  error?: string;
  auth?: VerifiedAuth;
}

export function extractBearerToken(authorizationHeader?: string): string | null {
  if (!authorizationHeader || typeof authorizationHeader !== 'string') return null;
  const match = authorizationHeader.match(/^Bearer\s+([A-Za-z0-9._\-]+)$/i);
  return match?.[1] || null;
}

/**
 * Verifies a Clerk session JWT from an Authorization Bearer header.
 * Never trusts unsigned JWTs, query params, or client-supplied ownerId fields.
 */
export async function verifyBearerIdToken(
  authorizationHeader?: string,
  opts?: {
    requireEmailVerified?: boolean;
    verifier?: (token: string) => Promise<{ uid: string; email?: string; email_verified?: boolean }>;
  },
): Promise<BearerTokenVerificationResult> {
  const token = extractBearerToken(authorizationHeader);
  if (!token) {
    return {
      ok: false,
      status: 401,
      error: 'Authentication required. Provide a valid Authorization: Bearer <Clerk session token> header.',
    };
  }

  try {
    let uid = '';
    let email: string | undefined;
    let isVerified = true;

    if (opts?.verifier) {
      const decoded = await opts.verifier(token);
      uid = typeof decoded?.uid === 'string' ? decoded.uid.trim() : '';
      email = typeof decoded?.email === 'string' ? decoded.email : undefined;
      isVerified = Boolean(decoded?.email_verified);
    } else {
      const { jwks, issuer } = getClerkVerifierConfig();
      const { payload } = await jwtVerify(token, jwks, issuer ? { issuer } : undefined);
      uid = typeof payload.sub === 'string' ? payload.sub.trim() : '';
      email = typeof payload.email === 'string' ? payload.email : undefined;
      // Clerk verifies email during sign-up; default session JWTs omit email_verified unless customized.
      isVerified = payload.email_verified !== false;
    }

    if (!uid) {
      return {
        ok: false,
        status: 401,
        error: 'Invalid Clerk session token: missing user identifier (sub).',
      };
    }

    const requireVerified = opts?.requireEmailVerified !== false;
    if (requireVerified && !isVerified) {
      return {
        ok: false,
        status: 403,
        error: 'Verified email address is required for protected knowledge and ingestion operations.',
      };
    }

    return {
      ok: true,
      status: 200,
      auth: {
        uid,
        email,
        emailVerified: isVerified,
      },
    };
  } catch (err) {
    return {
      ok: false,
      status: 401,
      error: `Invalid or expired Clerk session token: ${err instanceof Error ? err.message : 'verification failed'}.`,
    };
  }
}

/**
 * Express middleware enforcing verified Clerk session JWT auth on protected routes.
 * Rejects spoofed ownerId fields in body/query when they disagree with verified uid.
 */
export function requireClerkAuth(req: Request, res: Response, next: NextFunction): void {
  void verifyBearerIdToken(req.headers.authorization, { requireEmailVerified: true }).then((result) => {
    if (!result.ok || !result.auth) {
      res.status(result.status).json({ error: result.error || 'Unauthorized' });
      return;
    }

    const bodyOwner =
      req.body && typeof req.body === 'object' && 'ownerId' in req.body
        ? String((req.body as { ownerId?: unknown }).ownerId || '').trim()
        : '';
    const queryOwner =
      typeof req.query?.ownerId === 'string' ? req.query.ownerId.trim() : '';
    const suppliedOwner = bodyOwner || queryOwner;
    if (suppliedOwner && suppliedOwner !== result.auth.uid) {
      res.status(403).json({
        error: 'Owner mismatch: supplied ownerId does not match the authenticated Clerk user.',
      });
      return;
    }

    req.verifiedAuth = result.auth;
    next();
  });
}

/** @deprecated Use requireClerkAuth */
export const requireFirebaseAuth = requireClerkAuth;

/**
 * Express middleware that verifies Clerk JWT strictly when Authorization is supplied
 * or a non-guest ownerId is requested, and safely binds guest ownership for anonymous
 * local workspace sessions so AI chat, workflows, backtesting, and Pine tools work seamlessly.
 */
export function optionalClerkAuth(req: Request, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  const bodyOwner =
    req.body && typeof req.body === 'object' && 'ownerId' in req.body
      ? String((req.body as { ownerId?: unknown }).ownerId || '').trim()
      : '';
  const queryOwner =
    typeof req.query?.ownerId === 'string' ? req.query.ownerId.trim() : '';
  const suppliedOwner = bodyOwner || queryOwner;

  if (!authHeader && (!suppliedOwner || suppliedOwner === 'guest')) {
    req.verifiedAuth = {
      uid: 'guest',
      emailVerified: false,
    };
    next();
    return;
  }

  void verifyBearerIdToken(authHeader, { requireEmailVerified: true }).then((result) => {
    if (!result.ok || !result.auth) {
      res.status(result.status).json({ error: result.error || 'Unauthorized' });
      return;
    }
    if (suppliedOwner && suppliedOwner !== 'guest' && suppliedOwner !== result.auth.uid) {
      res.status(403).json({
        error: 'Owner mismatch: supplied ownerId does not match the authenticated Clerk user.',
      });
      return;
    }
    req.verifiedAuth = result.auth;
    next();
  });
}

/**
 * Verifies auth for /api/knowledge/analyze* routes:
 * - If Authorization header is present OR body.ownerId is non-guest, enforces verified Clerk session JWT
 *   and rejects spoofed mismatched ownerId with 401/403.
 * - Allows unauthenticated guest preview ONLY when no Authorization header and ownerId is absent/'guest'.
 */
export async function verifyOptionalAnalyzeRequestAuth(
  req: Pick<Request, 'headers' | 'body'>,
  opts?: { verifier?: (token: string) => Promise<{ uid: string; email?: string; email_verified?: boolean }> },
): Promise<{ ok: true; ownerId: string; isAuthenticated: boolean } | { ok: false; status: number; error: string }> {
  const authHeader = req.headers.authorization;
  const rawBodyOwner =
    req.body && typeof req.body === 'object' && 'ownerId' in req.body
      ? String((req.body as { ownerId?: unknown }).ownerId || '').trim()
      : '';

  if (!authHeader && (!rawBodyOwner || rawBodyOwner === 'guest')) {
    return { ok: true, ownerId: 'guest', isAuthenticated: false };
  }

  const verified = await verifyBearerIdToken(authHeader, {
    requireEmailVerified: true,
    verifier: opts?.verifier,
  });
  if (!verified.ok || !verified.auth) {
    return { ok: false, status: verified.status, error: verified.error || 'Unauthorized' };
  }

  if (rawBodyOwner && rawBodyOwner !== 'guest' && rawBodyOwner !== verified.auth.uid) {
    return {
      ok: false,
      status: 403,
      error: 'Owner mismatch: supplied ownerId does not match the authenticated Clerk user.',
    };
  }

  return { ok: true, ownerId: verified.auth.uid, isAuthenticated: true };
}
