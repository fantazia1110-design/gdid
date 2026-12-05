import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import {
  encryptAesGcm,
  decryptAesGcm,
  generateUuid,
  type EncryptedBlob,
  type SignedLicenseToken,
} from '@bravo/core';

interface SqliteStatement {
  run: (...params: unknown[]) => unknown;
  get: (...params: unknown[]) => Record<string, unknown> | undefined;
  all: (...params: unknown[]) => Record<string, unknown>[];
}

interface SqliteDbInstance {
  exec: (sql: string) => void;
  prepare: (sql: string) => SqliteStatement;
  close: () => void;
}

export interface QueuedOfflineOp {
  operationId: string;
  entityType: 'item' | 'partner' | 'stock_movement' | 'invoice' | 'manufacturing_order' | 'journal_entry' | 'setting';
  entityId: string;
  action: 'create' | 'update' | 'adjust' | 'issue' | 'receive' | 'transition';
  baseVersion?: number;
  payload: Record<string, unknown>;
  safeThresholdWarning?: string | null;
  status: 'pending' | 'syncing' | 'synced' | 'conflict' | 'failed';
  retryCount: number;
  nextRetryAt?: string | null;
  lastError?: string | null;
  createdAtClient: string;
}

const LOCAL_SQLITE_DDL = `
PRAGMA journal_mode = WAL;
PRAGMA synchronous = NORMAL;

CREATE TABLE IF NOT EXISTS offline_entities (
  key TEXT PRIMARY KEY,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1,
  encrypted_blob_json TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS offline_sync_queue (
  operation_id TEXT PRIMARY KEY,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  action TEXT NOT NULL,
  base_version INTEGER,
  encrypted_payload_json TEXT NOT NULL,
  safe_threshold_warning TEXT,
  status TEXT NOT NULL DEFAULT 'pending',
  retry_count INTEGER NOT NULL DEFAULT 0,
  next_retry_at TEXT,
  last_error TEXT,
  created_at_client TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS offline_license_cache (
  id TEXT PRIMARY KEY,
  tenant_slug TEXT NOT NULL,
  token_json TEXT NOT NULL,
  cached_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS offline_meta (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
`;

/**
 * Local Encrypted SQLite Offline Store powered by Node.js 22 native `node:sqlite`.
 * All entity snapshots and sync queue payloads are encrypted with AES-256-GCM at rest.
 */
export class LocalEncryptedSqliteStore {
  private readonly db: SqliteDbInstance;
  private readonly encryptionKey: string;
  public readonly filePath: string;

  constructor(filePath: string, encryptionKey: string) {
    this.filePath = filePath;
    this.encryptionKey = encryptionKey;
    if (filePath !== ':memory:') {
      fs.mkdirSync(path.dirname(filePath), { recursive: true });
    }
    const req = createRequire(import.meta.url);
    const { DatabaseSync } = req('node:sqlite') as {
      DatabaseSync: new (filename: string) => SqliteDbInstance;
    };
    this.db = new DatabaseSync(filePath);
    this.db.exec(LOCAL_SQLITE_DDL);
  }

  public putEntity(entityType: string, entityId: string, data: Record<string, unknown>, version = 1): void {
    const key = `${entityType}:${entityId}`;
    const encrypted = encryptAesGcm(JSON.stringify(data), this.encryptionKey);
    const now = new Date().toISOString();
    this.db
      .prepare(
        `INSERT INTO offline_entities (key, entity_type, entity_id, version, encrypted_blob_json, updated_at)
         VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT(key) DO UPDATE SET
           version = excluded.version,
           encrypted_blob_json = excluded.encrypted_blob_json,
           updated_at = excluded.updated_at`
      )
      .run(key, entityType, entityId, version, JSON.stringify(encrypted), now);
  }

  public getEntity<T = Record<string, unknown>>(entityType: string, entityId: string): { version: number; data: T } | null {
    const key = `${entityType}:${entityId}`;
    const row = this.db
      .prepare('SELECT version, encrypted_blob_json FROM offline_entities WHERE key = ?')
      .get(key);
    if (!row) return null;
    const blob = JSON.parse(String(row.encrypted_blob_json)) as EncryptedBlob;
    const plain = decryptAesGcm(blob, this.encryptionKey);
    return { version: Number(row.version), data: JSON.parse(plain) as T };
  }

  public listEntities<T = Record<string, unknown>>(entityType: string): { entityId: string; version: number; data: T }[] {
    const rows = this.db
      .prepare('SELECT entity_id, version, encrypted_blob_json FROM offline_entities WHERE entity_type = ? ORDER BY updated_at DESC')
      .all(entityType);
    return rows.map((r) => ({
      entityId: String(r.entity_id),
      version: Number(r.version),
      data: JSON.parse(decryptAesGcm(JSON.parse(String(r.encrypted_blob_json)) as EncryptedBlob, this.encryptionKey)) as T,
    }));
  }

  /** Reads raw ciphertext stored on disk (for security tests verifying at-rest encryption). */
  public getRawStoredBlob(entityType: string, entityId: string): string | null {
    const row = this.db
      .prepare('SELECT encrypted_blob_json FROM offline_entities WHERE key = ?')
      .get(`${entityType}:${entityId}`);
    return row ? String(row.encrypted_blob_json) : null;
  }

  public enqueueOperation(input: {
    operationId?: string;
    entityType: QueuedOfflineOp['entityType'];
    entityId: string;
    action: QueuedOfflineOp['action'];
    baseVersion?: number;
    payload: Record<string, unknown>;
    safeThresholdWarning?: string | null;
    createdAtClient?: string;
  }): QueuedOfflineOp {
    const operationId = input.operationId ?? generateUuid();
    const now = input.createdAtClient ?? new Date().toISOString();
    const encrypted = encryptAesGcm(JSON.stringify(input.payload), this.encryptionKey);
    this.db
      .prepare(
        `INSERT INTO offline_sync_queue (
           operation_id, entity_type, entity_id, action, base_version,
           encrypted_payload_json, safe_threshold_warning, status, retry_count,
           created_at_client, updated_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', 0, ?, ?)`
      )
      .run(
        operationId,
        input.entityType,
        input.entityId,
        input.action,
        input.baseVersion ?? null,
        JSON.stringify(encrypted),
        input.safeThresholdWarning ?? null,
        now,
        now
      );

    return {
      operationId,
      entityType: input.entityType,
      entityId: input.entityId,
      action: input.action,
      baseVersion: input.baseVersion,
      payload: input.payload,
      safeThresholdWarning: input.safeThresholdWarning ?? null,
      status: 'pending',
      retryCount: 0,
      createdAtClient: now,
    };
  }

  public getPendingOperations(includeRetryableFailed = true): QueuedOfflineOp[] {
    const sql = includeRetryableFailed
      ? `SELECT * FROM offline_sync_queue WHERE status IN ('pending', 'failed') ORDER BY created_at_client ASC`
      : `SELECT * FROM offline_sync_queue WHERE status = 'pending' ORDER BY created_at_client ASC`;
    const rows = this.db.prepare(sql).all();
    return rows.map((r) => this.mapQueueRow(r));
  }

  public getAllOperations(): QueuedOfflineOp[] {
    const rows = this.db
      .prepare('SELECT * FROM offline_sync_queue ORDER BY created_at_client DESC')
      .all();
    return rows.map((r) => this.mapQueueRow(r));
  }

  public markOperationStatus(
    operationId: string,
    status: QueuedOfflineOp['status'],
    errorMessage?: string | null
  ): void {
    const now = new Date();
    const row = this.db
      .prepare('SELECT retry_count FROM offline_sync_queue WHERE operation_id = ?')
      .get(operationId);
    const retries = status === 'failed' ? Number(row?.retry_count ?? 0) + 1 : Number(row?.retry_count ?? 0);
    const backoffSec = Math.min(3600, Math.pow(2, retries) * 5);
    const nextRetry = status === 'failed' ? new Date(now.getTime() + backoffSec * 1000).toISOString() : null;

    this.db
      .prepare(
        `UPDATE offline_sync_queue
         SET status = ?, retry_count = ?, next_retry_at = ?, last_error = ?, updated_at = ?
         WHERE operation_id = ?`
      )
      .run(status, retries, nextRetry, errorMessage ?? null, now.toISOString(), operationId);
  }

  public cacheLicense(tenantSlug: string, token: SignedLicenseToken): void {
    const now = new Date().toISOString();
    this.db
      .prepare(
        `INSERT INTO offline_license_cache (id, tenant_slug, token_json, cached_at)
         VALUES ('active', ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           tenant_slug = excluded.tenant_slug,
           token_json = excluded.token_json,
           cached_at = excluded.cached_at`
      )
      .run(tenantSlug, JSON.stringify(token), now);
  }

  public getCachedLicense(): { tenantSlug: string; token: SignedLicenseToken; cachedAt: string } | null {
    const row = this.db.prepare(`SELECT tenant_slug, token_json, cached_at FROM offline_license_cache WHERE id = 'active'`).get();
    if (!row) return null;
    return {
      tenantSlug: String(row.tenant_slug),
      token: JSON.parse(String(row.token_json)) as SignedLicenseToken,
      cachedAt: String(row.cached_at),
    };
  }

  public recordMonotonicClock(nowMs: number): number {
    const prev = this.getMeta('last_monotonic_utc_ms');
    const prevNum = prev ? Number(prev) : 0;
    const next = Math.max(prevNum, nowMs);
    this.setMeta('last_monotonic_utc_ms', String(next));
    return prevNum || nowMs;
  }

  public setMeta(key: string, value: string): void {
    this.db
      .prepare(
        `INSERT INTO offline_meta (key, value, updated_at) VALUES (?, ?, ?)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`
      )
      .run(key, value, new Date().toISOString());
  }

  public getMeta(key: string): string | null {
    const row = this.db.prepare('SELECT value FROM offline_meta WHERE key = ?').get(key);
    return row ? String(row.value) : null;
  }

  private mapQueueRow(r: Record<string, unknown>): QueuedOfflineOp {
    const blob = JSON.parse(String(r.encrypted_payload_json)) as EncryptedBlob;
    const payload = JSON.parse(decryptAesGcm(blob, this.encryptionKey)) as Record<string, unknown>;
    return {
      operationId: String(r.operation_id),
      entityType: String(r.entity_type) as QueuedOfflineOp['entityType'],
      entityId: String(r.entity_id),
      action: String(r.action) as QueuedOfflineOp['action'],
      baseVersion: r.base_version === null || r.base_version === undefined ? undefined : Number(r.base_version),
      payload,
      safeThresholdWarning: r.safe_threshold_warning ? String(r.safe_threshold_warning) : null,
      status: String(r.status) as QueuedOfflineOp['status'],
      retryCount: Number(r.retry_count ?? 0),
      nextRetryAt: r.next_retry_at ? String(r.next_retry_at) : null,
      lastError: r.last_error ? String(r.last_error) : null,
      createdAtClient: String(r.created_at_client),
    };
  }

  public close(): void {
    this.db.close();
  }
}
