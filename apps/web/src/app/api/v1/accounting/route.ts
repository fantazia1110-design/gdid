import { NextResponse } from 'next/server';
import {
  attemptEditPostedJournal,
  createAccount,
  createManualJournal,
  deleteAccount,
  deleteJournalEntry,
  getAccountingOverview,
  reverseJournalEntry,
  toggleFiscalPeriod,
  updateAccount,
  updateJournalEntry,
} from '@bravo/services';
import { extractDepartmentScope, extractPaginationParams, requireAuth, withApi } from '@/lib/api-helpers';

export const GET = withApi(async (req) => {
  const ctx = await requireAuth(req);
  const sp = req.nextUrl.searchParams;
  const modeParam = sp.get('mode');
  const mode = modeParam === 'simplified' || modeParam === 'full' ? modeParam : undefined;
  const accountCode = sp.get('accountCode') ?? undefined;
  const department = extractDepartmentScope(req);
  const pg = extractPaginationParams(req);
  const ledgerLimit = sp.get('ledgerLimit');
  return NextResponse.json(await getAccountingOverview(ctx, { mode, accountCode, department, ledgerLimit, ...pg }));
});

export const POST = withApi(async (req) => {
  const ctx = await requireAuth(req);
  const scope = extractDepartmentScope(req);
  const body = await req.json();
  switch (body?.action) {
    case 'create_account':
      return NextResponse.json(await createAccount(ctx, body), { status: 201 });
    case 'reverse_journal':
      return NextResponse.json(await reverseJournalEntry(ctx, String(body.entryId), String(body.reason || ''), undefined, scope));
    case 'edit_journal':
      await attemptEditPostedJournal(ctx, String(body.entryId));
      return NextResponse.json({ ok: false }, { status: 409 });
    case 'toggle_period':
      return NextResponse.json(await toggleFiscalPeriod(ctx, String(body.periodId), Boolean(body.close)));
    default:
      return NextResponse.json(await createManualJournal(ctx, body, undefined, scope), { status: 201 });
  }
});

export const PATCH = withApi(async (req) => {
  const ctx = await requireAuth(req);
  const scope = extractDepartmentScope(req);
  const body = await req.json();
  const id = String(body?.id ?? '');
  if (!id) return NextResponse.json({ error: { code: 'BAD_REQUEST', message: 'Missing id' } }, { status: 400 });
  if (body?.entity === 'journal') return NextResponse.json(await updateJournalEntry(ctx, id, body, undefined, scope));
  return NextResponse.json(await updateAccount(ctx, id, body));
});

export const DELETE = withApi(async (req) => {
  const ctx = await requireAuth(req);
  const scope = extractDepartmentScope(req);
  const sp = req.nextUrl.searchParams;
  const id = sp.get('id');
  const entity = sp.get('entity') ?? 'account';
  if (!id) return NextResponse.json({ error: { code: 'BAD_REQUEST', message: 'Missing id' } }, { status: 400 });
  if (entity === 'journal') return NextResponse.json(await deleteJournalEntry(ctx, id, undefined, scope));
  return NextResponse.json(await deleteAccount(ctx, id));
});
