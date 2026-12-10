import os from 'node:os';
import {
  decryptAesGcm,
  encryptAesGcm,
  generateUuid,
  issueSignedLicense,
  sha256Hex,
  verifySignedLicense,
  type EncryptedBlob,
  type SaleType,
  type SignedLicensePayload,
  type SignedLicenseToken,
} from '@bravo/core';
import { getDbManager, getPlatformKeyring, type MultiTenantDbManager } from '@bravo/db';
import { invalidateLicenseCache } from './cache';
import { DomainError, openVerifiedTenant, recordAudit, requirePerm, type AuthContext } from './context';
import { publishRealtimeEvent } from './realtime';
import { pullSyncDelta, pushSyncOperations } from './sync.service';

export interface LanAddressEntry {
  iface: string;
  address: string;
  url: string;
  kind: 'lan' | 'tailscale' | 'other';
  labelAr: string;
  labelEn: string;
}

export type RemoteAccessMode = 'lan_only' | 'cloudflare_tunnel' | 'tailscale' | 'byo_postgres' | 'file_bundle';

export interface SavedNetworkConfig {
  mode: RemoteAccessMode;
  branchCode: string;
  branchName: string;
  remoteTunnelUrl: string;
  byoDbProvider: 'none' | 'supabase' | 'neon' | 'aiven' | 'self_hosted';
  byoDbHostHint: string;
  autoRealtimeRefresh: boolean;
  updatedAt: string | null;
  updatedBy: string | null;
}

const DEFAULT_NET_CONFIG: SavedNetworkConfig = {
  mode: 'lan_only',
  branchCode: 'MAIN',
  branchName: 'الفرع الرئيسي',
  remoteTunnelUrl: '',
  byoDbProvider: 'none',
  byoDbHostHint: '',
  autoRealtimeRefresh: true,
  updatedAt: null,
  updatedBy: null,
};

function classifyIpv4(ip: string): 'lan' | 'tailscale' | 'other' {
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return 'other';
  // Tailscale / CGNAT range 100.64.0.0/10
  if (parts[0] === 100 && parts[1] >= 64 && parts[1] <= 127) return 'tailscale';
  if (parts[0] === 192 && parts[1] === 168) return 'lan';
  if (parts[0] === 10) return 'lan';
  if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return 'lan';
  return 'other';
}

function isLinkLocalIpv4(ip: string): boolean {
  return ip.startsWith('169.254.') || ip === '0.0.0.0';
}

function isPublicOriginUrl(raw?: string | null): boolean {
  if (!raw) return false;
  try {
    const u = new URL(raw);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return false;
    const h = u.hostname.toLowerCase();
    if (
      h === 'localhost' ||
      h === '127.0.0.1' ||
      h === '0.0.0.0' ||
      h === '::1' ||
      h === '[::1]' ||
      h.startsWith('169.254.') ||
      h.startsWith('192.168.') ||
      h.startsWith('10.') ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(h)
    ) {
      return false;
    }
    return u.protocol === 'https:' || h.includes('.');
  } catch {
    return false;
  }
}

export function detectLocalNetworkAddresses(port: number): LanAddressEntry[] {
  const ifaces = os.networkInterfaces();
  const list: LanAddressEntry[] = [];
  const seen = new Set<string>();

  for (const [iface, entries] of Object.entries(ifaces)) {
    if (!entries) continue;
    for (const info of entries) {
      if (info.family !== 'IPv4' || info.internal) continue;
      // Skip non-routable APIPA / container link-local addresses (169.254.x.x) — phones can NEVER open them
      if (isLinkLocalIpv4(info.address)) continue;
      if (seen.has(info.address)) continue;
      seen.add(info.address);
      const kind = classifyIpv4(info.address);
      const url = `http://${info.address}:${port}`;
      list.push({
        iface,
        address: info.address,
        url,
        kind,
        labelAr:
          kind === 'tailscale'
            ? `شبكة Tailscale الخاصة (${iface})`
            : kind === 'lan'
              ? `شبكة محلية LAN / Wi-Fi (${iface})`
              : `عنوان شبكة (${iface})`,
        labelEn:
          kind === 'tailscale'
            ? `Tailscale Private VPN (${iface})`
            : kind === 'lan'
              ? `Local LAN / Wi-Fi (${iface})`
              : `Network Interface (${iface})`,
      });
    }
  }

  // Sort preferred LAN (192.168 first, then Tailscale, then 10.x / 172.x)
  const score = (e: LanAddressEntry) => {
    if (e.address.startsWith('192.168.')) return 0;
    if (e.kind === 'tailscale') return 1;
    if (e.address.startsWith('10.')) return 2;
    if (e.kind === 'lan') return 3;
    return 4;
  };
  list.sort((a, b) => score(a) - score(b));
  return list;
}

async function upsertTenantMetaSetting(
  conn: Awaited<ReturnType<typeof openVerifiedTenant>>,
  engine: string,
  key: string,
  value: unknown,
  updatedBy: string
) {
  const json = JSON.stringify(value);
  const existing = await conn.queryRaw<{ id: string }>(
    `SELECT id FROM public.settings WHERE engine = $1 AND key = $2 AND section_scope = 'global' LIMIT 1`,
    [engine, key]
  );
  if (existing.length > 0) {
    await conn.queryRaw(
      `UPDATE public.settings SET value_json = $1, enabled = TRUE, updated_by = $2, updated_at = NOW() WHERE id = $3`,
      [json, updatedBy, existing[0].id]
    );
  } else {
    await conn.queryRaw(
      `INSERT INTO public.settings (id, engine, key, section_scope, value_json, default_json, enabled, updated_by, updated_at)
       VALUES ($1,$2,$3,'global',$4,$4,TRUE,$5,NOW())`,
      [generateUuid(), engine, key, json, updatedBy]
    );
  }
}

async function readTenantMetaSetting<T>(
  conn: Awaited<ReturnType<typeof openVerifiedTenant>>,
  engine: string,
  key: string
): Promise<{ value: T; updatedAt: string; updatedBy: string } | null> {
  const rows = await conn.queryRaw<{ value_json: string; updated_at: string; updated_by: string }>(
    `SELECT value_json, updated_at, updated_by FROM public.settings WHERE engine = $1 AND key = $2 AND section_scope = 'global' LIMIT 1`,
    [engine, key]
  );
  if (!rows[0]) return null;
  try {
    return {
      value: JSON.parse(rows[0].value_json) as T,
      updatedAt: String(rows[0].updated_at),
      updatedBy: rows[0].updated_by,
    };
  } catch {
    return null;
  }
}

function sanitizeOptionalUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new DomainError('INVALID_URL', 'رابط النفق الخارجي غير صالح. يجب أن يبدأ بـ https:// أو http://', 400);
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new DomainError('INVALID_URL', 'يُسمح فقط ببروتوكول https:// أو http://', 400);
  }
  return parsed.toString().replace(/\/+$/, '');
}

/**
 * Extracts a safe masked host hint from a PostgreSQL URI without ever storing or returning credentials.
 */
export function maskPostgresUrlHint(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  try {
    const u = new URL(trimmed);
    const dbName = u.pathname.replace(/^\//, '') || 'postgres';
    const portPart = u.port ? `:${u.port}` : '';
    return `${u.hostname}${portPart}/${dbName}`;
  } catch {
    // Allow plain host/db hints like "db.xyz.supabase.co:5432/postgres"
    return trimmed.replace(/\/\/[^@]+@/, '//***@').slice(0, 120);
  }
}

export async function getNetworkHubInfo(
  ctx: AuthContext,
  reqInfo?: { origin?: string | null; host?: string | null; port?: number | null },
  manager: MultiTenantDbManager = getDbManager()
) {
  requirePerm(ctx, 'settings', 'view');
  const conn = await openVerifiedTenant(ctx, manager);
  const port = reqInfo?.port && reqInfo.port > 0 ? reqInfo.port : Number(process.env.PORT || 3000);
  const lanAddresses = detectLocalNetworkAddresses(port);

  const saved = await readTenantMetaSetting<Partial<SavedNetworkConfig>>(conn, 'network', 'hub_config');
  const config: SavedNetworkConfig = {
    ...DEFAULT_NET_CONFIG,
    ...(saved?.value ?? {}),
    updatedAt: saved?.updatedAt ?? null,
    updatedBy: saved?.updatedBy ?? null,
  };

  const publicOrigin = isPublicOriginUrl(reqInfo?.origin) ? reqInfo!.origin! : null;
  const routableLanUrl =
    lanAddresses.find((e) => e.kind === 'lan' || e.kind === 'tailscale')?.url ??
    lanAddresses[0]?.url ??
    null;

  // Priority: 1) Saved remote tunnel (Cloudflare/Tailscale) → 2) Public HTTPS origin (cloud/preview/domain) → 3) Real LAN/Wi-Fi/VPN IP → 4) Request origin → 5) localhost
  const primaryUrl =
    config.remoteTunnelUrl ||
    publicOrigin ||
    routableLanUrl ||
    reqInfo?.origin ||
    `http://localhost:${port}`;

  const envSnippet = [
    `# BRAVO ERP 2027 — إعداد الاتصال بقاعدة بيانات الشركة المجانية (Supabase / Neon / PostgreSQL)`,
    `BRAVO_DB_DRIVER=postgres`,
    `BRAVO_CENTRAL_DATABASE_URL="postgresql://USER:PASSWORD@${config.byoDbHostHint || 'HOST.neon.tech:5432/bravo_central'}?sslmode=require"`,
    `BRAVO_TENANT_DATABASE_URL_TEMPLATE="postgresql://USER:PASSWORD@${config.byoDbHostHint ? config.byoDbHostHint.split('/')[0] : 'HOST.neon.tech:5432'}/{slug}?sslmode=require"`,
    `BRAVO_PGBOUNCER_MODE=transaction`,
    `PORT=${port}`,
    `UV_THREADPOOL_SIZE=16`,
  ].join('\n');

  return {
    tenantSlug: ctx.tenantSlug,
    hostname: os.hostname(),
    platform: `${os.platform()}/${os.arch()}`,
    port,
    dbDriver: manager.getDriver(),
    requestOrigin: reqInfo?.origin ?? null,
    primaryUrl,
    lanAddresses,
    config,
    commands: {
      cloudflareQuick: `cloudflared tunnel --url http://localhost:${port}`,
      cloudflareNamed: `cloudflared tunnel login && cloudflared tunnel create bravo-${ctx.tenantSlug} && cloudflared tunnel route dns bravo-${ctx.tenantSlug} erp.yourdomain.com`,
      tailscaleServe: `tailscale up && tailscale serve --bg http://localhost:${port}`,
      tailscaleFunnel: `tailscale funnel --bg ${port}`,
      lanStart: `npm --workspace=@bravo/web run start`,
      byoEnvTemplate: envSnippet,
    },
  };
}

export async function saveNetworkHubConfig(
  ctx: AuthContext,
  input: Partial<SavedNetworkConfig>,
  manager: MultiTenantDbManager = getDbManager()
): Promise<SavedNetworkConfig> {
  requirePerm(ctx, 'settings', 'settings');
  const conn = await openVerifiedTenant(ctx, manager);
  const existing = await readTenantMetaSetting<Partial<SavedNetworkConfig>>(conn, 'network', 'hub_config');
  const prev: SavedNetworkConfig = { ...DEFAULT_NET_CONFIG, ...(existing?.value ?? {}) };

  const validModes = new Set<RemoteAccessMode>([
    'lan_only',
    'cloudflare_tunnel',
    'tailscale',
    'byo_postgres',
    'file_bundle',
  ]);
  const validProviders = new Set(['none', 'supabase', 'neon', 'aiven', 'self_hosted']);

  const mode = input.mode && validModes.has(input.mode) ? input.mode : prev.mode;
  const branchCode = (input.branchCode ?? prev.branchCode)
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '')
    .slice(0, 16) || 'MAIN';
  const branchName = String(input.branchName ?? prev.branchName).trim().slice(0, 80) || 'الفرع الرئيسي';
  const remoteTunnelUrl =
    input.remoteTunnelUrl !== undefined ? sanitizeOptionalUrl(String(input.remoteTunnelUrl)) : prev.remoteTunnelUrl;
  const byoDbProvider =
    input.byoDbProvider && validProviders.has(input.byoDbProvider) ? input.byoDbProvider : prev.byoDbProvider;
  const byoDbHostHint =
    input.byoDbHostHint !== undefined ? maskPostgresUrlHint(String(input.byoDbHostHint)) : prev.byoDbHostHint;
  const autoRealtimeRefresh =
    typeof input.autoRealtimeRefresh === 'boolean' ? input.autoRealtimeRefresh : prev.autoRealtimeRefresh;

  const next: SavedNetworkConfig = {
    mode,
    branchCode,
    branchName,
    remoteTunnelUrl,
    byoDbProvider,
    byoDbHostHint,
    autoRealtimeRefresh,
    updatedAt: new Date().toISOString(),
    updatedBy: ctx.fullName,
  };

  await upsertTenantMetaSetting(conn, 'network', 'hub_config', next, ctx.fullName);
  await recordAudit(conn, ctx, {
    action: 'NETWORK_HUB_CONFIG_UPDATED',
    module: 'network',
    entityType: 'network_config',
    entityId: ctx.tenantSlug,
    after: { mode, branchCode, hasTunnel: Boolean(remoteTunnelUrl), byoDbProvider },
  });

  publishRealtimeEvent({
    tenantSlug: ctx.tenantSlug,
    type: 'mutation',
    module: 'network',
    method: 'POST',
    actorUserId: ctx.userId,
    actorName: ctx.fullName,
    deviceId: ctx.deviceId,
    summaryAr: `تم تحديث إعدادات الشبكة والربط الخارجي (${branchCode})`,
    summaryEn: `Network & remote access config updated (${branchCode})`,
  });

  return next;
}

/* -------------------------------------------------------------------------- */
/* Encrypted Portable Sync Bundle (Zero-cost branch sync via Drive/USB/Chat)  */
/* -------------------------------------------------------------------------- */

export interface EncryptedSyncBundleEnvelope {
  format: 'BRAVO_SYNC_BUNDLE_V1';
  tenantSlug: string;
  sourceBranch: string;
  exportedAt: string;
  exportedBy: string;
  sinceIso: string;
  keyMode: 'passphrase' | 'tenant_master_key';
  counts: {
    items: number;
    batches: number;
    partners: number;
    invoices: number;
    formulations: number;
    operations: number;
  };
  plaintextSha256: string;
  encrypted: EncryptedBlob;
}

function resolveBundleKey(tenantSlug: string, passphrase?: string | null, dataDir?: string): { key: string; mode: 'passphrase' | 'tenant_master_key' } {
  const clean = (passphrase ?? '').trim();
  if (clean.length > 0) {
    if (clean.length < 6) {
      throw new DomainError('WEAK_PASSPHRASE', 'كلمة سر التشفير يجب أن تكون 6 أحرف على الأقل.', 400);
    }
    return { key: sha256Hex(`bravo-sync-v1:${tenantSlug}:${clean}`), mode: 'passphrase' };
  }
  const ring = getPlatformKeyring(dataDir);
  return { key: sha256Hex(`bravo-sync-v1:${tenantSlug}:${ring.backupMasterKey}`), mode: 'tenant_master_key' };
}

export async function exportEncryptedSyncBundle(
  ctx: AuthContext,
  opts?: { sinceIso?: string | null; passphrase?: string | null; branchCode?: string | null },
  manager: MultiTenantDbManager = getDbManager()
): Promise<EncryptedSyncBundleEnvelope> {
  requirePerm(ctx, 'sync', 'view');
  const conn = await openVerifiedTenant(ctx, manager);
  const sinceIso =
    opts?.sinceIso && !Number.isNaN(Date.parse(opts.sinceIso)) ? opts.sinceIso : '1970-01-01T00:00:00.000Z';

  const delta = await pullSyncDelta(ctx, sinceIso, manager);
  const operations = await conn.queryRaw<{
    operation_id: string;
    device_id: string;
    entity_type: string;
    entity_id: string;
    action: string;
    base_version: number | null;
    payload_json: string;
    status: string;
    created_at_client: string;
  }>(
    `SELECT operation_id, device_id, entity_type, entity_id, action, base_version, payload_json, status, created_at_client
     FROM public.sync_operations
     WHERE status = 'applied' AND processed_at >= $1
     ORDER BY processed_at ASC
     LIMIT 5000`,
    [sinceIso]
  );

  const saved = await readTenantMetaSetting<Partial<SavedNetworkConfig>>(conn, 'network', 'hub_config');
  const sourceBranch = (opts?.branchCode || saved?.value?.branchCode || 'MAIN').toUpperCase();

  const innerPayload = {
    tenantSlug: ctx.tenantSlug,
    sourceBranch,
    sinceIso,
    serverCursor: delta.serverCursor,
    data: delta.data,
    operations: operations.map((op) => ({
      operationId: op.operation_id,
      deviceId: op.device_id,
      entityType: op.entity_type,
      entityId: op.entity_id,
      action: op.action,
      baseVersion: op.base_version ?? undefined,
      payload: JSON.parse(op.payload_json) as Record<string, unknown>,
      createdAtClient: String(op.created_at_client),
    })),
  };

  const plaintext = JSON.stringify(innerPayload);
  const plaintextSha256 = sha256Hex(plaintext);
  const { key, mode } = resolveBundleKey(ctx.tenantSlug, opts?.passphrase, manager.getBaseDataDir());
  const encrypted = encryptAesGcm(plaintext, key);

  await recordAudit(conn, ctx, {
    action: 'SYNC_BUNDLE_EXPORTED',
    module: 'sync',
    entityType: 'sync_bundle',
    entityId: sourceBranch,
    after: { ...delta.counts, operations: operations.length, keyMode: mode, sha256: plaintextSha256.slice(0, 16) },
  });

  return {
    format: 'BRAVO_SYNC_BUNDLE_V1',
    tenantSlug: ctx.tenantSlug,
    sourceBranch,
    exportedAt: new Date().toISOString(),
    exportedBy: ctx.fullName,
    sinceIso,
    keyMode: mode,
    counts: {
      ...delta.counts,
      operations: operations.length,
    },
    plaintextSha256,
    encrypted,
  };
}

export async function importEncryptedSyncBundle(
  ctx: AuthContext,
  envelope: unknown,
  opts?: { passphrase?: string | null },
  manager: MultiTenantDbManager = getDbManager()
) {
  requirePerm(ctx, 'sync', 'create');
  if (!envelope || typeof envelope !== 'object') {
    throw new DomainError('INVALID_BUNDLE', 'ملف حزمة المزامنة غير صالح.', 400);
  }
  const env = envelope as Partial<EncryptedSyncBundleEnvelope>;
  if (env.format !== 'BRAVO_SYNC_BUNDLE_V1' || !env.encrypted || !env.plaintextSha256 || !env.tenantSlug) {
    throw new DomainError('INVALID_BUNDLE', 'صيغة ملف المزامنة غير مدعومة (المطلوب BRAVO_SYNC_BUNDLE_V1).', 400);
  }
  if (env.tenantSlug !== ctx.tenantSlug) {
    throw new DomainError(
      'TENANT_MISMATCH',
      `عزل الشركات: هذه الحزمة تخص الشركة (${env.tenantSlug}) ولا يمكن استيرادها داخل (${ctx.tenantSlug}).`,
      403
    );
  }
  if (env.keyMode === 'passphrase' && !(opts?.passphrase ?? '').trim()) {
    throw new DomainError('PASSPHRASE_REQUIRED', 'هذه الحزمة مشفّرة بكلمة سر. أدخل نفس كلمة السر المستخدمة عند التصدير.', 400);
  }

  const { key } = resolveBundleKey(
    ctx.tenantSlug,
    env.keyMode === 'passphrase' ? opts?.passphrase : undefined,
    manager.getBaseDataDir()
  );

  let plaintext: string;
  try {
    plaintext = decryptAesGcm(env.encrypted, key);
  } catch {
    throw new DomainError('DECRYPT_FAILED', 'فشل فك تشفير الحزمة — تأكد من صحة كلمة السر أو سلامة الملف.', 400);
  }

  const actualHash = sha256Hex(plaintext);
  if (actualHash !== env.plaintextSha256) {
    throw new DomainError('INTEGRITY_FAILED', 'فشل التحقق من بصمة SHA-256: تم تعديل الملف أو تلفه.', 400);
  }

  const parsed = JSON.parse(plaintext) as {
    sourceBranch: string;
    data?: {
      partners?: Array<Record<string, unknown>>;
    };
    operations?: Array<{
      operationId: string;
      deviceId?: string;
      entityType: string;
      entityId: string;
      action: string;
      baseVersion?: number;
      payload: Record<string, unknown>;
      createdAtClient: string;
    }>;
  };

  const conn = await openVerifiedTenant(ctx, manager);

  // 1. Safely insert any partners missing on this branch (never overwrite existing newer records)
  let partnersInserted = 0;
  let partnersSkipped = 0;
  for (const p of parsed.data?.partners ?? []) {
    if (!p.id || !p.code || !p.name) continue;
    const exists = await conn.queryRaw<{ id: string }>(
      `SELECT id FROM public.partners WHERE id = $1 OR code = $2 LIMIT 1`,
      [String(p.id), String(p.code)]
    );
    if (exists.length > 0) {
      partnersSkipped += 1;
      continue;
    }
    await conn.queryRaw(
      `INSERT INTO public.partners (id, code, partner_type, department, name, tax_id, phone, email, address, country_code, currency_code, credit_limit, notes, version)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)
       ON CONFLICT DO NOTHING`,
      [
        String(p.id),
        String(p.code),
        String(p.partner_type || 'customer'),
        String(p.department || 'detergents'),
        String(p.name),
        String(p.tax_id ?? ''),
        String(p.phone ?? ''),
        String(p.email ?? ''),
        String(p.address ?? ''),
        String(p.country_code || 'EG'),
        String(p.currency_code || 'USD'),
        String(p.credit_limit ?? '0'),
        String(p.notes ?? ''),
        Number(p.version || 1),
      ]
    );
    partnersInserted += 1;
  }

  // 2. Replay recorded operation log idempotently through existing pushSyncOperations engine
  let opsSummary = { processed: 0, applied: 0, duplicates: 0, conflicts: 0 };
  const ops = parsed.operations ?? [];
  if (ops.length > 0) {
    const allowedEntity = new Set([
      'item',
      'partner',
      'stock_movement',
      'invoice',
      'manufacturing_order',
      'journal_entry',
      'setting',
    ]);
    const allowedAction = new Set(['create', 'update', 'adjust', 'issue', 'receive', 'transition']);
    const validOps = ops.filter((o) => allowedEntity.has(o.entityType) && allowedAction.has(o.action));
    if (validOps.length > 0) {
      const pushed = await pushSyncOperations(
        ctx,
        {
          deviceId: `bundle-${env.sourceBranch || 'remote'}`,
          operations: validOps.map((o) => ({
            operationId: o.operationId,
            entityType: o.entityType,
            entityId: o.entityId,
            action: o.action,
            baseVersion: o.baseVersion,
            payload: o.payload,
            createdAtClient: o.createdAtClient || new Date().toISOString(),
          })),
        },
        manager
      );
      opsSummary = {
        processed: pushed.processed,
        applied: pushed.applied,
        duplicates: pushed.duplicates,
        conflicts: pushed.conflicts,
      };
    }
  }

  await recordAudit(conn, ctx, {
    action: 'SYNC_BUNDLE_IMPORTED',
    module: 'sync',
    entityType: 'sync_bundle',
    entityId: env.sourceBranch || 'remote',
    after: {
      sourceBranch: env.sourceBranch,
      sha256: actualHash.slice(0, 16),
      partnersInserted,
      partnersSkipped,
      ...opsSummary,
    },
  });

  publishRealtimeEvent({
    tenantSlug: ctx.tenantSlug,
    type: 'sync',
    module: 'sync',
    method: 'POST',
    actorUserId: ctx.userId,
    actorName: ctx.fullName,
    deviceId: ctx.deviceId,
    summaryAr: `تم استيراد حزمة مزامنة مشفرة من فرع ${env.sourceBranch} (${opsSummary.applied + partnersInserted} تطبيق / ${opsSummary.duplicates} مكرر)`,
    summaryEn: `Imported encrypted sync bundle from ${env.sourceBranch}`,
  });

  return {
    verifiedSha256: actualHash,
    sourceBranch: env.sourceBranch,
    exportedAt: env.exportedAt,
    partnersInserted,
    partnersSkipped,
    operations: opsSummary,
  };
}

/* -------------------------------------------------------------------------- */
/* Zero-Server Offline Ed25519 License Key Generator, Verifier & Activator    */
/* -------------------------------------------------------------------------- */

export const OFFLINE_LICENSE_PREFIX = 'BRAVO-LIC-V1.';

export function encodeOfflineLicenseString(token: SignedLicenseToken): string {
  const b64url = Buffer.from(JSON.stringify(token), 'utf8').toString('base64url');
  return `${OFFLINE_LICENSE_PREFIX}${b64url}`;
}

export function decodeOfflineLicenseString(raw: string): SignedLicenseToken {
  const cleaned = raw.replace(/\s+/g, '').trim();
  if (!cleaned) {
    throw new DomainError('EMPTY_LICENSE_KEY', 'يرجى لصق مفتاح الترخيص الموقّع.', 400);
  }
  let jsonStr = '';
  if (cleaned.startsWith(OFFLINE_LICENSE_PREFIX)) {
    const b64 = cleaned.slice(OFFLINE_LICENSE_PREFIX.length);
    jsonStr = Buffer.from(b64, 'base64url').toString('utf8');
  } else if (raw.trim().startsWith('{')) {
    jsonStr = raw.trim();
  } else {
    throw new DomainError(
      'INVALID_LICENSE_FORMAT',
      `صيغة المفتاح غير صحيحة. يجب أن يبدأ المفتاح بـ ${OFFLINE_LICENSE_PREFIX}`,
      400
    );
  }
  let parsed: SignedLicenseToken;
  try {
    parsed = JSON.parse(jsonStr) as SignedLicenseToken;
  } catch {
    throw new DomainError('INVALID_LICENSE_JSON', 'مفتاح الترخيص تالف أو غير مكتمل.', 400);
  }
  if (!parsed || typeof parsed !== 'object' || !parsed.payload || typeof parsed.signatureB64 !== 'string') {
    throw new DomainError('INVALID_LICENSE_STRUCTURE', 'بنية مفتاح الترخيص غير مكتملة (payload/signature).', 400);
  }
  return parsed;
}

export interface GenerateOfflineLicenseInput {
  companyName: string;
  tenantSlug: string;
  saleType: SaleType;
  seatLimit: number;
  durationDays?: number;
  offlineGraceDays?: number;
  deviceFingerprint?: string | null;
  planCode?: string;
  includesCloudSync?: boolean;
  cloudUpdatesDays?: number;
  maxVersionAllowed?: string | null;
}

export async function generateOfflineLicenseKey(
  ctx: AuthContext,
  input: GenerateOfflineLicenseInput,
  manager: MultiTenantDbManager = getDbManager()
) {
  if (!ctx.isSuperAdmin) {
    throw new DomainError('FORBIDDEN', 'توليد مفاتيح الترخيص الموقّعة متاح لمالك المنصة (Super Admin) فقط.', 403);
  }
  const companyName = String(input.companyName || '').trim();
  const tenantSlug = String(input.tenantSlug || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, '');
  if (!companyName || !tenantSlug) {
    throw new DomainError('VALIDATION_ERROR', 'اسم الشركة ومعرّفها (tenantSlug) مطلوبان.', 400);
  }
  const saleType: SaleType =
    input.saleType === 'monthly' || input.saleType === 'annual' || input.saleType === 'lifetime'
      ? input.saleType
      : 'lifetime';
  const seatLimit = Math.max(1, Math.min(100000, Math.round(Number(input.seatLimit) || 10)));
  const durationDays =
    saleType === 'lifetime'
      ? null
      : Math.max(1, Math.min(3650, Math.round(Number(input.durationDays) || (saleType === 'annual' ? 365 : 30))));
  // For pure zero-server offline licenses, allow generous grace window (default 365 days or durationDays, max 36500 = 100 yrs for lifetime)
  const defaultGrace = saleType === 'lifetime' ? 36500 : durationDays ?? 365;
  const offlineGraceDays = Math.max(1, Math.min(36500, Math.round(Number(input.offlineGraceDays) || defaultGrace)));
  const deviceFingerprint = input.deviceFingerprint?.trim() ? input.deviceFingerprint.trim() : null;

  const now = new Date();
  const msPerDay = 24 * 60 * 60 * 1000;
  const expiresAt = durationDays ? new Date(now.getTime() + durationDays * msPerDay).toISOString() : null;
  const cloudUpdatesDays = Math.max(0, Math.min(36500, Math.round(Number(input.cloudUpdatesDays ?? (saleType === 'lifetime' ? 365 : durationDays ?? 365)))));
  const cloudUpdatesUntil =
    cloudUpdatesDays > 0 ? new Date(now.getTime() + cloudUpdatesDays * msPerDay).toISOString() : null;

  const licenseKey = `BRV-${tenantSlug.toUpperCase().slice(0, 6)}-${now.getUTCFullYear()}-${sha256Hex(`${tenantSlug}:${now.getTime()}:${Math.random()}`).slice(0, 8).toUpperCase()}`;

  const payload: SignedLicensePayload = {
    licenseKey,
    tenantId: `offline-${tenantSlug}`,
    tenantSlug,
    companyName,
    planCode: input.planCode?.trim() || (saleType === 'lifetime' ? 'pro_lifetime' : saleType === 'annual' ? 'enterprise_annual' : 'growth_monthly'),
    saleType,
    seatLimit,
    offlineGraceDays,
    issuedAt: now.toISOString(),
    lastOnlineVerifiedAt: now.toISOString(),
    expiresAt,
    cloudUpdatesUntil,
    includesCloudSync: Boolean(input.includesCloudSync),
    maxVersionAllowed: input.maxVersionAllowed?.trim() || null,
    deviceFingerprint,
  };

  const ring = getPlatformKeyring(manager.getBaseDataDir());
  const token = issueSignedLicense(payload, ring.licensePrivateKeyPem);
  const activationKey = encodeOfflineLicenseString(token);
  const verification = verifySignedLicense(token, {
    publicKeyPem: ring.licensePublicKeyPem,
    deviceFingerprint: deviceFingerprint ?? undefined,
    isOnline: false,
  });

  // Record central audit trail (best effort)
  try {
    const conn = await openVerifiedTenant(ctx, manager);
    await recordAudit(conn, ctx, {
      action: 'OFFLINE_LICENSE_GENERATED',
      module: 'licenses',
      entityType: 'offline_license',
      entityId: licenseKey,
      after: { tenantSlug, companyName, saleType, seatLimit, offlineGraceDays, boundDevice: Boolean(deviceFingerprint) },
    });
  } catch {
    // non-fatal
  }

  return {
    licenseKey,
    activationKey,
    token,
    verification,
    algorithm: 'Ed25519',
    publicKeyFingerprint: sha256Hex(ring.licensePublicKeyPem).slice(0, 24).toUpperCase(),
  };
}

export function verifyOfflineLicenseString(
  rawKey: string,
  opts?: { deviceFingerprint?: string | null; expectedTenantSlug?: string | null; dataDir?: string }
) {
  const token = decodeOfflineLicenseString(rawKey);
  const ring = getPlatformKeyring(opts?.dataDir);
  const verification = verifySignedLicense(token, {
    publicKeyPem: ring.licensePublicKeyPem,
    deviceFingerprint: opts?.deviceFingerprint ?? undefined,
    isOnline: false,
  });

  const tenantMatches =
    !opts?.expectedTenantSlug || token.payload.tenantSlug === opts.expectedTenantSlug;

  return {
    token,
    verification,
    tenantMatches,
    algorithm: 'Ed25519',
    publicKeyFingerprint: sha256Hex(ring.licensePublicKeyPem).slice(0, 24).toUpperCase(),
  };
}

export async function activateOfflineLicenseKey(
  ctx: AuthContext,
  rawKey: string,
  deviceFingerprint?: string | null,
  manager: MultiTenantDbManager = getDbManager()
) {
  requirePerm(ctx, 'settings', 'settings');
  const check = verifyOfflineLicenseString(rawKey, {
    deviceFingerprint: deviceFingerprint ?? ctx.deviceId,
    expectedTenantSlug: ctx.tenantSlug,
    dataDir: manager.getBaseDataDir(),
  });

  if (!check.verification.valid) {
    throw new DomainError(
      'INVALID_OFFLINE_LICENSE',
      `فشل التحقق التشفيري من الترخيص (${check.verification.status}): ${check.verification.warnings.join(' | ')}`,
      400,
      { status: check.verification.status, warnings: check.verification.warnings }
    );
  }
  if (!check.tenantMatches && !ctx.isSuperAdmin) {
    throw new DomainError(
      'LICENSE_TENANT_MISMATCH',
      `هذا الترخيص مُصدر للشركة (${check.token.payload.tenantSlug}) وليس للشركة الحالية (${ctx.tenantSlug}).`,
      403
    );
  }

  const conn = await openVerifiedTenant(ctx, manager);
  const activationRecord = {
    licenseKey: check.token.payload.licenseKey,
    activationKey: encodeOfflineLicenseString(check.token),
    payload: check.token.payload,
    activatedAt: new Date().toISOString(),
    activatedBy: ctx.fullName,
    deviceFingerprint: deviceFingerprint ?? ctx.deviceId,
  };
  await upsertTenantMetaSetting(conn, 'license', 'offline_activated_token', activationRecord, ctx.fullName);

  // Sync into central licenses row if this tenant exists in central DB
  try {
    const central = await manager.getCentral();
    const tRows = await central.queryRaw<{ id: string }>(
      `SELECT id FROM public.tenants WHERE slug = $1 LIMIT 1`,
      [ctx.tenantSlug]
    );
    if (tRows[0]) {
      const tenantId = tRows[0].id;
      const existingLic = await central.queryRaw<{ id: string }>(
        `SELECT id FROM public.licenses WHERE tenant_id = $1 ORDER BY issued_at DESC LIMIT 1`,
        [tenantId]
      );
      const p = check.token.payload;
      if (existingLic[0]) {
        await central.queryRaw(
          `UPDATE public.licenses
           SET license_key = $1, sale_type = $2, seat_limit = $3, offline_grace_days = $4,
               payload_json = $5, signature_b64 = $6, last_online_verified_at = NOW(),
               expires_at = $7, cloud_updates_until = $8, revoked_at = NULL, revoke_reason = NULL
           WHERE id = $9`,
          [
            p.licenseKey,
            p.saleType,
            p.seatLimit,
            p.offlineGraceDays,
            JSON.stringify(p),
            check.token.signatureB64,
            p.expiresAt,
            p.cloudUpdatesUntil,
            existingLic[0].id,
          ]
        );
      }
      await central.queryRaw(`UPDATE public.tenants SET status = 'active' WHERE id = $1`, [tenantId]);
    }
  } catch {
    // Non-fatal in pure offline/standalone tenant installations
  }

  invalidateLicenseCache(ctx.tenantSlug, manager.getBaseDataDir());

  await recordAudit(conn, ctx, {
    action: 'OFFLINE_LICENSE_ACTIVATED',
    module: 'licenses',
    entityType: 'offline_license',
    entityId: check.token.payload.licenseKey,
    after: {
      saleType: check.token.payload.saleType,
      seatLimit: check.token.payload.seatLimit,
      offlineGraceDays: check.token.payload.offlineGraceDays,
      expiresAt: check.token.payload.expiresAt,
    },
  });

  publishRealtimeEvent({
    tenantSlug: ctx.tenantSlug,
    type: 'license',
    module: 'licenses',
    method: 'POST',
    actorUserId: ctx.userId,
    actorName: ctx.fullName,
    deviceId: ctx.deviceId,
    summaryAr: `تم تفعيل ترخيص أوفلاين موقّع (${check.token.payload.licenseKey}) — ${check.token.payload.seatLimit} مقعد`,
    summaryEn: `Offline Ed25519 license activated (${check.token.payload.licenseKey})`,
  });

  return {
    activated: true,
    licenseKey: check.token.payload.licenseKey,
    payload: check.token.payload,
    verification: check.verification,
    activatedAt: activationRecord.activatedAt,
  };
}

export async function getOfflineLicenseStatus(
  ctx: AuthContext,
  deviceFingerprint?: string | null,
  manager: MultiTenantDbManager = getDbManager()
) {
  requirePerm(ctx, 'settings', 'view');
  const ring = getPlatformKeyring(manager.getBaseDataDir());
  const conn = await openVerifiedTenant(ctx, manager);
  const saved = await readTenantMetaSetting<{
    licenseKey: string;
    payload: SignedLicensePayload;
    activatedAt: string;
    activatedBy: string;
    deviceFingerprint?: string;
    activationKey?: string;
  }>(conn, 'license', 'offline_activated_token');

  let savedVerification = null;
  if (saved?.value?.activationKey) {
    try {
      savedVerification = verifyOfflineLicenseString(saved.value.activationKey, {
        deviceFingerprint: deviceFingerprint ?? ctx.deviceId,
        expectedTenantSlug: ctx.tenantSlug,
        dataDir: manager.getBaseDataDir(),
      }).verification;
    } catch {
      savedVerification = null;
    }
  }

  return {
    tenantSlug: ctx.tenantSlug,
    canGenerate: ctx.isSuperAdmin,
    deviceId: deviceFingerprint || ctx.deviceId,
    algorithm: 'Ed25519',
    publicKeyPem: ring.licensePublicKeyPem,
    publicKeyFingerprint: sha256Hex(ring.licensePublicKeyPem).slice(0, 24).toUpperCase(),
    activatedOffline: saved?.value
      ? {
          licenseKey: saved.value.licenseKey,
          payload: saved.value.payload,
          activatedAt: saved.value.activatedAt,
          activatedBy: saved.value.activatedBy,
          deviceFingerprint: saved.value.deviceFingerprint ?? null,
          verification: savedVerification,
        }
      : null,
  };
}
