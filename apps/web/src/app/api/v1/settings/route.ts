import { NextResponse } from 'next/server';
import {
  addCustomUnit,
  deleteCustomUnit,
  getAllSettings,
  getUserViewPreferences,
  resetEngineDefaults,
  saveUserViewPreference,
  syncUsdPeggedRates,
  updateCurrencyRate,
  updateCustomUnit,
  updateSetting,
} from '@bravo/services';
import { requireAuth, withApi } from '@/lib/api-helpers';

export const GET = withApi(async (req) => {
  const ctx = await requireAuth(req);
  const scope = req.nextUrl.searchParams.get('scope') || 'global';
  const [data, viewPrefs] = await Promise.all([getAllSettings(ctx, scope), getUserViewPreferences(ctx)]);
  return NextResponse.json({ ...data, viewPrefs });
});

export const POST = withApi(async (req) => {
  const ctx = await requireAuth(req);
  const body = await req.json();
  switch (body?.action) {
    case 'reset':
      return NextResponse.json(await resetEngineDefaults(ctx, body.engine, body.sectionScope || 'global'));
    case 'save_view_pref':
      return NextResponse.json(await saveUserViewPreference(ctx, body));
    case 'update_fx':
      return NextResponse.json(await updateCurrencyRate(ctx, body));
    case 'sync_fx_usd':
      return NextResponse.json(await syncUsdPeggedRates(ctx, body));
    case 'add_unit':
      return NextResponse.json(await addCustomUnit(ctx, body), { status: 201 });
    case 'update_unit':
      return NextResponse.json(await updateCustomUnit(ctx, body));
    case 'delete_unit':
      return NextResponse.json(await deleteCustomUnit(ctx, String(body.id || body.unitId || '')));
    default:
      return NextResponse.json(await updateSetting(ctx, body));
  }
});
