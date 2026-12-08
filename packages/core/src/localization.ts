export type LocaleCode = 'ar' | 'en' | 'fr';
export type ResolvedNumeralStyle = 'western' | 'arabic_indic';
export type NumeralStyle = 'auto' | ResolvedNumeralStyle;
export type ArabicDecimalSep = 'momayyez' | 'dot' | 'comma';
export type ThousandsSepMode = 'auto' | 'arabic_comma' | 'comma' | 'space' | 'none';
export type ArabicPercentSign = 'standard' | 'arabic';
export type UnitLabelDisplay = 'auto' | 'short_ar' | 'name_ar' | 'name_en' | 'code' | 'both';
export type UnitBadgeShape = 'plain' | 'soft' | 'pill' | 'outline';

export interface NumeralFormatOptions {
  arabicDecimalSep?: ArabicDecimalSep;
  thousandsSep?: ThousandsSepMode;
  arabicPercentSign?: ArabicPercentSign;
}

export interface NumeralFormatPolicy {
  style: NumeralStyle;
  arabicDecimalSep: ArabicDecimalSep;
  thousandsSep: ThousandsSepMode;
  arabicPercentSign: ArabicPercentSign;
  autoConvertDom: boolean;
  normalizeArabicInput: boolean;
  moneyDecimalsMode: 'auto' | 'fixed';
  moneyDecimals: number;
  qtyDecimals: number;
}

export const DEFAULT_NUMERAL_POLICY: NumeralFormatPolicy = {
  style: 'western',
  arabicDecimalSep: 'momayyez',
  thousandsSep: 'auto',
  arabicPercentSign: 'standard',
  autoConvertDom: true,
  normalizeArabicInput: true,
  moneyDecimalsMode: 'auto',
  moneyDecimals: 2,
  qtyDecimals: 2,
};

const ARABIC_INDIC_DIGITS = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];
const DIGIT_CHAR_TO_WESTERN: Record<string, string> = {
  '٠': '0', '١': '1', '٢': '2', '٣': '3', '٤': '4',
  '٥': '5', '٦': '6', '٧': '7', '٨': '8', '٩': '9',
  '۰': '0', '۱': '1', '۲': '2', '۳': '3', '۴': '4',
  '۵': '5', '۶': '6', '۷': '7', '۸': '8', '۹': '9',
};

const ANY_LOCALIZED_DIGIT_RE = /[٠-٩۰-۹]/g;
const ANY_DIGIT_OR_SEP_RE = /[0-9٠-٩۰-۹٫٬٪]/;

/**
 * Matches technical tokens whose embedded ASCII digits must stay untouched when
 * rendering Arabic-Indic numerals (URLs, emails, UUIDs, CSS hex colors, SHA hashes,
 * Latin-prefixed SKU/document/crypto identifiers like RM-WTR-01, AES-256-GCM, Ed25519).
 */
const PROTECTED_TECHNICAL_TOKEN_RE =
  /https?:\/\/[^\s<>'"]+|www\.[^\s<>'"]+|[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}|\b[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}\b|#[0-9a-fA-F]{3,8}\b|\b(?=[0-9a-fA-F]*[a-fA-F])(?=[0-9a-fA-F]*[0-9])[0-9a-fA-F]{8,}\b|(?<![0-9])[A-Za-z][A-Za-z0-9_.-]*[0-9][A-Za-z0-9_.-]*/g;

export function isValidNumeralStyle(value: unknown): value is NumeralStyle {
  return value === 'auto' || value === 'western' || value === 'arabic_indic';
}

export function isValidArabicDecimalSep(value: unknown): value is ArabicDecimalSep {
  return value === 'momayyez' || value === 'dot' || value === 'comma';
}

export function isValidThousandsSep(value: unknown): value is ThousandsSepMode {
  return (
    value === 'auto' ||
    value === 'arabic_comma' ||
    value === 'comma' ||
    value === 'space' ||
    value === 'none'
  );
}

export function isValidArabicPercentSign(value: unknown): value is ArabicPercentSign {
  return value === 'standard' || value === 'arabic';
}

export function isValidUnitLabelDisplay(value: unknown): value is UnitLabelDisplay {
  return (
    value === 'auto' ||
    value === 'short_ar' ||
    value === 'name_ar' ||
    value === 'name_en' ||
    value === 'code' ||
    value === 'both'
  );
}

export function isValidUnitBadgeShape(value: unknown): value is UnitBadgeShape {
  return value === 'plain' || value === 'soft' || value === 'pill' || value === 'outline';
}

export function clampDecimals(value: unknown, fallback = 2): number {
  const n = Math.round(Number(value));
  if (!Number.isFinite(n)) return fallback;
  return Math.max(0, Math.min(4, n));
}

export function resolveNumeralStyle(
  style: NumeralStyle | string | null | undefined,
  locale: LocaleCode = 'ar'
): ResolvedNumeralStyle {
  if (style === 'arabic_indic') return 'arabic_indic';
  if (style === 'western') return 'western';
  return locale === 'ar' ? 'arabic_indic' : 'western';
}

function getDecimalChar(style: ResolvedNumeralStyle, opts?: NumeralFormatOptions): string {
  if (style !== 'arabic_indic') return '.';
  const mode = opts?.arabicDecimalSep ?? 'momayyez';
  if (mode === 'dot') return '.';
  if (mode === 'comma') return ',';
  return '٫';
}

function getThousandsChar(style: ResolvedNumeralStyle, opts?: NumeralFormatOptions): string {
  const mode = opts?.thousandsSep ?? 'auto';
  if (mode === 'none') return '';
  if (mode === 'space') return '\u202F';
  if (mode === 'comma') return ',';
  if (mode === 'arabic_comma') return '٬';
  return style === 'arabic_indic' ? '٬' : ',';
}

/**
 * Normalize Eastern Arabic-Indic (٠-٩), Persian/Extended Arabic-Indic (۰-۹),
 * Arabic decimal (٫), Arabic thousands (٬), and Arabic percent (٪) to standard ASCII.
 */
export function normalizeDigitsToWestern(input: string): string {
  if (!input || !/[٠-٩۰-۹٫٬٪]/.test(input)) return input;
  return input
    .replace(ANY_LOCALIZED_DIGIT_RE, (ch) => DIGIT_CHAR_TO_WESTERN[ch] ?? ch)
    .replace(/(?<=[0-9])٫(?=[0-9])/g, '.')
    .replace(/(?<=[0-9])٫|٫(?=[0-9])/g, '.')
    .replace(/(?<=[0-9])٬(?=[0-9])/g, ',')
    .replace(/(?<=[0-9])٪/g, '%');
}

/**
 * Clean a numeric string containing Arabic-Indic, Persian, or Western digits and grouping
 * separators into a canonical Decimal/Number-safe ASCII string (e.g. "١٬٢٥٠٫٧٥" -> "1250.75").
 */
export function normalizeNumericString(input: string): string {
  const trimmed = input.trim();
  if (!trimmed) return '';
  const western = normalizeDigitsToWestern(trimmed);
  // Strip Arabic/ASCII thousands separators and thin/non-breaking spaces between digits
  return western
    .replace(/[\u00A0\u2009\u202F]/g, '')
    .replace(/(?<=[0-9]),(?=[0-9]{3}(?:[^0-9]|$))/g, '')
    .replace(/٫/g, '.')
    .replace(/٬/g, '');
}

/** Parse any Western, Arabic-Indic, or Persian number safely into a finite JS number. */
export function parseLocalizedNumber(value: unknown, fallback = 0): number {
  if (typeof value === 'number') return Number.isFinite(value) ? value : fallback;
  if (value === null || value === undefined) return fallback;
  const cleaned = normalizeNumericString(String(value));
  if (!cleaned) return fallback;
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : fallback;
}

function convertSegmentToArabicIndic(segment: string, opts?: NumeralFormatOptions): string {
  if (!segment || !ANY_DIGIT_OR_SEP_RE.test(segment)) return segment;
  // Normalize all Arabic-Indic & Persian digits/separators to canonical ASCII first
  const ascii = normalizeDigitsToWestern(segment);
  const decChar = getDecimalChar('arabic_indic', opts);
  const thouChar = getThousandsChar('arabic_indic', opts);
  const pctChar = opts?.arabicPercentSign === 'arabic' ? '٪' : '%';
  // Protect multi-segment dot tokens (e.g. 2027.4.1 or 06.12.2026) from decimal substitution
  let out = ascii
    .replace(/\b\d+\.\d+(?:\.\d+)+\b/g, (multi) => multi.replace(/\./g, '\uE000'))
    .replace(/(?<=[0-9]),(?=[0-9]{3}(?:[^0-9]|$))/g, '\uE001')
    .replace(/(?<=[0-9]),(?=[0-9])/g, '\uE001')
    .replace(/(?<=[0-9])\.(?=[0-9])/g, decChar)
    .replace(/\uE001/g, thouChar)
    .replace(/\uE000/g, '.');
  if (pctChar === '٪') {
    out = out.replace(/(?<=[0-9])%/g, '٪');
  }
  return out.replace(/[0-9]/g, (d) => ARABIC_INDIC_DIGITS[Number(d)] ?? d);
}

function convertSegmentToWestern(segment: string, opts?: NumeralFormatOptions): string {
  if (!segment || !ANY_DIGIT_OR_SEP_RE.test(segment)) return segment;
  let ascii = normalizeDigitsToWestern(segment);
  const mode = opts?.thousandsSep ?? 'auto';
  if (mode !== 'auto' && mode !== 'comma') {
    const thouChar = getThousandsChar('western', opts);
    ascii = ascii.replace(/(?<=[0-9]),(?=[0-9]{3}(?:[^0-9]|$))/g, thouChar);
  }
  return ascii;
}

/**
 * Convert standalone numbers inside arbitrary UI prose / table cells / badges / SVG text
 * while keeping URLs, emails, UUIDs, hex colors, SHA hashes, and SKU/crypto codes intact.
 */
export function convertLocalizedDigitsInText(
  input: string,
  style: ResolvedNumeralStyle,
  opts?: NumeralFormatOptions
): string {
  if (!input || !ANY_DIGIT_OR_SEP_RE.test(input)) return input;
  const needsCustomWesternSep =
    style === 'western' && opts?.thousandsSep && opts.thousandsSep !== 'auto' && opts.thousandsSep !== 'comma';
  if (style === 'western' && !needsCustomWesternSep) {
    return normalizeDigitsToWestern(input);
  }

  let out = '';
  let lastIndex = 0;
  PROTECTED_TECHNICAL_TOKEN_RE.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = PROTECTED_TECHNICAL_TOKEN_RE.exec(input)) !== null) {
    if (match.index > lastIndex) {
      const seg = input.slice(lastIndex, match.index);
      out += style === 'arabic_indic'
        ? convertSegmentToArabicIndic(seg, opts)
        : convertSegmentToWestern(seg, opts);
    }
    out += match[0];
    lastIndex = match.index + match[0].length;
  }
  if (lastIndex < input.length) {
    const tail = input.slice(lastIndex);
    out += style === 'arabic_indic'
      ? convertSegmentToArabicIndic(tail, opts)
      : convertSegmentToWestern(tail, opts);
  }
  return out;
}

export function isRtlLocale(locale: LocaleCode): boolean {
  return locale === 'ar';
}

export function formatDigits(
  input: string,
  style: NumeralStyle = 'western',
  locale: LocaleCode = 'ar',
  opts?: NumeralFormatOptions
): string {
  const resolved = resolveNumeralStyle(style, locale);
  return convertLocalizedDigitsInText(input, resolved, opts);
}

export function formatNumber(
  value: string | number | null | undefined,
  options: {
    decimals?: number;
    numeralStyle?: NumeralStyle;
    locale?: LocaleCode;
    arabicDecimalSep?: ArabicDecimalSep;
    thousandsSep?: ThousandsSepMode;
    arabicPercentSign?: ArabicPercentSign;
  } = {}
): string {
  const loc = options.locale ?? 'ar';
  const resolved = resolveNumeralStyle(options.numeralStyle ?? 'western', loc);
  const fmtOpts: NumeralFormatOptions = {
    arabicDecimalSep: options.arabicDecimalSep,
    thousandsSep: options.thousandsSep,
    arabicPercentSign: options.arabicPercentSign,
  };
  const num =
    typeof value === 'string'
      ? parseLocalizedNumber(value, Number.NaN)
      : Number(value ?? 0);
  if (!Number.isFinite(num)) return formatDigits('0', resolved, loc, fmtOpts);
  const decimals = clampDecimals(options.decimals ?? 2, 2);
  const formatted = num.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
  return formatDigits(formatted, resolved, loc, fmtOpts);
}

export function formatCurrency(
  value: string | number | null | undefined,
  currencyCode = 'EGP',
  options: {
    decimals?: number;
    numeralStyle?: NumeralStyle;
    locale?: LocaleCode;
    arabicDecimalSep?: ArabicDecimalSep;
    thousandsSep?: ThousandsSepMode;
    arabicPercentSign?: ArabicPercentSign;
  } = {}
): string {
  const loc = options.locale ?? 'ar';
  const code = (currencyCode || 'EGP').toUpperCase();
  const arSymbols: Record<string, string> = {
    EGP: 'ج.م',
    USD: 'دولار',
    EUR: 'يورو',
    SAR: 'ر.س',
    AED: 'د.إ',
    KWD: 'د.ك',
    QAR: 'ر.ق',
    BHD: 'د.ب',
    OMR: 'ر.ع',
    JOD: 'د.أ',
    MAD: 'د.م',
    GBP: 'ج.إ',
    TRY: 'ل.ت',
    CHF: 'ف.س',
  };
  const frSymbols: Record<string, string> = {
    EGP: 'LE',
    USD: '$ US',
    EUR: '€',
    SAR: 'RS',
    AED: 'DAE',
    KWD: 'DK',
    QAR: 'RQ',
    BHD: 'DB',
    OMR: 'RO',
    JOD: 'DJ',
    MAD: 'DH',
    GBP: '£',
    TRY: 'LT',
    CHF: 'FS',
  };
  const numStr = formatNumber(value, {
    decimals: options.decimals ?? 2,
    numeralStyle: options.numeralStyle,
    locale: loc,
    arabicDecimalSep: options.arabicDecimalSep,
    thousandsSep: options.thousandsSep,
    arabicPercentSign: options.arabicPercentSign,
  });
  const sym = loc === 'ar' ? (arSymbols[code] ?? code) : loc === 'fr' ? (frSymbols[code] ?? code) : code;
  return loc === 'en' ? `${sym} ${numStr}` : `${numStr} ${sym}`;
}

export const TRANSLATIONS: Record<LocaleCode, Record<string, string>> = {
  ar: {
    brandTitle: 'BRAVO ERP 2027',
    brandSubtitle: 'منصة التصنيع الصناعي وإدارة الأعمال',
    dashboard: 'لوحة القيادة',
    formulations: 'التركيبات الصناعية',
    costing: 'حاسبة التكاليف',
    inventory: 'المواد والمخازن',
    manufacturing: 'التصنيع والإنتاج',
    qc: 'مراقبة الجودة',
    purchasing: 'المشتريات',
    sales: 'المبيعات والفواتير',
    pos: 'نقطة البيع والكاشير',
    partners: 'العملاء والموردون',
    accounting: 'المحاسبة وشجرة الحسابات',
    reports: 'التقارير والأرباح',
    courses: 'الكورسات والكتب',
    controlPlane: 'إدارة العملاء والتراخيص',
    syncCenter: 'المزامنة ووضع Offline',
    updateCenter: 'مركز التحديثات',
    settings: 'التحكم المركزي',
    online: 'متصل',
    offline: 'غير متصل (Offline)',
    syncNow: 'مزامنة الآن',
    tableView: 'جدول',
    gridView: 'بطاقات',
    search: 'بحث سريع...',
    addNew: 'إضافة جديد',
    save: 'حفظ',
    cancel: 'إلغاء',
    resetDefault: 'استعادة الافتراضي',
    print: 'طباعة / PDF',
    exportExcel: 'تصدير Excel',
    exportCsv: 'تصدير CSV',
    approve: 'اعتماد',
    reject: 'رفض',
    delete: 'حذف',
    edit: 'تعديل',
    actions: 'إجراءات',
    status: 'الحالة',
    logout: 'تسجيل الخروج',
    login: 'تسجيل الدخول',
    detergents: 'المنظفات',
    cosmetics: 'مستحضرات التجميل',
    perfumes: 'العطور',
    all: 'الكل',
    draft: 'مسودة',
    approved: 'معتمد',
    in_progress: 'قيد التشغيل',
    qc_pending: 'بانتظار الجودة',
    completed: 'مكتمل',
    cancelled: 'ملغي',
    posted: 'مرحّل',
    paid: 'مدفوعة',
    unpaid: 'غير مدفوعة',
    partial: 'جزئية',
    overdue: 'متأخرة',
    issued: 'صادرة',
    returned: 'مرتجع',
    received: 'مستلم',
    ordered: 'مطلوب',
    quoted: 'مسعّر',
    open: 'مفتوح',
    closed: 'مغلق',
    verified: 'موثّقة',
    synced: 'متزامن',
    applied: 'مطبّق',
    installed: 'مثبّت',
    resolved: 'محلول',
    conflict: 'تعارض',
    running: 'قيد التنفيذ',
    rolling_out: 'جاري الطرح',
    paused: 'متوقف مؤقتًا',
    rolled_back: 'تم التراجع',
    failed: 'فشل',
    archived: 'مؤرشف',
    stable: 'مستقر',
    beta: 'تجريبي',
    reversed: 'معكوس',
    pending: 'معلّق',
    rejected: 'مرفوض',
    active: 'نشط',
    suspended: 'موقوف',
    expired: 'منتهي',
    monthly: 'شهري',
    annual: 'سنوي',
    lifetime: 'ترخيص دائم',
    available: 'متاح',
    quarantined: 'معزول (مرفوض جودة)',
    depleted: 'نافد',
    more: 'المزيد',
    groupCore: 'التشغيل الصناعي',
    groupTrade: 'التجارة والمالية',
    groupPlatform: 'المنصة وSaaS',
    licenseGrace: 'مهلة Offline',
    days: 'يوم',
  },
  en: {
    brandTitle: 'BRAVO ERP 2027',
    brandSubtitle: 'Industrial Manufacturing & SaaS ERP',
    dashboard: 'Executive Dashboard',
    formulations: 'Formulations',
    costing: 'Costing Engine',
    inventory: 'Inventory & Stock',
    manufacturing: 'Manufacturing',
    qc: 'Quality Control',
    purchasing: 'Purchasing',
    sales: 'Sales & Invoices',
    pos: 'POS / Cashier',
    partners: 'Customers & Suppliers',
    accounting: 'Accounting & CoA',
    reports: 'Reports & Profit',
    courses: 'Courses & Books',
    controlPlane: 'SaaS Control Plane',
    syncCenter: 'Offline & Sync Center',
    updateCenter: 'Update Center',
    settings: 'Central Settings',
    online: 'Online',
    offline: 'Offline Mode',
    syncNow: 'Sync Now',
    tableView: 'Table',
    gridView: 'Grid',
    search: 'Quick search...',
    addNew: 'Add New',
    save: 'Save',
    cancel: 'Cancel',
    resetDefault: 'Reset Default',
    print: 'Print / PDF',
    exportExcel: 'Export Excel',
    exportCsv: 'Export CSV',
    approve: 'Approve',
    reject: 'Reject',
    delete: 'Delete',
    edit: 'Edit',
    actions: 'Actions',
    status: 'Status',
    logout: 'Sign Out',
    login: 'Sign In',
    detergents: 'Detergents',
    cosmetics: 'Cosmetics',
    perfumes: 'Perfumes',
    all: 'All',
    draft: 'Draft',
    approved: 'Approved',
    in_progress: 'In Progress',
    qc_pending: 'QC Pending',
    completed: 'Completed',
    cancelled: 'Cancelled',
    posted: 'Posted',
    paid: 'Paid',
    unpaid: 'Unpaid',
    partial: 'Partial',
    overdue: 'Overdue',
    issued: 'Issued',
    returned: 'Returned',
    received: 'Received',
    ordered: 'Ordered',
    quoted: 'Quoted',
    open: 'Open',
    closed: 'Closed',
    verified: 'Verified',
    synced: 'Synced',
    applied: 'Applied',
    installed: 'Installed',
    resolved: 'Resolved',
    conflict: 'Conflict',
    running: 'Running',
    rolling_out: 'Rolling Out',
    paused: 'Paused',
    rolled_back: 'Rolled Back',
    failed: 'Failed',
    archived: 'Archived',
    stable: 'Stable',
    beta: 'Beta',
    reversed: 'Reversed',
    pending: 'Pending',
    rejected: 'Rejected',
    active: 'Active',
    suspended: 'Suspended',
    expired: 'Expired',
    monthly: 'Monthly',
    annual: 'Annual',
    lifetime: 'Lifetime',
    available: 'Available',
    quarantined: 'Quarantined',
    depleted: 'Depleted',
    more: 'More',
    groupCore: 'Industrial Operations',
    groupTrade: 'Commercial & Finance',
    groupPlatform: 'Platform & SaaS',
    licenseGrace: 'Offline Grace',
    days: 'days',
  },
  fr: {
    brandTitle: 'BRAVO ERP 2027',
    brandSubtitle: 'Plateforme Industrielle & SaaS ERP',
    dashboard: 'Tableau de bord',
    formulations: 'Formulations',
    costing: 'Calcul des coûts',
    inventory: 'Stocks & Entrepôts',
    manufacturing: 'Fabrication',
    qc: 'Contrôle Qualité',
    purchasing: 'Achats',
    sales: 'Ventes & Factures',
    pos: 'Caisse / POS',
    partners: 'Clients & Fournisseurs',
    accounting: 'Comptabilité',
    reports: 'Rapports & Profits',
    courses: 'Cours & Livres',
    controlPlane: 'SaaS & Licences',
    syncCenter: 'Hors-ligne & Sync',
    updateCenter: 'Centre de mises à jour',
    settings: 'Paramètres centraux',
    online: 'En ligne',
    offline: 'Hors-ligne',
    syncNow: 'Synchroniser',
    tableView: 'Tableau',
    gridView: 'Grille',
    search: 'Recherche rapide...',
    addNew: 'Ajouter',
    save: 'Enregistrer',
    cancel: 'Annuler',
    resetDefault: 'Réinitialiser',
    print: 'Imprimer / PDF',
    exportExcel: 'Exporter Excel',
    exportCsv: 'Exporter CSV',
    approve: 'Approuver',
    reject: 'Rejeter',
    delete: 'Supprimer',
    edit: 'Modifier',
    actions: 'Actions',
    status: 'Statut',
    logout: 'Déconnexion',
    login: 'Connexion',
    detergents: 'Détergents',
    cosmetics: 'Cosmétiques',
    perfumes: 'Parfums',
    all: 'Tous',
    draft: 'Brouillon',
    approved: 'Approuvé',
    in_progress: 'En cours',
    qc_pending: 'Attente CQ',
    completed: 'Terminé',
    cancelled: 'Annulé',
    posted: 'Comptabilisé',
    paid: 'Payée',
    unpaid: 'Impayée',
    partial: 'Partielle',
    overdue: 'En retard',
    issued: 'Émise',
    returned: 'Retournée',
    received: 'Reçu',
    ordered: 'Commandé',
    quoted: 'Devis',
    open: 'Ouvert',
    closed: 'Fermé',
    verified: 'Vérifiée',
    synced: 'Synchronisé',
    applied: 'Appliqué',
    installed: 'Installé',
    resolved: 'Résolu',
    conflict: 'Conflit',
    running: 'En cours',
    rolling_out: 'Déploiement',
    paused: 'En pause',
    rolled_back: 'Annulé',
    failed: 'Échoué',
    archived: 'Archivé',
    stable: 'Stable',
    beta: 'Bêta',
    reversed: 'Contre-passé',
    pending: 'En attente',
    rejected: 'Rejeté',
    active: 'Actif',
    suspended: 'Suspendu',
    expired: 'Expiré',
    monthly: 'Mensuel',
    annual: 'Annuel',
    lifetime: 'Licence à vie',
    available: 'Disponible',
    quarantined: 'Quarantaine',
    depleted: 'Épuisé',
    more: 'Plus',
    groupCore: 'Opérations Industrielles',
    groupTrade: 'Commerce & Finance',
    groupPlatform: 'Plateforme & SaaS',
    licenseGrace: 'Grâce hors-ligne',
    days: 'jours',
  },
};

export function t(locale: LocaleCode, key: string): string {
  return TRANSLATIONS[locale]?.[key] ?? TRANSLATIONS.en[key] ?? key;
}
