import { Decimal, toDec, mul, div, roundQty } from './math';

export type UnitDimension = 'mass' | 'volume' | 'count' | 'length' | 'area';

export interface UnitDefinition {
  code: string;
  nameAr: string;
  nameEn: string;
  nameFr: string;
  dimension: UnitDimension;
  /** Factor to convert 1 of this unit into the canonical base unit (mass->g, volume->ml, count->pcs, length->m, area->m2) */
  factorToBase: string;
  isCustom?: boolean;
}

export const BUILTIN_UNITS: UnitDefinition[] = [
  // Mass (base: g)
  { code: 'mg', nameAr: 'ملليجرام', nameEn: 'Milligram', nameFr: 'Milligramme', dimension: 'mass', factorToBase: '0.001' },
  { code: 'g', nameAr: 'جرام', nameEn: 'Gram', nameFr: 'Gramme', dimension: 'mass', factorToBase: '1' },
  { code: 'kg', nameAr: 'كيلوجرام', nameEn: 'Kilogram', nameFr: 'Kilogramme', dimension: 'mass', factorToBase: '1000' },
  // Volume (base: ml; note 1 cm3 === 1 ml)
  { code: 'ml', nameAr: 'ملليلتر', nameEn: 'Milliliter', nameFr: 'Millilitre', dimension: 'volume', factorToBase: '1' },
  { code: 'cm3', nameAr: 'سم مكعب', nameEn: 'Cubic cm', nameFr: 'Centimètre cube', dimension: 'volume', factorToBase: '1' },
  { code: 'l', nameAr: 'لتر', nameEn: 'Liter', nameFr: 'Litre', dimension: 'volume', factorToBase: '1000' },
  // Count (base: pcs)
  { code: 'pcs', nameAr: 'قطعة', nameEn: 'Piece', nameFr: 'Pièce', dimension: 'count', factorToBase: '1' },
  { code: 'pack', nameAr: 'عبوة', nameEn: 'Pack / Bottle', nameFr: 'Flacon / Unité', dimension: 'count', factorToBase: '1' },
  { code: 'carton', nameAr: 'كرتونة', nameEn: 'Carton (12)', nameFr: 'Carton (12)', dimension: 'count', factorToBase: '12' },
  // Length (base: m)
  { code: 'm', nameAr: 'متر', nameEn: 'Meter', nameFr: 'Mètre', dimension: 'length', factorToBase: '1' },
  // Area (base: m2)
  { code: 'm2', nameAr: 'متر مربع', nameEn: 'Square Meter', nameFr: 'Mètre carré', dimension: 'area', factorToBase: '1' },
];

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

/**
 * Precise unit conversion engine.
 * CRITICAL INVARIANT: Refuses mass <-> volume conversion unless a strictly positive
 * material density (g/ml) is provided.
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
  if (from.code === to.code) {
    return { value: input, formatted: roundQty(input, decimals), usedDensity: null };
  }

  if (from.dimension === to.dimension) {
    const baseQty = mul(input, from.factorToBase);
    const converted = div(baseQty, to.factorToBase);
    return { value: converted, formatted: roundQty(converted, decimals), usedDensity: null };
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
      // grams / (g/ml) = ml
      const grams = mul(input, from.factorToBase);
      const ml = div(grams, density);
      const result = div(ml, to.factorToBase);
      return { value: result, formatted: roundQty(result, decimals), usedDensity: density.toFixed(6) };
    } else {
      // ml * (g/ml) = grams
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
