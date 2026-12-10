import fs from 'node:fs';
import path from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { drizzle as drizzlePglite, type PgliteDatabase } from 'drizzle-orm/pglite';
import { Pool, type PoolConfig } from 'pg';
import { drizzle as drizzlePg, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { sha256Hex } from '@bravo/core';
import * as centralSchema from './central/schema';
import * as tenantSchema from './tenant/schema';
import { CENTRAL_DDL_SQL, TENANT_DDL_SQL, TENANT_MIGRATIONS } from './ddl';
import { getDataDir } from './keyring';

export type CentralDb = PgliteDatabase<typeof centralSchema> | NodePgDatabase<typeof centralSchema>;
export type TenantDb = PgliteDatabase<typeof tenantSchema> | NodePgDatabase<typeof tenantSchema>;

export interface CentralConnection {
  db: CentralDb;
  execRaw: (sql: string) => Promise<void>;
  queryRaw: <T = Record<string, unknown>>(sql: string, params?: unknown[]) => Promise<T[]>;
  close: () => Promise<void>;
}

export interface TenantConnection {
  /** Immutable bound tenant slug — prevents cross-tenant confusion */
  readonly tenantSlug: string;
  readonly dbName: string;
  db: TenantDb;
  execRaw: (sql: string) => Promise<void>;
  queryRaw: <T = Record<string, unknown>>(sql: string, params?: unknown[]) => Promise<T[]>;
  close: () => Promise<void>;
}

export interface MultiTenantDbManagerOptions {
  driver?: 'pglite' | 'postgres';
  dataDir?: string;
  /** Max concurrent tenant connections/pools held open in memory (LRU evicted beyond this cap). */
  maxOpenTenants?: number;
  /** Idle TTL in ms after which an inactive tenant connection/pool is closed (`0` disables TTL). */
  tenantIdleTtlMs?: number;
  /** Max PG pool connections for the central control plane DB. */
  centralPoolMax?: number;
  /** Max PG pool connections per active tenant DB (keep small e.g. 3-5 behind PgBouncer). */
  tenantPoolMax?: number;
  /** PG client idle timeout before releasing back to Postgres/PgBouncer (ms). */
  pgIdleTimeoutMs?: number;
  /** PG connection acquisition timeout (ms). */
  pgConnectionTimeoutMs?: number;
  /** PG per-statement timeout safeguard (ms) to prevent runaway queries. */
  pgStatementTimeoutMs?: number;
  /** Set 'transaction' when routing PostgreSQL traffic through PgBouncer transaction pooling. */
  pgBouncerMode?: 'off' | 'session' | 'transaction';
  /** Skip running boot-time CREATE TABLE IF NOT EXISTS when schema is managed externally by migrations. */
  skipBootDdl?: boolean;
}

export interface DbManagerStats {
  driver: 'pglite' | 'postgres';
  centralConnected: boolean;
  openTenants: number;
  maxOpenTenants: number;
  tenantIdleTtlMs: number;
  activeQueries: number;
  pendingOpens: number;
  pendingCloses: number;
  totalOpens: number;
  totalEvictions: number;
  cacheHits: number;
  ddlSkippedReopens: number;
  pgBouncerMode: 'off' | 'session' | 'transaction';
  pgPoolConfig: {
    centralMax: number;
    tenantMax: number;
    idleTimeoutMs: number;
    connectionTimeoutMs: number;
    statementTimeoutMs: number;
  };
}

interface ManagedTenantEntry {
  readonly slug: string;
  conn: TenantConnection;
  readonly rawClose: () => Promise<void>;
  readonly openedAt: number;
  lastUsedAt: number;
  activeOps: number;
  closing: boolean;
  closePromise: Promise<void> | null;
}

export class TenantIsolationError extends Error {
  public readonly statusCode = 403;
  public readonly code = 'TENANT_ISOLATION_VIOLATION';
  constructor(message: string) {
    super(message);
    this.name = 'TenantIsolationError';
  }
}

const SLUG_REGEX = /^[a-z0-9][a-z0-9-]{0,47}$/;

function readEnvInt(name: string, fallback: number, min: number, max: number): number {
  const raw = process.env[name];
  if (!raw) return fallback;
  const n = Number.parseInt(raw, 10);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

export function validateTenantSlug(slug: string): string {
  const cleaned = slug.trim().toLowerCase();
  if (!SLUG_REGEX.test(cleaned) || cleaned.includes('..')) {
    throw new TenantIsolationError(`Invalid tenant slug: '${slug}'`);
  }
  return cleaned;
}

/**
 * Asserts that a TenantConnection belongs exclusively to the expected tenant.
 */
export function assertTenantIsolation(conn: TenantConnection, expectedTenantSlug: string): void {
  const cleanExpected = validateTenantSlug(expectedTenantSlug);
  if (conn.tenantSlug !== cleanExpected) {
    throw new TenantIsolationError(
      `Cross-tenant access blocked: connection is bound to '${conn.tenantSlug}', but caller requested '${cleanExpected}'.`
    );
  }
}

/**
 * Multi-tenant database manager supporting both:
 * - Embedded `pglite` (zero-config local/single-server mode)
 * - External `postgres` clusters & PgBouncer transaction pooling (thousands of isolated SaaS tenants)
 *
 * Implements bounded **LRU + idle-TTL eviction** with **in-flight operation reference counting**
 * and close-synchronization locks so active queries never abort and PGlite file locks never race.
 */
export class MultiTenantDbManager {
  private readonly driver: 'pglite' | 'postgres';
  private readonly dataDir: string;
  private readonly maxOpenTenants: number;
  private readonly tenantIdleTtlMs: number;
  private readonly centralPoolMax: number;
  private readonly tenantPoolMax: number;
  private readonly pgIdleTimeoutMs: number;
  private readonly pgConnectionTimeoutMs: number;
  private readonly pgStatementTimeoutMs: number;
  private readonly pgBouncerMode: 'off' | 'session' | 'transaction';
  private readonly skipBootDdl: boolean;

  private centralConn: CentralConnection | null = null;
  private centralInitPromise: Promise<CentralConnection> | null = null;
  private centralDdlReady = false;

  /** Insertion-ordered Map: oldest entry = Least Recently Used (LRU). */
  private tenantEntries = new Map<string, ManagedTenantEntry>();
  private tenantInitPromises = new Map<string, Promise<TenantConnection>>();
  private closingPromises = new Map<string, Promise<void>>();
  /** Tracks tenant slugs whose DDL was already applied in this process to speed up re-opens after eviction. */
  private ddlInitializedTenants = new Set<string>();
  private sweepTimer: ReturnType<typeof setInterval> | null = null;

  private totalOpens = 0;
  private totalEvictions = 0;
  private cacheHits = 0;
  private ddlSkippedReopens = 0;

  private loadSavedByoEnvFile(dataDir: string): void {
    if (process.env.BRAVO_DB_DRIVER) return; // Explicit process env always wins
    const envFile = path.join(dataDir, 'config', 'byo-db.env');
    if (!fs.existsSync(envFile)) return;
    try {
      const raw = fs.readFileSync(envFile, 'utf8');
      const allowedKeys = new Set([
        'BRAVO_DB_DRIVER',
        'BRAVO_CENTRAL_DATABASE_URL',
        'BRAVO_TENANT_DATABASE_URL_TEMPLATE',
        'BRAVO_PGBOUNCER_MODE',
        'BRAVO_SKIP_BOOT_DDL',
      ]);
      for (const line of raw.split(/\r?\n/)) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith('#')) continue;
        const eq = trimmed.indexOf('=');
        if (eq <= 0) continue;
        const key = trimmed.slice(0, eq).trim();
        if (!allowedKeys.has(key) || process.env[key]) continue;
        let val = trimmed.slice(eq + 1).trim();
        if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
          try {
            val = JSON.parse(val) as string;
          } catch {
            val = val.slice(1, -1);
          }
        }
        process.env[key] = val;
      }
    } catch {
      // Non-fatal — stays safely on local PGlite
    }
  }

  constructor(options?: MultiTenantDbManagerOptions) {
    this.dataDir = options?.dataDir ?? getDataDir();
    if (!options?.driver) {
      this.loadSavedByoEnvFile(this.dataDir);
    }
    this.driver =
      options?.driver ??
      (process.env.BRAVO_DB_DRIVER === 'postgres' ? 'postgres' : 'pglite');

    const defaultMaxTenants = this.driver === 'postgres' ? 64 : 16;
    this.maxOpenTenants = Math.max(
      1,
      options?.maxOpenTenants ?? readEnvInt('BRAVO_MAX_OPEN_TENANTS', defaultMaxTenants, 1, 2000)
    );
    this.tenantIdleTtlMs = Math.max(
      0,
      options?.tenantIdleTtlMs ?? readEnvInt('BRAVO_TENANT_IDLE_TTL_MS', 300_000, 0, 86_400_000)
    );
    this.centralPoolMax =
      options?.centralPoolMax ?? readEnvInt('BRAVO_PG_CENTRAL_POOL_MAX', 20, 2, 200);
    this.tenantPoolMax =
      options?.tenantPoolMax ?? readEnvInt('BRAVO_PG_TENANT_POOL_MAX', 4, 1, 100);
    this.pgIdleTimeoutMs =
      options?.pgIdleTimeoutMs ?? readEnvInt('BRAVO_PG_IDLE_TIMEOUT_MS', 20_000, 1_000, 600_000);
    this.pgConnectionTimeoutMs =
      options?.pgConnectionTimeoutMs ?? readEnvInt('BRAVO_PG_CONN_TIMEOUT_MS', 10_000, 1_000, 120_000);
    this.pgStatementTimeoutMs =
      options?.pgStatementTimeoutMs ?? readEnvInt('BRAVO_PG_STATEMENT_TIMEOUT_MS', 30_000, 0, 600_000);

    const rawBouncer = (options?.pgBouncerMode ?? process.env.BRAVO_PGBOUNCER_MODE ?? 'off').toLowerCase();
    this.pgBouncerMode =
      rawBouncer === 'transaction' || rawBouncer === 'session' ? rawBouncer : 'off';
    this.skipBootDdl =
      options?.skipBootDdl ?? process.env.BRAVO_SKIP_BOOT_DDL === '1';

    if (this.tenantIdleTtlMs > 0) {
      const intervalMs = Math.min(60_000, Math.max(5_000, Math.floor(this.tenantIdleTtlMs / 2)));
      this.sweepTimer = setInterval(() => {
        void this.evictIdleTenants();
      }, intervalMs);
      // Do not keep Node.js / Vitest workers alive solely for background eviction sweeps
      if (typeof this.sweepTimer.unref === 'function') {
        this.sweepTimer.unref();
      }
    }
  }

  public getBaseDataDir(): string {
    return this.dataDir;
  }

  public getDriver(): 'pglite' | 'postgres' {
    return this.driver;
  }

  public getStats(): DbManagerStats {
    let activeQueries = 0;
    for (const entry of this.tenantEntries.values()) {
      activeQueries += entry.activeOps;
    }
    return {
      driver: this.driver,
      centralConnected: this.centralConn !== null,
      openTenants: this.tenantEntries.size,
      maxOpenTenants: this.maxOpenTenants,
      tenantIdleTtlMs: this.tenantIdleTtlMs,
      activeQueries,
      pendingOpens: this.tenantInitPromises.size,
      pendingCloses: this.closingPromises.size,
      totalOpens: this.totalOpens,
      totalEvictions: this.totalEvictions,
      cacheHits: this.cacheHits,
      ddlSkippedReopens: this.ddlSkippedReopens,
      pgBouncerMode: this.pgBouncerMode,
      pgPoolConfig: {
        centralMax: this.centralPoolMax,
        tenantMax: this.tenantPoolMax,
        idleTimeoutMs: this.pgIdleTimeoutMs,
        connectionTimeoutMs: this.pgConnectionTimeoutMs,
        statementTimeoutMs: this.pgStatementTimeoutMs,
      },
    };
  }

  private buildPgPoolConfig(connectionString: string, max: number, label: string): PoolConfig {
    const cfg: PoolConfig = {
      connectionString,
      max,
      idleTimeoutMillis: this.pgIdleTimeoutMs,
      connectionTimeoutMillis: this.pgConnectionTimeoutMs,
      allowExitOnIdle: true,
      keepAlive: true,
      keepAliveInitialDelayMillis: 10_000,
    };
    if (this.pgBouncerMode !== 'transaction') {
      cfg.application_name = `${process.env.BRAVO_PG_APPLICATION_NAME || 'bravo-erp'}:${label}`;
      if (this.pgStatementTimeoutMs > 0) {
        cfg.statement_timeout = this.pgStatementTimeoutMs;
      }
    } else if (this.pgStatementTimeoutMs > 0) {
      cfg.query_timeout = this.pgStatementTimeoutMs;
    }
    return cfg;
  }

  private touchEntry(entry: ManagedTenantEntry): void {
    entry.lastUsedAt = Date.now();
    // Move to the tail of the Map (Most Recently Used) in O(1)
    if (this.tenantEntries.get(entry.slug) === entry) {
      this.tenantEntries.delete(entry.slug);
      this.tenantEntries.set(entry.slug, entry);
    }
  }

  private finalizeEntryClose(entry: ManagedTenantEntry): Promise<void> {
    if (entry.closePromise) return entry.closePromise;
    if (entry.activeOps > 0) {
      // Marked closing; the last finishing operation will call finalizeEntryClose again
      return Promise.resolve();
    }
    const slug = entry.slug;
    let closeTask!: Promise<void>;
    closeTask = (async () => {
      try {
        await entry.rawClose();
      } catch (err) {
        console.warn(`[BRAVO DB] Warning closing evicted tenant '${slug}':`, err);
      } finally {
        if (this.closingPromises.get(slug) === closeTask) {
          this.closingPromises.delete(slug);
        }
      }
    })();
    entry.closePromise = closeTask;
    this.closingPromises.set(slug, closeTask);
    return closeTask;
  }

  private scheduleEviction(entry: ManagedTenantEntry): Promise<void> {
    if (this.tenantEntries.get(entry.slug) === entry) {
      this.tenantEntries.delete(entry.slug);
    }
    if (!entry.closing) {
      entry.closing = true;
      this.totalEvictions += 1;
    }
    if (entry.activeOps === 0) {
      return this.finalizeEntryClose(entry);
    }
    return Promise.resolve();
  }

  /**
   * Explicitly evicts an idle tenant connection/pool (or drains it once active queries finish).
   */
  public async evictTenant(rawSlug: string): Promise<boolean> {
    const slug = validateTenantSlug(rawSlug);
    const entry = this.tenantEntries.get(slug);
    if (!entry) return false;
    await this.scheduleEviction(entry);
    return true;
  }

  /**
   * Closes tenant connections that have been idle longer than `tenantIdleTtlMs`.
   */
  public async evictIdleTenants(now = Date.now()): Promise<number> {
    if (this.tenantIdleTtlMs <= 0) return 0;
    const tasks: Promise<void>[] = [];
    for (const entry of Array.from(this.tenantEntries.values())) {
      if (entry.activeOps === 0 && now - entry.lastUsedAt >= this.tenantIdleTtlMs) {
        tasks.push(this.scheduleEviction(entry));
      }
    }
    if (tasks.length > 0) {
      await Promise.allSettled(tasks);
    }
    return tasks.length;
  }

  /**
   * Enforces `maxOpenTenants` by evicting the oldest idle (LRU) tenant entries.
   */
  private async enforceCapacity(reserveSlotForSlug: string): Promise<void> {
    if (this.tenantEntries.size < this.maxOpenTenants) return;
    const targetSize = Math.max(0, this.maxOpenTenants - 1);
    const evictions: Promise<void>[] = [];
    for (const entry of Array.from(this.tenantEntries.values())) {
      if (this.tenantEntries.size <= targetSize) break;
      if (entry.slug === reserveSlotForSlug) continue;
      if (entry.activeOps > 0) continue; // Never close while a query is executing
      evictions.push(this.scheduleEviction(entry));
    }
    if (evictions.length > 0 && this.driver === 'pglite') {
      // Wait for evicted PGlite WASM instances to free memory cleanly
      await Promise.allSettled(evictions);
    }
  }

  private wrapTenantConnection(
    slug: string,
    dbName: string,
    db: TenantDb,
    rawExec: (sql: string) => Promise<void>,
    rawQuery: <T = Record<string, unknown>>(sql: string, params?: unknown[]) => Promise<T[]>,
    rawClose: () => Promise<void>
  ): ManagedTenantEntry {
    const now = Date.now();
    const entry: ManagedTenantEntry = {
      slug,
      rawClose,
      openedAt: now,
      lastUsedAt: now,
      activeOps: 0,
      closing: false,
      closePromise: null,
      conn: null as unknown as TenantConnection,
    };

    const runTracked = async <R>(fn: () => Promise<R>): Promise<R> => {
      if (entry.closing) {
        // Transparently re-acquire if caller held a stale reference past LRU eviction
        const fresh = await this.getTenant(slug);
        if (fresh !== entry.conn) {
          // Should only happen on very long-lived stale references
          throw new Error(`RETRY_ON_FRESH:${slug}`);
        }
      }
      entry.activeOps += 1;
      this.touchEntry(entry);
      try {
        return await fn();
      } finally {
        entry.activeOps -= 1;
        entry.lastUsedAt = Date.now();
        if (entry.closing && entry.activeOps === 0) {
          void this.finalizeEntryClose(entry);
        }
      }
    };

    const conn: TenantConnection = {
      tenantSlug: slug,
      dbName,
      db,
      execRaw: async (sql: string) => {
        if (entry.closing) {
          const fresh = await this.getTenant(slug);
          return fresh.execRaw(sql);
        }
        return runTracked(() => rawExec(sql));
      },
      queryRaw: async <T = Record<string, unknown>>(sql: string, params?: unknown[]) => {
        if (entry.closing) {
          const fresh = await this.getTenant(slug);
          return fresh.queryRaw<T>(sql, params);
        }
        return runTracked(() => rawQuery<T>(sql, params));
      },
      close: async () => {
        await this.scheduleEviction(entry);
      },
    };

    entry.conn = conn;
    return entry;
  }

  public async getCentral(): Promise<CentralConnection> {
    if (this.centralConn) return this.centralConn;
    if (this.centralInitPromise) return this.centralInitPromise;

    this.centralInitPromise = (async () => {
      if (this.driver === 'postgres') {
        const url = process.env.CENTRAL_DATABASE_URL;
        if (!url) throw new Error('CENTRAL_DATABASE_URL is required when BRAVO_DB_DRIVER=postgres');
        const pool = new Pool(this.buildPgPoolConfig(url, this.centralPoolMax, 'central'));
        pool.on('error', (err) => {
          console.error('[BRAVO DB Central Pool Error]', err.message);
        });
        const db = drizzlePg(pool, { schema: centralSchema });
        if (!this.skipBootDdl && !this.centralDdlReady) {
          await pool.query(CENTRAL_DDL_SQL);
          this.centralDdlReady = true;
        }
        const conn: CentralConnection = {
          db,
          execRaw: async (sql: string) => {
            await pool.query(sql);
          },
          queryRaw: async <T = Record<string, unknown>>(sql: string, params?: unknown[]) => {
            const r = await pool.query(sql, params);
            return r.rows as T[];
          },
          close: async () => {
            await pool.end();
          },
        };
        this.centralConn = conn;
        return conn;
      }

      const dir = path.join(this.dataDir, 'pg', 'central');
      fs.mkdirSync(dir, { recursive: true });
      const client = new PGlite(dir);
      await client.waitReady;
      if (!this.skipBootDdl && !this.centralDdlReady) {
        await client.exec(CENTRAL_DDL_SQL);
        this.centralDdlReady = true;
      }
      const db = drizzlePglite(client, { schema: centralSchema });
      const conn: CentralConnection = {
        db,
        execRaw: async (sql: string) => {
          await client.exec(sql);
        },
        queryRaw: async <T = Record<string, unknown>>(sql: string, params?: unknown[]) => {
          const r = await client.query(sql, params);
          return r.rows as T[];
        },
        close: async () => {
          await client.close();
        },
      };
      this.centralConn = conn;
      return conn;
    })();

    try {
      return await this.centralInitPromise;
    } finally {
      this.centralInitPromise = null;
    }
  }

  /**
   * Opens (and optionally initializes) a physically separate PostgreSQL database
   * dedicated exclusively to one tenant, containing ONLY schema `public`.
   * Backed by bounded LRU + idle-TTL eviction so RAM and DB connections stay capped
   * even across thousands of isolated SaaS tenant databases.
   */
  public async getTenant(rawSlug: string, options?: { createIfMissing?: boolean }): Promise<TenantConnection> {
    const slug = validateTenantSlug(rawSlug);
    const existing = this.tenantEntries.get(slug);
    if (existing && !existing.closing) {
      this.cacheHits += 1;
      this.touchEntry(existing);
      return existing.conn;
    }

    const inflight = this.tenantInitPromises.get(slug);
    if (inflight) return inflight;

    const p = (async () => {
      // Wait for any in-progress eviction close of this exact tenant (prevents PGlite file-lock races)
      const pendingClose = this.closingPromises.get(slug);
      if (pendingClose) {
        await pendingClose;
      }

      // Free an LRU slot before allocating a new WASM instance or PG Pool
      await this.enforceCapacity(slug);

      const dbName = `bravo_tenant_${slug.replace(/-/g, '_')}`;
      const needsDdl = !this.skipBootDdl && !this.ddlInitializedTenants.has(slug);

      if (this.driver === 'postgres') {
        const tmpl = process.env.TENANT_DATABASE_URL_TEMPLATE;
        if (!tmpl) throw new Error('TENANT_DATABASE_URL_TEMPLATE is required when BRAVO_DB_DRIVER=postgres');
        const connStr = tmpl.replace('{slug}', slug.replace(/-/g, '_'));
        const pool = new Pool(this.buildPgPoolConfig(connStr, this.tenantPoolMax, slug));
        pool.on('error', (err) => {
          console.error(`[BRAVO DB Tenant Pool Error:${slug}]`, err.message);
        });
        if (needsDdl) {
          await pool.query(TENANT_DDL_SQL);
          this.ddlInitializedTenants.add(slug);
        } else if (this.ddlInitializedTenants.has(slug)) {
          this.ddlSkippedReopens += 1;
        }
        const db = drizzlePg(pool, { schema: tenantSchema });
        const entry = this.wrapTenantConnection(
          slug,
          dbName,
          db,
          async (sql: string) => {
            await pool.query(sql);
          },
          async <T = Record<string, unknown>>(sql: string, params?: unknown[]) => {
            const r = await pool.query(sql, params);
            return r.rows as T[];
          },
          async () => {
            await pool.end();
          }
        );
        if (needsDdl) {
          await this.ensureInitialMigrationRecord(entry.conn);
        }
        this.tenantEntries.set(slug, entry);
        this.totalOpens += 1;
        return entry.conn;
      }

      const dir = path.join(this.dataDir, 'pg', 'tenants', slug);
      if (!options?.createIfMissing && !fs.existsSync(dir)) {
        throw new TenantIsolationError(`Tenant database for '${slug}' does not exist.`);
      }
      fs.mkdirSync(dir, { recursive: true });
      const client = new PGlite(dir);
      await client.waitReady;
      if (needsDdl) {
        await client.exec(TENANT_DDL_SQL);
        this.ddlInitializedTenants.add(slug);
      } else if (this.ddlInitializedTenants.has(slug)) {
        this.ddlSkippedReopens += 1;
      }
      const db = drizzlePglite(client, { schema: tenantSchema });
      const entry = this.wrapTenantConnection(
        slug,
        dbName,
        db,
        async (sql: string) => {
          await client.exec(sql);
        },
        async <T = Record<string, unknown>>(sql: string, params?: unknown[]) => {
          const r = await client.query(sql, params);
          return r.rows as T[];
        },
        async () => {
          await client.close();
        }
      );
      if (needsDdl) {
        await this.ensureInitialMigrationRecord(entry.conn);
      }
      this.tenantEntries.set(slug, entry);
      this.totalOpens += 1;
      return entry.conn;
    })();

    this.tenantInitPromises.set(slug, p);
    try {
      return await p;
    } finally {
      this.tenantInitPromises.delete(slug);
    }
  }

  private async ensureInitialMigrationRecord(conn: TenantConnection): Promise<void> {
    const m1 = TENANT_MIGRATIONS[0];
    const existing = await conn.queryRaw<{ version: number }>(
      'SELECT version FROM public.schema_migrations WHERE version = $1',
      [m1.version]
    );
    if (existing.length === 0) {
      await conn.queryRaw(
        'INSERT INTO public.schema_migrations (version, name, checksum) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING',
        [m1.version, m1.name, sha256Hex(m1.sql)]
      );
    }
  }

  /**
   * Lists non-system PostgreSQL schemas inside a tenant database.
   * Used by isolation tests to verify ONLY `public` exists (zero per-user schemas).
   */
  public async listTenantSchemas(slug: string): Promise<string[]> {
    const conn = await this.getTenant(slug);
    const rows = await conn.queryRaw<{ schema_name: string }>(
      `SELECT schema_name FROM information_schema.schemata
       WHERE schema_name NOT LIKE 'pg_%' AND schema_name <> 'information_schema'
       ORDER BY schema_name`
    );
    return rows.map((r) => r.schema_name);
  }

  public async runTenantMigrations(
    slug: string,
    targetVersion: number,
    preMigrationBackupId: string
  ): Promise<{ applied: number[]; currentVersion: number }> {
    const conn = await this.getTenant(slug);
    const rows = await conn.queryRaw<{ version: number }>(
      'SELECT version FROM public.schema_migrations ORDER BY version ASC'
    );
    const appliedSet = new Set(rows.map((r) => Number(r.version)));
    const newlyApplied: number[] = [];

    for (const step of TENANT_MIGRATIONS) {
      if (step.version <= targetVersion && !appliedSet.has(step.version)) {
        await conn.execRaw(step.sql);
        await conn.queryRaw(
          'INSERT INTO public.schema_migrations (version, name, checksum, backup_id) VALUES ($1, $2, $3, $4)',
          [step.version, step.name, sha256Hex(step.sql), preMigrationBackupId]
        );
        newlyApplied.push(step.version);
        appliedSet.add(step.version);
      }
    }

    const currentVersion = Math.max(1, ...Array.from(appliedSet));
    return { applied: newlyApplied, currentVersion };
  }

  public async closeAll(): Promise<void> {
    if (this.sweepTimer) {
      clearInterval(this.sweepTimer);
      this.sweepTimer = null;
    }
    if (this.tenantInitPromises.size > 0) {
      await Promise.allSettled(Array.from(this.tenantInitPromises.values()));
    }
    const closes: Promise<void>[] = [];
    for (const entry of Array.from(this.tenantEntries.values())) {
      entry.closing = true;
      this.tenantEntries.delete(entry.slug);
      closes.push(entry.rawClose().catch(() => undefined));
    }
    if (this.closingPromises.size > 0) {
      closes.push(...Array.from(this.closingPromises.values()));
    }
    await Promise.allSettled(closes);
    this.closingPromises.clear();
    if (this.centralConn) {
      await this.centralConn.close();
      this.centralConn = null;
    }
  }
}

const g = globalThis as unknown as { __bravoDbManager?: MultiTenantDbManager };

export function getDbManager(): MultiTenantDbManager {
  if (!g.__bravoDbManager) {
    g.__bravoDbManager = new MultiTenantDbManager();
  }
  return g.__bravoDbManager;
}

export async function closeGlobalDbManager(): Promise<void> {
  if (g.__bravoDbManager) {
    await g.__bravoDbManager.closeAll();
    g.__bravoDbManager = undefined;
  }
}
