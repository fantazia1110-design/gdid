import { Decimal, toDec, mul, div, roundQty } from './math';
import type { LocaleCode, UnitLabelDisplay } from './localization';

export type UnitDimension = 'mass' | 'volume' | 'count' | 'length' | 'area';
export type UnitCategory = 'measure' | 'container' | 'carton';

export interface UnitDefinition {
  code: string;
  nameAr: string;
  nameEn: string;
  nameFr: string;
  dimension: UnitDimension;
  /** Category: basic measurement unit, container/bottle/jar/jerrycan/drum/sack, or carton/shrink/pallet */
  category?: UnitCategory;
  /** Factor to convert 1 of this unit into the canonical base unit (mass->g, volume->ml, count->pcs, length->m, area->m2) */
  factorToBase: string;
  /** Optional net product weight per single unit/container/carton in grams */
  netWeightG?: string | number | null;
  /** Optional net product volume per single unit/container/carton in milliliters */
  netVolumeMl?: string | number | null;
  /** Optional inner piece/container count per carton/shrink/pallet */
  unitsPerPack?: string | number | null;
  /** Optional code of inner container packed inside this carton (e.g. btl_500ml) */
  innerUnitCode?: string | null;
  /** Optional empty container/carton tare weight in grams */
  tareWeightG?: string | number | null;
  /** Optional physical dimensions (e.g. "40×30×25 سم") */
  dimensionsCm?: string | null;
  /** Optional default packaging purchase cost in base currency */
  defaultCost?: string | number | null;
  /** Optional specification notes (e.g. PET / HDPE / 5-ply carton) */
  notes?: string | null;
  isActive?: boolean;
  isCustom?: boolean;
}

export const BUILTIN_UNITS: UnitDefinition[] = [
  // Mass (base: g)
  { code: 'mg', nameAr: 'ملليجرام', nameEn: 'Milligram', nameFr: 'Milligramme', dimension: 'mass', category: 'measure', factorToBase: '0.001' },
  { code: 'g', nameAr: 'جرام', nameEn: 'Gram', nameFr: 'Gramme', dimension: 'mass', category: 'measure', factorToBase: '1' },
  { code: 'kg', nameAr: 'كيلوجرام', nameEn: 'Kilogram', nameFr: 'Kilogramme', dimension: 'mass', category: 'measure', factorToBase: '1000' },
  { code: 'ton', nameAr: 'طن', nameEn: 'Metric Ton', nameFr: 'Tonne', dimension: 'mass', category: 'measure', factorToBase: '1000000' },
  { code: 'oz', nameAr: 'أونصة (وزن)', nameEn: 'Ounce (oz)', nameFr: 'Once (oz)', dimension: 'mass', category: 'measure', factorToBase: '28.3495' },
  { code: 'lb', nameAr: 'رطل (باوند)', nameEn: 'Pound (lb)', nameFr: 'Livre (lb)', dimension: 'mass', category: 'measure', factorToBase: '453.592' },
  // Volume (base: ml; note 1 cm3 === 1 ml)
  { code: 'ml', nameAr: 'ملليلتر', nameEn: 'Milliliter', nameFr: 'Millilitre', dimension: 'volume', category: 'measure', factorToBase: '1' },
  { code: 'cm3', nameAr: 'سم مكعب', nameEn: 'Cubic cm', nameFr: 'Centimètre cube', dimension: 'volume', category: 'measure', factorToBase: '1' },
  { code: 'l', nameAr: 'لتر', nameEn: 'Liter', nameFr: 'Litre', dimension: 'volume', category: 'measure', factorToBase: '1000' },
  { code: 'fl_oz', nameAr: 'أونصة سائلة', nameEn: 'Fluid Ounce (fl oz)', nameFr: 'Once liquide', dimension: 'volume', category: 'measure', factorToBase: '29.5735' },
  { code: 'gal', nameAr: 'جالون', nameEn: 'Gallon (US)', nameFr: 'Gallon', dimension: 'volume', category: 'measure', factorToBase: '3785.41' },
  { code: 'm3', nameAr: 'متر مكعب', nameEn: 'Cubic Meter', nameFr: 'Mètre cube', dimension: 'volume', category: 'measure', factorToBase: '1000000' },
  // Count / containers / packaging (base: pcs)
  { code: 'pcs', nameAr: 'قطعة', nameEn: 'Piece', nameFr: 'Pièce', dimension: 'count', category: 'measure', factorToBase: '1' },
  { code: 'pack', nameAr: 'عبوة', nameEn: 'Pack / Unit', nameFr: 'Flacon / Unité', dimension: 'count', category: 'container', factorToBase: '1', unitsPerPack: 1 },
  { code: 'bottle', nameAr: 'زجاجة', nameEn: 'Bottle', nameFr: 'Bouteille', dimension: 'count', category: 'container', factorToBase: '1', unitsPerPack: 1 },
  { code: 'jar', nameAr: 'برطمان', nameEn: 'Jar', nameFr: 'Pot', dimension: 'count', category: 'container', factorToBase: '1', unitsPerPack: 1 },
  { code: 'tube', nameAr: 'أنبوبة (تيوب)', nameEn: 'Tube', nameFr: 'Tube', dimension: 'count', category: 'container', factorToBase: '1', unitsPerPack: 1 },
  { code: 'ampoule', nameAr: 'أمبول', nameEn: 'Ampoule', nameFr: 'Ampoule', dimension: 'count', category: 'container', factorToBase: '1', unitsPerPack: 1 },
  { code: 'jerrycan', nameAr: 'جركن', nameEn: 'Jerrycan', nameFr: 'Bidon', dimension: 'count', category: 'container', factorToBase: '1', unitsPerPack: 1 },
  { code: 'bag', nameAr: 'كيس', nameEn: 'Bag / Pouch', nameFr: 'Sachet', dimension: 'count', category: 'container', factorToBase: '1', unitsPerPack: 1 },
  { code: 'sack', nameAr: 'شيكارة', nameEn: 'Sack', nameFr: 'Sac', dimension: 'count', category: 'container', factorToBase: '1', unitsPerPack: 1 },
  { code: 'box', nameAr: 'علبة', nameEn: 'Box', nameFr: 'Boîte', dimension: 'count', category: 'container', factorToBase: '1', unitsPerPack: 1 },
  { code: 'drum', nameAr: 'برميل', nameEn: 'Drum', nameFr: 'Fût', dimension: 'count', category: 'container', factorToBase: '1', unitsPerPack: 1, netWeightG: 200000 },
  { code: 'ibc', nameAr: 'تانك IBC', nameEn: 'IBC Tank', nameFr: 'Cuve IBC', dimension: 'count', category: 'container', factorToBase: '1', unitsPerPack: 1, netVolumeMl: 1000000, netWeightG: 1000000 },
  { code: 'dozen', nameAr: 'دستة (12)', nameEn: 'Dozen (12)', nameFr: 'Douzaine (12)', dimension: 'count', category: 'carton', factorToBase: '12', unitsPerPack: 12 },
  { code: 'shrink', nameAr: 'شرنك (6)', nameEn: 'Shrink (6)', nameFr: 'Pack filmé (6)', dimension: 'count', category: 'carton', factorToBase: '6', unitsPerPack: 6 },
  { code: 'carton', nameAr: 'كرتونة (12)', nameEn: 'Carton (12)', nameFr: 'Carton (12)', dimension: 'count', category: 'carton', factorToBase: '12', unitsPerPack: 12 },
  { code: 'pallet', nameAr: 'باليتة (40 كرتونة)', nameEn: 'Pallet (40 cartons)', nameFr: 'Palette (40 cartons)', dimension: 'count', category: 'carton', factorToBase: '480', unitsPerPack: 40 },
  // Length (base: m)
  { code: 'mm', nameAr: 'ملليمتر', nameEn: 'Millimeter', nameFr: 'Millimètre', dimension: 'length', category: 'measure', factorToBase: '0.001' },
  { code: 'cm', nameAr: 'سنتيمتر', nameEn: 'Centimeter', nameFr: 'Centimètre', dimension: 'length', category: 'measure', factorToBase: '0.01' },
  { code: 'm', nameAr: 'متر', nameEn: 'Meter', nameFr: 'Mètre', dimension: 'length', category: 'measure', factorToBase: '1' },
  { code: 'roll', nameAr: 'رول / لفة', nameEn: 'Roll', nameFr: 'Rouleau', dimension: 'count', category: 'measure', factorToBase: '1' },
  // Area (base: m2)
  { code: 'cm2', nameAr: 'سم مربع', nameEn: 'Square cm', nameFr: 'Centimètre carré', dimension: 'area', category: 'measure', factorToBase: '0.0001' },
  { code: 'm2', nameAr: 'متر مربع', nameEn: 'Square Meter', nameFr: 'Mètre carré', dimension: 'area', category: 'measure', factorToBase: '1' },
];

/** Ready-to-add industrial packaging templates for 1-click setup inside Central Settings. */
export const UNIT_QUICK_TEMPLATES: UnitDefinition[] = [
  // Perfume & cosmetics containers
  { code: 'amp_10ml', nameAr: 'أمبول 10 مل', nameEn: 'Ampoule 10 ml', nameFr: 'Ampoule 10 ml', dimension: 'volume', category: 'container', factorToBase: '10', netVolumeMl: 10, netWeightG: 10, tareWeightG: 12, notes: 'زجاج عطور / سيروم' },
  { code: 'btl_30ml', nameAr: 'زجاجة 30 مل', nameEn: 'Bottle 30 ml', nameFr: 'Flacon 30 ml', dimension: 'volume', category: 'container', factorToBase: '30', netVolumeMl: 30, netWeightG: 30, tareWeightG: 65, notes: 'زجاج عطر أو قطّارة' },
  { code: 'btl_50ml', nameAr: 'زجاجة 50 مل', nameEn: 'Bottle 50 ml', nameFr: 'Flacon 50 ml', dimension: 'volume', category: 'container', factorToBase: '50', netVolumeMl: 50, netWeightG: 50, tareWeightG: 95, notes: 'زجاج عطور EDP قياسي' },
  { code: 'btl_100ml', nameAr: 'زجاجة 100 مل', nameEn: 'Bottle 100 ml', nameFr: 'Flacon 100 ml', dimension: 'volume', category: 'container', factorToBase: '100', netVolumeMl: 100, netWeightG: 100, tareWeightG: 150, notes: 'زجاج عطر 100 مل فاخر' },
  { code: 'jar_50g', nameAr: 'برطمان 50 جم', nameEn: 'Jar 50 g', nameFr: 'Pot 50 g', dimension: 'mass', category: 'container', factorToBase: '50', netWeightG: 50, tareWeightG: 35, notes: 'كريم وجه / مستحضرات' },
  { code: 'jar_200g', nameAr: 'برطمان 200 جم', nameEn: 'Jar 200 g', nameFr: 'Pot 200 g', dimension: 'mass', category: 'container', factorToBase: '200', netWeightG: 200, tareWeightG: 55, notes: 'كريم جسم / حمام كريم' },
  { code: 'btl_250ml', nameAr: 'عبوة 250 مل', nameEn: 'Bottle 250 ml', nameFr: 'Flacon 250 ml', dimension: 'volume', category: 'container', factorToBase: '250', netVolumeMl: 250, netWeightG: 250, tareWeightG: 28, notes: 'PET شامبو / لوشن' },
  { code: 'btl_500ml', nameAr: 'عبوة 500 مل', nameEn: 'Bottle 500 ml', nameFr: 'Flacon 500 ml', dimension: 'volume', category: 'container', factorToBase: '500', netVolumeMl: 500, netWeightG: 500, tareWeightG: 40, notes: 'PET / HDPE سائل' },
  // Detergents & bulk containers
  { code: 'btl_1l', nameAr: 'عبوة 1 لتر', nameEn: 'Bottle 1 L', nameFr: 'Bouteille 1 L', dimension: 'volume', category: 'container', factorToBase: '1000', netVolumeMl: 1000, netWeightG: 1000, tareWeightG: 55, notes: 'عبوة منظفات 1 لتر' },
  { code: 'jrc_4l', nameAr: 'جركن 4 لتر', nameEn: 'Jerrycan 4 L', nameFr: 'Bidon 4 L', dimension: 'volume', category: 'container', factorToBase: '4000', netVolumeMl: 4000, netWeightG: 4000, tareWeightG: 185, notes: 'HDPE مقوّى للمنظفات' },
  { code: 'jrc_5l', nameAr: 'جركن 5 لتر', nameEn: 'Jerrycan 5 L', nameFr: 'Bidon 5 L', dimension: 'volume', category: 'container', factorToBase: '5000', netVolumeMl: 5000, netWeightG: 5000, tareWeightG: 210, notes: 'HDPE للمنظفات والمطهرات' },
  { code: 'jrc_10l', nameAr: 'جركن 10 لتر', nameEn: 'Jerrycan 10 L', nameFr: 'Bidon 10 L', dimension: 'volume', category: 'container', factorToBase: '10000', netVolumeMl: 10000, netWeightG: 10000, tareWeightG: 450, notes: 'HDPE صناعي' },
  { code: 'jrc_20l', nameAr: 'جركن 20 لتر', nameEn: 'Jerrycan 20 L', nameFr: 'Bidon 20 L', dimension: 'volume', category: 'container', factorToBase: '20000', netVolumeMl: 20000, netWeightG: 20000, tareWeightG: 900, notes: 'HDPE صناعي ثقيل' },
  { code: 'bag_1kg', nameAr: 'كيس 1 كجم', nameEn: 'Bag 1 kg', nameFr: 'Sac 1 kg', dimension: 'mass', category: 'container', factorToBase: '1000', netWeightG: 1000, tareWeightG: 18, notes: 'مساحيق / بودرة' },
  { code: 'sack_25kg', nameAr: 'شيكارة 25 كجم', nameEn: 'Sack 25 kg', nameFr: 'Sac 25 kg', dimension: 'mass', category: 'container', factorToBase: '25000', netWeightG: 25000, tareWeightG: 180, notes: 'خامات ومساحيق جملة' },
  { code: 'drum_200kg', nameAr: 'برميل 200 كجم', nameEn: 'Drum 200 kg', nameFr: 'Fût 200 kg', dimension: 'mass', category: 'container', factorToBase: '200000', netWeightG: 200000, tareWeightG: 9500, notes: 'برميل خامات قياسي' },
  { code: 'ibc_1000l', nameAr: 'تانك IBC 1000 لتر', nameEn: 'IBC Tank 1000 L', nameFr: 'Cuve IBC 1000 L', dimension: 'volume', category: 'container', factorToBase: '1000000', netVolumeMl: 1000000, netWeightG: 1000000, tareWeightG: 56000, notes: 'حاوية IBC صناعية' },
  // Cartons, shrinks & pallets
  { code: 'shrink_6', nameAr: 'شرنك 6 قطع', nameEn: 'Shrink Pack (6)', nameFr: 'Pack filmé (6)', dimension: 'count', category: 'carton', factorToBase: '6', unitsPerPack: 6, tareWeightG: 45, notes: 'تغليف شرنك حراري' },
  { code: 'ctn_12', nameAr: 'كرتونة 12 قطعة', nameEn: 'Carton (12 pcs)', nameFr: 'Carton (12 pcs)', dimension: 'count', category: 'carton', factorToBase: '12', unitsPerPack: 12, tareWeightG: 420, dimensionsCm: '36×28×26 سم', notes: 'كرتون مضلع 5 طبقات' },
  { code: 'ctn_24', nameAr: 'كرتونة 24 قطعة', nameEn: 'Carton (24 pcs)', nameFr: 'Carton (24 pcs)', dimension: 'count', category: 'carton', factorToBase: '24', unitsPerPack: 24, tareWeightG: 620, dimensionsCm: '46×32×28 سم', notes: 'كرتون شحن 5 طبقات' },
  { code: 'ctn_36', nameAr: 'كرتونة 36 قطعة', nameEn: 'Carton (36 pcs)', nameFr: 'Carton (36 pcs)', dimension: 'count', category: 'carton', factorToBase: '36', unitsPerPack: 36, tareWeightG: 760, dimensionsCm: '52×36×30 سم', notes: 'كرتون جملة عطور وتجميل' },
  { code: 'ctn_48', nameAr: 'كرتونة 48 قطعة', nameEn: 'Carton (48 pcs)', nameFr: 'Carton (48 pcs)', dimension: 'count', category: 'carton', factorToBase: '48', unitsPerPack: 48, tareWeightG: 900, dimensionsCm: '58×40×32 سم', notes: 'كرتون جملة عبوات صغيرة' },
  { code: 'ctn_4x4l', nameAr: 'كرتونة 4 جركن × 4 لتر', nameEn: 'Carton 4×4 L', nameFr: 'Carton 4×4 L', dimension: 'count', category: 'carton', factorToBase: '4', unitsPerPack: 4, innerUnitCode: 'jrc_4l', netVolumeMl: 16000, netWeightG: 16000, tareWeightG: 680, dimensionsCm: '38×38×34 سم', notes: 'كرتونة جراكن منظفات' },
  { code: 'pallet_40', nameAr: 'باليتة 40 كرتونة', nameEn: 'Pallet (40 cartons)', nameFr: 'Palette (40 cartons)', dimension: 'count', category: 'carton', factorToBase: '480', unitsPerPack: 40, innerUnitCode: 'ctn_12', tareWeightG: 22000, dimensionsCm: '120×100×150 سم', notes: 'باليتة خشب تصدير' },
];

const COMPACT_AR_MAP: Record<string, string> = {
  mg: 'مجم',
  g: 'جم',
  kg: 'كجم',
  ton: 'طن',
  oz: 'أونصة',
  lb: 'رطل',
  ml: 'مل',
  cm3: 'سم³',
  l: 'لتر',
  fl_oz: 'أونصة س',
  gal: 'جالون',
  m3: 'م³',
  pcs: 'قطعة',
  pack: 'عبوة',
  bottle: 'زجاجة',
  jar: 'برطمان',
  tube: 'أنبوبة',
  ampoule: 'أمبول',
  jerrycan: 'جركن',
  bag: 'كيس',
  sack: 'شيكارة',
  box: 'علبة',
  drum: 'برميل',
  ibc: 'تانك IBC',
  dozen: 'دستة',
  shrink: 'شرنك',
  carton: 'كرتونة',
  pallet: 'باليتة',
  mm: 'مم',
  cm: 'سم',
  m: 'م',
  roll: 'رول',
  cm2: 'سم²',
  m2: 'م²',
};

/** Format any unit code into a clean localized label according to the global display setting. */
export function formatUnitLabel(
  code: string | null | undefined,
  units: UnitDefinition[] = [],
  options: { locale?: LocaleCode; display?: UnitLabelDisplay; compact?: boolean } = {}
): string {
  const raw = (code || '').trim();
  if (!raw) return '';
  const low = raw.toLowerCase();
  const display = options.display ?? 'auto';
  const loc = options.locale ?? 'ar';
  if (display === 'code') return raw;

  const found = findUnit(low, units);
  if (!found) return raw;

  const localizedName =
    display === 'name_ar'
      ? found.nameAr
      : loc === 'ar'
        ? options.compact && COMPACT_AR_MAP[low]
          ? COMPACT_AR_MAP[low]
          : found.nameAr
        : loc === 'fr'
          ? found.nameFr || found.nameEn || raw
          : found.nameEn || raw;

  if (display === 'both') {
    return `${localizedName} (${found.code})`;
  }
  return localizedName;
}

export class UnitConversionError extends Error {
  public readonly code: string;
  constructor(code: string, message: string) {
    super(message);
    this.name = 'UnitConversionError';
    this.code = code;
  }
}

export interface ConvertUnitOptions {
  /** Density in g/ml (equivalent to kg/L). REQUIRED when converting between mass and volume. */
  densityGPerMl?: string | number | null;
  /** Optional custom unit registry extending BUILTIN_UNITS */
  customUnits?: UnitDefinition[];
  /** Decimal places for rounding string output */
  decimals?: number;
}

export function findUnit(code: string, customUnits: UnitDefinition[] = []): UnitDefinition | undefined {
  const normalized = code.trim().toLowerCase();
  return (
    customUnits.find((u) => u.code.toLowerCase() === normalized) ||
    BUILTIN_UNITS.find((u) => u.code.toLowerCase() === normalized)
  );
}

function positiveDec(v: string | number | null | undefined): Decimal | null {
  if (v === null || v === undefined || v === '') return null;
  const d = toDec(v, 0);
  return d.gt(0) ? d : null;
}

/**
 * Precise unit conversion engine.
 * CRITICAL INVARIANT: Refuses mass <-> volume conversion unless a strictly positive
 * material density (g/ml) is provided.
 * Also supports converting custom count-based containers/cartons to mass or volume
 * whenever their netWeightG or netVolumeMl specification is defined.
 */
export function convertUnit(
  value: string | number | Decimal,
  fromCode: string,
  toCode: string,
  options: ConvertUnitOptions = {}
): { value: Decimal; formatted: string; usedDensity: string | null } {
  const from = findUnit(fromCode, options.customUnits);
  const to = findUnit(toCode, options.customUnits);
  const decimals = options.decimals ?? 4;

  if (!from) {
    throw new UnitConversionError('UNKNOWN_UNIT', `Unknown source unit: ${fromCode}`);
  }
  if (!to) {
    throw new UnitConversionError('UNKNOWN_UNIT', `Unknown target unit: ${toCode}`);
  }

  const input = toDec(value);
  if (from.code.toLowerCase() === to.code.toLowerCase()) {
    return { value: input, formatted: roundQty(input, decimals), usedDensity: null };
  }

  if (from.dimension === to.dimension) {
    const baseQty = mul(input, from.factorToBase);
    const converted = div(baseQty, to.factorToBase);
    return { value: converted, formatted: roundQty(converted, decimals), usedDensity: null };
  }

  // Count-based container/carton <-> Mass using explicit netWeightG
  if (from.dimension === 'count' && to.dimension === 'mass') {
    const nw = positiveDec(from.netWeightG);
    if (nw) {
      const converted = div(mul(input, nw), to.factorToBase);
      return { value: converted, formatted: roundQty(converted, decimals), usedDensity: null };
    }
  }
  if (from.dimension === 'mass' && to.dimension === 'count') {
    const nw = positiveDec(to.netWeightG);
    if (nw) {
      const converted = div(mul(input, from.factorToBase), nw);
      return { value: converted, formatted: roundQty(converted, decimals), usedDensity: null };
    }
  }

  // Count-based container/carton <-> Volume using explicit netVolumeMl
  if (from.dimension === 'count' && to.dimension === 'volume') {
    const nv = positiveDec(from.netVolumeMl);
    if (nv) {
      const converted = div(mul(input, nv), to.factorToBase);
      return { value: converted, formatted: roundQty(converted, decimals), usedDensity: null };
    }
  }
  if (from.dimension === 'volume' && to.dimension === 'count') {
    const nv = positiveDec(to.netVolumeMl);
    if (nv) {
      const converted = div(mul(input, from.factorToBase), nv);
      return { value: converted, formatted: roundQty(converted, decimals), usedDensity: null };
    }
  }

  // Mass <-> Volume conversion REQUIRES known positive density (g/ml === kg/L)
  const isMassToVol = from.dimension === 'mass' && to.dimension === 'volume';
  const isVolToMass = from.dimension === 'volume' && to.dimension === 'mass';

  if (isMassToVol || isVolToMass) {
    if (options.densityGPerMl === null || options.densityGPerMl === undefined || options.densityGPerMl === '') {
      throw new UnitConversionError(
        'DENSITY_REQUIRED',
        `Cannot convert between mass (${from.code}) and volume (${to.code}) without a known material density (g/ml).`
      );
    }
    const density = toDec(options.densityGPerMl);
    if (density.lte(0)) {
      throw new UnitConversionError(
        'INVALID_DENSITY',
        `Material density must be strictly positive (> 0 g/ml). Received: ${density.toString()}`
      );
    }

    if (isMassToVol) {
      const grams = mul(input, from.factorToBase);
      const ml = div(grams, density);
      const result = div(ml, to.factorToBase);
      return { value: result, formatted: roundQty(result, decimals), usedDensity: density.toFixed(6) };
    } else {
      const ml = mul(input, from.factorToBase);
      const grams = mul(ml, density);
      const result = div(grams, to.factorToBase);
      return { value: result, formatted: roundQty(result, decimals), usedDensity: density.toFixed(6) };
    }
  }

  throw new UnitConversionError(
    'INCOMPATIBLE_DIMENSIONS',
    `Incompatible dimensions: cannot convert ${from.dimension} (${from.code}) to ${to.dimension} (${to.code}).`
  );
}
