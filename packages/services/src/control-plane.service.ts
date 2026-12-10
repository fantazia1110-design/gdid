import {
  OFFLINE_GRACE_DAYS,
  createTenantSchema,
  generateUuid,
  issueSignedLicense,
  roundMoney,
  verifySignedLicense,
  type SaleType,
  type SignedLicenseToken,
} from '@bravo/core';
import {
  bootstrapTenantDatabase,
  getDbManager,
  getPlatformKeyring,
  validateTenantSlug,
  type MultiTenantDbManager,
} from '@bravo/db';
import { invalidateAllTenantCaches } from './cache';
import { DomainError, makeDocNumber, type AuthContext } from './context';
import { buildPaginationMeta, normalizePagination, toSafeLikePattern, type PaginationInput } from './pagination';

function assertSuperAdmin(ctx: AuthContext): void {
  if (!ctx.isSuperAdmin) {
    throw new DomainError('FORBIDDEN', 'Central SaaS Control Plane requires Platform Super Admin role.', 403);
  }
}

export async function getControlPlaneOverview(
  ctx: AuthContext,
  manager: MultiTenantDbManager = getDbManager(),
  options?: PaginationInput & {
    status?: string;
    auditPage?: number | string | null;
    auditLimit?: number | string | null;
  }
) {
  assertSuperAdmin(ctx);
  const central = await manager.getCentral();

  const tPg = normalizePagination(options, { limit: 50, maxLimit: 200 });
  const aPg = normalizePagination(
    { page: options?.auditPage, limit: options?.auditLimit },
    { limit: 200, maxLimit: 500 }
  );

  const tClauses: string[] = [];
  const tParams: unknown[] = [];
  if (options?.status && options.status !== 'all') {
    tParams.push(options.status.trim().toLowerCase());
    tClauses.push(`t.status = $${tParams.length}`);
  }
  if (tPg.search) {
    tParams.push(toSafeLikePattern(tPg.search));
    const idx = tParams.length;
    tClauses.push(
      `(t.slug ILIKE $${idx} ESCAPE '\\' OR t.company_name ILIKE $${idx} ESCAPE '\\' OR COALESCE(t.contact_email,'') ILIKE $${idx} ESCAPE '\\' OR COALESCE(t.phone,'') ILIKE $${idx} ESCAPE '\\')`
    );
  }
  const tWhere = tClauses.length > 0 ? `WHERE ${tClauses.join(' AND ')}` : '';

  const [
    plans,
    tFilteredCountRows,
    globalTenantKpis,
    globalPaySum,
    globalDeviceCount,
    globalTicketCounts,
    globalAuditCount,
    globalLicCount,
    globalSeatCount,
    tenants,
    licenses,
    seats,
    devices,
    payments,
    tickets,
    rawAuditLogs,
    rawReleases,
    expiringRows,
  ] = await Promise.all([
    central.queryRaw('SELECT * FROM public.plans ORDER BY base_price ASC'),
    central.queryRaw<{ c: string }>(`SELECT COUNT(*)::text AS c FROM public.tenants t ${tWhere}`, tParams),
    central.queryRaw<{ total_tenants: string; active_tenants: string; seat_limit_sum: string; used_seats_sum: string }>(
      `WITH latest_sub AS (
         SELECT DISTINCT ON (tenant_id) tenant_id, seat_limit
         FROM public.subscriptions
         ORDER BY tenant_id, created_at DESC
       )
       SELECT COUNT(*)::text AS total_tenants,
              COUNT(*) FILTER (WHERE t.status = 'active')::text AS active_tenants,
              COALESCE(SUM(ls.seat_limit), 0)::text AS seat_limit_sum,
              (SELECT COUNT(*)::text FROM public.licensed_seats WHERE status = 'active') AS used_seats_sum
       FROM public.tenants t
       LEFT JOIN latest_sub ls ON ls.tenant_id = t.id`
    ),
    central.queryRaw<{ total_rev: string; total_cnt: string }>(
      `SELECT COALESCE(SUM(amount), 0)::text AS total_rev, COUNT(*)::text AS total_cnt FROM public.billing_payments`
    ),
    central.queryRaw<{ c: string }>(`SELECT COUNT(*)::text AS c FROM public.devices`),
    central.queryRaw<{ total_cnt: string; open_cnt: string }>(
      `SELECT COUNT(*)::text AS total_cnt, COUNT(*) FILTER (WHERE status IN ('open','in_progress'))::text AS open_cnt FROM public.support_tickets`
    ),
    central.queryRaw<{ c: string }>(`SELECT COUNT(*)::text AS c FROM public.central_audit_logs`),
    central.queryRaw<{ c: string }>(`SELECT COUNT(*)::text AS c FROM public.licenses`),
    central.queryRaw<{ c: string }>(`SELECT COUNT(*)::text AS c FROM public.licensed_seats`),
    central.queryRaw<{
      id: string; slug: string; company_name: string; country_code: string; base_currency: string;
      db_name: string; db_version: number; status: string; is_beta_canary: boolean;
      contact_email: string; phone: string; tax_id: string; created_at: string;
      sub_id: string; sale_type: string; sub_status: string; seat_limit: number;
      price_amount: string; sub_currency: string; starts_at: string; ends_at: string | null;
      cloud_support_ends_at: string | null; plan_code: string; plan_name_ar: string;
      used_seats: string; device_count: string; license_key: string; pending_conflicts: number; total_synced_ops: number;
    }>(
      `WITH page_tenants AS (
         SELECT t.* FROM public.tenants t ${tWhere}
         ORDER BY t.created_at ASC
         LIMIT $${tParams.length + 1} OFFSET $${tParams.length + 2}
       ),
       seat_agg AS (
         SELECT tenant_id, COUNT(*)::text AS used_seats
         FROM public.licensed_seats
         WHERE status = 'active' AND tenant_id IN (SELECT id FROM page_tenants)
         GROUP BY tenant_id
       ),
       dev_agg AS (
         SELECT tenant_id, COUNT(*)::text AS device_count
         FROM public.devices
         WHERE tenant_id IN (SELECT id FROM page_tenants)
         GROUP BY tenant_id
       )
       SELECT t.*,
         s.id AS sub_id, s.sale_type, s.status AS sub_status, s.seat_limit,
         s.price_amount, s.currency AS sub_currency, s.starts_at, s.ends_at, s.cloud_support_ends_at,
         p.code AS plan_code, p.name_ar AS plan_name_ar,
         COALESCE(sa.used_seats, '0') AS used_seats,
         COALESCE(da.device_count, '0') AS device_count,
         lic.license_key,
         COALESCE(cs.pending_conflicts, 0) AS pending_conflicts,
         COALESCE(cs.total_synced_ops, 0) AS total_synced_ops
       FROM page_tenants t
       LEFT JOIN LATERAL (
         SELECT * FROM public.subscriptions s2 WHERE s2.tenant_id = t.id ORDER BY s2.created_at DESC LIMIT 1
       ) s ON TRUE
       LEFT JOIN LATERAL (
         SELECT l.license_key FROM public.licenses l WHERE l.tenant_id = t.id AND l.revoked_at IS NULL ORDER BY l.issued_at DESC LIMIT 1
       ) lic ON TRUE
       LEFT JOIN seat_agg sa ON sa.tenant_id = t.id
       LEFT JOIN dev_agg da ON da.tenant_id = t.id
       LEFT JOIN public.plans p ON p.id = s.plan_id
       LEFT JOIN public.central_sync_status cs ON cs.tenant_id = t.id
       ORDER BY t.created_at ASC`,
      [...tParams, tPg.limit, tPg.offset]
    ),
    central.queryRaw(
      `SELECT l.*, t.slug AS tenant_slug, t.company_name
       FROM public.licenses l JOIN public.tenants t ON t.id = l.tenant_id
       ORDER BY l.issued_at DESC LIMIT 100`
    ),
    central.queryRaw(
      `SELECT ls.*, t.slug AS tenant_slug, t.company_name
       FROM public.licensed_seats ls JOIN public.tenants t ON t.id = ls.tenant_id
       ORDER BY ls.assigned_at DESC LIMIT 150`
    ),
    central.queryRaw(
      `SELECT d.*, t.slug AS tenant_slug, t.company_name
       FROM public.devices d JOIN public.tenants t ON t.id = d.tenant_id
       ORDER BY d.last_seen_at DESC LIMIT 150`
    ),
    central.queryRaw(
      `SELECT bp.*, bi.invoice_no, bi.description, t.company_name, t.slug AS tenant_slug
       FROM public.billing_payments bp
       JOIN public.billing_invoices bi ON bi.id = bp.invoice_id
       JOIN public.tenants t ON t.id = bp.tenant_id
       ORDER BY bp.paid_at DESC LIMIT 100`
    ),
    central.queryRaw(
      `SELECT st.*, t.company_name, t.slug AS tenant_slug
       FROM public.support_tickets st JOIN public.tenants t ON t.id = st.tenant_id
       ORDER BY st.created_at DESC LIMIT 100`
    ),
    central.queryRaw<{
      id: string; actor: string; action: string; target_type: string; target_id: string; details_json: string; created_at: string;
    }>(
      `SELECT id, actor, action, target_type, target_id, details_json, created_at
       FROM public.central_audit_logs
       ORDER BY created_at DESC
       LIMIT $1 OFFSET $2`,
      [aPg.limit, aPg.offset]
    ),
    central.queryRaw<{
      id: string; version: string; channel: string; platforms_json: string; update_types_json: string;
      changelog_ar: string; changelog_en: string; artifact_sha256: string; db_migration_version: number;
      status: string; created_by: string; created_at: string;
    }>(
      `SELECT id, version, channel, platforms_json, update_types_json, changelog_ar, changelog_en, artifact_sha256, db_migration_version, status, created_by, created_at
       FROM public.releases
       ORDER BY created_at DESC
       LIMIT 30`
    ),
    central.queryRaw<{ id: string; slug: string; company_name: string; sale_type: string; ends_at: string }>(
      `WITH latest_sub AS (
         SELECT DISTINCT ON (tenant_id) tenant_id, sale_type, ends_at
         FROM public.subscriptions
         ORDER BY tenant_id, created_at DESC
       )
       SELECT t.id, t.slug, t.company_name, ls.sale_type, ls.ends_at::text AS ends_at
       FROM public.tenants t
       JOIN latest_sub ls ON ls.tenant_id = t.id
       WHERE ls.ends_at IS NOT NULL AND ls.sale_type <> 'lifetime'
         AND ls.ends_at <= NOW() + INTERVAL '15 days'
       ORDER BY ls.ends_at ASC
       LIMIT 100`
    ),
  ]);

  const auditLogs = rawAuditLogs.map((row) => {
    let details: Record<string, unknown> = {};
    try {
      const parsed = JSON.parse(row.details_json || '{}');
      if (parsed && typeof parsed === 'object') details = parsed as Record<string, unknown>;
    } catch {
      details = {};
    }
    const inferredSource =
      typeof details.source === 'string'
        ? details.source
        : row.action.startsWith('RELEASE_') || row.action.startsWith('SYSTEM_')
          ? 'platform_update'
          : row.action.startsWith('UI_')
            ? 'ui_policy'
            : typeof details.tenantSlug === 'string' && !row.action.startsWith('TENANT_') && !row.action.startsWith('SUB_') && !row.action.startsWith('DEVICE_') && !row.action.startsWith('SUPPORT_')
              ? 'tenant'
              : 'central';
    const inferredModule =
      typeof details.module === 'string'
        ? details.module
        : row.target_type === 'release'
          ? 'updates'
          : 'control_plane';
    return {
      id: row.id,
      actor: row.actor,
      action: row.action,
      target_type: row.target_type,
      target_id: row.target_id,
      created_at: row.created_at,
      source: inferredSource as 'central' | 'tenant' | 'platform_update' | 'ui_policy',
      module: inferredModule,
      tenantSlug: typeof details.tenantSlug === 'string' ? details.tenantSlug : typeof details.slug === 'string' ? details.slug : null,
      department: typeof details.department === 'string' ? details.department : null,
      titleAr: typeof details.titleAr === 'string' ? details.titleAr : null,
      summary: typeof details.summary === 'string' ? details.summary : null,
      version: typeof details.version === 'string' ? details.version : null,
      commitRef: typeof details.commitRef === 'string' ? details.commitRef : null,
      details,
    };
  });

  const releases = rawReleases.map((r) => ({
    ...r,
    platforms: (() => { try { return JSON.parse(r.platforms_json || '[]') as string[]; } catch { return []; } })(),
    updateTypes: (() => { try { return JSON.parse(r.update_types_json || '[]') as string[]; } catch { return []; } })(),
  }));

  const nowMs = Date.now();
  const dayAgoMs = nowMs - 86400000;
  const alerts = expiringRows.map((t) => ({
    tenantId: t.id,
    slug: t.slug,
    companyName: t.company_name,
    saleType: t.sale_type,
    endsAt: t.ends_at,
    daysLeft: Math.ceil((Date.parse(t.ends_at) - nowMs) / 86400000),
  }));

  const totalRevenueUsd = Number(globalPaySum[0]?.total_rev ?? 0);
  const totalAuditCount = Number(globalAuditCount[0]?.c ?? auditLogs.length);
  const filteredTenantTotal = Number(tFilteredCountRows[0]?.c ?? tenants.length);

  const byModule: Record<string, number> = {};
  const actorSet = new Set<string>();
  let last24hChanges = 0;
  let centralChanges = 0;
  let tenantChanges = 0;
  let systemUpdates = 0;
  let uiChanges = 0;
  for (const log of auditLogs) {
    byModule[log.module] = (byModule[log.module] || 0) + 1;
    if (log.actor) actorSet.add(log.actor);
    if (Date.parse(log.created_at) >= dayAgoMs) last24hChanges += 1;
    if (log.source === 'central') centralChanges += 1;
    else if (log.source === 'tenant') tenantChanges += 1;
    else if (log.source === 'platform_update') systemUpdates += 1;
    else if (log.source === 'ui_policy') uiChanges += 1;
  }

  return {
    plans,
    tenants,
    licenses,
    seats,
    devices,
    payments,
    tickets,
    auditLogs,
    releases,
    expiryAlerts: alerts,
    pagination: {
      tenants: buildPaginationMeta(filteredTenantTotal, tPg.page, tPg.limit),
      auditLogs: buildPaginationMeta(totalAuditCount, aPg.page, aPg.limit),
      licenses: buildPaginationMeta(Number(globalLicCount[0]?.c ?? licenses.length), 1, 100),
      seats: buildPaginationMeta(Number(globalSeatCount[0]?.c ?? seats.length), 1, 150),
      devices: buildPaginationMeta(Number(globalDeviceCount[0]?.c ?? devices.length), 1, 150),
      payments: buildPaginationMeta(Number(globalPaySum[0]?.total_cnt ?? payments.length), 1, 100),
      tickets: buildPaginationMeta(Number(globalTicketCounts[0]?.total_cnt ?? tickets.length), 1, 100),
    },
    changeStats: {
      totalChanges: totalAuditCount,
      last24hChanges,
      centralChanges,
      tenantChanges,
      systemUpdates,
      uiChanges,
      activeActors: actorSet.size,
      latestVersion: releases[0]?.version ?? '2027.4.0',
      byModule,
    },
    kpis: {
      totalTenants: Number(globalTenantKpis[0]?.total_tenants ?? tenants.length),
      activeTenants: Number(globalTenantKpis[0]?.active_tenants ?? 0),
      totalLicensedSeats: Number(globalTenantKpis[0]?.seat_limit_sum ?? 0),
      usedSeats: Number(globalTenantKpis[0]?.used_seats_sum ?? 0),
      totalDevices: Number(globalDeviceCount[0]?.c ?? devices.length),
      totalRevenueUsd: roundMoney(totalRevenueUsd, 2),
      expiringSoon: alerts.length,
      totalChanges: totalAuditCount,
      openTickets: Number(globalTicketCounts[0]?.open_cnt ?? 0),
    },
  };
}

/**
 * Provisions a brand-new isolated PostgreSQL database (`schema: public` only),
 * subscription, Ed25519 signed 15-day offline license, initial paid seat, and billing record.
 */
export async function provisionTenant(
  ctx: AuthContext,
  rawInput: unknown,
  manager: MultiTenantDbManager = getDbManager()
) {
  assertSuperAdmin(ctx);
  const input = createTenantSchema.parse(rawInput);
  const slug = validateTenantSlug(input.slug);
  const central = await manager.getCentral();
  const keyring = getPlatformKeyring(manager.getBaseDataDir());

  const dup = await central.queryRaw('SELECT id FROM public.tenants WHERE slug = $1', [slug]);
  if (dup.length > 0) {
    throw new DomainError('TENANT_EXISTS', `Tenant slug '${slug}' already exists.`, 409);
  }

  let planRows = await central.queryRaw<{ id: string; code: string; includes_cloud_sync: boolean }>(
    'SELECT id, code, includes_cloud_sync FROM public.plans WHERE code = $1',
    [input.planCode]
  );
  if (planRows.length === 0) {
    planRows = await central.queryRaw<{ id: string; code: string; includes_cloud_sync: boolean }>(
      'SELECT id, code, includes_cloud_sync FROM public.plans WHERE billing_cycle = $1 LIMIT 1',
      [input.saleType]
    );
  }
  const plan = planRows[0];
  if (!plan) throw new DomainError('PLAN_NOT_FOUND', `Plan '${input.planCode}' not found.`, 404);

  const tenantId = generateUuid();
  const dbName = `bravo_tenant_${slug.replace(/-/g, '_')}`;
  const now = new Date();
  const months = input.durationMonths ?? (input.saleType === 'monthly' ? 1 : 12);
  const endsAt =
    input.saleType === 'lifetime'
      ? null
      : new Date(now.getTime() + months * 30 * 86400000);
  const cloudEndsAt =
    input.saleType === 'lifetime'
      ? new Date(now.getTime() + (input.cloudSupportMonths ?? 12) * 30 * 86400000)
      : endsAt;

  // 1. Create Central Tenant Record
  await central.queryRaw(
    `INSERT INTO public.tenants (id, slug, company_name, country_code, base_currency, db_name, db_version, status, is_beta_canary, contact_email, phone, tax_id)
     VALUES ($1,$2,$3,$4,$5,$6,1,'active',$7,$8,$9,$10)`,
    [tenantId, slug, input.companyName, input.countryCode.toUpperCase(), input.baseCurrency.toUpperCase(), dbName, input.isBetaCanary, input.contactEmail.toLowerCase(), input.phone, input.taxId]
  );

  // 2. Create Subscription
  const subId = generateUuid();
  await central.queryRaw(
    `INSERT INTO public.subscriptions (id, tenant_id, plan_id, sale_type, status, seat_limit, price_amount, currency, starts_at, ends_at, cloud_support_ends_at, auto_renew)
     VALUES ($1,$2,$3,$4,'active',$5,$6,$7,$8,$9,$10,$11)`,
    [subId, tenantId, plan.id, input.saleType, input.seatLimit, roundMoney(input.priceAmount, 4), input.currency.toUpperCase(), now.toISOString(), endsAt?.toISOString() ?? null, cloudEndsAt?.toISOString() ?? null, input.saleType !== 'lifetime']
  );

  // 3. Issue Ed25519 Signed License (15-day offline grace)
  const licenseKey = `BRV-2027-${slug.toUpperCase().slice(0, 4)}-${tenantId.slice(0, 6).toUpperCase()}`;
  const signed = issueSignedLicense(
    {
      licenseKey,
      tenantId,
      tenantSlug: slug,
      companyName: input.companyName,
      planCode: plan.code,
      saleType: input.saleType as SaleType,
      seatLimit: input.seatLimit,
      offlineGraceDays: OFFLINE_GRACE_DAYS,
      issuedAt: now.toISOString(),
      lastOnlineVerifiedAt: now.toISOString(),
      expiresAt: endsAt?.toISOString() ?? null,
      cloudUpdatesUntil: cloudEndsAt?.toISOString() ?? null,
      includesCloudSync: plan.includes_cloud_sync,
      maxVersionAllowed: null,
    },
    keyring.licensePrivateKeyPem
  );

  await central.queryRaw(
    `INSERT INTO public.licenses (id, tenant_id, subscription_id, license_key, sale_type, seat_limit, offline_grace_days, payload_json, signature_b64, issued_at, last_online_verified_at, expires_at, cloud_updates_until)
     VALUES ($1,$2,$3,$4,$5,$6,15,$7,$8,$9,$9,$10,$11)`,
    [generateUuid(), tenantId, subId, licenseKey, input.saleType, input.seatLimit, JSON.stringify(signed.payload), signed.signatureB64, now.toISOString(), endsAt?.toISOString() ?? null, cloudEndsAt?.toISOString() ?? null]
  );

  // 4. Allocate initial admin paid seat
  await central.queryRaw(
    `INSERT INTO public.licensed_seats (id, tenant_id, user_email, user_full_name, role_code, status)
     VALUES ($1,$2,$3,$4,'company_admin','active')`,
    [generateUuid(), tenantId, input.adminEmail.toLowerCase(), input.adminName]
  );

  // 5. Billing invoice & payment
  const invId = generateUuid();
  await central.queryRaw(
    `INSERT INTO public.billing_invoices (id, tenant_id, subscription_id, invoice_no, description, amount, currency, status, due_date, paid_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,'paid',$8,$8)`,
    [invId, tenantId, subId, makeDocNumber('SUB'), `${input.saleType.toUpperCase()} — ${input.seatLimit} seats`, roundMoney(input.priceAmount, 4), input.currency.toUpperCase(), now.toISOString()]
  );
  await central.queryRaw(
    `INSERT INTO public.billing_payments (id, invoice_id, tenant_id, amount, currency, method, reference_no)
     VALUES ($1,$2,$3,$4,$5,'bank_transfer',$6)`,
    [generateUuid(), invId, tenantId, roundMoney(input.priceAmount, 4), input.currency.toUpperCase(), `PAY-${tenantId.slice(0, 8).toUpperCase()}`]
  );
  await central.queryRaw(
    `INSERT INTO public.central_sync_status (id, tenant_id, pending_conflicts, total_synced_ops) VALUES ($1,$2,0,0)`,
    [generateUuid(), tenantId]
  );

  // 6. Physically create isolated PostgreSQL DB (single `public` schema!) & bootstrap
  const tenantConn = await manager.getTenant(slug, { createIfMissing: true });
  await bootstrapTenantDatabase(tenantConn, {
    baseCurrency: input.baseCurrency.toUpperCase(),
    countryCode: input.countryCode.toUpperCase(),
    adminEmail: input.adminEmail.toLowerCase(),
    adminName: input.adminName,
    adminPassword: input.adminPassword,
    companyName: input.companyName,
  });

  await central.queryRaw(
    `INSERT INTO public.central_audit_logs (id, actor, action, target_type, target_id, details_json)
     VALUES ($1,$2,'TENANT_PROVISIONED','tenant',$3,$4)`,
    [generateUuid(), ctx.email, tenantId, JSON.stringify({ source: 'central', module: 'control_plane', tenantSlug: slug, companyName: input.companyName, dbName, saleType: input.saleType, seatLimit: input.seatLimit, titleAr: `إنشاء شركة جديدة: ${input.companyName}`, summary: `قاعدة ${dbName} · ${input.seatLimit} مقاعد · باقة ${input.saleType}` })]
  );

  return {
    tenantId,
    slug,
    dbName,
    companyName: input.companyName,
    saleType: input.saleType,
    seatLimit: input.seatLimit,
    licenseKey,
    signedLicense: signed,
  };
}

export async function manageSubscription(
  ctx: AuthContext,
  input: {
    tenantId: string;
    action: 'add_seats' | 'renew' | 'suspend' | 'activate' | 'change_plan' | 'reissue_license' | 'toggle_canary';
    deltaSeats?: number;
    durationMonths?: number;
    saleType?: SaleType;
    planCode?: string;
    priceAmount?: string | number;
  },
  manager: MultiTenantDbManager = getDbManager()
) {
  assertSuperAdmin(ctx);
  const central = await manager.getCentral();
  const keyring = getPlatformKeyring(manager.getBaseDataDir());

  const tRows = await central.queryRaw<{ id: string; slug: string; company_name: string; status: string; is_beta_canary: boolean }>(
    'SELECT id, slug, company_name, status, is_beta_canary FROM public.tenants WHERE id = $1',
    [input.tenantId]
  );
  const tenant = tRows[0];
  if (!tenant) throw new DomainError('TENANT_NOT_FOUND', 'Tenant not found', 404);

  const subRows = await central.queryRaw<{
    id: string; plan_id: string; sale_type: SaleType; status: string; seat_limit: number;
    price_amount: string; currency: string; ends_at: string | null; cloud_support_ends_at: string | null;
  }>('SELECT * FROM public.subscriptions WHERE tenant_id = $1 ORDER BY created_at DESC LIMIT 1', [tenant.id]);
  const sub = subRows[0];
  if (!sub) throw new DomainError('SUB_NOT_FOUND', 'Subscription not found', 404);

  let newSeatLimit = sub.seat_limit;
  let newSaleType: SaleType = sub.sale_type;
  let newStatus = sub.status;
  let newEndsAt = sub.ends_at ? new Date(sub.ends_at) : null;
  let newCloudEnds = sub.cloud_support_ends_at ? new Date(sub.cloud_support_ends_at) : null;
  let newPrice = sub.price_amount;
  let newPlanId = sub.plan_id;

  if (input.action === 'toggle_canary') {
    const nextCanary = !tenant.is_beta_canary;
    await central.queryRaw('UPDATE public.tenants SET is_beta_canary = $1, updated_at = NOW() WHERE id = $2', [nextCanary, tenant.id]);
    await central.queryRaw(
      `INSERT INTO public.central_audit_logs (id, actor, action, target_type, target_id, details_json)
       VALUES ($1,$2,'TENANT_CANARY_TOGGLED','tenant',$3,$4)`,
      [
        generateUuid(),
        ctx.email,
        tenant.id,
        JSON.stringify({
          source: 'central',
          module: 'control_plane',
          tenantSlug: tenant.slug,
          companyName: tenant.company_name,
          titleAr: nextCanary ? `تفعيل قناة Canary لشركة ${tenant.company_name}` : `إيقاف قناة Canary لشركة ${tenant.company_name}`,
          before: { isBetaCanary: tenant.is_beta_canary },
          after: { isBetaCanary: nextCanary },
        }),
      ]
    );
    return { tenantId: tenant.id, isBetaCanary: nextCanary };
  }

  if (input.action === 'add_seats') {
    const delta = Number(input.deltaSeats ?? 1);
    newSeatLimit = Math.max(1, sub.seat_limit + delta);
    const used = Number(
      (await central.queryRaw<{ c: string }>(`SELECT COUNT(*)::text AS c FROM public.licensed_seats WHERE tenant_id = $1 AND status = 'active'`, [tenant.id]))[0]?.c ?? 0
    );
    if (newSeatLimit < used) {
      throw new DomainError('SEATS_IN_USE', `Cannot reduce seat limit (${newSeatLimit}) below active seats (${used}).`, 409);
    }
    if (input.priceAmount && Number(input.priceAmount) > 0) {
      const invId = generateUuid();
      await central.queryRaw(
        `INSERT INTO public.billing_invoices (id, tenant_id, subscription_id, invoice_no, description, amount, currency, status, due_date, paid_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,'paid',NOW(),NOW())`,
        [invId, tenant.id, sub.id, makeDocNumber('SEAT'), `Added ${delta} licensed seat(s)`, roundMoney(input.priceAmount, 4), sub.currency]
      );
      await central.queryRaw(
        `INSERT INTO public.billing_payments (id, invoice_id, tenant_id, amount, currency, method, reference_no)
         VALUES ($1,$2,$3,$4,$5,'card',$6)`,
        [generateUuid(), invId, tenant.id, roundMoney(input.priceAmount, 4), sub.currency, makeDocNumber('TX')]
      );
    }
  } else if (input.action === 'renew') {
    const months = Math.max(1, input.durationMonths ?? (sub.sale_type === 'monthly' ? 1 : 12));
    const baseMs = Math.max(Date.now(), newEndsAt?.getTime() ?? Date.now());
    if (sub.sale_type === 'lifetime') {
      // Lifetime renewal specifically extends cloud sync & feature updates entitlement!
      const cloudBase = Math.max(Date.now(), newCloudEnds?.getTime() ?? Date.now());
      newCloudEnds = new Date(cloudBase + months * 30 * 86400000);
    } else {
      newEndsAt = new Date(baseMs + months * 30 * 86400000);
      newCloudEnds = newEndsAt;
    }
    newStatus = 'active';
    await central.queryRaw(`UPDATE public.tenants SET status = 'active', updated_at = NOW() WHERE id = $1`, [tenant.id]);
    const payAmt = roundMoney(input.priceAmount ?? sub.price_amount, 4);
    const invId = generateUuid();
    await central.queryRaw(
      `INSERT INTO public.billing_invoices (id, tenant_id, subscription_id, invoice_no, description, amount, currency, status, due_date, paid_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,'paid',NOW(),NOW())`,
      [invId, tenant.id, sub.id, makeDocNumber('RNW'), `Renewal (${months} mo)`, payAmt, sub.currency]
    );
    await central.queryRaw(
      `INSERT INTO public.billing_payments (id, invoice_id, tenant_id, amount, currency, method, reference_no)
       VALUES ($1,$2,$3,$4,$5,'bank_transfer',$6)`,
      [generateUuid(), invId, tenant.id, payAmt, sub.currency, makeDocNumber('WIRE')]
    );
  } else if (input.action === 'suspend') {
    newStatus = 'suspended';
    await central.queryRaw(`UPDATE public.tenants SET status = 'suspended', updated_at = NOW() WHERE id = $1`, [tenant.id]);
  } else if (input.action === 'activate') {
    newStatus = 'active';
    await central.queryRaw(`UPDATE public.tenants SET status = 'active', updated_at = NOW() WHERE id = $1`, [tenant.id]);
  } else if (input.action === 'change_plan') {
    if (input.planCode) {
      const pRows = await central.queryRaw<{ id: string; billing_cycle: SaleType; base_price: string; included_seats: number }>(
        'SELECT id, billing_cycle, base_price, included_seats FROM public.plans WHERE code = $1',
        [input.planCode]
      );
      if (pRows[0]) {
        newPlanId = pRows[0].id;
        newSaleType = input.saleType ?? pRows[0].billing_cycle;
        newPrice = roundMoney(input.priceAmount ?? pRows[0].base_price, 4);
        newSeatLimit = Math.max(newSeatLimit, pRows[0].included_seats);
      }
    } else if (input.saleType) {
      newSaleType = input.saleType;
    }
    if (newSaleType === 'lifetime') {
      newEndsAt = null;
      newCloudEnds = new Date(Date.now() + 365 * 86400000);
    } else {
      const mo = newSaleType === 'monthly' ? 1 : 12;
      newEndsAt = new Date(Date.now() + mo * 30 * 86400000);
      newCloudEnds = newEndsAt;
    }
  }

  await central.queryRaw(
    `UPDATE public.subscriptions
     SET plan_id = $1, sale_type = $2, status = $3, seat_limit = $4, price_amount = $5,
         ends_at = $6, cloud_support_ends_at = $7, updated_at = NOW()
     WHERE id = $8`,
    [newPlanId, newSaleType, newStatus, newSeatLimit, newPrice, newEndsAt?.toISOString() ?? null, newCloudEnds?.toISOString() ?? null, sub.id]
  );

  // Re-issue signed Ed25519 license token reflecting updated terms & refreshed 15-day offline clock
  let newLicense: SignedLicenseToken | null = null;
  if (newStatus === 'active') {
    await central.queryRaw(
      `UPDATE public.licenses SET revoked_at = NOW(), revoke_reason = $1 WHERE tenant_id = $2 AND revoked_at IS NULL`,
      [`Replaced by ${input.action}`, tenant.id]
    );
    const planCode =
      (await central.queryRaw<{ code: string }>('SELECT code FROM public.plans WHERE id = $1', [newPlanId]))[0]?.code ?? 'custom';
    const licenseKey = `BRV-2027-${tenant.slug.toUpperCase().slice(0, 4)}-${generateUuid().slice(0, 6).toUpperCase()}`;
    const nowIso = new Date().toISOString();
    newLicense = issueSignedLicense(
      {
        licenseKey,
        tenantId: tenant.id,
        tenantSlug: tenant.slug,
        companyName: tenant.company_name,
        planCode,
        saleType: newSaleType,
        seatLimit: newSeatLimit,
        offlineGraceDays: OFFLINE_GRACE_DAYS,
        issuedAt: nowIso,
        lastOnlineVerifiedAt: nowIso,
        expiresAt: newEndsAt?.toISOString() ?? null,
        cloudUpdatesUntil: newCloudEnds?.toISOString() ?? null,
        includesCloudSync: true,
        maxVersionAllowed: null,
      },
      keyring.licensePrivateKeyPem
    );
    await central.queryRaw(
      `INSERT INTO public.licenses (id, tenant_id, subscription_id, license_key, sale_type, seat_limit, offline_grace_days, payload_json, signature_b64, issued_at, last_online_verified_at, expires_at, cloud_updates_until)
       VALUES ($1,$2,$3,$4,$5,$6,15,$7,$8,$9,$9,$10,$11)`,
      [generateUuid(), tenant.id, sub.id, licenseKey, newSaleType, newSeatLimit, JSON.stringify(newLicense.payload), newLicense.signatureB64, nowIso, newEndsAt?.toISOString() ?? null, newCloudEnds?.toISOString() ?? null]
    );
  }

  await central.queryRaw(
    `INSERT INTO public.central_audit_logs (id, actor, action, target_type, target_id, details_json)
     VALUES ($1,$2,$3,'subscription',$4,$5)`,
    [
      generateUuid(),
      ctx.email,
      `SUB_${input.action.toUpperCase()}`,
      sub.id,
      JSON.stringify({
        source: 'central',
        module: 'control_plane',
        tenantSlug: tenant.slug,
        companyName: tenant.company_name,
        before: { seatLimit: sub.seat_limit, saleType: sub.sale_type, status: sub.status },
        after: { newSeatLimit, newSaleType, newStatus, endsAt: newEndsAt?.toISOString() ?? null },
        newSeatLimit,
        newSaleType,
        newStatus,
      }),
    ]
  );

  invalidateAllTenantCaches(tenant.slug, manager.getBaseDataDir());
  return { tenantId: tenant.id, status: newStatus, saleType: newSaleType, seatLimit: newSeatLimit, endsAt: newEndsAt, cloudSupportEndsAt: newCloudEnds, newLicense };
}

export async function updateTenantDetails(
  ctx: AuthContext,
  input: {
    tenantId: string;
    companyName?: string;
    countryCode?: string;
    baseCurrency?: string;
    contactEmail?: string;
    phone?: string;
    taxId?: string;
    notes?: string;
    isBetaCanary?: boolean;
  },
  manager: MultiTenantDbManager = getDbManager()
) {
  assertSuperAdmin(ctx);
  const central = await manager.getCentral();
  const rows = await central.queryRaw<{
    id: string; slug: string; company_name: string; country_code: string; base_currency: string;
    contact_email: string; phone: string; tax_id: string; notes: string; is_beta_canary: boolean;
  }>('SELECT * FROM public.tenants WHERE id = $1', [input.tenantId]);
  const prev = rows[0];
  if (!prev) throw new DomainError('TENANT_NOT_FOUND', 'Tenant not found', 404);

  const next = {
    companyName: input.companyName?.trim() || prev.company_name,
    countryCode: (input.countryCode?.trim() || prev.country_code).toUpperCase(),
    baseCurrency: (input.baseCurrency?.trim() || prev.base_currency).toUpperCase(),
    contactEmail: (input.contactEmail?.trim() || prev.contact_email).toLowerCase(),
    phone: input.phone !== undefined ? input.phone.trim() : prev.phone,
    taxId: input.taxId !== undefined ? input.taxId.trim() : prev.tax_id,
    notes: input.notes !== undefined ? input.notes.trim() : prev.notes,
    isBetaCanary: input.isBetaCanary !== undefined ? Boolean(input.isBetaCanary) : prev.is_beta_canary,
  };

  await central.queryRaw(
    `UPDATE public.tenants
     SET company_name = $1, country_code = $2, base_currency = $3, contact_email = $4,
         phone = $5, tax_id = $6, notes = $7, is_beta_canary = $8, updated_at = NOW()
     WHERE id = $9`,
    [next.companyName, next.countryCode, next.baseCurrency, next.contactEmail, next.phone, next.taxId, next.notes, next.isBetaCanary, prev.id]
  );

  await central.queryRaw(
    `INSERT INTO public.central_audit_logs (id, actor, action, target_type, target_id, details_json)
     VALUES ($1,$2,'TENANT_UPDATED','tenant',$3,$4)`,
    [
      generateUuid(),
      ctx.email,
      prev.id,
      JSON.stringify({
        source: 'central',
        module: 'control_plane',
        tenantSlug: prev.slug,
        titleAr: `تحديث بيانات الشركة: ${next.companyName}`,
        summary: `تعديل ملف الشركة (${prev.slug}) · العملة ${next.baseCurrency} · الدولة ${next.countryCode}`,
        before: {
          companyName: prev.company_name,
          countryCode: prev.country_code,
          baseCurrency: prev.base_currency,
          contactEmail: prev.contact_email,
          phone: prev.phone,
          taxId: prev.tax_id,
          notes: prev.notes,
          isBetaCanary: prev.is_beta_canary,
        },
        after: next,
      }),
    ]
  );

  invalidateAllTenantCaches(prev.slug, manager.getBaseDataDir());
  return { tenantId: prev.id, slug: prev.slug, ...next };
}

export async function toggleDeviceBlock(ctx: AuthContext, deviceId: string, block: boolean, manager: MultiTenantDbManager = getDbManager()) {
  assertSuperAdmin(ctx);
  const central = await manager.getCentral();
  const dRows = await central.queryRaw<{ device_name: string; platform: string; tenant_slug: string }>(
    `SELECT d.device_name, d.platform, t.slug AS tenant_slug
     FROM public.devices d JOIN public.tenants t ON t.id = d.tenant_id
     WHERE d.id = $1`,
    [deviceId]
  );
  const dev = dRows[0];
  await central.queryRaw('UPDATE public.devices SET is_blocked = $1 WHERE id = $2', [block, deviceId]);
  await central.queryRaw(
    `INSERT INTO public.central_audit_logs (id, actor, action, target_type, target_id, details_json)
     VALUES ($1,$2,$3,'device',$4,$5)`,
    [
      generateUuid(),
      ctx.email,
      block ? 'DEVICE_BLOCKED' : 'DEVICE_UNBLOCKED',
      deviceId,
      JSON.stringify({
        source: 'central',
        module: 'control_plane',
        tenantSlug: dev?.tenant_slug ?? null,
        deviceName: dev?.device_name ?? deviceId,
        platform: dev?.platform ?? null,
        titleAr: block
          ? `حظر الجهاز: ${dev?.device_name ?? deviceId}`
          : `فك حظر الجهاز: ${dev?.device_name ?? deviceId}`,
        summary: dev ? `${dev.tenant_slug} · ${dev.platform}` : undefined,
        after: { isBlocked: block },
      }),
    ]
  );
  return { deviceId, isBlocked: block };
}

export async function createSupportTicket(
  ctx: AuthContext,
  input: { tenantId: string; subject: string; priority: string; notes?: string },
  manager: MultiTenantDbManager = getDbManager()
) {
  assertSuperAdmin(ctx);
  const central = await manager.getCentral();
  const tRows = await central.queryRaw<{ slug: string; company_name: string }>(
    'SELECT slug, company_name FROM public.tenants WHERE id = $1',
    [input.tenantId]
  );
  const id = generateUuid();
  await central.queryRaw(
    `INSERT INTO public.support_tickets (id, tenant_id, subject, priority, status, notes) VALUES ($1,$2,$3,$4,'open',$5)`,
    [id, input.tenantId, input.subject, input.priority || 'normal', input.notes || '']
  );
  await central.queryRaw(
    `INSERT INTO public.central_audit_logs (id, actor, action, target_type, target_id, details_json)
     VALUES ($1,$2,'SUPPORT_TICKET_CREATED','support_ticket',$3,$4)`,
    [
      generateUuid(),
      ctx.email,
      id,
      JSON.stringify({
        source: 'central',
        module: 'control_plane',
        tenantSlug: tRows[0]?.slug ?? null,
        titleAr: `فتح تذكرة دعم: ${input.subject}`,
        summary: `${tRows[0]?.company_name ?? ''} · أولوية ${input.priority || 'normal'}`,
        after: { subject: input.subject, priority: input.priority || 'normal', status: 'open' },
      }),
    ]
  );
  return { id };
}

export async function updateSupportTicketStatus(
  ctx: AuthContext,
  input: { ticketId: string; status: 'open' | 'in_progress' | 'resolved' | 'closed'; notes?: string },
  manager: MultiTenantDbManager = getDbManager()
) {
  assertSuperAdmin(ctx);
  const central = await manager.getCentral();
  const prevRows = await central.queryRaw<{ subject: string; status: string; tenant_slug: string }>(
    `SELECT st.subject, st.status, t.slug AS tenant_slug
     FROM public.support_tickets st JOIN public.tenants t ON t.id = st.tenant_id
     WHERE st.id = $1`,
    [input.ticketId]
  );
  const prev = prevRows[0];
  if (!prev) throw new DomainError('NOT_FOUND', 'Support ticket not found', 404);
  const allowed = new Set(['open', 'in_progress', 'resolved', 'closed']);
  if (!allowed.has(input.status)) throw new DomainError('INVALID_STATUS', 'Invalid ticket status', 400);

  if (input.notes !== undefined) {
    await central.queryRaw(
      'UPDATE public.support_tickets SET status = $1, notes = $2, updated_at = NOW() WHERE id = $3',
      [input.status, input.notes, input.ticketId]
    );
  } else {
    await central.queryRaw(
      'UPDATE public.support_tickets SET status = $1, updated_at = NOW() WHERE id = $2',
      [input.status, input.ticketId]
    );
  }

  await central.queryRaw(
    `INSERT INTO public.central_audit_logs (id, actor, action, target_type, target_id, details_json)
     VALUES ($1,$2,'SUPPORT_TICKET_UPDATED','support_ticket',$3,$4)`,
    [
      generateUuid(),
      ctx.email,
      input.ticketId,
      JSON.stringify({
        source: 'central',
        module: 'control_plane',
        tenantSlug: prev.tenant_slug,
        titleAr: `تحديث حالة التذكرة: ${prev.subject}`,
        before: { status: prev.status },
        after: { status: input.status, ...(input.notes !== undefined ? { notes: input.notes } : {}) },
      }),
    ]
  );
  return { ticketId: input.ticketId, status: input.status };
}

export async function recordPlatformChange(
  ctx: AuthContext,
  input: {
    titleAr: string;
    summary?: string;
    source?: 'central' | 'tenant' | 'platform_update' | 'ui_policy';
    module?: string;
    actionCode?: string;
    targetType?: string;
    targetId?: string;
    tenantSlug?: string | null;
    department?: string | null;
    version?: string | null;
    commitRef?: string | null;
    before?: unknown;
    after?: unknown;
  },
  manager: MultiTenantDbManager = getDbManager()
) {
  const titleAr = String(input.titleAr || '').trim();
  if (!titleAr) throw new DomainError('VALIDATION_ERROR', 'عنوان التعديل مطلوب', 400);
  const isUiPref = input.source === 'ui_policy' || input.actionCode === 'UI_PREFERENCE_UPDATED';
  if (!isUiPref) {
    assertSuperAdmin(ctx);
  }
  const central = await manager.getCentral();
  const id = generateUuid();
  const source = input.source || (isUiPref ? 'ui_policy' : 'central');
  const action = (input.actionCode || (source === 'platform_update' ? 'SYSTEM_CHANGE_LOGGED' : source === 'ui_policy' ? 'UI_POLICY_UPDATED' : 'MANUAL_CHANGE_RECORDED')).toUpperCase().replace(/[^A-Z0-9_]/g, '_');
  const targetType = input.targetType || (source === 'platform_update' ? 'platform' : source === 'ui_policy' ? 'ui_policy' : 'system');
  const targetId = input.targetId || id;
  const details: Record<string, unknown> = {
    source,
    module: input.module || (source === 'ui_policy' ? 'settings' : source === 'platform_update' ? 'updates' : 'control_plane'),
    tenantSlug: ctx.isSuperAdmin ? (input.tenantSlug || ctx.tenantSlug || null) : ctx.tenantSlug,
    titleAr,
    ...(input.summary ? { summary: input.summary.trim() } : {}),
    ...(input.department ? { department: input.department } : {}),
    ...(input.version ? { version: input.version.trim() } : {}),
    ...(input.commitRef ? { commitRef: input.commitRef.trim() } : {}),
    ...(input.before !== undefined ? { before: input.before } : {}),
    ...(input.after !== undefined ? { after: input.after } : {}),
  };

  await central.queryRaw(
    `INSERT INTO public.central_audit_logs (id, actor, action, target_type, target_id, details_json)
     VALUES ($1,$2,$3,$4,$5,$6)`,
    [id, ctx.email, action, targetType, targetId, JSON.stringify(details)]
  );
  return { id, action, createdAt: new Date().toISOString(), details };
}

export async function verifyLicenseOfflineEndpoint(
  token: SignedLicenseToken,
  opts: { isOnline?: boolean; simulateDaysOffline?: number; lastSeenMonotonicMs?: number | null },
  manager: MultiTenantDbManager = getDbManager()
) {
  const keyring = getPlatformKeyring(manager.getBaseDataDir());
  const nowMs = Date.now() + (opts.simulateDaysOffline ?? 0) * 86400000;
  return verifySignedLicense(token, {
    publicKeyPem: keyring.licensePublicKeyPem,
    isOnline: opts.isOnline ?? false,
    nowMs,
    lastSeenMonotonicMs: opts.lastSeenMonotonicMs ?? null,
  });
}

export async function deleteSupportTicket(
  ctx: AuthContext,
  ticketId: string,
  manager: MultiTenantDbManager = getDbManager()
) {
  assertSuperAdmin(ctx);
  const central = await manager.getCentral();
  const rows = await central.queryRaw<{ id: string; subject: string }>('SELECT id, subject FROM public.support_tickets WHERE id = $1', [ticketId]);
  if (!rows[0]) throw new DomainError('NOT_FOUND', 'Support ticket not found', 404);
  await central.queryRaw('DELETE FROM public.support_tickets WHERE id = $1', [ticketId]);
  return { deleted: true, id: ticketId };
}

export async function deleteTenantDevice(
  ctx: AuthContext,
  deviceId: string,
  manager: MultiTenantDbManager = getDbManager()
) {
  assertSuperAdmin(ctx);
  const central = await manager.getCentral();
  const rows = await central.queryRaw<{ id: string; device_name: string }>('SELECT id, device_name FROM public.devices WHERE id = $1', [deviceId]);
  if (!rows[0]) throw new DomainError('NOT_FOUND', 'Device not found', 404);
  await central.queryRaw('DELETE FROM public.devices WHERE id = $1', [deviceId]);
  return { deleted: true, id: deviceId };
}
