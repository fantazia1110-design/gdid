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
  if (body?.action === 'create_warehouse') {
    return NextResponse.json(await createWarehouse(ctx, body), { status: 201 });
  }
  if (body?.action === 'transfer') {
    return NextResponse.json(await transferStock(ctx, body));
  }
  if (body?.action === 'adjust') {
    return NextResponse.json(await adjustStock(ctx, body));
  }
  if (body?.action === 'convert_unit') {
    const res = convertUnit(body.value, body.fromUnit, body.toUnit, { densityGPerMl: body.densityGPerMl });
    return NextResponse.json({ formatted: res.formatted, value: res.value.toString(), usedDensity: res.usedDensity });
  }
  const scopedDept = extractDepartmentScope(req);
  return NextResponse.json(
    await createItem(ctx, scopedDept && !body?.department ? { ...body, department: scopedDept } : body),
    { status: 201 }
  );
});
