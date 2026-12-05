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
    heroImage: '/images/dept-detergents.png',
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
    heroImage: '/images/dept-cosmetics.png',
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
    heroImage: '/images/dept-perfumes.png',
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
