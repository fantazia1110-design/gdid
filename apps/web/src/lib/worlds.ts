import type { Icon3DName } from '@/components/Icons3D';
import { assetUrl } from './static-preview';

export type IndustrialWorld = 'detergents' | 'cosmetics' | 'perfumes';

export interface WorldConfig {
  id: IndustrialWorld;
  num: string;
  costCenter: string;
  icon: Icon3DName;
  img: string;
  hex: string;
  hexBright: string;
  hexDeep: string;
  contrast: string;
  gradient: string;
  glow: string;
  nameAr: string;
  nameEn: string;
  nameFr: string;
  shortAr: string;
  shortEn: string;
  shortFr: string;
  worldTitleAr: string;
  worldTitleEn: string;
  worldTitleFr: string;
  tagAr: string;
  tagEn: string;
  descAr: string;
  descEn: string;
  highlightsAr: string[];
  highlightsEn: string[];
}

export const WORLD_LIST: WorldConfig[] = [
  {
    id: 'detergents',
    num: '01',
    costCenter: 'CC-DET',
    icon: 'detergents',
    img: assetUrl('/images/dept-detergents.png'),
    hex: '#0284c7',
    hexBright: '#7dd3fc',
    hexDeep: '#0369a1',
    contrast: '#ffffff',
    gradient: 'linear-gradient(135deg, #0ea5e9 0%, #0284c7 52%, #075985 100%)',
    glow: 'rgba(56, 189, 248, 0.34)',
    nameAr: 'المنظفات الصناعية',
    nameEn: 'Industrial Detergents',
    nameFr: 'Détergents Industriels',
    shortAr: 'المنظفات',
    shortEn: 'Detergents',
    shortFr: 'Détergents',
    worldTitleAr: 'عالم المنظفات',
    worldTitleEn: 'Detergents World',
    worldTitleFr: 'Univers Détergents',
    tagAr: 'HOME & INDUSTRIAL CARE',
    tagEn: 'HOME & INDUSTRIAL CARE',
    descAr: 'بيئة متكاملة للمواد الفعّالة، الجل والمنظفات السائلة، التعبئة، التكاليف، والمبيعات الخاصة بالمنظفات فقط.',
    descEn: 'Dedicated ERP space for surfactants, liquids, gels, packaging, costing, and sales for detergents only.',
    highlightsAr: ['LABSA & SLES', 'معادلة اللزوجة وpH', 'العبوات اللترية'],
    highlightsEn: ['LABSA & SLES', 'pH & Viscosity', 'Bulk Packaging'],
  },
  {
    id: 'cosmetics',
    num: '02',
    costCenter: 'CC-COS',
    icon: 'cosmetics',
    img: assetUrl('/images/dept-cosmetics.png'),
    hex: '#7c3aed',
    hexBright: '#e9d5ff',
    hexDeep: '#5b21b6',
    contrast: '#ffffff',
    gradient: 'linear-gradient(135deg, #8b5cf6 0%, #7c3aed 52%, #4c1d95 100%)',
    glow: 'rgba(192, 132, 252, 0.34)',
    nameAr: 'مستحضرات التجميل',
    nameEn: 'Dermo-Cosmetics',
    nameFr: 'Cosmétiques & Soins',
    shortAr: 'مستحضرات التجميل',
    shortEn: 'Cosmetics',
    shortFr: 'Cosmétiques',
    worldTitleAr: 'عالم مستحضرات التجميل',
    worldTitleEn: 'Cosmetics World',
    worldTitleFr: 'Univers Cosmétiques',
    tagAr: 'SKIN & HAIR · ISO 22716',
    tagEn: 'SKIN & HAIR · ISO 22716',
    descAr: 'نظام مستقل للسيرومات والكريمات والمستحلبات، فحوصات الجودة FEFO، وتتبع الصلاحية للتجميل فقط.',
    descEn: 'Isolated workspace for serums, creams, emulsions, FEFO expiry control, and ISO 22716 QC only.',
    highlightsAr: ['سيرومات وكريمات', 'تتبع الصلاحية FEFO', 'جودة ISO 22716'],
    highlightsEn: ['Serums & Creams', 'FEFO Expiry', 'ISO 22716 QC'],
  },
  {
    id: 'perfumes',
    num: '03',
    costCenter: 'CC-PER',
    icon: 'perfumes',
    img: assetUrl('/images/dept-perfumes.png'),
    hex: '#c2831a',
    hexBright: '#fde68a',
    hexDeep: '#925d0b',
    contrast: '#ffffff',
    gradient: 'linear-gradient(135deg, #d99b26 0%, #c2831a 52%, #784807 100%)',
    glow: 'rgba(229, 185, 76, 0.36)',
    nameAr: 'العطور الفاخرة',
    nameEn: 'Haute Parfumerie',
    nameFr: 'Haute Parfumerie',
    shortAr: 'العطور',
    shortEn: 'Perfumes',
    shortFr: 'Parfums',
    worldTitleAr: 'عالم العطور',
    worldTitleEn: 'Perfumes World',
    worldTitleFr: 'Univers Parfums',
    tagAr: 'EXTRAIT · EDP · OUD',
    tagEn: 'EXTRAIT · EDP · OUD',
    descAr: 'عالم خاص بالزيوت العطرية والمثبتات، التعتيق البارد، زجاجات الفاخر، ونقاط بيع العطور فقط.',
    descEn: 'Exclusive suite for fine oils, fixatives, cold maceration, luxury flacons, and fragrance sales only.',
    highlightsAr: ['زيوت ومثبتات DPG', 'التعتيق البارد', 'تركيزات EDP / Extrait'],
    highlightsEn: ['Fine Oils & DPG', 'Cold Maceration', 'EDP / Extrait'],
  },
];

export const WORLD_MAP: Record<IndustrialWorld, WorldConfig> = {
  detergents: WORLD_LIST[0],
  cosmetics: WORLD_LIST[1],
  perfumes: WORLD_LIST[2],
};

export function isValidWorld(v: string | null | undefined): v is IndustrialWorld {
  return v === 'detergents' || v === 'cosmetics' || v === 'perfumes';
}

export function getWorldTitle(world: IndustrialWorld, locale: string): string {
  const w = WORLD_MAP[world];
  return locale === 'ar' ? w.worldTitleAr : locale === 'fr' ? w.worldTitleFr : w.worldTitleEn;
}

export function getWorldShort(world: IndustrialWorld, locale: string): string {
  const w = WORLD_MAP[world];
  return locale === 'ar' ? w.shortAr : locale === 'fr' ? w.shortFr : w.shortEn;
}
