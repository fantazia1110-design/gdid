import { NextResponse } from 'next/server';
import {
  applyByoPostgresAuto,
  buildAutoLauncherScript,
  configureAutoFolderSync,
  exportEncryptedSyncBundle,
  getAllNetworkAutomationStatus,
  getNetworkHubInfo,
  getRealtimeBusStats,
  getTenantPresence,
  importEncryptedSyncBundle,
  installCloudflaredBinary,
  resetByoPostgresToLocal,
  runAutoFolderSyncOnce,
  saveNetworkHubConfig,
  startCloudflareTunnelAuto,
  startTailscaleServeAuto,
  stopCloudflareTunnelAuto,
  stopTailscaleServeAuto,
  testByoPostgresAuto,
} from '@bravo/services';
import { requireAuth, withApi } from '@/lib/api-helpers';

function resolveReqPort(req: { headers: Headers; nextUrl: URL }): { origin: string; host: string; port: number } {
  const hostHeader = req.headers.get('x-forwarded-host') || req.headers.get('host') || '';
  const protoHeader = req.headers.get('x-forwarded-proto') || req.nextUrl.protocol.replace(':', '') || 'http';
  const origin = hostHeader ? `${protoHeader}://${hostHeader}` : req.nextUrl.origin;
  const portMatch = hostHeader.match(/:(\d+)$/);
  const port = portMatch ? Number(portMatch[1]) : Number(process.env.PORT || 3000);
  return { origin, host: hostHeader, port };
}

export const GET = withApi(async (req) => {
  const ctx = await requireAuth(req);
  const { origin, host, port } = resolveReqPort(req);

  const info = await getNetworkHubInfo(ctx, { origin, host, port });
  const automation = await getAllNetworkAutomationStatus(ctx, port);
  return NextResponse.json({
    ...info,
    presence: getTenantPresence(ctx.tenantSlug),
    realtimeStats: getRealtimeBusStats(),
    automation,
  });
});

export const POST = withApi(async (req) => {
  const ctx = await requireAuth(req);
  const { port } = resolveReqPort(req);
  const body = await req.json();
  const action = String(body?.action || 'save_config');

  // --- Existing manual sync bundle & config actions ---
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

  // --- 1) Auto Cloudflare Tunnel ---
  if (action === 'install_cloudflare') {
    const res = await installCloudflaredBinary(ctx);
    return NextResponse.json({ ok: true, ...res });
  }

  if (action === 'start_cloudflare') {
    const status = await startCloudflareTunnelAuto(ctx, {
      port: Number(body?.port) || port,
      autoRestart: body?.autoRestart !== false,
      autoInstall: Boolean(body?.autoInstall),
    });
    return NextResponse.json({ ok: true, cloudflare: status });
  }

  if (action === 'stop_cloudflare') {
    const status = await stopCloudflareTunnelAuto(ctx);
    return NextResponse.json({ ok: true, cloudflare: status });
  }

  // --- 2) Auto Tailscale VPN ---
  if (action === 'start_tailscale') {
    const status = await startTailscaleServeAuto(ctx, Number(body?.port) || port);
    return NextResponse.json({ ok: true, tailscale: status });
  }

  if (action === 'stop_tailscale') {
    const status = await stopTailscaleServeAuto(ctx, Number(body?.port) || port);
    return NextResponse.json({ ok: true, tailscale: status });
  }

  // --- 3) Auto BYO PostgreSQL (Neon / Supabase / Aiven / Self-hosted) ---
  if (action === 'test_byo_db') {
    const probe = await testByoPostgresAuto(ctx, String(body?.connectionString || ''));
    return NextResponse.json({ ok: probe.ok, probe });
  }

  if (action === 'apply_byo_db') {
    const provider = ['supabase', 'neon', 'aiven', 'self_hosted'].includes(String(body?.provider))
      ? (body.provider as 'supabase' | 'neon' | 'aiven' | 'self_hosted')
      : 'neon';
    const out = await applyByoPostgresAuto(ctx, {
      provider,
      connectionString: String(body?.connectionString || ''),
      tenantTemplate: typeof body?.tenantTemplate === 'string' ? body.tenantTemplate : undefined,
      verifyFirst: body?.verifyFirst !== false,
      initSchema: Boolean(body?.initSchema),
    });
    return NextResponse.json({ ok: true, ...out });
  }

  if (action === 'reset_byo_db') {
    const status = await resetByoPostgresToLocal(ctx);
    return NextResponse.json({ ok: true, status });
  }

  // --- 4) Auto Encrypted Folder Sync (Google Drive / OneDrive / Dropbox / USB) ---
  if (action === 'configure_folder_sync') {
    const folderSync = await configureAutoFolderSync(ctx, {
      enabled: Boolean(body?.enabled),
      folderPath: typeof body?.folderPath === 'string' ? body.folderPath : undefined,
      intervalMinutes: body?.intervalMinutes !== undefined ? Number(body.intervalMinutes) : undefined,
      branchCode: typeof body?.branchCode === 'string' ? body.branchCode : undefined,
      autoExport: body?.autoExport !== undefined ? Boolean(body.autoExport) : undefined,
      autoImport: body?.autoImport !== undefined ? Boolean(body.autoImport) : undefined,
      passphrase: typeof body?.passphrase === 'string' ? body.passphrase : undefined,
      clearPassphrase: Boolean(body?.clearPassphrase),
      runImmediately: Boolean(body?.runImmediately),
    });
    return NextResponse.json({ ok: true, folderSync });
  }

  if (action === 'run_folder_sync_now') {
    const out = await runAutoFolderSyncOnce(ctx, {
      forceExport: Boolean(body?.forceExport),
      passphraseOverride: typeof body?.passphrase === 'string' ? body.passphrase : undefined,
    });
    return NextResponse.json({ ok: true, ...out });
  }

  // --- 5) Downloadable 1-click OS auto-launcher (.bat / .sh) ---
  if (action === 'build_launcher') {
    const tool = body?.tool === 'tailscale' ? 'tailscale' : 'cloudflare';
    const osKind = body?.osKind === 'unix' ? 'unix' : 'windows';
    const script = buildAutoLauncherScript({
      tool,
      osKind,
      port: Number(body?.port) || port,
      tenantSlug: ctx.tenantSlug,
      branchCode: String(body?.branchCode || 'MAIN'),
    });
    return NextResponse.json({ ok: true, script });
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
