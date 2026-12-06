import { NextResponse } from 'next/server';
import { adjustStock, createItem, createWarehouse, listInventory, transferStock } from '@bravo/services';
import { convertUnit } from '@bravo/core';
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
    const res = convertUnit(body.value, body.fromUnit, body.toUnit, { densityGPerMl: body.densityGPerMl });
    return NextResponse.json({ formatted: res.formatted, value: res.value.toString(), usedDensity: res.usedDensity });
  }
  return NextResponse.json(
    await createItem(ctx, scope ? { ...body, department: scope } : body, undefined, scope),
    { status: 201 }
  );
});
