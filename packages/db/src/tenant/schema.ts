import {
  pgTable,
  text,
  integer,
  boolean,
  numeric,
  timestamp,
  index,
} from 'drizzle-orm/pg-core';

/**
 * PER-TENANT ISOLATED DATABASE SCHEMA
 * STRICT RULE: Single schema `public` ONLY. Every customer receives a dedicated
 * PostgreSQL database running this exact schema, constraints, indexes, and version.
 * NEVER create per-user schemas.
 */

export const schemaMigrations = pgTable('schema_migrations', {
  version: integer('version').primaryKey(),
  name: text('name').notNull(),
  checksum: text('checksum').notNull(),
  backupId: text('backup_id'),
  appliedAt: timestamp('applied_at', { withTimezone: true }).notNull().defaultNow(),
});

export const roles = pgTable('roles', {
  id: text('id').primaryKey(),
  code: text('code').notNull().unique(),
  nameAr: text('name_ar').notNull(),
  nameEn: text('name_en').notNull(),
  nameFr: text('name_fr').notNull().default(''),
  isSystem: boolean('is_system').notNull().default(false),
  permissionsJson: text('permissions_json').notNull().default('{}'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const users = pgTable('users', {
  id: text('id').primaryKey(),
  email: text('email').notNull().unique(),
  passwordHash: text('password_hash').notNull(),
  fullName: text('full_name').notNull(),
  roleCode: text('role_code').notNull().default('employee'),
  phone: text('phone').notNull().default(''),
  isActive: boolean('is_active').notNull().default(true),
  seatActive: boolean('seat_active').notNull().default(true),
  language: text('language').notNull().default('ar'),
  numeralStyle: text('numeral_style').notNull().default('western'),
  lastLoginAt: timestamp('last_login_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const userSessions = pgTable('user_sessions', {
  id: text('id').primaryKey(),
  userId: text('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  tokenHash: text('token_hash').notNull().unique(),
  deviceFingerprint: text('device_fingerprint').notNull().default('web-default'),
  deviceName: text('device_name').notNull().default('Web Browser'),
  platform: text('platform').notNull().default('web'),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  revokedAt: timestamp('revoked_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index('idx_user_sessions_user').on(t.userId)]);

export const unitsOfMeasure = pgTable('units_of_measure', {
  id: text('id').primaryKey(),
  code: text('code').notNull().unique(),
  nameAr: text('name_ar').notNull(),
  nameEn: text('name_en').notNull(),
  nameFr: text('name_fr').notNull().default(''),
  dimension: text('dimension').notNull(), // mass | volume | count | length | area
  category: text('category').notNull().default('measure'), // measure | container | carton
  factorToBase: numeric('factor_to_base', { precision: 18, scale: 8 }).notNull(),
  netWeightG: numeric('net_weight_g', { precision: 18, scale: 4 }),
  netVolumeMl: numeric('net_volume_ml', { precision: 18, scale: 4 }),
  unitsPerPack: numeric('units_per_pack', { precision: 18, scale: 4 }),
  innerUnitCode: text('inner_unit_code'),
  tareWeightG: numeric('tare_weight_g', { precision: 18, scale: 4 }),
  dimensionsCm: text('dimensions_cm'),
  defaultCost: numeric('default_cost', { precision: 18, scale: 4 }),
  notes: text('notes'),
  isActive: boolean('is_active').notNull().default(true),
  isCustom: boolean('is_custom').notNull().default(false),
});

export const currencies = pgTable('currencies', {
  id: text('id').primaryKey(),
  code: text('code').notNull().unique(),
  symbol: text('symbol').notNull(),
  nameAr: text('name_ar').notNull(),
  nameEn: text('name_en').notNull(),
  decimals: integer('decimals').notNull().default(2),
  rateToBase: numeric('rate_to_base', { precision: 18, scale: 6 }).notNull().default('1.000000'),
  isBase: boolean('is_base').notNull().default(false),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const exchangeRateHistory = pgTable('exchange_rate_history', {
  id: text('id').primaryKey(),
  currencyCode: text('currency_code').notNull(),
  rateToBase: numeric('rate_to_base', { precision: 18, scale: 6 }).notNull(),
  source: text('source').notNull().default('manual'),
  recordedBy: text('recorded_by').notNull().default('system'),
  recordedAt: timestamp('recorded_at', { withTimezone: true }).notNull().defaultNow(),
});

export const categories = pgTable('categories', {
  id: text('id').primaryKey(),
  code: text('code').notNull().unique(),
  department: text('department').notNull(), // detergents | cosmetics | perfumes | general
  nameAr: text('name_ar').notNull(),
  nameEn: text('name_en').notNull(),
  nameFr: text('name_fr').notNull().default(''),
  colorHex: text('color_hex').notNull().default('#2563EB'),
  isCustom: boolean('is_custom').notNull().default(false),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const warehouses = pgTable('warehouses', {
  id: text('id').primaryKey(),
  code: text('code').notNull().unique(),
  nameAr: text('name_ar').notNull(),
  nameEn: text('name_en').notNull(),
  location: text('location').notNull().default(''),
  managerName: text('manager_name').notNull().default(''),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const items = pgTable('items', {
  id: text('id').primaryKey(),
  code: text('code').notNull().unique(),
  barcode: text('barcode').notNull().default(''),
  nameAr: text('name_ar').notNull(),
  nameEn: text('name_en').notNull(),
  itemType: text('item_type').notNull(), // raw_material | oil | fragrance | chemical | bottle | jar | jerrycan | cap | label | carton | production_supply | finished_good
  department: text('department').notNull().default('general'),
  categoryCode: text('category_code').notNull().default('general'),
  uomCode: text('uom_code').notNull().default('kg'),
  densityGPerMl: numeric('density_g_ml', { precision: 12, scale: 6 }),
  allocationPolicy: text('allocation_policy').notNull().default('FEFO'), // FIFO | FEFO
  purchasePrice: numeric('purchase_price', { precision: 18, scale: 4 }).notNull().default('0.0000'),
  avgCost: numeric('avg_cost', { precision: 18, scale: 4 }).notNull().default('0.0000'),
  salePrice: numeric('sale_price', { precision: 18, scale: 4 }).notNull().default('0.0000'),
  minStock: numeric('min_stock', { precision: 18, scale: 4 }).notNull().default('0.0000'),
  maxStock: numeric('max_stock', { precision: 18, scale: 4 }).notNull().default('1000.0000'),
  defaultWarehouseId: text('default_warehouse_id').references(() => warehouses.id),
  rackLocation: text('rack_location').notNull().default(''),
  preferredSupplierId: text('preferred_supplier_id'),
  imageUrl: text('image_url').notNull().default(''),
  imagesJson: text('images_json').notNull().default('[]'),
  lastMovementAt: timestamp('last_movement_at', { withTimezone: true }),
  isActive: boolean('is_active').notNull().default(true),
  version: integer('version').notNull().default(1),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index('idx_items_dept_type').on(t.department, t.itemType)]);

export const stockBatches = pgTable('stock_batches', {
  id: text('id').primaryKey(),
  itemId: text('item_id').notNull().references(() => items.id, { onDelete: 'cascade' }),
  warehouseId: text('warehouse_id').notNull().references(() => warehouses.id),
  lotNumber: text('lot_number').notNull(),
  receivedDate: timestamp('received_date', { withTimezone: true }).notNull().defaultNow(),
  expiryDate: timestamp('expiry_date', { withTimezone: true }),
  qtyOnHand: numeric('qty_on_hand', { precision: 18, scale: 4 }).notNull().default('0.0000'),
  qtyReserved: numeric('qty_reserved', { precision: 18, scale: 4 }).notNull().default('0.0000'),
  unitCost: numeric('unit_cost', { precision: 18, scale: 4 }).notNull().default('0.0000'),
  status: text('status').notNull().default('available'), // available | quarantined | depleted | expired
  notes: text('notes').notNull().default(''),
  version: integer('version').notNull().default(1),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index('idx_batches_item_wh').on(t.itemId, t.warehouseId, t.status)]);

export const stockMovements = pgTable('stock_movements', {
  id: text('id').primaryKey(),
  movementType: text('movement_type').notNull(), // in | out | transfer_in | transfer_out | adjustment | reserve | release | mo_issue | mo_receipt | scrap | return
  itemId: text('item_id').notNull().references(() => items.id),
  batchId: text('batch_id').references(() => stockBatches.id),
  warehouseId: text('warehouse_id').notNull().references(() => warehouses.id),
  qty: numeric('qty', { precision: 18, scale: 4 }).notNull(),
  unitCost: numeric('unit_cost', { precision: 18, scale: 4 }).notNull().default('0.0000'),
  totalCost: numeric('total_cost', { precision: 18, scale: 4 }).notNull().default('0.0000'),
  docType: text('doc_type').notNull().default('manual'),
  docId: text('doc_id').notNull().default(''),
  notes: text('notes').notNull().default(''),
  createdBy: text('created_by').notNull().default('system'),
  operationId: text('operation_id').unique(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index('idx_movements_item_date').on(t.itemId, t.createdAt)]);

export const formulations = pgTable('formulations', {
  id: text('id').primaryKey(),
  code: text('code').notNull().unique(),
  nameAr: text('name_ar').notNull(),
  nameEn: text('name_en').notNull(),
  department: text('department').notNull(), // detergents | cosmetics | perfumes
  subcategory: text('subcategory').notNull(),
  qualityTier: text('quality_tier').notNull().default('medium'), // vip | medium | economy
  description: text('description').notNull().default(''),
  imageUrl: text('image_url').notNull().default(''),
  imagesJson: text('images_json').notNull().default('[]'),
  baseBatchSizeKg: numeric('base_batch_size_kg', { precision: 18, scale: 4 }).notNull().default('100.0000'),
  densityGPerMl: numeric('density_g_ml', { precision: 12, scale: 6 }),
  currentVersion: integer('current_version').notNull().default(1),
  status: text('status').notNull().default('approved'), // draft | approved | archived
  safetyPrecautions: text('safety_precautions').notNull().default(''),
  equipmentRequired: text('equipment_required').notNull().default(''),
  finalSpecs: text('final_specs').notNull().default(''),
  qcTestsJson: text('qc_tests_json').notNull().default('[]'),
  notes: text('notes').notNull().default(''),
  finishedItemId: text('finished_item_id').references(() => items.id),
  version: integer('version').notNull().default(1),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const formulationVersions = pgTable('formulation_versions', {
  id: text('id').primaryKey(),
  formulationId: text('formulation_id').notNull().references(() => formulations.id, { onDelete: 'cascade' }),
  versionNo: integer('version_no').notNull(),
  changeSummary: text('change_summary').notNull().default(''),
  status: text('status').notNull().default('draft'), // draft | approved | archived
  totalPct: numeric('total_pct', { precision: 10, scale: 4 }).notNull().default('100.0000'),
  costPerKg: numeric('cost_per_kg', { precision: 18, scale: 4 }).notNull().default('0.0000'),
  costPerLiter: numeric('cost_per_liter', { precision: 18, scale: 4 }),
  approvedBy: text('approved_by'),
  approvedAt: timestamp('approved_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index('idx_fv_formula').on(t.formulationId, t.versionNo)]);

export const formulationIngredients = pgTable('formulation_ingredients', {
  id: text('id').primaryKey(),
  versionId: text('version_id').notNull().references(() => formulationVersions.id, { onDelete: 'cascade' }),
  itemId: text('item_id').notNull().references(() => items.id),
  additionOrder: integer('addition_order').notNull().default(1),
  phase: text('phase').notNull().default('A'),
  percentage: numeric('percentage', { precision: 10, scale: 4 }).notNull(),
  qtyGrams: numeric('qty_grams', { precision: 18, scale: 4 }).notNull(),
  densityGPerMl: numeric('density_g_ml', { precision: 12, scale: 6 }),
  unitCostSnapshot: numeric('unit_cost_snapshot', { precision: 18, scale: 4 }).notNull().default('0.0000'),
  notes: text('notes').notNull().default(''),
});

export const formulationSteps = pgTable('formulation_steps', {
  id: text('id').primaryKey(),
  versionId: text('version_id').notNull().references(() => formulationVersions.id, { onDelete: 'cascade' }),
  stepNo: integer('step_no').notNull(),
  title: text('title').notNull(),
  instruction: text('instruction').notNull(),
  stirringMinutes: integer('stirring_minutes').notNull().default(15),
  stirringRpm: integer('stirring_rpm').notNull().default(300),
  temperatureC: numeric('temperature_c', { precision: 8, scale: 2 }).notNull().default('25.00'),
  equipment: text('equipment').notNull().default(''),
});

export const costingScenarios = pgTable('costing_scenarios', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  formulationId: text('formulation_id').references(() => formulations.id, { onDelete: 'set null' }),
  inputJson: text('input_json').notNull(),
  resultJson: text('result_json').notNull(),
  createdBy: text('created_by').notNull().default('system'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const manufacturingOrders = pgTable('manufacturing_orders', {
  id: text('id').primaryKey(),
  orderNo: text('order_no').notNull().unique(),
  formulationId: text('formulation_id').notNull().references(() => formulations.id),
  versionId: text('version_id').notNull().references(() => formulationVersions.id),
  finishedItemId: text('finished_item_id').references(() => items.id),
  warehouseId: text('warehouse_id').notNull().references(() => warehouses.id),
  department: text('department').notNull(),
  plannedWeightKg: numeric('planned_weight_kg', { precision: 18, scale: 4 }).notNull(),
  unitWeightG: numeric('unit_weight_g', { precision: 18, scale: 4 }).notNull().default('250.0000'),
  plannedUnits: integer('planned_units').notNull().default(0),
  completedUnits: integer('completed_units').notNull().default(0),
  wasteQtyKg: numeric('waste_qty_kg', { precision: 18, scale: 4 }).notNull().default('0.0000'),
  scrapUnits: integer('scrap_units').notNull().default(0),
  status: text('status').notNull().default('draft'), // draft | approved | in_progress | qc_pending | completed | cancelled
  plannedRawCost: numeric('planned_raw_cost', { precision: 18, scale: 4 }).notNull().default('0.0000'),
  plannedPkgCost: numeric('planned_pkg_cost', { precision: 18, scale: 4 }).notNull().default('0.0000'),
  plannedOverhead: numeric('planned_overhead', { precision: 18, scale: 4 }).notNull().default('0.0000'),
  actualRawCost: numeric('actual_raw_cost', { precision: 18, scale: 4 }).notNull().default('0.0000'),
  actualPkgCost: numeric('actual_pkg_cost', { precision: 18, scale: 4 }).notNull().default('0.0000'),
  actualOverhead: numeric('actual_overhead', { precision: 18, scale: 4 }).notNull().default('0.0000'),
  outputLotNumber: text('output_lot_number').notNull().default(''),
  parentMoId: text('parent_mo_id'),
  notes: text('notes').notNull().default(''),
  createdBy: text('created_by').notNull().default('system'),
  approvedBy: text('approved_by'),
  approvedAt: timestamp('approved_at', { withTimezone: true }),
  startedAt: timestamp('started_at', { withTimezone: true }),
  completedAt: timestamp('completed_at', { withTimezone: true }),
  version: integer('version').notNull().default(1),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const moMaterials = pgTable('mo_materials', {
  id: text('id').primaryKey(),
  moId: text('mo_id').notNull().references(() => manufacturingOrders.id, { onDelete: 'cascade' }),
  itemId: text('item_id').notNull().references(() => items.id),
  materialRole: text('material_role').notNull().default('raw'), // raw | packaging | label | carton
  requiredQty: numeric('required_qty', { precision: 18, scale: 4 }).notNull(),
  reservedQty: numeric('reserved_qty', { precision: 18, scale: 4 }).notNull().default('0.0000'),
  issuedQty: numeric('issued_qty', { precision: 18, scale: 4 }).notNull().default('0.0000'),
  wasteQty: numeric('waste_qty', { precision: 18, scale: 4 }).notNull().default('0.0000'),
  uomCode: text('uom_code').notNull().default('kg'),
  plannedUnitCost: numeric('planned_unit_cost', { precision: 18, scale: 4 }).notNull().default('0.0000'),
  actualUnitCost: numeric('actual_unit_cost', { precision: 18, scale: 4 }).notNull().default('0.0000'),
});

export const moStages = pgTable('mo_stages', {
  id: text('id').primaryKey(),
  moId: text('mo_id').notNull().references(() => manufacturingOrders.id, { onDelete: 'cascade' }),
  stageNo: integer('stage_no').notNull(),
  stageName: text('stage_name').notNull(),
  status: text('status').notNull().default('pending'), // pending | running | done | failed
  operatorName: text('operator_name').notNull().default(''),
  temperatureC: numeric('temperature_c', { precision: 8, scale: 2 }),
  stirringRpm: integer('stirring_rpm'),
  durationMin: integer('duration_min'),
  startedAt: timestamp('started_at', { withTimezone: true }),
  completedAt: timestamp('completed_at', { withTimezone: true }),
  notes: text('notes').notNull().default(''),
});

export const stockReservations = pgTable('stock_reservations', {
  id: text('id').primaryKey(),
  moId: text('mo_id').notNull().references(() => manufacturingOrders.id, { onDelete: 'cascade' }),
  itemId: text('item_id').notNull().references(() => items.id),
  batchId: text('batch_id').notNull().references(() => stockBatches.id),
  warehouseId: text('warehouse_id').notNull().references(() => warehouses.id),
  qtyReserved: numeric('qty_reserved', { precision: 18, scale: 4 }).notNull(),
  qtyIssued: numeric('qty_issued', { precision: 18, scale: 4 }).notNull().default('0.0000'),
  status: text('status').notNull().default('active'), // active | issued | released
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const qcInspections = pgTable('qc_inspections', {
  id: text('id').primaryKey(),
  inspectionNo: text('inspection_no').notNull().unique(),
  inspectionType: text('inspection_type').notNull(), // incoming | in_process | final
  moId: text('mo_id').references(() => manufacturingOrders.id, { onDelete: 'set null' }),
  batchId: text('batch_id').references(() => stockBatches.id, { onDelete: 'set null' }),
  itemId: text('item_id').references(() => items.id, { onDelete: 'set null' }),
  formulationId: text('formulation_id').references(() => formulations.id, { onDelete: 'set null' }),
  lotNumber: text('lot_number').notNull().default(''),
  status: text('status').notNull().default('pending'), // pending | approved | rejected
  parametersJson: text('parameters_json').notNull().default('[]'),
  inspectorName: text('inspector_name').notNull().default(''),
  approvedBy: text('approved_by'),
  decidedAt: timestamp('decided_at', { withTimezone: true }),
  quarantinedBatch: boolean('quarantined_batch').notNull().default(false),
  notes: text('notes').notNull().default(''),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const partners = pgTable('partners', {
  id: text('id').primaryKey(),
  code: text('code').notNull().unique(),
  partnerType: text('partner_type').notNull(), // customer | supplier | both
  name: text('name').notNull(),
  phone: text('phone').notNull().default(''),
  email: text('email').notNull().default(''),
  address: text('address').notNull().default(''),
  countryCode: text('country_code').notNull().default('EG'),
  currencyCode: text('currency_code').notNull().default('EGP'),
  taxId: text('tax_id').notNull().default(''),
  creditLimit: numeric('credit_limit', { precision: 18, scale: 4 }).notNull().default('100000.0000'),
  balance: numeric('balance', { precision: 18, scale: 4 }).notNull().default('0.0000'),
  rating: numeric('rating', { precision: 4, scale: 2 }).notNull().default('4.50'),
  imageUrl: text('image_url').notNull().default(''),
  notes: text('notes').notNull().default(''),
  isActive: boolean('is_active').notNull().default(true),
  version: integer('version').notNull().default(1),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const purchaseRequests = pgTable('purchase_requests', {
  id: text('id').primaryKey(),
  requestNo: text('request_no').notNull().unique(),
  sourceMoId: text('source_mo_id').references(() => manufacturingOrders.id, { onDelete: 'set null' }),
  status: text('status').notNull().default('open'), // open | quoted | ordered | cancelled
  itemsJson: text('items_json').notNull().default('[]'),
  notes: text('notes').notNull().default(''),
  requestedBy: text('requested_by').notNull().default('system'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const supplierQuotes = pgTable('supplier_quotes', {
  id: text('id').primaryKey(),
  quoteNo: text('quote_no').notNull().unique(),
  requestId: text('request_id').references(() => purchaseRequests.id, { onDelete: 'set null' }),
  supplierId: text('supplier_id').notNull().references(() => partners.id),
  currencyCode: text('currency_code').notNull().default('EGP'),
  totalAmount: numeric('total_amount', { precision: 18, scale: 4 }).notNull(),
  leadTimeDays: integer('lead_time_days').notNull().default(5),
  status: text('status').notNull().default('pending'), // pending | selected | rejected
  itemsJson: text('items_json').notNull().default('[]'),
  notes: text('notes').notNull().default(''),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const purchaseOrders = pgTable('purchase_orders', {
  id: text('id').primaryKey(),
  poNo: text('po_no').notNull().unique(),
  supplierId: text('supplier_id').notNull().references(() => partners.id),
  warehouseId: text('warehouse_id').notNull().references(() => warehouses.id),
  requestId: text('request_id').references(() => purchaseRequests.id, { onDelete: 'set null' }),
  currencyCode: text('currency_code').notNull().default('EGP'),
  exchangeRate: numeric('exchange_rate', { precision: 18, scale: 6 }).notNull().default('1.000000'),
  subtotal: numeric('subtotal', { precision: 18, scale: 4 }).notNull().default('0.0000'),
  tax: numeric('tax', { precision: 18, scale: 4 }).notNull().default('0.0000'),
  total: numeric('total', { precision: 18, scale: 4 }).notNull().default('0.0000'),
  status: text('status').notNull().default('draft'), // draft | approved | received | invoiced | cancelled
  expectedDate: timestamp('expected_date', { withTimezone: true }),
  notes: text('notes').notNull().default(''),
  createdBy: text('created_by').notNull().default('system'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const poItems = pgTable('po_items', {
  id: text('id').primaryKey(),
  poId: text('po_id').notNull().references(() => purchaseOrders.id, { onDelete: 'cascade' }),
  itemId: text('item_id').notNull().references(() => items.id),
  qtyOrdered: numeric('qty_ordered', { precision: 18, scale: 4 }).notNull(),
  qtyReceived: numeric('qty_received', { precision: 18, scale: 4 }).notNull().default('0.0000'),
  unitPrice: numeric('unit_price', { precision: 18, scale: 4 }).notNull(),
  lineTotal: numeric('line_total', { precision: 18, scale: 4 }).notNull(),
  uomCode: text('uom_code').notNull().default('kg'),
});

export const supplierPriceHistory = pgTable('supplier_price_history', {
  id: text('id').primaryKey(),
  supplierId: text('supplier_id').notNull().references(() => partners.id),
  itemId: text('item_id').notNull().references(() => items.id),
  unitPrice: numeric('unit_price', { precision: 18, scale: 4 }).notNull(),
  currencyCode: text('currency_code').notNull().default('EGP'),
  poId: text('po_id'),
  recordedAt: timestamp('recorded_at', { withTimezone: true }).notNull().defaultNow(),
});

export const salesOrders = pgTable('sales_orders', {
  id: text('id').primaryKey(),
  orderNo: text('order_no').notNull().unique(),
  orderKind: text('order_kind').notNull().default('order'), // quote | order
  customerId: text('customer_id').references(() => partners.id),
  currencyCode: text('currency_code').notNull().default('EGP'),
  total: numeric('total', { precision: 18, scale: 4 }).notNull().default('0.0000'),
  status: text('status').notNull().default('open'), // open | confirmed | shipped | delivered | invoiced | cancelled
  shippingAddress: text('shipping_address').notNull().default(''),
  trackingNo: text('tracking_no').notNull().default(''),
  itemsJson: text('items_json').notNull().default('[]'),
  notes: text('notes').notNull().default(''),
  createdBy: text('created_by').notNull().default('system'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const accounts = pgTable('accounts', {
  id: text('id').primaryKey(),
  code: text('code').notNull().unique(),
  parentCode: text('parent_code'),
  nameAr: text('name_ar').notNull(),
  nameEn: text('name_en').notNull(),
  accountType: text('account_type').notNull(), // asset | liability | equity | revenue | expense
  normalBalance: text('normal_balance').notNull(), // debit | credit
  level: integer('level').notNull().default(1),
  isGroup: boolean('is_group').notNull().default(false),
  isActive: boolean('is_active').notNull().default(true),
  isSimplifiedVisible: boolean('is_simplified_visible').notNull().default(true),
});

export const costCenters = pgTable('cost_centers', {
  id: text('id').primaryKey(),
  code: text('code').notNull().unique(),
  nameAr: text('name_ar').notNull(),
  nameEn: text('name_en').notNull(),
  department: text('department').notNull().default('general'),
  isActive: boolean('is_active').notNull().default(true),
});

export const fiscalPeriods = pgTable('fiscal_periods', {
  id: text('id').primaryKey(),
  code: text('code').notNull().unique(),
  name: text('name').notNull(),
  startDate: timestamp('start_date', { withTimezone: true }).notNull(),
  endDate: timestamp('end_date', { withTimezone: true }).notNull(),
  status: text('status').notNull().default('open'), // open | closed
  closedBy: text('closed_by'),
  closedAt: timestamp('closed_at', { withTimezone: true }),
});

export const journalEntries = pgTable('journal_entries', {
  id: text('id').primaryKey(),
  entryNo: text('entry_no').notNull().unique(),
  entryDate: timestamp('entry_date', { withTimezone: true }).notNull().defaultNow(),
  fiscalPeriodId: text('fiscal_period_id').references(() => fiscalPeriods.id),
  description: text('description').notNull(),
  docType: text('doc_type').notNull().default('manual'),
  docId: text('doc_id').notNull().default(''),
  currencyCode: text('currency_code').notNull().default('EGP'),
  exchangeRate: numeric('exchange_rate', { precision: 18, scale: 6 }).notNull().default('1.000000'),
  status: text('status').notNull().default('posted'), // draft | posted | reversed
  isImmutable: boolean('is_immutable').notNull().default(true),
  reversesId: text('reverses_id'),
  reversedById: text('reversed_by_id'),
  totalDebit: numeric('total_debit', { precision: 18, scale: 4 }).notNull(),
  totalCredit: numeric('total_credit', { precision: 18, scale: 4 }).notNull(),
  createdBy: text('created_by').notNull().default('system'),
  operationId: text('operation_id').unique(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index('idx_je_date_status').on(t.entryDate, t.status)]);

export const journalLines = pgTable('journal_lines', {
  id: text('id').primaryKey(),
  entryId: text('entry_id').notNull().references(() => journalEntries.id, { onDelete: 'cascade' }),
  accountCode: text('account_code').notNull(),
  costCenterCode: text('cost_center_code'),
  partnerId: text('partner_id'),
  description: text('description').notNull().default(''),
  debit: numeric('debit', { precision: 18, scale: 4 }).notNull().default('0.0000'),
  credit: numeric('credit', { precision: 18, scale: 4 }).notNull().default('0.0000'),
}, (t) => [index('idx_jl_account').on(t.accountCode)]);

export const posShifts = pgTable('pos_shifts', {
  id: text('id').primaryKey(),
  shiftNo: text('shift_no').notNull().unique(),
  cashierId: text('cashier_id').notNull(),
  cashierName: text('cashier_name').notNull(),
  openingCash: numeric('opening_cash', { precision: 18, scale: 4 }).notNull().default('0.0000'),
  cashSales: numeric('cash_sales', { precision: 18, scale: 4 }).notNull().default('0.0000'),
  cardSales: numeric('card_sales', { precision: 18, scale: 4 }).notNull().default('0.0000'),
  transferSales: numeric('transfer_sales', { precision: 18, scale: 4 }).notNull().default('0.0000'),
  expectedCash: numeric('expected_cash', { precision: 18, scale: 4 }).notNull().default('0.0000'),
  countedCash: numeric('counted_cash', { precision: 18, scale: 4 }),
  variance: numeric('variance', { precision: 18, scale: 4 }),
  invoiceCount: integer('invoice_count').notNull().default(0),
  status: text('status').notNull().default('open'), // open | closed
  openedAt: timestamp('opened_at', { withTimezone: true }).notNull().defaultNow(),
  closedAt: timestamp('closed_at', { withTimezone: true }),
  notes: text('notes').notNull().default(''),
});

export const invoices = pgTable('invoices', {
  id: text('id').primaryKey(),
  invoiceNo: text('invoice_no').notNull().unique(),
  invoiceType: text('invoice_type').notNull(), // sales | purchase | sales_return | purchase_return | expense | credit_note | debit_note
  partnerId: text('partner_id').references(() => partners.id),
  partnerName: text('partner_name').notNull().default('Walk-in Customer'),
  warehouseId: text('warehouse_id').references(() => warehouses.id),
  shiftId: text('shift_id').references(() => posShifts.id),
  currencyCode: text('currency_code').notNull().default('EGP'),
  exchangeRate: numeric('exchange_rate', { precision: 18, scale: 6 }).notNull().default('1.000000'),
  subtotal: numeric('subtotal', { precision: 18, scale: 4 }).notNull(),
  discount: numeric('discount', { precision: 18, scale: 4 }).notNull().default('0.0000'),
  taxPct: numeric('tax_pct', { precision: 8, scale: 4 }).notNull().default('14.0000'),
  taxAmount: numeric('tax_amount', { precision: 18, scale: 4 }).notNull().default('0.0000'),
  total: numeric('total', { precision: 18, scale: 4 }).notNull(),
  totalBase: numeric('total_base', { precision: 18, scale: 4 }).notNull(),
  paidAmount: numeric('paid_amount', { precision: 18, scale: 4 }).notNull().default('0.0000'),
  paymentMethod: text('payment_method').notNull().default('cash'),
  status: text('status').notNull().default('posted'), // draft | posted | paid | partial | cancelled
  journalEntryId: text('journal_entry_id').references(() => journalEntries.id),
  notes: text('notes').notNull().default(''),
  createdBy: text('created_by').notNull().default('system'),
  operationId: text('operation_id').unique(),
  issuedAt: timestamp('issued_at', { withTimezone: true }).notNull().defaultNow(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index('idx_invoices_type_date').on(t.invoiceType, t.issuedAt)]);

export const invoiceItems = pgTable('invoice_items', {
  id: text('id').primaryKey(),
  invoiceId: text('invoice_id').notNull().references(() => invoices.id, { onDelete: 'cascade' }),
  itemId: text('item_id').references(() => items.id),
  description: text('description').notNull(),
  qty: numeric('qty', { precision: 18, scale: 4 }).notNull(),
  uomCode: text('uom_code').notNull().default('pcs'),
  unitPrice: numeric('unit_price', { precision: 18, scale: 4 }).notNull(),
  unitCost: numeric('unit_cost', { precision: 18, scale: 4 }).notNull().default('0.0000'),
  lineTotal: numeric('line_total', { precision: 18, scale: 4 }).notNull(),
});

export const payments = pgTable('payments', {
  id: text('id').primaryKey(),
  paymentNo: text('payment_no').notNull().unique(),
  partnerId: text('partner_id').references(() => partners.id),
  invoiceId: text('invoice_id').references(() => invoices.id),
  direction: text('direction').notNull(), // in | out
  amount: numeric('amount', { precision: 18, scale: 4 }).notNull(),
  currencyCode: text('currency_code').notNull().default('EGP'),
  exchangeRate: numeric('exchange_rate', { precision: 18, scale: 6 }).notNull().default('1.000000'),
  method: text('method').notNull().default('cash'), // cash | card | bank_transfer
  accountCode: text('account_code').notNull().default('1110'),
  journalEntryId: text('journal_entry_id').references(() => journalEntries.id),
  referenceNo: text('reference_no').notNull().default(''),
  notes: text('notes').notNull().default(''),
  createdBy: text('created_by').notNull().default('system'),
  operationId: text('operation_id').unique(),
  paidAt: timestamp('paid_at', { withTimezone: true }).notNull().defaultNow(),
});

export const courses = pgTable('courses', {
  id: text('id').primaryKey(),
  code: text('code').notNull().unique(),
  titleAr: text('title_ar').notNull(),
  titleEn: text('title_en').notNull(),
  contentType: text('content_type').notNull().default('course'), // course | book | file | video
  category: text('category').notNull().default('detergents'),
  description: text('description').notNull().default(''),
  price: numeric('price', { precision: 18, scale: 4 }).notNull().default('0.0000'),
  currencyCode: text('currency_code').notNull().default('EGP'),
  coverUrl: text('cover_url').notNull().default(''),
  resourceUrl: text('resource_url').notNull().default(''),
  lessonsCount: integer('lessons_count').notNull().default(1),
  isPublished: boolean('is_published').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const courseEnrollments = pgTable('course_enrollments', {
  id: text('id').primaryKey(),
  courseId: text('course_id').notNull().references(() => courses.id, { onDelete: 'cascade' }),
  partnerId: text('partner_id').references(() => partners.id),
  buyerName: text('buyer_name').notNull(),
  buyerEmail: text('buyer_email').notNull().default(''),
  amountPaid: numeric('amount_paid', { precision: 18, scale: 4 }).notNull(),
  accessLicenseKey: text('access_license_key').notNull().unique(),
  status: text('status').notNull().default('active'), // active | revoked
  enrolledAt: timestamp('enrolled_at', { withTimezone: true }).notNull().defaultNow(),
});

export const mediaAssets = pgTable('media_assets', {
  id: text('id').primaryKey(),
  entityType: text('entity_type').notNull(), // formulation | item | partner | warehouse | course
  entityId: text('entity_id').notNull(),
  fileName: text('file_name').notNull(),
  mimeType: text('mime_type').notNull(),
  sizeBytes: integer('size_bytes').notNull().default(0),
  dataUrl: text('data_url').notNull(),
  caption: text('caption').notNull().default(''),
  isPrimary: boolean('is_primary').notNull().default(false),
  uploadedBy: text('uploaded_by').notNull().default('system'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index('idx_media_entity').on(t.entityType, t.entityId)]);

export const settings = pgTable('settings', {
  id: text('id').primaryKey(),
  engine: text('engine').notNull(),
  key: text('key').notNull(),
  sectionScope: text('section_scope').notNull().default('global'),
  valueJson: text('value_json').notNull(),
  defaultJson: text('default_json').notNull(),
  enabled: boolean('enabled').notNull().default(true),
  updatedBy: text('updated_by').notNull().default('system'),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index('idx_settings_engine_key').on(t.engine, t.key, t.sectionScope)]);

export const settingsChangelog = pgTable('settings_changelog', {
  id: text('id').primaryKey(),
  engine: text('engine').notNull(),
  key: text('key').notNull(),
  sectionScope: text('section_scope').notNull().default('global'),
  oldValueJson: text('old_value_json').notNull(),
  newValueJson: text('new_value_json').notNull(),
  changedBy: text('changed_by').notNull(),
  changedAt: timestamp('changed_at', { withTimezone: true }).notNull().defaultNow(),
});

export const userViewPreferences = pgTable('user_view_preferences', {
  id: text('id').primaryKey(),
  userId: text('user_id').notNull(),
  sectionCode: text('section_code').notNull(),
  viewMode: text('view_mode').notNull().default('table'), // table | grid
  visibleColumnsJson: text('visible_columns_json').notNull().default('[]'),
  sortField: text('sort_field').notNull().default(''),
  sortDir: text('sort_dir').notNull().default('desc'),
  pageSize: integer('page_size').notNull().default(20),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const syncOperations = pgTable('sync_operations', {
  id: text('id').primaryKey(),
  operationId: text('operation_id').notNull().unique(),
  deviceId: text('device_id').notNull(),
  entityType: text('entity_type').notNull(),
  entityId: text('entity_id').notNull(),
  action: text('action').notNull(),
  baseVersion: integer('base_version'),
  resultingVersion: integer('resulting_version'),
  payloadJson: text('payload_json').notNull(),
  status: text('status').notNull().default('applied'), // applied | duplicate_ignored | conflict | rejected
  resultMessage: text('result_message').notNull().default(''),
  createdBy: text('created_by').notNull().default('system'),
  createdAtClient: timestamp('created_at_client', { withTimezone: true }).notNull(),
  processedAt: timestamp('processed_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index('idx_sync_ops_entity').on(t.entityType, t.entityId)]);

export const syncConflicts = pgTable('sync_conflicts', {
  id: text('id').primaryKey(),
  operationId: text('operation_id').notNull(),
  deviceId: text('device_id').notNull(),
  entityType: text('entity_type').notNull(),
  entityId: text('entity_id').notNull(),
  reasonCode: text('reason_code').notNull(), // version_mismatch | insufficient_stock_offline | safe_threshold_exceeded | immutable_posted_journal | closed_fiscal_period
  reasonMessage: text('reason_message').notNull(),
  localPayloadJson: text('local_payload_json').notNull(),
  serverSnapshotJson: text('server_snapshot_json').notNull(),
  resolutionStatus: text('resolution_status').notNull().default('pending'), // pending | accepted_local | kept_server | merged | dismissed
  resolvedBy: text('resolved_by'),
  resolvedAt: timestamp('resolved_at', { withTimezone: true }),
  resolutionNotes: text('resolution_notes').notNull().default(''),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const backups = pgTable('backups', {
  id: text('id').primaryKey(),
  label: text('label').notNull(),
  triggerType: text('trigger_type').notNull().default('manual'), // manual | scheduled | pre_migration
  filePath: text('file_path').notNull(),
  sha256: text('sha256').notNull(),
  sizeBytes: integer('size_bytes').notNull().default(0),
  encrypted: boolean('encrypted').notNull().default(true),
  schemaVersion: integer('schema_version').notNull().default(1),
  tableCountsJson: text('table_counts_json').notNull().default('{}'),
  status: text('status').notNull().default('completed'), // completed | verified | failed
  lastVerifiedAt: timestamp('last_verified_at', { withTimezone: true }),
  createdBy: text('created_by').notNull().default('system'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const auditLogs = pgTable('audit_logs', {
  id: text('id').primaryKey(),
  userId: text('user_id').notNull().default('system'),
  userEmail: text('user_email').notNull().default('system'),
  action: text('action').notNull(),
  module: text('module').notNull(),
  entityType: text('entity_type').notNull(),
  entityId: text('entity_id').notNull(),
  beforeJson: text('before_json'),
  afterJson: text('after_json'),
  deviceId: text('device_id').notNull().default('server'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index('idx_audit_date_mod').on(t.createdAt, t.module)]);
