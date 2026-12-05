import { add, div, mul, sub, toDec, roundMoney, roundPct, roundQty, eqDec } from './math';
import { convertUnit } from './units';

export interface FormulationIngredientInput {
  itemId: string;
  itemCode?: string;
  itemName?: string;
  additionOrder: number;
  phase?: string;
  percentage: string | number;
  unitCostPerKg: string | number;
  densityGPerMl?: string | number | null;
  notes?: string;
}

export interface ScaledIngredientLine {
  itemId: string;
  itemCode?: string;
  itemName?: string;
  additionOrder: number;
  phase: string;
  percentage: string;
  qtyGrams: string;
  qtyKg: string;
  qtyMl: string | null;
  qtyLiters: string | null;
  densityGPerMl: string | null;
  unitCostPerKg: string;
  lineCost: string;
  notes?: string;
}

export interface ScaledFormulationResult {
  targetWeightKg: string;
  targetWeightGrams: string;
  targetVolumeLiters: string | null;
  formulaDensityGPerMl: string | null;
  totalPercentage: string;
  isBalanced100: boolean;
  totalIngredientCost: string;
  costPerKg: string;
  costPerLiter: string | null;
  ingredients: ScaledIngredientLine[];
}

export const PRESET_SCALE_SIZES_KG = [1, 5, 20, 100, 500, 1000] as const;

export function validatePercentagesSum(ingredients: { percentage: string | number }[]): {
  totalPct: string;
  isBalanced: boolean;
  delta: string;
} {
  const total = add(...ingredients.map((i) => toDec(i.percentage)));
  const delta = sub(100, total);
  return {
    totalPct: roundPct(total, 4),
    isBalanced: eqDec(total, 100, '0.01'),
    delta: roundPct(delta, 4),
  };
}

/**
 * Scales a formulation accurately using Decimal.js while preserving exact percentages.
 * Volume outputs (ml / L) are ONLY computed when density (g/ml) is known and positive.
 */
export function scaleFormulation(
  ingredients: FormulationIngredientInput[],
  targetWeightKg: string | number,
  formulaDensityGPerMl?: string | number | null
): ScaledFormulationResult {
  const batchKg = toDec(targetWeightKg);
  if (batchKg.lte(0)) {
    throw new Error('INVALID_BATCH_SIZE: Target batch weight must be greater than 0 kg');
  }

  const batchGrams = mul(batchKg, 1000);
  const sorted = [...ingredients].sort((a, b) => a.additionOrder - b.additionOrder);
  const pctCheck = validatePercentagesSum(sorted);

  let totalCost = toDec(0);
  let computedTotalMl = toDec(0);
  let allHaveDensity = sorted.length > 0;

  const lines: ScaledIngredientLine[] = sorted.map((ing) => {
    const pct = toDec(ing.percentage);
    const ratio = div(pct, 100);
    const qtyKg = mul(batchKg, ratio);
    const qtyGrams = mul(batchGrams, ratio);
    const costPerKg = toDec(ing.unitCostPerKg);
    const lineCost = mul(qtyKg, costPerKg);
    totalCost = totalCost.plus(lineCost);

    let qtyMl: string | null = null;
    let qtyLiters: string | null = null;
    let densityStr: string | null = null;

    if (ing.densityGPerMl !== null && ing.densityGPerMl !== undefined && toDec(ing.densityGPerMl).gt(0)) {
      const mlConv = convertUnit(qtyGrams, 'g', 'ml', { densityGPerMl: ing.densityGPerMl });
      const lConv = convertUnit(mlConv.value, 'ml', 'l');
      qtyMl = mlConv.formatted;
      qtyLiters = lConv.formatted;
      densityStr = toDec(ing.densityGPerMl).toFixed(6);
      computedTotalMl = computedTotalMl.plus(mlConv.value);
    } else {
      allHaveDensity = false;
    }

    return {
      itemId: ing.itemId,
      itemCode: ing.itemCode,
      itemName: ing.itemName,
      additionOrder: ing.additionOrder,
      phase: ing.phase || 'A',
      percentage: roundPct(pct, 4),
      qtyGrams: roundQty(qtyGrams, 4),
      qtyKg: roundQty(qtyKg, 4),
      qtyMl,
      qtyLiters,
      densityGPerMl: densityStr,
      unitCostPerKg: roundMoney(costPerKg, 4),
      lineCost: roundMoney(lineCost, 4),
      notes: ing.notes,
    };
  });

  const costPerKg = div(totalCost, batchKg);

  let effectiveDensity: string | null = null;
  let targetVolumeLiters: string | null = null;
  let costPerLiter: string | null = null;

  if (formulaDensityGPerMl !== null && formulaDensityGPerMl !== undefined && toDec(formulaDensityGPerMl).gt(0)) {
    const d = toDec(formulaDensityGPerMl);
    effectiveDensity = d.toFixed(6);
    const volL = div(batchKg, d);
    targetVolumeLiters = roundQty(volL, 4);
    costPerLiter = roundMoney(mul(costPerKg, d), 4);
  } else if (allHaveDensity && computedTotalMl.gt(0)) {
    const volL = div(computedTotalMl, 1000);
    const d = div(batchKg, volL);
    effectiveDensity = d.toFixed(6);
    targetVolumeLiters = roundQty(volL, 4);
    costPerLiter = roundMoney(div(totalCost, volL), 4);
  }

  return {
    targetWeightKg: roundQty(batchKg, 4),
    targetWeightGrams: roundQty(batchGrams, 4),
    targetVolumeLiters,
    formulaDensityGPerMl: effectiveDensity,
    totalPercentage: pctCheck.totalPct,
    isBalanced100: pctCheck.isBalanced,
    totalIngredientCost: roundMoney(totalCost, 4),
    costPerKg: roundMoney(costPerKg, 4),
    costPerLiter,
    ingredients: lines,
  };
}

export interface VersionDiffLine {
  itemId: string;
  itemName: string;
  status: 'added' | 'removed' | 'changed' | 'unchanged';
  oldPct: string;
  newPct: string;
  deltaPct: string;
  oldCostPerKg: string;
  newCostPerKg: string;
  deltaCostPerKg: string;
}

export interface FormulationVersionDiff {
  fromVersion: number;
  toVersion: number;
  oldTotalCostPerKg: string;
  newTotalCostPerKg: string;
  deltaTotalCostPerKg: string;
  deltaCostPct: string;
  lines: VersionDiffLine[];
}

export function diffFormulationVersions(
  fromVersion: number,
  fromIngredients: FormulationIngredientInput[],
  toVersion: number,
  toIngredients: FormulationIngredientInput[]
): FormulationVersionDiff {
  const oldScaled = scaleFormulation(fromIngredients, 1);
  const newScaled = scaleFormulation(toIngredients, 1);

  const oldMap = new Map(fromIngredients.map((i) => [i.itemId, i]));
  const newMap = new Map(toIngredients.map((i) => [i.itemId, i]));
  const allIds = new Set([...oldMap.keys(), ...newMap.keys()]);

  const lines: VersionDiffLine[] = [];
  for (const itemId of allIds) {
    const o = oldMap.get(itemId);
    const n = newMap.get(itemId);
    const oldPct = toDec(o?.percentage ?? 0);
    const newPct = toDec(n?.percentage ?? 0);
    const oldCost = toDec(o?.unitCostPerKg ?? 0);
    const newCost = toDec(n?.unitCostPerKg ?? 0);

    let status: VersionDiffLine['status'] = 'unchanged';
    if (!o && n) status = 'added';
    else if (o && !n) status = 'removed';
    else if (!eqDec(oldPct, newPct) || !eqDec(oldCost, newCost)) status = 'changed';

    lines.push({
      itemId,
      itemName: n?.itemName || o?.itemName || itemId,
      status,
      oldPct: roundPct(oldPct, 4),
      newPct: roundPct(newPct, 4),
      deltaPct: roundPct(sub(newPct, oldPct), 4),
      oldCostPerKg: roundMoney(oldCost, 4),
      newCostPerKg: roundMoney(newCost, 4),
      deltaCostPerKg: roundMoney(sub(newCost, oldCost), 4),
    });
  }

  const deltaTotal = sub(newScaled.costPerKg, oldScaled.costPerKg);
  const deltaCostPct = toDec(oldScaled.costPerKg).gt(0)
    ? mul(div(deltaTotal, oldScaled.costPerKg), 100)
    : toDec(0);

  return {
    fromVersion,
    toVersion,
    oldTotalCostPerKg: oldScaled.costPerKg,
    newTotalCostPerKg: newScaled.costPerKg,
    deltaTotalCostPerKg: roundMoney(deltaTotal, 4),
    deltaCostPct: roundPct(deltaCostPct, 2),
    lines,
  };
}
