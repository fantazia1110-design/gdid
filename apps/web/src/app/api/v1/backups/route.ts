import { NextResponse } from 'next/server';
import { createEncryptedTenantBackup, listBackups, restoreTargetedBackup, verifyEncryptedBackup } from '@bravo/services';
import { requireAuth, withApi } from '@/lib/api-helpers';

export const GET = withApi(async (req) => {
  const ctx = await requireAuth(req);
  return NextResponse.json({ backups: await listBackups(ctx) });
});

export const POST = withApi(async (req) => {
  const ctx = await requireAuth(req);
  const body = await req.json();
  if (body?.action === 'verify') {
    return NextResponse.json(await verifyEncryptedBackup(ctx, String(body.backupId)));
  }
  if (body?.action === 'restore') {
    return NextResponse.json(await restoreTargetedBackup(ctx, String(body.backupId), body.targetTables));
  }
  return NextResponse.json(await createEncryptedTenantBackup(ctx, body), { status: 201 });
});
