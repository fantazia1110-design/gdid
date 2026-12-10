import { NextResponse } from 'next/server';
import {
  createSupportTicket,
  deleteSupportTicket,
  deleteTenantDevice,
  getControlPlaneOverview,
  manageSubscription,
  provisionTenant,
  recordPlatformChange,
  toggleDeviceBlock,
  updateSupportTicketStatus,
  updateTenantDetails,
  verifyLicenseOfflineEndpoint,
} from '@bravo/services';
import { extractPaginationParams, requireAuth, withApi } from '@/lib/api-helpers';

export const GET = withApi(async (req) => {
  const ctx = await requireAuth(req);
  const sp = req.nextUrl.searchParams;
  const pg = extractPaginationParams(req);
  return NextResponse.json(
    await getControlPlaneOverview(ctx, undefined, {
      ...pg,
      status: sp.get('status') ?? undefined,
      auditPage: sp.get('auditPage'),
      auditLimit: sp.get('auditLimit'),
    })
  );
});

export const POST = withApi(async (req) => {
  const ctx = await requireAuth(req);
  const body = await req.json();
  if (body?.action === 'provision_tenant') {
    return NextResponse.json(await provisionTenant(ctx, body.tenant ?? body), { status: 201 });
  }
  if (body?.action === 'update_tenant') {
    return NextResponse.json(await updateTenantDetails(ctx, body));
  }
  if (body?.action === 'toggle_device') {
    return NextResponse.json(await toggleDeviceBlock(ctx, String(body.deviceId), Boolean(body.block)));
  }
  if (body?.action === 'create_ticket') {
    return NextResponse.json(await createSupportTicket(ctx, body), { status: 201 });
  }
  if (body?.action === 'update_ticket') {
    return NextResponse.json(await updateSupportTicketStatus(ctx, body));
  }
  if (body?.action === 'log_change') {
    return NextResponse.json(await recordPlatformChange(ctx, body), { status: 201 });
  }
  if (body?.action === 'verify_license_offline') {
    return NextResponse.json(await verifyLicenseOfflineEndpoint(body.token, body));
  }
  return NextResponse.json(await manageSubscription(ctx, body));
});

export const DELETE = withApi(async (req) => {
  const ctx = await requireAuth(req);
  const sp = req.nextUrl.searchParams;
  const id = sp.get('id');
  const entity = sp.get('entity') ?? 'ticket';
  if (!id) return NextResponse.json({ error: { code: 'BAD_REQUEST', message: 'Missing id' } }, { status: 400 });
  if (entity === 'device') return NextResponse.json(await deleteTenantDevice(ctx, id));
  return NextResponse.json(await deleteSupportTicket(ctx, id));
});
