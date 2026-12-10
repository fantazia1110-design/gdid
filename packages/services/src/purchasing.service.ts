import { add, div, generateUuid, mul, roundMoney, roundQty, toDec } from '@bravo/core';
import { getDbManager, type MultiTenantDbManager } from '@bravo/db';
import { assertSameDepartment, deptToCostCenter, DomainError, makeDocNumber, normalizeDepartment, openVerifiedTenant, recordAudit, requirePerm, type AuthContext } from './context';
import { receiveBatchInternal } from './inventory.service';
import { postJournalEntryInternal } from './accounting.service';
import { buildPaginationMeta, normalizePagination, type PaginationInput } from './pagination';

export async function listPurchasing(
  ctx: AuthContext,
  manager: MultiTenantDbManager = getDbManager(),
  department?: string,
  options?: PaginationInput
) {
  requirePerm(ctx, 'purchasing', 'view');
  const conn = await openVerifiedTenant(ctx, manager);
  const dep = normalizeDepartment(department);
  const pg = normalizePagination(options, { limit: 80, maxLimit: 500 });
  const depParams = dep ? [dep] : [];
  const pagedParams = dep ? [dep, pg.limit, pg.offset] : [pg.limit, pg.offset];
  const limIdx = dep ? '$2' : '$1';
  const offIdx = dep ? '$3' : '$2';

  const [reqCount, requests, qCount, quotes, ordCount, orders, priceHistory] = await Promise.all([
    conn.queryRaw<{ c: string }>(`SELECT COUNT(*)::text AS c FROM public.purchase_requests ${dep ? 'WHERE department = $1' : ''}`, depParams),
    conn.queryRaw<{
      id: string; source_mo_id: string | null; source_mo_dept: string | null; items_json: string; department: string;
    }>(
      `SELECT pr.*, mo.order_no AS source_mo_no, mo.department AS source_mo_dept FROM public.purchase_requests pr
       LEFT JOIN public.manufacturing_orders mo ON mo.id = pr.source_mo_id
       ${dep ? 'WHERE pr.department = $1' : ''}
       ORDER BY pr.created_at DESC LIMIT ${limIdx} OFFSET ${offIdx}`,
      pagedParams
    ),
    conn.queryRaw<{ c: string }>(`SELECT COUNT(*)::text AS c FROM public.supplier_quotes ${dep ? 'WHERE department = $1' : ''}`, depParams),
    conn.queryRaw<{ id: string; request_id: string | null; department: string }>(
      `SELECT sq.*, p.name AS supplier_name, p.rating AS supplier_rating, pr.request_no
       FROM public.supplier_quotes sq
       JOIN public.partners p ON p.id = sq.supplier_id
       LEFT JOIN public.purchase_requests pr ON pr.id = sq.request_id
       ${dep ? 'WHERE sq.department = $1' : ''}
       ORDER BY sq.created_at DESC LIMIT ${limIdx} OFFSET ${offIdx}`,
      pagedParams
    ),
    conn.queryRaw<{ c: string }>(`SELECT COUNT(*)::text AS c FROM public.purchase_orders ${dep ? 'WHERE department = $1' : ''}`, depParams),
    conn.queryRaw<{ id: string; department: string }>(
      `SELECT po.*, p.name AS supplier_name, w.name_ar AS warehouse_name_ar
       FROM public.purchase_orders po
       JOIN public.partners p ON p.id = po.supplier_id
       JOIN public.warehouses w ON w.id = po.warehouse_id
       ${dep ? 'WHERE po.department = $1' : ''}
       ORDER BY po.created_at DESC LIMIT ${limIdx} OFFSET ${offIdx}`,
      pagedParams
    ),
    conn.queryRaw(
      `SELECT sph.*, p.name AS supplier_name, i.code AS item_code, i.name_ar AS item_name_ar, i.department
       FROM public.supplier_price_history sph
       JOIN public.partners p ON p.id = sph.supplier_id
       JOIN public.items i ON i.id = sph.item_id
       ${dep ? 'WHERE i.department = $1 AND p.department = $1' : ''}
       ORDER BY sph.recorded_at DESC LIMIT 80`,
      depParams
    ),
  ]);

  // Fetch po_items ONLY for the current page of purchase orders (eliminates full-DB OOM)
  const poIds = orders.map((o) => o.id);
  const poLines =
    poIds.length === 0
      ? []
      : await conn.queryRaw<{ po_id: string; department: string }>(
          `SELECT pi.*, i.code AS item_code, i.name_ar AS item_name_ar, i.department
           FROM public.po_items pi JOIN public.items i ON i.id = pi.item_id
           WHERE pi.po_id = ANY($1::text[]) ${dep ? 'AND i.department = $2' : ''}`,
          dep ? [poIds, dep] : [poIds]
        );
  const byPo = new Map<string, unknown[]>();
  for (const l of poLines) {
    const arr = byPo.get(l.po_id) ?? [];
    arr.push(l);
    byPo.set(l.po_id, arr);
  }
  const enrichedOrders = orders.map((o) => ({ ...o, items: byPo.get(o.id) ?? [] }));

  return {
    requests: requests.map((r) => ({ ...r, items: JSON.parse(r.items_json || '[]') })),
    quotes,
    orders: enrichedOrders,
    priceHistory,
    pagination: {
      requests: buildPaginationMeta(Number(reqCount[0]?.c ?? 0), pg.page, pg.limit),
      quotes: buildPaginationMeta(Number(qCount[0]?.c ?? 0), pg.page, pg.limit),
      orders: buildPaginationMeta(Number(ordCount[0]?.c ?? 0), pg.page, pg.limit),
    },
  };
}

export async function createPurchaseRequest(
  ctx: AuthContext,
  input: { items: { itemId: string; itemCode?: string; itemName: string; qty: number; uom: string }[]; notes?: string; department?: string },
  manager: MultiTenantDbManager = getDbManager(),
  departmentScope?: string
) {
  requirePerm(ctx, 'purchasing', 'create');
  const conn = await openVerifiedTenant(ctx, manager);
  let dep = normalizeDepartment(departmentScope) ?? normalizeDepartment(input.department);
  for (const it of input.items) {
    if (!it.itemId) continue;
    const rows = await conn.queryRaw<{ department: string }>('SELECT department FROM public.items WHERE id = $1', [it.itemId]);
    if (!rows[0]) throw new DomainError('NOT_FOUND', `Item not found: ${it.itemId}`, 404);
    if (!dep) dep = normalizeDepartment(rows[0].department);
    assertSameDepartment(rows[0].department, dep, 'الصنف في طلب الشراء');
  }
  const finalDept = dep ?? 'detergents';
  const id = generateUuid();
  const reqNo = makeDocNumber('PR');
  await conn.queryRaw(
    `INSERT INTO public.purchase_requests (id, request_no, department, status, items_json, notes, requested_by) VALUES ($1,$2,$3,'open',$4,$5,$6)`,
    [id, reqNo, finalDept, JSON.stringify(input.items), input.notes ?? '', ctx.fullName]
  );
  return { id, requestNo: reqNo, department: finalDept };
}

export async function createSupplierQuote(
  ctx: AuthContext,
  input: { requestId?: string | null; supplierId: string; currencyCode?: string; totalAmount: number | string; leadTimeDays: number; notes?: string; department?: string },
  manager: MultiTenantDbManager = getDbManager(),
  departmentScope?: string
) {
  requirePerm(ctx, 'purchasing', 'create');
  const conn = await openVerifiedTenant(ctx, manager);
  const supRow = await conn.queryRaw<{ department: string }>('SELECT department FROM public.partners WHERE id = $1', [input.supplierId]);
  if (!supRow[0]) throw new DomainError('NOT_FOUND', 'Supplier not found', 404);
  const dep = normalizeDepartment(departmentScope) ?? normalizeDepartment(input.department) ?? normalizeDepartment(supRow[0].department) ?? 'detergents';
  assertSameDepartment(supRow[0].department, dep, 'المورد');
  if (input.requestId) {
    const prRow = await conn.queryRaw<{ department: string }>('SELECT department FROM public.purchase_requests WHERE id = $1', [input.requestId]);
    if (!prRow[0]) throw new DomainError('NOT_FOUND', 'Purchase request not found', 404);
    assertSameDepartment(prRow[0].department, dep, 'طلب الشراء');
  }
  const id = generateUuid();
  const quoteNo = makeDocNumber('SQ');
  await conn.queryRaw(
    `INSERT INTO public.supplier_quotes (id, quote_no, department, request_id, supplier_id, currency_code, total_amount, lead_time_days, status, notes)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'pending',$9)`,
    [id, quoteNo, dep, input.requestId ?? null, input.supplierId, input.currencyCode || 'EGP', roundMoney(input.totalAmount, 4), input.leadTimeDays || 5, input.notes ?? '']
  );
  if (input.requestId) {
    await conn.queryRaw(`UPDATE public.purchase_requests SET status = 'quoted' WHERE id = $1 AND status = 'open'`, [input.requestId]);
  }
  return { id, quoteNo, department: dep };
}

export async function createPurchaseOrder(
  ctx: AuthContext,
  input: {
    supplierId: string;
    warehouseId: string;
    requestId?: string | null;
    currencyCode?: string;
    taxPct?: number | string;
    notes?: string;
    department?: string;
    items: { itemId: string; qty: number | string; unitPrice: number | string; uomCode?: string }[];
  },
  manager: MultiTenantDbManager = getDbManager(),
  departmentScope?: string
) {
  requirePerm(ctx, 'purchasing', 'create');
  const conn = await openVerifiedTenant(ctx, manager);

  const [supRow, whRow] = await Promise.all([
    conn.queryRaw<{ department: string }>('SELECT department FROM public.partners WHERE id = $1', [input.supplierId]),
    conn.queryRaw<{ department: string }>('SELECT department FROM public.warehouses WHERE id = $1', [input.warehouseId]),
  ]);
  if (!supRow[0]) throw new DomainError('NOT_FOUND', 'Supplier not found', 404);
  if (!whRow[0]) throw new DomainError('NOT_FOUND', 'Warehouse not found', 404);
  const dep = normalizeDepartment(departmentScope) ?? normalizeDepartment(input.department) ?? normalizeDepartment(supRow[0].department) ?? 'detergents';
  assertSameDepartment(supRow[0].department, dep, 'المورد');
  assertSameDepartment(whRow[0].department, dep, 'المستودع');
  if (input.requestId) {
    const prRow = await conn.queryRaw<{ department: string }>('SELECT department FROM public.purchase_requests WHERE id = $1', [input.requestId]);
    if (!prRow[0]) throw new DomainError('NOT_FOUND', 'Purchase request not found', 404);
    assertSameDepartment(prRow[0].department, dep, 'طلب الشراء');
  }
  for (const it of input.items) {
    const iRow = await conn.queryRaw<{ department: string }>('SELECT department FROM public.items WHERE id = $1', [it.itemId]);
    if (!iRow[0]) throw new DomainError('NOT_FOUND', `Item not found: ${it.itemId}`, 404);
    assertSameDepartment(iRow[0].department, dep, 'الصنف في أمر الشراء');
  }

  const currCode = input.currencyCode || 'EGP';
  const curRow = await conn.queryRaw<{ rate_to_base: string }>('SELECT rate_to_base::text FROM public.currencies WHERE code = $1', [currCode]);
  const fxRate = curRow[0]?.rate_to_base ?? '1.000000';

  let subtotal = toDec(0);
  const prepared = input.items.map((it) => {
    const lineTotal = mul(it.qty, it.unitPrice);
    subtotal = subtotal.plus(lineTotal);
    return { ...it, lineTotal: roundMoney(lineTotal, 4) };
  });
  const tax = mul(subtotal, div(input.taxPct ?? 14, 100));
  const total = add(subtotal, tax);

  const poId = generateUuid();
  const poNo = makeDocNumber('PO');
  await conn.queryRaw(
    `INSERT INTO public.purchase_orders (id, po_no, department, supplier_id, warehouse_id, request_id, currency_code, exchange_rate, subtotal, tax, total, status, expected_date, notes, created_by)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,'approved',NOW() + INTERVAL '5 days',$12,$13)`,
    [poId, poNo, dep, input.supplierId, input.warehouseId, input.requestId ?? null, currCode, fxRate, roundMoney(subtotal, 4), roundMoney(tax, 4), roundMoney(total, 4), input.notes ?? '', ctx.fullName]
  );

  for (const it of prepared) {
    await conn.queryRaw(
      `INSERT INTO public.po_items (id, po_id, item_id, qty_ordered, unit_price, line_total, uom_code)
       VALUES ($1,$2,$3,$4,$5,$6,$7)`,
      [generateUuid(), poId, it.itemId, roundQty(it.qty, 4), roundMoney(it.unitPrice, 4), it.lineTotal, it.uomCode || 'kg']
    );
  }
  if (input.requestId) {
    await conn.queryRaw(`UPDATE public.purchase_requests SET status = 'ordered' WHERE id = $1`, [input.requestId]);
  }
  await recordAudit(conn, ctx, { action: 'PO_CREATED', module: 'purchasing', entityType: 'purchase_order', entityId: poId, after: { poNo, department: dep, total: roundMoney(total, 4) } });
  return { id: poId, poNo, department: dep, total: roundMoney(total, 4) };
}

/**
 * Receives goods against an approved Purchase Order:
 * 1) Creates Stock Batches + recalculates moving average cost (`avg_cost`)
 * 2) Records Supplier Price History
 * 3) Auto-generates Purchase Invoice + Balanced Double-Entry Journal (Dr Inventory + Input VAT / Cr AP)
 */
export async function receivePurchaseOrder(
  ctx: AuthContext,
  poId: string,
  options?: { expiryDate?: string | null; paidImmediately?: boolean; createIncomingQc?: boolean },
  manager: MultiTenantDbManager = getDbManager(),
  departmentScope?: string
) {
  requirePerm(ctx, 'purchasing', 'approve');
  const conn = await openVerifiedTenant(ctx, manager);
  const rows = await conn.queryRaw<{
    id: string; po_no: string; department: string; supplier_id: string; warehouse_id: string; currency_code: string;
    exchange_rate: string; subtotal: string; tax: string; total: string; status: string;
  }>('SELECT * FROM public.purchase_orders WHERE id = $1', [poId]);
  const po = rows[0];
  if (!po) throw new DomainError('NOT_FOUND', 'Purchase order not found', 404);
  assertSameDepartment(po.department, departmentScope, 'أمر الشراء');
  if (po.status === 'received' || po.status === 'invoiced') {
    throw new DomainError('ALREADY_RECEIVED', `PO '${po.po_no}' has already been received.`, 409);
  }
  const poDept = normalizeDepartment(po.department) ?? 'detergents';
  const cc = deptToCostCenter(poDept);

  const sup = await conn.queryRaw<{ name: string }>('SELECT name FROM public.partners WHERE id = $1', [po.supplier_id]);
  const lines = await conn.queryRaw<{
    id: string; item_id: string; qty_ordered: string; unit_price: string; line_total: string; uom_code: string; name_ar: string;
  }>(
    `SELECT pi.*, i.name_ar FROM public.po_items pi JOIN public.items i ON i.id = pi.item_id WHERE pi.po_id = $1`,
    [poId]
  );

  const fx = toDec(po.exchange_rate || 1);
  const createdBatches: string[] = [];

  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    const baseUnitCost = mul(l.unit_price, fx);
    const lotNo = `GRN-${po.po_no.slice(-5)}-${i + 1}`;
    const rec = await receiveBatchInternal(conn, {
      itemId: l.item_id,
      warehouseId: po.warehouse_id,
      qty: l.qty_ordered,
      unitCost: roundMoney(baseUnitCost, 4),
      lotNumber: lotNo,
      expiryDate: options?.expiryDate ?? new Date(Date.now() + 365 * 86400000).toISOString(),
      movementType: 'in',
      docType: 'purchase_receipt',
      docId: po.po_no,
      notes: `استلام مشتريات من ${sup[0]?.name ?? ''} (${po.po_no})`,
      createdBy: ctx.fullName,
    });
    createdBatches.push(rec.batchId);

    await conn.queryRaw('UPDATE public.po_items SET qty_received = qty_ordered WHERE id = $1', [l.id]);
    await conn.queryRaw(
      `INSERT INTO public.supplier_price_history (id, supplier_id, item_id, unit_price, currency_code, po_id)
       VALUES ($1,$2,$3,$4,$5,$6)`,
      [generateUuid(), po.supplier_id, l.item_id, l.unit_price, po.currency_code, poId]
    );

    if (options?.createIncomingQc) {
      await conn.queryRaw(
        `INSERT INTO public.qc_inspections (id, inspection_no, department, inspection_type, batch_id, item_id, lot_number, status, parameters_json, inspector_name, notes)
         VALUES ($1,$2,$3,'incoming',$4,$5,$6,'pending',$7,$8,$9)`,
        [
          generateUuid(), makeDocNumber('QC'), poDept, rec.batchId, l.item_id, lotNo,
          JSON.stringify([{ name: 'مطابقة شهادة COA', spec: 'مطابق', actual: '', passed: false }, { name: 'النقاء والمظهر', spec: 'سليم', actual: '', passed: false }]),
          ctx.fullName, `فحص استلام خامات من ${po.po_no}`,
        ]
      );
    }
  }

  // Create linked Purchase Invoice + Balanced Double-Entry Journal
  const baseSub = roundMoney(mul(po.subtotal, fx), 4);
  const baseTax = roundMoney(mul(po.tax, fx), 4);
  const baseTotal = roundMoney(mul(po.total, fx), 4);
  const invId = generateUuid();
  const invNo = makeDocNumber('INV-P');

  const journalLines = [
    { accountCode: '1140', costCenterCode: cc, partnerId: po.supplier_id, description: `استلام مخزون مشتريات ${po.po_no}`, debit: baseSub, credit: '0' },
    { accountCode: options?.paidImmediately ? '1120' : '2110', costCenterCode: cc, partnerId: po.supplier_id, description: `مستحق مورد ${sup[0]?.name ?? ''}`, debit: '0', credit: baseTotal },
  ];
  if (toDec(baseTax).gt(0)) {
    journalLines.splice(1, 0, { accountCode: '1150', costCenterCode: cc, partnerId: po.supplier_id, description: 'ضريبة مدخلات مشتريات', debit: baseTax, credit: '0' });
  }

  const je = await postJournalEntryInternal(conn, {
    description: `فاتورة مشتريات ${invNo} لأمر الشراء ${po.po_no}`,
    docType: 'purchase_invoice',
    docId: invId,
    department: poDept,
    currencyCode: po.currency_code,
    exchangeRate: po.exchange_rate,
    lines: journalLines,
    createdBy: ctx.fullName,
  });

  await conn.queryRaw(
    `INSERT INTO public.invoices (id, invoice_no, invoice_type, department, partner_id, partner_name, warehouse_id, currency_code, exchange_rate, subtotal, discount, tax_pct, tax_amount, total, total_base, paid_amount, payment_method, status, journal_entry_id, notes, created_by)
     VALUES ($1,$2,'purchase',$3,$4,$5,$6,$7,$8,$9,0,14,$10,$11,$12,$13,$14,$15,$16,$17,$18)`,
    [
      invId, invNo, poDept, po.supplier_id, sup[0]?.name ?? 'Supplier', po.warehouse_id, po.currency_code, po.exchange_rate,
      po.subtotal, po.tax, po.total, baseTotal, options?.paidImmediately ? po.total : '0',
      options?.paidImmediately ? 'bank_transfer' : 'credit', options?.paidImmediately ? 'paid' : 'posted',
      je.id, `مرتبطة بأمر الشراء ${po.po_no}`, ctx.fullName,
    ]
  );

  for (const l of lines) {
    await conn.queryRaw(
      `INSERT INTO public.invoice_items (id, invoice_id, item_id, description, qty, uom_code, unit_price, unit_cost, line_total)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$7,$8)`,
      [generateUuid(), invId, l.item_id, l.name_ar, l.qty_ordered, l.uom_code, l.unit_price, l.line_total]
    );
  }

  if (!options?.paidImmediately) {
    await conn.queryRaw('UPDATE public.partners SET balance = balance - $1, version = version + 1 WHERE id = $2', [baseTotal, po.supplier_id]);
  }
  await conn.queryRaw(`UPDATE public.purchase_orders SET status = 'received' WHERE id = $1`, [poId]);
  await recordAudit(conn, ctx, { action: 'PO_RECEIVED_AND_INVOICED', module: 'purchasing', entityType: 'purchase_order', entityId: poId, after: { invNo, journalEntryNo: je.entryNo, batches: createdBatches.length } });

  return { poId, poNo: po.po_no, invoiceId: invId, invoiceNo: invNo, journalEntryNo: je.entryNo, createdBatches };
}

export async function updatePurchaseRequest(
  ctx: AuthContext,
  id: string,
  input: { status?: string; notes?: string; items?: unknown[] },
  manager: MultiTenantDbManager = getDbManager(),
  departmentScope?: string
) {
  requirePerm(ctx, 'purchasing', 'edit');
  const conn = await openVerifiedTenant(ctx, manager);
  const rows = await conn.queryRaw<Record<string, unknown>>('SELECT * FROM public.purchase_requests WHERE id = $1', [id]);
  const ex = rows[0];
  if (!ex) throw new DomainError('NOT_FOUND', 'Purchase request not found', 404);
  assertSameDepartment(String(ex.department ?? ''), departmentScope, 'طلب الشراء');

  await conn.queryRaw(
    'UPDATE public.purchase_requests SET status = $1, notes = $2, items_json = $3 WHERE id = $4',
    [
      input.status?.trim() || ex.status,
      input.notes !== undefined ? input.notes : ex.notes,
      input.items !== undefined ? JSON.stringify(input.items) : ex.items_json,
      id,
    ]
  );
  await recordAudit(conn, ctx, { action: 'PR_UPDATED', module: 'purchasing', entityType: 'purchase_request', entityId: id });
  return (await conn.queryRaw('SELECT * FROM public.purchase_requests WHERE id = $1', [id]))[0];
}

export async function deletePurchaseRequest(
  ctx: AuthContext,
  id: string,
  manager: MultiTenantDbManager = getDbManager(),
  departmentScope?: string
) {
  requirePerm(ctx, 'purchasing', 'delete');
  const conn = await openVerifiedTenant(ctx, manager);
  const rows = await conn.queryRaw<{ id: string; request_no: string; department: string }>(
    'SELECT id, request_no, department FROM public.purchase_requests WHERE id = $1',
    [id]
  );
  if (!rows[0]) throw new DomainError('NOT_FOUND', 'Purchase request not found', 404);
  assertSameDepartment(rows[0].department, departmentScope, 'طلب الشراء');

  await conn.queryRaw('UPDATE public.supplier_quotes SET request_id = NULL WHERE request_id = $1', [id]);
  await conn.queryRaw('UPDATE public.purchase_orders SET request_id = NULL WHERE request_id = $1', [id]);
  await conn.queryRaw('DELETE FROM public.purchase_requests WHERE id = $1', [id]);
  await recordAudit(conn, ctx, { action: 'PR_DELETED', module: 'purchasing', entityType: 'purchase_request', entityId: id, before: { requestNo: rows[0].request_no } });
  return { deleted: true, id };
}

export async function updateSupplierQuote(
  ctx: AuthContext,
  id: string,
  input: { totalAmount?: string | number; leadTimeDays?: number; currencyCode?: string; status?: string; notes?: string },
  manager: MultiTenantDbManager = getDbManager(),
  departmentScope?: string
) {
  requirePerm(ctx, 'purchasing', 'edit');
  const conn = await openVerifiedTenant(ctx, manager);
  const rows = await conn.queryRaw<Record<string, unknown>>('SELECT * FROM public.supplier_quotes WHERE id = $1', [id]);
  const ex = rows[0];
  if (!ex) throw new DomainError('NOT_FOUND', 'Supplier quote not found', 404);
  assertSameDepartment(String(ex.department ?? ''), departmentScope, 'عرض سعر المورد');

  await conn.queryRaw(
    'UPDATE public.supplier_quotes SET total_amount = $1, lead_time_days = $2, currency_code = $3, status = $4, notes = $5 WHERE id = $6',
    [
      input.totalAmount !== undefined ? roundMoney(input.totalAmount, 4) : ex.total_amount,
      input.leadTimeDays !== undefined ? Number(input.leadTimeDays) : ex.lead_time_days,
      input.currencyCode?.trim() || ex.currency_code,
      input.status?.trim() || ex.status,
      input.notes !== undefined ? input.notes : ex.notes,
      id,
    ]
  );
  await recordAudit(conn, ctx, { action: 'QUOTE_UPDATED', module: 'purchasing', entityType: 'supplier_quote', entityId: id });
  return (await conn.queryRaw('SELECT * FROM public.supplier_quotes WHERE id = $1', [id]))[0];
}

export async function deleteSupplierQuote(
  ctx: AuthContext,
  id: string,
  manager: MultiTenantDbManager = getDbManager(),
  departmentScope?: string
) {
  requirePerm(ctx, 'purchasing', 'delete');
  const conn = await openVerifiedTenant(ctx, manager);
  const rows = await conn.queryRaw<{ id: string; quote_no: string; department: string }>(
    'SELECT id, quote_no, department FROM public.supplier_quotes WHERE id = $1',
    [id]
  );
  if (!rows[0]) throw new DomainError('NOT_FOUND', 'Supplier quote not found', 404);
  assertSameDepartment(rows[0].department, departmentScope, 'عرض سعر المورد');

  await conn.queryRaw('DELETE FROM public.supplier_quotes WHERE id = $1', [id]);
  await recordAudit(conn, ctx, { action: 'QUOTE_DELETED', module: 'purchasing', entityType: 'supplier_quote', entityId: id, before: { quoteNo: rows[0].quote_no } });
  return { deleted: true, id };
}

export async function updatePurchaseOrder(
  ctx: AuthContext,
  id: string,
  input: { status?: string; expectedDate?: string | null; subtotal?: string | number; tax?: string | number; total?: string | number; notes?: string },
  manager: MultiTenantDbManager = getDbManager(),
  departmentScope?: string
) {
  requirePerm(ctx, 'purchasing', 'edit');
  const conn = await openVerifiedTenant(ctx, manager);
  const rows = await conn.queryRaw<Record<string, unknown>>('SELECT * FROM public.purchase_orders WHERE id = $1', [id]);
  const ex = rows[0];
  if (!ex) throw new DomainError('NOT_FOUND', 'Purchase order not found', 404);
  assertSameDepartment(String(ex.department ?? ''), departmentScope, 'أمر الشراء');

  const nextSub = input.subtotal !== undefined ? roundMoney(input.subtotal, 4) : String(ex.subtotal);
  const nextTax = input.tax !== undefined ? roundMoney(input.tax, 4) : String(ex.tax);
  const nextTot = input.total !== undefined ? roundMoney(input.total, 4) : (input.subtotal !== undefined || input.tax !== undefined ? roundMoney(add(nextSub, nextTax), 4) : String(ex.total));

  await conn.queryRaw(
    'UPDATE public.purchase_orders SET status = $1, expected_date = $2, subtotal = $3, tax = $4, total = $5, notes = $6 WHERE id = $7',
    [
      input.status?.trim() || ex.status,
      input.expectedDate !== undefined ? (input.expectedDate || null) : ex.expected_date,
      nextSub,
      nextTax,
      nextTot,
      input.notes !== undefined ? input.notes : ex.notes,
      id,
    ]
  );
  await recordAudit(conn, ctx, { action: 'PO_UPDATED', module: 'purchasing', entityType: 'purchase_order', entityId: id });
  return (await conn.queryRaw('SELECT * FROM public.purchase_orders WHERE id = $1', [id]))[0];
}

export async function deletePurchaseOrder(
  ctx: AuthContext,
  id: string,
  manager: MultiTenantDbManager = getDbManager(),
  departmentScope?: string
) {
  requirePerm(ctx, 'purchasing', 'delete');
  const conn = await openVerifiedTenant(ctx, manager);
  const rows = await conn.queryRaw<{ id: string; po_no: string; department: string }>(
    'SELECT id, po_no, department FROM public.purchase_orders WHERE id = $1',
    [id]
  );
  if (!rows[0]) throw new DomainError('NOT_FOUND', 'Purchase order not found', 404);
  assertSameDepartment(rows[0].department, departmentScope, 'أمر الشراء');

  await conn.queryRaw('DELETE FROM public.purchase_orders WHERE id = $1', [id]);
  await recordAudit(conn, ctx, { action: 'PO_DELETED', module: 'purchasing', entityType: 'purchase_order', entityId: id, before: { poNo: rows[0].po_no } });
  return { deleted: true, id };
}
