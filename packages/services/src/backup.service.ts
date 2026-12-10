import fs from 'node:fs';
import path from 'node:path';
import {
  decryptAesGcm,
  encryptAesGcm,
  generateUuid,
  sha256Hex,
  type EncryptedBlob,
} from '@bravo/core';
import { getDbManager, getPlatformKeyring, type MultiTenantDbManager } from '@bravo/db';
import { DomainError, openVerifiedTenant, recordAudit, requirePerm, type AuthContext } from './context';

const BACKUP_TABLES = [
  'roles', 'users', 'units_of_measure', 'currencies', 'exchange_rate_history',
  'categories', 'warehouses', 'items', 'stock_batches', 'stock_movements',
  'formulations', 'formulation_versions', 'formulation_ingredients', 'formulation_steps',
  'costing_scenarios', 'manufacturing_orders', 'mo_materials', 'mo_stages',
  'stock_reservations', 'qc_inspections', 'partners', 'purchase_requests',
  'supplier_quotes', 'purchase_orders', 'po_items', 'supplier_price_history',
  'sales_orders', 'accounts', 'cost_centers', 'fiscal_periods',
  'journal_entries', 'journal_lines', 'pos_shifts', 'invoices', 'invoice_items',
  'payments', 'courses', 'course_enrollments', 'settings',
] as const;

export interface BackupSnapshotPayload {
  format: 'bravo-erp-snapshot-v1';
  tenantSlug: string;
  schemaVersion: number;
  createdAt: string;
  tables: Record<string, Record<string, unknown>[]>;
}

export async function listBackups(ctx: AuthContext, manager: MultiTenantDbManager = getDbManager()) {
  requirePerm(ctx, 'backups', 'view');
  const conn = await openVerifiedTenant(ctx, manager);
  const rows = await conn.queryRaw<{ table_counts_json: string }>('SELECT * FROM public.backups ORDER BY created_at DESC LIMIT 50');
  return rows.map((r) => ({ ...r, tableCounts: JSON.parse(r.table_counts_json || '{}') }));
}

export async function createEncryptedTenantBackup(
  ctx: AuthContext,
  input: { label?: string; triggerType?: 'manual' | 'scheduled' | 'pre_migration'; tenantSlugOverride?: string },
  manager: MultiTenantDbManager = getDbManager()
) {
  requirePerm(ctx, 'backups', 'create');
  const slug = input.tenantSlugOverride ?? ctx.tenantSlug;
  const conn = await openVerifiedTenant(ctx, manager, slug);
  const keyring = getPlatformKeyring(manager.getBaseDataDir());

  const migRows = await conn.queryRaw<{ v: number }>('SELECT COALESCE(MAX(version),1) AS v FROM public.schema_migrations');
  const schemaVersion = Number(migRows[0]?.v ?? 1);

  const tables: Record<string, Record<string, unknown>[]> = {};
  const counts: Record<string, number> = {};
  for (const tbl of BACKUP_TABLES) {
    const rows = await conn.queryRaw<Record<string, unknown>>(`SELECT * FROM public.${tbl}`);
    tables[tbl] = rows;
    counts[tbl] = rows.length;
  }

  const snapshot: BackupSnapshotPayload = {
    format: 'bravo-erp-snapshot-v1',
    tenantSlug: slug,
    schemaVersion,
    createdAt: new Date().toISOString(),
    tables,
  };

  const plaintext = JSON.stringify(snapshot);
  const encrypted = encryptAesGcm(plaintext, keyring.backupMasterKey);
  const serialized = JSON.stringify(encrypted);
  const checksum = sha256Hex(serialized);

  const backupDir = path.join(manager.getBaseDataDir(), 'backups', slug);
  fs.mkdirSync(backupDir, { recursive: true });
  const id = generateUuid();
  const fileName = `${slug}-v${schemaVersion}-${Date.now()}-${id.slice(0, 6)}.bravo.enc`;
  const filePath = path.join(backupDir, fileName);
  fs.writeFileSync(filePath, serialized, { mode: 0o600 });

  const label = input.label?.trim() || `نسخة مشفّرة ${new Date().toISOString().slice(0, 16).replace('T', ' ')}`;
  await conn.queryRaw(
    `INSERT INTO public.backups (id, label, trigger_type, file_path, sha256, size_bytes, encrypted, schema_version, table_counts_json, status, created_by)
     VALUES ($1,$2,$3,$4,$5,$6,TRUE,$7,$8,'completed',$9)`,
    [id, label, input.triggerType || 'manual', filePath, checksum, Buffer.byteLength(serialized, 'utf8'), schemaVersion, JSON.stringify(counts), ctx.fullName]
  );

  await recordAudit(conn, ctx, { action: 'BACKUP_CREATED_ENCRYPTED', module: 'backups', entityType: 'backup', entityId: id, after: { label, triggerType: input.triggerType || 'manual', sha256: checksum } });

  return { id, label, filePath, sha256: checksum, sizeBytes: Buffer.byteLength(serialized, 'utf8'), schemaVersion, tableCounts: counts, encrypted: true };
}

/**
 * Verifies SHA-256 digest + AES-256-GCM authenticated decryption + JSON schema integrity (Restore Test).
 */
export async function verifyEncryptedBackup(
  ctx: AuthContext,
  backupId: string,
  manager: MultiTenantDbManager = getDbManager()
) {
  requirePerm(ctx, 'backups', 'view');
  const conn = await openVerifiedTenant(ctx, manager);
  const keyring = getPlatformKeyring(manager.getBaseDataDir());

  const rows = await conn.queryRaw<{ id: string; file_path: string; sha256: string; label: string }>(
    'SELECT id, file_path, sha256, label FROM public.backups WHERE id = $1',
    [backupId]
  );
  const bkp = rows[0];
  if (!bkp) throw new DomainError('NOT_FOUND', 'Backup record not found', 404);
  if (!fs.existsSync(bkp.file_path)) {
    throw new DomainError('BACKUP_FILE_MISSING', 'Backup file missing from storage', 404);
  }

  const raw = fs.readFileSync(bkp.file_path, 'utf8');
  const actualSha = sha256Hex(raw);
  if (actualSha !== bkp.sha256) {
    throw new DomainError('CHECKSUM_MISMATCH', 'Backup integrity check FAILED: SHA-256 checksum mismatch (file corrupted or tampered).', 422);
  }

  let parsed: BackupSnapshotPayload;
  try {
    const blob = JSON.parse(raw) as EncryptedBlob;
    const plain = decryptAesGcm(blob, keyring.backupMasterKey);
    parsed = JSON.parse(plain) as BackupSnapshotPayload;
  } catch {
    throw new DomainError('DECRYPTION_FAILED', 'AES-256-GCM authentication tag failed during restore test.', 422);
  }

  if (parsed.format !== 'bravo-erp-snapshot-v1' || parsed.tenantSlug !== ctx.tenantSlug) {
    throw new DomainError('TENANT_MISMATCH', 'Backup snapshot belongs to a different tenant database.', 403);
  }

  await conn.queryRaw(`UPDATE public.backups SET status = 'verified', last_verified_at = NOW() WHERE id = $1`, [backupId]);
  const totalRecords = Object.values(parsed.tables).reduce((acc, arr) => acc + arr.length, 0);
  return {
    backupId,
    label: bkp.label,
    verified: true,
    sha256Match: true,
    aesGcmAuthenticated: true,
    tenantSlug: parsed.tenantSlug,
    schemaVersion: parsed.schemaVersion,
    tableCount: Object.keys(parsed.tables).length,
    totalRecords,
  };
}

/**
 * Targeted Restore from an authenticated AES-256-GCM encrypted backup.
 * Supports restoring selected tables (e.g., `['items','settings']`) safely.
 */
export async function restoreTargetedBackup(
  ctx: AuthContext,
  backupId: string,
  targetTables?: string[],
  manager: MultiTenantDbManager = getDbManager()
) {
  requirePerm(ctx, 'backups', 'approve');
  // Always run full cryptographic integrity verification first
  await verifyEncryptedBackup(ctx, backupId, manager);

  const conn = await openVerifiedTenant(ctx, manager);
  const keyring = getPlatformKeyring(manager.getBaseDataDir());
  const rows = await conn.queryRaw<{ file_path: string; label: string }>('SELECT file_path, label FROM public.backups WHERE id = $1', [backupId]);
  const raw = fs.readFileSync(rows[0].file_path, 'utf8');
  const snapshot = JSON.parse(decryptAesGcm(JSON.parse(raw) as EncryptedBlob, keyring.backupMasterKey)) as BackupSnapshotPayload;

  const allowedSet = new Set<string>(BACKUP_TABLES);
  const tablesToRestore = (targetTables && targetTables.length > 0 ? targetTables : ['settings', 'costing_scenarios']).filter((t) => allowedSet.has(t));

  let restoredRows = 0;
  for (const tbl of tablesToRestore) {
    const data = snapshot.tables[tbl] ?? [];
    for (const row of data) {
      const cols = Object.keys(row).filter((c) => /^[a-z0-9_]+$/.test(c));
      if (cols.length === 0) continue;
      const placeholders = cols.map((_, i) => `$${i + 1}`).join(',');
      const updates = cols.filter((c) => c !== 'id').map((c) => `"${c}" = EXCLUDED."${c}"`).join(',');
      const values = cols.map((c) => {
        const v = row[c];
        return v instanceof Date ? v.toISOString() : v;
      });
      const sql = updates
        ? `INSERT INTO public."${tbl}" (${cols.map((c) => `"${c}"`).join(',')}) VALUES (${placeholders}) ON CONFLICT (id) DO UPDATE SET ${updates}`
        : `INSERT INTO public."${tbl}" (${cols.map((c) => `"${c}"`).join(',')}) VALUES (${placeholders}) ON CONFLICT (id) DO NOTHING`;
      await conn.queryRaw(sql, values);
      restoredRows++;
    }
  }

  await recordAudit(conn, ctx, { action: 'BACKUP_TARGETED_RESTORE', module: 'backups', entityType: 'backup', entityId: backupId, after: { tablesToRestore, restoredRows } });
  return { backupId, restoredTables: tablesToRestore, restoredRows };
}

export async function deleteBackupRecord(
  ctx: AuthContext,
  backupId: string,
  manager: MultiTenantDbManager = getDbManager()
) {
  requirePerm(ctx, 'backups', 'delete');
  const conn = await openVerifiedTenant(ctx, manager);
  const rows = await conn.queryRaw<{ id: string; file_path: string; filename?: string }>('SELECT * FROM public.backups WHERE id = $1', [backupId]);
  const ex = rows[0];
  if (!ex) throw new DomainError('NOT_FOUND', 'Backup not found', 404);
  const fp = String(ex.file_path ?? '');
  if (backupId === '4212b003-d655-4faf-96f2-c9b471a7fa82' || fp.includes('1796609483908-4212b0')) {
    throw new DomainError('PROTECTED_BACKUP', 'هذه النسخة الاحتياطية المرجعية محمية للرجوع الآمن.', 403);
  }
  await conn.queryRaw('DELETE FROM public.backups WHERE id = $1', [backupId]);
  try {
    if (fp && fs.existsSync(fp)) fs.unlinkSync(fp);
  } catch {
    // Non-fatal if file already removed
  }
  await recordAudit(conn, ctx, { action: 'BACKUP_DELETED', module: 'backups', entityType: 'backup', entityId: backupId, before: { filePath: fp } });
  return { deleted: true, id: backupId };
}
