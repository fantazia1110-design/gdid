import { sqliteTable, text, integer } from 'drizzle-orm/sqlite-core';

/**
 * LOCAL ENCRYPTED OFFLINE DEVICE SCHEMA (SQLite)
 * Shared schema contract used by Node/Electron SQLite and Capacitor Mobile SQLite.
 * Sensitive entity payloads and sync queue entries are encrypted using AES-256-GCM.
 */

export const offlineEntities = sqliteTable('offline_entities', {
  key: text('key').primaryKey(), // `${entityType}:${entityId}`
  entityType: text('entity_type').notNull(),
  entityId: text('entity_id').notNull(),
  version: integer('version').notNull().default(1),
  encryptedBlobJson: text('encrypted_blob_json').notNull(), // EncryptedBlob (aes-256-gcm)
  updatedAt: text('updated_at').notNull(),
});

export const offlineSyncQueue = sqliteTable('offline_sync_queue', {
  operationId: text('operation_id').primaryKey(),
  entityType: text('entity_type').notNull(),
  entityId: text('entity_id').notNull(),
  action: text('action').notNull(),
  baseVersion: integer('base_version'),
  encryptedPayloadJson: text('encrypted_payload_json').notNull(),
  safeThresholdWarning: text('safe_threshold_warning'),
  status: text('status').notNull().default('pending'), // pending | syncing | synced | conflict | failed
  retryCount: integer('retry_count').notNull().default(0),
  nextRetryAt: text('next_retry_at'),
  lastError: text('last_error'),
  createdAtClient: text('created_at_client').notNull(),
  updatedAt: text('updated_at').notNull(),
});

export const offlineLicenseCache = sqliteTable('offline_license_cache', {
  id: text('id').primaryKey(), // 'active'
  tenantSlug: text('tenant_slug').notNull(),
  tokenJson: text('token_json').notNull(), // SignedLicenseToken (payload + Ed25519 signature)
  cachedAt: text('cached_at').notNull(),
});

export const offlineMeta = sqliteTable('offline_meta', {
  key: text('key').primaryKey(), // e.g. 'last_monotonic_utc_ms', 'last_pull_cursor', 'device_id'
  value: text('value').notNull(),
  updatedAt: text('updated_at').notNull(),
});
