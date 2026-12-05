import { add, generateUuid, roundMoney, sub, toDec } from '@bravo/core';
import { getDbManager, type MultiTenantDbManager } from '@bravo/db';
import { DomainError, openVerifiedTenant, recordAudit, requirePerm, type AuthContext } from './context';

export async function listPartners(
  ctx: AuthContext,
  partnerType?: string,
  manager: MultiTenantDbManager = getDbManager(),
  department?: string
) {
  requirePerm(ctx, 'partners', 'view');
  const conn = await openVerifiedTenant(ctx, manager);
  const dep = department && department !== 'all' ? department : null;
  let rows = await conn.queryRaw<{ id: string; partner_type: string }>(
    'SELECT * FROM public.partners WHERE is_active = TRUE ORDER BY code ASC'
  );
  if (partnerType && partnerType !== 'all') {
    rows = rows.filter((r) => r.partner_type === partnerType || r.partner_type === 'both');
  }
  if (dep) {
    const [anyActivity, deptActivity] = await Promise.all([
      conn.queryRaw<{ partner_id: string }>(`
        SELECT DISTINCT inv.partner_id FROM public.invoices inv
        JOIN public.invoice_items ii ON ii.invoice_id = inv.id
        WHERE inv.partner_id IS NOT NULL
        UNION
        SELECT DISTINCT po.supplier_id AS partner_id FROM public.purchase_orders po
        JOIN public.po_items pi ON pi.po_id = po.id
        UNION
        SELECT DISTINCT sph.supplier_id AS partner_id FROM public.supplier_price_history sph
      `),
      conn.queryRaw<{ partner_id: string }>(`
        SELECT DISTINCT inv.partner_id FROM public.invoices inv
        JOIN public.invoice_items ii ON ii.invoice_id = inv.id
        JOIN public.items i ON i.id = ii.item_id
        WHERE inv.partner_id IS NOT NULL AND i.department = $1
        UNION
        SELECT DISTINCT po.supplier_id AS partner_id FROM public.purchase_orders po
        JOIN public.po_items pi ON pi.po_id = po.id
        JOIN public.items i ON i.id = pi.item_id
        WHERE i.department = $1
        UNION
        SELECT DISTINCT sph.supplier_id AS partner_id FROM public.supplier_price_history sph
        JOIN public.items i ON i.id = sph.item_id
        WHERE i.department = $1
      `, [dep]),
    ]);
    const hasAny = new Set(anyActivity.map((r) => r.partner_id));
    const inDept = new Set(deptActivity.map((r) => r.partner_id));
    // Include partners tied to this world's items/invoices/POs, PLUS brand-new partners with zero activity yet
    rows = rows.filter((r) => inDept.has(r.id) || !hasAny.has(r.id));
  }
  return rows;
}

export async function createPartner(
  ctx: AuthContext,
  input: {
    code: string; partnerType: 'customer' | 'supplier' | 'both'; name: string;
    phone?: string; email?: string; address?: string; countryCode?: string;
    currencyCode?: string; taxId?: string; creditLimit?: number | string; rating?: number; notes?: string;
  },
  manager: MultiTenantDbManager = getDbManager()
) {
  requirePerm(ctx, 'partners', 'create');
  const conn = await openVerifiedTenant(ctx, manager);
  const id = generateUuid();
  await conn.queryRaw(
    `INSERT INTO public.partners (id, code, partner_type, name, phone, email, address, country_code, currency_code, tax_id, credit_limit, rating, notes)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`,
    [
      id, input.code.trim().toUpperCase(), input.partnerType, input.name.trim(),
      input.phone ?? '', input.email ?? '', input.address ?? '',
      input.countryCode || 'EG', input.currencyCode || 'EGP', input.taxId ?? '',
      roundMoney(input.creditLimit ?? 100000, 4), input.rating ?? 4.5, input.notes ?? '',
    ]
  );
  await recordAudit(conn, ctx, { action: 'PARTNER_CREATED', module: 'partners', entityType: 'partner', entityId: id, after: input });
  return { id, code: input.code.trim().toUpperCase() };
}

export async function getPartnerStatement(
  ctx: AuthContext,
  partnerId: string,
  manager: MultiTenantDbManager = getDbManager()
) {
  requirePerm(ctx, 'partners', 'view');
  const conn = await openVerifiedTenant(ctx, manager);
  const pRows = await conn.queryRaw<Record<string, unknown>>('SELECT * FROM public.partners WHERE id = $1', [partnerId]);
  const partner = pRows[0];
  if (!partner) throw new DomainError('NOT_FOUND', 'Partner not found', 404);

  const invs = await conn.queryRaw<{ invoice_no: string; invoice_type: string; total_base: string; currency_code: string; status: string; issued_at: string }>(
    `SELECT invoice_no, invoice_type, total_base::text, currency_code, status, issued_at::text
     FROM public.invoices WHERE partner_id = $1 ORDER BY issued_at ASC`,
    [partnerId]
  );
  const pays = await conn.queryRaw<{ payment_no: string; direction: string; amount: string; method: string; paid_at: string }>(
    `SELECT payment_no, direction, amount::text, method, paid_at::text
     FROM public.payments WHERE partner_id = $1 ORDER BY paid_at ASC`,
    [partnerId]
  );

  const events = [
    ...invs.map((i) => ({
      date: i.issued_at,
      ref: i.invoice_no,
      type: i.invoice_type,
      debit: i.invoice_type === 'sales' || i.invoice_type === 'debit_note' || i.invoice_type === 'purchase_return' ? i.total_base : '0.0000',
      credit: i.invoice_type === 'purchase' || i.invoice_type === 'sales_return' || i.invoice_type === 'credit_note' ? i.total_base : '0.0000',
    })),
    ...pays.map((p) => ({
      date: p.paid_at,
      ref: p.payment_no,
      type: p.direction === 'in' ? `تحصيل (${p.method})` : `سداد (${p.method})`,
      debit: p.direction === 'out' ? p.amount : '0.0000',
      credit: p.direction === 'in' ? p.amount : '0.0000',
    })),
  ].sort((a, b) => Date.parse(a.date) - Date.parse(b.date));

  let running = toDec(0);
  const statement = events.map((e) => {
    running = add(running, sub(e.debit, e.credit));
    return { ...e, runningBalance: roundMoney(running, 4) };
  });

  return { partner, invoices: invs, payments: pays, statement };
}
