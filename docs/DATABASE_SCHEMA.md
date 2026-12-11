# BRAVO ERP 2027 — مخطط قواعد البيانات والعلاقات
## Database Schema & Entity-Relationship Design

---

## 1. القاعدة الذهبية لتعدد العملاء (Multi-Tenant Isolation Rule)

- **Central Control Database (`bravo_central`):** قاعدة بيانات PostgreSQL مستقلة لصاحب منصة BRAVO.
- **Tenant Databases (`bravo_tenant_<slug>`):** كل شركة/مصنع/محل يحصل على **قاعدة بيانات PostgreSQL مستقلة تمامًا**.
- داخل كل قاعدة بيانات (المركزية وكل قاعدة عميل):
  - **Schema واحدة فقط باسم `public`.**
  - **يُمنع إنشاء Schema لكل مستخدم.**
  - نفس هيكل الجداول والفهارس والعلاقات والـ Migrations لجميع العملاء.
  - يتم التحقق في `TenantIsolationGuard` من أن معرف العميل المرتبط بالجلسة يطابق قاعدة البيانات المفتوحة فقط.

---

## 2. قاعدة البيانات المركزية (Central Control DB — `public`)

| الجدول | الوصف | الحقول/المفاتيح الرئيسية |
| --- | --- | --- |
| `central_admins` | مشرفو منصة BRAVO | `id`, `email (UNIQUE)`, `password_hash`, `full_name`, `role`, `is_active` |
| `central_sessions` | جلسات مشرفي المنصة | `id`, `admin_id (FK)`, `token_hash (UNIQUE)`, `expires_at`, `revoked_at` |
| `plans` | باقات البيع (شهري / سنوي / دائم) | `id`, `code (UNIQUE)`, `name_ar`, `name_en`, `billing_cycle`, `base_price NUMERIC`, `seat_price NUMERIC`, `included_seats`, `max_seats`, `includes_cloud_sync`, `includes_updates_months` |
| `tenants` | الشركات والعملاء المشتركون | `id`, `slug (UNIQUE)`, `company_name`, `country_code`, `base_currency`, `db_name (UNIQUE)`, `db_version`, `status`, `is_beta_canary`, `contact_email`, `phone`, `tax_id` |
| `subscriptions` | اشتراكات وعقود التراخيص | `id`, `tenant_id (FK)`, `plan_id (FK)`, `sale_type (monthly\|annual\|lifetime)`, `status (active\|trial\|suspended\|expired\|cancelled)`, `seat_limit`, `price_amount NUMERIC`, `currency`, `starts_at`, `ends_at`, `cloud_support_ends_at`, `auto_renew` |
| `licenses` | التراخيص الرقمية الموقّعة بـ Ed25519 | `id`, `tenant_id (FK)`, `subscription_id (FK)`, `license_key (UNIQUE)`, `sale_type`, `seat_limit`, `offline_grace_days (15)`, `payload_json`, `signature_b64`, `issued_at`, `expires_at`, `cloud_updates_until`, `revoked_at` |
| `licensed_seats` | سجل المقاعد المدفوعة لكل شركة | `id`, `tenant_id (FK)`, `user_email`, `user_full_name`, `role_code`, `status (active\|released\|suspended)`, `assigned_at`, `released_at` |
| `devices` | الأجهزة المفعّلة لكل عميل | `id`, `tenant_id (FK)`, `seat_id (FK)`, `device_fingerprint`, `device_name`, `platform (web\|windows\|android\|ios\|ipados)`, `app_version`, `last_seen_at`, `last_sync_at`, `is_blocked` |
| `billing_invoices` | فواتير اشتراكات العملاء | `id`, `tenant_id (FK)`, `subscription_id (FK)`, `invoice_no (UNIQUE)`, `amount NUMERIC`, `currency`, `status`, `due_date`, `paid_at` |
| `billing_payments` | مدفوعات العملاء | `id`, `invoice_id (FK)`, `tenant_id (FK)`, `amount NUMERIC`, `currency`, `method`, `reference_no`, `paid_at` |
| `support_tickets` | تذاكر الدعم الفني | `id`, `tenant_id (FK)`, `subject`, `priority`, `status`, `notes`, `created_at` |
| `releases` | إصدارات التحديثات المركزية | `id`, `version (UNIQUE)`, `channel (stable\|beta\|security_critical)`, `platforms_json`, `update_types_json`, `changelog_ar`, `changelog_en`, `artifact_url`, `artifact_sha256`, `signature_b64`, `min_compatible_version`, `db_migration_version`, `status (draft\|scheduled\|rolling_out\|paused\|completed\|rolled_back)`, `scheduled_at` |
| `release_rollouts` | قواعد النشر التدريجي والاستهداف | `id`, `release_id (FK)`, `rollout_percent`, `target_mode (all\|canary\|selected)`, `target_tenant_ids_json`, `status`, `started_at`, `halted_reason` |
| `device_update_statuses` | حالة تثبيت التحديث على كل جهاز | `id`, `release_id (FK)`, `tenant_id (FK)`, `device_id (FK)`, `status (pending\|downloading\|backing_up\|migrating\|installed\|failed\|rolled_back)`, `error_message`, `updated_at` |
| `central_sync_status` | ملخص حالة المزامنة لكل شركة | `id`, `tenant_id (FK UNIQUE)`, `last_push_at`, `last_pull_at`, `pending_conflicts`, `total_synced_ops` |
| `central_audit_logs` | سجل تدقيق المنصة المركزية | `id`, `actor`, `action`, `target_type`, `target_id`, `details_json`, `created_at` |

---

## 3. مخطط العلاقات المركزي (Central ERD)

```mermaid
erDiagram
    PLANS ||--o{ SUBSCRIPTIONS : defines
    TENANTS ||--o{ SUBSCRIPTIONS : holds
    TENANTS ||--o{ LICENSES : issued
    SUBSCRIPTIONS ||--o{ LICENSES : backs
    TENANTS ||--o{ LICENSED_SEATS : allocates
    LICENSED_SEATS ||--o{ DEVICES : binds
    TENANTS ||--o{ BILLING_INVOICES : billed
    BILLING_INVOICES ||--o{ BILLING_PAYMENTS : settled_by
    TENANTS ||--o{ SUPPORT_TICKETS : opens
    RELEASES ||--o{ RELEASE_ROLLOUTS : deploys
    RELEASES ||--o{ DEVICE_UPDATE_STATUSES : tracks
    DEVICES ||--o{ DEVICE_UPDATE_STATUSES : reports
```

---

## 4. قاعدة بيانات العميل المستقلة (Per-Tenant DB — `public`)

جميع الجداول التالية توجد داخل `public` لكل عميل على حدة:

### أ. الهوية والصلاحيات والجلسات
- `users`: حسابات المستخدمين (`password_hash`, `role_code`, `is_active`, `seat_active`, `language`, `numeral_style`)
- `roles`: الأدوار القياسية والمخصصة + مصفوفة الصلاحيات `permissions_json`
- `user_sessions`: الجلسات النشطة المرتبطة بالجهاز (`token_hash`, `device_id`, `expires_at`, `revoked_at`)

### ب. الوحدات والعملات والأقسام الصناعية
- `units_of_measure`: `code (UNIQUE)`, `name_ar`, `name_en`, `name_fr`, `dimension (mass|volume|count|length|area)`, `factor_to_base NUMERIC(18,8)`, `net_weight_g`, `net_volume_ml`, `units_per_pack`, `inner_unit_code`, `is_custom`. يرفض محرك الوحدات التحويل المباشر بين الكتلة والحجم؛ علاقات العبوات لا تُستخدم إلا عند تحديد صافي الوزن أو الحجم صراحةً.
- `currencies`: `code (UNIQUE)`, `symbol`, `name_ar`, `name_en`, `rate_to_base NUMERIC(18,6)`, `is_base`, `updated_at`
- `exchange_rate_history`: السجل التاريخي لأسعار الصرف (`currency_code`, `rate NUMERIC(18,6)`, `source`, `recorded_at`)
- `categories`: الأقسام الصناعية الرئيسية (`detergents`, `cosmetics`, `perfumes`) + التصنيفات الفرعية القابلة للإضافة

### ج. المواد الخام والمخزون والتشغيلات
- `warehouses`: المستودعات (`code`, `name`, `location`, `manager_name`, `is_active`)
- `items`: المواد الخام، الزيوت، العطور، الكيماويات، العبوات، البرطمانات، الزجاجات، الجراكن، الأغطية، الاستيكرات، الكراتين، مستلزمات الإنتاج، المنتجات النهائية (`item_type`, `department`, `category_code`, `barcode`, `uom_code`, `allocation_policy (FIFO|FEFO)`, `purchase_price NUMERIC(18,4)`, `avg_cost NUMERIC(18,4)`, `sale_price NUMERIC(18,4)`, `min_stock NUMERIC(18,4)`, `max_stock NUMERIC(18,4)`, `default_warehouse_id`, `rack_location`, `image_url`, `images_json`, `version INT`)
- `stock_batches`: التشغيلات/الدفعات (`item_id`, `warehouse_id`, `lot_number`, `received_date`, `expiry_date`, `qty_on_hand NUMERIC(18,4)`, `qty_reserved NUMERIC(18,4)`, `unit_cost NUMERIC(18,4)`, `status (available|quarantined|depleted|expired)`, `version INT`)
- `stock_movements`: دفتر حركات المخزون غير القابل للتعديل (`movement_type`, `item_id`, `batch_id`, `warehouse_id`, `qty NUMERIC(18,4)`, `unit_cost NUMERIC(18,4)`, `total_cost NUMERIC(18,4)`, `doc_type`, `doc_id`, `notes`, `created_by`, `operation_id (UNIQUE)`)
- `stock_reservations`: حجوزات أوامر التصنيع (`mo_id`, `item_id`, `batch_id`, `warehouse_id`, `qty_reserved NUMERIC(18,4)`, `qty_issued NUMERIC(18,4)`, `status (active|issued|released)`)

### د. التركيبات والتكاليف (Formulations & Costing)
- `formulations`: رأس التركيبة (`code (UNIQUE)`, `name_ar`, `name_en`, `department`, `subcategory`, `description`, `image_url`, `base_batch_size_kg NUMERIC(18,4)`, `current_version INT`, `status`, `safety_precautions`, `equipment_required`, `final_specs`, `qc_tests_json`, `notes`)
- `formulation_versions`: سجل الإصدارات (`formulation_id`, `version_no`, `change_summary`, `status (draft|approved|archived)`, `total_pct NUMERIC(10,4)`, `cost_per_kg NUMERIC(18,4)`, `approved_by`, `approved_at`)
- `formulation_ingredients`: مكونات كل إصدار (`version_id`, `item_id`, `addition_order`, `phase`, `percentage NUMERIC(10,4)`, `qty_grams NUMERIC(18,4)`, `unit_cost_snapshot NUMERIC(18,4)`, `notes`)
- `formulation_steps`: خطوات التحضير (`version_id`, `step_no`, `title`, `instruction`, `stirring_minutes`, `stirring_rpm`, `temperature_c`, `equipment`)
- `costing_scenarios`: سيناريوهات حاسبة التكاليف للمقارنة (`name`, `formulation_id`, `input_json`, `result_json`, `created_by`)

### هـ. التصنيع ومراقبة الجودة (Manufacturing & QC)
- `manufacturing_orders`: أوامر التصنيع (`order_no (UNIQUE)`, `formulation_id`, `version_id`, `finished_item_id`, `warehouse_id`, `department`, `planned_weight_kg NUMERIC(18,4)`, `planned_units NUMERIC(18,4)`, `completed_units NUMERIC(18,4)`, `waste_qty_kg NUMERIC(18,4)`, `unit_weight_g NUMERIC(18,4)`, `status (draft|approved|in_progress|qc_pending|completed|cancelled)`, `planned_raw_cost NUMERIC(18,4)`, `planned_pkg_cost NUMERIC(18,4)`, `planned_overhead NUMERIC(18,4)`, `actual_raw_cost NUMERIC(18,4)`, `actual_pkg_cost NUMERIC(18,4)`, `actual_overhead NUMERIC(18,4)`, `output_lot_number`, `parent_mo_id` لإعادة التشغيل)
- `mo_materials`: احتياجات الخامات والعبوات والاستيكرات (`mo_id`, `item_id`, `material_role (raw|packaging|label|carton)`, `required_qty NUMERIC(18,4)`, `reserved_qty NUMERIC(18,4)`, `issued_qty NUMERIC(18,4)`, `waste_qty NUMERIC(18,4)`, `uom_code`, `planned_unit_cost NUMERIC(18,4)`, `actual_unit_cost NUMERIC(18,4)`)
- `mo_stages`: مراحل التشغيل (`mo_id`, `stage_no`, `stage_name`, `status (pending|running|done|failed)`, `operator_name`, `temperature_c`, `stirring_rpm`, `duration_min`, `started_at`, `completed_at`, `notes`)
- `qc_inspections`: فحوصات الجودة (`inspection_no (UNIQUE)`, `inspection_type (incoming|in_process|final)`, `mo_id`, `batch_id`, `item_id`, `formulation_id`, `lot_number`, `status (pending|approved|rejected)`, `parameters_json`, `inspector_name`, `approved_by`, `quarantined_batch BOOLEAN`, `notes`)

### و. الشركاء والمشتريات والمبيعات والكاشير
- `partners`: العملاء والموردون (`code (UNIQUE)`, `partner_type (customer|supplier|both)`, `name`, `phone`, `email`, `address`, `country_code`, `currency_code`, `tax_id`, `credit_limit NUMERIC(18,4)`, `balance NUMERIC(18,4)`, `rating`, `image_url`)
- `purchase_requests`: طلبات الشراء (بما فيها المحوّلة من نواقص أوامر التصنيع)
- `supplier_quotes`: عروض أسعار الموردين للمقارنة
- `purchase_orders` & `po_items`: أوامر الشراء وبنودها
- `supplier_price_history`: السجل التاريخي لأسعار الشراء
- `sales_orders`: عروض الأسعار وطلبات العملاء
- `invoices` & `invoice_items`: الفواتير الموحدة (`sales|purchase|sales_return|purchase_return|expense|credit_note|debit_note`, `currency_code`, `exchange_rate NUMERIC(18,6)`, `subtotal`, `discount`, `tax`, `total`, `paid_amount`, `status`, `journal_entry_id`, `operation_id (UNIQUE)`)
- `payments`: التحصيلات والمدفوعات (`partner_id`, `invoice_id`, `direction (in|out)`, `amount NUMERIC(18,4)`, `currency_code`, `exchange_rate`, `method (cash|card|bank_transfer)`, `account_code`, `journal_entry_id`, `operation_id (UNIQUE)`)
- `pos_shifts`: ورديات الكاشير ودرج النقدية (`cashier_id`, `opened_at`, `closed_at`, `opening_cash`, `cash_sales`, `card_sales`, `transfer_sales`, `expected_cash`, `counted_cash`, `variance`, `status`)

### ز. المحاسبة (Double-Entry Accounting)
- `accounts`: شجرة الحسابات متعددة المستويات (`code (UNIQUE)`, `parent_code`, `name_ar`, `name_en`, `account_type (asset|liability|equity|revenue|expense)`, `normal_balance (debit|credit)`, `level`, `is_group`, `is_active`, `is_simplified_visible`)
- `cost_centers`: مراكز التكلفة (`code (UNIQUE)`, `name_ar`, `name_en`, `department`)
- `fiscal_periods`: الفترات المالية (`code (UNIQUE)`, `name`, `start_date`, `end_date`, `status (open|closed)`, `closed_by`, `closed_at`)
- `journal_entries`: قيود اليومية (`entry_no (UNIQUE)`, `entry_date`, `fiscal_period_id`, `description`, `doc_type`, `doc_id`, `currency_code`, `exchange_rate`, `status (draft|posted|reversed)`, `reversed_by_id`, `reverses_id`, `is_immutable`, `total_debit NUMERIC(18,4)`, `total_credit NUMERIC(18,4)`, `operation_id (UNIQUE)`)
- `journal_lines`: سطور القيد المزدوج (`entry_id (FK)`, `account_code`, `cost_center_code`, `partner_id`, `description`, `debit NUMERIC(18,4)`, `credit NUMERIC(18,4)`)

### ح. الأكاديمية، الوسائط، الإعدادات، المزامنة، النسخ الاحتياطي، التدقيق
- `courses` & `course_enrollments`: الكورسات، الكتب، الملفات، الفيديوهات، تراخيص الوصول
- `media_assets`: صور وملفات متعددة لكل عنصر
- `settings` & `settings_changelog`: محركات التحكم المركزي العشرة + سجل التعديلات
- `user_view_preferences`: تفضيلات Table / Grid والأعمدة لكل مستخدم ولكل قسم
- `sync_operations` & `sync_conflicts`: سجل عمليات المزامنة الـ Idempotent وحل التعارضات
- `backups`: سجل النسخ الاحتياطية المشفّرة ونتائج اختبار الاستعادة
- `audit_logs`: سجل التدقيق الشامل
- `schema_migrations`: إصدارات الترحيلات المطبّقة

---

## 5. مخطط علاقات التصنيع والمخزون والمحاسبة (Tenant Core ERD)

```mermaid
erDiagram
    FORMULATIONS ||--o{ FORMULATION_VERSIONS : versions
    FORMULATION_VERSIONS ||--o{ FORMULATION_INGREDIENTS : contains
    FORMULATION_VERSIONS ||--o{ FORMULATION_STEPS : guides
    ITEMS ||--o{ FORMULATION_INGREDIENTS : used_in
    ITEMS ||--o{ STOCK_BATCHES : stocked_as
    WAREHOUSES ||--o{ STOCK_BATCHES : stores
    FORMULATION_VERSIONS ||--o{ MANUFACTURING_ORDERS : produces
    MANUFACTURING_ORDERS ||--o{ MO_MATERIALS : consumes
    MANUFACTURING_ORDERS ||--o{ MO_STAGES : executes
    MANUFACTURING_ORDERS ||--o{ STOCK_RESERVATIONS : reserves
    MANUFACTURING_ORDERS ||--o{ QC_INSPECTIONS : verified_by
    STOCK_BATCHES ||--o{ QC_INSPECTIONS : tested_or_quarantined
    STOCK_BATCHES ||--o{ STOCK_MOVEMENTS : tracks
    PARTNERS ||--o{ INVOICES : billed_to
    INVOICES ||--o{ INVOICE_ITEMS : lines
    INVOICES ||--o{ PAYMENTS : paid_by
    INVOICES ||--o| JOURNAL_ENTRIES : posts
    ACCOUNTS ||--o{ JOURNAL_LINES : classifies
    JOURNAL_ENTRIES ||--o{ JOURNAL_LINES : balances
    FISCAL_PERIODS ||--o{ JOURNAL_ENTRIES : scopes
```

---

## 6. قاعدة البيانات المحلية Offline (`packages/db/src/local/schema.ts` — SQLite)

- `offline_entities`: نسخة محلية مخزّنة ومشفّرة (`AES-256-GCM`) للبيانات المصرح بها (`entity_type`, `entity_id`, `version`, `ciphertext`, `iv`, `auth_tag`, `updated_at`)
- `offline_sync_queue`: قائمة انتظار المزامنة (`operation_id (PK)`, `entity_type`, `entity_id`, `action`, `base_version`, `payload_encrypted`, `status (pending|syncing|synced|conflict|failed)`, `retry_count`, `next_retry_at`, `last_error`, `created_at`)
- `offline_license_cache`: الترخيص الموقّع بـ Ed25519 وآخر تحقق عبر الإنترنت
- `offline_meta`: طوابع زمنية رتيبة (`last_monotonic_utc_ms`) لكشف محاولات تعديل ساعة الجهاز لتجاوز مهلة الـ 15 يومًا
