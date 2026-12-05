import { NextResponse } from 'next/server';
import { loginSchema } from '@bravo/core';
import { login, logout, switchSuperAdminTenant, getTenantActiveLicenseStatus } from '@bravo/services';
import { getDbManager } from '@bravo/db';
import {
  SESSION_COOKIE_NAME,
  checkRateLimit,
  ensureBootstrapped,
  extractToken,
  requireAuth,
  withApi,
} from '@/lib/api-helpers';

export const GET = withApi(async (req) => {
  const ctx = await requireAuth(req);
  const license = await getTenantActiveLicenseStatus(ctx.tenantSlug);
  let availableTenants: { id: string; slug: string; company_name: string; status: string }[] = [];
  if (ctx.isSuperAdmin) {
    const central = await getDbManager().getCentral();
    availableTenants = await central.queryRaw(
      'SELECT id, slug, company_name, status FROM public.tenants ORDER BY created_at ASC'
    );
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
  });
});

export const POST = withApi(async (req) => {
  await ensureBootstrapped();
  if (!checkRateLimit(req, 60)) {
    return NextResponse.json({ error: { code: 'RATE_LIMITED', message: 'Too many login attempts.' } }, { status: 429 });
  }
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

  const parsed = loginSchema.parse(body);
  const result = await login(parsed);
  let availableTenants: { id: string; slug: string; company_name: string; status: string }[] = [];
  if (result.user.isSuperAdmin) {
    const central = await getDbManager().getCentral();
    availableTenants = await central.queryRaw(
      'SELECT id, slug, company_name, status FROM public.tenants ORDER BY created_at ASC'
    );
  }
  const res = NextResponse.json({ ...result, availableTenants });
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
