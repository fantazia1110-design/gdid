import { add, comparePlannedVsActual, hasPermission, mul, roundMoney, sub, toDec } from '@bravo/core';
import { getDbManager, type MultiTenantDbManager } from '@bravo/db';
import { getDashboardCache } from './cache';
import { openVerifiedTenant, requirePerm, type AuthContext } from './context';
import { getAccountingOverview } from './accounting.service';
import { getTenantActiveLicenseStatus } from './auth.service';

export async function getExecutiveDashboard(
  ctx: AuthContext,
  manager: MultiTenantDbManager = getDbManager(),
  options?: { department?: string; bypassCache?: boolean }
) {
  requirePerm(ctx, 'dashboard', 'view');
  const dep = options?.department && options.department !== 'all' ? options.department : null;
  const canViewAccounting = ctx.isSuperAdmin || hasPermission(ctx.roleCode, 'accounting', 'view', ctx.customPermissions);
  const cacheKey = `${manager.getBaseDataDir()}:${ctx.tenantSlug}:${dep ?? 'all'}:${canViewAccounting ? 'full' : 'lite'}`;

  return getDashboardCache().getOrSet(
    cacheKey,
    async () => {
      const conn = await openVerifiedTenant(ctx, manager);
      const depParams = dep ? [dep] : [];

      const [
        acct,
        license,
        invValRows,
        moSummary,
        formulaByDept,
        pendingQc,
        pendingConflicts,
        salesByDept,
        salesByProduct,
        recentInvoices,
        activeOrders,
        lowStockItems,
        expiryAlerts,
        trendRows,
        worldAgg,
      ] = await Promise.all([
        canViewAccounting
          ? getAccountingOverview(ctx, { mode: 'full', department: dep ?? undefined, summaryOnly: true }, manager)
          : Promise.resolve({
              incomeStatement: { totalRevenue: '0.00', totalExpenses: '0.00', netIncome: '0.00' },
              cashFlow: { netCashBalance: '0.00' },
              trialBalance: { isBalanced: true },
              balanceSheet: { isBalanced: true },
            }),
        getTenantActiveLicenseStatus(ctx.tenantSlug, manager),
        conn.queryRaw<{ val: string; items_count: string; low_count: string }>(
          `WITH batch_agg AS (
             SELECT item_id,
                    COALESCE(SUM(qty_on_hand), 0) AS on_hand,
                    COALESCE(SUM(qty_reserved), 0) AS reserved
             FROM public.stock_batches
             WHERE status = 'available'
             GROUP BY item_id
           )
           SELECT COALESCE(SUM(COALESCE(ba.on_hand, 0) * i.avg_cost), 0)::text AS val,
                  COUNT(*)::text AS items_count,
                  COUNT(*) FILTER (WHERE (COALESCE(ba.on_hand, 0) - COALESCE(ba.reserved, 0)) < i.min_stock)::text AS low_count
           FROM public.items i
           LEFT JOIN batch_agg ba ON ba.item_id = i.id
           WHERE i.is_active = TRUE ${dep ? 'AND i.department = $1' : ''}`,
          depParams
        ),
        conn.queryRaw<{ status: string; c: string }>(
          `SELECT status, COUNT(*)::text AS c FROM public.manufacturing_orders ${dep ? 'WHERE department = $1' : ''} GROUP BY status`,
          depParams
        ),
        conn.queryRaw<{ department: string; c: string }>(
          `SELECT department, COUNT(*)::text AS c FROM public.formulations ${dep ? 'WHERE department = $1' : ''} GROUP BY department`,
          depParams
        ),
        conn.queryRaw<{ c: string }>(
          `SELECT COUNT(*)::text AS c FROM public.qc_inspections q
           LEFT JOIN public.items i ON i.id = q.item_id
           LEFT JOIN public.manufacturing_orders mo ON mo.id = q.mo_id
           LEFT JOIN public.formulations f ON f.id = q.formulation_id
           WHERE q.status = 'pending' ${dep ? 'AND COALESCE(q.department, i.department, mo.department, f.department) = $1' : ''}`,
          depParams
        ),
        conn.queryRaw<{ c: string }>(
          `SELECT COUNT(*)::text AS c FROM public.sync_conflicts WHERE resolution_status = 'pending'`
        ),
        conn.queryRaw<{ department: string; revenue: string; cost: string }>(
          `SELECT COALESCE(i.department, 'general') AS department,
                  COALESCE(SUM(ii.line_total * inv.exchange_rate), 0)::text AS revenue,
                  COALESCE(SUM(ii.qty * ii.unit_cost), 0)::text AS cost
           FROM public.invoice_items ii
           JOIN public.invoices inv ON inv.id = ii.invoice_id
           LEFT JOIN public.items i ON i.id = ii.item_id
           WHERE inv.invoice_type = 'sales' ${dep ? 'AND i.department = $1' : ''}
           GROUP BY COALESCE(i.department, 'general')`,
          depParams
        ),
        conn.queryRaw<{ code: string; name_ar: string; qty: string; revenue: string; cost: string }>(
          `SELECT COALESCE(i.code, 'ITEM') AS code,
                  COALESCE(i.name_ar, ii.description) AS name_ar,
                  COALESCE(SUM(ii.qty), 0)::text AS qty,
                  COALESCE(SUM(ii.line_total * inv.exchange_rate), 0)::text AS revenue,
                  COALESCE(SUM(ii.qty * ii.unit_cost), 0)::text AS cost
           FROM public.invoice_items ii
           JOIN public.invoices inv ON inv.id = ii.invoice_id
           LEFT JOIN public.items i ON i.id = ii.item_id
           WHERE inv.invoice_type = 'sales' ${dep ? 'AND i.department = $1' : ''}
           GROUP BY COALESCE(i.code, 'ITEM'), COALESCE(i.name_ar, ii.description)
           ORDER BY SUM(ii.line_total * inv.exchange_rate) DESC
           LIMIT 6`,
          depParams
        ),
        conn.queryRaw(
          dep
            ? `SELECT inv.id, inv.invoice_no, inv.invoice_type, inv.partner_name,
                      inv.total, inv.currency_code, inv.status, inv.issued_at
               FROM public.invoices inv
               WHERE EXISTS (
                 SELECT 1 FROM public.invoice_items ii
                 JOIN public.items i ON i.id = ii.item_id
                 WHERE ii.invoice_id = inv.id AND i.department = $1
               )
               ORDER BY inv.issued_at DESC LIMIT 6`
            : `SELECT id, invoice_no, invoice_type, partner_name, total, currency_code, status, issued_at
               FROM public.invoices ORDER BY issued_at DESC LIMIT 6`,
          depParams
        ),
        conn.queryRaw(
          `SELECT mo.id, mo.order_no, mo.department, mo.planned_weight_kg, mo.planned_units, mo.completed_units, mo.status, f.name_ar AS formula_name_ar
           FROM public.manufacturing_orders mo
           JOIN public.formulations f ON f.id = mo.formulation_id
           ${dep ? 'WHERE mo.department = $1' : ''}
           ORDER BY mo.created_at DESC LIMIT 6`,
          depParams
        ),
        conn.queryRaw(
          `WITH batch_agg AS (
             SELECT item_id, COALESCE(SUM(qty_on_hand - qty_reserved), 0) AS avail
             FROM public.stock_batches
             WHERE status = 'available'
             GROUP BY item_id
           )
           SELECT i.id, i.code, i.name_ar, i.uom_code, i.min_stock::text, i.department,
                  COALESCE(ba.avail, 0)::text AS available
           FROM public.items i
           LEFT JOIN batch_agg ba ON ba.item_id = i.id
           WHERE i.is_active = TRUE ${dep ? 'AND i.department = $1' : ''}
             AND COALESCE(ba.avail, 0) < i.min_stock
           LIMIT 8`,
          depParams
        ),
        conn.queryRaw(
          `SELECT b.id, b.lot_number, b.expiry_date, b.qty_on_hand::text, i.code, i.name_ar, i.uom_code, i.department
           FROM public.stock_batches b JOIN public.items i ON i.id = b.item_id
           WHERE b.status = 'available' AND b.qty_on_hand > 0 AND b.expiry_date IS NOT NULL
             ${dep ? 'AND i.department = $1' : ''}
             AND b.expiry_date <= NOW() + INTERVAL '45 days'
           ORDER BY b.expiry_date ASC LIMIT 8`,
          depParams
        ),
        conn.queryRaw<{ day: string; revenue: string; cogs: string }>(
          dep
            ? `SELECT TO_CHAR(inv.issued_at, 'YYYY-MM-DD') AS day,
                      COALESCE(SUM(ii.line_total * inv.exchange_rate), 0)::text AS revenue,
                      COALESCE(SUM(ii.qty * ii.unit_cost), 0)::text AS cogs
               FROM public.invoice_items ii
               JOIN public.invoices inv ON inv.id = ii.invoice_id
               JOIN public.items i ON i.id = ii.item_id
               WHERE inv.invoice_type = 'sales' AND i.department = $1
               GROUP BY TO_CHAR(inv.issued_at, 'YYYY-MM-DD')
               ORDER BY day ASC LIMIT 14`
            : `WITH line_cogs AS (
                 SELECT invoice_id, SUM(qty * unit_cost) AS cogs
                 FROM public.invoice_items
                 GROUP BY invoice_id
               )
               SELECT TO_CHAR(inv.issued_at, 'YYYY-MM-DD') AS day,
                      SUM(inv.subtotal * inv.exchange_rate)::text AS revenue,
                      COALESCE(SUM(lc.cogs), 0)::text AS cogs
               FROM public.invoices inv
               LEFT JOIN line_cogs lc ON lc.invoice_id = inv.id
               WHERE inv.invoice_type = 'sales'
               GROUP BY TO_CHAR(inv.issued_at, 'YYYY-MM-DD')
               ORDER BY day ASC LIMIT 14`,
          depParams
        ),
        dep
          ? Promise.resolve(null)
          : Promise.all([
              conn.queryRaw<{ department: string; c: string; low_c: string }>(
                `WITH batch_agg AS (
                   SELECT item_id, COALESCE(SUM(qty_on_hand - qty_reserved), 0) AS avail
                   FROM public.stock_batches WHERE status = 'available'
                   GROUP BY item_id
                 )
                 SELECT i.department,
                        COUNT(*)::text AS c,
                        COUNT(*) FILTER (WHERE COALESCE(ba.avail, 0) < i.min_stock)::text AS low_c
                 FROM public.items i
                 LEFT JOIN batch_agg ba ON ba.item_id = i.id
                 WHERE i.is_active = TRUE
                 GROUP BY i.department`
              ),
              conn.queryRaw<{ department: string; c: string; active_c: string }>(
                `SELECT department, COUNT(*)::text AS c,
                        COUNT(*) FILTER (WHERE status NOT IN ('completed','cancelled'))::text AS active_c
                 FROM public.manufacturing_orders GROUP BY department`
              ),
              conn.queryRaw<{ department: string; c: string }>(
                `SELECT COALESCE(q.department, i.department, mo.department, f.department) AS department, COUNT(*)::text AS c
                 FROM public.qc_inspections q
                 LEFT JOIN public.items i ON i.id = q.item_id
                 LEFT JOIN public.manufacturing_orders mo ON mo.id = q.mo_id
                 LEFT JOIN public.formulations f ON f.id = q.formulation_id
                 WHERE q.status = 'pending'
                 GROUP BY COALESCE(q.department, i.department, mo.department, f.department)`
              ),
              conn.queryRaw<{ department: string; c: string }>(
                `SELECT i.department, COUNT(DISTINCT inv.id)::text AS c
                 FROM public.invoices inv
                 JOIN public.invoice_items ii ON ii.invoice_id = inv.id
                 JOIN public.items i ON i.id = ii.item_id
                 WHERE inv.invoice_type = 'sales'
                 GROUP BY i.department`
              ),
            ]),
      ]);

      // Per-world live summaries for the 3-World post-login gateway screen
      let worldStats:
        | Record<
            string,
            {
              revenue: number;
              cost: number;
              profit: number;
              margin: number;
              formulaCount: number;
              itemCount: number;
              moCount: number;
              activeMoCount: number;
              lowStockCount: number;
              pendingQcCount: number;
              invoiceCount: number;
            }
          >
        | undefined;

      if (!dep && worldAgg) {
        const [itemsByDept, moByDept, qcByDept, invByDept] = worldAgg;
        worldStats = {};
        for (const w of ['detergents', 'cosmetics', 'perfumes']) {
          const sRow = salesByDept.find((x) => x.department === w);
          const rev = Number(roundMoney(sRow?.revenue ?? 0, 2));
          const cost = Number(roundMoney(sRow?.cost ?? 0, 2));
          const prof = Number(roundMoney(sub(rev, cost), 2));
          const fRow = formulaByDept.find((x) => x.department === w);
          const iRow = itemsByDept.find((x) => x.department === w);
          const mRow = moByDept.find((x) => x.department === w);
          const qRow = qcByDept.find((x) => x.department === w);
          const invRow = invByDept.find((x) => x.department === w);
          worldStats[w] = {
            revenue: rev,
            cost,
            profit: prof,
            margin: rev > 0 ? Math.round((prof / rev) * 100) : 0,
            formulaCount: Number(fRow?.c ?? 0),
            itemCount: Number(iRow?.c ?? 0),
            lowStockCount: Number(iRow?.low_c ?? 0),
            moCount: Number(mRow?.c ?? 0),
            activeMoCount: Number(mRow?.active_c ?? 0),
            pendingQcCount: Number(qRow?.c ?? 0),
            invoiceCount: Number(invRow?.c ?? 0),
          };
        }
      }

      // When inside a single world, prefer sales/cost figures if user lacks accounting:view
      const deptSaleRow = dep ? salesByDept.find((s) => s.department === dep) : null;
      const scopedRevenue =
        dep && !canViewAccounting
          ? roundMoney(deptSaleRow?.revenue ?? 0, 2)
          : dep && toDec(acct.incomeStatement.totalRevenue).eq(0) && deptSaleRow
            ? roundMoney(deptSaleRow.revenue, 2)
            : acct.incomeStatement.totalRevenue;
      const scopedExpenses =
        dep && !canViewAccounting
          ? roundMoney(deptSaleRow?.cost ?? 0, 2)
          : dep && toDec(acct.incomeStatement.totalExpenses).eq(0) && deptSaleRow
            ? roundMoney(deptSaleRow.cost, 2)
            : acct.incomeStatement.totalExpenses;
      const scopedProfit =
        dep && (!canViewAccounting || (toDec(acct.incomeStatement.totalRevenue).eq(0) && deptSaleRow))
          ? roundMoney(sub(scopedRevenue, scopedExpenses), 2)
          : acct.incomeStatement.netIncome;

      return {
        department: dep,
        kpis: {
          totalRevenue: scopedRevenue,
          totalExpenses: scopedExpenses,
          netProfit: scopedProfit,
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
        salesByProduct: salesByProduct.map((p) => ({
          code: p.code,
          name_ar: p.name_ar,
          qty: Number(roundMoney(p.qty, 2)),
          revenue: Number(roundMoney(p.revenue, 2)),
          cost: Number(roundMoney(p.cost, 2)),
          profit: Number(roundMoney(sub(p.revenue, p.cost), 2)),
        })),
        worldStats,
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
    },
    { tag: `tenant:${ctx.tenantSlug}`, bypassCache: options?.bypassCache }
  );
}

export async function getFullReportsSuite(
  ctx: AuthContext,
  filters?: { department?: string; fromDate?: string; toDate?: string },
  manager: MultiTenantDbManager = getDbManager()
) {
  requirePerm(ctx, 'reports', 'view');
  const conn = await openVerifiedTenant(ctx, manager);
  const dep = filters?.department && filters.department !== 'all' ? filters.department : null;
  const acct = await getAccountingOverview(ctx, { mode: 'full', department: dep ?? undefined }, manager);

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
  }>(
    dep
      ? `SELECT p.code, p.name, p.country_code,
                COUNT(DISTINCT inv.id)::text AS invoice_count,
                COALESCE(SUM(ii.line_total * inv.exchange_rate), 0)::text AS revenue,
                COALESCE(SUM(ii.qty * ii.unit_cost), 0)::text AS cogs
         FROM public.partners p
         JOIN public.invoices inv ON inv.partner_id = p.id AND inv.invoice_type = 'sales'
         JOIN public.invoice_items ii ON ii.invoice_id = inv.id
         JOIN public.items i ON i.id = ii.item_id AND i.department = $1
         WHERE p.partner_type IN ('customer','both')
         GROUP BY p.id, p.code, p.name, p.country_code
         ORDER BY revenue DESC`
      : `SELECT p.code, p.name, p.country_code,
                COUNT(DISTINCT inv.id)::text AS invoice_count,
                COALESCE(SUM(ii.line_total * inv.exchange_rate), 0)::text AS revenue,
                COALESCE(SUM(ii.qty * ii.unit_cost), 0)::text AS cogs
         FROM public.partners p
         LEFT JOIN public.invoices inv ON inv.partner_id = p.id AND inv.invoice_type = 'sales'
         LEFT JOIN public.invoice_items ii ON ii.invoice_id = inv.id
         WHERE p.partner_type IN ('customer','both')
         GROUP BY p.id, p.code, p.name, p.country_code
         ORDER BY revenue DESC`,
    dep ? [dep] : []
  );

  // 5. Raw materials consumed
  const rawConsumed = await conn.queryRaw<{
    code: string; name_ar: string; uom_code: string; total_qty: string; total_cost: string;
  }>(`
    SELECT i.code, i.name_ar, i.uom_code,
           COALESCE(SUM(ABS(m.qty)), 0)::text AS total_qty,
           COALESCE(SUM(m.total_cost), 0)::text AS total_cost
    FROM public.stock_movements m
    JOIN public.items i ON i.id = m.item_id
    WHERE m.movement_type IN ('mo_issue','scrap') ${dep ? 'AND i.department = $1' : ''}
    GROUP BY i.code, i.name_ar, i.uom_code
    ORDER BY total_cost DESC
  `, dep ? [dep] : []);

  // 6. Tax Summary
  const taxRows = await conn.queryRaw<{ output_vat: string; input_vat: string }>(
    dep
      ? `SELECT
          COALESCE((SELECT SUM(inv.tax_amount * inv.exchange_rate) FROM public.invoices inv WHERE inv.invoice_type = 'sales' AND EXISTS (SELECT 1 FROM public.invoice_items ii JOIN public.items i ON i.id = ii.item_id WHERE ii.invoice_id = inv.id AND i.department = $1)), 0)::text AS output_vat,
          COALESCE((SELECT SUM(inv.tax_amount * inv.exchange_rate) FROM public.invoices inv WHERE inv.invoice_type IN ('purchase','expense') AND EXISTS (SELECT 1 FROM public.invoice_items ii JOIN public.items i ON i.id = ii.item_id WHERE ii.invoice_id = inv.id AND i.department = $1)), 0)::text AS input_vat`
      : `SELECT
          COALESCE((SELECT SUM(tax_amount * exchange_rate) FROM public.invoices WHERE invoice_type = 'sales'), 0)::text AS output_vat,
          COALESCE((SELECT SUM(tax_amount * exchange_rate) FROM public.invoices WHERE invoice_type IN ('purchase','expense')), 0)::text AS input_vat`,
    dep ? [dep] : []
  );
  const outVat = toDec(taxRows[0]?.output_vat ?? 0);
  const inVat = toDec(taxRows[0]?.input_vat ?? 0);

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
