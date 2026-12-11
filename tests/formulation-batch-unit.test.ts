import { describe, expect, it } from 'vitest';
import {
  batchUnitMetrics,
  buildAllMeasurementUnits,
  priceUnitFactorForProductWeight,
  unitToKg,
  kgToUnit,
  targetWeightForBatchUnit,
} from '../apps/web/src/lib/unit-options';

const units = buildAllMeasurementUnits([]);
const unit = (code: string) => units.find((u) => u.code === code)!;

describe('formulation batch selected unit', () => {
  it('excludes volume units from mass-scalable choices', () => {
    const scalable = buildAllMeasurementUnits([], { scalableOnly: true });
    expect(scalable.some((u) => u.dimension === 'volume')).toBe(false);
    expect(scalable.some((u) => u.code === 'kg')).toBe(true);
  });

  it('calculates mass-unit quantities and unit costs', () => {
    const kg = batchUnitMetrics(100, 2534.15, unit('kg'))!;
    const g = batchUnitMetrics(100, 2534.15, unit('g'))!;
    expect(kg.quantity).toBeCloseTo(100);
    expect(kg.costPerUnit).toBeCloseTo(25.3415);
    expect(g.quantity).toBeCloseTo(100000);
    expect(g.costPerUnit).toBeCloseTo(0.0253415);
  });

  it('supports count packs only when an explicit net weight is available', () => {
    const pack = { ...unit('pcs'), code: 'pack_500g', dimension: 'count' as const, netWeightG: 500, netVolumeMl: null };
    expect(unitToKg(2, pack)).toBeCloseTo(1);
    expect(kgToUnit(1, pack)).toBeCloseTo(2);
    expect(batchUnitMetrics(100, 250, pack)!.costPerUnit).toBeCloseTo(1.25);
    expect(targetWeightForBatchUnit(2, pack)).toBeCloseTo(1);
  });

  it('does not convert volume units to a batch mass or sale-price factor', () => {
    expect(unitToKg(1, unit('l'))).toBeNull();
    expect(kgToUnit(1, unit('l'))).toBeNull();
    expect(priceUnitFactorForProductWeight(unit('l'), 500)).toBeNull();
    expect(batchUnitMetrics(100, 2534.15, unit('l'))).toBeNull();
    expect(targetWeightForBatchUnit(20, unit('l'))).toBeNull();
  });

  it('calculates sale-price factors only from explicit mass relationships', () => {
    expect(priceUnitFactorForProductWeight(unit('kg'), 500)).toBeCloseTo(2);
    expect(priceUnitFactorForProductWeight(unit('kg'), 0)).toBeNull();
    const weightedPack = { ...unit('pcs'), code: 'pack_250g', dimension: 'count' as const, netWeightG: 250, netVolumeMl: null };
    expect(priceUnitFactorForProductWeight(weightedPack, 50)).toBeCloseTo(5);
  });

  it('keeps mass-based comparisons on the same explicit batch quantity', () => {
    const targetKg = targetWeightForBatchUnit(20, unit('kg'))!;
    const metrics = batchUnitMetrics(targetKg, 200, unit('kg'))!;
    expect(targetKg).toBeCloseTo(20);
    expect(metrics.quantity).toBeCloseTo(20);
    expect(metrics.costPerUnit).toBeCloseTo(10);
  });
});
