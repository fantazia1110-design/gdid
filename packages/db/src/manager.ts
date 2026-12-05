import fs from 'node:fs';
import path from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { drizzle as drizzlePglite, type PgliteDatabase } from 'drizzle-orm/pglite';
import { Pool } from 'pg';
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

export class TenantIsolationError extends Error {
  public readonly statusCode = 403;
  public readonly code = 'TENANT_ISOLATION_VIOLATION';
  constructor(message: string) {
    super(message);
    this.name = 'TenantIsolationError';
  }
}

const SLUG_REGEX = /^[a-z0-9][a-z0-9-]{0,47}$/;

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

export class MultiTenantDbManager {
  private readonly driver: 'pglite' | 'postgres';
  private readonly dataDir: string;
  private centralConn: CentralConnection | null = null;
  private centralInitPromise: Promise<CentralConnection> | null = null;
  private tenantConns = new Map<string, TenantConnection>();
  private tenantInitPromises = new Map<string, Promise<TenantConnection>>();

  constructor(options?: { driver?: 'pglite' | 'postgres'; dataDir?: string }) {
    this.driver =
      options?.driver ??
      (process.env.BRAVO_DB_DRIVER === 'postgres' ? 'postgres' : 'pglite');
    this.dataDir = options?.dataDir ?? getDataDir();
  }

  public getBaseDataDir(): string {
    return this.dataDir;
  }

  public getDriver(): 'pglite' | 'postgres' {
    return this.driver;
  }

  public async getCentral(): Promise<CentralConnection> {
    if (this.centralConn) return this.centralConn;
    if (this.centralInitPromise) return this.centralInitPromise;

    this.centralInitPromise = (async () => {
      if (this.driver === 'postgres') {
        const url = process.env.CENTRAL_DATABASE_URL;
        if (!url) throw new Error('CENTRAL_DATABASE_URL is required when BRAVO_DB_DRIVER=postgres');
        const pool = new Pool({ connectionString: url, max: 15 });
        const db = drizzlePg(pool, { schema: centralSchema });
        await pool.query(CENTRAL_DDL_SQL);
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
      await client.exec(CENTRAL_DDL_SQL);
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
   */
  public async getTenant(rawSlug: string, options?: { createIfMissing?: boolean }): Promise<TenantConnection> {
    const slug = validateTenantSlug(rawSlug);
    const existing = this.tenantConns.get(slug);
    if (existing) return existing;

    const inflight = this.tenantInitPromises.get(slug);
    if (inflight) return inflight;

    const p = (async () => {
      const dbName = `bravo_tenant_${slug.replace(/-/g, '_')}`;

      if (this.driver === 'postgres') {
        const tmpl = process.env.TENANT_DATABASE_URL_TEMPLATE;
        if (!tmpl) throw new Error('TENANT_DATABASE_URL_TEMPLATE is required when BRAVO_DB_DRIVER=postgres');
        const connStr = tmpl.replace('{slug}', slug.replace(/-/g, '_'));
        const pool = new Pool({ connectionString: connStr, max: 10 });
        await pool.query(TENANT_DDL_SQL);
        const db = drizzlePg(pool, { schema: tenantSchema });
        const conn: TenantConnection = {
          tenantSlug: slug,
          dbName,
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
        await this.ensureInitialMigrationRecord(conn);
        this.tenantConns.set(slug, conn);
        return conn;
      }

      const dir = path.join(this.dataDir, 'pg', 'tenants', slug);
      if (!options?.createIfMissing && !fs.existsSync(dir)) {
        throw new TenantIsolationError(`Tenant database for '${slug}' does not exist.`);
      }
      fs.mkdirSync(dir, { recursive: true });
      const client = new PGlite(dir);
      await client.waitReady;
      await client.exec(TENANT_DDL_SQL);
      const db = drizzlePglite(client, { schema: tenantSchema });
      const conn: TenantConnection = {
        tenantSlug: slug,
        dbName,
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
      await this.ensureInitialMigrationRecord(conn);
      this.tenantConns.set(slug, conn);
      return conn;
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
    for (const [slug, conn] of this.tenantConns.entries()) {
      await conn.close();
      this.tenantConns.delete(slug);
    }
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
