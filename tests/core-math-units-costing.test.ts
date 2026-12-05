import { describe, it, expect } from 'vitest';
import {
  toDec,
  roundMoney,
  convertUnit,
  scaleFormulation,
  diffFormulationVersions,
  calculateCosting,
  comparePlannedVsActual,
  validateDoubleEntryLines,
} from '@bravo/core';

describe('Exact Decimal Math & Units Conversion Engine', () => {
  it('avoids IEEE-754 floating-point drift on financial totals', () => {
    const sum = toDec('0.1').plus('0.2');
    expect(sum.toString()).toBe('0.3');
    expect(roundMoney(toDec('19.995'), 2)).toBe('20.00');
    expect(roundMoney(toDec('1234.5678'), 2)).toBe('1234.57');
  });

  it('converts within the same dimension accurately (mass and volume)', () => {
    const kgToG = convertUnit(2.5, 'kg', 'g');
    expect(kgToG.value.toNumber()).toBe(2500);

    const lToMl = convertUnit(1.25, 'l', 'ml');
    expect(lToMl.value.toNumber()).toBe(1250);

    const cm3ToMl = convertUnit(50, 'cm3', 'ml');
    expect(cm3ToMl.value.toNumber()).toBe(50);
  });

  it('BLOCKS mass↔volume conversion when density is missing, zero, or negative', () => {
    expect(() => convertUnit(1000, 'g', 'ml')).toThrow();
    expect(() => convertUnit(1, 'kg', 'l', { densityGPerMl: null })).toThrow();
    expect(() => convertUnit(500, 'ml', 'g', { densityGPerMl: 0 })).toThrow();
    expect(() => convertUnit(500, 'ml', 'g', { densityGPerMl: -0.8 })).toThrow();
  });

  it('converts mass↔volume accurately when positive density is provided', () => {
    // Ethanol 96% density ~ 0.800 g/ml => 800 g = 1000 ml = 1 L
    const res = convertUnit(800, 'g', 'ml', { densityGPerMl: '0.800' });
    expect(res.value.toDecimalPlaces(2).toNumber()).toBe(1000);

    const back = convertUnit(1, 'l', 'kg', { densityGPerMl: '1.05' });
    expect(back.value.toDecimalPlaces(3).toNumber()).toBe(1.05);
  });
});

describe('Formulation Scaling, Versioning & Diff', () => {
  const sampleIngredients = [
    { itemId: '1', itemCode: 'RM-W', itemName: 'RO Water', additionOrder: 1, phase: 'A', percentage: 80, densityGPerMl: 1.0, unitCostPerKg: 2 },
    { itemId: '2', itemCode: 'RM-S', itemName: 'SLES 70%', additionOrder: 2, phase: 'A', percentage: 15, densityGPerMl: 1.05, unitCostPerKg: 90 },
    { itemId: '3', itemCode: 'RM-F', itemName: 'Fragrance', additionOrder: 3, phase: 'B', percentage: 5, densityGPerMl: 0.92, unitCostPerKg: 400 },
  ];

  it('scales ratios identically across 1 kg, 100 kg, and 1000 kg with exact cost/kg', () => {
    const s1 = scaleFormulation(sampleIngredients, 1, 1.02);
    const s100 = scaleFormulation(sampleIngredients, 100, 1.02);
    const s1000 = scaleFormulation(sampleIngredients, 1000, 1.02);

    expect(Number(s1.totalPercentage)).toBe(100);
    expect(s1.costPerKg).toBe(s100.costPerKg);
    expect(s100.costPerKg).toBe(s1000.costPerKg);
    expect(Number(s100.costPerKg)).toBeCloseTo(35.1, 4);
    expect(Number(s100.totalIngredientCost)).toBeCloseTo(3510, 2);
    expect(Number(s1000.ingredients[2].qtyKg)).toBeCloseTo(50, 4);
  });

  it('produces accurate side-by-side version diff', () => {
    const v2 = [
      { ...sampleIngredients[0], percentage: 78 },
      { ...sampleIngredients[1], percentage: 15 },
      { ...sampleIngredients[2], percentage: 7 },
    ];
    const diff = diffFormulationVersions(1, sampleIngredients, 2, v2);
    expect(diff.fromVersion).toBe(1);
    expect(diff.toVersion).toBe(2);
    const frag = diff.lines.find((l) => l.itemId === '3');
    expect(frag?.status).toBe('changed');
    expect(Number(frag?.deltaPct)).toBe(2);
    expect(Number(diff.deltaTotalCostPerKg)).toBeGreaterThan(0);
  });
});

describe('14-Metric Costing Engine & Planned vs Actual Variance', () => {
  it('computes all costing & profitability metrics accurately', () => {
    const out = calculateCosting({
      orderWeightKg: 100,
      unitWeightGrams: 1000,
      wastePct: 2,
      ingredients: [
        { name: 'Water', percentage: 80, pricePerKg: 1 },
        { name: 'Active', percentage: 20, pricePerKg: 100 },
      ],
      laborCost: 500,
      electricityCost: 200,
      waterCost: 50,
      depreciationCost: 100,
      fillingCost: 150,
      extraExpenses: 100,
      bottleCostPerUnit: 5,
      capCostPerUnit: 1,
      labelCostPerUnit: 1,
      unitsPerCarton: 10,
      cartonCost: 10,
      taxPct: 14,
      sellingPricePerUnit: 80,
      desiredMarginPct: 40,
    });

    expect(Number(out.theoreticalUnits)).toBe(100);
    expect(Number(out.expectedUnitsAfterWaste)).toBe(98);
    expect(Number(out.totalRawMaterialsCost)).toBeCloseTo(2080, 2);
    expect(Number(out.unitCost)).toBeGreaterThan(0);
    expect(Number(out.suggestedSellingPrice)).toBeGreaterThan(Number(out.unitCost));
    expect(Number(out.breakEvenUnits)).toBeGreaterThan(0);
    expect(Number(out.profitMarginPct)).toBeGreaterThan(0);
  });

  it('compares planned vs actual manufacturing costs accurately', () => {
    const v = comparePlannedVsActual(toDec('10000'), toDec('10500'));
    expect(Number(v.varianceAmount)).toBe(500);
    expect(Number(v.variancePct)).toBe(5);
    expect(v.status).toBe('unfavorable');
  });

  it('validates balanced double-entry journal lines and rejects unbalanced ones', () => {
    const ok = validateDoubleEntryLines([
      { accountCode: '1101', debit: 100, credit: 0 },
      { accountCode: '4101', debit: 0, credit: 100 },
    ]);
    expect(ok.isBalanced).toBe(true);

    expect(() =>
      validateDoubleEntryLines([
        { accountCode: '1101', debit: 100, credit: 0 },
        { accountCode: '4101', debit: 0, credit: 99.99 },
      ])
    ).toThrow();
  });
});
