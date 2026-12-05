export type ThemePresetId =
  | 'dark_luxury'
  | 'royal_purple'
  | 'professional_blue'
  | 'emerald'
  | 'black_gold'
  | 'light_professional';

export type SettingsEngineId =
  | 'layout'
  | 'theme'
  | 'animation'
  | 'visual_effects'
  | 'table_grid'
  | 'media'
  | 'localization'
  | 'currency_units'
  | 'permissions_workflow'
  | 'security_backup';

export interface ThemePreset {
  id: ThemePresetId;
  nameAr: string;
  nameEn: string;
  nameFr: string;
  mode: 'dark' | 'light';
  bgBase: string;
  bgSurface: string;
  bgElevated: string;
  textPrimary: string;
  textMuted: string;
  borderSubtle: string;
  accent: string;
  accentSecondary: string;
  previewSwatches: [string, string, string];
}

export const LUXURY_THEMES: ThemePreset[] = [
  {
    id: 'light_professional',
    nameAr: 'العاجي المعماري',
    nameEn: 'Swiss Ivory',
    nameFr: 'Ivoire Suisse',
    mode: 'light',
    bgBase: '#F3F2ED',
    bgSurface: '#FFFFFF',
    bgElevated: '#F8F7F4',
    textPrimary: '#141518',
    textMuted: '#636770',
    borderSubtle: 'rgba(20, 21, 24, 0.09)',
    accent: '#0F766E',
    accentSecondary: '#B45309',
    previewSwatches: ['#F3F2ED', '#FFFFFF', '#0F766E'],
  },
  {
    id: 'professional_blue',
    nameAr: 'النورديك الأزرق',
    nameEn: 'Nordic Cobalt',
    nameFr: 'Cobalt Nordique',
    mode: 'light',
    bgBase: '#EEF2F7',
    bgSurface: '#FFFFFF',
    bgElevated: '#F6F8FB',
    textPrimary: '#0F172A',
    textMuted: '#5B677B',
    borderSubtle: 'rgba(15, 23, 42, 0.09)',
    accent: '#1D4ED8',
    accentSecondary: '#0284C7',
    previewSwatches: ['#EEF2F7', '#FFFFFF', '#1D4ED8'],
  },
  {
    id: 'dark_luxury',
    nameAr: 'الجرافيت والبرونز',
    nameEn: 'Graphite & Copper',
    nameFr: 'Graphite & Cuivre',
    mode: 'dark',
    bgBase: '#111215',
    bgSurface: '#17191E',
    bgElevated: '#1F2229',
    textPrimary: '#F3F2EE',
    textMuted: '#9296A1',
    borderSubtle: 'rgba(255, 255, 255, 0.09)',
    accent: '#D4955A',
    accentSecondary: '#2DD4BF',
    previewSwatches: ['#111215', '#17191E', '#D4955A'],
  },
  {
    id: 'emerald',
    nameAr: 'الأخضر البوتانيكي',
    nameEn: 'Botanical Slate',
    nameFr: 'Ardoise Botanique',
    mode: 'dark',
    bgBase: '#0C1412',
    bgSurface: '#121E1B',
    bgElevated: '#192925',
    textPrimary: '#EEF6F3',
    textMuted: '#88A69B',
    borderSubtle: 'rgba(255, 255, 255, 0.09)',
    accent: '#22C55E',
    accentSecondary: '#34D399',
    previewSwatches: ['#0C1412', '#121E1B', '#22C55E'],
  },
  {
    id: 'royal_purple',
    nameAr: 'النيلي التحريري',
    nameEn: 'Editorial Indigo',
    nameFr: 'Indigo Éditorial',
    mode: 'dark',
    bgBase: '#0F101A',
    bgSurface: '#161726',
    bgElevated: '#1E2034',
    textPrimary: '#F1F2FA',
    textMuted: '#9295B3',
    borderSubtle: 'rgba(255, 255, 255, 0.09)',
    accent: '#818CF8',
    accentSecondary: '#C084FC',
    previewSwatches: ['#0F101A', '#161726', '#818CF8'],
  },
  {
    id: 'black_gold',
    nameAr: 'الكربون الأحادي',
    nameEn: 'Matte Carbon',
    nameFr: 'Carbone Mat',
    mode: 'dark',
    bgBase: '#09090B',
    bgSurface: '#111114',
    bgElevated: '#19191E',
    textPrimary: '#FAFAFA',
    textMuted: '#94949F',
    borderSubtle: 'rgba(255, 255, 255, 0.09)',
    accent: '#E4E4E7',
    accentSecondary: '#D97706',
    previewSwatches: ['#09090B', '#111114', '#E4E4E7'],
  },
];

export interface SettingItemSpec {
  engine: SettingsEngineId;
  key: string;
  labelAr: string;
  labelEn: string;
  type: 'boolean' | 'select' | 'number' | 'color' | 'text';
  defaultValue: unknown;
  defaultEnabled: boolean;
  options?: { value: string; labelAr: string; labelEn: string }[];
  min?: number;
  max?: number;
}

export interface SettingsEngineMeta {
  id: SettingsEngineId;
  order: number;
  nameAr: string;
  nameEn: string;
  nameFr: string;
  descriptionAr: string;
  descriptionEn: string;
}

export const SETTINGS_ENGINES: SettingsEngineMeta[] = [
  { id: 'layout', order: 1, nameAr: 'محرك التخطيط', nameEn: 'Layout Engine', nameFr: 'Moteur de mise en page', descriptionAr: 'الشريط الجانبي، كثافة العرض، عرض المحتوى، القوائم', descriptionEn: 'Sidebar, density, container width, and navigation chrome' },
  { id: 'theme', order: 2, nameAr: 'محرك الثيمات والألوان', nameEn: 'Theme Engine', nameFr: 'Moteur de thèmes', descriptionAr: 'الثيمات الفاخرة الـ 6 وألوان الأقسام الصناعية المستقلة', descriptionEn: '6 Luxury presets and independent department color tokens' },
  { id: 'animation', order: 3, nameAr: 'محرك الحركة', nameEn: 'Animation Engine', nameFr: 'Moteur d’animations', descriptionAr: 'دخول/خروج الصفحات، Hover، Press، Ripple، Glow، Zoom، Fade، Slide، Shimmer', descriptionEn: 'Page transitions, hover, press, ripple, glow, zoom, fade, slide, shimmer' },
  { id: 'visual_effects', order: 4, nameAr: 'محرك المؤثرات البصرية', nameEn: 'Visual Effects Engine', nameFr: 'Effets visuels', descriptionAr: 'الزجاجية، الظلال، التدرجات، الحدود، التمويه الخلفي', descriptionEn: 'Glassmorphism, elevation shadows, gradients, borders, blur' },
  { id: 'table_grid', order: 5, nameAr: 'محرك الجداول والشبكات', nameEn: 'Table & Grid Engine', nameFr: 'Tableaux & Grilles', descriptionAr: 'وضع العرض الافتراضي، تثبيت الرؤوس، عدد الصفوف، التحديد المتعدد', descriptionEn: 'Default view mode, sticky headers, pagination, bulk actions' },
  { id: 'media', order: 6, nameAr: 'محرك الصور والوسائط', nameEn: 'Media & Image Engine', nameFr: 'Médias & Images', descriptionAr: 'ضغط الصور، الحد الأقصى للحجم، التكبير، المزامنة', descriptionEn: 'Compression quality, upload size limits, lightbox zoom, sync' },
  { id: 'localization', order: 7, nameAr: 'محرك اللغات والتوطين', nameEn: 'Localization Engine', nameFr: 'Localisation', descriptionAr: 'العربية والإنجليزية والفرنسية، RTL/LTR، الأرقام الهندية والعربية، الدولة', descriptionEn: 'AR/EN/FR, RTL/LTR, numeral styles, country & date formatting' },
  { id: 'currency_units', order: 8, nameAr: 'محرك العملات والوحدات', nameEn: 'Currency & Units Engine', nameFr: 'Devises & Unités', descriptionAr: 'العملة الأساسية، مزامنة الصرف، الخانات العشرية، وحدات الوزن والحجم', descriptionEn: 'Base currency, FX sync interval, precision decimals, default units' },
  { id: 'permissions_workflow', order: 9, nameAr: 'محرك الصلاحيات وسير العمل', nameEn: 'Permissions & Workflow Engine', nameFr: 'Droits & Workflows', descriptionAr: 'الوضع المحاسبي، اعتماد التصنيع، بوابة الجودة، حدود العمل Offline', descriptionEn: 'Accounting mode, MO approval gates, QC gating, offline safe limits' },
  { id: 'security_backup', order: 10, nameAr: 'محرك الأمان والنسخ الاحتياطي', nameEn: 'Security & Backup Engine', nameFr: 'Sécurité & Sauvegardes', descriptionAr: 'الجلسات، الأجهزة، النسخ التلقائي المشفّر، سجل التدقيق، Rate Limit', descriptionEn: 'Sessions, device binding, encrypted backups, audit trail, rate limits' },
];

export const DEFAULT_SETTINGS_SPECS: SettingItemSpec[] = [
  // 1. Layout Engine
  { engine: 'layout', key: 'sidebarCollapsed', labelAr: 'طي القائمة الجانبية افتراضيًا', labelEn: 'Collapse sidebar by default', type: 'boolean', defaultValue: false, defaultEnabled: true },
  { engine: 'layout', key: 'density', labelAr: 'كثافة الواجهة', labelEn: 'UI Density', type: 'select', defaultValue: 'comfortable', defaultEnabled: true, options: [{ value: 'compact', labelAr: 'مضغوط', labelEn: 'Compact' }, { value: 'comfortable', labelAr: 'مريح', labelEn: 'Comfortable' }, { value: 'spacious', labelAr: 'واسع', labelEn: 'Spacious' }] },
  { engine: 'layout', key: 'maxWidth', labelAr: 'اتساع لوحات التحكم', labelEn: 'Container width', type: 'select', defaultValue: 'full', defaultEnabled: true, options: [{ value: '1440', labelAr: '1440px قياسي', labelEn: '1440px Standard' }, { value: '1920', labelAr: '1920px عريض', labelEn: '1920px Wide' }, { value: 'full', labelAr: 'ملء الشاشة (حتى 2560px)', labelEn: 'Fluid Full (up to 2560px)' }] },
  { engine: 'layout', key: 'showMobileBottomBar', labelAr: 'إظهار القائمة السفلية للهاتف', labelEn: 'Mobile bottom navigation bar', type: 'boolean', defaultValue: true, defaultEnabled: true },

  // 2. Theme Engine
  { engine: 'theme', key: 'preset', labelAr: 'الثيم العام للمنصة', labelEn: 'Active Editorial Theme', type: 'select', defaultValue: 'light_professional', defaultEnabled: true, options: LUXURY_THEMES.map((t) => ({ value: t.id, labelAr: t.nameAr, labelEn: t.nameEn })) },
  { engine: 'theme', key: 'deptColorDetergents', labelAr: 'لون قسم المنظفات', labelEn: 'Detergents accent', type: 'color', defaultValue: '#0284C7', defaultEnabled: true },
  { engine: 'theme', key: 'deptColorCosmetics', labelAr: 'لون قسم مستحضرات التجميل', labelEn: 'Cosmetics accent', type: 'color', defaultValue: '#7C3AED', defaultEnabled: true },
  { engine: 'theme', key: 'deptColorPerfumes', labelAr: 'لون قسم العطور', labelEn: 'Perfumes accent', type: 'color', defaultValue: '#B45309', defaultEnabled: true },
  { engine: 'theme', key: 'deptColorInventory', labelAr: 'لون المخازن', labelEn: 'Inventory accent', type: 'color', defaultValue: '#0F766E', defaultEnabled: true },
  { engine: 'theme', key: 'deptColorManufacturing', labelAr: 'لون التصنيع', labelEn: 'Manufacturing accent', type: 'color', defaultValue: '#BE123C', defaultEnabled: true },
  { engine: 'theme', key: 'deptColorAccounting', labelAr: 'لون الحسابات', labelEn: 'Accounting accent', type: 'color', defaultValue: '#1D4ED8', defaultEnabled: true },

  // 3. Animation Engine
  { engine: 'animation', key: 'pageTransitions', labelAr: 'حركات دخول وخروج الصفحات (Fade / Slide)', labelEn: 'Page enter/exit transitions', type: 'boolean', defaultValue: true, defaultEnabled: true },
  { engine: 'animation', key: 'hoverEffects', labelAr: 'تأثيرات التحويم (Hover Lift)', labelEn: 'Hover lift & highlight', type: 'boolean', defaultValue: true, defaultEnabled: true },
  { engine: 'animation', key: 'pressRipple', labelAr: 'تأثير الضغط والموجة (Press / Ripple)', labelEn: 'Button press & ripple', type: 'boolean', defaultValue: true, defaultEnabled: true },
  { engine: 'animation', key: 'glowEffects', labelAr: 'توهج البطاقات والأقسام (Glow)', labelEn: 'Card & department glow', type: 'boolean', defaultValue: true, defaultEnabled: true },
  { engine: 'animation', key: 'zoomPreview', labelAr: 'تكبير سلس للصور (Zoom)', labelEn: 'Smooth image zoom', type: 'boolean', defaultValue: true, defaultEnabled: true },
  { engine: 'animation', key: 'skeletonShimmer', labelAr: 'مؤثرات التحميل (Skeleton / Shimmer)', labelEn: 'Skeleton shimmer loaders', type: 'boolean', defaultValue: true, defaultEnabled: true },
  { engine: 'animation', key: 'durationMs', labelAr: 'سرعة الحركة (مللي ثانية)', labelEn: 'Transition speed (ms)', type: 'number', defaultValue: 220, defaultEnabled: true, min: 0, max: 600 },

  // 4. Visual Effects Engine
  { engine: 'visual_effects', key: 'glassmorphism', labelAr: 'البطاقات الزجاجية (Glass Blur)', labelEn: 'Glassmorphism panels', type: 'boolean', defaultValue: true, defaultEnabled: true },
  { engine: 'visual_effects', key: 'elevationShadows', labelAr: 'ظلال العمق الفاخرة', labelEn: 'Luxury elevation shadows', type: 'boolean', defaultValue: true, defaultEnabled: true },
  { engine: 'visual_effects', key: 'ambientGradients', labelAr: 'تدرجات الإضاءة الخلفية', labelEn: 'Ambient radial gradients', type: 'boolean', defaultValue: true, defaultEnabled: true },
  { engine: 'visual_effects', key: 'borderRadiusPx', labelAr: 'استدارة الزوايا (px)', labelEn: 'Border radius (px)', type: 'number', defaultValue: 12, defaultEnabled: true, min: 4, max: 24 },

  // 5. Table & Grid Engine
  { engine: 'table_grid', key: 'defaultViewMode', labelAr: 'وضع العرض الافتراضي', labelEn: 'Default view mode', type: 'select', defaultValue: 'table', defaultEnabled: true, options: [{ value: 'table', labelAr: 'جدول (Table View)', labelEn: 'Table View' }, { value: 'grid', labelAr: 'شبكة بطاقات (Grid View)', labelEn: 'Grid View' }] },
  { engine: 'table_grid', key: 'stickyHeaders', labelAr: 'تثبيت رؤوس الأعمدة', labelEn: 'Sticky table headers', type: 'boolean', defaultValue: true, defaultEnabled: true },
  { engine: 'table_grid', key: 'pageSize', labelAr: 'عدد الصفوف في الصفحة', labelEn: 'Rows per page', type: 'select', defaultValue: '20', defaultEnabled: true, options: [{ value: '10', labelAr: '10', labelEn: '10' }, { value: '20', labelAr: '20', labelEn: '20' }, { value: '50', labelAr: '50', labelEn: '50' }, { value: '100', labelAr: '100', labelEn: '100' }] },
  { engine: 'table_grid', key: 'enableMultiSelect', labelAr: 'تفعيل التحديد المتعدد والتصدير', labelEn: 'Multi-select bulk actions', type: 'boolean', defaultValue: true, defaultEnabled: true },

  // 6. Media & Image Engine
  { engine: 'media', key: 'maxUploadMb', labelAr: 'الحد الأقصى لحجم الصورة (MB)', labelEn: 'Max image upload (MB)', type: 'number', defaultValue: 5, defaultEnabled: true, min: 1, max: 25 },
  { engine: 'media', key: 'compressionQuality', labelAr: 'جودة ضغط الصور (%)', labelEn: 'Compression quality (%)', type: 'number', defaultValue: 82, defaultEnabled: true, min: 40, max: 100 },
  { engine: 'media', key: 'syncImagesOffline', labelAr: 'مزامنة الصور عند توفر Wi-Fi', labelEn: 'Sync images for offline mode', type: 'boolean', defaultValue: true, defaultEnabled: true },

  // 7. Localization Engine
  { engine: 'localization', key: 'language', labelAr: 'اللغة الافتراضية', labelEn: 'Default language', type: 'select', defaultValue: 'ar', defaultEnabled: true, options: [{ value: 'ar', labelAr: 'العربية (RTL)', labelEn: 'Arabic (RTL)' }, { value: 'en', labelAr: 'English (LTR)', labelEn: 'English (LTR)' }, { value: 'fr', labelAr: 'Français (LTR)', labelEn: 'French (LTR)' }] },
  { engine: 'localization', key: 'numeralStyle', labelAr: 'نظام الأرقام', labelEn: 'Numeral style', type: 'select', defaultValue: 'western', defaultEnabled: true, options: [{ value: 'western', labelAr: '123456.78 (غربية)', labelEn: '123456.78 (Western)' }, { value: 'arabic_indic', labelAr: '١٢٣٤٥٦٫٧٨ (عربية مشرقية)', labelEn: '١٢٣٤٥٦٫٧٨ (Arabic-Indic)' }] },
  { engine: 'localization', key: 'countryCode', labelAr: 'الدولة الافتراضية', labelEn: 'Default country', type: 'select', defaultValue: 'EG', defaultEnabled: true, options: [{ value: 'EG', labelAr: '🇪🇬 مصر', labelEn: '🇪🇬 Egypt' }, { value: 'SA', labelAr: '🇸🇦 السعودية', labelEn: '🇸🇦 Saudi Arabia' }, { value: 'AE', labelAr: '🇦🇪 الإمارات', labelEn: '🇦🇪 UAE' }, { value: 'KW', labelAr: '🇰🇼 الكويت', labelEn: '🇰🇼 Kuwait' }, { value: 'MA', labelAr: '🇲🇦 المغرب', labelEn: '🇲🇦 Morocco' }, { value: 'FR', labelAr: '🇫🇷 فرنسا', labelEn: '🇫🇷 France' }] },

  // 8. Currency & Units Engine
  { engine: 'currency_units', key: 'baseCurrency', labelAr: 'العملة الأساسية للشركة', labelEn: 'Company base currency', type: 'select', defaultValue: 'EGP', defaultEnabled: true, options: [{ value: 'EGP', labelAr: 'EGP - جنيه مصري', labelEn: 'EGP - Egyptian Pound' }, { value: 'USD', labelAr: 'USD - دولار أمريكي', labelEn: 'USD - US Dollar' }, { value: 'SAR', labelAr: 'SAR - ريال سعودي', labelEn: 'SAR - Saudi Riyal' }, { value: 'AED', labelAr: 'AED - درهم إماراتي', labelEn: 'AED - UAE Dirham' }, { value: 'EUR', labelAr: 'EUR - يورو', labelEn: 'EUR - Euro' }] },
  { engine: 'currency_units', key: 'moneyDecimals', labelAr: 'الخانات العشرية للمبالغ', labelEn: 'Currency decimal places', type: 'number', defaultValue: 2, defaultEnabled: true, min: 0, max: 4 },
  { engine: 'currency_units', key: 'fxRefreshHours', labelAr: 'فترة تحديث أسعار الصرف (ساعة)', labelEn: 'FX refresh interval (hours)', type: 'number', defaultValue: 12, defaultEnabled: true, min: 1, max: 168 },
  { engine: 'currency_units', key: 'requireDensityForConversion', labelAr: 'إلزام الكثافة عند التحويل بين الوزن والحجم', labelEn: 'Enforce density on mass↔volume', type: 'boolean', defaultValue: true, defaultEnabled: true },

  // 9. Permissions & Workflow Engine
  { engine: 'permissions_workflow', key: 'accountingMode', labelAr: 'الوضع المحاسبي', labelEn: 'Accounting mode', type: 'select', defaultValue: 'full', defaultEnabled: true, options: [{ value: 'simplified', labelAr: 'مبسط (Simplified)', labelEn: 'Simplified' }, { value: 'full', labelAr: 'كامل (Full Double-Entry)', labelEn: 'Full Double-Entry' }] },
  { engine: 'permissions_workflow', key: 'autoPostJournals', labelAr: 'ترحيل القيود تلقائيًا عند اعتماد الفواتير', labelEn: 'Auto-post double-entry journals', type: 'boolean', defaultValue: true, defaultEnabled: true },
  { engine: 'permissions_workflow', key: 'requireQcBeforeFgReceipt', labelAr: 'إلزام اعتماد الجودة قبل استلام المنتج النهائي', labelEn: 'Require QC approval before FG receipt', type: 'boolean', defaultValue: true, defaultEnabled: true },
  { engine: 'permissions_workflow', key: 'flagOfflineThresholdConflicts', labelAr: 'تسجيل تعارض صريح عند تجاوز الحد الآمن Offline', labelEn: 'Flag explicit conflict on offline threshold breach', type: 'boolean', defaultValue: true, defaultEnabled: true },

  // 10. Security & Backup Engine
  { engine: 'security_backup', key: 'sessionTtlHours', labelAr: 'مدة صلاحية الجلسة (ساعة)', labelEn: 'Session TTL (hours)', type: 'number', defaultValue: 24, defaultEnabled: true, min: 1, max: 168 },
  { engine: 'security_backup', key: 'maxDevicesPerUser', labelAr: 'الحد الأقصى للأجهزة لكل مستخدم', labelEn: 'Max devices per user', type: 'number', defaultValue: 2, defaultEnabled: true, min: 1, max: 10 },
  { engine: 'security_backup', key: 'preventAccountSharing', labelAr: 'منع مشاركة الحساب بين عدة جلسات متزامنة', labelEn: 'Enforce single active session policy', type: 'boolean', defaultValue: true, defaultEnabled: true },
  { engine: 'security_backup', key: 'autoBackupFrequency', labelAr: 'تكرار النسخ الاحتياطي المشفّر', labelEn: 'Auto encrypted backup schedule', type: 'select', defaultValue: 'daily', defaultEnabled: true, options: [{ value: 'hourly', labelAr: 'كل ساعة', labelEn: 'Hourly' }, { value: 'daily', labelAr: 'يوميًا', labelEn: 'Daily' }, { value: 'weekly', labelAr: 'أسبوعيًا', labelEn: 'Weekly' }] },
  { engine: 'security_backup', key: 'encryptBackupsAes256', labelAr: 'تشفير النسخ الاحتياطية بـ AES-256-GCM', labelEn: 'Encrypt backups (AES-256-GCM)', type: 'boolean', defaultValue: true, defaultEnabled: true },
  { engine: 'security_backup', key: 'apiRateLimitPerMin', labelAr: 'حد الطلبات API / دقيقة', labelEn: 'API rate limit / minute', type: 'number', defaultValue: 240, defaultEnabled: true, min: 30, max: 2000 },
];
