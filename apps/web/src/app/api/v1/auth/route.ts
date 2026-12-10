import { NextResponse } from 'next/server';
import { loginSchema } from '@bravo/core';
import { login, logout, switchSuperAdminTenant, getTenantActiveLicenseStatus } from '@bravo/services';
import { getDbManager } from '@bravo/db';
import {
  SESSION_COOKIE_NAME,
  applyRateLimitHeaders,
  checkLoginRateLimit,
  ensureBootstrapped,
  extractToken,
  requireAuth,
  withApi,
} from '@/lib/api-helpers';

async function loadSuperAdminTenantOptions(activeSlug: string) {
  const central = await getDbManager().getCentral();
  const [countRows, rows] = await Promise.all([
    central.queryRaw<{ c: string }>('SELECT COUNT(*)::text AS c FROM public.tenants'),
    central.queryRaw<{ id: string; slug: string; company_name: string; status: string }>(
      `SELECT id, slug, company_name, status FROM public.tenants
       ORDER BY (CASE WHEN slug = $1 THEN 0 ELSE 1 END), created_at ASC
       LIMIT 100`,
      [activeSlug]
    ),
  ]);
  return {
    availableTenants: rows,
    totalTenants: Number(countRows[0]?.c ?? rows.length),
  };
}

export const GET = withApi(async (req) => {
  const ctx = await requireAuth(req);
  const license = await getTenantActiveLicenseStatus(ctx.tenantSlug);
  let availableTenants: { id: string; slug: string; company_name: string; status: string }[] = [];
  let totalTenants = 1;
  if (ctx.isSuperAdmin) {
    const tInfo = await loadSuperAdminTenantOptions(ctx.tenantSlug);
    availableTenants = tInfo.availableTenants;
    totalTenants = tInfo.totalTenants;
  }
  return NextResponse.json({
    user: {
      id: ctx.userId,
      email: ctx.email,
      fullName: ctx.fullName,
      roleCode: ctx.roleCode,
      isSuperAdmin: ctx.isSuperAdmin,
      tenantSlug: ctx.tenantSlug,
      tenantId: ctx.tenantId,
      companyName: ctx.companyName,
      baseCurrency: ctx.baseCurrency,
      language: ctx.language,
      numeralStyle: ctx.numeralStyle,
    },
    license,
    availableTenants,
    totalTenants,
  });
});

export const POST = withApi(async (req) => {
  await ensureBootstrapped();
  const body = await req.json();

  const host = req.headers.get('x-forwarded-host') || req.headers.get('host') || '';
  const isHttps =
    req.headers.get('x-forwarded-proto')?.split(',')[0]?.trim() === 'https' ||
    req.nextUrl.protocol === 'https:' ||
    host.endsWith('.e2b.app');

  if (body?.action === 'logout') {
    const tok = extractToken(req);
    if (tok) await logout(tok);
    const res = NextResponse.json({ ok: true });
    res.cookies.set(SESSION_COOKIE_NAME, '', {
      httpOnly: true,
      sameSite: isHttps ? 'none' : 'lax',
      secure: isHttps,
      partitioned: isHttps,
      path: '/',
      maxAge: 0,
    });
    return res;
  }

  if (body?.action === 'switch_tenant') {
    const ctx = await requireAuth(req);
    const switched = await switchSuperAdminTenant(ctx.rawToken, String(body.tenantSlug || ''));
    return NextResponse.json(switched);
  }

  // Dual-bucket rate limit: generous per-IP (300/min for factory NAT shift-starts) + strict per-account+IP (25/min)
  const rawEmail = typeof body?.email === 'string' ? body.email : undefined;
  const loginRl = await checkLoginRateLimit(req, rawEmail);
  if (!loginRl.allowed) {
    const denied = NextResponse.json(
      { error: { code: 'RATE_LIMITED', message: 'Too many login attempts. Please wait a moment and try again.' } },
      { status: 429 }
    );
    applyRateLimitHeaders(denied, loginRl);
    return denied;
  }

  const parsed = loginSchema.parse(body);
  const result = await login(parsed);
  let availableTenants: { id: string; slug: string; company_name: string; status: string }[] = [];
  let totalTenants = 1;
  if (result.user.isSuperAdmin) {
    const tInfo = await loadSuperAdminTenantOptions(result.user.tenantSlug);
    availableTenants = tInfo.availableTenants;
    totalTenants = tInfo.totalTenants;
  }
  const res = NextResponse.json({ ...result, availableTenants, totalTenants });
  applyRateLimitHeaders(res, loginRl);
  res.cookies.set(SESSION_COOKIE_NAME, result.token, {
    httpOnly: true,
    sameSite: isHttps ? 'none' : 'lax',
    path: '/',
    maxAge: 24 * 60 * 60,
    secure: isHttps,
    partitioned: isHttps,
  });
  return res;
});
