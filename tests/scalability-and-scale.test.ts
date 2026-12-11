import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  generateUuid,
  hashPassword,
  hashPasswordAsync,
  verifyPassword,
  verifyPasswordAsync,
} from '@bravo/core';
import { MultiTenantDbManager, TENANT_MIGRATIONS } from '@bravo/db';
import { seedAll } from '../packages/db/src/seed';
import {
  LruTtlCache,
  clearAllServiceCaches,
  getAccountingOverview,
  getControlPlaneOverview,
  getExecutiveDashboard,
  listCostingScenariosPaged,
  listInventory,
  listPartnersPaged,
  listPurchasing,
  listSalesAndInvoices,
  login,
  logout,
  verifySession,
  type AuthContext,
} from '@bravo/services';

describe('Scalability, Connection LRU, Caching, Async Auth & High-Volume Pagination', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bravo-scale-'));
  let mgr: MultiTenantDbManager;
  let superCtx: AuthContext;
  let eliteCtx: AuthContext;

  beforeAll(async () => {
    clearAllServiceCaches();
    mgr = new MultiTenantDbManager({
      driver: 'pglite',
      dataDir: tmpDir,
      maxOpenTenants: 2, // Intentionally tight to exercise real LRU eviction across 3 seeded tenants
      tenantIdleTtlMs: 60_000,
    });
    await seedAll(mgr);

    const sLogin = await login({ email: 'owner@bravo-erp.com', password: 'Bravo@2027!' }, mgr);
    superCtx = (await verifySession(sLogin.token, mgr))!;
    const eLogin = await login({ email: 'admin@bravo-elite.com', password: 'Bravo@2027!' }, mgr);
    eliteCtx = (await verifySession(eLogin.token, mgr))!;
  }, 90_000);

  afterAll(async () => {
    clearAllServiceCaches();
    if (mgr) await mgr.closeAll();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('hashes and verifies passwords asynchronously without breaking sync compatibility & blocks DoS scrypt params', async () => {
    const asyncHash = await hashPasswordAsync('BravoScale#2027');
    const syncHash = hashPassword('BravoScale#2027');

    expect(await verifyPasswordAsync('BravoScale#2027', asyncHash)).toBe(true);
    expect(await verifyPasswordAsync('BravoScale#2027', syncHash)).toBe(true);
    expect(verifyPassword('BravoScale#2027', asyncHash)).toBe(true);
    expect(await verifyPasswordAsync('wrong-password', asyncHash)).toBe(false);

    // Reject outrageous N/r/p parameters immediately (DoS hardening)
    const maliciousHash = `scrypt$1048576$8$1$00112233445566778899aabbccddeeff$${'aa'.repeat(64)}`;
    expect(await verifyPasswordAsync('anything', maliciousHash)).toBe(false);
    expect(verifyPassword('anything', maliciousHash)).toBe(false);

    // Non-power-of-two N rejected
    const badN = `scrypt$12345$8$1$00112233445566778899aabbccddeeff$${'aa'.repeat(64)}`;
    expect(await verifyPasswordAsync('anything', badN)).toBe(false);

    // Concurrent async verification resolves all accurately
    const batch = await Promise.all(
      Array.from({ length: 6 }, (_, i) =>
        verifyPasswordAsync(i % 2 === 0 ? 'BravoScale#2027' : 'bad', asyncHash)
      )
    );
    expect(batch).toEqual([true, false, true, false, true, false]);
  });

  it('enforces bounded LRU tenant eviction and skips redundant DDL on re-open', async () => {
    await mgr.getTenant('bravo-elite');
    await mgr.getTenant('elegance-maison');
    expect(mgr.getStats().openTenants).toBeLessThanOrEqual(2);

    // Opening 3rd tenant MUST evict the LRU tenant (`bravo-elite`) cleanly
    await mgr.getTenant('nile-detergents');
    const statsAfterThird = mgr.getStats();
    expect(statsAfterThird.openTenants).toBeLessThanOrEqual(2);
    expect(statsAfterThird.totalEvictions).toBeGreaterThanOrEqual(1);

    // Re-opening evicted `bravo-elite` succeeds cleanly & skips full DDL replay
    const reopensBefore = statsAfterThird.ddlSkippedReopens;
    const reopened = await mgr.getTenant('bravo-elite');
    const ping = await reopened.queryRaw<{ ok: number }>('SELECT 1 AS ok');
    expect(ping[0]?.ok).toBe(1);
    expect(mgr.getStats().ddlSkippedReopens).toBeGreaterThan(reopensBefore);
    expect(mgr.getStats().openTenants).toBeLessThanOrEqual(2);
  });

  it('coalesces concurrent cache stampedes into a single DB compute & supports tag invalidation', async () => {
    const cache = new LruTtlCache<string>({ maxEntries: 50, defaultTtlMs: 5_000 });
    let computeCalls = 0;
    const results = await Promise.all(
      Array.from({ length: 40 }, () =>
        cache.getOrSet(
          'hot-key',
          async () => {
            computeCalls += 1;
            await new Promise((r) => setTimeout(r, 25));
            return 'computed-once';
          },
          { tag: 'tenant:bravo-elite' }
        )
      )
    );
    expect(computeCalls).toBe(1);
    expect(results.every((r) => r === 'computed-once')).toBe(true);
    expect(cache.stats().coalesced).toBe(39);

    // Cache hit afterwards
    expect(cache.get('hot-key')).toBe('computed-once');
    // Tag invalidation immediately removes entry
    expect(cache.deleteByTag('tenant:bravo-elite')).toBe(1);
    expect(cache.get('hot-key')).toBeUndefined();
  });

  it('immediately invalidates session cache on logout', async () => {
    const res = await login({ email: 'admin@bravo-elite.com', password: 'Bravo@2027!' }, mgr);
    const first = await verifySession(res.token, mgr);
    expect(first?.email).toBe('admin@bravo-elite.com');
    const second = await verifySession(res.token, mgr); // served from short-TTL session cache
    expect(second?.email).toBe('admin@bravo-elite.com');
    await logout(res.token, mgr);
    const afterLogout = await verifySession(res.token, mgr);
    expect(afterLogout).toBeNull();
  });

  it('applies Migration v3 idempotently and confirms high-scale composite indexes exist', async () => {
    expect(TENANT_MIGRATIONS.some((m) => m.version === 3)).toBe(true);
    const mig = await mgr.runTenantMigrations('bravo-elite', 3, 'test-pre-mig-backup');
    expect(mig.currentVersion).toBe(3);

    const conn = await mgr.getTenant('bravo-elite');
    const idxRows = await conn.queryRaw<{ indexname: string }>(
      `SELECT indexname FROM pg_indexes WHERE schemaname = 'public'`
    );
    const idxSet = new Set(idxRows.map((r) => r.indexname));
    for (const required of [
      'idx_partners_dept_type_code',
      'idx_partners_name_lower',
      'idx_invoices_dept_issued',
      'idx_invoices_partner_issued',
      'idx_invoice_items_inv',
      'idx_jl_entry',
      'idx_jl_account_cc',
      'idx_formulations_dept',
      'idx_mo_dept_status_created',
      'idx_payments_partner_paid',
    ]) {
      expect(idxSet.has(required)).toBe(true);
    }
  });

  it('Migration v4 removes legacy 1 g/ml defaults while preserving explicit package sizes', async () => {
    const conn = await mgr.getTenant('bravo-elite');
    await conn.queryRaw("UPDATE public.units_of_measure SET net_weight_g = '200000' WHERE code = 'drum'");
    await conn.queryRaw("UPDATE public.units_of_measure SET net_weight_g = '1000000', net_volume_ml = '1000000' WHERE code = 'ibc'");
    await conn.queryRaw(
      `INSERT INTO public.units_of_measure (id, code, name_ar, name_en, dimension, category, factor_to_base, net_weight_g, net_volume_ml, is_custom)
       VALUES
         ('legacy-btl', 'btl_500ml', 'زجاجة 500 مل', 'Bottle 500 ml', 'volume', 'container', 500, 500, 500, TRUE),
         ('legacy-pack', 'legacy_custom_pack', 'عبوة قديمة', 'Legacy pack', 'count', 'container', 1, 500, 500, TRUE),
         ('explicit-pack', 'explicit_custom_pack', 'عبوة صريحة', 'Explicit pack', 'count', 'container', 1, 600, 500, TRUE)`
    );

    const migration = await mgr.runTenantMigrations('bravo-elite', 4, 'test-v4-backup');
    expect(migration.currentVersion).toBe(4);
    expect(migration.applied).toContain(4);

    const rows = await conn.queryRaw<{ code: string; net_weight_g: string | null; net_volume_ml: string | null }>(
      `SELECT code, net_weight_g, net_volume_ml FROM public.units_of_measure
       WHERE code IN ('drum', 'ibc', 'btl_500ml', 'legacy_custom_pack', 'explicit_custom_pack') ORDER BY code`
    );
    const units = new Map(rows.map((row) => [row.code, row]));
    expect(units.get('drum')?.net_weight_g).toBeNull();
    expect(units.get('ibc')?.net_weight_g).toBeNull();
    expect(units.get('ibc')?.net_volume_ml).toBeNull();
    expect(units.get('btl_500ml')?.net_weight_g).toBeNull();
    expect(Number(units.get('btl_500ml')?.net_volume_ml)).toBe(500);
    expect(units.get('legacy_custom_pack')?.net_weight_g).toBeNull();
    expect(Number(units.get('legacy_custom_pack')?.net_volume_ml)).toBe(500);
    expect(Number(units.get('explicit_custom_pack')?.net_weight_g)).toBe(600);
    expect(Number(units.get('explicit_custom_pack')?.net_volume_ml)).toBe(500);
  });

  it('paginates, searches, isolates, and keyset-seeks across 1,200+ bulk CRM partners in milliseconds', async () => {
    const conn = await mgr.getTenant('bravo-elite');
    // Bulk insert 1,200 realistic CRM customers into `perfumes` + 50 into `detergents`
    const insertBatch = async (dept: string, count: number, prefix: string) => {
      const vals: string[] = [];
      const params: unknown[] = [];
      for (let i = 1; i <= count; i++) {
        const base = params.length;
        const code = `${prefix}-${String(i).padStart(6, '0')}`;
        params.push(generateUuid(), code, i % 10 === 0 ? 'supplier' : 'customer', dept, `عميل جملة ${code}`, `+2010${String(i).padStart(8, '0')}`, `${code.toLowerCase()}@example.com`);
        vals.push(`($${base + 1},$${base + 2},$${base + 3},$${base + 4},$${base + 5},$${base + 6},$${base + 7},'EG','EGP',100000,4.5)`);
      }
      await conn.queryRaw(
        `INSERT INTO public.partners (id, code, partner_type, department, name, phone, email, country_code, currency_code, credit_limit, rating)
         VALUES ${vals.join(',')}`,
        params
      );
    };
    await insertBatch('perfumes', 600, 'BULK-PER-A');
    await insertBatch('perfumes', 600, 'BULK-PER-B');
    await insertBatch('detergents', 50, 'BULK-DET');

    // Page 1 offset pagination
    const t0 = Date.now();
    const p1 = await listPartnersPaged(eliteCtx, { department: 'perfumes', page: 1, limit: 50 }, mgr);
    const p1Ms = Date.now() - t0;
    expect(p1.partners.length).toBe(50);
    expect(p1.total).toBeGreaterThanOrEqual(1203);
    expect(p1.pagination.totalPages).toBe(Math.ceil(p1.total / 50));
    expect(p1.pagination.hasMore).toBe(true);
    expect(p1.pagination.hasPrev).toBe(false);
    expect(p1.partners.every((r) => r.department === 'perfumes')).toBe(true);
    expect(p1Ms).toBeLessThan(2000);

    // Keyset cursor pagination (O(1) seek without scanning OFFSET)
    const c1 = await listPartnersPaged(eliteCtx, { department: 'perfumes', limit: 25, afterCode: p1.pagination.nextCursor }, mgr);
    expect(c1.partners.length).toBe(25);
    expect(c1.partners[0].code > p1.partners[p1.partners.length - 1].code).toBe(true);

    // Indexed search with strict department isolation (zero leaks from detergents!)
    const hit = await listPartnersPaged(eliteCtx, { department: 'perfumes', search: 'BULK-PER-B-000555' }, mgr);
    expect(hit.total).toBe(1);
    expect(hit.partners[0].code).toBe('BULK-PER-B-000555');

    const crossLeak = await listPartnersPaged(eliteCtx, { department: 'perfumes', search: 'BULK-DET' }, mgr);
    expect(crossLeak.total).toBe(0);
    expect(crossLeak.partners.length).toBe(0);
  });

  it('keeps accounting summaryOnly KPIs identical to full mode & returns pagination metadata across ERP modules', async () => {
    const [full, summary, inv, sales, purch, cost, cp, dash1, dash2] = await Promise.all([
      getAccountingOverview(eliteCtx, { mode: 'full', department: 'perfumes', page: 1, limit: 10 }, mgr),
      getAccountingOverview(eliteCtx, { mode: 'full', department: 'perfumes', summaryOnly: true }, mgr),
      listInventory(eliteCtx, { department: 'perfumes', page: 1, limit: 5 }, mgr),
      listSalesAndInvoices(eliteCtx, { department: 'perfumes', page: 1, limit: 10 }, mgr),
      listPurchasing(eliteCtx, mgr, 'perfumes', { page: 1, limit: 10 }),
      listCostingScenariosPaged(eliteCtx, { department: 'perfumes', page: 1, limit: 10 }, mgr),
      getControlPlaneOverview(superCtx, mgr, { page: 1, limit: 2 }),
      getExecutiveDashboard(eliteCtx, mgr, { department: 'perfumes' }),
      getExecutiveDashboard(eliteCtx, mgr, { department: 'perfumes' }),
    ]);

    expect(summary.incomeStatement.totalRevenue).toBe(full.incomeStatement.totalRevenue);
    expect(summary.incomeStatement.totalExpenses).toBe(full.incomeStatement.totalExpenses);
    expect(summary.incomeStatement.netIncome).toBe(full.incomeStatement.netIncome);
    expect(summary.cashFlow.netCashBalance).toBe(full.cashFlow.netCashBalance);
    expect(summary.journals.length).toBe(0);

    expect(full.pagination.journals.limit).toBe(10);
    expect(inv.items.length).toBeLessThanOrEqual(5);
    expect(inv.pagination.items.total).toBe(8);
    expect(inv.summary.totalItems).toBe(8); // Full dept total, NOT page length!
    expect(sales.pagination.invoices.total).toBeGreaterThanOrEqual(1);
    expect(purch.pagination.orders.total).toBeGreaterThanOrEqual(1);
    expect(cost.pagination.limit).toBe(10);

    // Control plane returns page of 2 tenants while keeping exact global totalTenants = 3!
    expect(cp.tenants.length).toBe(2);
    expect(cp.kpis.totalTenants).toBe(3);
    expect(cp.pagination.tenants.total).toBe(3);
    expect(cp.pagination.tenants.hasMore).toBe(true);

    // Dashboard cache returns consistent result
    expect((dash1 as { kpis: { totalItems: number } }).kpis.totalItems).toBe(8);
    expect((dash2 as { kpis: { totalItems: number } }).kpis.totalItems).toBe(8);
  });
});
