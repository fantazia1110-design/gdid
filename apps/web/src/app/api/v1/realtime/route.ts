import { NextRequest, NextResponse } from 'next/server';
import {
  getRealtimeBusStats,
  getTenantPresence,
  publishRealtimeEvent,
  subscribeTenantRealtime,
  verifySession,
  type RealtimeEvent,
} from '@bravo/services';
import {
  DEVICE_HEADER_NAME,
  ensureBootstrapped,
  extractDepartmentScope,
  extractToken,
  requireAuth,
  withApi,
} from '@/lib/api-helpers';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/**
 * GET /api/v1/realtime
 * - `?mode=status` returns JSON snapshot of live connected company devices & recent events.
 * - Default returns a strictly tenant-isolated Server-Sent Events (SSE) stream for live updates.
 *   Auth is accepted via header (`x-bravo-session` / `Authorization: Bearer`), HttpOnly cookie,
 *   or `?token=` (for native browser `EventSource` in iframe/LAN contexts).
 */
export async function GET(req: NextRequest) {
  await ensureBootstrapped();

  const token = extractToken(req) || req.nextUrl.searchParams.get('token')?.trim() || null;
  if (!token) {
    return NextResponse.json(
      { error: { code: 'UNAUTHORIZED', message: 'Authentication required for real-time stream.' } },
      { status: 401 }
    );
  }

  const session = await verifySession(token);
  if (!session) {
    return NextResponse.json(
      { error: { code: 'UNAUTHORIZED', message: 'Session expired or revoked.' } },
      { status: 401 }
    );
  }

  const mode = req.nextUrl.searchParams.get('mode');
  if (mode === 'status') {
    return NextResponse.json({
      tenantSlug: session.tenantSlug,
      presence: getTenantPresence(session.tenantSlug),
      bus: getRealtimeBusStats(),
      timestamp: new Date().toISOString(),
    });
  }

  const deviceId =
    req.headers.get(DEVICE_HEADER_NAME)?.trim() ||
    req.nextUrl.searchParams.get('device')?.trim() ||
    session.deviceId ||
    'web';
  const department = extractDepartmentScope(req) ?? null;
  const lastEventHeader = req.headers.get('last-event-id') || req.nextUrl.searchParams.get('sinceId');
  const sinceId = lastEventHeader ? Number(lastEventHeader) : 0;

  const encoder = new TextEncoder();
  let cleanup: (() => void) | null = null;
  let heartbeat: ReturnType<typeof setInterval> | null = null;

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      let closed = false;
      const safeEnqueue = (chunk: string) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(chunk));
        } catch {
          closed = true;
          cleanup?.();
        }
      };

      const formatEvent = (ev: RealtimeEvent) =>
        `id: ${ev.id}\nevent: ${ev.type}\ndata: ${JSON.stringify(ev)}\n\n`;

      try {
        const sub = subscribeTenantRealtime(
          {
            tenantSlug: session.tenantSlug,
            userId: session.userId,
            fullName: session.fullName,
            deviceId,
            department,
            sinceId: Number.isFinite(sinceId) ? sinceId : 0,
          },
          (ev) => {
            safeEnqueue(formatEvent(ev));
          }
        );

        cleanup = () => {
          if (heartbeat) {
            clearInterval(heartbeat);
            heartbeat = null;
          }
          sub.unsubscribe();
          if (!closed) {
            closed = true;
            try {
              controller.close();
            } catch {
              // already closed
            }
          }
        };

        // Initial handshake event + retry interval
        safeEnqueue(`retry: 3000\n`);
        safeEnqueue(
          `event: ready\ndata: ${JSON.stringify({
            clientId: sub.clientId,
            tenantSlug: session.tenantSlug,
            peersCount: sub.peersCount,
            connectedAt: new Date().toISOString(),
          })}\n\n`
        );

        // Replay any missed events after temporary reconnect
        for (const missed of sub.replayed) {
          safeEnqueue(formatEvent(missed));
        }

        // Keep-alive heartbeat (every 25s) prevents proxy / NAT idle timeouts
        heartbeat = setInterval(() => {
          safeEnqueue(`: keepalive ${Date.now()}\n\n`);
        }, 25_000);
        if (typeof heartbeat.unref === 'function') heartbeat.unref();

        req.signal.addEventListener('abort', () => {
          cleanup?.();
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unable to start stream';
        safeEnqueue(`event: error\ndata: ${JSON.stringify({ message: msg })}\n\n`);
        closed = true;
        try {
          controller.close();
        } catch {
          // ignore
        }
      }
    },
    cancel() {
      cleanup?.();
    },
  });

  return new NextResponse(stream, {
    status: 200,
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-store, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    },
  });
}

/**
 * POST /api/v1/realtime — sends a tenant-scoped live test broadcast (verifies instant LAN/online delivery across tabs/devices).
 */
export const POST = withApi(async (req) => {
  const ctx = await requireAuth(req);
  const body = await req.json().catch(() => ({}));
  const customMsg = typeof body?.message === 'string' ? body.message.trim().slice(0, 140) : '';
  const ev = publishRealtimeEvent({
    tenantSlug: ctx.tenantSlug,
    type: 'test',
    module: 'realtime',
    department: extractDepartmentScope(req) ?? null,
    actorUserId: ctx.userId,
    actorName: ctx.fullName,
    deviceId: ctx.deviceId,
    summaryAr: customMsg || `إشارة اختبار لحظية من ${ctx.fullName} — البث يعمل بنجاح`,
    summaryEn: customMsg || `Live broadcast ping from ${ctx.fullName}`,
  });
  return NextResponse.json({
    ok: true,
    event: ev,
    presence: getTenantPresence(ctx.tenantSlug),
  });
});
