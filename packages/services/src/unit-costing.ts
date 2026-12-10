import { convertUnitCost, type UnitDefinition } from '@bravo/core';
import type { MultiTenantDbManager } from '@bravo/db';
import { DomainError, type AuthContext } from './context';
import { listTenantUnits, type UnitDbRow } from './settings.service';

function toUnitDefinition(unit: UnitDbRow): UnitDefinition {
  return {
    code: unit.code,
    nameAr: unit.name_ar,
    nameEn: unit.name_en,
    nameFr: unit.name_fr,
    dimension: unit.dimension,
    category: unit.category,
    factorToBase: unit.factor_to_base,
    netWeightG: unit.net_weight_g,
    netVolumeMl: unit.net_volume_ml,
    unitsPerPack: unit.units_per_pack,
    innerUnitCode: unit.inner_unit_code,
    tareWeightG: unit.tare_weight_g,
    dimensionsCm: unit.dimensions_cm,
    defaultCost: unit.default_cost,
    notes: unit.notes,
    isActive: unit.is_active,
    isCustom: unit.is_custom,
  };
}

export async function loadTenantUnitDefinitions(
  ctx: AuthContext,
  manager: MultiTenantDbManager
): Promise<UnitDefinition[]> {
  return (await listTenantUnits(ctx, manager)).map(toUnitDefinition);
}

/** Converts the current inventory moving-average cost into the formulation's canonical currency/kg basis. */
export function inventoryCostPerKg(
  input: {
    itemId: string;
    itemCode: string;
    avgCost: string | number;
    uomCode: string;
  },
  units: UnitDefinition[]
): string {
  try {
    return convertUnitCost(input.avgCost, input.uomCode, 'kg', {
      customUnits: units,
    }).toFixed(4);
  } catch (error) {
    throw new DomainError(
      'INGREDIENT_UNIT_NOT_CONVERTIBLE',
      `لا يمكن تحويل تكلفة المادة ${input.itemCode} (${input.uomCode}) إلى سعر لكل كجم. تحقّق من وحدة المخزون أو استخدم وحدة كتلة متوافقة.`,
      400,
      {
        itemId: input.itemId,
        itemCode: input.itemCode,
        uomCode: input.uomCode,
        reason: error instanceof Error ? error.message : 'تعذر تحويل وحدة القياس',
      }
    );
  }
}
