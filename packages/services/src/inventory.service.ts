import {
  add,
  createItemSchema,
  div,
  generateUuid,
  minDec,
  mul,
  roundMoney,
  roundQty,
  sub,
  toDec,
} from '@bravo/core';
import { getDbManager, type MultiTenantDbManager, type TenantConnection } from '@bravo/db';
import { assertSameDepartment, DomainError, normalizeDepartment, openVerifiedTenant, recordAudit, requirePerm, type AuthContext } from './context';
import { buildPaginationMeta, normalizePagination, toSafeLikePattern, type PaginationInput } from './pagination';

export async function listInventory(
  ctx: AuthContext,
  filters?: {
    department?: string;
    itemType?: string;
    warehouseId?: string;
    search?: string;
    movPage?: number | string | null;
    movLimit?: number | string | null;
    batchPage?: number | string | null;
    batchLimit?: number | string | null;
  } & PaginationInput,
  manager: MultiTenantDbManager = getDbManager()
) {
  requirePerm(ctx, 'inventory', 'view');
  const conn = await openVerifiedTenant(ctx, manager);

  const dep = normalizeDepartment(filters?.department);
  const itemPg = normalizePagination(filters, { limit: 100, maxLimit: 500 });
  const movPg = normalizePagination(
    { page: filters?.movPage, limit: filters?.movLimit },
    { limit: 100, maxLimit: 500 }
  );
  const batchPg = normalizePagination(
    { page: filters?.batchPage, limit: filters?.batchLimit },
    { limit: 200, maxLimit: 500 }
  );

  const itemClauses = ['i.is_active = TRUE'];
  const itemParams: unknown[] = [];
  if (dep) {
    itemParams.push(dep);
    itemClauses.push(`i.department = $${itemParams.length}`);
  }
  if (filters?.itemType && filters.itemType !== 'all') {
    itemParams.push(filters.itemType);
    itemClauses.push(`i.item_type = $${itemParams.length}`);
  }
  if (filters?.warehouseId && filters.warehouseId !== 'all') {
    itemParams.push(filters.warehouseId);
    itemClauses.push(`i.default_warehouse_id = $${itemParams.length}`);
  }
  if (itemPg.search) {
    itemParams.push(toSafeLikePattern(itemPg.search));
    const idx = itemParams.length;
    itemClauses.push(
      `(i.code ILIKE $${idx} ESCAPE '\\' OR COALESCE(i.barcode,'') ILIKE $${idx} ESCAPE '\\' OR i.name_ar ILIKE $${idx} ESCAPE '\\' OR i.name_en ILIKE $${idx} ESCAPE '\\')`
    );
  }
  const itemWhere = itemClauses.join(' AND ');
  const depParams = dep ? [dep] : [];

  const batchAggCte = `
    WITH batch_agg AS (
      SELECT b.item_id,
             COALESCE(SUM(b.qty_on_hand) FILTER (WHERE b.status = 'available'), 0) AS qty_on_hand,
             COALESCE(SUM(b.qty_reserved) FILTER (WHERE b.status = 'available'), 0) AS qty_reserved,
             COALESCE(SUM(b.qty_on_hand) FILTER (WHERE b.status = 'quarantined'), 0) AS qty_quarantined,
             MIN(b.expiry_date) FILTER (WHERE b.status = 'available' AND b.qty_on_hand > 0 AND b.expiry_date IS NOT NULL) AS nearest_expiry
      FROM public.stock_batches b
      GROUP BY b.item_id
    )
  `;

  const [
    warehouses,
    summaryRows,
    rawItems,
    batchMetaRows,
    batches,
    movCountRows,
    movements,
    expiryAlerts,
  ] = await Promise.all([
    conn.queryRaw(
      `SELECT * FROM public.warehouses ${dep ? 'WHERE department = $1' : ''} ORDER BY code ASC`,
      depParams
    ),
    conn.queryRaw<{ total_items: string; low_stock_count: string; total_val: string }>(
      `${batchAggCte}
       SELECT COUNT(*)::text AS total_items,
              COUNT(*) FILTER (WHERE (COALESCE(ba.qty_on_hand, 0) - COALESCE(ba.qty_reserved, 0)) < i.min_stock)::text AS low_stock_count,
              COALESCE(SUM(COALESCE(ba.qty_on_hand, 0) * i.avg_cost), 0)::text AS total_val
       FROM public.items i
       LEFT JOIN batch_agg ba ON ba.item_id = i.id
       WHERE ${itemWhere}`,
      itemParams
    ),
    conn.queryRaw<{
      id: string; code: string; barcode: string; name_ar: string; name_en: string;
      item_type: string; department: string; category_code: string; uom_code: string;
      density_g_ml: string | null; allocation_policy: string; purchase_price: string;
      avg_cost: string; sale_price: string; min_stock: string; max_stock: string;
      default_warehouse_id: string | null; rack_location: string; image_url: string;
      images_json: string; last_movement_at: string | null; version: number;
      qty_on_hand: string; qty_reserved: string; qty_quarantined: string; nearest_expiry: string | null;
    }>(
      `${batchAggCte}
       SELECT i.*,
              COALESCE(ba.qty_on_hand, 0)::text AS qty_on_hand,
              COALESCE(ba.qty_reserved, 0)::text AS qty_reserved,
              COALESCE(ba.qty_quarantined, 0)::text AS qty_quarantined,
              ba.nearest_expiry::text AS nearest_expiry
       FROM public.items i
       LEFT JOIN batch_agg ba ON ba.item_id = i.id
       WHERE ${itemWhere}
       ORDER BY i.code ASC
       LIMIT $${itemParams.length + 1} OFFSET $${itemParams.length + 2}`,
      [...itemParams, itemPg.limit, itemPg.offset]
    ),
    conn.queryRaw<{ total_batches: string; quarantined: string; exp_count: string }>(
      `SELECT COUNT(*)::text AS total_batches,
              COUNT(*) FILTER (WHERE b.status = 'quarantined')::text AS quarantined,
              COUNT(*) FILTER (WHERE b.status = 'available' AND b.qty_on_hand > 0 AND b.expiry_date IS NOT NULL AND b.expiry_date <= NOW() + INTERVAL '45 days')::text AS exp_count
       FROM public.stock_batches b
       JOIN public.items i ON i.id = b.item_id
       JOIN public.warehouses w ON w.id = b.warehouse_id
       ${dep ? 'WHERE i.department = $1 AND w.department = $1' : ''}`,
      depParams
    ),
    conn.queryRaw(
      `SELECT b.*, i.code AS item_code, i.name_ar AS item_name_ar, i.name_en AS item_name_en, i.uom_code, i.allocation_policy, i.department,
              w.code AS warehouse_code, w.name_ar AS warehouse_name_ar
       FROM public.stock_batches b
       JOIN public.items i ON i.id = b.item_id
       JOIN public.warehouses w ON w.id = b.warehouse_id
       ${dep ? 'WHERE i.department = $1 AND w.department = $1' : ''}
       ORDER BY b.status ASC, b.expiry_date ASC NULLS LAST, b.received_date ASC
       LIMIT $${dep ? 2 : 1} OFFSET $${dep ? 3 : 2}`,
      dep ? [dep, batchPg.limit, batchPg.offset] : [batchPg.limit, batchPg.offset]
    ),
    conn.queryRaw<{ c: string }>(
      `SELECT COUNT(*)::text AS c
       FROM public.stock_movements m
       JOIN public.items i ON i.id = m.item_id
       JOIN public.warehouses w ON w.id = m.warehouse_id
       ${dep ? 'WHERE i.department = $1 AND w.department = $1' : ''}`,
      depParams
    ),
    conn.queryRaw(
      `SELECT m.*, i.code AS item_code, i.name_ar AS item_name_ar, i.uom_code, i.department, w.name_ar AS warehouse_name_ar, b.lot_number
       FROM public.stock_movements m
       JOIN public.items i ON i.id = m.item_id
       JOIN public.warehouses w ON w.id = m.warehouse_id
       LEFT JOIN public.stock_batches b ON b.id = m.batch_id
       ${dep ? 'WHERE i.department = $1 AND w.department = $1' : ''}
       ORDER BY m.created_at DESC
       LIMIT $${dep ? 2 : 1} OFFSET $${dep ? 3 : 2}`,
      dep ? [dep, movPg.limit, movPg.offset] : [movPg.limit, movPg.offset]
    ),
    conn.queryRaw(
      `SELECT b.*, i.code AS item_code, i.name_ar AS item_name_ar, i.name_en AS item_name_en, i.uom_code, i.allocation_policy, i.department,
              w.code AS warehouse_code, w.name_ar AS warehouse_name_ar
       FROM public.stock_batches b
       JOIN public.items i ON i.id = b.item_id
       JOIN public.warehouses w ON w.id = b.warehouse_id
       WHERE b.status = 'available' AND b.qty_on_hand > 0 AND b.expiry_date IS NOT NULL
         AND b.expiry_date <= NOW() + INTERVAL '45 days'
         ${dep ? 'AND i.department = $1 AND w.department = $1' : ''}
       ORDER BY b.expiry_date ASC LIMIT 100`,
      depParams
    ),
  ]);

  const items = rawItems.map((it) => {
    const available = sub(it.qty_on_hand, it.qty_reserved);
    const isLow = available.lt(toDec(it.min_stock));
    const valuation = mul(it.qty_on_hand, it.avg_cost);
    return {
      ...it,
      qty_available: roundQty(available, 4),
      is_low_stock: isLow,
      valuation: roundMoney(valuation, 4),
    };
  });

  const lowStockAlerts = items.filter((i) => i.is_low_stock);
  const totalItems = Number(summaryRows[0]?.total_items ?? items.length);
  const totalBatches = Number(batchMetaRows[0]?.total_batches ?? batches.length);
  const totalMovements = Number(movCountRows[0]?.c ?? movements.length);

  return {
    warehouses,
    items,
    batches,
    movements,
    lowStockAlerts,
    expiryAlerts,
    summary: {
      totalItems,
      lowStockCount: Number(summaryRows[0]?.low_stock_count ?? lowStockAlerts.length),
      expiryAlertCount: Number(batchMetaRows[0]?.exp_count ?? expiryAlerts.length),
      quarantinedBatches: Number(batchMetaRows[0]?.quarantined ?? 0),
      totalValuation: roundMoney(summaryRows[0]?.total_val ?? 0, 4),
    },
    pagination: {
      items: buildPaginationMeta(totalItems, itemPg.page, itemPg.limit),
      batches: buildPaginationMeta(totalBatches, batchPg.page, batchPg.limit),
      movements: buildPaginationMeta(totalMovements, movPg.page, movPg.limit),
    },
  };
}

export async function createWarehouse(
  ctx: AuthContext,
  input: { code: string; nameAr: string; nameEn: string; department?: string; location?: string; managerName?: string },
  manager: MultiTenantDbManager = getDbManager(),
  departmentScope?: string
) {
  requirePerm(ctx, 'inventory', 'create');
  const conn = await openVerifiedTenant(ctx, manager);
  const dep = normalizeDepartment(departmentScope) ?? normalizeDepartment(input.department) ?? 'detergents';
  const id = generateUuid();
  await conn.queryRaw(
    `INSERT INTO public.warehouses (id, code, name_ar, name_en, department, location, manager_name) VALUES ($1,$2,$3,$4,$5,$6,$7)`,
    [id, input.code.trim().toUpperCase(), input.nameAr, input.nameEn, dep, input.location ?? '', input.managerName ?? '']
  );
  await recordAudit(conn, ctx, { action: 'WAREHOUSE_CREATED', module: 'inventory', entityType: 'warehouse', entityId: id, after: { ...input, department: dep } });
  return { id, ...input, department: dep };
}

export async function createItem(
  ctx: AuthContext,
  rawInput: unknown,
  manager: MultiTenantDbManager = getDbManager(),
  departmentScope?: string
) {
  requirePerm(ctx, 'inventory', 'create');
  const parsed = createItemSchema.parse(rawInput);
  const scopedDept = normalizeDepartment(departmentScope);
  const itemDept = scopedDept ?? normalizeDepartment(parsed.department) ?? 'detergents';
  const input = { ...parsed, department: itemDept };
  const conn = await openVerifiedTenant(ctx, manager);

  const dup = await conn.queryRaw('SELECT id FROM public.items WHERE code = $1', [input.code.trim().toUpperCase()]);
  if (dup.length > 0) throw new DomainError('DUPLICATE_ITEM_CODE', `Item code '${input.code}' already exists.`, 409);

  let whId = input.defaultWarehouseId;
  if (whId) {
    const whRow = await conn.queryRaw<{ department: string }>('SELECT department FROM public.warehouses WHERE id = $1', [whId]);
    if (!whRow[0]) throw new DomainError('NOT_FOUND', 'Warehouse not found', 404);
    assertSameDepartment(whRow[0].department, itemDept, 'المستودع');
  } else {
    const whs = await conn.queryRaw<{ id: string }>(
      'SELECT id FROM public.warehouses WHERE department = $1 ORDER BY created_at ASC LIMIT 1',
      [itemDept]
    );
    whId = whs[0]?.id;
  }

  const density =
    input.densityGPerMl !== undefined && input.densityGPerMl !== null && String(input.densityGPerMl).trim() !== ''
      ? toDec(input.densityGPerMl).toFixed(6)
      : null;

  const id = generateUuid();
  const code = input.code.trim().toUpperCase();
  const buy = roundMoney(input.purchasePrice, 4);
  const sell = roundMoney(input.salePrice, 4);
  const defaultImg =
    input.imageUrl ||
    (input.department === 'detergents'
      ? '/images/dept-detergents.jpg'
      : input.department === 'cosmetics'
        ? '/images/dept-cosmetics.jpg'
        : input.department === 'perfumes'
          ? '/images/dept-perfumes.jpg'
          : '');

  await conn.queryRaw(
    `INSERT INTO public.items (id, code, barcode, name_ar, name_en, item_type, department, category_code, uom_code, density_g_ml, allocation_policy, purchase_price, avg_cost, sale_price, min_stock, max_stock, default_warehouse_id, rack_location, image_url, last_movement_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$12,$13,$14,$15,$16,$17,$18,NOW())`,
    [
      id, code, input.barcode || `622${Date.now().toString().slice(-10)}`,
      input.nameAr, input.nameEn, input.itemType, input.department, input.categoryCode,
      input.uomCode, density, input.allocationPolicy, buy, sell,
      roundQty(input.minStock, 4), roundQty(input.maxStock, 4), whId ?? null, input.rackLocation, defaultImg,
    ]
  );

  if (toDec(input.initialQty).gt(0) && whId) {
    await receiveBatchInternal(conn, {
      itemId: id,
      warehouseId: whId,
      qty: input.initialQty,
      unitCost: buy,
      lotNumber: input.initialLot || `LOT-${code}-${Date.now().toString().slice(-4)}`,
      expiryDate: input.initialExpiry ?? null,
      movementType: 'in',
      docType: 'initial_stock',
      docId: id,
      notes: 'رصيد أولي عند إنشاء الصنف',
      createdBy: ctx.fullName,
    });
  }

  await recordAudit(conn, ctx, { action: 'ITEM_CREATED', module: 'inventory', entityType: 'item', entityId: id, after: { code, nameAr: input.nameAr } });
  return { id, code };
}

export async function receiveBatchInternal(
  conn: TenantConnection,
  input: {
    itemId: string;
    warehouseId: string;
    qty: string | number;
    unitCost: string | number;
    lotNumber: string;
    expiryDate?: string | null;
    movementType: 'in' | 'mo_receipt' | 'transfer_in' | 'return' | 'adjustment';
    docType: string;
    docId: string;
    notes?: string;
    createdBy: string;
    operationId?: string;
  }
): Promise<{ batchId: string; newAvgCost: string }> {
  if (input.operationId) {
    const dup = await conn.queryRaw<{ batch_id: string }>('SELECT batch_id FROM public.stock_movements WHERE operation_id = $1', [input.operationId]);
    if (dup.length > 0) {
      const item = await conn.queryRaw<{ avg_cost: string }>('SELECT avg_cost FROM public.items WHERE id = $1', [input.itemId]);
      return { batchId: dup[0].batch_id, newAvgCost: item[0]?.avg_cost ?? '0.0000' };
    }
  }

  const qtyDec = toDec(input.qty);
  const costDec = toDec(input.unitCost);
  if (qtyDec.lte(0)) throw new DomainError('INVALID_QTY', 'Received quantity must be > 0');

  // Compute accurate moving weighted average cost before inserting new batch
  const curStock = await conn.queryRaw<{ total_qty: string; avg_cost: string }>(
    `SELECT COALESCE((SELECT SUM(qty_on_hand) FROM public.stock_batches WHERE item_id = i.id AND status = 'available'), 0)::text AS total_qty,
            i.avg_cost::text
     FROM public.items i WHERE i.id = $1`,
    [input.itemId]
  );
  const oldQty = toDec(curStock[0]?.total_qty ?? 0);
  const oldAvg = toDec(curStock[0]?.avg_cost ?? costDec);
  const newTotalQty = add(oldQty, qtyDec);
  const newAvg = newTotalQty.gt(0)
    ? div(add(mul(oldQty, oldAvg), mul(qtyDec, costDec)), newTotalQty)
    : costDec;

  const batchId = generateUuid();
  await conn.queryRaw(
    `INSERT INTO public.stock_batches (id, item_id, warehouse_id, lot_number, received_date, expiry_date, qty_on_hand, qty_reserved, unit_cost, status, notes)
     VALUES ($1,$2,$3,$4,NOW(),$5,$6,0,$7,'available',$8)`,
    [batchId, input.itemId, input.warehouseId, input.lotNumber, input.expiryDate || null, roundQty(qtyDec, 4), roundMoney(costDec, 4), input.notes ?? '']
  );

  await conn.queryRaw(
    `INSERT INTO public.stock_movements (id, movement_type, item_id, batch_id, warehouse_id, qty, unit_cost, total_cost, doc_type, doc_id, notes, created_by, operation_id)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`,
    [
      generateUuid(), input.movementType, input.itemId, batchId, input.warehouseId,
      roundQty(qtyDec, 4), roundMoney(costDec, 4), roundMoney(mul(qtyDec, costDec), 4),
      input.docType, input.docId, input.notes ?? '', input.createdBy, input.operationId ?? null,
    ]
  );

  await conn.queryRaw(
    `UPDATE public.items SET avg_cost = $1, purchase_price = CASE WHEN $2 IN ('purchase_receipt','purchase_invoice') THEN $3 ELSE purchase_price END,
       last_movement_at = NOW(), version = version + 1, updated_at = NOW() WHERE id = $4`,
    [roundMoney(newAvg, 4), input.docType, roundMoney(costDec, 4), input.itemId]
  );

  return { batchId, newAvgCost: roundMoney(newAvg, 4) };
}

/**
 * Queries strictly `available` (NEVER `quarantined`!) batches sorted by FIFO or FEFO policy.
 */
export async function selectBatchesByPolicy(
  conn: TenantConnection,
  itemId: string,
  warehouseId?: string | null
) {
  const itemRows = await conn.queryRaw<{ allocation_policy: string; code: string; name_ar: string }>(
    'SELECT allocation_policy, code, name_ar FROM public.items WHERE id = $1',
    [itemId]
  );
  const policy = itemRows[0]?.allocation_policy === 'FIFO' ? 'FIFO' : 'FEFO';
  const orderClause =
    policy === 'FEFO'
      ? 'ORDER BY expiry_date ASC NULLS LAST, received_date ASC, created_at ASC'
      : 'ORDER BY received_date ASC, created_at ASC';

  const params: unknown[] = [itemId];
  const whFilter = warehouseId ? ' AND warehouse_id = $2' : '';
  if (warehouseId) params.push(warehouseId);

  const rows = await conn.queryRaw<{
    id: string; warehouse_id: string; lot_number: string; expiry_date: string | null;
    received_date: string; qty_on_hand: string; qty_reserved: string; unit_cost: string; status: string;
  }>(
    `SELECT id, warehouse_id, lot_number, expiry_date::text, received_date::text, qty_on_hand::text, qty_reserved::text, unit_cost::text, status
     FROM public.stock_batches
     WHERE item_id = $1 AND status = 'available' AND (qty_on_hand - qty_reserved) > 0 ${whFilter}
     ${orderClause}`,
    params
  );

  return { policy, itemCode: itemRows[0]?.code ?? '', itemName: itemRows[0]?.name_ar ?? '', batches: rows };
}

/**
 * Allocates & deducts stock strictly following FIFO or FEFO.
 * Excludes quarantined batches and respects reserved quantities.
 */
export async function issueStockByPolicyInternal(
  conn: TenantConnection,
  input: {
    itemId: string;
    warehouseId?: string | null;
    qty: string | number;
    movementType: 'out' | 'mo_issue' | 'transfer_out' | 'scrap' | 'adjustment';
    docType: string;
    docId: string;
    notes?: string;
    createdBy: string;
    operationId?: string;
    allowConsumeReservedForMoId?: string;
  }
): Promise<{ allocations: { batchId: string; lotNumber: string; qty: string; unitCost: string }[]; totalCost: string; weightedUnitCost: string }> {
  if (input.operationId) {
    const existing = await conn.queryRaw<{ batch_id: string; qty: string; unit_cost: string; total_cost: string }>(
      'SELECT batch_id, qty::text, unit_cost::text, total_cost::text FROM public.stock_movements WHERE operation_id = $1',
      [input.operationId]
    );
    if (existing.length > 0) {
      const tCost = add(...existing.map((e) => e.total_cost));
      const tQty = add(...existing.map((e) => e.qty));
      return {
        allocations: existing.map((e) => ({ batchId: e.batch_id, lotNumber: '', qty: e.qty, unitCost: e.unit_cost })),
        totalCost: roundMoney(tCost, 4),
        weightedUnitCost: tQty.gt(0) ? roundMoney(div(tCost, tQty), 4) : '0.0000',
      };
    }
  }

  let remaining = toDec(input.qty);
  if (remaining.lte(0)) throw new DomainError('INVALID_QTY', 'Issue quantity must be > 0');

  const allocations: { batchId: string; lotNumber: string; qty: string; unitCost: string }[] = [];
  let totalCost = toDec(0);

  // If issuing for an approved Manufacturing Order, consume its active reservations first
  if (input.allowConsumeReservedForMoId) {
    const resRows = await conn.queryRaw<{
      id: string; batch_id: string; warehouse_id: string; qty_reserved: string; qty_issued: string; lot_number: string; unit_cost: string;
    }>(
      `SELECT r.id, r.batch_id, r.warehouse_id, r.qty_reserved::text, r.qty_issued::text, b.lot_number, b.unit_cost::text
       FROM public.stock_reservations r
       JOIN public.stock_batches b ON b.id = r.batch_id
       WHERE r.mo_id = $1 AND r.item_id = $2 AND r.status = 'active' AND b.status = 'available'
       ORDER BY r.created_at ASC`,
      [input.allowConsumeReservedForMoId, input.itemId]
    );

    for (const r of resRows) {
      if (remaining.lte(0)) break;
      const availRes = sub(r.qty_reserved, r.qty_issued);
      if (availRes.lte(0)) continue;
      const take = minDec(remaining, availRes);

      await conn.queryRaw(
        `UPDATE public.stock_batches
         SET qty_on_hand = qty_on_hand - $1,
             qty_reserved = GREATEST(0, qty_reserved - $1),
             status = CASE WHEN (qty_on_hand - $1) <= 0 THEN 'depleted' ELSE status END,
             version = version + 1
         WHERE id = $2`,
        [roundQty(take, 4), r.batch_id]
      );

      const newIssued = add(r.qty_issued, take);
      await conn.queryRaw(
        `UPDATE public.stock_reservations
         SET qty_issued = $1, status = CASE WHEN $1 >= qty_reserved THEN 'issued' ELSE 'active' END
         WHERE id = $2`,
        [roundQty(newIssued, 4), r.id]
      );

      const lineCost = mul(take, r.unit_cost);
      totalCost = totalCost.plus(lineCost);
      await conn.queryRaw(
        `INSERT INTO public.stock_movements (id, movement_type, item_id, batch_id, warehouse_id, qty, unit_cost, total_cost, doc_type, doc_id, notes, created_by, operation_id)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`,
        [
          generateUuid(), input.movementType, input.itemId, r.batch_id, r.warehouse_id,
          roundQty(take.neg(), 4), roundMoney(r.unit_cost, 4), roundMoney(lineCost, 4),
          input.docType, input.docId, input.notes ?? '', input.createdBy,
          input.operationId && remaining.eq(take) ? input.operationId : null,
        ]
      );
      allocations.push({ batchId: r.batch_id, lotNumber: r.lot_number, qty: roundQty(take, 4), unitCost: r.unit_cost });
      remaining = sub(remaining, take);
    }
  }

  // Remaining quantity from unreserved available batches (strictly FIFO or FEFO, excluding quarantined!)
  if (remaining.gt(0)) {
    const { batches, itemCode } = await selectBatchesByPolicy(conn, input.itemId, input.warehouseId);
    const totalAvail = add(...batches.map((b) => sub(b.qty_on_hand, b.qty_reserved)));
    if (totalAvail.lt(remaining)) {
      throw new DomainError(
        'INSUFFICIENT_STOCK',
        `Insufficient available stock for ${itemCode || input.itemId}: requested ${roundQty(remaining, 4)}, available ${roundQty(totalAvail, 4)} (quarantined & reserved stock excluded).`,
        409,
        { itemId: input.itemId, requested: roundQty(remaining, 4), available: roundQty(totalAvail, 4) }
      );
    }

    for (let i = 0; i < batches.length && remaining.gt(0); i++) {
      const b = batches[i];
      const avail = sub(b.qty_on_hand, b.qty_reserved);
      if (avail.lte(0)) continue;
      const take = minDec(remaining, avail);

      await conn.queryRaw(
        `UPDATE public.stock_batches
         SET qty_on_hand = qty_on_hand - $1,
             status = CASE WHEN (qty_on_hand - $1) <= 0 THEN 'depleted' ELSE status END,
             version = version + 1
         WHERE id = $2`,
        [roundQty(take, 4), b.id]
      );

      const lineCost = mul(take, b.unit_cost);
      totalCost = totalCost.plus(lineCost);
      const opKey = input.operationId ? (allocations.length === 0 ? input.operationId : `${input.operationId}:${i}`) : null;
      await conn.queryRaw(
        `INSERT INTO public.stock_movements (id, movement_type, item_id, batch_id, warehouse_id, qty, unit_cost, total_cost, doc_type, doc_id, notes, created_by, operation_id)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`,
        [
          generateUuid(), input.movementType, input.itemId, b.id, b.warehouse_id,
          roundQty(take.neg(), 4), roundMoney(b.unit_cost, 4), roundMoney(lineCost, 4),
          input.docType, input.docId, input.notes ?? '', input.createdBy, opKey,
        ]
      );
      allocations.push({ batchId: b.id, lotNumber: b.lot_number, qty: roundQty(take, 4), unitCost: b.unit_cost });
      remaining = sub(remaining, take);
    }
  }

  await conn.queryRaw('UPDATE public.items SET last_movement_at = NOW(), version = version + 1 WHERE id = $1', [input.itemId]);
  const totalQty = toDec(input.qty);
  return {
    allocations,
    totalCost: roundMoney(totalCost, 4),
    weightedUnitCost: roundMoney(div(totalCost, totalQty), 4),
  };
}

export async function transferStock(
  ctx: AuthContext,
  input: { itemId: string; fromWarehouseId: string; toWarehouseId: string; qty: string | number; notes?: string },
  manager: MultiTenantDbManager = getDbManager(),
  departmentScope?: string
) {
  requirePerm(ctx, 'inventory', 'issue');
  if (input.fromWarehouseId === input.toWarehouseId) {
    throw new DomainError('SAME_WAREHOUSE', 'Source and destination warehouses must be different.');
  }
  const conn = await openVerifiedTenant(ctx, manager);
  const [itRows, fromRows, toRows] = await Promise.all([
    conn.queryRaw<{ department: string }>('SELECT department FROM public.items WHERE id = $1', [input.itemId]),
    conn.queryRaw<{ department: string }>('SELECT department FROM public.warehouses WHERE id = $1', [input.fromWarehouseId]),
    conn.queryRaw<{ department: string }>('SELECT department FROM public.warehouses WHERE id = $1', [input.toWarehouseId]),
  ]);
  if (!itRows[0]) throw new DomainError('NOT_FOUND', 'Item not found', 404);
  if (!fromRows[0] || !toRows[0]) throw new DomainError('NOT_FOUND', 'Warehouse not found', 404);
  const targetDept = normalizeDepartment(departmentScope) ?? normalizeDepartment(itRows[0].department);
  assertSameDepartment(itRows[0].department, targetDept, 'الصنف');
  assertSameDepartment(fromRows[0].department, targetDept, 'المستودع المصدر');
  assertSameDepartment(toRows[0].department, targetDept, 'المستودع الوجهة');
  const transferRef = `TRF-${Date.now().toString().slice(-6)}`;
  const issued = await issueStockByPolicyInternal(conn, {
    itemId: input.itemId,
    warehouseId: input.fromWarehouseId,
    qty: input.qty,
    movementType: 'transfer_out',
    docType: 'stock_transfer',
    docId: transferRef,
    notes: input.notes || 'تحويل مخزني صادر',
    createdBy: ctx.fullName,
  });

  const received = await receiveBatchInternal(conn, {
    itemId: input.itemId,
    warehouseId: input.toWarehouseId,
    qty: input.qty,
    unitCost: issued.weightedUnitCost,
    lotNumber: issued.allocations[0]?.lotNumber ? `${issued.allocations[0].lotNumber}-T` : `LOT-${transferRef}`,
    movementType: 'transfer_in',
    docType: 'stock_transfer',
    docId: transferRef,
    notes: input.notes || 'تحويل مخزني وارد',
    createdBy: ctx.fullName,
  });

  await recordAudit(conn, ctx, {
    action: 'STOCK_TRANSFERRED', module: 'inventory', entityType: 'stock_transfer', entityId: transferRef,
    after: { ...input, totalCost: issued.totalCost, newBatchId: received.batchId },
  });
  return { transferRef, issued, received };
}

export async function adjustStock(
  ctx: AuthContext,
  input: { itemId: string; warehouseId: string; deltaQty: string | number; unitCost?: string | number; reason: string; lotNumber?: string; expiryDate?: string | null },
  manager: MultiTenantDbManager = getDbManager(),
  departmentScope?: string
) {
  requirePerm(ctx, 'inventory', 'edit');
  const conn = await openVerifiedTenant(ctx, manager);
  const [itRows, whRows] = await Promise.all([
    conn.queryRaw<{ department: string }>('SELECT department FROM public.items WHERE id = $1', [input.itemId]),
    conn.queryRaw<{ department: string }>('SELECT department FROM public.warehouses WHERE id = $1', [input.warehouseId]),
  ]);
  if (!itRows[0]) throw new DomainError('NOT_FOUND', 'Item not found', 404);
  if (!whRows[0]) throw new DomainError('NOT_FOUND', 'Warehouse not found', 404);
  const targetDept = normalizeDepartment(departmentScope) ?? normalizeDepartment(itRows[0].department);
  assertSameDepartment(itRows[0].department, targetDept, 'الصنف');
  assertSameDepartment(whRows[0].department, targetDept, 'المستودع');
  const delta = toDec(input.deltaQty);
  if (delta.isZero()) throw new DomainError('ZERO_ADJUSTMENT', 'Adjustment delta cannot be 0.');

  const adjId = `ADJ-${Date.now().toString().slice(-6)}`;
  if (delta.gt(0)) {
    const item = await conn.queryRaw<{ avg_cost: string }>('SELECT avg_cost::text FROM public.items WHERE id = $1', [input.itemId]);
    const cost = input.unitCost !== undefined && Number(input.unitCost) > 0 ? input.unitCost : (item[0]?.avg_cost ?? '0');
    const res = await receiveBatchInternal(conn, {
      itemId: input.itemId,
      warehouseId: input.warehouseId,
      qty: delta.toString(),
      unitCost: cost,
      lotNumber: input.lotNumber || `LOT-${adjId}`,
      expiryDate: input.expiryDate ?? null,
      movementType: 'adjustment',
      docType: 'stocktake_adjustment',
      docId: adjId,
      notes: input.reason,
      createdBy: ctx.fullName,
    });
    await recordAudit(conn, ctx, { action: 'STOCK_ADJUSTED_IN', module: 'inventory', entityType: 'item', entityId: input.itemId, after: { adjId, delta: delta.toString(), reason: input.reason } });
    return { adjId, direction: 'in', ...res };
  } else {
    const res = await issueStockByPolicyInternal(conn, {
      itemId: input.itemId,
      warehouseId: input.warehouseId,
      qty: delta.abs().toString(),
      movementType: 'adjustment',
      docType: 'stocktake_adjustment',
      docId: adjId,
      notes: input.reason,
      createdBy: ctx.fullName,
    });
    await recordAudit(conn, ctx, { action: 'STOCK_ADJUSTED_OUT', module: 'inventory', entityType: 'item', entityId: input.itemId, after: { adjId, delta: delta.toString(), reason: input.reason } });
    return { adjId, direction: 'out', ...res };
  }
}

export async function updateItem(
  ctx: AuthContext,
  itemId: string,
  input: {
    code?: string;
    barcode?: string;
    nameAr?: string;
    nameEn?: string;
    itemType?: string;
    categoryCode?: string;
    uomCode?: string;
    densityGPerMl?: string | number | null;
    allocationPolicy?: string;
    purchasePrice?: string | number;
    avgCost?: string | number;
    salePrice?: string | number;
    minStock?: string | number;
    maxStock?: string | number;
    defaultWarehouseId?: string | null;
    rackLocation?: string;
    imageUrl?: string;
    isActive?: boolean;
  },
  manager: MultiTenantDbManager = getDbManager(),
  departmentScope?: string
) {
  requirePerm(ctx, 'inventory', 'edit');
  const conn = await openVerifiedTenant(ctx, manager);
  const rows = await conn.queryRaw<Record<string, unknown>>('SELECT * FROM public.items WHERE id = $1', [itemId]);
  const ex = rows[0];
  if (!ex) throw new DomainError('NOT_FOUND', 'Item not found', 404);
  assertSameDepartment(String(ex.department ?? ''), departmentScope, 'الصنف');

  const nextCode = input.code?.trim() ? input.code.trim().toUpperCase() : String(ex.code);
  if (nextCode !== String(ex.code)) {
    const dup = await conn.queryRaw('SELECT id FROM public.items WHERE code = $1 AND id <> $2', [nextCode, itemId]);
    if (dup.length > 0) throw new DomainError('DUPLICATE_CODE', `Item code '${nextCode}' already exists.`, 409);
  }

  let nextDensity: string | null = ex.density_g_ml ? String(ex.density_g_ml) : null;
  if (input.densityGPerMl !== undefined) {
    nextDensity =
      input.densityGPerMl === null || String(input.densityGPerMl).trim() === ''
        ? null
        : toDec(input.densityGPerMl).gt(0)
          ? toDec(input.densityGPerMl).toFixed(6)
          : null;
  }

  await conn.queryRaw(
    `UPDATE public.items
     SET code = $1, barcode = $2, name_ar = $3, name_en = $4, item_type = $5,
         category_code = $6, uom_code = $7, density_g_ml = $8, allocation_policy = $9,
         purchase_price = $10, avg_cost = $11, sale_price = $12,
         min_stock = $13, max_stock = $14, default_warehouse_id = $15,
         rack_location = $16, image_url = $17, is_active = $18,
         version = version + 1, updated_at = NOW()
     WHERE id = $19`,
    [
      nextCode,
      input.barcode !== undefined ? input.barcode.trim() : ex.barcode,
      input.nameAr?.trim() || ex.name_ar,
      input.nameEn !== undefined ? input.nameEn.trim() : ex.name_en,
      input.itemType?.trim() || ex.item_type,
      input.categoryCode !== undefined ? input.categoryCode.trim() : ex.category_code,
      input.uomCode?.trim() || ex.uom_code,
      nextDensity,
      input.allocationPolicy?.trim() || ex.allocation_policy,
      input.purchasePrice !== undefined ? roundMoney(input.purchasePrice, 4) : ex.purchase_price,
      input.avgCost !== undefined ? roundMoney(input.avgCost, 4) : (input.purchasePrice !== undefined ? roundMoney(input.purchasePrice, 4) : ex.avg_cost),
      input.salePrice !== undefined ? roundMoney(input.salePrice, 4) : ex.sale_price,
      input.minStock !== undefined ? roundQty(input.minStock, 4) : ex.min_stock,
      input.maxStock !== undefined ? roundQty(input.maxStock, 4) : ex.max_stock,
      input.defaultWarehouseId !== undefined ? (input.defaultWarehouseId || null) : ex.default_warehouse_id,
      input.rackLocation !== undefined ? input.rackLocation.trim() : ex.rack_location,
      input.imageUrl !== undefined ? input.imageUrl.trim() : ex.image_url,
      input.isActive !== undefined ? input.isActive : ex.is_active,
      itemId,
    ]
  );

  await recordAudit(conn, ctx, { action: 'ITEM_UPDATED', module: 'inventory', entityType: 'item', entityId: itemId, after: { code: nextCode, nameAr: input.nameAr ?? ex.name_ar } });
  const updated = await conn.queryRaw('SELECT * FROM public.items WHERE id = $1', [itemId]);
  return updated[0];
}

export async function deleteItem(
  ctx: AuthContext,
  itemId: string,
  manager: MultiTenantDbManager = getDbManager(),
  departmentScope?: string
) {
  requirePerm(ctx, 'inventory', 'delete');
  const conn = await openVerifiedTenant(ctx, manager);
  const rows = await conn.queryRaw<{ id: string; code: string; name_ar: string; department: string }>(
    'SELECT id, code, name_ar, department FROM public.items WHERE id = $1',
    [itemId]
  );
  const ex = rows[0];
  if (!ex) throw new DomainError('NOT_FOUND', 'Item not found', 404);
  assertSameDepartment(ex.department, departmentScope, 'الصنف');

  // Clean dependent foreign-key references cleanly before removing item
  await conn.queryRaw('UPDATE public.formulations SET finished_item_id = NULL WHERE finished_item_id = $1', [itemId]);
  await conn.queryRaw('UPDATE public.qc_inspections SET item_id = NULL WHERE item_id = $1', [itemId]);
  await conn.queryRaw('DELETE FROM public.stock_reservations WHERE item_id = $1', [itemId]);
  await conn.queryRaw('DELETE FROM public.stock_movements WHERE item_id = $1', [itemId]);
  await conn.queryRaw('DELETE FROM public.mo_materials WHERE item_id = $1', [itemId]);
  await conn.queryRaw('UPDATE public.manufacturing_orders SET finished_item_id = NULL WHERE finished_item_id = $1', [itemId]);
  await conn.queryRaw('DELETE FROM public.formulation_ingredients WHERE item_id = $1', [itemId]);
  await conn.queryRaw('DELETE FROM public.po_items WHERE item_id = $1', [itemId]);
  await conn.queryRaw('DELETE FROM public.invoice_items WHERE item_id = $1', [itemId]);
  await conn.queryRaw('DELETE FROM public.supplier_price_history WHERE item_id = $1', [itemId]);
  await conn.queryRaw('DELETE FROM public.stock_batches WHERE item_id = $1', [itemId]);
  await conn.queryRaw('DELETE FROM public.items WHERE id = $1', [itemId]);

  await recordAudit(conn, ctx, { action: 'ITEM_DELETED', module: 'inventory', entityType: 'item', entityId: itemId, before: { code: ex.code, nameAr: ex.name_ar } });
  return { deleted: true, id: itemId, code: ex.code };
}

export async function updateWarehouse(
  ctx: AuthContext,
  warehouseId: string,
  input: { code?: string; nameAr?: string; nameEn?: string; location?: string; managerName?: string; isActive?: boolean },
  manager: MultiTenantDbManager = getDbManager(),
  departmentScope?: string
) {
  requirePerm(ctx, 'inventory', 'edit');
  const conn = await openVerifiedTenant(ctx, manager);
  const rows = await conn.queryRaw<Record<string, unknown>>('SELECT * FROM public.warehouses WHERE id = $1', [warehouseId]);
  const ex = rows[0];
  if (!ex) throw new DomainError('NOT_FOUND', 'Warehouse not found', 404);
  assertSameDepartment(String(ex.department ?? ''), departmentScope, 'المستودع');

  const nextCode = input.code?.trim() ? input.code.trim().toUpperCase() : String(ex.code);
  await conn.queryRaw(
    `UPDATE public.warehouses SET code = $1, name_ar = $2, name_en = $3, location = $4, manager_name = $5, is_active = $6 WHERE id = $7`,
    [
      nextCode,
      input.nameAr?.trim() || ex.name_ar,
      input.nameEn !== undefined ? input.nameEn.trim() : ex.name_en,
      input.location !== undefined ? input.location.trim() : ex.location,
      input.managerName !== undefined ? input.managerName.trim() : ex.manager_name,
      input.isActive !== undefined ? input.isActive : ex.is_active,
      warehouseId,
    ]
  );
  await recordAudit(conn, ctx, { action: 'WAREHOUSE_UPDATED', module: 'inventory', entityType: 'warehouse', entityId: warehouseId, after: { code: nextCode } });
  const updated = await conn.queryRaw('SELECT * FROM public.warehouses WHERE id = $1', [warehouseId]);
  return updated[0];
}

export async function deleteWarehouse(
  ctx: AuthContext,
  warehouseId: string,
  manager: MultiTenantDbManager = getDbManager(),
  departmentScope?: string
) {
  requirePerm(ctx, 'inventory', 'delete');
  const conn = await openVerifiedTenant(ctx, manager);
  const rows = await conn.queryRaw<{ id: string; code: string; name_ar: string; department: string }>(
    'SELECT id, code, name_ar, department FROM public.warehouses WHERE id = $1',
    [warehouseId]
  );
  const ex = rows[0];
  if (!ex) throw new DomainError('NOT_FOUND', 'Warehouse not found', 404);
  assertSameDepartment(ex.department, departmentScope, 'المستودع');

  await conn.queryRaw('UPDATE public.items SET default_warehouse_id = NULL WHERE default_warehouse_id = $1', [warehouseId]);
  await conn.queryRaw('UPDATE public.invoices SET warehouse_id = NULL WHERE warehouse_id = $1', [warehouseId]);
  await conn.queryRaw('DELETE FROM public.purchase_orders WHERE warehouse_id = $1', [warehouseId]);
  await conn.queryRaw('DELETE FROM public.stock_reservations WHERE warehouse_id = $1', [warehouseId]);
  await conn.queryRaw('DELETE FROM public.stock_movements WHERE warehouse_id = $1', [warehouseId]);
  await conn.queryRaw('DELETE FROM public.manufacturing_orders WHERE warehouse_id = $1', [warehouseId]);
  await conn.queryRaw('DELETE FROM public.stock_batches WHERE warehouse_id = $1', [warehouseId]);
  await conn.queryRaw('DELETE FROM public.warehouses WHERE id = $1', [warehouseId]);

  await recordAudit(conn, ctx, { action: 'WAREHOUSE_DELETED', module: 'inventory', entityType: 'warehouse', entityId: warehouseId, before: { code: ex.code, nameAr: ex.name_ar } });
  return { deleted: true, id: warehouseId };
}

export async function updateStockBatch(
  ctx: AuthContext,
  batchId: string,
  input: { lotNumber?: string; expiryDate?: string | null; qtyOnHand?: string | number; unitCost?: string | number; status?: string; notes?: string },
  manager: MultiTenantDbManager = getDbManager(),
  departmentScope?: string
) {
  requirePerm(ctx, 'inventory', 'edit');
  const conn = await openVerifiedTenant(ctx, manager);
  const rows = await conn.queryRaw<Record<string, unknown>>(
    `SELECT b.*, i.department AS item_dept FROM public.stock_batches b JOIN public.items i ON i.id = b.item_id WHERE b.id = $1`,
    [batchId]
  );
  const ex = rows[0];
  if (!ex) throw new DomainError('NOT_FOUND', 'Batch not found', 404);
  assertSameDepartment(String(ex.item_dept ?? ''), departmentScope, 'التشغيلة');

  await conn.queryRaw(
    `UPDATE public.stock_batches
     SET lot_number = $1, expiry_date = $2, qty_on_hand = $3, unit_cost = $4, status = $5, notes = $6, version = version + 1
     WHERE id = $7`,
    [
      input.lotNumber?.trim() || ex.lot_number,
      input.expiryDate !== undefined ? (input.expiryDate || null) : ex.expiry_date,
      input.qtyOnHand !== undefined ? roundQty(input.qtyOnHand, 4) : ex.qty_on_hand,
      input.unitCost !== undefined ? roundMoney(input.unitCost, 4) : ex.unit_cost,
      input.status?.trim() || ex.status,
      input.notes !== undefined ? input.notes : ex.notes,
      batchId,
    ]
  );
  await recordAudit(conn, ctx, { action: 'BATCH_UPDATED', module: 'inventory', entityType: 'stock_batch', entityId: batchId, after: { lotNumber: input.lotNumber ?? ex.lot_number } });
  const updated = await conn.queryRaw('SELECT * FROM public.stock_batches WHERE id = $1', [batchId]);
  return updated[0];
}

export async function deleteStockBatch(
  ctx: AuthContext,
  batchId: string,
  manager: MultiTenantDbManager = getDbManager(),
  departmentScope?: string
) {
  requirePerm(ctx, 'inventory', 'delete');
  const conn = await openVerifiedTenant(ctx, manager);
  const rows = await conn.queryRaw<{ id: string; lot_number: string; item_dept: string }>(
    `SELECT b.id, b.lot_number, i.department AS item_dept FROM public.stock_batches b JOIN public.items i ON i.id = b.item_id WHERE b.id = $1`,
    [batchId]
  );
  const ex = rows[0];
  if (!ex) throw new DomainError('NOT_FOUND', 'Batch not found', 404);
  assertSameDepartment(ex.item_dept, departmentScope, 'التشغيلة');

  await conn.queryRaw('UPDATE public.qc_inspections SET batch_id = NULL WHERE batch_id = $1', [batchId]);
  await conn.queryRaw('DELETE FROM public.stock_reservations WHERE batch_id = $1', [batchId]);
  await conn.queryRaw('DELETE FROM public.stock_movements WHERE batch_id = $1', [batchId]);
  await conn.queryRaw('DELETE FROM public.stock_batches WHERE id = $1', [batchId]);
  await recordAudit(conn, ctx, { action: 'BATCH_DELETED', module: 'inventory', entityType: 'stock_batch', entityId: batchId, before: { lotNumber: ex.lot_number } });
  return { deleted: true, id: batchId };
}
