import { add, generateUuid, roundMoney, sub, toDec } from '@bravo/core';
import { getDbManager, type MultiTenantDbManager } from '@bravo/db';
import { assertSameDepartment, DomainError, normalizeDepartment, openVerifiedTenant, recordAudit, requirePerm, type AuthContext } from './context';

export async function listPartners(
  ctx: AuthContext,
  partnerType?: string,
  manager: MultiTenantDbManager = getDbManager(),
  department?: string
) {
  requirePerm(ctx, 'partners', 'view');
  const conn = await openVerifiedTenant(ctx, manager);
  const dep = normalizeDepartment(department);
  let rows = await conn.queryRaw<{ id: string; partner_type: string; department: string }>(
    `SELECT * FROM public.partners WHERE is_active = TRUE ${dep ? 'AND department = $1' : ''} ORDER BY code ASC`,
    dep ? [dep] : []
  );
  if (partnerType && partnerType !== 'all') {
    rows = rows.filter((r) => r.partner_type === partnerType || r.partner_type === 'both');
  }
  return rows;
}

export async function createPartner(
  ctx: AuthContext,
  input: {
    code: string; partnerType: 'customer' | 'supplier' | 'both'; name: string; department?: string;
    phone?: string; email?: string; address?: string; countryCode?: string;
    currencyCode?: string; taxId?: string; creditLimit?: number | string; rating?: number; notes?: string;
  },
  manager: MultiTenantDbManager = getDbManager(),
  departmentScope?: string
) {
  requirePerm(ctx, 'partners', 'create');
  const conn = await openVerifiedTenant(ctx, manager);
  const dep = normalizeDepartment(departmentScope) ?? normalizeDepartment(input.department) ?? 'detergents';
  const id = generateUuid();
  await conn.queryRaw(
    `INSERT INTO public.partners (id, code, partner_type, department, name, phone, email, address, country_code, currency_code, tax_id, credit_limit, rating, notes)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)`,
    [
      id, input.code.trim().toUpperCase(), input.partnerType, dep, input.name.trim(),
      input.phone ?? '', input.email ?? '', input.address ?? '',
      input.countryCode || 'EG', input.currencyCode || 'EGP', input.taxId ?? '',
      roundMoney(input.creditLimit ?? 100000, 4), input.rating ?? 4.5, input.notes ?? '',
    ]
  );
  await recordAudit(conn, ctx, { action: 'PARTNER_CREATED', module: 'partners', entityType: 'partner', entityId: id, after: { ...input, department: dep } });
  return { id, code: input.code.trim().toUpperCase(), department: dep };
}

export async function getPartnerStatement(
  ctx: AuthContext,
  partnerId: string,
  manager: MultiTenantDbManager = getDbManager(),
  departmentScope?: string
) {
  requirePerm(ctx, 'partners', 'view');
  const conn = await openVerifiedTenant(ctx, manager);
  const pRows = await conn.queryRaw<Record<string, unknown>>('SELECT * FROM public.partners WHERE id = $1', [partnerId]);
  const partner = pRows[0];
  if (!partner) throw new DomainError('NOT_FOUND', 'Partner not found', 404);
  const dep = normalizeDepartment(departmentScope);
  assertSameDepartment(String(partner.department ?? ''), dep, 'العميل / المورد');

  const invs = await conn.queryRaw<{ invoice_no: string; invoice_type: string; total_base: string; currency_code: string; status: string; issued_at: string }>(
    `SELECT invoice_no, invoice_type, total_base::text, currency_code, status, issued_at::text
     FROM public.invoices WHERE partner_id = $1 ${dep ? 'AND department = $2' : ''} ORDER BY issued_at ASC`,
    dep ? [partnerId, dep] : [partnerId]
  );
  const pays = await conn.queryRaw<{ payment_no: string; direction: string; amount: string; method: string; paid_at: string }>(
    `SELECT payment_no, direction, amount::text, method, paid_at::text
     FROM public.payments WHERE partner_id = $1 ${dep ? 'AND department = $2' : ''} ORDER BY paid_at ASC`,
    dep ? [partnerId, dep] : [partnerId]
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

export async function updatePartner(
  ctx: AuthContext,
  partnerId: string,
  input: {
    code?: string;
    partnerType?: string;
    name?: string;
    phone?: string;
    email?: string;
    address?: string;
    countryCode?: string;
    currencyCode?: string;
    taxId?: string;
    creditLimit?: string | number;
    rating?: number;
    notes?: string;
    isActive?: boolean;
  },
  manager: MultiTenantDbManager = getDbManager(),
  departmentScope?: string
) {
  requirePerm(ctx, 'partners', 'edit');
  const conn = await openVerifiedTenant(ctx, manager);
  const rows = await conn.queryRaw<Record<string, unknown>>('SELECT * FROM public.partners WHERE id = $1', [partnerId]);
  const ex = rows[0];
  if (!ex) throw new DomainError('NOT_FOUND', 'Partner not found', 404);
  assertSameDepartment(String(ex.department ?? ''), departmentScope, 'العميل / المورد');

  await conn.queryRaw(
    `UPDATE public.partners
     SET code = $1, partner_type = $2, name = $3, phone = $4, email = $5,
         address = $6, country_code = $7, currency_code = $8, tax_id = $9,
         credit_limit = $10, rating = $11, notes = $12, is_active = $13,
         version = version + 1
     WHERE id = $14`,
    [
      input.code?.trim() ? input.code.trim().toUpperCase() : ex.code,
      input.partnerType?.trim() || ex.partner_type,
      input.name?.trim() || ex.name,
      input.phone !== undefined ? input.phone.trim() : ex.phone,
      input.email !== undefined ? input.email.trim() : ex.email,
      input.address !== undefined ? input.address.trim() : ex.address,
      input.countryCode?.trim() || ex.country_code,
      input.currencyCode?.trim() || ex.currency_code,
      input.taxId !== undefined ? input.taxId.trim() : ex.tax_id,
      input.creditLimit !== undefined ? roundMoney(input.creditLimit, 4) : ex.credit_limit,
      input.rating !== undefined ? Math.max(1, Math.min(5, Number(input.rating) || 5)) : ex.rating,
      input.notes !== undefined ? input.notes : ex.notes,
      input.isActive !== undefined ? input.isActive : ex.is_active,
      partnerId,
    ]
  );

  await recordAudit(conn, ctx, { action: 'PARTNER_UPDATED', module: 'partners', entityType: 'partner', entityId: partnerId, after: { name: input.name ?? ex.name } });
  const updated = await conn.queryRaw('SELECT * FROM public.partners WHERE id = $1', [partnerId]);
  return updated[0];
}

export async function deletePartner(
  ctx: AuthContext,
  partnerId: string,
  manager: MultiTenantDbManager = getDbManager(),
  departmentScope?: string
) {
  requirePerm(ctx, 'partners', 'delete');
  const conn = await openVerifiedTenant(ctx, manager);
  const rows = await conn.queryRaw<{ id: string; code: string; name: string; department: string }>(
    'SELECT id, code, name, department FROM public.partners WHERE id = $1',
    [partnerId]
  );
  const ex = rows[0];
  if (!ex) throw new DomainError('NOT_FOUND', 'Partner not found', 404);
  assertSameDepartment(ex.department, departmentScope, 'العميل / المورد');

  await conn.queryRaw('UPDATE public.items SET preferred_supplier_id = NULL WHERE preferred_supplier_id = $1', [partnerId]);
  await conn.queryRaw('UPDATE public.invoices SET partner_id = NULL WHERE partner_id = $1', [partnerId]);
  await conn.queryRaw('UPDATE public.payments SET partner_id = NULL WHERE partner_id = $1', [partnerId]);
  await conn.queryRaw('UPDATE public.sales_orders SET customer_id = NULL WHERE customer_id = $1', [partnerId]);
  await conn.queryRaw('UPDATE public.course_enrollments SET partner_id = NULL WHERE partner_id = $1', [partnerId]);
  await conn.queryRaw('DELETE FROM public.supplier_price_history WHERE supplier_id = $1', [partnerId]);
  await conn.queryRaw('DELETE FROM public.supplier_quotes WHERE supplier_id = $1', [partnerId]);
  await conn.queryRaw('DELETE FROM public.purchase_orders WHERE supplier_id = $1', [partnerId]);
  await conn.queryRaw('DELETE FROM public.partners WHERE id = $1', [partnerId]);

  await recordAudit(conn, ctx, { action: 'PARTNER_DELETED', module: 'partners', entityType: 'partner', entityId: partnerId, before: { code: ex.code, name: ex.name } });
  return { deleted: true, id: partnerId };
}
