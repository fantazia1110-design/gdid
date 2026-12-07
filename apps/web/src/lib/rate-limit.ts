import net from 'node:net';
import tls from 'node:tls';
import type { NextRequest } from 'next/server';

export interface RateLimitResult {
  allowed: boolean;
  limit: number;
  remaining: number;
  resetAt: number;
  retryAfterSec: number;
  backend: 'memory' | 'redis' | 'redis-rest';
}

export interface RateLimitStore {
  readonly backend: 'memory' | 'redis' | 'redis-rest';
  increment(key: string, windowMs: number, limit: number): Promise<RateLimitResult>;
  getStats(): { backend: string; keys?: number; maxKeys?: number };
}

function readRlEnvInt(name: string, fallback: number, min: number, max: number): number {
  const raw = process.env[name];
  if (!raw) return fallback;
  const n = Number.parseInt(raw, 10);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

/**
 * Bounded LRU + TTL in-memory sliding/fixed-window rate-limit store.
 * Prunes ONLY expired buckets (never wipes active buckets on size pressure).
 */
export class MemoryRateLimitStore implements RateLimitStore {
  public readonly backend = 'memory' as const;
  private readonly buckets = new Map<string, { count: number; resetAt: number }>();
  private readonly maxKeys: number;

  constructor(maxKeys = 50_000) {
    this.maxKeys = Math.max(1_000, maxKeys);
  }

  private prune(now: number): void {
    // 1. Delete expired buckets first
    for (const [k, entry] of this.buckets.entries()) {
      if (entry.resetAt <= now) {
        this.buckets.delete(k);
      }
      if (this.buckets.size < Math.floor(this.maxKeys * 0.85)) return;
    }
    // 2. If still above limit under DDoS flood, evict oldest ~10% (LRU) instead of clearing all
    if (this.buckets.size >= this.maxKeys) {
      const targetEvict = Math.max(100, Math.floor(this.maxKeys * 0.1));
      let evicted = 0;
      for (const k of this.buckets.keys()) {
        this.buckets.delete(k);
        evicted += 1;
        if (evicted >= targetEvict) break;
      }
    }
  }

  public async increment(key: string, windowMs: number, limit: number): Promise<RateLimitResult> {
    const now = Date.now();
    const existing = this.buckets.get(key);
    if (!existing || existing.resetAt <= now) {
      if (this.buckets.size >= this.maxKeys) {
        this.prune(now);
      }
      const resetAt = now + windowMs;
      this.buckets.set(key, { count: 1, resetAt });
      return {
        allowed: true,
        limit,
        remaining: Math.max(0, limit - 1),
        resetAt,
        retryAfterSec: Math.max(1, Math.ceil(windowMs / 1000)),
        backend: this.backend,
      };
    }

    existing.count += 1;
    // Refresh insertion order for LRU
    this.buckets.delete(key);
    this.buckets.set(key, existing);

    const remaining = Math.max(0, limit - existing.count);
    const retryAfterSec = Math.max(1, Math.ceil((existing.resetAt - now) / 1000));
    return {
      allowed: existing.count <= limit,
      limit,
      remaining,
      resetAt: existing.resetAt,
      retryAfterSec,
      backend: this.backend,
    };
  }

  public getStats() {
    return { backend: this.backend, keys: this.buckets.size, maxKeys: this.maxKeys };
  }
}

/**
 * Zero-dependency Upstash / HTTP Redis REST rate-limit store for multi-node SaaS deployments.
 * Enabled automatically when `BRAVO_REDIS_REST_URL` and `BRAVO_REDIS_REST_TOKEN` are set.
 */
class RedisRestRateLimitStore implements RateLimitStore {
  public readonly backend = 'redis-rest' as const;
  private readonly url: string;
  private readonly token: string;
  private readonly fallback: MemoryRateLimitStore;

  constructor(url: string, token: string, fallback: MemoryRateLimitStore) {
    this.url = url.replace(/\/+$/, '');
    this.token = token;
    this.fallback = fallback;
  }

  public async increment(key: string, windowMs: number, limit: number): Promise<RateLimitResult> {
    const now = Date.now();
    const winKey = `bravo:rl:${key}:${Math.floor(now / windowMs)}`;
    const resetAt = (Math.floor(now / windowMs) + 1) * windowMs;
    const ttlSec = Math.max(2, Math.ceil(windowMs / 1000) + 1);
    try {
      const resp = await fetch(`${this.url}/pipeline`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${this.token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify([
          ['INCR', winKey],
          ['EXPIRE', winKey, String(ttlSec), 'NX'],
        ]),
        signal: AbortSignal.timeout(1500),
      });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const data = (await resp.json()) as Array<{ result?: number }>;
      const count = Number(data?.[0]?.result ?? 1);
      return {
        allowed: count <= limit,
        limit,
        remaining: Math.max(0, limit - count),
        resetAt,
        retryAfterSec: Math.max(1, Math.ceil((resetAt - now) / 1000)),
        backend: this.backend,
      };
    } catch {
      return this.fallback.increment(key, windowMs, limit);
    }
  }

  public getStats() {
    return { backend: this.backend };
  }
}

/**
 * Minimal zero-dependency RESP2 TCP/TLS Redis client (`INCR` + `PEXPIRE`) for
 * horizontal multi-replica Docker / Kubernetes deployments using `BRAVO_REDIS_URL`.
 * Falls back gracefully to in-memory store if Redis is momentarily unreachable.
 */
class RedisTcpRateLimitStore implements RateLimitStore {
  public readonly backend = 'redis' as const;
  private readonly parsed: URL;
  private readonly fallback: MemoryRateLimitStore;

  constructor(redisUrl: string, fallback: MemoryRateLimitStore) {
    this.parsed = new URL(redisUrl);
    this.fallback = fallback;
  }

  private encodeCmd(parts: string[]): string {
    let out = `*${parts.length}\r\n`;
    for (const p of parts) {
      const buf = Buffer.from(p, 'utf8');
      out += `$${buf.length}\r\n${p}\r\n`;
    }
    return out;
  }

  private execIncr(winKey: string, ttlMs: number): Promise<number> {
    return new Promise((resolve, reject) => {
      const isTls = this.parsed.protocol === 'rediss:';
      const host = this.parsed.hostname || '127.0.0.1';
      const port = Number(this.parsed.port || 6379);
      const password = this.parsed.password ? decodeURIComponent(this.parsed.password) : null;
      const username = this.parsed.username ? decodeURIComponent(this.parsed.username) : null;
      const dbIdx = this.parsed.pathname?.replace('/', '').trim();

      const sock = isTls
        ? tls.connect({ host, port, servername: host, timeout: 1200 })
        : net.createConnection({ host, port, timeout: 1200 });

      let raw = '';
      let expectedReplies = 2; // INCR + PEXPIRE
      let payload = '';
      if (password) {
        payload += username
          ? this.encodeCmd(['AUTH', username, password])
          : this.encodeCmd(['AUTH', password]);
        expectedReplies += 1;
      }
      if (dbIdx && /^\d+$/.test(dbIdx) && dbIdx !== '0') {
        payload += this.encodeCmd(['SELECT', dbIdx]);
        expectedReplies += 1;
      }
      payload += this.encodeCmd(['INCR', winKey]);
      payload += this.encodeCmd(['PEXPIRE', winKey, String(ttlMs)]);

      const done = (err: Error | null, count?: number) => {
        sock.removeAllListeners();
        sock.destroy();
        if (err) reject(err);
        else resolve(count ?? 1);
      };

      sock.setTimeout(1200, () => done(new Error('Redis timeout')));
      sock.on('error', (err) => done(err));
      sock.on('connect', () => {
        sock.write(payload);
      });
      sock.on('data', (chunk) => {
        raw += chunk.toString('utf8');
        const lines = raw.split('\r\n').filter((l) => l.length > 0);
        if (lines.length >= expectedReplies) {
          // Second-to-last reply is `:count` from INCR
          const incrLine = lines[lines.length - 2] ?? '';
          if (incrLine.startsWith(':')) {
            const count = Number.parseInt(incrLine.slice(1), 10);
            done(null, Number.isFinite(count) ? count : 1);
          } else {
            done(new Error(`Unexpected Redis reply: ${incrLine}`));
          }
        }
      });
    });
  }

  public async increment(key: string, windowMs: number, limit: number): Promise<RateLimitResult> {
    const now = Date.now();
    const winKey = `bravo:rl:${key}:${Math.floor(now / windowMs)}`;
    const resetAt = (Math.floor(now / windowMs) + 1) * windowMs;
    try {
      const count = await this.execIncr(winKey, windowMs + 2000);
      return {
        allowed: count <= limit,
        limit,
        remaining: Math.max(0, limit - count),
        resetAt,
        retryAfterSec: Math.max(1, Math.ceil((resetAt - now) / 1000)),
        backend: this.backend,
      };
    } catch {
      return this.fallback.increment(key, windowMs, limit);
    }
  }

  public getStats() {
    return { backend: this.backend };
  }
}

const gr = globalThis as unknown as { __bravoRateLimitStore?: RateLimitStore };

export function getRateLimitStore(): RateLimitStore {
  if (!gr.__bravoRateLimitStore) {
    const mem = new MemoryRateLimitStore(readRlEnvInt('BRAVO_RL_MAX_KEYS', 50_000, 1_000, 500_000));
    const restUrl = process.env.BRAVO_REDIS_REST_URL?.trim();
    const restToken = process.env.BRAVO_REDIS_REST_TOKEN?.trim();
    const redisUrl = process.env.BRAVO_REDIS_URL?.trim();
    if (restUrl && restToken) {
      gr.__bravoRateLimitStore = new RedisRestRateLimitStore(restUrl, restToken, mem);
    } else if (redisUrl && (redisUrl.startsWith('redis://') || redisUrl.startsWith('rediss://'))) {
      gr.__bravoRateLimitStore = new RedisTcpRateLimitStore(redisUrl, mem);
    } else {
      gr.__bravoRateLimitStore = mem;
    }
  }
  return gr.__bravoRateLimitStore;
}

/**
 * Extracts client IP safely, honoring `BRAVO_TRUST_PROXY` (default `1` for reverse proxies).
 */
export function getClientIp(req: NextRequest): string {
  const trustProxy = process.env.BRAVO_TRUST_PROXY !== '0';
  if (trustProxy) {
    const cf = req.headers.get('cf-connecting-ip')?.trim();
    if (cf) return cf.slice(0, 64);
    const xff = req.headers.get('x-forwarded-for');
    if (xff) {
      const first = xff.split(',')[0]?.trim();
      if (first) return first.slice(0, 64);
    }
    const real = req.headers.get('x-real-ip')?.trim();
    if (real) return real.slice(0, 64);
  }
  return 'local';
}

const WINDOW_MS = 60_000;

/**
 * High per-IP ceiling (default 3,000 req/min) so large factories & offices
 * sharing a single NAT IP (100+ simultaneous staff) never hit false `429` limits.
 */
export async function checkIpCeiling(req: NextRequest, customMaxPerMin?: number): Promise<RateLimitResult> {
  const limit = customMaxPerMin ?? readRlEnvInt('BRAVO_RL_IP_PER_MIN', 3_000, 60, 200_000);
  const ip = getClientIp(req);
  return getRateLimitStore().increment(`ip:${ip}`, WINDOW_MS, limit);
}

/**
 * Fair per-authenticated-user limit (`tenantSlug:userId`, default 360 req/min per user)
 * so one noisy user cannot throttle coworkers in the same factory.
 */
export async function checkUserRateLimit(
  tenantSlug: string,
  userId: string,
  customMaxPerMin?: number
): Promise<RateLimitResult> {
  const limit = customMaxPerMin ?? readRlEnvInt('BRAVO_RL_USER_PER_MIN', 360, 30, 50_000);
  return getRateLimitStore().increment(`usr:${tenantSlug}:${userId}`, WINDOW_MS, limit);
}

/**
 * Dual-bucket login protection:
 * 1) Generous per-IP ceiling (default 300 logins/min) for shift-start factory logins behind 1 NAT IP.
 * 2) Strict per-account+IP ceiling (default 25 attempts/min) to block credential brute forcing.
 */
export async function checkLoginRateLimit(
  req: NextRequest,
  email?: string | null
): Promise<RateLimitResult> {
  const ip = getClientIp(req);
  const ipLimit = readRlEnvInt('BRAVO_RL_LOGIN_IP_PER_MIN', 300, 10, 50_000);
  const ipRes = await getRateLimitStore().increment(`login_ip:${ip}`, WINDOW_MS, ipLimit);
  if (!ipRes.allowed) return ipRes;

  const cleanEmail = email?.trim().toLowerCase().slice(0, 120);
  if (cleanEmail) {
    const acctLimit = readRlEnvInt('BRAVO_RL_LOGIN_ACCOUNT_PER_MIN', 25, 3, 1_000);
    const acctRes = await getRateLimitStore().increment(`login_acct:${ip}:${cleanEmail}`, WINDOW_MS, acctLimit);
    if (!acctRes.allowed) return acctRes;
    return acctRes;
  }
  return ipRes;
}

export function applyRateLimitHeaders(res: Response, rl?: RateLimitResult | null): void {
  if (!rl) return;
  res.headers.set('X-RateLimit-Limit', String(rl.limit));
  res.headers.set('X-RateLimit-Remaining', String(rl.remaining));
  res.headers.set('X-RateLimit-Reset', String(Math.ceil(rl.resetAt / 1000)));
  if (!rl.allowed) {
    res.headers.set('Retry-After', String(rl.retryAfterSec));
  }
}

export function getRateLimiterStats() {
  return getRateLimitStore().getStats();
}
