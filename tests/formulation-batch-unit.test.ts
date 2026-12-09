import { describe, expect, it } from 'vitest';
import { batchUnitMetrics, buildAllMeasurementUnits, unitToKg, targetWeightForBatchUnit } from '../apps/web/src/lib/unit-options';

const units = buildAllMeasurementUnits([]);
const unit = (code: string) => units.find((u) => u.code === code)!;

describe('formulation batch selected unit', () => {
  it('calculates mass unit price from total batch cost', () => {
    const kg = batchUnitMetrics(100, 2534.15, unit('kg'), 1.035)!;
    const g = batchUnitMetrics(100, 2534.15, unit('g'), 1.035)!;
    expect(kg.quantity).toBeCloseTo(100);
    expect(kg.costPerUnit).toBeCloseTo(25.3415);
    expect(g.quantity).toBeCloseTo(100000);
    expect(g.costPerUnit).toBeCloseTo(0.0253415);
  });
  it('uses finished product density for volume and sized packs', () => {
    const l = batchUnitMetrics(100, 2534.15, unit('l'), 1.035)!;
    expect(l.quantity).toBeCloseTo(100 / 1.035);
    expect(l.costPerUnit).toBeCloseTo(2534.15 / (100 / 1.035));
    const pack = { ...unit('l'), code: 'bottle-test', dimension: 'count' as const, netVolumeMl: 500, netWeightG: null };
    expect(unitToKg(1, pack, 1.035)).toBeCloseTo(0.5175);
    expect(batchUnitMetrics(100, 2534.15, pack, 1.035)!.costPerUnit).toBeCloseTo(l.costPerUnit / 2);
  });
  it('does not report volume quantities or unit cost without a density', () => {
    expect(batchUnitMetrics(100, 2534.15, unit('l'), null)).toBeNull();
    expect(batchUnitMetrics(100, 2534.15, unit('kg'), null)!.quantity).toBe(100);
  });
  it('compares the same selected volume across tiers using each tier density', () => {
    const vipKg = targetWeightForBatchUnit(20, unit('l'), 1.04)!;
    const economyKg = targetWeightForBatchUnit(20, unit('l'), 1.004)!;
    expect(vipKg).toBeCloseTo(20.8);
    expect(economyKg).toBeCloseTo(20.08);
    expect(batchUnitMetrics(vipKg, 200, unit('l'), 1.04)!.quantity).toBeCloseTo(20);
    expect(batchUnitMetrics(economyKg, 100, unit('l'), 1.004)!.quantity).toBeCloseTo(20);
    expect(targetWeightForBatchUnit(20, unit('l'), null)).toBeNull();
    expect(targetWeightForBatchUnit(20, unit('kg'), null)).toBeCloseTo(20);
  });

});
