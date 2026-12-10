import {
  add,
  comparePlannedVsActual,
  createMoSchema,
  div,
  generateUuid,
  minDec,
  mul,
  roundMoney,
  roundQty,
  scaleFormulation,
  sub,
  toDec,
} from '@bravo/core';
import { getDbManager, type MultiTenantDbManager } from '@bravo/db';
import { assertSameDepartment, DomainError, makeDocNumber, openVerifiedTenant, recordAudit, requirePerm, type AuthContext } from './context';
import { issueStockByPolicyInternal, receiveBatchInternal, selectBatchesByPolicy } from './inventory.service';
import { postJournalEntryInternal } from './accounting.service';
import { buildPaginationMeta, normalizePagination, toSafeLikePattern, type PaginationInput } from './pagination';
import { inventoryCostPerKg, loadTenantUnitDefinitions } from './unit-costing';

export async function listManufacturingOrdersPaged(
  ctx: AuthContext,
  options?: { department?: string } & PaginationInput,
  manager: MultiTenantDbManager = getDbManager()
) {
  requirePerm(ctx, 'manufacturing', 'view');
  const conn = await openVerifiedTenant(ctx, manager);
  const dep = options?.department && options.department !== 'all' ? options.department : null;
  const pg = normalizePagination(options, { limit: 100, maxLimit: 500 });

  const clauses: string[] = [];
  const params: unknown[] = [];
  if (dep) {
    params.push(dep);
    clauses.push(`mo.department = $${params.length}`);
  }
  if (pg.search) {
    params.push(toSafeLikePattern(pg.search));
    const idx = params.length;
    clauses.push(`(mo.order_no ILIKE $${idx} ESCAPE '\\' OR f.code ILIKE $${idx} ESCAPE '\\' OR f.name_ar ILIKE $${idx} ESCAPE '\\')`);
  }
  const where = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';

  const [countRows, orders] = await Promise.all([
    conn.queryRaw<{ c: string }>(
      `SELECT COUNT(*)::text AS c
       FROM public.manufacturing_orders mo
       JOIN public.formulations f ON f.id = mo.formulation_id
       ${where}`,
      params
    ),
    conn.queryRaw(
      `SELECT mo.*, f.code AS formula_code, f.name_ar AS formula_name_ar, f.name_en AS formula_name_en,
              COALESCE(f.quality_tier, 'medium') AS formula_quality_tier,
              fv.version_no, w.name_ar AS warehouse_name_ar,
              fi.code AS finished_code, fi.name_ar AS finished_name_ar
       FROM public.manufacturing_orders mo
       JOIN public.formulations f ON f.id = mo.formulation_id
       JOIN public.formulation_versions fv ON fv.id = mo.version_id
       JOIN public.warehouses w ON w.id = mo.warehouse_id
       LEFT JOIN public.items fi ON fi.id = mo.finished_item_id
       ${where}
       ORDER BY mo.created_at DESC
       LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, pg.limit, pg.offset]
    ),
  ]);

  return {
    orders,
    pagination: buildPaginationMeta(Number(countRows[0]?.c ?? 0), pg.page, pg.limit),
  };
}

export async function listManufacturingOrders(
  ctx: AuthContext,
  manager: MultiTenantDbManager = getDbManager(),
  department?: string
) {
  const res = await listManufacturingOrdersPaged(ctx, { department, page: 1, limit: 500 }, manager);
  return res.orders;
}

export async function getManufacturingOrderDetail(
  ctx: AuthContext,
  moId: string,
  manager: MultiTenantDbManager = getDbManager(),
  departmentScope?: string
) {
  requirePerm(ctx, 'manufacturing', 'view');
  const conn = await openVerifiedTenant(ctx, manager);
  const rows = await conn.queryRaw<Record<string, unknown>>(
    `SELECT mo.*, f.code AS formula_code, f.name_ar AS formula_name_ar, f.name_en AS formula_name_en,
            COALESCE(f.quality_tier, 'medium') AS formula_quality_tier,
            f.safety_precautions, f.final_specs, f.equipment_required,
            fv.version_no, w.name_ar AS warehouse_name_ar,
            fi.code AS finished_code, fi.name_ar AS finished_name_ar
     FROM public.manufacturing_orders mo
     JOIN public.formulations f ON f.id = mo.formulation_id
     JOIN public.formulation_versions fv ON fv.id = mo.version_id
     JOIN public.warehouses w ON w.id = mo.warehouse_id
     LEFT JOIN public.items fi ON fi.id = mo.finished_item_id
     WHERE mo.id = $1`,
    [moId]
  );
  const order = rows[0];
  if (!order) throw new DomainError('NOT_FOUND', 'Manufacturing order not found', 404);
  assertSameDepartment(String(order.department ?? ''), departmentScope, 'أمر التصنيع');

  const materials = await conn.queryRaw<{
    id: string; item_id: string; material_role: string; required_qty: string; reserved_qty: string;
    issued_qty: string; waste_qty: string; uom_code: string; planned_unit_cost: string; actual_unit_cost: string;
    item_code: string; item_name_ar: string; item_name_en: string;
    total_on_hand: string; total_reserved_all: string;
  }>(
    `SELECT mm.*, i.code AS item_code, i.name_ar AS item_name_ar, i.name_en AS item_name_en,
            COALESCE((SELECT SUM(b.qty_on_hand) FROM public.stock_batches b WHERE b.item_id = i.id AND b.status = 'available'), 0)::text AS total_on_hand,
            COALESCE((SELECT SUM(b.qty_reserved) FROM public.stock_batches b WHERE b.item_id = i.id AND b.status = 'available'), 0)::text AS total_reserved_all
     FROM public.mo_materials mm
     JOIN public.items i ON i.id = mm.item_id
     WHERE mm.mo_id = $1
     ORDER BY mm.material_role ASC, i.code ASC`,
    [moId]
  );

  // Build real-time Shortage Table (Steps 7-8 of Section 13)
  const enrichedMaterials = materials.map((m) => {
    const freeStock = sub(m.total_on_hand, m.total_reserved_all);
    const stillNeeded = sub(m.required_qty, add(m.reserved_qty, m.issued_qty));
    const shortage = stillNeeded.gt(freeStock) ? sub(stillNeeded, freeStock) : toDec(0);
    return {
      ...m,
      free_stock: roundQty(freeStock, 4),
      shortage_qty: roundQty(shortage, 4),
      has_shortage: shortage.gt(0),
    };
  });

  const shortages = enrichedMaterials.filter((m) => m.has_shortage);
  const stages = await conn.queryRaw('SELECT * FROM public.mo_stages WHERE mo_id = $1 ORDER BY stage_no ASC', [moId]);
  const reservations = await conn.queryRaw(
    `SELECT r.*, b.lot_number, i.code AS item_code, i.name_ar AS item_name_ar
     FROM public.stock_reservations r
     JOIN public.stock_batches b ON b.id = r.batch_id
     JOIN public.items i ON i.id = r.item_id
     WHERE r.mo_id = $1 ORDER BY r.created_at ASC`,
    [moId]
  );
  const qcInspections = await conn.queryRaw('SELECT * FROM public.qc_inspections WHERE mo_id = $1 ORDER BY created_at DESC', [moId]);

  const plannedTotal = add(String(order.planned_raw_cost), String(order.planned_pkg_cost), String(order.planned_overhead));
  const actualTotal = add(String(order.actual_raw_cost), String(order.actual_pkg_cost), String(order.actual_overhead));
  const variance = comparePlannedVsActual(
    plannedTotal,
    actualTotal,
    Number(order.planned_units || 1),
    Number(order.completed_units || order.planned_units || 1)
  );

  return { order, materials: enrichedMaterials, shortages, stages, reservations, qcInspections, variance };
}

/**
 * Steps 1-8: Creates a DRAFT Manufacturing Order with BOM & Packaging explosion
 * and computes warehouse shortages.
 * STRICT RULE (Section 13): DOES NOT deduct or reserve inventory upon opening the order!
 */
export async function createManufacturingOrder(
  ctx: AuthContext,
  rawInput: unknown,
  manager: MultiTenantDbManager = getDbManager(),
  departmentScope?: string
) {
  requirePerm(ctx, 'manufacturing', 'create');
  const input = createMoSchema.parse(rawInput);
  const conn = await openVerifiedTenant(ctx, manager);
  const units = await loadTenantUnitDefinitions(ctx, manager);

  const fRows = await conn.queryRaw<{
    id: string; code: string; department: string; current_version: number; finished_item_id: string | null;
  }>('SELECT * FROM public.formulations WHERE id = $1', [input.formulationId]);
  const formula = fRows[0];
  if (!formula) throw new DomainError('NOT_FOUND', 'Formulation not found', 404);
  assertSameDepartment(formula.department, departmentScope, 'التركيبة');

  const whRow = await conn.queryRaw<{ department: string }>('SELECT department FROM public.warehouses WHERE id = $1', [input.warehouseId]);
  if (!whRow[0]) throw new DomainError('NOT_FOUND', 'Warehouse not found', 404);
  assertSameDepartment(whRow[0].department, formula.department, 'المستودع');

  const fgId = input.finishedItemId ?? formula.finished_item_id;
  if (fgId) {
    const fgRow = await conn.queryRaw<{ department: string }>('SELECT department FROM public.items WHERE id = $1', [fgId]);
    if (!fgRow[0]) throw new DomainError('NOT_FOUND', 'Finished item not found', 404);
    assertSameDepartment(fgRow[0].department, formula.department, 'المنتج النهائي');
  }

  const fvRows = await conn.queryRaw<{ id: string }>(
    'SELECT id FROM public.formulation_versions WHERE formulation_id = $1 AND version_no = $2',
    [formula.id, formula.current_version]
  );
  const versionId = fvRows[0]?.id;
  if (!versionId) throw new DomainError('NO_VERSION', 'Formulation has no active version', 400);

  const ings = await conn.queryRaw<{
    item_id: string; addition_order: number; phase: string; percentage: string; avg_cost: string; uom_code: string; item_code: string; name_ar: string;
  }>(
    `SELECT fi.item_id, fi.addition_order, fi.phase, fi.percentage::text, i.avg_cost::text, i.uom_code, i.code AS item_code, i.name_ar
     FROM public.formulation_ingredients fi
     JOIN public.items i ON i.id = fi.item_id
     WHERE fi.version_id = $1 ORDER BY fi.addition_order ASC`,
    [versionId]
  );

  const scaled = scaleFormulation(
    ings.map((i) => ({
      itemId: i.item_id, itemCode: i.item_code, itemName: i.name_ar,
      additionOrder: i.addition_order, phase: i.phase, percentage: i.percentage,
      unitCostPerKg: inventoryCostPerKg({ itemId: i.item_id, itemCode: i.item_code, avgCost: i.avg_cost, uomCode: i.uom_code }, units),
    })),
    input.plannedWeightKg
  );

  const plannedUnits = Math.max(1, Math.floor(div(mul(input.plannedWeightKg, 1000), input.unitWeightG).toNumber()));
  const moId = generateUuid();
  const orderNo = makeDocNumber('MO');
  const lotNo = `FG-${formula.department.slice(0, 3).toUpperCase()}-${orderNo.slice(-6)}`;

  let plannedPkgCost = toDec(0);
  const pkgLines: { itemId: string; role: string; reqQty: string; cost: string; uom: string }[] = [];
  for (const pk of input.packagingItems) {
    const pRows = await conn.queryRaw<{ avg_cost: string; uom_code: string; department: string }>(
      'SELECT avg_cost::text, uom_code, department FROM public.items WHERE id = $1',
      [pk.itemId]
    );
    if (!pRows[0]) continue;
    assertSameDepartment(pRows[0].department, formula.department, 'مادة التغليف');
    const req = mul(plannedUnits, pk.qtyPerUnit);
    plannedPkgCost = plannedPkgCost.plus(mul(req, pRows[0].avg_cost));
    pkgLines.push({ itemId: pk.itemId, role: pk.role, reqQty: roundQty(req, 4), cost: pRows[0].avg_cost, uom: pRows[0].uom_code });
  }

  await conn.queryRaw(
    `INSERT INTO public.manufacturing_orders (id, order_no, formulation_id, version_id, finished_item_id, warehouse_id, department, planned_weight_kg, unit_weight_g, planned_units, status, planned_raw_cost, planned_pkg_cost, planned_overhead, output_lot_number, notes, created_by)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'draft',$11,$12,$13,$14,$15,$16)`,
    [
      moId, orderNo, formula.id, versionId, input.finishedItemId ?? formula.finished_item_id,
      input.warehouseId, formula.department, roundQty(input.plannedWeightKg, 4),
      roundQty(input.unitWeightG, 4), plannedUnits, scaled.totalIngredientCost,
      roundMoney(plannedPkgCost, 4), roundMoney(input.plannedOverhead, 4),
      lotNo, input.notes ?? '', ctx.fullName,
    ]
  );

  for (const ing of scaled.ingredients) {
    await conn.queryRaw(
      `INSERT INTO public.mo_materials (id, mo_id, item_id, material_role, required_qty, uom_code, planned_unit_cost)
       VALUES ($1,$2,$3,'raw',$4,'kg',$5)`,
      [generateUuid(), moId, ing.itemId, ing.qtyKg, ing.unitCostPerKg]
    );
  }
  for (const pk of pkgLines) {
    await conn.queryRaw(
      `INSERT INTO public.mo_materials (id, mo_id, item_id, material_role, required_qty, uom_code, planned_unit_cost)
       VALUES ($1,$2,$3,$4,$5,$6,$7)`,
      [generateUuid(), moId, pk.itemId, pk.role, pk.reqQty, pk.uom, pk.cost]
    );
  }

  // Copy formulation preparation steps into MO execution stages
  const steps = await conn.queryRaw<{ step_no: number; title: string; temperature_c: string; stirring_rpm: number; stirring_minutes: number }>(
    'SELECT step_no, title, temperature_c::text, stirring_rpm, stirring_minutes FROM public.formulation_steps WHERE version_id = $1 ORDER BY step_no ASC',
    [versionId]
  );
  if (steps.length > 0) {
    for (const st of steps) {
      await conn.queryRaw(
        `INSERT INTO public.mo_stages (id, mo_id, stage_no, stage_name, temperature_c, stirring_rpm, duration_min, status)
         VALUES ($1,$2,$3,$4,$5,$6,$7,'pending')`,
        [generateUuid(), moId, st.step_no, st.title, st.temperature_c, st.stirring_rpm, st.stirring_minutes]
      );
    }
  } else {
    const defaultStages = ['وزن وتجهيز الخامات', 'الخلط والتصنيع', 'التعبئة والتغليف', 'فحص الجودة النهائي'];
    for (let i = 0; i < defaultStages.length; i++) {
      await conn.queryRaw(
        `INSERT INTO public.mo_stages (id, mo_id, stage_no, stage_name, status) VALUES ($1,$2,$3,$4,'pending')`,
        [generateUuid(), moId, i + 1, defaultStages[i]]
      );
    }
  }

  await recordAudit(conn, ctx, { action: 'MO_CREATED_DRAFT', module: 'manufacturing', entityType: 'manufacturing_order', entityId: moId, after: { orderNo, plannedWeightKg: input.plannedWeightKg, plannedUnits, stockDeducted: false } });
  return getManufacturingOrderDetail(ctx, moId, manager);
}

/**
 * Step 10: Convert shortages from MO directly into a Purchase Request.
 */
export async function convertShortagesToPurchaseRequest(
  ctx: AuthContext,
  moId: string,
  manager: MultiTenantDbManager = getDbManager(),
  departmentScope?: string
) {
  requirePerm(ctx, 'purchasing', 'create');
  const detail = await getManufacturingOrderDetail(ctx, moId, manager, departmentScope);
  if (detail.shortages.length === 0) {
    throw new DomainError('NO_SHORTAGES', 'All required materials are currently available in warehouses.');
  }
  const conn = await openVerifiedTenant(ctx, manager);
  const prId = generateUuid();
  const reqNo = makeDocNumber('PR');
  const moDept = String(detail.order.department || 'detergents');
  const items = detail.shortages.map((s) => ({
    itemId: s.item_id,
    itemCode: s.item_code,
    itemName: s.item_name_ar,
    qty: Number(s.shortage_qty),
    uom: s.uom_code,
  }));
  await conn.queryRaw(
    `INSERT INTO public.purchase_requests (id, request_no, department, source_mo_id, status, items_json, notes, requested_by)
     VALUES ($1,$2,$3,$4,'open',$5,$6,$7)`,
    [prId, reqNo, moDept, moId, JSON.stringify(items), `نواقص تلقائية من أمر التصنيع ${String(detail.order.order_no)}`, ctx.fullName]
  );
  await recordAudit(conn, ctx, { action: 'SHORTAGES_CONVERTED_TO_PR', module: 'manufacturing', entityType: 'purchase_request', entityId: prId, after: { moId, reqNo, department: moDept, count: items.length } });
  return { id: prId, requestNo: reqNo, department: moDept, items };
}

/**
 * Steps 11-12: Approve MO & RESERVE available quantities across batches (FIFO/FEFO).
 * STRICT RULE: Stock `qty_on_hand` is NOT deducted here — only `qty_reserved` increments!
 */
export async function approveAndReserveMo(
  ctx: AuthContext,
  moId: string,
  manager: MultiTenantDbManager = getDbManager(),
  departmentScope?: string
) {
  requirePerm(ctx, 'manufacturing', 'approve');
  const conn = await openVerifiedTenant(ctx, manager);
  const rows = await conn.queryRaw<{ id: string; order_no: string; status: string; department: string }>(
    'SELECT id, order_no, status, department FROM public.manufacturing_orders WHERE id = $1',
    [moId]
  );
  const mo = rows[0];
  if (!mo) throw new DomainError('NOT_FOUND', 'Manufacturing order not found', 404);
  assertSameDepartment(mo.department, departmentScope, 'أمر التصنيع');
  if (mo.status !== 'draft') throw new DomainError('INVALID_STATE', `Only draft orders can be approved (current: ${mo.status}).`, 409);

  const mats = await conn.queryRaw<{ id: string; item_id: string; required_qty: string; reserved_qty: string }>(
    'SELECT id, item_id, required_qty::text, reserved_qty::text FROM public.mo_materials WHERE mo_id = $1',
    [moId]
  );

  for (const m of mats) {
    let need = sub(m.required_qty, m.reserved_qty);
    if (need.lte(0)) continue;
    const { batches } = await selectBatchesByPolicy(conn, m.item_id, null);
    let reservedNow = toDec(0);

    for (const b of batches) {
      if (need.lte(0)) break;
      const free = sub(b.qty_on_hand, b.qty_reserved);
      if (free.lte(0)) continue;
      const take = minDec(need, free);

      await conn.queryRaw(
        'UPDATE public.stock_batches SET qty_reserved = qty_reserved + $1, version = version + 1 WHERE id = $2',
        [roundQty(take, 4), b.id]
      );
      await conn.queryRaw(
        `INSERT INTO public.stock_reservations (id, mo_id, item_id, batch_id, warehouse_id, qty_reserved, status)
         VALUES ($1,$2,$3,$4,$5,$6,'active')`,
        [generateUuid(), moId, m.item_id, b.id, b.warehouse_id, roundQty(take, 4)]
      );
      await conn.queryRaw(
        `INSERT INTO public.stock_movements (id, movement_type, item_id, batch_id, warehouse_id, qty, unit_cost, total_cost, doc_type, doc_id, notes, created_by)
         VALUES ($1,'reserve',$2,$3,$4,$5,$6,$7,'manufacturing_order',$8,$9,$10)`,
        [generateUuid(), m.item_id, b.id, b.warehouse_id, roundQty(take, 4), b.unit_cost, roundMoney(mul(take, b.unit_cost), 4), mo.order_no, `حجز خامات لأمر التصنيع ${mo.order_no}`, ctx.fullName]
      );
      reservedNow = reservedNow.plus(take);
      need = sub(need, take);
    }

    await conn.queryRaw('UPDATE public.mo_materials SET reserved_qty = reserved_qty + $1 WHERE id = $2', [roundQty(reservedNow, 4), m.id]);
  }

  await conn.queryRaw(
    `UPDATE public.manufacturing_orders SET status = 'approved', approved_by = $1, approved_at = NOW(), version = version + 1, updated_at = NOW() WHERE id = $2`,
    [ctx.fullName, moId]
  );

  await recordAudit(conn, ctx, { action: 'MO_APPROVED_AND_RESERVED', module: 'manufacturing', entityType: 'manufacturing_order', entityId: moId });
  return getManufacturingOrderDetail(ctx, moId, manager);
}

/**
 * Steps 13-15: Issue actual materials (DEDUCTS `qty_on_hand` here!), log waste, start production, post WIP journal.
 */
export async function issueMaterialsAndStartMo(
  ctx: AuthContext,
  moId: string,
  actualLines?: { itemId: string; actualQty: string | number; wasteQty?: string | number }[],
  actualOverhead?: string | number,
  manager: MultiTenantDbManager = getDbManager(),
  departmentScope?: string
) {
  requirePerm(ctx, 'manufacturing', 'issue');
  const conn = await openVerifiedTenant(ctx, manager);
  const rows = await conn.queryRaw<{
    id: string; order_no: string; status: string; department: string; planned_overhead: string;
  }>('SELECT id, order_no, status, department, planned_overhead::text FROM public.manufacturing_orders WHERE id = $1', [moId]);
  const mo = rows[0];
  if (!mo) throw new DomainError('NOT_FOUND', 'Manufacturing order not found', 404);
  assertSameDepartment(mo.department, departmentScope, 'أمر التصنيع');
  if (!['approved', 'in_progress'].includes(mo.status)) {
    throw new DomainError('INVALID_STATE', `MO must be approved before issuing materials (current: ${mo.status}).`, 409);
  }

  const mats = await conn.queryRaw<{
    id: string; item_id: string; material_role: string; required_qty: string; issued_qty: string;
  }>('SELECT id, item_id, material_role, required_qty::text, issued_qty::text FROM public.mo_materials WHERE mo_id = $1', [moId]);

  const overrideMap = new Map((actualLines ?? []).map((l) => [l.itemId, l]));
  let addedRawCost = toDec(0);
  let addedPkgCost = toDec(0);
  let addedWasteKg = toDec(0);

  for (const m of mats) {
    const ov = overrideMap.get(m.item_id);
    const defaultToIssue = sub(m.required_qty, m.issued_qty);
    const qtyToIssue = ov ? toDec(ov.actualQty) : defaultToIssue;
    if (qtyToIssue.lte(0)) continue;

    const waste = ov?.wasteQty ? toDec(ov.wasteQty) : toDec(0);
    const totalConsume = add(qtyToIssue, waste);

    const issued = await issueStockByPolicyInternal(conn, {
      itemId: m.item_id,
      qty: totalConsume.toString(),
      movementType: 'mo_issue',
      docType: 'manufacturing_order',
      docId: mo.order_no,
      notes: `صرف فعلي لأمر التصنيع ${mo.order_no}${waste.gt(0) ? ` (يشمل فاقد ${roundQty(waste, 3)})` : ''}`,
      createdBy: ctx.fullName,
      allowConsumeReservedForMoId: moId,
    });

    await conn.queryRaw(
      `UPDATE public.mo_materials SET issued_qty = issued_qty + $1, waste_qty = waste_qty + $2, actual_unit_cost = $3 WHERE id = $4`,
      [roundQty(qtyToIssue, 4), roundQty(waste, 4), issued.weightedUnitCost, m.id]
    );

    if (m.material_role === 'raw') {
      addedRawCost = addedRawCost.plus(issued.totalCost);
      addedWasteKg = addedWasteKg.plus(waste);
    } else {
      addedPkgCost = addedPkgCost.plus(issued.totalCost);
    }
  }

  const overheadVal = actualOverhead !== undefined ? toDec(actualOverhead) : toDec(0);

  await conn.queryRaw(
    `UPDATE public.manufacturing_orders
     SET status = 'in_progress',
         started_at = COALESCE(started_at, NOW()),
         actual_raw_cost = actual_raw_cost + $1,
         actual_pkg_cost = actual_pkg_cost + $2,
         actual_overhead = actual_overhead + $3,
         waste_qty_kg = waste_qty_kg + $4,
         version = version + 1,
         updated_at = NOW()
     WHERE id = $5`,
    [roundMoney(addedRawCost, 4), roundMoney(addedPkgCost, 4), roundMoney(overheadVal, 4), roundQty(addedWasteKg, 4), moId]
  );

  // Double-entry WIP journal (Dr 1142 WIP / Cr 1140 Raw & 1141 Packaging)
  const cc = mo.department === 'detergents' ? 'CC-DET' : mo.department === 'cosmetics' ? 'CC-COS' : 'CC-PER';
  const totalIssued = add(addedRawCost, addedPkgCost);
  if (totalIssued.gt(0)) {
    const lines = [{ accountCode: '1142', costCenterCode: cc, description: `تحميل إنتاج تحت التشغيل ${mo.order_no}`, debit: roundMoney(totalIssued, 4), credit: '0' }];
    if (addedRawCost.gt(0)) lines.push({ accountCode: '1140', costCenterCode: cc, description: 'صرف خامات للتصنيع', debit: '0', credit: roundMoney(addedRawCost, 4) });
    if (addedPkgCost.gt(0)) lines.push({ accountCode: '1141', costCenterCode: cc, description: 'صرف عبوات وتغليف', debit: '0', credit: roundMoney(addedPkgCost, 4) });
    await postJournalEntryInternal(conn, {
      description: `صرف خامات لأمر التصنيع ${mo.order_no}`,
      docType: 'manufacturing_issue',
      docId: moId,
      department: mo.department,
      lines,
      createdBy: ctx.fullName,
    });
  }

  await recordAudit(conn, ctx, { action: 'MO_MATERIALS_ISSUED', module: 'manufacturing', entityType: 'manufacturing_order', entityId: moId, after: { addedRawCost: roundMoney(addedRawCost, 4), addedPkgCost: roundMoney(addedPkgCost, 4) } });
  return getManufacturingOrderDetail(ctx, moId, manager);
}

export async function updateMoStage(
  ctx: AuthContext,
  moId: string,
  stageId: string,
  input: { status: 'pending' | 'running' | 'done' | 'failed'; operatorName?: string; temperatureC?: number; stirringRpm?: number; notes?: string },
  manager: MultiTenantDbManager = getDbManager(),
  departmentScope?: string
) {
  requirePerm(ctx, 'manufacturing', 'edit');
  const conn = await openVerifiedTenant(ctx, manager);
  if (departmentScope) {
    const moRow = await conn.queryRaw<{ department: string }>('SELECT department FROM public.manufacturing_orders WHERE id = $1', [moId]);
    if (!moRow[0]) throw new DomainError('NOT_FOUND', 'Manufacturing order not found', 404);
    assertSameDepartment(moRow[0].department, departmentScope, 'أمر التصنيع');
  }
  await conn.queryRaw(
    `UPDATE public.mo_stages
     SET status = $1,
         operator_name = COALESCE($2, operator_name),
         temperature_c = COALESCE($3, temperature_c),
         stirring_rpm = COALESCE($4, stirring_rpm),
         notes = COALESCE($5, notes),
         started_at = CASE WHEN $1 = 'running' AND started_at IS NULL THEN NOW() ELSE started_at END,
         completed_at = CASE WHEN $1 IN ('done','failed') THEN NOW() ELSE completed_at END
     WHERE id = $6 AND mo_id = $7`,
    [input.status, input.operatorName ?? null, input.temperatureC ?? null, input.stirringRpm ?? null, input.notes ?? null, stageId, moId]
  );
  return getManufacturingOrderDetail(ctx, moId, manager);
}

/**
 * Steps 16-19: Complete MO (supports partial completion & full completion), receive FG batch,
 * auto-create QC inspection record (or enforce QC gate), post FG receipt journal!
 */
export async function completeManufacturingOrder(
  ctx: AuthContext,
  moId: string,
  input: { completedUnits: number; scrapUnits?: number; actualOverhead?: string | number; targetWarehouseId?: string; isPartial?: boolean; bypassQcGate?: boolean },
  manager: MultiTenantDbManager = getDbManager(),
  departmentScope?: string
) {
  requirePerm(ctx, 'manufacturing', 'approve');
  const conn = await openVerifiedTenant(ctx, manager);
  const rows = await conn.queryRaw<{
    id: string; order_no: string; status: string; department: string; formulation_id: string;
    finished_item_id: string | null; warehouse_id: string; planned_units: number; completed_units: number;
    actual_raw_cost: string; actual_pkg_cost: string; actual_overhead: string; planned_overhead: string; output_lot_number: string;
  }>('SELECT * FROM public.manufacturing_orders WHERE id = $1', [moId]);
  const mo = rows[0];
  if (!mo) throw new DomainError('NOT_FOUND', 'Manufacturing order not found', 404);
  assertSameDepartment(mo.department, departmentScope, 'أمر التصنيع');
  if (!['in_progress', 'qc_pending'].includes(mo.status)) {
    throw new DomainError('INVALID_STATE', `MO must be in_progress or qc_pending to complete (current: ${mo.status}).`, 409);
  }
  if (input.completedUnits <= 0) throw new DomainError('INVALID_UNITS', 'Completed units must be > 0.');

  // Optional QC approval gate when completing final batch
  const qcSetting = await conn.queryRaw<{ value_json: string; enabled: boolean }>(
    `SELECT value_json, enabled FROM public.settings WHERE engine = 'permissions_workflow' AND key = 'requireQcBeforeFgReceipt' AND section_scope = 'global'`
  );
  const qcRequired = !input.bypassQcGate && qcSetting[0]?.enabled && JSON.parse(qcSetting[0].value_json) === true;
  if (qcRequired) {
    const approvedQc = await conn.queryRaw<{ id: string }>(
      `SELECT id FROM public.qc_inspections WHERE mo_id = $1 AND status = 'approved' LIMIT 1`,
      [moId]
    );
    if (approvedQc.length === 0) {
      // Automatically queue final QC inspection and move MO to `qc_pending`
      const pendingQc = await conn.queryRaw<{ id: string }>(
        `SELECT id FROM public.qc_inspections WHERE mo_id = $1 AND status = 'pending' LIMIT 1`,
        [moId]
      );
      if (pendingQc.length === 0) {
        await conn.queryRaw(
          `INSERT INTO public.qc_inspections (id, inspection_no, department, inspection_type, mo_id, item_id, formulation_id, lot_number, status, parameters_json, inspector_name, notes)
           VALUES ($1,$2,$3,'final',$4,$5,$6,$7,'pending',$8,$9,'تم إنشاؤه تلقائيًا قبل اعتماد المنتج النهائي')`,
          [
            generateUuid(), makeDocNumber('QC'), mo.department, moId, mo.finished_item_id, mo.formulation_id, mo.output_lot_number,
            JSON.stringify([
              { name: 'الأس الهيدروجيني pH', spec: 'ضمن المواصفة', actual: '', passed: false },
              { name: 'اللزوجة', spec: 'ضمن المواصفة', actual: '', passed: false },
              { name: 'اللون والرائحة والتجانس', spec: 'مطابق للعينة', actual: '', passed: false },
            ]),
            ctx.fullName,
          ]
        );
      }
      await conn.queryRaw(`UPDATE public.manufacturing_orders SET status = 'qc_pending', updated_at = NOW() WHERE id = $1`, [moId]);
      throw new DomainError(
        'QC_APPROVAL_REQUIRED',
        `Final QC inspection must be approved before receiving finished goods for ${mo.order_no}. A QC inspection ticket is ready in Quality Control.`,
        409
      );
    }
  }

  const overheadAdd = input.actualOverhead !== undefined ? toDec(input.actualOverhead) : (toDec(mo.actual_overhead).isZero() ? toDec(mo.planned_overhead) : toDec(0));
  const totalActualCost = add(mo.actual_raw_cost, mo.actual_pkg_cost, mo.actual_overhead, overheadAdd);
  const newCompletedTotal = Number(mo.completed_units) + Number(input.completedUnits);
  const totalScrap = Number(input.scrapUnits ?? 0);
  const unitCost = div(totalActualCost, Math.max(1, newCompletedTotal));

  let fgWhId = input.targetWarehouseId;
  if (fgWhId) {
    const tWh = await conn.queryRaw<{ department: string }>('SELECT department FROM public.warehouses WHERE id = $1', [fgWhId]);
    if (!tWh[0]) throw new DomainError('NOT_FOUND', 'Target warehouse not found', 404);
    assertSameDepartment(tWh[0].department, mo.department, 'مستودع الاستلام');
  } else {
    const deptCode = mo.department === 'detergents' ? 'DET' : mo.department === 'cosmetics' ? 'COS' : 'PER';
    const fgWh = await conn.queryRaw<{ id: string }>(
      `SELECT id FROM public.warehouses WHERE code = $1 AND department = $2 LIMIT 1`,
      [`WH-${deptCode}-FG`, mo.department]
    );
    fgWhId = fgWh[0]?.id ?? mo.warehouse_id;
  }

  let receivedBatchId: string | null = null;
  if (mo.finished_item_id) {
    const rec = await receiveBatchInternal(conn, {
      itemId: mo.finished_item_id,
      warehouseId: fgWhId,
      qty: input.completedUnits,
      unitCost: roundMoney(unitCost, 4),
      lotNumber: input.isPartial ? `${mo.output_lot_number}-P${newCompletedTotal}` : mo.output_lot_number,
      expiryDate: new Date(Date.now() + 540 * 86400000).toISOString(),
      movementType: 'mo_receipt',
      docType: 'manufacturing_order',
      docId: mo.order_no,
      notes: `توريد منتج نهائي من أمر التصنيع ${mo.order_no}`,
      createdBy: ctx.fullName,
    });
    receivedBatchId = rec.batchId;
  }

  const isDone = !input.isPartial && newCompletedTotal >= Number(mo.planned_units);
  const nextStatus = input.isPartial ? 'in_progress' : 'completed';

  await conn.queryRaw(
    `UPDATE public.manufacturing_orders
     SET completed_units = $1,
         scrap_units = scrap_units + $2,
         actual_overhead = actual_overhead + $3,
         status = $4,
         completed_at = CASE WHEN $4 = 'completed' THEN NOW() ELSE completed_at END,
         version = version + 1,
         updated_at = NOW()
     WHERE id = $5`,
    [newCompletedTotal, totalScrap, roundMoney(overheadAdd, 4), nextStatus, moId]
  );

  // Release any leftover unused reservations when order completes
  if (nextStatus === 'completed' || isDone) {
    await releaseUnusedReservations(conn, moId, mo.order_no, ctx.fullName);
  }

  // Post Finished Goods double-entry journal (Dr 1143 FG / Cr 1142 WIP + 5110 Overhead applied)
  const batchValue = mul(input.completedUnits, unitCost);
  if (batchValue.gt(0)) {
    const cc = mo.department === 'detergents' ? 'CC-DET' : mo.department === 'cosmetics' ? 'CC-COS' : 'CC-PER';
    const wipCredit = sub(batchValue, overheadAdd);
    const lines = [
      { accountCode: '1143', costCenterCode: cc, description: `استلام منتج نهائي ${mo.order_no}`, debit: roundMoney(batchValue, 4), credit: '0' },
    ];
    if (wipCredit.gt(0)) {
      lines.push({ accountCode: '1142', costCenterCode: cc, description: 'إقفال إنتاج تحت التشغيل', debit: '0', credit: roundMoney(wipCredit, 4) });
    }
    if (overheadAdd.gt(0)) {
      lines.push({ accountCode: '2130', costCenterCode: cc, description: 'تحميل مصاريف تشغيل وعمالة تصنيع', debit: '0', credit: roundMoney(overheadAdd, 4) });
    }
    await postJournalEntryInternal(conn, {
      description: `استلام إنتاج تام الصنع لأمر التصنيع ${mo.order_no} (${input.completedUnits} وحدة)`,
      docType: 'manufacturing_receipt',
      docId: moId,
      department: mo.department,
      lines,
      createdBy: ctx.fullName,
    });
  }

  await recordAudit(conn, ctx, { action: 'MO_COMPLETED', module: 'manufacturing', entityType: 'manufacturing_order', entityId: moId, after: { completedUnits: input.completedUnits, nextStatus, receivedBatchId, unitCost: roundMoney(unitCost, 4) } });
  return getManufacturingOrderDetail(ctx, moId, manager);
}

async function releaseUnusedReservations(
  conn: Awaited<ReturnType<typeof openVerifiedTenant>>,
  moId: string,
  orderNo: string,
  actorName: string
) {
  const activeRes = await conn.queryRaw<{ id: string; item_id: string; batch_id: string; warehouse_id: string; qty_reserved: string; qty_issued: string }>(
    `SELECT id, item_id, batch_id, warehouse_id, qty_reserved::text, qty_issued::text
     FROM public.stock_reservations WHERE mo_id = $1 AND status = 'active'`,
    [moId]
  );
  for (const r of activeRes) {
    const leftover = sub(r.qty_reserved, r.qty_issued);
    if (leftover.gt(0)) {
      await conn.queryRaw(
        `UPDATE public.stock_batches SET qty_reserved = GREATEST(0, qty_reserved - $1), version = version + 1 WHERE id = $2`,
        [roundQty(leftover, 4), r.batch_id]
      );
      await conn.queryRaw(
        `INSERT INTO public.stock_movements (id, movement_type, item_id, batch_id, warehouse_id, qty, unit_cost, total_cost, doc_type, doc_id, notes, created_by)
         VALUES ($1,'release',$2,$3,$4,$5,0,0,'manufacturing_order',$6,$7,$8)`,
        [generateUuid(), r.item_id, r.batch_id, r.warehouse_id, roundQty(leftover.neg(), 4), orderNo, `فك حجز خامات غير مستخدمة لأمر ${orderNo}`, actorName]
      );
    }
    await conn.queryRaw(`UPDATE public.stock_reservations SET status = 'released' WHERE id = $1`, [r.id]);
  }
}

export async function cancelManufacturingOrder(
  ctx: AuthContext,
  moId: string,
  reason: string,
  manager: MultiTenantDbManager = getDbManager(),
  departmentScope?: string
) {
  requirePerm(ctx, 'manufacturing', 'cancel');
  const conn = await openVerifiedTenant(ctx, manager);
  const rows = await conn.queryRaw<{ order_no: string; status: string; department: string }>(
    'SELECT order_no, status, department FROM public.manufacturing_orders WHERE id = $1',
    [moId]
  );
  if (!rows[0]) throw new DomainError('NOT_FOUND', 'MO not found', 404);
  assertSameDepartment(rows[0].department, departmentScope, 'أمر التصنيع');
  if (rows[0].status === 'completed') throw new DomainError('CANNOT_CANCEL_COMPLETED', 'Cannot cancel a completed order.', 409);

  await releaseUnusedReservations(conn, moId, rows[0].order_no, ctx.fullName);
  await conn.queryRaw(
    `UPDATE public.manufacturing_orders SET status = 'cancelled', notes = CONCAT(notes, ' | إلغاء: ', $1::text), version = version + 1, updated_at = NOW() WHERE id = $2`,
    [reason || 'Cancelled by manager', moId]
  );
  await recordAudit(conn, ctx, { action: 'MO_CANCELLED', module: 'manufacturing', entityType: 'manufacturing_order', entityId: moId, after: { reason } });
  return getManufacturingOrderDetail(ctx, moId, manager);
}

export async function createReworkOrder(
  ctx: AuthContext,
  parentMoId: string,
  reworkWeightKg: number,
  manager: MultiTenantDbManager = getDbManager(),
  departmentScope?: string
) {
  requirePerm(ctx, 'manufacturing', 'create');
  const conn = await openVerifiedTenant(ctx, manager);
  const pRows = await conn.queryRaw<{ formulation_id: string; warehouse_id: string; finished_item_id: string | null; unit_weight_g: string; order_no: string; department: string }>(
    'SELECT formulation_id, warehouse_id, finished_item_id, unit_weight_g::text, order_no, department FROM public.manufacturing_orders WHERE id = $1',
    [parentMoId]
  );
  const parent = pRows[0];
  if (!parent) throw new DomainError('NOT_FOUND', 'Parent MO not found', 404);
  assertSameDepartment(parent.department, departmentScope, 'أمر التصنيع الأصلي');

  const created = await createManufacturingOrder(ctx, {
    formulationId: parent.formulation_id,
    warehouseId: parent.warehouse_id,
    finishedItemId: parent.finished_item_id,
    plannedWeightKg: reworkWeightKg,
    unitWeightG: parent.unit_weight_g,
    notes: `أمر إعادة تشغيل (Rework) مرتبط بالأمر ${parent.order_no}`,
  }, manager, departmentScope);

  await conn.queryRaw('UPDATE public.manufacturing_orders SET parent_mo_id = $1 WHERE id = $2', [parentMoId, created.order.id]);
  return created;
}

export async function updateManufacturingOrder(
  ctx: AuthContext,
  moId: string,
  input: {
    plannedWeightKg?: string | number;
    unitWeightG?: string | number;
    plannedPkgCost?: string | number;
    plannedOverhead?: string | number;
    actualPkgCost?: string | number;
    actualOverhead?: string | number;
    completedUnits?: number;
    wasteQtyKg?: string | number;
    scrapUnits?: number;
    outputLotNumber?: string;
    status?: string;
    notes?: string;
  },
  manager: MultiTenantDbManager = getDbManager(),
  departmentScope?: string
) {
  requirePerm(ctx, 'manufacturing', 'edit');
  const conn = await openVerifiedTenant(ctx, manager);
  const rows = await conn.queryRaw<Record<string, unknown>>('SELECT * FROM public.manufacturing_orders WHERE id = $1', [moId]);
  const ex = rows[0];
  if (!ex) throw new DomainError('NOT_FOUND', 'Manufacturing order not found', 404);
  assertSameDepartment(String(ex.department ?? ''), departmentScope, 'أمر التصنيع');

  const nextWeight = input.plannedWeightKg !== undefined ? roundQty(input.plannedWeightKg, 4) : String(ex.planned_weight_kg);
  const nextUnitG = input.unitWeightG !== undefined ? roundQty(input.unitWeightG, 4) : String(ex.unit_weight_g);
  const nextPlannedUnits = toDec(nextUnitG).gt(0)
    ? Math.max(1, Math.floor(Number(mul(nextWeight, 1000).div(toDec(nextUnitG)).toString())))
    : Number(ex.planned_units ?? 0);

  await conn.queryRaw(
    `UPDATE public.manufacturing_orders
     SET planned_weight_kg = $1, unit_weight_g = $2, planned_units = $3,
         planned_pkg_cost = $4, planned_overhead = $5,
         actual_pkg_cost = $6, actual_overhead = $7,
         completed_units = $8, waste_qty_kg = $9, scrap_units = $10,
         output_lot_number = $11, status = $12, notes = $13,
         version = version + 1, updated_at = NOW()
     WHERE id = $14`,
    [
      nextWeight,
      nextUnitG,
      nextPlannedUnits,
      input.plannedPkgCost !== undefined ? roundMoney(input.plannedPkgCost, 4) : ex.planned_pkg_cost,
      input.plannedOverhead !== undefined ? roundMoney(input.plannedOverhead, 4) : ex.planned_overhead,
      input.actualPkgCost !== undefined ? roundMoney(input.actualPkgCost, 4) : ex.actual_pkg_cost,
      input.actualOverhead !== undefined ? roundMoney(input.actualOverhead, 4) : ex.actual_overhead,
      input.completedUnits !== undefined ? Number(input.completedUnits) : ex.completed_units,
      input.wasteQtyKg !== undefined ? roundQty(input.wasteQtyKg, 4) : ex.waste_qty_kg,
      input.scrapUnits !== undefined ? Number(input.scrapUnits) : ex.scrap_units,
      input.outputLotNumber !== undefined ? input.outputLotNumber.trim() : ex.output_lot_number,
      input.status?.trim() || ex.status,
      input.notes !== undefined ? input.notes : ex.notes,
      moId,
    ]
  );

  await recordAudit(conn, ctx, { action: 'MO_UPDATED', module: 'manufacturing', entityType: 'manufacturing_order', entityId: moId, after: { orderNo: ex.order_no, plannedWeightKg: nextWeight } });
  return getManufacturingOrderDetail(ctx, moId, manager, departmentScope);
}

export async function deleteManufacturingOrder(
  ctx: AuthContext,
  moId: string,
  manager: MultiTenantDbManager = getDbManager(),
  departmentScope?: string
) {
  requirePerm(ctx, 'manufacturing', 'delete');
  const conn = await openVerifiedTenant(ctx, manager);
  const rows = await conn.queryRaw<{ id: string; order_no: string; department: string }>(
    'SELECT id, order_no, department FROM public.manufacturing_orders WHERE id = $1',
    [moId]
  );
  const ex = rows[0];
  if (!ex) throw new DomainError('NOT_FOUND', 'Manufacturing order not found', 404);
  assertSameDepartment(ex.department, departmentScope, 'أمر التصنيع');

  // Release any active stock reservations before deleting
  const resRows = await conn.queryRaw<{ batch_id: string; qty_reserved: string }>(
    `SELECT batch_id, qty_reserved::text FROM public.stock_reservations WHERE mo_id = $1 AND status = 'active'`,
    [moId]
  );
  for (const r of resRows) {
    await conn.queryRaw(
      'UPDATE public.stock_batches SET qty_reserved = GREATEST(0, qty_reserved - $1), version = version + 1 WHERE id = $2',
      [r.qty_reserved, r.batch_id]
    );
  }
  await conn.queryRaw('UPDATE public.qc_inspections SET mo_id = NULL WHERE mo_id = $1', [moId]);
  await conn.queryRaw('UPDATE public.purchase_requests SET source_mo_id = NULL WHERE source_mo_id = $1', [moId]);
  await conn.queryRaw('UPDATE public.manufacturing_orders SET parent_mo_id = NULL WHERE parent_mo_id = $1', [moId]);
  await conn.queryRaw('DELETE FROM public.manufacturing_orders WHERE id = $1', [moId]);

  await recordAudit(conn, ctx, { action: 'MO_DELETED', module: 'manufacturing', entityType: 'manufacturing_order', entityId: moId, before: { orderNo: ex.order_no } });
  return { deleted: true, id: moId, orderNo: ex.order_no };
}
