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
    id: 'dark_luxury',
    nameAr: 'الداكن الفاخر',
    nameEn: 'Dark Luxury',
    nameFr: 'Luxe Sombre',
    mode: 'dark',
    bgBase: '#080A10',
    bgSurface: '#10141F',
    bgElevated: '#171C2B',
    textPrimary: '#F3F5FA',
    textMuted: '#94A3B8',
    borderSubtle: 'rgba(212, 175, 55, 0.16)',
    accent: '#D4AF37',
    accentSecondary: '#38BDF8',
    previewSwatches: ['#080A10', '#171C2B', '#D4AF37'],
  },
  {
    id: 'royal_purple',
    nameAr: 'البنفسجي الملكي',
    nameEn: 'Royal Purple',
    nameFr: 'Pourpre Royal',
    mode: 'dark',
    bgBase: '#0B0714',
    bgSurface: '#140E24',
    bgElevated: '#1E1535',
    textPrimary: '#F5F3FF',
    textMuted: '#A79EC4',
    borderSubtle: 'rgba(168, 85, 247, 0.22)',
    accent: '#A855F7',
    accentSecondary: '#E9C46A',
    previewSwatches: ['#0B0714', '#1E1535', '#A855F7'],
  },
  {
    id: 'professional_blue',
    nameAr: 'الأزرق الاحترافي',
    nameEn: 'Professional Blue',
    nameFr: 'Bleu Professionnel',
    mode: 'dark',
    bgBase: '#060D1A',
    bgSurface: '#0D182C',
    bgElevated: '#13233F',
    textPrimary: '#EFF6FF',
    textMuted: '#93A8C7',
    borderSubtle: 'rgba(59, 130, 246, 0.22)',
    accent: '#3B82F6',
    accentSecondary: '#38BDF8',
    previewSwatches: ['#060D1A', '#13233F', '#3B82F6'],
  },
  {
    id: 'emerald',
    nameAr: 'الزمردي',
    nameEn: 'Emerald',
    nameFr: 'Émeraude',
    mode: 'dark',
    bgBase: '#05110D',
    bgSurface: '#0A1E17',
    bgElevated: '#112D23',
    textPrimary: '#ECFDF5',
    textMuted: '#8DB8A6',
    borderSubtle: 'rgba(16, 185, 129, 0.22)',
    accent: '#10B981',
    accentSecondary: '#D4AF37',
    previewSwatches: ['#05110D', '#112D23', '#10B981'],
  },
  {
    id: 'black_gold',
    nameAr: 'أسود وذهبي',
    nameEn: 'Black & Gold',
    nameFr: 'Noir & Or',
    mode: 'dark',
    bgBase: '#040404',
    bgSurface: '#0D0C0A',
    bgElevated: '#171410',
    textPrimary: '#FAF6ED',
    textMuted: '#B2A48B',
    borderSubtle: 'rgba(245, 196, 81, 0.26)',
    accent: '#F5C451',
    accentSecondary: '#D97706',
    previewSwatches: ['#040404', '#171410', '#F5C451'],
  },
  {
    id: 'light_professional',
    nameAr: 'الفاتح الاحترافي',
    nameEn: 'Light Professional',
    nameFr: 'Clair Professionnel',
    mode: 'light',
    bgBase: '#EDF1F7',
    bgSurface: '#FFFFFF',
    bgElevated: '#F5F7FB',
    textPrimary: '#060B16',
    textMuted: '#334155',
    borderSubtle: '#CBD5E1',
    accent: '#1D4ED8',
    accentSecondary: '#B45309',
    previewSwatches: ['#FFFFFF', '#EDF1F7', '#1D4ED8'],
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
  options?: { value: string; labelAr: string; labelEn: string; labelFr?: string }[];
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
  { engine: 'theme', key: 'preset', labelAr: 'الثيم العام للمنصة', labelEn: 'Active Luxury Theme', type: 'select', defaultValue: 'dark_luxury', defaultEnabled: true, options: LUXURY_THEMES.map((t) => ({ value: t.id, labelAr: t.nameAr, labelEn: t.nameEn })) },
  { engine: 'theme', key: 'deptColorDetergents', labelAr: 'لون قسم المنظفات', labelEn: 'Detergents accent', type: 'color', defaultValue: '#2563EB', defaultEnabled: true },
  { engine: 'theme', key: 'deptColorCosmetics', labelAr: 'لون قسم مستحضرات التجميل', labelEn: 'Cosmetics accent', type: 'color', defaultValue: '#9333EA', defaultEnabled: true },
  { engine: 'theme', key: 'deptColorPerfumes', labelAr: 'لون قسم العطور', labelEn: 'Perfumes accent', type: 'color', defaultValue: '#D97706', defaultEnabled: true },
  { engine: 'theme', key: 'deptColorInventory', labelAr: 'لون المخازن', labelEn: 'Inventory accent', type: 'color', defaultValue: '#059669', defaultEnabled: true },
  { engine: 'theme', key: 'deptColorManufacturing', labelAr: 'لون التصنيع', labelEn: 'Manufacturing accent', type: 'color', defaultValue: '#E11D48', defaultEnabled: true },
  { engine: 'theme', key: 'deptColorAccounting', labelAr: 'لون الحسابات', labelEn: 'Accounting accent', type: 'color', defaultValue: '#1E3A8A', defaultEnabled: true },
  { engine: 'theme', key: 'fontScale', labelAr: 'حجم خط البرنامج بالكامل (%)', labelEn: 'Global app font size (%)', type: 'number', defaultValue: 100, defaultEnabled: true, min: 85, max: 135 },
  { engine: 'theme', key: 'highContrastText', labelAr: 'توضيح النصوص العالي (تباين WCAG فائق)', labelEn: 'High-clarity crisp text contrast', type: 'boolean', defaultValue: true, defaultEnabled: true },
  {
    engine: 'theme',
    key: 'uiFont',
    labelAr: 'خط واجهة النظام',
    labelEn: 'UI primary font',
    type: 'select',
    defaultValue: 'ibm_plex',
    defaultEnabled: true,
    options: [
      { value: 'ibm_plex', labelAr: 'IBM Plex عربي (مؤسسي)', labelEn: 'IBM Plex Arabic', labelFr: 'IBM Plex Arabe' },
      { value: 'tajawal', labelAr: 'تجوّل (Tajawal — مريح)', labelEn: 'Tajawal', labelFr: 'Tajawal' },
      { value: 'almarai', labelAr: 'المراعي (Almarai — حاد ERP)', labelEn: 'Almarai', labelFr: 'Almarai' },
      { value: 'cairo', labelAr: 'كايرو (Cairo — هندسي)', labelEn: 'Cairo', labelFr: 'Cairo' },
      { value: 'rubik', labelAr: 'روبيك (Rubik — عصري)', labelEn: 'Rubik', labelFr: 'Rubik' },
      { value: 'noto_kufi', labelAr: 'نوتو كوفي (رسمي)', labelEn: 'Noto Kufi Arabic', labelFr: 'Noto Kufi Arabe' },
    ],
  },
  {
    engine: 'theme',
    key: 'numFont',
    labelAr: 'خط الأرقام المالية والجداول',
    labelEn: 'Financial numeral font',
    type: 'select',
    defaultValue: 'inter',
    defaultEnabled: true,
    options: [
      { value: 'inter', labelAr: 'Inter مالي (افتراضي)', labelEn: 'Inter (Financial)', labelFr: 'Inter (Financier)' },
      { value: 'ibm_plex', labelAr: 'IBM Plex (صناعي متزن)', labelEn: 'IBM Plex Sans', labelFr: 'IBM Plex Sans' },
      { value: 'dm_sans', labelAr: 'DM Sans (هندسي ناعم)', labelEn: 'DM Sans', labelFr: 'DM Sans' },
      { value: 'jakarta', labelAr: 'Plus Jakarta (عصري بارز)', labelEn: 'Plus Jakarta Sans', labelFr: 'Plus Jakarta Sans' },
      { value: 'rubik', labelAr: 'Rubik (دائري واضح)', labelEn: 'Rubik', labelFr: 'Rubik' },
      { value: 'inherit', labelAr: 'نفس خط واجهة النظام', labelEn: 'Match UI font', labelFr: 'Police système' },
      { value: 'mono', labelAr: 'JetBrains Mono (أحادي العرض)', labelEn: 'JetBrains Mono', labelFr: 'JetBrains Mono' },
    ],
  },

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
  { engine: 'visual_effects', key: 'borderRadiusPx', labelAr: 'استدارة الزوايا (px)', labelEn: 'Border radius (px)', type: 'number', defaultValue: 14, defaultEnabled: true, min: 4, max: 28 },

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
  { engine: 'localization', key: 'language', labelAr: 'اللغة الافتراضية', labelEn: 'Default language', type: 'select', defaultValue: 'ar', defaultEnabled: true, options: [{ value: 'ar', labelAr: 'العربية (RTL)', labelEn: 'Arabic (RTL)', labelFr: 'Arabe (RTL)' }, { value: 'en', labelAr: 'English (LTR)', labelEn: 'English (LTR)', labelFr: 'Anglais (LTR)' }, { value: 'fr', labelAr: 'Français (LTR)', labelEn: 'French (LTR)', labelFr: 'Français (LTR)' }] },
  {
    engine: 'localization',
    key: 'numeralStyle',
    labelAr: 'نظام الأرقام التلقائي (عربي / إنجليزي)',
    labelEn: 'Automatic numeral system (Arabic / English)',
    type: 'select',
    defaultValue: 'western',
    defaultEnabled: true,
    options: [
      { value: 'auto', labelAr: 'تلقائي حسب لغة البرنامج (عربي ١٢٣ / إنجليزي 123)', labelEn: 'Auto by UI language (AR ١٢٣ / EN-FR 123)', labelFr: 'Automatique (AR ١٢٣ / EN-FR 123)' },
      { value: 'arabic_indic', labelAr: '١٢٣٬٤٥٦٫٧٨ (عربية مشرقية دائمًا)', labelEn: '١٢٣٬٤٥٦٫٧٨ (Always Arabic-Indic)', labelFr: '١٢٣٬٤٥٦٫٧٨ (Arabe oriental toujours)' },
      { value: 'western', labelAr: '123,456.78 (إنجليزية / غربية دائمًا)', labelEn: '123,456.78 (Always English / Western)', labelFr: '123,456.78 (Occidental toujours)' },
    ],
  },
  {
    engine: 'localization',
    key: 'arabicDecimalSep',
    labelAr: 'شكل الفاصلة العشرية للأرقام العربية',
    labelEn: 'Arabic decimal separator style',
    type: 'select',
    defaultValue: 'momayyez',
    defaultEnabled: true,
    options: [
      { value: 'momayyez', labelAr: '٫ فاصلة عشرية عربية أصلية (٢٬٥٣٤٫١٥)', labelEn: '٫ Arabic momayyez (٢٬٥٣٤٫١٥)', labelFr: '٫ Séparateur arabe (٢٬٥٣٤٫١٥)' },
      { value: 'dot', labelAr: '. نقطة قياسية (٢٬٥٣٤.١٥)', labelEn: '. Standard dot (٢٬٥٣٤.١٥)', labelFr: '. Point standard (٢٬٥٣٤.١٥)' },
      { value: 'comma', labelAr: ', فاصلة أوروبية (٢٥٣٤,١٥)', labelEn: ', Comma (٢٥٣٤,١٥)', labelFr: ', Virgule (٢٥٣٤,١٥)' },
    ],
  },
  {
    engine: 'localization',
    key: 'thousandsSep',
    labelAr: 'شكل فاصل الآلاف للأرقام',
    labelEn: 'Thousands grouping separator',
    type: 'select',
    defaultValue: 'auto',
    defaultEnabled: true,
    options: [
      { value: 'auto', labelAr: 'تلقائي (٬ للعربي / , للإنجليزي)', labelEn: 'Auto (٬ Arabic / , Western)', labelFr: 'Auto (٬ arabe / , occidental)' },
      { value: 'arabic_comma', labelAr: '٬ فاصل آلاف عربي (٧٢٬٥٠٠)', labelEn: '٬ Arabic comma (٧٢٬٥٠٠)', labelFr: '٬ Virgule arabe (٧٢٬٥٠٠)' },
      { value: 'comma', labelAr: ', فاصلة قياسية (72,500)', labelEn: ', Standard comma (72,500)', labelFr: ', Virgule standard (72,500)' },
      { value: 'space', labelAr: 'مسافة رفيعة (72 500)', labelEn: 'Thin space (72 500)', labelFr: 'Espace fine (72 500)' },
      { value: 'none', labelAr: 'بدون فاصل آلاف (72500)', labelEn: 'No separator (72500)', labelFr: 'Aucun séparateur (72500)' },
    ],
  },
  {
    engine: 'localization',
    key: 'arabicPercentSign',
    labelAr: 'شكل علامة النسبة المئوية العربية',
    labelEn: 'Arabic percent symbol style',
    type: 'select',
    defaultValue: 'standard',
    defaultEnabled: true,
    options: [
      { value: 'standard', labelAr: '% قياسية (٧٢٫٥٠%)', labelEn: '% Standard (٧٢٫٥٠%)', labelFr: '% Standard' },
      { value: 'arabic', labelAr: '٪ عربية (٧٢٫٥٠٪)', labelEn: '٪ Arabic percent (٧٢٫٥٠٪)', labelFr: '٪ Pourcent arabe' },
    ],
  },
  {
    engine: 'localization',
    key: 'autoConvertDomDigits',
    labelAr: 'تحويل جميع الأرقام تلقائيًا في كل الشاشات والعناصر الجديدة',
    labelEn: 'Auto-convert digits across all existing & newly created views',
    type: 'boolean',
    defaultValue: true,
    defaultEnabled: true,
  },
  {
    engine: 'localization',
    key: 'normalizeArabicInput',
    labelAr: 'تطبيع إدخال ولصق الأرقام العربية (٠-٩) في حقول الأرقام',
    labelEn: 'Normalize Arabic-Indic keyboard typing & pasting in numeric fields',
    type: 'boolean',
    defaultValue: true,
    defaultEnabled: true,
  },
  {
    engine: 'localization',
    key: 'countryCode',
    labelAr: 'الدولة الافتراضية',
    labelEn: 'Default country',
    type: 'select',
    defaultValue: 'EG',
    defaultEnabled: true,
    options: [
      { value: 'EG', labelAr: 'مصر', labelEn: 'Egypt', labelFr: 'Égypte' },
      { value: 'SA', labelAr: 'السعودية', labelEn: 'Saudi Arabia', labelFr: 'Arabie saoudite' },
      { value: 'AE', labelAr: 'الإمارات', labelEn: 'UAE', labelFr: 'Émirats arabes unis' },
      { value: 'KW', labelAr: 'الكويت', labelEn: 'Kuwait', labelFr: 'Koweït' },
      { value: 'MA', labelAr: 'المغرب', labelEn: 'Morocco', labelFr: 'Maroc' },
      { value: 'FR', labelAr: 'فرنسا', labelEn: 'France', labelFr: 'France' },
    ],
  },

  // 8. Currency & Units Engine
  {
    engine: 'currency_units',
    key: 'baseCurrency',
    labelAr: 'العملة الأساسية / عملة العرض',
    labelEn: 'Active / Base display currency',
    type: 'select',
    defaultValue: 'EGP',
    defaultEnabled: true,
    options: [
      { value: 'EGP', labelAr: 'جنيه مصري (ج.م)', labelEn: 'EGP - Egyptian Pound', labelFr: 'Livre égyptienne (LE)' },
      { value: 'USD', labelAr: 'دولار أمريكي — المرجع', labelEn: 'USD - US Dollar (Anchor)', labelFr: 'Dollar américain ($ US) — Référence' },
      { value: 'SAR', labelAr: 'ريال سعودي (ر.س)', labelEn: 'SAR - Saudi Riyal', labelFr: 'Riyal saoudien (RS)' },
      { value: 'AED', labelAr: 'درهم إماراتي (د.إ)', labelEn: 'AED - UAE Dirham', labelFr: 'Dirham des EAU (DAE)' },
      { value: 'EUR', labelAr: 'يورو', labelEn: 'EUR - Euro', labelFr: 'Euro (€)' },
      { value: 'GBP', labelAr: 'جنيه إسترليني (ج.إ)', labelEn: 'GBP - British Pound', labelFr: 'Livre sterling (£)' },
      { value: 'KWD', labelAr: 'دينار كويتي (د.ك)', labelEn: 'KWD - Kuwaiti Dinar', labelFr: 'Dinar koweïtien (DK)' },
      { value: 'QAR', labelAr: 'ريال قطري (ر.ق)', labelEn: 'QAR - Qatari Riyal', labelFr: 'Riyal qatari (RQ)' },
      { value: 'BHD', labelAr: 'دينار بحريني (د.ب)', labelEn: 'BHD - Bahraini Dinar', labelFr: 'Dinar bahreïni (DB)' },
      { value: 'OMR', labelAr: 'ريال عماني (ر.ع)', labelEn: 'OMR - Omani Rial', labelFr: 'Rial omanais (RO)' },
      { value: 'JOD', labelAr: 'دينار أردني (د.أ)', labelEn: 'JOD - Jordanian Dinar', labelFr: 'Dinar jordanien (DJ)' },
      { value: 'MAD', labelAr: 'درهم مغربي (د.م)', labelEn: 'MAD - Moroccan Dirham', labelFr: 'Dirham marocain (DH)' },
      { value: 'TRY', labelAr: 'ليرة تركية (ل.ت)', labelEn: 'TRY - Turkish Lira', labelFr: 'Livre turque (LT)' },
      { value: 'CHF', labelAr: 'فرنك سويسري (ف.س)', labelEn: 'CHF - Swiss Franc', labelFr: 'Franc suisse (FS)' },
    ],
  },
  { engine: 'currency_units', key: 'autoSyncFx', labelAr: 'تحديث أسعار الصرف تلقائيًا وربطها بالدولار الأمريكي', labelEn: 'Auto-sync live USD-pegged FX rates', type: 'boolean', defaultValue: true, defaultEnabled: true },
  { engine: 'currency_units', key: 'showCurrencyChips', labelAr: 'إظهار شارة العملة المعدنية بجانب كل سعر وحقل في البرنامج', labelEn: 'Show gleaming currency chips beside every price & input', type: 'boolean', defaultValue: true, defaultEnabled: true },
  { engine: 'currency_units', key: 'currencyGleamEnabled', labelAr: 'تفعيل اللمعان المعدني المتحرّك لشارات العملات', labelEn: 'Enable animated metallic gleam on currency badges', type: 'boolean', defaultValue: true, defaultEnabled: true },
  {
    engine: 'currency_units',
    key: 'currencyGleamSpeed',
    labelAr: 'سرعة حركة لمعان شارة العملة',
    labelEn: 'Currency badge gleam speed',
    type: 'select',
    defaultValue: 'balanced',
    defaultEnabled: true,
    options: [
      { value: 'calm', labelAr: 'هادئ جدًا (انسياب بطيء)', labelEn: 'Ultra Calm (Slow)', labelFr: 'Très calme (lent)' },
      { value: 'balanced', labelAr: 'متوازن (افتراضي)', labelEn: 'Balanced (Default)', labelFr: 'Équilibré (par défaut)' },
      { value: 'lively', labelAr: 'نشيط (أسرع قليلًا)', labelEn: 'Lively (Faster)', labelFr: 'Dynamique (plus rapide)' },
    ],
  },
  {
    engine: 'currency_units',
    key: 'currencyGleamIntensity',
    labelAr: 'شدة وسطوع لمعان شارة العملة',
    labelEn: 'Currency badge gleam intensity',
    type: 'select',
    defaultValue: 'rich',
    defaultEnabled: true,
    options: [
      { value: 'soft', labelAr: 'خفيف وناعم', labelEn: 'Soft & Subtle', labelFr: 'Doux et discret' },
      { value: 'rich', labelAr: 'واضح وفاخر (افتراضي)', labelEn: 'Rich Luxury (Default)', labelFr: 'Luxe prononcé (par défaut)' },
      { value: 'brilliant', labelAr: 'لامع وقوي جدًا', labelEn: 'Brilliant High-Shine', labelFr: 'Brillant intense' },
    ],
  },
  {
    engine: 'currency_units',
    key: 'currencyBadgeLanguage',
    labelAr: 'لغة عرض شارات ورموز العملات',
    labelEn: 'Currency badge & symbol language',
    type: 'select',
    defaultValue: 'auto',
    defaultEnabled: true,
    options: [
      { value: 'auto', labelAr: 'تلقائي حسب لغة البرنامج (عربي / إنجليزي / فرنسي)', labelEn: 'Auto — follow UI language (AR / EN / FR)', labelFr: 'Auto — selon la langue (AR / EN / FR)' },
      { value: 'ar', labelAr: 'عربي دائمًا (ج.م، دولار، يورو، ر.س...)', labelEn: 'Always Arabic', labelFr: 'Toujours arabe' },
      { value: 'en', labelAr: 'إنجليزي دائمًا (EGP, USD, EUR, SAR...)', labelEn: 'Always English (ISO)', labelFr: 'Toujours anglais (ISO)' },
      { value: 'fr', labelAr: 'فرنسي دائمًا (LE, $ US, €, DH, FS...)', labelEn: 'Always French', labelFr: 'Toujours français (LE, $ US, €, DH...)' },
    ],
  },
  {
    engine: 'currency_units',
    key: 'moneyDecimalsMode',
    labelAr: 'نمط الخانات العشرية للمبالغ والأسعار',
    labelEn: 'Money decimal precision mode',
    type: 'select',
    defaultValue: 'auto',
    defaultEnabled: true,
    options: [
      { value: 'auto', labelAr: 'تلقائي حسب العملة (2 قياسي / 3 للدينار والريال العماني)', labelEn: 'Auto per currency (2 std / 3 KWD·BHD·OMR·JOD)', labelFr: 'Auto selon la devise (2 / 3)' },
      { value: 'fixed', labelAr: 'ثابت حسب إعداد الخانات العشرية للمبالغ أدناه', labelEn: 'Fixed using moneyDecimals below', labelFr: 'Fixe selon les décimales ci-dessous' },
    ],
  },
  { engine: 'currency_units', key: 'moneyDecimals', labelAr: 'الخانات العشرية للمبالغ (عند الوضع الثابت)', labelEn: 'Currency decimal places', type: 'number', defaultValue: 2, defaultEnabled: true, min: 0, max: 4 },
  { engine: 'currency_units', key: 'qtyDecimals', labelAr: 'الخانات العشرية الافتراضية للأرقام والكميات', labelEn: 'Default decimal places for numbers & quantities', type: 'number', defaultValue: 2, defaultEnabled: true, min: 0, max: 4 },
  {
    engine: 'currency_units',
    key: 'unitLabelDisplay',
    labelAr: 'اسم ظهور وحدات القياس في كل الشاشات والصفحات',
    labelEn: 'Unit & packaging label display style',
    type: 'select',
    defaultValue: 'auto',
    defaultEnabled: true,
    options: [
      { value: 'auto', labelAr: 'تلقائي حسب لغة البرنامج (اسم واحد مختصر)', labelEn: 'Auto by UI language (single name)', labelFr: 'Auto selon la langue' },
      { value: 'short_ar', labelAr: 'عربي مختصر دائمًا (كجم / جم / لتر / مل)', labelEn: 'Short Arabic (كجم / جم / لتر)', labelFr: 'Arabe court' },
      { value: 'name_ar', labelAr: 'عربي كامل دائمًا (كيلوجرام / جرام / ملليلتر)', labelEn: 'Full Arabic name', labelFr: 'Nom arabe complet' },
      { value: 'name_en', labelAr: 'إنجليزي كامل دائمًا (Kilogram / Liter)', labelEn: 'Full English name', labelFr: 'Nom anglais complet' },
      { value: 'code', labelAr: 'رمز مختصر دائمًا (kg / g / L / ml)', labelEn: 'Short code (kg / g / L / ml)', labelFr: 'Code court (kg / ml)' },
      { value: 'both', labelAr: 'الاسم مع الرمز (كجم (kg))', labelEn: 'Name + Code', labelFr: 'Nom + Code' },
    ],
  },
  {
    engine: 'currency_units',
    key: 'unitBadgeShape',
    labelAr: 'شكل عرض شارة وحدات القياس في كل الشاشات',
    labelEn: 'Unit badge visual shape across screens',
    type: 'select',
    defaultValue: 'plain',
    defaultEnabled: true,
    options: [
      { value: 'plain', labelAr: 'نص بسيط نظيف', labelEn: 'Clean plain text', labelFr: 'Texte simple' },
      { value: 'soft', labelAr: 'شارة ناعمة بلون القسم', labelEn: 'Soft tinted tag', labelFr: 'Étiquette douce' },
      { value: 'pill', labelAr: 'كبسولة دائرية', labelEn: 'Rounded pill', labelFr: 'Pastille arrondie' },
      { value: 'outline', labelAr: 'إطار محدد أنيق', labelEn: 'Crisp outlined tag', labelFr: 'Contour net' },
    ],
  },
  { engine: 'currency_units', key: 'fxRefreshHours', labelAr: 'فترة تحديث أسعار الصرف (ساعة)', labelEn: 'FX refresh interval (hours)', type: 'number', defaultValue: 1, defaultEnabled: true, min: 1, max: 168 },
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
