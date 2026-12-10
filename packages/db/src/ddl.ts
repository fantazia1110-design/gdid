/**
 * Versioned PostgreSQL DDL Migrations (always executed inside schema `public` ONLY).
 * Identical structure applied to Central Control DB and every isolated Tenant DB.
 */

export const CURRENT_TENANT_SCHEMA_VERSION = 4;

export const CENTRAL_DDL_SQL = `
SET search_path TO public;

CREATE TABLE IF NOT EXISTS public.central_admins (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  full_name TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'super_admin',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.central_sessions (
  id TEXT PRIMARY KEY,
  admin_id TEXT NOT NULL REFERENCES public.central_admins(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  active_tenant_slug TEXT,
  device_name TEXT NOT NULL DEFAULT 'Web Browser',
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.plans (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  name_ar TEXT NOT NULL,
  name_en TEXT NOT NULL,
  billing_cycle TEXT NOT NULL,
  base_price NUMERIC(18,4) NOT NULL,
  seat_price NUMERIC(18,4) NOT NULL,
  currency TEXT NOT NULL DEFAULT 'USD',
  included_seats INTEGER NOT NULL DEFAULT 3,
  max_seats INTEGER NOT NULL DEFAULT 500,
  includes_cloud_sync BOOLEAN NOT NULL DEFAULT TRUE,
  includes_updates_months INTEGER NOT NULL DEFAULT 12,
  features_json TEXT NOT NULL DEFAULT '[]',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.tenants (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  company_name TEXT NOT NULL,
  country_code TEXT NOT NULL DEFAULT 'EG',
  base_currency TEXT NOT NULL DEFAULT 'EGP',
  db_name TEXT NOT NULL UNIQUE,
  db_version INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'active',
  is_beta_canary BOOLEAN NOT NULL DEFAULT FALSE,
  contact_email TEXT NOT NULL,
  phone TEXT NOT NULL DEFAULT '',
  tax_id TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.subscriptions (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  plan_id TEXT NOT NULL REFERENCES public.plans(id),
  sale_type TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active',
  seat_limit INTEGER NOT NULL DEFAULT 5,
  price_amount NUMERIC(18,4) NOT NULL,
  currency TEXT NOT NULL DEFAULT 'USD',
  starts_at TIMESTAMPTZ NOT NULL,
  ends_at TIMESTAMPTZ,
  cloud_support_ends_at TIMESTAMPTZ,
  auto_renew BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_subs_tenant ON public.subscriptions(tenant_id);

CREATE TABLE IF NOT EXISTS public.licenses (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  subscription_id TEXT NOT NULL REFERENCES public.subscriptions(id) ON DELETE CASCADE,
  license_key TEXT NOT NULL UNIQUE,
  sale_type TEXT NOT NULL,
  seat_limit INTEGER NOT NULL,
  offline_grace_days INTEGER NOT NULL DEFAULT 15,
  payload_json TEXT NOT NULL,
  signature_b64 TEXT NOT NULL,
  issued_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_online_verified_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ,
  cloud_updates_until TIMESTAMPTZ,
  revoked_at TIMESTAMPTZ,
  revoke_reason TEXT
);
CREATE INDEX IF NOT EXISTS idx_licenses_tenant ON public.licenses(tenant_id);

CREATE TABLE IF NOT EXISTS public.licensed_seats (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  user_email TEXT NOT NULL,
  user_full_name TEXT NOT NULL,
  role_code TEXT NOT NULL DEFAULT 'employee',
  status TEXT NOT NULL DEFAULT 'active',
  assigned_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  released_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_seats_tenant_status ON public.licensed_seats(tenant_id, status);

CREATE TABLE IF NOT EXISTS public.devices (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  seat_id TEXT REFERENCES public.licensed_seats(id) ON DELETE SET NULL,
  device_fingerprint TEXT NOT NULL,
  device_name TEXT NOT NULL,
  platform TEXT NOT NULL DEFAULT 'web',
  app_version TEXT NOT NULL DEFAULT '2027.1.0',
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_sync_at TIMESTAMPTZ,
  is_blocked BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_devices_tenant ON public.devices(tenant_id);

CREATE TABLE IF NOT EXISTS public.billing_invoices (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  subscription_id TEXT REFERENCES public.subscriptions(id),
  invoice_no TEXT NOT NULL UNIQUE,
  description TEXT NOT NULL,
  amount NUMERIC(18,4) NOT NULL,
  currency TEXT NOT NULL DEFAULT 'USD',
  status TEXT NOT NULL DEFAULT 'paid',
  due_date TIMESTAMPTZ NOT NULL,
  paid_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.billing_payments (
  id TEXT PRIMARY KEY,
  invoice_id TEXT NOT NULL REFERENCES public.billing_invoices(id) ON DELETE CASCADE,
  tenant_id TEXT NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  amount NUMERIC(18,4) NOT NULL,
  currency TEXT NOT NULL DEFAULT 'USD',
  method TEXT NOT NULL DEFAULT 'bank_transfer',
  reference_no TEXT NOT NULL DEFAULT '',
  paid_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.support_tickets (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  subject TEXT NOT NULL,
  priority TEXT NOT NULL DEFAULT 'normal',
  status TEXT NOT NULL DEFAULT 'open',
  notes TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.releases (
  id TEXT PRIMARY KEY,
  version TEXT NOT NULL UNIQUE,
  channel TEXT NOT NULL DEFAULT 'stable',
  platforms_json TEXT NOT NULL DEFAULT '["web","windows","android","ios","ipados"]',
  update_types_json TEXT NOT NULL DEFAULT '["system"]',
  changelog_ar TEXT NOT NULL DEFAULT '',
  changelog_en TEXT NOT NULL DEFAULT '',
  artifact_url TEXT NOT NULL DEFAULT '',
  artifact_sha256 TEXT NOT NULL,
  signature_b64 TEXT NOT NULL,
  min_compatible_version TEXT NOT NULL DEFAULT '2027.1.0',
  db_migration_version INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'draft',
  scheduled_at TIMESTAMPTZ,
  created_by TEXT NOT NULL DEFAULT 'system',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.release_rollouts (
  id TEXT PRIMARY KEY,
  release_id TEXT NOT NULL REFERENCES public.releases(id) ON DELETE CASCADE,
  rollout_percent INTEGER NOT NULL DEFAULT 10,
  target_mode TEXT NOT NULL DEFAULT 'canary',
  target_tenant_ids_json TEXT NOT NULL DEFAULT '[]',
  status TEXT NOT NULL DEFAULT 'active',
  halted_reason TEXT,
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.device_update_statuses (
  id TEXT PRIMARY KEY,
  release_id TEXT NOT NULL REFERENCES public.releases(id) ON DELETE CASCADE,
  tenant_id TEXT NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  device_id TEXT NOT NULL REFERENCES public.devices(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'pending',
  backup_id TEXT,
  error_message TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.central_sync_status (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL UNIQUE REFERENCES public.tenants(id) ON DELETE CASCADE,
  last_push_at TIMESTAMPTZ,
  last_pull_at TIMESTAMPTZ,
  pending_conflicts INTEGER NOT NULL DEFAULT 0,
  total_synced_ops INTEGER NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.central_audit_logs (
  id TEXT PRIMARY KEY,
  actor TEXT NOT NULL,
  action TEXT NOT NULL,
  target_type TEXT NOT NULL,
  target_id TEXT NOT NULL,
  details_json TEXT NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- High-scale Central SaaS Control Plane indexes (thousands of tenants / seats / devices)
CREATE INDEX IF NOT EXISTS idx_central_sessions_admin ON public.central_sessions(admin_id);
CREATE INDEX IF NOT EXISTS idx_central_sessions_expires ON public.central_sessions(expires_at);
CREATE INDEX IF NOT EXISTS idx_tenants_status_created ON public.tenants(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_seats_email_status ON public.licensed_seats(LOWER(user_email), status);
CREATE INDEX IF NOT EXISTS idx_licenses_tenant_issued ON public.licenses(tenant_id, issued_at DESC);
CREATE INDEX IF NOT EXISTS idx_billing_inv_tenant ON public.billing_invoices(tenant_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_billing_pay_tenant_date ON public.billing_payments(tenant_id, paid_at DESC);
CREATE INDEX IF NOT EXISTS idx_tickets_tenant_status ON public.support_tickets(tenant_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_central_audit_created ON public.central_audit_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_central_audit_action ON public.central_audit_logs(action, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_releases_created ON public.releases(created_at DESC);
`;

export const TENANT_DDL_SQL = `
SET search_path TO public;

CREATE TABLE IF NOT EXISTS public.schema_migrations (
  version INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  checksum TEXT NOT NULL,
  backup_id TEXT,
  applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.roles (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  name_ar TEXT NOT NULL,
  name_en TEXT NOT NULL,
  name_fr TEXT NOT NULL DEFAULT '',
  is_system BOOLEAN NOT NULL DEFAULT FALSE,
  permissions_json TEXT NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  full_name TEXT NOT NULL,
  role_code TEXT NOT NULL DEFAULT 'employee',
  phone TEXT NOT NULL DEFAULT '',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  seat_active BOOLEAN NOT NULL DEFAULT TRUE,
  language TEXT NOT NULL DEFAULT 'ar',
  numeral_style TEXT NOT NULL DEFAULT 'western',
  last_login_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.user_sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  device_fingerprint TEXT NOT NULL DEFAULT 'web-default',
  device_name TEXT NOT NULL DEFAULT 'Web Browser',
  platform TEXT NOT NULL DEFAULT 'web',
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_user_sessions_user ON public.user_sessions(user_id);

CREATE TABLE IF NOT EXISTS public.units_of_measure (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  name_ar TEXT NOT NULL,
  name_en TEXT NOT NULL,
  name_fr TEXT NOT NULL DEFAULT '',
  dimension TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'measure',
  factor_to_base NUMERIC(18,8) NOT NULL,
  net_weight_g NUMERIC(18,4),
  net_volume_ml NUMERIC(18,4),
  units_per_pack NUMERIC(18,4),
  inner_unit_code TEXT,
  tare_weight_g NUMERIC(18,4),
  dimensions_cm TEXT,
  default_cost NUMERIC(18,4),
  notes TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  is_custom BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE TABLE IF NOT EXISTS public.currencies (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  symbol TEXT NOT NULL,
  name_ar TEXT NOT NULL,
  name_en TEXT NOT NULL,
  decimals INTEGER NOT NULL DEFAULT 2,
  rate_to_base NUMERIC(18,6) NOT NULL DEFAULT 1.000000,
  is_base BOOLEAN NOT NULL DEFAULT FALSE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.exchange_rate_history (
  id TEXT PRIMARY KEY,
  currency_code TEXT NOT NULL,
  rate_to_base NUMERIC(18,6) NOT NULL,
  source TEXT NOT NULL DEFAULT 'manual',
  recorded_by TEXT NOT NULL DEFAULT 'system',
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.categories (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  department TEXT NOT NULL,
  name_ar TEXT NOT NULL,
  name_en TEXT NOT NULL,
  name_fr TEXT NOT NULL DEFAULT '',
  color_hex TEXT NOT NULL DEFAULT '#2563EB',
  is_custom BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.warehouses (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  name_ar TEXT NOT NULL,
  name_en TEXT NOT NULL,
  location TEXT NOT NULL DEFAULT '',
  manager_name TEXT NOT NULL DEFAULT '',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.items (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  barcode TEXT NOT NULL DEFAULT '',
  name_ar TEXT NOT NULL,
  name_en TEXT NOT NULL,
  item_type TEXT NOT NULL,
  department TEXT NOT NULL DEFAULT 'general',
  category_code TEXT NOT NULL DEFAULT 'general',
  uom_code TEXT NOT NULL DEFAULT 'kg',
  allocation_policy TEXT NOT NULL DEFAULT 'FEFO',
  purchase_price NUMERIC(18,4) NOT NULL DEFAULT 0.0000,
  avg_cost NUMERIC(18,4) NOT NULL DEFAULT 0.0000,
  sale_price NUMERIC(18,4) NOT NULL DEFAULT 0.0000,
  min_stock NUMERIC(18,4) NOT NULL DEFAULT 0.0000,
  max_stock NUMERIC(18,4) NOT NULL DEFAULT 1000.0000,
  default_warehouse_id TEXT REFERENCES public.warehouses(id),
  rack_location TEXT NOT NULL DEFAULT '',
  preferred_supplier_id TEXT,
  image_url TEXT NOT NULL DEFAULT '',
  images_json TEXT NOT NULL DEFAULT '[]',
  last_movement_at TIMESTAMPTZ,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  version INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_items_dept_type ON public.items(department, item_type);

CREATE TABLE IF NOT EXISTS public.stock_batches (
  id TEXT PRIMARY KEY,
  item_id TEXT NOT NULL REFERENCES public.items(id) ON DELETE CASCADE,
  warehouse_id TEXT NOT NULL REFERENCES public.warehouses(id),
  lot_number TEXT NOT NULL,
  received_date TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expiry_date TIMESTAMPTZ,
  qty_on_hand NUMERIC(18,4) NOT NULL DEFAULT 0.0000,
  qty_reserved NUMERIC(18,4) NOT NULL DEFAULT 0.0000,
  unit_cost NUMERIC(18,4) NOT NULL DEFAULT 0.0000,
  status TEXT NOT NULL DEFAULT 'available',
  notes TEXT NOT NULL DEFAULT '',
  version INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_batches_item_wh ON public.stock_batches(item_id, warehouse_id, status);

CREATE TABLE IF NOT EXISTS public.stock_movements (
  id TEXT PRIMARY KEY,
  movement_type TEXT NOT NULL,
  item_id TEXT NOT NULL REFERENCES public.items(id),
  batch_id TEXT REFERENCES public.stock_batches(id),
  warehouse_id TEXT NOT NULL REFERENCES public.warehouses(id),
  qty NUMERIC(18,4) NOT NULL,
  unit_cost NUMERIC(18,4) NOT NULL DEFAULT 0.0000,
  total_cost NUMERIC(18,4) NOT NULL DEFAULT 0.0000,
  doc_type TEXT NOT NULL DEFAULT 'manual',
  doc_id TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  created_by TEXT NOT NULL DEFAULT 'system',
  operation_id TEXT UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_movements_item_date ON public.stock_movements(item_id, created_at);

CREATE TABLE IF NOT EXISTS public.formulations (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  name_ar TEXT NOT NULL,
  name_en TEXT NOT NULL,
  department TEXT NOT NULL,
  subcategory TEXT NOT NULL,
  quality_tier TEXT NOT NULL DEFAULT 'medium',
  description TEXT NOT NULL DEFAULT '',
  image_url TEXT NOT NULL DEFAULT '',
  images_json TEXT NOT NULL DEFAULT '[]',
  base_batch_size_kg NUMERIC(18,4) NOT NULL DEFAULT 100.0000,
  current_version INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'approved',
  safety_precautions TEXT NOT NULL DEFAULT '',
  equipment_required TEXT NOT NULL DEFAULT '',
  final_specs TEXT NOT NULL DEFAULT '',
  qc_tests_json TEXT NOT NULL DEFAULT '[]',
  notes TEXT NOT NULL DEFAULT '',
  finished_item_id TEXT REFERENCES public.items(id),
  version INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.formulation_versions (
  id TEXT PRIMARY KEY,
  formulation_id TEXT NOT NULL REFERENCES public.formulations(id) ON DELETE CASCADE,
  version_no INTEGER NOT NULL,
  change_summary TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'draft',
  total_pct NUMERIC(10,4) NOT NULL DEFAULT 100.0000,
  cost_per_kg NUMERIC(18,4) NOT NULL DEFAULT 0.0000,
  approved_by TEXT,
  approved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_fv_formula ON public.formulation_versions(formulation_id, version_no);

CREATE TABLE IF NOT EXISTS public.formulation_ingredients (
  id TEXT PRIMARY KEY,
  version_id TEXT NOT NULL REFERENCES public.formulation_versions(id) ON DELETE CASCADE,
  item_id TEXT NOT NULL REFERENCES public.items(id),
  addition_order INTEGER NOT NULL DEFAULT 1,
  phase TEXT NOT NULL DEFAULT 'A',
  percentage NUMERIC(10,4) NOT NULL,
  qty_grams NUMERIC(18,4) NOT NULL,
  unit_cost_snapshot NUMERIC(18,4) NOT NULL DEFAULT 0.0000,
  notes TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS public.formulation_steps (
  id TEXT PRIMARY KEY,
  version_id TEXT NOT NULL REFERENCES public.formulation_versions(id) ON DELETE CASCADE,
  step_no INTEGER NOT NULL,
  title TEXT NOT NULL,
  instruction TEXT NOT NULL,
  stirring_minutes INTEGER NOT NULL DEFAULT 15,
  stirring_rpm INTEGER NOT NULL DEFAULT 300,
  temperature_c NUMERIC(8,2) NOT NULL DEFAULT 25.00,
  equipment TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS public.formulation_tier_variants (
  id TEXT PRIMARY KEY,
  formulation_id TEXT NOT NULL REFERENCES public.formulations(id) ON DELETE CASCADE,
  quality_tier TEXT NOT NULL CHECK (quality_tier IN ('vip', 'medium', 'economy')),
  ingredients_json TEXT NOT NULL DEFAULT '[]',
  notes TEXT NOT NULL DEFAULT '',
  updated_by TEXT NOT NULL DEFAULT 'system',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (formulation_id, quality_tier)
);
CREATE INDEX IF NOT EXISTS idx_ftv_formula ON public.formulation_tier_variants(formulation_id);

CREATE TABLE IF NOT EXISTS public.costing_scenarios (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  formulation_id TEXT REFERENCES public.formulations(id) ON DELETE SET NULL,
  input_json TEXT NOT NULL,
  result_json TEXT NOT NULL,
  created_by TEXT NOT NULL DEFAULT 'system',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.manufacturing_orders (
  id TEXT PRIMARY KEY,
  order_no TEXT NOT NULL UNIQUE,
  formulation_id TEXT NOT NULL REFERENCES public.formulations(id),
  version_id TEXT NOT NULL REFERENCES public.formulation_versions(id),
  finished_item_id TEXT REFERENCES public.items(id),
  warehouse_id TEXT NOT NULL REFERENCES public.warehouses(id),
  department TEXT NOT NULL,
  planned_weight_kg NUMERIC(18,4) NOT NULL,
  unit_weight_g NUMERIC(18,4) NOT NULL DEFAULT 250.0000,
  planned_units INTEGER NOT NULL DEFAULT 0,
  completed_units INTEGER NOT NULL DEFAULT 0,
  waste_qty_kg NUMERIC(18,4) NOT NULL DEFAULT 0.0000,
  scrap_units INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'draft',
  planned_raw_cost NUMERIC(18,4) NOT NULL DEFAULT 0.0000,
  planned_pkg_cost NUMERIC(18,4) NOT NULL DEFAULT 0.0000,
  planned_overhead NUMERIC(18,4) NOT NULL DEFAULT 0.0000,
  actual_raw_cost NUMERIC(18,4) NOT NULL DEFAULT 0.0000,
  actual_pkg_cost NUMERIC(18,4) NOT NULL DEFAULT 0.0000,
  actual_overhead NUMERIC(18,4) NOT NULL DEFAULT 0.0000,
  output_lot_number TEXT NOT NULL DEFAULT '',
  parent_mo_id TEXT,
  notes TEXT NOT NULL DEFAULT '',
  created_by TEXT NOT NULL DEFAULT 'system',
  approved_by TEXT,
  approved_at TIMESTAMPTZ,
  started_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  version INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.mo_materials (
  id TEXT PRIMARY KEY,
  mo_id TEXT NOT NULL REFERENCES public.manufacturing_orders(id) ON DELETE CASCADE,
  item_id TEXT NOT NULL REFERENCES public.items(id),
  material_role TEXT NOT NULL DEFAULT 'raw',
  required_qty NUMERIC(18,4) NOT NULL,
  reserved_qty NUMERIC(18,4) NOT NULL DEFAULT 0.0000,
  issued_qty NUMERIC(18,4) NOT NULL DEFAULT 0.0000,
  waste_qty NUMERIC(18,4) NOT NULL DEFAULT 0.0000,
  uom_code TEXT NOT NULL DEFAULT 'kg',
  planned_unit_cost NUMERIC(18,4) NOT NULL DEFAULT 0.0000,
  actual_unit_cost NUMERIC(18,4) NOT NULL DEFAULT 0.0000
);

CREATE TABLE IF NOT EXISTS public.mo_stages (
  id TEXT PRIMARY KEY,
  mo_id TEXT NOT NULL REFERENCES public.manufacturing_orders(id) ON DELETE CASCADE,
  stage_no INTEGER NOT NULL,
  stage_name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  operator_name TEXT NOT NULL DEFAULT '',
  temperature_c NUMERIC(8,2),
  stirring_rpm INTEGER,
  duration_min INTEGER,
  started_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  notes TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS public.stock_reservations (
  id TEXT PRIMARY KEY,
  mo_id TEXT NOT NULL REFERENCES public.manufacturing_orders(id) ON DELETE CASCADE,
  item_id TEXT NOT NULL REFERENCES public.items(id),
  batch_id TEXT NOT NULL REFERENCES public.stock_batches(id),
  warehouse_id TEXT NOT NULL REFERENCES public.warehouses(id),
  qty_reserved NUMERIC(18,4) NOT NULL,
  qty_issued NUMERIC(18,4) NOT NULL DEFAULT 0.0000,
  status TEXT NOT NULL DEFAULT 'active',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.qc_inspections (
  id TEXT PRIMARY KEY,
  inspection_no TEXT NOT NULL UNIQUE,
  inspection_type TEXT NOT NULL,
  mo_id TEXT REFERENCES public.manufacturing_orders(id) ON DELETE SET NULL,
  batch_id TEXT REFERENCES public.stock_batches(id) ON DELETE SET NULL,
  item_id TEXT REFERENCES public.items(id) ON DELETE SET NULL,
  formulation_id TEXT REFERENCES public.formulations(id) ON DELETE SET NULL,
  lot_number TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending',
  parameters_json TEXT NOT NULL DEFAULT '[]',
  inspector_name TEXT NOT NULL DEFAULT '',
  approved_by TEXT,
  decided_at TIMESTAMPTZ,
  quarantined_batch BOOLEAN NOT NULL DEFAULT FALSE,
  notes TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.partners (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  partner_type TEXT NOT NULL,
  name TEXT NOT NULL,
  phone TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  address TEXT NOT NULL DEFAULT '',
  country_code TEXT NOT NULL DEFAULT 'EG',
  currency_code TEXT NOT NULL DEFAULT 'EGP',
  tax_id TEXT NOT NULL DEFAULT '',
  credit_limit NUMERIC(18,4) NOT NULL DEFAULT 100000.0000,
  balance NUMERIC(18,4) NOT NULL DEFAULT 0.0000,
  rating NUMERIC(4,2) NOT NULL DEFAULT 4.50,
  image_url TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  version INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.purchase_requests (
  id TEXT PRIMARY KEY,
  request_no TEXT NOT NULL UNIQUE,
  source_mo_id TEXT REFERENCES public.manufacturing_orders(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'open',
  items_json TEXT NOT NULL DEFAULT '[]',
  notes TEXT NOT NULL DEFAULT '',
  requested_by TEXT NOT NULL DEFAULT 'system',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.supplier_quotes (
  id TEXT PRIMARY KEY,
  quote_no TEXT NOT NULL UNIQUE,
  request_id TEXT REFERENCES public.purchase_requests(id) ON DELETE SET NULL,
  supplier_id TEXT NOT NULL REFERENCES public.partners(id),
  currency_code TEXT NOT NULL DEFAULT 'EGP',
  total_amount NUMERIC(18,4) NOT NULL,
  lead_time_days INTEGER NOT NULL DEFAULT 5,
  status TEXT NOT NULL DEFAULT 'pending',
  items_json TEXT NOT NULL DEFAULT '[]',
  notes TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.purchase_orders (
  id TEXT PRIMARY KEY,
  po_no TEXT NOT NULL UNIQUE,
  supplier_id TEXT NOT NULL REFERENCES public.partners(id),
  warehouse_id TEXT NOT NULL REFERENCES public.warehouses(id),
  request_id TEXT REFERENCES public.purchase_requests(id) ON DELETE SET NULL,
  currency_code TEXT NOT NULL DEFAULT 'EGP',
  exchange_rate NUMERIC(18,6) NOT NULL DEFAULT 1.000000,
  subtotal NUMERIC(18,4) NOT NULL DEFAULT 0.0000,
  tax NUMERIC(18,4) NOT NULL DEFAULT 0.0000,
  total NUMERIC(18,4) NOT NULL DEFAULT 0.0000,
  status TEXT NOT NULL DEFAULT 'draft',
  expected_date TIMESTAMPTZ,
  notes TEXT NOT NULL DEFAULT '',
  created_by TEXT NOT NULL DEFAULT 'system',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.po_items (
  id TEXT PRIMARY KEY,
  po_id TEXT NOT NULL REFERENCES public.purchase_orders(id) ON DELETE CASCADE,
  item_id TEXT NOT NULL REFERENCES public.items(id),
  qty_ordered NUMERIC(18,4) NOT NULL,
  qty_received NUMERIC(18,4) NOT NULL DEFAULT 0.0000,
  unit_price NUMERIC(18,4) NOT NULL,
  line_total NUMERIC(18,4) NOT NULL,
  uom_code TEXT NOT NULL DEFAULT 'kg'
);

CREATE TABLE IF NOT EXISTS public.supplier_price_history (
  id TEXT PRIMARY KEY,
  supplier_id TEXT NOT NULL REFERENCES public.partners(id),
  item_id TEXT NOT NULL REFERENCES public.items(id),
  unit_price NUMERIC(18,4) NOT NULL,
  currency_code TEXT NOT NULL DEFAULT 'EGP',
  po_id TEXT,
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.sales_orders (
  id TEXT PRIMARY KEY,
  order_no TEXT NOT NULL UNIQUE,
  order_kind TEXT NOT NULL DEFAULT 'order',
  customer_id TEXT REFERENCES public.partners(id),
  currency_code TEXT NOT NULL DEFAULT 'EGP',
  total NUMERIC(18,4) NOT NULL DEFAULT 0.0000,
  status TEXT NOT NULL DEFAULT 'open',
  shipping_address TEXT NOT NULL DEFAULT '',
  tracking_no TEXT NOT NULL DEFAULT '',
  items_json TEXT NOT NULL DEFAULT '[]',
  notes TEXT NOT NULL DEFAULT '',
  created_by TEXT NOT NULL DEFAULT 'system',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.accounts (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  parent_code TEXT,
  name_ar TEXT NOT NULL,
  name_en TEXT NOT NULL,
  account_type TEXT NOT NULL,
  normal_balance TEXT NOT NULL,
  level INTEGER NOT NULL DEFAULT 1,
  is_group BOOLEAN NOT NULL DEFAULT FALSE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  is_simplified_visible BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE IF NOT EXISTS public.cost_centers (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  name_ar TEXT NOT NULL,
  name_en TEXT NOT NULL,
  department TEXT NOT NULL DEFAULT 'general',
  is_active BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE IF NOT EXISTS public.fiscal_periods (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  start_date TIMESTAMPTZ NOT NULL,
  end_date TIMESTAMPTZ NOT NULL,
  status TEXT NOT NULL DEFAULT 'open',
  closed_by TEXT,
  closed_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS public.journal_entries (
  id TEXT PRIMARY KEY,
  entry_no TEXT NOT NULL UNIQUE,
  entry_date TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  fiscal_period_id TEXT REFERENCES public.fiscal_periods(id),
  description TEXT NOT NULL,
  doc_type TEXT NOT NULL DEFAULT 'manual',
  doc_id TEXT NOT NULL DEFAULT '',
  currency_code TEXT NOT NULL DEFAULT 'EGP',
  exchange_rate NUMERIC(18,6) NOT NULL DEFAULT 1.000000,
  status TEXT NOT NULL DEFAULT 'posted',
  is_immutable BOOLEAN NOT NULL DEFAULT TRUE,
  reverses_id TEXT,
  reversed_by_id TEXT,
  total_debit NUMERIC(18,4) NOT NULL,
  total_credit NUMERIC(18,4) NOT NULL,
  created_by TEXT NOT NULL DEFAULT 'system',
  operation_id TEXT UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_je_date_status ON public.journal_entries(entry_date, status);

CREATE TABLE IF NOT EXISTS public.journal_lines (
  id TEXT PRIMARY KEY,
  entry_id TEXT NOT NULL REFERENCES public.journal_entries(id) ON DELETE CASCADE,
  account_code TEXT NOT NULL,
  cost_center_code TEXT,
  partner_id TEXT,
  description TEXT NOT NULL DEFAULT '',
  debit NUMERIC(18,4) NOT NULL DEFAULT 0.0000,
  credit NUMERIC(18,4) NOT NULL DEFAULT 0.0000
);
CREATE INDEX IF NOT EXISTS idx_jl_account ON public.journal_lines(account_code);

CREATE TABLE IF NOT EXISTS public.pos_shifts (
  id TEXT PRIMARY KEY,
  shift_no TEXT NOT NULL UNIQUE,
  cashier_id TEXT NOT NULL,
  cashier_name TEXT NOT NULL,
  opening_cash NUMERIC(18,4) NOT NULL DEFAULT 0.0000,
  cash_sales NUMERIC(18,4) NOT NULL DEFAULT 0.0000,
  card_sales NUMERIC(18,4) NOT NULL DEFAULT 0.0000,
  transfer_sales NUMERIC(18,4) NOT NULL DEFAULT 0.0000,
  expected_cash NUMERIC(18,4) NOT NULL DEFAULT 0.0000,
  counted_cash NUMERIC(18,4),
  variance NUMERIC(18,4),
  invoice_count INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'open',
  opened_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  closed_at TIMESTAMPTZ,
  notes TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS public.invoices (
  id TEXT PRIMARY KEY,
  invoice_no TEXT NOT NULL UNIQUE,
  invoice_type TEXT NOT NULL,
  partner_id TEXT REFERENCES public.partners(id),
  partner_name TEXT NOT NULL DEFAULT 'Walk-in Customer',
  warehouse_id TEXT REFERENCES public.warehouses(id),
  shift_id TEXT REFERENCES public.pos_shifts(id),
  currency_code TEXT NOT NULL DEFAULT 'EGP',
  exchange_rate NUMERIC(18,6) NOT NULL DEFAULT 1.000000,
  subtotal NUMERIC(18,4) NOT NULL,
  discount NUMERIC(18,4) NOT NULL DEFAULT 0.0000,
  tax_pct NUMERIC(8,4) NOT NULL DEFAULT 14.0000,
  tax_amount NUMERIC(18,4) NOT NULL DEFAULT 0.0000,
  total NUMERIC(18,4) NOT NULL,
  total_base NUMERIC(18,4) NOT NULL,
  paid_amount NUMERIC(18,4) NOT NULL DEFAULT 0.0000,
  payment_method TEXT NOT NULL DEFAULT 'cash',
  status TEXT NOT NULL DEFAULT 'posted',
  journal_entry_id TEXT REFERENCES public.journal_entries(id),
  notes TEXT NOT NULL DEFAULT '',
  created_by TEXT NOT NULL DEFAULT 'system',
  operation_id TEXT UNIQUE,
  issued_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_invoices_type_date ON public.invoices(invoice_type, issued_at);

CREATE TABLE IF NOT EXISTS public.invoice_items (
  id TEXT PRIMARY KEY,
  invoice_id TEXT NOT NULL REFERENCES public.invoices(id) ON DELETE CASCADE,
  item_id TEXT REFERENCES public.items(id),
  description TEXT NOT NULL,
  qty NUMERIC(18,4) NOT NULL,
  uom_code TEXT NOT NULL DEFAULT 'pcs',
  unit_price NUMERIC(18,4) NOT NULL,
  unit_cost NUMERIC(18,4) NOT NULL DEFAULT 0.0000,
  line_total NUMERIC(18,4) NOT NULL
);

CREATE TABLE IF NOT EXISTS public.payments (
  id TEXT PRIMARY KEY,
  payment_no TEXT NOT NULL UNIQUE,
  partner_id TEXT REFERENCES public.partners(id),
  invoice_id TEXT REFERENCES public.invoices(id),
  direction TEXT NOT NULL,
  amount NUMERIC(18,4) NOT NULL,
  currency_code TEXT NOT NULL DEFAULT 'EGP',
  exchange_rate NUMERIC(18,6) NOT NULL DEFAULT 1.000000,
  method TEXT NOT NULL DEFAULT 'cash',
  account_code TEXT NOT NULL DEFAULT '1110',
  journal_entry_id TEXT REFERENCES public.journal_entries(id),
  reference_no TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  created_by TEXT NOT NULL DEFAULT 'system',
  operation_id TEXT UNIQUE,
  paid_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.courses (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  title_ar TEXT NOT NULL,
  title_en TEXT NOT NULL,
  content_type TEXT NOT NULL DEFAULT 'course',
  category TEXT NOT NULL DEFAULT 'detergents',
  description TEXT NOT NULL DEFAULT '',
  price NUMERIC(18,4) NOT NULL DEFAULT 0.0000,
  currency_code TEXT NOT NULL DEFAULT 'EGP',
  cover_url TEXT NOT NULL DEFAULT '',
  resource_url TEXT NOT NULL DEFAULT '',
  lessons_count INTEGER NOT NULL DEFAULT 1,
  is_published BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.course_enrollments (
  id TEXT PRIMARY KEY,
  course_id TEXT NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
  partner_id TEXT REFERENCES public.partners(id),
  buyer_name TEXT NOT NULL,
  buyer_email TEXT NOT NULL DEFAULT '',
  amount_paid NUMERIC(18,4) NOT NULL,
  access_license_key TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'active',
  enrolled_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.media_assets (
  id TEXT PRIMARY KEY,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  file_name TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  size_bytes INTEGER NOT NULL DEFAULT 0,
  data_url TEXT NOT NULL,
  caption TEXT NOT NULL DEFAULT '',
  is_primary BOOLEAN NOT NULL DEFAULT FALSE,
  uploaded_by TEXT NOT NULL DEFAULT 'system',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_media_entity ON public.media_assets(entity_type, entity_id);

CREATE TABLE IF NOT EXISTS public.settings (
  id TEXT PRIMARY KEY,
  engine TEXT NOT NULL,
  key TEXT NOT NULL,
  section_scope TEXT NOT NULL DEFAULT 'global',
  value_json TEXT NOT NULL,
  default_json TEXT NOT NULL,
  enabled BOOLEAN NOT NULL DEFAULT TRUE,
  updated_by TEXT NOT NULL DEFAULT 'system',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_settings_engine_key ON public.settings(engine, key, section_scope);

CREATE TABLE IF NOT EXISTS public.settings_changelog (
  id TEXT PRIMARY KEY,
  engine TEXT NOT NULL,
  key TEXT NOT NULL,
  section_scope TEXT NOT NULL DEFAULT 'global',
  old_value_json TEXT NOT NULL,
  new_value_json TEXT NOT NULL,
  changed_by TEXT NOT NULL,
  changed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.user_view_preferences (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  section_code TEXT NOT NULL,
  view_mode TEXT NOT NULL DEFAULT 'table',
  visible_columns_json TEXT NOT NULL DEFAULT '[]',
  sort_field TEXT NOT NULL DEFAULT '',
  sort_dir TEXT NOT NULL DEFAULT 'desc',
  page_size INTEGER NOT NULL DEFAULT 20,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.sync_operations (
  id TEXT PRIMARY KEY,
  operation_id TEXT NOT NULL UNIQUE,
  device_id TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  action TEXT NOT NULL,
  base_version INTEGER,
  resulting_version INTEGER,
  payload_json TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'applied',
  result_message TEXT NOT NULL DEFAULT '',
  created_by TEXT NOT NULL DEFAULT 'system',
  created_at_client TIMESTAMPTZ NOT NULL,
  processed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_sync_ops_entity ON public.sync_operations(entity_type, entity_id);

CREATE TABLE IF NOT EXISTS public.sync_conflicts (
  id TEXT PRIMARY KEY,
  operation_id TEXT NOT NULL,
  device_id TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  reason_code TEXT NOT NULL,
  reason_message TEXT NOT NULL,
  local_payload_json TEXT NOT NULL,
  server_snapshot_json TEXT NOT NULL,
  resolution_status TEXT NOT NULL DEFAULT 'pending',
  resolved_by TEXT,
  resolved_at TIMESTAMPTZ,
  resolution_notes TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.backups (
  id TEXT PRIMARY KEY,
  label TEXT NOT NULL,
  trigger_type TEXT NOT NULL DEFAULT 'manual',
  file_path TEXT NOT NULL,
  sha256 TEXT NOT NULL,
  size_bytes INTEGER NOT NULL DEFAULT 0,
  encrypted BOOLEAN NOT NULL DEFAULT TRUE,
  schema_version INTEGER NOT NULL DEFAULT 1,
  table_counts_json TEXT NOT NULL DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'completed',
  last_verified_at TIMESTAMPTZ,
  created_by TEXT NOT NULL DEFAULT 'system',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.audit_logs (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL DEFAULT 'system',
  user_email TEXT NOT NULL DEFAULT 'system',
  action TEXT NOT NULL,
  module TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  before_json TEXT,
  after_json TEXT,
  device_id TEXT NOT NULL DEFAULT 'server',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_audit_date_mod ON public.audit_logs(created_at, module);

-- Strict per-department physical ownership columns (idempotent for existing DB upgrades)
ALTER TABLE public.warehouses ADD COLUMN IF NOT EXISTS department TEXT NOT NULL DEFAULT 'detergents';
ALTER TABLE public.qc_inspections ADD COLUMN IF NOT EXISTS department TEXT NOT NULL DEFAULT 'detergents';
ALTER TABLE public.partners ADD COLUMN IF NOT EXISTS department TEXT NOT NULL DEFAULT 'detergents';
ALTER TABLE public.purchase_requests ADD COLUMN IF NOT EXISTS department TEXT NOT NULL DEFAULT 'detergents';
ALTER TABLE public.supplier_quotes ADD COLUMN IF NOT EXISTS department TEXT NOT NULL DEFAULT 'detergents';
ALTER TABLE public.purchase_orders ADD COLUMN IF NOT EXISTS department TEXT NOT NULL DEFAULT 'detergents';
ALTER TABLE public.sales_orders ADD COLUMN IF NOT EXISTS department TEXT NOT NULL DEFAULT 'detergents';
ALTER TABLE public.journal_entries ADD COLUMN IF NOT EXISTS department TEXT;
ALTER TABLE public.pos_shifts ADD COLUMN IF NOT EXISTS department TEXT NOT NULL DEFAULT 'detergents';
ALTER TABLE public.invoices ADD COLUMN IF NOT EXISTS department TEXT NOT NULL DEFAULT 'detergents';
ALTER TABLE public.payments ADD COLUMN IF NOT EXISTS department TEXT NOT NULL DEFAULT 'detergents';
ALTER TABLE public.costing_scenarios ADD COLUMN IF NOT EXISTS department TEXT NOT NULL DEFAULT 'detergents';
ALTER TABLE public.formulations ADD COLUMN IF NOT EXISTS quality_tier TEXT NOT NULL DEFAULT 'medium';

CREATE INDEX IF NOT EXISTS idx_warehouses_dept ON public.warehouses(department);
CREATE INDEX IF NOT EXISTS idx_formulations_quality_tier ON public.formulations(quality_tier);
CREATE INDEX IF NOT EXISTS idx_partners_dept ON public.partners(department);
CREATE INDEX IF NOT EXISTS idx_pr_dept ON public.purchase_requests(department);
CREATE INDEX IF NOT EXISTS idx_sq_dept ON public.supplier_quotes(department);
CREATE INDEX IF NOT EXISTS idx_po_dept ON public.purchase_orders(department);
CREATE INDEX IF NOT EXISTS idx_so_dept ON public.sales_orders(department);
CREATE INDEX IF NOT EXISTS idx_je_dept ON public.journal_entries(department);
CREATE INDEX IF NOT EXISTS idx_shifts_dept ON public.pos_shifts(department);
CREATE INDEX IF NOT EXISTS idx_invoices_dept ON public.invoices(department);
CREATE INDEX IF NOT EXISTS idx_payments_dept ON public.payments(department);
CREATE INDEX IF NOT EXISTS idx_qc_dept ON public.qc_inspections(department);
CREATE INDEX IF NOT EXISTS idx_costing_dept ON public.costing_scenarios(department);

-- High-scale composite & foreign-key indexes (millions of CRM partners, invoices, journal lines, batches)
CREATE INDEX IF NOT EXISTS idx_user_sessions_expires ON public.user_sessions(expires_at);
CREATE INDEX IF NOT EXISTS idx_users_role_active ON public.users(role_code, is_active);
CREATE INDEX IF NOT EXISTS idx_categories_dept_code ON public.categories(department, code);
CREATE INDEX IF NOT EXISTS idx_items_dept_active_code ON public.items(department, is_active, code);
CREATE INDEX IF NOT EXISTS idx_items_barcode ON public.items(barcode);
CREATE INDEX IF NOT EXISTS idx_batches_status_expiry ON public.stock_batches(status, expiry_date);
CREATE INDEX IF NOT EXISTS idx_movements_created_desc ON public.stock_movements(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_movements_wh_date ON public.stock_movements(warehouse_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_formulations_dept ON public.formulations(department);
CREATE INDEX IF NOT EXISTS idx_formulations_dept_subcat ON public.formulations(department, subcategory);
CREATE INDEX IF NOT EXISTS idx_formulations_dept_code ON public.formulations(department, code);
CREATE INDEX IF NOT EXISTS idx_fi_version ON public.formulation_ingredients(version_id);
CREATE INDEX IF NOT EXISTS idx_mo_dept_status_created ON public.manufacturing_orders(department, status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_mo_materials_mo ON public.mo_materials(mo_id);
CREATE INDEX IF NOT EXISTS idx_mo_stages_mo ON public.mo_stages(mo_id);
CREATE INDEX IF NOT EXISTS idx_qc_dept_status_created ON public.qc_inspections(department, status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_partners_dept_type_code ON public.partners(department, is_active, partner_type, code);
CREATE INDEX IF NOT EXISTS idx_partners_phone ON public.partners(phone);
CREATE INDEX IF NOT EXISTS idx_partners_email ON public.partners(email);
CREATE INDEX IF NOT EXISTS idx_partners_name_lower ON public.partners(LOWER(name));
CREATE INDEX IF NOT EXISTS idx_pr_dept_created ON public.purchase_requests(department, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_sq_dept_created ON public.supplier_quotes(department, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_po_dept_created ON public.purchase_orders(department, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_po_supplier ON public.purchase_orders(supplier_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_po_items_po ON public.po_items(po_id);
CREATE INDEX IF NOT EXISTS idx_so_dept_created ON public.sales_orders(department, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_so_customer ON public.sales_orders(customer_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_je_dept_date_desc ON public.journal_entries(department, entry_date DESC, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_jl_entry ON public.journal_lines(entry_id);
CREATE INDEX IF NOT EXISTS idx_jl_account_cc ON public.journal_lines(account_code, cost_center_code);
CREATE INDEX IF NOT EXISTS idx_jl_partner ON public.journal_lines(partner_id);
CREATE INDEX IF NOT EXISTS idx_shifts_dept_opened ON public.pos_shifts(department, opened_at DESC);
CREATE INDEX IF NOT EXISTS idx_invoices_dept_issued ON public.invoices(department, issued_at DESC, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_invoices_partner_issued ON public.invoices(partner_id, issued_at DESC);
CREATE INDEX IF NOT EXISTS idx_invoice_items_inv ON public.invoice_items(invoice_id);
CREATE INDEX IF NOT EXISTS idx_invoice_items_item ON public.invoice_items(item_id);
CREATE INDEX IF NOT EXISTS idx_payments_dept_paid ON public.payments(department, paid_at DESC);
CREATE INDEX IF NOT EXISTS idx_payments_partner_paid ON public.payments(partner_id, paid_at DESC);
CREATE INDEX IF NOT EXISTS idx_payments_invoice ON public.payments(invoice_id);
CREATE INDEX IF NOT EXISTS idx_costing_dept_created ON public.costing_scenarios(department, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_courses_category_pub ON public.courses(category, is_published);
CREATE INDEX IF NOT EXISTS idx_course_enr_course ON public.course_enrollments(course_id, enrolled_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_entity ON public.audit_logs(entity_type, entity_id);
CREATE INDEX IF NOT EXISTS idx_sync_conflicts_status ON public.sync_conflicts(resolution_status);
`;

export const SCALE_INDEXES_MIGRATION_V3_SQL = `
ALTER TABLE public.users ALTER COLUMN numeral_style SET DEFAULT 'western';
CREATE INDEX IF NOT EXISTS idx_user_sessions_expires ON public.user_sessions(expires_at);
CREATE INDEX IF NOT EXISTS idx_users_role_active ON public.users(role_code, is_active);
CREATE INDEX IF NOT EXISTS idx_categories_dept_code ON public.categories(department, code);
CREATE INDEX IF NOT EXISTS idx_items_dept_active_code ON public.items(department, is_active, code);
CREATE INDEX IF NOT EXISTS idx_items_barcode ON public.items(barcode);
CREATE INDEX IF NOT EXISTS idx_batches_status_expiry ON public.stock_batches(status, expiry_date);
CREATE INDEX IF NOT EXISTS idx_movements_created_desc ON public.stock_movements(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_movements_wh_date ON public.stock_movements(warehouse_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_formulations_dept ON public.formulations(department);
CREATE INDEX IF NOT EXISTS idx_formulations_dept_subcat ON public.formulations(department, subcategory);
CREATE INDEX IF NOT EXISTS idx_formulations_dept_code ON public.formulations(department, code);
CREATE INDEX IF NOT EXISTS idx_fi_version ON public.formulation_ingredients(version_id);
CREATE INDEX IF NOT EXISTS idx_mo_dept_status_created ON public.manufacturing_orders(department, status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_mo_materials_mo ON public.mo_materials(mo_id);
CREATE INDEX IF NOT EXISTS idx_mo_stages_mo ON public.mo_stages(mo_id);
CREATE INDEX IF NOT EXISTS idx_qc_dept_status_created ON public.qc_inspections(department, status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_partners_dept_type_code ON public.partners(department, is_active, partner_type, code);
CREATE INDEX IF NOT EXISTS idx_partners_phone ON public.partners(phone);
CREATE INDEX IF NOT EXISTS idx_partners_email ON public.partners(email);
CREATE INDEX IF NOT EXISTS idx_partners_name_lower ON public.partners(LOWER(name));
CREATE INDEX IF NOT EXISTS idx_pr_dept_created ON public.purchase_requests(department, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_sq_dept_created ON public.supplier_quotes(department, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_po_dept_created ON public.purchase_orders(department, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_po_supplier ON public.purchase_orders(supplier_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_po_items_po ON public.po_items(po_id);
CREATE INDEX IF NOT EXISTS idx_so_dept_created ON public.sales_orders(department, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_so_customer ON public.sales_orders(customer_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_je_dept_date_desc ON public.journal_entries(department, entry_date DESC, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_jl_entry ON public.journal_lines(entry_id);
CREATE INDEX IF NOT EXISTS idx_jl_account_cc ON public.journal_lines(account_code, cost_center_code);
CREATE INDEX IF NOT EXISTS idx_jl_partner ON public.journal_lines(partner_id);
CREATE INDEX IF NOT EXISTS idx_shifts_dept_opened ON public.pos_shifts(department, opened_at DESC);
CREATE INDEX IF NOT EXISTS idx_invoices_dept_issued ON public.invoices(department, issued_at DESC, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_invoices_partner_issued ON public.invoices(partner_id, issued_at DESC);
CREATE INDEX IF NOT EXISTS idx_invoice_items_inv ON public.invoice_items(invoice_id);
CREATE INDEX IF NOT EXISTS idx_invoice_items_item ON public.invoice_items(item_id);
CREATE INDEX IF NOT EXISTS idx_payments_dept_paid ON public.payments(department, paid_at DESC);
CREATE INDEX IF NOT EXISTS idx_payments_partner_paid ON public.payments(partner_id, paid_at DESC);
CREATE INDEX IF NOT EXISTS idx_payments_invoice ON public.payments(invoice_id);
CREATE INDEX IF NOT EXISTS idx_costing_dept_created ON public.costing_scenarios(department, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_courses_category_pub ON public.courses(category, is_published);
CREATE INDEX IF NOT EXISTS idx_course_enr_course ON public.course_enrollments(course_id, enrolled_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_entity ON public.audit_logs(entity_type, entity_id);
CREATE INDEX IF NOT EXISTS idx_sync_conflicts_status ON public.sync_conflicts(resolution_status);
`;

export interface TenantMigrationStep {
  version: number;
  name: string;
  sql: string;
}

export const TENANT_MIGRATIONS: TenantMigrationStep[] = [
  {
    version: 1,
    name: '0001_initial_public_schema',
    sql: TENANT_DDL_SQL,
  },
  {
    version: 2,
    name: '0002_add_batch_qc_certificate_ref',
    sql: `ALTER TABLE public.stock_batches ADD COLUMN IF NOT EXISTS qc_certificate_ref TEXT NOT NULL DEFAULT '';`,
  },
  {
    version: 3,
    name: '0003_scale_indexes_and_western_numerals',
    sql: SCALE_INDEXES_MIGRATION_V3_SQL,
  },
  {
    version: 4,
    name: '0004_remove_physical_density_fields',
    sql: `
      ALTER TABLE public.items DROP COLUMN IF EXISTS density_g_ml;
      ALTER TABLE public.formulations DROP COLUMN IF EXISTS density_g_ml;
      ALTER TABLE public.formulation_ingredients DROP COLUMN IF EXISTS density_g_ml;
      ALTER TABLE public.formulation_tier_variants DROP COLUMN IF EXISTS density_g_ml;
      ALTER TABLE public.formulation_versions DROP COLUMN IF EXISTS cost_per_liter;
      -- Remove legacy 1 g/ml guesses from old volume templates and count packages,
      -- whether bootstrapped or added from the old quick-template/editor defaults.
      UPDATE public.units_of_measure
      SET net_weight_g = NULL
      WHERE (dimension = 'count' OR code IN ('ibc', 'amp_10ml', 'btl_30ml', 'btl_50ml', 'btl_100ml', 'btl_250ml', 'btl_500ml', 'btl_1l', 'jrc_4l', 'jrc_5l', 'jrc_10l', 'jrc_20l', 'ibc_1000l', 'ctn_4x4l'))
        AND net_volume_ml IS NOT NULL
        AND net_weight_g = net_volume_ml;
      UPDATE public.units_of_measure SET net_weight_g = NULL WHERE is_custom = FALSE AND code = 'drum';
      UPDATE public.units_of_measure SET net_volume_ml = NULL WHERE is_custom = FALSE AND code = 'ibc';
      DELETE FROM public.settings WHERE engine = 'currency_units' AND key = 'requireDensityForConversion';
      DELETE FROM public.settings_changelog WHERE engine = 'currency_units' AND key = 'requireDensityForConversion';
    `,
  },
];
