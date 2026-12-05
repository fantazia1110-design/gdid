import { NextRequest, NextResponse } from 'next/server';
import { ZodError } from 'zod';
import { AccountingValidationError, AuthorizationError, UnitConversionError } from '@bravo/core';
import { TenantIsolationError } from '@bravo/db';
import { seedAll } from '@bravo/db/seed';
import { DomainError, verifySession, type AuthContext } from '@bravo/services';

export const SESSION_COOKIE_NAME = 'bravo_session';
export const SESSION_HEADER_NAME = 'x-bravo-session';
export const WORLD_HEADER_NAME = 'x-bravo-world';

export type IndustrialWorldCode = 'detergents' | 'cosmetics' | 'perfumes';
const VALID_WORLDS = new Set<string>(['detergents', 'cosmetics', 'perfumes']);

/**
 * Resolves active industrial world scope (`detergents` | `cosmetics` | `perfumes`).
 * Honors explicit `?scope=all` bypass (used exclusively by the 3-World Gateway).
 * When `X-Bravo-World` is set, accidental `?department=all` from views never leaks other worlds.
 */
export function extractDepartmentScope(req: NextRequest): IndustrialWorldCode | undefined {
  const sp = req.nextUrl.searchParams;
  if (sp.get('scope') === 'all') return undefined;
  const hDept = req.headers.get(WORLD_HEADER_NAME)?.trim().toLowerCase();
  if (hDept && VALID_WORLDS.has(hDept)) return hDept as IndustrialWorldCode;
  const qDept = sp.get('department')?.trim().toLowerCase();
  if (qDept && VALID_WORLDS.has(qDept)) return qDept as IndustrialWorldCode;
  return undefined;
}

// Simple in-memory sliding-window Rate Limiter per IP + route bucket
const rateBuckets = new Map<string, { count: number; resetAt: number }>();

export function checkRateLimit(req: NextRequest, maxPerMin = 300): boolean {
  const ip =
    req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    req.headers.get('x-real-ip') ||
    'local';
  const key = `${ip}:${Math.floor(Date.now() / 60000)}`;
  const now = Date.now();
  const entry = rateBuckets.get(key);
  if (!entry || entry.resetAt < now) {
    if (rateBuckets.size > 5000) rateBuckets.clear();
    rateBuckets.set(key, { count: 1, resetAt: now + 60000 });
    return true;
  }
  entry.count += 1;
  return entry.count <= maxPerMin;
}

const g = globalThis as unknown as { __bravoBootstrapped?: Promise<void> };

export async function ensureBootstrapped(): Promise<void> {
  if (!g.__bravoBootstrapped) {
    g.__bravoBootstrapped = seedAll().catch((err) => {
      g.__bravoBootstrapped = undefined;
      throw err;
    });
  }
  await g.__bravoBootstrapped;
}

export function extractToken(req: NextRequest): string | null {
  // 1. App-specific custom header (never intercepted or stripped by HTTPS preview proxies)
  const custom = req.headers.get(SESSION_HEADER_NAME)?.trim();
  if (custom) return custom;

  // 2. Standard Authorization: Bearer (API / Desktop / Mobile clients)
  const auth = req.headers.get('authorization');
  if (auth && auth.toLowerCase().startsWith('bearer ')) {
    const bearer = auth.slice(7).trim();
    if (bearer) return bearer;
  }

  // 3. HttpOnly session cookie (first-party & CHIPS partitioned contexts)
  return req.cookies.get(SESSION_COOKIE_NAME)?.value ?? null;
}

export async function requireAuth(req: NextRequest): Promise<
  AuthContext & { companyName: string; baseCurrency: string; language: string; numeralStyle: string; rawToken: string }
> {
  await ensureBootstrapped();
  if (!checkRateLimit(req)) {
    throw new DomainError('RATE_LIMITED', 'Too many requests. Please slow down and try again shortly.', 429);
  }
  const token = extractToken(req);
  if (!token) {
    if (req.nextUrl.pathname !== '/api/v1/auth') {
      console.warn('[BRAVO 401 no_token]', req.method, req.nextUrl.pathname, {
        headers: Array.from(req.headers.keys()),
      });
    }
    throw new DomainError('UNAUTHORIZED', 'Authentication required. Please sign in.', 401);
  }
  const session = await verifySession(token);
  if (!session) {
    console.warn('[BRAVO 401 invalid_session]', req.method, req.nextUrl.pathname, {
      viaCustom: Boolean(req.headers.get(SESSION_HEADER_NAME)),
      viaAuth: Boolean(req.headers.get('authorization')),
      viaCookie: Boolean(req.cookies.get(SESSION_COOKIE_NAME)?.value),
    });
    throw new DomainError('UNAUTHORIZED', 'Session expired or revoked. Please sign in again.', 401);
  }
  return { ...session, rawToken: token };
}

export function handleApiError(err: unknown): NextResponse {
  if (err instanceof ZodError) {
    return NextResponse.json(
      {
        error: {
          code: 'VALIDATION_ERROR',
          message: err.errors.map((e) => `${e.path.join('.') || 'field'}: ${e.message}`).join(' | '),
          issues: err.errors,
        },
      },
      { status: 400 }
    );
  }
  if (err instanceof DomainError) {
    return NextResponse.json(
      { error: { code: err.code, message: err.message, details: err.details } },
      { status: err.statusCode }
    );
  }
  if (err instanceof AuthorizationError || err instanceof TenantIsolationError) {
    return NextResponse.json(
      { error: { code: err.code, message: err.message } },
      { status: 403 }
    );
  }
  if (err instanceof AccountingValidationError || err instanceof UnitConversionError) {
    return NextResponse.json(
      { error: { code: err.code, message: err.message } },
      { status: 400 }
    );
  }
  const msg = err instanceof Error ? err.message : 'Unexpected server error';
  console.error('[BRAVO API Error]', err);
  return NextResponse.json({ error: { code: 'INTERNAL_ERROR', message: msg } }, { status: 500 });
}

export function withApi(
  handler: (req: NextRequest, context: { params: Promise<Record<string, string>> }) => Promise<NextResponse>
) {
  return async (req: NextRequest, context: { params: Promise<Record<string, string>> }) => {
    try {
      return await handler(req, context);
    } catch (err) {
      return handleApiError(err);
    }
  };
}
