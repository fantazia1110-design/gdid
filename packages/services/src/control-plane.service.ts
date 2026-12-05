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
import { DomainError, makeDocNumber, type AuthContext } from './context';

function assertSuperAdmin(ctx: AuthContext): void {
  if (!ctx.isSuperAdmin) {
    throw new DomainError('FORBIDDEN', 'Central SaaS Control Plane requires Platform Super Admin role.', 403);
  }
}

export async function getControlPlaneOverview(ctx: AuthContext, manager: MultiTenantDbManager = getDbManager()) {
  assertSuperAdmin(ctx);
  const central = await manager.getCentral();

  const plans = await central.queryRaw('SELECT * FROM public.plans ORDER BY base_price ASC');
  const tenants = await central.queryRaw<{
    id: string; slug: string; company_name: string; country_code: string; base_currency: string;
    db_name: string; db_version: number; status: string; is_beta_canary: boolean;
    contact_email: string; phone: string; tax_id: string; created_at: string;
    sub_id: string; sale_type: string; sub_status: string; seat_limit: number;
    price_amount: string; sub_currency: string; starts_at: string; ends_at: string | null;
    cloud_support_ends_at: string | null; plan_code: string; plan_name_ar: string;
    used_seats: string; device_count: string; license_key: string; pending_conflicts: number; total_synced_ops: number;
  }>(`
    SELECT t.*,
      s.id AS sub_id, s.sale_type, s.status AS sub_status, s.seat_limit,
      s.price_amount, s.currency AS sub_currency, s.starts_at, s.ends_at, s.cloud_support_ends_at,
      p.code AS plan_code, p.name_ar AS plan_name_ar,
      (SELECT COUNT(*)::text FROM public.licensed_seats ls WHERE ls.tenant_id = t.id AND ls.status = 'active') AS used_seats,
      (SELECT COUNT(*)::text FROM public.devices d WHERE d.tenant_id = t.id) AS device_count,
      (SELECT l.license_key FROM public.licenses l WHERE l.tenant_id = t.id AND l.revoked_at IS NULL ORDER BY l.issued_at DESC LIMIT 1) AS license_key,
      COALESCE(cs.pending_conflicts, 0) AS pending_conflicts,
      COALESCE(cs.total_synced_ops, 0) AS total_synced_ops
    FROM public.tenants t
    LEFT JOIN LATERAL (
      SELECT * FROM public.subscriptions s2 WHERE s2.tenant_id = t.id ORDER BY s2.created_at DESC LIMIT 1
    ) s ON TRUE
    LEFT JOIN public.plans p ON p.id = s.plan_id
    LEFT JOIN public.central_sync_status cs ON cs.tenant_id = t.id
    ORDER BY t.created_at ASC
  `);

  const licenses = await central.queryRaw(
    `SELECT l.*, t.slug AS tenant_slug, t.company_name
     FROM public.licenses l JOIN public.tenants t ON t.id = l.tenant_id
     ORDER BY l.issued_at DESC LIMIT 50`
  );
  const seats = await central.queryRaw(
    `SELECT ls.*, t.slug AS tenant_slug, t.company_name
     FROM public.licensed_seats ls JOIN public.tenants t ON t.id = ls.tenant_id
     ORDER BY ls.assigned_at DESC`
  );
  const devices = await central.queryRaw(
    `SELECT d.*, t.slug AS tenant_slug, t.company_name
     FROM public.devices d JOIN public.tenants t ON t.id = d.tenant_id
     ORDER BY d.last_seen_at DESC`
  );
  const payments = await central.queryRaw(
    `SELECT bp.*, bi.invoice_no, bi.description, t.company_name, t.slug AS tenant_slug
     FROM public.billing_payments bp
     JOIN public.billing_invoices bi ON bi.id = bp.invoice_id
     JOIN public.tenants t ON t.id = bp.tenant_id
     ORDER BY bp.paid_at DESC LIMIT 50`
  );
  const tickets = await central.queryRaw(
    `SELECT st.*, t.company_name, t.slug AS tenant_slug
     FROM public.support_tickets st JOIN public.tenants t ON t.id = st.tenant_id
     ORDER BY st.created_at DESC`
  );

  // Near-expiry alerts (<= 15 days remaining for monthly/annual subscriptions)
  const nowMs = Date.now();
  const alerts = tenants
    .filter((t) => t.ends_at && t.sale_type !== 'lifetime')
    .map((t) => {
      const daysLeft = Math.ceil((Date.parse(t.ends_at!) - nowMs) / 86400000);
      return { tenantId: t.id, slug: t.slug, companyName: t.company_name, saleType: t.sale_type, endsAt: t.ends_at, daysLeft };
    })
    .filter((a) => a.daysLeft <= 15);

  const totalRevenueUsd = payments.reduce((acc, p) => acc + Number((p as { amount: string }).amount || 0), 0);

  return {
    plans,
    tenants,
    licenses,
    seats,
    devices,
    payments,
    tickets,
    expiryAlerts: alerts,
    kpis: {
      totalTenants: tenants.length,
      activeTenants: tenants.filter((t) => t.status === 'active').length,
      totalLicensedSeats: tenants.reduce((a, t) => a + Number(t.seat_limit || 0), 0),
      usedSeats: tenants.reduce((a, t) => a + Number(t.used_seats || 0), 0),
      totalDevices: devices.length,
      totalRevenueUsd: roundMoney(totalRevenueUsd, 2),
      expiringSoon: alerts.length,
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
    [generateUuid(), ctx.email, tenantId, JSON.stringify({ slug, dbName, saleType: input.saleType, seatLimit: input.seatLimit })]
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
    await central.queryRaw('UPDATE public.tenants SET is_beta_canary = $1, updated_at = NOW() WHERE id = $2', [!tenant.is_beta_canary, tenant.id]);
    return { tenantId: tenant.id, isBetaCanary: !tenant.is_beta_canary };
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
    [generateUuid(), ctx.email, `SUB_${input.action.toUpperCase()}`, sub.id, JSON.stringify({ newSeatLimit, newSaleType, newStatus })]
  );

  return { tenantId: tenant.id, status: newStatus, saleType: newSaleType, seatLimit: newSeatLimit, endsAt: newEndsAt, cloudSupportEndsAt: newCloudEnds, newLicense };
}

export async function toggleDeviceBlock(ctx: AuthContext, deviceId: string, block: boolean, manager: MultiTenantDbManager = getDbManager()) {
  assertSuperAdmin(ctx);
  const central = await manager.getCentral();
  await central.queryRaw('UPDATE public.devices SET is_blocked = $1 WHERE id = $2', [block, deviceId]);
  return { deviceId, isBlocked: block };
}

export async function createSupportTicket(
  ctx: AuthContext,
  input: { tenantId: string; subject: string; priority: string; notes?: string },
  manager: MultiTenantDbManager = getDbManager()
) {
  assertSuperAdmin(ctx);
  const central = await manager.getCentral();
  const id = generateUuid();
  await central.queryRaw(
    `INSERT INTO public.support_tickets (id, tenant_id, subject, priority, status, notes) VALUES ($1,$2,$3,$4,'open',$5)`,
    [id, input.tenantId, input.subject, input.priority || 'normal', input.notes || '']
  );
  return { id };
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
