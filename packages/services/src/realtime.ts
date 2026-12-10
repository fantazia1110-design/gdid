import net from 'node:net';
import tls from 'node:tls';
import { randomToken } from '@bravo/core';

export type RealtimeEventType = 'mutation' | 'presence' | 'sync' | 'license' | 'test' | 'ping';

export interface RealtimeEvent {
  id: number;
  type: RealtimeEventType;
  tenantSlug: string;
  module: string;
  method?: string;
  department?: string | null;
  actorUserId?: string;
  actorName?: string;
  deviceId?: string | null;
  summaryAr?: string;
  summaryEn?: string;
  at: string;
  peersCount: number;
  originNodeId?: string;
}

export interface RealtimePeerInfo {
  clientId: string;
  userId: string;
  fullName: string;
  deviceId: string;
  department: string | null;
  connectedAt: string;
}

interface RealtimeSubscriber extends RealtimePeerInfo {
  tenantSlug: string;
  send: (event: RealtimeEvent) => void;
}

interface RealtimeBusState {
  nodeId: string;
  seq: number;
  totalPublished: number;
  totalDelivered: number;
  tenants: Map<string, Map<string, RealtimeSubscriber>>;
  history: Map<string, RealtimeEvent[]>;
  redisBridgeStarted: boolean;
  redisBridgeActive: boolean;
  redisPublishErrorCount: number;
}

const MAX_SUBSCRIBERS_PER_TENANT = Number(process.env.BRAVO_REALTIME_MAX_PER_TENANT || 500);
const MAX_TOTAL_SUBSCRIBERS = Number(process.env.BRAVO_REALTIME_MAX_TOTAL || 10000);
const MAX_HISTORY_PER_TENANT = 60;
const REDIS_CHANNEL = process.env.BRAVO_REALTIME_REDIS_CHANNEL || 'bravo:erp:realtime:v1';

const g = globalThis as unknown as { __bravoRealtimeBus?: RealtimeBusState };

function getBus(): RealtimeBusState {
  if (!g.__bravoRealtimeBus) {
    g.__bravoRealtimeBus = {
      nodeId: randomToken(6),
      seq: 0,
      totalPublished: 0,
      totalDelivered: 0,
      tenants: new Map(),
      history: new Map(),
      redisBridgeStarted: false,
      redisBridgeActive: false,
      redisPublishErrorCount: 0,
    };
  }
  return g.__bravoRealtimeBus;
}

const MODULE_LABELS: Record<string, { ar: string; en: string }> = {
  sales: { ar: 'المبيعات والفواتير', en: 'Sales & Invoices' },
  pos: { ar: 'نقطة البيع (POS)', en: 'Point of Sale' },
  inventory: { ar: 'المخزون والمستودعات', en: 'Inventory & Warehouses' },
  partners: { ar: 'العملاء والموردون', en: 'Partners (CRM)' },
  formulations: { ar: 'التركيبات والمعمل', en: 'Formulations' },
  costing: { ar: 'التكاليف والتسعير', en: 'Costing' },
  manufacturing: { ar: 'التصنيع وأوامر الإنتاج', en: 'Manufacturing' },
  qc: { ar: 'فحوصات الجودة (QC)', en: 'Quality Control' },
  purchasing: { ar: 'المشتريات', en: 'Purchasing' },
  accounting: { ar: 'المحاسبة والقيود', en: 'Accounting' },
  courses: { ar: 'الأكاديمية والدورات', en: 'Courses' },
  settings: { ar: 'الإعدادات', en: 'Settings' },
  users: { ar: 'المستخدمون والصلاحيات', en: 'Users & RBAC' },
  backups: { ar: 'النسخ الاحتياطي', en: 'Backups' },
  sync: { ar: 'المزامنة', en: 'Sync' },
  network: { ar: 'الشبكة والربط', en: 'Network' },
  licenses: { ar: 'التراخيص', en: 'Licenses' },
  media: { ar: 'الوسائط والصور', en: 'Media' },
  'control-plane': { ar: 'التحكم المركزي', en: 'Control Plane' },
  updates: { ar: 'التحديثات', en: 'Updates' },
};

export function inferRealtimeModule(pathname: string): string {
  const m = pathname.match(/^\/api\/v1\/([^/?#]+)/);
  return m ? m[1] : 'general';
}

function encodeRespCommand(args: string[]): string {
  let out = `*${args.length}\r\n`;
  for (const arg of args) {
    const buf = Buffer.from(arg, 'utf8');
    out += `$${buf.length}\r\n${arg}\r\n`;
  }
  return out;
}

function openRedisSocket(redisUrl: string): { socket: net.Socket | tls.TLSSocket; parsed: URL } {
  const parsed = new URL(redisUrl);
  const host = parsed.hostname || '127.0.0.1';
  const port = Number(parsed.port || (parsed.protocol === 'rediss:' ? 6380 : 6379));
  const socket =
    parsed.protocol === 'rediss:'
      ? tls.connect({ host, port, servername: host })
      : net.createConnection({ host, port });
  return { socket, parsed };
}

/**
 * Optional zero-dependency Redis RESP2 Pub/Sub bridge for multi-replica production deploys.
 * Completely skipped in zero-cost single-node LAN / local mode when BRAVO_REDIS_URL is unset.
 */
function ensureRedisBridge(): void {
  const bus = getBus();
  const redisUrl = process.env.BRAVO_REDIS_URL?.trim();
  if (!redisUrl || bus.redisBridgeStarted) return;
  bus.redisBridgeStarted = true;

  const connectSub = () => {
    try {
      const { socket, parsed } = openRedisSocket(redisUrl);
      let buffer = '';
      socket.on('connect', () => {
        if (parsed.password) {
          const authArgs = parsed.username
            ? ['AUTH', decodeURIComponent(parsed.username), decodeURIComponent(parsed.password)]
            : ['AUTH', decodeURIComponent(parsed.password)];
          socket.write(encodeRespCommand(authArgs));
        }
        socket.write(encodeRespCommand(['SUBSCRIBE', REDIS_CHANNEL]));
        bus.redisBridgeActive = true;
      });
      socket.on('data', (chunk) => {
        buffer += chunk.toString('utf8');
        // Extract JSON payloads embedded inside RESP2 message frames safely
        const lines = buffer.split('\r\n');
        buffer = lines.pop() ?? '';
        for (const line of lines) {
          if (!line.startsWith('{') || !line.endsWith('}')) continue;
          try {
            const ev = JSON.parse(line) as RealtimeEvent;
            if (ev && ev.tenantSlug && ev.originNodeId !== bus.nodeId) {
              deliverLocally(ev, false);
            }
          } catch {
            // ignore non-event payloads
          }
        }
      });
      const scheduleReconnect = () => {
        bus.redisBridgeActive = false;
        socket.destroy();
        if (process.env.BRAVO_REDIS_URL?.trim()) {
          const t = setTimeout(connectSub, 5000);
          if (typeof t.unref === 'function') t.unref();
        }
      };
      socket.on('error', scheduleReconnect);
      socket.on('close', scheduleReconnect);
      if (typeof socket.unref === 'function') socket.unref();
    } catch {
      bus.redisBridgeActive = false;
    }
  };
  connectSub();
}

function publishToRedisAsync(ev: RealtimeEvent): void {
  const redisUrl = process.env.BRAVO_REDIS_URL?.trim();
  if (!redisUrl) return;
  const bus = getBus();
  try {
    const { socket, parsed } = openRedisSocket(redisUrl);
    socket.setTimeout(1500);
    socket.on('connect', () => {
      if (parsed.password) {
        const authArgs = parsed.username
          ? ['AUTH', decodeURIComponent(parsed.username), decodeURIComponent(parsed.password)]
          : ['AUTH', decodeURIComponent(parsed.password)];
        socket.write(encodeRespCommand(authArgs));
      }
      socket.write(encodeRespCommand(['PUBLISH', REDIS_CHANNEL, JSON.stringify(ev)]));
      socket.end();
    });
    socket.on('error', () => {
      bus.redisPublishErrorCount += 1;
      socket.destroy();
    });
    socket.on('timeout', () => socket.destroy());
    if (typeof socket.unref === 'function') socket.unref();
  } catch {
    bus.redisPublishErrorCount += 1;
  }
}

function countTotalSubscribers(bus: RealtimeBusState): number {
  let total = 0;
  for (const m of bus.tenants.values()) total += m.size;
  return total;
}

function deliverLocally(ev: RealtimeEvent, recordHistory = true): number {
  const bus = getBus();
  const subs = bus.tenants.get(ev.tenantSlug);
  const peersCount = subs ? subs.size : 0;
  const payload: RealtimeEvent = { ...ev, peersCount };

  if (recordHistory && ev.type !== 'ping') {
    const list = bus.history.get(ev.tenantSlug) ?? [];
    list.push(payload);
    if (list.length > MAX_HISTORY_PER_TENANT) {
      list.splice(0, list.length - MAX_HISTORY_PER_TENANT);
    }
    bus.history.set(ev.tenantSlug, list);
  }

  if (!subs || subs.size === 0) return 0;

  let delivered = 0;
  const dead: string[] = [];
  for (const [clientId, sub] of subs.entries()) {
    try {
      sub.send(payload);
      delivered += 1;
    } catch {
      dead.push(clientId);
    }
  }
  for (const id of dead) {
    subs.delete(id);
  }
  if (subs.size === 0) {
    bus.tenants.delete(ev.tenantSlug);
  }
  bus.totalDelivered += delivered;
  return delivered;
}

export function publishRealtimeEvent(input: {
  tenantSlug: string;
  type?: RealtimeEventType;
  module: string;
  method?: string;
  department?: string | null;
  actorUserId?: string;
  actorName?: string;
  deviceId?: string | null;
  summaryAr?: string;
  summaryEn?: string;
}): RealtimeEvent {
  ensureRedisBridge();
  const bus = getBus();
  bus.seq += 1;
  bus.totalPublished += 1;

  const lbl = MODULE_LABELS[input.module] ?? { ar: input.module, en: input.module };
  const methodUpper = (input.method || '').toUpperCase();
  const verbAr =
    methodUpper === 'DELETE'
      ? 'حذف سجل في'
      : methodUpper === 'PATCH' || methodUpper === 'PUT'
        ? 'تعديل في'
        : 'تحديث جديد في';
  const verbEn =
    methodUpper === 'DELETE'
      ? 'Deleted record in'
      : methodUpper === 'PATCH' || methodUpper === 'PUT'
        ? 'Updated'
        : 'New update in';

  const peersCount = bus.tenants.get(input.tenantSlug)?.size ?? 0;
  const ev: RealtimeEvent = {
    id: bus.seq,
    type: input.type ?? 'mutation',
    tenantSlug: input.tenantSlug,
    module: input.module,
    method: methodUpper || undefined,
    department: input.department ?? null,
    actorUserId: input.actorUserId,
    actorName: input.actorName,
    deviceId: input.deviceId ?? null,
    summaryAr: input.summaryAr ?? `${verbAr} ${lbl.ar}${input.actorName ? ` — ${input.actorName}` : ''}`,
    summaryEn: input.summaryEn ?? `${verbEn} ${lbl.en}${input.actorName ? ` — ${input.actorName}` : ''}`,
    at: new Date().toISOString(),
    peersCount,
    originNodeId: bus.nodeId,
  };

  deliverLocally(ev, true);
  if (ev.type !== 'presence' && ev.type !== 'ping') {
    publishToRedisAsync(ev);
  }
  return ev;
}

export function subscribeTenantRealtime(
  params: {
    tenantSlug: string;
    userId: string;
    fullName: string;
    deviceId: string;
    department?: string | null;
    sinceId?: number;
  },
  send: (event: RealtimeEvent) => void
): { clientId: string; peersCount: number; replayed: RealtimeEvent[]; unsubscribe: () => void } {
  ensureRedisBridge();
  const bus = getBus();
  if (countTotalSubscribers(bus) >= MAX_TOTAL_SUBSCRIBERS) {
    throw new Error('REALTIME_CAPACITY_EXCEEDED: Too many active real-time streams on this node.');
  }
  let subs = bus.tenants.get(params.tenantSlug);
  if (!subs) {
    subs = new Map();
    bus.tenants.set(params.tenantSlug, subs);
  }
  if (subs.size >= MAX_SUBSCRIBERS_PER_TENANT) {
    // Evict oldest connection for this tenant to prevent zombie-tab starvation
    const oldestKey = subs.keys().next().value;
    if (oldestKey) subs.delete(oldestKey);
  }

  const clientId = `${params.deviceId || 'web'}-${randomToken(4)}`;
  const subscriber: RealtimeSubscriber = {
    clientId,
    tenantSlug: params.tenantSlug,
    userId: params.userId,
    fullName: params.fullName,
    deviceId: params.deviceId || 'web',
    department: params.department ?? null,
    connectedAt: new Date().toISOString(),
    send,
  };
  subs.set(clientId, subscriber);

  const hist = bus.history.get(params.tenantSlug) ?? [];
  const sinceId = typeof params.sinceId === 'number' && Number.isFinite(params.sinceId) ? params.sinceId : 0;
  const replayed = sinceId > 0 ? hist.filter((e) => e.id > sinceId && e.type !== 'presence') : [];

  // Notify peers of updated presence count
  publishRealtimeEvent({
    tenantSlug: params.tenantSlug,
    type: 'presence',
    module: 'realtime',
    actorUserId: params.userId,
    actorName: params.fullName,
    deviceId: params.deviceId,
    summaryAr: `انضم ${params.fullName} للبث اللحظي (${subs.size} متصل)`,
    summaryEn: `${params.fullName} connected (${subs.size} live)`,
  });

  let closed = false;
  const unsubscribe = () => {
    if (closed) return;
    closed = true;
    const current = bus.tenants.get(params.tenantSlug);
    if (!current) return;
    current.delete(clientId);
    const remaining = current.size;
    if (remaining === 0) {
      bus.tenants.delete(params.tenantSlug);
    } else {
      deliverLocally(
        {
          id: ++bus.seq,
          type: 'presence',
          tenantSlug: params.tenantSlug,
          module: 'realtime',
          actorUserId: params.userId,
          actorName: params.fullName,
          deviceId: params.deviceId,
          summaryAr: `غادر جهاز (${remaining} متصل الآن)`,
          summaryEn: `Peer disconnected (${remaining} live)`,
          at: new Date().toISOString(),
          peersCount: remaining,
          originNodeId: bus.nodeId,
        },
        false
      );
    }
  };

  return { clientId, peersCount: subs.size, replayed, unsubscribe };
}

export function getTenantPresence(tenantSlug: string): {
  peersCount: number;
  uniqueUsers: number;
  peers: RealtimePeerInfo[];
  recentEvents: RealtimeEvent[];
} {
  const bus = getBus();
  const subs = bus.tenants.get(tenantSlug);
  const peers: RealtimePeerInfo[] = subs
    ? Array.from(subs.values()).map((s) => ({
        clientId: s.clientId,
        userId: s.userId,
        fullName: s.fullName,
        deviceId: s.deviceId,
        department: s.department,
        connectedAt: s.connectedAt,
      }))
    : [];
  const uniqueUsers = new Set(peers.map((p) => p.userId)).size;
  const recentEvents = (bus.history.get(tenantSlug) ?? [])
    .filter((e) => e.type !== 'presence' && e.type !== 'ping')
    .slice(-15)
    .reverse();

  return {
    peersCount: peers.length,
    uniqueUsers,
    peers,
    recentEvents,
  };
}

export function getRealtimeBusStats() {
  const bus = getBus();
  return {
    nodeId: bus.nodeId,
    activeTenants: bus.tenants.size,
    activeConnections: countTotalSubscribers(bus),
    maxPerTenant: MAX_SUBSCRIBERS_PER_TENANT,
    maxTotal: MAX_TOTAL_SUBSCRIBERS,
    totalPublished: bus.totalPublished,
    totalDelivered: bus.totalDelivered,
    redisPubSubEnabled: Boolean(process.env.BRAVO_REDIS_URL?.trim()),
    redisBridgeActive: bus.redisBridgeActive,
  };
}

export function resetRealtimeBusForTests(): void {
  const bus = getBus();
  bus.tenants.clear();
  bus.history.clear();
  bus.seq = 0;
  bus.totalPublished = 0;
  bus.totalDelivered = 0;
}
