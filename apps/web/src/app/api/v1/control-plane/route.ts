import { NextResponse } from 'next/server';
import {
  createSupportTicket,
  getControlPlaneOverview,
  manageSubscription,
  provisionTenant,
  toggleDeviceBlock,
  verifyLicenseOfflineEndpoint,
} from '@bravo/services';
import { requireAuth, withApi } from '@/lib/api-helpers';

export const GET = withApi(async (req) => {
  const ctx = await requireAuth(req);
  return NextResponse.json(await getControlPlaneOverview(ctx));
});

export const POST = withApi(async (req) => {
  const ctx = await requireAuth(req);
  const body = await req.json();
  if (body?.action === 'provision_tenant') {
    return NextResponse.json(await provisionTenant(ctx, body.tenant ?? body), { status: 201 });
  }
  if (body?.action === 'toggle_device') {
    return NextResponse.json(await toggleDeviceBlock(ctx, String(body.deviceId), Boolean(body.block)));
  }
  if (body?.action === 'create_ticket') {
    return NextResponse.json(await createSupportTicket(ctx, body), { status: 201 });
  }
  if (body?.action === 'verify_license_offline') {
    return NextResponse.json(await verifyLicenseOfflineEndpoint(body.token, body));
  }
  return NextResponse.json(await manageSubscription(ctx, body));
});
