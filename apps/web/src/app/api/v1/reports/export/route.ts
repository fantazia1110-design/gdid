import { NextResponse } from 'next/server';
import { buildSafeUtf8Csv, buildXlsxWorkbook, type ExcelSheetDef } from '@bravo/core';
import {
  buildExcelSpreadsheetXml,
  getAccountingOverview,
  getFullReportsSuite,
  listInventory,
  listManufacturingOrders,
  listPurchasing,
  listQcInspections,
  listSalesAndInvoices,
} from '@bravo/services';
import { extractDepartmentScope, requireAuth, withApi } from '@/lib/api-helpers';

const DEPT_AR: Record<string, string> = {
  detergents: 'المنظفات',
  cosmetics: 'مستحضرات التجميل',
  perfumes: 'العطور',
};

const n = (v: unknown): number => {
  const num = Number(v);
  return Number.isFinite(num) ? num : 0;
};

export const GET = withApi(async (req) => {
  const ctx = await requireAuth(req);
  const rawFmt = (req.nextUrl.searchParams.get('format') || 'xlsx').toLowerCase();
  const format: 'xlsx' | 'xls' | 'csv' =
    rawFmt === 'csv' ? 'csv' : rawFmt === 'xls' ? 'xls' : 'xlsx';
  const dataset = (req.nextUrl.searchParams.get('dataset') || 'products').toLowerCase();
  const department = extractDepartmentScope(req);
  const suffix = department ? `_${department}` : '';
  const deptSub = department ? ` · القسم: ${DEPT_AR[department] || department}` : '';
  const today = new Date().toISOString().slice(0, 10);
  const baseSub = `${ctx.tenantSlug}${deptSub} · تاريخ التصدير: ${today}`;

  let title = `BRAVO_Report${suffix}`;
  let sheets: ExcelSheetDef[] = [];

  if (dataset === 'inventory') {
    const inv = await listInventory(ctx, { department, limit: 500 });
    title = `Inventory_Valuation${suffix}`;
    sheets = [
      {
        name: 'تقييم المخزون',
        title: 'تقرير تقييم المخزون والأصناف',
        subtitle: baseSub,
        accentHex: '#0284c7',
        kpis: [
          { label: 'إجمالي التقييم', value: n(inv.summary?.totalValuation), format: 'currency', tone: 'bold' },
          { label: 'الأصناف النشطة', value: inv.items.length, format: 'integer' },
          { label: 'تنبيهات النواقص', value: n(inv.summary?.lowStockCount), format: 'integer', tone: n(inv.summary?.lowStockCount) > 0 ? 'warning' : 'positive' },
          { label: 'تشغيلات معزولة QC', value: n(inv.summary?.quarantinedBatches), format: 'integer', tone: n(inv.summary?.quarantinedBatches) > 0 ? 'negative' : 'positive' },
        ],
        columns: [
          { header: 'الكود', format: 'center', total: 'الإجمالي' },
          { header: 'الاسم', format: 'text', minWidth: 28 },
          { header: 'النوع', format: 'center' },
          { header: 'القسم', format: 'center' },
          { header: 'الوحدة', format: 'center' },
          { header: 'الرصيد الفعلي', format: 'qty', total: 'sum' },
          { header: 'المحجوز', format: 'qty', total: 'sum' },
          { header: 'المتاح', format: 'qty', total: 'sum' },
          { header: 'متوسط التكلفة', format: 'currency' },
          { header: 'القيمة الإجمالية', format: 'currency', total: 'sum' },
        ],
        rows: inv.items.map((i) => [
          i.code,
          i.name_ar,
          i.item_type,
          DEPT_AR[i.department] || i.department,
          i.uom_code,
          n(i.qty_on_hand),
          n(i.qty_reserved),
          n(i.qty_available),
          n(i.avg_cost),
          n(i.valuation),
        ]),
      },
      ...(inv.batches?.length
        ? [
            {
              name: 'التشغيلات واللوتات',
              title: 'سجل التشغيلات وتواريخ الصلاحية',
              subtitle: baseSub,
              accentHex: '#0d9488',
              columns: [
                { header: 'رقم التشغيلة', format: 'center' as const },
                { header: 'الصنف', format: 'text' as const, minWidth: 26 },
                { header: 'المستودع', format: 'center' as const },
                { header: 'الكمية المتبقية', format: 'qty' as const, total: 'sum' as const },
                { header: 'تاريخ الانتهاء', format: 'date' as const },
                { header: 'الحالة', format: 'center' as const },
              ],
              rows: (inv.batches as Array<Record<string, unknown>>).map((b) => [
                String(b.lot_number || ''),
                String(b.item_name_ar || ''),
                String(b.warehouse_name_ar || ''),
                n(b.qty_remaining ?? b.qty_on_hand),
                b.expiry_date ? String(b.expiry_date).slice(0, 10) : '',
                String(b.status || ''),
              ]),
            },
          ]
        : []),
    ];
  } else if (dataset === 'sales') {
    const s = await listSalesAndInvoices(ctx, { department, page: 1, limit: 500 });
    title = `Sales_Invoices${suffix}`;
    const invs = (s.invoices || []) as Array<Record<string, unknown>>;
    sheets = [
      {
        name: 'الفواتير والمستندات',
        title: 'سجل فواتير المبيعات وعروض الأسعار والمرتجعات',
        subtitle: baseSub,
        accentHex: '#059669',
        columns: [
          { header: 'رقم المستند', format: 'center', total: 'الإجمالي' },
          { header: 'النوع', format: 'center' },
          { header: 'العميل / المورد', format: 'text', minWidth: 24 },
          { header: 'العملة', format: 'center' },
          { header: 'المجموع الفرعي', format: 'currency', total: 'sum' },
          { header: 'الخصم', format: 'currency', total: 'sum' },
          { header: 'الضريبة', format: 'currency', total: 'sum' },
          { header: 'الإجمالي', format: 'currency', total: 'sum' },
          { header: 'المدفوع', format: 'currency', total: 'sum' },
          { header: 'المتبقي', format: 'currency', total: 'sum' },
          { header: 'طريقة الدفع', format: 'center' },
          { header: 'الحالة', format: 'center' },
          { header: 'التاريخ', format: 'date' },
        ],
        rows: invs.map((i) => [
          String(i.invoice_no || ''),
          String(i.invoice_type || ''),
          String(i.partner_name || ''),
          String(i.currency_code || 'EGP'),
          n(i.subtotal),
          n(i.discount),
          n(i.tax_amount),
          n(i.total),
          n(i.paid_amount),
          Math.max(0, n(i.total) - n(i.paid_amount)),
          String(i.payment_method || ''),
          String(i.status || ''),
          String(i.issued_at || '').slice(0, 10),
        ]),
      },
    ];
  } else if (dataset === 'purchasing') {
    const p = await listPurchasing(ctx, undefined, department, { page: 1, limit: 500 });
    title = `Purchasing${suffix}`;
    const orders = (p.orders || []) as Array<Record<string, unknown>>;
    const reqs = (p.requests || []) as Array<Record<string, unknown>>;
    sheets = [
      {
        name: 'أوامر الشراء PO',
        title: 'سجل أوامر الشراء',
        subtitle: baseSub,
        accentHex: '#0d9488',
        columns: [
          { header: 'رقم PO', format: 'center', total: 'الإجمالي' },
          { header: 'المورد', format: 'text', minWidth: 24 },
          { header: 'المستودع', format: 'text', minWidth: 18 },
          { header: 'العملة', format: 'center' },
          { header: 'الإجمالي', format: 'currency', total: 'sum' },
          { header: 'الحالة', format: 'center' },
          { header: 'التاريخ', format: 'date' },
        ],
        rows: orders.map((o) => [
          String(o.po_no || ''),
          String(o.supplier_name || ''),
          String(o.warehouse_name_ar || ''),
          String(o.currency_code || 'EGP'),
          n(o.total),
          String(o.status || ''),
          String(o.created_at || '').slice(0, 10),
        ]),
      },
      {
        name: 'طلبات الشراء PR',
        title: 'سجل طلبات الشراء',
        subtitle: baseSub,
        accentHex: '#0284c7',
        columns: [
          { header: 'رقم الطلب', format: 'center' },
          { header: 'أمر التصنيع', format: 'center' },
          { header: 'الحالة', format: 'center' },
          { header: 'ملاحظات', format: 'text', minWidth: 32 },
        ],
        rows: reqs.map((r) => [
          String(r.request_no || ''),
          String(r.source_mo_no || '—'),
          String(r.status || ''),
          String(r.notes || ''),
        ]),
      },
    ];
  } else if (dataset === 'manufacturing') {
    const orders = (await listManufacturingOrders(ctx, undefined, department)) as Array<Record<string, unknown>>;
    title = `Manufacturing_Orders${suffix}`;
    sheets = [
      {
        name: 'أوامر التصنيع',
        title: 'سجل أوامر التصنيع والتكاليف',
        subtitle: baseSub,
        accentHex: '#2563eb',
        columns: [
          { header: 'رقم الأمر', format: 'center', total: 'الإجمالي' },
          { header: 'التركيبة', format: 'text', minWidth: 24 },
          { header: 'القسم', format: 'center' },
          { header: 'رقم التشغيلة', format: 'center' },
          { header: 'الوزن المخطط (كجم)', format: 'qty', total: 'sum' },
          { header: 'الوحدات المخططة', format: 'integer', total: 'sum' },
          { header: 'الوحدات المنجزة', format: 'integer', total: 'sum' },
          { header: 'التالف', format: 'integer', total: 'sum' },
          { header: 'الحالة', format: 'center' },
        ],
        rows: orders.map((o) => [
          String(o.order_no || ''),
          String(o.formula_name_ar || ''),
          DEPT_AR[String(o.department || '')] || String(o.department || ''),
          String(o.output_lot_number || ''),
          n(o.planned_weight_kg),
          n(o.planned_units),
          n(o.completed_units),
          n(o.scrap_units),
          String(o.status || ''),
        ]),
      },
    ];
  } else if (dataset === 'qc') {
    const ins = (await listQcInspections(ctx, undefined, department)) as Array<Record<string, unknown>>;
    title = `QC_Inspections${suffix}`;
    sheets = [
      {
        name: 'فحوصات الجودة QC',
        title: 'سجل شهادات وفحوصات مراقبة الجودة',
        subtitle: baseSub,
        accentHex: '#0d9488',
        columns: [
          { header: 'رقم الفحص', format: 'center' },
          { header: 'المرحلة', format: 'center' },
          { header: 'الصنف / الأمر', format: 'text', minWidth: 24 },
          { header: 'رقم التشغيلة', format: 'center' },
          { header: 'الفاحص', format: 'text' },
          { header: 'القرار', format: 'center' },
          { header: 'ملاحظات', format: 'text', minWidth: 30 },
        ],
        rows: ins.map((q) => [
          String(q.inspection_no || ''),
          String(q.inspection_type || ''),
          String(q.item_name_ar || q.mo_no || ''),
          String(q.lot_number || ''),
          String(q.inspector_name || ''),
          String(q.status || ''),
          String(q.notes || ''),
        ]),
      },
    ];
  } else if (dataset === 'accounting') {
    const acct = await getAccountingOverview(ctx, { mode: 'full', department, page: 1, limit: 500 });
    title = `Accounting_Pack${suffix}`;
    sheets = [
      {
        name: 'ميزان المراجعة',
        title: 'ميزان المراجعة العام',
        subtitle: `${baseSub} · ${acct.trialBalance.isBalanced ? 'متوازن ✓' : 'غير متوازن'}`,
        accentHex: '#4f46e5',
        columns: [
          { header: 'الكود', format: 'center', total: 'الإجمالي' },
          { header: 'الحساب', format: 'text', minWidth: 28 },
          { header: 'مدين', format: 'currency', total: 'sum' },
          { header: 'دائن', format: 'currency', total: 'sum' },
          { header: 'الرصيد الختامي', format: 'currency' },
        ],
        rows: acct.trialBalance.lines.map((l) => [l.code, l.name_ar, n(l.total_debit), n(l.total_credit), n(l.ending_balance)]),
      },
      {
        name: 'الأرباح والخسائر',
        title: 'قائمة الدخل (P&L)',
        subtitle: baseSub,
        accentHex: '#059669',
        columns: [
          { header: 'الكود', format: 'center' },
          { header: 'الحساب', format: 'text', minWidth: 28 },
          { header: 'التصنيف', format: 'center' },
          { header: 'الرصيد', format: 'currency', total: 'sum' },
        ],
        rows: [
          ...acct.incomeStatement.revenues.map((r) => [r.code, r.name_ar, 'إيراد', { value: n(r.ending_balance), tone: 'positive' as const }]),
          ...acct.incomeStatement.expenses.map((e) => [e.code, e.name_ar, 'مصروف', { value: n(e.ending_balance), tone: 'negative' as const }]),
        ],
      },
      {
        name: 'الميزانية العمومية',
        title: 'الميزانية العمومية',
        subtitle: baseSub,
        accentHex: '#0284c7',
        columns: [
          { header: 'الكود', format: 'center' },
          { header: 'الحساب', format: 'text', minWidth: 28 },
          { header: 'الفئة', format: 'center' },
          { header: 'الرصيد', format: 'currency' },
        ],
        rows: [
          ...acct.balanceSheet.assets.map((a) => [a.code, a.name_ar, 'أصول', n(a.ending_balance)]),
          ...acct.balanceSheet.liabilities.map((l) => [l.code, l.name_ar, 'التزامات', n(l.ending_balance)]),
          ...acct.balanceSheet.equity.map((eq) => [eq.code, eq.name_ar, 'حقوق ملكية', n(eq.ending_balance)]),
          ['—', 'صافي ربح/خسارة الفترة', 'حقوق ملكية', n(acct.balanceSheet.currentNetIncome)],
        ],
      },
      {
        name: 'قيود اليومية',
        title: 'دفتر اليومية العامة',
        subtitle: baseSub,
        accentHex: '#4f46e5',
        columns: [
          { header: 'رقم القيد', format: 'center', total: 'الإجمالي' },
          { header: 'التاريخ', format: 'date' },
          { header: 'البيان', format: 'text', minWidth: 34 },
          { header: 'النوع', format: 'center' },
          { header: 'الحالة', format: 'center' },
          { header: 'مدين', format: 'currency', total: 'sum' },
          { header: 'دائن', format: 'currency', total: 'sum' },
        ],
        rows: (acct.journals as Array<Record<string, unknown>>).map((j) => [
          String(j.entry_no || ''),
          String(j.entry_date || '').slice(0, 10),
          String(j.description || ''),
          String(j.doc_type || ''),
          String(j.status || ''),
          n(j.total_debit),
          n(j.total_credit),
        ]),
      },
    ];
  } else {
    const rep = await getFullReportsSuite(ctx, { department });

    const productSheet: ExcelSheetDef = {
      name: 'ربحية المنتجات',
      title: 'تقرير ربحية المنتجات والأقسام',
      subtitle: baseSub,
      accentHex: '#059669',
      columns: [
        { header: 'الكود', format: 'center', total: 'الإجمالي' },
        { header: 'المنتج', format: 'text', minWidth: 26 },
        { header: 'القسم', format: 'center' },
        { header: 'متوسط التكلفة', format: 'currency' },
        { header: 'سعر البيع', format: 'currency' },
        { header: 'ربح القطعة', format: 'currency' },
        { header: 'الهامش %', format: 'percent' },
        { header: 'الكمية المباعة', format: 'qty', total: 'sum' },
        { header: 'إجمالي الإيراد', format: 'currency', total: 'sum' },
        { header: 'إجمالي الربح', format: 'currency', total: 'sum' },
      ],
      rows: rep.productProfit.map((p) => [
        p.code,
        p.name_ar,
        DEPT_AR[p.department] || p.department,
        n(p.avg_cost),
        n(p.sale_price),
        n(p.unit_profit),
        n(p.margin_pct),
        n(p.qty_sold),
        n(p.total_revenue),
        { value: n(p.total_profit), tone: n(p.total_profit) >= 0 ? 'positive' : 'negative' },
      ]),
    };

    const formulaSheet: ExcelSheetDef = {
      name: 'تكلفة التركيبات',
      title: 'دليل التركيبات والأسعار',
      subtitle: baseSub,
      accentHex: '#0284c7',
      columns: [
        { header: 'الكود', format: 'center' },
        { header: 'التركيبة', format: 'text', minWidth: 28 },
        { header: 'القسم', format: 'center' },
        { header: 'الإصدار', format: 'integer' },
        { header: 'حجم التشغيلة (كجم)', format: 'qty' },
        { header: 'تكلفة الكيلو', format: 'currency' },
        { header: 'تكلفة اللتر', format: 'currency' },
      ],
      rows: rep.formulaCosts.map((f) => [
        f.code,
        f.name_ar,
        DEPT_AR[f.department] || f.department,
        n(f.current_version),
        n(f.base_batch_size_kg),
        n(f.cost_per_kg),
        f.cost_per_liter ? n(f.cost_per_liter) : null,
      ]),
    };

    const varianceSheet: ExcelSheetDef = {
      name: 'انحراف التصنيع',
      title: 'تقرير انحراف تكاليف التصنيع (المخطط مقابل الفعلي)',
      subtitle: baseSub,
      accentHex: '#2563eb',
      columns: [
        { header: 'رقم الأمر', format: 'center', total: 'الإجمالي' },
        { header: 'التركيبة', format: 'text', minWidth: 24 },
        { header: 'القسم', format: 'center' },
        { header: 'الحالة', format: 'center' },
        { header: 'المخطط', format: 'currency', total: 'sum' },
        { header: 'الفعلي', format: 'currency', total: 'sum' },
        { header: 'الانحراف', format: 'currency', total: 'sum' },
        { header: 'نسبة الانحراف %', format: 'percent' },
        { header: 'تكلفة الوحدة المخططة', format: 'currency' },
        { header: 'تكلفة الوحدة الفعلية', format: 'currency' },
      ],
      rows: rep.moVariance.map((m) => [
        m.order_no,
        m.formula_name_ar,
        DEPT_AR[m.department] || m.department,
        m.status,
        n(m.plannedTotal),
        n(m.actualTotal),
        { value: n(m.varianceAmount), tone: n(m.varianceAmount) > 0 ? 'negative' : 'positive' },
        n(m.variancePct),
        n(m.plannedUnitCost),
        n(m.actualUnitCost),
      ]),
    };

    const customerSheet: ExcelSheetDef = {
      name: 'ربحية العملاء',
      title: 'تقرير العملاء والربحية',
      subtitle: baseSub,
      accentHex: '#7c3aed',
      columns: [
        { header: 'الكود', format: 'center', total: 'الإجمالي' },
        { header: 'العميل', format: 'text', minWidth: 26 },
        { header: 'الدولة', format: 'center' },
        { header: 'عدد الفواتير', format: 'integer', total: 'sum' },
        { header: 'الإيرادات', format: 'currency', total: 'sum' },
        { header: 'التكلفة', format: 'currency', total: 'sum' },
        { header: 'صافي الربح', format: 'currency', total: 'sum' },
      ],
      rows: rep.customerProfit.map((c) => [
        c.code,
        c.name,
        c.country_code,
        n(c.invoice_count),
        n(c.revenue),
        n(c.cogs),
        { value: n(c.profit), tone: n(c.profit) >= 0 ? 'positive' : 'negative' },
      ]),
    };

    const rawSheet: ExcelSheetDef = {
      name: 'استهلاك الخامات',
      title: 'تقرير استهلاك المواد الخام في التصنيع',
      subtitle: baseSub,
      accentHex: '#d97706',
      columns: [
        { header: 'الكود', format: 'center', total: 'الإجمالي' },
        { header: 'المادة الخام', format: 'text', minWidth: 28 },
        { header: 'الوحدة', format: 'center' },
        { header: 'الكمية المستهلكة', format: 'qty', total: 'sum' },
        { header: 'التكلفة الإجمالية', format: 'currency', total: 'sum' },
      ],
      rows: (rep.rawConsumed as Array<Record<string, unknown>>).map((r) => [
        String(r.code || ''),
        String(r.name_ar || ''),
        String(r.uom_code || ''),
        n(r.total_qty),
        n(r.total_cost),
      ]),
    };

    if (dataset === 'all') {
      const inv = await listInventory(ctx, { department, limit: 500 });
      title = `Full_Executive_Pack${suffix}`;
      const taxSheet: ExcelSheetDef = {
        name: 'ملخص الضرائب والنتائج',
        title: `الحزمة التنفيذية الشاملة — ${ctx.tenantSlug}`,
        subtitle: baseSub,
        accentHex: '#0f172a',
        autoFilter: false,
        columns: [
          { header: 'البند', format: 'text', minWidth: 32 },
          { header: 'المبلغ', format: 'currency', minWidth: 18 },
        ],
        rows: [
          ['ضريبة المخرجات (VAT مبيعات)', n(rep.taxSummary?.outputVat)],
          ['ضريبة المدخلات (VAT مشتريات)', n(rep.taxSummary?.inputVat)],
          ['صافي الضريبة المستحقة', { value: n(rep.taxSummary?.netVatPayable), tone: 'bold' }],
          ['إجمالي تقييم المخزون', n(inv.summary?.totalValuation)],
          ['إجمالي الإيرادات (قائمة الدخل)', n(rep.financials?.incomeStatement?.totalRevenue)],
          ['صافي الربح (قائمة الدخل)', { value: n(rep.financials?.incomeStatement?.netIncome), tone: n(rep.financials?.incomeStatement?.netIncome) >= 0 ? 'positive' : 'negative' }],
          ['إجمالي الأصول', n(rep.financials?.balanceSheet?.totalAssets)],
          ['صافي النقدية', n(rep.financials?.cashFlow?.netCashBalance)],
        ],
      };
      const invSheet: ExcelSheetDef = {
        name: 'تقييم المخزون',
        title: 'تقييم المخزون والأصناف',
        subtitle: baseSub,
        accentHex: '#0284c7',
        columns: [
          { header: 'الكود', format: 'center', total: 'الإجمالي' },
          { header: 'الاسم', format: 'text', minWidth: 26 },
          { header: 'القسم', format: 'center' },
          { header: 'الوحدة', format: 'center' },
          { header: 'المتاح', format: 'qty', total: 'sum' },
          { header: 'متوسط التكلفة', format: 'currency' },
          { header: 'القيمة', format: 'currency', total: 'sum' },
        ],
        rows: inv.items.map((i) => [
          i.code,
          i.name_ar,
          DEPT_AR[i.department] || i.department,
          i.uom_code,
          n(i.qty_available),
          n(i.avg_cost),
          n(i.valuation),
        ]),
      };
      sheets = [taxSheet, productSheet, invSheet, formulaSheet, varianceSheet, rawSheet, customerSheet];
    } else if (dataset === 'formulas') {
      title = `Formula_Costs${suffix}`;
      sheets = [formulaSheet];
    } else if (dataset === 'variance') {
      title = `MO_Planned_vs_Actual${suffix}`;
      sheets = [varianceSheet];
    } else if (dataset === 'customers') {
      title = `Customer_Profitability${suffix}`;
      sheets = [customerSheet];
    } else if (dataset === 'raw_consumed') {
      title = `Raw_Material_Consumption${suffix}`;
      sheets = [rawSheet];
    } else {
      title = `Product_Profitability${suffix}`;
      sheets = [productSheet];
    }
  }

  const first = sheets[0];
  const flatHeaders = first.columns.map((c) => (typeof c === 'string' ? c : c.header));
  const flatRows = first.rows.map((r) =>
    r.map((cell) => {
      const v = typeof cell === 'object' && cell !== null && 'value' in cell ? cell.value : cell;
      if (typeof v === 'boolean') return v ? 'TRUE' : 'FALSE';
      return v ?? '';
    })
  );

  if (format === 'csv') {
    const csv = buildSafeUtf8Csv(flatHeaders, flatRows);
    return new NextResponse(csv, {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="BRAVO_${title}_${ctx.tenantSlug}.csv"`,
        'X-Content-Type-Options': 'nosniff',
      },
    });
  }

  if (format === 'xls') {
    const xml = buildExcelSpreadsheetXml(title, flatHeaders, flatRows);
    return new NextResponse(xml, {
      status: 200,
      headers: {
        'Content-Type': 'application/vnd.ms-excel; charset=utf-8',
        'Content-Disposition': `attachment; filename="BRAVO_${title}_${ctx.tenantSlug}.xls"`,
        'X-Content-Type-Options': 'nosniff',
      },
    });
  }

  const xlsxBytes = buildXlsxWorkbook({
    title: first.title || title,
    company: ctx.tenantSlug,
    creator: ctx.email || 'BRAVO ERP 2027',
    sheets,
  });

  return new NextResponse(Buffer.from(xlsxBytes), {
    status: 200,
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="BRAVO_${title}_${ctx.tenantSlug}.xlsx"`,
      'X-Content-Type-Options': 'nosniff',
    },
  });
});
