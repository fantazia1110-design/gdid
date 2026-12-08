/**
 * BRAVO ERP 2027 — Isolated Print, Invoice, Thermal Receipt & Vector PDF Document Engine.
 *
 * Prints ONLY the clean, standalone paper document (never a screenshot of the app screen!)
 * via an isolated hidden `<iframe>` with automatic `#bravo-print-host` fallback for iOS/Safari
 * and browser `Ctrl+P` interception. Clones offline `@fontsource` `@font-face` rules so
 * Arabic fonts (Cairo / IBM Plex Sans Arabic / Tajawal / Inter) render crisply offline.
 */

import { buildSafeUtf8Csv, buildXlsxWorkbook, type ExcelSheetDef } from '@bravo/core/client';
import { buildQrSvgPath, generateQrMatrix } from './qr-svg';

export type PaperFormat =
  | 'a4-portrait'
  | 'a4-landscape'
  | 'a5-portrait'
  | 'thermal-80'
  | 'thermal-58';

export type PrintColorMode = 'color' | 'bw';

export type PrintCopyStamp =
  | ''
  | 'original'
  | 'copy'
  | 'draft'
  | 'paid'
  | 'cancelled'
  | 'approved'
  | 'rejected';

export interface PrintProfile {
  companyNameOverride: string;
  branchName: string;
  taxId: string;
  commercialRegister: string;
  address: string;
  phone: string;
  email: string;
  website: string;
  bankName: string;
  bankIban: string;
  footerNote: string;
  thermalFooter: string;
  showQr: boolean;
  showTafqeet: boolean;
  showSignatures: boolean;
  showStampBox: boolean;
  showBankInfo: boolean;
  showNotes: boolean;
  showUnitPrices: boolean;
  colorMode: PrintColorMode;
}

export const DEFAULT_PRINT_PROFILE: PrintProfile = {
  companyNameOverride: '',
  branchName: '',
  taxId: '',
  commercialRegister: '',
  address: '',
  phone: '',
  email: '',
  website: '',
  bankName: '',
  bankIban: '',
  footerNote: 'صدر هذا المستند إلكترونياً من نظام BRAVO ERP 2027 — يُعتمد بدون كشط أو تعديل.',
  thermalFooter: 'شكراً لتعاملكم معنا · نتشرف بخدمتكم دائماً',
  showQr: true,
  showTafqeet: true,
  showSignatures: true,
  showStampBox: true,
  showBankInfo: true,
  showNotes: true,
  showUnitPrices: true,
  colorMode: 'color',
};

const PROFILE_STORAGE_PREFIX = 'bravo_print_profile_v1:';

export function loadPrintProfile(tenantSlug?: string): PrintProfile {
  if (typeof window === 'undefined') return { ...DEFAULT_PRINT_PROFILE };
  try {
    const raw = window.localStorage.getItem(`${PROFILE_STORAGE_PREFIX}${tenantSlug || 'default'}`);
    if (!raw) return { ...DEFAULT_PRINT_PROFILE };
    const parsed = JSON.parse(raw) as Partial<PrintProfile>;
    return { ...DEFAULT_PRINT_PROFILE, ...parsed };
  } catch {
    return { ...DEFAULT_PRINT_PROFILE };
  }
}

export function savePrintProfile(tenantSlug: string | undefined, profile: PrintProfile): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      `${PROFILE_STORAGE_PREFIX}${tenantSlug || 'default'}`,
      JSON.stringify(profile)
    );
  } catch {
    // ignore storage quota / private mode
  }
}

// ---------------------------------------------------------------------------
// ZATCA Phase-1 Compatible TLV Base64 QR Payload + Pure Vector SVG QR
// ---------------------------------------------------------------------------

function concatBytes(parts: Uint8Array[]): Uint8Array {
  const total = parts.reduce((acc, p) => acc + p.length, 0);
  const out = new Uint8Array(total);
  let off = 0;
  for (const p of parts) {
    out.set(p, off);
    off += p.length;
  }
  return out;
}

function bytesToBase64(bytes: Uint8Array): string {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(bytes).toString('base64');
  }
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}

/**
 * Encodes seller/invoice fields using standard ZATCA Tag-Length-Value (TLV) Base64 format.
 * Tag 1: Seller Name, Tag 2: VAT No, Tag 3: Timestamp (ISO-8601), Tag 4: Invoice Total, Tag 5: VAT Total.
 */
export function buildZatcaTlvBase64(input: {
  sellerName: string;
  vatNumber: string;
  timestampIso: string;
  totalWithVat: string;
  vatTotal: string;
}): string {
  const enc = new TextEncoder();
  const field = (tag: number, val: string): Uint8Array => {
    const raw = enc.encode(val).slice(0, 255);
    const out = new Uint8Array(2 + raw.length);
    out[0] = tag;
    out[1] = raw.length;
    out.set(raw, 2);
    return out;
  };
  const payload = concatBytes([
    field(1, (input.sellerName || 'BRAVO ERP').slice(0, 90)),
    field(2, (input.vatNumber || '000000000000000').slice(0, 32)),
    field(3, (input.timestampIso || new Date().toISOString()).slice(0, 32)),
    field(4, Number(input.totalWithVat || 0).toFixed(2)),
    field(5, Number(input.vatTotal || 0).toFixed(2)),
  ]);
  return bytesToBase64(payload);
}

/**
 * Renders a crisp ISO/IEC 18004 vector `<svg>` QR code with mandatory 4-module white quiet zone.
 */
export function renderQrSvgMarkup(payload: string, pxSize = 84, label = 'QR'): string {
  try {
    const trimmed = payload.trim();
    if (!trimmed) return '';
    // Keep within QR v1..v10 byte capacity (~270 UTF-8 bytes)
    const enc = new TextEncoder();
    let safe = trimmed;
    while (enc.encode(safe).length > 260 && safe.length > 10) {
      safe = safe.slice(0, -8);
    }
    const mat = generateQrMatrix(safe);
    const path = buildQrSvgPath(mat);
    const qz = 4; // strict ISO 4-module quiet zone for instant phone scanning
    const vb = mat.size + qz * 2;
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${pxSize}" height="${pxSize}" viewBox="0 0 ${vb} ${vb}" role="img" aria-label="${escHtml(label)}" shape-rendering="crispEdges" style="display:block;background:#ffffff;border:1px solid #cbd5e1;border-radius:4px;"><rect width="${vb}" height="${vb}" fill="#ffffff"/><g transform="translate(${qz},${qz})"><path d="${path}" fill="#000000"/></g></svg>`;
  } catch {
    return '';
  }
}

// ---------------------------------------------------------------------------
// Document AST Types
// ---------------------------------------------------------------------------

export type DocTone = 'default' | 'accent' | 'positive' | 'negative' | 'warning' | 'muted' | 'info';

export interface DocMetaItem {
  label: string;
  value: string;
  mono?: boolean;
  tone?: DocTone;
}

export interface DocPartyCard {
  heading: string;
  name: string;
  lines?: Array<{ label?: string; value: string; mono?: boolean }>;
}

export interface DocKpiItem {
  label: string;
  value: string;
  sub?: string;
  tone?: DocTone;
}

export interface DocTableColumn {
  label: string;
  sub?: string;
  align?: 'start' | 'center' | 'end';
  width?: string;
  mono?: boolean;
  emphasis?: boolean;
  /** Hide column when printing thermal receipts to prevent cramped wrapping. */
  hideOnThermal?: boolean;
  /** Mark as price column so users can toggle `showUnitPrices` (e.g. delivery note mode!). */
  isPrice?: boolean;
}

export interface DocTableCell {
  text: string;
  sub?: string;
  bold?: boolean;
  mono?: boolean;
  badge?: DocTone;
  tone?: DocTone;
  colSpan?: number;
  align?: 'start' | 'center' | 'end';
  checkbox?: boolean;
}

export type DocTableRow = Array<string | number | DocTableCell>;

export type DocSection =
  | {
      kind: 'table';
      title?: string;
      badge?: string;
      columns: DocTableColumn[];
      rows: DocTableRow[];
      footerRows?: DocTableRow[];
      emptyText?: string;
      compact?: boolean;
      pageBreakBefore?: boolean;
    }
  | {
      kind: 'kv-grid';
      title?: string;
      cols?: 2 | 3 | 4;
      items: DocMetaItem[];
      pageBreakBefore?: boolean;
    }
  | {
      kind: 'alert';
      title: string;
      tone: 'warning' | 'negative' | 'positive' | 'info';
      lines: string[];
    }
  | {
      kind: 'text';
      title?: string;
      body: string;
      bullets?: string[];
    }
  | {
      kind: 'verdict';
      title: string;
      statusText: string;
      subText?: string;
      tone: 'positive' | 'negative' | 'warning' | 'info';
    }
  | {
      kind: 'checklist';
      title: string;
      items: Array<{ step: string; title: string; detail?: string; meta?: string; done?: boolean }>;
      pageBreakBefore?: boolean;
    };

export interface DocTotalRow {
  label: string;
  value: string;
  emphasis?: boolean;
  tone?: DocTone;
  sub?: string;
}

export interface PrintableDocument {
  /** Unique filename base (without extension), e.g. `BRAVO_INV-2026-0001`. */
  fileName: string;
  /** Document type badge text, e.g. `فاتورة ضريبية` / `TAX INVOICE`. */
  docBadge: string;
  /** Secondary English/bilingual label shown subtly next to badge. */
  docBadgeEn?: string;
  /** Main document title. */
  title: string;
  /** Subtitle (company department, version, date range). */
  subtitle?: string;
  /** Document reference number (`INV-2026-001`). */
  docNo?: string;
  /** Document date string. */
  docDate?: string;
  /** Status pill text & tone. */
  statusLabel?: string;
  statusTone?: DocTone;
  /** Company display name (overridden by profile.companyNameOverride if set). */
  companyName: string;
  /** Optional tenant slug for loading/saving print profile. */
  tenantSlug?: string;
  /** Optional department label. */
  departmentLabel?: string;
  /** Optional currency code. */
  currencyCode?: string;
  /** Optional subtle accent color hex (exact section color, e.g. `#059669`). */
  accentHex?: string;
  /** Direction / locale. */
  locale?: 'ar' | 'en' | 'fr';
  /** Preferred initial paper format. */
  defaultPaper?: PaperFormat;
  /** Supported paper formats in the studio toolbar. */
  allowedPapers?: PaperFormat[];
  /** Suggested copy stamp (`paid`, `cancelled`, `draft`, etc.). */
  defaultStamp?: PrintCopyStamp;
  /** Optional right/left header metadata lines. */
  meta?: DocMetaItem[];
  /** Party cards (Seller/Buyer, Customer, Supplier, Warehouse). */
  parties?: DocPartyCard[];
  /** KPI executive strip. */
  kpis?: DocKpiItem[];
  /** Ordered body sections. */
  sections: DocSection[];
  /** Totals summary box (for invoices, POs, receipts, costing). */
  totals?: DocTotalRow[];
  /** Amount in words ("التفقيط"). */
  tafqeet?: string;
  /** Notes / terms displayed below totals. */
  notes?: string[];
  /** QR verification code payload + optional caption. */
  qr?: {
    payload: string;
    caption?: string;
    /** Optional ZATCA dynamic inputs so editing Tax ID in preview updates the TLV QR live! */
    zatca?: {
      sellerName: string;
      timestampIso: string;
      totalWithVat: string;
      vatTotal: string;
    };
  };
  /** Signature columns at bottom of A4/A5 documents. */
  signatures?: Array<{ role: string; name?: string }>;
  /** Whether thermal layout should show simplified itemized receipt lines. */
  thermalLines?: Array<{
    name: string;
    qty: string;
    unitPrice?: string;
    total: string;
  }>;
  /** Show unit-price toggle checkbox in preview toolbar (helpful for Delivery Notes!). */
  supportsPriceToggle?: boolean;
  /** Who generated the printout. */
  printedBy?: string;
}

export interface PrintBundle {
  doc: PrintableDocument;
  /** Optional multi-sheet genuine `.xlsx` data exported straight from the Preview Studio. */
  xlsxSheets?: ExcelSheetDef[];
  /** Optional flat UTF-8 BOM CSV export payload. */
  csv?: {
    headers: string[];
    rows: (string | number | boolean | null | undefined)[][];
  };
}

export interface RenderOptions {
  paper: PaperFormat;
  profile: PrintProfile;
  stamp?: PrintCopyStamp;
  /** Inject offline `@fontsource` `@font-face` rules collected from the current window. */
  includeAppFonts?: boolean;
}

export const PAPER_META: Record<
  PaperFormat,
  {
    labelAr: string;
    labelEn: string;
    cssSize: string;
    margin: string;
    previewWidthPx: number;
    minHeightPx: number;
    isThermal: boolean;
  }
> = {
  'a4-portrait': {
    labelAr: 'A4 عمودي',
    labelEn: 'A4 Portrait',
    cssSize: 'A4 portrait',
    margin: '10mm 10mm 13mm 10mm',
    previewWidthPx: 794,
    minHeightPx: 1122,
    isThermal: false,
  },
  'a4-landscape': {
    labelAr: 'A4 أفقي',
    labelEn: 'A4 Landscape',
    cssSize: 'A4 landscape',
    margin: '9mm 9mm 12mm 9mm',
    previewWidthPx: 1122,
    minHeightPx: 794,
    isThermal: false,
  },
  'a5-portrait': {
    labelAr: 'A5 مدمج',
    labelEn: 'A5 Compact',
    cssSize: 'A5 portrait',
    margin: '7mm 7mm 10mm 7mm',
    previewWidthPx: 559,
    minHeightPx: 794,
    isThermal: false,
  },
  'thermal-80': {
    labelAr: 'حراري 80mm',
    labelEn: 'Thermal 80mm',
    cssSize: '80mm auto',
    margin: '2mm',
    previewWidthPx: 304,
    minHeightPx: 420,
    isThermal: true,
  },
  'thermal-58': {
    labelAr: 'حراري 58mm',
    labelEn: 'Thermal 58mm',
    cssSize: '58mm auto',
    margin: '1.5mm',
    previewWidthPx: 224,
    minHeightPx: 360,
    isThermal: true,
  },
};

export const STAMP_LABELS: Record<PrintCopyStamp, { ar: string; en: string; color: string }> = {
  '': { ar: 'بدون ختم', en: 'None', color: '#475569' },
  original: { ar: 'أصل · ORIGINAL', en: 'ORIGINAL', color: '#0369a1' },
  copy: { ar: 'صورة · COPY', en: 'COPY', color: '#475569' },
  draft: { ar: 'مسودة · DRAFT', en: 'DRAFT', color: '#b45309' },
  paid: { ar: 'مدفوعة · PAID', en: 'PAID', color: '#047857' },
  cancelled: { ar: 'ملغاة · CANCELLED', en: 'CANCELLED', color: '#be123c' },
  approved: { ar: 'معتمد · APPROVED', en: 'APPROVED', color: '#047857' },
  rejected: { ar: 'مرفوض · REJECTED', en: 'REJECTED', color: '#be123c' },
};

// ---------------------------------------------------------------------------
// Utilities
// ---------------------------------------------------------------------------

export function escHtml(v: unknown): string {
  return String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function sanitizeFileName(raw: string): string {
  return (
    String(raw || 'BRAVO_Document')
      .replace(/[\\/:*?"<>|]+/g, '-')
      .replace(/\s+/g, '_')
      .replace(/-+/g, '-')
      .replace(/^[_-]+|[_-]+$/g, '')
      .slice(0, 120) || 'BRAVO_Document'
  );
}

function safeHex(hex?: string, fallback = '#0f172a'): string {
  if (!hex) return fallback;
  const t = hex.trim();
  if (/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(t)) return t;
  return fallback;
}

function toneColors(tone: DocTone | undefined, bw: boolean): { fg: string; bg: string; border: string } {
  if (bw) {
    if (tone === 'positive' || tone === 'negative' || tone === 'warning' || tone === 'accent') {
      return { fg: '#000000', bg: '#f1f5f9', border: '#1e293b' };
    }
    return { fg: '#111827', bg: '#f8fafc', border: '#94a3b8' };
  }
  switch (tone) {
    case 'positive':
      return { fg: '#065f46', bg: '#ecfdf5', border: '#10b981' };
    case 'negative':
      return { fg: '#9f1239', bg: '#fff1f2', border: '#f43f5e' };
    case 'warning':
      return { fg: '#92400e', bg: '#fffbeb', border: '#f59e0b' };
    case 'info':
      return { fg: '#075985', bg: '#f0f9ff', border: '#0ea5e9' };
    case 'accent':
      return { fg: '#0f172a', bg: '#f1f5f9', border: '#334155' };
    case 'muted':
      return { fg: '#475569', bg: '#f8fafc', border: '#cbd5e1' };
    default:
      return { fg: '#0f172a', bg: '#ffffff', border: '#cbd5e1' };
  }
}

let cachedFontFaceCss: string | null = null;

/**
 * Extracts loaded offline `@fontsource` `@font-face` declarations from the host page
 * and rewrites relative URLs to absolute URLs so print iframes render crisp offline Arabic fonts.
 */
function collectOfflineFontFaceCss(): string {
  if (typeof window === 'undefined' || typeof document === 'undefined') return '';
  if (cachedFontFaceCss !== null) return cachedFontFaceCss;
  const rules: string[] = [];
  const wanted = /cairo|ibm plex sans arabic|tajawal|inter|jetbrains mono/i;
  try {
    for (const sheet of Array.from(document.styleSheets)) {
      let cssRules: CSSRuleList;
      try {
        cssRules = sheet.cssRules;
      } catch {
        continue;
      }
      const baseHref = sheet.href || window.location.href;
      for (const r of Array.from(cssRules)) {
        if (r.type !== CSSRule.FONT_FACE_RULE) continue;
        const txt = r.cssText;
        if (!wanted.test(txt)) continue;
        const rewritten = txt.replace(/url\((['"]?)([^)'"]+)\1\)/g, (_m, _q, rawUrl: string) => {
          if (/^(data:|https?:|blob:)/i.test(rawUrl)) return `url("${rawUrl}")`;
          try {
            return `url("${new URL(rawUrl, baseHref).href}")`;
          } catch {
            return `url("${rawUrl}")`;
          }
        });
        rules.push(rewritten);
      }
    }
  } catch {
    // ignore stylesheet inspection restrictions
  }
  cachedFontFaceCss = rules.join('\n');
  return cachedFontFaceCss;
}

function nowStamp(locale: 'ar' | 'en' | 'fr'): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  const datePart = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const timePart = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  return locale === 'ar' ? `${datePart} · ${timePart}` : `${datePart} ${timePart}`;
}

function renderLogoMarkSvg(accent: string, bw: boolean): string {
  const c1 = bw ? '#0f172a' : accent;
  const c2 = bw ? '#334155' : '#0f172a';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="38" height="38" viewBox="0 0 40 40" aria-hidden="true" style="display:block;flex-shrink:0;"><defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${escHtml(c1)}"/><stop offset="100%" stop-color="${escHtml(c2)}"/></linearGradient></defs><rect width="40" height="40" rx="9" fill="url(#bg)"/><path d="M12 10h10.5c3.6 0 6 1.9 6 4.9 0 2-1.1 3.5-3 4.2 2.4.7 3.8 2.4 3.8 4.9 0 3.5-2.7 5.8-6.7 5.8H12V10zm5 7.8h4.7c1.4 0 2.2-.7 2.2-1.8 0-1.2-.8-1.8-2.2-1.8H17v3.6zm0 7.9h5.2c1.6 0 2.5-.8 2.5-2.1 0-1.3-.9-2-2.5-2H17v4.1z" fill="#ffffff"/></svg>`;
}

// ---------------------------------------------------------------------------
// Thermal Receipt Renderer (80mm & 58mm)
// ---------------------------------------------------------------------------

function renderThermalBody(doc: PrintableDocument, opts: RenderOptions): string {
  const { profile, paper, stamp } = opts;
  const is58 = paper === 'thermal-58';
  const isAr = (doc.locale ?? 'ar') === 'ar';
  const company = profile.companyNameOverride.trim() || doc.companyName || 'BRAVO ERP';
  const showPrices = !doc.supportsPriceToggle || profile.showUnitPrices;

  const qrPayload = doc.qr?.zatca
    ? buildZatcaTlvBase64({
        sellerName: company,
        vatNumber: profile.taxId || '000000000000000',
        timestampIso: doc.qr.zatca.timestampIso,
        totalWithVat: doc.qr.zatca.totalWithVat,
        vatTotal: doc.qr.zatca.vatTotal,
      })
    : doc.qr?.payload || '';

  const qrSvg = profile.showQr && qrPayload ? renderQrSvgMarkup(qrPayload, is58 ? 108 : 132, 'Receipt QR') : '';

  const stampInfo = stamp ? STAMP_LABELS[stamp] : null;
  const stampHtml =
    stamp && stampInfo
      ? `<div class="th-stamp">${escHtml(isAr ? stampInfo.ar : stampInfo.en)}</div>`
      : '';

  // Use explicit thermalLines OR fall back to the first table section
  let itemsHtml = '';
  if (doc.thermalLines && doc.thermalLines.length > 0) {
    itemsHtml = `
      <table class="th-table">
        <thead>
          <tr>
            <th class="t-start">${isAr ? 'الصنف' : 'Item'}</th>
            <th class="t-center">${isAr ? 'كمية' : 'Qty'}</th>
            ${showPrices && !is58 ? `<th class="t-end">${isAr ? 'سعر' : 'Unit'}</th>` : ''}
            ${showPrices ? `<th class="t-end">${isAr ? 'المبلغ' : 'Total'}</th>` : ''}
          </tr>
        </thead>
        <tbody>
          ${doc.thermalLines
            .map(
              (l) => `<tr>
                <td class="t-start th-item-name">${escHtml(l.name)}${showPrices && is58 && l.unitPrice ? `<div class="th-sub">@ ${escHtml(l.unitPrice)}</div>` : ''}</td>
                <td class="t-center num">${escHtml(l.qty)}</td>
                ${showPrices && !is58 ? `<td class="t-end num">${escHtml(l.unitPrice || '')}</td>` : ''}
                ${showPrices ? `<td class="t-end num b">${escHtml(l.total)}</td>` : ''}
              </tr>`
            )
            .join('')}
        </tbody>
      </table>`;
  } else {
    const firstTable = doc.sections.find((s) => s.kind === 'table');
    if (firstTable && firstTable.kind === 'table') {
      const keepIdx = firstTable.columns
        .map((c, idx) => ({ c, idx }))
        .filter(({ c }) => !c.hideOnThermal && (showPrices || !c.isPrice))
        .slice(0, is58 ? 3 : 4);
      itemsHtml = `
        <table class="th-table">
          <thead>
            <tr>${keepIdx.map(({ c }) => `<th class="t-${c.align || 'start'}">${escHtml(c.label)}</th>`).join('')}</tr>
          </thead>
          <tbody>
            ${firstTable.rows
              .map(
                (r) =>
                  `<tr>${keepIdx
                    .map(({ c, idx }) => {
                      const raw = r[idx];
                      const text = typeof raw === 'object' && raw !== null ? raw.text : String(raw ?? '');
                      return `<td class="t-${c.align || 'start'}${c.mono ? ' num' : ''}">${escHtml(text)}</td>`;
                    })
                    .join('')}</tr>`
              )
              .join('')}
          </tbody>
        </table>`;
    }
  }

  const partyLines = (doc.parties || [])
    .map((p) => `<div class="th-kv"><span>${escHtml(p.heading)}:</span><strong>${escHtml(p.name)}</strong></div>`)
    .join('');

  const metaLines = [
    doc.docNo ? { label: isAr ? 'رقم المستند' : 'Doc #', value: doc.docNo, mono: true } : null,
    doc.docDate ? { label: isAr ? 'التاريخ' : 'Date', value: doc.docDate, mono: true } : null,
    doc.statusLabel ? { label: isAr ? 'الحالة' : 'Status', value: doc.statusLabel } : null,
    ...(doc.meta || []).slice(0, 4),
  ]
    .filter((x): x is DocMetaItem => Boolean(x))
    .map(
      (m) =>
        `<div class="th-kv"><span>${escHtml(m.label)}:</span><strong class="${m.mono ? 'num' : ''}">${escHtml(m.value)}</strong></div>`
    )
    .join('');

  const totalsHtml =
    showPrices && doc.totals && doc.totals.length > 0
      ? `<div class="th-dash"></div>
         <div class="th-totals">
           ${doc.totals
             .map(
               (t) =>
                 `<div class="th-tot-row${t.emphasis ? ' grand' : ''}"><span>${escHtml(t.label)}</span><span class="num">${escHtml(t.value)}</span></div>`
             )
             .join('')}
         </div>`
      : '';

  const tafqeetHtml =
    showPrices && profile.showTafqeet && doc.tafqeet
      ? `<div class="th-tafqeet">${escHtml(doc.tafqeet)}</div>`
      : '';

  const companyDetails = [
    profile.branchName,
    profile.address,
    profile.phone ? `${isAr ? 'هاتف' : 'Tel'}: ${profile.phone}` : '',
    profile.taxId ? `${isAr ? 'الرقم الضريبي' : 'VAT'}: ${profile.taxId}` : '',
    profile.commercialRegister ? `${isAr ? 'س.ت' : 'CR'}: ${profile.commercialRegister}` : '',
  ]
    .filter(Boolean)
    .map((line) => `<div class="th-meta-line">${escHtml(line)}</div>`)
    .join('');

  return `
    <div class="th-sheet ${is58 ? 'th-58' : 'th-80'}">
      <div class="th-head">
        <div class="th-company">${escHtml(company)}</div>
        ${doc.departmentLabel ? `<div class="th-dept">${escHtml(doc.departmentLabel)}</div>` : ''}
        ${companyDetails}
        <div class="th-doc-badge">${escHtml(doc.docBadge)}</div>
        ${stampHtml}
      </div>
      <div class="th-dash"></div>
      <div class="th-block">
        ${metaLines}
        ${partyLines}
      </div>
      <div class="th-dash"></div>
      ${itemsHtml}
      ${totalsHtml}
      ${tafqeetHtml}
      ${
        profile.showNotes && doc.notes && doc.notes.length > 0
          ? `<div class="th-dash"></div><div class="th-notes">${doc.notes.map((n) => `<div>• ${escHtml(n)}</div>`).join('')}</div>`
          : ''
      }
      ${
        qrSvg
          ? `<div class="th-dash"></div>
             <div class="th-qr">
               ${qrSvg}
               <div class="th-qr-cap">${escHtml(doc.qr?.caption || (isAr ? 'رمز التحقق الإلكتروني QR' : 'Electronic Verification QR'))}</div>
             </div>`
          : ''
      }
      <div class="th-dash"></div>
      <div class="th-foot">
        <div>${escHtml(profile.thermalFooter || DEFAULT_PRINT_PROFILE.thermalFooter)}</div>
        <div class="th-foot-sub num">${escHtml(nowStamp(doc.locale ?? 'ar'))}${doc.printedBy ? ` · ${escHtml(doc.printedBy)}` : ''}</div>
        <div class="th-foot-sub">BRAVO ERP 2027</div>
      </div>
    </div>
  `;
}

// ---------------------------------------------------------------------------
// A4 / A5 Executive Business Document Renderer
// ---------------------------------------------------------------------------

function renderSectionHtml(sec: DocSection, opts: RenderOptions, showPrices: boolean): string {
  const bw = opts.profile.colorMode === 'bw';
  const brk = 'pageBreakBefore' in sec && sec.pageBreakBefore ? ' page-break' : '';

  if (sec.kind === 'verdict') {
    const tc = toneColors(sec.tone, bw);
    return `
      <div class="sec${brk}">
        <div class="verdict-box" style="background:${tc.bg};border-color:${tc.border};color:${tc.fg};">
          <div>
            <div class="verdict-title">${escHtml(sec.title)}</div>
            ${sec.subText ? `<div class="verdict-sub">${escHtml(sec.subText)}</div>` : ''}
          </div>
          <div class="verdict-pill" style="border-color:${tc.border};color:${tc.fg};">${escHtml(sec.statusText)}</div>
        </div>
      </div>`;
  }

  if (sec.kind === 'alert') {
    const tc = toneColors(sec.tone, bw);
    return `
      <div class="sec${brk}">
        <div class="alert-box" style="background:${tc.bg};border-color:${tc.border};color:${tc.fg};">
          <div class="alert-title">${escHtml(sec.title)}</div>
          <ul class="alert-list">${sec.lines.map((l) => `<li>${escHtml(l)}</li>`).join('')}</ul>
        </div>
      </div>`;
  }

  if (sec.kind === 'text') {
    return `
      <div class="sec${brk}">
        ${sec.title ? `<div class="sec-head"><h3>${escHtml(sec.title)}</h3></div>` : ''}
        <div class="text-box">
          ${sec.body ? `<p>${escHtml(sec.body)}</p>` : ''}
          ${sec.bullets && sec.bullets.length ? `<ul>${sec.bullets.map((b) => `<li>${escHtml(b)}</li>`).join('')}</ul>` : ''}
        </div>
      </div>`;
  }

  if (sec.kind === 'kv-grid') {
    const cols = sec.cols ?? 3;
    return `
      <div class="sec${brk}">
        ${sec.title ? `<div class="sec-head"><h3>${escHtml(sec.title)}</h3></div>` : ''}
        <div class="kv-grid kv-${cols}">
          ${sec.items
            .map((it) => {
              const tc = it.tone ? toneColors(it.tone, bw) : null;
              return `<div class="kv-cell">
                <div class="kv-lbl">${escHtml(it.label)}</div>
                <div class="kv-val${it.mono ? ' num' : ''}"${tc ? ` style="color:${tc.fg}"` : ''}>${escHtml(it.value || '—')}</div>
              </div>`;
            })
            .join('')}
        </div>
      </div>`;
  }

  if (sec.kind === 'checklist') {
    return `
      <div class="sec${brk}">
        <div class="sec-head"><h3>${escHtml(sec.title)}</h3></div>
        <table class="doc-table compact">
          <thead>
            <tr>
              <th style="width:42px" class="t-center">#</th>
              <th class="t-start">الخطوة / المرحلة</th>
              <th style="width:165px" class="t-center">المعايير / الوقت</th>
              <th style="width:74px" class="t-center">التنفيذ</th>
              <th style="width:92px" class="t-center">توقيع المشغل</th>
            </tr>
          </thead>
          <tbody>
            ${sec.items
              .map(
                (it) => `<tr>
                  <td class="t-center num b">${escHtml(it.step)}</td>
                  <td class="t-start">
                    <div class="b">${escHtml(it.title)}</div>
                    ${it.detail ? `<div class="cell-sub">${escHtml(it.detail)}</div>` : ''}
                  </td>
                  <td class="t-center num">${escHtml(it.meta || '—')}</td>
                  <td class="t-center"><span class="chk-box">${it.done ? '✓' : ''}</span></td>
                  <td class="t-center"><span class="sig-mini"></span></td>
                </tr>`
              )
              .join('')}
          </tbody>
        </table>
      </div>`;
  }

  // Table section
  const visibleCols = sec.columns
    .map((col, idx) => ({ col, idx }))
    .filter(({ col }) => showPrices || !col.isPrice);

  const renderRowCells = (row: DocTableRow, isFooter = false): string => {
    // Handle explicit colSpan rows (like subtotal rows)
    const hasSpan = row.some((c) => typeof c === 'object' && c !== null && (c.colSpan ?? 1) > 1);
    if (hasSpan) {
      return row
        .map((raw) => {
          const cell: DocTableCell =
            typeof raw === 'object' && raw !== null ? raw : { text: String(raw ?? '') };
          const tc = cell.tone ? toneColors(cell.tone, bw) : null;
          const align = cell.align || 'start';
          const span = cell.colSpan ? ` colspan="${Math.min(cell.colSpan, visibleCols.length)}"` : '';
          return `<td${span} class="t-${align}${cell.mono ? ' num' : ''}${cell.bold || isFooter ? ' b' : ''}"${tc ? ` style="color:${tc.fg}"` : ''}>${escHtml(cell.text)}</td>`;
        })
        .join('');
    }
    return visibleCols
      .map(({ col, idx }) => {
        const raw = row[idx];
        const cell: DocTableCell =
          typeof raw === 'object' && raw !== null ? raw : { text: String(raw ?? '') };
        const align = cell.align || col.align || 'start';
        const tc = cell.tone ? toneColors(cell.tone, bw) : null;
        if (cell.checkbox) {
          return `<td class="t-center"><span class="chk-box">${cell.text === '✓' ? '✓' : ''}</span></td>`;
        }
        let inner = escHtml(cell.text);
        if (cell.badge) {
          const bc = toneColors(cell.badge, bw);
          inner = `<span class="pill" style="background:${bc.bg};border-color:${bc.border};color:${bc.fg};">${inner}</span>`;
        }
        const sub = cell.sub ? `<div class="cell-sub">${escHtml(cell.sub)}</div>` : '';
        return `<td class="t-${align}${col.mono || cell.mono ? ' num' : ''}${cell.bold || isFooter ? ' b' : ''}${col.emphasis ? ' emph' : ''}"${tc && !cell.badge ? ` style="color:${tc.fg}"` : ''}>${inner}${sub}</td>`;
      })
      .join('');
  };

  return `
    <div class="sec${brk}">
      ${
        sec.title
          ? `<div class="sec-head">
               <h3>${escHtml(sec.title)}</h3>
               ${sec.badge ? `<span class="sec-badge num">${escHtml(sec.badge)}</span>` : ''}
             </div>`
          : ''
      }
      <table class="doc-table${sec.compact ? ' compact' : ''}">
        <thead>
          <tr>
            ${visibleCols
              .map(
                ({ col }) =>
                  `<th class="t-${col.align || 'start'}${col.emphasis ? ' emph-h' : ''}"${col.width ? ` style="width:${escHtml(col.width)}"` : ''}>
                    ${escHtml(col.label)}
                    ${col.sub ? `<div class="th-sub-lbl">${escHtml(col.sub)}</div>` : ''}
                  </th>`
              )
              .join('')}
          </tr>
        </thead>
        <tbody>
          ${
            sec.rows.length === 0
              ? `<tr><td colspan="${Math.max(1, visibleCols.length)}" class="t-center empty-cell">${escHtml(sec.emptyText || 'لا توجد بيانات مسجلة')}</td></tr>`
              : sec.rows.map((r) => `<tr>${renderRowCells(r)}</tr>`).join('')
          }
        </tbody>
        ${
          sec.footerRows && sec.footerRows.length > 0 && showPrices
            ? `<tfoot>${sec.footerRows.map((fr) => `<tr>${renderRowCells(fr, true)}</tr>`).join('')}</tfoot>`
            : ''
        }
      </table>
    </div>`;
}

function renderStandardBody(doc: PrintableDocument, opts: RenderOptions): string {
  const { profile, stamp, paper } = opts;
  const bw = profile.colorMode === 'bw';
  const isAr = (doc.locale ?? 'ar') === 'ar';
  const isA5 = paper === 'a5-portrait';
  const accent = bw ? '#0f172a' : safeHex(doc.accentHex, '#0284c7');
  const company = profile.companyNameOverride.trim() || doc.companyName || 'BRAVO ERP 2027';
  const showPrices = !doc.supportsPriceToggle || profile.showUnitPrices;

  const qrPayload = doc.qr?.zatca
    ? buildZatcaTlvBase64({
        sellerName: company,
        vatNumber: profile.taxId || '000000000000000',
        timestampIso: doc.qr.zatca.timestampIso,
        totalWithVat: doc.qr.zatca.totalWithVat,
        vatTotal: doc.qr.zatca.vatTotal,
      })
    : doc.qr?.payload || '';

  const qrSvg = profile.showQr && qrPayload ? renderQrSvgMarkup(qrPayload, isA5 ? 64 : 78, 'Verification QR') : '';

  const statusColors = doc.statusTone ? toneColors(doc.statusTone, bw) : toneColors('info', bw);
  const stampInfo = stamp ? STAMP_LABELS[stamp] : null;
  const stampWatermark =
    stamp && stampInfo
      ? `<div class="doc-watermark" style="color:${bw ? '#334155' : stampInfo.color};border-color:${bw ? '#334155' : stampInfo.color};">${escHtml(isAr ? stampInfo.ar : stampInfo.en)}</div>`
      : '';

  const companyContactBits = [
    profile.branchName,
    profile.address,
    profile.phone ? `${isAr ? 'هاتف' : 'Tel'}: ${profile.phone}` : '',
    profile.email ? profile.email : '',
    profile.website ? profile.website : '',
  ].filter(Boolean);

  const companyRegBits = [
    profile.taxId ? `${isAr ? 'الرقم الضريبي' : 'VAT No'}: ${profile.taxId}` : '',
    profile.commercialRegister ? `${isAr ? 'السجل التجاري' : 'CR'}: ${profile.commercialRegister}` : '',
    doc.departmentLabel ? `${isAr ? 'القسم' : 'Dept'}: ${doc.departmentLabel}` : '',
    doc.currencyCode ? `${isAr ? 'العملة' : 'Currency'}: ${doc.currencyCode}` : '',
  ].filter(Boolean);

  const partiesHtml =
    doc.parties && doc.parties.length > 0
      ? `<div class="party-grid party-${Math.min(3, doc.parties.length)}">
          ${doc.parties
            .map(
              (p) => `<div class="party-card">
                <div class="party-head">${escHtml(p.heading)}</div>
                <div class="party-name">${escHtml(p.name)}</div>
                ${(p.lines || [])
                  .filter((l) => l.value)
                  .map(
                    (l) =>
                      `<div class="party-line">${l.label ? `<span>${escHtml(l.label)}:</span> ` : ''}<strong class="${l.mono ? 'num' : ''}">${escHtml(l.value)}</strong></div>`
                  )
                  .join('')}
              </div>`
            )
            .join('')}
        </div>`
      : '';

  const metaStripHtml =
    doc.meta && doc.meta.length > 0
      ? `<div class="meta-strip">
          ${doc.meta
            .map((m) => {
              const tc = m.tone ? toneColors(m.tone, bw) : null;
              return `<div class="meta-item">
                <span class="meta-lbl">${escHtml(m.label)}</span>
                <span class="meta-val${m.mono ? ' num' : ''}"${tc ? ` style="color:${tc.fg}"` : ''}>${escHtml(m.value)}</span>
              </div>`;
            })
            .join('')}
        </div>`
      : '';

  const kpisHtml =
    doc.kpis && doc.kpis.length > 0
      ? `<div class="kpi-grid kpi-${Math.min(5, doc.kpis.length)}">
          ${doc.kpis
            .map((k) => {
              const tc = k.tone ? toneColors(k.tone, bw) : toneColors('accent', bw);
              return `<div class="kpi-box" style="border-top-color:${tc.border};">
                <div class="kpi-lbl">${escHtml(k.label)}</div>
                <div class="kpi-val num" style="color:${tc.fg};">${escHtml(k.value)}</div>
                ${k.sub ? `<div class="kpi-sub">${escHtml(k.sub)}</div>` : ''}
              </div>`;
            })
            .join('')}
        </div>`
      : '';

  const bankHtml =
    profile.showBankInfo && (profile.bankName || profile.bankIban)
      ? `<div class="bank-box">
          <div class="bank-title">${isAr ? 'بيانات التحويل البنكي' : 'Bank Transfer Details'}</div>
          ${profile.bankName ? `<div><span>${isAr ? 'البنك' : 'Bank'}:</span> <strong>${escHtml(profile.bankName)}</strong></div>` : ''}
          ${profile.bankIban ? `<div><span>IBAN:</span> <strong class="num" dir="ltr">${escHtml(profile.bankIban)}</strong></div>` : ''}
        </div>`
      : '';

  const notesHtml =
    profile.showNotes && doc.notes && doc.notes.length > 0
      ? `<div class="notes-box">
          <div class="notes-title">${isAr ? 'ملاحظات وشروط المستند' : 'Notes & Terms'}</div>
          <ul>${doc.notes.map((n) => `<li>${escHtml(n)}</li>`).join('')}</ul>
        </div>`
      : '';

  const tafqeetHtml =
    showPrices && profile.showTafqeet && doc.tafqeet
      ? `<div class="tafqeet-bar">
          <span class="tafqeet-lbl">${isAr ? 'المبلغ بالحروف:' : 'Amount in words:'}</span>
          <span class="tafqeet-val">${escHtml(doc.tafqeet)}</span>
        </div>`
      : '';

  const totalsAndSideHtml =
    showPrices && doc.totals && doc.totals.length > 0
      ? `<div class="totals-layout">
          <div class="totals-side">
            ${tafqeetHtml}
            ${bankHtml}
            ${notesHtml}
          </div>
          <div class="totals-box">
            <table class="totals-table">
              <tbody>
                ${doc.totals
                  .map((t) => {
                    const tc = t.tone ? toneColors(t.tone, bw) : null;
                    return `<tr class="${t.emphasis ? 'grand' : ''}">
                      <td class="tot-lbl">${escHtml(t.label)}${t.sub ? `<div class="cell-sub">${escHtml(t.sub)}</div>` : ''}</td>
                      <td class="tot-val num"${tc && !t.emphasis ? ` style="color:${tc.fg}"` : ''}>${escHtml(t.value)}</td>
                    </tr>`;
                  })
                  .join('')}
              </tbody>
            </table>
          </div>
        </div>`
      : `${tafqeetHtml}${bankHtml}${notesHtml}`;

  const signaturesHtml =
    profile.showSignatures && doc.signatures && doc.signatures.length > 0
      ? `<div class="sig-grid sig-${Math.min(4, doc.signatures.length + (profile.showStampBox ? 1 : 0))}">
          ${doc.signatures
            .map(
              (s) => `<div class="sig-col">
                <div class="sig-role">${escHtml(s.role)}</div>
                <div class="sig-space"></div>
                <div class="sig-line"></div>
                <div class="sig-name">${escHtml(s.name || (isAr ? 'الاسم والتوقيع' : 'Name & Signature'))}</div>
              </div>`
            )
            .join('')}
          ${
            profile.showStampBox
              ? `<div class="sig-col">
                  <div class="sig-role">${isAr ? 'ختم المنشأة الرسمي' : 'Official Stamp'}</div>
                  <div class="stamp-ring"><span>${isAr ? 'الختم' : 'STAMP'}</span></div>
                </div>`
              : ''
          }
        </div>`
      : '';

  return `
    <div class="doc-sheet${isA5 ? ' is-a5' : ''}">
      <div class="accent-bar"></div>
      ${stampWatermark}

      <header class="letterhead">
        <div class="lh-brand">
          ${renderLogoMarkSvg(accent, bw)}
          <div class="lh-text">
            <h1 class="lh-company">${escHtml(company)}</h1>
            ${companyContactBits.length ? `<div class="lh-contact">${escHtml(companyContactBits.join('  ·  '))}</div>` : ''}
            ${companyRegBits.length ? `<div class="lh-reg">${companyRegBits.map((b) => `<span>${escHtml(b)}</span>`).join('')}</div>` : ''}
          </div>
        </div>

        <div class="lh-doc">
          <div class="lh-doc-info">
            <div class="doc-badge">${escHtml(doc.docBadge)}</div>
            ${doc.docBadgeEn ? `<div class="doc-badge-en">${escHtml(doc.docBadgeEn)}</div>` : ''}
            ${doc.docNo ? `<div class="doc-no num" dir="ltr">${escHtml(doc.docNo)}</div>` : ''}
            ${doc.docDate ? `<div class="doc-date num">${escHtml(doc.docDate)}</div>` : ''}
            ${
              doc.statusLabel
                ? `<span class="pill" style="margin-top:4px;background:${statusColors.bg};border-color:${statusColors.border};color:${statusColors.fg};">${escHtml(doc.statusLabel)}</span>`
                : ''
            }
          </div>
          ${qrSvg ? `<div class="lh-qr">${qrSvg}${doc.qr?.caption ? `<div class="lh-qr-cap">${escHtml(doc.qr.caption)}</div>` : ''}</div>` : ''}
        </div>
      </header>

      <div class="title-band">
        <div class="title-main">${escHtml(doc.title)}</div>
        ${doc.subtitle ? `<div class="title-sub">${escHtml(doc.subtitle)}</div>` : ''}
      </div>

      ${metaStripHtml}
      ${partiesHtml}
      ${kpisHtml}

      <main class="doc-body">
        ${doc.sections.map((s) => renderSectionHtml(s, opts, showPrices)).join('\n')}
        ${totalsAndSideHtml}
        ${signaturesHtml}
      </main>

      <footer class="doc-footer">
        <div class="ft-note">${escHtml(profile.footerNote || DEFAULT_PRINT_PROFILE.footerNote)}</div>
        <div class="ft-meta">
          <span>BRAVO ERP 2027</span>
          <span>·</span>
          <span class="num">${isAr ? 'تاريخ الطباعة:' : 'Printed:'} ${escHtml(nowStamp(doc.locale ?? 'ar'))}</span>
          ${doc.printedBy ? `<span>·</span><span>${escHtml(doc.printedBy)}</span>` : ''}
        </div>
      </footer>
    </div>
  `;
}

// ---------------------------------------------------------------------------
// Complete Standalone HTML Document Builder
// ---------------------------------------------------------------------------

export function renderPrintableDocumentHtml(doc: PrintableDocument, opts: RenderOptions): string {
  const pm = PAPER_META[opts.paper] ?? PAPER_META['a4-portrait'];
  const bw = opts.profile.colorMode === 'bw';
  const locale = doc.locale ?? 'ar';
  const dir = locale === 'ar' ? 'rtl' : 'ltr';
  const accent = bw ? '#0f172a' : safeHex(doc.accentHex, '#0284c7');
  const titleSafe = sanitizeFileName(doc.fileName || doc.title);
  const fontCss = opts.includeAppFonts !== false ? collectOfflineFontFaceCss() : '';

  const pageFooterCss = pm.isThermal
    ? ''
    : `
      @bottom-center {
        content: "${locale === 'ar' ? 'صفحة ' : 'Page '}" counter(page) " / " counter(pages);
        font-family: "Cairo", "IBM Plex Sans Arabic", "Inter", sans-serif;
        font-size: 7.5pt;
        color: #64748b;
      }
    `;

  const css = `
    ${fontCss}
    :root {
      --doc-accent: ${accent};
      --doc-ink: #0f172a;
      --doc-ink-2: #334155;
      --doc-muted: #64748b;
      --doc-border: #cbd5e1;
      --doc-border-strong: #475569;
      --doc-zebra: #f8fafc;
      --doc-soft: #f1f5f9;
    }
    *, *::before, *::after {
      box-sizing: border-box;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    @page {
      size: ${pm.cssSize};
      margin: ${pm.margin};
      ${pageFooterCss}
    }
    html, body {
      margin: 0;
      padding: 0;
      background: #ffffff;
      color: var(--doc-ink);
      font-family: "Cairo", "IBM Plex Sans Arabic", "Tajawal", "Segoe UI", Tahoma, Arial, sans-serif;
      font-size: ${pm.isThermal ? (opts.paper === 'thermal-58' ? '9.5px' : '11px') : opts.paper === 'a5-portrait' ? '9.5px' : '11px'};
      line-height: 1.48;
      direction: ${dir};
      text-align: start;
      ${bw ? 'filter: grayscale(100%);' : ''}
    }
    .num {
      font-family: "Inter", "JetBrains Mono", "Cairo", sans-serif;
      font-variant-numeric: tabular-nums;
      letter-spacing: -0.01em;
    }
    .b { font-weight: 700; }
    .t-start { text-align: start; }
    .t-end { text-align: end; }
    .t-center { text-align: center; }

    /* ---------- A4 / A5 Executive Sheet ---------- */
    .doc-sheet {
      position: relative;
      width: 100%;
      background: #ffffff;
      color: var(--doc-ink);
      padding: 18px 22px 16px;
    }
    .doc-sheet.is-a5 { padding: 12px 14px 12px; }
    @media print {
      .doc-sheet { padding: 0 !important; }
      .page-break { break-before: page; page-break-before: always; }
    }
    .accent-bar {
      height: 5px;
      width: 100%;
      border-radius: 3px;
      background: var(--doc-accent);
      margin-bottom: 14px;
    }
    .doc-watermark {
      position: fixed;
      top: 46%;
      left: 50%;
      transform: translate(-50%, -50%) rotate(-24deg);
      font-size: 38px;
      font-weight: 800;
      letter-spacing: 0.08em;
      padding: 6px 24px;
      border: 4px solid currentColor;
      border-radius: 12px;
      opacity: 0.09;
      pointer-events: none;
      white-space: nowrap;
      z-index: 0;
    }
    .letterhead {
      position: relative;
      z-index: 1;
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 16px;
      padding-bottom: 12px;
      border-bottom: 2px solid var(--doc-ink);
    }
    .lh-brand {
      display: flex;
      align-items: flex-start;
      gap: 11px;
      min-width: 0;
      flex: 1;
    }
    .lh-company {
      margin: 0;
      font-size: 18px;
      font-weight: 800;
      line-height: 1.2;
      color: var(--doc-ink);
    }
    .is-a5 .lh-company { font-size: 14.5px; }
    .lh-contact {
      margin-top: 3px;
      font-size: 9.5px;
      color: var(--doc-ink-2);
    }
    .lh-reg {
      margin-top: 4px;
      display: flex;
      flex-wrap: wrap;
      gap: 5px 10px;
      font-size: 9px;
      font-weight: 600;
      color: var(--doc-muted);
    }
    .lh-doc {
      display: flex;
      align-items: flex-start;
      gap: 10px;
      flex-shrink: 0;
    }
    .lh-doc-info {
      text-align: end;
      display: flex;
      flex-direction: column;
      align-items: flex-end;
    }
    .doc-badge {
      display: inline-block;
      background: var(--doc-accent);
      color: #ffffff;
      font-weight: 800;
      font-size: 11px;
      padding: 3px 10px;
      border-radius: 5px;
      line-height: 1.3;
    }
    .doc-badge-en {
      font-size: 8px;
      font-weight: 700;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      color: var(--doc-muted);
      margin-top: 2px;
    }
    .doc-no {
      font-size: 13.5px;
      font-weight: 800;
      color: var(--doc-ink);
      margin-top: 4px;
    }
    .doc-date {
      font-size: 9.5px;
      color: var(--doc-muted);
    }
    .lh-qr {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 2px;
    }
    .lh-qr-cap {
      font-size: 7px;
      font-weight: 700;
      color: var(--doc-muted);
      text-align: center;
      max-width: 82px;
    }

    .title-band {
      margin-top: 10px;
      padding: 7px 12px;
      background: var(--doc-soft);
      border-inline-start: 4px solid var(--doc-accent);
      border-radius: 4px;
      display: flex;
      justify-content: space-between;
      align-items: baseline;
      flex-wrap: wrap;
      gap: 4px 12px;
    }
    .title-main { font-size: 13px; font-weight: 800; color: var(--doc-ink); }
    .title-sub { font-size: 9.5px; color: var(--doc-ink-2); }

    .meta-strip {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      margin-top: 9px;
      break-inside: avoid;
    }
    .meta-item {
      flex: 1 1 110px;
      border: 1px solid var(--doc-border);
      background: #ffffff;
      border-radius: 5px;
      padding: 4px 8px;
      display: flex;
      flex-direction: column;
      gap: 1px;
    }
    .meta-lbl { font-size: 8px; font-weight: 700; color: var(--doc-muted); }
    .meta-val { font-size: 10px; font-weight: 700; color: var(--doc-ink); }

    .party-grid {
      display: grid;
      gap: 10px;
      margin-top: 10px;
      break-inside: avoid;
    }
    .party-1 { grid-template-columns: 1fr; }
    .party-2 { grid-template-columns: 1fr 1fr; }
    .party-3 { grid-template-columns: 1fr 1fr 1fr; }
    .party-card {
      border: 1px solid var(--doc-border);
      border-radius: 6px;
      padding: 8px 11px;
      background: #fafbfc;
    }
    .party-head {
      font-size: 8.5px;
      font-weight: 800;
      text-transform: uppercase;
      color: var(--doc-accent);
      border-bottom: 1px solid var(--doc-border);
      padding-bottom: 3px;
      margin-bottom: 5px;
    }
    .party-name { font-size: 12px; font-weight: 800; color: var(--doc-ink); margin-bottom: 2px; }
    .party-line { font-size: 9.5px; color: var(--doc-ink-2); line-height: 1.45; }
    .party-line span { color: var(--doc-muted); }

    .kpi-grid {
      display: grid;
      gap: 8px;
      margin-top: 10px;
      break-inside: avoid;
    }
    .kpi-2 { grid-template-columns: repeat(2, 1fr); }
    .kpi-3 { grid-template-columns: repeat(3, 1fr); }
    .kpi-4 { grid-template-columns: repeat(4, 1fr); }
    .kpi-5 { grid-template-columns: repeat(5, 1fr); }
    .kpi-box {
      border: 1px solid var(--doc-border);
      border-top: 3px solid var(--doc-accent);
      border-radius: 6px;
      padding: 6px 9px;
      background: #ffffff;
      text-align: center;
      break-inside: avoid;
    }
    .kpi-lbl { font-size: 8.5px; font-weight: 700; color: var(--doc-muted); }
    .kpi-val { font-size: 13px; font-weight: 800; margin-top: 2px; line-height: 1.25; }
    .is-a5 .kpi-val { font-size: 11px; }
    .kpi-sub { font-size: 8px; color: var(--doc-muted); margin-top: 1px; }

    .sec { margin-top: 13px; position: relative; z-index: 1; }
    .sec-head {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 5px;
      padding-bottom: 3px;
      border-bottom: 1.5px solid var(--doc-accent);
      break-after: avoid;
      page-break-after: avoid;
    }
    .sec-head h3 {
      margin: 0;
      font-size: 11.5px;
      font-weight: 800;
      color: var(--doc-ink);
    }
    .sec-badge {
      font-size: 8.5px;
      font-weight: 800;
      background: var(--doc-soft);
      border: 1px solid var(--doc-border);
      color: var(--doc-ink-2);
      padding: 1px 7px;
      border-radius: 99px;
    }

    .doc-table {
      width: 100%;
      border-collapse: collapse;
      border: 1px solid var(--doc-border-strong);
      font-size: 10px;
    }
    .doc-table.compact { font-size: 9px; }
    .is-a5 .doc-table { font-size: 8.5px; }
    .doc-table thead { display: table-header-group; }
    .doc-table tfoot { display: table-row-group; }
    .doc-table tr { break-inside: avoid; page-break-inside: avoid; }
    .doc-table thead th {
      background: var(--doc-accent);
      color: #ffffff;
      font-weight: 700;
      padding: 6px 7px;
      border: 1px solid rgba(15, 23, 42, 0.25);
      vertical-align: middle;
      line-height: 1.25;
      white-space: nowrap;
    }
    .doc-table.compact thead th { padding: 4.5px 5.5px; }
    .th-sub-lbl { font-size: 7.5px; font-weight: 500; opacity: 0.85; }
    .doc-table tbody td {
      padding: 5.5px 7px;
      border: 1px solid var(--doc-border);
      vertical-align: middle;
      color: var(--doc-ink);
      word-break: break-word;
    }
    .doc-table.compact tbody td { padding: 4px 5.5px; }
    .doc-table tbody tr:nth-child(even) td { background: var(--doc-zebra); }
    .doc-table tbody td.emph { background: #f1f5f9; font-weight: 700; }
    .doc-table tbody tr:nth-child(even) td.emph { background: #e8eef5; }
    .doc-table tfoot td {
      background: #e2e8f0;
      color: var(--doc-ink);
      font-weight: 800;
      padding: 6px 7px;
      border: 1px solid var(--doc-border-strong);
      border-top: 2px solid var(--doc-ink);
    }
    .cell-sub { font-size: 8px; color: var(--doc-muted); font-weight: 500; margin-top: 1px; }
    .empty-cell { padding: 14px !important; color: var(--doc-muted) !important; font-style: italic; }

    .pill {
      display: inline-block;
      padding: 1.5px 7px;
      border-radius: 99px;
      border: 1px solid currentColor;
      font-size: 8.5px;
      font-weight: 800;
      line-height: 1.3;
      white-space: nowrap;
    }
    .chk-box {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 15px;
      height: 15px;
      border: 1.5px solid #334155;
      border-radius: 3px;
      font-size: 11px;
      font-weight: 800;
      background: #ffffff;
    }
    .sig-mini {
      display: inline-block;
      width: 68px;
      border-bottom: 1px dashed #64748b;
      height: 12px;
    }

    .kv-grid {
      display: grid;
      gap: 6px;
      break-inside: avoid;
    }
    .kv-2 { grid-template-columns: repeat(2, 1fr); }
    .kv-3 { grid-template-columns: repeat(3, 1fr); }
    .kv-4 { grid-template-columns: repeat(4, 1fr); }
    .kv-cell {
      border: 1px solid var(--doc-border);
      border-radius: 5px;
      padding: 5px 8px;
      background: #fafbfc;
    }
    .kv-lbl { font-size: 8px; font-weight: 700; color: var(--doc-muted); }
    .kv-val { font-size: 10px; font-weight: 700; color: var(--doc-ink); margin-top: 1px; }

    .verdict-box {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 12px;
      padding: 10px 14px;
      border: 2px solid;
      border-radius: 8px;
      break-inside: avoid;
    }
    .verdict-title { font-size: 12px; font-weight: 800; }
    .verdict-sub { font-size: 9.5px; opacity: 0.88; margin-top: 2px; }
    .verdict-pill {
      border: 2.5px solid;
      border-radius: 6px;
      padding: 4px 14px;
      font-size: 13px;
      font-weight: 800;
      letter-spacing: 0.04em;
      white-space: nowrap;
      background: #ffffff;
    }

    .alert-box {
      border: 1.5px solid;
      border-inline-start-width: 5px;
      border-radius: 6px;
      padding: 8px 12px;
      break-inside: avoid;
    }
    .alert-title { font-size: 10.5px; font-weight: 800; margin-bottom: 4px; }
    .alert-list { margin: 0; padding-inline-start: 18px; font-size: 9.5px; line-height: 1.5; }

    .text-box {
      border: 1px solid var(--doc-border);
      border-radius: 6px;
      padding: 8px 11px;
      background: #fafbfc;
      font-size: 9.5px;
      line-height: 1.55;
      break-inside: avoid;
    }
    .text-box p { margin: 0 0 4px; }
    .text-box p:last-child { margin-bottom: 0; }
    .text-box ul { margin: 4px 0 0; padding-inline-start: 18px; }

    .totals-layout {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 14px;
      margin-top: 12px;
      break-inside: avoid;
    }
    .totals-side { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 7px; }
    .totals-box {
      width: ${opts.paper === 'a5-portrait' ? '210px' : '270px'};
      flex-shrink: 0;
      border: 1.5px solid var(--doc-ink);
      border-radius: 6px;
      overflow: hidden;
    }
    .totals-table { width: 100%; border-collapse: collapse; font-size: 10px; }
    .totals-table td { padding: 5.5px 9px; border-bottom: 1px solid var(--doc-border); }
    .totals-table tr:last-child td { border-bottom: none; }
    .totals-table .tot-lbl { font-weight: 700; color: var(--doc-ink-2); }
    .totals-table .tot-val { text-align: end; font-weight: 800; white-space: nowrap; }
    .totals-table tr.grand td {
      background: var(--doc-accent);
      color: #ffffff;
      font-size: 12px;
      font-weight: 800;
      padding: 7.5px 9px;
      border-top: 2px solid var(--doc-ink);
    }

    .tafqeet-bar {
      margin-top: 6px;
      border: 1px solid var(--doc-border-strong);
      border-inline-start: 4px solid var(--doc-accent);
      background: var(--doc-soft);
      border-radius: 5px;
      padding: 6px 10px;
      font-size: 9.5px;
      break-inside: avoid;
    }
    .totals-side .tafqeet-bar { margin-top: 0; }
    .tafqeet-lbl { font-weight: 800; color: var(--doc-muted); margin-inline-end: 6px; }
    .tafqeet-val { font-weight: 800; color: var(--doc-ink); }

    .bank-box, .notes-box {
      border: 1px solid var(--doc-border);
      border-radius: 5px;
      padding: 6px 10px;
      background: #fafbfc;
      font-size: 9px;
      line-height: 1.5;
      break-inside: avoid;
    }
    .bank-title, .notes-title {
      font-weight: 800;
      color: var(--doc-ink);
      margin-bottom: 2px;
      font-size: 9px;
    }
    .notes-box ul { margin: 2px 0 0; padding-inline-start: 16px; }

    .sig-grid {
      display: grid;
      gap: 14px;
      margin-top: 22px;
      padding-top: 10px;
      border-top: 1px dashed var(--doc-border);
      break-inside: avoid;
    }
    .sig-2 { grid-template-columns: repeat(2, 1fr); }
    .sig-3 { grid-template-columns: repeat(3, 1fr); }
    .sig-4 { grid-template-columns: repeat(4, 1fr); }
    .sig-col { text-align: center; }
    .sig-role { font-size: 9px; font-weight: 800; color: var(--doc-ink-2); }
    .sig-space { height: 34px; }
    .sig-line { border-bottom: 1.25px solid #475569; margin: 0 14px 4px; }
    .sig-name { font-size: 8px; color: var(--doc-muted); }
    .stamp-ring {
      width: 56px;
      height: 56px;
      border: 1.5px dashed #64748b;
      border-radius: 50%;
      margin: 6px auto 0;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 8px;
      font-weight: 700;
      color: #94a3b8;
    }

    .doc-footer {
      margin-top: 18px;
      padding-top: 7px;
      border-top: 1.5px solid var(--doc-border);
      display: flex;
      justify-content: space-between;
      align-items: center;
      flex-wrap: wrap;
      gap: 4px 12px;
      font-size: 8px;
      color: var(--doc-muted);
      break-inside: avoid;
    }
    .ft-meta { display: inline-flex; align-items: center; gap: 5px; font-weight: 600; }

    /* ---------- Thermal POS Receipt (80mm / 58mm) ---------- */
    .th-sheet {
      width: 100%;
      max-width: ${opts.paper === 'thermal-58' ? '56mm' : '76mm'};
      margin: 0 auto;
      padding: 8px 6px 14px;
      background: #ffffff;
      color: #000000;
    }
    .th-head { text-align: center; }
    .th-company { font-size: ${opts.paper === 'thermal-58' ? '13px' : '15px'}; font-weight: 800; line-height: 1.25; }
    .th-dept { font-size: 9px; font-weight: 700; color: #334155; margin-top: 1px; }
    .th-meta-line { font-size: 8.5px; color: #1e293b; line-height: 1.35; }
    .th-doc-badge {
      display: inline-block;
      margin-top: 6px;
      padding: 2px 9px;
      border: 1.5px solid #000000;
      border-radius: 4px;
      font-size: 10px;
      font-weight: 800;
    }
    .th-stamp {
      margin-top: 4px;
      font-size: 8.5px;
      font-weight: 800;
      letter-spacing: 0.06em;
      text-decoration: underline;
    }
    .th-dash {
      border-top: 1.25px dashed #000000;
      margin: 7px 0;
    }
    .th-block { display: flex; flex-direction: column; gap: 2px; font-size: 9px; }
    .th-kv { display: flex; justify-content: space-between; gap: 6px; }
    .th-table { width: 100%; border-collapse: collapse; font-size: ${opts.paper === 'thermal-58' ? '8.5px' : '9.5px'}; }
    .th-table th {
      border-bottom: 1.5px solid #000000;
      padding: 3px 2px;
      font-weight: 800;
      white-space: nowrap;
    }
    .th-table td {
      border-bottom: 1px dotted #94a3b8;
      padding: 4px 2px;
      vertical-align: top;
    }
    .th-item-name { font-weight: 700; line-height: 1.3; }
    .th-sub { font-size: 7.5px; font-weight: 500; color: #334155; }
    .th-totals { display: flex; flex-direction: column; gap: 2.5px; font-size: 9.5px; }
    .th-tot-row { display: flex; justify-content: space-between; gap: 6px; }
    .th-tot-row.grand {
      font-size: ${opts.paper === 'thermal-58' ? '12px' : '13.5px'};
      font-weight: 800;
      border-top: 1.5px solid #000000;
      border-bottom: 1.5px double #000000;
      padding: 4px 0;
      margin-top: 3px;
    }
    .th-tafqeet {
      margin-top: 5px;
      font-size: 8px;
      font-weight: 700;
      text-align: center;
      border: 1px solid #334155;
      padding: 3px 4px;
      border-radius: 3px;
    }
    .th-notes { font-size: 8px; line-height: 1.4; }
    .th-qr {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 3px;
      padding: 3px 0;
    }
    .th-qr-cap { font-size: 7.5px; font-weight: 700; color: #1e293b; }
    .th-foot { text-align: center; font-size: 8.5px; font-weight: 700; line-height: 1.45; }
    .th-foot-sub { font-size: 7.5px; font-weight: 500; color: #334155; }
  `;

  const bodyHtml = pm.isThermal ? renderThermalBody(doc, opts) : renderStandardBody(doc, opts);

  return `<!doctype html>
<html lang="${escHtml(locale)}" dir="${dir}">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escHtml(titleSafe)}</title>
  <style>${css}</style>
</head>
<body>${bodyHtml}</body>
</html>`;
}

// ---------------------------------------------------------------------------
// Host fallback synchronization (so browser Ctrl+P ALSO prints ONLY the doc!)
// ---------------------------------------------------------------------------

const PRINT_HOST_ID = 'bravo-print-host';
const PRINT_STYLE_ID = 'bravo-print-host-style';
const PRINT_IFRAME_ID = 'bravo-print-iframe';

export function mountPrintHostFallback(doc: PrintableDocument, opts: RenderOptions): void {
  if (typeof document === 'undefined') return;
  const fullHtml = renderPrintableDocumentHtml(doc, { ...opts, includeAppFonts: false });
  const styleMatch = fullHtml.match(/<style>([\s\S]*?)<\/style>/i);
  const bodyMatch = fullHtml.match(/<body>([\s\S]*?)<\/body>/i);

  let host = document.getElementById(PRINT_HOST_ID);
  if (!host) {
    host = document.createElement('div');
    host.id = PRINT_HOST_ID;
    document.body.appendChild(host);
  }
  const locale = doc.locale ?? 'ar';
  host.setAttribute('dir', locale === 'ar' ? 'rtl' : 'ltr');
  host.setAttribute('lang', locale);
  host.innerHTML = bodyMatch ? bodyMatch[1] : '';

  let st = document.getElementById(PRINT_STYLE_ID) as HTMLStyleElement | null;
  if (!st) {
    st = document.createElement('style');
    st.id = PRINT_STYLE_ID;
    document.head.appendChild(st);
  }
  const pm = PAPER_META[opts.paper] ?? PAPER_META['a4-portrait'];
  // Scope host styles strictly to @media print so they never affect app UI colors!
  const innerCss = (styleMatch ? styleMatch[1] : '')
    .replace(/@page\s*\{[\s\S]*?\}/g, '')
    .replace(/html,\s*body\s*\{/g, `#${PRINT_HOST_ID} {`);
  st.textContent = `@media print { @page { size: ${pm.cssSize}; margin: ${pm.margin}; } ${innerCss} }`;
  document.documentElement.setAttribute('data-bravo-print-doc', '1');
}

export function clearPrintHostFallback(): void {
  if (typeof document === 'undefined') return;
  document.documentElement.removeAttribute('data-bravo-print-doc');
  document.getElementById(PRINT_HOST_ID)?.remove();
  document.getElementById(PRINT_STYLE_ID)?.remove();
}

// ---------------------------------------------------------------------------
// Isolated Print Execution (hidden same-origin iframe + clean fallback)
// ---------------------------------------------------------------------------

function waitForIframeReady(win: Window, maxWaitMs = 850): Promise<void> {
  return new Promise((resolve) => {
    let settled = false;
    const done = () => {
      if (settled) return;
      settled = true;
      resolve();
    };
    const timer = window.setTimeout(done, maxWaitMs);
    const fontsReady = (win.document as Document & { fonts?: FontFaceSet }).fonts?.ready;
    Promise.resolve(fontsReady)
      .then(() => {
        window.requestAnimationFrame(() => {
          window.requestAnimationFrame(() => {
            window.clearTimeout(timer);
            done();
          });
        });
      })
      .catch(() => {
        window.clearTimeout(timer);
        done();
      });
  });
}

/**
 * Prints ONLY the standalone generated document via an isolated hidden iframe.
 * Temporarily updates `document.title` to the clean filename so browser "Save as PDF"
 * automatically suggests e.g. `BRAVO_INV-2026-0001.pdf`.
 */
export async function executePrintDocument(
  doc: PrintableDocument,
  opts: RenderOptions
): Promise<boolean> {
  if (typeof window === 'undefined' || typeof document === 'undefined') return false;

  const cleanTitle = sanitizeFileName(doc.fileName || doc.title);
  const prevTitle = document.title;
  document.title = cleanTitle;

  const restoreTitle = () => {
    document.title = prevTitle;
  };

  // Detect iOS Safari / Android WebView where iframe.contentWindow.print() can print parent instead
  const ua = navigator.userAgent || '';
  const isIos = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

  if (isIos) {
    mountPrintHostFallback(doc, opts);
    const onAfter = () => {
      restoreTitle();
      window.removeEventListener('afterprint', onAfter);
    };
    window.addEventListener('afterprint', onAfter);
    window.print();
    window.setTimeout(restoreTitle, 3000);
    return true;
  }

  try {
    // Remove any previous stale print iframe
    document.getElementById(PRINT_IFRAME_ID)?.remove();

    const html = renderPrintableDocumentHtml(doc, { ...opts, includeAppFonts: true });
    const iframe = document.createElement('iframe');
    iframe.id = PRINT_IFRAME_ID;
    iframe.setAttribute('aria-hidden', 'true');
    iframe.tabIndex = -1;
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '1px';
    iframe.style.height = '1px';
    iframe.style.border = '0';
    iframe.style.opacity = '0';
    iframe.style.pointerEvents = 'none';
    document.body.appendChild(iframe);

    const frameWin = iframe.contentWindow;
    const frameDoc = iframe.contentDocument || frameWin?.document;
    if (!frameWin || !frameDoc) {
      throw new Error('PRINT_IFRAME_UNAVAILABLE');
    }

    frameDoc.open();
    frameDoc.write(html);
    frameDoc.close();
    frameDoc.title = cleanTitle;

    await waitForIframeReady(frameWin, 850);

    let cleaned = false;
    const cleanup = () => {
      if (cleaned) return;
      cleaned = true;
      restoreTitle();
      window.setTimeout(() => {
        iframe.remove();
      }, 400);
    };

    frameWin.addEventListener('afterprint', cleanup, { once: true });
    window.addEventListener('afterprint', cleanup, { once: true });
    // Safety cleanup in case browser cancels dialog without firing afterprint
    window.setTimeout(cleanup, 90_000);

    frameWin.focus();
    frameWin.print();
    return true;
  } catch {
    // Graceful fallback: mount isolated print host & call window.print()
    mountPrintHostFallback(doc, opts);
    window.addEventListener('afterprint', restoreTitle, { once: true });
    window.print();
    window.setTimeout(restoreTitle, 3000);
    return true;
  }
}

/**
 * Opens the clean standalone document in a dedicated browser tab/window (great for kiosk / external PDF saving).
 */
export function openPrintPopupWindow(doc: PrintableDocument, opts: RenderOptions): boolean {
  if (typeof window === 'undefined') return false;
  const html = renderPrintableDocumentHtml(doc, { ...opts, includeAppFonts: true });
  const win = window.open('', '_blank', 'noopener,noreferrer');
  if (!win) {
    // Fallback to Blob URL tab if popup document.write blocked
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
    return true;
  }
  win.document.open();
  win.document.write(html);
  win.document.close();
  return true;
}

// ---------------------------------------------------------------------------
// Direct File Downloads (.xlsx, .csv, standalone printable .html)
// ---------------------------------------------------------------------------

function triggerBlobDownload(blob: Blob, fileName: string): void {
  if (typeof document === 'undefined') return;
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export function downloadXlsxFile(
  fileNameBase: string,
  sheets: ExcelSheetDef[],
  meta?: { title?: string; company?: string; creator?: string }
): void {
  const bytes = buildXlsxWorkbook({
    title: meta?.title || fileNameBase,
    company: meta?.company || 'BRAVO ERP 2027',
    creator: meta?.creator || 'BRAVO ERP 2027',
    sheets,
  });
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const blob = new Blob([copy], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  triggerBlobDownload(blob, `${sanitizeFileName(fileNameBase)}.xlsx`);
}

export function downloadCsvFile(
  fileNameBase: string,
  headers: string[],
  rows: (string | number | boolean | null | undefined)[][]
): void {
  const csv = buildSafeUtf8Csv(headers, rows);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  triggerBlobDownload(blob, `${sanitizeFileName(fileNameBase)}.csv`);
}

export function downloadPrintableHtmlFile(
  doc: PrintableDocument,
  opts: RenderOptions
): void {
  const html = renderPrintableDocumentHtml(doc, { ...opts, includeAppFonts: false });
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  triggerBlobDownload(blob, `${sanitizeFileName(doc.fileName || doc.title)}.html`);
}
