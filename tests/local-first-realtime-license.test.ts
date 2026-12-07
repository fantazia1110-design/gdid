import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { generateUuid } from '@bravo/core';
import { MultiTenantDbManager, resetCachedKeyring } from '@bravo/db';
import { seedAll } from '../packages/db/src/seed';
import {
  activateOfflineLicenseKey,
  decodeOfflineLicenseString,
  encodeOfflineLicenseString,
  exportEncryptedSyncBundle,
  generateOfflineLicenseKey,
  getNetworkHubInfo,
  getOfflineLicenseStatus,
  getTenantPresence,
  importEncryptedSyncBundle,
  maskPostgresUrlHint,
  OFFLINE_LICENSE_PREFIX,
  publishRealtimeEvent,
  resetRealtimeBusForTests,
  saveNetworkHubConfig,
  subscribeTenantRealtime,
  verifyOfflineLicenseString,
  type AuthContext,
  type RealtimeEvent,
} from '@bravo/services';
import { buildQrSvgPath, generateQrMatrix } from '../apps/web/src/lib/qr-svg';

describe('Zero-Cost Local-First: Real-Time SSE, Network Hub, Encrypted Bundles, Offline Ed25519 Licenses & QR', () => {
  let tmpDir: string;
  let mgr: MultiTenantDbManager;

  const ownerCtx: AuthContext = {
    userId: 'u-owner',
    email: 'owner@bravo-erp.com',
    fullName: 'Platform Owner',
    roleCode: 'super_admin',
    isSuperAdmin: true,
    tenantSlug: 'bravo-elite',
    tenantId: 't-bravo',
    deviceId: 'dev-owner-01',
  };

  const tenantAdminCtx: AuthContext = {
    userId: 'u-admin',
    email: 'admin@bravo-elite.com',
    fullName: 'Company Admin',
    roleCode: 'company_admin',
    isSuperAdmin: false,
    tenantSlug: 'bravo-elite',
    tenantId: 't-bravo',
    deviceId: 'dev-cashier-02',
  };

  const otherTenantCtx: AuthContext = {
    userId: 'u-t2',
    email: 'director@elegance-maison.sa',
    fullName: 'Other Tenant Director',
    roleCode: 'company_admin',
    isSuperAdmin: false,
    tenantSlug: 'elegance-maison',
    tenantId: 't-elegance',
    deviceId: 'dev-t2-01',
  };

  beforeAll(async () => {
    resetCachedKeyring();
    resetRealtimeBusForTests();
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bravo-localfirst-'));
    mgr = new MultiTenantDbManager({ driver: 'pglite', dataDir: tmpDir, maxOpenTenants: 4 });
    await seedAll(mgr);
  }, 60_000);

  afterAll(async () => {
    resetRealtimeBusForTests();
    await mgr.closeAll();
    fs.rmSync(tmpDir, { recursive: true, force: true });
    resetCachedKeyring();
  });

  it('1) Broadcasts real-time SSE events to all peers in the same company with ZERO cross-tenant leak + Last-Event-ID replay', () => {
    resetRealtimeBusForTests();
    const gotA1: RealtimeEvent[] = [];
    const gotA2: RealtimeEvent[] = [];
    const gotB1: RealtimeEvent[] = [];

    const subA1 = subscribeTenantRealtime(
      { tenantSlug: 'bravo-elite', userId: 'u1', fullName: 'Cashier 1', deviceId: 'pos-1', department: 'perfumes' },
      (ev) => gotA1.push(ev)
    );
    const subA2 = subscribeTenantRealtime(
      { tenantSlug: 'bravo-elite', userId: 'u2', fullName: 'Warehouse', deviceId: 'wh-1', department: 'perfumes' },
      (ev) => gotA2.push(ev)
    );
    const subB1 = subscribeTenantRealtime(
      { tenantSlug: 'elegance-maison', userId: 'u9', fullName: 'Other Co', deviceId: 'other-1', department: 'perfumes' },
      (ev) => gotB1.push(ev)
    );

    const presenceA = getTenantPresence('bravo-elite');
    expect(presenceA.peersCount).toBe(2);
    expect(presenceA.uniqueUsers).toBe(2);

    const emitted = publishRealtimeEvent({
      tenantSlug: 'bravo-elite',
      type: 'mutation',
      module: 'sales',
      method: 'POST',
      department: 'perfumes',
      actorUserId: 'u1',
      actorName: 'Cashier 1',
      deviceId: 'pos-1',
    });

    expect(gotA1.some((e) => e.id === emitted.id && e.module === 'sales')).toBe(true);
    expect(gotA2.some((e) => e.id === emitted.id && e.module === 'sales')).toBe(true);
    // Strict cross-tenant isolation
    expect(gotB1.some((e) => e.tenantSlug === 'bravo-elite')).toBe(false);
    expect(gotB1.some((e) => e.module === 'sales')).toBe(false);

    // Late-reconnecting device catches up missed mutations using sinceId
    const subA3 = subscribeTenantRealtime(
      { tenantSlug: 'bravo-elite', userId: 'u3', fullName: 'Manager Mobile', deviceId: 'mob-1', sinceId: emitted.id - 1 },
      () => {}
    );
    expect(subA3.replayed.some((e) => e.id === emitted.id && e.module === 'sales')).toBe(true);
    expect(getTenantPresence('bravo-elite').peersCount).toBe(3);

    subA1.unsubscribe();
    subA2.unsubscribe();
    subA3.unsubscribe();
    subB1.unsubscribe();
    expect(getTenantPresence('bravo-elite').peersCount).toBe(0);
    expect(getTenantPresence('elegance-maison').peersCount).toBe(0);
  });

  it('2) Masks PostgreSQL credentials in BYO DB hints, saves tunnel config, and rejects unsafe URLs', async () => {
    expect(maskPostgresUrlHint('postgresql://admin:TopSecretPass99!@ep-cool.neon.tech:5432/bravo_db?sslmode=require')).toBe(
      'ep-cool.neon.tech:5432/bravo_db'
    );
    expect(maskPostgresUrlHint('postgresql://user:p@ss@db.abc.supabase.co/postgres')).not.toContain('user');

    await expect(
      saveNetworkHubConfig(ownerCtx, { remoteTunnelUrl: 'javascript:alert(1)' }, mgr)
    ).rejects.toThrow(/https|http|صالح/i);

    const saved = await saveNetworkHubConfig(
      ownerCtx,
      {
        mode: 'cloudflare_tunnel',
        branchCode: 'cairo-1',
        branchName: 'فرع القاهرة',
        remoteTunnelUrl: 'https://bravo-cairo.trycloudflare.com/',
        byoDbProvider: 'neon',
        byoDbHostHint: 'postgresql://secret:pw12345@ep-cairo.neon.tech:5432/main',
      },
      mgr
    );
    expect(saved.branchCode).toBe('CAIRO-1');
    expect(saved.remoteTunnelUrl).toBe('https://bravo-cairo.trycloudflare.com');
    expect(saved.byoDbHostHint).toBe('ep-cairo.neon.tech:5432/main');
    expect(saved.byoDbHostHint).not.toContain('pw12345');

    const info = await getNetworkHubInfo(ownerCtx, { origin: 'http://localhost:3000', port: 3000 }, mgr);
    expect(info.primaryUrl).toBe('https://bravo-cairo.trycloudflare.com');
    expect(info.commands.cloudflareQuick).toContain('cloudflared tunnel --url');
    expect(info.commands.tailscaleServe).toContain('tailscale');
    expect(info.commands.byoEnvTemplate).toContain('ep-cairo.neon.tech:5432/main');
  });

  it('3) Exports & imports AES-256-GCM encrypted sync bundles safely with passphrase, SHA-256 integrity, and cross-tenant isolation', async () => {
    const conn = await mgr.getTenant('bravo-elite');
    const uniqueCode = 'SYNC-BR-9991';
    const uniqueName = 'عميل سري لمزامنة الفروع';
    const partnerId = generateUuid();
    await conn.queryRaw(
      `INSERT INTO public.partners (id, code, partner_type, department, name, phone, currency_code, credit_limit)
       VALUES ($1,$2,'customer','perfumes',$3,'+201099999999','USD','5000')`,
      [partnerId, uniqueCode, uniqueName]
    );

    const bundle = await exportEncryptedSyncBundle(ownerCtx, { passphrase: 'BranchPassword@2027', branchCode: 'CAIRO-1' }, mgr);
    expect(bundle.format).toBe('BRAVO_SYNC_BUNDLE_V1');
    expect(bundle.keyMode).toBe('passphrase');
    expect(JSON.stringify(bundle.encrypted)).not.toContain(uniqueName);
    expect(JSON.stringify(bundle.encrypted)).not.toContain(uniqueCode);

    // Wrong passphrase rejected
    await expect(
      importEncryptedSyncBundle(ownerCtx, bundle, { passphrase: 'WrongPassword!' }, mgr)
    ).rejects.toThrow(/فشل فك تشفير|DECRYPT/i);

    // Tampered SHA-256 rejected
    await expect(
      importEncryptedSyncBundle(ownerCtx, { ...bundle, plaintextSha256: '0'.repeat(64) }, { passphrase: 'BranchPassword@2027' }, mgr)
    ).rejects.toThrow(/SHA-256/i);

    // Cross-tenant import blocked with isolation error
    await expect(
      importEncryptedSyncBundle(otherTenantCtx, bundle, { passphrase: 'BranchPassword@2027' }, mgr)
    ).rejects.toThrow(/عزل الشركات|TENANT_MISMATCH/i);

    // Delete the partner locally to simulate Branch B receiving Branch A's export
    await conn.queryRaw(`DELETE FROM public.partners WHERE id = $1`, [partnerId]);
    const res1 = await importEncryptedSyncBundle(ownerCtx, bundle, { passphrase: 'BranchPassword@2027' }, mgr);
    expect(res1.partnersInserted).toBe(1);

    // Re-importing the exact same bundle is 100% idempotent (0 duplicates)
    const res2 = await importEncryptedSyncBundle(ownerCtx, bundle, { passphrase: 'BranchPassword@2027' }, mgr);
    expect(res2.partnersInserted).toBe(0);
    expect(res2.partnersSkipped).toBeGreaterThanOrEqual(1);
  });

  it('4) Generates, verifies offline, detects tampering/device-mismatch, and activates Ed25519 zero-server licenses', async () => {
    // Non-super-admin cannot issue signed license keys
    await expect(
      generateOfflineLicenseKey(
        tenantAdminCtx,
        { companyName: 'Hack Co', tenantSlug: 'bravo-elite', saleType: 'lifetime', seatLimit: 999 },
        mgr
      )
    ).rejects.toThrow(/Super Admin|مالك المنصة/i);

    // Super admin issues device-bound lifetime offline key
    const issued = await generateOfflineLicenseKey(
      ownerCtx,
      {
        companyName: 'Bravo Elite Factory',
        tenantSlug: 'bravo-elite',
        saleType: 'lifetime',
        seatLimit: 42,
        offlineGraceDays: 36500,
        deviceFingerprint: 'dev-cashier-02',
      },
      mgr
    );
    expect(issued.activationKey.startsWith(OFFLINE_LICENSE_PREFIX)).toBe(true);
    expect(issued.verification.valid).toBe(true);

    // Valid on matching device offline
    const okCheck = verifyOfflineLicenseString(issued.activationKey, {
      deviceFingerprint: 'dev-cashier-02',
      expectedTenantSlug: 'bravo-elite',
      dataDir: tmpDir,
    });
    expect(okCheck.verification.valid).toBe(true);
    expect(okCheck.tenantMatches).toBe(true);

    // Rejected on another device (prevents unauthorized copying!)
    const wrongDev = verifyOfflineLicenseString(issued.activationKey, {
      deviceFingerprint: 'dev-stolen-pc-99',
      expectedTenantSlug: 'bravo-elite',
      dataDir: tmpDir,
    });
    expect(wrongDev.verification.valid).toBe(false);
    expect(wrongDev.verification.status).toBe('device_mismatch');

    // Rejected if attacker tampers with seatLimit locally
    const decoded = decodeOfflineLicenseString(issued.activationKey);
    const tampered = encodeOfflineLicenseString({
      payload: { ...decoded.payload, seatLimit: 99999 },
      signatureB64: decoded.signatureB64,
    });
    const tamperCheck = verifyOfflineLicenseString(tampered, {
      deviceFingerprint: 'dev-cashier-02',
      dataDir: tmpDir,
    });
    expect(tamperCheck.verification.valid).toBe(false);
    expect(tamperCheck.verification.status).toBe('invalid_signature');

    // Activation fails on tampered key, succeeds on genuine key with matching device
    await expect(activateOfflineLicenseKey(tenantAdminCtx, tampered, 'dev-cashier-02', mgr)).rejects.toThrow(/invalid_signature/i);
    const act = await activateOfflineLicenseKey(tenantAdminCtx, issued.activationKey, 'dev-cashier-02', mgr);
    expect(act.activated).toBe(true);
    expect(act.payload.seatLimit).toBe(42);

    const status = await getOfflineLicenseStatus(tenantAdminCtx, 'dev-cashier-02', mgr);
    expect(status.canGenerate).toBe(false);
    expect(status.activatedOffline?.licenseKey).toBe(issued.licenseKey);
    expect(status.activatedOffline?.verification?.valid).toBe(true);
  });

  it('5) Generates valid offline ISO/IEC 18004 QR matrices with intact 7x7 finder patterns & SVG paths', () => {
    const samples = [
      'http://192.168.1.25:3000',
      'https://bravo-erp-demo-factory-cairo.trycloudflare.com',
      'web-a1b2c3d4e5f6',
    ];
    for (const s of samples) {
      const m = generateQrMatrix(s);
      expect(m.size % 2).toBe(1);
      expect(m.size).toBe(17 + m.version * 4);
      expect(m.modules.length).toBe(m.size);
      // Verify top-left, top-right, bottom-left 7x7 finder pattern outer corners & center dot
      for (const [r0, c0] of [[0, 0], [0, m.size - 7], [m.size - 7, 0]]) {
        expect(m.modules[r0][c0]).toBe(true);
        expect(m.modules[r0][c0 + 6]).toBe(true);
        expect(m.modules[r0 + 6][c0]).toBe(true);
        expect(m.modules[r0 + 6][c0 + 6]).toBe(true);
        expect(m.modules[r0 + 1][c0 + 1]).toBe(false);
        expect(m.modules[r0 + 3][c0 + 3]).toBe(true);
      }
      // Verify dark module at (size - 8, 8)
      expect(m.modules[m.size - 8][8]).toBe(true);
      const pathD = buildQrSvgPath(m);
      expect(pathD.length).toBeGreaterThan(100);
      expect(pathD.startsWith('M')).toBe(true);
    }
  });
});
