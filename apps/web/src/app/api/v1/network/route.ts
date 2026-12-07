import { NextResponse } from 'next/server';
import {
  exportEncryptedSyncBundle,
  getNetworkHubInfo,
  getRealtimeBusStats,
  getTenantPresence,
  importEncryptedSyncBundle,
  saveNetworkHubConfig,
} from '@bravo/services';
import { requireAuth, withApi } from '@/lib/api-helpers';

export const GET = withApi(async (req) => {
  const ctx = await requireAuth(req);
  const hostHeader = req.headers.get('x-forwarded-host') || req.headers.get('host') || '';
  const protoHeader = req.headers.get('x-forwarded-proto') || req.nextUrl.protocol.replace(':', '') || 'http';
  const origin = hostHeader ? `${protoHeader}://${hostHeader}` : req.nextUrl.origin;
  const portMatch = hostHeader.match(/:(\d+)$/);
  const port = portMatch ? Number(portMatch[1]) : Number(process.env.PORT || 3000);

  const info = await getNetworkHubInfo(ctx, { origin, host: hostHeader, port });
  return NextResponse.json({
    ...info,
    presence: getTenantPresence(ctx.tenantSlug),
    realtimeStats: getRealtimeBusStats(),
  });
});

export const POST = withApi(async (req) => {
  const ctx = await requireAuth(req);
  const body = await req.json();
  const action = String(body?.action || 'save_config');

  if (action === 'export_bundle') {
    const bundle = await exportEncryptedSyncBundle(ctx, {
      sinceIso: body?.sinceIso ?? null,
      passphrase: body?.passphrase ?? null,
      branchCode: body?.branchCode ?? null,
    });
    return NextResponse.json({ bundle });
  }

  if (action === 'import_bundle') {
    const result = await importEncryptedSyncBundle(ctx, body?.bundle, {
      passphrase: body?.passphrase ?? null,
    });
    return NextResponse.json({ ok: true, result });
  }

  const saved = await saveNetworkHubConfig(ctx, {
    mode: body?.mode,
    branchCode: body?.branchCode,
    branchName: body?.branchName,
    remoteTunnelUrl: body?.remoteTunnelUrl,
    byoDbProvider: body?.byoDbProvider,
    byoDbHostHint: body?.byoDbHostHint,
    autoRealtimeRefresh: body?.autoRealtimeRefresh,
  });
  return NextResponse.json({ ok: true, config: saved });
});
