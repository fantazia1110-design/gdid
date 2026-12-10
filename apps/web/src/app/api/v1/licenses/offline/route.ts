import { NextResponse } from 'next/server';
import { getDbManager } from '@bravo/db';
import {
  activateOfflineLicenseKey,
  generateOfflineLicenseKey,
  getOfflineLicenseStatus,
  verifyOfflineLicenseString,
} from '@bravo/services';
import { DEVICE_HEADER_NAME, requireAuth, withApi } from '@/lib/api-helpers';

export const GET = withApi(async (req) => {
  const ctx = await requireAuth(req);
  const deviceId =
    req.nextUrl.searchParams.get('deviceId')?.trim() ||
    req.headers.get(DEVICE_HEADER_NAME)?.trim() ||
    ctx.deviceId;
  return NextResponse.json(await getOfflineLicenseStatus(ctx, deviceId));
});

export const POST = withApi(async (req) => {
  const ctx = await requireAuth(req);
  const body = await req.json();
  const action = String(body?.action || 'verify');
  const deviceId =
    (typeof body?.deviceFingerprint === 'string' && body.deviceFingerprint.trim()) ||
    req.headers.get(DEVICE_HEADER_NAME)?.trim() ||
    ctx.deviceId;

  if (action === 'generate') {
    const issued = await generateOfflineLicenseKey(ctx, {
      companyName: String(body?.companyName || ''),
      tenantSlug: String(body?.tenantSlug || ''),
      saleType: body?.saleType || 'lifetime',
      seatLimit: Number(body?.seatLimit || 15),
      durationDays: body?.durationDays !== undefined ? Number(body.durationDays) : undefined,
      offlineGraceDays: body?.offlineGraceDays !== undefined ? Number(body.offlineGraceDays) : undefined,
      deviceFingerprint: body?.bindDevice ? String(body.bindDevice).trim() : null,
      planCode: typeof body?.planCode === 'string' ? body.planCode : undefined,
      includesCloudSync: Boolean(body?.includesCloudSync),
      cloudUpdatesDays: body?.cloudUpdatesDays !== undefined ? Number(body.cloudUpdatesDays) : undefined,
      maxVersionAllowed: typeof body?.maxVersionAllowed === 'string' ? body.maxVersionAllowed : null,
    });
    return NextResponse.json(issued, { status: 201 });
  }

  if (action === 'activate') {
    const activated = await activateOfflineLicenseKey(ctx, String(body?.activationKey || ''), deviceId);
    return NextResponse.json(activated);
  }

  const verified = verifyOfflineLicenseString(String(body?.activationKey || ''), {
    deviceFingerprint: body?.checkDevice === false ? undefined : deviceId,
    expectedTenantSlug: ctx.tenantSlug,
    dataDir: getDbManager().getBaseDataDir(),
  });
  return NextResponse.json(verified);
});
