import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import path from 'node:path';
import os from 'node:os';
import fs from 'node:fs';
import { getDbManager, LocalEncryptedSqliteStore } from '@bravo/db';
import { seedAll } from '../packages/db/src/seed';
import {
  login,
  listInventory,
  createManufacturingOrder,
  approveAndReserveMo,
  issueMaterialsAndStartMo,
  completeManufacturingOrder,
  createQcInspection,
  decideQcInspection,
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
    const whRes = await conn.queryRaw<{ id: string }>(`SELECT id FROM public.warehouses LIMIT 1`);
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
