import { add, comparePlannedVsActual, hasPermission, mul, roundMoney, sub, toDec } from '@bravo/core';
import { getDbManager, type MultiTenantDbManager } from '@bravo/db';
import { openVerifiedTenant, requirePerm, type AuthContext } from './context';
import { getAccountingOverview } from './accounting.service';
import { getTenantActiveLicenseStatus } from './auth.service';

export async function getExecutiveDashboard(ctx: AuthContext, manager: MultiTenantDbManager = getDbManager()) {
  requirePerm(ctx, 'dashboard', 'view');
  const conn = await openVerifiedTenant(ctx, manager);

  const canViewAccounting = ctx.isSuperAdmin || hasPermission(ctx.roleCode, 'accounting', 'view', ctx.customPermissions);
  const [acct, license] = await Promise.all([
    canViewAccounting
      ? getAccountingOverview(ctx, { mode: 'full' }, manager)
      : Promise.resolve({
          incomeStatement: { totalRevenue: '0.00', totalExpenses: '0.00', netIncome: '0.00' },
          cashFlow: { netCashBalance: '0.00' },
          trialBalance: { isBalanced: true },
          balanceSheet: { isBalanced: true },
        }),
    getTenantActiveLicenseStatus(ctx.tenantSlug, manager),
  ]);

  const invValRows = await conn.queryRaw<{ val: string; items_count: string; low_count: string }>(`
    WITH stock_sum AS (
      SELECT i.id, i.avg_cost, i.min_stock,
        COALESCE((SELECT SUM(b.qty_on_hand) FROM public.stock_batches b WHERE b.item_id = i.id AND b.status = 'available'), 0) AS on_hand,
        COALESCE((SELECT SUM(b.qty_reserved) FROM public.stock_batches b WHERE b.item_id = i.id AND b.status = 'available'), 0) AS reserved
      FROM public.items i WHERE i.is_active = TRUE
    )
    SELECT COALESCE(SUM(on_hand * avg_cost), 0)::text AS val,
           COUNT(*)::text AS items_count,
           COUNT(*) FILTER (WHERE (on_hand - reserved) < min_stock)::text AS low_count
    FROM stock_sum
  `);

  const moSummary = await conn.queryRaw<{ status: string; c: string }>(
    'SELECT status, COUNT(*)::text AS c FROM public.manufacturing_orders GROUP BY status'
  );
  const formulaByDept = await conn.queryRaw<{ department: string; c: string }>(
    'SELECT department, COUNT(*)::text AS c FROM public.formulations GROUP BY department'
  );
  const pendingQc = await conn.queryRaw<{ c: string }>(
    `SELECT COUNT(*)::text AS c FROM public.qc_inspections WHERE status = 'pending'`
  );
  const pendingConflicts = await conn.queryRaw<{ c: string }>(
    `SELECT COUNT(*)::text AS c FROM public.sync_conflicts WHERE resolution_status = 'pending'`
  );

  // Sales by department chart
  const salesByDept = await conn.queryRaw<{ department: string; revenue: string; cost: string }>(`
    SELECT COALESCE(i.department, 'general') AS department,
           COALESCE(SUM(ii.line_total * inv.exchange_rate), 0)::text AS revenue,
           COALESCE(SUM(ii.qty * ii.unit_cost), 0)::text AS cost
    FROM public.invoice_items ii
    JOIN public.invoices inv ON inv.id = ii.invoice_id
    LEFT JOIN public.items i ON i.id = ii.item_id
    WHERE inv.invoice_type = 'sales'
    GROUP BY COALESCE(i.department, 'general')
  `);

  const recentInvoices = await conn.queryRaw(
    `SELECT id, invoice_no, invoice_type, partner_name, total, currency_code, status, issued_at
     FROM public.invoices ORDER BY issued_at DESC LIMIT 6`
  );
  const activeOrders = await conn.queryRaw(
    `SELECT mo.id, mo.order_no, mo.department, mo.planned_weight_kg, mo.planned_units, mo.completed_units, mo.status, f.name_ar AS formula_name_ar
     FROM public.manufacturing_orders mo
     JOIN public.formulations f ON f.id = mo.formulation_id
     ORDER BY mo.created_at DESC LIMIT 6`
  );
  const lowStockItems = await conn.queryRaw(`
    SELECT i.id, i.code, i.name_ar, i.uom_code, i.min_stock::text, i.department,
           COALESCE((SELECT SUM(b.qty_on_hand - b.qty_reserved) FROM public.stock_batches b WHERE b.item_id = i.id AND b.status = 'available'), 0)::text AS available
    FROM public.items i
    WHERE i.is_active = TRUE
      AND COALESCE((SELECT SUM(b.qty_on_hand - b.qty_reserved) FROM public.stock_batches b WHERE b.item_id = i.id AND b.status = 'available'), 0) < i.min_stock
    LIMIT 8
  `);
  const expiryAlerts = await conn.queryRaw(`
    SELECT b.id, b.lot_number, b.expiry_date, b.qty_on_hand::text, i.code, i.name_ar, i.uom_code
    FROM public.stock_batches b JOIN public.items i ON i.id = b.item_id
    WHERE b.status = 'available' AND b.qty_on_hand > 0 AND b.expiry_date IS NOT NULL
      AND b.expiry_date <= NOW() + INTERVAL '45 days'
    ORDER BY b.expiry_date ASC LIMIT 8
  `);

  // Revenue vs Cost trend by invoice dates
  const trendRows = await conn.queryRaw<{ day: string; revenue: string; cogs: string }>(`
    SELECT TO_CHAR(inv.issued_at, 'YYYY-MM-DD') AS day,
           SUM(inv.subtotal * inv.exchange_rate)::text AS revenue,
           COALESCE(SUM((SELECT SUM(ii.qty * ii.unit_cost) FROM public.invoice_items ii WHERE ii.invoice_id = inv.id)), 0)::text AS cogs
    FROM public.invoices inv
    WHERE inv.invoice_type = 'sales'
    GROUP BY TO_CHAR(inv.issued_at, 'YYYY-MM-DD')
    ORDER BY day ASC LIMIT 14
  `);

  return {
    kpis: {
      totalRevenue: acct.incomeStatement.totalRevenue,
      totalExpenses: acct.incomeStatement.totalExpenses,
      netProfit: acct.incomeStatement.netIncome,
      cashBalance: acct.cashFlow.netCashBalance,
      inventoryValuation: roundMoney(invValRows[0]?.val ?? 0, 2),
      totalItems: Number(invValRows[0]?.items_count ?? 0),
      lowStockCount: Number(invValRows[0]?.low_count ?? 0),
      pendingQcCount: Number(pendingQc[0]?.c ?? 0),
      pendingSyncConflicts: Number(pendingConflicts[0]?.c ?? 0),
      trialBalanceOk: acct.trialBalance.isBalanced,
      balanceSheetOk: acct.balanceSheet.isBalanced,
    },
    moSummary,
    formulaByDept,
    salesByDept: salesByDept.map((s) => ({
      department: s.department,
      revenue: Number(roundMoney(s.revenue, 2)),
      cost: Number(roundMoney(s.cost, 2)),
      profit: Number(roundMoney(sub(s.revenue, s.cost), 2)),
    })),
    trend: trendRows.map((r) => ({
      day: r.day,
      revenue: Number(roundMoney(r.revenue, 2)),
      cogs: Number(roundMoney(r.cogs, 2)),
      profit: Number(roundMoney(sub(r.revenue, r.cogs), 2)),
    })),
    recentInvoices,
    activeOrders,
    lowStockItems,
    expiryAlerts,
    license,
  };
}

export async function getFullReportsSuite(
  ctx: AuthContext,
  filters?: { department?: string; fromDate?: string; toDate?: string },
  manager: MultiTenantDbManager = getDbManager()
) {
  requirePerm(ctx, 'reports', 'view');
  const conn = await openVerifiedTenant(ctx, manager);
  const acct = await getAccountingOverview(ctx, { mode: 'full' }, manager);

  // 1. Formula cost report
  const formulaCosts = await conn.queryRaw<{
    code: string; name_ar: string; department: string; current_version: number; cost_per_kg: string; cost_per_liter: string | null; base_batch_size_kg: string;
  }>(`
    SELECT f.code, f.name_ar, f.department, f.current_version, fv.cost_per_kg::text, fv.cost_per_liter::text, f.base_batch_size_kg::text
    FROM public.formulations f
    JOIN public.formulation_versions fv ON fv.formulation_id = f.id AND fv.version_no = f.current_version
    ORDER BY f.department, f.code
  `);

  // 2. Product unit cost & profit margin report
  const productProfit = await conn.queryRaw<{
    code: string; name_ar: string; department: string; avg_cost: string; sale_price: string; qty_sold: string; total_revenue: string;
  }>(`
    SELECT i.code, i.name_ar, i.department, i.avg_cost::text, i.sale_price::text,
      COALESCE((SELECT SUM(ii.qty) FROM public.invoice_items ii JOIN public.invoices inv ON inv.id = ii.invoice_id WHERE ii.item_id = i.id AND inv.invoice_type = 'sales'), 0)::text AS qty_sold,
      COALESCE((SELECT SUM(ii.line_total * inv.exchange_rate) FROM public.invoice_items ii JOIN public.invoices inv ON inv.id = ii.invoice_id WHERE ii.item_id = i.id AND inv.invoice_type = 'sales'), 0)::text AS total_revenue
    FROM public.items i WHERE i.item_type = 'finished_good'
    ORDER BY i.department, i.code
  `);

  // 3. Manufacturing Order Planned vs Actual Variance
  const moRows = await conn.queryRaw<{
    order_no: string; department: string; formula_name_ar: string; status: string;
    planned_units: number; completed_units: number; waste_qty_kg: string;
    planned_raw_cost: string; planned_pkg_cost: string; planned_overhead: string;
    actual_raw_cost: string; actual_pkg_cost: string; actual_overhead: string;
  }>(`
    SELECT mo.order_no, mo.department, f.name_ar AS formula_name_ar, mo.status,
           mo.planned_units, mo.completed_units, mo.waste_qty_kg::text,
           mo.planned_raw_cost::text, mo.planned_pkg_cost::text, mo.planned_overhead::text,
           mo.actual_raw_cost::text, mo.actual_pkg_cost::text, mo.actual_overhead::text
    FROM public.manufacturing_orders mo
    JOIN public.formulations f ON f.id = mo.formulation_id
    ORDER BY mo.created_at DESC
  `);
  const moVariance = moRows.map((m) => {
    const pTot = add(m.planned_raw_cost, m.planned_pkg_cost, m.planned_overhead);
    const aTot = add(m.actual_raw_cost, m.actual_pkg_cost, m.actual_overhead);
    return {
      ...m,
      ...comparePlannedVsActual(pTot, aTot, Math.max(1, m.planned_units), Math.max(1, m.completed_units || m.planned_units)),
    };
  });

  // 4. Customer Profitability
  const customerProfit = await conn.queryRaw<{
    code: string; name: string; country_code: string; invoice_count: string; revenue: string; cogs: string;
  }>(`
    SELECT p.code, p.name, p.country_code,
           COUNT(DISTINCT inv.id)::text AS invoice_count,
           COALESCE(SUM(ii.line_total * inv.exchange_rate), 0)::text AS revenue,
           COALESCE(SUM(ii.qty * ii.unit_cost), 0)::text AS cogs
    FROM public.partners p
    LEFT JOIN public.invoices inv ON inv.partner_id = p.id AND inv.invoice_type = 'sales'
    LEFT JOIN public.invoice_items ii ON ii.invoice_id = inv.id
    WHERE p.partner_type IN ('customer','both')
    GROUP BY p.id, p.code, p.name, p.country_code
    ORDER BY revenue DESC
  `);

  // 5. Raw materials consumed
  const rawConsumed = await conn.queryRaw<{
    code: string; name_ar: string; uom_code: string; total_qty: string; total_cost: string;
  }>(`
    SELECT i.code, i.name_ar, i.uom_code,
           COALESCE(SUM(ABS(m.qty)), 0)::text AS total_qty,
           COALESCE(SUM(m.total_cost), 0)::text AS total_cost
    FROM public.stock_movements m
    JOIN public.items i ON i.id = m.item_id
    WHERE m.movement_type IN ('mo_issue','scrap')
    GROUP BY i.code, i.name_ar, i.uom_code
    ORDER BY total_cost DESC
  `);

  // 6. Tax Summary
  const taxRows = await conn.queryRaw<{ output_vat: string; input_vat: string }>(`
    SELECT
      COALESCE((SELECT SUM(tax_amount * exchange_rate) FROM public.invoices WHERE invoice_type = 'sales'), 0)::text AS output_vat,
      COALESCE((SELECT SUM(tax_amount * exchange_rate) FROM public.invoices WHERE invoice_type IN ('purchase','expense')), 0)::text AS input_vat
  `);
  const outVat = toDec(taxRows[0]?.output_vat ?? 0);
  const inVat = toDec(taxRows[0]?.input_vat ?? 0);

  // Filter by department if set
  const dep = filters?.department && filters.department !== 'all' ? filters.department : null;

  return {
    formulaCosts: dep ? formulaCosts.filter((f) => f.department === dep) : formulaCosts,
    productProfit: (dep ? productProfit.filter((p) => p.department === dep) : productProfit).map((p) => {
      const unitProfit = sub(p.sale_price, p.avg_cost);
      const margin = toDec(p.sale_price).gt(0) ? mul(unitProfit.div(p.sale_price), 100) : toDec(0);
      return {
        ...p,
        unit_profit: roundMoney(unitProfit, 2),
        margin_pct: roundMoney(margin, 1),
        total_profit: roundMoney(mul(p.qty_sold, unitProfit), 2),
      };
    }),
    moVariance: dep ? moVariance.filter((m) => m.department === dep) : moVariance,
    customerProfit: customerProfit.map((c) => ({
      ...c,
      profit: roundMoney(sub(c.revenue, c.cogs), 2),
    })),
    rawConsumed,
    taxSummary: {
      outputVat: roundMoney(outVat, 2),
      inputVat: roundMoney(inVat, 2),
      netVatPayable: roundMoney(sub(outVat, inVat), 2),
    },
    financials: {
      incomeStatement: acct.incomeStatement,
      balanceSheet: acct.balanceSheet,
      cashFlow: acct.cashFlow,
    },
  };
}

function escapeXml(v: unknown): string {
  return String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Generates genuine UTF-8 Excel SpreadsheetML (.xls) supporting crisp Arabic RTL rendering
 * without external vulnerable xlsx libraries.
 */
export function buildExcelSpreadsheetXml(
  sheetName: string,
  headers: string[],
  rows: (string | number | null | undefined)[][]
): string {
  const headerCells = headers
    .map((h) => `<Cell ss:StyleID="hdr"><Data ss:Type="String">${escapeXml(h)}</Data></Cell>`)
    .join('');
  const bodyRows = rows
    .map((r) => {
      const cells = r
        .map((cell) => {
          const isNum = typeof cell === 'number' && Number.isFinite(cell);
          return `<Cell><Data ss:Type="${isNum ? 'Number' : 'String'}">${escapeXml(cell ?? '')}</Data></Cell>`;
        })
        .join('');
      return `<Row>${cells}</Row>`;
    })
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
  xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
  <Styles>
    <Style ss:ID="hdr">
      <Font ss:Bold="1" ss:Color="#FFFFFF"/>
      <Interior ss:Color="#10141F" ss:Pattern="Solid"/>
    </Style>
  </Styles>
  <Worksheet ss:Name="${escapeXml(sheetName.slice(0, 31))}" ss:RightToLeft="1">
    <Table>
      <Row>${headerCells}</Row>
      ${bodyRows}
    </Table>
  </Worksheet>
</Workbook>`;
}

export function buildUtf8Csv(headers: string[], rows: (string | number | null | undefined)[][]): string {
  const esc = (v: unknown) => {
    const s = String(v ?? '');
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return '\uFEFF' + [headers.map(esc).join(','), ...rows.map((r) => r.map(esc).join(','))].join('\r\n');
}
