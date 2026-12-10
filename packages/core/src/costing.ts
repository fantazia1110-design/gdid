import { add, div, mul, safeDiv, sub, toDec, roundMoney, roundPct, roundQty, type NumericInput } from './math';

export interface CostingIngredientInput {
  name: string;
  itemId?: string;
  percentage: string | number;
  pricePerKg: string | number;
}

export interface CostingEngineInput {
  scenarioName?: string;
  orderWeightKg: string | number;
  unitWeightGrams: string | number;
  /** Optional explicit container count override; if omitted, derived from orderWeightKg / unitWeightGrams */
  explicitUnits?: number | null;
  wastePct: string | number;
  ingredients: CostingIngredientInput[];
  // Operating costs (total for the batch/order)
  laborCost: string | number;
  electricityCost: string | number;
  waterCost: string | number;
  depreciationCost: string | number;
  fillingCost: string | number;
  extraExpenses: string | number;
  // Packaging costs PER UNIT (bottle, cap, label) + carton per carton
  bottleCostPerUnit: string | number;
  capCostPerUnit: string | number;
  labelCostPerUnit: string | number;
  extraPackagingPerUnit?: string | number;
  unitsPerCarton: number;
  cartonCost: string | number;
  // Taxes & Pricing
  taxPct: string | number;
  /** User-entered target selling price per unit (before tax) */
  sellingPricePerUnit?: string | number | null;
  /** Desired profit margin % (on selling price) used to compute suggested selling price */
  desiredMarginPct: string | number;
  /** Optional fixed monthly/batch overhead for break-even analysis */
  fixedOverheadCost?: string | number;
}

export interface CostingEngineOutput {
  // All 14 required outputs from Section 12
  theoreticalUnits: number;
  expectedUnitsAfterWaste: number;
  totalRawMaterialsCost: string;
  totalOperatingCost: string;
  totalFillingCost: string;
  totalPackagingCost: string;
  totalWrappingCartonCost: string;
  extraExpensesCost: string;
  wasteCostEstimate: string;
  subtotalOrderCost: string;
  taxAmount: string;
  totalOrderCost: string;
  costPerKg: string;
  unitCost: string;
  suggestedSellingPrice: string;
  effectiveSellingPrice: string;
  unitProfit: string;
  orderProfit: string;
  profitMarginPct: string;
  markupPct: string;
  breakEvenUnits: number;
  totalIngredientPct: string;
  breakdown: {
    labor: string;
    electricity: string;
    water: string;
    depreciation: string;
    bottles: string;
    caps: string;
    labels: string;
    extraPackaging: string;
    cartons: string;
    cartonCount: number;
  };
  ingredientLines: {
    name: string;
    itemId?: string;
    percentage: string;
    qtyKg: string;
    pricePerKg: string;
    totalCost: string;
  }[];
}

export function calculateCosting(input: CostingEngineInput): CostingEngineOutput {
  const orderKg = toDec(input.orderWeightKg);
  const unitG = toDec(input.unitWeightGrams);
  if (orderKg.lte(0)) throw new Error('INVALID_INPUT: orderWeightKg must be > 0');
  if (unitG.lte(0)) throw new Error('INVALID_INPUT: unitWeightGrams must be > 0');

  const wastePct = toDec(input.wastePct);
  if (wastePct.lt(0) || wastePct.gte(100)) {
    throw new Error('INVALID_INPUT: wastePct must be between 0 and < 100');
  }

  const orderGrams = mul(orderKg, 1000);
  const theoreticalUnits =
    input.explicitUnits && input.explicitUnits > 0
      ? Math.floor(input.explicitUnits)
      : Math.floor(div(orderGrams, unitG).toNumber());

  const usableRatio = sub(1, div(wastePct, 100));
  const expectedUnitsAfterWaste = Math.max(1, Math.floor(mul(theoreticalUnits, usableRatio).toNumber()));

  let totalRaw = toDec(0);
  let totalPct = toDec(0);
  const ingredientLines = input.ingredients.map((ing) => {
    const pct = toDec(ing.percentage);
    const qtyKg = mul(orderKg, div(pct, 100));
    const price = toDec(ing.pricePerKg);
    const lineCost = mul(qtyKg, price);
    totalPct = totalPct.plus(pct);
    totalRaw = totalRaw.plus(lineCost);
    return {
      name: ing.name,
      itemId: ing.itemId,
      percentage: roundPct(pct, 4),
      qtyKg: roundQty(qtyKg, 4),
      pricePerKg: roundMoney(price, 4),
      totalCost: roundMoney(lineCost, 4),
    };
  });

  const labor = toDec(input.laborCost);
  const electricity = toDec(input.electricityCost);
  const water = toDec(input.waterCost);
  const depreciation = toDec(input.depreciationCost);
  const filling = toDec(input.fillingCost);
  const extraExpenses = toDec(input.extraExpenses);

  const totalOperating = add(labor, electricity, water, depreciation);

  // Packaging is consumed for expected filled units (bottles/caps/labels/cartons)
  const unitsForPkg = toDec(expectedUnitsAfterWaste);
  const bottles = mul(unitsForPkg, toDec(input.bottleCostPerUnit));
  const caps = mul(unitsForPkg, toDec(input.capCostPerUnit));
  const labels = mul(unitsForPkg, toDec(input.labelCostPerUnit));
  const extraPkg = mul(unitsForPkg, toDec(input.extraPackagingPerUnit ?? 0));
  const totalPackaging = add(bottles, caps, labels, extraPkg);

  const perCarton = Math.max(1, Math.floor(input.unitsPerCarton || 12));
  const cartonCount = Math.ceil(expectedUnitsAfterWaste / perCarton);
  const cartons = mul(cartonCount, toDec(input.cartonCost));

  const wasteCostEstimate = mul(totalRaw, div(wastePct, 100));

  const subtotal = add(totalRaw, totalOperating, filling, totalPackaging, cartons, extraExpenses);
  const taxPct = toDec(input.taxPct);
  const taxAmount = mul(subtotal, div(taxPct, 100));
  const totalOrder = add(subtotal, taxAmount);

  const costPerKg = div(totalRaw, orderKg);
  const unitCost = div(totalOrder, expectedUnitsAfterWaste);

  // Margin formula: price = cost / (1 - margin)
  const desiredMargin = toDec(input.desiredMarginPct);
  const marginDenom = sub(1, div(desiredMargin, 100));
  const suggestedSellingPrice = marginDenom.gt(0)
    ? div(unitCost, marginDenom)
    : mul(unitCost, 2);

  const effectivePrice =
    input.sellingPricePerUnit !== null &&
    input.sellingPricePerUnit !== undefined &&
    input.sellingPricePerUnit !== '' &&
    toDec(input.sellingPricePerUnit).gt(0)
      ? toDec(input.sellingPricePerUnit)
      : suggestedSellingPrice;

  const unitProfit = sub(effectivePrice, unitCost);
  const orderProfit = mul(unitProfit, expectedUnitsAfterWaste);
  const profitMarginPct = mul(safeDiv(unitProfit, effectivePrice, 0), 100);
  const markupPct = mul(safeDiv(unitProfit, unitCost, 0), 100);

  // Break-even: fixedCosts / contributionMarginPerUnit
  const variablePerUnit = add(
    safeDiv(totalRaw, expectedUnitsAfterWaste, 0),
    toDec(input.bottleCostPerUnit),
    toDec(input.capCostPerUnit),
    toDec(input.labelCostPerUnit),
    toDec(input.extraPackagingPerUnit ?? 0),
    safeDiv(cartons, expectedUnitsAfterWaste, 0)
  );
  const fixedPool = add(
    totalOperating,
    filling,
    extraExpenses,
    toDec(input.fixedOverheadCost ?? 0)
  );
  const contribution = sub(effectivePrice, variablePerUnit);
  const breakEvenUnits = contribution.gt(0)
    ? Math.ceil(div(fixedPool, contribution).toNumber())
    : 0;

  return {
    theoreticalUnits,
    expectedUnitsAfterWaste,
    totalRawMaterialsCost: roundMoney(totalRaw, 4),
    totalOperatingCost: roundMoney(totalOperating, 4),
    totalFillingCost: roundMoney(filling, 4),
    totalPackagingCost: roundMoney(totalPackaging, 4),
    totalWrappingCartonCost: roundMoney(cartons, 4),
    extraExpensesCost: roundMoney(extraExpenses, 4),
    wasteCostEstimate: roundMoney(wasteCostEstimate, 4),
    subtotalOrderCost: roundMoney(subtotal, 4),
    taxAmount: roundMoney(taxAmount, 4),
    totalOrderCost: roundMoney(totalOrder, 4),
    costPerKg: roundMoney(costPerKg, 4),
    unitCost: roundMoney(unitCost, 4),
    suggestedSellingPrice: roundMoney(suggestedSellingPrice, 4),
    effectiveSellingPrice: roundMoney(effectivePrice, 4),
    unitProfit: roundMoney(unitProfit, 4),
    orderProfit: roundMoney(orderProfit, 4),
    profitMarginPct: roundPct(profitMarginPct, 2),
    markupPct: roundPct(markupPct, 2),
    breakEvenUnits,
    totalIngredientPct: roundPct(totalPct, 4),
    breakdown: {
      labor: roundMoney(labor, 4),
      electricity: roundMoney(electricity, 4),
      water: roundMoney(water, 4),
      depreciation: roundMoney(depreciation, 4),
      bottles: roundMoney(bottles, 4),
      caps: roundMoney(caps, 4),
      labels: roundMoney(labels, 4),
      extraPackaging: roundMoney(extraPkg, 4),
      cartons: roundMoney(cartons, 4),
      cartonCount,
    },
    ingredientLines,
  };
}

export interface PlannedVsActualVariance {
  plannedTotal: string;
  actualTotal: string;
  varianceAmount: string;
  variancePct: string;
  status: 'favorable' | 'unfavorable' | 'on_budget';
  plannedUnitCost: string;
  actualUnitCost: string;
}

export function comparePlannedVsActual(
  plannedTotal: NumericInput,
  actualTotal: NumericInput,
  plannedUnits: NumericInput,
  actualUnits: NumericInput
): PlannedVsActualVariance {
  const p = toDec(plannedTotal);
  const a = toDec(actualTotal);
  const variance = sub(a, p);
  const variancePct = p.gt(0) ? mul(div(variance, p), 100) : toDec(0);
  const status = variance.abs().lte('0.01')
    ? 'on_budget'
    : variance.lt(0)
      ? 'favorable'
      : 'unfavorable';

  return {
    plannedTotal: roundMoney(p, 4),
    actualTotal: roundMoney(a, 4),
    varianceAmount: roundMoney(variance, 4),
    variancePct: roundPct(variancePct, 2),
    status,
    plannedUnitCost: roundMoney(safeDiv(p, plannedUnits, 0), 4),
    actualUnitCost: roundMoney(safeDiv(a, actualUnits, 0), 4),
  };
}
