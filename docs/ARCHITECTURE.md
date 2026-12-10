# BRAVO ERP 2027 — وثيقة الهندسة المعمارية الشاملة
## Enterprise Architecture Document

**الإصدار:** 2027.1.0  
**النطاق:** منصة ERP صناعية وتجارية ومحاسبية متكاملة بنظام SaaS Multi-Tenant، متخصصة في تصنيع **المنظفات**، **مستحضرات التجميل**، و**العطور**.  
**تاريخ الإعداد:** 2026-12-05

---

## 1. الرؤية المعمارية والمبادئ الحاكمة

1. **فصل منطق الأعمال عن الواجهة (Headless Modular Services):**
   - جميع قواعد الأعمال والحسابات المالية والمخزنية والتصنيعية موجودة في `@bravo/core` و`@bravo/services`.
   - الواجهات (Web, Windows Electron, Android/iOS Capacitor) تستدعي REST API بإصدارات واضحة (`/api/v1/*`) أو طبقة IPC/Offline المحلية التي تستخدم نفس العقود والتحقق (`Zod`).
2. **عزل تام لقواعد بيانات العملاء (Database-per-Tenant Multi-Tenancy):**
   - **قاعدة بيانات مركزية واحدة (Central Control DB):** لإدارة العملاء، الشركات، الاشتراكات، التراخيص الموقّعة، المقاعد المدفوعة، الأجهزة، الإصدارات، التحديثات، الفوترة، الدعم الفني، وحالة المزامنة.
   - **قاعدة بيانات PostgreSQL مستقلة تمامًا لكل عميل:** تحتوي كل قاعدة على **Schema واحدة فقط باسم `public`** (ممنوع تمامًا إنشاء Schema لكل مستخدم).
   - نسخ احتياطية مستقلة ومشفّرة (`AES-256-GCM`) لكل عميل، وترحيلات (Migrations) مستقلة ومسبوقة بنسخة احتياطية إلزامية.
3. **الدقة المالية والقياسية المطلقة:**
   - جميع الحسابات المالية والكميات والنسب تُنفّذ عبر `Decimal.js` في التطبيق و`NUMERIC(18, 4)` / `NUMERIC(12, 6)` في PostgreSQL.
   - يُمنع منعًا باتًا استخدام `float` أو `double` للأرصدة والأسعار والقيود المحاسبية.
   - التحويل المباشر بين الكتلة (g, kg, mg) والحجم (ml, L, cm³) غير مدعوم. تحويل العبوات إلى كتلة أو حجم متاح فقط عند وجود وزن صافٍ أو حجم صافٍ محدد صراحةً؛ لا تُستخدم كثافة افتراضية.
4. **العمل الفعلي Offline-First + مزامنة قائمة على سجل العمليات (Operation-Log Sync):**
   - قاعدة بيانات SQLite محلية مشفّرة (`AES-256-GCM`) على الجهاز.
   - لا يُعتمد أسلوب **Last Write Wins** على حركات المخزون أو القيود المحاسبية أو الفواتير.
   - كل عملية تحمل `operation_id` فريد (UUID) يضمن Idempotency ومنع التكرار، مع كشف التعارضات وفق قواعد الأعمال (Version Check + Safe Threshold Guard).
5. **أمان التراخيص والبيانات:**
   - كلمات المرور تُشفّر عبر `crypto.scrypt` مع Salt عشوائي ومقارنة آمنة زمنيًا (`timingSafeEqual`).
   - التراخيص غير المتصلة بالإنترنت (مهلة 15 يومًا) وملفات التحديث تُوقَّع رقميًا بخوارزمية **Ed25519**.
   - فصل كامل بين حق الاستخدام الدائم (**Lifetime License**) وبين خدمات السحابة والتحديثات والدعم.
   - انتهاء الترخيص أو مهلة الـ 15 يومًا **لا يحذف بيانات العميل أبدًا** بل يُحوّل الجلسة لوضع القراءة/التجديد.

---

## 2. مخطط البنية المعمارية (System Topology)

```mermaid
flowchart TB
    subgraph Clients["المنصات والأجهزة (Multi-Platform Clients)"]
        WEB["Web Browser\nNext.js SSR/CSR + PWA Offline Queue"]
        WIN["Windows Desktop\nElectron Setup EXE + Local SQLite"]
        AND["Android App\nCapacitor + Encrypted SQLite + Camera"]
        IOS["iPhone & iPad\nCapacitor + Encrypted SQLite + App Store"]
    end

    subgraph Edge["طبقة الـ API والأمان (apps/web /api/v1/*)"]
        RL["Rate Limiter & Security Headers"]
        AUTH["Auth Guard (HMAC Session + Device Binding + Seat Check)"]
        RBAC["RBAC Permission Middleware"]
        ROUTER["Versioned REST API v1"]
    end

    subgraph Domain["منطق الأعمال المستقل (packages/*)"]
        CORE["@bravo/core\nDecimal.js, Dimension-Safe Units, Crypto,\nEd25519 License, RBAC, i18n, 10 Settings Engines"]
        SVC["@bravo/services\nControl Plane, Formulations, Inventory, Costing,\nManufacturing, QC, Purchasing, Sales/POS,\nAccounting, Reports, Courses, Sync, Updates, Backups"]
        DB["@bravo/db\nDrizzle ORM (pg-core & sqlite-core)\nTenantIsolationGuard & Dual Driver"]
    end

    subgraph Data["طبقة البيانات (Isolated PostgreSQL Databases)"]
        CENTRAL[("Central Control DB\n(schema: public)")]
        T1[("Tenant DB #1: bravo-elite\n(schema: public)")]
        T2[("Tenant DB #2: elegance-maison\n(schema: public)")]
        TN[("Tenant DB #N: ...\n(schema: public)")]
        BKP["Encrypted AES-256-GCM Backups\n(SHA-256 Verified)"]
    end

    WEB & WIN & AND & IOS -->|HTTPS / REST v1 + Sync OpLog| RL
    RL --> AUTH --> RBAC --> ROUTER
    ROUTER --> SVC
    SVC --> CORE
    SVC --> DB
    DB --> CENTRAL
    DB --> T1 & T2 & TN
    SVC --> BKP
```

---

## 3. هيكل المستودع (Monorepo Layout)

```text
/
├── docs/                       # التوثيق الهندسي الكامل ومخططات قواعد البيانات
├── packages/
│   ├── core/                   # المنطق النقي، الرياضيات الدقيقة، التشفير، التراخيص، RBAC، اللغات، الإعدادات
│   ├── db/                     # Drizzle ORM (Central PG, Tenant PG `public`, Local SQLite), Migrations, Seed
│   └── services/               # خدمات الأعمال المستقلة (16+ خدمة مفصولة عن الواجهة)
├── apps/
│   ├── web/                    # Next.js 15 + React 19 + Tailwind CSS v4 + REST API v1
│   ├── desktop/                # Electron (Windows NSIS Setup EXE, Local SQLite IPC, Auto-Updater)
│   └── mobile/                 # Capacitor (Android & iOS/iPadOS Native Bridge)
├── tests/                      # اختبارات شاملة (Vitest): عزل العملاء، المحاسبة، المزامنة، التصنيع، الأمان
└── .github/workflows/          # CI/CD للتحقق الآلي وبناء حزم Windows / Android / iOS
```

---

## 4. مصفوفة توافق الإصدارات المعتمدة (Verified Stack Compatibility)

تم فحص التوافق الفعلي ضد سجل npm قبل التنفيذ واختيار إصدارات مستقرة ومتوافقة مع Node.js `v22.22.3`:

| المكوّن | الحزمة | الإصدار المعتمد | سبب الاختيار والتوافق |
| --- | --- | --- | --- |
| Runtime | Node.js | `22.22.3` LTS | يتضمن `node:crypto` (Ed25519/scrypt/AES-GCM) و`node:sqlite` المدمج |
| Web / API Framework | `next` | `15.5.9` | مستقر مع React 19 وApp Router و`serverExternalPackages` |
| UI Library | `react` / `react-dom` | `19.1.0` | متوافق تمامًا مع `next@15.5.9` و`lucide-react` و`recharts` |
| Language | `typescript` | `5.9.3` | مستقر مع Drizzle ORM وNext.js 15 (تجنب تغييرات TS 7 الكاسرة) |
| Styling | `tailwindcss` + `@tailwindcss/postcss` | `4.1.14` | CSS variables ديناميكية لـ 6 ثيمات فاخرة وهويات الأقسام الـ 6 |
| ORM | `drizzle-orm` | `0.45.4` | يدعم `pg-core` (PostgreSQL / PGlite) و`sqlite-core` (SQLite) |
| Production DB Driver | `pg` | `8.16.0` | اتصال PostgreSQL الإنتاجي للخوادم المستقلة |
| Embedded PG Driver | `@electric-sql/pglite` | `0.3.14` | PostgreSQL 17.5 حقيقي مدمج للتطوير والبيئات بدون خادم خارجي |
| Local Offline DB | `node:sqlite` + Drizzle `sqlite-core` | مدمج في Node 22 | SQLite أصلي بوضع WAL دون حاجة لتنزيل headers أثناء البناء |
| Financial Math | `decimal.js` | `10.6.0` | دقة عشرية تامة متطابقة مع `NUMERIC(18,4)` |
| Validation Contracts | `zod` | `3.25.76` | عقود API ثابتة ومشتركة بين الخادم والعميل |
| Icons & Charts | `lucide-react` / `recharts` | `0.511.0` / `2.15.3` | دعم React 19 وتخطيطات RTL/LTR |
| Testing | `vitest` / `tsx` | `3.2.4` / `4.19.4` | اختبارات وحدات وتكامل وعزل ومحاسبة ومزامنة |

---

## 5. نموذج الأمان (Security Architecture)

- **المصادقة:** `scrypt(N=16384, r=8, p=1)` + Salt 16 بايت + مقارنة `timingSafeEqual`.
- **الجلسات:** رموز موقّعة بـ `HMAC-SHA256` مع تخزين هاش الجلسة في قاعدة البيانات، وربطها بالعميل (`tenantId`) والجهاز (`deviceId`) وتاريخ الانتهاء، مع إمكانية إنهاء أي جلسة فوريًا ومنع مشاركة الحساب وفق سياسة `singleActiveSession` / `maxDevicesPerUser`.
- **حماية الأسرار:** لا توجد أي مفاتيح سرية أو كلمات مرور مدمجة في الكود المصدري. يتم قراءة المفاتيح من متغيرات البيئة (وفي وضع التطوير المحلي فقط يتم توليد مفاتيح محلية داخل `data/keys/` المستثنى في `.gitignore`).
- **حماية الـ API:** Rate Limiting لكل IP/مسار، Headers أمنية (`X-Content-Type-Options`, `Referrer-Policy`, `X-XSS-Protection`, `Permissions-Policy`)، التحقق الصارم عبر `Zod`، ومنع أي استعلام SQL غير ممرّر كمعاملات (Parameterized Queries).
- **سجل التدقيق (Audit Trail):** كل عملية إنشاء/تعديل/حذف/اعتماد/عكس قيد/تغيير إعداد تُسجّل في `audit_logs` مع المستخدم، الوقت، الجهاز، والقيمة قبل وبعد.

---

## 6. سياسة الاستجابة وتعدد الأجهزة (Responsive Breakpoints)

توزيع نقاط التكيف المركزي (ليس تصغيرًا لنسخة Desktop):
- **Mobile (`320px – 599px`):** تصميم Mobile-First، شريط تنقل سفلي، تحويل الجداول تلقائيًا لبطاقات تفاعلية باللمس، نماذج داخل Drawers، دعم الكاميرا والباركود.
- **Tablet (`600px – 1023px`):** شريط أيقونات جانبي قابل للتوسيع، عرض Master-Detail متعدد الأعمدة، دعم الاتجاهين الرأسي والأفقي.
- **Desktop (`1024px – 2560px+`):** قائمة جانبية كاملة فاخرة، لوحات تحكم Bento واسعة، جداول كاملة برؤوس مثبتة وأعمدة قابلة للتخصيص.

المقاسات المختبرة: `320, 360, 390, 430, 600, 768, 1024, 1280, 1440, 1600, 1920, 2560px`.
