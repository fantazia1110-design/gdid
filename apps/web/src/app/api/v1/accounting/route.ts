import { NextResponse } from 'next/server';
import {
  attemptEditPostedJournal,
  createAccount,
  createManualJournal,
  getAccountingOverview,
  reverseJournalEntry,
  toggleFiscalPeriod,
} from '@bravo/services';
import { extractDepartmentScope, requireAuth, withApi } from '@/lib/api-helpers';

export const GET = withApi(async (req) => {
  const ctx = await requireAuth(req);
  const modeParam = req.nextUrl.searchParams.get('mode');
  const mode = modeParam === 'simplified' || modeParam === 'full' ? modeParam : undefined;
  const accountCode = req.nextUrl.searchParams.get('accountCode') ?? undefined;
  const department = extractDepartmentScope(req);
  return NextResponse.json(await getAccountingOverview(ctx, { mode, accountCode, department }));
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
