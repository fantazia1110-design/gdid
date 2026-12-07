import {
  generateUuid,
  hashPasswordAsync,
  randomToken,
  sha256Hex,
  signHmacToken,
  verifyHmacToken,
  verifyPasswordAsync,
  verifySignedLicense,
  type PermissionMatrix,
  type SignedLicenseToken,
} from '@bravo/core';
import { getDbManager, getPlatformKeyring, type MultiTenantDbManager } from '@bravo/db';
import {
  getLicenseCache,
  getSessionCache,
  invalidateLicenseCache,
  invalidateSessionByTokenHash,
  invalidateTenantSessionCache,
} from './cache';
import { DomainError, type AuthContext, recordAudit, requirePerm, openVerifiedTenant } from './context';

export interface LoginInput {
  email: string;
  password: string;
  tenantSlug?: string;
  deviceName?: string;
  deviceFingerprint?: string;
  platform?: 'web' | 'windows' | 'android' | 'ios' | 'ipados';
}

export interface SessionTokenPayload {
  sid: string;
  kind: 'central' | 'tenant';
  uid: string;
  tenantSlug: string;
  exp: number;
}

export async function login(input: LoginInput, manager: MultiTenantDbManager = getDbManager()) {
  const email = input.email.trim().toLowerCase();
  const keyring = getPlatformKeyring(manager.getBaseDataDir());
  const central = await manager.getCentral();

  // 1. Check Central Platform Super Admin first
  const admins = await central.queryRaw<{
    id: string; email: string; password_hash: string; full_name: string; role: string; is_active: boolean;
  }>('SELECT * FROM public.central_admins WHERE email = $1', [email]);

  if (admins.length > 0 && !input.tenantSlug) {
    const admin = admins[0];
    if (!admin.is_active) throw new DomainError('ACCOUNT_DISABLED', 'Account is disabled', 403);
    if (!(await verifyPasswordAsync(input.password, admin.password_hash))) {
      throw new DomainError('INVALID_CREDENTIALS', 'Invalid email or password', 401);
    }

    const defaultTenant = await central.queryRaw<{ id: string; slug: string; company_name: string; base_currency: string }>(
      `SELECT id, slug, company_name, base_currency FROM public.tenants WHERE status = 'active' ORDER BY created_at ASC LIMIT 1`
    );
    const activeSlug = defaultTenant[0]?.slug ?? 'bravo-elite';
    const sessionId = generateUuid();
    const rawSecret = randomToken(24);
    const ttlMs = 24 * 60 * 60 * 1000;
    const expiresAt = new Date(Date.now() + ttlMs);

    const token = signHmacToken(
      { sid: sessionId, nonce: rawSecret, kind: 'central', uid: admin.id, tenantSlug: activeSlug, exp: expiresAt.getTime() },
      keyring.sessionSecret
    );

    await central.queryRaw(
      `INSERT INTO public.central_sessions (id, admin_id, token_hash, active_tenant_slug, device_name, expires_at)
       VALUES ($1,$2,$3,$4,$5,$6)`,
      [sessionId, admin.id, sha256Hex(token), activeSlug, input.deviceName || 'Web Browser', expiresAt.toISOString()]
    );

    const licenseInfo = await getTenantActiveLicenseStatus(activeSlug, manager);

    return {
      token,
      expiresAt: expiresAt.toISOString(),
      user: {
        id: admin.id,
        email: admin.email,
        fullName: admin.full_name,
        roleCode: 'super_admin',
        isSuperAdmin: true,
        tenantSlug: activeSlug,
        tenantId: defaultTenant[0]?.id ?? '',
        companyName: defaultTenant[0]?.company_name ?? 'BRAVO Platform',
        baseCurrency: defaultTenant[0]?.base_currency ?? 'EGP',
        language: 'ar',
        numeralStyle: 'western',
      },
      license: licenseInfo,
    };
  }

  // 2. Resolve tenant (either explicitly specified or auto-discovered via licensed_seats)
  let slug = input.tenantSlug?.trim().toLowerCase();
  if (!slug) {
    const seatMatch = await central.queryRaw<{ slug: string }>(
      `SELECT t.slug FROM public.licensed_seats s
       JOIN public.tenants t ON t.id = s.tenant_id
       WHERE LOWER(s.user_email) = $1 AND s.status = 'active' LIMIT 1`,
      [email]
    );
    slug = seatMatch[0]?.slug;
  }
  if (!slug) {
    // Allow super admin even if tenantSlug explicitly passed
    if (admins.length > 0) {
      throw new DomainError('INVALID_CREDENTIALS', 'Invalid email or password', 401);
    }
    throw new DomainError('INVALID_CREDENTIALS', 'Invalid email, password, or company code', 401);
  }

  const tenantRows = await central.queryRaw<{
    id: string; slug: string; company_name: string; base_currency: string; status: string;
  }>('SELECT id, slug, company_name, base_currency, status FROM public.tenants WHERE slug = $1', [slug]);
  const tenant = tenantRows[0];
  if (!tenant) throw new DomainError('TENANT_NOT_FOUND', 'Company not found', 404);
  if (tenant.status === 'suspended') {
    throw new DomainError('TENANT_SUSPENDED', 'Company subscription is suspended. Customer data remains preserved.', 403);
  }

  // Super admin switching directly into a tenant on login
  if (admins.length > 0 && (await verifyPasswordAsync(input.password, admins[0].password_hash))) {
    const admin = admins[0];
    const sessionId = generateUuid();
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
    const token = signHmacToken(
      { sid: sessionId, nonce: randomToken(24), kind: 'central', uid: admin.id, tenantSlug: tenant.slug, exp: expiresAt.getTime() },
      keyring.sessionSecret
    );
    await central.queryRaw(
      `INSERT INTO public.central_sessions (id, admin_id, token_hash, active_tenant_slug, device_name, expires_at)
       VALUES ($1,$2,$3,$4,$5,$6)`,
      [sessionId, admin.id, sha256Hex(token), tenant.slug, input.deviceName || 'Web Browser', expiresAt.toISOString()]
    );
    return {
      token,
      expiresAt: expiresAt.toISOString(),
      user: {
        id: admin.id,
        email: admin.email,
        fullName: admin.full_name,
        roleCode: 'super_admin',
        isSuperAdmin: true,
        tenantSlug: tenant.slug,
        tenantId: tenant.id,
        companyName: tenant.company_name,
        baseCurrency: tenant.base_currency,
        language: 'ar',
        numeralStyle: 'western',
      },
      license: await getTenantActiveLicenseStatus(tenant.slug, manager),
    };
  }

  const conn = await manager.getTenant(tenant.slug);
  const userRows = await conn.queryRaw<{
    id: string; email: string; password_hash: string; full_name: string; role_code: string;
    is_active: boolean; seat_active: boolean; language: string; numeral_style: string;
  }>('SELECT * FROM public.users WHERE email = $1', [email]);
  const user = userRows[0];
  if (!user || !(await verifyPasswordAsync(input.password, user.password_hash))) {
    throw new DomainError('INVALID_CREDENTIALS', 'Invalid email or password', 401);
  }
  if (!user.is_active || !user.seat_active) {
    throw new DomainError('SEAT_INACTIVE', 'User account is disabled or does not hold an active licensed seat.', 403);
  }

  // Enforce single active session policy if enabled in Security Engine
  const policyRows = await conn.queryRaw<{ value_json: string; enabled: boolean }>(
    `SELECT value_json, enabled FROM public.settings WHERE engine = 'security_backup' AND key = 'preventAccountSharing' AND section_scope = 'global'`
  );
  const preventSharing = policyRows[0]?.enabled && JSON.parse(policyRows[0].value_json) === true;
  if (preventSharing) {
    await conn.queryRaw(
      `UPDATE public.user_sessions SET revoked_at = NOW() WHERE user_id = $1 AND revoked_at IS NULL`,
      [user.id]
    );
    invalidateTenantSessionCache(tenant.slug);
  }

  const fingerprint = input.deviceFingerprint || `web-${sha256Hex(email).slice(0, 10)}`;
  const deviceName = input.deviceName || 'Web Browser';
  const platform = input.platform || 'web';

  // Register/update device in Central DB
  const existingDev = await central.queryRaw<{ id: string; is_blocked: boolean }>(
    `SELECT id, is_blocked FROM public.devices WHERE tenant_id = $1 AND device_fingerprint = $2`,
    [tenant.id, fingerprint]
  );
  if (existingDev[0]?.is_blocked) {
    throw new DomainError('DEVICE_BLOCKED', 'This device has been blocked by administration.', 403);
  }
  if (existingDev.length === 0) {
    await central.queryRaw(
      `INSERT INTO public.devices (id, tenant_id, device_fingerprint, device_name, platform, app_version, last_seen_at)
       VALUES ($1,$2,$3,$4,$5,'2027.1.0',NOW())`,
      [generateUuid(), tenant.id, fingerprint, deviceName, platform]
    );
  } else {
    await central.queryRaw(`UPDATE public.devices SET last_seen_at = NOW() WHERE id = $1`, [existingDev[0].id]);
  }

  const sessionId = generateUuid();
  const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
  const token = signHmacToken(
    { sid: sessionId, nonce: randomToken(24), kind: 'tenant', uid: user.id, tenantSlug: tenant.slug, exp: expiresAt.getTime() },
    keyring.sessionSecret
  );

  await conn.queryRaw(
    `INSERT INTO public.user_sessions (id, user_id, token_hash, device_fingerprint, device_name, platform, expires_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7)`,
    [sessionId, user.id, sha256Hex(token), fingerprint, deviceName, platform, expiresAt.toISOString()]
  );
  await conn.queryRaw(`UPDATE public.users SET last_login_at = NOW() WHERE id = $1`, [user.id]);
  await recordAudit(conn, { userId: user.id, email: user.email, deviceId: fingerprint }, {
    action: 'USER_LOGIN', module: 'users', entityType: 'user_session', entityId: sessionId, after: { deviceName, platform },
  });

  return {
    token,
    expiresAt: expiresAt.toISOString(),
    user: {
      id: user.id,
      email: user.email,
      fullName: user.full_name,
      roleCode: user.role_code,
      isSuperAdmin: false,
      tenantSlug: tenant.slug,
      tenantId: tenant.id,
      companyName: tenant.company_name,
      baseCurrency: tenant.base_currency,
      language: user.language,
      numeralStyle: user.numeral_style,
    },
    license: await getTenantActiveLicenseStatus(tenant.slug, manager),
  };
}

export async function verifySession(
  token: string | null | undefined,
  manager: MultiTenantDbManager = getDbManager()
): Promise<(AuthContext & { companyName: string; baseCurrency: string; language: string; numeralStyle: string }) | null> {
  if (!token) return null;
  const dataDir = manager.getBaseDataDir();
  const keyring = getPlatformKeyring(dataDir);
  const payload = verifyHmacToken<SessionTokenPayload>(token, keyring.sessionSecret);
  if (!payload || payload.exp < Date.now()) return null;

  const tokenHash = sha256Hex(token);
  const cacheKey = `${dataDir}:${tokenHash}`;
  const sessionCache = getSessionCache();
  const cached = sessionCache.get(cacheKey) as
    | (AuthContext & { companyName: string; baseCurrency: string; language: string; numeralStyle: string })
    | undefined;
  if (cached) return cached;

  const central = await manager.getCentral();

  if (payload.kind === 'central') {
    const rows = await central.queryRaw<{
      admin_id: string; active_tenant_slug: string | null; email: string; full_name: string; is_active: boolean;
    }>(
      `SELECT s.admin_id, s.active_tenant_slug, a.email, a.full_name, a.is_active
       FROM public.central_sessions s
       JOIN public.central_admins a ON a.id = s.admin_id
       WHERE s.id = $1 AND s.token_hash = $2 AND s.revoked_at IS NULL AND s.expires_at > NOW()`,
      [payload.sid, tokenHash]
    );
    const row = rows[0];
    if (!row || !row.is_active) return null;
    const slug = row.active_tenant_slug || payload.tenantSlug || 'bravo-elite';
    const tRows = await central.queryRaw<{ id: string; slug: string; company_name: string; base_currency: string }>(
      'SELECT id, slug, company_name, base_currency FROM public.tenants WHERE slug = $1',
      [slug]
    );
    const tenant = tRows[0];
    const resolved = {
      userId: row.admin_id,
      email: row.email,
      fullName: row.full_name,
      roleCode: 'super_admin',
      isSuperAdmin: true,
      tenantSlug: tenant?.slug ?? slug,
      tenantId: tenant?.id ?? '',
      companyName: tenant?.company_name ?? 'BRAVO Platform',
      baseCurrency: tenant?.base_currency ?? 'EGP',
      language: 'ar',
      numeralStyle: 'western',
      deviceId: 'central-admin',
    };
    const remainingMs = Math.max(0, payload.exp - Date.now());
    const cfgTtl = sessionCache.stats().defaultTtlMs;
    if (cfgTtl > 0) {
      sessionCache.set(cacheKey, resolved, Math.min(cfgTtl, remainingMs), `tenant:${resolved.tenantSlug}`);
    }
    return resolved;
  }

  const tRows = await central.queryRaw<{ id: string; slug: string; company_name: string; base_currency: string; status: string }>(
    'SELECT id, slug, company_name, base_currency, status FROM public.tenants WHERE slug = $1',
    [payload.tenantSlug]
  );
  const tenant = tRows[0];
  if (!tenant || tenant.status === 'suspended') return null;

  const conn = await manager.getTenant(tenant.slug);
  const rows = await conn.queryRaw<{
    user_id: string; device_fingerprint: string; email: string; full_name: string; role_code: string;
    is_active: boolean; seat_active: boolean; language: string; numeral_style: string; permissions_json: string | null;
  }>(
    `SELECT s.user_id, s.device_fingerprint, u.email, u.full_name, u.role_code,
            u.is_active, u.seat_active, u.language, u.numeral_style, r.permissions_json
     FROM public.user_sessions s
     JOIN public.users u ON u.id = s.user_id
     LEFT JOIN public.roles r ON r.code = u.role_code
     WHERE s.id = $1 AND s.token_hash = $2 AND s.revoked_at IS NULL AND s.expires_at > NOW()`,
    [payload.sid, tokenHash]
  );
  const u = rows[0];
  if (!u || !u.is_active || !u.seat_active) return null;

  const resolved = {
    userId: u.user_id,
    email: u.email,
    fullName: u.full_name,
    roleCode: u.role_code,
    isSuperAdmin: false,
    tenantSlug: tenant.slug,
    tenantId: tenant.id,
    companyName: tenant.company_name,
    baseCurrency: tenant.base_currency,
    language: u.language,
    numeralStyle: u.numeral_style,
    deviceId: u.device_fingerprint,
    customPermissions: u.permissions_json ? (JSON.parse(u.permissions_json) as PermissionMatrix) : null,
  };
  const remainingMs = Math.max(0, payload.exp - Date.now());
  const cfgTtl = sessionCache.stats().defaultTtlMs;
  if (cfgTtl > 0) {
    sessionCache.set(cacheKey, resolved, Math.min(cfgTtl, remainingMs), `tenant:${tenant.slug}`);
  }
  return resolved;
}

export async function switchSuperAdminTenant(
  token: string,
  targetSlug: string,
  manager: MultiTenantDbManager = getDbManager()
) {
  const dataDir = manager.getBaseDataDir();
  const keyring = getPlatformKeyring(dataDir);
  const payload = verifyHmacToken<SessionTokenPayload>(token, keyring.sessionSecret);
  if (!payload || payload.kind !== 'central') {
    throw new DomainError('FORBIDDEN', 'Only Platform Super Admin can switch between tenant databases.', 403);
  }
  const central = await manager.getCentral();
  const rows = await central.queryRaw<{ id: string; slug: string; company_name: string; base_currency: string }>(
    'SELECT id, slug, company_name, base_currency FROM public.tenants WHERE slug = $1',
    [targetSlug.trim().toLowerCase()]
  );
  if (!rows[0]) throw new DomainError('TENANT_NOT_FOUND', 'Target tenant not found', 404);
  await central.queryRaw(
    'UPDATE public.central_sessions SET active_tenant_slug = $1 WHERE id = $2',
    [rows[0].slug, payload.sid]
  );
  invalidateSessionByTokenHash(sha256Hex(token), dataDir);
  return {
    tenant: rows[0],
    license: await getTenantActiveLicenseStatus(rows[0].slug, manager),
  };
}

export async function logout(token: string, manager: MultiTenantDbManager = getDbManager()): Promise<void> {
  const dataDir = manager.getBaseDataDir();
  const keyring = getPlatformKeyring(dataDir);
  const payload = verifyHmacToken<SessionTokenPayload>(token, keyring.sessionSecret);
  invalidateSessionByTokenHash(sha256Hex(token), dataDir);
  if (!payload) return;
  if (payload.kind === 'central') {
    const central = await manager.getCentral();
    await central.queryRaw('UPDATE public.central_sessions SET revoked_at = NOW() WHERE id = $1', [payload.sid]);
  } else {
    const conn = await manager.getTenant(payload.tenantSlug);
    await conn.queryRaw('UPDATE public.user_sessions SET revoked_at = NOW() WHERE id = $1', [payload.sid]);
  }
}

export async function getTenantActiveLicenseStatus(
  tenantSlug: string,
  manager: MultiTenantDbManager = getDbManager()
) {
  const dataDir = manager.getBaseDataDir();
  const cacheKey = `${dataDir}:${tenantSlug}`;
  return getLicenseCache().getOrSet(
    cacheKey,
    async () => {
      const central = await manager.getCentral();
      const keyring = getPlatformKeyring(dataDir);
      const [rows, activeSeats] = await Promise.all([
        central.queryRaw<{
          license_key: string; payload_json: string; signature_b64: string; revoked_at: string | null; sale_type: string; seat_limit: number;
        }>(
          `SELECT l.license_key, l.payload_json, l.signature_b64, l.revoked_at, l.sale_type, l.seat_limit
           FROM public.licenses l
           JOIN public.tenants t ON t.id = l.tenant_id
           WHERE t.slug = $1 AND l.revoked_at IS NULL
           ORDER BY l.issued_at DESC LIMIT 1`,
          [tenantSlug]
        ),
        central.queryRaw<{ count: string }>(
          `SELECT COUNT(*)::text AS count FROM public.licensed_seats s
           JOIN public.tenants t ON t.id = s.tenant_id
           WHERE t.slug = $1 AND s.status = 'active'`,
          [tenantSlug]
        ),
      ]);
      if (!rows[0]) return null;
      const token: SignedLicenseToken = {
        payload: JSON.parse(rows[0].payload_json),
        signatureB64: rows[0].signature_b64,
      };
      const verification = verifySignedLicense(token, {
        publicKeyPem: keyring.licensePublicKeyPem,
        isOnline: true,
        isRevoked: Boolean(rows[0].revoked_at),
      });
      return {
        licenseKey: rows[0].license_key,
        saleType: rows[0].sale_type,
        seatLimit: rows[0].seat_limit,
        usedSeats: Number(activeSeats[0]?.count ?? 0),
        token,
        verification,
      };
    },
    { tag: `tenant:${tenantSlug}` }
  ) as Promise<{
    licenseKey: string;
    saleType: string;
    seatLimit: number;
    usedSeats: number;
    token: SignedLicenseToken;
    verification: ReturnType<typeof verifySignedLicense>;
  } | null>;
}

/**
 * Tenant-level User & Role Management with HARD PAID-SEAT ENFORCEMENT against Central DB.
 */
export async function listTenantUsers(ctx: AuthContext, manager: MultiTenantDbManager = getDbManager()) {
  requirePerm(ctx, 'users', 'view');
  const conn = await openVerifiedTenant(ctx, manager);
  const users = await conn.queryRaw(
    `SELECT id, email, full_name, role_code, phone, is_active, seat_active, language, numeral_style, last_login_at, created_at
     FROM public.users ORDER BY created_at ASC`
  );
  const roles = await conn.queryRaw('SELECT * FROM public.roles ORDER BY is_system DESC, code ASC');
  const sessions = await conn.queryRaw(
    `SELECT s.id, s.user_id, u.email, s.device_name, s.platform, s.expires_at, s.created_at
     FROM public.user_sessions s JOIN public.users u ON u.id = s.user_id
     WHERE s.revoked_at IS NULL AND s.expires_at > NOW() ORDER BY s.created_at DESC`
  );
  const license = await getTenantActiveLicenseStatus(ctx.tenantSlug, manager);
  return { users, roles, activeSessions: sessions, seatLimit: license?.seatLimit ?? 0, usedSeats: license?.usedSeats ?? 0 };
}

export async function createTenantUserWithSeatCheck(
  ctx: AuthContext,
  input: { email: string; fullName: string; password: string; roleCode: string; phone?: string },
  manager: MultiTenantDbManager = getDbManager()
) {
  requirePerm(ctx, 'users', 'create');
  const central = await manager.getCentral();
  const email = input.email.trim().toLowerCase();

  // HARD PAID-SEAT CAP ENFORCEMENT
  const subRows = await central.queryRaw<{ tenant_id: string; seat_limit: number; status: string }>(
    `SELECT t.id AS tenant_id, s.seat_limit, s.status
     FROM public.tenants t
     JOIN public.subscriptions s ON s.tenant_id = t.id
     WHERE t.slug = $1 ORDER BY s.created_at DESC LIMIT 1`,
    [ctx.tenantSlug]
  );
  const sub = subRows[0];
  if (!sub) throw new DomainError('NO_SUBSCRIPTION', 'No active subscription found for tenant.', 403);
  if (sub.status !== 'active') throw new DomainError('SUBSCRIPTION_INACTIVE', 'Subscription is not active.', 403);

  const countRows = await central.queryRaw<{ count: string }>(
    `SELECT COUNT(*)::text AS count FROM public.licensed_seats WHERE tenant_id = $1 AND status = 'active'`,
    [sub.tenant_id]
  );
  const activeCount = Number(countRows[0]?.count ?? 0);
  if (activeCount >= sub.seat_limit) {
    throw new DomainError(
      'SEAT_LIMIT_EXCEEDED',
      `Seat limit reached (${activeCount}/${sub.seat_limit}). Release an existing seat or purchase additional seats.`,
      409,
      { activeSeats: activeCount, seatLimit: sub.seat_limit }
    );
  }

  const conn = await openVerifiedTenant(ctx, manager);
  const existing = await conn.queryRaw('SELECT id FROM public.users WHERE email = $1', [email]);
  if (existing.length > 0) {
    throw new DomainError('DUPLICATE_EMAIL', `User with email '${email}' already exists.`, 409);
  }

  const userId = generateUuid();
  const pwHash = await hashPasswordAsync(input.password);
  await conn.queryRaw(
    `INSERT INTO public.users (id, email, password_hash, full_name, role_code, phone, is_active, seat_active)
     VALUES ($1,$2,$3,$4,$5,$6,TRUE,TRUE)`,
    [userId, email, pwHash, input.fullName.trim(), input.roleCode, input.phone ?? '']
  );

  await central.queryRaw(
    `INSERT INTO public.licensed_seats (id, tenant_id, user_email, user_full_name, role_code, status)
     VALUES ($1,$2,$3,$4,$5,'active')`,
    [generateUuid(), sub.tenant_id, email, input.fullName.trim(), input.roleCode]
  );
  invalidateLicenseCache(ctx.tenantSlug, manager.getBaseDataDir());

  await recordAudit(conn, ctx, {
    action: 'USER_CREATED_SEAT_ASSIGNED', module: 'users', entityType: 'user', entityId: userId,
    after: { email, roleCode: input.roleCode, usedSeats: activeCount + 1, seatLimit: sub.seat_limit },
  });

  return { id: userId, email, fullName: input.fullName.trim(), roleCode: input.roleCode, usedSeats: activeCount + 1, seatLimit: sub.seat_limit };
}

export async function toggleTenantUserSeat(
  ctx: AuthContext,
  userId: string,
  activate: boolean,
  manager: MultiTenantDbManager = getDbManager()
) {
  requirePerm(ctx, 'users', 'edit');
  const conn = await openVerifiedTenant(ctx, manager);
  const central = await manager.getCentral();

  const uRows = await conn.queryRaw<{ id: string; email: string; full_name: string; role_code: string; seat_active: boolean }>(
    'SELECT id, email, full_name, role_code, seat_active FROM public.users WHERE id = $1',
    [userId]
  );
  const user = uRows[0];
  if (!user) throw new DomainError('NOT_FOUND', 'User not found', 404);

  const subRows = await central.queryRaw<{ tenant_id: string; seat_limit: number }>(
    `SELECT t.id AS tenant_id, s.seat_limit FROM public.tenants t
     JOIN public.subscriptions s ON s.tenant_id = t.id
     WHERE t.slug = $1 ORDER BY s.created_at DESC LIMIT 1`,
    [ctx.tenantSlug]
  );
  const sub = subRows[0];

  if (activate && !user.seat_active) {
    const countRows = await central.queryRaw<{ count: string }>(
      `SELECT COUNT(*)::text AS count FROM public.licensed_seats WHERE tenant_id = $1 AND status = 'active'`,
      [sub.tenant_id]
    );
    const used = Number(countRows[0]?.count ?? 0);
    if (used >= sub.seat_limit) {
      throw new DomainError('SEAT_LIMIT_EXCEEDED', `Cannot reactivate seat: limit ${used}/${sub.seat_limit} reached.`, 409);
    }
    await central.queryRaw(
      `INSERT INTO public.licensed_seats (id, tenant_id, user_email, user_full_name, role_code, status)
       VALUES ($1,$2,$3,$4,$5,'active')`,
      [generateUuid(), sub.tenant_id, user.email, user.full_name, user.role_code]
    );
  } else if (!activate && user.seat_active) {
    await central.queryRaw(
      `UPDATE public.licensed_seats SET status = 'released', released_at = NOW()
       WHERE tenant_id = $1 AND LOWER(user_email) = $2 AND status = 'active'`,
      [sub.tenant_id, user.email.toLowerCase()]
    );
    // Revoke active sessions immediately
    await conn.queryRaw('UPDATE public.user_sessions SET revoked_at = NOW() WHERE user_id = $1 AND revoked_at IS NULL', [userId]);
  }

  await conn.queryRaw('UPDATE public.users SET is_active = $1, seat_active = $1 WHERE id = $2', [activate, userId]);
  invalidateTenantSessionCache(ctx.tenantSlug);
  invalidateLicenseCache(ctx.tenantSlug, manager.getBaseDataDir());
  await recordAudit(conn, ctx, {
    action: activate ? 'SEAT_ACTIVATED' : 'SEAT_RELEASED',
    module: 'users', entityType: 'user', entityId: userId, after: { email: user.email, seatActive: activate },
  });
  return { userId, email: user.email, seatActive: activate };
}

export async function createCustomRole(
  ctx: AuthContext,
  input: { code: string; nameAr: string; nameEn: string; permissions: PermissionMatrix },
  manager: MultiTenantDbManager = getDbManager()
) {
  requirePerm(ctx, 'users', 'create');
  const conn = await openVerifiedTenant(ctx, manager);
  const id = generateUuid();
  await conn.queryRaw(
    `INSERT INTO public.roles (id, code, name_ar, name_en, is_system, permissions_json)
     VALUES ($1,$2,$3,$4,FALSE,$5)`,
    [id, input.code.trim().toLowerCase(), input.nameAr, input.nameEn, JSON.stringify(input.permissions)]
  );
  return { id, code: input.code.trim().toLowerCase(), nameAr: input.nameAr, nameEn: input.nameEn };
}

export async function updateTenantUser(
  ctx: AuthContext,
  userId: string,
  input: { fullName?: string; email?: string; roleCode?: string; phone?: string; password?: string; isActive?: boolean },
  manager: MultiTenantDbManager = getDbManager()
) {
  requirePerm(ctx, 'users', 'edit');
  const conn = await openVerifiedTenant(ctx, manager);
  const rows = await conn.queryRaw<Record<string, unknown>>('SELECT * FROM public.users WHERE id = $1', [userId]);
  const ex = rows[0];
  if (!ex) throw new DomainError('NOT_FOUND', 'User not found', 404);

  const nextEmail = input.email?.trim().toLowerCase() || String(ex.email);
  if (nextEmail !== String(ex.email)) {
    const dup = await conn.queryRaw('SELECT id FROM public.users WHERE lower(email) = $1 AND id <> $2', [nextEmail, userId]);
    if (dup.length > 0) throw new DomainError('DUPLICATE_EMAIL', 'البريد الإلكتروني مستخدم بالفعل.', 409);
  }
  const nextPwHash =
    input.password && input.password.trim().length >= 6
      ? await hashPasswordAsync(input.password.trim())
      : ex.password_hash;

  await conn.queryRaw(
    `UPDATE public.users
     SET full_name = $1, email = $2, role_code = $3, phone = $4, password_hash = $5, is_active = $6
     WHERE id = $7`,
    [
      input.fullName?.trim() || ex.full_name,
      nextEmail,
      input.roleCode?.trim() || ex.role_code,
      input.phone !== undefined ? input.phone.trim() : ex.phone,
      nextPwHash,
      input.isActive !== undefined ? input.isActive : ex.is_active,
      userId,
    ]
  );
  invalidateTenantSessionCache(ctx.tenantSlug);
  await recordAudit(conn, ctx, { action: 'USER_UPDATED', module: 'users', entityType: 'user', entityId: userId, after: { email: nextEmail, roleCode: input.roleCode ?? ex.role_code } });
  return { id: userId, email: nextEmail, full_name: input.fullName?.trim() || ex.full_name, role_code: input.roleCode?.trim() || ex.role_code };
}

export async function deleteTenantUser(
  ctx: AuthContext,
  userId: string,
  manager: MultiTenantDbManager = getDbManager()
) {
  requirePerm(ctx, 'users', 'delete');
  if (ctx.userId === userId) {
    throw new DomainError('SELF_DELETE_BLOCKED', 'لا يمكنك حذف حسابك النشط الحالي.', 400);
  }
  const conn = await openVerifiedTenant(ctx, manager);
  const rows = await conn.queryRaw<{ id: string; email: string; full_name: string }>('SELECT id, email, full_name FROM public.users WHERE id = $1', [userId]);
  if (!rows[0]) throw new DomainError('NOT_FOUND', 'User not found', 404);

  await conn.queryRaw('DELETE FROM public.users WHERE id = $1', [userId]);
  invalidateTenantSessionCache(ctx.tenantSlug);
  invalidateLicenseCache(ctx.tenantSlug, manager.getBaseDataDir());
  await recordAudit(conn, ctx, { action: 'USER_DELETED', module: 'users', entityType: 'user', entityId: userId, before: { email: rows[0].email, fullName: rows[0].full_name } });
  return { deleted: true, id: userId };
}

export async function updateCustomRole(
  ctx: AuthContext,
  roleId: string,
  input: { nameAr?: string; nameEn?: string; permissions?: PermissionMatrix },
  manager: MultiTenantDbManager = getDbManager()
) {
  requirePerm(ctx, 'users', 'edit');
  const conn = await openVerifiedTenant(ctx, manager);
  const rows = await conn.queryRaw<Record<string, unknown>>('SELECT * FROM public.roles WHERE id = $1', [roleId]);
  const ex = rows[0];
  if (!ex) throw new DomainError('NOT_FOUND', 'Role not found', 404);
  await conn.queryRaw(
    'UPDATE public.roles SET name_ar = $1, name_en = $2, permissions_json = $3 WHERE id = $4',
    [
      input.nameAr?.trim() || ex.name_ar,
      input.nameEn !== undefined ? input.nameEn.trim() : ex.name_en,
      input.permissions !== undefined ? JSON.stringify(input.permissions) : ex.permissions_json,
      roleId,
    ]
  );
  invalidateTenantSessionCache(ctx.tenantSlug);
  await recordAudit(conn, ctx, { action: 'ROLE_UPDATED', module: 'users', entityType: 'role', entityId: roleId });
  return (await conn.queryRaw('SELECT * FROM public.roles WHERE id = $1', [roleId]))[0];
}

export async function deleteCustomRole(
  ctx: AuthContext,
  roleId: string,
  manager: MultiTenantDbManager = getDbManager()
) {
  requirePerm(ctx, 'users', 'delete');
  const conn = await openVerifiedTenant(ctx, manager);
  const rows = await conn.queryRaw<{ id: string; code: string; is_system: boolean }>('SELECT id, code, is_system FROM public.roles WHERE id = $1', [roleId]);
  if (!rows[0]) throw new DomainError('NOT_FOUND', 'Role not found', 404);
  if (rows[0].is_system) throw new DomainError('SYSTEM_ROLE', 'لا يمكن حذف دور نظام أساسي.', 400);
  await conn.queryRaw('DELETE FROM public.roles WHERE id = $1', [roleId]);
  await recordAudit(conn, ctx, { action: 'ROLE_DELETED', module: 'users', entityType: 'role', entityId: roleId, before: { code: rows[0].code } });
  return { deleted: true, id: roleId };
}
