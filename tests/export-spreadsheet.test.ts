import { describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildSafeUtf8Csv, buildXlsxWorkbook, crc32 } from '../packages/core/src/spreadsheet';
import { amountToWords } from '../apps/web/src/lib/tafqeet';
import {
  DEFAULT_PRINT_PROFILE,
  buildZatcaTlvBase64,
  renderPrintableDocumentHtml,
  renderQrSvgMarkup,
  type PrintProfile,
} from '../apps/web/src/lib/print-engine';
import {
  buildAccountingPackBundle,
  buildCostingSheetBundle,
  buildFormulationBatchBundle,
  buildGenericTableBundle,
  buildInvoiceBundle,
  buildJournalVoucherBundle,
  buildManufacturingOrderBundle,
  buildPartnerStatementBundle,
  buildPosReceiptBundle,
  buildPurchaseOrderBundle,
  buildQcCertificateBundle,
  buildReportsSuiteBundle,
  type PrintContextMeta,
} from '../apps/web/src/lib/document-templates';

function inspectZipWithPython(bytes: Uint8Array): { entries: string[]; files: Record<string, string> } {
  const dir = mkdtempSync(join(tmpdir(), 'bravo-xlsx-'));
  const filePath = join(dir, 'test.xlsx');
  try {
    writeFileSync(filePath, bytes);
    const out = execFileSync(
      'python3',
      [
        '-c',
        `import json, sys, zipfile
with zipfile.ZipFile(sys.argv[1], 'r') as zf:
    bad = zf.testzip()
    if bad is not None:
        raise RuntimeError(f'Corrupt zip entry: {bad}')
    entries = zf.namelist()
    files = {name: zf.read(name).decode('utf-8') for name in entries}
    print(json.dumps({'entries': entries, 'files': files}))`,
        filePath,
      ],
      { encoding: 'utf-8', maxBuffer: 10 * 1024 * 1024 }
    );
    return JSON.parse(out) as { entries: string[]; files: Record<string, string> };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

function makeCtx(): PrintContextMeta {
  return {
    companyName: 'مصنع برافو إيليت للصناعات',
    tenantSlug: 'bravo-elite',
    printedBy: 'أحمد المدير',
    departmentLabel: 'المنظفات الصناعية',
    currencyCode: 'EGP',
    locale: 'ar',
    fmtMoneyText: (v) => `${Number(v ?? 0).toFixed(2)} ج.م`,
    fmtNum: (v, d = 2) => Number(v ?? 0).toFixed(d),
    fmtUnit: (u) => u || 'قطعة',
  };
}

const SAMPLE_PROFILE: PrintProfile = {
  ...DEFAULT_PRINT_PROFILE,
  companyNameOverride: 'شركة برافو إيليت للمنظفات ومستحضرات التجميل',
  branchName: 'الفرع الرئيسي — 6 أكتوبر',
  taxId: '310122393500003',
  commercialRegister: 'CR-998877',
  address: 'المنطقة الصناعية الثالثة، مدينة 6 أكتوبر، الجيزة',
  phone: '+20 100 555 0199',
  email: 'billing@bravo-elite.com',
  website: 'https://bravo-elite.com',
  bankName: 'البنك التجاري الدولي CIB',
  bankIban: 'EG380010000100000000123456789',
  footerNote: 'البضاعة المباعة ترد وتستبدل خلال 14 يوماً بحالتها الأصلية.',
  showQr: true,
  showTafqeet: true,
  showSignatures: true,
  showBankInfo: true,
  showUnitPrices: true,
  colorMode: 'color',
};

describe('OOXML .xlsx Spreadsheet Engine & Safe CSV', () => {
  it('computes standard IEEE 802.3 CRC-32 checksum', () => {
    const check = crc32(new TextEncoder().encode('123456789'));
    expect(check).toBe(0xcbf43926);
  });

  it('builds a valid multi-sheet RTL OOXML .xlsx passing Python zipfile integrity test', () => {
    const bytes = buildXlsxWorkbook({
      title: 'Bravo Test Workbook',
      company: 'Bravo Elite',
      creator: 'Vitest',
      sheets: [
        {
          name: 'تقييم المخزون / 2027 * [VIP] طويلة جداً جداً',
          title: 'تقرير تقييم المخزون & الأرصدة <الربع الأول>',
          subtitle: 'شركة برافو إيليت · قسم المنظفات',
          currencyCode: 'EGP',
          accentHex: '#059669',
          kpis: [
            { label: 'عدد الأصناف', value: 2, format: 'integer' },
            { label: 'القيمة الإجمالية', value: 4500.5, format: 'currency', tone: 'positive' },
          ],
          columns: [
            { header: 'الكود', format: 'center', total: 'الإجمالي' },
            { header: 'الصنف', format: 'text' },
            { header: 'الكمية', format: 'qty', total: 'sum' },
            { header: 'السعر', format: 'currency', total: 'avg' },
            { header: 'القيمة', format: 'currency', total: 'sum' },
          ],
          rows: [
            ['RM-01', 'حمض سلفونيك "نقي" & مركز <96%>', 100, 30.5, 3050],
            ['RM-02', 'تكسابون N70', 50, 29.01, 1450.5],
          ],
          footerNote: 'تم الإنشاء تلقائياً بواسطة BRAVO ERP 2027',
        },
        {
          name: 'ملخص',
          title: 'ملخص',
          columns: [
            { header: 'البند', format: 'text' },
            { header: 'النسبة', format: 'percent' },
          ],
          rows: [['نسبة التوفر', 0.945]],
          autoFilter: false,
        },
      ],
    });

    // PKZIP local file header signature
    expect(bytes[0]).toBe(0x50);
    expect(bytes[1]).toBe(0x4b);
    expect(bytes[2]).toBe(0x03);
    expect(bytes[3]).toBe(0x04);

    const { entries, files } = inspectZipWithPython(bytes);
    expect(entries).toContain('[Content_Types].xml');
    expect(entries).toContain('_rels/.rels');
    expect(entries).toContain('xl/workbook.xml');
    expect(entries).toContain('xl/_rels/workbook.xml.rels');
    expect(entries).toContain('xl/styles.xml');
    expect(entries).toContain('xl/sharedStrings.xml');
    expect(entries).toContain('xl/worksheets/sheet1.xml');
    expect(entries).toContain('xl/worksheets/sheet2.xml');
    expect(entries).toContain('docProps/core.xml');
    expect(entries).toContain('docProps/app.xml');

    const sheet1 = files['xl/worksheets/sheet1.xml'];
    expect(sheet1).toContain('rightToLeft="1"');
    expect(sheet1).toContain('state="frozen"');
    expect(sheet1).toContain('<autoFilter ');
    expect(sheet1).toContain('<f>SUM(C8:C9)</f>');
    expect(sheet1).toContain('<f>AVERAGE(D8:D9)</f>');
    expect(sheet1).toContain('<f>SUM(E8:E9)</f>');

    const wb = files['xl/workbook.xml'];
    expect(wb).toContain('_xlnm.Print_Titles');
    // Sheet name stripped of invalid characters & truncated to <= 31 chars
    const nameMatch = wb.match(/<sheet name="([^"]+)" sheetId="1"/);
    expect(nameMatch).not.toBeNull();
    expect(nameMatch![1].length).toBeLessThanOrEqual(31);
    expect(nameMatch![1]).not.toMatch(/[\\/?*[\]:]/);

    // XML special chars escaped in sharedStrings
    const sst = files['xl/sharedStrings.xml'];
    expect(sst).toContain('&amp;');
    expect(sst).toContain('&lt;96%&gt;');
  });

  it('produces duplicate-safe sheet names when identical names are passed', () => {
    const bytes = buildXlsxWorkbook({
      sheets: [
        { name: 'تقرير', columns: [{ header: 'أ' }], rows: [['1']] },
        { name: 'تقرير', columns: [{ header: 'أ' }], rows: [['2']] },
      ],
    });
    const { files } = inspectZipWithPython(bytes);
    const names = [...files['xl/workbook.xml'].matchAll(/<sheet name="([^"]+)"/g)].map((m) => m[1]);
    expect(new Set(names).size).toBe(2);
  });

  it('guards CSV against Excel formula injection and emits UTF-8 BOM + CRLF', () => {
    const csv = buildSafeUtf8Csv(
      ['الاسم', 'المعادلة', 'ملاحظة'],
      [
        ['عميل عادي', '=HYPERLINK("http://evil")', 'سطر "مقتبس", مع فاصلة'],
        ['اختبار +', '+cmd|\' /C calc\'!A0', '-1+1'],
        ['اختبار @', '@SUM(A1:A2)', '\t=1'],
        ['رقم سالب صحيح', -125.5, 42],
      ]
    );
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).toContain('\r\n');
    expect(csv).toContain("'=HYPERLINK(");
    expect(csv).toContain("'+cmd|");
    expect(csv).toContain("'-1+1");
    expect(csv).toContain("'@SUM(A1:A2)");
    // Actual JS numeric negative value stays numeric, not prefixed with a quote
    expect(csv).toContain(',-125.5,42');
  });
});

describe('Arabic / English / French Tafqeet (amountToWords)', () => {
  it('converts Arabic EGP amounts including piasters and 3-decimal KWD', () => {
    const egp = amountToWords(1250.75, 'EGP', 'ar');
    expect(egp).toContain('فقط');
    expect(egp).toContain('لا غير');
    expect(egp).toContain('جنيه');
    expect(egp).toContain('قرش');

    const kwd = amountToWords(15.25, 'KWD', 'ar');
    expect(kwd).toContain('دينار');
    expect(kwd).toContain('فلس');

    const zero = amountToWords(0, 'SAR', 'ar');
    expect(zero).toContain('صفر');
    expect(zero).toContain('ريال');
  });

  it('converts English and French currency amounts', () => {
    const en = amountToWords(142.5, 'USD', 'en');
    expect(en.toLowerCase()).toContain('one hundred');
    expect(en.toLowerCase()).toContain('dollar');
    expect(en.toLowerCase()).toContain('cent');

    const fr = amountToWords(250, 'EUR', 'fr');
    expect(fr.toLowerCase()).toContain('euro');
  });
});

describe('ZATCA TLV QR & Isolated HTML5 Print Renderer', () => {
  it('encodes ZATCA Phase 1 TLV tags 1..5 with accurate UTF-8 byte lengths', () => {
    const seller = 'برافو إيليت';
    const vatNo = '310122393500003';
    const ts = '2026-12-05T10:30:00Z';
    const total = '1140.00';
    const vat = '140.00';
    const b64 = buildZatcaTlvBase64({
      sellerName: seller,
      vatNumber: vatNo,
      timestampIso: ts,
      totalWithVat: total,
      vatTotal: vat,
    });
    const raw = Buffer.from(b64, 'base64');

    const decoded: Record<number, string> = {};
    let i = 0;
    while (i < raw.length) {
      const tag = raw[i++];
      const len = raw[i++];
      decoded[tag] = raw.subarray(i, i + len).toString('utf-8');
      i += len;
    }
    expect(decoded[1]).toBe(seller);
    expect(decoded[2]).toBe(vatNo);
    expect(decoded[3]).toBe(ts);
    expect(decoded[4]).toBe(total);
    expect(decoded[5]).toBe(vat);

    const svg = renderQrSvgMarkup(b64, 96);
    expect(svg).toContain('<svg');
    expect(svg).toMatch(/<(rect|path)\b/);
  });

  it('renders isolated standalone HTML for A4, A5, and thermal paper formats + escapes XSS', () => {
    const ctx = makeCtx();
    const invBundle = buildInvoiceBundle(
      {
        invoice_no: 'INV-2026-0001',
        invoice_type: 'sales_invoice',
        status: 'paid',
        partner_name: 'عميل <script>alert(1)</script> VIP',
        issued_at: '2026-12-05T12:00:00Z',
        due_date: '2027-01-04',
        currency_code: 'EGP',
        subtotal: '1000',
        discount: '50',
        tax_pct: '14',
        tax_amount: '133',
        total: '1083',
        paid_amount: '1083',
        items: [
          { description: 'شامبو أرجان 500 مل', qty: 10, uom_code: 'pcs', unit_price: 60, line_total: 600 },
          { description: 'بلسم كيراتين 500 مل', qty: 8, uom_code: 'pcs', unit_price: 50, line_total: 400 },
        ],
      },
      ctx
    );

    const a4Html = renderPrintableDocumentHtml(invBundle.doc, {
      paper: 'a4-portrait',
      profile: SAMPLE_PROFILE,
      stamp: 'paid',
    });
    expect(a4Html.toLowerCase()).toContain('<!doctype html>');
    expect(a4Html).toContain('dir="rtl"');
    expect(a4Html).toContain('@page');
    expect(a4Html).toContain('A4');
    expect(a4Html).not.toContain('<script>alert(1)</script>');
    expect(a4Html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(a4Html).toContain('<svg');

    const thermalHtml = renderPrintableDocumentHtml(invBundle.doc, {
      paper: 'thermal-80',
      profile: SAMPLE_PROFILE,
    });
    expect(thermalHtml).toContain('80mm');

    const bwHtml = renderPrintableDocumentHtml(invBundle.doc, {
      paper: 'a5-portrait',
      profile: { ...SAMPLE_PROFILE, colorMode: 'bw', showUnitPrices: false },
    });
    expect(bwHtml).toContain('A5');
  });
});

describe('Document Template Builders & Invoice Excel Formula Row Alignment', () => {
  it('aligns invoice line formulas C8*E8 / C9*E9 and SUM(F8:F9) exactly with worksheet rows', () => {
    const bundle = buildInvoiceBundle(
      {
        invoice_no: 'INV-2026-0099',
        invoice_type: 'sales_invoice',
        status: 'unpaid',
        partner_name: 'شركة النيل للتجارة',
        issued_at: '2026-12-05',
        currency_code: 'EGP',
        subtotal: '1000',
        discount: '0',
        tax_pct: '14',
        tax_amount: '140',
        total: '1140',
        paid_amount: '0',
        items: [
          { description: 'منتج أ', qty: 5, uom_code: 'pcs', unit_price: 100, line_total: 500 },
          { description: 'منتج ب', qty: 10, uom_code: 'pcs', unit_price: 50, line_total: 500 },
        ],
      },
      makeCtx()
    );

    expect(bundle.xlsxSheets?.length).toBe(2);
    const bytes = buildXlsxWorkbook({ sheets: bundle.xlsxSheets! });
    const { files } = inspectZipWithPython(bytes);
    const sheet1 = files['xl/worksheets/sheet1.xml'];

    expect(sheet1).toContain('<c r="F8"');
    expect(sheet1).toContain('<f>C8*E8</f>');
    expect(sheet1).toContain('<c r="F9"');
    expect(sheet1).toContain('<f>C9*E9</f>');
    expect(sheet1).toContain('<f>SUM(F8:F9)</f>');
  });

  it('generates valid .xlsx workbooks for all major ERP document bundles', () => {
    const ctx = makeCtx();
    const bundles = [
      buildPosReceiptBundle(
        {
          invoiceNo: 'POS-001',
          method: 'cash',
          subtotal: 200,
          discountPct: 0,
          discountAmt: 0,
          taxPct: 14,
          taxAmt: 28,
          total: 228,
          lines: [{ name: 'عطر عود 100 مل', qty: 1, unitPrice: 200, uomCode: 'pcs' }],
        },
        ctx
      ),
      buildPartnerStatementBundle(
        {
          partner: { code: 'CUS-1', name: 'متجر الأمل', partner_type: 'customer', balance: '500', credit_limit: '10000' },
          invoices: [{ invoice_no: 'INV-1', issued_at: '2026-12-01', total: '1000', paid_amount: '500', status: 'partial' }],
          payments: [{ payment_no: 'PAY-1', payment_date: '2026-12-02', method: 'cash', amount: '500' }],
        },
        ctx
      ),
      buildPurchaseOrderBundle(
        {
          po_no: 'PO-001',
          supplier_name: 'مورد الكيماويات',
          warehouse_name_ar: 'المستودع الرئيسي',
          status: 'approved',
          total: '2500',
          currency_code: 'EGP',
          created_at: '2026-12-05',
          items: [{ item_name_ar: 'جلسرين نباتي', qty: 25, uom_code: 'kg', unit_price: 100, line_total: 2500 }],
        },
        ctx
      ),
      buildManufacturingOrderBundle(
        {
          order: {
            order_no: 'MO-001',
            formula_name_ar: 'سائل جلي ليمون',
            department: 'detergents',
            status: 'in_progress',
            planned_weight_kg: '500',
            planned_total_cost: '7500',
          },
          materials: [{ item_code: 'RM-1', item_name_ar: 'سلفونيك', planned_qty_kg: '50', available_qty: '30', shortage_qty: '20', unit_cost: '40', planned_cost: '2000' }],
          stages: [{ stage_order: 1, stage_name_ar: 'الخلط الرئيسي', status: 'completed', operator_name: 'أحمد' }],
          shortages: [{ itemName: 'سلفونيك', shortageQty: 20, unit: 'kg', required: 50, available: 30 }],
          variance: { plannedTotal: '7500', actualTotal: '7600', varianceAmount: '100', variancePct: '1.3' },
        },
        ctx
      ),
      buildQcCertificateBundle(
        {
          inspection_no: 'QC-001',
          batch_no: 'B-2026-1',
          item_name_ar: 'شامبو أرجان',
          department: 'cosmetics',
          status: 'approved',
          inspector: 'د. سارة',
          inspected_at: '2026-12-05',
          measurements: { ph: '5.5', viscosity: '3200 cP' },
        },
        ctx
      ),
      buildFormulationBatchBundle(
        {
          formula: { code: 'FRM-01', name_ar: 'شامبو عشبي', department: 'cosmetics', current_version: '2', status: 'approved' },
          scaled: {
            targetWeightKg: '100',
            targetWeightGrams: '100000',
            targetVolumeLiters: '98',
            formulaDensityGPerMl: '1.02',
            totalPercentage: '100',
            totalIngredientCost: '4200',
            costPerKg: '42',
            costPerLiter: '42.86',
            ingredients: [
              { additionOrder: 1, phase: 'A', itemCode: 'RM-W', itemName: 'ماء مقطر', percentage: '70', qtyGrams: '70000', qtyKg: '70', qtyMl: '70000', qtyLiters: '70', densityGPerMl: '1', unitCostPerKg: '1', lineCost: '70' },
              { additionOrder: 2, phase: 'B', itemCode: 'RM-S', itemName: 'تكسابون', percentage: '30', qtyGrams: '30000', qtyKg: '30', qtyMl: '28000', qtyLiters: '28', densityGPerMl: '1.07', unitCostPerKg: '137.67', lineCost: '4130' },
            ],
          },
          steps: [{ step_no: 1, title: 'الخلط البارد', instruction: 'أضف التكسابون تدريجياً', stirring_minutes: 20, stirring_rpm: 150, temperature_c: '25', equipment: 'خلاط ستانلس' }],
        },
        ctx
      ),
      buildCostingSheetBundle(
        {
          code: 'CST-01',
          name: 'شامبو أرجان VIP',
          orderSizeLabel: '100 كجم',
          totalOrderKg: 100,
          unitMeasureLabel: '500 مل',
          netUnits: 196,
          cartonsCount: 17,
          productUnitLabel: 'عبوة',
          packUnitLabel: 'كرتونة',
          totalRawCost: 4200,
          totalOperatingAndPack: 1800,
          wastePct: 2,
          wasteCost: 84,
          taxPct: 14,
          taxAmount: 851.76,
          grandTotalCost: 6935.76,
          unitCost: 35.39,
          sellingPrice: 60,
          totalRevenue: 11760,
          unitProfit: 24.61,
          netProfit: 4824.24,
          marginPct: 41.02,
          breakEvenUnits: 116,
          outcome: 'profit',
          badgeLabel: 'مربح',
          breakdown: [{ label: 'الخامات', group: 'خامات', amount: 4200 }],
          ingredients: [{ name: 'ماء مقطر', pct: 70, qtyForOrderKg: 70, price: 1, priceUnitLabel: 'كجم', priceEquivPerKg: 1, costForOrder: 70 }],
        },
        ctx
      ),
      buildJournalVoucherBundle(
        {
          entry_no: 'JV-001',
          entry_date: '2026-12-05',
          description: 'تحصيل فاتورة',
          doc_type: 'payment',
          status: 'posted',
          total_debit: '1000',
          total_credit: '1000',
          created_by: 'النظام',
          lines: [
            { account_code: '1101', account_name_ar: 'الصندوق', debit: '1000', credit: '0' },
            { account_code: '1201', account_name_ar: 'العملاء', debit: '0', credit: '1000' },
          ],
        },
        ctx
      ),
      buildAccountingPackBundle(
        {
          activeTab: 'all',
          accounts: [{ code: '1101', name_ar: 'الصندوق', account_type: 'asset', sum_debit: '1000', sum_credit: '0' }],
          journals: [],
          trialBalance: { lines: [{ code: '1101', name_ar: 'الصندوق', account_type: 'asset', total_debit: '1000', total_credit: '0', ending_balance: '1000' }], totalDebit: '1000', totalCredit: '1000', isBalanced: true },
          incomeStatement: { revenues: [], expenses: [], totalRevenue: '1000', totalExpenses: '400', netIncome: '600' },
          balanceSheet: { assets: [], liabilities: [], equity: [], currentNetIncome: '600', totalAssets: '1000', totalLiabilities: '400', totalEquity: '600', totalLiabilitiesAndEquity: '1000', isBalanced: true },
          cashFlow: { totalInflow: '1000', totalOutflow: '400', netCashBalance: '600' },
        },
        ctx
      ),
      buildReportsSuiteBundle(
        {
          productProfit: [{ code: 'FG-1', name_ar: 'شامبو', department: 'cosmetics', qty_sold: '10', total_revenue: '600', avg_cost: '35', margin_pct: '41.7', total_profit: '250' }],
          rawConsumed: [{ code: 'RM-1', name_ar: 'تكسابون', uom_code: 'kg', total_qty: '30', total_cost: '4130' }],
          moVariance: [{ order_no: 'MO-1', formula_name_ar: 'شامبو', department: 'cosmetics', plannedTotal: '4000', actualTotal: '4130', varianceAmount: '130', variancePct: '3.25', status: 'completed' }],
          taxSummary: { outputVat: '140', inputVat: '70', netVatPayable: '70' },
        },
        ctx
      ),
      buildGenericTableBundle({
        title: 'جدول اختبار',
        headers: ['الكود', 'الاسم', 'القيمة'],
        rows: [['A-1', 'بند أول', 120]],
        ctx,
      }),
    ];

    for (const b of bundles) {
      const html = renderPrintableDocumentHtml(b.doc, { paper: b.doc.defaultPaper || 'a4-portrait', profile: SAMPLE_PROFILE });
      expect(html.toLowerCase()).toContain('<!doctype html>');
      expect(b.xlsxSheets && b.xlsxSheets.length > 0).toBe(true);
      const bytes = buildXlsxWorkbook({ sheets: b.xlsxSheets! });
      const { entries } = inspectZipWithPython(bytes);
      expect(entries).toContain('xl/worksheets/sheet1.xml');
    }
  });
});
