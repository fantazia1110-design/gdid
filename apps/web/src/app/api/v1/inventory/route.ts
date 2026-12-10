import { NextResponse } from 'next/server';
import {
  adjustStock,
  createItem,
  createWarehouse,
  deleteItem,
  deleteStockBatch,
  deleteWarehouse,
  listInventory,
  listTenantUnits,
  transferStock,
  updateItem,
  updateStockBatch,
  updateWarehouse,
} from '@bravo/services';
import { convertUnit, type UnitDefinition } from '@bravo/core';
import { extractDepartmentScope, extractPaginationParams, requireAuth, withApi } from '@/lib/api-helpers';

export const GET = withApi(async (req) => {
  const ctx = await requireAuth(req);
  const sp = req.nextUrl.searchParams;
  const pg = extractPaginationParams(req);
  return NextResponse.json(
    await listInventory(ctx, {
      department: extractDepartmentScope(req),
      itemType: sp.get('itemType') ?? undefined,
      warehouseId: sp.get('warehouseId') ?? undefined,
      search: pg.search ?? undefined,
      page: pg.page,
      limit: pg.limit,
      movPage: sp.get('movPage'),
      movLimit: sp.get('movLimit'),
      batchPage: sp.get('batchPage'),
      batchLimit: sp.get('batchLimit'),
    })
  );
});

export const POST = withApi(async (req) => {
  const ctx = await requireAuth(req);
  const body = await req.json();
  const scope = extractDepartmentScope(req);
  if (body?.action === 'create_warehouse') {
    return NextResponse.json(await createWarehouse(ctx, scope ? { ...body, department: scope } : body, undefined, scope), { status: 201 });
  }
  if (body?.action === 'transfer') {
    return NextResponse.json(await transferStock(ctx, body, undefined, scope));
  }
  if (body?.action === 'adjust') {
    return NextResponse.json(await adjustStock(ctx, body, undefined, scope));
  }
  if (body?.action === 'convert_unit') {
    const dbUnits = await listTenantUnits(ctx);
    const customUnits: UnitDefinition[] = dbUnits.map((u) => ({
      code: u.code,
      nameAr: u.name_ar,
      nameEn: u.name_en,
      nameFr: u.name_fr,
      dimension: u.dimension,
      category: u.category,
      factorToBase: String(u.factor_to_base),
      netWeightG: u.net_weight_g,
      netVolumeMl: u.net_volume_ml,
      unitsPerPack: u.units_per_pack,
      innerUnitCode: u.inner_unit_code,
      tareWeightG: u.tare_weight_g,
      dimensionsCm: u.dimensions_cm,
      defaultCost: u.default_cost,
      notes: u.notes,
      isActive: u.is_active,
      isCustom: u.is_custom,
    }));
    const res = convertUnit(body.value, body.fromUnit, body.toUnit, {
      densityGPerMl: body.densityGPerMl,
      customUnits,
    });
    return NextResponse.json({ formatted: res.formatted, value: res.value.toString(), usedDensity: res.usedDensity });
  }
  return NextResponse.json(
    await createItem(ctx, scope ? { ...body, department: scope } : body, undefined, scope),
    { status: 201 }
  );
});

export const PATCH = withApi(async (req) => {
  const ctx = await requireAuth(req);
  const body = await req.json();
  const scope = extractDepartmentScope(req);
  const id = String(body?.id ?? '');
  if (!id) return NextResponse.json({ error: { code: 'BAD_REQUEST', message: 'Missing id' } }, { status: 400 });
  if (body?.entity === 'warehouse' || body?.action === 'update_warehouse') {
    return NextResponse.json(await updateWarehouse(ctx, id, body, undefined, scope));
  }
  if (body?.entity === 'batch' || body?.action === 'update_batch') {
    return NextResponse.json(await updateStockBatch(ctx, id, body, undefined, scope));
  }
  return NextResponse.json(await updateItem(ctx, id, body, undefined, scope));
});

export const DELETE = withApi(async (req) => {
  const ctx = await requireAuth(req);
  const scope = extractDepartmentScope(req);
  const sp = req.nextUrl.searchParams;
  const id = sp.get('id');
  const entity = sp.get('entity') ?? 'item';
  if (!id) return NextResponse.json({ error: { code: 'BAD_REQUEST', message: 'Missing id' } }, { status: 400 });
  if (entity === 'warehouse') return NextResponse.json(await deleteWarehouse(ctx, id, undefined, scope));
  if (entity === 'batch') return NextResponse.json(await deleteStockBatch(ctx, id, undefined, scope));
  return NextResponse.json(await deleteItem(ctx, id, undefined, scope));
});
