import { BUILTIN_UNITS, type UnitDefinition } from '@bravo/core/client';
import type { TenantUnitRecord } from '@/components/AppContext';
import type { BravoSelectOption } from '@/components/ui';

export interface UnifiedUnitOption {
  code: string;
  nameAr: string;
  nameEn: string;
  nameFr: string;
  shortAr: string;
  shortEn: string;
  dimension: 'mass' | 'volume' | 'count' | 'length' | 'area';
  category: 'measure' | 'container' | 'carton';
  factorToBase: number;
  netWeightG: number | null;
  netVolumeMl: number | null;
  unitsPerPack: number | null;
  isCustom: boolean;
}

const SHORT_AR: Record<string, string> = {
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
};

const MASS_ORDER = ['kg', 'g', 'mg', 'ton', 'oz', 'lb'];
const VOL_ORDER = ['l', 'ml', 'cm3', 'fl_oz', 'gal', 'm3'];

function toNum(v: string | number | null | undefined): number | null {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : null;
}

/**
 * Merges active tenant units (from Settings -> Units & Packaging Studio)
 * with all canonical BUILTIN_UNITS so every mass, volume, container, carton,
 * and custom unit is always available in every measurement dropdown across the app.
 */
export function buildAllMeasurementUnits(
  tenantUnits: TenantUnitRecord[] | undefined,
  opts?: { scalableOnly?: boolean }
): UnifiedUnitOption[] {
  const map = new Map<string, UnifiedUnitOption>();

  const pushFromBuiltin = (u: UnitDefinition) => {
    const code = u.code.toLowerCase();
    map.set(code, {
      code,
      nameAr: u.nameAr,
      nameEn: u.nameEn,
      nameFr: u.nameFr,
      shortAr: SHORT_AR[code] || u.nameAr,
      shortEn: code === 'l' ? 'L' : u.code,
      dimension: u.dimension,
      category: u.category || 'measure',
      factorToBase: Number(u.factorToBase) || 1,
      netWeightG: toNum(u.netWeightG),
      netVolumeMl: toNum(u.netVolumeMl),
      unitsPerPack: toNum(u.unitsPerPack),
      isCustom: Boolean(u.isCustom),
    });
  };

  for (const u of BUILTIN_UNITS) pushFromBuiltin(u);

  for (const tu of tenantUnits || []) {
    if (tu.is_active === false) continue;
    const code = (tu.code || '').toLowerCase();
    if (!code) continue;
    map.set(code, {
      code,
      nameAr: tu.name_ar || code,
      nameEn: tu.name_en || tu.name_ar || code,
      nameFr: tu.name_fr || tu.name_en || tu.name_ar || code,
      shortAr: SHORT_AR[code] || tu.name_ar || code,
      shortEn: code === 'l' ? 'L' : tu.code,
      dimension: tu.dimension,
      category: tu.category || 'measure',
      factorToBase: Number(tu.factor_to_base) || 1,
      netWeightG: toNum(tu.net_weight_g),
      netVolumeMl: toNum(tu.net_volume_ml),
      unitsPerPack: toNum(tu.units_per_pack),
      isCustom: Boolean(tu.is_custom),
    });
  }

  let list = Array.from(map.values());
  if (opts?.scalableOnly) {
    list = list.filter((u) => {
      if (u.dimension === 'mass' || u.dimension === 'volume') return true;
      if (u.netWeightG && u.netWeightG > 0) return true;
      if (u.netVolumeMl && u.netVolumeMl > 0) return true;
      return false;
    });
  }

  const rank = (u: UnifiedUnitOption): number => {
    if (u.category === 'measure' && u.dimension === 'mass') {
      const i = MASS_ORDER.indexOf(u.code);
      return 100 + (i >= 0 ? i : 50);
    }
    if (u.category === 'measure' && u.dimension === 'volume') {
      const i = VOL_ORDER.indexOf(u.code);
      return 200 + (i >= 0 ? i : 50);
    }
    if (u.dimension === 'mass') return 300;
    if (u.dimension === 'volume') return 350;
    if (u.category === 'container') return 400;
    if (u.category === 'carton') return 500;
    return 600;
  };

  list.sort((a, b) => rank(a) - rank(b) || a.nameAr.localeCompare(b.nameAr, 'ar'));
  return list;
}

/** Exact conversion factor: 1 unit -> kilograms (using density g/ml for volume units). */
export function unitToKg(qty: number, u: UnifiedUnitOption | undefined, densityGPerMl: number): number {
  const safeDens = Number.isFinite(densityGPerMl) && densityGPerMl > 0 ? densityGPerMl : 1;
  if (!u || !Number.isFinite(qty)) return qty;
  if (u.dimension === 'mass') return (qty * u.factorToBase) / 1000;
  if (u.dimension === 'volume') return ((qty * u.factorToBase) / 1000) * safeDens;
  if (u.netWeightG && u.netWeightG > 0) return (qty * u.netWeightG) / 1000;
  if (u.netVolumeMl && u.netVolumeMl > 0) return ((qty * u.netVolumeMl) / 1000) * safeDens;
  return qty;
}

/** Exact conversion factor: kilograms -> quantity expressed in unit u. */
export function kgToUnit(kg: number, u: UnifiedUnitOption | undefined, densityGPerMl: number): number {
  const oneUnitInKg = unitToKg(1, u, densityGPerMl);
  if (!Number.isFinite(oneUnitInKg) || oneUnitInKg <= 0) return kg;
  return kg / oneUnitInKg;
}

/** Clean decimal string without ugly floating point tails. */
export function formatCleanQtyInput(val: number): string {
  if (!Number.isFinite(val) || val <= 0) return '';
  if (val >= 1000) return String(Number(val.toFixed(2)));
  if (val >= 10) return String(Number(val.toFixed(3)));
  if (val >= 0.1) return String(Number(val.toFixed(4)));
  return String(Number(val.toFixed(6)));
}

/** Smart quick preset batch buttons tailored to the selected unit. */
export function getPresetsForUnit(u: UnifiedUnitOption | undefined): number[] {
  const code = (u?.code || 'kg').toLowerCase();
  if (code === 'kg') return [1, 5, 20, 100, 500, 1000];
  if (code === 'g') return [50, 100, 250, 500, 1000, 5000];
  if (code === 'mg') return [100, 500, 1000, 5000, 10000, 50000];
  if (code === 'ton') return [0.25, 0.5, 1, 2, 5, 10];
  if (code === 'oz' || code === 'fl_oz') return [1, 4, 8, 16, 32, 64];
  if (code === 'lb') return [1, 5, 10, 25, 50, 100];
  if (code === 'l') return [1, 5, 20, 100, 500, 1000];
  if (code === 'ml' || code === 'cm3') return [30, 50, 100, 250, 500, 1000];
  if (code === 'gal') return [1, 2, 5, 10, 25, 50];
  if (code === 'm3') return [0.25, 0.5, 1, 2, 5, 10];
  return [1, 2, 5, 10, 20, 50];
}

/**
 * Formats all measurement units as crisp BravoSelectOption entries showing
 * ONE single clean unit name controlled by the global `fmtUnit` setting.
 */
export function toBravoUnitOptions(
  list: UnifiedUnitOption[],
  locale: string,
  fmtUnitFn?: (code: string | null | undefined, opts?: { compact?: boolean }) => string
): BravoSelectOption[] {
  const isAr = locale === 'ar';
  const isFr = locale === 'fr';
  const labelOf = (code: string, fallback: UnifiedUnitOption): string => {
    if (fmtUnitFn) {
      const res = fmtUnitFn(code);
      if (res) return res;
    }
    return isAr ? fallback.shortAr : isFr ? fallback.nameFr : fallback.nameEn;
  };
  const unitRef = (code: string, arFallback: string, enFallback: string): string =>
    fmtUnitFn ? fmtUnitFn(code) : isAr ? arFallback : enFallback;

  return list.map((u) => {
    let groupTag = '';
    if (u.category === 'carton') groupTag = isAr ? 'كرتونة' : 'Carton';
    else if (u.category === 'container') groupTag = isAr ? 'عبوة' : 'Pack';
    else if (u.dimension === 'mass') groupTag = isAr ? 'وزن' : 'Mass';
    else if (u.dimension === 'volume') groupTag = isAr ? 'حجم' : 'Volume';
    else groupTag = isAr ? 'عدد' : 'Count';

    let eq = '';
    if (u.category === 'measure' && u.dimension === 'mass') {
      if (u.code === 'ton') eq = `1,000 ${unitRef('kg', 'كجم', 'kg')}`;
      else if (u.code === 'kg') eq = `1,000 ${unitRef('g', 'جم', 'g')}`;
      else if (u.code === 'mg') eq = `0.001 ${unitRef('g', 'جم', 'g')}`;
      else if (u.code === 'oz') eq = `28.35 ${unitRef('g', 'جم', 'g')}`;
      else if (u.code === 'lb') eq = `453.6 ${unitRef('g', 'جم', 'g')}`;
    } else if (u.category === 'measure' && u.dimension === 'volume') {
      if (u.code === 'm3') eq = `1,000 ${unitRef('l', 'لتر', 'L')}`;
      else if (u.code === 'l') eq = `1,000 ${unitRef('ml', 'مل', 'ml')}`;
      else if (u.code === 'gal') eq = `3.785 ${unitRef('l', 'لتر', 'L')}`;
      else if (u.code === 'fl_oz') eq = `29.57 ${unitRef('ml', 'مل', 'ml')}`;
      else if (u.code === 'cm3') eq = `1 ${unitRef('ml', 'مل', 'ml')}`;
    } else if (u.netWeightG && u.netWeightG >= 1000) {
      eq = `${Number((u.netWeightG / 1000).toFixed(2))} ${unitRef('kg', 'كجم', 'kg')}`;
    } else if (u.netWeightG) {
      eq = `${u.netWeightG} ${unitRef('g', 'جم', 'g')}`;
    } else if (u.netVolumeMl && u.netVolumeMl >= 1000) {
      eq = `${Number((u.netVolumeMl / 1000).toFixed(2))} ${unitRef('l', 'لتر', 'L')}`;
    } else if (u.netVolumeMl) {
      eq = `${u.netVolumeMl} ${unitRef('ml', 'مل', 'ml')}`;
    }

    return {
      value: u.code,
      label: labelOf(u.code, u),
      hint: eq ? `${groupTag} · ${eq}` : groupTag,
    };
  });
}

/** Batch quantities in the selected unit, using the finished formula density for volume/volume-sized packs.
 * Ingredient allocations are mass-proportional batch equivalents, not the raw ingredients' physical volumes.
 */
export function batchUnitMetrics(weightKg: number, totalCost: number, unit: UnifiedUnitOption | undefined, density: number | null | undefined) {
  if (!unit || !Number.isFinite(weightKg) || weightKg <= 0 || !Number.isFinite(totalCost)) return null;
  const needsDensity = unit.dimension === 'volume' || (unit.dimension !== 'mass' && !unit.netWeightG && !!unit.netVolumeMl);
  if (needsDensity && (!density || !Number.isFinite(density) || density <= 0)) return null;
  const quantity = kgToUnit(weightKg, unit, density || 1);
  if (!Number.isFinite(quantity) || quantity <= 0) return null;
  return { quantity, costPerUnit: totalCost / quantity, needsDensity };
}

/** Weight for a requested batch unit, or null when conversion is not reliable. */
export function targetWeightForBatchUnit(quantity: number, unit: UnifiedUnitOption | undefined, density: number | null | undefined): number | null {
  if (!Number.isFinite(quantity) || quantity <= 0 || !batchUnitMetrics(1, 1, unit, density)) return null;
  const weight = unitToKg(quantity, unit, density || 1);
  return Number.isFinite(weight) && weight > 0 ? weight : null;
}
