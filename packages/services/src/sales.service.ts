import { add, createInvoiceSchema, div, generateUuid, mul, roundMoney, roundQty, sub, toDec } from '@bravo/core';
import { getDbManager, type MultiTenantDbManager } from '@bravo/db';
import { assertSameDepartment, deptToCostCenter, deptToRevenueAccount, DomainError, makeDocNumber, normalizeDepartment, openVerifiedTenant, recordAudit, requirePerm, type AuthContext } from './context';
import { issueStockByPolicyInternal, receiveBatchInternal } from './inventory.service';
import { postJournalEntryInternal } from './accounting.service';
import { buildPaginationMeta, normalizePagination, toSafeLikePattern, type PaginationInput } from './pagination';

export async function listSalesAndInvoices(
  ctx: AuthContext,
  filters?: {
    invoiceType?: string;
    department?: string;
    orderPage?: number | string | null;
    orderLimit?: number | string | null;
    payPage?: number | string | null;
    payLimit?: number | string | null;
    shiftLimit?: number | string | null;
  } & PaginationInput,
  manager: MultiTenantDbManager = getDbManager()
) {
  requirePerm(ctx, 'sales', 'view');
  const conn = await openVerifiedTenant(ctx, manager);
  const dep = normalizeDepartment(filters?.department);

  const invPg = normalizePagination(filters, { limit: 100, maxLimit: 500 });
  const ordPg = normalizePagination(
    { page: filters?.orderPage, limit: filters?.orderLimit, search: filters?.search },
    { limit: 60, maxLimit: 500 }
  );
  const payPg = normalizePagination(
    { page: filters?.payPage, limit: filters?.payLimit, search: filters?.search },
    { limit: 80, maxLimit: 500 }
  );
  const shiftPg = normalizePagination({ limit: filters?.shiftLimit }, { limit: 30, maxLimit: 200 });

  const params: unknown[] = [];
  const clauses: string[] = [];
  const invoiceTypeFilter = filters?.invoiceType && filters.invoiceType !== 'all' ? filters.invoiceType : null;
  if (invoiceTypeFilter) {
    params.push(invoiceTypeFilter);
    clauses.push(`invoice_type = $${params.length}`);
  }
  if (dep) {
    params.push(dep);
    clauses.push(`department = $${params.length}`);
  }
  if (invPg.search) {
    params.push(toSafeLikePattern(invPg.search));
    const idx = params.length;
    clauses.push(`(invoice_no ILIKE $${idx} ESCAPE '\\' OR COALESCE(partner_name,'') ILIKE $${idx} ESCAPE '\\')`);
  }
  const where = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
  const depParams = dep ? [dep] : [];

  const [invCountRows, invoices, ordCountRows, rawOrders, payCountRows, payments, shiftCountRows, shifts] = await Promise.all([
    conn.queryRaw<{ c: string }>(`SELECT COUNT(*)::text AS c FROM public.invoices ${where}`, params),
    conn.queryRaw<{ id: string }>(
      `SELECT * FROM public.invoices ${where}
       ORDER BY issued_at DESC, created_at DESC
       LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, invPg.limit, invPg.offset]
    ),
    conn.queryRaw<{ c: string }>(
      `SELECT COUNT(*)::text AS c FROM public.sales_orders so ${dep ? 'WHERE so.department = $1' : ''}`,
      depParams
    ),
    conn.queryRaw<{ items_json: string }>(
      `SELECT so.*, p.name AS customer_name FROM public.sales_orders so
       LEFT JOIN public.partners p ON p.id = so.customer_id
       ${dep ? 'WHERE so.department = $1' : ''}
       ORDER BY so.created_at DESC
       LIMIT $${dep ? 2 : 1} OFFSET $${dep ? 3 : 2}`,
      dep ? [dep, ordPg.limit, ordPg.offset] : [ordPg.limit, ordPg.offset]
    ),
    conn.queryRaw<{ c: string }>(
      `SELECT COUNT(*)::text AS c FROM public.payments pay ${dep ? 'WHERE pay.department = $1' : ''}`,
      depParams
    ),
    conn.queryRaw<{ invoice_id: string | null }>(
      `SELECT pay.*, p.name AS partner_name, i.invoice_no
       FROM public.payments pay
       LEFT JOIN public.partners p ON p.id = pay.partner_id
       LEFT JOIN public.invoices i ON i.id = pay.invoice_id
       ${dep ? 'WHERE pay.department = $1' : ''}
       ORDER BY pay.paid_at DESC
       LIMIT $${dep ? 2 : 1} OFFSET $${dep ? 3 : 2}`,
      dep ? [dep, payPg.limit, payPg.offset] : [payPg.limit, payPg.offset]
    ),
    conn.queryRaw<{ c: string }>(
      `SELECT COUNT(*)::text AS c FROM public.pos_shifts ${dep ? 'WHERE department = $1' : ''}`,
      depParams
    ),
    conn.queryRaw(
      `SELECT * FROM public.pos_shifts ${dep ? 'WHERE department = $1' : ''}
       ORDER BY opened_at DESC LIMIT $${dep ? 2 : 1}`,
      dep ? [dep, shiftPg.limit] : [shiftPg.limit]
    ),
  ]);

  // Fetch invoice_items ONLY for the current page of invoices (eliminates full-DB OOM)
  const invoiceIds = invoices.map((i) => i.id);
  const invItems =
    invoiceIds.length === 0
      ? []
      : await conn.queryRaw<{ invoice_id: string; item_department: string | null }>(
          `SELECT ii.*, i.department AS item_department
           FROM public.invoice_items ii
           LEFT JOIN public.items i ON i.id = ii.item_id
           WHERE ii.invoice_id = ANY($1::text[]) ${dep ? 'AND (i.department = $2 OR i.id IS NULL)' : ''}`,
          dep ? [invoiceIds, dep] : [invoiceIds]
        );
  const byInv = new Map<string, unknown[]>();
  for (const l of invItems) {
    const arr = byInv.get(l.invoice_id) ?? [];
    arr.push(l);
    byInv.set(l.invoice_id, arr);
  }
  const scopedInvoices = invoices.map((i) => ({ ...i, items: byInv.get(i.id) ?? [] }));
  const orders = rawOrders.map((o) => ({ ...o, items: JSON.parse(o.items_json || '[]') as { itemId?: string; item_id?: string }[] }));

  return {
    invoices: scopedInvoices,
    orders,
    payments,
    shifts,
    pagination: {
      invoices: buildPaginationMeta(Number(invCountRows[0]?.c ?? 0), invPg.page, invPg.limit),
      orders: buildPaginationMeta(Number(ordCountRows[0]?.c ?? 0), ordPg.page, ordPg.limit),
      payments: buildPaginationMeta(Number(payCountRows[0]?.c ?? 0), payPg.page, payPg.limit),
      shifts: buildPaginationMeta(Number(shiftCountRows[0]?.c ?? 0), 1, shiftPg.limit),
    },
  };
}

/**
 * Unified Invoice Engine supporting:
 * `sales`, `purchase`, `sales_return`, `purchase_return`, `expense`, `credit_note`, `debit_note`.
 * - Enforces idempotency via `operationId` (zero duplicate invoices on offline sync retry!)
 * - Stores historical `exchangeRate` snapshot at transaction time
 * - Applies FEFO/FIFO stock deduction or receipt
 * - Auto-posts balanced Double-Entry Journal Entry
 */
export async function createInvoice(
  ctx: AuthContext,
  rawInput: unknown,
  extra?: { shiftId?: string | null; departmentScope?: string },
  manager: MultiTenantDbManager = getDbManager()
) {
  requirePerm(ctx, 'sales', 'create');
  const input = createInvoiceSchema.parse(rawInput);
  const conn = await openVerifiedTenant(ctx, manager);
  const rawDept = typeof rawInput === 'object' && rawInput !== null ? (rawInput as { department?: string }).department : undefined;
  let invDept = normalizeDepartment(extra?.departmentScope) ?? normalizeDepartment(rawDept);

  // Strict idempotency check: never duplicate an invoice!
  if (input.operationId) {
    const existing = await conn.queryRaw<{ id: string; invoice_no: string; total: string }>(
      'SELECT id, invoice_no, total::text FROM public.invoices WHERE operation_id = $1',
      [input.operationId]
    );
    if (existing[0]) {
      return { id: existing[0].id, invoiceNo: existing[0].invoice_no, total: existing[0].total, duplicate: true };
    }
  }

  if (toDec(input.discountAmount).gt(0) && !ctx.isSuperAdmin && ctx.roleCode === 'employee') {
    requirePerm(ctx, 'sales', 'discount');
  }

  // Resolve partner & validate department ownership
  let partnerName = 'عميل نقدي مباشر (Walk-in)';
  if (input.partnerId) {
    const p = await conn.queryRaw<{ name: string; department: string }>('SELECT name, department FROM public.partners WHERE id = $1', [input.partnerId]);
    if (!p[0]) throw new DomainError('NOT_FOUND', 'Partner not found', 404);
    if (!invDept) invDept = normalizeDepartment(p[0].department);
    assertSameDepartment(p[0].department, invDept, 'العميل / المورد');
    partnerName = p[0].name;
  }

  // Validate every item line belongs to the same department
  for (const l of input.items) {
    if (!l.itemId) continue;
    const ir = await conn.queryRaw<{ department: string }>('SELECT department FROM public.items WHERE id = $1', [l.itemId]);
    if (!ir[0]) throw new DomainError('NOT_FOUND', `Item not found: ${l.itemId}`, 404);
    if (!invDept) invDept = normalizeDepartment(ir[0].department);
    assertSameDepartment(ir[0].department, invDept, 'الصنف في الفاتورة');
  }

  const finalDept = invDept ?? 'detergents';
  const cc = deptToCostCenter(finalDept);
  const revAcc = deptToRevenueAccount(finalDept);

  // Snapshot historical exchange rate used at transaction time
  let fxRate = input.exchangeRate ? toDec(input.exchangeRate) : toDec(1);
  if (!input.exchangeRate && input.currencyCode) {
    const cRows = await conn.queryRaw<{ rate_to_base: string }>(
      'SELECT rate_to_base::text FROM public.currencies WHERE code = $1',
      [input.currencyCode.toUpperCase()]
    );
    if (cRows[0]) fxRate = toDec(cRows[0].rate_to_base);
  }

  let whId = input.warehouseId ?? null;
  if (whId) {
    const wRow = await conn.queryRaw<{ department: string }>('SELECT department FROM public.warehouses WHERE id = $1', [whId]);
    if (!wRow[0]) throw new DomainError('NOT_FOUND', 'Warehouse not found', 404);
    assertSameDepartment(wRow[0].department, finalDept, 'المستودع');
  } else {
    const deptCode = finalDept === 'detergents' ? 'DET' : finalDept === 'cosmetics' ? 'COS' : 'PER';
    const pref = input.invoiceType.startsWith('sales') ? `WH-${deptCode}-FG` : `WH-${deptCode}-RM`;
    const w = await conn.queryRaw<{ id: string }>('SELECT id FROM public.warehouses WHERE code = $1 LIMIT 1', [pref]);
    const fallback = w[0] ? w : await conn.queryRaw<{ id: string }>('SELECT id FROM public.warehouses WHERE department = $1 LIMIT 1', [finalDept]);
    whId = fallback[0]?.id ?? null;
  }

  let subtotal = toDec(0);
  const preparedLines = input.items.map((l) => {
    const lt = mul(l.qty, l.unitPrice);
    subtotal = subtotal.plus(lt);
    return { ...l, lineTotal: roundMoney(lt, 4), unitCost: '0.0000' };
  });

  const discount = toDec(input.discountAmount);
  const taxable = sub(subtotal, discount);
  if (taxable.lt(0)) throw new DomainError('INVALID_DISCOUNT', 'Discount cannot exceed invoice subtotal.');
  const taxAmt = mul(taxable, div(input.taxPct, 100));
  const total = add(taxable, taxAmt);
  const totalBase = mul(total, fxRate);
  const paid = input.paymentMethod === 'credit' ? toDec(input.paidAmount) : (toDec(input.paidAmount).gt(0) ? toDec(input.paidAmount) : total);
  const paidBase = mul(paid, fxRate);

  const prefixMap: Record<string, string> = {
    sales: 'INV-S',
    purchase: 'INV-P',
    sales_return: 'RET-S',
    purchase_return: 'RET-P',
    expense: 'EXP',
    credit_note: 'CN',
    debit_note: 'DN',
  };
  const invId = generateUuid();
  const invNo = makeDocNumber(prefixMap[input.invoiceType] || 'INV');

  // Stock side-effects via FIFO/FEFO
  let totalCogsBase = toDec(0);
  for (let i = 0; i < preparedLines.length; i++) {
    const l = preparedLines[i];
    if (!l.itemId || !whId) continue;

    if (input.invoiceType === 'sales' || input.invoiceType === 'purchase_return') {
      const issued = await issueStockByPolicyInternal(conn, {
        itemId: l.itemId,
        warehouseId: null, // allow finding stock across warehouses following FIFO/FEFO
        qty: l.qty,
        movementType: 'out',
        docType: input.invoiceType,
        docId: invNo,
        notes: `${input.invoiceType} ${invNo}`,
        createdBy: ctx.fullName,
        operationId: input.operationId ? `${input.operationId}:stk:${i}` : undefined,
      });
      l.unitCost = issued.weightedUnitCost;
      totalCogsBase = totalCogsBase.plus(issued.totalCost);
    } else if (input.invoiceType === 'purchase' || input.invoiceType === 'sales_return') {
      const baseCost = mul(l.unitPrice, fxRate);
      await receiveBatchInternal(conn, {
        itemId: l.itemId,
        warehouseId: whId,
        qty: l.qty,
        unitCost: roundMoney(baseCost, 4),
        lotNumber: l.lotNumber || `LOT-${invNo.slice(-5)}-${i + 1}`,
        expiryDate: l.expiryDate ?? null,
        movementType: input.invoiceType === 'sales_return' ? 'return' : 'in',
        docType: input.invoiceType,
        docId: invNo,
        notes: `${input.invoiceType} ${invNo}`,
        createdBy: ctx.fullName,
        operationId: input.operationId ? `${input.operationId}:stk:${i}` : undefined,
      });
      l.unitCost = roundMoney(baseCost, 4);
      totalCogsBase = totalCogsBase.plus(mul(l.qty, baseCost));
    }
  }

  // Auto-post Balanced Double-Entry Journal (Base currency amounts!)
  const baseTaxable = roundMoney(mul(taxable, fxRate), 4);
  const baseTax = roundMoney(mul(taxAmt, fxRate), 4);
  const cashAcc = input.paymentMethod === 'cash' ? (extra?.shiftId ? '1111' : '1110') : '1120';
  const unpaidBase = sub(totalBase, paidBase);

  const jeLines: { accountCode: string; partnerId?: string | null; description: string; debit: string; credit: string }[] = [];

  if (input.invoiceType === 'sales' || input.invoiceType === 'debit_note') {
    if (paidBase.gt(0)) jeLines.push({ accountCode: cashAcc, partnerId: input.partnerId, description: `تحصيل ${invNo}`, debit: roundMoney(paidBase, 4), credit: '0' });
    if (unpaidBase.gt(0)) jeLines.push({ accountCode: '1130', partnerId: input.partnerId, description: `ذمة عميل ${partnerName}`, debit: roundMoney(unpaidBase, 4), credit: '0' });
    jeLines.push({ accountCode: revAcc, partnerId: input.partnerId, description: `إيراد مبيعات ${invNo}`, debit: '0', credit: baseTaxable });
    if (toDec(baseTax).gt(0)) jeLines.push({ accountCode: '2120', description: 'ضريبة قيمة مضافة مخرجات', debit: '0', credit: baseTax });
    if (totalCogsBase.gt(0)) {
      jeLines.push({ accountCode: '5100', description: 'تكلفة بضاعة مباعة', debit: roundMoney(totalCogsBase, 4), credit: '0' });
      jeLines.push({ accountCode: '1143', description: 'صرف من المخزون', debit: '0', credit: roundMoney(totalCogsBase, 4) });
    }
  } else if (input.invoiceType === 'sales_return' || input.invoiceType === 'credit_note') {
    jeLines.push({ accountCode: '4200', partnerId: input.partnerId, description: `مردودات/إشعار دائن ${invNo}`, debit: baseTaxable, credit: '0' });
    if (toDec(baseTax).gt(0)) jeLines.push({ accountCode: '2120', description: 'عكس ضريبة مبيعات', debit: baseTax, credit: '0' });
    jeLines.push({ accountCode: paidBase.gt(0) ? cashAcc : '1130', partnerId: input.partnerId, description: `تسوية عميل ${partnerName}`, debit: '0', credit: roundMoney(totalBase, 4) });
  } else if (input.invoiceType === 'purchase') {
    jeLines.push({ accountCode: '1140', partnerId: input.partnerId, description: `مشتريات مخزون ${invNo}`, debit: baseTaxable, credit: '0' });
    if (toDec(baseTax).gt(0)) jeLines.push({ accountCode: '1150', description: 'ضريبة مدخلات مشتريات', debit: baseTax, credit: '0' });
    if (paidBase.gt(0)) jeLines.push({ accountCode: cashAcc, partnerId: input.partnerId, description: `سداد ${invNo}`, debit: '0', credit: roundMoney(paidBase, 4) });
    if (unpaidBase.gt(0)) jeLines.push({ accountCode: '2110', partnerId: input.partnerId, description: `ذمة مورد ${partnerName}`, debit: '0', credit: roundMoney(unpaidBase, 4) });
  } else if (input.invoiceType === 'purchase_return') {
    jeLines.push({ accountCode: paidBase.gt(0) ? cashAcc : '2110', partnerId: input.partnerId, description: `مرتجع مشتريات ${invNo}`, debit: roundMoney(totalBase, 4), credit: '0' });
    jeLines.push({ accountCode: '1140', partnerId: input.partnerId, description: 'تخفيض مخزون بالمرتجع', debit: '0', credit: baseTaxable });
    if (toDec(baseTax).gt(0)) jeLines.push({ accountCode: '1150', description: 'عكس ضريبة مدخلات', debit: '0', credit: baseTax });
  } else if (input.invoiceType === 'expense') {
    jeLines.push({ accountCode: '5200', partnerId: input.partnerId, description: `مصروف ${invNo} — ${input.notes || preparedLines[0].description}`, debit: baseTaxable, credit: '0' });
    if (toDec(baseTax).gt(0)) jeLines.push({ accountCode: '1150', description: 'ضريبة مدخلات مصروف', debit: baseTax, credit: '0' });
    jeLines.push({ accountCode: paidBase.gt(0) ? cashAcc : '2130', description: `سداد مصروف ${invNo}`, debit: '0', credit: roundMoney(totalBase, 4) });
  }

  let journalEntryId: string | null = null;
  if (jeLines.length >= 2 && totalBase.gt(0)) {
    const je = await postJournalEntryInternal(conn, {
      description: `قيد تلقائي — ${invNo} (${partnerName})`,
      docType: input.invoiceType,
      docId: invId,
      department: finalDept,
      currencyCode: input.currencyCode.toUpperCase(),
      exchangeRate: fxRate.toFixed(6),
      lines: jeLines.map((l) => ({ ...l, costCenterCode: cc })),
      createdBy: ctx.fullName,
      operationId: input.operationId ? `${input.operationId}:je` : undefined,
    });
    journalEntryId = je.id;
  }

  const invStatus = paid.gte(total) ? 'paid' : paid.gt(0) ? 'partial' : 'posted';
  await conn.queryRaw(
    `INSERT INTO public.invoices (id, invoice_no, invoice_type, department, partner_id, partner_name, warehouse_id, shift_id, currency_code, exchange_rate, subtotal, discount, tax_pct, tax_amount, total, total_base, paid_amount, payment_method, status, journal_entry_id, notes, created_by, operation_id)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23)`,
    [
      invId, invNo, input.invoiceType, finalDept, input.partnerId ?? null, partnerName, whId, extra?.shiftId ?? null,
      input.currencyCode.toUpperCase(), fxRate.toFixed(6), roundMoney(subtotal, 4), roundMoney(discount, 4),
      roundMoney(input.taxPct, 4), roundMoney(taxAmt, 4), roundMoney(total, 4), roundMoney(totalBase, 4),
      roundMoney(paid, 4), input.paymentMethod, invStatus, journalEntryId, input.notes ?? '', ctx.fullName,
      input.operationId ?? null,
    ]
  );

  for (const l of preparedLines) {
    await conn.queryRaw(
      `INSERT INTO public.invoice_items (id, invoice_id, item_id, description, qty, uom_code, unit_price, unit_cost, line_total)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
      [generateUuid(), invId, l.itemId ?? null, l.description, roundQty(l.qty, 4), l.uomCode || 'pcs', roundMoney(l.unitPrice, 4), l.unitCost, l.lineTotal]
    );
  }

  // Update partner balance for credit portion
  if (input.partnerId && unpaidBase.gt(0)) {
    const sign = input.invoiceType === 'sales' || input.invoiceType === 'debit_note' ? 1 : input.invoiceType === 'purchase' ? -1 : 0;
    if (sign !== 0) {
      await conn.queryRaw(
        'UPDATE public.partners SET balance = balance + $1, version = version + 1 WHERE id = $2',
        [roundMoney(mul(unpaidBase, sign), 4), input.partnerId]
      );
    }
  }

  // Record payment entry if paid > 0
  if (paid.gt(0)) {
    const dir = input.invoiceType === 'sales' || input.invoiceType === 'purchase_return' ? 'in' : 'out';
    await conn.queryRaw(
      `INSERT INTO public.payments (id, payment_no, department, partner_id, invoice_id, direction, amount, currency_code, exchange_rate, method, account_code, journal_entry_id, created_by, operation_id)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)`,
      [
        generateUuid(), makeDocNumber('PAY'), finalDept, input.partnerId ?? null, invId, dir, roundMoney(paid, 4),
        input.currencyCode.toUpperCase(), fxRate.toFixed(6), input.paymentMethod === 'credit' ? 'cash' : input.paymentMethod,
        cashAcc, journalEntryId, ctx.fullName, input.operationId ? `${input.operationId}:pay` : null,
      ]
    );
  }

  await recordAudit(conn, ctx, { action: 'INVOICE_CREATED', module: 'sales', entityType: 'invoice', entityId: invId, after: { invoiceNo: invNo, type: input.invoiceType, total: roundMoney(total, 4), currency: input.currencyCode, fxRate: fxRate.toFixed(6) } });

  return {
    id: invId,
    invoiceNo: invNo,
    invoiceType: input.invoiceType,
    partnerName,
    subtotal: roundMoney(subtotal, 4),
    discount: roundMoney(discount, 4),
    taxAmount: roundMoney(taxAmt, 4),
    total: roundMoney(total, 4),
    totalBase: roundMoney(totalBase, 4),
    exchangeRate: fxRate.toFixed(6),
    paidAmount: roundMoney(paid, 4),
    status: invStatus,
    journalEntryId,
    items: preparedLines,
    duplicate: false,
  };
}

export async function recordStandalonePayment(
  ctx: AuthContext,
  input: { partnerId: string; invoiceId?: string | null; direction: 'in' | 'out'; amount: string | number; method: 'cash' | 'card' | 'bank_transfer'; notes?: string; department?: string },
  manager: MultiTenantDbManager = getDbManager(),
  departmentScope?: string
) {
  requirePerm(ctx, 'sales', 'create');
  const conn = await openVerifiedTenant(ctx, manager);
  const pRow = await conn.queryRaw<{ department: string }>('SELECT department FROM public.partners WHERE id = $1', [input.partnerId]);
  if (!pRow[0]) throw new DomainError('NOT_FOUND', 'Partner not found', 404);
  const dep = normalizeDepartment(departmentScope) ?? normalizeDepartment(input.department) ?? normalizeDepartment(pRow[0].department) ?? 'detergents';
  assertSameDepartment(pRow[0].department, dep, 'العميل / المورد');
  if (input.invoiceId) {
    const iRow = await conn.queryRaw<{ department: string }>('SELECT department FROM public.invoices WHERE id = $1', [input.invoiceId]);
    if (!iRow[0]) throw new DomainError('NOT_FOUND', 'Invoice not found', 404);
    assertSameDepartment(iRow[0].department, dep, 'الفاتورة');
  }
  const cc = deptToCostCenter(dep);
  const amt = toDec(input.amount);
  if (amt.lte(0)) throw new DomainError('INVALID_AMOUNT', 'Payment amount must be > 0.');
  const cashAcc = input.method === 'cash' ? '1110' : '1120';
  const payNo = makeDocNumber('PAY');

  const lines = input.direction === 'in'
    ? [
        { accountCode: cashAcc, costCenterCode: cc, partnerId: input.partnerId, description: `تحصيل دفعة ${payNo}`, debit: roundMoney(amt, 4), credit: '0' },
        { accountCode: '1130', costCenterCode: cc, partnerId: input.partnerId, description: 'تخفيض ذمة عميل', debit: '0', credit: roundMoney(amt, 4) },
      ]
    : [
        { accountCode: '2110', costCenterCode: cc, partnerId: input.partnerId, description: `سداد مورد ${payNo}`, debit: roundMoney(amt, 4), credit: '0' },
        { accountCode: cashAcc, costCenterCode: cc, partnerId: input.partnerId, description: 'خروج نقدية/بنك', debit: '0', credit: roundMoney(amt, 4) },
      ];
  const je = await postJournalEntryInternal(conn, { description: `سند ${input.direction === 'in' ? 'قبض' : 'صرف'} ${payNo}`, docType: 'payment', docId: payNo, department: dep, lines, createdBy: ctx.fullName });

  const id = generateUuid();
  await conn.queryRaw(
    `INSERT INTO public.payments (id, payment_no, department, partner_id, invoice_id, direction, amount, method, account_code, journal_entry_id, notes, created_by)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
    [id, payNo, dep, input.partnerId, input.invoiceId ?? null, input.direction, roundMoney(amt, 4), input.method, cashAcc, je.id, input.notes ?? '', ctx.fullName]
  );

  // Direction 'in' reduces customer receivable balance; 'out' increases (reduces negative) supplier payable balance
  const delta = input.direction === 'in' ? amt.neg() : amt;
  await conn.queryRaw('UPDATE public.partners SET balance = balance + $1, version = version + 1 WHERE id = $2', [roundMoney(delta, 4), input.partnerId]);

  if (input.invoiceId) {
    await conn.queryRaw(
      `UPDATE public.invoices
       SET paid_amount = LEAST(total, paid_amount + $1),
           status = CASE WHEN paid_amount + $1 >= total THEN 'paid' ELSE 'partial' END
       WHERE id = $2`,
      [roundMoney(amt, 4), input.invoiceId]
    );
  }
  return { id, paymentNo: payNo, journalEntryNo: je.entryNo };
}

export async function createSalesOrderOrQuote(
  ctx: AuthContext,
  input: { orderKind: 'quote' | 'order'; customerId?: string | null; shippingAddress?: string; trackingNo?: string; items: { itemId?: string; description: string; qty: number; unitPrice: number }[]; notes?: string; department?: string },
  manager: MultiTenantDbManager = getDbManager(),
  departmentScope?: string
) {
  requirePerm(ctx, 'sales', 'create');
  const conn = await openVerifiedTenant(ctx, manager);
  let dep = normalizeDepartment(departmentScope) ?? normalizeDepartment(input.department);
  if (input.customerId) {
    const cRow = await conn.queryRaw<{ department: string }>('SELECT department FROM public.partners WHERE id = $1', [input.customerId]);
    if (!cRow[0]) throw new DomainError('NOT_FOUND', 'Customer not found', 404);
    if (!dep) dep = normalizeDepartment(cRow[0].department);
    assertSameDepartment(cRow[0].department, dep, 'العميل');
  }
  for (const it of input.items) {
    if (!it.itemId) continue;
    const iRow = await conn.queryRaw<{ department: string }>('SELECT department FROM public.items WHERE id = $1', [it.itemId]);
    if (!iRow[0]) throw new DomainError('NOT_FOUND', `Item not found: ${it.itemId}`, 404);
    if (!dep) dep = normalizeDepartment(iRow[0].department);
    assertSameDepartment(iRow[0].department, dep, 'الصنف في أمر البيع');
  }
  const finalDept = dep ?? 'detergents';
  const total = add(...input.items.map((i) => mul(i.qty, i.unitPrice)));
  const id = generateUuid();
  const orderNo = makeDocNumber(input.orderKind === 'quote' ? 'QT' : 'SO');
  await conn.queryRaw(
    `INSERT INTO public.sales_orders (id, order_no, order_kind, department, customer_id, total, status, shipping_address, tracking_no, items_json, notes, created_by)
     VALUES ($1,$2,$3,$4,$5,$6,'open',$7,$8,$9,$10,$11)`,
    [id, orderNo, input.orderKind, finalDept, input.customerId ?? null, roundMoney(total, 4), input.shippingAddress ?? '', input.trackingNo ?? '', JSON.stringify(input.items), input.notes ?? '', ctx.fullName]
  );
  return { id, orderNo, department: finalDept, total: roundMoney(total, 4) };
}

// POS / Cashier Shift Management & Fast Checkout (strictly isolated per department!)
export async function openPosShift(
  ctx: AuthContext,
  openingCash: string | number,
  manager: MultiTenantDbManager = getDbManager(),
  departmentScope?: string
) {
  requirePerm(ctx, 'pos', 'create');
  const conn = await openVerifiedTenant(ctx, manager);
  const dep = normalizeDepartment(departmentScope) ?? 'detergents';
  const open = await conn.queryRaw<{ id: string; shift_no: string; department: string }>(
    `SELECT id, shift_no, department FROM public.pos_shifts WHERE status = 'open' AND department = $1 LIMIT 1`,
    [dep]
  );
  if (open[0]) return open[0];
  const id = generateUuid();
  const shiftNo = makeDocNumber(`SHF-${dep.slice(0, 3).toUpperCase()}`);
  const floatAmt = roundMoney(openingCash, 4);
  await conn.queryRaw(
    `INSERT INTO public.pos_shifts (id, shift_no, department, cashier_id, cashier_name, opening_cash, expected_cash, status)
     VALUES ($1,$2,$3,$4,$5,$6,$6,'open')`,
    [id, shiftNo, dep, ctx.userId, ctx.fullName, floatAmt]
  );
  return { id, shift_no: shiftNo, department: dep, opening_cash: floatAmt, status: 'open' };
}

export async function closePosShift(
  ctx: AuthContext,
  shiftId: string,
  countedCash: string | number,
  notes?: string,
  manager: MultiTenantDbManager = getDbManager(),
  departmentScope?: string
) {
  requirePerm(ctx, 'pos', 'create');
  const conn = await openVerifiedTenant(ctx, manager);
  const rows = await conn.queryRaw<{ expected_cash: string; status: string; department: string }>(
    'SELECT expected_cash::text, status, department FROM public.pos_shifts WHERE id = $1',
    [shiftId]
  );
  if (!rows[0]) throw new DomainError('NOT_FOUND', 'Shift not found', 404);
  assertSameDepartment(rows[0].department, departmentScope, 'وردية الكاشير');
  if (rows[0].status === 'closed') throw new DomainError('ALREADY_CLOSED', 'Shift already closed', 409);
  const variance = sub(countedCash, rows[0].expected_cash);
  await conn.queryRaw(
    `UPDATE public.pos_shifts SET counted_cash = $1, variance = $2, status = 'closed', closed_at = NOW(), notes = $3 WHERE id = $4`,
    [roundMoney(countedCash, 4), roundMoney(variance, 4), notes ?? '', shiftId]
  );
  await recordAudit(conn, ctx, { action: 'POS_SHIFT_CLOSED', module: 'pos', entityType: 'pos_shift', entityId: shiftId, after: { expected: rows[0].expected_cash, counted: countedCash, variance: roundMoney(variance, 4) } });
  return { shiftId, expectedCash: rows[0].expected_cash, countedCash: roundMoney(countedCash, 4), variance: roundMoney(variance, 4) };
}

export async function posCheckout(
  ctx: AuthContext,
  input: {
    partnerId?: string | null;
    paymentMethod: 'cash' | 'card' | 'bank_transfer';
    discountAmount?: number | string;
    taxPct?: number | string;
    operationId?: string;
    department?: string;
    items: { itemId: string; description: string; qty: number; unitPrice: number }[];
  },
  manager: MultiTenantDbManager = getDbManager(),
  departmentScope?: string
) {
  requirePerm(ctx, 'pos', 'create');
  const conn = await openVerifiedTenant(ctx, manager);
  let dep = normalizeDepartment(departmentScope) ?? normalizeDepartment(input.department);
  if (!dep && input.items[0]?.itemId) {
    const ir = await conn.queryRaw<{ department: string }>('SELECT department FROM public.items WHERE id = $1', [input.items[0].itemId]);
    dep = normalizeDepartment(ir[0]?.department);
  }
  const finalDept = dep ?? 'detergents';

  let shiftRows = await conn.queryRaw<{ id: string }>(
    `SELECT id FROM public.pos_shifts WHERE status = 'open' AND department = $1 ORDER BY opened_at DESC LIMIT 1`,
    [finalDept]
  );
  if (!shiftRows[0]) {
    const opened = await openPosShift(ctx, 0, manager, finalDept);
    shiftRows = [{ id: opened.id }];
  }
  const shiftId = shiftRows[0].id;

  const invoice = await createInvoice(
    ctx,
    {
      invoiceType: 'sales',
      department: finalDept,
      partnerId: input.partnerId ?? null,
      currencyCode: 'EGP',
      discountAmount: input.discountAmount ?? 0,
      taxPct: input.taxPct ?? 14,
      paymentMethod: input.paymentMethod,
      operationId: input.operationId,
      notes: 'فاتورة نقطة بيع كاشير (POS)',
      items: input.items.map((i) => ({ ...i, uomCode: 'pcs' })),
    },
    { shiftId, departmentScope: finalDept },
    manager
  );

  if (!invoice.duplicate) {
    const col = input.paymentMethod === 'cash' ? 'cash_sales' : input.paymentMethod === 'card' ? 'card_sales' : 'transfer_sales';
    const expInc = input.paymentMethod === 'cash' ? invoice.total : '0';
    await conn.queryRaw(
      `UPDATE public.pos_shifts SET ${col} = ${col} + $1, expected_cash = expected_cash + $2, invoice_count = invoice_count + 1 WHERE id = $3`,
      [invoice.total, expInc, shiftId]
    );
  }

  return { invoice, shiftId };
}

export async function updateInvoice(
  ctx: AuthContext,
  invoiceId: string,
  input: {
    partnerName?: string;
    paymentMethod?: string;
    status?: string;
    discount?: string | number;
    taxPct?: string | number;
    paidAmount?: string | number;
    total?: string | number;
    notes?: string;
  },
  manager: MultiTenantDbManager = getDbManager(),
  departmentScope?: string
) {
  requirePerm(ctx, 'sales', 'edit');
  const conn = await openVerifiedTenant(ctx, manager);
  const rows = await conn.queryRaw<Record<string, unknown>>('SELECT * FROM public.invoices WHERE id = $1', [invoiceId]);
  const ex = rows[0];
  if (!ex) throw new DomainError('NOT_FOUND', 'Invoice not found', 404);
  assertSameDepartment(String(ex.department ?? ''), departmentScope, 'الفاتورة');

  const nextSubtotal = toDec(String(ex.subtotal ?? 0));
  const nextDiscount = input.discount !== undefined ? toDec(input.discount) : toDec(String(ex.discount ?? 0));
  const nextTaxPct = input.taxPct !== undefined ? toDec(input.taxPct) : toDec(String(ex.tax_pct ?? 0));
  const taxable = nextSubtotal.minus(nextDiscount).gt(0) ? nextSubtotal.minus(nextDiscount) : toDec(0);
  const nextTaxAmt = input.discount !== undefined || input.taxPct !== undefined ? mul(taxable, div(nextTaxPct, 100)) : toDec(String(ex.tax_amount ?? 0));
  const nextTotal =
    input.total !== undefined
      ? toDec(input.total)
      : input.discount !== undefined || input.taxPct !== undefined
        ? add(taxable, nextTaxAmt)
        : toDec(String(ex.total ?? 0));
  const fx = toDec(String(ex.exchange_rate ?? 1));
  const nextTotalBase = mul(nextTotal, fx.gt(0) ? fx : 1);
  const nextPaid = input.paidAmount !== undefined ? toDec(input.paidAmount) : toDec(String(ex.paid_amount ?? 0));
  const nextStatus =
    input.status?.trim() ||
    (nextPaid.gte(nextTotal) && nextTotal.gt(0) ? 'paid' : nextPaid.gt(0) ? 'partial' : String(ex.status));

  await conn.queryRaw(
    `UPDATE public.invoices
     SET partner_name = $1, payment_method = $2, status = $3,
         discount = $4, tax_pct = $5, tax_amount = $6,
         total = $7, total_base = $8, paid_amount = $9, notes = $10
     WHERE id = $11`,
    [
      input.partnerName !== undefined ? input.partnerName.trim() : ex.partner_name,
      input.paymentMethod?.trim() || ex.payment_method,
      nextStatus,
      roundMoney(nextDiscount, 4),
      roundMoney(nextTaxPct, 4),
      roundMoney(nextTaxAmt, 4),
      roundMoney(nextTotal, 4),
      roundMoney(nextTotalBase, 4),
      roundMoney(nextPaid, 4),
      input.notes !== undefined ? input.notes : ex.notes,
      invoiceId,
    ]
  );

  await recordAudit(conn, ctx, { action: 'INVOICE_UPDATED', module: 'sales', entityType: 'invoice', entityId: invoiceId, after: { invoiceNo: ex.invoice_no, status: nextStatus } });
  return (await conn.queryRaw('SELECT * FROM public.invoices WHERE id = $1', [invoiceId]))[0];
}

export async function deleteInvoice(
  ctx: AuthContext,
  invoiceId: string,
  manager: MultiTenantDbManager = getDbManager(),
  departmentScope?: string
) {
  requirePerm(ctx, 'sales', 'delete');
  const conn = await openVerifiedTenant(ctx, manager);
  const rows = await conn.queryRaw<{ id: string; invoice_no: string; department: string }>(
    'SELECT id, invoice_no, department FROM public.invoices WHERE id = $1',
    [invoiceId]
  );
  if (!rows[0]) throw new DomainError('NOT_FOUND', 'Invoice not found', 404);
  assertSameDepartment(rows[0].department, departmentScope, 'الفاتورة');

  await conn.queryRaw('UPDATE public.payments SET invoice_id = NULL WHERE invoice_id = $1', [invoiceId]);
  await conn.queryRaw('DELETE FROM public.invoices WHERE id = $1', [invoiceId]);
  await recordAudit(conn, ctx, { action: 'INVOICE_DELETED', module: 'sales', entityType: 'invoice', entityId: invoiceId, before: { invoiceNo: rows[0].invoice_no } });
  return { deleted: true, id: invoiceId };
}

export async function updateSalesOrder(
  ctx: AuthContext,
  orderId: string,
  input: { orderKind?: string; status?: string; total?: string | number; shippingAddress?: string; trackingNo?: string; notes?: string },
  manager: MultiTenantDbManager = getDbManager(),
  departmentScope?: string
) {
  requirePerm(ctx, 'sales', 'edit');
  const conn = await openVerifiedTenant(ctx, manager);
  const rows = await conn.queryRaw<Record<string, unknown>>('SELECT * FROM public.sales_orders WHERE id = $1', [orderId]);
  const ex = rows[0];
  if (!ex) throw new DomainError('NOT_FOUND', 'Sales order not found', 404);
  assertSameDepartment(String(ex.department ?? ''), departmentScope, 'طلب البيع');

  await conn.queryRaw(
    `UPDATE public.sales_orders
     SET order_kind = $1, status = $2, total = $3, shipping_address = $4, tracking_no = $5, notes = $6
     WHERE id = $7`,
    [
      input.orderKind?.trim() || ex.order_kind,
      input.status?.trim() || ex.status,
      input.total !== undefined ? roundMoney(input.total, 4) : ex.total,
      input.shippingAddress !== undefined ? input.shippingAddress.trim() : ex.shipping_address,
      input.trackingNo !== undefined ? input.trackingNo.trim() : ex.tracking_no,
      input.notes !== undefined ? input.notes : ex.notes,
      orderId,
    ]
  );
  await recordAudit(conn, ctx, { action: 'SALES_ORDER_UPDATED', module: 'sales', entityType: 'sales_order', entityId: orderId });
  return (await conn.queryRaw('SELECT * FROM public.sales_orders WHERE id = $1', [orderId]))[0];
}

export async function deleteSalesOrder(
  ctx: AuthContext,
  orderId: string,
  manager: MultiTenantDbManager = getDbManager(),
  departmentScope?: string
) {
  requirePerm(ctx, 'sales', 'delete');
  const conn = await openVerifiedTenant(ctx, manager);
  const rows = await conn.queryRaw<{ id: string; order_no: string; department: string }>(
    'SELECT id, order_no, department FROM public.sales_orders WHERE id = $1',
    [orderId]
  );
  if (!rows[0]) throw new DomainError('NOT_FOUND', 'Sales order not found', 404);
  assertSameDepartment(rows[0].department, departmentScope, 'طلب البيع');

  await conn.queryRaw('DELETE FROM public.sales_orders WHERE id = $1', [orderId]);
  await recordAudit(conn, ctx, { action: 'SALES_ORDER_DELETED', module: 'sales', entityType: 'sales_order', entityId: orderId, before: { orderNo: rows[0].order_no } });
  return { deleted: true, id: orderId };
}

export async function updatePayment(
  ctx: AuthContext,
  paymentId: string,
  input: { amount?: string | number; method?: string; referenceNo?: string; notes?: string },
  manager: MultiTenantDbManager = getDbManager(),
  departmentScope?: string
) {
  requirePerm(ctx, 'sales', 'edit');
  const conn = await openVerifiedTenant(ctx, manager);
  const rows = await conn.queryRaw<Record<string, unknown>>('SELECT * FROM public.payments WHERE id = $1', [paymentId]);
  const ex = rows[0];
  if (!ex) throw new DomainError('NOT_FOUND', 'Payment not found', 404);
  assertSameDepartment(String(ex.department ?? ''), departmentScope, 'الدفعة المالية');

  await conn.queryRaw(
    'UPDATE public.payments SET amount = $1, method = $2, reference_no = $3, notes = $4 WHERE id = $5',
    [
      input.amount !== undefined ? roundMoney(input.amount, 4) : ex.amount,
      input.method?.trim() || ex.method,
      input.referenceNo !== undefined ? input.referenceNo.trim() : ex.reference_no,
      input.notes !== undefined ? input.notes : ex.notes,
      paymentId,
    ]
  );
  await recordAudit(conn, ctx, { action: 'PAYMENT_UPDATED', module: 'sales', entityType: 'payment', entityId: paymentId });
  return (await conn.queryRaw('SELECT * FROM public.payments WHERE id = $1', [paymentId]))[0];
}

export async function deletePayment(
  ctx: AuthContext,
  paymentId: string,
  manager: MultiTenantDbManager = getDbManager(),
  departmentScope?: string
) {
  requirePerm(ctx, 'sales', 'delete');
  const conn = await openVerifiedTenant(ctx, manager);
  const rows = await conn.queryRaw<{ id: string; payment_no: string; department: string }>(
    'SELECT id, payment_no, department FROM public.payments WHERE id = $1',
    [paymentId]
  );
  if (!rows[0]) throw new DomainError('NOT_FOUND', 'Payment not found', 404);
  assertSameDepartment(rows[0].department, departmentScope, 'الدفعة المالية');

  await conn.queryRaw('DELETE FROM public.payments WHERE id = $1', [paymentId]);
  await recordAudit(conn, ctx, { action: 'PAYMENT_DELETED', module: 'sales', entityType: 'payment', entityId: paymentId, before: { paymentNo: rows[0].payment_no } });
  return { deleted: true, id: paymentId };
}
