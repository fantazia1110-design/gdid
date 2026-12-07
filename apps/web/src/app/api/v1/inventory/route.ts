import { NextResponse } from 'next/server';
import { adjustStock, createItem, createWarehouse, listInventory, listTenantUnits, transferStock } from '@bravo/services';
import { convertUnit, type UnitDefinition } from '@bravo/core';
import { extractDepartmentScope, requireAuth, withApi } from '@/lib/api-helpers';

export const GET = withApi(async (req) => {
  const ctx = await requireAuth(req);
  const sp = req.nextUrl.searchParams;
  return NextResponse.json(
    await listInventory(ctx, {
      department: extractDepartmentScope(req),
      itemType: sp.get('itemType') ?? undefined,
      warehouseId: sp.get('warehouseId') ?? undefined,
      search: sp.get('search') ?? undefined,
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
