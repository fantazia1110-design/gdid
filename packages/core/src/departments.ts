export type IndustrialDepartmentCode = 'detergents' | 'cosmetics' | 'perfumes';
export type SectionIdentityCode = IndustrialDepartmentCode | 'inventory' | 'manufacturing' | 'accounting';

export interface DepartmentIdentity {
  code: IndustrialDepartmentCode;
  nameAr: string;
  nameEn: string;
  nameFr: string;
  descriptionAr: string;
  descriptionEn: string;
  primaryColor: string;
  accentColor: string;
  glowRgba: string;
  badgeBg: string;
  iconName: 'Droplets' | 'Sparkles' | 'Flame';
  heroImage: string;
  defaultSubcategories: { code: string; nameAr: string; nameEn: string; nameFr: string }[];
}

export const INDUSTRIAL_DEPARTMENTS: Record<IndustrialDepartmentCode, DepartmentIdentity> = {
  detergents: {
    code: 'detergents',
    nameAr: 'قسم المنظفات',
    nameEn: 'Detergents Division',
    nameFr: 'Détergents',
    descriptionAr: 'المنظفات المنزلية والصناعية والمطهرات والمعقمات ومزيلات الدهون ومساحيق الغسيل',
    descriptionEn: 'Household & industrial cleaners, disinfectants, sanitizers, degreasers, and laundry care',
    primaryColor: '#2563EB',
    accentColor: '#38BDF8',
    glowRgba: 'rgba(56, 189, 248, 0.25)',
    badgeBg: 'rgba(37, 99, 235, 0.18)',
    iconName: 'Droplets',
    heroImage: '/images/dept-detergents.jpg',
    defaultSubcategories: [
      { code: 'dish_liquid', nameAr: 'سائل الأطباق', nameEn: 'Dishwashing Liquid', nameFr: 'Liquide vaisselle' },
      { code: 'liquid_soap', nameAr: 'الصابون السائل', nameEn: 'Liquid Soap', nameFr: 'Savon liquide' },
      { code: 'shampoo_det', nameAr: 'الشامبو', nameEn: 'Shampoo', nameFr: 'Shampooing' },
      { code: 'floor_cleaner', nameAr: 'منظفات الأرضيات', nameEn: 'Floor Cleaners', nameFr: 'Nettoyants sols' },
      { code: 'glass_cleaner', nameAr: 'منظفات الزجاج', nameEn: 'Glass Cleaners', nameFr: 'Nettoyants vitres' },
      { code: 'bathroom_cleaner', nameAr: 'منظفات الحمامات', nameEn: 'Bathroom Cleaners', nameFr: 'Nettoyants sanitaires' },
      { code: 'disinfectants', nameAr: 'المطهرات', nameEn: 'Disinfectants', nameFr: 'Désinfectants' },
      { code: 'sanitizers', nameAr: 'المعقمات', nameEn: 'Sanitizers', nameFr: 'Solutions hydroalcooliques' },
      { code: 'degreasers', nameAr: 'مزيلات الدهون', nameEn: 'Degreasers', nameFr: 'Dégraissants' },
      { code: 'washing_powder', nameAr: 'مساحيق الغسيل', nameEn: 'Washing Powders', nameFr: 'Lessives en poudre' },
      { code: 'softeners', nameAr: 'المنعمات', nameEn: 'Fabric Softeners', nameFr: 'Assouplissants' },
      { code: 'industrial_cleaners', nameAr: 'المنظفات الصناعية', nameEn: 'Industrial Cleaners', nameFr: 'Nettoyants industriels' },
    ],
  },
  cosmetics: {
    code: 'cosmetics',
    nameAr: 'قسم مستحضرات التجميل',
    nameEn: 'Cosmetics Division',
    nameFr: 'Cosmétiques',
    descriptionAr: 'كريمات البشرة والشعر واللوشن والسيروم والزيوت ومنتجات العناية والتجميل الملون',
    descriptionEn: 'Skincare creams, haircare, lotions, serums, botanical oils, and color cosmetics',
    primaryColor: '#9333EA',
    accentColor: '#C084FC',
    glowRgba: 'rgba(192, 132, 252, 0.25)',
    badgeBg: 'rgba(147, 51, 234, 0.18)',
    iconName: 'Sparkles',
    heroImage: '/images/dept-cosmetics.jpg',
    defaultSubcategories: [
      { code: 'skin_creams', nameAr: 'كريمات البشرة', nameEn: 'Skin Creams', nameFr: 'Crèmes visage' },
      { code: 'hair_creams', nameAr: 'كريمات الشعر', nameEn: 'Hair Creams', nameFr: 'Crèmes capillaires' },
      { code: 'lotions', nameAr: 'اللوشن', nameEn: 'Lotions', nameFr: 'Lotions' },
      { code: 'serums', nameAr: 'السيروم', nameEn: 'Serums', nameFr: 'Sérums' },
      { code: 'oils', nameAr: 'الزيوت', nameEn: 'Beauty Oils', nameFr: 'Huiles' },
      { code: 'shampoo_conditioner', nameAr: 'الشامبو والبلسم', nameEn: 'Shampoo & Conditioner', nameFr: 'Shampooing & Après-shampooing' },
      { code: 'care_products', nameAr: 'منتجات العناية', nameEn: 'Care Products', nameFr: 'Produits de soin' },
      { code: 'color_cosmetics', nameAr: 'مستحضرات التجميل الملونة', nameEn: 'Color Cosmetics', nameFr: 'Maquillage' },
      { code: 'personal_care', nameAr: 'منتجات العناية الشخصية', nameEn: 'Personal Care', nameFr: 'Soins personnels' },
    ],
  },
  perfumes: {
    code: 'perfumes',
    nameAr: 'قسم العطور',
    nameEn: 'Perfumes Division',
    nameFr: 'Parfums',
    descriptionAr: 'العطور الزيتية والكحولية والبرفانات ومعطرات الجو والجسم والمفروشات والبخور والزيوت العطرية',
    descriptionEn: 'Oil & alcohol perfumes, Eau de Parfum, air/body/linen mists, incense, and fragrance oils',
    primaryColor: '#D97706',
    accentColor: '#F5C451',
    glowRgba: 'rgba(245, 196, 81, 0.25)',
    badgeBg: 'rgba(217, 119, 6, 0.18)',
    iconName: 'Flame',
    heroImage: '/images/dept-perfumes.jpg',
    defaultSubcategories: [
      { code: 'oil_perfumes', nameAr: 'العطور الزيتية', nameEn: 'Oil Perfumes', nameFr: 'Huiles parfumées' },
      { code: 'alcohol_perfumes', nameAr: 'العطور الكحولية', nameEn: 'Alcohol Perfumes', nameFr: 'Parfums alcooliques' },
      { code: 'eau_de_parfum', nameAr: 'البرفانات', nameEn: 'Fine Perfumes (EDP)', nameFr: 'Eau de Parfum' },
      { code: 'air_fresheners', nameAr: 'معطرات الجو', nameEn: 'Air Fresheners', nameFr: 'Désodorisants' },
      { code: 'body_mists', nameAr: 'معطرات الجسم', nameEn: 'Body Mists', nameFr: 'Brumes corporelles' },
      { code: 'linen_sprays', nameAr: 'معطرات المفروشات', nameEn: 'Linen Sprays', nameFr: 'Parfums de linge' },
      { code: 'incense_bakhoor', nameAr: 'البخور', nameEn: 'Bakhoor & Incense', nameFr: 'Encens & Bakhour' },
      { code: 'fragrance_oils', nameAr: 'الزيوت العطرية', nameEn: 'Essential & Fragrance Oils', nameFr: 'Huiles essentielles' },
    ],
  },
};

export const SECTION_COLORS: Record<SectionIdentityCode, { primary: string; accent: string; labelAr: string; labelEn: string }> = {
  detergents: { primary: '#2563EB', accent: '#38BDF8', labelAr: 'المنظفات', labelEn: 'Detergents' },
  cosmetics: { primary: '#9333EA', accent: '#C084FC', labelAr: 'مستحضرات التجميل', labelEn: 'Cosmetics' },
  perfumes: { primary: '#D97706', accent: '#F5C451', labelAr: 'العطور', labelEn: 'Perfumes' },
  inventory: { primary: '#059669', accent: '#34D399', labelAr: 'المخازن', labelEn: 'Inventory' },
  manufacturing: { primary: '#E11D48', accent: '#FB7185', labelAr: 'التصنيع', labelEn: 'Manufacturing' },
  accounting: { primary: '#1E3A8A', accent: '#60A5FA', labelAr: 'الحسابات', labelEn: 'Accounting' },
};

export type FormulationQualityTier = 'vip' | 'medium' | 'economy';

export interface FormulationQualityTierMeta {
  code: FormulationQualityTier;
  rank: number;
  labelAr: string;
  shortAr: string;
  labelEn: string;
  shortEn: string;
  labelFr: string;
  shortFr: string;
  taglineAr: string;
  taglineEn: string;
  targetMarginHint: string;
  badgeHex: string;
  badgeBrightHex: string;
  badgeGradient: string;
  borderHex: string;
  glowRgba: string;
}

export const FORMULATION_QUALITY_TIERS: Record<FormulationQualityTier, FormulationQualityTierMeta> = {
  vip: {
    code: 'vip',
    rank: 3,
    labelAr: 'جودة عالية VIP',
    shortAr: 'عالية VIP',
    labelEn: 'High Quality · VIP',
    shortEn: 'VIP High',
    labelFr: 'Haute Qualité · VIP',
    shortFr: 'VIP',
    taglineAr: 'تركيز فائق للمواد الفعّالة والعطرية · خامات أولى مستوردة · فئة فاخرة وتصدير',
    taglineEn: 'Maximum active/oil concentration · First-grade materials · Luxury & export',
    targetMarginHint: '45%–70%',
    badgeHex: '#d97706',
    badgeBrightHex: '#fde68a',
    badgeGradient: 'linear-gradient(135deg, #f59e0b 0%, #b45309 55%, #78350f 100%)',
    borderHex: 'rgba(253, 230, 138, 0.58)',
    glowRgba: 'rgba(245, 158, 11, 0.36)',
  },
  medium: {
    code: 'medium',
    rank: 2,
    labelAr: 'جودة متوسطة قياسية',
    shortAr: 'متوسطة',
    labelEn: 'Medium · Standard',
    shortEn: 'Medium',
    labelFr: 'Qualité Moyenne',
    shortFr: 'Moyenne',
    taglineAr: 'توازن مثالي بين الأداء والتكلفة · الاستخدام اليومي والسوبرماركت والصيدليات',
    taglineEn: 'Balanced performance & cost · Everyday retail & pharmacy standard',
    targetMarginHint: '30%–45%',
    badgeHex: '#0284c7',
    badgeBrightHex: '#bae6fd',
    badgeGradient: 'linear-gradient(135deg, #0ea5e9 0%, #0369a1 55%, #0c4a6e 100%)',
    borderHex: 'rgba(125, 211, 252, 0.52)',
    glowRgba: 'rgba(14, 165, 233, 0.32)',
  },
  economy: {
    code: 'economy',
    rank: 1,
    labelAr: 'جودة شعبية تجارية',
    shortAr: 'شعبية تجارية',
    labelEn: 'Commercial · Economy',
    shortEn: 'Commercial',
    labelFr: 'Commerciale / Éco',
    shortFr: 'Commerciale',
    taglineAr: 'تكلفة اقتصادية تنافسية · الجملة والأسواق الشعبية والتوزيع الكثيف',
    taglineEn: 'Competitive economy cost · Wholesale, high-volume & mass commercial market',
    targetMarginHint: '18%–30%',
    badgeHex: '#059669',
    badgeBrightHex: '#a7f3d0',
    badgeGradient: 'linear-gradient(135deg, #10b981 0%, #047857 55%, #064e3b 100%)',
    borderHex: 'rgba(110, 231, 183, 0.52)',
    glowRgba: 'rgba(16, 185, 129, 0.30)',
  },
};

export const FORMULATION_QUALITY_TIER_LIST: FormulationQualityTierMeta[] = [
  FORMULATION_QUALITY_TIERS.vip,
  FORMULATION_QUALITY_TIERS.medium,
  FORMULATION_QUALITY_TIERS.economy,
];

export function normalizeQualityTier(value?: string | null): FormulationQualityTier {
  const v = String(value ?? '').trim().toLowerCase();
  if (v === 'vip' || v === 'high' || v === 'luxury' || v === 'premium') return 'vip';
  if (v === 'economy' || v === 'commercial' || v === 'popular' || v === 'eco' || v === 'low') return 'economy';
  return 'medium';
}

export function getQualityTierLabel(
  tier?: string | null,
  locale: 'ar' | 'en' | 'fr' = 'ar',
  compact = false
): string {
  const meta = FORMULATION_QUALITY_TIERS[normalizeQualityTier(tier)];
  if (locale === 'en') return compact ? meta.shortEn : meta.labelEn;
  if (locale === 'fr') return compact ? meta.shortFr : meta.labelFr;
  return compact ? meta.shortAr : meta.labelAr;
}
