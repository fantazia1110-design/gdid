import { NextResponse } from 'next/server';
import { buildExcelSpreadsheetXml, buildUtf8Csv, getFullReportsSuite, listInventory } from '@bravo/services';
import { extractDepartmentScope, requireAuth, withApi } from '@/lib/api-helpers';

export const GET = withApi(async (req) => {
  const ctx = await requireAuth(req);
  const format = req.nextUrl.searchParams.get('format') === 'csv' ? 'csv' : 'xls';
  const dataset = req.nextUrl.searchParams.get('dataset') || 'products';
  const department = extractDepartmentScope(req);
  const suffix = department ? `_${department}` : '';

  let title = `BRAVO_Report${suffix}`;
  let headers: string[] = [];
  let rows: (string | number | null)[][] = [];

  if (dataset === 'inventory') {
    const inv = await listInventory(ctx, { department });
    title = `Inventory_Valuation${suffix}`;
    headers = ['الكود', 'الاسم', 'النوع', 'القسم', 'الوحدة', 'الرصيد الفعلي', 'المحجوز', 'المتاح', 'متوسط التكلفة', 'القيمة الإجمالية'];
    rows = inv.items.map((i) => [
      i.code, i.name_ar, i.item_type, i.department, i.uom_code,
      Number(i.qty_on_hand), Number(i.qty_reserved), Number(i.qty_available),
      Number(i.avg_cost), Number(i.valuation),
    ]);
  } else {
    const rep = await getFullReportsSuite(ctx, { department });
    if (dataset === 'formulas') {
      title = `Formula_Costs${suffix}`;
      headers = ['الكود', 'التركيبة', 'القسم', 'الإصدار', 'حجم التشغيلة (كجم)', 'تكلفة الكيلو', 'تكلفة اللتر'];
      rows = rep.formulaCosts.map((f) => [
        f.code, f.name_ar, f.department, f.current_version, Number(f.base_batch_size_kg), Number(f.cost_per_kg), f.cost_per_liter ? Number(f.cost_per_liter) : '',
      ]);
    } else if (dataset === 'variance') {
      title = `MO_Planned_vs_Actual${suffix}`;
      headers = ['رقم الأمر', 'التركيبة', 'القسم', 'الحالة', 'المخطط', 'الفعلي', 'الانحراف', 'نسبة الانحراف %', 'تكلفة الوحدة المخططة', 'تكلفة الوحدة الفعلية'];
      rows = rep.moVariance.map((m) => [
        m.order_no, m.formula_name_ar, m.department, m.status, Number(m.plannedTotal), Number(m.actualTotal),
        Number(m.varianceAmount), Number(m.variancePct), Number(m.plannedUnitCost), Number(m.actualUnitCost),
      ]);
    } else if (dataset === 'customers') {
      title = `Customer_Profitability${suffix}`;
      headers = ['الكود', 'العميل', 'الدولة', 'عدد الفواتير', 'الإيرادات', 'التكلفة', 'صافي الربح'];
      rows = rep.customerProfit.map((c) => [
        c.code, c.name, c.country_code, Number(c.invoice_count), Number(c.revenue), Number(c.cogs), Number(c.profit),
      ]);
    } else {
      title = `Product_Profitability${suffix}`;
      headers = ['الكود', 'المنتج', 'القسم', 'متوسط التكلفة', 'سعر البيع', 'ربح القطعة', 'الهامش %', 'الكمية المباعة', 'إجمالي الإيراد', 'إجمالي الربح'];
      rows = rep.productProfit.map((p) => [
        p.code, p.name_ar, p.department, Number(p.avg_cost), Number(p.sale_price),
        Number(p.unit_profit), Number(p.margin_pct), Number(p.qty_sold), Number(p.total_revenue), Number(p.total_profit),
      ]);
    }
  }

  if (format === 'csv') {
    const csv = buildUtf8Csv(headers, rows);
    return new NextResponse(csv, {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="BRAVO_${title}_${ctx.tenantSlug}.csv"`,
      },
    });
  }

  const xml = buildExcelSpreadsheetXml(title, headers, rows);
  return new NextResponse(xml, {
    status: 200,
    headers: {
      'Content-Type': 'application/vnd.ms-excel; charset=utf-8',
      'Content-Disposition': `attachment; filename="BRAVO_${title}_${ctx.tenantSlug}.xls"`,
    },
  });
});
