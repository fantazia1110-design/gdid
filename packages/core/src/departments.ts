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
      { code: 'laundry_gel', nameAr: 'جل غسيل الملابس', nameEn: 'Laundry Liquid Gel', nameFr: 'Lessive liquide' },
      { code: 'washing_powder', nameAr: 'مساحيق الغسيل', nameEn: 'Washing Powders', nameFr: 'Lessives en poudre' },
      { code: 'black_abaya_wash', nameAr: 'شامبو الملابس السوداء والعبايات', nameEn: 'Black & Abaya Wash', nameFr: 'Lessive vêtements noirs' },
      { code: 'softeners', nameAr: 'منعم ومعطر الملابس', nameEn: 'Fabric Softeners', nameFr: 'Assouplissants' },
      { code: 'bleach_clorox', nameAr: 'مبيضات وكلور (أبيض وألوان)', nameEn: 'Bleach & Clorox', nameFr: 'Eau de javel' },
      { code: 'stain_removers', nameAr: 'مزيلات البقع', nameEn: 'Stain Removers', nameFr: 'Détachants' },
      { code: 'floor_cleaner', nameAr: 'منظفات الأرضيات', nameEn: 'Floor Cleaners', nameFr: 'Nettoyants sols' },
      { code: 'bathroom_cleaner', nameAr: 'منظفات الحمامات', nameEn: 'Bathroom Cleaners', nameFr: 'Nettoyants sanitaires' },
      { code: 'kitchen_cleaners', nameAr: 'منظفات المطابخ والأفران', nameEn: 'Kitchen & Oven Cleaners', nameFr: 'Nettoyants cuisine' },
      { code: 'glass_cleaner', nameAr: 'منظفات الزجاج والأسطح', nameEn: 'Glass Cleaners', nameFr: 'Nettoyants vitres' },
      { code: 'degreasers', nameAr: 'مزيلات الدهون', nameEn: 'Degreasers', nameFr: 'Dégraissants' },
      { code: 'multi_purpose_cleaner', nameAr: 'منظف متعدد الأغراض', nameEn: 'Multi-Purpose Cleaner', nameFr: 'Nettoyant multi-usages' },
      { code: 'liquid_soap', nameAr: 'الصابون السائل', nameEn: 'Liquid Soap', nameFr: 'Savon liquide' },
      { code: 'hand_wash_foam', nameAr: 'صابون اليدين (سائل وفوم)', nameEn: 'Hand Wash & Foam', nameFr: 'Savon mains' },
      { code: 'shampoo_det', nameAr: 'شامبو السجاد والأقمشة', nameEn: 'Carpet & Fabric Shampoo', nameFr: 'Shampooing tapis & tissus' },
      { code: 'disinfectants', nameAr: 'المطهرات', nameEn: 'Disinfectants', nameFr: 'Désinfectants' },
      { code: 'sanitizers', nameAr: 'المعقمات', nameEn: 'Sanitizers', nameFr: 'Solutions hydroalcooliques' },
      { code: 'carpet_upholstery', nameAr: 'منظفات السجاد والمفروشات', nameEn: 'Carpet & Upholstery Cleaners', nameFr: 'Nettoyants tapis' },
      { code: 'wood_furniture_polish', nameAr: 'ملمّع الخشب والأثاث', nameEn: 'Wood & Furniture Polish', nameFr: 'Cire meubles et bois' },
      { code: 'metal_stainless_polish', nameAr: 'ملمّع المعادن والاستانلس', nameEn: 'Metal & Stainless Polish', nameFr: 'Nettoyant inox' },
      { code: 'car_care_wash', nameAr: 'شامبو ومنظفات السيارات', nameEn: 'Car Wash & Care', nameFr: 'Entretien auto' },
      { code: 'drain_openers', nameAr: 'مسلّكات البالوعات والمواسير', nameEn: 'Drain Openers', nameFr: 'Déboucheurs' },
      { code: 'hotel_hospital_cleaners', nameAr: 'منظفات الفنادق والمستشفيات', nameEn: 'Hotel & Hospital Cleaners', nameFr: 'Hygiène hôtels & hôpitaux' },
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
      { code: 'skin_creams', nameAr: 'كريمات البشرة والترطيب', nameEn: 'Skin Creams', nameFr: 'Crèmes visage' },
      { code: 'serums', nameAr: 'السيروم والأمبولات', nameEn: 'Serums & Ampoules', nameFr: 'Sérums' },
      { code: 'face_wash_cleanser', nameAr: 'غسول الوجه والمنظفات', nameEn: 'Face Wash & Cleansers', nameFr: 'Nettoyants visage' },
      { code: 'toner_micellar', nameAr: 'تونر وماء ميسيلار', nameEn: 'Toners & Micellar Water', nameFr: 'Toniques & Eau micellaire' },
      { code: 'sunscreen', nameAr: 'واقي شمس (صن بلوك)', nameEn: 'Sunscreen / Sun Care', nameFr: 'Protection solaire' },
      { code: 'whitening_brightening', nameAr: 'كريمات التفتيح وتوحيد اللون', nameEn: 'Brightening & Whitening', nameFr: 'Soins éclaircissants' },
      { code: 'anti_aging', nameAr: 'مضادات التجاعيد والشيخوخة', nameEn: 'Anti-Aging Care', nameFr: 'Soins anti-âge' },
      { code: 'face_masks_scrubs', nameAr: 'ماسكات ومقشرات البشرة', nameEn: 'Face Masks & Scrubs', nameFr: 'Masques & Gommages' },
      { code: 'eye_care', nameAr: 'العناية بمحيط العين', nameEn: 'Eye Contour Care', nameFr: 'Contour des yeux' },
      { code: 'lip_care', nameAr: 'العناية بالشفاه', nameEn: 'Lip Care', nameFr: 'Soins des lèvres' },
      { code: 'shampoo_conditioner', nameAr: 'الشامبو والبلسم', nameEn: 'Shampoo & Conditioner', nameFr: 'Shampooing & Après-shampooing' },
      { code: 'hair_creams', nameAr: 'كريمات الشعر', nameEn: 'Hair Creams', nameFr: 'Crèmes capillaires' },
      { code: 'hair_masks_bath', nameAr: 'حمام كريم وماسكات الشعر', nameEn: 'Hair Masks & Cream Bath', nameFr: 'Masques capillaires' },
      { code: 'hair_serums_sprays', nameAr: 'سيروم وبخاخات الشعر', nameEn: 'Hair Serums & Sprays', nameFr: 'Sérums capillaires' },
      { code: 'hair_loss_care', nameAr: 'علاج تساقط وتكثيف الشعر', nameEn: 'Anti-Hair Loss Care', nameFr: 'Soins anti-chute' },
      { code: 'oils', nameAr: 'الزيوت التجميلية والطبيعية', nameEn: 'Beauty Oils', nameFr: 'Huiles' },
      { code: 'lotions', nameAr: 'لوشن الجسم', nameEn: 'Body Lotions', nameFr: 'Lotions' },
      { code: 'body_butter_scrub', nameAr: 'زبدة ومقشرات الجسم', nameEn: 'Body Butter & Scrubs', nameFr: 'Beurres & Gommages corps' },
      { code: 'shower_gel', nameAr: 'شاور جل وسائل استحمام', nameEn: 'Shower Gel & Body Wash', nameFr: 'Gels douche' },
      { code: 'deodorant', nameAr: 'مزيل عرق', nameEn: 'Deodorants', nameFr: 'Déodorants' },
      { code: 'hand_foot_care', nameAr: 'العناية باليدين والقدمين', nameEn: 'Hand & Foot Care', nameFr: 'Soins mains & pieds' },
      { code: 'intimate_wash', nameAr: 'غسول العناية الحميمة', nameEn: 'Intimate Care Wash', nameFr: 'Hygiène intime' },
      { code: 'baby_care', nameAr: 'العناية بالأطفال (بيبي كير)', nameEn: 'Baby Care', nameFr: 'Soins bébé' },
      { code: 'men_grooming', nameAr: 'العناية للرجال (الحلاقة واللحية)', nameEn: "Men's Grooming", nameFr: 'Soins homme' },
      { code: 'color_cosmetics', nameAr: 'مكياج ومستحضرات تجميل ملونة', nameEn: 'Color Cosmetics', nameFr: 'Maquillage' },
      { code: 'care_products', nameAr: 'منتجات العناية العامة', nameEn: 'Care Products', nameFr: 'Produits de soin' },
      { code: 'personal_care', nameAr: 'منتجات العناية الشخصية', nameEn: 'Personal Care', nameFr: 'Soins personnels' },
    ],
  },
  perfumes: {
    code: 'perfumes',
    nameAr: 'قسم العطور',
    nameEn: 'Perfumes Division',
    nameFr: 'Parfums',
    descriptionAr: 'العطور الحريمي والرجالي والشرقية والفرنسية ومعطرات الجو والجسم والمفروشات والبخور والزيوت العطرية',
    descriptionEn: 'Women, men & unisex perfumes, oriental oud, French EDP, body/air/linen mists, incense, and fragrance oils',
    primaryColor: '#D97706',
    accentColor: '#F5C451',
    glowRgba: 'rgba(245, 196, 81, 0.25)',
    badgeBg: 'rgba(217, 119, 6, 0.18)',
    iconName: 'Flame',
    heroImage: '/images/dept-perfumes.jpg',
    defaultSubcategories: [
      { code: 'women_perfumes', nameAr: 'عطور حريمي', nameEn: "Women's Perfumes", nameFr: 'Parfums femme' },
      { code: 'men_perfumes', nameAr: 'عطور رجالي', nameEn: "Men's Perfumes", nameFr: 'Parfums homme' },
      { code: 'unisex_perfumes', nameAr: 'عطور للجنسين (يونيسكس)', nameEn: 'Unisex Perfumes', nameFr: 'Parfums mixtes' },
      { code: 'oriental_oud', nameAr: 'عطور شرقية وعود', nameEn: 'Oriental & Oud Perfumes', nameFr: 'Parfums orientaux & Oud' },
      { code: 'french_perfumes', nameAr: 'عطور فرنسية', nameEn: 'French Perfumes', nameFr: 'Parfums français' },
      { code: 'niche_perfumes', nameAr: 'عطور نيش فاخرة', nameEn: 'Niche Luxury Perfumes', nameFr: 'Parfums de niche' },
      { code: 'kids_perfumes', nameAr: 'عطور أطفال', nameEn: 'Kids Perfumes', nameFr: 'Parfums enfant' },
      { code: 'eau_de_parfum', nameAr: 'برفانات (أو دو بارفان EDP)', nameEn: 'Fine Perfumes (EDP)', nameFr: 'Eau de Parfum' },
      { code: 'extrait_parfum', nameAr: 'إكستريت دي بارفان (تركيز عالي)', nameEn: 'Extrait de Parfum', nameFr: 'Extrait de Parfum' },
      { code: 'eau_de_toilette', nameAr: 'أو دو تواليت (EDT)', nameEn: 'Eau de Toilette (EDT)', nameFr: 'Eau de Toilette' },
      { code: 'oil_perfumes', nameAr: 'عطور زيتية (خالية من الكحول)', nameEn: 'Oil Perfumes', nameFr: 'Huiles parfumées' },
      { code: 'alcohol_perfumes', nameAr: 'عطور كحولية', nameEn: 'Alcohol Perfumes', nameFr: 'Parfums alcooliques' },
      { code: 'musk_taher', nameAr: 'مسك الطهارة والمسك الأبيض', nameEn: 'White Musk & Tahara', nameFr: 'Musc blanc' },
      { code: 'mukhammariya', nameAr: 'مخمرية وكريم معطر', nameEn: 'Mukhammariya & Scented Balm', nameFr: 'Baume parfumé' },
      { code: 'body_mists', nameAr: 'معطرات الجسم (بادي ميست / سبلاش)', nameEn: 'Body Mists', nameFr: 'Brumes corporelles' },
      { code: 'hair_mists', nameAr: 'معطرات الشعر (هير ميست)', nameEn: 'Hair Mists', nameFr: 'Brumes cheveux' },
      { code: 'air_fresheners', nameAr: 'معطرات الجو', nameEn: 'Air Fresheners', nameFr: 'Désodorisants' },
      { code: 'linen_sprays', nameAr: 'معطرات المفروشات والملابس', nameEn: 'Linen Sprays', nameFr: 'Parfums de linge' },
      { code: 'car_fresheners', nameAr: 'معطرات السيارات', nameEn: 'Car Fresheners', nameFr: 'Parfums voiture' },
      { code: 'reed_diffusers', nameAr: 'فواحات أعواد وزيوت فواحة', nameEn: 'Reed Diffusers', nameFr: 'Diffuseurs à tiges' },
      { code: 'incense_bakhoor', nameAr: 'البخور والعود', nameEn: 'Bakhoor & Incense', nameFr: 'Encens & Bakhour' },
      { code: 'fragrance_oils', nameAr: 'الزيوت العطرية المركزة', nameEn: 'Essential & Fragrance Oils', nameFr: 'Huiles essentielles' },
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
