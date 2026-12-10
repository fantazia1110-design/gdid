'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { CountryFlag3D, Icon3D, type Flag3DCountry, type Icon3DName } from '../Icons3D';
import {
  DEFAULT_SETTINGS_SPECS,
  LUXURY_THEMES,
  WORLD_COUNTRIES,
  WORLD_CURRENCIES,
  convertViaUsd,
  formatNumber,
  formatDigits as coreFormatDigits,
  type ArabicDecimalSep,
  type ArabicPercentSign,
  type SettingItemSpec,
  type SettingsEngineId,
  type ThousandsSepMode,
  type UnitBadgeShape,
  type UnitLabelDisplay,
} from '@bravo/core/client';
import { useApp, type NavSectionId, type SettingsTabId } from '../AppContext';
import { UnitsPackagingStudio } from './UnitsPackagingStudio';
import { NetworkHubPanel } from './NetworkHubPanel';
import {
  BravoSelect,
  ConfirmDeleteModal,
  CurrencyBadge,
  DataTable,
  Modal,
  QuickEditModal,
  RowActionButtons,
  SectionFilterBar,
  SectionHeader,
  SegmentedTabs,
  StatusBadge,
  matchesAnyField,
} from '../ui';
import {
  getCurrencyDef,
  getCurrencyName,
  getCurrencyRegion,
  getCurrencyShortLabel,
  getCurrencyVisual,
} from '@/lib/currency-meta';
import {
  DEFAULT_FONT_SCALE,
  FONT_SCALE_PRESETS,
  MAX_FONT_SCALE,
  MIN_FONT_SCALE,
  NUM_FONT_PRESETS,
  UI_FONT_PRESETS,
} from '@/lib/typography';
import { getSectionTheme } from '@/lib/section-themes';

type CanonicalSettingsSection = Exclude<SettingsTabId, 'engines'>;
type SettingsGroupId = 'design' | 'language_type' | 'finance_ops' | 'team_security';

interface SettingsSectionMeta {
  id: CanonicalSettingsSection;
  group: SettingsGroupId;
  icon: Icon3DName;
  titleAr: string;
  titleEn: string;
  titleFr: string;
  shortAr: string;
  descAr: string;
  descEn: string;
  descFr: string;
  keywords: string[];
}

const SETTINGS_GROUPS: { id: SettingsGroupId; titleAr: string; titleEn: string; titleFr: string }[] = [
  { id: 'design', titleAr: 'الشكل والتصميم والحركة', titleEn: 'Appearance & Motion', titleFr: 'Apparence & Mouvement' },
  { id: 'language_type', titleAr: 'اللغة والخط والأرقام', titleEn: 'Language, Fonts & Numerals', titleFr: 'Langue, Polices & Chiffres' },
  { id: 'finance_ops', titleAr: 'المال والوحدات والتشغيل', titleEn: 'Finance, Units & Operations', titleFr: 'Finance, Unités & Opérations' },
  { id: 'team_security', titleAr: 'الفريق والأمان والبيانات', titleEn: 'Team, Security & Data', titleFr: 'Équipe, Sécurité & Données' },
];

const SETTINGS_SECTIONS: SettingsSectionMeta[] = [
  {
    id: 'appearance',
    group: 'design',
    icon: 'palette',
    titleAr: 'الثيمات والألوان',
    titleEn: 'Themes & Colors',
    titleFr: 'Thèmes & Couleurs',
    shortAr: 'الثيمات',
    descAr: 'الوضع النهاري والليلي، الثيمات الفاخرة، ألوان الـ 17 قسمًا، وألوان الأقسام الأساسية.',
    descEn: 'Day/night mode, luxury themes, 17-module color engine, and core department colors.',
    descFr: 'Mode jour/nuit, thèmes de luxe, couleurs des 17 modules et couleurs des départements.',
    keywords: ['theme', 'color', 'dark', 'light', 'ثيم', 'لون', 'ألوان', 'مظهر', 'شكل', 'ليلي', 'نهاري', 'أقسام'],
  },
  {
    id: 'layout',
    group: 'design',
    icon: 'grid',
    titleAr: 'التخطيط والجداول',
    titleEn: 'Layout & Tables',
    titleFr: 'Mise en page & Tableaux',
    shortAr: 'التخطيط',
    descAr: 'كثافة العرض، عرض الشاشة، السطوح الزجاجية والزوايا والظلال، وسلوك الجداول.',
    descEn: 'Density, screen width, glassmorphism, elevation, border radius, and table defaults.',
    descFr: 'Densité, largeur, effet verre, ombres, arrondis et options des tableaux.',
    keywords: ['layout', 'density', 'glass', 'shadow', 'radius', 'table', 'sidebar', 'تخطيط', 'زجاج', 'ظل', 'زوايا', 'جدول', 'كثافة', 'تصميم'],
  },
  {
    id: 'motion',
    group: 'design',
    icon: 'sparkles',
    titleAr: 'الحركات والتأثيرات',
    titleEn: 'Motion & Animations',
    titleFr: 'Mouvement & Animations',
    shortAr: 'الحركات',
    descAr: 'التحكم المركزي في كل انتقالات الصفحات وتأثيرات المرور والتوهج وسرعة الحركة.',
    descEn: 'Central control for page transitions, hover lift, glow, ripple, zoom, and animation speed.',
    descFr: 'Contrôle central des transitions, survols, lueurs, ondulations et vitesse d’animation.',
    keywords: ['motion', 'animation', 'hover', 'glow', 'ripple', 'speed', 'transition', 'حركة', 'حركات', 'أنيميشن', 'تأثيرات', 'مرور', 'توهج', 'سرعة'],
  },
  {
    id: 'language',
    group: 'language_type',
    icon: 'globe',
    titleAr: 'اللغة والدولة',
    titleEn: 'Language & Country',
    titleFr: 'Langue & Pays',
    shortAr: 'اللغة',
    descAr: 'لغة الواجهة واتجاه العرض (RTL/LTR)، الدولة الافتراضية، ودليل الدول وضريبة القيمة المضافة.',
    descEn: 'Interface language & direction (RTL/LTR), default country, and global VAT directory.',
    descFr: 'Langue et direction (RTL/LTR), pays par défaut et répertoire TVA mondial.',
    keywords: ['language', 'locale', 'arabic', 'english', 'french', 'country', 'vat', 'rtl', 'لغة', 'عربي', 'إنجليزي', 'فرنسي', 'دولة', 'دول', 'ضريبة'],
  },
  {
    id: 'typography',
    group: 'language_type',
    icon: 'type_font',
    titleAr: 'الخط والوضوح',
    titleEn: 'Fonts & Clarity',
    titleFr: 'Polices & Clarté',
    shortAr: 'الخط',
    descAr: 'خط الواجهة العربية، خط الأرقام والجداول، حجم خط البرنامج (85%–135%)، وتباين الوضوح.',
    descEn: 'UI font family, tabular numeral font, global font scale (85%–135%), and WCAG clarity.',
    descFr: 'Police d’interface, police des chiffres, taille globale (85%–135%) et contraste.',
    keywords: ['font', 'typography', 'size', 'scale', 'clarity', 'contrast', 'خط', 'خطوط', 'حجم', 'تكبير', 'تصغير', 'وضوح', 'تباين'],
  },
  {
    id: 'numerals',
    group: 'language_type',
    icon: 'costing',
    titleAr: 'الأرقام والتنسيق',
    titleEn: 'Numerals & Formatting',
    titleFr: 'Chiffres & Formatage',
    shortAr: 'الأرقام',
    descAr: 'الأرقام العربية والإنجليزية، الفاصلة العشرية، فاصل الآلاف، علامة النسبة، ودقة الكسور.',
    descEn: 'Arabic/Western numerals, decimal & thousands separators, percent sign, and decimal precision.',
    descFr: 'Chiffres arabes/occidentaux, séparateurs, pourcentage et précision décimale.',
    keywords: ['numeral', 'digit', 'decimal', 'thousands', 'percent', 'أرقام', 'رقم', 'عربية', 'إنجليزية', 'فاصلة', 'آلاف', 'عشرية', 'كسور', 'نسبة'],
  },
  {
    id: 'fx',
    group: 'finance_ops',
    icon: 'cash',
    titleAr: 'العملات وأسعار الصرف',
    titleEn: 'Currencies & FX Rates',
    titleFr: 'Devises & Taux de change',
    shortAr: 'العملات',
    descAr: 'العملة النشطة، التحديث التلقائي المرتبط بالدولار، شارات العملات ولمعانها، والمحوّل الفوري.',
    descEn: 'Active currency, USD-anchored live FX sync, currency badge gleam styling, and converter.',
    descFr: 'Devise active, synchro USD, badges brillants et convertisseur instantané.',
    keywords: ['currency', 'fx', 'usd', 'egp', 'sar', 'rate', 'gleam', 'exchange', 'عملة', 'عملات', 'صرف', 'دولار', 'جنيه', 'ريال', 'لمعان', 'محول'],
  },
  {
    id: 'units',
    group: 'finance_ops',
    icon: 'inventory',
    titleAr: 'وحدات القياس والعبوات',
    titleEn: 'Units & Packaging',
    titleFr: 'Unités & Emballages',
    shortAr: 'الوحدات',
    descAr: 'طريقة عرض الوحدات، قاعدة الكثافة، وإدارة وحدات الوزن والحجم والعبوات والجراكن والكراتين.',
    descEn: 'Unit label display, density conversion rule, and full units, bottles, drums & cartons studio.',
    descFr: 'Affichage des unités, règle de densité et studio complet des emballages et cartons.',
    keywords: ['unit', 'kg', 'gram', 'liter', 'bottle', 'carton', 'packaging', 'density', 'وحدة', 'وحدات', 'قياس', 'عبوة', 'عبوات', 'كرتونة', 'جركن', 'كثافة'],
  },
  {
    id: 'workflow',
    group: 'finance_ops',
    icon: 'sliders',
    titleAr: 'سير العمل والوسائط',
    titleEn: 'Workflow & Media',
    titleFr: 'Flux & Médias',
    shortAr: 'التشغيل',
    descAr: 'الوضع المحاسبي، الترحيل التلقائي، فحص الجودة قبل الاستلام، وحدود ضغط الصور والملفات.',
    descEn: 'Accounting mode, auto-posting, QC gate rules, image upload size & compression quality.',
    descFr: 'Mode comptable, journal auto, contrôle qualité et compression des médias.',
    keywords: ['workflow', 'accounting', 'qc', 'journal', 'media', 'upload', 'image', 'تشغيل', 'محاسبة', 'جودة', 'قيود', 'صور', 'وسائط', 'ضغط'],
  },
  {
    id: 'users',
    group: 'team_security',
    icon: 'partners',
    titleAr: 'المستخدمون والصلاحيات',
    titleEn: 'Users & Permissions',
    titleFr: 'Utilisateurs & Rôles',
    shortAr: 'المستخدمون',
    descAr: 'إدارة حسابات الفريق، أدوار RBAC، وحماية حد المقاعد المرخّصة للشركة.',
    descEn: 'Manage team accounts, RBAC roles, and paid seat cap protection.',
    descFr: 'Gérer les comptes, rôles RBAC et la limite de licences.',
    keywords: ['user', 'role', 'rbac', 'seat', 'permission', 'مستخدم', 'مستخدمون', 'صلاحية', 'صلاحيات', 'أدوار', 'مقاعد'],
  },
  {
    id: 'network',
    group: 'team_security',
    icon: 'online',
    titleAr: 'الشبكة والعمل المحلي',
    titleEn: 'Network & Offline',
    titleFr: 'Réseau & Hors-ligne',
    shortAr: 'الشبكة',
    descAr: 'الشبكة المحلية LAN ورمز QR، البث اللحظي SSE، العمل بدون إنترنت، والتراخيص الموقّعة.',
    descEn: 'Local LAN & QR code, real-time SSE, offline PWA mode, and signed Ed25519 licenses.',
    descFr: 'Réseau local LAN & QR, SSE temps réel, PWA hors-ligne et licences signées.',
    keywords: ['network', 'lan', 'qr', 'offline', 'sse', 'sync', 'license', 'شبكة', 'محلي', 'أوفلاين', 'ترخيص', 'مزامنة'],
  },
  {
    id: 'backups',
    group: 'team_security',
    icon: 'backup',
    titleAr: 'الأمان والنسخ الاحتياطي',
    titleEn: 'Security & Backups',
    titleFr: 'Sécurité & Sauvegardes',
    shortAr: 'الأمان والنسخ',
    descAr: 'مدة الجلسة وحدود الأجهزة والحماية، وجدولة وإدارة النسخ المشفّرة AES-256-GCM.',
    descEn: 'Session TTL, device limits, rate limit, auto-backup policy, and encrypted AES-256-GCM archives.',
    descFr: 'Durée de session, appareils max, sauvegardes auto et archives chiffrées AES-256-GCM.',
    keywords: ['security', 'backup', 'aes', 'session', 'device', 'rate', 'encrypt', 'أمان', 'نسخ', 'نسخة', 'احتياطي', 'تشفير', 'جلسة', 'أجهزة'],
  },
  {
    id: 'audit',
    group: 'team_security',
    icon: 'history',
    titleAr: 'السجل والتدقيق',
    titleEn: 'Logs & Audit',
    titleFr: 'Journaux & Audit',
    shortAr: 'السجل',
    descAr: 'سجل تغييرات الإعدادات (Changelog)، سجل التدقيق الشامل، واستعادة الإعدادات الافتراضية.',
    descEn: 'Settings changelog, immutable audit trail, and full factory defaults reset.',
    descFr: 'Historique des paramètres, journal d’audit immuable et réinitialisation globale.',
    keywords: ['audit', 'log', 'changelog', 'history', 'reset', 'سجل', 'تدقيق', 'تغييرات', 'تاريخ', 'استعادة', 'افتراضي'],
  },
];

const SECTION_MAP = Object.fromEntries(SETTINGS_SECTIONS.map((s) => [s.id, s])) as Record<
  CanonicalSettingsSection,
  SettingsSectionMeta
>;

const VALID_CANONICAL_IDS = new Set<string>(SETTINGS_SECTIONS.map((s) => s.id));

/** Exact 1-to-1 owner mapping for all 64 specs in DEFAULT_SETTINGS_SPECS (zero overlap). */
const SPEC_HOME_SECTION: Record<string, CanonicalSettingsSection> = {
  // Appearance (7)
  'theme.preset': 'appearance',
  'theme.deptColorDetergents': 'appearance',
  'theme.deptColorCosmetics': 'appearance',
  'theme.deptColorPerfumes': 'appearance',
  'theme.deptColorInventory': 'appearance',
  'theme.deptColorManufacturing': 'appearance',
  'theme.deptColorAccounting': 'appearance',
  // Layout & Tables (12)
  'layout.sidebarCollapsed': 'layout',
  'layout.density': 'layout',
  'layout.maxWidth': 'layout',
  'layout.showMobileBottomBar': 'layout',
  'visual_effects.glassmorphism': 'layout',
  'visual_effects.elevationShadows': 'layout',
  'visual_effects.ambientGradients': 'layout',
  'visual_effects.borderRadiusPx': 'layout',
  'table_grid.defaultViewMode': 'layout',
  'table_grid.stickyHeaders': 'layout',
  'table_grid.pageSize': 'layout',
  'table_grid.enableMultiSelect': 'layout',
  // Motion (7)
  'animation.pageTransitions': 'motion',
  'animation.hoverEffects': 'motion',
  'animation.pressRipple': 'motion',
  'animation.glowEffects': 'motion',
  'animation.zoomPreview': 'motion',
  'animation.skeletonShimmer': 'motion',
  'animation.durationMs': 'motion',
  // Language & Country (2)
  'localization.language': 'language',
  'localization.countryCode': 'language',
  // Typography (4)
  'theme.uiFont': 'typography',
  'theme.numFont': 'typography',
  'theme.fontScale': 'typography',
  'theme.highContrastText': 'typography',
  // Numerals (9)
  'localization.numeralStyle': 'numerals',
  'localization.arabicDecimalSep': 'numerals',
  'localization.thousandsSep': 'numerals',
  'localization.arabicPercentSign': 'numerals',
  'localization.autoConvertDomDigits': 'numerals',
  'localization.normalizeArabicInput': 'numerals',
  'currency_units.moneyDecimalsMode': 'numerals',
  'currency_units.moneyDecimals': 'numerals',
  'currency_units.qtyDecimals': 'numerals',
  // Currencies & FX (8)
  'currency_units.baseCurrency': 'fx',
  'currency_units.autoSyncFx': 'fx',
  'currency_units.fxRefreshHours': 'fx',
  'currency_units.showCurrencyChips': 'fx',
  'currency_units.currencyGleamEnabled': 'fx',
  'currency_units.currencyGleamSpeed': 'fx',
  'currency_units.currencyGleamIntensity': 'fx',
  'currency_units.currencyBadgeLanguage': 'fx',
  // Units & Packaging (3)
  'currency_units.unitLabelDisplay': 'units',
  'currency_units.unitBadgeShape': 'units',
  'currency_units.requireDensityForConversion': 'units',
  // Workflow & Media (7)
  'permissions_workflow.accountingMode': 'workflow',
  'permissions_workflow.autoPostJournals': 'workflow',
  'permissions_workflow.requireQcBeforeFgReceipt': 'workflow',
  'permissions_workflow.flagOfflineThresholdConflicts': 'workflow',
  'media.maxUploadMb': 'workflow',
  'media.compressionQuality': 'workflow',
  'media.syncImagesOffline': 'workflow',
  // Security & Backups (6)
  'security_backup.sessionTtlHours': 'backups',
  'security_backup.maxDevicesPerUser': 'backups',
  'security_backup.preventAccountSharing': 'backups',
  'security_backup.autoBackupFrequency': 'backups',
  'security_backup.encryptBackupsAes256': 'backups',
  'security_backup.apiRateLimitPerMin': 'backups',
};

const NAV_THEME_SWATCHES: [NavSectionId, string][] = [
  ['dashboard', 'dashboard'],
  ['formulations', 'formulations'],
  ['costing', 'costing'],
  ['inventory', 'inventory'],
  ['manufacturing', 'manufacturing'],
  ['qc', 'qc'],
  ['purchasing', 'purchasing'],
  ['sales', 'sales'],
  ['pos', 'pos'],
  ['partners', 'partners'],
  ['accounting', 'accounting'],
  ['reports', 'reports'],
  ['courses', 'courses'],
  ['control_plane', 'controlPlane'],
  ['sync_center', 'syncCenter'],
  ['update_center', 'updateCenter'],
  ['settings', 'settings'],
];

const DEPT_COLOR_KEYS = [
  'deptColorDetergents',
  'deptColorCosmetics',
  'deptColorPerfumes',
  'deptColorInventory',
  'deptColorManufacturing',
  'deptColorAccounting',
] as const;

const MOTION_TOGGLE_ITEMS = [
  {
    key: 'pageTransitions',
    titleAr: 'انتقالات الصفحات والظهور المتتابع',
    titleEn: 'Page transitions & staggered entrance',
    descAr: 'حركة دخول ناعمة ومتدرجة للأقسام والبطاقات وصفوف الجداول عند التنقل.',
    descEn: 'Smooth entrance motion for pages, cards, and table rows.',
  },
  {
    key: 'hoverEffects',
    titleAr: 'تأثيرات المرور ورفع البطاقات',
    titleEn: 'Hover lift & button shimmer',
    descAr: 'رفع سلس عند تمرير المؤشر + شريط تمييز صفوف الجداول ولمعان الأزرار.',
    descEn: 'Subtle card elevation, table row highlight bar, and button sheen.',
  },
  {
    key: 'glowEffects',
    titleAr: 'إضاءة Spotlight والتوهج 60fps',
    titleEn: 'Spotlight & ambient glow',
    descAr: 'بقعة إضاءة ناعمة تتبع المؤشر على البطاقات ومؤشرات الأداء.',
    descEn: 'Soft pointer-tracking spotlight glow across cards and KPIs.',
  },
  {
    key: 'pressRipple',
    titleAr: 'تأثير الضغط اللمسي والموجة',
    titleEn: 'Tactile press & ripple',
    descAr: 'استجابة ارتدادية لطيفة وموجة ضغط عند النقر على الأزرار.',
    descEn: 'Crisp tactile press-down feedback and ripple on buttons.',
  },
  {
    key: 'zoomPreview',
    titleAr: 'تكبير الصور عند المرور (Zoom)',
    titleEn: 'Smooth image zoom preview',
    descAr: 'تكبير تدريجي سلس للصور داخل بطاقات التركيبات والمنتجات.',
    descEn: 'Gentle zoom-in animation inside product and formula cards.',
  },
  {
    key: 'skeletonShimmer',
    titleAr: 'مؤثرات التحميل (Skeleton Shimmer)',
    titleEn: 'Skeleton shimmer loaders',
    descAr: 'وميض انسيابي هادئ أثناء جلب البيانات من الخادم.',
    descEn: 'Smooth animated placeholders while loading server data.',
  },
] as const;

type MotionBooleanKey = (typeof MOTION_TOGGLE_ITEMS)[number]['key'];

const FX_REFRESH_PRESETS = [
  { value: 1, ar: 'كل ساعة', en: 'Hourly' },
  { value: 6, ar: 'كل 6 ساعات', en: 'Every 6h' },
  { value: 12, ar: 'كل 12 ساعة', en: 'Every 12h' },
  { value: 24, ar: 'يوميًا', en: 'Daily' },
  { value: 168, ar: 'أسبوعيًا', en: 'Weekly' },
] as const;

function resolveCanonicalSection(tab: SettingsTabId | null | undefined): CanonicalSettingsSection {
  if (!tab || tab === 'engines') return 'appearance';
  return VALID_CANONICAL_IDS.has(tab) ? (tab as CanonicalSettingsSection) : 'appearance';
}

export function SettingsView() {
  const {
    apiFetch,
    locale,
    visual,
    updateVisualPolicy,
    setTheme,
    setLocale,
    numeralStyle,
    effectiveNumeralStyle,
    setNumeralStyle,
    numeralPolicy,
    numeralFormatOpts,
    updateNumeralPolicy,
    resetNumeralPolicy,
    fmtDigits,
    units: globalUnits,
    setUnitsFromServer,
    unitLabelDisplay,
    setUnitLabelDisplay,
    unitBadgeShape,
    setUnitBadgeShape,
    fmtUnit,
    uiFont,
    setUiFont,
    numFont,
    setNumFont,
    fontScale,
    setFontScale,
    textClarity,
    setTextClarity,
    activeCurrency,
    setActiveCurrency,
    currencyPolicy,
    currencyDisplayLocale,
    updateCurrencyPolicy,
    resetCurrencyPolicy,
    usdRates,
    fxMeta,
    fxSyncing,
    setAutoSyncFx,
    refreshFxRates,
    updateSingleUsdRate,
    settingsTabHint,
    clearSettingsTabHint,
    fmtMoney,
    fmtNum,
    user,
    sectionTheming,
    setSectionTheming,
    activeWorld,
    activeSection,
    setActiveSection,
    tr,
    applyServerSettingsMap,
    toast,
    tenantSwitchCounter,
  } = useApp();

  const [section, setSection] = useState<CanonicalSettingsSection>(() => resolveCanonicalSection(settingsTabHint));
  const [globalQuery, setGlobalQuery] = useState('');
  const [highlightedKey, setHighlightedKey] = useState<string | null>(null);
  const [countryQuery, setCountryQuery] = useState('');
  const [auditTab, setAuditTab] = useState<'changelog' | 'audit'>('changelog');
  const [resetAllOpen, setResetAllOpen] = useState(false);

  const [specs, setSpecs] = useState<SettingItemSpec[]>(DEFAULT_SETTINGS_SPECS);
  const [values, setValues] = useState<
    Record<string, { value: unknown; defaultValue: unknown; enabled: boolean; updatedBy: string; updatedAt: string }>
  >({});
  const valuesRef = React.useRef(values);
  valuesRef.current = values;
  const [changelog, setChangelog] = useState<
    { engine: string; key?: string; setting_key?: string; old_value_json: string; new_value_json: string; changed_by: string; changed_at: string }[]
  >([]);
  const [fxHistory, setFxHistory] = useState<
    { currency_code: string; rate_to_base: string; source: string; recorded_by: string; recorded_at: string }[]
  >([]);

  const [usersData, setUsersData] = useState<{
    users: { id: string; email: string; full_name: string; role_code: string; is_active: boolean; last_login_at: string | null }[];
    roles: { code: string; name_ar: string }[];
    seatLimit: number;
    usedSeats: number;
  } | null>(null);
  const [backups, setBackups] = useState<
    { id: string; label: string; trigger_type: string; file_path: string; size_bytes: number; sha256: string; status: string; created_by: string; created_at: string }[]
  >([]);
  const [auditLogs, setAuditLogs] = useState<
    { id: string; user_email: string; module: string; action: string; entity_type: string; entity_id: string; created_at: string }[]
  >([]);

  const [userOpen, setUserOpen] = useState(false);
  const [editUser, setEditUser] = useState<{
    id: string;
    full_name: string;
    email: string;
    role_code: string;
    is_active: boolean;
  } | null>(null);
  const [delSettingTarget, setDelSettingTarget] = useState<{ kind: 'user' | 'backup'; id: string; name: string } | null>(null);
  const [uForm, setUForm] = useState({ fullName: '', email: '', password: '', roleCode: 'accountant' });
  const [usdEdits, setUsdEdits] = useState<Record<string, string>>({});
  const [convAmt, setConvAmt] = useState('100');
  const [convFrom, setConvFrom] = useState('USD');
  const [convTo, setConvTo] = useState('EGP');
  const [fxQuery, setFxQuery] = useState('');
  const [fxRegion, setFxRegion] = useState('all');

  const L = (ar: string, en: string, fr?: string) => (locale === 'ar' ? ar : locale === 'fr' ? (fr ?? en) : en);

  const loadSettings = async () => {
    try {
      const res = await apiFetch<{
        specs: SettingItemSpec[];
        values: typeof values;
        changelog: typeof changelog;
        fxHistory?: typeof fxHistory;
        units: Record<string, unknown>[];
      }>('/api/v1/settings');
      if (Array.isArray(res.specs) && res.specs.length > 0) setSpecs(res.specs);
      setValues(res.values || {});
      setChangelog(res.changelog || []);
      setFxHistory(res.fxHistory || []);
      if (Array.isArray(res.units) && res.units.length > 0) setUnitsFromServer(res.units);
      if (res.values) applyServerSettingsMap(res.values);
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Error', 'error');
    }
  };

  const loadOthers = async () => {
    try {
      if (section === 'users') {
        const res = await apiFetch<typeof usersData>('/api/v1/users');
        setUsersData(res);
      } else if (section === 'backups') {
        const res = await apiFetch<{ backups: typeof backups }>('/api/v1/backups');
        setBackups(res.backups || []);
      } else if (section === 'audit') {
        const [auditRes, setRes] = await Promise.all([
          apiFetch<{ logs: typeof auditLogs }>('/api/v1/media?kind=audit'),
          apiFetch<{ changelog?: typeof changelog }>('/api/v1/settings'),
        ]);
        setAuditLogs(auditRes.logs || []);
        if (Array.isArray(setRes.changelog)) setChangelog(setRes.changelog);
      }
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Error', 'error');
    }
  };

  useEffect(() => {
    void loadSettings();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tenantSwitchCounter]);

  useEffect(() => {
    if (settingsTabHint) {
      setSection(resolveCanonicalSection(settingsTabHint));
      clearSettingsTabHint();
    }
  }, [settingsTabHint, clearSettingsTabHint]);

  useEffect(() => {
    void loadOthers();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [section, tenantSwitchCounter]);

  useEffect(() => {
    if (!highlightedKey) return;
    const t = window.setTimeout(() => setHighlightedKey(null), 2600);
    return () => window.clearTimeout(t);
  }, [highlightedKey]);

  const specByKey = useMemo(() => {
    const map = new Map<string, SettingItemSpec>();
    for (const s of specs) map.set(`${s.engine}.${s.key}`, s);
    return map;
  }, [specs]);

  const getSpecValue = <T,>(engine: SettingsEngineId, key: string, fallback: T): T => {
    const fullKey = `${engine}.${key}`;
    const entry = values[fullKey];
    if (entry !== undefined) return entry.value as T;
    const sp = specByKey.get(fullKey);
    return (sp ? sp.defaultValue : fallback) as T;
  };

  const saveSetting = async (
    engine: SettingsEngineId,
    key: string,
    value: unknown,
    opts?: { enabled?: boolean; silent?: boolean; labelAr?: string }
  ) => {
    const enabled = opts?.enabled ?? true;
    const fullKey = `${engine}.${key}`;
    const prevMap = valuesRef.current;
    const nextMap = {
      ...prevMap,
      [fullKey]: {
        ...(prevMap[fullKey] || { defaultValue: value, updatedBy: 'you', updatedAt: new Date().toISOString() }),
        value,
        enabled,
      },
    };
    valuesRef.current = nextMap;
    setValues(nextMap);
    applyServerSettingsMap(nextMap);

    if (fullKey === 'localization.language') setLocale(String(value) as 'ar' | 'en' | 'fr', { skipServer: true });
    if (fullKey === 'localization.numeralStyle') {
      setNumeralStyle(String(value) as 'auto' | 'western' | 'arabic_indic', { skipServer: true });
    }
    if (fullKey === 'localization.arabicDecimalSep') {
      updateNumeralPolicy({ arabicDecimalSep: (enabled ? String(value) : 'momayyez') as ArabicDecimalSep }, undefined, { skipServer: true });
    }
    if (fullKey === 'localization.thousandsSep') {
      updateNumeralPolicy({ thousandsSep: (enabled ? String(value) : 'auto') as ThousandsSepMode }, undefined, { skipServer: true });
    }
    if (fullKey === 'localization.arabicPercentSign') {
      updateNumeralPolicy({ arabicPercentSign: (enabled ? String(value) : 'standard') as ArabicPercentSign }, undefined, { skipServer: true });
    }
    if (fullKey === 'localization.autoConvertDomDigits') {
      updateNumeralPolicy({ autoConvertDom: enabled && Boolean(value) }, undefined, { skipServer: true });
    }
    if (fullKey === 'localization.normalizeArabicInput') {
      updateNumeralPolicy({ normalizeArabicInput: enabled && Boolean(value) }, undefined, { skipServer: true });
    }
    if (fullKey === 'currency_units.moneyDecimalsMode') {
      updateNumeralPolicy({ moneyDecimalsMode: (enabled ? String(value) : 'auto') as 'auto' | 'fixed' }, undefined, { skipServer: true });
    }
    if (fullKey === 'currency_units.moneyDecimals') {
      updateNumeralPolicy({ moneyDecimals: enabled ? Number(value) : 2 }, undefined, { skipServer: true });
    }
    if (fullKey === 'currency_units.qtyDecimals') {
      updateNumeralPolicy({ qtyDecimals: enabled ? Number(value) : 2 }, undefined, { skipServer: true });
    }
    if (fullKey === 'currency_units.unitLabelDisplay') {
      setUnitLabelDisplay((enabled ? String(value) : 'auto') as UnitLabelDisplay, { skipServer: true });
    }
    if (fullKey === 'currency_units.unitBadgeShape') {
      setUnitBadgeShape((enabled ? String(value) : 'plain') as UnitBadgeShape, { skipServer: true });
    }
    if (fullKey === 'theme.uiFont' && enabled) setUiFont(String(value) as typeof uiFont, { skipServer: true });
    if (fullKey === 'theme.numFont' && enabled) setNumFont(String(value) as typeof numFont, { skipServer: true });
    if (fullKey === 'theme.fontScale' && enabled) setFontScale(Number(value), { skipServer: true });
    if (fullKey === 'theme.highContrastText') {
      setTextClarity(enabled && Boolean(value) ? 'high' : 'standard', { skipServer: true });
    }
    if (fullKey === 'currency_units.baseCurrency') setActiveCurrency(String(value));
    if (fullKey === 'currency_units.autoSyncFx') setAutoSyncFx(Boolean(value));

    try {
      await apiFetch('/api/v1/settings', {
        method: 'POST',
        body: JSON.stringify({ engine, key, value, enabled }),
      });
      if (!opts?.silent) {
        const sp = specByKey.get(fullKey);
        const label = opts?.labelAr || (sp ? (locale === 'ar' ? sp.labelAr : sp.labelEn) : fullKey);
        toast(L(`تم حفظ: ${label}`, `Saved: ${label}`), 'success');
      }
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Save failed', 'error');
    }
  };

  const resetEngines = async (engines?: SettingsEngineId[], msgAr?: string) => {
    try {
      if (!engines || engines.length === 0) {
        await apiFetch('/api/v1/settings', { method: 'POST', body: JSON.stringify({ action: 'reset' }) });
      } else {
        for (const eng of engines) {
          await apiFetch('/api/v1/settings', { method: 'POST', body: JSON.stringify({ action: 'reset', engine: eng }) });
        }
      }
      toast(msgAr || L('تمت استعادة الإعدادات الافتراضية بنجاح', 'Default settings restored'), 'info');
      await loadSettings();
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Error', 'error');
    }
  };

  const toggleMotionSetting = (key: MotionBooleanKey, labelAr: string) => {
    const nextVal = !visual[key];
    updateVisualPolicy(
      { [key]: nextVal },
      `${nextVal ? 'تفعيل' : 'إيقاف'} ${labelAr}`,
      `animation.${key} = ${nextVal ? 'ON' : 'OFF'}`
    );
    void saveSetting('animation', key, nextVal, { silent: true });
    toast(
      L(
        `تم ${nextVal ? 'تفعيل' : 'إيقاف'} ${labelAr}`,
        `${labelAr}: ${nextVal ? 'Enabled' : 'Disabled'}`
      ),
      'success'
    );
  };

  const setMotionSpeed = (ms: number, opts?: { labelAr?: string; persist?: boolean }) => {
    const clamped = Math.max(0, Math.min(600, Math.round(ms)));
    updateVisualPolicy(
      { durationMs: clamped },
      `تغيير سرعة الحركة إلى (${opts?.labelAr ? `${opts.labelAr} · ` : ''}${clamped}ms)`,
      `animation.durationMs = ${clamped}ms`
    );
    if (opts?.persist !== false) {
      void saveSetting('animation', 'durationMs', clamped, { silent: true });
      if (opts?.labelAr) {
        toast(L(`تم ضبط سرعة الحركة على ${opts.labelAr} (${clamped}ms)`, `Motion speed set to ${clamped}ms`), 'success');
      }
    }
  };

  const resetAppearanceOnly = async () => {
    const defaultPreset = String(specByKey.get('theme.preset')?.defaultValue || 'dark_luxury') as typeof visual.theme;
    setTheme(defaultPreset);
    setSectionTheming(true);
    await saveSetting('theme', 'preset', defaultPreset, { silent: true });
    for (const k of DEPT_COLOR_KEYS) {
      const def = specByKey.get(`theme.${k}`)?.defaultValue;
      if (def !== undefined) await saveSetting('theme', k, def, { silent: true });
    }
    toast(L('تمت استعادة الثيمات والألوان الافتراضية دون المساس بالخطوط', 'Theme & colors restored'), 'info');
  };

  const resetTypographyOnly = async () => {
    const defUi = String(specByKey.get('theme.uiFont')?.defaultValue || 'ibm_plex') as typeof uiFont;
    const defNum = String(specByKey.get('theme.numFont')?.defaultValue || 'inter') as typeof numFont;
    const defScale = Number(specByKey.get('theme.fontScale')?.defaultValue ?? DEFAULT_FONT_SCALE);
    const defContrast = Boolean(specByKey.get('theme.highContrastText')?.defaultValue ?? false);
    await saveSetting('theme', 'uiFont', defUi, { silent: true });
    await saveSetting('theme', 'numFont', defNum, { silent: true });
    await saveSetting('theme', 'fontScale', defScale, { silent: true });
    await saveSetting('theme', 'highContrastText', defContrast, { silent: true });
    toast(L('تمت استعادة إعدادات الخط والوضوح الافتراضية', 'Typography defaults restored'), 'info');
  };

  const applyMotionPreset = (mode: 'calm' | 'full') => {
    const enabled = mode === 'full';
    const ms = enabled ? 220 : 0;
    updateVisualPolicy(
      {
        pageTransitions: enabled,
        hoverEffects: enabled,
        glowEffects: enabled,
        pressRipple: enabled,
        zoomPreview: enabled,
        skeletonShimmer: enabled,
        durationMs: ms,
      },
      enabled ? 'تفعيل جميع الحركات الفاخرة' : 'تفعيل الوضع الهادئ (تقليل الحركة)'
    );
    MOTION_TOGGLE_ITEMS.forEach((m) => void saveSetting('animation', m.key, enabled, { silent: true }));
    void saveSetting('animation', 'durationMs', ms, { silent: true });
    toast(
      enabled
        ? L('تم تفعيل جميع الحركات والتأثيرات الفاخرة', 'All motion effects enabled')
        : L('تم تفعيل الوضع الهادئ وتقليل الحركة', 'Reduced motion enabled'),
      'info'
    );
  };

  const createUser = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/v1/users', { method: 'POST', body: JSON.stringify(uForm) });
      toast(L('تم إنشاء المستخدم وتخصيص مقعد مرخّص له!', 'User created and seat assigned!'), 'success');
      setUserOpen(false);
      setUForm({ fullName: '', email: '', password: '', roleCode: 'accountant' });
      void loadOthers();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Seat limit reached or invalid input', 'error');
    }
  };

  const toggleUser = async (userId: string, activate: boolean) => {
    try {
      await apiFetch('/api/v1/users', { method: 'POST', body: JSON.stringify({ action: 'toggle_seat', userId, activate }) });
      toast(
        activate
          ? L('تم تفعيل الحساب واستهلاك مقعد', 'Account activated')
          : L('تم تعطيل الحساب وتحرير المقعد', 'Account deactivated & seat released'),
        'info'
      );
      void loadOthers();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Error', 'error');
    }
  };

  const createBackup = async () => {
    try {
      const res = await apiFetch<{ filePath: string }>('/api/v1/backups', {
        method: 'POST',
        body: JSON.stringify({ label: 'manual_admin_backup', triggerType: 'manual' }),
      });
      const fileName = res.filePath ? res.filePath.split(/[\\/]/).pop() : 'backup.bravo.enc';
      toast(L(`تم إنشاء نسخة مشفّرة AES-256-GCM: ${fileName}`, `Encrypted backup created: ${fileName}`), 'success');
      void loadOthers();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Error', 'error');
    }
  };

  const verifyBackup = async (backupId: string) => {
    try {
      const res = await apiFetch<{ verified: boolean; tableCount: number }>('/api/v1/backups', {
        method: 'POST',
        body: JSON.stringify({ action: 'verify', backupId }),
      });
      toast(
        res.verified
          ? L(
              `النسخة سليمة 100%! فك التشفير AES-GCM + SHA-256 مطابق (${res.tableCount} جدول)`,
              `Backup verified 100% (${res.tableCount} tables)`
            )
          : L('تحذير: فشل التحقق من سلامة النسخة الاحتياطية!', 'Backup verification failed!'),
        res.verified ? 'success' : 'error'
      );
      void loadOthers();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Verify failed', 'error');
    }
  };

  const activeMeta = SECTION_MAP[section];
  const activeGroup = SETTINGS_GROUPS.find((g) => g.id === activeMeta.group);

  const activeMotionCount = useMemo(
    () => MOTION_TOGGLE_ITEMS.filter((m) => visual[m.key]).length,
    [visual]
  );

  const sectionStatusBadge = (id: CanonicalSettingsSection): string => {
    switch (id) {
      case 'appearance':
        return visual.theme === 'light_professional' ? L('نهاري', 'Light') : L('ليلي', 'Dark');
      case 'layout':
        return `${visual.borderRadiusPx}px`;
      case 'motion':
        return `${activeMotionCount}/6`;
      case 'language':
        return locale.toUpperCase();
      case 'typography':
        return `${fontScale}%`;
      case 'numerals':
        return effectiveNumeralStyle === 'arabic_indic' ? '١٢٣' : '123';
      case 'fx':
        return activeCurrency;
      case 'units':
        return String(globalUnits.length);
      case 'users':
        return usersData ? `${usersData.usedSeats}/${usersData.seatLimit}` : 'RBAC';
      case 'backups':
        return backups.length > 0 ? String(backups.length) : 'AES';
      case 'audit':
        return changelog.length > 0 ? String(changelog.length) : '';
      default:
        return '';
    }
  };

  // Global search across all 13 sections AND all 64 specs — zero duplication (jumps straight to the single home section)
  const searchHits = useMemo(() => {
    const q = globalQuery.trim();
    if (!q) return { sections: [] as SettingsSectionMeta[], specs: [] as { spec: SettingItemSpec; home: CanonicalSettingsSection }[] };
    const matchedSections = SETTINGS_SECTIONS.filter((s) =>
      matchesAnyField([s.titleAr, s.titleEn, s.titleFr, s.descAr, s.descEn, ...s.keywords], q)
    );
    const matchedSpecs = specs
      .filter((sp) => matchesAnyField([sp.labelAr, sp.labelEn, sp.key, sp.engine, `${sp.engine}.${sp.key}`], q))
      .map((spec) => ({
        spec,
        home: SPEC_HOME_SECTION[`${spec.engine}.${spec.key}`] || 'workflow',
      }));
    return { sections: matchedSections, specs: matchedSpecs.slice(0, 12) };
  }, [globalQuery, specs]);

  const fxRegions = useMemo(() => {
    const set = new Set<string>();
    for (const c of WORLD_CURRENCIES) set.add(getCurrencyRegion(c.code, 'ar'));
    return Array.from(set);
  }, []);

  const filteredCountries = useMemo(
    () =>
      WORLD_COUNTRIES.filter((c) =>
        matchesAnyField([c.nameAr, c.nameEn, c.nameFr, c.code, c.defaultCurrency, c.dialCode], countryQuery)
      ),
    [countryQuery]
  );

  const selectedCountryCode = String(getSpecValue('localization', 'countryCode', 'EG'));
  const fxRefreshHours = Number(getSpecValue('currency_units', 'fxRefreshHours', fxMeta.refreshHours || 1));
  const requireDensity = Boolean(getSpecValue('currency_units', 'requireDensityForConversion', true));

  const seatStats = usersData
    ? {
        seatLimit: usersData.seatLimit,
        usedSeats: usersData.usedSeats,
        remaining: Math.max(0, usersData.seatLimit - usersData.usedSeats),
        pct: usersData.seatLimit > 0 ? Math.min(100, Math.round((usersData.usedSeats / usersData.seatLimit) * 100)) : 0,
      }
    : null;

  /** Renders a single non-duplicated SettingItemSpec row with rich, theme-safe controls. */
  const renderSpecRow = (engine: SettingsEngineId, key: string, opts?: { subtitle?: string; isLast?: boolean }) => {
    const fullKey = `${engine}.${key}`;
    const sp = specByKey.get(fullKey);
    if (!sp) return null;
    const val = getSpecValue(engine, key, sp.defaultValue);
    const isHit = highlightedKey === fullKey;

    return (
      <div
        key={fullKey}
        className={`flex flex-wrap items-center justify-between gap-3 py-3 px-2 rounded-xl transition-all ${
          opts?.isLast ? '' : 'border-b'
        }`}
        style={{
          borderColor: 'var(--border-subtle)',
          background: isHit ? 'color-mix(in srgb, var(--accent) 14%, transparent)' : undefined,
          boxShadow: isHit ? '0 0 0 1.5px var(--accent)' : undefined,
        }}
      >
        <div className="min-w-0 flex-1 space-y-0.5">
          <div className="text-xs font-extrabold">{locale === 'ar' ? sp.labelAr : sp.labelEn}</div>
          {opts?.subtitle && (
            <div className="text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
              {opts.subtitle}
            </div>
          )}
        </div>

        <div className="shrink-0 flex items-center gap-2">
          {sp.type === 'boolean' ? (
            <button
              type="button"
              role="switch"
              aria-checked={Boolean(val)}
              onClick={() => void saveSetting(engine, key, !val)}
              className={`inline-flex h-6 w-11 items-center rounded-full p-0.5 transition-colors cursor-pointer ${
                val ? 'bg-emerald-600 justify-end' : 'bg-slate-500/80 justify-start'
              }`}
            >
              <span className="h-5 w-5 rounded-full bg-white shadow-sm" />
            </button>
          ) : sp.type === 'select' && sp.options && sp.options.length <= 3 ? (
            <div
              className="inline-flex flex-wrap items-center gap-1 rounded-xl border p-1"
              style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
            >
              {sp.options.map((o) => {
                const active = String(val) === o.value;
                return (
                  <button
                    key={o.value}
                    type="button"
                    onClick={() => void saveSetting(engine, key, o.value)}
                    className={`rounded-lg px-2.5 py-1 text-[10.5px] font-extrabold transition-all cursor-pointer ${
                      active ? 'bravo-btn-primary shadow-xs' : ''
                    }`}
                    style={active ? undefined : { color: 'var(--text-secondary)' }}
                  >
                    {locale === 'ar' ? o.labelAr : locale === 'fr' ? (o.labelFr ?? o.labelEn) : o.labelEn}
                  </button>
                );
              })}
            </div>
          ) : sp.type === 'select' && sp.options ? (
            <BravoSelect
              value={String(val)}
              onChange={(e) => void saveSetting(engine, key, e.target.value)}
              className="bravo-input px-3 py-1.5 text-xs font-bold min-w-[160px]"
            >
              {sp.options.map((o) => (
                <option key={o.value} value={o.value}>
                  {locale === 'ar' ? o.labelAr : locale === 'fr' ? (o.labelFr ?? o.labelEn) : o.labelEn}
                </option>
              ))}
            </BravoSelect>
          ) : sp.type === 'color' ? (
            <label className="inline-flex items-center gap-2 rounded-xl border px-2.5 py-1 cursor-pointer" style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-medium)' }}>
              <input
                type="color"
                value={String(val)}
                onChange={(e) => void saveSetting(engine, key, e.target.value)}
                className="h-6 w-8 rounded cursor-pointer bg-transparent border-0 p-0"
              />
              <span className="font-num text-[11px] font-bold uppercase" dir="ltr" style={{ color: 'var(--text-secondary)' }}>
                {String(val)}
              </span>
            </label>
          ) : (
            <input
              key={`${fullKey}-${String(val)}`}
              type={sp.type === 'number' ? 'number' : 'text'}
              min={sp.min}
              max={sp.max}
              dir="ltr"
              defaultValue={String(val)}
              onBlur={(e) => {
                const raw = sp.type === 'number' ? Number(e.target.value) : e.target.value;
                if (sp.type === 'number' && !Number.isFinite(raw)) return;
                const clamped =
                  sp.type === 'number'
                    ? Math.max(sp.min ?? -Infinity, Math.min(sp.max ?? Infinity, Number(raw)))
                    : raw;
                if (clamped !== val) void saveSetting(engine, key, clamped);
              }}
              className="bravo-input font-num w-28 px-2.5 py-1.5 text-xs font-extrabold text-center"
            />
          )}
        </div>
      </div>
    );
  };

  const jumpToSearchResult = (targetSection: CanonicalSettingsSection, specKey?: string) => {
    setSection(targetSection);
    setGlobalQuery('');
    if (specKey) setHighlightedKey(specKey);
  };

  return (
    <div className="space-y-5">
      <SectionHeader
        title={L('الإعدادات', 'Settings', 'Paramètres')}
        subtitle={L(
          'مركز تحكم منظم — كل قسم مستقل بذاته بدون أي إعداد مكرر',
          'Organized control hub — every domain in its own standalone section with zero duplication',
          'Centre de contrôle organisé — chaque domaine dans sa section dédiée sans doublon'
        )}
        icon={<Icon3D name="settings" className="h-7 w-7" />}
        actions={
          <div className="flex items-center gap-2 text-[11px] font-extrabold">
            <span className="bravo-code-chip font-num">
              {L(`${SETTINGS_SECTIONS.length} أقسام منظمة`, `${SETTINGS_SECTIONS.length} sections`)}
            </span>
          </div>
        }
      />

      {/* Mobile & Tablet Compact Section Picker + Quick Search (< lg) */}
      <div className="lg:hidden space-y-2.5">
        <div className="bravo-card p-3 space-y-2.5">
          <div className="relative">
            <input
              type="search"
              value={globalQuery}
              onChange={(e) => setGlobalQuery(e.target.value)}
              placeholder={L('ابحث عن أي إعداد (ثيم، حركة، خط، رقم، عملة، وحدة)...', 'Search any setting...')}
              className="bravo-input w-full ps-9 pe-3 py-2 text-xs font-semibold"
            />
            <span className="pointer-events-none absolute inset-y-0 start-2.5 flex items-center opacity-70">
              <Icon3D name="search" size="xs" glow={false} />
            </span>
          </div>

          <BravoSelect
            value={section}
            onChange={(e) => setSection(e.target.value as CanonicalSettingsSection)}
            className="bravo-input w-full px-3 py-2 text-xs font-extrabold"
          >
            {SETTINGS_SECTIONS.map((s) => {
              const grp = SETTINGS_GROUPS.find((g) => g.id === s.group);
              return (
                <option key={s.id} value={s.id}>
                  {L(`${grp?.titleAr} — ${s.titleAr}`, `${grp?.titleEn} — ${s.titleEn}`)}
                </option>
              );
            })}
          </BravoSelect>
        </div>

        {/* Fast horizontal thumb pills */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 -mx-1 px-1">
          {SETTINGS_SECTIONS.map((s) => {
            const active = section === s.id;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => setSection(s.id)}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-[11px] font-extrabold whitespace-nowrap shrink-0 cursor-pointer transition-all ${
                  active ? 'bravo-btn-primary border-transparent' : ''
                }`}
                style={
                  active
                    ? undefined
                    : { background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }
                }
              >
                <Icon3D name={s.icon} size="xs" glow={false} />
                <span>{locale === 'ar' ? s.shortAr : s.titleEn}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Main 2-Column Organized Settings Shell */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Desktop Grouped Sidebar Navigation Rail */}
        <aside className="hidden lg:block lg:col-span-3 lg:sticky lg:top-20 space-y-3">
          <div className="bravo-card p-3 space-y-3">
            {/* Instant Global Search */}
            <div className="relative">
              <input
                type="search"
                value={globalQuery}
                onChange={(e) => setGlobalQuery(e.target.value)}
                placeholder={L('ابحث في كل الإعدادات...', 'Search all settings...')}
                className="bravo-input w-full ps-9 pe-3 py-2 text-xs font-semibold"
              />
              <span className="pointer-events-none absolute inset-y-0 start-2.5 flex items-center opacity-70">
                <Icon3D name="search" size="xs" glow={false} />
              </span>
            </div>

            {/* Grouped Standalone Sections */}
            <nav className="space-y-3.5" aria-label={L('أقسام الإعدادات', 'Settings sections')}>
              {SETTINGS_GROUPS.map((grp) => {
                const items = SETTINGS_SECTIONS.filter((s) => s.group === grp.id);
                return (
                  <div key={grp.id} className="space-y-1">
                    <div
                      className="px-2.5 text-[10px] font-black tracking-wide"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      {L(grp.titleAr, grp.titleEn, grp.titleFr)}
                    </div>
                    <div className="space-y-0.5">
                      {items.map((item) => {
                        const active = section === item.id;
                        const badge = sectionStatusBadge(item.id);
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => {
                              setSection(item.id);
                              setGlobalQuery('');
                            }}
                            className={`w-full flex items-center justify-between gap-2 rounded-xl border px-2.5 py-2 text-start text-[11.5px] font-extrabold transition-all cursor-pointer ${
                              active ? 'bravo-btn-primary border-transparent shadow-sm' : 'border-transparent hover:border-[var(--border-subtle)]'
                            }`}
                            style={
                              active
                                ? undefined
                                : { background: 'transparent', color: 'var(--text-primary)' }
                            }
                          >
                            <span className="flex items-center gap-2 min-w-0">
                              <span
                                className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg"
                                style={{
                                  background: active ? 'rgba(255,255,255,0.18)' : 'var(--bg-elevated)',
                                }}
                              >
                                <Icon3D name={item.icon} size="xs" glow={false} />
                              </span>
                              <span className="truncate">{L(item.titleAr, item.titleEn, item.titleFr)}</span>
                            </span>
                            {badge && (
                              <span
                                className="font-num text-[9.5px] font-extrabold rounded-md px-1.5 py-0.5 shrink-0"
                                style={
                                  active
                                    ? { background: 'rgba(255,255,255,0.2)', color: '#ffffff' }
                                    : { background: 'var(--surface-pill)', color: 'var(--text-muted)' }
                                }
                              >
                                {badge}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </nav>
          </div>
        </aside>

        {/* Active Standalone Section Canvas */}
        <div className="lg:col-span-9 min-w-0 space-y-4">
          {/* Global Search Results Overlay Card (when typing in search box) */}
          {globalQuery.trim() && (
            <div
              className="bravo-card p-4 space-y-3 border"
              style={{ borderColor: 'color-mix(in srgb, var(--accent) 45%, var(--border-subtle))' }}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="text-xs font-black">
                  {L(
                    `نتائج البحث عن «${globalQuery.trim()}» (${searchHits.sections.length + searchHits.specs.length})`,
                    `Search results for "${globalQuery.trim()}" (${searchHits.sections.length + searchHits.specs.length})`
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setGlobalQuery('')}
                  className="bravo-btn bravo-btn-ghost rounded-lg px-2 py-1 text-[10.5px] font-bold"
                >
                  {L('مسح البحث', 'Clear')}
                </button>
              </div>

              {searchHits.sections.length === 0 && searchHits.specs.length === 0 ? (
                <div className="text-xs py-3 text-center" style={{ color: 'var(--text-muted)' }}>
                  {L('لا توجد إعدادات مطابقة — جرّب كلمة أخرى مثل: ثيم، حركة، خط، رقم، عملة، وحدة، نسخة.', 'No matching settings found.')}
                </div>
              ) : (
                <div className="space-y-2.5">
                  {searchHits.sections.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {searchHits.sections.map((s) => (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => jumpToSearchResult(s.id)}
                          className="bravo-btn bravo-btn-primary rounded-xl px-3 py-1.5 text-[11px] font-extrabold inline-flex items-center gap-1.5"
                        >
                          <Icon3D name={s.icon} size="xs" glow={false} />
                          <span>{L(s.titleAr, s.titleEn, s.titleFr)} ←</span>
                        </button>
                      ))}
                    </div>
                  )}
                  {searchHits.specs.length > 0 && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                      {searchHits.specs.map(({ spec, home }) => {
                        const target = SECTION_MAP[home];
                        return (
                          <button
                            key={`${spec.engine}.${spec.key}`}
                            type="button"
                            onClick={() => jumpToSearchResult(home, `${spec.engine}.${spec.key}`)}
                            className="flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-start text-[11px] cursor-pointer transition-colors hover:border-[var(--accent)]"
                            style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
                          >
                            <span className="font-bold truncate">{locale === 'ar' ? spec.labelAr : spec.labelEn}</span>
                            <span className="bravo-code-chip shrink-0 text-[9.5px]">
                              {L(target.shortAr, target.titleEn)} ←
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Dedicated Section Header Card */}
          <div
            className="bravo-card p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3 border"
            style={{
              background:
                'linear-gradient(135deg, color-mix(in srgb, var(--accent) 12%, var(--bg-surface)) 0%, var(--bg-surface) 65%)',
              borderColor: 'color-mix(in srgb, var(--accent) 30%, var(--border-subtle))',
            }}
          >
            <div className="flex items-start gap-3 min-w-0">
              <span
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-white border border-white/20 shadow-sm"
                style={{ background: 'linear-gradient(135deg, var(--accent) 0%, var(--accent-deep) 100%)' }}
              >
                <Icon3D name={activeMeta.icon} size="md" glow={false} />
              </span>
              <div className="min-w-0 space-y-0.5">
                {activeGroup && (
                  <div className="text-[10.5px] font-bold" style={{ color: 'var(--text-muted)' }}>
                    {L(activeGroup.titleAr, activeGroup.titleEn, activeGroup.titleFr)} › {L(activeMeta.titleAr, activeMeta.titleEn, activeMeta.titleFr)}
                  </div>
                )}
                <h2 className="text-base font-black leading-tight">
                  {L(activeMeta.titleAr, activeMeta.titleEn, activeMeta.titleFr)}
                </h2>
                <p className="text-[11.5px]" style={{ color: 'var(--text-secondary)' }}>
                  {L(activeMeta.descAr, activeMeta.descEn, activeMeta.descFr)}
                </p>
              </div>
            </div>

            {/* Section-scoped reset shortcut (strictly scoped to the active section!) */}
            {section === 'appearance' && (
              <button
                type="button"
                onClick={() => void resetAppearanceOnly()}
                className="bravo-btn bravo-btn-ghost rounded-xl px-3 py-1.5 text-[11px] font-extrabold inline-flex items-center gap-1.5 shrink-0"
              >
                <Icon3D name="reset" size="xs" glow={false} />
                <span>{L('افتراضي الألوان', 'Reset')}</span>
              </button>
            )}
            {section === 'layout' && (
              <button
                type="button"
                onClick={() =>
                  void resetEngines(
                    ['layout', 'visual_effects', 'table_grid'],
                    L('تمت استعادة إعدادات التخطيط والسطوح والجداول', 'Layout & table defaults restored')
                  )
                }
                className="bravo-btn bravo-btn-ghost rounded-xl px-3 py-1.5 text-[11px] font-extrabold inline-flex items-center gap-1.5 shrink-0"
              >
                <Icon3D name="reset" size="xs" glow={false} />
                <span>{L('افتراضي القسم', 'Reset')}</span>
              </button>
            )}
            {section === 'motion' && (
              <button
                type="button"
                onClick={() => applyMotionPreset('full')}
                className="bravo-btn bravo-btn-ghost rounded-xl px-3 py-1.5 text-[11px] font-extrabold inline-flex items-center gap-1.5 shrink-0"
              >
                <Icon3D name="reset" size="xs" glow={false} />
                <span>{L('استعادة الافتراضي', 'Reset')}</span>
              </button>
            )}
            {section === 'typography' && (
              <button
                type="button"
                onClick={() => void resetTypographyOnly()}
                className="bravo-btn bravo-btn-ghost rounded-xl px-3 py-1.5 text-[11px] font-extrabold inline-flex items-center gap-1.5 shrink-0"
              >
                <Icon3D name="reset" size="xs" glow={false} />
                <span>{L('افتراضي الخط', 'Reset')}</span>
              </button>
            )}
            {section === 'numerals' && (
              <button
                type="button"
                onClick={() => {
                  resetNumeralPolicy();
                  toast(L('تمت استعادة إعدادات الأرقام الافتراضية', 'Numeral defaults restored'), 'info');
                }}
                className="bravo-btn bravo-btn-ghost rounded-xl px-3 py-1.5 text-[11px] font-extrabold inline-flex items-center gap-1.5 shrink-0"
              >
                <Icon3D name="reset" size="xs" glow={false} />
                <span>{L('استعادة الافتراضي', 'Reset')}</span>
              </button>
            )}
            {section === 'workflow' && (
              <button
                type="button"
                onClick={() =>
                  void resetEngines(
                    ['permissions_workflow', 'media'],
                    L('تمت استعادة إعدادات التشغيل والوسائط', 'Workflow & media defaults restored')
                  )
                }
                className="bravo-btn bravo-btn-ghost rounded-xl px-3 py-1.5 text-[11px] font-extrabold inline-flex items-center gap-1.5 shrink-0"
              >
                <Icon3D name="reset" size="xs" glow={false} />
                <span>{L('افتراضي القسم', 'Reset')}</span>
              </button>
            )}
            {section === 'backups' && (
              <button
                type="button"
                onClick={() =>
                  void resetEngines(
                    ['security_backup'],
                    L('تمت استعادة سياسات الأمان والنسخ التلقائي الافتراضية', 'Security policies restored')
                  )
                }
                className="bravo-btn bravo-btn-ghost rounded-xl px-3 py-1.5 text-[11px] font-extrabold inline-flex items-center gap-1.5 shrink-0"
              >
                <Icon3D name="reset" size="xs" glow={false} />
                <span>{L('افتراضي الأمان', 'Reset')}</span>
              </button>
            )}
          </div>

          {/* ================================================================
              1. APPEARANCE — الثيمات والألوان (Single Source of Truth)
             ================================================================ */}
          {section === 'appearance' && (
            <div className="space-y-4">
              {/* Day / Night Quick Switch */}
              <div className="bravo-card p-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-extrabold">{L('وضع الإضاءة السريع', 'Display Mode')}</h3>
                  <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                    {L('التبديل الفوري بين الوضع النهاري المضيء والوضع الليلي الفاخر.', 'Switch instantly between light day mode and dark luxury mode.')}
                  </p>
                </div>
                <div
                  className="grid grid-cols-2 gap-1.5 rounded-xl border p-1 w-full sm:w-auto sm:min-w-[260px]"
                  style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-medium)' }}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setTheme('light_professional');
                      void saveSetting('theme', 'preset', 'light_professional', { silent: true });
                      toast(L('تم تفعيل الوضع النهاري', 'Day Mode activated'), 'success');
                    }}
                    className={`rounded-lg py-2 px-3 text-xs font-extrabold cursor-pointer transition-all ${
                      visual.theme === 'light_professional' ? 'bravo-btn-primary shadow-sm' : ''
                    }`}
                    style={visual.theme === 'light_professional' ? undefined : { color: 'var(--text-primary)' }}
                  >
                    {L('☀️ الوضع النهاري', '☀️ Day Mode')}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const next = visual.theme === 'light_professional' ? 'dark_luxury' : visual.theme;
                      setTheme(next);
                      void saveSetting('theme', 'preset', next, { silent: true });
                      toast(L('تم تفعيل الوضع الليلي', 'Night Mode activated'), 'success');
                    }}
                    className={`rounded-lg py-2 px-3 text-xs font-extrabold cursor-pointer transition-all ${
                      visual.theme !== 'light_professional' ? 'bravo-btn-primary shadow-sm' : ''
                    }`}
                    style={visual.theme !== 'light_professional' ? undefined : { color: 'var(--text-primary)' }}
                  >
                    {L('🌙 الوضع الليلي', '🌙 Night Mode')}
                  </button>
                </div>
              </div>

              {/* 6 Luxury Themes Wireframe Cards (covers theme.preset — NOT repeated below) */}
              <div className="bravo-card p-4 sm:p-5 space-y-3.5">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-extrabold">
                      {L(`الثيمات الفاخرة (${LUXURY_THEMES.length} تصميمات)`, `Luxury Themes (${LUXURY_THEMES.length})`)}
                    </h3>
                    <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                      {L('اختر السمة الرئيسية للنظام مع معاينة مصغّرة فورية.', 'Pick your base workspace theme with instant preview.')}
                    </p>
                  </div>
                </div>
                <div className="grid grid-cols-2 xl:grid-cols-3 gap-2.5 sm:gap-3.5">
                  {LUXURY_THEMES.map((th) => {
                    const active = visual.theme === th.id;
                    const [bgHex, accentHex, secHex] = th.previewSwatches;
                    const isLight = th.id === 'light_professional';
                    return (
                      <button
                        key={th.id}
                        type="button"
                        onClick={() => {
                          setTheme(th.id);
                          void saveSetting('theme', 'preset', th.id, { labelAr: th.nameAr });
                        }}
                        className="bravo-card bravo-card-interactive p-3.5 text-start space-y-2.5 cursor-pointer transition-all"
                        style={{
                          borderColor: active ? 'var(--accent)' : undefined,
                          boxShadow: active
                            ? '0 0 0 1.5px var(--accent), 0 16px 36px -18px color-mix(in srgb, var(--accent) 60%, transparent)'
                            : undefined,
                        }}
                      >
                        <div
                          className="h-20 rounded-xl overflow-hidden border flex p-1.5 gap-1.5"
                          style={{
                            background: bgHex,
                            borderColor: isLight ? 'rgba(15,23,42,0.12)' : 'rgba(255,255,255,0.12)',
                          }}
                        >
                          <div
                            className="w-6 rounded-lg p-1 flex flex-col gap-1"
                            style={{ background: isLight ? 'rgba(15,23,42,0.06)' : 'rgba(255,255,255,0.06)' }}
                          >
                            <span className="h-2 w-full rounded-sm" style={{ background: accentHex }} />
                            <span className="h-1 w-full rounded-full opacity-35" style={{ background: isLight ? '#0f172a' : '#fff' }} />
                            <span className="h-1 w-3/4 rounded-full opacity-25" style={{ background: isLight ? '#0f172a' : '#fff' }} />
                          </div>
                          <div className="flex-1 flex flex-col gap-1.5">
                            <div className="flex gap-1">
                              <span className="h-5 flex-1 rounded-md" style={{ background: isLight ? '#fff' : 'rgba(255,255,255,0.07)' }} />
                              <span className="h-5 flex-1 rounded-md" style={{ background: isLight ? '#fff' : 'rgba(255,255,255,0.07)' }} />
                            </div>
                            <div
                              className="flex-1 rounded-md p-1.5 flex items-end gap-1"
                              style={{ background: isLight ? '#fff' : 'rgba(255,255,255,0.05)' }}
                            >
                              <span className="h-2/5 flex-1 rounded-sm" style={{ background: accentHex, opacity: 0.45 }} />
                              <span className="h-3/4 flex-1 rounded-sm" style={{ background: accentHex }} />
                              <span className="h-3/5 flex-1 rounded-sm" style={{ background: secHex || accentHex, opacity: 0.7 }} />
                              <span className="h-full flex-1 rounded-sm" style={{ background: accentHex }} />
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <div className="text-xs font-extrabold truncate">
                            {L(th.nameAr, th.nameEn, th.nameFr)}
                          </div>
                          {active && <Icon3D name="toast_success" className="h-4 w-4 shrink-0" glow={false} />}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 17-Section Per-Section Color Engine */}
              <div className="bravo-card p-4 sm:p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="text-sm font-extrabold">
                      {L('نظام الهوية اللونية المخصصة لكل قسم (17 قسمًا)', 'Per-Section Color Engine (17 Modules)')}
                    </h3>
                    <p className="text-[11px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                      {L(
                        'يمنح كل قسم لون أزرار وجداول ونوافذ وخلفية متناسقة — اضغط على أي لون لمعاينة القسم فورًا.',
                        'Gives every module its own matching accent, tables, modals, and ambient glow — tap any swatch to preview.'
                      )}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const next = !sectionTheming;
                      setSectionTheming(next);
                      toast(
                        next
                          ? L('تم تفعيل ألوان الـ 17 قسمًا', 'Per-section colors enabled')
                          : L('تم التحويل للون الموحد لكل الأقسام', 'Switched to unified color'),
                        'success'
                      );
                    }}
                    className={`bravo-btn rounded-xl px-4 py-2 text-xs font-extrabold border shrink-0 ${
                      sectionTheming ? 'bravo-btn-primary border-transparent' : 'bravo-btn-ghost'
                    }`}
                  >
                    {sectionTheming ? L('مُفعّل (17 لونًا) ✓', 'Enabled (17) ✓') : L('مُعطّل (لون موحد)', 'Disabled (Unified)')}
                  </button>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 gap-2">
                  {NAV_THEME_SWATCHES.map(([sid, labelKey]) => {
                    const st = getSectionTheme(sid, activeWorld);
                    const isCur = sid === activeSection;
                    return (
                      <button
                        key={sid}
                        type="button"
                        onClick={() => {
                          if (!sectionTheming) setSectionTheming(true);
                          setActiveSection(sid);
                        }}
                        className="rounded-xl border border-white/25 p-2.5 text-start text-white transition-transform hover:scale-[1.02] cursor-pointer"
                        style={{
                          background: st.gradient,
                          boxShadow: isCur
                            ? `0 0 0 2px #ffffff, 0 10px 24px -10px ${st.glow}`
                            : `0 6px 14px -10px ${st.glow}`,
                          opacity: sectionTheming ? 1 : 0.52,
                        }}
                      >
                        <div className="text-[11px] font-extrabold truncate leading-tight">{tr(labelKey)}</div>
                        <div className="text-[9.5px] font-semibold text-white/85 truncate mt-0.5">
                          {locale === 'ar' ? st.toneNameAr : st.toneNameEn}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 6 Core Department Accent Colors (theme.deptColor*) */}
              <div className="bravo-card p-4 sm:p-5 space-y-3">
                <div>
                  <h3 className="text-sm font-extrabold">{L('ألوان الأقسام والعوالم الأساسية', 'Core Department Accent Colors')}</h3>
                  <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                    {L('تخصيص اللون المميز لشارات ومؤشرات كل عالم وإدارة رئيسية.', 'Customize accent colors for core worlds and departments.')}
                  </p>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {DEPT_COLOR_KEYS.map((k) => {
                    const sp = specByKey.get(`theme.${k}`);
                    if (!sp) return null;
                    const val = String(getSpecValue('theme', k, sp.defaultValue));
                    const isHit = highlightedKey === `theme.${k}`;
                    return (
                      <div
                        key={k}
                        className="flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5"
                        style={{
                          background: 'var(--bg-elevated)',
                          borderColor: isHit ? 'var(--accent)' : 'var(--border-subtle)',
                        }}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="h-6 w-6 rounded-lg border border-white/20 shrink-0 shadow-xs" style={{ background: val }} />
                          <span className="text-xs font-extrabold truncate">{locale === 'ar' ? sp.labelAr : sp.labelEn}</span>
                        </div>
                        <label className="inline-flex items-center gap-1.5 rounded-lg border px-2 py-1 cursor-pointer shrink-0" style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-medium)' }}>
                          <input
                            type="color"
                            value={val}
                            onChange={(e) => void saveSetting('theme', k, e.target.value)}
                            className="h-5 w-6 bg-transparent border-0 p-0 cursor-pointer"
                          />
                          <span className="font-num text-[10px] font-bold uppercase" dir="ltr" style={{ color: 'var(--text-secondary)' }}>
                            {val}
                          </span>
                        </label>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* ================================================================
              2. LAYOUT & TABLES — التخطيط والسطوح والجداول
             ================================================================ */}
          {section === 'layout' && (
            <div className="space-y-4">
              {/* Layout Card (4 specs) */}
              <div className="bravo-card p-4 sm:p-5 space-y-1">
                <div className="pb-2.5 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
                  <h3 className="text-sm font-extrabold">{L('تخطيط الواجهة والمساحات', 'Workspace Layout')}</h3>
                  <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                    {L('أبعاد الصفحة وكثافة العناصر والقائمة الجانبية وشريط الموبايل.', 'Page container width, spacing density, sidebar, and mobile bar.')}
                  </p>
                </div>
                {renderSpecRow('layout', 'density', { subtitle: L('يتحكم في المسافات الداخلية داخل البطاقات والجداول.', 'Controls padding across cards and rows.') })}
                {renderSpecRow('layout', 'maxWidth', { subtitle: L('أقصى عرض لمحتوى الشاشة على الشاشات العريضة.', 'Maximum content width on large displays.') })}
                {renderSpecRow('layout', 'sidebarCollapsed', { subtitle: L('بدء القائمة الجانبية مطوية لتوسيع مساحة الجداول.', 'Start with the sidebar collapsed for extra workspace.') })}
                {renderSpecRow('layout', 'showMobileBottomBar', { subtitle: L('إظهار شريط الوصول السريع أسفل الشاشة على الهواتف.', 'Show quick bottom navigation bar on phones.'), isLast: true })}
              </div>

              {/* Visual Surfaces Card (4 specs) */}
              <div className="bravo-card p-4 sm:p-5 space-y-2">
                <div className="pb-2.5 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
                  <h3 className="text-sm font-extrabold">{L('السطوح والزوايا والتأثيرات البصرية', 'Surfaces, Glass & Corners')}</h3>
                  <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                    {L('المظهر الزجاجي للبطاقات، الظلال، الإضاءة الخلفية، واستدارة الحواف.', 'Glass blur, elevation shadows, ambient gradients, and corner radius.')}
                  </p>
                </div>
                {renderSpecRow('visual_effects', 'glassmorphism', { subtitle: L('ضبابية خلفية مصقولة للحاويات والقوائم المنبثقة.', 'Frosted backdrop blur on panels and popovers.') })}
                {renderSpecRow('visual_effects', 'elevationShadows', { subtitle: L('ظلال عمق متعددة الطبقات لإبراز البطاقات والنوافذ.', 'Layered depth shadows for cards and modals.') })}
                {renderSpecRow('visual_effects', 'ambientGradients', { subtitle: L('تدرجات إضاءة خفيفة في خلفية كل قسم.', 'Subtle ambient radial glow behind each module.') })}

                {/* Live Border Radius Slider (visual_effects.borderRadiusPx) */}
                <div
                  className="pt-3 px-2 space-y-2.5 rounded-xl"
                  style={
                    highlightedKey === 'visual_effects.borderRadiusPx'
                      ? { background: 'color-mix(in srgb, var(--accent) 14%, transparent)', boxShadow: '0 0 0 1.5px var(--accent)', padding: '12px' }
                      : undefined
                  }
                >
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="text-xs font-extrabold">{L('استدارة الزوايا (Border Radius)', 'Corner Border Radius')}</div>
                      <div className="text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
                        {L('من زوايا هندسية حادة (4px) حتى زوايا ناعمة دائرية (28px).', 'From sharp geometric (4px) to soft rounded corners (28px).')}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <span
                        className="h-7 w-12 border-2 transition-all"
                        style={{
                          borderRadius: `${visual.borderRadiusPx}px`,
                          borderColor: 'var(--accent)',
                          background: 'color-mix(in srgb, var(--accent) 15%, var(--bg-elevated))',
                        }}
                      />
                      <span className="bravo-code-chip font-num">{visual.borderRadiusPx}px</span>
                    </div>
                  </div>
                  <input
                    type="range"
                    min={4}
                    max={28}
                    step={2}
                    value={visual.borderRadiusPx}
                    onChange={(e) => {
                      const px = Number(e.target.value);
                      updateVisualPolicy({ borderRadiusPx: px }, `تغيير استدارة الزوايا إلى ${px}px`);
                    }}
                    onMouseUp={(e) => void saveSetting('visual_effects', 'borderRadiusPx', Number((e.target as HTMLInputElement).value))}
                    onTouchEnd={(e) => void saveSetting('visual_effects', 'borderRadiusPx', Number((e.target as HTMLInputElement).value))}
                    onKeyUp={(e) => void saveSetting('visual_effects', 'borderRadiusPx', Number((e.target as HTMLInputElement).value))}
                    aria-label={L('استدارة الزوايا', 'Border radius')}
                    className="w-full cursor-pointer"
                    style={{ accentColor: 'var(--accent)' }}
                  />
                  <div className="flex flex-wrap gap-1.5">
                    {[
                      { px: 8, ar: 'حاد 8px' },
                      { px: 14, ar: 'قياسي 14px' },
                      { px: 18, ar: 'ناعم 18px' },
                      { px: 24, ar: 'دائري 24px' },
                    ].map((r) => (
                      <button
                        key={r.px}
                        type="button"
                        onClick={() => void saveSetting('visual_effects', 'borderRadiusPx', r.px)}
                        className={`rounded-lg border px-2.5 py-1 text-[10.5px] font-extrabold cursor-pointer ${
                          visual.borderRadiusPx === r.px ? 'bravo-btn-primary border-transparent' : ''
                        }`}
                        style={
                          visual.borderRadiusPx === r.px
                            ? undefined
                            : { background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }
                        }
                      >
                        {r.ar}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Tables & Grids Card (4 specs) */}
              <div className="bravo-card p-4 sm:p-5 space-y-1">
                <div className="pb-2.5 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
                  <h3 className="text-sm font-extrabold">{L('الجداول والشبكات', 'Tables & Data Grids')}</h3>
                  <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                    {L('طريقة العرض الافتراضية، تثبيت الرؤوس، عدد الصفوف، والتحديد المتعدد.', 'Default view mode, sticky headers, rows per page, and multi-select.')}
                  </p>
                </div>
                {renderSpecRow('table_grid', 'defaultViewMode')}
                {renderSpecRow('table_grid', 'stickyHeaders')}
                {renderSpecRow('table_grid', 'pageSize')}
                {renderSpecRow('table_grid', 'enableMultiSelect', { isLast: true })}
              </div>
            </div>
          )}

          {/* ================================================================
              3. MOTION & ANIMATIONS — الحركات والتأثيرات (Single Source of Truth)
             ================================================================ */}
          {section === 'motion' && (
            <div className="space-y-4">
              {/* Quick Mode Bar */}
              <div className="bravo-card p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 text-xs">
                  <span className="bravo-code-chip font-num">{activeMotionCount} / 6</span>
                  <span className="font-bold" style={{ color: 'var(--text-secondary)' }}>
                    {L(
                      activeMotionCount === 0
                        ? 'الوضع الهادئ مفعّل — بدون حركات'
                        : `السرعة الحالية: ${visual.durationMs} مللي ثانية · تُطبّق فورًا على كل الـ 17 قسمًا`,
                      `Speed: ${visual.durationMs}ms · Applies live to all 17 modules`
                    )}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => applyMotionPreset('calm')}
                    className="bravo-btn bravo-btn-ghost rounded-xl px-3 py-1.5 text-[11px] font-extrabold"
                  >
                    {L('تقليل الحركة (هادئ)', 'Reduce Motion')}
                  </button>
                  <button
                    type="button"
                    onClick={() => applyMotionPreset('full')}
                    className="bravo-btn bravo-btn-primary rounded-xl px-3 py-1.5 text-[11px] font-extrabold"
                  >
                    {L('تفعيل كل الحركات', 'Enable All')}
                  </button>
                </div>
              </div>

              {/* 6 Interactive Motion Toggles */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {MOTION_TOGGLE_ITEMS.map((item) => {
                  const on = visual[item.key];
                  const isHit = highlightedKey === `animation.${item.key}`;
                  return (
                    <button
                      key={item.key}
                      type="button"
                      role="switch"
                      aria-checked={on}
                      onClick={() => toggleMotionSetting(item.key, item.titleAr)}
                      className="bravo-tile-interactive rounded-2xl border p-4 text-start cursor-pointer flex items-start justify-between gap-3 transition-all"
                      style={{
                        background: 'var(--bg-surface)',
                        borderColor: isHit
                          ? 'var(--accent)'
                          : on
                            ? 'color-mix(in srgb, var(--accent) 48%, var(--border-subtle))'
                            : 'var(--border-subtle)',
                        boxShadow: isHit ? '0 0 0 1.5px var(--accent)' : undefined,
                      }}
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="text-xs font-extrabold">{locale === 'ar' ? item.titleAr : item.titleEn}</div>
                        <div className="text-[11px] leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                          {locale === 'ar' ? item.descAr : item.descEn}
                        </div>
                      </div>
                      <span
                        className={`inline-flex h-6 w-11 shrink-0 items-center rounded-full p-0.5 transition-colors mt-0.5 ${
                          on ? 'bg-emerald-600 justify-end' : 'bg-slate-500/80 justify-start'
                        }`}
                      >
                        <span className="h-5 w-5 rounded-full bg-white shadow-sm" />
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Speed Presets + Fine Slider (animation.durationMs) */}
              <div className="bravo-card p-4 sm:p-5 space-y-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-extrabold">{L('سرعة الحركة والانتقالات', 'Transition Speed')}</h3>
                    <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                      {L('كلما قل الرقم أصبحت الحركة أسرع وأكثر استجابة (0ms = فوري بدون حركة).', 'Lower values feel snappier (0ms = instant without transition).')}
                    </p>
                  </div>
                  <span className="bravo-code-chip font-num text-xs">{visual.durationMs}ms</span>
                </div>

                <input
                  type="range"
                  min={0}
                  max={600}
                  step={20}
                  value={visual.durationMs}
                  onChange={(e) => setMotionSpeed(Number(e.target.value), { persist: false })}
                  onMouseUp={(e) => setMotionSpeed(Number((e.target as HTMLInputElement).value), { persist: true })}
                  onTouchEnd={(e) => setMotionSpeed(Number((e.target as HTMLInputElement).value), { persist: true })}
                  onKeyUp={(e) => setMotionSpeed(Number((e.target as HTMLInputElement).value), { persist: true })}
                  aria-label={L('سرعة الحركة بالمللي ثانية', 'Motion speed in ms')}
                  className="w-full cursor-pointer"
                  style={{ accentColor: 'var(--accent)' }}
                />

                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                  {[
                    { ms: 0, ar: 'فوري', en: 'Instant' },
                    { ms: 160, ar: 'سريع', en: 'Fast' },
                    { ms: 220, ar: 'قياسي', en: 'Standard' },
                    { ms: 260, ar: 'متوازن', en: 'Balanced' },
                    { ms: 380, ar: 'سينمائي', en: 'Cinematic' },
                  ].map((spd) => {
                    const active = visual.durationMs === spd.ms;
                    return (
                      <button
                        key={spd.ms}
                        type="button"
                        onClick={() => setMotionSpeed(spd.ms, { labelAr: spd.ar, persist: true })}
                        className={`rounded-xl border px-2.5 py-2 text-center cursor-pointer transition-all ${
                          active ? 'bravo-btn-primary border-transparent shadow-xs' : ''
                        }`}
                        style={
                          active
                            ? undefined
                            : { background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }
                        }
                      >
                        <div className="text-[11.5px] font-extrabold">{locale === 'ar' ? spd.ar : spd.en}</div>
                        <div className="font-num text-[10px] opacity-80">{spd.ms}ms</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Interactive Live Motion Preview */}
              <div className="bravo-card p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
                <div className="space-y-0.5">
                  <div className="text-xs font-extrabold">{L('معاينة حية للتأثيرات', 'Live Motion Sandbox')}</div>
                  <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                    {L('مرّر المؤشر أو اضغط على البطاقة والزر لتجربة السرعة والرفع والضغط فورًا.', 'Hover or tap the card and button to test your current settings.')}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <div
                    className="bravo-card bravo-card-interactive px-4 py-2.5 text-xs font-extrabold select-none cursor-pointer"
                    style={{ background: 'var(--bg-elevated)' }}
                  >
                    {L('بطاقة تجريبية (مرّر هنا)', 'Hover this card')}
                  </div>
                  <button
                    type="button"
                    onClick={() => toast(L(`السرعة الحالية ${visual.durationMs}ms · ${activeMotionCount}/6 تأثيرات مفعّلة`, `Current: ${visual.durationMs}ms · ${activeMotionCount}/6 active`), 'info')}
                    className="bravo-btn bravo-btn-primary rounded-xl px-4 py-2.5 text-xs font-extrabold"
                  >
                    {L('جرّب الضغط', 'Test Press')}
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* ================================================================
              4. LANGUAGE & COUNTRY — اللغة والدولة
             ================================================================ */}
          {section === 'language' && (
            <div className="space-y-4">
              {/* 3 Language Cards (covers localization.language) */}
              <div className="bravo-card p-4 sm:p-5 space-y-3">
                <div>
                  <h3 className="text-sm font-extrabold">{L('لغة الواجهة والاتجاه', 'Interface Language & Direction')}</h3>
                  <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                    {L('يغيّر لغة القوائم والعناوين واتجاه الشاشة (RTL / LTR) فورًا ويُحفظ لحسابك.', 'Switches labels and layout direction (RTL / LTR) instantly.')}
                  </p>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 sm:gap-3 [&>*:last-child]:col-span-2 sm:[&>*:last-child]:col-span-1">
                  {(
                    [
                      { id: 'ar', country: 'eg' as Flag3DCountry, native: 'العربية', sub: L('مصر · من اليمين لليسار · RTL', 'Egypt · Right to Left · RTL', 'Égypte · Droite à gauche · RTL'), badge: 'AR' },
                      { id: 'en', country: 'us' as Flag3DCountry, native: 'English', sub: L('أمريكا · من اليسار لليمين · LTR', 'United States · Left to Right · LTR', 'États-Unis · Gauche à droite · LTR'), badge: 'EN' },
                      { id: 'fr', country: 'fr' as Flag3DCountry, native: 'Français', sub: L('فرنسا · من اليسار لليمين · LTR', 'France · Left to Right · LTR', 'France · Gauche à droite · LTR'), badge: 'FR' },
                    ] as const
                  ).map((lang) => {
                    const active = locale === lang.id;
                    return (
                      <button
                        key={lang.id}
                        type="button"
                        onClick={() => {
                          void saveSetting('localization', 'language', lang.id, { silent: true });
                          toast(L(`تم تفعيل اللغة: ${lang.native}`, `Language set to ${lang.native}`, `Langue activée : ${lang.native}`), 'success');
                        }}
                        className="rounded-2xl border-2 p-4 text-start cursor-pointer transition-all space-y-2"
                        style={{
                          background: active
                            ? 'color-mix(in srgb, var(--accent) 14%, var(--bg-surface))'
                            : 'var(--bg-elevated)',
                          borderColor: active ? 'var(--accent)' : 'var(--border-subtle)',
                        }}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <CountryFlag3D country={lang.country} size="lg" />
                          <span className="bravo-code-chip">{lang.badge}</span>
                        </div>
                        <div className="text-sm font-black flex items-center justify-between gap-2">
                          <span>{lang.native}</span>
                          {active && <Icon3D name="toast_success" className="h-4 w-4 shrink-0" glow={false} />}
                        </div>
                        <div className="text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
                          {lang.sub}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Default Country + Searchable Global Countries & VAT Directory (moved cleanly out of FX!) */}
              <div className="bravo-card p-4 sm:p-5 space-y-3.5 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
                  <div>
                    <h3 className="text-sm font-extrabold">
                      {L(`الدولة الافتراضية ودليل الدول (${WORLD_COUNTRIES.length})`, `Default Country & Directory (${WORLD_COUNTRIES.length})`)}
                    </h3>
                    <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                      {L('اختر دولتك الافتراضية لمفتاح الهاتف وضريبة القيمة المضافة الافتراضية.', 'Select your default country for dial code and default VAT rate.')}
                    </p>
                  </div>
                  <BravoSelect
                    value={selectedCountryCode}
                    onChange={(e) => void saveSetting('localization', 'countryCode', e.target.value)}
                    className="bravo-input px-3 py-2 text-xs font-extrabold min-w-[200px]"
                  >
                    {WORLD_COUNTRIES.map((c) => (
                      <option key={c.code} value={c.code}>
                        {L(c.nameAr, c.nameEn, c.nameFr)} ({c.code}) · VAT {c.defaultVatPct}%
                      </option>
                    ))}
                  </BravoSelect>
                </div>

                <SectionFilterBar
                  query={countryQuery}
                  onQueryChange={setCountryQuery}
                  placeholder={L('ابحث بالدولة، الكود، مفتاح الهاتف، أو العملة...', 'Search country, code, dial code, or currency...')}
                  totalCount={WORLD_COUNTRIES.length}
                  filteredCount={filteredCountries.length}
                  countLabel={L('دولة', 'countries')}
                />

                <div className="max-h-80 overflow-y-auto grid grid-cols-1 md:grid-cols-2 gap-2 pe-0.5">
                  {filteredCountries.map((c) => {
                    const isSelected = c.code === selectedCountryCode;
                    return (
                      <div
                        key={c.code}
                        className="flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5"
                        style={{
                          background: isSelected
                            ? 'color-mix(in srgb, var(--accent) 12%, var(--bg-elevated))'
                            : 'var(--bg-elevated)',
                          borderColor: isSelected ? 'var(--accent)' : 'var(--border-subtle)',
                        }}
                      >
                        <div className="min-w-0">
                          <div className="font-extrabold truncate flex items-center gap-1.5">
                            <span>{L(c.nameAr, c.nameEn, c.nameFr)}</span>
                            {isSelected && <Icon3D name="check" size="xs" glow={false} />}
                          </div>
                          <div className="font-num text-[10px]" style={{ color: 'var(--text-muted)' }}>
                            {c.dialCode} · VAT {c.defaultVatPct}% · {c.defaultCurrency}
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {!isSelected && (
                            <button
                              type="button"
                              onClick={() => void saveSetting('localization', 'countryCode', c.code, { labelAr: c.nameAr })}
                              className="bravo-btn bravo-btn-ghost rounded-lg px-2 py-1 text-[10px] font-extrabold"
                            >
                              {L('تعيين', 'Select')}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setActiveCurrency(c.defaultCurrency)}
                            className="bravo-btn bravo-btn-ghost rounded-lg px-2 py-1 text-[10px] font-extrabold"
                            title={L(`تفعيل عملة ${c.defaultCurrency}`, `Use ${c.defaultCurrency}`)}
                          >
                            <CurrencyBadge code={c.defaultCurrency} size="xs" gleam={false} showFlag={false} showCoin={false} locale={currencyDisplayLocale} />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* ================================================================
              5. TYPOGRAPHY — الخط والوضوح (Standalone — ZERO duplicate numerals!)
             ================================================================ */}
          {section === 'typography' && (
            <div className="space-y-4">
              {/* Live Preview Strip */}
              <div
                className="bravo-card p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3 border"
                style={{ borderColor: 'color-mix(in srgb, var(--accent) 32%, var(--border-subtle))' }}
              >
                <div className="space-y-1 min-w-0">
                  <div className="text-[10.5px] font-bold" style={{ color: 'var(--text-muted)' }}>
                    {L(
                      `معاينة مباشرة · الحجم ${fontScale}% · الوضوح ${textClarity === 'high' ? 'عالٍ (WCAG)' : 'قياسي'}`,
                      `Live Preview · Scale ${fontScale}% · Clarity ${textClarity === 'high' ? 'High' : 'Standard'}`
                    )}
                  </div>
                  <div className="text-[15px] font-extrabold">
                    ماء منزوع الأيونات (RO) · <span className="bravo-code-chip" dir="ltr">RM-WTR-01</span>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-4 text-sm font-extrabold">
                  <span className="font-num">{fmtNum(72.5, 2)}%</span>
                  <span>
                    <span className="font-num">{fmtNum(72500, 1)}</span>
                    <span className="bravo-unit-tag ms-1">جم</span>
                  </span>
                  <span style={{ color: 'var(--accent-bright)' }}>{fmtMoney(2534.15)}</span>
                </div>
              </div>

              {/* Text Clarity Toggle (theme.highContrastText) */}
              <div className="bravo-card p-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-extrabold">{L('تباين ووضوح النصوص (WCAG)', 'High-Clarity Text Contrast')}</h3>
                  <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                    {L('يرفع وضوح وحدّة النصوص والجداول والحقول في الوضع الليلي والنهاري معًا.', 'Boosts contrast across labels, tables, and inputs in both dark and light modes.')}
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={textClarity === 'high'}
                  onClick={() => setTextClarity(textClarity === 'high' ? 'standard' : 'high')}
                  className={`bravo-btn rounded-xl px-4 py-2 text-xs font-extrabold border inline-flex items-center gap-2 ${
                    textClarity === 'high' ? 'bravo-btn-primary border-transparent' : 'bravo-btn-ghost'
                  }`}
                >
                  <span className={`h-2 w-2 rounded-full ${textClarity === 'high' ? 'bg-white' : 'bg-slate-400'}`} />
                  <span>{textClarity === 'high' ? L('وضوح عالٍ مُفعّل ✓', 'High Clarity ON ✓') : L('وضوح قياسي', 'Standard')}</span>
                </button>
              </div>

              {/* Global Font Scale (theme.fontScale) */}
              <div className="bravo-card p-4 sm:p-5 space-y-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-extrabold">{L('حجم خط البرنامج بالكامل', 'Global Font Scale')}</h3>
                    <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                      {L('تكبير أو تصغير فوري لكل الجداول والبطاقات والقوائم من 85% حتى 135%.', 'Smoothly scales all headings, tables, inputs, and cards from 85% to 135%.')}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setFontScale(Math.max(MIN_FONT_SCALE, fontScale - 5))}
                      disabled={fontScale <= MIN_FONT_SCALE}
                      className="bravo-btn bravo-btn-ghost rounded-lg px-2.5 py-1 text-xs font-extrabold disabled:opacity-40"
                    >
                      -5%
                    </button>
                    <span className="bravo-code-chip font-num text-xs min-w-[56px] text-center">{fontScale}%</span>
                    <button
                      type="button"
                      onClick={() => setFontScale(Math.min(MAX_FONT_SCALE, fontScale + 5))}
                      disabled={fontScale >= MAX_FONT_SCALE}
                      className="bravo-btn bravo-btn-ghost rounded-lg px-2.5 py-1 text-xs font-extrabold disabled:opacity-40"
                    >
                      +5%
                    </button>
                    {fontScale !== DEFAULT_FONT_SCALE && (
                      <button
                        type="button"
                        onClick={() => setFontScale(DEFAULT_FONT_SCALE)}
                        className="bravo-btn bravo-btn-ghost rounded-lg px-2.5 py-1 text-[10.5px] font-extrabold"
                      >
                        {L('100%', 'Reset')}
                      </button>
                    )}
                  </div>
                </div>

                <input
                  type="range"
                  min={MIN_FONT_SCALE}
                  max={MAX_FONT_SCALE}
                  step={5}
                  value={fontScale}
                  onChange={(e) => setFontScale(Number(e.target.value))}
                  aria-label={L('حجم خط البرنامج', 'Global font scale')}
                  className="w-full cursor-pointer"
                  style={{ accentColor: 'var(--accent)' }}
                />

                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                  {FONT_SCALE_PRESETS.map((p) => {
                    const active = fontScale === p.value;
                    return (
                      <button
                        key={p.value}
                        type="button"
                        onClick={() => setFontScale(p.value)}
                        className={`rounded-xl border px-2 py-2 text-center cursor-pointer transition-all ${
                          active ? 'bravo-btn-primary border-transparent shadow-xs' : ''
                        }`}
                        style={
                          active
                            ? undefined
                            : { background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }
                        }
                      >
                        <div className="font-num text-xs font-black">{p.value}%</div>
                        <div className="text-[10px] font-bold opacity-90 truncate">
                          {locale === 'ar' ? p.labelAr : p.labelEn}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* UI Fonts (theme.uiFont) */}
              <div className="bravo-card p-4 sm:p-5 space-y-3">
                <h3 className="text-sm font-extrabold">
                  {L(`خط الواجهة والنصوص (${UI_FONT_PRESETS.length} خطوط)`, `Interface Fonts (${UI_FONT_PRESETS.length})`)}
                </h3>
                <div className="grid grid-cols-2 xl:grid-cols-3 gap-2 sm:gap-2.5">
                  {UI_FONT_PRESETS.map((fp) => {
                    const active = uiFont === fp.id;
                    return (
                      <button
                        key={fp.id}
                        type="button"
                        onClick={() => setUiFont(fp.id)}
                        className="text-start rounded-xl border-2 p-3.5 space-y-1.5 transition-colors cursor-pointer"
                        style={{
                          fontFamily: fp.cssFamily,
                          background: active ? 'var(--bg-elevated-2)' : 'var(--bg-elevated)',
                          borderColor: active ? 'var(--accent)' : 'var(--border-subtle)',
                        }}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-extrabold inline-flex items-center gap-1.5">
                            {active && <Icon3D name="check" size="xs" glow={false} />}
                            {fp.nameAr}
                          </span>
                          <span
                            className="rounded-md border px-1.5 py-0.5 text-[9.5px] font-bold"
                            style={{ background: 'var(--surface-pill)', borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
                          >
                            {fp.tagAr}
                          </span>
                        </div>
                        <div className="text-[12.5px] truncate" style={{ color: 'var(--text-secondary)' }}>
                          {fp.sampleAr}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Numeral Fonts (theme.numFont) */}
              <div className="bravo-card p-4 sm:p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-extrabold">
                    {L(`خط الأرقام والجداول المالية (${NUM_FONT_PRESETS.length} خطوط)`, `Tabular Numeral Fonts (${NUM_FONT_PRESETS.length})`)}
                  </h3>
                  <button
                    type="button"
                    onClick={() => setSection('numerals')}
                    className="bravo-btn bravo-btn-ghost rounded-lg px-2.5 py-1 text-[10.5px] font-extrabold"
                  >
                    {L('ضبط شكل الأرقام (عربي / إنجليزي) ←', 'Numeral formatting →')}
                  </button>
                </div>
                <div className="grid grid-cols-2 xl:grid-cols-3 gap-2 sm:gap-2.5 [&>*:last-child]:col-span-2 xl:[&>*:last-child]:col-span-1">
                  {NUM_FONT_PRESETS.map((np) => {
                    const active = numFont === np.id;
                    return (
                      <button
                        key={np.id}
                        type="button"
                        onClick={() => setNumFont(np.id)}
                        className="text-start rounded-xl border-2 p-3.5 space-y-1.5 transition-colors cursor-pointer"
                        style={{
                          background: active ? 'var(--bg-elevated-2)' : 'var(--bg-elevated)',
                          borderColor: active ? 'var(--accent)' : 'var(--border-subtle)',
                        }}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-extrabold inline-flex items-center gap-1.5">
                            {active && <Icon3D name="check" size="xs" glow={false} />}
                            {np.nameAr}
                          </span>
                          <span className="text-[9.5px] font-semibold" style={{ color: 'var(--text-muted)' }}>
                            {np.tagAr}
                          </span>
                        </div>
                        <div
                          className="text-[14px] font-bold tracking-tight"
                          dir="ltr"
                          style={{
                            fontFamily: np.cssFamily,
                            letterSpacing: np.letterSpacing,
                            fontVariantNumeric: 'tabular-nums lining-nums',
                            color: active ? 'var(--accent-bright)' : 'var(--text-primary)',
                          }}
                        >
                          {`${fmtDigits('012345')} · ${fmtNum(72500, 1)}`}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* ================================================================
              6. NUMERALS — الأرقام والتنسيق (ONLY place in the entire app!)
             ================================================================ */}
          {section === 'numerals' && (
            <div className="space-y-4 text-xs">
              {/* Live Comprehensive Preview Strip */}
              <div
                className="bravo-card p-4 flex flex-wrap items-center justify-between gap-3 border"
                style={{ borderColor: 'color-mix(in srgb, var(--accent) 35%, var(--border-subtle))' }}
                data-numeral-raw="1"
              >
                <span className="bravo-code-chip text-[10.5px] font-black">{L('معاينة حية', 'Live Preview')}</span>
                <div className="flex flex-wrap items-center gap-4 font-num text-xs font-extrabold">
                  <span>{L('مبلغ:', 'Money:')} {fmtMoney(12450.75, activeCurrency)}</span>
                  <span>
                    {L('كمية:', 'Qty:')}{' '}
                    {formatNumber(1250.5, {
                      decimals: numeralPolicy.qtyDecimals,
                      numeralStyle: effectiveNumeralStyle,
                      locale,
                      ...numeralFormatOpts,
                    })}{' '}
                    {L('كجم', 'kg')}
                  </span>
                  <span>
                    {L('ضريبة:', 'Tax:')}{' '}
                    {coreFormatDigits('14%', effectiveNumeralStyle, locale, numeralFormatOpts)}
                  </span>
                  <span>
                    {L('تاريخ:', 'Date:')}{' '}
                    {coreFormatDigits('2027-04-15', effectiveNumeralStyle, locale, numeralFormatOpts)}
                  </span>
                  <span className="text-[10.5px]" dir="ltr" style={{ color: 'var(--text-muted)' }}>
                    WH-DET-01 · RM-WTR-01
                  </span>
                </div>
              </div>

              {/* Script & Decimal Separator */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="bravo-card p-4 space-y-2.5" data-numeral-raw="1">
                  <div className="text-xs font-extrabold">{L('١. نظام الأرقام العام', '1. Numeral Script')}</div>
                  <div className="grid grid-cols-3 gap-2">
                    {(
                      [
                        { id: 'auto', title: 'تلقائي ذكي', sample: 'ع: ١٢٣ / EN: 123' },
                        { id: 'arabic_indic', title: 'عربي مشرقي', sample: '٠١٢٣٤٥٦٧٨٩' },
                        { id: 'western', title: 'إنجليزي قياسي', sample: '0123456789' },
                      ] as const
                    ).map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setNumeralStyle(m.id)}
                        className={`rounded-xl border p-2.5 text-center cursor-pointer transition-all ${
                          numeralStyle === m.id ? 'bravo-btn-primary border-transparent shadow-xs' : ''
                        }`}
                        style={
                          numeralStyle === m.id
                            ? undefined
                            : { background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }
                        }
                      >
                        <div className="font-extrabold text-[11px]">{m.title}</div>
                        <div className="font-num text-[10px] opacity-85 mt-0.5">{m.sample}</div>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="bravo-card p-4 space-y-2.5" data-numeral-raw="1">
                  <div className="text-xs font-extrabold">{L('٢. الفاصلة العشرية للأرقام العربية', '2. Arabic Decimal Separator')}</div>
                  <div className="grid grid-cols-3 gap-2">
                    {(
                      [
                        { id: 'momayyez', title: 'مميز عربي (٫)', sample: '٢٤٩٫٧٥' },
                        { id: 'dot', title: 'نقطة قياسية (.)', sample: '٢٤٩.٧٥' },
                        { id: 'comma', title: 'فاصلة (,)', sample: '٢٤٩,٧٥' },
                      ] as const
                    ).map((d) => (
                      <button
                        key={d.id}
                        type="button"
                        onClick={() =>
                          updateNumeralPolicy(
                            { arabicDecimalSep: d.id },
                            `تغيير الفاصلة العشرية للأرقام العربية إلى (${d.title})`
                          )
                        }
                        className={`rounded-xl border p-2.5 text-center cursor-pointer transition-all ${
                          numeralPolicy.arabicDecimalSep === d.id ? 'bravo-btn-primary border-transparent shadow-xs' : ''
                        }`}
                        style={
                          numeralPolicy.arabicDecimalSep === d.id
                            ? undefined
                            : { background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }
                        }
                      >
                        <div className="font-extrabold text-[11px]">{d.title}</div>
                        <div className="font-num text-[11px] opacity-90 mt-0.5">{d.sample}</div>
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Thousands Separator + Percent Sign */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                <div className="bravo-card p-4 lg:col-span-8 space-y-2.5" data-numeral-raw="1">
                  <div className="text-xs font-extrabold">{L('٣. فاصل الآلاف (Grouping)', '3. Thousands Separator')}</div>
                  <div className="flex flex-wrap gap-1.5">
                    {(
                      [
                        { id: 'auto', label: 'تلقائي (٬ / ,)', sample: effectiveNumeralStyle === 'arabic_indic' ? '١٢٬٤٥٠' : '12,450' },
                        { id: 'arabic_comma', label: 'عربي (٬)', sample: '١٢٬٤٥٠' },
                        { id: 'comma', label: 'لاتيني (,)', sample: '١٢,٤٥٠' },
                        { id: 'space', label: 'مسافة رفيعة', sample: '١٢\u202F٤٥٠' },
                        { id: 'none', label: 'بدون فاصل', sample: '١٢٤٥٠' },
                      ] as const
                    ).map((th) => (
                      <button
                        key={th.id}
                        type="button"
                        onClick={() => updateNumeralPolicy({ thousandsSep: th.id }, `تغيير فاصل الآلاف إلى (${th.label})`)}
                        className={`rounded-xl border px-3 py-2 text-[10.5px] font-extrabold cursor-pointer ${
                          numeralPolicy.thousandsSep === th.id ? 'bravo-btn-primary border-transparent shadow-xs' : ''
                        }`}
                        style={
                          numeralPolicy.thousandsSep === th.id
                            ? undefined
                            : { background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }
                        }
                      >
                        {th.label} <span className="font-num opacity-80 ms-1">({th.sample})</span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="bravo-card p-4 lg:col-span-4 space-y-2.5" data-numeral-raw="1">
                  <div className="text-xs font-extrabold">{L('٤. علامة النسبة المئوية', '4. Percent Sign')}</div>
                  <div className="grid grid-cols-2 gap-2">
                    {(
                      [
                        { id: 'standard', label: 'قياسية % (١٤%)' },
                        { id: 'arabic', label: 'عربية ٪ (١٤٪)' },
                      ] as const
                    ).map((pc) => (
                      <button
                        key={pc.id}
                        type="button"
                        onClick={() => updateNumeralPolicy({ arabicPercentSign: pc.id }, `تغيير رمز النسبة المئوية إلى (${pc.label})`)}
                        className={`rounded-xl border px-2.5 py-2 text-[10.5px] font-extrabold cursor-pointer ${
                          numeralPolicy.arabicPercentSign === pc.id ? 'bravo-btn-primary border-transparent shadow-xs' : ''
                        }`}
                        style={
                          numeralPolicy.arabicPercentSign === pc.id
                            ? undefined
                            : { background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }
                        }
                      >
                        {pc.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Decimal Precision & Automation */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="bravo-card p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="text-xs font-extrabold">{L('٥. دقة المبالغ والأسعار', '5. Money Decimals')}</span>
                    <div className="flex flex-wrap items-center gap-1">
                      <button
                        type="button"
                        onClick={() => updateNumeralPolicy({ moneyDecimalsMode: 'auto' }, 'تعيين عشرية المبالغ تلقائيًا حسب العملة')}
                        className={`rounded-lg px-2.5 py-1 text-[10.5px] font-extrabold border cursor-pointer ${
                          numeralPolicy.moneyDecimalsMode === 'auto' ? 'bravo-btn-primary border-transparent' : ''
                        }`}
                        style={numeralPolicy.moneyDecimalsMode === 'auto' ? undefined : { background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
                      >
                        {L('تلقائي', 'Auto')}
                      </button>
                      {[0, 1, 2, 3, 4].map((d) => {
                        const active = numeralPolicy.moneyDecimalsMode === 'fixed' && numeralPolicy.moneyDecimals === d;
                        return (
                          <button
                            key={d}
                            type="button"
                            onClick={() =>
                              updateNumeralPolicy(
                                { moneyDecimalsMode: 'fixed', moneyDecimals: d },
                                `تثبيت الخانات العشرية للمبالغ على ${d}`
                              )
                            }
                            className={`rounded-lg px-2.5 py-1 text-[10.5px] font-num font-extrabold border cursor-pointer ${
                              active ? 'bravo-btn-primary border-transparent' : ''
                            }`}
                            style={active ? undefined : { background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
                          >
                            {d}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-2 flex-wrap pt-3 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
                    <span className="text-xs font-extrabold">{L('٦. دقة الكميات والأوزان', '6. Quantity Decimals')}</span>
                    <div className="flex items-center gap-1">
                      {[0, 1, 2, 3, 4].map((d) => (
                        <button
                          key={d}
                          type="button"
                          onClick={() => updateNumeralPolicy({ qtyDecimals: d }, `تغيير الخانات العشرية للكميات إلى ${d}`)}
                          className={`rounded-lg px-2.5 py-1 text-[10.5px] font-num font-extrabold border cursor-pointer ${
                            numeralPolicy.qtyDecimals === d ? 'bravo-btn-primary border-transparent' : ''
                          }`}
                          style={numeralPolicy.qtyDecimals === d ? undefined : { background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
                        >
                          {d}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="bravo-card p-4 space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <div className="font-extrabold text-xs">{L('تحويل تلقائي شامل لنصوص الواجهة', 'Auto-convert DOM digits')}</div>
                      <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                        {L('يطبّق شكل الأرقام على كل جدول وبطاقة مع حماية الأكواد والروابط.', 'Applies across all tables & cards while protecting SKU codes & URLs.')}
                      </div>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={numeralPolicy.autoConvertDom}
                      onClick={() => updateNumeralPolicy({ autoConvertDom: !numeralPolicy.autoConvertDom })}
                      className={`inline-flex h-6 w-11 shrink-0 items-center rounded-full p-0.5 transition-colors cursor-pointer ${
                        numeralPolicy.autoConvertDom ? 'bg-emerald-600 justify-end' : 'bg-slate-500/80 justify-start'
                      }`}
                    >
                      <span className="h-5 w-5 rounded-full bg-white shadow-sm" />
                    </button>
                  </div>
                  <div className="flex items-center justify-between gap-3 pt-3 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
                    <div>
                      <div className="font-extrabold text-xs">{L('تطبيع الأرقام العربية عند الكتابة', 'Normalize Arabic input digits')}</div>
                      <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                        {L('يقبل كتابة ولصق ٠-٩ و ٫ داخل كل حقول الأرقام والأسعار تلقائيًا.', 'Accepts typing & pasting ٠-٩ and ٫ in all numeric inputs.')}
                      </div>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={numeralPolicy.normalizeArabicInput}
                      onClick={() => updateNumeralPolicy({ normalizeArabicInput: !numeralPolicy.normalizeArabicInput })}
                      className={`inline-flex h-6 w-11 shrink-0 items-center rounded-full p-0.5 transition-colors cursor-pointer ${
                        numeralPolicy.normalizeArabicInput ? 'bg-emerald-600 justify-end' : 'bg-slate-500/80 justify-start'
                      }`}
                    >
                      <span className="h-5 w-5 rounded-full bg-white shadow-sm" />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ================================================================
              7. CURRENCIES & FX — العملات وأسعار الصرف
             ================================================================ */}
          {section === 'fx' && (
            <div className="space-y-4 text-xs">
              {/* USD Anchor Hero + Auto-Sync + Refresh Interval */}
              <div
                className="bravo-card p-5 space-y-4 border"
                style={{
                  background:
                    'linear-gradient(135deg, color-mix(in srgb, #10b981 16%, var(--bg-surface)) 0%, var(--bg-surface) 58%, color-mix(in srgb, var(--accent) 14%, var(--bg-surface)) 100%)',
                  borderColor: 'rgba(110, 231, 183, 0.35)',
                }}
              >
                <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
                  <div className="space-y-2 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <CurrencyBadge code="USD" size="md" gleam live locale={currencyDisplayLocale} />
                      <span className="text-sm font-black">
                        {L('محرك العملات المربوط بالدولار الأمريكي', 'USD-Anchored Currency Engine', 'Moteur de devises indexé sur le dollar')}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-[11px]">
                      <span style={{ color: 'var(--text-muted)' }}>{L('العملة النشطة:', 'Active currency:')}</span>
                      <CurrencyBadge
                        code={activeCurrency}
                        size="sm"
                        gleam
                        showName
                        usdRate={activeCurrency === 'USD' ? 1 : usdRates[activeCurrency] || 1}
                        locale={currencyDisplayLocale}
                      />
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-[10.5px] font-extrabold ${fxMeta.isLive ? 'text-white' : ''}`}
                        style={{
                          background: fxMeta.isLive ? 'linear-gradient(135deg, #059669 0%, #047857 100%)' : 'var(--surface-pill)',
                          borderColor: fxMeta.isLive ? '#34d399' : 'var(--border-subtle)',
                          ...(fxMeta.isLive ? {} : { color: 'var(--text-secondary)' }),
                        }}
                      >
                        {fxMeta.isLive
                          ? L(`حي · ${fxMeta.source}`, `Live · ${fxMeta.source}`)
                          : fxMeta.source === 'manual_usd_peg'
                            ? L('تحديث يدوي مربوط بالدولار', 'Manual USD-pegged rates')
                            : L('مرجع الدولار المحفوظ', 'Saved USD-pegged rates')}
                        {fxMeta.updatedAt ? ` · ${fxMeta.updatedAt.slice(0, 16).replace('T', ' ')}` : ''}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        const next = !fxMeta.autoSync;
                        void saveSetting('currency_units', 'autoSyncFx', next, { silent: true });
                        toast(
                          next
                            ? L('تم تفعيل التحديث التلقائي لأسعار الصرف', 'Auto-sync enabled', 'Synchro auto activée')
                            : L('تم إيقاف التحديث التلقائي لأسعار الصرف', 'Auto-sync paused', 'Synchro auto désactivée'),
                          'info'
                        );
                      }}
                      className="bravo-btn inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-extrabold cursor-pointer"
                      style={
                        fxMeta.autoSync
                          ? { background: 'linear-gradient(135deg, #059669 0%, #047857 100%)', borderColor: '#065f46', color: '#ffffff' }
                          : { background: 'var(--bg-elevated-2)', borderColor: 'var(--border-medium)', color: 'var(--text-primary)' }
                      }
                    >
                      <span className={fxMeta.autoSync ? 'bravo-currency-live-dot' : 'h-2 w-2 rounded-full bg-slate-400'} />
                      <span>
                        {L(
                          `تحديث تلقائي: ${fxMeta.autoSync ? 'مُفعّل ✓' : 'موقوف'}`,
                          `Auto-sync: ${fxMeta.autoSync ? 'ON ✓' : 'OFF'}`,
                          `Synchro auto : ${fxMeta.autoSync ? 'active ✓' : 'inactive'}`
                        )}
                      </span>
                    </button>
                    <button
                      type="button"
                      disabled={fxSyncing}
                      onClick={async () => {
                        await refreshFxRates();
                        await loadSettings();
                      }}
                      className="bravo-currency-badge bravo-currency-gleam inline-flex items-center gap-2 rounded-xl border px-4 py-2 text-xs font-extrabold cursor-pointer disabled:opacity-60"
                      style={{
                        background: 'linear-gradient(135deg, #10b981 0%, #047857 55%, #064e3b 100%)',
                        borderColor: 'rgba(110, 231, 183, 0.78)',
                        ['--curr-glow' as string]: 'rgba(16, 185, 129, 0.56)',
                      }}
                    >
                      <Icon3D name="refresh" size="sm" glow={false} className={`relative z-10 ${fxSyncing ? 'animate-spin' : ''}`} />
                      <span className="relative z-10">
                        {fxSyncing
                          ? L('جارٍ التحديث...', 'Syncing...', 'Actualisation...')
                          : L('تحديث الأسعار الآن', 'Sync live rates', 'Actualiser les taux')}
                      </span>
                    </button>
                  </div>
                </div>

                {/* FX Refresh Interval (currency_units.fxRefreshHours) */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
                  <span className="text-[11px] font-extrabold" style={{ color: 'var(--text-secondary)' }}>
                    {L('فترة التحديث التلقائي لأسعار الصرف:', 'Auto-refresh interval:')}
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {FX_REFRESH_PRESETS.map((p) => {
                      const active = fxRefreshHours === p.value;
                      return (
                        <button
                          key={p.value}
                          type="button"
                          onClick={() => void saveSetting('currency_units', 'fxRefreshHours', p.value)}
                          className={`rounded-lg border px-2.5 py-1 text-[10.5px] font-extrabold cursor-pointer ${
                            active ? 'bravo-btn-primary border-transparent' : ''
                          }`}
                          style={active ? undefined : { background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
                        >
                          {locale === 'ar' ? p.ar : p.en}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Currency Badge, Gleam & Language Controls */}
              <div className="bravo-card p-4 space-y-3.5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-xs font-extrabold">{L('شكل ولمعان ولغة شارات العملات', 'Currency Badge, Gleam & Language')}</h3>
                    <p className="text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
                      {L('تُطبّق فوريًا على كل الأسعار والفواتير في الـ 17 قسمًا.', 'Applies instantly across all prices in all 17 modules.')}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <div
                      className="rounded-xl border px-3 py-1.5 inline-flex items-center gap-2 text-sm font-black"
                      style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-medium)' }}
                    >
                      <span className="text-[10px] font-bold" style={{ color: 'var(--text-muted)' }}>{L('معاينة:', 'Live:')}</span>
                      {fmtMoney(196756)}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        resetCurrencyPolicy();
                        toast(L('تمت استعادة إعدادات شارة العملة', 'Currency badge defaults restored'), 'info');
                      }}
                      className="bravo-btn bravo-btn-ghost rounded-xl px-2.5 py-1.5 text-[10.5px] font-extrabold inline-flex items-center gap-1"
                    >
                      <Icon3D name="reset" size="xs" glow={false} />
                      <span>{L('افتراضي', 'Reset')}</span>
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-2.5">
                  <button
                    type="button"
                    onClick={() =>
                      updateCurrencyPolicy(
                        { showChips: !currencyPolicy.showChips },
                        !currencyPolicy.showChips ? 'تفعيل شارة العملة بجانب كل الأسعار' : 'تحويل شارة العملة إلى نص عادي'
                      )
                    }
                    className="rounded-xl border p-3 text-start flex items-center justify-between gap-2 cursor-pointer"
                    style={{
                      background: 'var(--bg-elevated)',
                      borderColor: currencyPolicy.showChips ? 'rgba(52,211,153,0.48)' : 'var(--border-subtle)',
                    }}
                  >
                    <div className="min-w-0">
                      <div className="text-[11px] font-extrabold">{L('شارة بجانب كل سعر', 'Inline price chips', 'Badge sur chaque prix')}</div>
                      <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                        {currencyPolicy.showChips
                          ? L('مفعّلة في كل البرنامج', 'Shown everywhere', 'Actif partout')
                          : L('نص عادي بدون كبسولة', 'Plain text mode', 'Texte simple')}
                      </div>
                    </div>
                    <span className={`inline-flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 ${currencyPolicy.showChips ? 'bg-emerald-600 justify-end' : 'bg-slate-500/80 justify-start'}`}>
                      <span className="h-4 w-4 rounded-full bg-white shadow" />
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      updateCurrencyPolicy(
                        { gleamEnabled: !currencyPolicy.gleamEnabled },
                        !currencyPolicy.gleamEnabled ? 'تفعيل اللمعان المتحرك لشارات العملات' : 'تحويل لمعان شارات العملات إلى ثابت'
                      )
                    }
                    className="rounded-xl border p-3 text-start flex items-center justify-between gap-2 cursor-pointer"
                    style={{
                      background: 'var(--bg-elevated)',
                      borderColor: currencyPolicy.gleamEnabled ? 'rgba(251,191,36,0.52)' : 'var(--border-subtle)',
                    }}
                  >
                    <div className="min-w-0">
                      <div className="text-[11px] font-extrabold">{L('اللمعان المعدني المتحرّك', 'Animated gleam', 'Reflet métallique animé')}</div>
                      <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                        {currencyPolicy.gleamEnabled
                          ? L('انسياب ناعم بدون رعشة', 'Smooth flicker-free', 'Fluide sans scintillement')
                          : L('بريق زجاجي ثابت', 'Static metallic gloss', 'Brillance fixe')}
                      </div>
                    </div>
                    <span className={`inline-flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 ${currencyPolicy.gleamEnabled ? 'bg-amber-600 justify-end' : 'bg-slate-500/80 justify-start'}`}>
                      <span className="h-4 w-4 rounded-full bg-white shadow" />
                    </span>
                  </button>

                  <div className="rounded-xl border p-3 space-y-1.5" style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}>
                    <div className="text-[10.5px] font-extrabold" style={{ color: 'var(--text-secondary)' }}>{L('سرعة اللمعان', 'Gleam speed', 'Vitesse du reflet')}</div>
                    <div className="grid grid-cols-3 gap-1">
                      {([
                        { id: 'calm', ar: 'هادئ', en: 'Calm', fr: 'Lent' },
                        { id: 'balanced', ar: 'متوازن', en: 'Balanced', fr: 'Moyen' },
                        { id: 'lively', ar: 'نشيط', en: 'Lively', fr: 'Vif' },
                      ] as const).map((sp) => (
                        <button
                          key={sp.id}
                          type="button"
                          onClick={() => updateCurrencyPolicy({ gleamSpeed: sp.id }, `تغيير سرعة لمعان العملات إلى (${sp.ar})`)}
                          className={`rounded-lg py-1 text-[10px] font-extrabold border cursor-pointer ${currencyPolicy.gleamSpeed === sp.id ? 'bravo-btn-primary border-transparent' : ''}`}
                          style={currencyPolicy.gleamSpeed === sp.id ? undefined : { background: 'var(--bg-base)', borderColor: 'var(--border-subtle)' }}
                        >
                          {L(sp.ar, sp.en, sp.fr)}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="rounded-xl border p-3 space-y-1.5" style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}>
                    <div className="text-[10.5px] font-extrabold" style={{ color: 'var(--text-secondary)' }}>{L('شدة اللمعان', 'Gleam brightness', 'Intensité du reflet')}</div>
                    <div className="grid grid-cols-3 gap-1">
                      {([
                        { id: 'soft', ar: 'خفيف', en: 'Soft', fr: 'Doux' },
                        { id: 'rich', ar: 'فاخر', en: 'Rich', fr: 'Luxe' },
                        { id: 'brilliant', ar: 'قوي', en: 'Bright', fr: 'Fort' },
                      ] as const).map((it) => (
                        <button
                          key={it.id}
                          type="button"
                          onClick={() => updateCurrencyPolicy({ gleamIntensity: it.id }, `تغيير شدة لمعان العملات إلى (${it.ar})`)}
                          className={`rounded-lg py-1 text-[10px] font-extrabold border cursor-pointer ${currencyPolicy.gleamIntensity === it.id ? 'bravo-btn-primary border-transparent' : ''}`}
                          style={currencyPolicy.gleamIntensity === it.id ? undefined : { background: 'var(--bg-base)', borderColor: 'var(--border-subtle)' }}
                        >
                          {L(it.ar, it.en, it.fr)}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
                  <span className="text-[11px] font-extrabold" style={{ color: 'var(--text-secondary)' }}>
                    {L('لغة شارات العملات:', 'Currency badge language:', 'Langue des badges :')}
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {([
                      { id: 'auto', ar: 'تلقائي (حسب لغة البرنامج)', en: 'Auto (Follow UI)', fr: 'Auto (selon la langue)' },
                      { id: 'ar', ar: 'عربي (ج.م · دولار)', en: 'Arabic', fr: 'Arabe' },
                      { id: 'en', ar: 'إنجليزي (EGP · USD)', en: 'English (EGP · USD)', fr: 'Anglais (ISO)' },
                      { id: 'fr', ar: 'فرنسي (LE · $ US · €)', en: 'French (LE · $ US · €)', fr: 'Français (LE · $ US · €)' },
                    ] as const).map((lg) => (
                      <button
                        key={lg.id}
                        type="button"
                        onClick={() => updateCurrencyPolicy({ badgeLanguage: lg.id }, `تغيير لغة شارات العملات إلى (${lg.ar})`)}
                        className={`rounded-lg px-2.5 py-1 text-[10.5px] font-extrabold border cursor-pointer ${currencyPolicy.badgeLanguage === lg.id ? 'bravo-btn-primary border-transparent' : ''}`}
                        style={currencyPolicy.badgeLanguage === lg.id ? undefined : { background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
                      >
                        {L(lg.ar, lg.en, lg.fr)}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Instant Multi-Currency Converter via USD */}
              <div className="bravo-card p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 font-extrabold text-xs">
                    <Icon3D name="exchange" size="sm" glow={false} />
                    <span>{L('محوّل العملات الفوري (عبر الدولار الأمريكي)', 'Instant Currency Converter (via USD)')}</span>
                  </div>
                  <span className="font-num text-[11px]" style={{ color: 'var(--text-muted)' }}>
                    1 {getCurrencyShortLabel(convFrom, locale)} = {convertViaUsd(1, convFrom, convTo, usdRates).toFixed(4)} {getCurrencyShortLabel(convTo, locale)}
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center">
                  <input
                    type="number"
                    step="0.01"
                    value={convAmt}
                    onChange={(e) => setConvAmt(e.target.value)}
                    className="bravo-input font-num font-bold sm:col-span-3 px-3 py-2 text-sm"
                    placeholder={L('المبلغ', 'Amount')}
                  />
                  <div className="sm:col-span-3">
                    <BravoSelect value={convFrom} onChange={(e) => setConvFrom(e.target.value)} className="bravo-input w-full px-3 py-2 font-bold">
                      {WORLD_CURRENCIES.map((c) => (
                        <option key={c.code} value={c.code}>
                          {locale === 'ar' ? `${c.nameAr} (${getCurrencyShortLabel(c.code, 'ar')})` : `${c.code} — ${c.nameEn}`}
                        </option>
                      ))}
                    </BravoSelect>
                  </div>
                  <div className="sm:col-span-1 flex justify-center">
                    <button
                      type="button"
                      onClick={() => {
                        setConvFrom(convTo);
                        setConvTo(convFrom);
                      }}
                      className="bravo-btn bravo-btn-ghost rounded-xl h-9 px-3 inline-flex items-center justify-center gap-1 text-[11px] font-extrabold whitespace-nowrap"
                    >
                      <Icon3D name="exchange" size="xs" glow={false} />
                      <span className="sm:hidden">{L('عكس', 'Swap')}</span>
                    </button>
                  </div>
                  <div className="sm:col-span-2">
                    <BravoSelect value={convTo} onChange={(e) => setConvTo(e.target.value)} className="bravo-input w-full px-3 py-2 font-bold">
                      {WORLD_CURRENCIES.map((c) => (
                        <option key={c.code} value={c.code}>
                          {locale === 'ar' ? `${c.nameAr} (${getCurrencyShortLabel(c.code, 'ar')})` : `${c.code} — ${c.nameEn}`}
                        </option>
                      ))}
                    </BravoSelect>
                  </div>
                  <div
                    className="sm:col-span-3 rounded-xl border px-3.5 py-2 flex items-center justify-between gap-2"
                    style={{ background: 'var(--bg-elevated)', borderColor: 'var(--accent)' }}
                  >
                    <span className="font-num text-sm font-black" style={{ color: 'var(--accent-bright)' }}>
                      {fmtNum(convertViaUsd(convAmt || 0, convFrom, convTo, usdRates), getCurrencyDef(convTo).decimals)}
                    </span>
                    <CurrencyBadge code={convTo} size="xs" gleam showCoin={false} locale={currencyDisplayLocale} />
                  </div>
                </div>
              </div>

              {/* Filterable Currencies Grid */}
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2 px-0.5">
                  <h4 className="text-sm font-extrabold">
                    {L(`العملات المعتمدة (${WORLD_CURRENCIES.length} عملة · مربوطة بـ 1 USD)`, `Supported Currencies (${WORLD_CURRENCIES.length})`)}
                  </h4>
                  <button
                    type="button"
                    onClick={() => setSection('language')}
                    className="bravo-btn bravo-btn-ghost rounded-lg px-2.5 py-1 text-[10.5px] font-extrabold"
                  >
                    {L('دليل الدول وضريبة القيمة المضافة ←', 'Countries & VAT directory →')}
                  </button>
                </div>
                <SectionFilterBar
                  query={fxQuery}
                  onQueryChange={setFxQuery}
                  placeholder={L('ابحث بالعملة (EGP، SAR، USD، جنيه، ريال، يورو، درهم)...', 'Search currency...')}
                  totalCount={WORLD_CURRENCIES.length}
                  filteredCount={
                    WORLD_CURRENCIES.filter((c) => {
                      const reg = getCurrencyRegion(c.code, 'ar');
                      if (fxRegion !== 'all' && reg !== fxRegion) return false;
                      return matchesAnyField(
                        [c.code, c.symbol, c.nameAr, c.nameEn, reg, getCurrencyName(c.code, 'ar'), getCurrencyName(c.code, 'en')],
                        fxQuery
                      );
                    }).length
                  }
                  countLabel={L('عملة', 'currencies')}
                  filters={[
                    {
                      id: 'fx-region',
                      label: L('المنطقة', 'Region'),
                      value: fxRegion,
                      onChange: setFxRegion,
                      options: [
                        { value: 'all', label: L('كل المناطق', 'All regions') },
                        ...fxRegions.map((r) => ({ value: r, label: r })),
                      ],
                    },
                  ]}
                />
                <div className="bravo-fx-grid grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
                  {WORLD_CURRENCIES.filter((c) => {
                    const reg = getCurrencyRegion(c.code, 'ar');
                    if (fxRegion !== 'all' && reg !== fxRegion) return false;
                    return matchesAnyField(
                      [c.code, c.symbol, c.nameAr, c.nameEn, reg, getCurrencyName(c.code, 'ar'), getCurrencyName(c.code, 'en')],
                      fxQuery
                    );
                  }).map((c) => {
                    const isCur = c.code === activeCurrency;
                    const isBase = c.code === (user?.baseCurrency || 'EGP');
                    const vis = getCurrencyVisual(c.code);
                    const perUsd = c.code === 'USD' ? 1 : usdRates[c.code] || Number(c.defaultRateToUsd) || 1;
                    const draftVal = usdEdits[c.code] ?? String(perUsd >= 10 ? Number(perUsd.toFixed(4)) : Number(perUsd.toFixed(6)));
                    return (
                      <div
                        key={c.code}
                        className="bravo-tile-interactive rounded-2xl border p-4 space-y-3"
                        style={{
                          background: isCur
                            ? `linear-gradient(145deg, color-mix(in srgb, ${vis.gradient[0]} 22%, var(--bg-elevated)), var(--bg-surface))`
                            : 'var(--bg-surface)',
                          borderColor: isCur ? vis.border : 'var(--border-medium)',
                          boxShadow: isCur ? `0 12px 28px -14px ${vis.glow}` : undefined,
                        }}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="space-y-1 min-w-0">
                            <CurrencyBadge code={c.code} size="md" gleam live={isCur && fxMeta.isLive} locale={currencyDisplayLocale} />
                            <div className="text-[11px] font-bold truncate pt-0.5" style={{ color: 'var(--text-muted)' }}>
                              {locale === 'en' ? `${getCurrencyName(c.code, locale)} · ${getCurrencyRegion(c.code, locale)}` : getCurrencyRegion(c.code, locale)}
                            </div>
                          </div>
                          <div className="flex flex-col items-end gap-1 shrink-0">
                            {isCur ? (
                              <span
                                className="inline-flex items-center gap-1 rounded-full border border-emerald-400/50 px-2 py-0.5 text-[10px] font-black text-white"
                                style={{ background: 'linear-gradient(135deg, #059669 0%, #047857 100%)' }}
                              >
                                <Icon3D name="check" size="xs" glow={false} /> {L('نشطة', 'Active')}
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => void saveSetting('currency_units', 'baseCurrency', c.code, { silent: true })}
                                className="bravo-btn bravo-btn-ghost rounded-lg px-2.5 py-1 text-[10.5px] font-extrabold"
                              >
                                {L('تفعيل للبرنامج', 'Activate', 'Activer')}
                              </button>
                            )}
                            {isBase && (
                              <span className="text-[9.5px] font-extrabold" style={{ color: 'var(--accent-bright)' }}>
                                {L('أساسية الشركة', 'Company base')}
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="rounded-xl border p-2.5 space-y-1.5" style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}>
                          <div className="text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
                            {L('السعر مقابل 1 دولار أمريكي', 'Rate per 1 USD')}
                          </div>
                          {c.code === 'USD' ? (
                            <div className="flex items-center justify-between px-1 py-1">
                              <span className="font-num text-sm font-black text-emerald-500">
                                {L('1.00 دولار', '1.00 USD')}
                              </span>
                              <span
                                className="rounded-md border border-emerald-400/50 px-2 py-0.5 text-[10px] font-extrabold text-white"
                                style={{ background: 'linear-gradient(135deg, #059669 0%, #047857 100%)' }}
                              >
                                {L('العملة المرجعية', 'Fixed Anchor')}
                              </span>
                            </div>
                          ) : (
                            <form
                              className="flex items-center gap-1.5"
                              onSubmit={async (e) => {
                                e.preventDefault();
                                const n = Number(draftVal);
                                if (!Number.isFinite(n) || n <= 0) {
                                  toast(L('أدخل سعرًا صحيحًا أكبر من صفر', 'Enter a valid rate > 0'), 'error');
                                  return;
                                }
                                await updateSingleUsdRate(c.code, n);
                                setUsdEdits((prev) => {
                                  const cp = { ...prev };
                                  delete cp[c.code];
                                  return cp;
                                });
                                await loadSettings();
                              }}
                            >
                              <input
                                type="number"
                                step="0.0001"
                                min="0.0001"
                                dir="ltr"
                                value={draftVal}
                                onChange={(e) => setUsdEdits((prev) => ({ ...prev, [c.code]: e.target.value }))}
                                className="bravo-input font-num font-bold flex-1 min-w-0 px-2.5 py-1.5 text-xs"
                              />
                              <span className="text-[11px] font-extrabold px-1 shrink-0" style={{ color: 'var(--text-secondary)' }}>
                                {getCurrencyShortLabel(c.code, locale)}
                              </span>
                              <button type="submit" className="bravo-btn bravo-btn-primary rounded-lg px-2.5 py-1.5 text-[10.5px] font-extrabold shrink-0">
                                {L('حفظ', 'Save')}
                              </button>
                            </form>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* FX History Log */}
              <div className="bravo-card p-4 space-y-2.5">
                <h4 className="font-extrabold text-xs">{L(`سجل تحديثات أسعار الصرف (${fxHistory.length})`, `FX Rate Update History (${fxHistory.length})`)}</h4>
                {fxHistory.length === 0 ? (
                  <div className="py-6 text-center text-[11.5px]" style={{ color: 'var(--text-muted)' }}>
                    {L('اضغط «تحديث الأسعار الآن» أو عدّل أي عملة لتوثيق السجل التاريخي هنا.', 'Sync or edit any currency rate to record history here.')}
                  </div>
                ) : (
                  <div className="max-h-64 overflow-y-auto space-y-1.5 pe-0.5">
                    {fxHistory.slice(0, 25).map((h, idx) => (
                      <div key={`${h.currency_code}-${idx}`} className="flex items-center justify-between gap-2 rounded-xl px-3 py-2" style={{ background: 'var(--bg-elevated)' }}>
                        <div className="flex items-center gap-2 min-w-0">
                          <CurrencyBadge code={h.currency_code} size="xs" gleam={false} showCoin={false} locale={currencyDisplayLocale} />
                          <span className="text-[10.5px] truncate" style={{ color: 'var(--text-muted)' }}>
                            {h.source} · {h.recorded_by}
                          </span>
                        </div>
                        <div className="text-end shrink-0">
                          <div className="font-num font-extrabold text-[11.5px]">{Number(h.rate_to_base).toFixed(4)}</div>
                          <div className="font-num text-[9.5px]" style={{ color: 'var(--text-muted)' }}>
                            {String(h.recorded_at || '').slice(0, 16).replace('T', ' ')}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ================================================================
              8. UNITS & PACKAGING — وحدات القياس والعبوات
             ================================================================ */}
          {section === 'units' && (
            <div className="space-y-4">
              {/* Global Unit Name & Badge Shape Policy Bar (applies live across ALL screens & pages) */}
              <div className="bravo-card p-4 sm:p-5 space-y-4 text-xs">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="space-y-3 flex-1 min-w-[260px]">
                    <div className="space-y-1.5">
                      <div className="font-extrabold text-[13px]">{L('اسم ظهور وحدات القياس في كل الشاشات والصفحات', 'Unit Name Format Across All Screens')}</div>
                      <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                        {L('تظهر كل وحدة باسم واحد موحّد في القوائم المنسدلة والجداول والتركيبات والفواتير والطباعة', 'Every unit displays with a single consistent name in dropdowns, tables, formulas, invoices & printouts')}
                      </div>
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {(
                          [
                            { id: 'auto', ar: 'تلقائي حسب اللغة (كجم)', en: 'Auto by language' },
                            { id: 'short_ar', ar: 'عربي مختصر (كجم / جم / مل)', en: 'Short Arabic' },
                            { id: 'name_ar', ar: 'عربي كامل (كيلوجرام / جرام)', en: 'Full Arabic' },
                            { id: 'name_en', ar: 'إنجليزي كامل (Kilogram)', en: 'Full English' },
                            { id: 'code', ar: 'رمز مختصر (kg / g / L)', en: 'Short Code (kg / L)' },
                            { id: 'both', ar: 'الاسم مع الرمز', en: 'Name + Code' },
                          ] as const
                        ).map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => {
                              setUnitLabelDisplay(opt.id, { skipServer: true });
                              void saveSetting('currency_units', 'unitLabelDisplay', opt.id, { silent: true });
                              toast(L(`تم تحديث اسم عرض الوحدات: ${opt.ar}`, `Unit label format: ${opt.en}`), 'success');
                            }}
                            className={`rounded-xl border px-3 py-1.5 text-[11px] font-extrabold cursor-pointer transition-all ${
                              unitLabelDisplay === opt.id ? 'bravo-btn-primary border-transparent' : ''
                            }`}
                            style={
                              unitLabelDisplay === opt.id
                                ? undefined
                                : { background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }
                            }
                          >
                            {locale === 'ar' ? opt.ar : opt.en}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="space-y-1.5 pt-2 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
                      <div className="font-extrabold text-[12px]">{L('شكل ظهور شارة الوحدة في كل الصفحات والجداول', 'Unit Tag Visual Shape Across Screens')}</div>
                      <div className="flex flex-wrap gap-1.5">
                        {(
                          [
                            { id: 'plain', ar: 'نص نظيف بسيط', en: 'Clean plain text' },
                            { id: 'soft', ar: 'شارة ناعمة بلون القسم', en: 'Soft tinted tag' },
                            { id: 'pill', ar: 'كبسولة دائرية', en: 'Rounded pill' },
                            { id: 'outline', ar: 'إطار محدد أنيق', en: 'Outlined tag' },
                          ] as const
                        ).map((sh) => (
                          <button
                            key={sh.id}
                            type="button"
                            onClick={() => {
                              setUnitBadgeShape(sh.id, { skipServer: true });
                              void saveSetting('currency_units', 'unitBadgeShape', sh.id, { silent: true });
                              toast(L(`تم تحديث شكل الوحدات: ${sh.ar}`, `Unit shape: ${sh.en}`), 'success');
                            }}
                            className={`rounded-xl border px-3 py-1.5 text-[11px] font-extrabold cursor-pointer transition-all ${
                              unitBadgeShape === sh.id ? 'bravo-btn-primary border-transparent' : ''
                            }`}
                            style={
                              unitBadgeShape === sh.id
                                ? undefined
                                : { background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }
                            }
                          >
                            {locale === 'ar' ? sh.ar : sh.en}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Live Preview Strip */}
                    <div
                      className="rounded-xl border px-3.5 py-2.5 flex flex-wrap items-center gap-3 text-[11.5px]"
                      style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
                    >
                      <span className="font-extrabold" style={{ color: 'var(--text-muted)' }}>
                        {L('معاينة حيّة:', 'Live preview:')}
                      </span>
                      <span className="font-num font-extrabold">100<span className="bravo-unit-tag">{fmtUnit('kg')}</span></span>
                      <span className="opacity-30">|</span>
                      <span className="font-num font-extrabold">500<span className="bravo-unit-tag">{fmtUnit('g')}</span></span>
                      <span className="opacity-30">|</span>
                      <span className="font-num font-extrabold">20<span className="bravo-unit-tag">{fmtUnit('l')}</span></span>
                      <span className="opacity-30">|</span>
                      <span className="font-num font-extrabold">250<span className="bravo-unit-tag">{fmtUnit('ml')}</span></span>
                      <span className="opacity-30">|</span>
                      <span className="font-num font-extrabold">1.035<span className="bravo-unit-tag">{fmtUnit('g')}/{fmtUnit('ml')}</span></span>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 rounded-xl border px-3.5 py-2.5" style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}>
                    <div>
                      <div className="font-extrabold text-[11px]">{L('إلزام الكثافة للتحويل (وزن ↔ حجم)', 'Enforce density (mass ↔ volume)')}</div>
                      <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                        {L('يضمن دقة حساب اللتر مقابل الكيلوجرام', 'Ensures accurate L ↔ kg formulas')}
                      </div>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={requireDensity}
                      onClick={() => void saveSetting('currency_units', 'requireDensityForConversion', !requireDensity)}
                      className={`inline-flex h-6 w-11 shrink-0 items-center rounded-full p-0.5 transition-colors cursor-pointer ${
                        requireDensity ? 'bg-emerald-600 justify-end' : 'bg-slate-500/80 justify-start'
                      }`}
                    >
                      <span className="h-5 w-5 rounded-full bg-white shadow-sm" />
                    </button>
                  </div>
                </div>
              </div>

              <UnitsPackagingStudio onUnitsChanged={() => void loadSettings()} />
            </div>
          )}

          {/* ================================================================
              9. WORKFLOW & MEDIA — سير العمل والوسائط
             ================================================================ */}
          {section === 'workflow' && (
            <div className="space-y-4">
              <div className="bravo-card p-4 sm:p-5 space-y-1">
                <div className="pb-2.5 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
                  <h3 className="text-sm font-extrabold">{L('المحاسبة والتصنيع وسير العمل', 'Accounting, Production & Workflow')}</h3>
                  <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                    {L('ضبط قواعد القيود المحاسبية وفحص الجودة ومعالجة تعارضات المزامنة.', 'Configure double-entry mode, auto-posting, QC gates, and conflict flagging.')}
                  </p>
                </div>
                {renderSpecRow('permissions_workflow', 'accountingMode')}
                {renderSpecRow('permissions_workflow', 'autoPostJournals')}
                {renderSpecRow('permissions_workflow', 'requireQcBeforeFgReceipt')}
                {renderSpecRow('permissions_workflow', 'flagOfflineThresholdConflicts', { isLast: true })}
              </div>

              <div className="bravo-card p-4 sm:p-5 space-y-1">
                <div className="pb-2.5 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
                  <h3 className="text-sm font-extrabold">{L('الصور والوسائط والضغط', 'Images, Media & Uploads')}</h3>
                  <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                    {L('الحد الأقصى لحجم الملفات المرفوعة وجودة الضغط ومزامنة الصور أوفلاين.', 'Maximum upload size, compression quality, and offline image sync.')}
                  </p>
                </div>
                {renderSpecRow('media', 'maxUploadMb')}
                {renderSpecRow('media', 'compressionQuality')}
                {renderSpecRow('media', 'syncImagesOffline', { isLast: true })}
              </div>
            </div>
          )}

          {/* ================================================================
              10. USERS & RBAC — المستخدمون والصلاحيات
             ================================================================ */}
          {section === 'users' && (
            <div className="space-y-4">
              <div className="bravo-card p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <Icon3D name="shield" className="h-6 w-6 shrink-0" />
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="font-extrabold">{L('حماية المقاعد المدفوعة (Hard Seat Cap)', 'Paid Seat Protection (Hard Seat Cap)')}</div>
                    {seatStats && (
                      <>
                        <div style={{ color: 'var(--text-muted)' }}>
                          {L('مستخدم:', 'Used:')}{' '}
                          <strong className="font-num" style={{ color: 'var(--text-primary)' }}>{seatStats.usedSeats}</strong>{' '}
                          {L('من أصل', 'of')}{' '}
                          <strong className="font-num" style={{ color: 'var(--accent-bright)' }}>{seatStats.seatLimit}</strong>{' '}
                          {L(`مقعد (متبقي: ${seatStats.remaining})`, `seats (${seatStats.remaining} left)`)}
                        </div>
                        <div className="h-1.5 w-full max-w-xs rounded-full overflow-hidden" style={{ background: 'var(--bg-elevated)' }}>
                          <div
                            className="h-full rounded-full transition-all"
                            style={{
                              width: `${seatStats.pct}%`,
                              background: seatStats.remaining === 0 ? '#e11d48' : 'var(--accent)',
                            }}
                          />
                        </div>
                      </>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setUserOpen(true)}
                  className="bravo-btn bravo-btn-primary rounded-xl px-4 py-2 text-xs inline-flex items-center gap-1.5 shrink-0"
                >
                  <Icon3D name="plus" size="sm" glow={false} /> {L('مستخدم جديد', 'New User')}
                </button>
              </div>

              {usersData && (
                <DataTable
                  rows={usersData.users}
                  columns={[
                    { key: 'n', header: L('الاسم', 'Name'), render: (r) => <span className="font-bold">{r.full_name}</span> },
                    { key: 'e', header: L('البريد', 'Email'), render: (r) => <span className="font-num text-xs">{r.email}</span> },
                    {
                      key: 'r',
                      header: L('الدور (RBAC)', 'Role'),
                      render: (r) => (
                        <span
                          className="rounded-md border px-2 py-0.5 text-[11px] font-bold"
                          style={{ background: 'var(--surface-pill)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                        >
                          {r.role_code}
                        </span>
                      ),
                    },
                    {
                      key: 's',
                      header: L('الحالة', 'Status'),
                      align: 'center',
                      render: (r) => (
                        <StatusBadge
                          status={r.is_active ? 'active' : 'suspended'}
                          label={r.is_active ? L('نشط (مقعد)', 'Active') : L('معطّل (محرّر)', 'Inactive')}
                        />
                      ),
                    },
                    {
                      key: 'a',
                      header: L('إجراء', 'Action'),
                      align: 'center',
                      render: (r) => (
                        <div className="inline-flex items-center justify-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => void toggleUser(r.id, !r.is_active)}
                            className="bravo-btn bravo-btn-ghost rounded-lg border px-2 py-1 text-[10.5px] font-bold"
                          >
                            {r.is_active ? L('تعطيل', 'Disable') : L('تفعيل', 'Enable')}
                          </button>
                          <RowActionButtons
                            size="xs"
                            onEdit={() => setEditUser(r)}
                            onDelete={() => setDelSettingTarget({ kind: 'user', id: r.id, name: `${r.full_name} (${r.email})` })}
                          />
                        </div>
                      ),
                    },
                  ]}
                />
              )}
            </div>
          )}

          {/* ================================================================
              11. NETWORK & OFFLINE — الشبكة والعمل المحلي
             ================================================================ */}
          {section === 'network' && <NetworkHubPanel />}

          {/* ================================================================
              12. SECURITY & BACKUPS — الأمان والنسخ الاحتياطي
             ================================================================ */}
          {section === 'backups' && (
            <div className="space-y-4">
              {/* Security & Auto-Backup Policies (6 security_backup specs — moved cleanly here!) */}
              <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                <div className="bravo-card p-4 sm:p-5 space-y-1">
                  <div className="pb-2.5 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
                    <h3 className="text-sm font-extrabold">{L('سياسات الأمان والجلسات', 'Security & Sessions')}</h3>
                  </div>
                  {renderSpecRow('security_backup', 'sessionTtlHours')}
                  {renderSpecRow('security_backup', 'maxDevicesPerUser')}
                  {renderSpecRow('security_backup', 'preventAccountSharing')}
                  {renderSpecRow('security_backup', 'apiRateLimitPerMin', { isLast: true })}
                </div>

                <div className="bravo-card p-4 sm:p-5 space-y-1">
                  <div className="pb-2.5 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
                    <h3 className="text-sm font-extrabold">{L('النسخ الاحتياطي التلقائي والتشفير', 'Auto-Backup & Encryption')}</h3>
                  </div>
                  {renderSpecRow('security_backup', 'autoBackupFrequency')}
                  {renderSpecRow('security_backup', 'encryptBackupsAes256', { isLast: true })}
                  <div className="pt-3">
                    <button
                      type="button"
                      onClick={() => void createBackup()}
                      className="bravo-btn bravo-btn-primary w-full rounded-xl px-4 py-2.5 text-xs inline-flex items-center justify-center gap-1.5"
                    >
                      <Icon3D name="backup" className="h-4 w-4" glow={false} />
                      <span>{L('إنشاء نسخة احتياطية مشفّرة الآن', 'Create Encrypted Backup Now')}</span>
                    </button>
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex flex-wrap justify-between items-center gap-2 px-0.5">
                  <h3 className="text-sm font-extrabold">{L(`النسخ المحفوظة (${backups.length})`, `Saved Archives (${backups.length})`)}</h3>
                  <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                    {L('نسخة مستقلة لكل شركة مشفّرة بـ AES-256-GCM مع تحقق سلامة SHA-256.', 'Isolated per-company AES-256-GCM backup with SHA-256 verification.')}
                  </span>
                </div>
                <DataTable
                  rows={backups}
                  columns={[
                    { key: 'f', header: L('الملف المشفر (.enc)', 'Archive (.enc)'), render: (r) => <span className="font-num font-bold text-xs">{String(r.file_path || '').split(/[\\/]/).pop()}</span> },
                    { key: 'sz', header: L('الحجم', 'Size'), align: 'end', render: (r) => <span className="font-num">{(Number(r.size_bytes || 0) / 1024).toFixed(1)} KB</span> },
                    { key: 'sh', header: 'SHA-256', render: (r) => <span className="font-num text-[10px] opacity-65">{String(r.sha256 || '').slice(0, 18)}…</span> },
                    { key: 'rs', header: L('السبب', 'Trigger'), render: (r) => r.label || r.trigger_type || 'manual' },
                    {
                      key: 'v',
                      header: L('التحقق', 'Status'),
                      align: 'center',
                      render: (r) =>
                        r.status === 'verified' ? (
                          <span className="text-emerald-500 font-bold text-xs inline-flex items-center gap-1">
                            <Icon3D name="toast_success" className="h-3.5 w-3.5" glow={false} /> {L('موثّقة', 'Verified')}
                          </span>
                        ) : (
                          <StatusBadge status={r.status || 'pending'} />
                        ),
                    },
                    {
                      key: 'a',
                      header: L('إجراءات', 'Actions'),
                      align: 'center',
                      render: (r) => {
                        const isProtected =
                          r.id === '4212b003-d655-4faf-96f2-c9b471a7fa82' ||
                          String(r.file_path || '').includes('1796609483908-4212b0');
                        return (
                          <div className="inline-flex items-center justify-center gap-1.5">
                            <button type="button" onClick={() => void verifyBackup(r.id)} className="bravo-btn bravo-btn-success rounded-lg px-2.5 py-1 text-[10.5px]">
                              {L('تحقق', 'Verify')}
                            </button>
                            {!isProtected && (
                              <RowActionButtons
                                size="xs"
                                onDelete={() =>
                                  setDelSettingTarget({
                                    kind: 'backup',
                                    id: r.id,
                                    name: String(r.file_path || '').split(/[\\/]/).pop() || r.id,
                                  })
                                }
                              />
                            )}
                          </div>
                        );
                      },
                    },
                  ]}
                />
              </div>
            </div>
          )}

          {/* ================================================================
              13. LOGS & AUDIT — السجل والتدقيق + Factory Reset
             ================================================================ */}
          {section === 'audit' && (
            <div className="space-y-4">
              <SegmentedTabs
                layoutId="settings-audit-subtabs"
                value={auditTab}
                onChange={(v) => setAuditTab(v as 'changelog' | 'audit')}
                options={[
                  { id: 'changelog', label: L(`تغييرات الإعدادات (${changelog.length})`, `Settings Changelog (${changelog.length})`) },
                  { id: 'audit', label: L(`سجل التدقيق الشامل (${auditLogs.length})`, `Audit Log (${auditLogs.length})`) },
                ]}
              />

              {auditTab === 'changelog' ? (
                changelog.length === 0 ? (
                  <div className="bravo-card p-8 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                    {L('لا توجد تغييرات مسجّلة على الإعدادات بعد.', 'No settings changes logged yet.')}
                  </div>
                ) : (
                  <div className="bravo-card p-4 space-y-2 text-xs">
                    {changelog.slice(0, 40).map((c, i) => {
                      const sKey = c.key || c.setting_key || '';
                      const fullKey = `${c.engine}.${sKey}`;
                      const home = SPEC_HOME_SECTION[fullKey];
                      const sp = specByKey.get(fullKey);
                      return (
                        <div
                          key={`${fullKey}-${i}`}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-xl px-3 py-2"
                          style={{ background: 'var(--bg-elevated)' }}
                        >
                          <div className="min-w-0 space-y-0.5">
                            <div className="font-extrabold">
                              {sp ? (locale === 'ar' ? sp.labelAr : sp.labelEn) : fullKey}
                              {home && (
                                <span className="bravo-code-chip ms-2 text-[9.5px]">
                                  {SECTION_MAP[home].shortAr}
                                </span>
                              )}
                            </div>
                            <div className="font-num text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                              {c.old_value_json} → <strong style={{ color: 'var(--accent-bright)' }}>{c.new_value_json}</strong>
                            </div>
                          </div>
                          <div className="text-end shrink-0 text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
                            <div className="font-bold">{c.changed_by}</div>
                            {c.changed_at && <div className="font-num">{String(c.changed_at).slice(0, 16).replace('T', ' ')}</div>}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )
              ) : (
                <DataTable
                  rows={auditLogs}
                  columns={[
                    { key: 'dt', header: L('الوقت', 'Time'), render: (r) => <span className="font-num text-[11px]">{String(r.created_at).slice(0, 19).replace('T', ' ')}</span> },
                    {
                      key: 'ac',
                      header: L('المستخدم / الوحدة', 'User / Module'),
                      render: (r) => (
                        <div>
                          <div className="font-bold">{r.user_email}</div>
                          <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>{r.module}</div>
                        </div>
                      ),
                    },
                    { key: 'at', header: L('العملية', 'Action'), render: (r) => <span className="font-num font-bold" style={{ color: 'var(--accent-bright)' }}>{r.action}</span> },
                    { key: 'en', header: L('الكيان', 'Entity'), render: (r) => <span className="font-num text-[11px]">{r.entity_type} · {String(r.entity_id || '').slice(0, 14)}</span> },
                  ]}
                />
              )}

              {/* Safe Global Reset Zone */}
              <div
                className="bravo-card p-4 flex flex-wrap items-center justify-between gap-3 border"
                style={{ borderColor: 'rgba(225, 29, 72, 0.35)' }}
              >
                <div className="space-y-0.5 text-xs">
                  <div className="font-extrabold text-rose-500">{L('استعادة جميع الإعدادات الافتراضية', 'Reset All Settings to Defaults')}</div>
                  <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                    {L('يعيد كل إعدادات الشكل والحركة واللغة والأرقام والتشغيل والأمان للقيم القياسية دون حذف بيانات الشركة.', 'Resets all preferences without deleting business records or backups.')}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setResetAllOpen(true)}
                  className="bravo-btn bravo-btn-danger rounded-xl px-4 py-2 text-xs inline-flex items-center gap-1.5 shrink-0"
                >
                  <Icon3D name="reset" size="xs" glow={false} />
                  <span>{L('استعادة الكل', 'Reset All')}</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Create User Modal */}
      <Modal
        open={userOpen}
        onClose={() => setUserOpen(false)}
        title={L('إنشاء مستخدم مستقل جديد', 'Create New User')}
        subtitle={L('تعيين حساب دخول وصلاحية RBAC وتخصيص مقعد بالترخيص', 'Assign credentials, RBAC role, and a licensed seat')}
        icon={<Icon3D name="settings" className="h-5 w-5" glow={false} />}
        maxWidth="max-w-md"
      >
        <form onSubmit={createUser} className="space-y-3.5 text-xs">
          <div>
            <label className="bravo-field-label"><span>{L('الاسم الكامل', 'Full Name')}</span></label>
            <input required placeholder={L('الاسم الثلاثي', 'Full name')} value={uForm.fullName} onChange={(e) => setUForm({ ...uForm, fullName: e.target.value })} className="bravo-input w-full px-3 py-2" />
          </div>
          <div>
            <label className="bravo-field-label"><span>{L('البريد الإلكتروني', 'Email')}</span></label>
            <input type="email" dir="ltr" required placeholder="user@company.com" value={uForm.email} onChange={(e) => setUForm({ ...uForm, email: e.target.value })} className="bravo-input w-full px-3 py-2" />
          </div>
          <div>
            <label className="bravo-field-label"><span>{L('كلمة المرور', 'Password')}</span></label>
            <input type="password" dir="ltr" required minLength={8} placeholder={L('8+ أحرف وأرقام', '8+ characters')} value={uForm.password} onChange={(e) => setUForm({ ...uForm, password: e.target.value })} className="bravo-input w-full px-3 py-2" />
          </div>
          <div>
            <label className="bravo-field-label"><span>{L('الدور والصلاحية (RBAC)', 'Role (RBAC)')}</span></label>
            <BravoSelect value={uForm.roleCode} onChange={(e) => setUForm({ ...uForm, roleCode: e.target.value })} className="bravo-input w-full px-3 py-2">
              {usersData?.roles.map((r) => (
                <option key={r.code} value={r.code}>{r.name_ar} ({r.code})</option>
              ))}
            </BravoSelect>
          </div>
          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-3 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
            <button type="button" onClick={() => setUserOpen(false)} className="bravo-btn bravo-btn-ghost w-full sm:w-auto rounded-xl px-4 py-2 font-bold">{L('إلغاء', 'Cancel')}</button>
            <button type="submit" className="bravo-btn bravo-btn-primary w-full sm:w-auto rounded-xl px-5 py-2">{L('إنشاء وتخصيص مقعد', 'Create User')}</button>
          </div>
        </form>
      </Modal>

      {/* Edit User Modal */}
      <QuickEditModal
        open={Boolean(editUser)}
        onClose={() => setEditUser(null)}
        title={`${L('تعديل المستخدم:', 'Edit User:')} ${editUser?.full_name || ''}`}
        initialValues={{
          fullName: editUser?.full_name || '',
          email: editUser?.email || '',
          roleCode: editUser?.role_code || 'employee',
          password: '',
          isActive: editUser?.is_active ?? true,
        }}
        fields={[
          { key: 'fullName', label: L('الاسم الكامل', 'Full Name'), required: true },
          { key: 'email', label: L('البريد الإلكتروني', 'Email'), required: true },
          {
            key: 'roleCode',
            label: L('الدور والصلاحية (RBAC)', 'Role'),
            type: 'select',
            options: (usersData?.roles || []).map((r) => ({ value: r.code, label: `${r.name_ar} (${r.code})` })),
          },
          { key: 'password', label: L('كلمة مرور جديدة (اختياري)', 'New Password (optional)'), type: 'password', placeholder: L('اتركها فارغة دون تغيير', 'Leave blank to keep') },
          { key: 'isActive', label: L('الحساب نشط', 'Active'), type: 'checkbox', fullWidth: true },
        ]}
        onSave={async (v) => {
          if (!editUser) return;
          try {
            await apiFetch('/api/v1/users', { method: 'PATCH', body: JSON.stringify({ entity: 'user', id: editUser.id, ...v }) });
            toast(L('تم تحديث بيانات المستخدم بنجاح', 'User updated'), 'success');
            await loadOthers();
          } catch (e) {
            toast(e instanceof Error ? e.message : 'Error', 'error');
            throw e;
          }
        }}
      />

      {/* Confirm Delete User / Backup */}
      <ConfirmDeleteModal
        open={Boolean(delSettingTarget)}
        onClose={() => setDelSettingTarget(null)}
        itemName={delSettingTarget?.name}
        onConfirm={async () => {
          if (!delSettingTarget) return;
          try {
            if (delSettingTarget.kind === 'user') {
              await apiFetch(`/api/v1/users?entity=user&id=${encodeURIComponent(delSettingTarget.id)}`, { method: 'DELETE' });
              toast(L('تم حذف المستخدم بنجاح', 'User deleted'), 'success');
            } else {
              await apiFetch(`/api/v1/backups?id=${encodeURIComponent(delSettingTarget.id)}`, { method: 'DELETE' });
              toast(L('تم حذف النسخة الاحتياطية بنجاح', 'Backup deleted'), 'success');
            }
            setDelSettingTarget(null);
            await loadOthers();
          } catch (e) {
            toast(e instanceof Error ? e.message : 'Error', 'error');
          }
        }}
      />

      {/* Confirm Global Settings Reset Modal (destructive #e11d48 accent) */}
      <Modal
        open={resetAllOpen}
        onClose={() => setResetAllOpen(false)}
        title={L('تأكيد استعادة كل الإعدادات الافتراضية', 'Confirm Full Settings Reset')}
        subtitle={L('لن تتأثر بيانات التركيبات أو المخزون أو الفواتير أو النسخ الاحتياطية', 'Business records and backups will not be affected')}
        accent="#e11d48"
        icon={<Icon3D name="reset" className="h-5 w-5" glow={false} />}
        maxWidth="max-w-md"
      >
        <div className="space-y-4 text-xs">
          <p className="leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
            {L(
              'سيتم إعادة جميع إعدادات الثيمات والألوان والتخطيط والحركات واللغة والخط والأرقام وشارات العملات والتشغيل والأمان إلى قيمها القياسية.',
              'All theme, layout, motion, language, font, numeral, currency badge, workflow, and security preferences will be reset to defaults.'
            )}
          </p>
          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-3 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
            <button type="button" onClick={() => setResetAllOpen(false)} className="bravo-btn bravo-btn-ghost w-full sm:w-auto rounded-xl px-4 py-2 font-bold">
              {L('إلغاء', 'Cancel')}
            </button>
            <button
              type="button"
              onClick={async () => {
                setResetAllOpen(false);
                resetNumeralPolicy();
                resetCurrencyPolicy();
                setSectionTheming(true);
                await resetEngines(undefined, L('تمت استعادة جميع الإعدادات الافتراضية بنجاح', 'All settings reset to defaults'));
              }}
              className="bravo-btn bravo-btn-danger w-full sm:w-auto rounded-xl px-5 py-2 font-extrabold"
            >
              {L('نعم، استعادة الكل', 'Yes, Reset All')}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
