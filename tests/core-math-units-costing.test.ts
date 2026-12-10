import { describe, it, expect } from 'vitest';
import {
  add,
  toDec,
  roundMoney,
  convertUnit,
  convertUnitCost,
  BUILTIN_UNITS,
  UNIT_QUICK_TEMPLATES,
  DEFAULT_SETTINGS_SPECS,
  formatUnitLabel,
  scaleFormulation,
  diffFormulationVersions,
  calculateCosting,
  comparePlannedVsActual,
  validateDoubleEntryLines,
  resolveNumeralStyle,
  normalizeDigitsToWestern,
  normalizeNumericString,
  parseLocalizedNumber,
  formatDigits,
  formatNumber,
  formatCurrency,
  FORMULATION_QUALITY_TIERS,
  FORMULATION_QUALITY_TIER_LIST,
  normalizeQualityTier,
  getQualityTierLabel,
  createFormulationSchema,
  convertLocalizedDigitsInText,
  convertViaUsd,
  numericStringSchema,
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

  it('rejects direct mass↔volume conversions instead of guessing a factor', () => {
    expect(() => convertUnit(1000, 'g', 'ml')).toThrow(/Cannot convert between mass/);
    expect(() => convertUnit(1, 'kg', 'l')).toThrow(/Cannot convert between mass/);
    expect(() => convertUnit(500, 'ml', 'g')).toThrow(/Cannot convert between mass/);
  });

  it('rebases inventory unit costs only through explicit mass relationships', () => {
    expect(convertUnitCost('50', 'kg', 'kg').toFixed(4)).toBe('50.0000');
    expect(convertUnitCost('2', 'g', 'kg').toFixed(4)).toBe('2000.0000');
    expect(convertUnitCost('50', 'sack_25kg', 'kg', { customUnits: UNIT_QUICK_TEMPLATES }).toFixed(4)).toBe('2.0000');
    expect(() => convertUnitCost('100', 'l', 'kg')).toThrow(/Cannot convert between mass/);
    expect(() => convertUnitCost('100', 'ctn_4x4l', 'kg', { customUnits: UNIT_QUICK_TEMPLATES })).toThrow(/Incompatible dimensions/);
  });
});

describe('Formulation Scaling, Versioning & Diff', () => {
  const sampleIngredients = [
    { itemId: '1', itemCode: 'RM-W', itemName: 'RO Water', additionOrder: 1, phase: 'A', percentage: 80, unitCostPerKg: 2 },
    { itemId: '2', itemCode: 'RM-S', itemName: 'SLES 70%', additionOrder: 2, phase: 'A', percentage: 15, unitCostPerKg: 90 },
    { itemId: '3', itemCode: 'RM-F', itemName: 'Fragrance', additionOrder: 3, phase: 'B', percentage: 5, unitCostPerKg: 400 },
  ];

  it('scales ratios identically across 1 kg, 100 kg, and 1000 kg with exact cost/kg', () => {
    const s1 = scaleFormulation(sampleIngredients, 1);
    const s100 = scaleFormulation(sampleIngredients, 100);
    const s1000 = scaleFormulation(sampleIngredients, 1000);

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

describe('Automatic Arabic / English Numeral System Engine', () => {
  it('resolves auto mode by UI locale and preserves explicit overrides', () => {
    expect(resolveNumeralStyle('auto', 'ar')).toBe('arabic_indic');
    expect(resolveNumeralStyle('auto', 'en')).toBe('western');
    expect(resolveNumeralStyle('auto', 'fr')).toBe('western');
    expect(resolveNumeralStyle('western', 'ar')).toBe('western');
    expect(resolveNumeralStyle('arabic_indic', 'en')).toBe('arabic_indic');
    expect(resolveNumeralStyle(undefined, 'ar')).toBe('arabic_indic');
  });

  it('normalizes Eastern Arabic-Indic & Persian digits in toDec, Zod schemas, and FX conversion', () => {
    expect(normalizeDigitsToWestern('١٢٣٬٤٥٦٫٧٨٪')).toBe('123,456.78%');
    expect(normalizeDigitsToWestern('۴۲٫۵۰')).toBe('42.50');
    expect(normalizeNumericString('١٬٢٥٠٫٧٥')).toBe('1250.75');
    expect(parseLocalizedNumber('٢٥٠٫٥')).toBe(250.5);
    expect(add('١٬٢٥٠٫٢٥', '٢٤٩٫٧٥').toFixed(2)).toBe('1500.00');
    expect(toDec('١٬٢٥٠٫٢٥').plus(toDec('٢٤٩٫٧٥')).toFixed(2)).toBe('1500.00');
    expect(numericStringSchema.parse('١٩٬٩٩٥٫٥')).toBe('19995.5');
    expect(convertViaUsd('١٠٠', 'USD', 'EGP', { USD: 1, EGP: 50 })).toBe(5000);
  });

  it('formats numbers & currencies cleanly without corrupting currency dots or prose periods', () => {
    expect(formatNumber(72500.5, { decimals: 2, numeralStyle: 'arabic_indic', locale: 'ar' })).toBe('٧٢٬٥٠٠٫٥٠');
    expect(formatNumber('٧٢٬٥٠٠٫٥', { decimals: 2, numeralStyle: 'western', locale: 'ar' })).toBe('72,500.50');
    expect(formatCurrency(2534.15, 'EGP', { numeralStyle: 'auto', locale: 'ar' })).toBe('٢٬٥٣٤٫١٥ ج.م');
    expect(formatCurrency(2534.15, 'EGP', { numeralStyle: 'auto', locale: 'en' })).toBe('EGP 2,534.15');
    expect(formatCurrency(2534.15, 'EGP', { numeralStyle: 'auto', locale: 'fr' })).toBe('2,534.15 LE');
    expect(formatDigits('السعر 1,250.50 ج.م فقط.', 'arabic_indic')).toBe('السعر ١٬٢٥٠٫٥٠ ج.م فقط.');
    expect(formatDigits('السعر ١٬٢٥٠٫٥٠ ج.م فقط.', 'western')).toBe('السعر 1,250.50 ج.م فقط.');
  });

  it('protects technical tokens (URLs, emails, UUIDs, hex, hashes, SKUs, crypto) while converting UI numbers', () => {
    const sample =
      'تاريخ 2026-12-06 18:10:17 · إصدار 2027.4.1 · SKU RM-WTR-01 · AES-256-GCM · SHA-256 · Ed25519 · #0284c7 · owner@bravo-erp.com · https://example.com/v2/items/42 · 8fc2bd3a-1381-4e20-9395-8bf02b275211 · fac0360def0a596d · 264.7 KB · +20 · 72.50%';
    const ar = convertLocalizedDigitsInText(sample, 'arabic_indic');
    expect(ar).toContain('٢٠٢٦-١٢-٠٦ ١٨:١٠:١٧');
    expect(ar).toContain('٢٠٢٧.٤.١');
    expect(ar).toContain('RM-WTR-01');
    expect(ar).toContain('AES-256-GCM');
    expect(ar).toContain('SHA-256');
    expect(ar).toContain('Ed25519');
    expect(ar).toContain('#0284c7');
    expect(ar).toContain('owner@bravo-erp.com');
    expect(ar).toContain('https://example.com/v2/items/42');
    expect(ar).toContain('8fc2bd3a-1381-4e20-9395-8bf02b275211');
    expect(ar).toContain('fac0360def0a596d');
    expect(ar).toContain('٢٦٤٫٧ KB');
    expect(ar).toContain('+٢٠');
    expect(ar).toContain('٧٢٫٥٠%');

    // Converting back to western restores ASCII digits cleanly
    expect(convertLocalizedDigitsInText(ar, 'western')).toBe(sample);
  });

  it('supports customizable Arabic decimal separators, thousands separators, and percent sign', () => {
    expect(
      formatNumber(12450.75, {
        decimals: 2,
        numeralStyle: 'arabic_indic',
        arabicDecimalSep: 'momayyez',
        thousandsSep: 'auto',
      })
    ).toBe('١٢٬٤٥٠٫٧٥');
    expect(
      formatNumber(12450.75, {
        decimals: 2,
        numeralStyle: 'arabic_indic',
        arabicDecimalSep: 'dot',
        thousandsSep: 'comma',
      })
    ).toBe('١٢,٤٥٠.٧٥');
    expect(
      formatNumber(12450.75, {
        decimals: 2,
        numeralStyle: 'arabic_indic',
        arabicDecimalSep: 'comma',
        thousandsSep: 'space',
      })
    ).toBe('١٢\u202F٤٥٠,٧٥');
    expect(
      formatNumber(12450.75, {
        decimals: 2,
        numeralStyle: 'arabic_indic',
        arabicDecimalSep: 'dot',
        thousandsSep: 'none',
      })
    ).toBe('١٢٤٥٠.٧٥');
    expect(
      convertLocalizedDigitsInText('ضريبة 14.5% وإجمالي 1,250.75 — كود WH-DET-01', 'arabic_indic', {
        arabicDecimalSep: 'dot',
        thousandsSep: 'none',
        arabicPercentSign: 'arabic',
      })
    ).toBe('ضريبة ١٤.٥٪ وإجمالي ١٢٥٠.٧٥ — كود WH-DET-01');
  });

  it('supports built-in ton, 24 quick packaging templates, unit label display modes, and custom container/carton conversions', () => {
    expect(BUILTIN_UNITS.some((u) => u.code === 'ton')).toBe(true);
    expect(UNIT_QUICK_TEMPLATES.length).toBeGreaterThanOrEqual(24);
    expect(DEFAULT_SETTINGS_SPECS.length).toBe(64);
    expect(DEFAULT_SETTINGS_SPECS.some((s) => s.engine === 'currency_units' && s.key === 'unitBadgeShape')).toBe(true);
    expect(formatUnitLabel('kg', [], { display: 'short_ar' })).toBe('كجم');
    expect(formatUnitLabel('kg', [], { display: 'name_ar' })).toBe('كيلوجرام');
    expect(formatUnitLabel('kg', [], { display: 'name_en' })).toBe('Kilogram');
    expect(formatUnitLabel('l', [], { display: 'code' })).toBe('L');
    expect(formatUnitLabel('oz', [], { display: 'name_ar' })).toBe('أونصة');
    expect(formatUnitLabel('lb', [], { display: 'name_ar' })).toBe('رطل');

    // 1.5 ton -> 1500 kg
    expect(convertUnit(1.5, 'ton', 'kg').value.toNumber()).toBe(1500);

    // Custom 4L jerrycan + mass-sized carton with an explicit net weight
    const customUnits = [
      ...UNIT_QUICK_TEMPLATES,
      {
        code: 'ctn_24x500g',
        nameAr: 'كرتونة 24 عبوة 500 جم',
        nameEn: 'Carton 24x500g',
        nameFr: 'Carton 24x500g',
        dimension: 'count' as const,
        category: 'carton' as const,
        factorToBase: '24',
        unitsPerPack: '24',
        netWeightG: '12000',
        tareWeightG: '650',
        defaultCost: '18.5',
        isActive: true,
        isCustom: true,
      },
    ];

    // 3 jerrycans (4L each) -> 12 L
    expect(convertUnit(3, 'jrc_4l', 'l', { customUnits }).value.toNumber()).toBe(12);
    // Generic drum / IBC counts have no assumed physical capacity; named package templates are explicit.
    expect(() => convertUnit(1, 'drum', 'kg', { customUnits })).toThrow(/Incompatible dimensions/);
    expect(() => convertUnit(1, 'ibc', 'l', { customUnits })).toThrow(/Incompatible dimensions/);
    expect(convertUnit(1, 'ibc_1000l', 'l', { customUnits }).value.toNumber()).toBe(1000);
    expect(() => convertUnitCost('100', 'ibc', 'kg', { customUnits })).toThrow(/Incompatible dimensions/);
    // 2 sacks (25kg each) -> 50000 g
    expect(convertUnit(2, 'sack_25kg', 'g', { customUnits }).value.toNumber()).toBe(50000);
    // 5 cartons (24 pcs each) -> 120 pcs
    expect(convertUnit(5, 'ctn_24x500g', 'pcs', { customUnits }).value.toNumber()).toBe(120);
    // 5 cartons (12 kg net each) -> 60 kg (count -> mass bridge via netWeightG)
    expect(convertUnit(5, 'ctn_24x500g', 'kg', { customUnits }).value.toNumber()).toBe(60);
    // 30 kg -> 2.5 cartons (mass -> count bridge via netWeightG)
    expect(convertUnit(30, 'kg', 'ctn_24x500g', { customUnits }).value.toNumber()).toBe(2.5);
    // Arabic digits supported seamlessly in convertUnit
    expect(convertUnit('٢', 'drum_200kg', 'kg', { customUnits }).value.toNumber()).toBe(400);
    // Unit display modes
    expect(formatUnitLabel('jrc_4l', customUnits, { locale: 'ar', display: 'name_ar' })).toBe('جركن 4 لتر');
    expect(formatUnitLabel('jrc_4l', customUnits, { locale: 'ar', display: 'code' })).toBe('jrc_4l');
    expect(formatUnitLabel('jrc_4l', customUnits, { locale: 'ar', display: 'both' })).toBe('جركن 4 لتر (jrc_4l)');
  });

  it('classifies formulation quality tiers (VIP high, medium, commercial economy)', () => {
    expect(FORMULATION_QUALITY_TIER_LIST.map((t) => t.code)).toEqual(['vip', 'medium', 'economy']);
    expect(FORMULATION_QUALITY_TIERS.vip.rank).toBeGreaterThan(FORMULATION_QUALITY_TIERS.medium.rank);
    expect(FORMULATION_QUALITY_TIERS.medium.rank).toBeGreaterThan(FORMULATION_QUALITY_TIERS.economy.rank);
    expect(normalizeQualityTier('vip')).toBe('vip');
    expect(normalizeQualityTier('HIGH')).toBe('vip');
    expect(normalizeQualityTier('commercial')).toBe('economy');
    expect(normalizeQualityTier('economy')).toBe('economy');
    expect(normalizeQualityTier(undefined)).toBe('medium');
    expect(getQualityTierLabel('vip', 'ar')).toBe('جودة عالية VIP');
    expect(getQualityTierLabel('medium', 'ar', true)).toBe('متوسطة');
    expect(getQualityTierLabel('economy', 'ar')).toBe('جودة شعبية تجارية');
    expect(getQualityTierLabel('vip', 'en', true)).toBe('VIP High');

    const parsed = createFormulationSchema.parse({
      code: 'FM-TEST-1',
      nameAr: 'تركيبة تجريبية',
      nameEn: 'Test Formula',
      department: 'detergents',
      subcategory: 'dish_liquid',
      qualityTier: 'economy',
      ingredients: [{ itemId: 'itm-1', additionOrder: 1, percentage: 100 }],
    });
    expect(parsed.qualityTier).toBe('economy');
    expect(() =>
      createFormulationSchema.parse({
        code: 'FM-BAD',
        nameAr: 'x',
        nameEn: 'x',
        department: 'detergents',
        subcategory: 'dish_liquid',
        qualityTier: 'invalid_tier',
        ingredients: [{ itemId: 'itm-1', additionOrder: 1, percentage: 100 }],
      })
    ).toThrow();
  });
});
