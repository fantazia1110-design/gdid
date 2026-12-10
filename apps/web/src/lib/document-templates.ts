/**
 * Enterprise Printable Document & Multi-Sheet Excel (.xlsx) Templates for BRAVO ERP 2027.
 * Every builder outputs a `PrintBundle` (`doc`, `xlsxSheets`, `csv`) ready for the isolated
 * Document Print Studio modal, thermal printing, vector PDF saving, and genuine `.xlsx`/`.csv` download.
 */

import type { ExcelSheetDef } from '@bravo/core/client';
import type { DocTone, PaperFormat, PrintBundle, PrintCopyStamp } from './print-engine';
import { amountToWords } from './tafqeet';

export interface PrintContextMeta {
  companyName: string;
  tenantSlug?: string;
  printedBy?: string;
  departmentLabel?: string;
  currencyCode: string;
  locale?: 'ar' | 'en' | 'fr';
  fmtMoneyText: (val: string | number | null | undefined, sourceCurrency?: string) => string;
  fmtNum: (val: string | number | null | undefined, decimals?: number) => string;
  fmtUnit?: (code: string) => string;
}

const DEPT_AR: Record<string, string> = {
  detergents: 'المنظفات الصناعية والمنزلية',
  cosmetics: 'مستحضرات التجميل والعناية',
  perfumes: 'العطور والزيوت العطرية',
};

const PAY_METHOD_AR: Record<string, string> = {
  cash: 'نقدي (Cash)',
  card: 'بطاقة بنكية (Card)',
  transfer: 'تحويل بنكي (Transfer)',
  credit: 'آجل (Credit)',
};

const STATUS_META: Record<string, { ar: string; tone: DocTone; stamp?: PrintCopyStamp }> = {
  paid: { ar: 'مدفوعة بالكامل', tone: 'positive', stamp: 'paid' },
  partial: { ar: 'مدفوعة جزئياً', tone: 'warning' },
  issued: { ar: 'صادرة ومعتمدة', tone: 'info', stamp: 'original' },
  posted: { ar: 'مرحّلة', tone: 'positive', stamp: 'approved' },
  approved: { ar: 'معتمد', tone: 'positive', stamp: 'approved' },
  active: { ar: 'نشط', tone: 'positive' },
  completed: { ar: 'مكتمل', tone: 'positive', stamp: 'approved' },
  received: { ar: 'مستلم بالكامل', tone: 'positive', stamp: 'approved' },
  released: { ar: 'مفرج عنه', tone: 'positive' },
  draft: { ar: 'مسودة', tone: 'warning', stamp: 'draft' },
  pending: { ar: 'قيد الانتظار', tone: 'warning' },
  reserved: { ar: 'محجوز', tone: 'info' },
  in_progress: { ar: 'قيد التشغيل', tone: 'info' },
  qc_pending: { ar: 'بانتظار فحص QC', tone: 'warning' },
  rejected: { ar: 'مرفوض', tone: 'negative', stamp: 'rejected' },
  quarantined: { ar: 'معزول (Quarantine)', tone: 'negative', stamp: 'rejected' },
  cancelled: { ar: 'ملغاة', tone: 'negative', stamp: 'cancelled' },
  reversed: { ar: 'معكوس بقيد عكسي', tone: 'warning' },
  open: { ar: 'مفتوح', tone: 'info' },
  closed: { ar: 'مغلق', tone: 'muted' },
};

export function statusInfo(status?: string | null): { ar: string; tone: DocTone; stamp?: PrintCopyStamp } {
  const key = String(status || '').toLowerCase();
  return STATUS_META[key] ?? { ar: status || '—', tone: 'muted' };
}

export function deptLabel(dept?: string | null): string {
  if (!dept) return '';
  return DEPT_AR[dept] || dept;
}

function numVal(v: string | number | null | undefined): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

function fmtDateShort(raw?: string | null): string {
  if (!raw) return new Date().toISOString().slice(0, 10);
  return String(raw).slice(0, 16).replace('T', ' ');
}

// ---------------------------------------------------------------------------
// 1. Sales / Tax / Quotation / Return / Purchase Invoice
// ---------------------------------------------------------------------------

const INV_BADGES: Record<string, { ar: string; en: string; accent: string }> = {
  sales: { ar: 'فاتورة مبيعات', en: 'SALES INVOICE', accent: '#059669' },
  tax_invoice: { ar: 'فاتورة ضريبية', en: 'TAX INVOICE', accent: '#0284c7' },
  pos: { ar: 'إيصال نقطة بيع', en: 'POS RECEIPT', accent: '#059669' },
  quotation: { ar: 'عرض سعر', en: 'QUOTATION', accent: '#7c3aed' },
  sales_return: { ar: 'إشعار دائن / مرتجع بيع', en: 'CREDIT NOTE / RETURN', accent: '#d97706' },
  purchase: { ar: 'فاتورة مشتريات', en: 'PURCHASE INVOICE', accent: '#0d9488' },
  purchase_return: { ar: 'مرتجع مشتريات', en: 'PURCHASE RETURN', accent: '#e11d48' },
};

export interface InvoicePrintInput {
  invoice_no: string;
  invoice_type: string;
  partner_name: string;
  partner_phone?: string;
  partner_email?: string;
  partner_tax_id?: string;
  currency_code?: string;
  subtotal: string | number;
  discount: string | number;
  tax_pct: string | number;
  tax_amount: string | number;
  total: string | number;
  paid_amount: string | number;
  payment_method: string;
  status: string;
  issued_at: string;
  notes?: string | null;
  items: Array<{
    description: string;
    qty: string | number;
    uom_code: string;
    unit_price: string | number;
    line_total: string | number;
  }>;
}

export function buildInvoiceBundle(inv: InvoicePrintInput, ctx: PrintContextMeta): PrintBundle {
  const badge = INV_BADGES[inv.invoice_type] ?? { ar: 'مستند فاتورة', en: 'INVOICE', accent: '#059669' };
  const curr = inv.currency_code || ctx.currencyCode || 'EGP';
  const st = statusInfo(inv.status);
  const sub = numVal(inv.subtotal);
  const disc = numVal(inv.discount);
  const taxPct = numVal(inv.tax_pct);
  const taxAmt = numVal(inv.tax_amount);
  const total = numVal(inv.total);
  const paid = numVal(inv.paid_amount);
  const remaining = Math.max(0, total - paid);
  const unitFn = (u: string) => (ctx.fmtUnit ? ctx.fmtUnit(u) : u);
  const loc = ctx.locale ?? 'ar';
  const invType = inv.invoice_type || 'sales_invoice';
  const isQuote = invType === 'quotation';
  const isPurchase = invType.startsWith('purchase');
  const issuedIso = inv.issued_at ? new Date(inv.issued_at).toISOString() : new Date().toISOString();

  const lines = inv.items || [];
  const docRows = lines.map((l, idx) => [
    { text: String(idx + 1), mono: true, align: 'center' as const, tone: 'muted' as const },
    { text: l.description, bold: true },
    { text: `${ctx.fmtNum(l.qty, 2)} ${unitFn(l.uom_code)}`, mono: true, align: 'center' as const },
    { text: ctx.fmtMoneyText(l.unit_price, curr), mono: true, align: 'end' as const },
    { text: ctx.fmtMoneyText(l.line_total, curr), mono: true, bold: true, align: 'end' as const },
  ]);

  const xlsxLines: ExcelSheetDef = {
    name: `بنود ${inv.invoice_no}`.slice(0, 31),
    title: `${badge.ar} — ${inv.invoice_no}`,
    subtitle: `${ctx.companyName} · الطرف: ${inv.partner_name} · التاريخ: ${fmtDateShort(inv.issued_at)} · الحالة: ${st.ar}`,
    accentHex: badge.accent,
    currencyCode: curr,
    kpis: [
      { label: 'المجموع الفرعي', value: sub, format: 'currency' },
      { label: 'الخصم', value: disc, format: 'currency', tone: disc > 0 ? 'negative' : 'muted' },
      { label: `الضريبة (${taxPct}%)`, value: taxAmt, format: 'currency' },
      { label: 'الإجمالي النهائي', value: total, format: 'currency', tone: 'bold' },
      { label: 'المتبقي', value: remaining, format: 'currency', tone: remaining > 0 ? 'warning' : 'positive' },
    ],
    columns: [
      { header: '#', format: 'integer', minWidth: 6, total: 'الإجمالي' },
      { header: 'البيان / الصنف', format: 'text', minWidth: 28 },
      { header: 'الكمية', format: 'qty', minWidth: 12, total: 'sum' },
      { header: 'الوحدة', format: 'center', minWidth: 10 },
      { header: 'سعر الوحدة', format: 'currency', minWidth: 14 },
      { header: 'الإجمالي', format: 'currency', minWidth: 16, total: 'sum' },
    ],
    rows: lines.map((l, idx) => [
      idx + 1,
      l.description,
      numVal(l.qty),
      unitFn(l.uom_code),
      numVal(l.unit_price),
      { value: numVal(l.line_total), formula: `C${idx + 8}*E${idx + 8}`, format: 'currency' },
    ]),
    footerNote: amountToWords(total, curr, loc),
    orientation: 'portrait',
  };

  const xlsxSummary: ExcelSheetDef = {
    name: 'ملخص الفاتورة',
    title: `ملخص ${badge.ar} — ${inv.invoice_no}`,
    subtitle: ctx.companyName,
    accentHex: badge.accent,
    autoFilter: false,
    columns: [
      { header: 'البند', format: 'text', minWidth: 26 },
      { header: 'القيمة', format: 'text', minWidth: 28 },
    ],
    rows: [
      ['رقم المستند', inv.invoice_no],
      ['نوع المستند', badge.ar],
      ['تاريخ الإصدار', fmtDateShort(inv.issued_at)],
      ['الحالة', st.ar],
      [isPurchase ? 'المورد' : 'العميل', inv.partner_name],
      ['طريقة الدفع', PAY_METHOD_AR[inv.payment_method] || inv.payment_method],
      ['العملة', curr],
      ['المجموع الفرعي', { value: sub, format: 'currency' }],
      ['الخصم', { value: disc, format: 'currency' }],
      [`نسبة الضريبة %`, { value: taxPct, format: 'percent' }],
      ['قيمة الضريبة', { value: taxAmt, format: 'currency' }],
      ['الإجمالي النهائي', { value: total, format: 'currency', tone: 'bold' }],
      ['المدفوع', { value: paid, format: 'currency', tone: 'positive' }],
      ['المتبقي', { value: remaining, format: 'currency', tone: remaining > 0 ? 'warning' : 'positive' }],
      ['المبلغ بالحروف', amountToWords(total, curr, loc)],
      ...(inv.notes ? [['ملاحظات', inv.notes]] : []),
    ],
  };

  const isPos = inv.invoice_type === 'pos';
  const notes: string[] = [];
  if (inv.notes && inv.notes.trim()) notes.push(inv.notes.trim());
  if (isQuote) {
    notes.push('هذا عرض سعر مبدئي لا يترتب عليه خصم مخزون أو قيد محاسبي، صالح لمدة 14 يوماً من تاريخ الإصدار.');
  } else if (!isPurchase) {
    notes.push('يرجى مطابقة الأصناف والكميات عند الاستلام. تسدد المبالغ المستحقة وفق شروط التعاقد.');
  }

  return {
    doc: {
      fileName: `BRAVO_${inv.invoice_no}`,
      docBadge: badge.ar,
      docBadgeEn: badge.en,
      title: `${badge.ar} رقم ${inv.invoice_no}`,
      subtitle: `${isPurchase ? 'مستند مشتريات معتمد' : isQuote ? 'عرض أسعار تجاري' : 'فاتورة إلكترونية موثّقة (متوافقة مع QR الضريبي)'}`,
      docNo: inv.invoice_no,
      docDate: fmtDateShort(inv.issued_at),
      statusLabel: st.ar,
      statusTone: st.tone,
      companyName: ctx.companyName,
      tenantSlug: ctx.tenantSlug,
      departmentLabel: ctx.departmentLabel,
      currencyCode: curr,
      accentHex: badge.accent,
      locale: loc,
      defaultPaper: isPos ? 'thermal-80' : 'a4-portrait',
      allowedPapers: ['a4-portrait', 'a5-portrait', 'thermal-80', 'thermal-58'],
      defaultStamp: st.stamp ?? '',
      supportsPriceToggle: true,
      printedBy: ctx.printedBy,
      parties: [
        {
          heading: isPurchase ? 'بيانات المورد (Supplier)' : 'بيانات العميل (Bill To)',
          name: inv.partner_name || 'عميل نقدي',
          lines: [
            ...(inv.partner_tax_id ? [{ label: 'الرقم الضريبي', value: inv.partner_tax_id, mono: true }] : []),
            ...(inv.partner_phone ? [{ label: 'الهاتف', value: inv.partner_phone, mono: true }] : []),
            ...(inv.partner_email ? [{ label: 'البريد', value: inv.partner_email }] : []),
          ],
        },
        {
          heading: 'بيانات السداد والمستند',
          name: PAY_METHOD_AR[inv.payment_method] || inv.payment_method,
          lines: [
            { label: 'عدد البنود', value: String(lines.length), mono: true },
            { label: 'عملة الفاتورة', value: curr, mono: true },
            { label: 'نسبة الضريبة', value: `${ctx.fmtNum(taxPct, 1)}%`, mono: true },
          ],
        },
      ],
      sections: [
        {
          kind: 'table',
          title: 'تفاصيل الأصناف والخدمات',
          badge: `${lines.length} بند`,
          columns: [
            { label: '#', width: '36px', align: 'center', mono: true, hideOnThermal: true },
            { label: 'البيان / الصنف', align: 'start' },
            { label: 'الكمية والوحدة', width: '105px', align: 'center', mono: true },
            { label: 'سعر الوحدة', width: '110px', align: 'end', mono: true, isPrice: true },
            { label: 'الإجمالي', width: '120px', align: 'end', mono: true, emphasis: true, isPrice: true },
          ],
          rows: docRows,
          footerRows: [
            [
              { text: 'المجموع الفرعي للبنود', colSpan: 4, align: 'start', bold: true },
              { text: ctx.fmtMoneyText(sub, curr), align: 'end', mono: true, bold: true },
            ],
          ],
          emptyText: 'لا توجد بنود مسجلة في هذا المستند',
        },
      ],
      thermalLines: lines.map((l) => ({
        name: l.description,
        qty: `${ctx.fmtNum(l.qty, 2)}`,
        unitPrice: ctx.fmtMoneyText(l.unit_price, curr),
        total: ctx.fmtMoneyText(l.line_total, curr),
      })),
      totals: [
        { label: 'المجموع الفرعي', value: ctx.fmtMoneyText(sub, curr) },
        ...(disc > 0 ? [{ label: 'الخصم التجاري', value: `-${ctx.fmtMoneyText(disc, curr)}`, tone: 'negative' as const }] : []),
        { label: `ضريبة القيمة المضافة (${ctx.fmtNum(taxPct, 1)}%)`, value: ctx.fmtMoneyText(taxAmt, curr) },
        { label: 'الإجمالي النهائي', value: ctx.fmtMoneyText(total, curr), emphasis: true },
        ...(!isQuote
          ? [
              { label: 'المبلغ المدفوع', value: ctx.fmtMoneyText(paid, curr), tone: 'positive' as const },
              {
                label: 'الرصيد المتبقي',
                value: ctx.fmtMoneyText(remaining, curr),
                tone: remaining > 0.01 ? ('warning' as const) : ('positive' as const),
              },
            ]
          : []),
      ],
      tafqeet: amountToWords(total, curr, loc),
      notes,
      qr: {
        payload: `BRAVO|${inv.invoice_type}|${inv.invoice_no}|${issuedIso}|${total.toFixed(2)}|${taxAmt.toFixed(2)}|${curr}`,
        caption: isQuote ? 'تحقق عرض السعر' : 'ZATCA QR الضريبي',
        zatca: !isQuote
          ? {
              sellerName: ctx.companyName,
              timestampIso: issuedIso,
              totalWithVat: total.toFixed(2),
              vatTotal: taxAmt.toFixed(2),
            }
          : undefined,
      },
      signatures: isQuote
        ? [
            { role: 'إعداد المبيعات', name: ctx.printedBy },
            { role: 'اعتماد الإدارة' },
            { role: 'موافقة العميل' },
          ]
        : [
            { role: 'المحاسب / المُصدر', name: ctx.printedBy },
            { role: 'أمين المستودع' },
            { role: isPurchase ? 'مندوب المورد' : 'توقيع المستلم' },
          ],
    },
    xlsxSheets: [xlsxLines, xlsxSummary],
    csv: {
      headers: ['#', 'رقم الفاتورة', 'البيان', 'الكمية', 'الوحدة', 'سعر الوحدة', 'الإجمالي', 'العملة'],
      rows: lines.map((l, i) => [
        i + 1,
        inv.invoice_no,
        l.description,
        numVal(l.qty),
        unitFn(l.uom_code),
        numVal(l.unit_price),
        numVal(l.line_total),
        curr,
      ]),
    },
  };
}

// ---------------------------------------------------------------------------
// 2. POS Thermal Receipt (80mm / 58mm / A4)
// ---------------------------------------------------------------------------

export interface PosReceiptInput {
  invoiceNo: string;
  method: string;
  issuedAt?: string;
  cashierName?: string;
  shiftNo?: string;
  subtotal?: number;
  discountPct?: number;
  discountAmt?: number;
  taxPct?: number;
  taxAmt?: number;
  total: string | number;
  lines: Array<{
    name: string;
    code?: string;
    qty: number;
    unitPrice: number;
    uomCode?: string;
  }>;
}

export function buildPosReceiptBundle(
  rec: PosReceiptInput,
  ctx: PrintContextMeta,
  defaultPaper: PaperFormat = 'thermal-80'
): PrintBundle {
  const curr = ctx.currencyCode || 'EGP';
  const total = numVal(rec.total);
  const sub = rec.subtotal ?? rec.lines.reduce((a, l) => a + l.qty * l.unitPrice, 0);
  const discAmt = rec.discountAmt ?? 0;
  const taxAmt = rec.taxAmt ?? Math.max(0, total - (sub - discAmt));
  const taxPct = rec.taxPct ?? 0;
  const issued = rec.issuedAt || new Date().toISOString();
  const methodAr = PAY_METHOD_AR[rec.method] || rec.method;

  return {
    doc: {
      fileName: `BRAVO_POS_${rec.invoiceNo}`,
      docBadge: 'فاتورة ضريبية مبسطة / إيصال POS',
      docBadgeEn: 'SIMPLIFIED TAX RECEIPT',
      title: `إيصال بيع سريع — ${rec.invoiceNo}`,
      docNo: rec.invoiceNo,
      docDate: fmtDateShort(issued),
      statusLabel: 'مدفوع',
      statusTone: 'positive',
      companyName: ctx.companyName,
      tenantSlug: ctx.tenantSlug,
      departmentLabel: ctx.departmentLabel,
      currencyCode: curr,
      accentHex: '#059669',
      locale: ctx.locale ?? 'ar',
      defaultPaper,
      allowedPapers: ['thermal-80', 'thermal-58', 'a5-portrait', 'a4-portrait'],
      defaultStamp: 'paid',
      printedBy: rec.cashierName || ctx.printedBy,
      meta: [
        { label: 'الدفع', value: methodAr },
        ...(rec.cashierName ? [{ label: 'الكاشير', value: rec.cashierName }] : []),
        ...(rec.shiftNo ? [{ label: 'الوردية', value: rec.shiftNo, mono: true }] : []),
        { label: 'عدد القطع', value: String(rec.lines.reduce((a, l) => a + l.qty, 0)), mono: true },
      ],
      sections: [
        {
          kind: 'table',
          title: 'بنود الإيصال',
          columns: [
            { label: '#', width: '34px', align: 'center', mono: true, hideOnThermal: true },
            { label: 'الصنف', align: 'start' },
            { label: 'الكمية', width: '70px', align: 'center', mono: true },
            { label: 'السعر', width: '95px', align: 'end', mono: true },
            { label: 'الإجمالي', width: '105px', align: 'end', mono: true, emphasis: true },
          ],
          rows: rec.lines.map((l, i) => [
            { text: String(i + 1), mono: true, align: 'center' },
            { text: l.name, sub: l.code, bold: true },
            { text: `${ctx.fmtNum(l.qty, 0)}`, mono: true, align: 'center' },
            { text: ctx.fmtMoneyText(l.unitPrice, curr), mono: true, align: 'end' },
            { text: ctx.fmtMoneyText(l.qty * l.unitPrice, curr), mono: true, bold: true, align: 'end' },
          ]),
        },
      ],
      thermalLines: rec.lines.map((l) => ({
        name: l.name,
        qty: `${l.qty}×`,
        unitPrice: ctx.fmtMoneyText(l.unitPrice, curr),
        total: ctx.fmtMoneyText(l.qty * l.unitPrice, curr),
      })),
      totals: [
        { label: 'المجموع الفرعي', value: ctx.fmtMoneyText(sub, curr) },
        ...(discAmt > 0
          ? [{ label: `الخصم${rec.discountPct ? ` (${ctx.fmtNum(rec.discountPct, 0)}%)` : ''}`, value: `-${ctx.fmtMoneyText(discAmt, curr)}`, tone: 'negative' as const }]
          : []),
        ...(taxAmt > 0
          ? [{ label: `الضريبة${taxPct ? ` (${ctx.fmtNum(taxPct, 0)}%)` : ''}`, value: ctx.fmtMoneyText(taxAmt, curr) }]
          : []),
        { label: 'الإجمالي المطلوب', value: ctx.fmtMoneyText(total, curr), emphasis: true },
        { label: `المدفوع (${methodAr})`, value: ctx.fmtMoneyText(total, curr), tone: 'positive' },
      ],
      tafqeet: amountToWords(total, curr, ctx.locale ?? 'ar'),
      qr: {
        payload: `POS|${rec.invoiceNo}|${total.toFixed(2)}|${curr}`,
        caption: 'ZATCA QR مبسط',
        zatca: {
          sellerName: ctx.companyName,
          timestampIso: issued,
          totalWithVat: total.toFixed(2),
          vatTotal: taxAmt.toFixed(2),
        },
      },
      signatures: [{ role: 'توقيع الكاشير', name: rec.cashierName || ctx.printedBy }, { role: 'المستلم' }],
    },
    xlsxSheets: [
      {
        name: `إيصال ${rec.invoiceNo}`.slice(0, 31),
        title: `إيصال نقطة بيع — ${rec.invoiceNo}`,
        subtitle: `${ctx.companyName} · ${fmtDateShort(issued)} · ${methodAr}`,
        accentHex: '#059669',
        currencyCode: curr,
        columns: [
          { header: '#', format: 'integer', total: 'الإجمالي' },
          { header: 'الكود', format: 'center' },
          { header: 'الصنف', format: 'text', minWidth: 24 },
          { header: 'الكمية', format: 'integer', total: 'sum' },
          { header: 'سعر الوحدة', format: 'currency' },
          { header: 'الإجمالي', format: 'currency', total: 'sum' },
        ],
        rows: rec.lines.map((l, i) => [i + 1, l.code || '', l.name, l.qty, l.unitPrice, l.qty * l.unitPrice]),
        footerNote: `الخصم: ${discAmt.toFixed(2)} | الضريبة: ${taxAmt.toFixed(2)} | النهائي: ${total.toFixed(2)} ${curr}`,
      },
    ],
    csv: {
      headers: ['رقم الإيصال', 'الكود', 'الصنف', 'الكمية', 'سعر الوحدة', 'الإجمالي'],
      rows: rec.lines.map((l) => [rec.invoiceNo, l.code || '', l.name, l.qty, l.unitPrice, (l.qty * l.unitPrice).toFixed(2)]),
    },
  };
}

// ---------------------------------------------------------------------------
// 3. Partner Account Statement (with Chronological Running Balance Ledger!)
// ---------------------------------------------------------------------------

export interface PartnerStatementInput {
  partner: {
    code: string;
    partner_type: string;
    name: string;
    country_code?: string;
    phone?: string;
    email?: string;
    tax_id?: string;
    credit_limit: string | number;
    balance: string | number;
  };
  invoices: Array<{ invoice_no: string; invoice_type?: string; total: string | number; paid_amount: string | number; status?: string; issued_at: string }>;
  payments: Array<{ payment_no: string; direction?: string; amount: string | number; method: string; paid_at?: string }>;
}

export function buildPartnerStatementBundle(stmt: PartnerStatementInput, ctx: PrintContextMeta): PrintBundle {
  const curr = ctx.currencyCode || 'EGP';
  const p = stmt.partner;
  const totalInvoiced = (stmt.invoices || []).reduce((a, i) => a + numVal(i.total), 0);
  const totalPaid = (stmt.payments || []).reduce((a, pm) => a + numVal(pm.amount), 0);
  const balance = numVal(p.balance);
  const creditLimit = numVal(p.credit_limit);
  const isSupplier = p.partner_type === 'supplier';
  const kindAr = p.partner_type === 'customer' ? 'عميل' : p.partner_type === 'supplier' ? 'مورد' : 'عميل ومورد';

  // Build chronological running-balance ledger
  type LedgerEntry = { date: string; ref: string; kind: string; debit: number; credit: number; running: number };
  const rawLedger: Array<Omit<LedgerEntry, 'running'>> = [
    ...(stmt.invoices || []).map((inv) => ({
      date: String(inv.issued_at || '').slice(0, 10),
      ref: inv.invoice_no,
      kind: INV_BADGES[inv.invoice_type || '']?.ar || 'فاتورة',
      debit: isSupplier ? 0 : numVal(inv.total),
      credit: isSupplier ? numVal(inv.total) : 0,
    })),
    ...(stmt.payments || []).map((pm) => ({
      date: String(pm.paid_at || '').slice(0, 10) || '—',
      ref: pm.payment_no,
      kind: `سند دفع (${PAY_METHOD_AR[pm.method] || pm.method})`,
      debit: isSupplier ? numVal(pm.amount) : 0,
      credit: isSupplier ? 0 : numVal(pm.amount),
    })),
  ].sort((a, b) => a.date.localeCompare(b.date));

  let running = 0;
  const ledger: LedgerEntry[] = rawLedger.map((r) => {
    running += r.debit - r.credit;
    return { ...r, running };
  });

  return {
    doc: {
      fileName: `BRAVO_Statement_${p.code}`,
      docBadge: 'كشف حساب تفصيلي',
      docBadgeEn: 'ACCOUNT STATEMENT',
      title: `كشف حساب ${kindAr}: ${p.name}`,
      subtitle: `كود الحساب ${p.code} · يشمل حركة الفواتير والسندات والرصيد التراكمي`,
      docNo: p.code,
      docDate: new Date().toISOString().slice(0, 10),
      statusLabel: balance > 0.01 ? 'رصيد قائم' : 'مسدّد',
      statusTone: balance > 0.01 ? 'warning' : 'positive',
      companyName: ctx.companyName,
      tenantSlug: ctx.tenantSlug,
      departmentLabel: ctx.departmentLabel,
      currencyCode: curr,
      accentHex: '#0284c7',
      locale: ctx.locale ?? 'ar',
      defaultPaper: 'a4-portrait',
      allowedPapers: ['a4-portrait', 'a4-landscape', 'a5-portrait'],
      printedBy: ctx.printedBy,
      parties: [
        {
          heading: `بيانات ال${kindAr}`,
          name: p.name,
          lines: [
            { label: 'كود الحساب', value: p.code, mono: true },
            ...(p.tax_id ? [{ label: 'الرقم الضريبي', value: p.tax_id, mono: true }] : []),
            ...(p.phone ? [{ label: 'الهاتف', value: p.phone, mono: true }] : []),
            ...(p.email ? [{ label: 'البريد', value: p.email }] : []),
          ],
        },
        {
          heading: 'ملخص الائتمان',
          name: `${kindAr} · ${p.country_code || 'EG'}`,
          lines: [
            { label: 'الحد الائتماني', value: ctx.fmtMoneyText(creditLimit, curr), mono: true },
            { label: 'عدد الفواتير', value: String(stmt.invoices?.length ?? 0), mono: true },
            { label: 'عدد السندات', value: String(stmt.payments?.length ?? 0), mono: true },
          ],
        },
      ],
      kpis: [
        { label: 'إجمالي الفواتير', value: ctx.fmtMoneyText(totalInvoiced, curr), tone: 'info' },
        { label: 'إجمالي المدفوعات', value: ctx.fmtMoneyText(totalPaid, curr), tone: 'positive' },
        { label: 'الحد الائتماني', value: ctx.fmtMoneyText(creditLimit, curr), tone: 'muted' },
        { label: 'الرصيد الحالي', value: ctx.fmtMoneyText(balance, curr), tone: balance > 0 ? 'warning' : 'positive' },
      ],
      sections: [
        {
          kind: 'table',
          title: 'حركة الحساب بالرصيد التراكمي (دفتر الأستاذ)',
          badge: `${ledger.length} حركة`,
          columns: [
            { label: '#', width: '34px', align: 'center', mono: true },
            { label: 'التاريخ', width: '88px', align: 'center', mono: true },
            { label: 'رقم المستند', width: '115px', align: 'center', mono: true },
            { label: 'البيان', align: 'start' },
            { label: 'مدين', width: '95px', align: 'end', mono: true },
            { label: 'دائن', width: '95px', align: 'end', mono: true },
            { label: 'الرصيد', width: '105px', align: 'end', mono: true, emphasis: true },
          ],
          rows: ledger.map((r, i) => [
            { text: String(i + 1), mono: true, align: 'center', tone: 'muted' },
            { text: r.date, mono: true, align: 'center' },
            { text: r.ref, mono: true, align: 'center', bold: true },
            { text: r.kind },
            { text: r.debit > 0 ? ctx.fmtMoneyText(r.debit, curr) : '—', mono: true, align: 'end' },
            { text: r.credit > 0 ? ctx.fmtMoneyText(r.credit, curr) : '—', mono: true, align: 'end', tone: r.credit > 0 ? 'positive' : 'muted' },
            { text: ctx.fmtMoneyText(r.running, curr), mono: true, align: 'end', bold: true },
          ]),
          footerRows: [
            [
              { text: 'إجمالي الحركات والرصيد الختامي', colSpan: 4, align: 'start', bold: true },
              { text: ctx.fmtMoneyText(ledger.reduce((a, r) => a + r.debit, 0), curr), align: 'end', mono: true },
              { text: ctx.fmtMoneyText(ledger.reduce((a, r) => a + r.credit, 0), curr), align: 'end', mono: true },
              { text: ctx.fmtMoneyText(balance, curr), align: 'end', mono: true, bold: true },
            ],
          ],
          emptyText: 'لا توجد حركات مسجلة لهذا الحساب',
        },
        {
          kind: 'table',
          title: 'سجل الفواتير',
          badge: `${stmt.invoices?.length ?? 0}`,
          compact: true,
          columns: [
            { label: '#', width: '32px', align: 'center', mono: true },
            { label: 'رقم الفاتورة', align: 'start', mono: true },
            { label: 'التاريخ', width: '92px', align: 'center', mono: true },
            { label: 'الإجمالي', width: '105px', align: 'end', mono: true },
            { label: 'المدفوع', width: '105px', align: 'end', mono: true },
            { label: 'المتبقي', width: '105px', align: 'end', mono: true, emphasis: true },
          ],
          rows: (stmt.invoices || []).map((inv, idx) => {
            const rem = Math.max(0, numVal(inv.total) - numVal(inv.paid_amount));
            return [
              { text: String(idx + 1), mono: true, align: 'center', tone: 'muted' },
              { text: inv.invoice_no, mono: true, bold: true },
              { text: String(inv.issued_at).slice(0, 10), mono: true, align: 'center' },
              { text: ctx.fmtMoneyText(inv.total, curr), mono: true, align: 'end' },
              { text: ctx.fmtMoneyText(inv.paid_amount, curr), mono: true, align: 'end', tone: 'positive' },
              { text: ctx.fmtMoneyText(rem, curr), mono: true, align: 'end', bold: true, tone: rem > 0.01 ? 'warning' : 'positive' },
            ];
          }),
        },
      ],
      tafqeet: amountToWords(balance, curr, ctx.locale ?? 'ar'),
      qr: { payload: `BRAVO|STMT|${p.code}|${balance.toFixed(2)}|${curr}`, caption: 'تحقق كشف الحساب' },
      signatures: [
        { role: 'إعداد الحسابات', name: ctx.printedBy },
        { role: 'المدير المالي' },
        { role: `مصادقة ال${kindAr}` },
      ],
    },
    xlsxSheets: [
      {
        name: 'كشف الحساب التراكمي',
        title: `كشف حساب: ${p.name} (${p.code})`,
        subtitle: `${ctx.companyName} · ${kindAr} · الرصيد الحالي: ${balance.toFixed(2)} ${curr}`,
        accentHex: '#0284c7',
        currencyCode: curr,
        kpis: [
          { label: 'إجمالي الفواتير', value: totalInvoiced, format: 'currency' },
          { label: 'إجمالي المدفوعات', value: totalPaid, format: 'currency', tone: 'positive' },
          { label: 'الحد الائتماني', value: creditLimit, format: 'currency' },
          { label: 'الرصيد الحالي', value: balance, format: 'currency', tone: balance > 0 ? 'warning' : 'positive' },
        ],
        columns: [
          { header: 'التاريخ', format: 'date', total: 'الإجمالي' },
          { header: 'رقم المستند', format: 'center' },
          { header: 'البيان', format: 'text', minWidth: 26 },
          { header: 'مدين', format: 'currency', total: 'sum' },
          { header: 'دائن', format: 'currency', total: 'sum' },
          { header: 'الرصيد التراكمي', format: 'currency' },
        ],
        rows: ledger.map((r) => [r.date, r.ref, r.kind, r.debit, r.credit, r.running]),
      },
      {
        name: 'الفواتير',
        title: `فواتير ${p.name}`,
        accentHex: '#0284c7',
        currencyCode: curr,
        columns: [
          { header: 'رقم الفاتورة', format: 'center', total: 'الإجمالي' },
          { header: 'التاريخ', format: 'date' },
          { header: 'الإجمالي', format: 'currency', total: 'sum' },
          { header: 'المدفوع', format: 'currency', total: 'sum' },
          { header: 'المتبقي', format: 'currency', total: 'sum' },
        ],
        rows: (stmt.invoices || []).map((i) => [
          i.invoice_no,
          String(i.issued_at).slice(0, 10),
          numVal(i.total),
          numVal(i.paid_amount),
          Math.max(0, numVal(i.total) - numVal(i.paid_amount)),
        ]),
      },
      {
        name: 'السندات والمدفوعات',
        title: `مدفوعات ${p.name}`,
        accentHex: '#059669',
        currencyCode: curr,
        columns: [
          { header: 'رقم السند', format: 'center', total: 'الإجمالي' },
          { header: 'التاريخ', format: 'date' },
          { header: 'طريقة الدفع', format: 'center' },
          { header: 'المبلغ', format: 'currency', total: 'sum' },
        ],
        rows: (stmt.payments || []).map((pm) => [
          pm.payment_no,
          String(pm.paid_at || '').slice(0, 10),
          PAY_METHOD_AR[pm.method] || pm.method,
          numVal(pm.amount),
        ]),
      },
    ],
    csv: {
      headers: ['التاريخ', 'رقم المستند', 'البيان', 'مدين', 'دائن', 'الرصيد'],
      rows: ledger.map((r) => [r.date, r.ref, r.kind, r.debit, r.credit, r.running]),
    },
  };
}

// ---------------------------------------------------------------------------
// 4. Purchase Order (PO) & Purchase Request (PR)
// ---------------------------------------------------------------------------

export interface PurchaseOrderInput {
  po_no: string;
  supplier_name: string;
  warehouse_name_ar: string;
  status: string;
  subtotal?: string | number;
  tax_pct?: string | number;
  tax_amount?: string | number;
  total: string | number;
  currency_code?: string;
  created_at: string;
  notes?: string | null;
  items?: Array<{
    item_code?: string;
    item_name_ar?: string;
    itemName?: string;
    qty: string | number;
    uom_code?: string;
    unit_price: string | number;
    line_total?: string | number;
  }>;
}

export function buildPurchaseOrderBundle(po: PurchaseOrderInput, ctx: PrintContextMeta): PrintBundle {
  const curr = po.currency_code || ctx.currencyCode || 'EGP';
  const st = statusInfo(po.status);
  const lines = po.items || [];
  const calcSub = lines.reduce((a, l) => a + (numVal(l.line_total) || numVal(l.qty) * numVal(l.unit_price)), 0);
  const total = numVal(po.total);
  const sub = po.subtotal !== undefined ? numVal(po.subtotal) : calcSub || total;
  const taxAmt = po.tax_amount !== undefined ? numVal(po.tax_amount) : Math.max(0, total - sub);
  const unitFn = (u?: string) => (u ? (ctx.fmtUnit ? ctx.fmtUnit(u) : u) : '—');

  return {
    doc: {
      fileName: `BRAVO_PO_${po.po_no}`,
      docBadge: 'أمر شراء رسمي',
      docBadgeEn: 'PURCHASE ORDER',
      title: `أمر شراء رقم ${po.po_no}`,
      subtitle: `موجّه إلى المورد: ${po.supplier_name} · التوريد لمستودع: ${po.warehouse_name_ar}`,
      docNo: po.po_no,
      docDate: fmtDateShort(po.created_at),
      statusLabel: st.ar,
      statusTone: st.tone,
      companyName: ctx.companyName,
      tenantSlug: ctx.tenantSlug,
      departmentLabel: ctx.departmentLabel,
      currencyCode: curr,
      accentHex: '#0d9488',
      locale: ctx.locale ?? 'ar',
      defaultPaper: 'a4-portrait',
      allowedPapers: ['a4-portrait', 'a5-portrait'],
      defaultStamp: st.stamp ?? 'original',
      supportsPriceToggle: true,
      printedBy: ctx.printedBy,
      parties: [
        { heading: 'المورد (Supplier)', name: po.supplier_name },
        { heading: 'جهة الاستلام (Ship To)', name: po.warehouse_name_ar, lines: [{ label: 'الشركة', value: ctx.companyName }] },
      ],
      sections: [
        {
          kind: 'table',
          title: 'بنود أمر الشراء',
          badge: `${lines.length} صنف`,
          columns: [
            { label: '#', width: '36px', align: 'center', mono: true },
            { label: 'الكود', width: '92px', align: 'center', mono: true },
            { label: 'الصنف / الخامة', align: 'start' },
            { label: 'الكمية', width: '95px', align: 'center', mono: true },
            { label: 'سعر الوحدة', width: '105px', align: 'end', mono: true, isPrice: true },
            { label: 'الإجمالي', width: '115px', align: 'end', mono: true, emphasis: true, isPrice: true },
          ],
          rows: lines.map((l, i) => {
            const lt = numVal(l.line_total) || numVal(l.qty) * numVal(l.unit_price);
            return [
              { text: String(i + 1), mono: true, align: 'center', tone: 'muted' },
              { text: l.item_code || '—', mono: true, align: 'center' },
              { text: l.item_name_ar || l.itemName || 'صنف', bold: true },
              { text: `${ctx.fmtNum(l.qty, 2)} ${unitFn(l.uom_code)}`, mono: true, align: 'center' },
              { text: ctx.fmtMoneyText(l.unit_price, curr), mono: true, align: 'end' },
              { text: ctx.fmtMoneyText(lt, curr), mono: true, bold: true, align: 'end' },
            ];
          }),
          emptyText: 'لا توجد بنود تفصيلية محمّلة لهذا الأمر — راجع الإجمالي أدناه.',
        },
      ],
      totals: [
        { label: 'المجموع الفرعي', value: ctx.fmtMoneyText(sub, curr) },
        ...(taxAmt > 0
          ? [{ label: `الضريبة${po.tax_pct ? ` (${ctx.fmtNum(po.tax_pct, 1)}%)` : ''}`, value: ctx.fmtMoneyText(taxAmt, curr) }]
          : []),
        { label: 'إجمالي أمر الشراء', value: ctx.fmtMoneyText(total, curr), emphasis: true },
      ],
      tafqeet: amountToWords(total, curr, ctx.locale ?? 'ar'),
      notes: [
        ...(po.notes ? [po.notes] : []),
        'يجب إرفاق شهادة التحليل (COA) وتاريخ الصلاحية ورقم التشغيلة عند التوريد، ويخضع الاستلام لفحص مراقبة الجودة (QC).',
      ],
      qr: { payload: `BRAVO|PO|${po.po_no}|${total.toFixed(2)}|${curr}`, caption: 'تحقق أمر الشراء' },
      signatures: [
        { role: 'مسؤول المشتريات', name: ctx.printedBy },
        { role: 'المدير المالي' },
        { role: 'المدير العام' },
      ],
    },
    xlsxSheets: [
      {
        name: `PO ${po.po_no}`.slice(0, 31),
        title: `أمر شراء — ${po.po_no}`,
        subtitle: `${ctx.companyName} · المورد: ${po.supplier_name} · المستودع: ${po.warehouse_name_ar}`,
        accentHex: '#0d9488',
        currencyCode: curr,
        columns: [
          { header: '#', format: 'integer', total: 'الإجمالي' },
          { header: 'الكود', format: 'center' },
          { header: 'الصنف', format: 'text', minWidth: 26 },
          { header: 'الكمية', format: 'qty', total: 'sum' },
          { header: 'الوحدة', format: 'center' },
          { header: 'سعر الوحدة', format: 'currency' },
          { header: 'الإجمالي', format: 'currency', total: 'sum' },
        ],
        rows: lines.map((l, i) => [
          i + 1,
          l.item_code || '',
          l.item_name_ar || l.itemName || '',
          numVal(l.qty),
          unitFn(l.uom_code),
          numVal(l.unit_price),
          numVal(l.line_total) || numVal(l.qty) * numVal(l.unit_price),
        ]),
        footerNote: amountToWords(total, curr, ctx.locale ?? 'ar'),
      },
    ],
  };
}

// ---------------------------------------------------------------------------
// 5. Manufacturing Order (MO) Production Ticket & Shortages
// ---------------------------------------------------------------------------

export interface ManufacturingOrderPrintInput {
  order: Record<string, string | number | null>;
  materials: Array<{
    item_code: string; item_name_ar: string; uom_code: string; material_role: string;
    required_qty: string; reserved_qty: string; issued_qty: string; waste_qty: string;
    free_stock: string; shortage_qty: string; planned_unit_cost: string; actual_unit_cost: string;
  }>;
  stages: Array<{ stage_no: number; stage_name: string; status: string; notes: string | null }>;
  shortages: Array<{ item_code: string; item_name_ar: string; uom_code: string; required_qty: string; free_stock: string; shortage_qty: string }>;
  variance: { plannedTotal: string; actualTotal: string; varianceAmount: string; variancePct: string; plannedUnitCost: string; actualUnitCost: string };
}

export function buildManufacturingOrderBundle(
  detail: ManufacturingOrderPrintInput,
  ctx: PrintContextMeta,
  shortagesOnly = false
): PrintBundle {
  const curr = ctx.currencyCode || 'EGP';
  const o = detail.order;
  const orderNo = String(o.order_no || 'MO');
  const fName = String(o.formula_name_ar || '');
  const st = statusInfo(String(o.status || ''));
  const unitFn = (u: string) => (ctx.fmtUnit ? ctx.fmtUnit(u) : u);
  const varAmt = numVal(detail.variance.varianceAmount);

  const sections: PrintBundle['doc']['sections'] = [];

  if (detail.shortages.length > 0) {
    sections.push({
      kind: 'alert',
      title: `تنبيه نواقص خامات — ${detail.shortages.length} صنف يحتاج توفير/شراء`,
      tone: 'warning',
      lines: detail.shortages.map(
        (s) =>
          `${s.item_code} — ${s.item_name_ar}: مطلوب ${ctx.fmtNum(s.required_qty, 2)} · متاح ${ctx.fmtNum(s.free_stock, 2)} · عجز ${ctx.fmtNum(s.shortage_qty, 2)} ${unitFn(s.uom_code)}`
      ),
    });
    sections.push({
      kind: 'table',
      title: 'قائمة النواقص القابلة للتوريد / طلب الشراء',
      badge: `${detail.shortages.length} صنف`,
      columns: [
        { label: '#', width: '34px', align: 'center', mono: true },
        { label: 'الكود', width: '92px', align: 'center', mono: true },
        { label: 'المادة الخام', align: 'start' },
        { label: 'الكمية المطلوبة', width: '100px', align: 'end', mono: true },
        { label: 'المتاح الحر', width: '100px', align: 'end', mono: true },
        { label: 'العجز المطلوب', width: '110px', align: 'end', mono: true, emphasis: true },
      ],
      rows: detail.shortages.map((s, i) => [
        { text: String(i + 1), mono: true, align: 'center' },
        { text: s.item_code, mono: true, align: 'center', bold: true },
        { text: s.item_name_ar, bold: true },
        { text: `${ctx.fmtNum(s.required_qty, 2)} ${unitFn(s.uom_code)}`, mono: true, align: 'end' },
        { text: `${ctx.fmtNum(s.free_stock, 2)} ${unitFn(s.uom_code)}`, mono: true, align: 'end' },
        { text: `${ctx.fmtNum(s.shortage_qty, 2)} ${unitFn(s.uom_code)}`, mono: true, align: 'end', bold: true, tone: 'negative' },
      ]),
    });
  }

  if (!shortagesOnly) {
    sections.push({
      kind: 'table',
      title: 'قائمة المواد والتغليف (BOM) وحالة الصرف',
      badge: `${detail.materials.length} مادة`,
      compact: true,
      columns: [
        { label: '#', width: '28px', align: 'center', mono: true },
        { label: 'الكود', width: '78px', align: 'center', mono: true },
        { label: 'المادة', align: 'start' },
        { label: 'المطلوب', width: '74px', align: 'end', mono: true },
        { label: 'المحجوز', width: '70px', align: 'end', mono: true },
        { label: 'المصروف', width: '70px', align: 'end', mono: true },
        { label: 'الهادر', width: '60px', align: 'end', mono: true },
        { label: 'التكلفة المخططة', width: '88px', align: 'end', mono: true, isPrice: true },
        { label: '✓ وزن', width: '44px', align: 'center' },
      ],
      rows: detail.materials.map((m, i) => [
        { text: String(i + 1), mono: true, align: 'center', tone: 'muted' },
        { text: m.item_code, mono: true, align: 'center' },
        { text: m.item_name_ar, sub: m.material_role === 'packaging' ? 'تغليف' : 'خامة تركيبة', bold: true },
        { text: `${ctx.fmtNum(m.required_qty, 3)} ${unitFn(m.uom_code)}`, mono: true, align: 'end' },
        { text: ctx.fmtNum(m.reserved_qty, 2), mono: true, align: 'end' },
        { text: ctx.fmtNum(m.issued_qty, 2), mono: true, align: 'end', tone: numVal(m.issued_qty) > 0 ? 'positive' : 'muted' },
        { text: ctx.fmtNum(m.waste_qty, 2), mono: true, align: 'end', tone: numVal(m.waste_qty) > 0 ? 'negative' : 'muted' },
        { text: ctx.fmtMoneyText(numVal(m.required_qty) * numVal(m.planned_unit_cost), curr), mono: true, align: 'end' },
        { text: numVal(m.issued_qty) >= numVal(m.required_qty) && numVal(m.required_qty) > 0 ? '✓' : '', checkbox: true },
      ]),
    });

    if ((detail.stages || []).length > 0) {
      sections.push({
        kind: 'checklist',
        title: 'مراحل التنفيذ والتشغيل على خط الإنتاج',
        items: detail.stages.map((sg) => ({
          step: String(sg.stage_no),
          title: sg.stage_name,
          detail: sg.notes || undefined,
          meta: statusInfo(sg.status).ar,
          done: sg.status === 'completed' || sg.status === 'done',
        })),
      });
    }
  }

  return {
    doc: {
      fileName: shortagesOnly ? `BRAVO_Shortages_${orderNo}` : `BRAVO_MO_${orderNo}`,
      docBadge: shortagesOnly ? 'تقرير نواقص خامات' : 'بطاقة أمر تصنيع وتكاليف',
      docBadgeEn: shortagesOnly ? 'MATERIAL SHORTAGES' : 'MANUFACTURING ORDER',
      title: `${shortagesOnly ? 'نواقص ' : ''}أمر التصنيع ${orderNo} — ${fName}`,
      subtitle: `رقم التشغيلة: ${o.output_lot_number || '—'} · القسم: ${deptLabel(String(o.department || ''))}`,
      docNo: orderNo,
      docDate: fmtDateShort(String(o.created_at || '')),
      statusLabel: st.ar,
      statusTone: st.tone,
      companyName: ctx.companyName,
      tenantSlug: ctx.tenantSlug,
      departmentLabel: deptLabel(String(o.department || '')) || ctx.departmentLabel,
      currencyCode: curr,
      accentHex: shortagesOnly ? '#d97706' : '#2563eb',
      locale: ctx.locale ?? 'ar',
      defaultPaper: shortagesOnly ? 'a4-portrait' : 'a4-landscape',
      allowedPapers: ['a4-portrait', 'a4-landscape'],
      supportsPriceToggle: true,
      printedBy: ctx.printedBy,
      meta: [
        { label: 'رقم التشغيلة (Lot)', value: String(o.output_lot_number || '—'), mono: true },
        { label: 'الوزن المخطط', value: `${ctx.fmtNum(o.planned_weight_kg, 2)} كجم`, mono: true },
        { label: 'الوحدات المنجزة / المخططة', value: `${o.completed_units ?? 0} / ${o.planned_units ?? 0}`, mono: true },
        { label: 'التالف / الهالك', value: String(o.scrap_units ?? 0), mono: true },
      ],
      kpis: shortagesOnly
        ? undefined
        : [
            { label: 'التكلفة المخططة', value: ctx.fmtMoneyText(detail.variance.plannedTotal, curr), sub: `للوحدة: ${ctx.fmtMoneyText(detail.variance.plannedUnitCost, curr)}`, tone: 'info' },
            { label: 'التكلفة الفعلية', value: ctx.fmtMoneyText(detail.variance.actualTotal, curr), sub: `للوحدة: ${ctx.fmtMoneyText(detail.variance.actualUnitCost, curr)}`, tone: 'warning' },
            {
              label: 'الانحراف (Variance)',
              value: ctx.fmtMoneyText(varAmt, curr),
              sub: `${detail.variance.variancePct}%`,
              tone: varAmt > 0 ? 'negative' : 'positive',
            },
            { label: 'النواقص', value: `${detail.shortages.length} صنف`, tone: detail.shortages.length > 0 ? 'warning' : 'positive' },
          ],
      sections,
      qr: { payload: `BRAVO|MO|${orderNo}|LOT:${o.output_lot_number || ''}|KG:${o.planned_weight_kg || 0}`, caption: 'تتبع أمر التصنيع' },
      signatures: [
        { role: 'مهندس الإنتاج', name: ctx.printedBy },
        { role: 'أمين مخزن الخامات' },
        { role: 'مراقب الجودة (QC)' },
        { role: 'مدير المصنع' },
      ],
    },
    xlsxSheets: [
      {
        name: 'مواد أمر التصنيع',
        title: `أمر التصنيع ${orderNo} — ${fName}`,
        subtitle: `${ctx.companyName} · التشغيلة: ${o.output_lot_number || '—'} · الوزن: ${o.planned_weight_kg} كجم`,
        accentHex: '#2563eb',
        currencyCode: curr,
        kpis: [
          { label: 'التكلفة المخططة', value: numVal(detail.variance.plannedTotal), format: 'currency' },
          { label: 'التكلفة الفعلية', value: numVal(detail.variance.actualTotal), format: 'currency' },
          { label: 'الانحراف', value: varAmt, format: 'currency', tone: varAmt > 0 ? 'negative' : 'positive' },
          { label: 'نسبة الانحراف', value: numVal(detail.variance.variancePct), format: 'percent' },
        ],
        columns: [
          { header: 'الكود', format: 'center', total: 'الإجمالي' },
          { header: 'المادة', format: 'text', minWidth: 26 },
          { header: 'الدور', format: 'center' },
          { header: 'الوحدة', format: 'center' },
          { header: 'المطلوب', format: 'qty', total: 'sum' },
          { header: 'المحجوز', format: 'qty', total: 'sum' },
          { header: 'المصروف', format: 'qty', total: 'sum' },
          { header: 'الهادر', format: 'qty', total: 'sum' },
          { header: 'العجز', format: 'qty', total: 'sum' },
          { header: 'سعر مخطط', format: 'currency' },
          { header: 'تكلفة مخططة', format: 'currency', total: 'sum' },
        ],
        rows: detail.materials.map((m) => [
          m.item_code,
          m.item_name_ar,
          m.material_role === 'packaging' ? 'تغليف' : 'خامة',
          unitFn(m.uom_code),
          numVal(m.required_qty),
          numVal(m.reserved_qty),
          numVal(m.issued_qty),
          numVal(m.waste_qty),
          numVal(m.shortage_qty),
          numVal(m.planned_unit_cost),
          numVal(m.required_qty) * numVal(m.planned_unit_cost),
        ]),
      },
      ...(detail.shortages.length > 0
        ? [
            {
              name: 'قائمة النواقص',
              title: `نواقص خامات أمر التصنيع ${orderNo}`,
              accentHex: '#d97706',
              columns: [
                { header: 'الكود', format: 'center' as const },
                { header: 'المادة', format: 'text' as const, minWidth: 28 },
                { header: 'الوحدة', format: 'center' as const },
                { header: 'المطلوب', format: 'qty' as const, total: 'sum' as const },
                { header: 'المتاح الحر', format: 'qty' as const, total: 'sum' as const },
                { header: 'العجز', format: 'qty' as const, total: 'sum' as const },
              ],
              rows: detail.shortages.map((s) => [
                s.item_code,
                s.item_name_ar,
                unitFn(s.uom_code),
                numVal(s.required_qty),
                numVal(s.free_stock),
                { value: numVal(s.shortage_qty), tone: 'negative' as const },
              ]),
            },
          ]
        : []),
    ],
  };
}

// ---------------------------------------------------------------------------
// 6. QC Lab Certificate of Analysis (COA)
// ---------------------------------------------------------------------------

export interface QcPrintInput {
  inspection_no: string;
  inspection_type: string;
  item_code?: string | null;
  item_name_ar?: string | null;
  lot_number?: string | null;
  batch_status?: string | null;
  status: string;
  inspector_name: string;
  notes?: string | null;
  quarantined_batch?: boolean;
  mo_no?: string | null;
  parameters: Array<{ name: string; target: string; actual?: string; measured?: string; passed: boolean }>;
}

export function buildQcCertificateBundle(qc: QcPrintInput, ctx: PrintContextMeta): PrintBundle {
  const stageAr =
    qc.inspection_type === 'incoming'
      ? 'فحص وارد خامات'
      : qc.inspection_type === 'in_process'
        ? 'فحص أثناء التشغيل'
        : 'فحص منتج نهائي';
  const st = statusInfo(qc.status);
  const verdictTone: 'positive' | 'negative' | 'warning' | 'info' =
    qc.status === 'approved' ? 'positive' : qc.status === 'rejected' ? 'negative' : 'warning';
  const verdictText =
    qc.status === 'approved'
      ? 'مُطابق ومُعتمد · RELEASED'
      : qc.status === 'rejected'
        ? 'مرفوض ومعزول · QUARANTINED'
        : 'قيد الفحص · PENDING';

  return {
    doc: {
      fileName: `BRAVO_COA_${qc.inspection_no}`,
      docBadge: 'شهادة تحليل وفحص جودة',
      docBadgeEn: 'CERTIFICATE OF ANALYSIS (COA)',
      title: `شهادة فحص مخبري رقم ${qc.inspection_no}`,
      subtitle: `${stageAr} · الصنف: ${qc.item_name_ar || qc.mo_no || '—'}`,
      docNo: qc.inspection_no,
      docDate: new Date().toISOString().slice(0, 10),
      statusLabel: st.ar,
      statusTone: st.tone,
      companyName: ctx.companyName,
      tenantSlug: ctx.tenantSlug,
      departmentLabel: ctx.departmentLabel,
      accentHex: '#0d9488',
      locale: ctx.locale ?? 'ar',
      defaultPaper: 'a4-portrait',
      allowedPapers: ['a4-portrait', 'a5-portrait'],
      defaultStamp: st.stamp ?? '',
      printedBy: ctx.printedBy,
      sections: [
        {
          kind: 'verdict',
          title: 'القرار المخبري النهائي للتشغيلة',
          statusText: verdictText,
          subText: qc.quarantined_batch ? 'تم عزل التشغيلة تلقائياً في المخزون (Quarantine Hold)' : undefined,
          tone: verdictTone,
        },
        {
          kind: 'kv-grid',
          title: 'بيانات العينة والتشغيلة',
          cols: 3,
          items: [
            { label: 'اسم الصنف / المنتج', value: qc.item_name_ar || '—' },
            { label: 'كود الصنف', value: qc.item_code || '—', mono: true },
            { label: 'رقم التشغيلة (Lot)', value: qc.lot_number || '—', mono: true },
            { label: 'مرحلة الفحص', value: stageAr },
            { label: 'أمر التصنيع المرتبط', value: qc.mo_no || '—', mono: true },
            { label: 'الفاحص المخبري', value: qc.inspector_name || ctx.printedBy || '—' },
          ],
        },
        {
          kind: 'table',
          title: 'نتائج القياسات والاختبارات المعملية',
          badge: `${(qc.parameters || []).length} اختبار`,
          columns: [
            { label: '#', width: '36px', align: 'center', mono: true },
            { label: 'المعيار / الاختبار', align: 'start' },
            { label: 'الحد القياسي المطلوب', width: '160px', align: 'center' },
            { label: 'القراءة الفعلية المقاسة', width: '140px', align: 'center', mono: true, emphasis: true },
            { label: 'النتيجة', width: '95px', align: 'center' },
          ],
          rows: (qc.parameters || []).map((p, i) => [
            { text: String(i + 1), mono: true, align: 'center' },
            { text: p.name, bold: true },
            { text: p.target || '—', align: 'center' },
            { text: p.actual ?? p.measured ?? '—', align: 'center', mono: true, bold: true },
            { text: p.passed ? 'مطابق ✓' : 'غير مطابق ✗', align: 'center', badge: p.passed ? 'positive' : 'negative' },
          ]),
        },
        ...(qc.notes ? [{ kind: 'text' as const, title: 'ملاحظات المختبر والتوصيات', body: qc.notes }] : []),
      ],
      qr: { payload: `BRAVO|COA|${qc.inspection_no}|LOT:${qc.lot_number || ''}|${qc.status}`, caption: 'تحقق شهادة COA' },
      signatures: [
        { role: 'كيميائي الفحص (QC)', name: qc.inspector_name },
        { role: 'مدير ضمان الجودة (QA)' },
        { role: 'اعتماد الإفراج المخزني' },
      ],
    },
    xlsxSheets: [
      {
        name: `COA ${qc.inspection_no}`.slice(0, 31),
        title: `شهادة تحليل جودة — ${qc.inspection_no}`,
        subtitle: `${ctx.companyName} · ${qc.item_name_ar || ''} · Lot: ${qc.lot_number || '—'} · القرار: ${st.ar}`,
        accentHex: '#0d9488',
        columns: [
          { header: '#', format: 'integer' },
          { header: 'الاختبار / المعيار', format: 'text', minWidth: 26 },
          { header: 'الحد القياسي', format: 'center', minWidth: 18 },
          { header: 'القراءة الفعلية', format: 'center', minWidth: 16 },
          { header: 'الحالة', format: 'center', minWidth: 14 },
        ],
        rows: (qc.parameters || []).map((p, i) => [
          i + 1,
          p.name,
          p.target,
          p.actual ?? p.measured ?? '',
          { value: p.passed ? 'مطابق' : 'غير مطابق', tone: p.passed ? 'positive' : 'negative' },
        ]),
      },
    ],
  };
}

// ---------------------------------------------------------------------------
// 7. Formulation Scaled Batch Sheet (BMR — Ingredients + SOP + Safety + QC)
// ---------------------------------------------------------------------------

export interface FormulationBatchPrintInput {
  formula: Record<string, string>;
  qualityTierLabel?: string;
  accentHex?: string;
  scaled: {
    targetWeightKg: string;
    targetWeightGrams: string;
    targetVolumeLiters: string | null;
    formulaDensityGPerMl: string | null;
    totalPercentage: string;
    totalIngredientCost: string;
    costPerKg: string;
    costPerLiter: string | null;
    ingredients: Array<{
      additionOrder: number; phase: string; itemCode: string; itemName: string;
      percentage: string; qtyGrams: string; qtyKg: string; qtyMl: string | null;
      qtyLiters: string | null; densityGPerMl: string | null; unitCostPerKg: string; lineCost: string; notes?: string;
    }>;
  };
  steps: Array<{
    step_no: number; title: string; instruction: string;
    stirring_minutes: number; stirring_rpm: number; temperature_c: string; equipment: string;
  }>;
  versions?: Array<{ version_no: number; change_summary: string; status: string; cost_per_kg: string; approved_by: string; created_at: string }>;
  specsList?: Array<{ key: string; value: string }>;
  equipmentList?: string[];
}

export function buildFormulationBatchBundle(input: FormulationBatchPrintInput, ctx: PrintContextMeta): PrintBundle {
  const { formula, scaled, steps, versions = [], specsList = [], equipmentList = [] } = input;
  const curr = ctx.currencyCode || 'EGP';
  const code = formula.code || 'FRM';
  const ver = formula.current_version || '1';
  const name = formula.name_ar || formula.name_en || code;
  const accent = input.accentHex && input.accentHex.startsWith('#') ? input.accentHex : '#0284c7';
  const kgLabel = `${ctx.fmtNum(scaled.targetWeightKg, 2)} كجم`;
  const st = statusInfo(formula.status);

  const sections: PrintBundle['doc']['sections'] = [
    {
      kind: 'table',
      title: `جدول أوزان المكوّنات المعدّلة للتشغيلة (${kgLabel})`,
      badge: `${scaled.ingredients.length} مادة · ${ctx.fmtNum(scaled.totalPercentage, 2)}%`,
      compact: true,
      columns: [
        { label: '#', width: '28px', align: 'center', mono: true },
        { label: 'الطور', width: '40px', align: 'center', mono: true },
        { label: 'الكود', width: '74px', align: 'center', mono: true },
        { label: 'المادة الخام', align: 'start' },
        { label: 'النسبة %', width: '60px', align: 'end', mono: true },
        { label: 'الوزن (جم)', width: '74px', align: 'end', mono: true },
        { label: 'الوزن (كجم)', width: '74px', align: 'end', mono: true, emphasis: true },
        { label: 'الحجم (لتر)', width: '66px', align: 'end', mono: true },
        { label: 'سعر/كجم', width: '76px', align: 'end', mono: true, isPrice: true },
        { label: 'التكلفة', width: '82px', align: 'end', mono: true, isPrice: true },
        { label: '✓ وزن', width: '40px', align: 'center' },
      ],
      rows: scaled.ingredients.map((i) => [
        { text: String(i.additionOrder), mono: true, align: 'center', tone: 'muted' },
        { text: i.phase || 'A', mono: true, align: 'center', badge: 'info' },
        { text: i.itemCode, mono: true, align: 'center' },
        { text: i.itemName, sub: i.notes, bold: true },
        { text: `${ctx.fmtNum(i.percentage, 2)}%`, mono: true, align: 'end' },
        { text: ctx.fmtNum(i.qtyGrams, 1), mono: true, align: 'end' },
        { text: ctx.fmtNum(i.qtyKg, 3), mono: true, align: 'end', bold: true },
        { text: i.qtyLiters ? ctx.fmtNum(i.qtyLiters, 2) : '—', mono: true, align: 'end' },
        { text: ctx.fmtMoneyText(i.unitCostPerKg, curr), mono: true, align: 'end' },
        { text: ctx.fmtMoneyText(i.lineCost, curr), mono: true, align: 'end', bold: true },
        { text: '', checkbox: true },
      ]),
      footerRows: [
        [
          { text: 'إجمالي التشغيلة القياسية', colSpan: 4, align: 'start', bold: true },
          { text: `${ctx.fmtNum(scaled.totalPercentage, 2)}%`, align: 'end', mono: true },
          { text: ctx.fmtNum(scaled.targetWeightGrams, 1), align: 'end', mono: true },
          { text: ctx.fmtNum(scaled.targetWeightKg, 3), align: 'end', mono: true },
          { text: scaled.targetVolumeLiters ? ctx.fmtNum(scaled.targetVolumeLiters, 2) : '—', align: 'end', mono: true },
          { text: '—', align: 'center' },
          { text: ctx.fmtMoneyText(scaled.totalIngredientCost, curr), align: 'end', mono: true },
          { text: '', align: 'center' },
        ],
      ],
    },
  ];

  if (steps.length > 0) {
    sections.push({
      kind: 'checklist',
      title: 'إجراءات التشغيل القياسية وخطوات التحضير (SOP)',
      items: steps.map((s) => ({
        step: String(s.step_no),
        title: s.title,
        detail: s.instruction,
        meta: [
          s.temperature_c ? `${s.temperature_c}°C` : '',
          s.stirring_rpm ? `${s.stirring_rpm} RPM` : '',
          s.stirring_minutes ? `${s.stirring_minutes} د` : '',
          s.equipment || '',
        ]
          .filter(Boolean)
          .join(' · '),
      })),
    });
  }

  const safetyNotes = [
    formula.safety_notes ? `تعليمات السلامة: ${formula.safety_notes}` : '',
    formula.ppe_required ? `معدات الوقاية (PPE): ${formula.ppe_required}` : '',
    formula.storage_conditions ? `ظروف التخزين: ${formula.storage_conditions}` : '',
    equipmentList.length ? `المعدات المطلوبة: ${equipmentList.join(' ، ')}` : '',
  ].filter(Boolean);

  if (specsList.length > 0) {
    sections.push({
      kind: 'kv-grid',
      title: 'مواصفات الجودة النهائية المستهدفة (QC Specs)',
      cols: 3,
      items: specsList.map((sp) => ({
        label: sp.key || 'مواصفة',
        value: sp.value,
      })),
    });
  }

  if (safetyNotes.length > 0) {
    sections.push({
      kind: 'alert',
      title: 'إرشادات السلامة الكيميائية والتخزين والمعدات',
      tone: 'info',
      lines: safetyNotes,
    });
  }

  if (versions.length > 0) {
    sections.push({
      kind: 'table',
      title: 'سجل الإصدارات والاعتمادات',
      compact: true,
      columns: [
        { label: 'الإصدار', width: '64px', align: 'center', mono: true },
        { label: 'ملخص التعديل', align: 'start' },
        { label: 'التكلفة/كجم', width: '100px', align: 'end', mono: true, isPrice: true },
        { label: 'الحالة', width: '90px', align: 'center' },
        { label: 'تاريخ الاعتماد', width: '95px', align: 'center', mono: true },
      ],
      rows: versions.slice(0, 8).map((v) => [
        { text: `v${v.version_no}`, mono: true, align: 'center', bold: true },
        { text: v.change_summary || '—' },
        { text: ctx.fmtMoneyText(v.cost_per_kg, curr), mono: true, align: 'end' },
        { text: statusInfo(v.status).ar, align: 'center', badge: statusInfo(v.status).tone },
        { text: String(v.created_at || '').slice(0, 10), mono: true, align: 'center' },
      ]),
    });
  }

  const fileName = `BRAVO_BMR_${code}_v${ver}_${Number(scaled.targetWeightKg).toFixed(0)}kg`;

  return {
    doc: {
      fileName,
      docBadge: 'ورقة تصنيع تشغيلة (BMR)',
      docBadgeEn: 'BATCH MANUFACTURING RECORD',
      title: `${name} (${code}) — الإصدار v${ver}`,
      subtitle: `${deptLabel(formula.department)}${input.qualityTierLabel ? ` · درجة الجودة: ${input.qualityTierLabel}` : ''} · حجم التشغيلة المعدّل: ${kgLabel}`,
      docNo: `${code} · v${ver}`,
      docDate: new Date().toISOString().slice(0, 10),
      statusLabel: st.ar,
      statusTone: st.tone,
      companyName: ctx.companyName,
      tenantSlug: ctx.tenantSlug,
      departmentLabel: deptLabel(formula.department) || ctx.departmentLabel,
      currencyCode: curr,
      accentHex: accent,
      locale: ctx.locale ?? 'ar',
      defaultPaper: 'a4-landscape',
      allowedPapers: ['a4-landscape', 'a4-portrait'],
      supportsPriceToggle: true,
      printedBy: ctx.printedBy,
      kpis: [
        { label: 'وزن التشغيلة', value: `${ctx.fmtNum(scaled.targetWeightKg, 2)} كجم`, sub: `${ctx.fmtNum(scaled.targetWeightGrams, 0)} جم`, tone: 'info' },
        { label: 'الحجم التقديري', value: scaled.targetVolumeLiters ? `${ctx.fmtNum(scaled.targetVolumeLiters, 2)} لتر` : '—', sub: scaled.formulaDensityGPerMl ? `كثافة ${ctx.fmtNum(scaled.formulaDensityGPerMl, 3)}` : undefined },
        { label: 'تكلفة الكيلو', value: ctx.fmtMoneyText(scaled.costPerKg, curr), tone: 'accent' },
        { label: 'تكلفة اللتر', value: scaled.costPerLiter ? ctx.fmtMoneyText(scaled.costPerLiter, curr) : '—' },
        { label: 'إجمالي تكلفة الخامات', value: ctx.fmtMoneyText(scaled.totalIngredientCost, curr), tone: 'positive' },
      ],
      sections,
      notes: formula.notes ? [formula.notes] : undefined,
      qr: { payload: `BRAVO|BMR|${code}|v${ver}|${Number(scaled.targetWeightKg).toFixed(2)}kg`, caption: 'تتبع التركيبة' },
      signatures: [
        { role: 'الكيميائي المُعد', name: ctx.printedBy },
        { role: 'مسؤول الوزن والخامات' },
        { role: 'مشرف خط الإنتاج' },
        { role: 'اعتماد الجودة (QA)' },
      ],
    },
    xlsxSheets: [
      {
        name: 'المكونات والأوزان',
        title: `ورقة تشغيلة ${code} v${ver} — ${name}`,
        subtitle: `${ctx.companyName} · الحجم: ${kgLabel} · تكلفة/كجم: ${numVal(scaled.costPerKg).toFixed(2)} ${curr}`,
        accentHex: accent,
        currencyCode: curr,
        kpis: [
          { label: 'وزن التشغيلة (كجم)', value: numVal(scaled.targetWeightKg), format: 'qty' },
          { label: 'النسبة الإجمالية', value: numVal(scaled.totalPercentage), format: 'percent' },
          { label: 'تكلفة الكيلو', value: numVal(scaled.costPerKg), format: 'currency' },
          { label: 'إجمالي التكلفة', value: numVal(scaled.totalIngredientCost), format: 'currency', tone: 'bold' },
        ],
        columns: [
          { header: 'الترتيب', format: 'integer', total: 'الإجمالي' },
          { header: 'الطور', format: 'center' },
          { header: 'كود المادة', format: 'center' },
          { header: 'المادة الخام', format: 'text', minWidth: 28 },
          { header: 'النسبة %', format: 'percent', total: 'sum' },
          { header: 'الوزن (جم)', format: 'number', total: 'sum' },
          { header: 'الوزن (كجم)', format: 'qty', total: 'sum' },
          { header: 'الحجم (مل)', format: 'number' },
          { header: 'الحجم (لتر)', format: 'number', total: 'sum' },
          { header: 'الكثافة', format: 'qty' },
          { header: 'سعر الكيلو', format: 'currency' },
          { header: 'التكلفة', format: 'currency', total: 'sum' },
        ],
        rows: scaled.ingredients.map((i) => [
          i.additionOrder,
          i.phase,
          i.itemCode,
          i.itemName,
          numVal(i.percentage),
          numVal(i.qtyGrams),
          numVal(i.qtyKg),
          i.qtyMl ? numVal(i.qtyMl) : null,
          i.qtyLiters ? numVal(i.qtyLiters) : null,
          i.densityGPerMl ? numVal(i.densityGPerMl) : null,
          numVal(i.unitCostPerKg),
          numVal(i.lineCost),
        ]),
      },
      {
        name: 'خطوات التحضير SOP',
        title: `خطوات التحضير القياسية — ${code} v${ver}`,
        accentHex: accent,
        columns: [
          { header: 'الخطوة', format: 'integer' },
          { header: 'العنوان', format: 'text', minWidth: 22 },
          { header: 'التعليمات التفصيلية', format: 'text', minWidth: 42 },
          { header: 'الحرارة (°C)', format: 'center' },
          { header: 'السرعة (RPM)', format: 'integer' },
          { header: 'الزمن (دقيقة)', format: 'integer', total: 'sum' },
          { header: 'المعدة', format: 'text', minWidth: 18 },
        ],
        rows: steps.map((s) => [
          s.step_no,
          s.title,
          s.instruction,
          s.temperature_c || '',
          numVal(s.stirring_rpm),
          numVal(s.stirring_minutes),
          s.equipment || '',
        ]),
      },
      {
        name: 'الجودة والسلامة',
        title: `مواصفات الجودة والسلامة — ${code} v${ver}`,
        accentHex: '#0d9488',
        autoFilter: false,
        columns: [
          { header: 'البند', format: 'text', minWidth: 24 },
          { header: 'المواصفة / الإرشاد', format: 'text', minWidth: 44 },
        ],
        rows: [
          ...specsList.map((sp) => [sp.key || 'مواصفة', sp.value]),
          ...(formula.safety_notes ? [['تعليمات السلامة', formula.safety_notes]] : []),
          ...(formula.ppe_required ? [['معدات الوقاية (PPE)', formula.ppe_required]] : []),
          ...(formula.storage_conditions ? [['ظروف التخزين', formula.storage_conditions]] : []),
          ...(equipmentList.length ? [['المعدات المطلوبة', equipmentList.join(' ، ')]] : []),
        ],
      },
    ],
    csv: {
      headers: ['الترتيب', 'الطور', 'كود المادة', 'المادة الخام', 'النسبة %', 'الوزن (جم)', 'الوزن (كجم)', 'الحجم (لتر)', 'الكثافة', 'سعر الكيلو', 'التكلفة'],
      rows: scaled.ingredients.map((i) => [
        i.additionOrder,
        i.phase,
        i.itemCode,
        i.itemName,
        numVal(i.percentage).toFixed(2),
        numVal(i.qtyGrams).toFixed(1),
        numVal(i.qtyKg).toFixed(3),
        i.qtyLiters ? numVal(i.qtyLiters).toFixed(2) : '',
        i.densityGPerMl ? numVal(i.densityGPerMl).toFixed(3) : '',
        numVal(i.unitCostPerKg).toFixed(2),
        numVal(i.lineCost).toFixed(2),
      ]),
    },
  };
}

// ---------------------------------------------------------------------------
// 8. Costing & Pricing Executive Breakdown Sheet
// ---------------------------------------------------------------------------

export interface CostingPrintInput {
  code?: string;
  name: string;
  orderSizeLabel: string;
  totalOrderKg: number;
  unitMeasureLabel: string;
  netUnits: number;
  cartonsCount: number;
  productUnitLabel: string;
  packUnitLabel: string;
  totalRawCost: number;
  totalOperatingAndPack: number;
  wastePct: number;
  wasteCost: number;
  taxPct: number;
  taxAmount: number;
  grandTotalCost: number;
  unitCost: number;
  sellingPrice: number;
  totalRevenue: number;
  unitProfit: number;
  netProfit: number;
  marginPct: number;
  breakEvenUnits: number;
  outcome: 'profit' | 'loss' | 'breakeven';
  badgeLabel: string;
  breakdown: Array<{ label: string; group: string; amount: number }>;
  ingredients: Array<{
    name: string;
    pct: number;
    qtyForOrderKg: number;
    price: number;
    priceUnitLabel: string;
    priceEquivPerKg: number;
    costForOrder: number;
  }>;
}

export function buildCostingSheetBundle(c: CostingPrintInput, ctx: PrintContextMeta): PrintBundle {
  const curr = ctx.currencyCode || 'EGP';
  const safeDiv = Math.max(1, c.netUnits);
  const verdictTone = c.outcome === 'profit' ? 'positive' : c.outcome === 'loss' ? 'negative' : 'warning';
  const accent = c.outcome === 'profit' ? '#059669' : c.outcome === 'loss' ? '#dc2626' : '#d97706';
  const safeCode = (c.code || c.name || 'formula').replace(/[^\w\u0600-\u06FF-]+/g, '-');

  return {
    doc: {
      fileName: `BRAVO_Costing_${safeCode}`,
      docBadge: 'دراسة تكلفة وتسعير',
      docBadgeEn: 'COSTING & PRICING SHEET',
      title: `تحليل التكلفة والربحية: ${c.name || 'تركيبة صناعية'}${c.code ? ` (${c.code})` : ''}`,
      subtitle: `حجم الطلبية: ${c.orderSizeLabel} (${ctx.fmtNum(c.totalOrderKg, 2)} كجم) · الصافي: ${ctx.fmtNum(c.netUnits, 0)} ${c.productUnitLabel} · ${ctx.fmtNum(c.cartonsCount, 0)} ${c.packUnitLabel}`,
      docNo: c.code || undefined,
      docDate: new Date().toISOString().slice(0, 10),
      statusLabel: c.badgeLabel,
      statusTone: verdictTone,
      companyName: ctx.companyName,
      tenantSlug: ctx.tenantSlug,
      departmentLabel: ctx.departmentLabel,
      currencyCode: curr,
      accentHex: accent,
      locale: ctx.locale ?? 'ar',
      defaultPaper: 'a4-portrait',
      allowedPapers: ['a4-portrait', 'a4-landscape'],
      printedBy: ctx.printedBy,
      kpis: [
        { label: `تكلفة ال${c.productUnitLabel}`, value: ctx.fmtMoneyText(c.unitCost, curr), tone: 'info' },
        { label: `سعر بيع ال${c.productUnitLabel}`, value: ctx.fmtMoneyText(c.sellingPrice, curr), tone: 'accent' },
        { label: c.outcome === 'loss' ? 'خسارة القطعة' : 'ربح القطعة', value: ctx.fmtMoneyText(c.unitProfit, curr), sub: `هامش ${ctx.fmtNum(c.marginPct, 2)}%`, tone: verdictTone },
        { label: 'إجمالي تكلفة الطلبية', value: ctx.fmtMoneyText(c.grandTotalCost, curr), tone: 'muted' },
        { label: c.outcome === 'loss' ? 'صافي الخسارة' : 'صافي الربح', value: ctx.fmtMoneyText(c.netProfit, curr), sub: `التعادل: ${ctx.fmtNum(c.breakEvenUnits, 0)} قطعة`, tone: verdictTone },
      ],
      sections: [
        {
          kind: 'verdict',
          title: `ملخص النتيجة المالية للطلبية (${ctx.fmtNum(c.netUnits, 0)} ${c.productUnitLabel})`,
          statusText: `${c.badgeLabel} · ${ctx.fmtMoneyText(c.netProfit, curr)} (${ctx.fmtNum(c.marginPct, 1)}%)`,
          subText: `إجمالي المبيعات: ${ctx.fmtMoneyText(c.totalRevenue, curr)} — نقطة التعادل: ${ctx.fmtNum(c.breakEvenUnits, 0)} ${c.productUnitLabel} — مقاس العبوة: ${c.unitMeasureLabel}`,
          tone: verdictTone,
        },
        {
          kind: 'table',
          title: 'التفصيل الكامل لبنود التكلفة',
          badge: `${c.breakdown.length} بند`,
          compact: true,
          columns: [
            { label: '#', width: '32px', align: 'center', mono: true },
            { label: 'البند', align: 'start' },
            { label: 'الفئة', width: '78px', align: 'center' },
            { label: `التكلفة / ${c.productUnitLabel}`, width: '108px', align: 'end', mono: true },
            { label: 'تكلفة الطلبية', width: '115px', align: 'end', mono: true, emphasis: true },
            { label: 'النسبة %', width: '74px', align: 'end', mono: true },
          ],
          rows: c.breakdown.map((b, i) => [
            { text: String(i + 1), mono: true, align: 'center', tone: 'muted' },
            { text: b.label, bold: true },
            { text: b.group, align: 'center', badge: b.group === 'خامات' ? 'info' : b.group === 'تغليف' ? 'warning' : 'muted' },
            { text: ctx.fmtMoneyText(b.amount / safeDiv, curr), mono: true, align: 'end' },
            { text: ctx.fmtMoneyText(b.amount, curr), mono: true, align: 'end', bold: true },
            { text: `${ctx.fmtNum(c.grandTotalCost > 0 ? (b.amount / c.grandTotalCost) * 100 : 0, 2)}%`, mono: true, align: 'end' },
          ]),
          footerRows: [
            [
              { text: 'إجمالي تكلفة الطلبية (شامل الهادر والضريبة)', colSpan: 3, align: 'start', bold: true },
              { text: ctx.fmtMoneyText(c.unitCost, curr), align: 'end', mono: true },
              { text: ctx.fmtMoneyText(c.grandTotalCost, curr), align: 'end', mono: true },
              { text: '100.00%', align: 'end', mono: true },
            ],
          ],
        },
        ...(c.ingredients.length > 0
          ? [
              {
                kind: 'table' as const,
                title: 'جدول المواد الخام للطلبية',
                badge: `${c.ingredients.length} مادة`,
                compact: true,
                columns: [
                  { label: '#', width: '30px', align: 'center' as const, mono: true },
                  { label: 'المادة الخام', align: 'start' as const },
                  { label: 'النسبة %', width: '68px', align: 'end' as const, mono: true },
                  { label: 'الكمية (كجم)', width: '84px', align: 'end' as const, mono: true },
                  { label: 'السعر المدخل', width: '108px', align: 'end' as const, mono: true },
                  { label: 'المكافئ/كجم', width: '92px', align: 'end' as const, mono: true },
                  { label: 'التكلفة', width: '102px', align: 'end' as const, mono: true, emphasis: true },
                ],
                rows: c.ingredients.map((r, i) => [
                  { text: String(i + 1), mono: true, align: 'center' as const },
                  { text: r.name, bold: true },
                  { text: `${ctx.fmtNum(r.pct, 2)}%`, mono: true, align: 'end' as const },
                  { text: ctx.fmtNum(r.qtyForOrderKg, 3), mono: true, align: 'end' as const },
                  { text: `${ctx.fmtMoneyText(r.price, curr)} / ${r.priceUnitLabel}`, mono: true, align: 'end' as const },
                  { text: ctx.fmtMoneyText(r.priceEquivPerKg, curr), mono: true, align: 'end' as const },
                  { text: ctx.fmtMoneyText(r.costForOrder, curr), mono: true, align: 'end' as const, bold: true },
                ]),
              },
            ]
          : []),
      ],
      totals: [
        { label: 'تكلفة المواد الخام', value: ctx.fmtMoneyText(c.totalRawCost, curr) },
        { label: 'التشغيل والتغليف', value: ctx.fmtMoneyText(c.totalOperatingAndPack, curr) },
        { label: `الهادر (${ctx.fmtNum(c.wastePct, 1)}%)`, value: ctx.fmtMoneyText(c.wasteCost, curr) },
        { label: `الضريبة (${ctx.fmtNum(c.taxPct, 1)}%)`, value: ctx.fmtMoneyText(c.taxAmount, curr) },
        { label: 'إجمالي التكلفة', value: ctx.fmtMoneyText(c.grandTotalCost, curr), emphasis: true },
        { label: 'إجمالي الإيراد المتوقع', value: ctx.fmtMoneyText(c.totalRevenue, curr), tone: 'info' },
        { label: c.outcome === 'loss' ? 'صافي الخسارة' : 'صافي الربح', value: ctx.fmtMoneyText(c.netProfit, curr), tone: verdictTone },
      ],
      tafqeet: amountToWords(c.grandTotalCost, curr, ctx.locale ?? 'ar'),
      qr: { payload: `BRAVO|COST|${safeCode}|UNIT:${c.unitCost.toFixed(2)}|PRICE:${c.sellingPrice.toFixed(2)}|${curr}`, caption: 'مرجع التسعير' },
      signatures: [
        { role: 'محاسب التكاليف', name: ctx.printedBy },
        { role: 'مدير الإنتاج' },
        { role: 'اعتماد التسعير / الإدارة' },
      ],
    },
    xlsxSheets: [
      {
        name: 'ملخص التكلفة والتسعير',
        title: `دراسة تكلفة وتسعير — ${c.name}${c.code ? ` (${c.code})` : ''}`,
        subtitle: `${ctx.companyName} · الطلبية: ${c.orderSizeLabel} · الصافي: ${c.netUnits} ${c.productUnitLabel} · ${c.cartonsCount} ${c.packUnitLabel}`,
        accentHex: accent,
        currencyCode: curr,
        kpis: [
          { label: 'تكلفة القطعة', value: c.unitCost, format: 'currency' },
          { label: 'سعر البيع', value: c.sellingPrice, format: 'currency' },
          { label: 'إجمالي التكلفة', value: c.grandTotalCost, format: 'currency' },
          { label: 'صافي الربح/الخسارة', value: c.netProfit, format: 'currency', tone: c.outcome === 'loss' ? 'negative' : 'positive' },
          { label: 'الهامش %', value: c.marginPct, format: 'percent', tone: c.outcome === 'loss' ? 'negative' : 'positive' },
        ],
        columns: [
          { header: 'البند', format: 'text', minWidth: 30, total: 'إجمالي التكلفة' },
          { header: 'الفئة', format: 'center', minWidth: 12 },
          { header: 'التكلفة للقطعة', format: 'currency', minWidth: 16, total: 'sum' },
          { header: 'التكلفة للطلبية', format: 'currency', minWidth: 18, total: 'sum' },
          { header: 'النسبة %', format: 'percent', minWidth: 12, total: 'sum' },
        ],
        rows: c.breakdown.map((b) => [
          b.label,
          b.group,
          Number((b.amount / safeDiv).toFixed(4)),
          Number(b.amount.toFixed(2)),
          Number((c.grandTotalCost > 0 ? (b.amount / c.grandTotalCost) * 100 : 0).toFixed(2)),
        ]),
        footerNote: `سعر البيع: ${c.sellingPrice.toFixed(2)} | الإيراد: ${c.totalRevenue.toFixed(2)} | ${c.badgeLabel}: ${c.netProfit.toFixed(2)} | نقطة التعادل: ${Math.round(c.breakEvenUnits)} قطعة`,
      },
      {
        name: 'المواد الخام',
        title: `المواد الخام — ${c.name}`,
        accentHex: '#0284c7',
        currencyCode: curr,
        columns: [
          { header: 'المادة الخام', format: 'text', minWidth: 28, total: 'الإجمالي' },
          { header: 'النسبة %', format: 'percent', total: 'sum' },
          { header: 'الكمية (كجم)', format: 'qty', total: 'sum' },
          { header: 'السعر المدخل', format: 'currency' },
          { header: 'وحدة السعر', format: 'center' },
          { header: 'المكافئ لكل كجم', format: 'currency' },
          { header: 'التكلفة الإجمالية', format: 'currency', total: 'sum' },
        ],
        rows: c.ingredients.map((r) => [
          r.name,
          r.pct,
          r.qtyForOrderKg,
          r.price,
          r.priceUnitLabel,
          r.priceEquivPerKg,
          r.costForOrder,
        ]),
      },
      {
        name: 'مؤشرات الربحية',
        title: `مؤشرات الربحية ونقطة التعادل — ${c.name}`,
        accentHex: accent,
        autoFilter: false,
        columns: [
          { header: 'المؤشر', format: 'text', minWidth: 28 },
          { header: 'القيمة', format: 'text', minWidth: 20 },
        ],
        rows: [
          ['المنتج / التركيبة', c.name],
          ['الكود', c.code || '—'],
          ['حجم الطلبية', c.orderSizeLabel],
          ['إجمالي الوزن (كجم)', { value: c.totalOrderKg, format: 'qty' }],
          ['عدد القطع الصافي', { value: c.netUnits, format: 'integer' }],
          ['عدد الكراتين', { value: c.cartonsCount, format: 'integer' }],
          ['تكلفة المواد الخام', { value: c.totalRawCost, format: 'currency' }],
          ['التشغيل والتغليف', { value: c.totalOperatingAndPack, format: 'currency' }],
          [`الهادر (${c.wastePct}%)`, { value: c.wasteCost, format: 'currency' }],
          [`الضريبة (${c.taxPct}%)`, { value: c.taxAmount, format: 'currency' }],
          ['إجمالي التكلفة', { value: c.grandTotalCost, format: 'currency', tone: 'bold' }],
          ['تكلفة القطعة', { value: c.unitCost, format: 'currency', tone: 'bold' }],
          ['سعر البيع للقطعة', { value: c.sellingPrice, format: 'currency' }],
          ['إجمالي الإيراد', { value: c.totalRevenue, format: 'currency' }],
          ['ربح / خسارة القطعة', { value: c.unitProfit, format: 'currency', tone: c.outcome === 'loss' ? 'negative' : 'positive' }],
          ['صافي الربح / الخسارة', { value: c.netProfit, format: 'currency', tone: c.outcome === 'loss' ? 'negative' : 'positive' }],
          ['هامش الربح %', { value: c.marginPct, format: 'percent' }],
          ['نقطة التعادل (قطعة)', { value: Math.round(c.breakEvenUnits), format: 'integer' }],
        ],
      },
    ],
    csv: {
      headers: ['البند', 'الفئة', 'التكلفة للقطعة', 'التكلفة للطلبية', 'النسبة %'],
      rows: [
        ...c.breakdown.map((b) => [
          b.label,
          b.group,
          (b.amount / safeDiv).toFixed(2),
          b.amount.toFixed(2),
          (c.grandTotalCost > 0 ? (b.amount / c.grandTotalCost) * 100 : 0).toFixed(2),
        ]),
        ['إجمالي التكلفة', 'إجمالي', c.unitCost.toFixed(2), c.grandTotalCost.toFixed(2), '100.00'],
        ['إجمالي الإيراد', 'إيراد', c.sellingPrice.toFixed(2), c.totalRevenue.toFixed(2), ''],
        [c.badgeLabel, 'نتيجة', c.unitProfit.toFixed(2), c.netProfit.toFixed(2), `${c.marginPct.toFixed(2)}%`],
      ],
    },
  };
}

// ---------------------------------------------------------------------------
// 9. Accounting: Single Journal Voucher & Complete Financial Pack
// ---------------------------------------------------------------------------

export interface JournalVoucherInput {
  entry_no: string;
  entry_date: string;
  description: string;
  doc_type: string;
  status: string;
  total_debit: string;
  total_credit: string;
  created_by: string;
  lines: Array<{ account_code: string; account_name_ar: string; debit: string; credit: string }>;
}

export function buildJournalVoucherBundle(j: JournalVoucherInput, ctx: PrintContextMeta): PrintBundle {
  const curr = ctx.currencyCode || 'EGP';
  const st = statusInfo(j.status);
  const dr = numVal(j.total_debit);
  const cr = numVal(j.total_credit);
  const balanced = Math.abs(dr - cr) < 0.01;

  return {
    doc: {
      fileName: `BRAVO_JV_${j.entry_no}`,
      docBadge: 'سند قيد يومية',
      docBadgeEn: 'JOURNAL VOUCHER',
      title: `قيد يومية رقم ${j.entry_no}`,
      subtitle: j.description || 'قيد محاسبي مزدوج',
      docNo: j.entry_no,
      docDate: fmtDateShort(j.entry_date),
      statusLabel: st.ar,
      statusTone: st.tone,
      companyName: ctx.companyName,
      tenantSlug: ctx.tenantSlug,
      departmentLabel: ctx.departmentLabel,
      currencyCode: curr,
      accentHex: '#4f46e5',
      locale: ctx.locale ?? 'ar',
      defaultPaper: 'a4-portrait',
      allowedPapers: ['a4-portrait', 'a5-portrait'],
      defaultStamp: st.stamp ?? '',
      printedBy: ctx.printedBy,
      meta: [
        { label: 'نوع المستند', value: j.doc_type || 'manual', mono: true },
        { label: 'أُنشئ بواسطة', value: j.created_by || '—' },
        { label: 'التوازن', value: balanced ? 'متوازن ✓' : 'غير متوازن ✗', tone: balanced ? 'positive' : 'negative' },
      ],
      sections: [
        {
          kind: 'table',
          title: 'سطور القيد المحاسبي (القيد المزدوج)',
          badge: `${j.lines.length} سطر`,
          columns: [
            { label: '#', width: '34px', align: 'center', mono: true },
            { label: 'رقم الحساب', width: '96px', align: 'center', mono: true },
            { label: 'اسم الحساب', align: 'start' },
            { label: 'مدين (Debit)', width: '120px', align: 'end', mono: true },
            { label: 'دائن (Credit)', width: '120px', align: 'end', mono: true },
          ],
          rows: j.lines.map((l, i) => [
            { text: String(i + 1), mono: true, align: 'center', tone: 'muted' },
            { text: l.account_code, mono: true, align: 'center', bold: true },
            { text: l.account_name_ar, bold: true },
            { text: numVal(l.debit) > 0 ? ctx.fmtMoneyText(l.debit, curr) : '—', mono: true, align: 'end', tone: numVal(l.debit) > 0 ? 'positive' : 'muted' },
            { text: numVal(l.credit) > 0 ? ctx.fmtMoneyText(l.credit, curr) : '—', mono: true, align: 'end', tone: numVal(l.credit) > 0 ? 'info' : 'muted' },
          ]),
          footerRows: [
            [
              { text: 'إجمالي القيد', colSpan: 3, align: 'start', bold: true },
              { text: ctx.fmtMoneyText(dr, curr), align: 'end', mono: true },
              { text: ctx.fmtMoneyText(cr, curr), align: 'end', mono: true },
            ],
          ],
        },
      ],
      tafqeet: amountToWords(Math.max(dr, cr), curr, ctx.locale ?? 'ar'),
      qr: { payload: `BRAVO|JV|${j.entry_no}|${dr.toFixed(2)}|${curr}`, caption: 'توثيق القيد' },
      signatures: [
        { role: 'المحاسب المُعد', name: j.created_by || ctx.printedBy },
        { role: 'المراجع المالي' },
        { role: 'اعتماد المدير المالي' },
      ],
    },
    xlsxSheets: [
      {
        name: `JV ${j.entry_no}`.slice(0, 31),
        title: `سند قيد يومية — ${j.entry_no}`,
        subtitle: `${ctx.companyName} · ${j.description} · ${fmtDateShort(j.entry_date)}`,
        accentHex: '#4f46e5',
        currencyCode: curr,
        columns: [
          { header: '#', format: 'integer', total: 'الإجمالي' },
          { header: 'رقم الحساب', format: 'center' },
          { header: 'اسم الحساب', format: 'text', minWidth: 28 },
          { header: 'مدين', format: 'currency', total: 'sum' },
          { header: 'دائن', format: 'currency', total: 'sum' },
        ],
        rows: j.lines.map((l, i) => [i + 1, l.account_code, l.account_name_ar, numVal(l.debit), numVal(l.credit)]),
      },
    ],
  };
}

interface AcctBalanceLike {
  code: string;
  name_ar: string;
  account_type?: string;
  total_debit?: string;
  total_credit?: string;
  ending_balance: string;
}

export interface AccountingPackInput {
  activeTab: 'journals' | 'coa' | 'trial' | 'pnl' | 'bs' | 'cf' | 'periods' | 'all';
  accounts: Array<{ code: string; name_ar: string; account_type: string; sum_debit: string; sum_credit: string }>;
  journals: JournalVoucherInput[];
  trialBalance: { lines: AcctBalanceLike[]; totalDebit: string; totalCredit: string; isBalanced: boolean };
  incomeStatement: { revenues: AcctBalanceLike[]; expenses: AcctBalanceLike[]; totalRevenue: string; totalExpenses: string; netIncome: string };
  balanceSheet: {
    assets: AcctBalanceLike[]; liabilities: AcctBalanceLike[]; equity: AcctBalanceLike[];
    currentNetIncome: string; totalAssets: string; totalLiabilities: string; totalEquity: string; totalLiabilitiesAndEquity: string; isBalanced: boolean;
  };
  cashFlow: { totalInflow: string; totalOutflow: string; netCashBalance: string };
}

export function buildAccountingPackBundle(data: AccountingPackInput, ctx: PrintContextMeta): PrintBundle {
  const curr = ctx.currencyCode || 'EGP';
  const today = new Date().toISOString().slice(0, 10);
  const tabNames: Record<string, { ar: string; en: string }> = {
    journals: { ar: 'سجل قيود اليومية', en: 'GENERAL JOURNAL' },
    coa: { ar: 'دليل الحسابات', en: 'CHART OF ACCOUNTS' },
    trial: { ar: 'ميزان المراجعة', en: 'TRIAL BALANCE' },
    pnl: { ar: 'قائمة الدخل (الأرباح والخسائر)', en: 'INCOME STATEMENT (P&L)' },
    bs: { ar: 'الميزانية العمومية', en: 'BALANCE SHEET' },
    cf: { ar: 'قائمة التدفقات النقدية', en: 'CASH FLOW STATEMENT' },
    periods: { ar: 'القوائم المالية الشاملة', en: 'FINANCIAL STATEMENTS' },
    all: { ar: 'الحزمة المالية الشاملة', en: 'COMPLETE FINANCIAL PACK' },
  };
  const mode = data.activeTab === 'periods' ? 'all' : data.activeTab;
  const info = tabNames[mode] ?? tabNames.all;
  const sections: PrintBundle['doc']['sections'] = [];

  const includeAll = mode === 'all';
  if (includeAll || mode === 'trial') {
    sections.push({
      kind: 'table',
      title: `ميزان المراجعة — ${data.trialBalance.isBalanced ? 'متوازن ✓' : 'غير متوازن'}`,
      compact: true,
      columns: [
        { label: 'الكود', width: '78px', align: 'center', mono: true },
        { label: 'اسم الحساب', align: 'start' },
        { label: 'إجمالي مدين', width: '110px', align: 'end', mono: true },
        { label: 'إجمالي دائن', width: '110px', align: 'end', mono: true },
        { label: 'الرصيد الختامي', width: '115px', align: 'end', mono: true, emphasis: true },
      ],
      rows: (data.trialBalance.lines || []).map((l) => [
        { text: l.code, mono: true, align: 'center', bold: true },
        { text: l.name_ar, bold: true },
        { text: ctx.fmtMoneyText(l.total_debit, curr), mono: true, align: 'end' },
        { text: ctx.fmtMoneyText(l.total_credit, curr), mono: true, align: 'end' },
        { text: ctx.fmtMoneyText(l.ending_balance, curr), mono: true, align: 'end', bold: true },
      ]),
      footerRows: [
        [
          { text: 'الإجمالي العام لميزان المراجعة', colSpan: 2, align: 'start', bold: true },
          { text: ctx.fmtMoneyText(data.trialBalance.totalDebit, curr), align: 'end', mono: true },
          { text: ctx.fmtMoneyText(data.trialBalance.totalCredit, curr), align: 'end', mono: true },
          { text: data.trialBalance.isBalanced ? 'متوازن ✓' : 'فارق!', align: 'center', tone: data.trialBalance.isBalanced ? 'positive' : 'negative' },
        ],
      ],
    });
  }

  if (includeAll || mode === 'pnl') {
    const netInc = numVal(data.incomeStatement.netIncome);
    sections.push({
      kind: 'table',
      title: 'قائمة الدخل (الأرباح والخسائر — P&L)',
      pageBreakBefore: includeAll && sections.length > 0,
      columns: [
        { label: 'الكود', width: '80px', align: 'center', mono: true },
        { label: 'الحساب', align: 'start' },
        { label: 'التصنيف', width: '90px', align: 'center' },
        { label: 'الرصيد', width: '125px', align: 'end', mono: true, emphasis: true },
      ],
      rows: [
        ...(data.incomeStatement.revenues || []).map((r) => [
          { text: r.code, mono: true, align: 'center' as const },
          { text: r.name_ar, bold: true },
          { text: 'إيراد', align: 'center' as const, badge: 'positive' as const },
          { text: ctx.fmtMoneyText(r.ending_balance, curr), mono: true, align: 'end' as const, tone: 'positive' as const },
        ]),
        ...(data.incomeStatement.expenses || []).map((e) => [
          { text: e.code, mono: true, align: 'center' as const },
          { text: e.name_ar, bold: true },
          { text: 'مصروف', align: 'center' as const, badge: 'negative' as const },
          { text: ctx.fmtMoneyText(e.ending_balance, curr), mono: true, align: 'end' as const, tone: 'negative' as const },
        ]),
      ],
      footerRows: [
        [
          { text: 'إجمالي الإيرادات', colSpan: 3, align: 'start' },
          { text: ctx.fmtMoneyText(data.incomeStatement.totalRevenue, curr), align: 'end', mono: true, tone: 'positive' },
        ],
        [
          { text: 'إجمالي المصروفات', colSpan: 3, align: 'start' },
          { text: ctx.fmtMoneyText(data.incomeStatement.totalExpenses, curr), align: 'end', mono: true, tone: 'negative' },
        ],
        [
          { text: netInc >= 0 ? 'صافي الربح' : 'صافي الخسارة', colSpan: 3, align: 'start', bold: true },
          { text: ctx.fmtMoneyText(netInc, curr), align: 'end', mono: true, bold: true, tone: netInc >= 0 ? 'positive' : 'negative' },
        ],
      ],
    });
  }

  if (includeAll || mode === 'bs') {
    sections.push({
      kind: 'table',
      title: `الميزانية العمومية — ${data.balanceSheet.isBalanced ? 'متوازنة ✓' : 'فارق'}`,
      pageBreakBefore: includeAll && sections.length > 0,
      columns: [
        { label: 'الكود', width: '80px', align: 'center', mono: true },
        { label: 'الحساب', align: 'start' },
        { label: 'الفئة', width: '95px', align: 'center' },
        { label: 'الرصيد', width: '125px', align: 'end', mono: true, emphasis: true },
      ],
      rows: [
        ...(data.balanceSheet.assets || []).map((a) => [
          { text: a.code, mono: true, align: 'center' as const },
          { text: a.name_ar, bold: true },
          { text: 'أصول', align: 'center' as const, badge: 'positive' as const },
          { text: ctx.fmtMoneyText(a.ending_balance, curr), mono: true, align: 'end' as const },
        ]),
        ...(data.balanceSheet.liabilities || []).map((l) => [
          { text: l.code, mono: true, align: 'center' as const },
          { text: l.name_ar, bold: true },
          { text: 'التزامات', align: 'center' as const, badge: 'warning' as const },
          { text: ctx.fmtMoneyText(l.ending_balance, curr), mono: true, align: 'end' as const },
        ]),
        ...(data.balanceSheet.equity || []).map((eq) => [
          { text: eq.code, mono: true, align: 'center' as const },
          { text: eq.name_ar, bold: true },
          { text: 'حقوق ملكية', align: 'center' as const, badge: 'info' as const },
          { text: ctx.fmtMoneyText(eq.ending_balance, curr), mono: true, align: 'end' as const },
        ]),
        [
          { text: '—', align: 'center' as const },
          { text: 'صافي ربح/خسارة الفترة الجارية', bold: true },
          { text: 'حقوق ملكية', align: 'center' as const, badge: 'info' as const },
          { text: ctx.fmtMoneyText(data.balanceSheet.currentNetIncome, curr), mono: true, align: 'end' as const },
        ],
      ],
      footerRows: [
        [
          { text: 'إجمالي الأصول', colSpan: 3, align: 'start', bold: true },
          { text: ctx.fmtMoneyText(data.balanceSheet.totalAssets, curr), align: 'end', mono: true, tone: 'positive' },
        ],
        [
          { text: 'إجمالي الالتزامات وحقوق الملكية', colSpan: 3, align: 'start', bold: true },
          { text: ctx.fmtMoneyText(data.balanceSheet.totalLiabilitiesAndEquity, curr), align: 'end', mono: true, tone: 'info' },
        ],
      ],
    });
  }

  if (includeAll || mode === 'cf') {
    sections.push({
      kind: 'kv-grid',
      title: 'ملخص التدفقات النقدية (Cash Flow)',
      cols: 3,
      items: [
        { label: 'إجمالي التدفقات الداخلة (Inflow)', value: ctx.fmtMoneyText(data.cashFlow.totalInflow, curr), mono: true, tone: 'positive' },
        { label: 'إجمالي التدفقات الخارجة (Outflow)', value: ctx.fmtMoneyText(data.cashFlow.totalOutflow, curr), mono: true, tone: 'negative' },
        { label: 'صافي الرصيد النقدي', value: ctx.fmtMoneyText(data.cashFlow.netCashBalance, curr), mono: true, tone: 'info' },
      ],
    });
  }

  if (mode === 'coa') {
    sections.push({
      kind: 'table',
      title: 'دليل الحسابات',
      badge: `${data.accounts.length} حساب`,
      compact: true,
      columns: [
        { label: 'الكود', width: '80px', align: 'center', mono: true },
        { label: 'اسم الحساب', align: 'start' },
        { label: 'النوع', width: '92px', align: 'center' },
        { label: 'مدين', width: '105px', align: 'end', mono: true },
        { label: 'دائن', width: '105px', align: 'end', mono: true },
      ],
      rows: data.accounts.map((a) => [
        { text: a.code, mono: true, align: 'center', bold: true },
        { text: a.name_ar, bold: true },
        { text: a.account_type, align: 'center' },
        { text: ctx.fmtMoneyText(a.sum_debit, curr), mono: true, align: 'end' },
        { text: ctx.fmtMoneyText(a.sum_credit, curr), mono: true, align: 'end' },
      ]),
    });
  }

  if (mode === 'journals') {
    sections.push({
      kind: 'table',
      title: 'سجل قيود اليومية العامة',
      badge: `${data.journals.length} قيد`,
      compact: true,
      columns: [
        { label: 'رقم القيد', width: '98px', align: 'center', mono: true },
        { label: 'التاريخ', width: '78px', align: 'center', mono: true },
        { label: 'البيان', align: 'start' },
        { label: 'الحالة', width: '78px', align: 'center' },
        { label: 'مدين', width: '96px', align: 'end', mono: true },
        { label: 'دائن', width: '96px', align: 'end', mono: true },
      ],
      rows: data.journals.map((j) => [
        { text: j.entry_no, mono: true, align: 'center', bold: true },
        { text: String(j.entry_date).slice(0, 10), mono: true, align: 'center' },
        { text: j.description, sub: (j.lines || []).map((l) => `${l.account_code} ${l.account_name_ar}`).slice(0, 3).join(' · ') },
        { text: statusInfo(j.status).ar, align: 'center', badge: statusInfo(j.status).tone },
        { text: ctx.fmtMoneyText(j.total_debit, curr), mono: true, align: 'end' },
        { text: ctx.fmtMoneyText(j.total_credit, curr), mono: true, align: 'end' },
      ]),
    });
  }

  const xlsxSheets: ExcelSheetDef[] = [
    {
      name: 'ميزان المراجعة',
      title: `ميزان المراجعة — ${ctx.companyName}`,
      subtitle: `تاريخ: ${today} · الحالة: ${data.trialBalance.isBalanced ? 'متوازن ✓' : 'غير متوازن'}`,
      accentHex: '#4f46e5',
      currencyCode: curr,
      columns: [
        { header: 'الكود', format: 'center', total: 'الإجمالي' },
        { header: 'اسم الحساب', format: 'text', minWidth: 28 },
        { header: 'مدين', format: 'currency', total: 'sum' },
        { header: 'دائن', format: 'currency', total: 'sum' },
        { header: 'الرصيد الختامي', format: 'currency' },
      ],
      rows: (data.trialBalance.lines || []).map((l) => [l.code, l.name_ar, numVal(l.total_debit), numVal(l.total_credit), numVal(l.ending_balance)]),
    },
    {
      name: 'الأرباح والخسائر P&L',
      title: `قائمة الدخل — ${ctx.companyName}`,
      subtitle: `صافي الربح: ${numVal(data.incomeStatement.netIncome).toFixed(2)} ${curr}`,
      accentHex: '#059669',
      currencyCode: curr,
      columns: [
        { header: 'الكود', format: 'center' },
        { header: 'الحساب', format: 'text', minWidth: 28 },
        { header: 'التصنيف', format: 'center' },
        { header: 'الرصيد', format: 'currency', total: 'sum' },
      ],
      rows: [
        ...(data.incomeStatement.revenues || []).map((r) => [r.code, r.name_ar, 'إيراد', { value: numVal(r.ending_balance), tone: 'positive' as const }]),
        ...(data.incomeStatement.expenses || []).map((e) => [e.code, e.name_ar, 'مصروف', { value: numVal(e.ending_balance), tone: 'negative' as const }]),
      ],
    },
    {
      name: 'الميزانية العمومية',
      title: `الميزانية العمومية — ${ctx.companyName}`,
      subtitle: `الأصول: ${numVal(data.balanceSheet.totalAssets).toFixed(2)} | الالتزامات والملكية: ${numVal(data.balanceSheet.totalLiabilitiesAndEquity).toFixed(2)}`,
      accentHex: '#0284c7',
      currencyCode: curr,
      columns: [
        { header: 'الكود', format: 'center' },
        { header: 'الحساب', format: 'text', minWidth: 28 },
        { header: 'الفئة', format: 'center' },
        { header: 'الرصيد', format: 'currency' },
      ],
      rows: [
        ...(data.balanceSheet.assets || []).map((a) => [a.code, a.name_ar, 'أصول', numVal(a.ending_balance)]),
        ...(data.balanceSheet.liabilities || []).map((l) => [l.code, l.name_ar, 'التزامات', numVal(l.ending_balance)]),
        ...(data.balanceSheet.equity || []).map((eq) => [eq.code, eq.name_ar, 'حقوق ملكية', numVal(eq.ending_balance)]),
        ['—', 'صافي ربح الفترة الجارية', 'حقوق ملكية', numVal(data.balanceSheet.currentNetIncome)],
      ],
    },
    {
      name: 'قيود اليومية',
      title: `دفتر اليومية العامة — ${ctx.companyName}`,
      accentHex: '#4f46e5',
      currencyCode: curr,
      columns: [
        { header: 'رقم القيد', format: 'center', total: 'الإجمالي' },
        { header: 'التاريخ', format: 'date' },
        { header: 'البيان', format: 'text', minWidth: 34 },
        { header: 'النوع', format: 'center' },
        { header: 'الحالة', format: 'center' },
        { header: 'مدين', format: 'currency', total: 'sum' },
        { header: 'دائن', format: 'currency', total: 'sum' },
      ],
      rows: data.journals.map((j) => [j.entry_no, String(j.entry_date).slice(0, 10), j.description, j.doc_type, statusInfo(j.status).ar, numVal(j.total_debit), numVal(j.total_credit)]),
    },
    {
      name: 'دليل الحسابات',
      title: `دليل الحسابات — ${ctx.companyName}`,
      accentHex: '#334155',
      currencyCode: curr,
      columns: [
        { header: 'الكود', format: 'center' },
        { header: 'اسم الحساب', format: 'text', minWidth: 28 },
        { header: 'النوع', format: 'center' },
        { header: 'مدين', format: 'currency', total: 'sum' },
        { header: 'دائن', format: 'currency', total: 'sum' },
      ],
      rows: data.accounts.map((a) => [a.code, a.name_ar, a.account_type, numVal(a.sum_debit), numVal(a.sum_credit)]),
    },
    {
      name: 'التدفقات النقدية',
      title: `التدفقات النقدية — ${ctx.companyName}`,
      accentHex: '#0d9488',
      currencyCode: curr,
      autoFilter: false,
      columns: [
        { header: 'البند', format: 'text', minWidth: 28 },
        { header: 'المبلغ', format: 'currency' },
      ],
      rows: [
        ['إجمالي التدفقات الداخلة', { value: numVal(data.cashFlow.totalInflow), tone: 'positive' }],
        ['إجمالي التدفقات الخارجة', { value: numVal(data.cashFlow.totalOutflow), tone: 'negative' }],
        ['صافي الرصيد النقدي', { value: numVal(data.cashFlow.netCashBalance), tone: 'bold' }],
      ],
    },
  ];

  return {
    doc: {
      fileName: `BRAVO_Accounting_${mode}_${today}`,
      docBadge: info.ar,
      docBadgeEn: info.en,
      title: `${info.ar} — ${ctx.companyName}`,
      subtitle: `تاريخ التقرير: ${today} · العملة: ${curr}`,
      docDate: today,
      companyName: ctx.companyName,
      tenantSlug: ctx.tenantSlug,
      departmentLabel: ctx.departmentLabel,
      currencyCode: curr,
      accentHex: '#4f46e5',
      locale: ctx.locale ?? 'ar',
      defaultPaper: 'a4-portrait',
      allowedPapers: ['a4-portrait', 'a4-landscape'],
      printedBy: ctx.printedBy,
      kpis: [
        { label: 'إجمالي الإيرادات', value: ctx.fmtMoneyText(data.incomeStatement.totalRevenue, curr), tone: 'positive' },
        { label: 'صافي الربح', value: ctx.fmtMoneyText(data.incomeStatement.netIncome, curr), tone: numVal(data.incomeStatement.netIncome) >= 0 ? 'positive' : 'negative' },
        { label: 'إجمالي الأصول', value: ctx.fmtMoneyText(data.balanceSheet.totalAssets, curr), tone: 'info' },
        { label: 'صافي النقدية', value: ctx.fmtMoneyText(data.cashFlow.netCashBalance, curr), tone: 'accent' },
      ],
      sections,
      signatures: [
        { role: 'المحاسب العام', name: ctx.printedBy },
        { role: 'المدير المالي' },
        { role: 'المدقق / الإدارة العليا' },
      ],
    },
    xlsxSheets,
  };
}

// ---------------------------------------------------------------------------
// 10. Reports Suite Executive Pack
// ---------------------------------------------------------------------------

export interface ReportsSuiteInput {
  productProfit: Array<{ code: string; name_ar: string; department: string; qty_sold: string; total_revenue: string; avg_cost: string; margin_pct: string; total_profit: string }>;
  rawConsumed: Array<{ code: string; name_ar: string; uom_code: string; total_qty: string; total_cost: string }>;
  moVariance: Array<{ order_no: string; formula_name_ar: string; department: string; plannedTotal: string; actualTotal: string; varianceAmount: string; variancePct: string; status: string }>;
  taxSummary: { outputVat: string; inputVat: string; netVatPayable: string };
}

export function buildReportsSuiteBundle(data: ReportsSuiteInput, ctx: PrintContextMeta): PrintBundle {
  const curr = ctx.currencyCode || 'EGP';
  const today = new Date().toISOString().slice(0, 10);
  const unitFn = (u: string) => (ctx.fmtUnit ? ctx.fmtUnit(u) : u);
  const totRev = (data.productProfit || []).reduce((a, r) => a + numVal(r.total_revenue), 0);
  const totProf = (data.productProfit || []).reduce((a, r) => a + numVal(r.total_profit), 0);

  return {
    doc: {
      fileName: `BRAVO_Executive_Report_${today}`,
      docBadge: 'التقرير الإداري الشامل',
      docBadgeEn: 'EXECUTIVE ANALYTICS REPORT',
      title: `تقرير الربحية واستهلاك الخامات والانحرافات والضرائب`,
      subtitle: `${ctx.companyName}${ctx.departmentLabel ? ` · ${ctx.departmentLabel}` : ''} · ${today}`,
      docDate: today,
      companyName: ctx.companyName,
      tenantSlug: ctx.tenantSlug,
      departmentLabel: ctx.departmentLabel,
      currencyCode: curr,
      accentHex: '#0284c7',
      locale: ctx.locale ?? 'ar',
      defaultPaper: 'a4-landscape',
      allowedPapers: ['a4-landscape', 'a4-portrait'],
      printedBy: ctx.printedBy,
      kpis: [
        { label: 'إجمالي إيراد المنتجات', value: ctx.fmtMoneyText(totRev, curr), tone: 'info' },
        { label: 'إجمالي صافي الربح', value: ctx.fmtMoneyText(totProf, curr), tone: 'positive' },
        { label: 'ضريبة المخرجات (VAT)', value: ctx.fmtMoneyText(data.taxSummary?.outputVat, curr), tone: 'info' },
        { label: 'ضريبة المدخلات (VAT)', value: ctx.fmtMoneyText(data.taxSummary?.inputVat, curr), tone: 'positive' },
        { label: 'صافي VAT المستحقة', value: ctx.fmtMoneyText(data.taxSummary?.netVatPayable, curr), tone: 'warning' },
      ],
      sections: [
        {
          kind: 'table',
          title: 'ربحية المنتجات والأقسام',
          badge: `${data.productProfit?.length ?? 0} منتج`,
          compact: true,
          columns: [
            { label: 'الكود', width: '80px', align: 'center', mono: true },
            { label: 'المنتج', align: 'start' },
            { label: 'القسم', width: '110px', align: 'center' },
            { label: 'المباع', width: '70px', align: 'end', mono: true },
            { label: 'متوسط التكلفة', width: '98px', align: 'end', mono: true },
            { label: 'الإيراد', width: '105px', align: 'end', mono: true },
            { label: 'الهامش %', width: '74px', align: 'end', mono: true },
            { label: 'صافي الربح', width: '110px', align: 'end', mono: true, emphasis: true },
          ],
          rows: (data.productProfit || []).map((p) => [
            { text: p.code, mono: true, align: 'center', bold: true },
            { text: p.name_ar, bold: true },
            { text: deptLabel(p.department), align: 'center' },
            { text: ctx.fmtNum(p.qty_sold, 0), mono: true, align: 'end' },
            { text: ctx.fmtMoneyText(p.avg_cost, curr), mono: true, align: 'end' },
            { text: ctx.fmtMoneyText(p.total_revenue, curr), mono: true, align: 'end' },
            { text: `${ctx.fmtNum(p.margin_pct, 1)}%`, mono: true, align: 'end' },
            { text: ctx.fmtMoneyText(p.total_profit, curr), mono: true, align: 'end', bold: true, tone: numVal(p.total_profit) >= 0 ? 'positive' : 'negative' },
          ]),
          footerRows: [
            [
              { text: 'الإجمالي', colSpan: 5, align: 'start', bold: true },
              { text: ctx.fmtMoneyText(totRev, curr), align: 'end', mono: true },
              { text: `${ctx.fmtNum(totRev > 0 ? (totProf / totRev) * 100 : 0, 1)}%`, align: 'end', mono: true },
              { text: ctx.fmtMoneyText(totProf, curr), align: 'end', mono: true, tone: 'positive' },
            ],
          ],
        },
        {
          kind: 'table',
          title: 'استهلاك المواد الخام في التصنيع',
          badge: `${data.rawConsumed?.length ?? 0} مادة`,
          compact: true,
          columns: [
            { label: 'الكود', width: '85px', align: 'center', mono: true },
            { label: 'المادة الخام', align: 'start' },
            { label: 'الكمية المستهلكة', width: '125px', align: 'end', mono: true },
            { label: 'إجمالي التكلفة', width: '125px', align: 'end', mono: true, emphasis: true },
          ],
          rows: (data.rawConsumed || []).map((r) => [
            { text: r.code, mono: true, align: 'center' },
            { text: r.name_ar, bold: true },
            { text: `${ctx.fmtNum(r.total_qty, 2)} ${unitFn(r.uom_code)}`, mono: true, align: 'end' },
            { text: ctx.fmtMoneyText(r.total_cost, curr), mono: true, align: 'end', bold: true },
          ]),
        },
        {
          kind: 'table',
          title: 'انحراف تكاليف التصنيع (المخطط مقابل الفعلي)',
          badge: `${data.moVariance?.length ?? 0} أمر`,
          compact: true,
          columns: [
            { label: 'رقم الأمر', width: '95px', align: 'center', mono: true },
            { label: 'التركيبة', align: 'start' },
            { label: 'المخطط', width: '105px', align: 'end', mono: true },
            { label: 'الفعلي', width: '105px', align: 'end', mono: true },
            { label: 'الانحراف', width: '115px', align: 'end', mono: true, emphasis: true },
            { label: 'الحالة', width: '86px', align: 'center' },
          ],
          rows: (data.moVariance || []).map((m) => [
            { text: m.order_no, mono: true, align: 'center', bold: true },
            { text: m.formula_name_ar, bold: true },
            { text: ctx.fmtMoneyText(m.plannedTotal, curr), mono: true, align: 'end' },
            { text: ctx.fmtMoneyText(m.actualTotal, curr), mono: true, align: 'end' },
            { text: `${ctx.fmtMoneyText(m.varianceAmount, curr)} (${m.variancePct}%)`, mono: true, align: 'end', tone: numVal(m.varianceAmount) > 0 ? 'negative' : 'positive' },
            { text: statusInfo(m.status).ar, align: 'center', badge: statusInfo(m.status).tone },
          ]),
        },
      ],
      signatures: [
        { role: 'إعداد التقارير', name: ctx.printedBy },
        { role: 'المدير المالي' },
        { role: 'المدير التنفيذي' },
      ],
    },
    xlsxSheets: [
      {
        name: 'ملخص الضرائب VAT',
        title: `ملخص ضريبة القيمة المضافة — ${ctx.companyName}`,
        subtitle: `تاريخ التقرير: ${today}`,
        accentHex: '#0284c7',
        currencyCode: curr,
        autoFilter: false,
        columns: [
          { header: 'البند الضريبي', format: 'text', minWidth: 30 },
          { header: 'المبلغ', format: 'currency' },
        ],
        rows: [
          ['ضريبة المخرجات (VAT مبيعات)', numVal(data.taxSummary?.outputVat)],
          ['ضريبة المدخلات (VAT مشتريات)', numVal(data.taxSummary?.inputVat)],
          ['صافي الضريبة المستحقة', { value: numVal(data.taxSummary?.netVatPayable), tone: 'bold' }],
        ],
      },
      {
        name: 'ربحية المنتجات',
        title: 'ربحية المنتجات والأقسام',
        accentHex: '#059669',
        currencyCode: curr,
        columns: [
          { header: 'الكود', format: 'center', total: 'الإجمالي' },
          { header: 'المنتج', format: 'text', minWidth: 26 },
          { header: 'القسم', format: 'center' },
          { header: 'المباع', format: 'qty', total: 'sum' },
          { header: 'متوسط التكلفة', format: 'currency' },
          { header: 'الإيراد', format: 'currency', total: 'sum' },
          { header: 'الهامش %', format: 'percent' },
          { header: 'صافي الربح', format: 'currency', total: 'sum' },
        ],
        rows: (data.productProfit || []).map((p) => [
          p.code,
          p.name_ar,
          deptLabel(p.department),
          numVal(p.qty_sold),
          numVal(p.avg_cost),
          numVal(p.total_revenue),
          numVal(p.margin_pct),
          { value: numVal(p.total_profit), tone: numVal(p.total_profit) >= 0 ? 'positive' : 'negative' },
        ]),
      },
      {
        name: 'استهلاك الخامات',
        title: 'استهلاك المواد الخام في التصنيع',
        accentHex: '#d97706',
        currencyCode: curr,
        columns: [
          { header: 'الكود', format: 'center', total: 'الإجمالي' },
          { header: 'المادة الخام', format: 'text', minWidth: 26 },
          { header: 'الوحدة', format: 'center' },
          { header: 'المستهلك', format: 'qty', total: 'sum' },
          { header: 'التكلفة', format: 'currency', total: 'sum' },
        ],
        rows: (data.rawConsumed || []).map((r) => [r.code, r.name_ar, unitFn(r.uom_code), numVal(r.total_qty), numVal(r.total_cost)]),
      },
      {
        name: 'انحراف التصنيع',
        title: 'انحراف تكاليف التصنيع (المخطط مقابل الفعلي)',
        accentHex: '#2563eb',
        currencyCode: curr,
        columns: [
          { header: 'رقم الأمر', format: 'center', total: 'الإجمالي' },
          { header: 'التركيبة', format: 'text', minWidth: 24 },
          { header: 'القسم', format: 'center' },
          { header: 'المخطط', format: 'currency', total: 'sum' },
          { header: 'الفعلي', format: 'currency', total: 'sum' },
          { header: 'الانحراف', format: 'currency', total: 'sum' },
          { header: 'نسبة الانحراف %', format: 'percent' },
          { header: 'الحالة', format: 'center' },
        ],
        rows: (data.moVariance || []).map((m) => [
          m.order_no,
          m.formula_name_ar,
          deptLabel(m.department),
          numVal(m.plannedTotal),
          numVal(m.actualTotal),
          numVal(m.varianceAmount),
          numVal(m.variancePct),
          statusInfo(m.status).ar,
        ]),
      },
    ],
  };
}

// ---------------------------------------------------------------------------
// 11. Generic DataTable Printable PDF + Excel (.xlsx) + CSV Builder
// ---------------------------------------------------------------------------

export function buildGenericTableBundle(input: {
  title: string;
  subtitle?: string;
  headers: string[];
  rows: (string | number)[][];
  accentHex?: string;
  ctx: PrintContextMeta;
}): PrintBundle {
  const today = new Date().toISOString().slice(0, 10);
  const colCount = input.headers.length;
  const isWide = colCount >= 6;
  const numericCols = input.headers.map((_, ci) => {
    const sample = input.rows.map((r) => r[ci]).filter((v) => v !== '' && v !== '—');
    return sample.length > 0 && sample.every((v) => typeof v === 'number' || /^[+-]?\d[\d,.]*$/.test(String(v).trim()));
  });

  return {
    doc: {
      fileName: `BRAVO_${input.title}_${today}`,
      docBadge: 'تقرير جدولي',
      docBadgeEn: 'DATA REPORT',
      title: input.title,
      subtitle: input.subtitle || `عدد السجلات: ${input.rows.length} · تاريخ الطباعة: ${today}`,
      docDate: today,
      companyName: input.ctx.companyName,
      tenantSlug: input.ctx.tenantSlug,
      departmentLabel: input.ctx.departmentLabel,
      currencyCode: input.ctx.currencyCode,
      accentHex: input.accentHex || '#0284c7',
      locale: input.ctx.locale ?? 'ar',
      defaultPaper: isWide ? 'a4-landscape' : 'a4-portrait',
      allowedPapers: ['a4-portrait', 'a4-landscape', 'a5-portrait'],
      printedBy: input.ctx.printedBy,
      sections: [
        {
          kind: 'table',
          title: input.title,
          badge: `${input.rows.length} سجل`,
          compact: colCount >= 7,
          columns: [
            { label: '#', width: '32px', align: 'center', mono: true },
            ...input.headers.map((h, ci) => ({
              label: h,
              align: (numericCols[ci] ? 'end' : 'start') as 'start' | 'end',
              mono: numericCols[ci],
            })),
          ],
          rows: input.rows.map((r, ri) => [
            { text: String(ri + 1), mono: true, align: 'center', tone: 'muted' },
            ...r.map((cell, ci) => ({
              text: String(cell ?? ''),
              mono: numericCols[ci],
              align: (numericCols[ci] ? 'end' : 'start') as 'start' | 'end',
            })),
          ]),
        },
      ],
      signatures: [{ role: 'أعدّه', name: input.ctx.printedBy }, { role: 'اعتماد المسؤول' }],
    },
    xlsxSheets: [
      {
        name: input.title.slice(0, 31),
        title: input.title,
        subtitle: `${input.ctx.companyName} · ${today} · ${input.rows.length} سجل`,
        accentHex: input.accentHex || '#0284c7',
        currencyCode: input.ctx.currencyCode,
        columns: input.headers.map((h, ci) => ({
          header: h,
          format: numericCols[ci] ? 'number' : 'text',
        })),
        rows: input.rows.map((r, _ri) =>
          r.map((cell, ci) => {
            if (typeof cell === 'number') return cell;
            if (numericCols[ci]) {
              const cleaned = Number(String(cell).replace(/,/g, '').trim());
              if (Number.isFinite(cleaned)) return cleaned;
            }
            return String(cell ?? '');
          })
        ),
      },
    ],
    csv: {
      headers: input.headers,
      rows: input.rows,
    },
  };
}
