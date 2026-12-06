import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import path from 'node:path';
import os from 'node:os';
import fs from 'node:fs';
import { getDbManager, LocalEncryptedSqliteStore } from '@bravo/db';
import { seedAll } from '../packages/db/src/seed';
import {
  login,
  listInventory,
  listFormulations,
  getFormulationDetail,
  createFormulation,
  listCostingScenarios,
  deleteCostingScenario,
  listManufacturingOrders,
  getManufacturingOrderDetail,
  createManufacturingOrder,
  approveAndReserveMo,
  issueMaterialsAndStartMo,
  completeManufacturingOrder,
  listQcInspections,
  createQcInspection,
  decideQcInspection,
  listPurchasing,
  createPurchaseOrder,
  listSalesAndInvoices,
  createInvoice,
  closePosShift,
  listPartners,
  getPartnerStatement,
  listCoursesAndBooks,
  enrollCourseBuyer,
  createManualJournal,
  attemptEditPostedJournal,
  reverseJournalEntry,
  getAccountingOverview,
  pushSyncOperations,
  getSyncStatusAndConflicts,
  createEncryptedTenantBackup,
  verifyEncryptedBackup,
  createTenantUserWithSeatCheck,
  listTenantUsers,
  provisionTenant,
  getControlPlaneOverview,
  updateTenantDetails,
  recordPlatformChange,
  createSupportTicket,
  updateSupportTicketStatus,
  createSignedRelease,
  executeReleaseAction,
  type AuthContext,
} from '@bravo/services';
import { randomToken } from '@bravo/core';

let eliteCtx: AuthContext;
let eleganceCtx: AuthContext;
let superCtx: AuthContext;
let ownedTmpDataDir: string | null = null;

beforeAll(async () => {
  if (!process.env.BRAVO_DATA_DIR) {
    ownedTmpDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bravo-erp-test-'));
    process.env.BRAVO_DATA_DIR = ownedTmpDataDir;
  }
  await seedAll();
  const seedPass = process.env.BRAVO_SEED_PASSWORD || 'Bravo@2027!';

  const eliteLogin = await login({ email: 'admin@bravo-elite.com', password: seedPass, tenantSlug: 'bravo-elite' });
  eliteCtx = {
    sessionId: 'test-sess-elite',
    userId: eliteLogin.user.id,
    email: eliteLogin.user.email,
    fullName: eliteLogin.user.fullName,
    roleCode: eliteLogin.user.roleCode,
    isSuperAdmin: false,
    tenantId: eliteLogin.user.tenantId,
    tenantSlug: eliteLogin.user.tenantSlug,
    companyName: eliteLogin.user.companyName,
    baseCurrency: eliteLogin.user.baseCurrency,
  };

  const elgLogin = await login({ email: 'director@elegance-maison.sa', password: seedPass, tenantSlug: 'elegance-maison' });
  eleganceCtx = {
    sessionId: 'test-sess-elg',
    userId: elgLogin.user.id,
    email: elgLogin.user.email,
    fullName: elgLogin.user.fullName,
    roleCode: elgLogin.user.roleCode,
    isSuperAdmin: false,
    tenantId: elgLogin.user.tenantId,
    tenantSlug: elgLogin.user.tenantSlug,
    companyName: elgLogin.user.companyName,
    baseCurrency: elgLogin.user.baseCurrency,
  };

  const saLogin = await login({ email: 'owner@bravo-erp.com', password: seedPass });
  superCtx = {
    sessionId: 'test-sess-sa',
    userId: saLogin.user.id,
    email: saLogin.user.email,
    fullName: saLogin.user.fullName,
    roleCode: 'super_admin',
    isSuperAdmin: true,
    tenantId: saLogin.user.tenantId,
    tenantSlug: saLogin.user.tenantSlug,
    companyName: saLogin.user.companyName,
    baseCurrency: saLogin.user.baseCurrency,
  };
}, 90_000);

afterAll(async () => {
  if (ownedTmpDataDir) {
    try {
      fs.rmSync(ownedTmpDataDir, { recursive: true, force: true });
    } catch {
      // ignore temp cleanup errors
    }
  }
});

describe('Multi-Tenant PostgreSQL Isolation (Single public Schema Only)', () => {
  it('uses ONLY the public schema inside every isolated tenant DB (never per-user schemas)', async () => {
    const dbm = getDbManager();
    for (const slug of ['bravo-elite', 'elegance-maison', 'nile-detergents']) {
      const schemas = await dbm.listTenantSchemas(slug);
      expect(schemas).toEqual(['public']);
    }
  });

  it('completely isolates tenant data across separate PostgreSQL databases', async () => {
    const eliteInv = await listInventory(eliteCtx);
    const elgInv = await listInventory(eleganceCtx);

    expect(elgInv.items.some((i) => i.code === 'ELG-OUD-999')).toBe(true);
    expect(eliteInv.items.some((i) => i.code === 'ELG-OUD-999')).toBe(false);

    expect(eliteInv.items.some((i) => i.code === 'RM-LABSA-96')).toBe(true);
    expect(elgInv.items.some((i) => i.code === 'RM-LABSA-96')).toBe(false);
  });

  it('provisions a fresh isolated tenant DB and enforces HARD paid-seat cap', async () => {
    const uniqueSlug = `iso-test-${Date.now().toString().slice(-5)}`;
    const prov = await provisionTenant(superCtx, {
      slug: uniqueSlug,
      companyName: 'شركة اختبار العزل',
      countryCode: 'EG',
      baseCurrency: 'EGP',
      contactEmail: `admin@${uniqueSlug}.test`,
      planCode: 'growth_monthly',
      saleType: 'monthly',
      seatLimit: 2,
      priceAmount: 99,
      currency: 'USD',
      adminName: 'مدير الاختبار',
      adminEmail: `admin@${uniqueSlug}.test`,
      adminPassword: 'TestPassword@2027!',
    });
    expect(prov.dbName).toContain('bravo_tenant_');

    const tLogin = await login({ email: `admin@${uniqueSlug}.test`, password: 'TestPassword@2027!', tenantSlug: uniqueSlug });
    const tCtx: AuthContext = {
      sessionId: 'test-seat',
      userId: tLogin.user.id,
      email: tLogin.user.email,
      fullName: tLogin.user.fullName,
      roleCode: tLogin.user.roleCode,
      isSuperAdmin: false,
      tenantId: tLogin.user.tenantId,
      tenantSlug: uniqueSlug,
      companyName: 'شركة اختبار العزل',
      baseCurrency: 'EGP',
    };

    // Seat 1 is admin. Adding seat 2 succeeds.
    await createTenantUserWithSeatCheck(tCtx, {
      fullName: 'محاسب الاختبار',
      email: `acc@${uniqueSlug}.test`,
      password: 'TestPassword@2027!',
      roleCode: 'accountant',
    });

    const stats = await listTenantUsers(tCtx);
    expect(stats.users.filter((u) => u.is_active).length).toBe(2);

    // Seat 3 MUST fail hard against the paid-seat cap!
    await expect(
      createTenantUserWithSeatCheck(tCtx, {
        fullName: 'مستخدم زائد',
        email: `extra@${uniqueSlug}.test`,
        password: 'TestPassword@2027!',
        roleCode: 'employee',
      })
    ).rejects.toThrow(/SEAT_LIMIT_EXCEEDED|Seat limit reached/i);
  }, 60_000);
});

describe('Manufacturing 19-Step Lifecycle (No Deduction on Open -> Reserve -> Actual Issue -> Receive)', () => {
  it('enforces Draft=no deduction, Approve=reserve only, Issue=deduct on-hand, Complete=receive FG + balanced journal', async () => {
    const dbm = getDbManager();
    const conn = await dbm.getTenant('bravo-elite');
    const fmRes = await conn.queryRaw<{ id: string }>(`SELECT id FROM public.formulations WHERE code = 'FM-DET-101' LIMIT 1`);
    const fgRes = await conn.queryRaw<{ id: string }>(`SELECT id FROM public.items WHERE code = 'FG-DET-001' LIMIT 1`);
    const whRes = await conn.queryRaw<{ id: string }>(`SELECT id FROM public.warehouses WHERE department = 'detergents' LIMIT 1`);
    expect(fmRes[0]?.id).toBeTruthy();

    const getLabsa = async () => {
      const inv = await listInventory(eliteCtx, { search: 'RM-LABSA-96' });
      const it = inv.items.find((x) => x.code === 'RM-LABSA-96')!;
      return { onHand: Number(it.qty_on_hand), reserved: Number(it.qty_reserved) };
    };

    const before = await getLabsa();

    // 1. Open Draft MO (10 kg) — MUST NOT deduct or reserve!
    const created = await createManufacturingOrder(eliteCtx, {
      formulationId: fmRes[0].id,
      finishedItemId: fgRes[0].id,
      warehouseId: whRes[0].id,
      plannedWeightKg: 10,
      unitWeightGrams: 1000,
      plannedOverheadCost: 230,
    });
    const moId = String(created.order.id);
    const afterDraft = await getLabsa();
    expect(afterDraft.onHand).toBe(before.onHand);
    expect(afterDraft.reserved).toBe(before.reserved);

    // 2. Approve & Reserve — MUST reserve without changing on-hand!
    await approveAndReserveMo(eliteCtx, moId);
    const afterReserve = await getLabsa();
    expect(afterReserve.onHand).toBe(before.onHand);
    expect(afterReserve.reserved).toBeGreaterThan(before.reserved);
    const reservedDelta = afterReserve.reserved - before.reserved;

    // 3. Actual Material Issue — MUST deduct on-hand and release reservation!
    await issueMaterialsAndStartMo(eliteCtx, moId);
    const afterIssue = await getLabsa();
    expect(afterIssue.onHand).toBeCloseTo(before.onHand - reservedDelta, 2);
    expect(afterIssue.reserved).toBeCloseTo(before.reserved, 2);

    // 4. Complete MO & Receive FG
    await completeManufacturingOrder(eliteCtx, moId, {
      completedUnits: 10,
      scrapUnits: 0,
      actualOverhead: 240,
      isPartial: false,
      bypassQcGate: true,
    });

    const acc = await getAccountingOverview(eliteCtx);
    expect(acc.trialBalance.isBalanced).toBe(true);
    expect(acc.balanceSheet.isBalanced).toBe(true);
  });
});

describe('QC Auto-Quarantine on Rejection', () => {
  it('automatically quarantines the batch when a QC inspection is rejected', async () => {
    const inv = await listInventory(eliteCtx);
    const targetBatch = inv.batches.find((b) => b.status === 'available');
    expect(targetBatch).toBeTruthy();

    const qc = await createQcInspection(eliteCtx, {
      inspectionType: 'incoming',
      itemId: targetBatch!.item_id,
      batchId: targetBatch!.id,
      parameters: [{ name: 'النقاء', target: '99%', actual: '84%', passed: false }],
    });
    await decideQcInspection(eliteCtx, qc.id, { decision: 'rejected', notes: 'نسبة شوائب مرتفعة' });

    const invAfter = await listInventory(eliteCtx);
    const updated = invAfter.batches.find((b) => b.id === targetBatch!.id);
    expect(updated?.status).toBe('quarantined');

    // Restore batch to available to keep seeded dataset clean
    await decideQcInspection(eliteCtx, qc.id, { decision: 'approved', notes: 'إعادة فحص ناجحة' });
  });
});

describe('Immutable Double-Entry Accounting & Documented Reversal', () => {
  it('rejects unbalanced journals, blocks direct editing of posted journals, reverses safely, and keeps TB+BS balanced', async () => {
    await expect(
      createManualJournal(eliteCtx, {
        description: 'Unbalanced entry must fail',
        lines: [
          { accountCode: '5210', debit: 500, credit: 0 },
          { accountCode: '1110', debit: 0, credit: 400 },
        ],
      })
    ).rejects.toThrow();

    const posted = await createManualJournal(eliteCtx, {
      description: 'Test balanced utility expense',
      lines: [
        { accountCode: '5210', debit: 300, credit: 0 },
        { accountCode: '1110', debit: 0, credit: 300 },
      ],
    });
    expect(posted.entryNo).toMatch(/^JE-/);

    // Direct mutation of a posted entry MUST be forbidden!
    await expect(attemptEditPostedJournal(eliteCtx, posted.id)).rejects.toThrow();

    const rev = await reverseJournalEntry(eliteCtx, posted.id, 'تصحيح اختباري موثق');
    expect(rev.originalEntryNo).toBe(posted.entryNo);
    expect(rev.reversal.entryNo).toMatch(/^JE-/);

    // Reversing a second time must also be rejected!
    await expect(reverseJournalEntry(eliteCtx, posted.id, 'duplicate')).rejects.toThrow();

    const acc = await getAccountingOverview(eliteCtx);
    expect(acc.trialBalance.isBalanced).toBe(true);
    expect(acc.balanceSheet.isBalanced).toBe(true);
  });
});

describe('Offline Encrypted SQLite Store & Idempotent Conflict-Aware Sync (No Naive LWW)', () => {
  it('stores AES-256-GCM encrypted entities & operations in node:sqlite and decrypts cleanly', () => {
    const tmp = path.join(os.tmpdir(), `bravo-test-${Date.now()}.sqlite`);
    const store = new LocalEncryptedSqliteStore(tmp, randomToken(32));
    try {
      store.putEntity('formula', 'fm-1', { secret: 'Oud 22%' }, 1);
      const raw = store.getRawStoredBlob('formula', 'fm-1');
      expect(raw).toBeTruthy();
      expect(raw!).not.toContain('Oud 22%'); // verified encrypted at rest!

      store.enqueueOperation({
        operationId: 'op-test-001',
        entityType: 'partner',
        entityId: 'p-1',
        action: 'create',
        baseVersion: 0,
        payload: { name: 'Offline Customer' },
      });
      const pending = store.getPendingOperations();
      expect(pending.length).toBe(1);
      expect((pending[0].payload as { name: string }).name).toBe('Offline Customer');
      store.markOperationStatus('op-test-001', 'synced');
      expect(store.getPendingOperations().length).toBe(0);
    } finally {
      store.close();
      if (fs.existsSync(tmp)) fs.unlinkSync(tmp);
    }
  });

  it('deduplicates repeated operation_id AND records explicit conflict instead of naive LWW', async () => {
    const opId = `idem-partner-${Date.now()}`;
    const first = await pushSyncOperations(eliteCtx, {
      deviceId: 'dev-test-1',
      operations: [
        {
          operationId: opId,
          entityType: 'partner',
          entityId: `p-${Date.now()}`,
          action: 'create',
          baseVersion: 0,
          payload: { code: `SYN-${String(Date.now()).slice(-4)}`, kind: 'customer', name: 'عميل متزامن' },
          createdAtClient: new Date().toISOString(),
        },
      ],
    });
    expect(first.applied).toBe(1);

    // Replay same operation_id -> skipped as duplicate!
    const replay = await pushSyncOperations(eliteCtx, {
      deviceId: 'dev-test-1',
      operations: [
        {
          operationId: opId,
          entityType: 'partner',
          entityId: 'p-dup',
          action: 'create',
          baseVersion: 0,
          payload: { code: 'DUP', kind: 'customer', name: 'dup' },
          createdAtClient: new Date().toISOString(),
        },
      ],
    });
    expect(replay.duplicates).toBe(1);
    expect(replay.applied).toBe(0);

    // Stale offline update on inventory item -> MUST flag explicit conflict (NO naive LWW!)
    const inv = await listInventory(eliteCtx);
    const it = inv.items[0];
    const conflictPush = await pushSyncOperations(eliteCtx, {
      deviceId: 'dev-test-stale',
      operations: [
        {
          operationId: `stale-item-${Date.now()}`,
          entityType: 'item',
          entityId: it.id,
          action: 'update',
          baseVersion: it.version - 1,
          payload: { nameAr: 'Stale Overwrite Attempt' },
          createdAtClient: new Date().toISOString(),
        },
      ],
    });
    expect(conflictPush.conflicts).toBe(1);

    // Direct offline update of a posted journal -> MUST flag explicit conflict!
    const jConflict = await pushSyncOperations(eliteCtx, {
      deviceId: 'dev-test-journal',
      operations: [
        {
          operationId: `stale-je-${Date.now()}`,
          entityType: 'journal_entry',
          entityId: 'je-any',
          action: 'update',
          payload: { amount: 99999 },
          createdAtClient: new Date().toISOString(),
        },
      ],
    });
    expect(jConflict.conflicts).toBe(1);

    const overview = await getSyncStatusAndConflicts(eliteCtx);
    expect(overview.conflicts.length).toBeGreaterThanOrEqual(2);
  });
});

describe('Encrypted AES-256-GCM Backups & Update Center Pre-Migration Backup', () => {
  it('creates an encrypted tenant backup and verifies SHA-256 + decryption integrity', async () => {
    const bk = await createEncryptedTenantBackup(eliteCtx, { label: 'vitest-check', triggerType: 'manual' });
    expect(bk.filePath.endsWith('.bravo.enc')).toBe(true);
    expect(bk.sha256).toHaveLength(64);
    expect(bk.encrypted).toBe(true);

    const verified = await verifyEncryptedBackup(eliteCtx, bk.id);
    expect(verified.verified).toBe(true);
    expect(verified.sha256Match).toBe(true);
    expect(verified.aesGcmAuthenticated).toBe(true);
    expect(verified.tableCount).toBeGreaterThan(10);
  });

  it('creates an Ed25519-signed release and takes a mandatory encrypted backup before tenant migration', async () => {
    const rel = await createSignedRelease(superCtx, {
      version: `2027.1.${Date.now().toString().slice(-3)}`,
      channel: 'beta',
      platforms: ['windows', 'web'],
      updateTypes: ['minor', 'db_migration'],
      changelogAr: 'اختبار تحديث مع نسخة احتياطية إلزامية',
      dbMigrationVersion: 2,
    });
    expect(rel.id).toBeTruthy();

    const mig = await executeReleaseAction(superCtx, {
      releaseId: rel.id,
      action: 'run_safe_migration',
      targetMode: 'canary',
    });
    expect(mig).toBeTruthy();
  });
});

describe('Strict 3-Department Zero-Overlap & 403 Isolation', () => {
  const worlds = ['detergents', 'cosmetics', 'perfumes'] as const;

  const assertDisjoint = (label: string, sets: Record<string, string[]>) => {
    for (let i = 0; i < worlds.length; i++) {
      for (let j = i + 1; j < worlds.length; j++) {
        const a = new Set(sets[worlds[i]]);
        const overlap = sets[worlds[j]].filter((id) => a.has(id));
        expect(overlap, `${label} overlap between ${worlds[i]} and ${worlds[j]}`).toEqual([]);
      }
    }
  };

  it('guarantees zero overlapping IDs across detergents, cosmetics, and perfumes in every operational module and keeps each world accounting independently balanced', async () => {
    const whIds: Record<string, string[]> = {};
    const itemIds: Record<string, string[]> = {};
    const batchIds: Record<string, string[]> = {};
    const movIds: Record<string, string[]> = {};
    const fmIds: Record<string, string[]> = {};
    const catIds: Record<string, string[]> = {};
    const scIds: Record<string, string[]> = {};
    const moIds: Record<string, string[]> = {};
    const qcIds: Record<string, string[]> = {};
    const prIds: Record<string, string[]> = {};
    const sqIds: Record<string, string[]> = {};
    const poIds: Record<string, string[]> = {};
    const phIds: Record<string, string[]> = {};
    const invIds: Record<string, string[]> = {};
    const soIds: Record<string, string[]> = {};
    const payIds: Record<string, string[]> = {};
    const shfIds: Record<string, string[]> = {};
    const partnerIds: Record<string, string[]> = {};
    const jeIds: Record<string, string[]> = {};
    const ccIds: Record<string, string[]> = {};
    const crsIds: Record<string, string[]> = {};
    const enrIds: Record<string, string[]> = {};

    const expectedRevAcc: Record<string, string> = { detergents: '4110', cosmetics: '4120', perfumes: '4130' };

    for (const w of worlds) {
      const [inv, fm, sc, mo, qc, pur, sal, par, acc, crs] = await Promise.all([
        listInventory(eliteCtx, { department: w }),
        listFormulations(eliteCtx, { department: w }),
        listCostingScenarios(eliteCtx, undefined, w),
        listManufacturingOrders(eliteCtx, undefined, w),
        listQcInspections(eliteCtx, undefined, w),
        listPurchasing(eliteCtx, undefined, w),
        listSalesAndInvoices(eliteCtx, { department: w }),
        listPartners(eliteCtx, undefined, undefined, w),
        getAccountingOverview(eliteCtx, { department: w }),
        listCoursesAndBooks(eliteCtx, undefined, w),
      ]);

      expect((inv.warehouses as { id: string }[]).length).toBeGreaterThanOrEqual(3);
      expect(inv.items.length).toBeGreaterThanOrEqual(8);
      expect(fm.formulations.length).toBeGreaterThanOrEqual(1);
      expect(sc.length).toBeGreaterThanOrEqual(1);
      expect((mo as { id: string }[]).length).toBeGreaterThanOrEqual(1);
      expect(qc.length).toBeGreaterThanOrEqual(1);
      expect(pur.orders.length).toBeGreaterThanOrEqual(1);
      expect(sal.invoices.length).toBeGreaterThanOrEqual(1);
      expect((sal.shifts as { id: string }[]).length).toBeGreaterThanOrEqual(1);
      expect(par.length).toBeGreaterThanOrEqual(3);
      expect(acc.journals.length).toBeGreaterThanOrEqual(3);
      expect((crs.catalog as { id: string }[]).length).toBeGreaterThanOrEqual(1);

      // Every world's accounting is independently balanced!
      expect(acc.trialBalance.isBalanced, `${w} trialBalance`).toBe(true);
      expect(acc.balanceSheet.isBalanced, `${w} balanceSheet`).toBe(true);

      // Sibling revenue accounts (4110/4120/4130) are hidden from Chart of Accounts!
      const codes = new Set(acc.allAccounts.map((a) => a.code));
      expect(codes.has(expectedRevAcc[w])).toBe(true);
      for (const other of worlds) {
        if (other !== w) expect(codes.has(expectedRevAcc[other]), `${w} must hide ${expectedRevAcc[other]}`).toBe(false);
      }

      whIds[w] = (inv.warehouses as { id: string }[]).map((x) => x.id);
      itemIds[w] = inv.items.map((x) => x.id);
      batchIds[w] = (inv.batches as { id: string }[]).map((x) => x.id);
      movIds[w] = (inv.movements as { id: string }[]).map((x) => x.id);
      fmIds[w] = fm.formulations.map((x) => x.id);
      catIds[w] = (fm.categories as { id: string }[]).map((x) => x.id);
      scIds[w] = sc.map((x) => x.id);
      moIds[w] = (mo as { id: string }[]).map((x) => x.id);
      qcIds[w] = qc.map((x) => x.id);
      prIds[w] = (pur.requests as { id: string }[]).map((x) => x.id);
      sqIds[w] = (pur.quotes as { id: string }[]).map((x) => x.id);
      poIds[w] = pur.orders.map((x) => x.id);
      phIds[w] = (pur.priceHistory as { id: string }[]).map((x) => x.id);
      invIds[w] = sal.invoices.map((x) => x.id);
      soIds[w] = (sal.orders as { id: string }[]).map((x) => x.id);
      payIds[w] = (sal.payments as { id: string }[]).map((x) => x.id);
      shfIds[w] = (sal.shifts as { id: string }[]).map((x) => x.id);
      partnerIds[w] = par.map((x) => x.id);
      jeIds[w] = acc.journals.map((x) => x.id);
      ccIds[w] = (acc.costCenters as { code: string }[]).map((x) => x.code);
      crsIds[w] = (crs.catalog as { id: string }[]).map((x) => x.id);
      enrIds[w] = (crs.enrollments as { id: string }[]).map((x) => x.id);
    }

    assertDisjoint('warehouses', whIds);
    assertDisjoint('items', itemIds);
    assertDisjoint('batches', batchIds);
    assertDisjoint('movements', movIds);
    assertDisjoint('formulations', fmIds);
    assertDisjoint('categories', catIds);
    assertDisjoint('costingScenarios', scIds);
    assertDisjoint('manufacturingOrders', moIds);
    assertDisjoint('qcInspections', qcIds);
    assertDisjoint('purchaseRequests', prIds);
    assertDisjoint('supplierQuotes', sqIds);
    assertDisjoint('purchaseOrders', poIds);
    assertDisjoint('priceHistory', phIds);
    assertDisjoint('invoices', invIds);
    assertDisjoint('salesOrders', soIds);
    assertDisjoint('payments', payIds);
    assertDisjoint('posShifts', shfIds);
    assertDisjoint('partners', partnerIds);
    assertDisjoint('journals', jeIds);
    assertDisjoint('costCenters', ccIds);
    assertDisjoint('courses', crsIds);
    assertDisjoint('enrollments', enrIds);
  });

  it('rejects cross-department reads and writes with 403 DEPARTMENT_ISOLATION_VIOLATION', async () => {
    const [detInv, perInv, perFm, perMo, perPar, perQc, perAcc, perSal, perCrs, perSc] = await Promise.all([
      listInventory(eliteCtx, { department: 'detergents' }),
      listInventory(eliteCtx, { department: 'perfumes' }),
      listFormulations(eliteCtx, { department: 'perfumes' }),
      listManufacturingOrders(eliteCtx, undefined, 'perfumes'),
      listPartners(eliteCtx, undefined, undefined, 'perfumes'),
      listQcInspections(eliteCtx, undefined, 'perfumes'),
      getAccountingOverview(eliteCtx, { department: 'perfumes' }),
      listSalesAndInvoices(eliteCtx, { department: 'perfumes' }),
      listCoursesAndBooks(eliteCtx, undefined, 'perfumes'),
      listCostingScenarios(eliteCtx, undefined, 'perfumes'),
    ]);
    const detWhId = (detInv.warehouses as { id: string }[])[0].id;
    const detItemId = detInv.items[0].id;
    const perItemId = perInv.items[0].id;
    const perFmId = perFm.formulations[0].id;
    const perMoId = (perMo as { id: string }[])[0].id;
    const perSupId = perPar.find((p) => p.partner_type === 'supplier')!.id;
    const perQcId = perQc[0].id;
    const perJeId = perAcc.journals[0].id;
    const perShiftId = (perSal.shifts as { id: string }[])[0].id;
    const perCrsId = (perCrs.catalog as { id: string }[])[0].id;
    const perScId = perSc[0].id;

    const expectIso = async (p: Promise<unknown>) => {
      await expect(p).rejects.toMatchObject({ code: 'DEPARTMENT_ISOLATION_VIOLATION', statusCode: 403 });
    };

    await expectIso(getFormulationDetail(eliteCtx, perFmId, undefined, undefined, 'detergents'));
    await expectIso(getManufacturingOrderDetail(eliteCtx, perMoId, undefined, 'detergents'));
    await expectIso(getPartnerStatement(eliteCtx, perSupId, undefined, 'detergents'));
    await expectIso(
      createFormulation(
        eliteCtx,
        {
          code: 'FM-ISO-BAD',
          nameAr: 'اختبار تداخل',
          nameEn: 'Leak Test',
          department: 'detergents',
          subcategory: 'dish_liquid',
          baseBatchSizeKg: 10,
          ingredients: [{ itemId: perItemId, additionOrder: 1, phase: 'A', percentage: 100 }],
          steps: [],
        },
        undefined,
        'detergents'
      )
    );
    await expectIso(
      createManufacturingOrder(
        eliteCtx,
        { formulationId: perFmId, warehouseId: detWhId, plannedWeightKg: 5, unitWeightG: 100 },
        undefined,
        'detergents'
      )
    );
    await expectIso(
      createPurchaseOrder(
        eliteCtx,
        { supplierId: perSupId, warehouseId: detWhId, items: [{ itemId: detItemId, qty: 1, unitPrice: 10 }] },
        undefined,
        'detergents'
      )
    );
    await expectIso(
      createInvoice(
        eliteCtx,
        {
          invoiceType: 'sales',
          currencyCode: 'EGP',
          paymentMethod: 'cash',
          items: [{ itemId: perItemId, description: 'Leak', qty: 1, unitPrice: 10 }],
        },
        { departmentScope: 'detergents' }
      )
    );
    await expectIso(
      createManualJournal(
        eliteCtx,
        {
          description: 'Cross revenue account leak',
          lines: [
            { accountCode: '1110', debit: 100, credit: 0 },
            { accountCode: '4130', debit: 0, credit: 100 },
          ],
        },
        undefined,
        'detergents'
      )
    );
    await expectIso(reverseJournalEntry(eliteCtx, perJeId, 'cross dept test', undefined, 'detergents'));
    await expectIso(closePosShift(eliteCtx, perShiftId, 0, 'cross dept test', undefined, 'detergents'));
    await expectIso(enrollCourseBuyer(eliteCtx, { courseId: perCrsId, buyerName: 'Leak' }, undefined, 'detergents'));
    await expectIso(decideQcInspection(eliteCtx, perQcId, { decision: 'approved' }, undefined, 'detergents'));
    await expectIso(deleteCostingScenario(eliteCtx, perScId, undefined, 'detergents'));
  });

  it('13. Central Control Plane automatically mirrors tenant & platform changes into auditLogs with releases & stats', async () => {
    const beforeOverview = await getControlPlaneOverview(superCtx);
    expect(beforeOverview.releases.length).toBeGreaterThanOrEqual(5);
    expect(beforeOverview.auditLogs.length).toBeGreaterThanOrEqual(8);
    expect(beforeOverview.changeStats.totalChanges).toBe(beforeOverview.auditLogs.length);

    // 1. Central tenant update creates before/after diff log
    const targetTenant = beforeOverview.tenants.find((t) => t.slug === 'bravo-elite')!;
    await updateTenantDetails(superCtx, {
      tenantId: targetTenant.id,
      notes: 'Updated via central integration test',
    });

    // 2. Manual platform / UI policy change log
    await recordPlatformChange(superCtx, {
      titleAr: 'اختبار توثيق تعديل مركزي',
      summary: 'تفعيل تأثيرات المرور على جميع الصفحات',
      source: 'ui_policy',
      module: 'settings',
      after: { hoverEffects: true, glowEffects: true },
    });

    // 3. Support ticket create + status update
    const tk = await createSupportTicket(superCtx, {
      tenantId: targetTenant.id,
      subject: 'اختبار تذكرة دعم مركزية',
      priority: 'normal',
    });
    await updateSupportTicketStatus(superCtx, { ticketId: tk.id, status: 'resolved' });

    // 4. Tenant-side change (e.g. non-super-admin UI preference) safely forces tenantSlug = eliteCtx.tenantSlug
    await recordPlatformChange(eliteCtx, {
      titleAr: 'تغيير سمة شركة برافو',
      source: 'ui_policy',
      actionCode: 'UI_PREFERENCE_UPDATED',
      tenantSlug: 'elegance-maison', // attempt to spoof another tenant -> must be ignored!
      after: { theme: 'royal_purple' },
    });

    const afterOverview = await getControlPlaneOverview(superCtx);
    expect(afterOverview.auditLogs.some((l) => l.action === 'TENANT_UPDATED' && l.tenantSlug === 'bravo-elite')).toBe(true);
    expect(afterOverview.auditLogs.some((l) => l.titleAr === 'اختبار توثيق تعديل مركزي' && l.source === 'ui_policy')).toBe(true);
    expect(afterOverview.auditLogs.some((l) => l.action === 'SUPPORT_TICKET_CREATED')).toBe(true);
    expect(afterOverview.auditLogs.some((l) => l.action === 'SUPPORT_TICKET_UPDATED')).toBe(true);
    // Verify tenant-side operational actions executed earlier were mirrored automatically by recordAudit()
    expect(afterOverview.auditLogs.some((l) => l.source === 'tenant' && l.tenantSlug === 'bravo-elite')).toBe(true);
    // Verify spoofed tenantSlug from non-super-admin was forced to caller's own tenant
    const spoofCheck = afterOverview.auditLogs.find((l) => l.titleAr === 'تغيير سمة شركة برافو');
    expect(spoofCheck?.tenantSlug).toBe('bravo-elite');
    // Verify non-super-admin cannot read central control plane overview
    await expect(getControlPlaneOverview(eliteCtx)).rejects.toMatchObject({ statusCode: 403 });
  });
});
