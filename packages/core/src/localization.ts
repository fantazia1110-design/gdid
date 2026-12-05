export type LocaleCode = 'ar' | 'en' | 'fr';
export type NumeralStyle = 'western' | 'arabic_indic';

const ARABIC_INDIC_DIGITS = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];

export function isRtlLocale(locale: LocaleCode): boolean {
  return locale === 'ar';
}

export function formatDigits(input: string, style: NumeralStyle = 'western'): string {
  if (style !== 'arabic_indic') return input;
  return input
    .replace(/\./g, '٫')
    .replace(/,/g, '٬')
    .replace(/[0-9]/g, (d) => ARABIC_INDIC_DIGITS[Number(d)] ?? d);
}

export function formatNumber(
  value: string | number | null | undefined,
  options: { decimals?: number; numeralStyle?: NumeralStyle; locale?: LocaleCode } = {}
): string {
  const num = Number(value ?? 0);
  if (!Number.isFinite(num)) return formatDigits('0', options.numeralStyle);
  const decimals = options.decimals ?? 2;
  const formatted = num.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
  return formatDigits(formatted, options.numeralStyle ?? 'western');
}

const CURRENCY_SYMBOLS = (locale?: LocaleCode): Record<string, string> => ({
  EGP: locale === 'ar' ? 'ج.م' : 'EGP',
  USD: '$',
  EUR: '€',
  SAR: locale === 'ar' ? 'ر.س' : 'SAR',
  AED: locale === 'ar' ? 'د.إ' : 'AED',
  KWD: locale === 'ar' ? 'د.ك' : 'KWD',
  GBP: '£',
});

export function splitCurrencyParts(
  value: string | number | null | undefined,
  currencyCode = 'EGP',
  options: { decimals?: number; numeralStyle?: NumeralStyle; locale?: LocaleCode; compact?: boolean; hideZeroDecimals?: boolean } = {}
): { sign: string; integer: string; fraction: string; suffix: string; symbol: string; symbolAfter: boolean } {
  const raw = Number(value ?? 0);
  const safe = Number.isFinite(raw) ? raw : 0;
  const isNeg = safe < 0;
  const abs = Math.abs(safe);
  const style = options.numeralStyle ?? 'western';
  const sym = CURRENCY_SYMBOLS(options.locale)[currencyCode] ?? currencyCode;
  const symbolAfter = options.locale === 'ar' || ['EGP', 'SAR', 'AED', 'KWD'].includes(currencyCode);

  if (options.compact && abs >= 1_000_000) {
    const m = (abs / 1_000_000).toFixed(2).replace(/\.?0+$/, '');
    const [intP, decP] = m.split('.');
    return {
      sign: isNeg ? '−' : '',
      integer: formatDigits(intP, style),
      fraction: decP ? formatDigits(`.${decP}`, style) : '',
      suffix: options.locale === 'ar' ? 'م' : 'M',
      symbol: sym,
      symbolAfter,
    };
  }
  if (options.compact && abs >= 100_000) {
    const k = (abs / 1_000).toFixed(1).replace(/\.0$/, '');
    const [intP, decP] = k.split('.');
    return {
      sign: isNeg ? '−' : '',
      integer: formatDigits(intP, style),
      fraction: decP ? formatDigits(`.${decP}`, style) : '',
      suffix: options.locale === 'ar' ? 'ألف' : 'K',
      symbol: sym,
      symbolAfter,
    };
  }

  const decimals = options.decimals ?? 2;
  const formatted = abs.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
  const [intRaw, decRaw] = formatted.split('.');
  const isZeroFrac = !decRaw || /^0+$/.test(decRaw);
  const showFrac = decimals > 0 && !(options.hideZeroDecimals && isZeroFrac);

  return {
    sign: isNeg ? '−' : '',
    integer: formatDigits(intRaw, style),
    fraction: showFrac ? formatDigits(`.${decRaw}`, style) : '',
    suffix: '',
    symbol: sym,
    symbolAfter,
  };
}

export function formatCurrency(
  value: string | number | null | undefined,
  currencyCode = 'EGP',
  options: { decimals?: number; numeralStyle?: NumeralStyle; locale?: LocaleCode; trimZeroDecimals?: boolean } = {}
): string {
  const p = splitCurrencyParts(value, currencyCode, {
    decimals: options.decimals ?? 2,
    numeralStyle: options.numeralStyle,
    locale: options.locale,
    hideZeroDecimals: options.trimZeroDecimals ?? true,
  });
  const body = `${p.sign}${p.integer}${p.fraction}${p.suffix}`;
  return p.symbolAfter ? `${body} ${p.symbol}` : `${p.symbol}${body}`;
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
