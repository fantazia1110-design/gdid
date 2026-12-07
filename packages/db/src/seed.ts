import {
  OFFLINE_GRACE_DAYS,
  calculateCosting,
  canonicalJson,
  generateUuid,
  hashPassword,
  issueSignedLicense,
  scaleFormulation,
  sha256Hex,
  signEd25519,
} from '@bravo/core';
import { getDbManager, type MultiTenantDbManager } from './manager';
import { getPlatformKeyring } from './keyring';
import { bootstrapTenantDatabase } from './bootstrap-tenant';

/**
 * Seeds the Central Control DB and 3 physically isolated Per-Tenant PostgreSQL DBs
 * with realistic reference industrial manufacturing data for Detergents, Cosmetics, and Perfumes.
 * Idempotent: skips already-seeded records cleanly.
 */
export async function seedAll(customManager?: MultiTenantDbManager): Promise<void> {
  const manager = customManager ?? getDbManager();
  const keyring = getPlatformKeyring(manager.getBaseDataDir());
  const central = await manager.getCentral();

  const existingAdmins = await central.queryRaw<{ count: string }>('SELECT COUNT(*)::text AS count FROM public.central_admins');
  if (Number(existingAdmins[0]?.count ?? 0) > 0) {
    console.log('[BRAVO Seed] Central database already seeded. Ensuring tenant DBs exist...');
    await manager.getTenant('bravo-elite', { createIfMissing: true });
    await manager.getTenant('elegance-maison', { createIfMissing: true });
    await manager.getTenant('nile-detergents', { createIfMissing: true });
    return;
  }

  console.log('[BRAVO Seed] Initializing Central Control DB (schema: public)...');

  const demoAdminPassword = process.env.BRAVO_SEED_PASSWORD || 'Bravo@2027!';

  // 1. Central Super Admin
  await central.queryRaw(
    `INSERT INTO public.central_admins (id, email, password_hash, full_name, role, is_active)
     VALUES ($1, 'owner@bravo-erp.com', $2, 'م. كريم المنصوري — مالك منصة BRAVO', 'super_admin', TRUE)`,
    [generateUuid(), hashPassword(demoAdminPassword)]
  );

  // 2. SaaS Plans (Monthly, Annual, Lifetime)
  const planMonthlyId = generateUuid();
  const planAnnualId = generateUuid();
  const planLifetimeId = generateUuid();

  await central.queryRaw(
    `INSERT INTO public.plans (id, code, name_ar, name_en, billing_cycle, base_price, seat_price, currency, included_seats, max_seats, includes_cloud_sync, includes_updates_months, features_json)
     VALUES
       ($1, 'growth_monthly', 'باقة النمو الشهرية', 'Growth Monthly', 'monthly', 149.0000, 19.0000, 'USD', 5, 50, TRUE, 1, '["All 3 Industrial Divisions","Offline + Auto Sync","Double-Entry Accounting","Priority Support"]'),
       ($2, 'enterprise_annual', 'باقة المصانع السنوية', 'Enterprise Annual', 'annual', 1490.0000, 15.0000, 'USD', 15, 500, TRUE, 12, '["Dedicated Isolated PostgreSQL DB","Unlimited Warehouses & Formulations","QC & 19-Step Manufacturing","Encrypted AES-256 Backups","Update Center Access"]'),
       ($3, 'pro_lifetime', 'الترخيص الدائم للمصانع', 'Industrial Lifetime License', 'lifetime', 4900.0000, 180.0000, 'USD', 8, 200, TRUE, 12, '["Perpetual Software Usage Right","Dedicated PostgreSQL DB","15-Day Signed Offline Grace","12 Months Cloud Sync & Feature Updates","Critical Security Patches Included"]')`,
    [planMonthlyId, planAnnualId, planLifetimeId]
  );

  const now = new Date();
  const addDays = (d: number) => new Date(now.getTime() + d * 86400 * 1000);

  // 3. Provision 3 Isolated Tenants
  const tenantsSpec = [
    {
      id: generateUuid(),
      slug: 'bravo-elite',
      companyName: 'مصنع برافو إيليت للمنظفات والتجميل والعطور',
      countryCode: 'EG',
      baseCurrency: 'EGP',
      email: 'admin@bravo-elite.com',
      adminName: 'أحمد الشريف',
      phone: '+20 100 555 2027',
      taxId: 'EG-419-882-310',
      planId: planAnnualId,
      planCode: 'enterprise_annual',
      saleType: 'annual' as const,
      seatLimit: 15,
      price: '1490.0000',
      endsAt: addDays(310),
      cloudEndsAt: addDays(310),
      isBetaCanary: true,
    },
    {
      id: generateUuid(),
      slug: 'elegance-maison',
      companyName: 'دار الأناقة للعطور ومستحضرات التجميل',
      countryCode: 'SA',
      baseCurrency: 'SAR',
      email: 'director@elegance-maison.sa',
      adminName: 'سارة القحطاني',
      phone: '+966 55 812 9040',
      taxId: 'SA-301294810200003',
      planId: planLifetimeId,
      planCode: 'pro_lifetime',
      saleType: 'lifetime' as const,
      seatLimit: 8,
      price: '4900.0000',
      endsAt: null,
      cloudEndsAt: addDays(240),
      isBetaCanary: false,
    },
    {
      id: generateUuid(),
      slug: 'nile-detergents',
      companyName: 'شركة النيل للمنظفات الصناعية',
      countryCode: 'EG',
      baseCurrency: 'EGP',
      email: 'ops@nile-detergents.eg',
      adminName: 'محمود عبد الرحمن',
      phone: '+20 122 390 1188',
      taxId: 'EG-508-219-441',
      planId: planMonthlyId,
      planCode: 'growth_monthly',
      saleType: 'monthly' as const,
      seatLimit: 5,
      price: '149.0000',
      endsAt: addDays(5), // Near-expiry alert demo!
      cloudEndsAt: addDays(5),
      isBetaCanary: false,
    },
  ];

  const deviceIds: { tenantId: string; deviceId: string }[] = [];

  for (const ts of tenantsSpec) {
    const dbName = `bravo_tenant_${ts.slug.replace(/-/g, '_')}`;
    await central.queryRaw(
      `INSERT INTO public.tenants (id, slug, company_name, country_code, base_currency, db_name, db_version, status, is_beta_canary, contact_email, phone, tax_id)
       VALUES ($1, $2, $3, $4, $5, $6, 1, 'active', $7, $8, $9, $10)`,
      [ts.id, ts.slug, ts.companyName, ts.countryCode, ts.baseCurrency, dbName, ts.isBetaCanary, ts.email, ts.phone, ts.taxId]
    );

    const subId = generateUuid();
    await central.queryRaw(
      `INSERT INTO public.subscriptions (id, tenant_id, plan_id, sale_type, status, seat_limit, price_amount, currency, starts_at, ends_at, cloud_support_ends_at, auto_renew)
       VALUES ($1, $2, $3, $4, 'active', $5, $6, 'USD', $7, $8, $9, $10)`,
      [subId, ts.id, ts.planId, ts.saleType, ts.seatLimit, ts.price, addDays(-55).toISOString(), ts.endsAt?.toISOString() ?? null, ts.cloudEndsAt?.toISOString() ?? null, ts.saleType !== 'lifetime']
    );

    const licenseKey = `BRV-2027-${ts.slug.toUpperCase().slice(0, 4)}-${ts.id.slice(0, 6).toUpperCase()}`;
    const signed = issueSignedLicense(
      {
        licenseKey,
        tenantId: ts.id,
        tenantSlug: ts.slug,
        companyName: ts.companyName,
        planCode: ts.planCode,
        saleType: ts.saleType,
        seatLimit: ts.seatLimit,
        offlineGraceDays: OFFLINE_GRACE_DAYS,
        issuedAt: addDays(-55).toISOString(),
        lastOnlineVerifiedAt: now.toISOString(),
        expiresAt: ts.endsAt?.toISOString() ?? null,
        cloudUpdatesUntil: ts.cloudEndsAt?.toISOString() ?? null,
        includesCloudSync: true,
        maxVersionAllowed: null,
      },
      keyring.licensePrivateKeyPem
    );

    await central.queryRaw(
      `INSERT INTO public.licenses (id, tenant_id, subscription_id, license_key, sale_type, seat_limit, offline_grace_days, payload_json, signature_b64, issued_at, last_online_verified_at, expires_at, cloud_updates_until)
       VALUES ($1, $2, $3, $4, $5, $6, 15, $7, $8, $9, $10, $11, $12)`,
      [
        generateUuid(), ts.id, subId, licenseKey, ts.saleType, ts.seatLimit,
        JSON.stringify(signed.payload), signed.signatureB64,
        addDays(-55).toISOString(), now.toISOString(),
        ts.endsAt?.toISOString() ?? null, ts.cloudEndsAt?.toISOString() ?? null,
      ]
    );

    const seatId = generateUuid();
    await central.queryRaw(
      `INSERT INTO public.licensed_seats (id, tenant_id, user_email, user_full_name, role_code, status)
       VALUES ($1, $2, $3, $4, 'company_admin', 'active')`,
      [seatId, ts.id, ts.email, ts.adminName]
    );

    const devWinId = generateUuid();
    const devMobId = generateUuid();
    await central.queryRaw(
      `INSERT INTO public.devices (id, tenant_id, seat_id, device_fingerprint, device_name, platform, app_version, last_sync_at)
       VALUES
         ($1, $2, $3, $4, 'Factory HQ Windows Workstation', 'windows', '2027.1.0', NOW()),
         ($5, $2, $3, $6, 'Warehouse Tablet Android', 'android', '2027.1.0', NOW())`,
      [devWinId, ts.id, seatId, `win-${ts.slug}-01`, devMobId, `and-${ts.slug}-02`]
    );
    deviceIds.push({ tenantId: ts.id, deviceId: devWinId }, { tenantId: ts.id, deviceId: devMobId });

    const invId = generateUuid();
    await central.queryRaw(
      `INSERT INTO public.billing_invoices (id, tenant_id, subscription_id, invoice_no, description, amount, currency, status, due_date, paid_at)
       VALUES ($1, $2, $3, $4, $5, $6, 'USD', 'paid', $7, $7)`,
      [invId, ts.id, subId, `SUB-${ts.slug.toUpperCase().slice(0, 4)}-2026-01`, `${ts.planCode} (${ts.seatLimit} seats)`, ts.price, addDays(-55).toISOString()]
    );
    await central.queryRaw(
      `INSERT INTO public.billing_payments (id, invoice_id, tenant_id, amount, currency, method, reference_no, paid_at)
       VALUES ($1, $2, $3, $4, 'USD', 'bank_transfer', $5, $6)`,
      [generateUuid(), invId, ts.id, ts.price, `WIRE-${ts.id.slice(0, 8).toUpperCase()}`, addDays(-55).toISOString()]
    );

    await central.queryRaw(
      `INSERT INTO public.central_sync_status (id, tenant_id, last_push_at, last_pull_at, pending_conflicts, total_synced_ops)
       VALUES ($1, $2, NOW(), NOW(), 0, $3)`,
      [generateUuid(), ts.id, ts.slug === 'bravo-elite' ? 142 : 28]
    );
  }

  // Extra seats for bravo-elite
  const bravoTenant = tenantsSpec[0];
  const extraStaff = [
    { email: 'production@bravo-elite.com', name: 'د. نادية حسام — مدير التصنيع والتركيبات', role: 'production_manager' },
    { email: 'warehouse@bravo-elite.com', name: 'خالد فؤاد — أمين المخازن', role: 'warehouse_keeper' },
    { email: 'accounting@bravo-elite.com', name: 'طارق سالم — رئيس الحسابات', role: 'accountant' },
    { email: 'sales@bravo-elite.com', name: 'مي عبد العزيز — مدير المبيعات', role: 'sales_manager' },
    { email: 'cashier@bravo-elite.com', name: 'يوسف هاني — أمين الكاشير', role: 'cashier' },
  ];
  for (const st of extraStaff) {
    await central.queryRaw(
      `INSERT INTO public.licensed_seats (id, tenant_id, user_email, user_full_name, role_code, status)
       VALUES ($1, $2, $3, $4, $5, 'active')`,
      [generateUuid(), bravoTenant.id, st.email, st.name, st.role]
    );
  }

  // Support ticket
  await central.queryRaw(
    `INSERT INTO public.support_tickets (id, tenant_id, subject, priority, status, notes)
     VALUES
       ($1, $2, 'إعداد طابعة باركود حرارية لخط العطور', 'normal', 'in_progress', 'تم إرسال ملف التعريف وإعداد مقاس الملصق 50x30mm'),
       ($3, $4, 'طلب ترقية من الباقة الشهرية إلى السنوية قبل التجديد', 'high', 'open', 'يرغب العميل في إضافة 5 مقاعد إضافية')`,
    [generateUuid(), bravoTenant.id, generateUuid(), tenantsSpec[2].id]
  );

  // Update Center initial signed releases
  const rel1Manifest = { version: '2027.1.0', channel: 'stable', dbMigrationVersion: 1 };
  const rel1Sha = sha256Hex(canonicalJson(rel1Manifest));
  const rel1Id = generateUuid();
  await central.queryRaw(
    `INSERT INTO public.releases (id, version, channel, platforms_json, update_types_json, changelog_ar, changelog_en, artifact_url, artifact_sha256, signature_b64, min_compatible_version, db_migration_version, status, created_by, created_at)
     VALUES ($1, '2027.1.0', 'stable', '["web","windows","android","ios","ipados"]', '["system","design","features","database"]',
       'الإطلاق الرسمي لمنصة BRAVO ERP 2027 مع عزل قواعد البيانات، التركيبات الذكية، حاسبة التكاليف، المزامنة Offline، والمحاسبة بالقيد المزدوج.',
       'Official GA release of BRAVO ERP 2027 with isolated PostgreSQL multi-tenancy, formulation engine, costing, offline sync, and double-entry accounting.',
       'https://releases.bravo-erp.example/v2027.1.0/bravo-setup.exe', $2, $3, '2027.1.0', 1, 'completed', 'owner@bravo-erp.com', $4)`,
    [
      rel1Id,
      rel1Sha,
      signEd25519(canonicalJson({ ...rel1Manifest, artifactSha256: rel1Sha }), keyring.updatePrivateKeyPem),
      new Date(Date.now() - 96 * 3600000).toISOString(),
    ]
  );

  const rel2Manifest = { version: '2027.1.1-beta.1', channel: 'beta', dbMigrationVersion: 2 };
  const rel2Sha = sha256Hex(canonicalJson(rel2Manifest));
  const rel2Id = generateUuid();
  await central.queryRaw(
    `INSERT INTO public.releases (id, version, channel, platforms_json, update_types_json, changelog_ar, changelog_en, artifact_url, artifact_sha256, signature_b64, min_compatible_version, db_migration_version, status, created_by, created_at)
     VALUES ($1, '2027.1.1-beta.1', 'beta', '["web","windows","android"]', '["database","features","security"]',
       'إضافة مرجع شهادة الجودة على التشغيلات (Migration v2) وتحسين سرعة مزامنة الكاشير في وضع Offline.',
       'Adds QC certificate reference column to stock batches (Migration v2) and improves offline POS sync latency.',
       'https://releases.bravo-erp.example/v2027.1.1-beta.1/bravo-setup.exe', $2, $3, '2027.1.0', 2, 'rolling_out', 'owner@bravo-erp.com', $4)`,
    [
      rel2Id,
      rel2Sha,
      signEd25519(canonicalJson({ ...rel2Manifest, artifactSha256: rel2Sha }), keyring.updatePrivateKeyPem),
      new Date(Date.now() - 72 * 3600000).toISOString(),
    ]
  );
  await central.queryRaw(
    `INSERT INTO public.release_rollouts (id, release_id, rollout_percent, target_mode, target_tenant_ids_json, status)
     VALUES ($1, $2, 25, 'canary', $3, 'active')`,
    [generateUuid(), rel2Id, JSON.stringify([bravoTenant.id])]
  );
  for (const d of deviceIds) {
    await central.queryRaw(
      `INSERT INTO public.device_update_statuses (id, release_id, tenant_id, device_id, status)
       VALUES ($1, $2, $3, $4, 'installed')`,
      [generateUuid(), rel1Id, d.tenantId, d.deviceId]
    );
  }

  // Signed platform evolution releases reflecting verified BRAVO ERP 2027 updates
  const extraReleases = [
    {
      version: '2027.2.0',
      channel: 'stable',
      dbMigrationVersion: 2,
      types: '["design","features"]',
      changelogAr: 'إطلاق محرك الألوان والخلفيات المخصصة لـ 17 قسمًا (وضع داكن وفاتح Gemstone) مع انتقالات سلسة وتوافق كامل للتباين.',
      changelogEn: '17-section custom color palette & ambient canvas engine for Dark Obsidian and Light Gemstone themes.',
      status: 'completed',
      hoursAgo: 48,
      commitRef: 'bf0b1bb',
    },
    {
      version: '2027.2.1',
      channel: 'stable',
      dbMigrationVersion: 2,
      types: '["features","formulations"]',
      changelogAr: 'إضافة محرر خطوات وطريقة التحضير (SOP) التفاعلي ومواصفات السلامة والمعدات وفحوص الجودة داخل نافذة إنشاء التركيبة والإصدار الجديد.',
      changelogEn: 'Interactive SOP preparation steps builder plus safety, equipment, and QC specs in Formulations Create & New Version modals.',
      status: 'completed',
      hoursAgo: 26,
      commitRef: 'ebbaa72',
    },
    {
      version: '2027.3.0',
      channel: 'stable',
      dbMigrationVersion: 2,
      types: '["security","database","features"]',
      changelogAr: 'تطبيق الفصل الكامل 100% بدون أي تداخل بين الأقسام الرئيسية الثلاثة (المنظفات، مستحضرات التجميل، العطور) في قاعدة البيانات و11 خدمة و12 مسار API وحماية HTTP 403.',
      changelogEn: 'Strict zero-overlap isolation across Detergents, Cosmetics, and Perfumes across DB, 11 services, 12 API routes, and HTTP 403 guards.',
      status: 'completed',
      hoursAgo: 12,
      commitRef: '28f3707',
    },
    {
      version: '2027.3.1',
      channel: 'stable',
      dbMigrationVersion: 2,
      types: '["design","ux"]',
      changelogAr: 'تنظيف تسميات الأقسام في جميع الشاشات والبيانات المبدئية ليظهر كل قسم باسمه الطبيعي المستقل (المنظفات، مستحضرات التجميل، العطور) دون تكرار عبارات مقيدة.',
      changelogEn: 'Cleaned repetitive department badges across UI & seed data so each primary division displays naturally.',
      status: 'completed',
      hoursAgo: 4,
      commitRef: 'f00b5a0',
    },
    {
      version: '2027.4.0',
      channel: 'stable',
      dbMigrationVersion: 2,
      types: '["design","ux","control_plane","audit"]',
      changelogAr: 'تعميم تأثيرات المرور والأنيميشن التفاعلية (Spotlight + Lift + Specular Sheen + Stagger) من لوحة التحكم على جميع الـ 17 صفحة، وإضافة سجل التعديلات المركزي الحي الذي يوثّق تلقائيًا كل تعديل في الشركات والإعدادات والنظام المركزي.',
      changelogEn: 'Unified Dashboard hover/spotlight/sheen/stagger motion system across all 17 pages plus automatic live Central Change Log mirroring in Control Plane.',
      status: 'completed',
      hoursAgo: 0.2,
      commitRef: 'HEAD',
    },
  ];

  const latestRelId = generateUuid();
  for (let i = 0; i < extraReleases.length; i++) {
    const er = extraReleases[i];
    const m = { version: er.version, channel: er.channel, dbMigrationVersion: er.dbMigrationVersion };
    const sha = sha256Hex(canonicalJson(m));
    const sig = signEd25519(canonicalJson({ ...m, artifactSha256: sha }), keyring.updatePrivateKeyPem);
    const rId = i === extraReleases.length - 1 ? latestRelId : generateUuid();
    const tsIso = new Date(Date.now() - er.hoursAgo * 3600000).toISOString();
    await central.queryRaw(
      `INSERT INTO public.releases (id, version, channel, platforms_json, update_types_json, changelog_ar, changelog_en, artifact_url, artifact_sha256, signature_b64, min_compatible_version, db_migration_version, status, created_by, created_at)
       VALUES ($1,$2,$3,'["web","windows","android","ios","ipados"]',$4,$5,$6,$7,$8,$9,'2027.1.0',$10,$11,'owner@bravo-erp.com',$12)`,
      [
        rId, er.version, er.channel, er.types, er.changelogAr, er.changelogEn,
        `https://releases.bravo-erp.example/v${er.version}/manifest.json`, sha, sig, er.dbMigrationVersion, er.status, tsIso,
      ]
    );
  }

  // Initial Central Control Audit Trail documenting tenant provisioning & verified platform changes
  const seedAuditEntries: Array<{
    actor: string;
    action: string;
    targetType: string;
    targetId: string;
    hoursAgo: number;
    details: Record<string, unknown>;
  }> = [
    {
      actor: 'owner@bravo-erp.com',
      action: 'TENANT_PROVISIONED',
      targetType: 'tenant',
      targetId: bravoTenant.id,
      hoursAgo: 72,
      details: {
        source: 'central',
        module: 'control_plane',
        tenantSlug: 'bravo-elite',
        titleAr: 'تأسيس الشركة وقاعدة البيانات: مصانع برافو إيليت',
        summary: 'إنشاء قاعدة bravo_tenant_bravo_elite المعزولة (schema: public) مع ترخيص Ed25519 سنوي و12 مقعدًا',
      },
    },
    {
      actor: 'owner@bravo-erp.com',
      action: 'TENANT_PROVISIONED',
      targetType: 'tenant',
      targetId: tenantsSpec[1].id,
      hoursAgo: 68,
      details: {
        source: 'central',
        module: 'control_plane',
        tenantSlug: 'elegance-maison',
        titleAr: 'تأسيس الشركة وقاعدة البيانات: دار إليجانس للعطور',
        summary: 'ترخيص دائم (مدى الحياة) مع دعم سحابي وتحديثات موقّعة و20 مقعدًا',
      },
    },
    {
      actor: 'owner@bravo-erp.com',
      action: 'TENANT_PROVISIONED',
      targetType: 'tenant',
      targetId: tenantsSpec[2].id,
      hoursAgo: 64,
      details: {
        source: 'central',
        module: 'control_plane',
        tenantSlug: 'nile-detergents',
        titleAr: 'تأسيس الشركة وقاعدة البيانات: النيل للمنظفات الصناعية',
        summary: 'باقة شهرية مع 6 مقاعد ومراقبة تلقائية لقرب انتهاء الاشتراك',
      },
    },
    {
      actor: 'owner@bravo-erp.com',
      action: 'SYSTEM_UPDATE_DEPLOYED',
      targetType: 'release',
      targetId: '2027.2.0',
      hoursAgo: 48,
      details: {
        source: 'platform_update',
        module: 'settings',
        version: '2027.2.0',
        commitRef: 'bf0b1bb',
        titleAr: 'تفعيل محرك الألوان والخلفيات المخصصة لـ 17 قسمًا',
        summary: 'لوحة ألوان مستقلة وخلفيات متدرجة لكل وحدة في النظامين الداكن والفاتح',
      },
    },
    {
      actor: 'owner@bravo-erp.com',
      action: 'SYSTEM_UPDATE_DEPLOYED',
      targetType: 'release',
      targetId: '2027.2.1',
      hoursAgo: 26,
      details: {
        source: 'platform_update',
        module: 'formulations',
        version: '2027.2.1',
        commitRef: 'ebbaa72',
        titleAr: 'إضافة محرر خطوات وطريقة التحضير (SOP) ومواصفات السلامة',
        summary: 'دعم مراحل التحضير، معدات الحماية، وفحوص الجودة في نافذتي إنشاء التركيبة والإصدار الجديد',
      },
    },
    {
      actor: 'production@bravo-elite.com',
      action: 'FORMULATION_CREATED',
      targetType: 'formulation',
      targetId: 'FRM-DET-001',
      hoursAgo: 18,
      details: {
        source: 'tenant',
        module: 'formulations',
        tenantSlug: 'bravo-elite',
        department: 'detergents',
        titleAr: 'اعتماد تركيبة سائل أطباق ليمون فائق التركيز',
        summary: 'الكود FRM-DET-001 · إصدار v1 · قسم المنظفات · مع خطوات SOP كاملة',
      },
    },
    {
      actor: 'owner@bravo-erp.com',
      action: 'SYSTEM_UPDATE_DEPLOYED',
      targetType: 'release',
      targetId: '2027.3.0',
      hoursAgo: 12,
      details: {
        source: 'platform_update',
        module: 'control_plane',
        version: '2027.3.0',
        commitRef: '28f3707',
        titleAr: 'تطبيق الفصل الكامل 100% بين الأقسام الرئيسية الثلاثة',
        summary: 'عزل تام للمخازن والخامات والتركيبات والتصنيع والمبيعات والحسابات (4110/4120/4130) مع 29/29 اختبارًا ناجحًا',
      },
    },
    {
      actor: 'admin@bravo-elite.com',
      action: 'INVOICE_CREATED',
      targetType: 'invoice',
      targetId: 'INV-PER-2026-001',
      hoursAgo: 7,
      details: {
        source: 'tenant',
        module: 'sales',
        tenantSlug: 'bravo-elite',
        department: 'perfumes',
        titleAr: 'إصدار فاتورة مبيعات معتمدة وترحيل القيد التلقائي',
        summary: 'INV-PER-2026-001 · قسم العطور · حساب الإيراد 4130',
      },
    },
    {
      actor: 'owner@bravo-erp.com',
      action: 'SYSTEM_UPDATE_DEPLOYED',
      targetType: 'release',
      targetId: '2027.3.1',
      hoursAgo: 4,
      details: {
        source: 'platform_update',
        module: 'settings',
        version: '2027.3.1',
        commitRef: 'f00b5a0',
        titleAr: 'تنظيف تسميات الأقسام الرئيسية في كل الشاشات',
        summary: 'إزالة عبارات "فقط" و"(مغلق ومستقل)" المتكررة مع بقاء الفصل الكامل للبيانات بالخلفية',
      },
    },
    {
      actor: 'owner@bravo-erp.com',
      action: 'UI_POLICY_UPDATED',
      targetType: 'ui_policy',
      targetId: 'global-motion-v2027.4',
      hoursAgo: 0.3,
      details: {
        source: 'ui_policy',
        module: 'settings',
        version: '2027.4.0',
        titleAr: 'تعميم تأثيرات المرور والأنيميشن على جميع الصفحات (17 وحدة)',
        summary: 'تفعيل Spotlight التفاعلي 60fps، رفع البطاقات، لمعان الأزرار، شريط التمييز لصفوف الجداول، وظهور الأقسام المتتابع',
        after: { hoverEffects: true, glowEffects: true, pageTransitions: true, pressRipple: true, zoomPreview: true, durationMs: 260 },
      },
    },
    {
      actor: 'owner@bravo-erp.com',
      action: 'SYSTEM_UPDATE_DEPLOYED',
      targetType: 'release',
      targetId: '2027.4.0',
      hoursAgo: 0.1,
      details: {
        source: 'platform_update',
        module: 'control_plane',
        version: '2027.4.0',
        titleAr: 'تفعيل سجل التعديلات المركزي الحي داخل النظام المركزي',
        summary: 'تسجيل تلقائي وفوري لكل تعديل يتم على الشركات والتراخيص والإعدادات والمظهر وعمليات الـ 14 خدمة مع فلاتر وعارض الفروقات',
      },
    },
    {
      actor: 'owner@bravo-erp.com',
      action: 'UI_POLICY_UPDATED',
      targetType: 'ui_policy',
      targetId: 'dashboard-kpi-detergents-palette',
      hoursAgo: 0.02,
      details: {
        source: 'ui_policy',
        module: 'dashboard',
        version: '2027.4.0',
        titleAr: 'تمييز لون بطاقة السيولة النقدية والبنوك في لوحة المنظفات',
        summary: 'منع تكرار اللون الأزرق بين بطاقة إجمالي الإيرادات (لون قسم المنظفات #0284c7) وبطاقة السيولة النقدية بتغيير لون السيولة إلى البنفسجي (#7c3aed) داخل المنظفات',
        before: { detergentsRevenueAccent: '#0284c7', detergentsCashAccent: '#38bdf8' },
        after: { detergentsRevenueAccent: '#0284c7', detergentsCashAccent: '#7c3aed' },
      },
    },
    {
      actor: 'owner@bravo-erp.com',
      action: 'UI_POLICY_UPDATED',
      targetType: 'ui_policy',
      targetId: 'dashboard-world-adaptive-theme',
      hoursAgo: 0.01,
      details: {
        source: 'ui_policy',
        module: 'dashboard',
        version: '2027.4.0',
        titleAr: 'ربط لون وخلفية لوحة التحكم بهوية كل قسم رئيسي تلقائيًا',
        summary: 'لوحة التحكم الآن تأخذ لون القسم المفتوح بالكامل (الخلفية، الإضاءة المحيطة، النقاط، الحدود، التبويبات، زر القائمة الجانبية، والبانر): أزرق للمنظفات #0284c7، بنفسجي لمستحضرات التجميل #7c3aed، وذهبي للعطور #c2831a',
        before: { dashboardTheme: 'fixed-royal-gold (#d97706)' },
        after: { detergents: '#0284c7', cosmetics: '#7c3aed', perfumes: '#c2831a' },
      },
    },
    {
      actor: 'owner@bravo-erp.com',
      action: 'UI_POLICY_UPDATED',
      targetType: 'ui_policy',
      targetId: 'global-font-scale-text-clarity',
      hoursAgo: 0.005,
      details: {
        source: 'ui_policy',
        module: 'settings',
        version: '2027.4.0',
        titleAr: 'إضافة التحكم الشامل في حجم الخط (85%–135%) وتوضيح النصوص العالي',
        summary: 'رفع تباين النصوص الأساسية والثانوية والفرعية في الوضع الليلي والنهاري وتفعيل مقياس حجم خط عام يشمل جميع الجداول والبطاقات والقوائم من الشريط العلوي ومن استوديو الخطوط',
        after: { fontScale: 100, minScale: 85, maxScale: 135, highContrastText: true },
      },
    },
    {
      actor: 'owner@bravo-erp.com',
      action: 'FX_USD_RATES_SYNCED',
      targetType: 'currency',
      targetId: 'global-usd-currency-engine',
      hoursAgo: 0.002,
      details: {
        source: 'ui_policy',
        module: 'settings',
        version: '2027.4.0',
        titleAr: 'إطلاق شارة العملات اللامعة والتحويل الشامل المربوط بالدولار (14 عملة)',
        summary: 'شارة معدنية لامعة بمكوّن CurrencyBadge في الشريط العلوي والإعدادات مع اختيار عملة موحدة للبرنامج كله، ربط تلقائي بمرجع الدولار (USD Anchor)، تحديث تلقائي لأسعار الصرف، ومحوّل فوري وإعادة حساب لـ rate_to_base',
        after: { anchor: 'USD', supportedCurrencies: 14, autoSyncFx: true, gleamingBadge: true },
      },
    },
    {
      actor: 'owner@bravo-erp.com',
      action: 'CURRENCY_POLICY_UPDATED',
      targetType: 'ui_policy',
      targetId: 'central-currency-badge-policy',
      hoursAgo: 0.001,
      details: {
        source: 'ui_policy',
        module: 'currency',
        version: '2027.4.1',
        titleAr: 'تعميم شارات العملات بدون رعشة وربطها الكامل بالنظام المركزي (عربي / إنجليزي / فرنسي)',
        summary: 'إصلاح وميض 0.01ms في prefers-reduced-motion، إزالة التكرار عن بطاقات KPI، لغة واحدة صافية للشارات (AR/EN/FR) بدون أعلام ويندوز المختلطة، وتعميم الشارة اللامعة على 155+ موضعاً وحقول الإدخال مع لوحة تحكم مركزية كاملة (إظهار الشارات، اللمعان، السرعة، الشدة، لغة الشارة، وضوح النصوص، حجم الخط)',
        after: {
          showCurrencyChips: true,
          currencyGleamEnabled: true,
          currencyGleamSpeed: 'balanced',
          currencyGleamIntensity: 'rich',
          currencyBadgeLanguage: 'auto',
          supportedLocales: ['ar', 'en', 'fr'],
          totalSettingsSpecs: 54,
        },
      },
    },
    {
      actor: 'owner@bravo-erp.com',
      action: 'UI_POLICY_UPDATED',
      targetType: 'ui_policy',
      targetId: 'auto-numeral-system-engine',
      hoursAgo: 0.0005,
      details: {
        source: 'ui_policy',
        module: 'settings',
        version: '2027.4.2',
        titleAr: 'تفعيل محرك الأرقام التلقائي الشامل (عربي ١٢٣ / إنجليزي 123) لكل الحالي والجديد',
        summary: 'محرك موحّد (auto / arabic_indic / western) يحوّل تلقائيًا جميع الأرقام في الجداول والبطاقات والرسوم البيانية والتواريخ والنوافذ وأي عنصر يُنشأ مستقبلًا مع حماية الأكواد والروابط والإيميلات وبصمات SHA-256، وتطبيع إدخال ولصق الأرقام العربية والفارسية في الحقول وDecimal.js وZod ونتائج البحث',
        after: {
          numeralStyleDefault: 'western',
          modes: ['western', 'auto', 'arabic_indic'],
          autoDomSync: true,
          arabicKeyboardInputNormalize: true,
          decimalJsLocalizedParse: true,
        },
      },
    },
  ];

  for (const a of seedAuditEntries) {
    await central.queryRaw(
      `INSERT INTO public.central_audit_logs (id, actor, action, target_type, target_id, details_json, created_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7)`,
      [
        generateUuid(),
        a.actor,
        a.action,
        a.targetType,
        a.targetId,
        JSON.stringify(a.details),
        new Date(Date.now() - a.hoursAgo * 3600000).toISOString(),
      ]
    );
  }

  // 4. Bootstrap all 3 isolated tenant PostgreSQL DBs
  for (const ts of tenantsSpec) {
    const conn = await manager.getTenant(ts.slug, { createIfMissing: true });
    await bootstrapTenantDatabase(conn, {
      baseCurrency: ts.baseCurrency,
      countryCode: ts.countryCode,
      adminEmail: ts.email,
      adminName: ts.adminName,
      adminPassword: demoAdminPassword,
      companyName: ts.companyName,
    });
  }

  // 5. Populate rich industrial reference data inside Tenant #1 (`bravo-elite`)
  await seedBravoEliteTenant(manager, demoAdminPassword);

  // 6. Populate distinct isolated record inside Tenant #2 (`elegance-maison`) to demonstrate strict separation
  await seedEleganceMaisonMinimal(manager);

  console.log('[BRAVO Seed] Completed successfully across Central DB + 3 isolated Tenant DBs.');
}

async function seedBravoEliteTenant(manager: MultiTenantDbManager, demoPassword: string): Promise<void> {
  const conn = await manager.getTenant('bravo-elite');
  const now = new Date();
  const addDays = (d: number) => new Date(now.getTime() + d * 86400 * 1000);

  // Staff accounts
  const staff = [
    { email: 'production@bravo-elite.com', name: 'د. نادية حسام', role: 'production_manager' },
    { email: 'warehouse@bravo-elite.com', name: 'خالد فؤاد', role: 'warehouse_keeper' },
    { email: 'accounting@bravo-elite.com', name: 'طارق سالم', role: 'accountant' },
    { email: 'sales@bravo-elite.com', name: 'مي عبد العزيز', role: 'sales_manager' },
    { email: 'cashier@bravo-elite.com', name: 'يوسف هاني', role: 'cashier' },
  ];
  for (const s of staff) {
    await conn.queryRaw(
      `INSERT INTO public.users (id, email, password_hash, full_name, role_code, is_active, seat_active)
       VALUES ($1, $2, $3, $4, $5, TRUE, TRUE) ON CONFLICT (email) DO NOTHING`,
      [generateUuid(), s.email, hashPassword(demoPassword), s.name, s.role]
    );
  }

  // 9 Dedicated Warehouses (3 strictly isolated per Industrial Department)
  const whDetRmId = (await conn.queryRaw<{ id: string }>(`SELECT id FROM public.warehouses WHERE code = 'WH-DET-RM'`))[0].id;
  const whCosRmId = (await conn.queryRaw<{ id: string }>(`SELECT id FROM public.warehouses WHERE code = 'WH-COS-RM'`))[0].id;
  const whPerRmId = (await conn.queryRaw<{ id: string }>(`SELECT id FROM public.warehouses WHERE code = 'WH-PER-RM'`))[0].id;
  const whDetPkgId = generateUuid();
  const whDetFgId = generateUuid();
  const whCosPkgId = generateUuid();
  const whCosFgId = generateUuid();
  const whPerPkgId = generateUuid();
  const whPerFgId = generateUuid();
  await conn.queryRaw(
    `INSERT INTO public.warehouses (id, code, name_ar, name_en, department, location, manager_name) VALUES
       ($1, 'WH-DET-PKG', 'مستودع عبوات واستيكرات المنظفات', 'Detergents Packaging Warehouse', 'detergents', 'قطاع المنظفات B1 — 6 أكتوبر', 'خالد فؤاد'),
       ($2, 'WH-DET-FG', 'مستودع منتجات المنظفات التامة', 'Detergents Finished Goods Warehouse', 'detergents', 'صالة شحن المنظفات — 6 أكتوبر', 'عمر شوقي'),
       ($3, 'WH-COS-PKG', 'مستودع عبوات مستحضرات التجميل (GMP)', 'Cosmetics Packaging Warehouse', 'cosmetics', 'غرفة نظيفة C1 — 6 أكتوبر', 'ريم حسن'),
       ($4, 'WH-COS-FG', 'مستودع منتجات التجميل التامة', 'Cosmetics Finished Goods Warehouse', 'cosmetics', 'مخزن مكيّف C2 — 6 أكتوبر', 'سلمى طارق'),
       ($5, 'WH-PER-PKG', 'مستودع زجاجات وأغطية العطور', 'Perfumes Glassware & Caps Warehouse', 'perfumes', 'قطاع العطور D1 — 6 أكتوبر', 'رامي نبيل'),
       ($6, 'WH-PER-FG', 'مستودع العطور الجاهزة والمعتّقة', 'Perfumes Finished & Maceration Vault', 'perfumes', 'خزنة التعتيق المبردة D2 — 6 أكتوبر', 'كريم فوزي')`,
    [whDetPkgId, whDetFgId, whCosPkgId, whCosFgId, whPerPkgId, whPerFgId]
  );

  // 9 Dedicated Partners (2 suppliers + 1 customer strictly isolated per department — zero cross-department overlap!)
  const supDetChemId = generateUuid();
  const supDetPkgId = generateUuid();
  const custDetId = generateUuid();
  const supCosChemId = generateUuid();
  const supCosPkgId = generateUuid();
  const custCosId = generateUuid();
  const supPerOilId = generateUuid();
  const supPerPkgId = generateUuid();
  const custPerId = generateUuid();

  await conn.queryRaw(
    `INSERT INTO public.partners (id, code, partner_type, department, name, phone, email, address, country_code, currency_code, tax_id, credit_limit, balance, rating) VALUES
       ($1, 'SUP-DET-01', 'supplier', 'detergents', 'المتحدة للكيماويات الصناعية (BASF)', '+20 2 3833 4100', 'detergents@unitedchem.eg', 'العاشر من رمضان، مصر', 'EG', 'EGP', 'EG-111-222-333', 500000, -48500, 4.90),
       ($2, 'SUP-DET-02', 'supplier', 'detergents', 'الدلتا لعبوات الـ PET والجراكن الصناعية', '+20 100 778 9020', 'sales@deltapack.eg', 'العبور الصناعية، مصر', 'EG', 'EGP', 'EG-209-443-812', 250000, -14200, 4.65),
       ($3, 'CUS-DET-01', 'customer', 'detergents', 'سلسلة هايبر رويال ماركت', '+20 2 2617 9900', 'purchasing@hyperroyal.eg', 'التجمع الخامس، القاهرة', 'EG', 'EGP', 'EG-771-902-114', 400000, 62500, 4.95),
       ($4, 'SUP-COS-01', 'supplier', 'cosmetics', 'بيو أكتيف لخامات التجميل والفيتامينات (GMP)', '+49 89 4120 9900', 'orders@bioactive-cos.de', 'ميونخ، ألمانيا', 'DE', 'EUR', 'DE-449102841', 420000, -31000, 4.92),
       ($5, 'SUP-COS-02', 'supplier', 'cosmetics', 'أوبال لزجاجات السيروم وعبوات التجميل', '+20 102 334 5511', 'cosmetics@opalglass.eg', 'برج العرب، الإسكندرية', 'EG', 'EGP', 'EG-318-550-219', 220000, -9800, 4.75),
       ($6, 'CUS-COS-01', 'customer', 'cosmetics', 'مجموعة لافندر للتجميل والصيدليات', '+20 111 452 7788', 'supply@lavenderbeauty.eg', 'الشيخ زايد، الجيزة', 'EG', 'EGP', 'EG-882-334-510', 300000, 38400, 4.80),
       ($7, 'SUP-PER-01', 'supplier', 'perfumes', 'غراس أروما للزيوت العطرية الفرنسية والإيثانول', '+33 4 93 36 00 12', 'export@grasse-aroma.fr', 'Grasse, France', 'FR', 'EUR', 'FR-884920192', 450000, -22000, 4.88),
       ($8, 'SUP-PER-02', 'supplier', 'perfumes', 'كريستال فلاجون لزجاجات العطور والأغطية الذهبية', '+39 02 9182 4401', 'luxury@flacon-it.com', 'ميلانو، إيطاليا', 'IT', 'EUR', 'IT-771290441', 280000, -16400, 4.82),
       ($9, 'CUS-PER-01', 'customer', 'perfumes', 'بوتيك الشرق للعطور الفاخرة', '+966 50 314 8822', 'buyers@orientboutique.sa', 'الرياض، السعودية', 'SA', 'SAR', 'SA-310442198000003', 600000, 45000, 4.90)`,
    [supDetChemId, supDetPkgId, custDetId, supCosChemId, supCosPkgId, custCosId, supPerOilId, supPerPkgId, custPerId]
  );

  // 100% Isolated Items per Industrial Department (ZERO 'general' orphans, ZERO cross-department ingredients!)
  const itemSpec = [
    // === DETERGENTS (12 items) ===
    { key: 'waterDet', code: 'RM-DET-WTR', barcode: '6221001000011', ar: 'ماء منزوع الأيونات (RO)', en: 'Deionized RO Water', type: 'raw_material', dept: 'detergents', uom: 'kg', density: '1.000000', policy: 'FIFO', buy: 1.5, sell: 0, min: 400, max: 4000, wh: whDetRmId, rack: 'DET-T1', qty: 1800, expDays: 365, sup: supDetChemId },
    { key: 'sles', code: 'RM-SLES-70', barcode: '6221001000028', ar: 'تكسابون SLES 70%', en: 'Sodium Laureth Sulfate 70%', type: 'chemical', dept: 'detergents', uom: 'kg', density: '1.050000', policy: 'FEFO', buy: 92, sell: 0, min: 150, max: 1500, wh: whDetRmId, rack: 'DET-A1', qty: 640, expDays: 290, sup: supDetChemId },
    { key: 'labsa', code: 'RM-LABSA-96', barcode: '6221001000035', ar: 'سلفونيك أسيد 96% (LABSA)', en: 'Linear Alkyl Benzene Sulfonic Acid 96%', type: 'chemical', dept: 'detergents', uom: 'kg', density: '1.060000', policy: 'FEFO', buy: 84, sell: 0, min: 200, max: 2000, wh: whDetRmId, rack: 'DET-A2', qty: 520, expDays: 320, sup: supDetChemId },
    { key: 'naoh', code: 'RM-NAOH-99', barcode: '6221001000042', ar: 'صودا كاوية قشور 99%', en: 'Caustic Soda Flakes 99%', type: 'chemical', dept: 'detergents', uom: 'kg', density: '2.130000', policy: 'FIFO', buy: 48, sell: 0, min: 50, max: 600, wh: whDetRmId, rack: 'DET-A3', qty: 180, expDays: 500, sup: supDetChemId },
    { key: 'betaine', code: 'RM-CAPB-30', barcode: '6221001000059', ar: 'كوكاميدوبروبيل بيتائين (معزز رغوة)', en: 'Cocamidopropyl Betaine 30%', type: 'chemical', dept: 'detergents', uom: 'kg', density: '1.040000', policy: 'FEFO', buy: 78, sell: 0, min: 80, max: 800, wh: whDetRmId, rack: 'DET-A4', qty: 65, expDays: 240, sup: supDetChemId }, // Low stock alert
    { key: 'lemonFrag', code: 'RM-FRG-LEM', barcode: '6221001000127', ar: 'عطر ليمون صناعي مركز للمنظفات', en: 'Fresh Lemon Detergent Fragrance', type: 'fragrance', dept: 'detergents', uom: 'kg', density: '0.890000', policy: 'FEFO', buy: 420, sell: 0, min: 15, max: 150, wh: whDetRmId, rack: 'DET-A5', qty: 46, expDays: 300, sup: supDetChemId },
    { key: 'preservDet', code: 'RM-DET-PRV', barcode: '6221001000165', ar: 'مادة حافظة صناعية للمنظفات (CMIT/MIT)', en: 'Industrial Detergent Biocide (CMIT/MIT)', type: 'chemical', dept: 'detergents', uom: 'kg', density: '1.102000', policy: 'FEFO', buy: 295, sell: 0, min: 15, max: 150, wh: whDetRmId, rack: 'DET-A6', qty: 58, expDays: 380, sup: supDetChemId },
    { key: 'salt', code: 'RM-NACL-01', barcode: '6221001000158', ar: 'ملح صناعي نقي لتعديل اللزوجة', en: 'Pure Industrial Sodium Chloride', type: 'raw_material', dept: 'detergents', uom: 'kg', density: '2.160000', policy: 'FIFO', buy: 6, sell: 0, min: 100, max: 1000, wh: whDetRmId, rack: 'DET-A7', qty: 400, expDays: 900, sup: supDetChemId },
    { key: 'pkgDetBottle', code: 'PK-BTL-1L', barcode: '6221002000018', ar: 'عبوة PET شفافة 1 لتر للمنظفات', en: '1L Clear PET Detergent Bottle', type: 'bottle', dept: 'detergents', uom: 'pcs', density: null, policy: 'FIFO', buy: 6.5, sell: 0, min: 500, max: 10000, wh: whDetPkgId, rack: 'DP-01', qty: 3200, expDays: null, sup: supDetPkgId },
    { key: 'pkgDetLabel', code: 'PK-DET-LBL', barcode: '6221002000049', ar: 'استيكر مقاوم للماء — عبوات المنظفات', en: 'Waterproof Detergent Label', type: 'label', dept: 'detergents', uom: 'pcs', density: null, policy: 'FIFO', buy: 1.75, sell: 0, min: 800, max: 15000, wh: whDetPkgId, rack: 'DP-02', qty: 4200, expDays: null, sup: supDetPkgId },
    { key: 'pkgDetCarton', code: 'PK-DET-CTN', barcode: '6221002000056', ar: 'كرتونة شحن منظفات (12 عبوة × 1 لتر)', en: 'Detergents Master Carton (12 pcs)', type: 'carton', dept: 'detergents', uom: 'pcs', density: null, policy: 'FIFO', buy: 14, sell: 0, min: 100, max: 2000, wh: whDetPkgId, rack: 'DP-03', qty: 410, expDays: null, sup: supDetPkgId },
    { key: 'fgDish', code: 'FG-DET-001', barcode: '6221003000015', ar: 'برافو كريستال سائل أطباق بالليمون 1 لتر', en: 'BRAVO Crystal Lemon Dish Wash 1L', type: 'finished_good', dept: 'detergents', uom: 'pcs', density: '1.035000', policy: 'FEFO', buy: 28.5, sell: 55, min: 100, max: 3000, wh: whDetFgId, rack: 'FG-D1', qty: 480, expDays: 520, sup: null, img: '/images/dept-detergents.jpg' },

    // === COSMETICS (10 items) ===
    { key: 'waterCos', code: 'RM-COS-WTR', barcode: '6221001000219', ar: 'ماء مقطر معقم طبي للتجميل (WFI/RO)', en: 'Sterile Purified Cosmetic Water', type: 'raw_material', dept: 'cosmetics', uom: 'kg', density: '1.000000', policy: 'FEFO', buy: 4.5, sell: 0, min: 150, max: 1500, wh: whCosRmId, rack: 'COS-T1', qty: 650, expDays: 240, sup: supCosChemId },
    { key: 'glycerin', code: 'RM-GLY-99', barcode: '6221001000066', ar: 'جلسرين نباتي نقي 99.5% (USP)', en: 'Vegetable Glycerin USP 99.5%', type: 'raw_material', dept: 'cosmetics', uom: 'kg', density: '1.261000', policy: 'FEFO', buy: 115, sell: 0, min: 60, max: 600, wh: whCosRmId, rack: 'COS-B1', qty: 260, expDays: 400, sup: supCosChemId },
    { key: 'hyaluronic', code: 'RM-HA-01', barcode: '6221001000073', ar: 'حمض الهيالورونيك النقي', en: 'Sodium Hyaluronate (Cosmetic)', type: 'chemical', dept: 'cosmetics', uom: 'kg', density: '1.120000', policy: 'FEFO', buy: 4200, sell: 0, min: 5, max: 50, wh: whCosRmId, rack: 'COS-B2', qty: 18, expDays: 22, sup: supCosChemId }, // Near-expiry alert
    { key: 'argan', code: 'RM-OIL-ARG', barcode: '6221001000080', ar: 'زيت الأرجان المغربي المعصور على البارد', en: 'Cold-Pressed Moroccan Argan Oil', type: 'oil', dept: 'cosmetics', uom: 'kg', density: '0.912000', policy: 'FEFO', buy: 1450, sell: 0, min: 15, max: 120, wh: whCosRmId, rack: 'COS-B3', qty: 48, expDays: 190, sup: supCosChemId },
    { key: 'niacinamide', code: 'RM-B3-99', barcode: '6221001000097', ar: 'نياسيناميد (فيتامين B3 USP)', en: 'Niacinamide Vitamin B3 USP', type: 'chemical', dept: 'cosmetics', uom: 'kg', density: '1.400000', policy: 'FEFO', buy: 890, sell: 0, min: 20, max: 100, wh: whCosRmId, rack: 'COS-B4', qty: 14, expDays: 340, sup: supCosChemId }, // Low stock alert
    { key: 'preservative', code: 'RM-PHX-01', barcode: '6221001000141', ar: 'مادة حافظة فينوكسي إيثانول للتجميل', en: 'Cosmetic Phenoxyethanol Preservative', type: 'chemical', dept: 'cosmetics', uom: 'kg', density: '1.102000', policy: 'FEFO', buy: 295, sell: 0, min: 20, max: 200, wh: whCosRmId, rack: 'COS-B5', qty: 75, expDays: 380, sup: supCosChemId },
    { key: 'pkgSerumDropper', code: 'PK-DRP-30', barcode: '6221002000025', ar: 'زجاجة سيروم بنفسجية 30 مل بالقطارة', en: '30ml Amethyst Glass Dropper Bottle', type: 'bottle', dept: 'cosmetics', uom: 'pcs', density: null, policy: 'FIFO', buy: 19.5, sell: 0, min: 300, max: 5000, wh: whCosPkgId, rack: 'CP-01', qty: 1800, expDays: null, sup: supCosPkgId },
    { key: 'pkgCosLabel', code: 'PK-COS-LBL', barcode: '6221002000117', ar: 'استيكر فاخر مذهّب — عبوات التجميل', en: 'Gold-Foil Cosmetic Label', type: 'label', dept: 'cosmetics', uom: 'pcs', density: null, policy: 'FIFO', buy: 2.6, sell: 0, min: 500, max: 10000, wh: whCosPkgId, rack: 'CP-02', qty: 2400, expDays: null, sup: supCosPkgId },
    { key: 'pkgCosCarton', code: 'PK-COS-BOX', barcode: '6221002000124', ar: 'علبة كرتون فردية مطبوعة — سيروم 30 مل', en: 'Embossed Cosmetic Retail Box (30ml)', type: 'carton', dept: 'cosmetics', uom: 'pcs', density: null, policy: 'FIFO', buy: 6.2, sell: 0, min: 300, max: 5000, wh: whCosPkgId, rack: 'CP-03', qty: 1650, expDays: null, sup: supCosPkgId },
    { key: 'fgSerum', code: 'FG-COS-001', barcode: '6221003000022', ar: 'سيروم هيدرا جولد بالهيالورونيك والنياسيناميد 30 مل', en: 'Hydra Gold Hyaluronic & B3 Serum 30ml', type: 'finished_good', dept: 'cosmetics', uom: 'pcs', density: '1.040000', policy: 'FEFO', buy: 98, sell: 295, min: 50, max: 1500, wh: whCosFgId, rack: 'FG-C1', qty: 240, expDays: 390, sup: null, img: '/images/dept-cosmetics.jpg' },

    // === PERFUMES (8 items) ===
    { key: 'waterPer', code: 'RM-PER-WTR', barcode: '6221001000318', ar: 'ماء مقطر منزوع المعادن للعطور', en: 'Demineralized Perfumery Water', type: 'raw_material', dept: 'perfumes', uom: 'kg', density: '1.000000', policy: 'FIFO', buy: 3.0, sell: 0, min: 80, max: 800, wh: whPerRmId, rack: 'PER-T1', qty: 320, expDays: 365, sup: supPerOilId },
    { key: 'ethanol', code: 'RM-ETH-96', barcode: '6221001000103', ar: 'كحول إيثيلي عطري 96% منزوع الرائحة', en: 'Perfumer Ethanol 96% Neutral', type: 'chemical', dept: 'perfumes', uom: 'kg', density: '0.805000', policy: 'FIFO', buy: 128, sell: 0, min: 100, max: 1000, wh: whPerRmId, rack: 'PER-C1', qty: 420, expDays: 700, sup: supPerOilId },
    { key: 'oudOil', code: 'RM-FRG-OUD', barcode: '6221001000110', ar: 'زيت عطر العود الملكي المركز', en: 'Royal Oud Fragrance Oil Concentrate', type: 'fragrance', dept: 'perfumes', uom: 'kg', density: '0.945000', policy: 'FEFO', buy: 6800, sell: 0, min: 8, max: 60, wh: whPerRmId, rack: 'PER-V1', qty: 24, expDays: 450, sup: supPerOilId },
    { key: 'fixative', code: 'RM-DPG-99', barcode: '6221001000134', ar: 'مثبت عطور DPG فرنسي', en: 'Dipropylene Glycol (Fragrance Fixative)', type: 'chemical', dept: 'perfumes', uom: 'kg', density: '1.023000', policy: 'FIFO', buy: 210, sell: 0, min: 25, max: 200, wh: whPerRmId, rack: 'PER-C3', qty: 18, expDays: 500, sup: supPerOilId }, // Low stock alert
    { key: 'pkgPerfBottle', code: 'PK-PRF-100', barcode: '6221002000032', ar: 'زجاجة برفان فاخرة 100 مل + غطاء ذهبي', en: '100ml Luxury Perfume Glass + Gold Cap', type: 'bottle', dept: 'perfumes', uom: 'pcs', density: null, policy: 'FIFO', buy: 44, sell: 0, min: 200, max: 3000, wh: whPerPkgId, rack: 'PP-01', qty: 950, expDays: null, sup: supPerPkgId },
    { key: 'pkgPerLabel', code: 'PK-PER-LBL', barcode: '6221002000216', ar: 'بلاكيت معدني مذهّب — زجاجات العطور', en: 'Gold Metallic Perfume Plate Label', type: 'label', dept: 'perfumes', uom: 'pcs', density: null, policy: 'FIFO', buy: 3.5, sell: 0, min: 300, max: 6000, wh: whPerPkgId, rack: 'PP-02', qty: 1400, expDays: null, sup: supPerPkgId },
    { key: 'pkgPerBox', code: 'PK-PER-BOX', barcode: '6221002000223', ar: 'علبة هدايا فاخرة مغناطيسية — عطر 100 مل', en: 'Luxury Magnetic Perfume Box (100ml)', type: 'carton', dept: 'perfumes', uom: 'pcs', density: null, policy: 'FIFO', buy: 18, sell: 0, min: 150, max: 2500, wh: whPerPkgId, rack: 'PP-03', qty: 820, expDays: null, sup: supPerPkgId },
    { key: 'fgOud', code: 'FG-PER-001', barcode: '6221003000039', ar: 'عطر رويال عود أو دو بارفان 100 مل', en: 'Royal Oud Eau de Parfum 100ml', type: 'finished_good', dept: 'perfumes', uom: 'pcs', density: '0.842000', policy: 'FEFO', buy: 265, sell: 780, min: 40, max: 800, wh: whPerFgId, rack: 'FG-P1', qty: 165, expDays: 900, sup: null, img: '/images/dept-perfumes.jpg' },
  ];

  const ids: Record<string, string> = {};
  const batchIds: Record<string, string> = {};

  for (const it of itemSpec) {
    const id = generateUuid();
    ids[it.key] = id;
    const img = (it as { img?: string }).img ?? (it.dept === 'detergents' ? '/images/dept-detergents.jpg' : it.dept === 'cosmetics' ? '/images/dept-cosmetics.jpg' : it.dept === 'perfumes' ? '/images/dept-perfumes.jpg' : '');
    await conn.queryRaw(
      `INSERT INTO public.items (id, code, barcode, name_ar, name_en, item_type, department, category_code, uom_code, density_g_ml, allocation_policy, purchase_price, avg_cost, sale_price, min_stock, max_stock, default_warehouse_id, rack_location, preferred_supplier_id, image_url, last_movement_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$12,$13,$14,$15,$16,$17,$18,$19,NOW())`,
      [id, it.code, it.barcode, it.ar, it.en, it.type, it.dept, it.dept, it.uom, it.density, it.policy, it.buy, it.sell, it.min, it.max, it.wh, it.rack, it.sup, img]
    );

    const bId = generateUuid();
    batchIds[it.key] = bId;
    const lot = `LOT-2026-${it.code.replace(/[^A-Z0-9]/g, '').slice(-5)}`;
    await conn.queryRaw(
      `INSERT INTO public.stock_batches (id, item_id, warehouse_id, lot_number, received_date, expiry_date, qty_on_hand, qty_reserved, unit_cost, status)
       VALUES ($1,$2,$3,$4,$5,$6,$7,0,$8,'available')`,
      [bId, id, it.wh, lot, addDays(-20).toISOString(), it.expDays ? addDays(it.expDays).toISOString() : null, it.qty, it.buy]
    );

    await conn.queryRaw(
      `INSERT INTO public.stock_movements (id, movement_type, item_id, batch_id, warehouse_id, qty, unit_cost, total_cost, doc_type, doc_id, notes, created_by, operation_id)
       VALUES ($1, 'in', $2, $3, $4, $5, $6, $7, 'opening_balance', 'OB-2026', 'رصيد افتتاحي موثق', 'seed', $8)`,
      [generateUuid(), id, bId, it.wh, it.qty, it.buy, (it.qty * it.buy).toFixed(4), `seed-ob-${it.code}`]
    );

    if (it.sup) {
      await conn.queryRaw(
        `INSERT INTO public.supplier_price_history (id, supplier_id, item_id, unit_price, currency_code, recorded_at)
         VALUES ($1, $2, $3, $4, 'EGP', $5), ($6, $2, $3, $7, 'EGP', $8)`,
        [generateUuid(), it.sup, id, (it.buy * 0.94).toFixed(4), addDays(-90).toISOString(), generateUuid(), it.buy.toFixed(4), addDays(-15).toISOString()]
      );
    }
  }

  // 3 Flagship Formulations (one per Industrial Department) — with multi-version history!
  // A. Detergents: Crystal Lemon Dish Wash (v1 & v2)
  const fmDetId = generateUuid();
  const fvDet1Id = generateUuid();
  const fvDet2Id = generateUuid();
  const detV1Ings = [
    { itemId: ids.waterDet, additionOrder: 1, phase: 'A', percentage: 75.5, unitCostPerKg: 1.5, densityGPerMl: 1.0 },
    { itemId: ids.naoh, additionOrder: 2, phase: 'A', percentage: 1.4, unitCostPerKg: 48, densityGPerMl: 2.13 },
    { itemId: ids.labsa, additionOrder: 3, phase: 'A', percentage: 10.0, unitCostPerKg: 84, densityGPerMl: 1.06 },
    { itemId: ids.sles, additionOrder: 4, phase: 'B', percentage: 8.5, unitCostPerKg: 92, densityGPerMl: 1.05 },
    { itemId: ids.betaine, additionOrder: 5, phase: 'B', percentage: 2.5, unitCostPerKg: 78, densityGPerMl: 1.04 },
    { itemId: ids.salt, additionOrder: 6, phase: 'C', percentage: 1.5, unitCostPerKg: 6, densityGPerMl: 2.16 },
    { itemId: ids.lemonFrag, additionOrder: 7, phase: 'D', percentage: 0.4, unitCostPerKg: 420, densityGPerMl: 0.89 },
    { itemId: ids.preservDet, additionOrder: 8, phase: 'D', percentage: 0.2, unitCostPerKg: 295, densityGPerMl: 1.102 },
  ];
  const detV2Ings = [
    { itemId: ids.waterDet, additionOrder: 1, phase: 'A', percentage: 72.5, unitCostPerKg: 1.5, densityGPerMl: 1.0 },
    { itemId: ids.naoh, additionOrder: 2, phase: 'A', percentage: 1.6, unitCostPerKg: 48, densityGPerMl: 2.13 },
    { itemId: ids.labsa, additionOrder: 3, phase: 'A', percentage: 11.5, unitCostPerKg: 84, densityGPerMl: 1.06 },
    { itemId: ids.sles, additionOrder: 4, phase: 'B', percentage: 9.0, unitCostPerKg: 92, densityGPerMl: 1.05 },
    { itemId: ids.betaine, additionOrder: 5, phase: 'B', percentage: 3.0, unitCostPerKg: 78, densityGPerMl: 1.04 },
    { itemId: ids.salt, additionOrder: 6, phase: 'C', percentage: 1.6, unitCostPerKg: 6, densityGPerMl: 2.16 },
    { itemId: ids.lemonFrag, additionOrder: 7, phase: 'D', percentage: 0.6, unitCostPerKg: 420, densityGPerMl: 0.89 },
    { itemId: ids.preservDet, additionOrder: 8, phase: 'D', percentage: 0.2, unitCostPerKg: 295, densityGPerMl: 1.102 },
  ];
  const detV1Scaled = scaleFormulation(detV1Ings, 100, 1.032);
  const detV2Scaled = scaleFormulation(detV2Ings, 100, 1.035);

  await conn.queryRaw(
    `INSERT INTO public.formulations (id, code, name_ar, name_en, department, subcategory, quality_tier, description, image_url, base_batch_size_kg, density_g_ml, current_version, status, safety_precautions, equipment_required, final_specs, finished_item_id)
     VALUES ($1,'FM-DET-101','سائل أطباق كريستال بالليمون فائق التركيز','Crystal Ultra Lemon Dishwashing Liquid','detergents','dish_liquid','vip',
       'تركيبة فاخرة VIP عالية الرغوة وإزالة الدهون بقيمة pH متعادلة 7.0 آمنة على اليدين.',
       '/images/dept-detergents.jpg',100,1.035,2,'approved',
       'ارتداء قفازات مقاومة للكيماويات ونظارة واقية عند تذويب الصودا الكاوية وتجنب استنشاق الأبخرة.',
       'خلاط ستانلس ستيل 316L سعة 500 كجم، مقياس pH رقمي، فيسكوميتر بروكفيلد.',
       'pH: 6.8–7.2 | اللزوجة: 1800–2200 cP | المظهر: شفاف لامع | الكثافة: 1.035 g/ml',$2)`,
    [fmDetId, ids.fgDish]
  );
  await conn.queryRaw(
    `INSERT INTO public.formulation_versions (id, formulation_id, version_no, change_summary, status, total_pct, cost_per_kg, cost_per_liter, approved_by, approved_at)
     VALUES
       ($1,$2,1,'الإصدار الأساسي القياسي','archived',100,$3,$4,'د. نادية حسام',$5),
       ($6,$2,2,'رفع نسبة السلفونيك والبيتايين والعطر لزيادة الرغوة وإزالة الدهون','approved',100,$7,$8,'د. نادية حسام',$9)`,
    [fvDet1Id, fmDetId, detV1Scaled.costPerKg, detV1Scaled.costPerLiter, addDays(-60).toISOString(), fvDet2Id, detV2Scaled.costPerKg, detV2Scaled.costPerLiter, addDays(-10).toISOString()]
  );
  for (const ing of detV1Scaled.ingredients) {
    await conn.queryRaw(
      `INSERT INTO public.formulation_ingredients (id, version_id, item_id, addition_order, phase, percentage, qty_grams, density_g_ml, unit_cost_snapshot)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
      [generateUuid(), fvDet1Id, ing.itemId, ing.additionOrder, ing.phase, ing.percentage, ing.qtyGrams, ing.densityGPerMl, ing.unitCostPerKg]
    );
  }
  for (const ing of detV2Scaled.ingredients) {
    await conn.queryRaw(
      `INSERT INTO public.formulation_ingredients (id, version_id, item_id, addition_order, phase, percentage, qty_grams, density_g_ml, unit_cost_snapshot)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
      [generateUuid(), fvDet2Id, ing.itemId, ing.additionOrder, ing.phase, ing.percentage, ing.qtyGrams, ing.densityGPerMl, ing.unitCostPerKg]
    );
  }
  const detSteps = [
    { no: 1, t: 'تحضير الوسط المائي والتعادل', i: 'يُملأ الخلاط بالماء منزوع الأيونات وتُذاب الصودا الكاوية تدريجيًا مع التبريد.', min: 20, rpm: 250, temp: 28, eq: 'خلاط 316L' },
    { no: 2, t: 'إضافة حمض السلفونيك (LABSA)', i: 'يُضاف السلفونيك ببطء مع التقليب المستمر وضبط pH عند 7.0 ± 0.2.', min: 30, rpm: 320, temp: 35, eq: 'مقياس pH رقمي' },
    { no: 3, t: 'إذابة التكسابون والبيتايين', i: 'يُضاف SLES ثم البيتايين مع تقليب هادئ لتقليل فقاعات الهواء.', min: 35, rpm: 180, temp: 26, eq: 'خلاط سرعة منخفضة' },
    { no: 4, t: 'التعطير وضبط اللزوجة', i: 'يُضاف العطر والمادة الحافظة ثم الملح تدريجيًا حتى الوصول للزوجة المطلوبة.', min: 25, rpm: 150, temp: 24, eq: 'فيسكوميتر' },
  ];
  for (const st of detSteps) {
    await conn.queryRaw(
      `INSERT INTO public.formulation_steps (id, version_id, step_no, title, instruction, stirring_minutes, stirring_rpm, temperature_c, equipment)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
      [generateUuid(), fvDet2Id, st.no, st.t, st.i, st.min, st.rpm, st.temp, st.eq]
    );
  }

  // B. Cosmetics: Hydra Gold Hyaluronic Serum
  const fmCosId = generateUuid();
  const fvCos1Id = generateUuid();
  const cosIngs = [
    { itemId: ids.waterCos, additionOrder: 1, phase: 'A', percentage: 81.2, unitCostPerKg: 4.5, densityGPerMl: 1.0 },
    { itemId: ids.glycerin, additionOrder: 2, phase: 'A', percentage: 7.0, unitCostPerKg: 115, densityGPerMl: 1.261 },
    { itemId: ids.niacinamide, additionOrder: 3, phase: 'B', percentage: 5.0, unitCostPerKg: 890, densityGPerMl: 1.4 },
    { itemId: ids.argan, additionOrder: 4, phase: 'C', percentage: 4.0, unitCostPerKg: 1450, densityGPerMl: 0.912 },
    { itemId: ids.hyaluronic, additionOrder: 5, phase: 'B', percentage: 2.0, unitCostPerKg: 4200, densityGPerMl: 1.12 },
    { itemId: ids.preservative, additionOrder: 6, phase: 'D', percentage: 0.8, unitCostPerKg: 295, densityGPerMl: 1.102 },
  ];
  const cosScaled = scaleFormulation(cosIngs, 20, 1.04);
  await conn.queryRaw(
    `INSERT INTO public.formulations (id, code, name_ar, name_en, department, subcategory, quality_tier, description, image_url, base_batch_size_kg, density_g_ml, current_version, status, safety_precautions, equipment_required, final_specs, finished_item_id)
     VALUES ($1,'FM-COS-201','سيروم هيدرا جولد للوجه بالهيالورونيك 2%','Hydra Gold Hyaluronic 2% & B3 Serum','cosmetics','serums','vip',
       'سيروم فاخر للترطيب العميق وتوحيد لون البشرة مع النياسيناميد 5% وزيت الأرجان المغربي.',
       '/images/dept-cosmetics.jpg',20,1.04,1,'approved',
       'التعقيم الكامل لأسطح التحضير وارتداء قفازات معقمة وكمامة (GMP ISO 22716).',
       'هوموجينايزر فراغي ستانلس 316L، ميزان حساس 0.01 جم، حمام مائي مضبوط الحرارة.',
       'pH: 5.2–5.6 | اللزوجة: 3200 cP | اختبار ثبات ميكروبيولوجي: مطابق',$2)`,
    [fmCosId, ids.fgSerum]
  );
  await conn.queryRaw(
    `INSERT INTO public.formulation_versions (id, formulation_id, version_no, change_summary, status, total_pct, cost_per_kg, cost_per_liter, approved_by, approved_at)
     VALUES ($1,$2,1,'التركيبة المعتمدة للإنتاج التجاري ISO 22716','approved',100,$3,$4,'د. نادية حسام',$5)`,
    [fvCos1Id, fmCosId, cosScaled.costPerKg, cosScaled.costPerLiter, addDays(-25).toISOString()]
  );
  for (const ing of cosScaled.ingredients) {
    await conn.queryRaw(
      `INSERT INTO public.formulation_ingredients (id, version_id, item_id, addition_order, phase, percentage, qty_grams, density_g_ml, unit_cost_snapshot)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
      [generateUuid(), fvCos1Id, ing.itemId, ing.additionOrder, ing.phase, ing.percentage, ing.qtyGrams, ing.densityGPerMl, ing.unitCostPerKg]
    );
  }
  await conn.queryRaw(
    `INSERT INTO public.formulation_steps (id, version_id, step_no, title, instruction, stirring_minutes, stirring_rpm, temperature_c, equipment) VALUES
       ($1,$2,1,'تشتيت الهيالورونيك في الجلسرين','يُخلط حمض الهيالورونيك في الجلسرين قبل إضافته للماء المعقم لمنع التكتل.',20,800,30,'هوموجينايزر'),
       ($3,$2,2,'دمج النياسيناميد وزيت الأرجان','تُضاف المرحلة B وC تحت التفريغ مع ضبط pH عند 5.4.',35,1200,42,'هوموجينايزر فراغي')`,
    [generateUuid(), fvCos1Id, generateUuid()]
  );

  // C. Perfumes: Royal Oud Eau de Parfum
  const fmPerId = generateUuid();
  const fvPer1Id = generateUuid();
  const perIngs = [
    { itemId: ids.ethanol, additionOrder: 1, phase: 'A', percentage: 71.0, unitCostPerKg: 128, densityGPerMl: 0.805 },
    { itemId: ids.oudOil, additionOrder: 2, phase: 'A', percentage: 22.0, unitCostPerKg: 6800, densityGPerMl: 0.945 },
    { itemId: ids.fixative, additionOrder: 3, phase: 'B', percentage: 4.0, unitCostPerKg: 210, densityGPerMl: 1.023 },
    { itemId: ids.waterPer, additionOrder: 4, phase: 'C', percentage: 3.0, unitCostPerKg: 3.0, densityGPerMl: 1.0 },
  ];
  const perScaled = scaleFormulation(perIngs, 25, 0.842);
  await conn.queryRaw(
    `INSERT INTO public.formulations (id, code, name_ar, name_en, department, subcategory, quality_tier, description, image_url, base_batch_size_kg, density_g_ml, current_version, status, safety_precautions, equipment_required, final_specs, finished_item_id)
     VALUES ($1,'FM-PER-301','عطر رويال عود أو دو بارفان (تركيز 22%)','Royal Oud Eau de Parfum (22% Oil)','perfumes','eau_de_parfum','vip',
       'عطر شرقي فاخر بتركيز زيوت 22% مع تعتيق بارد 21 يومًا وثبات يتجاوز 12 ساعة.',
       '/images/dept-perfumes.jpg',25,0.842,1,'approved',
       'مادة قابلة للاشتعال: يُمنع أي مصدر شرر أو لهب. تهوية ميكانيكية مستمرة (ATEX).',
       'تانك تعتيق زجاجي/ستانلس محكم الإغلاق، وحدة تبريد وترشيح 1 ميكرون.',
       'نسبة الزيت: 22% | الكثافة: 0.842 g/ml | اللون: عنبري ذهبي نقي | التعتيق: 21 يوم عند 8°C',$2)`,
    [fmPerId, ids.fgOud]
  );
  await conn.queryRaw(
    `INSERT INTO public.formulation_versions (id, formulation_id, version_no, change_summary, status, total_pct, cost_per_kg, cost_per_liter, approved_by, approved_at)
     VALUES ($1,$2,1,'النسخة الملكية الفاخرة للتعتيق البارد','approved',100,$3,$4,'د. نادية حسام',$5)`,
    [fvPer1Id, fmPerId, perScaled.costPerKg, perScaled.costPerLiter, addDays(-18).toISOString()]
  );
  for (const ing of perScaled.ingredients) {
    await conn.queryRaw(
      `INSERT INTO public.formulation_ingredients (id, version_id, item_id, addition_order, phase, percentage, qty_grams, density_g_ml, unit_cost_snapshot)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
      [generateUuid(), fvPer1Id, ing.itemId, ing.additionOrder, ing.phase, ing.percentage, ing.qtyGrams, ing.densityGPerMl, ing.unitCostPerKg]
    );
  }
  await conn.queryRaw(
    `INSERT INTO public.formulation_steps (id, version_id, step_no, title, instruction, stirring_minutes, stirring_rpm, temperature_c, equipment) VALUES
       ($1,$2,1,'مزج الزيت العطري بالمثبت والكحول','يُضاف زيت العود إلى الكحول مع DPG ببطء بعيدًا عن الضوء المباشر.',40,200,18,'تانك تعتيق ATEX'),
       ($3,$2,2,'إضافة الماء المقطر والتعتيق البارد','يُضاف الماء تدريجيًا ثم يُبرد المزيج عند 8°C لمدة 21 يومًا ويُرشّح.',15,120,8,'وحدة ترشيح مبردة')`,
    [generateUuid(), fvPer1Id, generateUuid()]
  );

  // D. Balanced Medium & Economy (Commercial) Quality Tier Formulations per Isolated Department
  const tieredFormulations = [
    // Detergents — Medium & Economy (single iconic dept-detergents.jpg)
    {
      code: 'FM-DET-102',
      ar: 'سائل أطباق بالليمون قياسي متوازن',
      en: 'Standard Balanced Lemon Dish Wash',
      dept: 'detergents',
      sub: 'dish_liquid',
      tier: 'medium',
      desc: 'تركيبة متوسطة الجودة متوازنة بين قوة التنظيف والتكلفة، مثالية للسوبرماركت والاستخدام المنزلي اليومي.',
      img: '/images/dept-detergents.jpg',
      batchKg: 100,
      density: 1.024,
      safety: 'ارتداء قفازات ونظارة أمان عند تذويب الصودا الكاوية ومعادلة السلفونيك.',
      equip: 'خلاط ستانلس 316L، مقياس pH رقمي، فيسكوميتر.',
      specs: 'الجودة: متوسطة قياسية | pH: 6.8–7.2 | اللزوجة: 1300–1600 cP | المادة الفعالة ~15.8%',
      ings: [
        { itemId: ids.waterDet, additionOrder: 1, phase: 'A', percentage: 81.2, unitCostPerKg: 1.5, densityGPerMl: 1.0 },
        { itemId: ids.naoh, additionOrder: 2, phase: 'A', percentage: 0.9, unitCostPerKg: 48, densityGPerMl: 2.13 },
        { itemId: ids.labsa, additionOrder: 3, phase: 'A', percentage: 6.5, unitCostPerKg: 84, densityGPerMl: 1.06 },
        { itemId: ids.sles, additionOrder: 4, phase: 'B', percentage: 7.5, unitCostPerKg: 92, densityGPerMl: 1.05 },
        { itemId: ids.betaine, additionOrder: 5, phase: 'B', percentage: 1.8, unitCostPerKg: 78, densityGPerMl: 1.04 },
        { itemId: ids.salt, additionOrder: 6, phase: 'C', percentage: 1.55, unitCostPerKg: 6, densityGPerMl: 2.16 },
        { itemId: ids.lemonFrag, additionOrder: 7, phase: 'D', percentage: 0.35, unitCostPerKg: 420, densityGPerMl: 0.89 },
        { itemId: ids.preservDet, additionOrder: 8, phase: 'D', percentage: 0.2, unitCostPerKg: 295, densityGPerMl: 1.102 },
      ],
      steps: [
        { no: 1, t: 'التعادل المائي', i: 'إذابة الصودا الكاوية في ماء RO ثم إضافة السلفونيك حتى pH 7.0.', min: 20, rpm: 240, temp: 28, eq: 'خلاط 316L' },
        { no: 2, t: 'المواد الفعالة والتعطير', i: 'إضافة التكسابون والبيتايين ثم العطر والحافظة والملح لضبط اللزوجة.', min: 30, rpm: 160, temp: 25, eq: 'فيسكوميتر' },
      ],
    },
    {
      code: 'FM-DET-103',
      ar: 'سائل أطباق ليمون تجاري اقتصادي (شعبي)',
      en: 'Economy Commercial Lemon Dish Wash',
      dept: 'detergents',
      sub: 'dish_liquid',
      tier: 'economy',
      desc: 'تركيبة شعبية تجارية بتكلفة اقتصادية منافسة مخصصة لأسواق الجملة والتعبئة السائبة والكميات الكبيرة.',
      img: '/images/dept-detergents.jpg',
      batchKg: 200,
      density: 1.015,
      safety: 'ارتداء قفازات ونظارة واقية عند التعامل مع السلفونيك والصودا.',
      equip: 'خلاط ستانلس 316L سعة 500 كجم، مقياس pH.',
      specs: 'الجودة: شعبية تجارية | pH: 6.8–7.4 | اللزوجة: 850–1100 cP | المادة الفعالة ~8.5%',
      ings: [
        { itemId: ids.waterDet, additionOrder: 1, phase: 'A', percentage: 89.1, unitCostPerKg: 1.5, densityGPerMl: 1.0 },
        { itemId: ids.naoh, additionOrder: 2, phase: 'A', percentage: 0.5, unitCostPerKg: 48, densityGPerMl: 2.13 },
        { itemId: ids.labsa, additionOrder: 3, phase: 'A', percentage: 3.5, unitCostPerKg: 84, densityGPerMl: 1.06 },
        { itemId: ids.sles, additionOrder: 4, phase: 'B', percentage: 4.2, unitCostPerKg: 92, densityGPerMl: 1.05 },
        { itemId: ids.betaine, additionOrder: 5, phase: 'B', percentage: 0.8, unitCostPerKg: 78, densityGPerMl: 1.04 },
        { itemId: ids.salt, additionOrder: 6, phase: 'C', percentage: 1.5, unitCostPerKg: 6, densityGPerMl: 2.16 },
        { itemId: ids.lemonFrag, additionOrder: 7, phase: 'D', percentage: 0.2, unitCostPerKg: 420, densityGPerMl: 0.89 },
        { itemId: ids.preservDet, additionOrder: 8, phase: 'D', percentage: 0.2, unitCostPerKg: 295, densityGPerMl: 1.102 },
      ],
      steps: [
        { no: 1, t: 'التحضير والتعادل', i: 'خلط ماء RO مع الصودا ثم معادلة السلفونيك تدريجيًا.', min: 18, rpm: 220, temp: 26, eq: 'خلاط 316L' },
        { no: 2, t: 'الإنهاء وضبط اللزوجة', i: 'إذابة SLES والبيتايين وإضافة العطر والملح حتى التجانس التام.', min: 25, rpm: 150, temp: 24, eq: 'مقياس pH رقمي' },
      ],
    },
    // Cosmetics — Medium & Economy (single iconic dept-cosmetics.jpg)
    {
      code: 'FM-COS-202',
      ar: 'سيروم هيدرا اليومي بالهيالورونيك 1%',
      en: 'Daily Hydra Hyaluronic 1% & B3 Serum',
      dept: 'cosmetics',
      sub: 'serums',
      tier: 'medium',
      desc: 'تركيبة متوسطة الجودة متوازنة للصيدليات والعناية اليومية بترطيب ثابت وملمس خفيف سريع الامتصاص.',
      img: '/images/dept-cosmetics.jpg',
      batchKg: 25,
      density: 1.028,
      safety: 'تعقيم كامل للأدوات وارتداء قفازات نيتريل وكمامة داخل غرفة نظيفة.',
      equip: 'هوموجينايزر فراغي 316L، ميزان دقيق 0.01 جم، مقياس pH.',
      specs: 'الجودة: متوسطة قياسية | pH: 5.2–5.7 | اللزوجة: 2100 cP | هيالورونيك 1% + B3 3%',
      ings: [
        { itemId: ids.waterCos, additionOrder: 1, phase: 'A', percentage: 87.2, unitCostPerKg: 4.5, densityGPerMl: 1.0 },
        { itemId: ids.glycerin, additionOrder: 2, phase: 'A', percentage: 6.0, unitCostPerKg: 115, densityGPerMl: 1.261 },
        { itemId: ids.niacinamide, additionOrder: 3, phase: 'B', percentage: 3.0, unitCostPerKg: 890, densityGPerMl: 1.4 },
        { itemId: ids.argan, additionOrder: 4, phase: 'C', percentage: 2.0, unitCostPerKg: 1450, densityGPerMl: 0.912 },
        { itemId: ids.hyaluronic, additionOrder: 5, phase: 'B', percentage: 1.0, unitCostPerKg: 4200, densityGPerMl: 1.12 },
        { itemId: ids.preservative, additionOrder: 6, phase: 'D', percentage: 0.8, unitCostPerKg: 295, densityGPerMl: 1.102 },
      ],
      steps: [
        { no: 1, t: 'ترطيب الهيالورونيك', i: 'تشتيت الهيالورونيك 1% في الجلسرين وإضافته تدريجيًا للماء المعقم.', min: 20, rpm: 700, temp: 28, eq: 'هوموجينايزر' },
        { no: 2, t: 'دمج الفيتامين والزيت والحفظ', i: 'إضافة النياسيناميد وزيت الأرجان والفينوكسي إيثانول تحت التفريغ.', min: 25, rpm: 1000, temp: 36, eq: 'هوموجينايزر فراغي' },
      ],
    },
    {
      code: 'FM-COS-203',
      ar: 'جل ترطيب تجاري بالجلسرين والنياسيناميد',
      en: 'Commercial Hydrating Glycerin & B3 Gel',
      dept: 'cosmetics',
      sub: 'serums',
      tier: 'economy',
      desc: 'تركيبة تجارية اقتصادية خفيفة لخطوط البيع الواسع والجملة بترطيب لطيف وتكلفة عبوة منافسة.',
      img: '/images/dept-cosmetics.jpg',
      batchKg: 50,
      density: 1.016,
      safety: 'تعقيم العبوات والخلاط قبل التشغيل والالتزام بمعايير النظافة القياسية.',
      equip: 'خلاط تجميل ستانلس 316L، مقياس pH رقمي.',
      specs: 'الجودة: شعبية تجارية | pH: 5.3–5.8 | اللزوجة: 1400 cP | هيالورونيك 0.3%',
      ings: [
        { itemId: ids.waterCos, additionOrder: 1, phase: 'A', percentage: 92.2, unitCostPerKg: 4.5, densityGPerMl: 1.0 },
        { itemId: ids.glycerin, additionOrder: 2, phase: 'A', percentage: 4.8, unitCostPerKg: 115, densityGPerMl: 1.261 },
        { itemId: ids.niacinamide, additionOrder: 3, phase: 'B', percentage: 1.5, unitCostPerKg: 890, densityGPerMl: 1.4 },
        { itemId: ids.argan, additionOrder: 4, phase: 'C', percentage: 0.5, unitCostPerKg: 1450, densityGPerMl: 0.912 },
        { itemId: ids.hyaluronic, additionOrder: 5, phase: 'B', percentage: 0.3, unitCostPerKg: 4200, densityGPerMl: 1.12 },
        { itemId: ids.preservative, additionOrder: 6, phase: 'D', percentage: 0.7, unitCostPerKg: 295, densityGPerMl: 1.102 },
      ],
      steps: [
        { no: 1, t: 'تحضير القاعدة المائية', i: 'خلط الجلسرين مع الهيالورونيك ثم الماء المعقم حتى الذوبان.', min: 15, rpm: 600, temp: 26, eq: 'خلاط 316L' },
        { no: 2, t: 'الإضافات والتثبيت', i: 'إضافة النياسيناميد وزيت الأرجان والمادة الحافظة وفحص pH.', min: 20, rpm: 800, temp: 26, eq: 'مقياس pH رقمي' },
      ],
    },
    // Perfumes — Medium & Economy (single iconic dept-perfumes.jpg)
    {
      code: 'FM-PER-302',
      ar: 'عطر رويال عود أو دو تواليت (تركيز 14%)',
      en: 'Royal Oud Eau de Toilette (14% Oil)',
      dept: 'perfumes',
      sub: 'alcohol_perfumes',
      tier: 'medium',
      desc: 'إصدار متوسط الجودة بتركيز زيت عطري 14% مناسب للاستخدام اليومي بثبات 6–8 ساعات وسعر متوازن.',
      img: '/images/dept-perfumes.jpg',
      batchKg: 30,
      density: 0.848,
      safety: 'سائل قابل للاشتعال — يمنع اللهب أو الشرر مع تهوية ميكانيكية مستمرة.',
      equip: 'تانك تعتيق محكم 316L، وحدة ترشيح مبردة.',
      specs: 'الجودة: متوسطة قياسية | نسبة الزيت: 14% | الكثافة: 0.848 g/ml | التعتيق: 14 يوم',
      ings: [
        { itemId: ids.ethanol, additionOrder: 1, phase: 'A', percentage: 75.0, unitCostPerKg: 128, densityGPerMl: 0.805 },
        { itemId: ids.oudOil, additionOrder: 2, phase: 'A', percentage: 14.0, unitCostPerKg: 6800, densityGPerMl: 0.945 },
        { itemId: ids.fixative, additionOrder: 3, phase: 'B', percentage: 3.0, unitCostPerKg: 210, densityGPerMl: 1.023 },
        { itemId: ids.waterPer, additionOrder: 4, phase: 'C', percentage: 8.0, unitCostPerKg: 3.0, densityGPerMl: 1.0 },
      ],
      steps: [
        { no: 1, t: 'الخلط العطري', i: 'مزج زيت العود 14% مع DPG والإيثانول النقي ببطء.', min: 30, rpm: 180, temp: 18, eq: 'تانك تعتيق ATEX' },
        { no: 2, t: 'التخفيف والتعتيق', i: 'إضافة الماء المقطر والتعتيق البارد 14 يومًا ثم الترشيح.', min: 15, rpm: 120, temp: 10, eq: 'فلتر 1 ميكرون' },
      ],
    },
    {
      code: 'FM-PER-303',
      ar: 'معطر عود تجاري اقتصادي (تركيز 7%)',
      en: 'Commercial Oud Body Mist (7% Oil)',
      dept: 'perfumes',
      sub: 'body_mists',
      tier: 'economy',
      desc: 'تركيبة شعبية تجارية اقتصادية بتركيز 7% مناسبة لسبراي الجسم ومبيعات الجملة والعروض الترويجية.',
      img: '/images/dept-perfumes.jpg',
      batchKg: 50,
      density: 0.861,
      safety: 'تهوية جيدة والالتزام بضوابط تخزين الكحول بعيدًا عن الحرارة.',
      equip: 'تانك خلط ستانلس، فلتر ترشيح قياسي.',
      specs: 'الجودة: شعبية تجارية | نسبة الزيت: 7% | الكثافة: 0.861 g/ml | التعتيق: 7 أيام',
      ings: [
        { itemId: ids.ethanol, additionOrder: 1, phase: 'A', percentage: 76.0, unitCostPerKg: 128, densityGPerMl: 0.805 },
        { itemId: ids.oudOil, additionOrder: 2, phase: 'A', percentage: 7.0, unitCostPerKg: 6800, densityGPerMl: 0.945 },
        { itemId: ids.fixative, additionOrder: 3, phase: 'B', percentage: 2.0, unitCostPerKg: 210, densityGPerMl: 1.023 },
        { itemId: ids.waterPer, additionOrder: 4, phase: 'C', percentage: 15.0, unitCostPerKg: 3.0, densityGPerMl: 1.0 },
      ],
      steps: [
        { no: 1, t: 'إذابة الزيت العطري', i: 'إضافة زيت العود 7% والمثبت إلى الكحول مع التقليب الهادئ.', min: 20, rpm: 160, temp: 20, eq: 'تانك خلط' },
        { no: 2, t: 'إضافة الماء والتصفية', i: 'إضافة الماء المقطر والتصفية بعد 7 أيام تعتيق.', min: 15, rpm: 120, temp: 12, eq: 'وحدة ترشيح' },
      ],
    },
  ];
  for (const tf of tieredFormulations) {
    const fId = generateUuid();
    const vId = generateUuid();
    const sc = scaleFormulation(tf.ings, tf.batchKg, tf.density);
    await conn.queryRaw(
      `INSERT INTO public.formulations (id, code, name_ar, name_en, department, subcategory, quality_tier, description, image_url, base_batch_size_kg, density_g_ml, current_version, status, safety_precautions, equipment_required, final_specs)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,1,'approved',$12,$13,$14)`,
      [fId, tf.code, tf.ar, tf.en, tf.dept, tf.sub, tf.tier, tf.desc, tf.img, tf.batchKg, tf.density, tf.safety, tf.equip, tf.specs]
    );
    await conn.queryRaw(
      `INSERT INTO public.formulation_versions (id, formulation_id, version_no, change_summary, status, total_pct, cost_per_kg, cost_per_liter, approved_by, approved_at)
       VALUES ($1,$2,1,'الإصدار القياسي المعتمد حسب درجة الجودة','approved',100,$3,$4,'د. نادية حسام',$5)`,
      [vId, fId, sc.costPerKg, sc.costPerLiter, addDays(-12).toISOString()]
    );
    for (const ing of sc.ingredients) {
      await conn.queryRaw(
        `INSERT INTO public.formulation_ingredients (id, version_id, item_id, addition_order, phase, percentage, qty_grams, density_g_ml, unit_cost_snapshot)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
        [generateUuid(), vId, ing.itemId, ing.additionOrder, ing.phase, ing.percentage, ing.qtyGrams, ing.densityGPerMl, ing.unitCostPerKg]
      );
    }
    for (const st of tf.steps) {
      await conn.queryRaw(
        `INSERT INTO public.formulation_steps (id, version_id, step_no, title, instruction, stirring_minutes, stirring_rpm, temperature_c, equipment)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
        [generateUuid(), vId, st.no, st.t, st.i, st.min, st.rpm, st.temp, st.eq]
      );
    }
  }

  // Saved Costing Scenarios
  const scDetInput = {
    scenarioName: 'سائل أطباق ليمون 1 لتر — تشغيلة 200 كجم',
    orderWeightKg: 200, unitWeightGrams: 1000, wastePct: 1.5,
    ingredients: [
      { name: 'ماء RO للمنظفات', percentage: 72.5, pricePerKg: 1.5 },
      { name: 'سلفونيك أسيد 96%', percentage: 11.5, pricePerKg: 84 },
      { name: 'تكسابون SLES 70%', percentage: 9.0, pricePerKg: 92 },
      { name: 'بيتائين 30%', percentage: 3.0, pricePerKg: 78 },
      { name: 'صودا كاوية 99%', percentage: 1.6, pricePerKg: 48 },
      { name: 'ملح صناعي', percentage: 1.6, pricePerKg: 6 },
      { name: 'عطر ليمون صناعي', percentage: 0.6, pricePerKg: 420 },
      { name: 'مادة حافظة منظفات', percentage: 0.2, pricePerKg: 295 },
    ],
    laborCost: 1100, electricityCost: 340, waterCost: 120, depreciationCost: 220, fillingCost: 480, extraExpenses: 200,
    bottleCostPerUnit: 6.5, capCostPerUnit: 1.2, labelCostPerUnit: 1.75, unitsPerCarton: 12, cartonCost: 14,
    taxPct: 14, sellingPricePerUnit: 55, desiredMarginPct: 40,
  };
  const scCosInput = {
    scenarioName: 'سيروم هيدرا جولد 30 مل — تشغيلة 20 كجم (GMP)',
    orderWeightKg: 20, unitWeightGrams: 30, wastePct: 2.0,
    ingredients: [
      { name: 'ماء معقم للتجميل', percentage: 81.2, pricePerKg: 4.5 },
      { name: 'جلسرين نباتي USP', percentage: 7.0, pricePerKg: 115 },
      { name: 'نياسيناميد B3', percentage: 5.0, pricePerKg: 890 },
      { name: 'زيت أرجان عضوي', percentage: 4.0, pricePerKg: 1450 },
      { name: 'هيالورونيك أسيد', percentage: 2.0, pricePerKg: 4200 },
      { name: 'فينوكسي إيثانول', percentage: 0.8, pricePerKg: 295 },
    ],
    laborCost: 2400, electricityCost: 620, waterCost: 180, depreciationCost: 500, fillingCost: 950, extraExpenses: 450,
    bottleCostPerUnit: 19.5, capCostPerUnit: 4.0, labelCostPerUnit: 2.6, unitsPerCarton: 24, cartonCost: 18,
    taxPct: 14, sellingPricePerUnit: 295, desiredMarginPct: 58,
  };
  const sc1Input = {
    scenarioName: 'رويال عود 100 مل — تشغيلة 25 كجم (قياسي)',
    orderWeightKg: 25, unitWeightGrams: 84.2, wastePct: 2.5,
    ingredients: [
      { name: 'كحول إيثيلي 96%', percentage: 71, pricePerKg: 128 },
      { name: 'زيت عطر العود الملكي', percentage: 22, pricePerKg: 6800 },
      { name: 'مثبت عطور DPG', percentage: 4, pricePerKg: 210 },
      { name: 'ماء مقطر للعطور', percentage: 3, pricePerKg: 3.0 },
    ],
    laborCost: 3500, electricityCost: 850, waterCost: 120, depreciationCost: 600, fillingCost: 1200, extraExpenses: 900,
    bottleCostPerUnit: 44, capCostPerUnit: 12, labelCostPerUnit: 3.5, unitsPerCarton: 12, cartonCost: 18,
    taxPct: 14, sellingPricePerUnit: 780, desiredMarginPct: 55,
  };
  const sc2Input = { ...sc1Input, scenarioName: 'رويال عود 100 مل — تشغيلة 100 كجم (خصم جملة)', orderWeightKg: 100, bottleCostPerUnit: 36, sellingPricePerUnit: 740, laborCost: 7200 };
  await conn.queryRaw(
    `INSERT INTO public.costing_scenarios (id, name, department, formulation_id, input_json, result_json, created_by) VALUES
       ($1,$2,'detergents',$3,$4,$5,'د. نادية حسام'),
       ($6,$7,'cosmetics',$8,$9,$10,'د. نادية حسام'),
       ($11,$12,'perfumes',$13,$14,$15,'د. نادية حسام'),
       ($16,$17,'perfumes',$13,$18,$19,'د. نادية حسام')`,
    [
      generateUuid(), scDetInput.scenarioName, fmDetId, JSON.stringify(scDetInput), JSON.stringify(calculateCosting(scDetInput)),
      generateUuid(), scCosInput.scenarioName, fmCosId, JSON.stringify(scCosInput), JSON.stringify(calculateCosting(scCosInput)),
      generateUuid(), sc1Input.scenarioName, fmPerId, JSON.stringify(sc1Input), JSON.stringify(calculateCosting(sc1Input)),
      generateUuid(), sc2Input.scenarioName, JSON.stringify(sc2Input), JSON.stringify(calculateCosting(sc2Input)),
    ]
  );

  // Manufacturing Orders (1 strictly inside EACH department, pointing to its own department warehouse!)
  const mo1Id = generateUuid();
  const mo2Id = generateUuid();
  const mo3Id = generateUuid();
  await conn.queryRaw(
    `INSERT INTO public.manufacturing_orders (id, order_no, formulation_id, version_id, finished_item_id, warehouse_id, department, planned_weight_kg, unit_weight_g, planned_units, completed_units, waste_qty_kg, status, planned_raw_cost, planned_pkg_cost, planned_overhead, actual_raw_cost, actual_pkg_cost, actual_overhead, output_lot_number, notes, created_by, approved_by, approved_at, started_at, completed_at) VALUES
       ($1,'MO-2026-1001',$2,$3,$4,$5,'detergents',200,1000,200,196,3.2,'completed',4865.6000,1983.0000,1200.0000,4912.4000,1950.0000,1180.0000,'FG-DET-261001','تشغيلة مطابقة للمواصفات وتم توريدها لمستودع المنظفات النهائي','د. نادية حسام','أحمد الشريف',$6,$6,$7),
       ($8,'MO-2026-1002',$9,$10,$11,$12,'cosmetics',15,30,500,0,0,'in_progress',2996.4000,11475.0000,2400.0000,3015.0000,11475.0000,1800.0000,'FG-COS-261002','جاري تنفيذ مرحلة التجانس الفراغي وفحص GMP','د. نادية حسام','أحمد الشريف',$7,$7,NULL),
       ($13,'MO-2026-1003',$14,$15,$16,$17,'perfumes',10,84.2,118,0,0,'in_progress',15953.8000,7729.0000,2800.0000,15953.8000,7729.0000,1400.0000,'FG-PER-261003','تشغيلة قيد التعتيق البارد ATEX عند 8°C','د. نادية حسام','أحمد الشريف',$7,$7,NULL)`,
    [
      mo1Id, fmDetId, fvDet2Id, ids.fgDish, whDetRmId, addDays(-8).toISOString(), addDays(-2).toISOString(),
      mo2Id, fmCosId, fvCos1Id, ids.fgSerum, whCosRmId,
      mo3Id, fmPerId, fvPer1Id, ids.fgOud, whPerRmId,
    ]
  );
  for (const ing of scaleFormulation(cosIngs, 15, 1.04).ingredients) {
    await conn.queryRaw(
      `INSERT INTO public.mo_materials (id, mo_id, item_id, material_role, required_qty, reserved_qty, issued_qty, uom_code, planned_unit_cost, actual_unit_cost)
       VALUES ($1,$2,$3,'raw',$4,$4,$4,'kg',$5,$5)`,
      [generateUuid(), mo2Id, ing.itemId, ing.qtyKg, ing.unitCostPerKg]
    );
  }
  for (const ing of scaleFormulation(perIngs, 10, 0.842).ingredients) {
    await conn.queryRaw(
      `INSERT INTO public.mo_materials (id, mo_id, item_id, material_role, required_qty, reserved_qty, issued_qty, uom_code, planned_unit_cost, actual_unit_cost)
       VALUES ($1,$2,$3,'raw',$4,$4,$4,'kg',$5,$5)`,
      [generateUuid(), mo3Id, ing.itemId, ing.qtyKg, ing.unitCostPerKg]
    );
  }
  await conn.queryRaw(
    `INSERT INTO public.mo_stages (id, mo_id, stage_no, stage_name, status, operator_name, temperature_c, stirring_rpm, duration_min, started_at, completed_at) VALUES
       ($1,$2,1,'تشتيت الهيالورونيك في الجلسرين','done','م. سلمى طارق',30,800,20,$3,$3),
       ($4,$2,2,'دمج النياسيناميد وزيت الأرجان','running','م. سلمى طارق',42,1200,35,$3,NULL),
       ($5,$2,3,'فحص الجودة والتعبئة الآلية','pending','',25,0,40,NULL,NULL),
       ($6,$7,1,'مزج الزيت العطري بالمثبت والكحول ATEX','done','كريم فوزي',18,200,40,$3,$3),
       ($8,$7,2,'التعتيق البارد عند 8°C والترشيح','running','كريم فوزي',8,120,15,$3,NULL)`,
    [generateUuid(), mo2Id, addDays(-1).toISOString(), generateUuid(), generateUuid(), generateUuid(), mo3Id, generateUuid()]
  );

  // QC Inspections (1 strictly inside EACH department!)
  await conn.queryRaw(
    `INSERT INTO public.qc_inspections (id, inspection_no, department, inspection_type, mo_id, batch_id, item_id, formulation_id, lot_number, status, parameters_json, inspector_name, approved_by, decided_at, notes) VALUES
       ($1,'QC-DET-001','detergents','final',$2,$3,$4,$5,'FG-DET-261001','approved',$6,'كيميائي مروان عادل','د. نادية حسام',$7,'جميع اختبارات سائل الأطباق ضمن الحدود المعتمدة'),
       ($8,'QC-COS-001','cosmetics','in_process',$9,$10,$11,$12,'FG-COS-261002','pending',$13,'د. ريم حسن',NULL,NULL,'بانتظار قراءة اللزوجة النهائية بعد التبريد'),
       ($14,'QC-PER-001','perfumes','in_process',$15,$16,$17,$18,'FG-PER-261003','approved',$19,'م. كريم فوزي','د. نادية حسام',$7,'مطابقة النقاء اللوني وتركيز الزيت العطري 22%')`,
    [
      generateUuid(), mo1Id, batchIds.fgDish, ids.fgDish, fmDetId,
      JSON.stringify([
        { name: 'الأس الهيدروجيني pH', spec: '6.8 - 7.2', actual: '7.02', passed: true },
        { name: 'اللزوجة (cP)', spec: '1800 - 2200', actual: '2050', passed: true },
        { name: 'الكثافة (g/ml)', spec: '1.030 - 1.040', actual: '1.035', passed: true },
        { name: 'الرائحة واللون', spec: 'شفاف ليموني', actual: 'مطابق', passed: true },
      ]),
      addDays(-2).toISOString(),
      generateUuid(), mo2Id, batchIds.fgSerum, ids.fgSerum, fmCosId,
      JSON.stringify([
        { name: 'الأس الهيدروجيني pH', spec: '5.2 - 5.6', actual: '5.41', passed: true },
        { name: 'اللزوجة (cP)', spec: '3000 - 3400', actual: '3180', passed: true },
        { name: 'التجانس المجهري', spec: 'خالي من التكتل', actual: 'مطابق', passed: true },
      ]),
      generateUuid(), mo3Id, batchIds.fgOud, ids.fgOud, fmPerId,
      JSON.stringify([
        { name: 'تركيز الزيت العطري', spec: '21.5% - 22.5%', actual: '22.0%', passed: true },
        { name: 'الكثافة عند 20°C', spec: '0.838 - 0.846', actual: '0.842', passed: true },
        { name: 'الصفاء بعد الترشيح', spec: 'عنبري نقي بدون عكارة', actual: 'مطابق', passed: true },
      ]),
    ]
  );

  // Accounting: 3 COMPLETELY INDEPENDENT & BALANCED Opening Balances (one per department!)
  const fpRows = await conn.queryRaw<{ id: string }>(`SELECT id FROM public.fiscal_periods WHERE code = 'FY-2026'`);
  const fpId = fpRows[0].id;

  const openingSeeds = [
    { no: 'JE-DET-0001', dept: 'detergents', cc: 'CC-DET', cash: 85000, bank: 180000, raw: 195000, fg: 45000, equip: 75000, ap: 62700, eq: 517300, label: 'قطاع المنظفات' },
    { no: 'JE-COS-0001', dept: 'cosmetics', cc: 'CC-COS', cash: 45000, bank: 120000, raw: 110000, fg: 32000, equip: 45000, ap: 40800, eq: 311200, label: 'قطاع مستحضرات التجميل' },
    { no: 'JE-PER-0001', dept: 'perfumes', cc: 'CC-PER', cash: 55000, bank: 120000, raw: 80000, fg: 33000, equip: 30000, ap: 38400, eq: 279600, label: 'قطاع العطور' },
  ];
  for (const ob of openingSeeds) {
    const tot = ob.cash + ob.bank + ob.raw + ob.fg + ob.equip;
    const jeId = generateUuid();
    await conn.queryRaw(
      `INSERT INTO public.journal_entries (id, entry_no, department, entry_date, fiscal_period_id, description, doc_type, doc_id, total_debit, total_credit, status, created_by, operation_id)
       VALUES ($1,$2,$3,$4,$5,$6,'opening',$7,$8,$8,'posted','طارق سالم',$9)`,
      [jeId, ob.no, ob.dept, addDays(-45).toISOString(), fpId, `القيد الافتتاحي المستقل — ${ob.label}`, `OB-${ob.dept.toUpperCase()}`, tot.toFixed(4), `seed-je-open-${ob.dept}`]
    );
    await conn.queryRaw(
      `INSERT INTO public.journal_lines (id, entry_id, account_code, cost_center_code, description, debit, credit) VALUES
         ($1,$2,'1110',$3,'رصيد الخزينة الافتتاحي',$4,0),
         ($5,$2,'1120',$3,'رصيد البنك التجاري',$6,0),
         ($7,$2,'1140',$3,'مخزون الخامات الافتتاحي',$8,0),
         ($9,$2,'1143',$3,'مخزون المنتجات النهائية',$10,0),
         ($11,$2,'1210',$3,'معدات وخطوط الإنتاج',$12,0),
         ($13,$2,'2110',$3,'أرصدة موردين افتتاحية',0,$14),
         ($15,$2,'3100',$3,'رأس المال المخصص للقسم',0,$16)`,
      [
        generateUuid(), jeId, ob.cc, ob.cash,
        generateUuid(), ob.bank,
        generateUuid(), ob.raw,
        generateUuid(), ob.fg,
        generateUuid(), ob.equip,
        generateUuid(), ob.ap,
        generateUuid(), ob.eq,
      ]
    );
  }

  // Seed 3 Posted Sales Invoices (each isolated to its own department, warehouse, partner & revenue GL account!)
  const salesSeed = [
    { no: 'INV-DET-2026-001', jeNo: 'JE-DET-0002', dept: 'detergents', whFg: whDetFgId, revAcc: '4110', partnerId: custDetId, partnerName: 'سلسلة هايبر رويال ماركت', item: ids.fgDish, desc: 'برافو كريستال سائل أطباق 1 لتر', qty: 300, price: 55, cost: 28.5, daysAgo: 28, cc: 'CC-DET', method: 'bank_transfer' },
    { no: 'INV-COS-2026-001', jeNo: 'JE-COS-0002', dept: 'cosmetics', whFg: whCosFgId, revAcc: '4120', partnerId: custCosId, partnerName: 'مجموعة لافندر للتجميل والصيدليات', item: ids.fgSerum, desc: 'سيروم هيدرا جولد 30 مل', qty: 120, price: 295, cost: 98, daysAgo: 14, cc: 'CC-COS', method: 'bank_transfer' },
    { no: 'INV-PER-2026-001', jeNo: 'JE-PER-0002', dept: 'perfumes', whFg: whPerFgId, revAcc: '4130', partnerId: custPerId, partnerName: 'بوتيك الشرق للعطور الفاخرة', item: ids.fgOud, desc: 'عطر رويال عود EDP 100 مل', qty: 80, price: 780, cost: 265, daysAgo: 4, cc: 'CC-PER', method: 'cash' },
  ];

  for (const s of salesSeed) {
    const subtotal = s.qty * s.price;
    const tax = Number((subtotal * 0.14).toFixed(4));
    const total = Number((subtotal + tax).toFixed(4));
    const cogs = Number((s.qty * s.cost).toFixed(4));
    const jeId = generateUuid();
    const invId = generateUuid();
    const dt = addDays(-s.daysAgo).toISOString();

    await conn.queryRaw(
      `INSERT INTO public.journal_entries (id, entry_no, department, entry_date, fiscal_period_id, description, doc_type, doc_id, total_debit, total_credit, status, created_by, operation_id)
       VALUES ($1,$2,$3,$4,$5,$6,'sales_invoice',$7,$8,$8,'posted','مي عبد العزيز',$9)`,
      [jeId, s.jeNo, s.dept, dt, fpId, `قيد فاتورة مبيعات ${s.no} — ${s.partnerName}`, invId, (total + cogs).toFixed(4), `seed-je-${s.no}`]
    );
    const cashAcc = s.method === 'cash' ? '1110' : '1120';
    await conn.queryRaw(
      `INSERT INTO public.journal_lines (id, entry_id, account_code, cost_center_code, partner_id, description, debit, credit) VALUES
         ($1,$2,$3,$4,$5,'تحصيل فاتورة مبيعات',$6,0),
         ($7,$2,$8,$4,$5,'إيراد مبيعات القسم',0,$9),
         ($10,$2,'2120',$4,NULL,'ضريبة قيمة مضافة 14%',0,$11),
         ($12,$2,'5100',$4,NULL,'تكلفة بضاعة مباعة',$13,0),
         ($14,$2,'1143',$4,NULL,'صرف من مخزون تام الصنع',0,$13)`,
      [generateUuid(), jeId, cashAcc, s.cc, s.partnerId, total, generateUuid(), s.revAcc, subtotal, generateUuid(), tax, generateUuid(), cogs, generateUuid()]
    );
    await conn.queryRaw(
      `INSERT INTO public.invoices (id, invoice_no, invoice_type, department, partner_id, partner_name, warehouse_id, currency_code, exchange_rate, subtotal, discount, tax_pct, tax_amount, total, total_base, paid_amount, payment_method, status, journal_entry_id, created_by, operation_id, issued_at)
       VALUES ($1,$2,'sales',$3,$4,$5,$6,'EGP',1.000000,$7,0,14,$8,$9,$9,$9,$10,'paid',$11,'مي عبد العزيز',$12,$13)`,
      [invId, s.no, s.dept, s.partnerId, s.partnerName, s.whFg, subtotal, tax, total, s.method, jeId, `seed-inv-${s.no}`, dt]
    );
    await conn.queryRaw(
      `INSERT INTO public.invoice_items (id, invoice_id, item_id, description, qty, uom_code, unit_price, unit_cost, line_total)
       VALUES ($1,$2,$3,$4,$5,'pcs',$6,$7,$8)`,
      [generateUuid(), invId, s.item, s.desc, s.qty, s.price, s.cost, subtotal]
    );
  }

  // 3 Separate Balanced Operating Expense Journals (one per department!)
  const expSeeds = [
    { no: 'JE-DET-0003', dept: 'detergents', cc: 'CC-DET', amt: 11200, desc: 'مصروفات كهرباء ومياه وتشغيل خط المنظفات', daysAgo: 6 },
    { no: 'JE-COS-0003', dept: 'cosmetics', cc: 'CC-COS', amt: 8600, desc: 'مصروفات تعقيم وتكييف الغرفة النظيفة GMP للتجميل', daysAgo: 5 },
    { no: 'JE-PER-0003', dept: 'perfumes', cc: 'CC-PER', amt: 6900, desc: 'مصروفات تبريد خزنة التعتيق وتهوية ATEX للعطور', daysAgo: 3 },
  ];
  for (const ex of expSeeds) {
    const jeExpId = generateUuid();
    await conn.queryRaw(
      `INSERT INTO public.journal_entries (id, entry_no, department, entry_date, fiscal_period_id, description, doc_type, doc_id, total_debit, total_credit, status, created_by, operation_id)
       VALUES ($1,$2,$3,$4,$5,$6,'expense',$7,$8,$8,'posted','طارق سالم',$9)`,
      [jeExpId, ex.no, ex.dept, addDays(-ex.daysAgo).toISOString(), fpId, ex.desc, `EXP-${ex.dept.toUpperCase()}-01`, ex.amt.toFixed(4), `seed-je-exp-${ex.dept}`]
    );
    await conn.queryRaw(
      `INSERT INTO public.journal_lines (id, entry_id, account_code, cost_center_code, description, debit, credit) VALUES
         ($1,$2,'5210',$3,$4,$5,0),
         ($6,$2,'1120',$3,'سداد من البنك التجاري',0,$5)`,
      [generateUuid(), jeExpId, ex.cc, ex.desc, ex.amt, generateUuid()]
    );
  }

  // 3 Separate Purchasing Chains (PR + Quotes + PO — ZERO cross-department lines!)
  // A. Detergents PO
  const prDetId = generateUuid();
  await conn.queryRaw(
    `INSERT INTO public.purchase_requests (id, request_no, department, status, items_json, notes, requested_by)
     VALUES ($1,'PR-DET-001','detergents','quoted',$2,'تعويض نقص البيتائين تحت الحد الأدنى','خالد فؤاد')`,
    [prDetId, JSON.stringify([{ itemId: ids.betaine, itemCode: 'RM-CAPB-30', itemName: 'كوكاميدوبروبيل بيتائين', qty: 200, uom: 'kg' }])]
  );
  await conn.queryRaw(
    `INSERT INTO public.supplier_quotes (id, quote_no, department, request_id, supplier_id, currency_code, total_amount, lead_time_days, status, notes) VALUES
       ($1,'SQ-DET-01','detergents',$2,$3,'EGP',15600,3,'selected','شامل الشحن لمستودع المنظفات وشهادة COA')`,
    [generateUuid(), prDetId, supDetChemId]
  );
  const poDetId = generateUuid();
  await conn.queryRaw(
    `INSERT INTO public.purchase_orders (id, po_no, department, supplier_id, warehouse_id, request_id, currency_code, exchange_rate, subtotal, tax, total, status, expected_date, notes, created_by)
     VALUES ($1,'PO-DET-001','detergents',$2,$3,$4,'EGP',1.000000,15600,2184,17784,'approved',$5,'أمر شراء منظفات معتمد جاهز للاستلام','أحمد الشريف')`,
    [poDetId, supDetChemId, whDetRmId, prDetId, addDays(3).toISOString()]
  );
  await conn.queryRaw(
    `INSERT INTO public.po_items (id, po_id, item_id, qty_ordered, qty_received, unit_price, line_total, uom_code)
     VALUES ($1,$2,$3,200,0,78,15600,'kg')`,
    [generateUuid(), poDetId, ids.betaine]
  );

  // B. Cosmetics PO
  const prCosId = generateUuid();
  await conn.queryRaw(
    `INSERT INTO public.purchase_requests (id, request_no, department, status, items_json, notes, requested_by)
     VALUES ($1,'PR-COS-001','cosmetics','quoted',$2,'توريد نياسيناميد B3 USP لتغطية تشغيلات السيروم','ريم حسن')`,
    [prCosId, JSON.stringify([{ itemId: ids.niacinamide, itemCode: 'RM-B3-99', itemName: 'نياسيناميد (فيتامين B3 USP)', qty: 25, uom: 'kg' }])]
  );
  await conn.queryRaw(
    `INSERT INTO public.supplier_quotes (id, quote_no, department, request_id, supplier_id, currency_code, total_amount, lead_time_days, status, notes) VALUES
       ($1,'SQ-COS-01','cosmetics',$2,$3,'EGP',22250,5,'selected','درجة تجميلية GMP مع شهادة تحليل ميكروبيولوجي')`,
    [generateUuid(), prCosId, supCosChemId]
  );
  const poCosId = generateUuid();
  await conn.queryRaw(
    `INSERT INTO public.purchase_orders (id, po_no, department, supplier_id, warehouse_id, request_id, currency_code, exchange_rate, subtotal, tax, total, status, expected_date, notes, created_by)
     VALUES ($1,'PO-COS-001','cosmetics',$2,$3,$4,'EGP',1.000000,22250,3115,25365,'approved',$5,'أمر شراء خامات تجميل معتمد','د. نادية حسام')`,
    [poCosId, supCosChemId, whCosRmId, prCosId, addDays(5).toISOString()]
  );
  await conn.queryRaw(
    `INSERT INTO public.po_items (id, po_id, item_id, qty_ordered, qty_received, unit_price, line_total, uom_code)
     VALUES ($1,$2,$3,25,0,890,22250,'kg')`,
    [generateUuid(), poCosId, ids.niacinamide]
  );

  // C. Perfumes PO
  const prPerId = generateUuid();
  await conn.queryRaw(
    `INSERT INTO public.purchase_requests (id, request_no, department, status, items_json, notes, requested_by)
     VALUES ($1,'PR-PER-001','perfumes','quoted',$2,'تعويض نقص مثبت العطور DPG الفرنسي تحت الحد الأدنى','كريم فوزي')`,
    [prPerId, JSON.stringify([{ itemId: ids.fixative, itemCode: 'RM-DPG-99', itemName: 'مثبت عطور DPG فرنسي', qty: 50, uom: 'kg' }])]
  );
  await conn.queryRaw(
    `INSERT INTO public.supplier_quotes (id, quote_no, department, request_id, supplier_id, currency_code, total_amount, lead_time_days, status, notes) VALUES
       ($1,'SQ-PER-01','perfumes',$2,$3,'EGP',10200,7,'selected','توريد أوروبي مباشر من غراس مع شهادة IFRA')`,
    [generateUuid(), prPerId, supPerOilId]
  );
  const poPerId = generateUuid();
  await conn.queryRaw(
    `INSERT INTO public.purchase_orders (id, po_no, department, supplier_id, warehouse_id, request_id, currency_code, exchange_rate, subtotal, tax, total, status, expected_date, notes, created_by)
     VALUES ($1,'PO-PER-001','perfumes',$2,$3,$4,'EGP',1.000000,10200,1428,11628,'approved',$5,'أمر شراء عطور معتمد جاهز للاستلام','أحمد الشريف')`,
    [poPerId, supPerOilId, whPerRmId, prPerId, addDays(7).toISOString()]
  );
  await conn.queryRaw(
    `INSERT INTO public.po_items (id, po_id, item_id, qty_ordered, qty_received, unit_price, line_total, uom_code)
     VALUES ($1,$2,$3,50,0,204,10200,'kg')`,
    [generateUuid(), poPerId, ids.fixative]
  );

  // Courses & Formulation Books Academy
  const c1Id = generateUuid();
  const c2Id = generateUuid();
  const c3Id = generateUuid();
  await conn.queryRaw(
    `INSERT INTO public.courses (id, code, title_ar, title_en, content_type, category, description, price, currency_code, cover_url, lessons_count) VALUES
       ($1,'CRS-DET-01','دبلومة تصنيع المنظفات الصناعية الحديثة','Modern Industrial Detergents Diploma','course','detergents','24 محاضرة عملية شاملة لتركيبات سائل الأطباق والبرسيل جل والمطهرات وضبط الجودة.',2450,'EGP','/images/dept-detergents.jpg',24),
       ($2,'BK-COS-02','موسوعة تركيبات مستحضرات التجميل وفق ISO 22716','Cosmetics Formulation Encyclopedia (PDF)','book','cosmetics','كتاب رقمي يحتوي على 120 تركيبة احترافية للسيروم والكريمات واللوشن مع خطوات التحضير.',890,'EGP','/images/dept-cosmetics.jpg',12),
       ($3,'VID-PER-03','ورشة هندسة العطور الشرقية والتعتيق البارد','Fine Perfumery & Cold Maceration Masterclass','video','perfumes','سلسلة فيديوهات تطبيقية لحساب الهرم العطري والمثبتات والترشيح المبرد.',1750,'EGP','/images/dept-perfumes.jpg',14)`,
    [c1Id, c2Id, c3Id]
  );
  await conn.queryRaw(
    `INSERT INTO public.course_enrollments (id, course_id, partner_id, buyer_name, buyer_email, amount_paid, access_license_key) VALUES
       ($1,$2,$3,'م. محمود الشاذلي','mahmoud@hyperroyal.eg',2450,'ACA-DET-2026-5510D'),
       ($4,$5,$6,'م. حسام الدين كامل','hossam@lavenderbeauty.eg',890,'ACA-COS-2026-9941A'),
       ($7,$8,$9,'أ. فيصل الدوسري','faisal@orientboutique.sa',1750,'ACA-PER-2026-7732B')`,
    [generateUuid(), c1Id, custDetId, generateUuid(), c2Id, custCosId, generateUuid(), c3Id, custPerId]
  );

  // 3 Separate Historical POS Shifts (one strictly per department!)
  await conn.queryRaw(
    `INSERT INTO public.pos_shifts (id, shift_no, department, cashier_id, cashier_name, opening_cash, cash_sales, card_sales, transfer_sales, expected_cash, counted_cash, variance, invoice_count, status, opened_at, closed_at, notes) VALUES
       ($1,'SHF-DET-001','detergents','seed-cashier-det','يوسف هاني',2000,6450,4200,1500,8450,8450,0,14,'closed',$4,$4,'وردية منفذ المنظفات متطابقة تمامًا'),
       ($2,'SHF-COS-001','cosmetics','seed-cashier-cos','ندى سمير',1500,8200,5900,2400,9700,9700,0,9,'closed',$4,$4,'وردية منفذ التجميل متطابقة تمامًا'),
       ($3,'SHF-PER-001','perfumes','seed-cashier-per','عمر عادل',3000,14800,11200,4500,17800,17800,0,7,'closed',$4,$4,'وردية بوتيك العطور متطابقة تمامًا')`,
    [generateUuid(), generateUuid(), generateUuid(), addDays(-1).toISOString()]
  );

  // Audit Log entry
  await conn.queryRaw(
    `INSERT INTO public.audit_logs (id, user_id, user_email, action, module, entity_type, entity_id, after_json)
     VALUES ($1,'seed','system','TENANT_SEED_COMPLETED','settings','tenant','bravo-elite','{"note":"Reference demo dataset initialized with 100% isolated departments inside public schema"}')`,
    [generateUuid()]
  );
}

async function seedEleganceMaisonMinimal(manager: MultiTenantDbManager): Promise<void> {
  const conn = await manager.getTenant('elegance-maison');
  const whRows = await conn.queryRaw<{ id: string }>(`SELECT id FROM public.warehouses WHERE code = 'WH-PER-RM' LIMIT 1`);
  const whId = whRows[0].id;
  const itemId = generateUuid();
  await conn.queryRaw(
    `INSERT INTO public.items (id, code, barcode, name_ar, name_en, item_type, department, uom_code, density_g_ml, purchase_price, avg_cost, sale_price, min_stock, default_warehouse_id, image_url)
     VALUES ($1,'ELG-OUD-999','6281009990011','مسك الطائف الملكي الخاص (سري - دار الأناقة)','Taif Royal Musk Private Blend','finished_good','perfumes','pcs',0.91,180,180,540,20,$2,'/images/dept-perfumes.jpg')`,
    [itemId, whId]
  );
  await conn.queryRaw(
    `INSERT INTO public.stock_batches (id, item_id, warehouse_id, lot_number, qty_on_hand, unit_cost, status)
     VALUES ($1,$2,$3,'ELG-LOT-01',120,180,'available')`,
    [generateUuid(), itemId, whId]
  );
}

// Run when invoked directly via `tsx packages/db/src/seed.ts`
const isMain = process.argv[1]?.endsWith('seed.ts') || process.argv[1]?.endsWith('seed.js');
if (isMain) {
  seedAll()
    .then(async () => {
      await getDbManager().closeAll();
      process.exit(0);
    })
    .catch(async (err) => {
      console.error('[BRAVO Seed] Error:', err);
      await getDbManager().closeAll();
      process.exit(1);
    });
}
