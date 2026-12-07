import {
  BUILTIN_UNITS,
  DEFAULT_SETTINGS_SPECS,
  INDUSTRIAL_DEPARTMENTS,
  SYSTEM_ROLES,
  WORLD_CURRENCIES,
  generateUuid,
  hashPassword,
  toDec,
  div,
  roundRate,
} from '@bravo/core';
import type { TenantConnection } from './manager';

export interface BootstrapTenantOptions {
  baseCurrency: string;
  countryCode: string;
  adminEmail: string;
  adminName: string;
  adminPassword: string;
  companyName: string;
}

export const DEFAULT_CHART_OF_ACCOUNTS = [
  // Level 1 Roots
  { code: '1000', parent: null, ar: 'الأصول', en: 'Assets', type: 'asset', normal: 'debit', level: 1, isGroup: true, simple: true },
  { code: '1100', parent: '1000', ar: 'الأصول المتداولة', en: 'Current Assets', type: 'asset', normal: 'debit', level: 2, isGroup: true, simple: true },
  { code: '1110', parent: '1100', ar: 'الخزينة الرئيسية', en: 'Main Cash Box', type: 'asset', normal: 'debit', level: 3, isGroup: false, simple: true },
  { code: '1111', parent: '1100', ar: 'صندوق الكاشير (POS)', en: 'POS Cash Drawer', type: 'asset', normal: 'debit', level: 3, isGroup: false, simple: true },
  { code: '1120', parent: '1100', ar: 'البنك التجاري', en: 'Commercial Bank', type: 'asset', normal: 'debit', level: 3, isGroup: false, simple: true },
  { code: '1130', parent: '1100', ar: 'حسابات العملاء (الذمم المدينة)', en: 'Accounts Receivable', type: 'asset', normal: 'debit', level: 3, isGroup: false, simple: true },
  { code: '1140', parent: '1100', ar: 'مخزون المواد الخام والكيماويات', en: 'Raw Materials Inventory', type: 'asset', normal: 'debit', level: 3, isGroup: false, simple: true },
  { code: '1141', parent: '1100', ar: 'مخزون العبوات والتغليف', en: 'Packaging Inventory', type: 'asset', normal: 'debit', level: 3, isGroup: false, simple: false },
  { code: '1142', parent: '1100', ar: 'إنتاج تحت التشغيل (WIP)', en: 'Work In Progress (WIP)', type: 'asset', normal: 'debit', level: 3, isGroup: false, simple: false },
  { code: '1143', parent: '1100', ar: 'مخزون المنتجات النهائية', en: 'Finished Goods Inventory', type: 'asset', normal: 'debit', level: 3, isGroup: false, simple: true },
  { code: '1150', parent: '1100', ar: 'ضريبة مدخلات (قابلة للخصم)', en: 'Input VAT Receivable', type: 'asset', normal: 'debit', level: 3, isGroup: false, simple: false },
  { code: '1200', parent: '1000', ar: 'الأصول الثابتة', en: 'Fixed Assets', type: 'asset', normal: 'debit', level: 2, isGroup: true, simple: false },
  { code: '1210', parent: '1200', ar: 'الخلاطات ومعدات التصنيع', en: 'Mixers & Blending Machinery', type: 'asset', normal: 'debit', level: 3, isGroup: false, simple: false },
  { code: '1290', parent: '1200', ar: 'مجمع الإهلاك', en: 'Accumulated Depreciation', type: 'asset', normal: 'credit', level: 3, isGroup: false, simple: false },

  { code: '2000', parent: null, ar: 'الالتزامات', en: 'Liabilities', type: 'liability', normal: 'credit', level: 1, isGroup: true, simple: true },
  { code: '2100', parent: '2000', ar: 'الالتزامات المتداولة', en: 'Current Liabilities', type: 'liability', normal: 'credit', level: 2, isGroup: true, simple: true },
  { code: '2110', parent: '2100', ar: 'حسابات الموردين (الذمم الدائنة)', en: 'Accounts Payable', type: 'liability', normal: 'credit', level: 3, isGroup: false, simple: true },
  { code: '2120', parent: '2100', ar: 'ضريبة القيمة المضافة المستحقة', en: 'Output VAT Payable', type: 'liability', normal: 'credit', level: 3, isGroup: false, simple: true },
  { code: '2130', parent: '2100', ar: 'مصروفات مستحقة وأجور', en: 'Accrued Expenses & Payroll', type: 'liability', normal: 'credit', level: 3, isGroup: false, simple: false },

  { code: '3000', parent: null, ar: 'حقوق الملكية', en: 'Equity', type: 'equity', normal: 'credit', level: 1, isGroup: true, simple: true },
  { code: '3100', parent: '3000', ar: 'رأس المال المدفوع', en: 'Paid-In Capital', type: 'equity', normal: 'credit', level: 2, isGroup: false, simple: true },
  { code: '3200', parent: '3000', ar: 'الأرباح المبقاة', en: 'Retained Earnings', type: 'equity', normal: 'credit', level: 2, isGroup: false, simple: false },

  { code: '4000', parent: null, ar: 'الإيرادات', en: 'Revenue', type: 'revenue', normal: 'credit', level: 1, isGroup: true, simple: true },
  { code: '4100', parent: '4000', ar: 'إيرادات المبيعات', en: 'Sales Revenue', type: 'revenue', normal: 'credit', level: 2, isGroup: false, simple: true },
  { code: '4110', parent: '4000', ar: 'مبيعات المنظفات', en: 'Detergents Sales', type: 'revenue', normal: 'credit', level: 2, isGroup: false, simple: false },
  { code: '4120', parent: '4000', ar: 'مبيعات مستحضرات التجميل', en: 'Cosmetics Sales', type: 'revenue', normal: 'credit', level: 2, isGroup: false, simple: false },
  { code: '4130', parent: '4000', ar: 'مبيعات العطور', en: 'Perfumes Sales', type: 'revenue', normal: 'credit', level: 2, isGroup: false, simple: false },
  { code: '4140', parent: '4000', ar: 'إيرادات الكورسات والكتب', en: 'Courses & Books Revenue', type: 'revenue', normal: 'credit', level: 2, isGroup: false, simple: true },
  { code: '4200', parent: '4000', ar: 'مردودات وخصومات المبيعات', en: 'Sales Returns & Discounts', type: 'revenue', normal: 'debit', level: 2, isGroup: false, simple: true },

  { code: '5000', parent: null, ar: 'المصروفات والتكاليف', en: 'Expenses & COGS', type: 'expense', normal: 'debit', level: 1, isGroup: true, simple: true },
  { code: '5100', parent: '5000', ar: 'تكلفة البضاعة المباعة (COGS)', en: 'Cost of Goods Sold', type: 'expense', normal: 'debit', level: 2, isGroup: false, simple: true },
  { code: '5110', parent: '5000', ar: 'تكاليف التصنيع المباشرة والعمالة', en: 'Direct Manufacturing Labor', type: 'expense', normal: 'debit', level: 2, isGroup: false, simple: false },
  { code: '5120', parent: '5000', ar: 'تكلفة الهالك والفاقد الإنتاجي', en: 'Production Waste & Scrap', type: 'expense', normal: 'debit', level: 2, isGroup: false, simple: false },
  { code: '5200', parent: '5000', ar: 'مصروفات تشغيلية وإدارية', en: 'Operating & Admin Expenses', type: 'expense', normal: 'debit', level: 2, isGroup: false, simple: true },
  { code: '5210', parent: '5000', ar: 'الكهرباء والمياه والطاقة', en: 'Electricity, Water & Utilities', type: 'expense', normal: 'debit', level: 2, isGroup: false, simple: false },
  { code: '5220', parent: '5000', ar: 'مصروف الإهلاك', en: 'Depreciation Expense', type: 'expense', normal: 'debit', level: 2, isGroup: false, simple: false },
  { code: '5230', parent: '5000', ar: 'التسويق والشحن والتوصيل', en: 'Marketing & Shipping', type: 'expense', normal: 'debit', level: 2, isGroup: false, simple: true },
  { code: '5240', parent: '5000', ar: 'تسويات وفروق الجرد', en: 'Inventory Adjustment Variance', type: 'expense', normal: 'debit', level: 2, isGroup: false, simple: false },
];

export async function bootstrapTenantDatabase(
  conn: TenantConnection,
  options: BootstrapTenantOptions
): Promise<{ adminUserId: string; defaultWarehouseId: string; fiscalPeriodId: string }> {
  // 1. System RBAC roles
  for (const role of SYSTEM_ROLES) {
    await conn.queryRaw(
      `INSERT INTO public.roles (id, code, name_ar, name_en, name_fr, is_system, permissions_json)
       VALUES ($1, $2, $3, $4, $5, $6, $7) ON CONFLICT (code) DO NOTHING`,
      [generateUuid(), role.code, role.nameAr, role.nameEn, role.nameFr, role.isSystem, JSON.stringify(role.permissions)]
    );
  }

  // 2. Built-in Units of Measure
  for (const u of BUILTIN_UNITS) {
    await conn.queryRaw(
      `INSERT INTO public.units_of_measure (
         id, code, name_ar, name_en, name_fr, dimension, category, factor_to_base,
         net_weight_g, net_volume_ml, units_per_pack, inner_unit_code, tare_weight_g,
         dimensions_cm, default_cost, notes, is_active, is_custom
       )
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,TRUE,FALSE)
       ON CONFLICT (code) DO NOTHING`,
      [
        generateUuid(),
        u.code,
        u.nameAr,
        u.nameEn,
        u.nameFr,
        u.dimension,
        u.category ?? 'measure',
        u.factorToBase,
        u.netWeightG ?? null,
        u.netVolumeMl ?? null,
        u.unitsPerPack ?? null,
        u.innerUnitCode ?? null,
        u.tareWeightG ?? null,
        u.dimensionsCm ?? null,
        u.defaultCost ?? null,
        u.notes ?? null,
      ]
    );
  }

  // 3. Currencies normalized to tenant's baseCurrency
  const baseDef = WORLD_CURRENCIES.find((c) => c.code === options.baseCurrency) ?? WORLD_CURRENCIES[0];
  const basePerUsd = toDec(baseDef.defaultRateToUsd);
  for (const c of WORLD_CURRENCIES) {
    const isBase = c.code === baseDef.code;
    // rateToBase = how many baseCurrency units equal 1 unit of currency c
    const rateToBase = isBase ? '1.000000' : roundRate(div(basePerUsd, toDec(c.defaultRateToUsd)), 6);
    await conn.queryRaw(
      `INSERT INTO public.currencies (id, code, symbol, name_ar, name_en, decimals, rate_to_base, is_base)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8) ON CONFLICT (code) DO NOTHING`,
      [generateUuid(), c.code, c.symbol, c.nameAr, c.nameEn, c.decimals, rateToBase, isBase]
    );
  }

  // 4. Industrial department subcategories
  for (const dept of Object.values(INDUSTRIAL_DEPARTMENTS)) {
    for (const sub of dept.defaultSubcategories) {
      await conn.queryRaw(
        `INSERT INTO public.categories (id, code, department, name_ar, name_en, name_fr, color_hex, is_custom)
         VALUES ($1, $2, $3, $4, $5, $6, $7, FALSE) ON CONFLICT (code) DO NOTHING`,
        [generateUuid(), sub.code, dept.code, sub.nameAr, sub.nameEn, sub.nameFr, dept.primaryColor]
      );
    }
  }

  // 5. Multi-level Chart of Accounts
  for (const acc of DEFAULT_CHART_OF_ACCOUNTS) {
    await conn.queryRaw(
      `INSERT INTO public.accounts (id, code, parent_code, name_ar, name_en, account_type, normal_balance, level, is_group, is_simplified_visible)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) ON CONFLICT (code) DO NOTHING`,
      [generateUuid(), acc.code, acc.parent, acc.ar, acc.en, acc.type, acc.normal, acc.level, acc.isGroup, acc.simple]
    );
  }

  // 6. Cost Centers
  const ccs = [
    { code: 'CC-DET', ar: 'مركز تكلفة خط المنظفات', en: 'Detergents Production Line', dept: 'detergents' },
    { code: 'CC-COS', ar: 'مركز تكلفة خط مستحضرات التجميل', en: 'Cosmetics Production Line', dept: 'cosmetics' },
    { code: 'CC-PER', ar: 'مركز تكلفة خط العطور', en: 'Perfumes Blending Line', dept: 'perfumes' },
    { code: 'CC-ADM', ar: 'الإدارة والمبيعات العامة', en: 'General Admin & Sales', dept: 'general' },
  ];
  for (const cc of ccs) {
    await conn.queryRaw(
      `INSERT INTO public.cost_centers (id, code, name_ar, name_en, department)
       VALUES ($1, $2, $3, $4, $5) ON CONFLICT (code) DO NOTHING`,
      [generateUuid(), cc.code, cc.ar, cc.en, cc.dept]
    );
  }

  // 7. Fiscal Periods (2026 & 2027)
  const fpId = generateUuid();
  await conn.queryRaw(
    `INSERT INTO public.fiscal_periods (id, code, name, start_date, end_date, status)
     VALUES ($1, 'FY-2026', 'السنة المالية 2026', '2026-01-01T00:00:00Z', '2026-12-31T23:59:59Z', 'open')
     ON CONFLICT (code) DO NOTHING`,
    [fpId]
  );
  await conn.queryRaw(
    `INSERT INTO public.fiscal_periods (id, code, name, start_date, end_date, status)
     VALUES ($1, 'FY-2027', 'السنة المالية 2027', '2027-01-01T00:00:00Z', '2027-12-31T23:59:59Z', 'open')
     ON CONFLICT (code) DO NOTHING`,
    [generateUuid()]
  );
  const existingFp = await conn.queryRaw<{ id: string }>(`SELECT id FROM public.fiscal_periods WHERE code = 'FY-2026'`);

  // 8. Default 10 Central Settings Engines
  for (const spec of DEFAULT_SETTINGS_SPECS) {
    let val = spec.defaultValue;
    if (spec.engine === 'currency_units' && spec.key === 'baseCurrency') val = options.baseCurrency;
    if (spec.engine === 'localization' && spec.key === 'countryCode') val = options.countryCode;

    const existing = await conn.queryRaw<{ id: string }>(
      `SELECT id FROM public.settings WHERE engine = $1 AND key = $2 AND section_scope = 'global'`,
      [spec.engine, spec.key]
    );
    if (existing.length === 0) {
      await conn.queryRaw(
        `INSERT INTO public.settings (id, engine, key, section_scope, value_json, default_json, enabled, updated_by)
         VALUES ($1, $2, $3, 'global', $4, $5, $6, 'bootstrap')`,
        [generateUuid(), spec.engine, spec.key, JSON.stringify(val), JSON.stringify(spec.defaultValue), spec.defaultEnabled]
      );
    }
  }

  // 9. Default Dedicated Warehouses (strictly isolated per industrial department)
  const whDetId = generateUuid();
  await conn.queryRaw(
    `INSERT INTO public.warehouses (id, code, name_ar, name_en, department, location, manager_name) VALUES
       ($1, 'WH-DET-RM', 'مستودع خامات المنظفات', 'Detergents Raw Materials Warehouse', 'detergents', $4, $5),
       ($2, 'WH-COS-RM', 'مستودع خامات التجميل (GMP)', 'Cosmetics GMP Raw Materials Warehouse', 'cosmetics', $4, $5),
       ($3, 'WH-PER-RM', 'مستودع زيوت وكحول العطور (ATEX)', 'Perfumes ATEX Oils & Alcohol Warehouse', 'perfumes', $4, $5)
     ON CONFLICT (code) DO NOTHING`,
    [whDetId, generateUuid(), generateUuid(), options.companyName, options.adminName]
  );
  const actualWh = await conn.queryRaw<{ id: string }>(`SELECT id FROM public.warehouses WHERE code = 'WH-DET-RM'`);

  // 10. Company Admin User (hashed with scrypt)
  const adminId = generateUuid();
  await conn.queryRaw(
    `INSERT INTO public.users (id, email, password_hash, full_name, role_code, is_active, seat_active, language, numeral_style)
     VALUES ($1, $2, $3, $4, 'company_admin', TRUE, TRUE, 'ar', 'western')
     ON CONFLICT (email) DO NOTHING`,
    [adminId, options.adminEmail.toLowerCase().trim(), hashPassword(options.adminPassword), options.adminName]
  );
  const actualAdmin = await conn.queryRaw<{ id: string }>(
    `SELECT id FROM public.users WHERE email = $1`,
    [options.adminEmail.toLowerCase().trim()]
  );

  return {
    adminUserId: actualAdmin[0]?.id ?? adminId,
    defaultWarehouseId: actualWh[0]?.id ?? whDetId,
    fiscalPeriodId: existingFp[0]?.id ?? fpId,
  };
}
