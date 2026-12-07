import Decimal from 'decimal.js';
import { normalizeNumericString } from './localization';

Decimal.set({
  precision: 28,
  rounding: Decimal.ROUND_HALF_UP,
});

export type NumericInput = string | number | Decimal | null | undefined;

export function toDec(value: NumericInput, fallback: string | number = 0): Decimal {
  if (value === null || value === undefined || value === '') {
    return new Decimal(fallback);
  }
  if (value instanceof Decimal) return value;
  const cleaned = typeof value === 'string' ? normalizeNumericString(value) : value;
  if (cleaned === '') return new Decimal(fallback);
  return new Decimal(cleaned);
}

export function add(...values: NumericInput[]): Decimal {
  return values.reduce<Decimal>((acc, v) => acc.plus(toDec(v)), new Decimal(0));
}

export function sub(a: NumericInput, b: NumericInput): Decimal {
  return toDec(a).minus(toDec(b));
}

export function mul(a: NumericInput, b: NumericInput): Decimal {
  return toDec(a).times(toDec(b));
}

export function div(a: NumericInput, b: NumericInput): Decimal {
  const denom = toDec(b);
  if (denom.isZero()) {
    throw new Error('DIVISION_BY_ZERO: Cannot divide by zero');
  }
  return toDec(a).dividedBy(denom);
}

export function safeDiv(a: NumericInput, b: NumericInput, fallback = 0): Decimal {
  const denom = toDec(b);
  if (denom.isZero()) return new Decimal(fallback);
  return toDec(a).dividedBy(denom);
}

export function roundMoney(value: NumericInput, places = 4): string {
  return toDec(value).toDecimalPlaces(places, Decimal.ROUND_HALF_UP).toFixed(places);
}

export function roundQty(value: NumericInput, places = 4): string {
  return toDec(value).toDecimalPlaces(places, Decimal.ROUND_HALF_UP).toFixed(places);
}

export function roundPct(value: NumericInput, places = 4): string {
  return toDec(value).toDecimalPlaces(places, Decimal.ROUND_HALF_UP).toFixed(places);
}

export function roundRate(value: NumericInput, places = 6): string {
  return toDec(value).toDecimalPlaces(places, Decimal.ROUND_HALF_UP).toFixed(places);
}

export function isZero(value: NumericInput, tolerance = '0.0001'): boolean {
  return toDec(value).abs().lte(new Decimal(tolerance));
}

export function eqDec(a: NumericInput, b: NumericInput, tolerance = '0.0001'): boolean {
  return toDec(a).minus(toDec(b)).abs().lte(new Decimal(tolerance));
}

export function maxDec(a: NumericInput, b: NumericInput): Decimal {
  const da = toDec(a);
  const db = toDec(b);
  return da.gte(db) ? da : db;
}

export function minDec(a: NumericInput, b: NumericInput): Decimal {
  const da = toDec(a);
  const db = toDec(b);
  return da.lte(db) ? da : db;
}

export function toNumber(value: NumericInput, places = 4): number {
  return Number(toDec(value).toDecimalPlaces(places, Decimal.ROUND_HALF_UP).toFixed(places));
}

export { Decimal };
