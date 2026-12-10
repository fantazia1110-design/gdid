import { Client } from 'pg';
import { CENTRAL_DDL_SQL, TENANT_DDL_SQL } from './ddl';

export interface PostgresProbeResult {
  ok: boolean;
  latencyMs: number;
  host: string;
  database: string;
  sslActive: boolean;
  serverVersion: string | null;
  schemaApplied: 'none' | 'central' | 'tenant' | 'both';
  errorCode?: string;
  errorMessage?: string;
}

export function parseAndValidatePostgresUrl(rawUrl: string): {
  url: URL;
  hostHint: string;
  database: string;
  useSsl: boolean;
} {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) {
    throw new Error('EMPTY_DATABASE_URL: يرجى إدخال رابط اتصال PostgreSQL.');
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error('INVALID_DATABASE_URL: صيغة رابط PostgreSQL غير صحيحة. مثال: postgresql://user:pass@host:5432/dbname?sslmode=require');
  }
  if (parsed.protocol !== 'postgres:' && parsed.protocol !== 'postgresql:') {
    throw new Error('INVALID_PROTOCOL: يُسمح فقط بروابط postgres:// أو postgresql://.');
  }
  if (!parsed.hostname) {
    throw new Error('MISSING_HOST: رابط الاتصال لا يحتوي على عنوان الخادم (host).');
  }
  const database = parsed.pathname.replace(/^\//, '') || 'postgres';
  const portPart = parsed.port ? `:${parsed.port}` : '';
  const hostHint = `${parsed.hostname}${portPart}/${database}`;
  const sslMode = (parsed.searchParams.get('sslmode') || '').toLowerCase();
  const isLocal =
    parsed.hostname === 'localhost' ||
    parsed.hostname === '127.0.0.1' ||
    parsed.hostname === '::1';
  const useSsl =
    sslMode === 'disable'
      ? false
      : sslMode === 'require' ||
          sslMode === 'verify-ca' ||
          sslMode === 'verify-full' ||
          sslMode === 'prefer' ||
          !isLocal;

  return { url: parsed, hostHint, database, useSsl };
}

/**
 * Tests connectivity to a customer-supplied (BYO) PostgreSQL database (Neon / Supabase / Aiven / Self-hosted)
 * with a strict short timeout, and optionally bootstraps the Bravo ERP schema.
 * Never returns credentials or passwords in the result object.
 */
export async function testAndInitPostgresConnection(
  rawUrl: string,
  opts?: {
    timeoutMs?: number;
    initSchema?: 'none' | 'central' | 'tenant' | 'both';
  }
): Promise<PostgresProbeResult> {
  const t0 = performance.now();
  let host = '';
  let database = 'postgres';
  let useSsl = false;
  try {
    const info = parseAndValidatePostgresUrl(rawUrl);
    host = info.hostHint;
    database = info.database;
    useSsl = info.useSsl;
  } catch (err) {
    return {
      ok: false,
      latencyMs: Math.round(performance.now() - t0),
      host: '',
      database: '',
      sslActive: false,
      serverVersion: null,
      schemaApplied: 'none',
      errorCode: 'INVALID_URL',
      errorMessage: err instanceof Error ? err.message : 'Invalid PostgreSQL URL',
    };
  }

  const timeoutMs = Math.max(1000, Math.min(15_000, opts?.timeoutMs ?? 5000));
  const client = new Client({
    connectionString: rawUrl.trim(),
    connectionTimeoutMillis: timeoutMs,
    statement_timeout: timeoutMs * 2,
    ssl: useSsl ? { rejectUnauthorized: false } : undefined,
  });

  try {
    await client.connect();
    const res = await client.query<{ v: string; db: string }>('SELECT version() AS v, current_database() AS db');
    const verRaw = res.rows[0]?.v ?? null;
    const shortVer = verRaw ? verRaw.split(',')[0] : null;
    const initMode = opts?.initSchema ?? 'none';

    if (initMode === 'central' || initMode === 'both') {
      await client.query(CENTRAL_DDL_SQL);
    }
    if (initMode === 'tenant' || initMode === 'both') {
      await client.query(TENANT_DDL_SQL);
    }

    return {
      ok: true,
      latencyMs: Math.round(performance.now() - t0),
      host,
      database: res.rows[0]?.db || database,
      sslActive: useSsl,
      serverVersion: shortVer,
      schemaApplied: initMode,
    };
  } catch (err) {
    const e = err as { code?: string; message?: string };
    // Never leak connection string credentials inside error message
    const safeMsg = String(e?.message || 'تعذر الاتصال بخادم قاعدة البيانات').replace(/\/\/[^@]+@/g, '//***@');
    let hintAr = safeMsg;
    if (e?.code === '28P01' || /password authentication failed/i.test(safeMsg)) {
      hintAr = 'كلمة المرور أو اسم المستخدم غير صحيح (28P01). راجع الرابط من لوحة Neon أو Supabase.';
    } else if (e?.code === 'ENOTFOUND' || e?.code === 'EAI_AGAIN') {
      hintAr = `تعذر الوصول إلى العنوان (${host.split('/')[0]}). تأكد من الاتصال بالإنترنت وصحة اسم الخادم.`;
    } else if (e?.code === 'ECONNREFUSED') {
      hintAr = 'تم رفض الاتصال على المنفذ المحدد. تأكد أن خادم PostgreSQL يعمل وأن المنفذ مفتوح.';
    } else if (/timeout/i.test(safeMsg)) {
      hintAr = `انتهت مهلة الاتصال (${timeoutMs}ms). تأكد من إعدادات الشبكة و SSL.`;
    }
    return {
      ok: false,
      latencyMs: Math.round(performance.now() - t0),
      host,
      database,
      sslActive: useSsl,
      serverVersion: null,
      schemaApplied: 'none',
      errorCode: e?.code || 'CONNECT_FAILED',
      errorMessage: hintAr,
    };
  } finally {
    await client.end().catch(() => undefined);
  }
}
