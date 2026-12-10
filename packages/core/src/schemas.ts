import { z } from 'zod';
import { normalizeNumericString } from './localization';

export const numericStringSchema = z
  .union([z.number(), z.string()])
  .transform((v) => (typeof v === 'string' ? normalizeNumericString(v) : String(v).trim()))
  .refine(
    (v) => v !== '' && !Number.isNaN(Number(v)) && Number.isFinite(Number(v)),
    'Must be a valid finite number'
  );

export const positiveNumericSchema = numericStringSchema.refine((v) => Number(v) > 0, 'Must be greater than 0');
export const nonNegativeNumericSchema = numericStringSchema.refine((v) => Number(v) >= 0, 'Must be >= 0');

export const loginSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(6),
  tenantSlug: z.preprocess(
    (v) => (typeof v === 'string' && v.trim() === '' ? undefined : typeof v === 'string' ? v.trim() : v),
    z.string().min(2).max(64).optional()
  ),
  deviceName: z.string().max(120).optional(),
  deviceFingerprint: z.string().max(128).optional(),
  platform: z.enum(['web', 'windows', 'android', 'ios', 'ipados']).default('web'),
});

export const createTenantSchema = z.object({
  slug: z.string().min(2).max(48).regex(/^[a-z0-9-]+$/, 'Lowercase alphanumeric and hyphens only'),
  companyName: z.string().min(2).max(160),
  countryCode: z.string().length(2).default('EG'),
  baseCurrency: z.string().length(3).default('EGP'),
  contactEmail: z.string().email(),
  phone: z.string().max(40).optional().default(''),
  taxId: z.string().max(60).optional().default(''),
  planCode: z.string().min(2).default('enterprise_annual'),
  saleType: z.enum(['monthly', 'annual', 'lifetime']),
  seatLimit: z.number().int().min(1).max(5000),
  priceAmount: nonNegativeNumericSchema,
  currency: z.string().length(3).default('USD'),
  durationMonths: z.number().int().min(1).max(120).optional(),
  cloudSupportMonths: z.number().int().min(0).max(120).optional().default(12),
  adminEmail: z.string().email(),
  adminName: z.string().min(2).max(120),
  adminPassword: z.string().min(8).max(128),
  isBetaCanary: z.boolean().optional().default(false),
});

export const createItemSchema = z.object({
  code: z.string().min(2).max(48),
  barcode: z.string().max(64).optional().default(''),
  nameAr: z.string().min(1).max(180),
  nameEn: z.string().min(1).max(180),
  itemType: z.enum([
    'raw_material', 'oil', 'fragrance', 'chemical', 'bottle', 'jar', 'jerrycan',
    'cap', 'label', 'carton', 'production_supply', 'finished_good',
  ]),
  department: z.enum(['detergents', 'cosmetics', 'perfumes', 'general']).default('general'),
  categoryCode: z.string().max(64).optional().default('general'),
  uomCode: z.string().min(1).max(32).default('kg'),
  densityGPerMl: z.union([z.number(), z.string(), z.null()]).optional(),
  allocationPolicy: z.enum(['FIFO', 'FEFO']).default('FEFO'),
  purchasePrice: nonNegativeNumericSchema.default('0'),
  salePrice: nonNegativeNumericSchema.default('0'),
  minStock: nonNegativeNumericSchema.default('0'),
  maxStock: nonNegativeNumericSchema.default('1000'),
  defaultWarehouseId: z.string().optional(),
  rackLocation: z.string().max(60).optional().default(''),
  imageUrl: z.string().max(500).optional().default(''),
  initialQty: nonNegativeNumericSchema.optional().default('0'),
  initialLot: z.string().max(64).optional(),
  initialExpiry: z.string().optional().nullable(),
});

export const formulationQualityTierSchema = z.enum(['vip', 'medium', 'economy']);

export const updateFormulationQualitySchema = z.object({
  qualityTier: formulationQualityTierSchema,
});

export const formulationIngredientInputSchema = z.object({
  itemId: z.string().min(1),
  additionOrder: z.number().int().min(1),
  phase: z.string().max(16).optional().default('A'),
  percentage: positiveNumericSchema,
  notes: z.string().max(300).optional().default(''),
});

export const formulationTierVariantInputSchema = z.object({
  qualityTier: formulationQualityTierSchema,
  densityGPerMl: z.union([z.number(), z.string(), z.null()]).optional(),
  notes: z.string().max(1000).optional().default(''),
  ingredients: z.array(formulationIngredientInputSchema).min(1),
});

export const createFormulationSchema = z.object({
  code: z.string().min(2).max(48),
  nameAr: z.string().min(1).max(180),
  nameEn: z.string().min(1).max(180),
  department: z.enum(['detergents', 'cosmetics', 'perfumes']),
  subcategory: z.string().min(1).max(80),
  qualityTier: formulationQualityTierSchema.optional().default('medium'),
  description: z.string().max(2000).optional().default(''),
  imageUrl: z.string().max(500).optional().default(''),
  baseBatchSizeKg: positiveNumericSchema.default('100'),
  densityGPerMl: z.union([z.number(), z.string(), z.null()]).optional(),
  safetyPrecautions: z.string().max(2000).optional().default(''),
  equipmentRequired: z.string().max(1000).optional().default(''),
  finalSpecs: z.string().max(1000).optional().default(''),
  notes: z.string().max(2000).optional().default(''),
  changeSummary: z.string().max(500).optional().default('Initial formulation'),
  ingredients: z.array(formulationIngredientInputSchema).min(1),
  tierVariants: z.array(formulationTierVariantInputSchema).max(3).optional(),
  steps: z.array(z.object({
    stepNo: z.number().int().min(1),
    title: z.string().min(1).max(180),
    instruction: z.string().min(1).max(2000),
    stirringMinutes: z.number().int().min(0).default(15),
    stirringRpm: z.number().int().min(0).default(300),
    temperatureC: z.number().min(-20).max(300).default(25),
    equipment: z.string().max(180).optional().default(''),
  })).optional().default([]),
});

export const createMoSchema = z.object({
  formulationId: z.string().min(1),
  warehouseId: z.string().min(1),
  finishedItemId: z.string().optional().nullable(),
  plannedWeightKg: positiveNumericSchema,
  unitWeightG: positiveNumericSchema.default('250'),
  plannedOverhead: nonNegativeNumericSchema.optional().default('0'),
  notes: z.string().max(1000).optional().default(''),
  packagingItems: z.array(z.object({
    itemId: z.string().min(1),
    role: z.enum(['packaging', 'label', 'carton']).default('packaging'),
    qtyPerUnit: positiveNumericSchema.default('1'),
  })).optional().default([]),
});

export const createInvoiceSchema = z.object({
  invoiceType: z.enum(['sales', 'purchase', 'sales_return', 'purchase_return', 'expense', 'credit_note', 'debit_note']),
  partnerId: z.string().optional().nullable(),
  warehouseId: z.string().optional().nullable(),
  currencyCode: z.string().length(3).default('EGP'),
  exchangeRate: positiveNumericSchema.optional(),
  discountAmount: nonNegativeNumericSchema.optional().default('0'),
  taxPct: nonNegativeNumericSchema.optional().default('14'),
  paidAmount: nonNegativeNumericSchema.optional().default('0'),
  paymentMethod: z.enum(['cash', 'card', 'bank_transfer', 'credit']).optional().default('cash'),
  notes: z.string().max(1000).optional().default(''),
  operationId: z.string().max(128).optional(),
  items: z.array(z.object({
    itemId: z.string().optional().nullable(),
    description: z.string().min(1).max(240),
    qty: positiveNumericSchema,
    unitPrice: nonNegativeNumericSchema,
    uomCode: z.string().max(32).optional().default('pcs'),
    lotNumber: z.string().max(64).optional(),
    expiryDate: z.string().optional().nullable(),
  })).min(1),
});

export const syncPushSchema = z.object({
  deviceId: z.string().min(1).max(128),
  operations: z.array(z.object({
    operationId: z.string().min(8).max(128),
    entityType: z.enum(['item', 'partner', 'stock_movement', 'invoice', 'manufacturing_order', 'journal_entry', 'setting']),
    entityId: z.string().min(1).max(128),
    action: z.enum(['create', 'update', 'adjust', 'issue', 'receive', 'transition']),
    baseVersion: z.number().int().min(0).optional(),
    payload: z.record(z.unknown()),
    createdAtClient: z.string(),
    safeThresholdWarning: z.string().optional().nullable(),
  })).min(1).max(200),
});
