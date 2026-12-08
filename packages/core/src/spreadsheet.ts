/**
 * Pure TypeScript OOXML Excel (.xlsx) & Safe UTF-8 BOM CSV Generator.
 *
 * - Zero external dependencies (works identically in Node.js and modern browsers, including static GitHub Pages).
 * - Produces genuine ISO/IEC 29500-1 (.xlsx) ZIP archives (no Excel "format/extension mismatch" warnings!).
 * - Supports multiple sheets, Arabic RTL (`rightToLeft="1"`), company letterhead banners, KPI strips,
 *   styled section-accent headers, zebra striping, number/currency/percent/integer/date formats,
 *   live Excel `=SUM(...)` formulas, frozen header panes, AutoFilter, Unicode-aware auto column widths,
 *   A4 print setup, and repeating print header rows.
 */

export type ExcelCellFormat =
  | 'text'
  | 'center'
  | 'integer'
  | 'number'
  | 'qty'
  | 'currency'
  | 'percent'
  | 'date';

export type ExcelCellTone = 'default' | 'positive' | 'negative' | 'warning' | 'muted' | 'bold';

export interface ExcelCellObject {
  value: string | number | boolean | null | undefined;
  format?: ExcelCellFormat;
  tone?: ExcelCellTone;
  /** Optional raw Excel formula without leading `=`, e.g. `SUM(E6:E25)`. */
  formula?: string;
}

export type ExcelCellInput = string | number | boolean | null | undefined | ExcelCellObject;

export interface ExcelColumnDef {
  header: string;
  format?: ExcelCellFormat;
  /** Minimum character width hint. */
  minWidth?: number;
  /** Maximum character width hint. */
  maxWidth?: number;
  /** Include in auto-generated totals row (`sum` emits live `=SUM(...)`, `count` emits `=COUNTA(...)`, `label` puts label text). */
  total?: 'sum' | 'avg' | 'count' | string;
}

export interface ExcelKpiItem {
  label: string;
  value: string | number;
  format?: ExcelCellFormat;
  tone?: ExcelCellTone;
}

export interface ExcelSheetDef {
  /** Tab name (automatically sanitized & truncated to Excel's 31-char limit). */
  name: string;
  /** Banner title displayed in row 1 (merged across table columns). */
  title?: string;
  /** Subtitle / metadata line displayed in row 2 (company, department, currency, timestamp). */
  subtitle?: string;
  /** Right-to-left sheet view (default: true for Arabic RTL). */
  rtl?: boolean;
  /** Hex accent color (`#0284c7`, etc.) for header banner & table header row. */
  accentHex?: string;
  /** Optional KPI summary strip placed above the table. */
  kpis?: ExcelKpiItem[];
  /** Column definitions (or simple strings). */
  columns: (string | ExcelColumnDef)[];
  /** Data rows matching columns. */
  rows: ExcelCellInput[][];
  /** Optional explicit totals/footer row. If omitted and any column defines `total`, one is auto-generated! */
  totalsRow?: ExcelCellInput[];
  /** Optional footer note merged below the table. */
  footerNote?: string;
  /** Page orientation for printing from Excel (auto-chosen from column count if omitted). */
  orientation?: 'portrait' | 'landscape';
  /** Freeze header row (default: true). */
  freezeHeader?: boolean;
  /** Enable AutoFilter dropdowns on the table header row (default: true). */
  autoFilter?: boolean;
  /** Currency suffix label shown in subtitle/meta (default: none). */
  currencyCode?: string;
}

export interface ExcelWorkbookOptions {
  /** Workbook document title metadata. */
  title?: string;
  /** Author / creator metadata. */
  creator?: string;
  /** Company metadata. */
  company?: string;
  /** Timestamp (defaults to now). */
  createdAt?: Date;
  /** One or more worksheets. */
  sheets: ExcelSheetDef[];
}

// ---------------------------------------------------------------------------
// UTF-8 Encoding & IEEE 802.3 CRC-32 (pure JS, Node + Browser)
// ---------------------------------------------------------------------------

const textEncoder = new TextEncoder();

function encodeUtf8(str: string): Uint8Array {
  return textEncoder.encode(str);
}

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

export function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    c = CRC32_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function toDosTimeDate(date: Date): { dosTime: number; dosDate: number } {
  const yr = Math.max(1980, Math.min(2107, date.getUTCFullYear()));
  const mo = date.getUTCMonth() + 1;
  const dy = date.getUTCDate();
  const hr = date.getUTCHours();
  const mn = date.getUTCMinutes();
  const sc = Math.floor(date.getUTCSeconds() / 2);
  return {
    dosTime: (hr << 11) | (mn << 5) | sc,
    dosDate: ((yr - 1980) << 9) | (mo << 5) | dy,
  };
}

interface ZipEntry {
  name: string;
  data: Uint8Array;
}

/**
 * Builds a standards-compliant PKZIP archive using method 0 (STORE).
 * Per ISO/IEC 29500-2 (Open Packaging Conventions), uncompressed OPC ZIP archives
 * are 100% valid across Microsoft Excel, LibreOffice Calc, Google Sheets, Apple Numbers, and openpyxl.
 */
function buildZipArchive(entries: ZipEntry[], timestamp: Date): Uint8Array {
  const { dosTime, dosDate } = toDosTimeDate(timestamp);
  const prepared = entries.map((e) => {
    const nameBytes = encodeUtf8(e.name);
    const crc = crc32(e.data);
    return { nameBytes, data: e.data, crc, offset: 0 };
  });

  let localSize = 0;
  let centralSize = 0;
  for (const p of prepared) {
    p.offset = localSize;
    localSize += 30 + p.nameBytes.length + p.data.length;
    centralSize += 46 + p.nameBytes.length;
  }

  const totalSize = localSize + centralSize + 22;
  const out = new Uint8Array(totalSize);
  const view = new DataView(out.buffer);
  let pos = 0;

  // Local file headers + data
  for (const p of prepared) {
    view.setUint32(pos, 0x04034b50, true); // local header signature
    view.setUint16(pos + 4, 20, true); // version needed (2.0)
    view.setUint16(pos + 6, 0x0800, true); // general purpose bit flag: UTF-8 filename
    view.setUint16(pos + 8, 0, true); // compression method: STORE
    view.setUint16(pos + 10, dosTime, true);
    view.setUint16(pos + 12, dosDate, true);
    view.setUint32(pos + 14, p.crc, true);
    view.setUint32(pos + 18, p.data.length, true); // compressed size
    view.setUint32(pos + 22, p.data.length, true); // uncompressed size
    view.setUint16(pos + 26, p.nameBytes.length, true);
    view.setUint16(pos + 28, 0, true); // extra field length
    pos += 30;
    out.set(p.nameBytes, pos);
    pos += p.nameBytes.length;
    out.set(p.data, pos);
    pos += p.data.length;
  }

  // Central directory headers
  const centralOffset = pos;
  for (const p of prepared) {
    view.setUint32(pos, 0x02014b50, true); // central header signature
    view.setUint16(pos + 4, 20, true); // version made by
    view.setUint16(pos + 6, 20, true); // version needed
    view.setUint16(pos + 8, 0x0800, true); // UTF-8 filename flag
    view.setUint16(pos + 10, 0, true); // compression method: STORE
    view.setUint16(pos + 12, dosTime, true);
    view.setUint16(pos + 14, dosDate, true);
    view.setUint32(pos + 16, p.crc, true);
    view.setUint32(pos + 20, p.data.length, true);
    view.setUint32(pos + 24, p.data.length, true);
    view.setUint16(pos + 28, p.nameBytes.length, true);
    view.setUint16(pos + 30, 0, true); // extra field length
    view.setUint16(pos + 32, 0, true); // file comment length
    view.setUint16(pos + 34, 0, true); // disk number start
    view.setUint16(pos + 36, 0, true); // internal file attrs
    view.setUint32(pos + 38, 0, true); // external file attrs
    view.setUint32(pos + 42, p.offset, true); // relative offset of local header
    pos += 46;
    out.set(p.nameBytes, pos);
    pos += p.nameBytes.length;
  }

  // End of central directory record
  view.setUint32(pos, 0x06054b50, true);
  view.setUint16(pos + 4, 0, true); // disk number
  view.setUint16(pos + 6, 0, true); // disk with central dir
  view.setUint16(pos + 8, prepared.length, true);
  view.setUint16(pos + 10, prepared.length, true);
  view.setUint32(pos + 12, centralSize, true);
  view.setUint32(pos + 16, centralOffset, true);
  view.setUint16(pos + 20, 0, true); // comment length

  return out;
}

// ---------------------------------------------------------------------------
// XML helpers & Excel coordinates
// ---------------------------------------------------------------------------

function xmlEsc(raw: unknown): string {
  // Strip invalid XML 1.0 control characters (keep \t, \n, \r)
  return String(raw ?? '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function colIndexToLetter(zeroBased: number): string {
  let n = zeroBased + 1;
  let s = '';
  while (n > 0) {
    const r = (n - 1) % 26;
    s = String.fromCharCode(65 + r) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

function normalizeArgb(hex?: string, fallback = '0F172A'): string {
  if (!hex) return `FF${fallback}`;
  const cleaned = hex.trim().replace(/^#/, '').toUpperCase();
  if (/^[0-9A-F]{6}$/.test(cleaned)) return `FF${cleaned}`;
  if (/^[0-9A-F]{3}$/.test(cleaned)) {
    return `FF${cleaned[0]}${cleaned[0]}${cleaned[1]}${cleaned[1]}${cleaned[2]}${cleaned[2]}`;
  }
  return `FF${fallback}`;
}

function darkenHex(hex: string, factor = 0.72): string {
  const clean = normalizeArgb(hex).slice(2);
  const r = Math.max(0, Math.min(255, Math.round(parseInt(clean.slice(0, 2), 16) * factor)));
  const g = Math.max(0, Math.min(255, Math.round(parseInt(clean.slice(2, 4), 16) * factor)));
  const b = Math.max(0, Math.min(255, Math.round(parseInt(clean.slice(4, 6), 16) * factor)));
  return `FF${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`.toUpperCase();
}

function sanitizeSheetName(name: string, used: Set<string>, fallbackIdx: number): string {
  // Excel forbids : \ / ? * [ ] and leading/trailing single quote, max 31 UTF-16 chars
  let base = String(name || '')
    .replace(/[:\\/?*\[\]]+/g, ' ')
    .replace(/^'+|'+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!base) base = `Sheet ${fallbackIdx}`;
  base = base.slice(0, 31).trim();
  let candidate = base;
  let suffix = 2;
  while (used.has(candidate.toLowerCase())) {
    const tag = ` (${suffix++})`;
    candidate = `${base.slice(0, Math.max(1, 31 - tag.length)).trim()}${tag}`;
  }
  used.add(candidate.toLowerCase());
  return candidate;
}

function estimateDisplayWidth(value: string): number {
  if (!value) return 0;
  let maxLine = 0;
  for (const line of value.split(/\r?\n/)) {
    let w = 0;
    for (const ch of line) {
      const code = ch.codePointAt(0) ?? 0;
      if (code >= 0x0600 && code <= 0x06ff) {
        w += 1.18; // Arabic glyphs need slightly extra room in Excel Cairo/Calibri
      } else if (code > 0x2e80) {
        w += 1.8;
      } else if (ch === 'W' || ch === 'M' || ch === '%') {
        w += 1.25;
      } else {
        w += 1.0;
      }
    }
    if (w > maxLine) maxLine = w;
  }
  return maxLine;
}

function isCellObject(v: ExcelCellInput): v is ExcelCellObject {
  return typeof v === 'object' && v !== null && 'value' in v;
}

// ---------------------------------------------------------------------------
// Dynamic OOXML Style Registry (deduplicates fills, fonts, borders, xfs)
// ---------------------------------------------------------------------------

interface StyleRegistry {
  addStyle: (spec: {
    fontName?: string;
    fontSize?: number;
    bold?: boolean;
    italic?: boolean;
    fontColor?: string;
    fillColor?: string;
    border?: 'none' | 'thin' | 'header' | 'total' | 'kpi';
    align?: 'left' | 'center' | 'right' | 'general';
    valign?: 'top' | 'center' | 'bottom';
    wrap?: boolean;
    rtl?: boolean;
    numFmtId?: number;
  }) => number;
  buildXml: () => string;
}

const CUSTOM_NUM_FMTS: Array<{ id: number; code: string }> = [
  { id: 164, code: '#,##0' },
  { id: 165, code: '#,##0.00' },
  { id: 166, code: '#,##0.###' },
  { id: 167, code: '#,##0.00;-#,##0.00;"0.00"' },
  { id: 168, code: '0.00"%"' },
];

function formatToNumFmtId(fmt?: ExcelCellFormat): number {
  switch (fmt) {
    case 'integer':
      return 164;
    case 'number':
      return 165;
    case 'qty':
      return 166;
    case 'currency':
      return 167;
    case 'percent':
      return 168;
    default:
      return 0;
  }
}

function createStyleRegistry(): StyleRegistry {
  const fonts: string[] = [
    '<font><sz val="10"/><color rgb="FF0F172A"/><name val="Calibri"/></font>',
  ];
  const fontMap = new Map<string, number>([[fonts[0], 0]]);

  // Per OOXML spec: fills[0] MUST be none and fills[1] MUST be gray125
  const fills: string[] = [
    '<fill><patternFill patternType="none"/></fill>',
    '<fill><patternFill patternType="gray125"/></fill>',
  ];
  const fillMap = new Map<string, number>([
    [fills[0], 0],
    [fills[1], 1],
  ]);

  const borders: string[] = [
    '<border><left/><right/><top/><bottom/><diagonal/></border>', // 0: none
    '<border><left style="thin"><color rgb="FFCBD5E1"/></left><right style="thin"><color rgb="FFCBD5E1"/></right><top style="thin"><color rgb="FFCBD5E1"/></top><bottom style="thin"><color rgb="FFCBD5E1"/></bottom><diagonal/></border>', // 1: thin
    '<border><left style="thin"><color rgb="FF334155"/></left><right style="thin"><color rgb="FF334155"/></right><top style="medium"><color rgb="FF0F172A"/></top><bottom style="medium"><color rgb="FF0F172A"/></bottom><diagonal/></border>', // 2: header
    '<border><left style="thin"><color rgb="FF94A3B8"/></left><right style="thin"><color rgb="FF94A3B8"/></right><top style="medium"><color rgb="FF0F172A"/></top><bottom style="double"><color rgb="FF0F172A"/></bottom><diagonal/></border>', // 3: total
    '<border><left style="thin"><color rgb="FF94A3B8"/></left><right style="thin"><color rgb="FF94A3B8"/></right><top style="thin"><color rgb="FF94A3B8"/></top><bottom style="medium"><color rgb="FF475569"/></bottom><diagonal/></border>', // 4: kpi
  ];

  const xfs: string[] = [
    '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>',
  ];
  const xfMap = new Map<string, number>([[xfs[0], 0]]);

  const getFontId = (xml: string) => {
    const ex = fontMap.get(xml);
    if (ex !== undefined) return ex;
    const id = fonts.length;
    fonts.push(xml);
    fontMap.set(xml, id);
    return id;
  };

  const getFillId = (argb?: string) => {
    if (!argb) return 0;
    const xml = `<fill><patternFill patternType="solid"><fgColor rgb="${argb}"/><bgColor indexed="64"/></patternFill></fill>`;
    const ex = fillMap.get(xml);
    if (ex !== undefined) return ex;
    const id = fills.length;
    fills.push(xml);
    fillMap.set(xml, id);
    return id;
  };

  const borderToId = (b?: 'none' | 'thin' | 'header' | 'total' | 'kpi') => {
    if (b === 'thin') return 1;
    if (b === 'header') return 2;
    if (b === 'total') return 3;
    if (b === 'kpi') return 4;
    return 0;
  };

  return {
    addStyle(spec) {
      const fXml = `<font>${spec.bold ? '<b/>' : ''}${spec.italic ? '<i/>' : ''}<sz val="${spec.fontSize ?? 10}"/><color rgb="${spec.fontColor ?? 'FF0F172A'}"/><name val="${xmlEsc(spec.fontName ?? 'Calibri')}"/></font>`;
      const fontId = getFontId(fXml);
      const fillId = getFillId(spec.fillColor);
      const borderId = borderToId(spec.border);
      const numFmtId = spec.numFmtId ?? 0;

      const alignAttrs: string[] = [];
      if (spec.align && spec.align !== 'general') alignAttrs.push(`horizontal="${spec.align}"`);
      alignAttrs.push(`vertical="${spec.valign ?? 'center'}"`);
      if (spec.wrap) alignAttrs.push('wrapText="1"');
      if (spec.rtl) alignAttrs.push('readingOrder="2"');

      const xfXml = `<xf numFmtId="${numFmtId}" fontId="${fontId}" fillId="${fillId}" borderId="${borderId}" xfId="0"${numFmtId ? ' applyNumberFormat="1"' : ''} applyFont="1"${fillId ? ' applyFill="1"' : ''}${borderId ? ' applyBorder="1"' : ''} applyAlignment="1"><alignment ${alignAttrs.join(' ')}/></xf>`;
      const ex = xfMap.get(xfXml);
      if (ex !== undefined) return ex;
      const id = xfs.length;
      xfs.push(xfXml);
      xfMap.set(xfXml, id);
      return id;
    },
    buildXml() {
      const fmtsXml = CUSTOM_NUM_FMTS.map(
        (f) => `<numFmt numFmtId="${f.id}" formatCode="${xmlEsc(f.code)}"/>`
      ).join('');
      return (
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
        `<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">` +
        `<numFmts count="${CUSTOM_NUM_FMTS.length}">${fmtsXml}</numFmts>` +
        `<fonts count="${fonts.length}">${fonts.join('')}</fonts>` +
        `<fills count="${fills.length}">${fills.join('')}</fills>` +
        `<borders count="${borders.length}">${borders.join('')}</borders>` +
        `<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>` +
        `<cellXfs count="${xfs.length}">${xfs.join('')}</cellXfs>` +
        `<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>` +
        `</styleSheet>`
      );
    },
  };
}

// ---------------------------------------------------------------------------
// Shared String Table (deduplicated text cells for max Excel compatibility)
// ---------------------------------------------------------------------------

interface SharedStrings {
  intern: (text: string) => number;
  buildXml: () => string;
}

function createSharedStrings(): SharedStrings {
  const list: string[] = [];
  const map = new Map<string, number>();
  let totalRefs = 0;
  return {
    intern(raw: string) {
      totalRefs += 1;
      const str = String(raw ?? '');
      const ex = map.get(str);
      if (ex !== undefined) return ex;
      const idx = list.length;
      list.push(str);
      map.set(str, idx);
      return idx;
    },
    buildXml() {
      const items = list
        .map((s) => `<si><t xml:space="preserve">${xmlEsc(s)}</t></si>`)
        .join('');
      return (
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
        `<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" count="${totalRefs}" uniqueCount="${list.length}">${items}</sst>`
      );
    },
  };
}

function toneToColor(tone?: ExcelCellTone): string {
  switch (tone) {
    case 'positive':
      return 'FF047857';
    case 'negative':
      return 'FFBE123C';
    case 'warning':
      return 'FFB45309';
    case 'muted':
      return 'FF475569';
    default:
      return 'FF0F172A';
  }
}

// ---------------------------------------------------------------------------
// Public API: Genuine Multi-Sheet OOXML `.xlsx` Builder
// ---------------------------------------------------------------------------

export function buildXlsxWorkbook(options: ExcelWorkbookOptions): Uint8Array {
  const createdAt = options.createdAt ?? new Date();
  const isoDate = createdAt.toISOString().replace(/\.\d{3}Z$/, 'Z');
  const creator = options.creator || 'BRAVO ERP 2027';
  const company = options.company || 'BRAVO ERP 2027';
  const docTitle = options.title || options.sheets[0]?.title || 'BRAVO ERP Export';

  const rawSheets = options.sheets.length > 0
    ? options.sheets
    : [{ name: 'Report', columns: ['Info'], rows: [['No data']] }];

  const styles = createStyleRegistry();
  const sst = createSharedStrings();
  const usedNames = new Set<string>();

  const sheetFiles: Array<{
    index: number;
    name: string;
    xml: string;
    printTitleRow: number | null;
  }> = [];

  for (let sIdx = 0; sIdx < rawSheets.length; sIdx++) {
    const def = rawSheets[sIdx];
    const sheetName = sanitizeSheetName(def.name, usedNames, sIdx + 1);
    const rtl = def.rtl !== false;
    const cols: ExcelColumnDef[] = (def.columns.length > 0 ? def.columns : [{ header: 'البيان' }]).map((c) =>
      typeof c === 'string' ? { header: c } : c
    );
    const colCount = cols.length;
    const lastColLetter = colIndexToLetter(colCount - 1);

    const accent = normalizeArgb(def.accentHex, '0F172A');
    const accentDark = darkenHex(accent, 0.7);

    // Pre-register styles for this sheet
    const titleStyle = styles.addStyle({
      fontSize: 14,
      bold: true,
      fontColor: 'FFFFFFFF',
      fillColor: accentDark,
      align: rtl ? 'right' : 'left',
      rtl,
      wrap: true,
    });
    const subStyle = styles.addStyle({
      fontSize: 9.5,
      italic: false,
      fontColor: 'FF1E293B',
      fillColor: 'FFF1F5F9',
      border: 'thin',
      align: rtl ? 'right' : 'left',
      rtl,
      wrap: true,
    });
    const kpiLabelStyle = styles.addStyle({
      fontSize: 8.5,
      bold: true,
      fontColor: 'FF475569',
      fillColor: 'FFF8FAFC',
      border: 'thin',
      align: 'center',
      rtl,
      wrap: true,
    });
    const headerStyle = styles.addStyle({
      fontSize: 10,
      bold: true,
      fontColor: 'FFFFFFFF',
      fillColor: accent,
      border: 'header',
      align: 'center',
      rtl,
      wrap: true,
    });
    const footerNoteStyle = styles.addStyle({
      fontSize: 9,
      italic: true,
      fontColor: 'FF475569',
      fillColor: 'FFF8FAFC',
      border: 'thin',
      align: rtl ? 'right' : 'left',
      rtl,
      wrap: true,
    });

    // Track column widths based on header, KPIs, data, and totals
    const colWidths = cols.map((c) => Math.max(c.minWidth ?? 10, estimateDisplayWidth(c.header) + 4));

    const rowXmls: string[] = [];
    const merges: string[] = [];
    let rowNum = 1;

    // 1. Optional Letterhead Title Row
    if (def.title) {
      const si = sst.intern(def.title);
      const cells: string[] = [`<c r="A${rowNum}" t="s" s="${titleStyle}"><v>${si}</v></c>`];
      for (let c = 1; c < colCount; c++) {
        cells.push(`<c r="${colIndexToLetter(c)}${rowNum}" s="${titleStyle}"/>`);
      }
      rowXmls.push(`<row r="${rowNum}" ht="30" customHeight="1">${cells.join('')}</row>`);
      if (colCount > 1) merges.push(`A${rowNum}:${lastColLetter}${rowNum}`);
      rowNum++;
    }

    // 2. Optional Subtitle / Metadata Row
    const subParts: string[] = [];
    if (def.subtitle) subParts.push(def.subtitle);
    if (def.currencyCode) subParts.push(`${rtl ? 'العملة' : 'Currency'}: ${def.currencyCode}`);
    if (subParts.length > 0) {
      const si = sst.intern(subParts.join('  ·  '));
      const cells: string[] = [`<c r="A${rowNum}" t="s" s="${subStyle}"><v>${si}</v></c>`];
      for (let c = 1; c < colCount; c++) {
        cells.push(`<c r="${colIndexToLetter(c)}${rowNum}" s="${subStyle}"/>`);
      }
      rowXmls.push(`<row r="${rowNum}" ht="20" customHeight="1">${cells.join('')}</row>`);
      if (colCount > 1) merges.push(`A${rowNum}:${lastColLetter}${rowNum}`);
      rowNum++;
    }

    // 3. Optional KPI Summary Strip
    if (def.kpis && def.kpis.length > 0) {
      rowXmls.push(`<row r="${rowNum}" ht="8" customHeight="1"/>`);
      rowNum++;

      const kpis = def.kpis.slice(0, Math.max(1, colCount));
      const labelCells: string[] = [];
      const valCells: string[] = [];
      const span = Math.max(1, Math.floor(colCount / kpis.length));
      let curCol = 0;

      for (let k = 0; k < kpis.length && curCol < colCount; k++) {
        const item = kpis[k];
        const endCol = k === kpis.length - 1 ? colCount - 1 : Math.min(colCount - 1, curCol + span - 1);
        const startL = colIndexToLetter(curCol);
        const endL = colIndexToLetter(endCol);

        const lblSi = sst.intern(item.label);
        labelCells.push(`<c r="${startL}${rowNum}" t="s" s="${kpiLabelStyle}"><v>${lblSi}</v></c>`);
        for (let c = curCol + 1; c <= endCol; c++) {
          labelCells.push(`<c r="${colIndexToLetter(c)}${rowNum}" s="${kpiLabelStyle}"/>`);
        }

        const isNum = typeof item.value === 'number' && Number.isFinite(item.value);
        const kpiValStyle = styles.addStyle({
          fontSize: 11,
          bold: true,
          fontColor: toneToColor(item.tone),
          fillColor: 'FFFFFFFF',
          border: 'kpi',
          align: 'center',
          rtl: !isNum && rtl,
          numFmtId: isNum ? formatToNumFmtId(item.format ?? 'number') : 0,
        });
        if (isNum) {
          valCells.push(`<c r="${startL}${rowNum + 1}" s="${kpiValStyle}"><v>${item.value}</v></c>`);
        } else {
          const valSi = sst.intern(String(item.value ?? ''));
          valCells.push(`<c r="${startL}${rowNum + 1}" t="s" s="${kpiValStyle}"><v>${valSi}</v></c>`);
        }
        for (let c = curCol + 1; c <= endCol; c++) {
          valCells.push(`<c r="${colIndexToLetter(c)}${rowNum + 1}" s="${kpiValStyle}"/>`);
        }

        if (endCol > curCol) {
          merges.push(`${startL}${rowNum}:${endL}${rowNum}`);
          merges.push(`${startL}${rowNum + 1}:${endL}${rowNum + 1}`);
        } else {
          colWidths[curCol] = Math.max(
            colWidths[curCol],
            estimateDisplayWidth(item.label) + 3,
            estimateDisplayWidth(String(item.value ?? '')) + 3
          );
        }
        curCol = endCol + 1;
      }

      rowXmls.push(`<row r="${rowNum}" ht="18" customHeight="1">${labelCells.join('')}</row>`);
      rowXmls.push(`<row r="${rowNum + 1}" ht="24" customHeight="1">${valCells.join('')}</row>`);
      rowNum += 2;
    }

    // Spacer row if banner was rendered
    if (rowNum > 1) {
      rowXmls.push(`<row r="${rowNum}" ht="7" customHeight="1"/>`);
      rowNum++;
    }

    // 4. Table Header Row
    const headerRowNum = rowNum;
    const hdrCells = cols.map((col, cIdx) => {
      const si = sst.intern(col.header);
      return `<c r="${colIndexToLetter(cIdx)}${headerRowNum}" t="s" s="${headerStyle}"><v>${si}</v></c>`;
    });
    rowXmls.push(`<row r="${headerRowNum}" ht="26" customHeight="1">${hdrCells.join('')}</row>`);
    rowNum++;

    // 5. Data Rows
    const dataStartRow = rowNum;
    const colSums = new Array<number>(colCount).fill(0);
    const colCounts = new Array<number>(colCount).fill(0);

    for (let rIdx = 0; rIdx < def.rows.length; rIdx++) {
      const row = def.rows[rIdx];
      const isEven = rIdx % 2 === 1;
      const fillColor = isEven ? 'FFF8FAFC' : 'FFFFFFFF';
      const cellsXml: string[] = [];
      let maxLines = 1;

      for (let cIdx = 0; cIdx < colCount; cIdx++) {
        const rawCell = row[cIdx];
        const colDef = cols[cIdx];
        const cellObj: ExcelCellObject = isCellObject(rawCell) ? rawCell : { value: rawCell };
        const val = cellObj.value;
        const fmt = cellObj.format ?? colDef.format;
        const tone = cellObj.tone ?? 'default';
        const ref = `${colIndexToLetter(cIdx)}${rowNum}`;

        const isNum = typeof val === 'number' && Number.isFinite(val);
        const isBool = typeof val === 'boolean';
        const effectiveFmt: ExcelCellFormat = fmt ?? (isNum ? 'number' : 'text');

        const align: 'left' | 'center' | 'right' =
          effectiveFmt === 'center' || effectiveFmt === 'date'
            ? 'center'
            : isNum || effectiveFmt === 'currency' || effectiveFmt === 'number' || effectiveFmt === 'qty' || effectiveFmt === 'integer' || effectiveFmt === 'percent'
              ? 'center'
              : rtl
                ? 'right'
                : 'left';

        const styleId = styles.addStyle({
          fontSize: 10,
          bold: tone === 'bold' || tone === 'positive' || tone === 'negative',
          fontColor: toneToColor(tone),
          fillColor,
          border: 'thin',
          align,
          wrap: effectiveFmt === 'text',
          rtl: !isNum && rtl,
          numFmtId: isNum || cellObj.formula ? formatToNumFmtId(effectiveFmt) : 0,
        });

        if (cellObj.formula) {
          const cached = isNum ? `<v>${val}</v>` : '';
          cellsXml.push(`<c r="${ref}" s="${styleId}"><f>${xmlEsc(cellObj.formula)}</f>${cached}</c>`);
          if (isNum) {
            colSums[cIdx] += val;
            colCounts[cIdx] += 1;
            colWidths[cIdx] = Math.max(colWidths[cIdx], val.toFixed(2).length + 5);
          }
        } else if (isNum) {
          cellsXml.push(`<c r="${ref}" s="${styleId}"><v>${val}</v></c>`);
          colSums[cIdx] += val;
          colCounts[cIdx] += 1;
          const formattedLen = Math.abs(val) >= 1000 ? Math.floor(Math.abs(val)).toLocaleString('en-US').length + 4 : 9;
          colWidths[cIdx] = Math.max(colWidths[cIdx], formattedLen + 2);
        } else if (isBool) {
          const si = sst.intern(val ? (rtl ? 'نعم' : 'Yes') : (rtl ? 'لا' : 'No'));
          cellsXml.push(`<c r="${ref}" t="s" s="${styleId}"><v>${si}</v></c>`);
        } else if (val === null || val === undefined || val === '') {
          cellsXml.push(`<c r="${ref}" s="${styleId}"/>`);
        } else {
          const str = String(val);
          colCounts[cIdx] += 1;
          const lineCount = str.split(/\r?\n/).length;
          if (lineCount > maxLines) maxLines = lineCount;
          const si = sst.intern(str);
          cellsXml.push(`<c r="${ref}" t="s" s="${styleId}"><v>${si}</v></c>`);
          colWidths[cIdx] = Math.max(colWidths[cIdx], estimateDisplayWidth(str) + 3);
        }
      }

      const ht = Math.min(90, Math.max(20, maxLines * 15 + 5));
      rowXmls.push(`<row r="${rowNum}" ht="${ht}" customHeight="1">${cellsXml.join('')}</row>`);
      rowNum++;
    }
    const dataEndRow = rowNum - 1;

    // 6. Totals Row (explicit OR auto-generated from column `total` config)
    const hasAutoTotals = !def.totalsRow && def.rows.length > 0 && cols.some((c) => Boolean(c.total));
    if (def.totalsRow || hasAutoTotals) {
      const cellsXml: string[] = [];
      for (let cIdx = 0; cIdx < colCount; cIdx++) {
        const colDef = cols[cIdx];
        const colL = colIndexToLetter(cIdx);
        const ref = `${colL}${rowNum}`;

        let cellObj: ExcelCellObject;
        if (def.totalsRow) {
          const raw = def.totalsRow[cIdx];
          cellObj = isCellObject(raw) ? raw : { value: raw };
        } else if (colDef.total === 'sum') {
          cellObj = {
            value: Number(colSums[cIdx].toFixed(4)),
            formula: `SUM(${colL}${dataStartRow}:${colL}${dataEndRow})`,
            format: colDef.format ?? 'number',
          };
        } else if (colDef.total === 'avg') {
          const avg = colCounts[cIdx] > 0 ? colSums[cIdx] / colCounts[cIdx] : 0;
          cellObj = {
            value: Number(avg.toFixed(4)),
            formula: `AVERAGE(${colL}${dataStartRow}:${colL}${dataEndRow})`,
            format: colDef.format ?? 'number',
          };
        } else if (colDef.total === 'count') {
          cellObj = {
            value: colCounts[cIdx],
            formula: `COUNTA(${colL}${dataStartRow}:${colL}${dataEndRow})`,
            format: 'integer',
          };
        } else if (typeof colDef.total === 'string' && colDef.total.length > 0) {
          cellObj = { value: colDef.total, format: 'text' };
        } else {
          cellObj = { value: '' };
        }

        const isNum = typeof cellObj.value === 'number' && Number.isFinite(cellObj.value);
        const fmt = cellObj.format ?? colDef.format ?? (isNum ? 'number' : 'text');
        const totStyle = styles.addStyle({
          fontSize: 10,
          bold: true,
          fontColor: toneToColor(cellObj.tone),
          fillColor: 'FFE2E8F0',
          border: 'total',
          align: isNum || cellObj.formula ? 'center' : rtl ? 'right' : 'left',
          rtl: !isNum && rtl,
          numFmtId: isNum || cellObj.formula ? formatToNumFmtId(fmt) : 0,
        });

        if (cellObj.formula) {
          const cached = isNum ? `<v>${cellObj.value}</v>` : '';
          cellsXml.push(`<c r="${ref}" s="${totStyle}"><f>${xmlEsc(cellObj.formula)}</f>${cached}</c>`);
        } else if (isNum) {
          cellsXml.push(`<c r="${ref}" s="${totStyle}"><v>${cellObj.value}</v></c>`);
        } else if (cellObj.value !== null && cellObj.value !== undefined && cellObj.value !== '') {
          const str = String(cellObj.value);
          const si = sst.intern(str);
          cellsXml.push(`<c r="${ref}" t="s" s="${totStyle}"><v>${si}</v></c>`);
          colWidths[cIdx] = Math.max(colWidths[cIdx], estimateDisplayWidth(str) + 4);
        } else {
          cellsXml.push(`<c r="${ref}" s="${totStyle}"/>`);
        }
      }
      rowXmls.push(`<row r="${rowNum}" ht="24" customHeight="1">${cellsXml.join('')}</row>`);
      rowNum++;
    }

    // 7. Optional Footer Note
    if (def.footerNote) {
      rowXmls.push(`<row r="${rowNum}" ht="7" customHeight="1"/>`);
      rowNum++;
      const si = sst.intern(def.footerNote);
      const cells: string[] = [`<c r="A${rowNum}" t="s" s="${footerNoteStyle}"><v>${si}</v></c>`];
      for (let c = 1; c < colCount; c++) {
        cells.push(`<c r="${colIndexToLetter(c)}${rowNum}" s="${footerNoteStyle}"/>`);
      }
      rowXmls.push(`<row r="${rowNum}" ht="19" customHeight="1">${cells.join('')}</row>`);
      if (colCount > 1) merges.push(`A${rowNum}:${lastColLetter}${rowNum}`);
      rowNum++;
    }

    // Clamp column widths cleanly
    const colsXml = cols
      .map((c, i) => {
        const minW = c.minWidth ?? 10;
        const maxW = c.maxWidth ?? 46;
        const w = Math.max(minW, Math.min(maxW, Math.ceil(colWidths[i])));
        return `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`;
      })
      .join('');

    const freezePane =
      def.freezeHeader !== false
        ? `<pane ySplit="${headerRowNum}" topLeftCell="A${headerRowNum + 1}" activePane="bottomLeft" state="frozen"/>`
        : '';

    const autoFilterXml =
      def.autoFilter !== false && def.rows.length > 0
        ? `<autoFilter ref="A${headerRowNum}:${lastColLetter}${dataEndRow}"/>`
        : '';

    const mergesXml =
      merges.length > 0
        ? `<mergeCells count="${merges.length}">${merges.map((m) => `<mergeCell ref="${m}"/>`).join('')}</mergeCells>`
        : '';

    const orientation = def.orientation ?? (colCount >= 6 ? 'landscape' : 'portrait');
    const lastRowNum = Math.max(1, rowNum - 1);

    const sheetXml =
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
      `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">` +
      `<sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>` +
      `<dimension ref="A1:${lastColLetter}${lastRowNum}"/>` +
      `<sheetViews><sheetView workbookViewId="0"${rtl ? ' rightToLeft="1"' : ''}${sIdx === 0 ? ' tabSelected="1"' : ''}>${freezePane}</sheetView></sheetViews>` +
      `<sheetFormatPr defaultRowHeight="20"/>` +
      `<cols>${colsXml}</cols>` +
      `<sheetData>${rowXmls.join('')}</sheetData>` +
      autoFilterXml +
      mergesXml +
      `<pageMargins left="0.35" right="0.35" top="0.45" bottom="0.45" header="0.2" footer="0.2"/>` +
      `<pageSetup paperSize="9" orientation="${orientation}" fitToWidth="1" fitToHeight="0"/>` +
      `<headerFooter><oddFooter>&amp;L${xmlEsc(company)}&amp;C&amp;A&amp;R&amp;P / &amp;N</oddFooter></headerFooter>` +
      `</worksheet>`;

    sheetFiles.push({
      index: sIdx + 1,
      name: sheetName,
      xml: sheetXml,
      printTitleRow: headerRowNum,
    });
  }

  // Build OPC package files
  const contentTypesXml =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
    `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>` +
    `<Default Extension="xml" ContentType="application/xml"/>` +
    `<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>` +
    sheetFiles
      .map(
        (s) =>
          `<Override PartName="/xl/worksheets/sheet${s.index}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`
      )
      .join('') +
    `<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>` +
    `<Override PartName="/xl/sharedStrings.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sharedStrings+xml"/>` +
    `<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>` +
    `<Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/>` +
    `</Types>`;

  const rootRelsXml =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
    `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>` +
    `<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>` +
    `<Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/>` +
    `</Relationships>`;

  const definedNames = sheetFiles
    .filter((s) => s.printTitleRow !== null)
    .map(
      (s) =>
        `<definedName name="_xlnm.Print_Titles" localSheetId="${s.index - 1}">'${xmlEsc(s.name.replace(/'/g, "''"))}'!$${s.printTitleRow}:$${s.printTitleRow}</definedName>`
    )
    .join('');

  const workbookXml =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">` +
    `<bookViews><workbookView activeTab="0"/></bookViews>` +
    `<sheets>` +
    sheetFiles
      .map((s) => `<sheet name="${xmlEsc(s.name)}" sheetId="${s.index}" r:id="rId${s.index}"/>`)
      .join('') +
    `</sheets>` +
    (definedNames ? `<definedNames>${definedNames}</definedNames>` : '') +
    `</workbook>`;

  const stylesRelId = sheetFiles.length + 1;
  const sstRelId = sheetFiles.length + 2;
  const workbookRelsXml =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
    sheetFiles
      .map(
        (s) =>
          `<Relationship Id="rId${s.index}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${s.index}.xml"/>`
      )
      .join('') +
    `<Relationship Id="rId${stylesRelId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>` +
    `<Relationship Id="rId${sstRelId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/sharedStrings" Target="sharedStrings.xml"/>` +
    `</Relationships>`;

  const coreXml =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">` +
    `<dc:title>${xmlEsc(docTitle)}</dc:title>` +
    `<dc:creator>${xmlEsc(creator)}</dc:creator>` +
    `<cp:lastModifiedBy>${xmlEsc(creator)}</cp:lastModifiedBy>` +
    `<dcterms:created xsi:type="dcterms:W3CDTF">${isoDate}</dcterms:created>` +
    `<dcterms:modified xsi:type="dcterms:W3CDTF">${isoDate}</dcterms:modified>` +
    `</cp:coreProperties>`;

  const appXml =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties">` +
    `<Application>BRAVO ERP 2027</Application>` +
    `<Company>${xmlEsc(company)}</Company>` +
    `</Properties>`;

  const zipEntries: ZipEntry[] = [
    { name: '[Content_Types].xml', data: encodeUtf8(contentTypesXml) },
    { name: '_rels/.rels', data: encodeUtf8(rootRelsXml) },
    { name: 'docProps/core.xml', data: encodeUtf8(coreXml) },
    { name: 'docProps/app.xml', data: encodeUtf8(appXml) },
    { name: 'xl/workbook.xml', data: encodeUtf8(workbookXml) },
    { name: 'xl/_rels/workbook.xml.rels', data: encodeUtf8(workbookRelsXml) },
    { name: 'xl/styles.xml', data: encodeUtf8(styles.buildXml()) },
    { name: 'xl/sharedStrings.xml', data: encodeUtf8(sst.buildXml()) },
    ...sheetFiles.map((s) => ({
      name: `xl/worksheets/sheet${s.index}.xml`,
      data: encodeUtf8(s.xml),
    })),
  ];

  return buildZipArchive(zipEntries, createdAt);
}

// ---------------------------------------------------------------------------
// Safe UTF-8 BOM CSV Builder (RFC 4180 + formula-injection neutralization)
// ---------------------------------------------------------------------------

const NUMERIC_TEXT_RE = /^[+-]?\d+(\.\d+)?%?$/;

/**
 * Generates an Excel-friendly UTF-8 BOM CSV string.
 * Neutralizes spreadsheet formula injection (`=`, `+`, `-`, `@`, `\t`, `\r`)
 * on untrusted text values while keeping genuine numbers (including negative numbers) untouched.
 */
export function buildSafeUtf8Csv(
  headers: string[],
  rows: (string | number | boolean | null | undefined)[][]
): string {
  const esc = (raw: string | number | boolean | null | undefined): string => {
    if (raw === null || raw === undefined) return '';
    if (typeof raw === 'number') return Number.isFinite(raw) ? String(raw) : '';
    if (typeof raw === 'boolean') return raw ? 'TRUE' : 'FALSE';
    let s = String(raw);
    if (
      s.length > 0 &&
      /^[=+\-@\t\r]/.test(s) &&
      !NUMERIC_TEXT_RE.test(s.trim())
    ) {
      s = `'${s}`;
    }
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return (
    '\uFEFF' +
    [headers.map(esc).join(','), ...rows.map((r) => r.map(esc).join(','))].join('\r\n')
  );
}
