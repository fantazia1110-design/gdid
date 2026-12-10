import { NextRequest, NextResponse } from 'next/server';
import { ZodError } from 'zod';
import { AccountingValidationError, AuthorizationError, UnitConversionError } from '@bravo/core';
import { TenantIsolationError } from '@bravo/db';
import { seedAll } from '@bravo/db/seed';
import {
  DomainError,
  inferRealtimeModule,
  invalidateTenantDashboardCache,
  publishRealtimeEvent,
  verifySession,
  type AuthContext,
  type PaginationInput,
} from '@bravo/services';
import {
  applyRateLimitHeaders,
  checkIpCeiling,
  checkLoginRateLimit,
  checkUserRateLimit,
  type RateLimitResult,
} from './rate-limit';

export const SESSION_COOKIE_NAME = 'bravo_session';
export const SESSION_HEADER_NAME = 'x-bravo-session';
export const WORLD_HEADER_NAME = 'x-bravo-world';
export const DEVICE_HEADER_NAME = 'x-bravo-device';

export type IndustrialWorldCode = 'detergents' | 'cosmetics' | 'perfumes';
const VALID_WORLDS = new Set<string>(['detergents', 'cosmetics', 'perfumes']);

const MUTATING_METHODS = new Set(['POST', 'PATCH', 'PUT', 'DELETE']);
interface ReqMeta {
  tenantSlug?: string;
  userId?: string;
  fullName?: string;
  deviceId?: string | null;
  department?: IndustrialWorldCode;
  rl?: RateLimitResult;
}
const reqMetaMap = new WeakMap<NextRequest, ReqMeta>();

function setReqMeta(req: NextRequest, patch: Partial<ReqMeta>) {
  const prev = reqMetaMap.get(req) ?? {};
  reqMetaMap.set(req, { ...prev, ...patch });
}

export { checkLoginRateLimit, applyRateLimitHeaders };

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

/**
 * Extracts standard pagination & search query parameters (`page`, `limit`, `q`/`search`, `cursor`).
 */
export function extractPaginationParams(req: NextRequest): PaginationInput {
  const sp = req.nextUrl.searchParams;
  return {
    page: sp.get('page'),
    limit: sp.get('limit'),
    search: sp.get('q') ?? sp.get('search'),
    cursor: sp.get('cursor'),
  };
}

/**
 * Backward-compatible IP rate check helper using the bounded LRU/Redis store.
 */
export async function checkRateLimit(req: NextRequest, maxPerMin = 3000): Promise<boolean> {
  const res = await checkIpCeiling(req, maxPerMin);
  setReqMeta(req, { rl: res });
  return res.allowed;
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

  // 1. Generous per-IP anti-DDoS ceiling (supports 100+ staff sharing one factory NAT IP)
  const ipRl = await checkIpCeiling(req);
  setReqMeta(req, { rl: ipRl });
  if (!ipRl.allowed) {
    throw new DomainError('RATE_LIMITED', 'Too many requests from this network. Please retry shortly.', 429, {
      retryAfterSec: ipRl.retryAfterSec,
    });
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

  // 2. Fair per-user rate limit (`tenantSlug:userId`)
  const userRl = await checkUserRateLimit(session.tenantSlug, session.userId);
  const clientDeviceId = req.headers.get(DEVICE_HEADER_NAME)?.trim() || session.deviceId || null;
  setReqMeta(req, {
    tenantSlug: session.tenantSlug,
    userId: session.userId,
    fullName: session.fullName,
    deviceId: clientDeviceId,
    department: extractDepartmentScope(req),
    rl: userRl,
  });
  if (!userRl.allowed) {
    throw new DomainError('RATE_LIMITED', 'Too many requests. Please slow down and try again shortly.', 429, {
      retryAfterSec: userRl.retryAfterSec,
    });
  }

  return { ...session, deviceId: clientDeviceId ?? session.deviceId, rawToken: token };
}

export function handleApiError(err: unknown, rl?: RateLimitResult): NextResponse {
  let res: NextResponse;
  if (err instanceof ZodError) {
    res = NextResponse.json(
      {
        error: {
          code: 'VALIDATION_ERROR',
          message: err.errors.map((e) => `${e.path.join('.') || 'field'}: ${e.message}`).join(' | '),
          issues: err.errors,
        },
      },
      { status: 400 }
    );
  } else if (err instanceof DomainError) {
    res = NextResponse.json(
      { error: { code: err.code, message: err.message, details: err.details } },
      { status: err.statusCode }
    );
  } else if (err instanceof AuthorizationError || err instanceof TenantIsolationError) {
    res = NextResponse.json(
      { error: { code: err.code, message: err.message } },
      { status: 403 }
    );
  } else if (err instanceof AccountingValidationError || err instanceof UnitConversionError) {
    res = NextResponse.json(
      { error: { code: err.code, message: err.message } },
      { status: 400 }
    );
  } else {
    const msg = err instanceof Error ? err.message : 'Unexpected server error';
    console.error('[BRAVO API Error]', err);
    res = NextResponse.json({ error: { code: 'INTERNAL_ERROR', message: msg } }, { status: 500 });
  }
  applyRateLimitHeaders(res, rl);
  return res;
}

export function withApi(
  handler: (req: NextRequest, context: { params: Promise<Record<string, string>> }) => Promise<NextResponse>
) {
  return async (req: NextRequest, context: { params: Promise<Record<string, string>> }) => {
    try {
      const res = await handler(req, context);
      const meta = reqMetaMap.get(req);
      if (meta?.rl) {
        applyRateLimitHeaders(res, meta.rl);
      }
      // Keep dashboard cache immediately fresh AND broadcast tenant-isolated SSE updates after any successful mutation
      if (
        meta?.tenantSlug &&
        res.status < 400 &&
        MUTATING_METHODS.has(req.method.toUpperCase()) &&
        req.nextUrl.pathname !== '/api/v1/auth'
      ) {
        invalidateTenantDashboardCache(meta.tenantSlug);
        const p = req.nextUrl.pathname;
        if (p !== '/api/v1/realtime' && p !== '/api/v1/network' && p !== '/api/v1/licenses/offline') {
          const mod = inferRealtimeModule(p);
          publishRealtimeEvent({
            tenantSlug: meta.tenantSlug,
            type: mod === 'sync' ? 'sync' : 'mutation',
            module: mod,
            method: req.method.toUpperCase(),
            department: meta.department ?? null,
            actorUserId: meta.userId,
            actorName: meta.fullName,
            deviceId: meta.deviceId ?? null,
          });
        }
      }
      return res;
    } catch (err) {
      return handleApiError(err, reqMetaMap.get(req)?.rl);
    }
  };
}
