import {
  pgTable,
  text,
  integer,
  boolean,
  numeric,
  timestamp,
  index,
} from 'drizzle-orm/pg-core';

/**
 * CENTRAL CONTROL DATABASE SCHEMA (schema: `public` only)
 * Manages platform tenants, plans, subscriptions, Ed25519 signed licenses,
 * paid user seats, devices, billing, support tickets, releases & rollouts, sync status.
 */

export const centralAdmins = pgTable('central_admins', {
  id: text('id').primaryKey(),
  email: text('email').notNull().unique(),
  passwordHash: text('password_hash').notNull(),
  fullName: text('full_name').notNull(),
  role: text('role').notNull().default('super_admin'),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const centralSessions = pgTable('central_sessions', {
  id: text('id').primaryKey(),
  adminId: text('admin_id').notNull().references(() => centralAdmins.id, { onDelete: 'cascade' }),
  tokenHash: text('token_hash').notNull().unique(),
  activeTenantSlug: text('active_tenant_slug'),
  deviceName: text('device_name').notNull().default('Web Browser'),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  revokedAt: timestamp('revoked_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const plans = pgTable('plans', {
  id: text('id').primaryKey(),
  code: text('code').notNull().unique(),
  nameAr: text('name_ar').notNull(),
  nameEn: text('name_en').notNull(),
  billingCycle: text('billing_cycle').notNull(), // monthly | annual | lifetime
  basePrice: numeric('base_price', { precision: 18, scale: 4 }).notNull(),
  seatPrice: numeric('seat_price', { precision: 18, scale: 4 }).notNull(),
  currency: text('currency').notNull().default('USD'),
  includedSeats: integer('included_seats').notNull().default(3),
  maxSeats: integer('max_seats').notNull().default(500),
  includesCloudSync: boolean('includes_cloud_sync').notNull().default(true),
  includesUpdatesMonths: integer('includes_updates_months').notNull().default(12),
  featuresJson: text('features_json').notNull().default('[]'),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const tenants = pgTable('tenants', {
  id: text('id').primaryKey(),
  slug: text('slug').notNull().unique(),
  companyName: text('company_name').notNull(),
  countryCode: text('country_code').notNull().default('EG'),
  baseCurrency: text('base_currency').notNull().default('EGP'),
  dbName: text('db_name').notNull().unique(),
  dbVersion: integer('db_version').notNull().default(1),
  status: text('status').notNull().default('active'), // active | suspended | pending | archived
  isBetaCanary: boolean('is_beta_canary').notNull().default(false),
  contactEmail: text('contact_email').notNull(),
  phone: text('phone').notNull().default(''),
  taxId: text('tax_id').notNull().default(''),
  notes: text('notes').notNull().default(''),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const subscriptions = pgTable('subscriptions', {
  id: text('id').primaryKey(),
  tenantId: text('tenant_id').notNull().references(() => tenants.id, { onDelete: 'cascade' }),
  planId: text('plan_id').notNull().references(() => plans.id),
  saleType: text('sale_type').notNull(), // monthly | annual | lifetime
  status: text('status').notNull().default('active'), // active | suspended | expired | cancelled
  seatLimit: integer('seat_limit').notNull().default(5),
  priceAmount: numeric('price_amount', { precision: 18, scale: 4 }).notNull(),
  currency: text('currency').notNull().default('USD'),
  startsAt: timestamp('starts_at', { withTimezone: true }).notNull(),
  endsAt: timestamp('ends_at', { withTimezone: true }), // null for lifetime perpetual license
  cloudSupportEndsAt: timestamp('cloud_support_ends_at', { withTimezone: true }),
  autoRenew: boolean('auto_renew').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index('idx_subs_tenant').on(t.tenantId)]);

export const licenses = pgTable('licenses', {
  id: text('id').primaryKey(),
  tenantId: text('tenant_id').notNull().references(() => tenants.id, { onDelete: 'cascade' }),
  subscriptionId: text('subscription_id').notNull().references(() => subscriptions.id, { onDelete: 'cascade' }),
  licenseKey: text('license_key').notNull().unique(),
  saleType: text('sale_type').notNull(), // monthly | annual | lifetime
  seatLimit: integer('seat_limit').notNull(),
  offlineGraceDays: integer('offline_grace_days').notNull().default(15),
  payloadJson: text('payload_json').notNull(),
  signatureB64: text('signature_b64').notNull(),
  issuedAt: timestamp('issued_at', { withTimezone: true }).notNull().defaultNow(),
  lastOnlineVerifiedAt: timestamp('last_online_verified_at', { withTimezone: true }).notNull().defaultNow(),
  expiresAt: timestamp('expires_at', { withTimezone: true }),
  cloudUpdatesUntil: timestamp('cloud_updates_until', { withTimezone: true }),
  revokedAt: timestamp('revoked_at', { withTimezone: true }),
  revokeReason: text('revoke_reason'),
}, (t) => [index('idx_licenses_tenant').on(t.tenantId)]);

export const licensedSeats = pgTable('licensed_seats', {
  id: text('id').primaryKey(),
  tenantId: text('tenant_id').notNull().references(() => tenants.id, { onDelete: 'cascade' }),
  userEmail: text('user_email').notNull(),
  userFullName: text('user_full_name').notNull(),
  roleCode: text('role_code').notNull().default('employee'),
  status: text('status').notNull().default('active'), // active | released | suspended
  assignedAt: timestamp('assigned_at', { withTimezone: true }).notNull().defaultNow(),
  releasedAt: timestamp('released_at', { withTimezone: true }),
}, (t) => [index('idx_seats_tenant_status').on(t.tenantId, t.status)]);

export const devices = pgTable('devices', {
  id: text('id').primaryKey(),
  tenantId: text('tenant_id').notNull().references(() => tenants.id, { onDelete: 'cascade' }),
  seatId: text('seat_id').references(() => licensedSeats.id, { onDelete: 'set null' }),
  deviceFingerprint: text('device_fingerprint').notNull(),
  deviceName: text('device_name').notNull(),
  platform: text('platform').notNull().default('web'), // web | windows | android | ios | ipados
  appVersion: text('app_version').notNull().default('2027.1.0'),
  lastSeenAt: timestamp('last_seen_at', { withTimezone: true }).notNull().defaultNow(),
  lastSyncAt: timestamp('last_sync_at', { withTimezone: true }),
  isBlocked: boolean('is_blocked').notNull().default(false),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index('idx_devices_tenant').on(t.tenantId)]);

export const billingInvoices = pgTable('billing_invoices', {
  id: text('id').primaryKey(),
  tenantId: text('tenant_id').notNull().references(() => tenants.id, { onDelete: 'cascade' }),
  subscriptionId: text('subscription_id').references(() => subscriptions.id),
  invoiceNo: text('invoice_no').notNull().unique(),
  description: text('description').notNull(),
  amount: numeric('amount', { precision: 18, scale: 4 }).notNull(),
  currency: text('currency').notNull().default('USD'),
  status: text('status').notNull().default('paid'), // unpaid | paid | overdue | void
  dueDate: timestamp('due_date', { withTimezone: true }).notNull(),
  paidAt: timestamp('paid_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const billingPayments = pgTable('billing_payments', {
  id: text('id').primaryKey(),
  invoiceId: text('invoice_id').notNull().references(() => billingInvoices.id, { onDelete: 'cascade' }),
  tenantId: text('tenant_id').notNull().references(() => tenants.id, { onDelete: 'cascade' }),
  amount: numeric('amount', { precision: 18, scale: 4 }).notNull(),
  currency: text('currency').notNull().default('USD'),
  method: text('method').notNull().default('bank_transfer'),
  referenceNo: text('reference_no').notNull().default(''),
  paidAt: timestamp('paid_at', { withTimezone: true }).notNull().defaultNow(),
});

export const supportTickets = pgTable('support_tickets', {
  id: text('id').primaryKey(),
  tenantId: text('tenant_id').notNull().references(() => tenants.id, { onDelete: 'cascade' }),
  subject: text('subject').notNull(),
  priority: text('priority').notNull().default('normal'), // low | normal | high | critical
  status: text('status').notNull().default('open'), // open | in_progress | resolved | closed
  notes: text('notes').notNull().default(''),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const releases = pgTable('releases', {
  id: text('id').primaryKey(),
  version: text('version').notNull().unique(),
  channel: text('channel').notNull().default('stable'), // stable | beta | security_critical
  platformsJson: text('platforms_json').notNull().default('["web","windows","android","ios","ipados"]'),
  updateTypesJson: text('update_types_json').notNull().default('["system"]'),
  changelogAr: text('changelog_ar').notNull().default(''),
  changelogEn: text('changelog_en').notNull().default(''),
  artifactUrl: text('artifact_url').notNull().default(''),
  artifactSha256: text('artifact_sha256').notNull(),
  signatureB64: text('signature_b64').notNull(),
  minCompatibleVersion: text('min_compatible_version').notNull().default('2027.1.0'),
  dbMigrationVersion: integer('db_migration_version').notNull().default(1),
  status: text('status').notNull().default('draft'), // draft | scheduled | rolling_out | paused | completed | rolled_back
  scheduledAt: timestamp('scheduled_at', { withTimezone: true }),
  createdBy: text('created_by').notNull().default('system'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const releaseRollouts = pgTable('release_rollouts', {
  id: text('id').primaryKey(),
  releaseId: text('release_id').notNull().references(() => releases.id, { onDelete: 'cascade' }),
  rolloutPercent: integer('rollout_percent').notNull().default(10),
  targetMode: text('target_mode').notNull().default('canary'), // all | canary | selected
  targetTenantIdsJson: text('target_tenant_ids_json').notNull().default('[]'),
  status: text('status').notNull().default('active'), // active | paused | completed | rolled_back
  haltedReason: text('halted_reason'),
  startedAt: timestamp('started_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const deviceUpdateStatuses = pgTable('device_update_statuses', {
  id: text('id').primaryKey(),
  releaseId: text('release_id').notNull().references(() => releases.id, { onDelete: 'cascade' }),
  tenantId: text('tenant_id').notNull().references(() => tenants.id, { onDelete: 'cascade' }),
  deviceId: text('device_id').notNull().references(() => devices.id, { onDelete: 'cascade' }),
  status: text('status').notNull().default('pending'), // pending | downloading | backing_up | migrating | installed | failed | rolled_back
  backupId: text('backup_id'),
  errorMessage: text('error_message'),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const centralSyncStatus = pgTable('central_sync_status', {
  id: text('id').primaryKey(),
  tenantId: text('tenant_id').notNull().unique().references(() => tenants.id, { onDelete: 'cascade' }),
  lastPushAt: timestamp('last_push_at', { withTimezone: true }),
  lastPullAt: timestamp('last_pull_at', { withTimezone: true }),
  pendingConflicts: integer('pending_conflicts').notNull().default(0),
  totalSyncedOps: integer('total_synced_ops').notNull().default(0),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const centralAuditLogs = pgTable('central_audit_logs', {
  id: text('id').primaryKey(),
  actor: text('actor').notNull(),
  action: text('action').notNull(),
  targetType: text('target_type').notNull(),
  targetId: text('target_id').notNull(),
  detailsJson: text('details_json').notNull().default('{}'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});
