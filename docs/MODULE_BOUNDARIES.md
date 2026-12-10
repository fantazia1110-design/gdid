# BRAVO ERP 2027 — حدود الوحدات البرمجية (Module Boundaries)

كل وحدة (Module) تمتلك مسؤولية واضحة، وعقود إدخال/إخراج صارمة (`Zod`)، وقواعد ثابتة (Invariants) لا يجوز كسرها من خارجها.

| # | الوحدة (Module) | المسار | المسؤوليات الأساسية | القيود والثوابت الحاكمة (Invariants) |
| --- | --- | --- | --- | --- |
| 1 | **Core Math, Units & Crypto** | `packages/core/src/{math,units,crypto}.ts` | الحسابات الدقيقة (`Decimal.js`)، تحويل الوحدات، التشفير `AES-256-GCM`، `scrypt`، `Ed25519` | رفض `mass ↔ volume` المباشر؛ تحويل العبوات يتطلب وزنًا أو حجمًا صافيًا صريحًا؛ منع أي كلمات مرور بنص عادي |
| 2 | **Control Plane & Licensing** | `packages/services/src/control-plane.service.ts` | إنشاء العملاء وقواعد بياناتهم المستقلة، الباقات (شهري/سنوي/دائم)، المقاعد، الفوترة، التراخيص الموقّعة | منع تجاوز `seat_limit`؛ فصل الاستخدام الدائم عن تحديثات السحابة؛ مهلة Offline 15 يومًا |
| 3 | **Auth & RBAC** | `packages/services/src/auth.service.ts` | تسجيل الدخول/الخروج، الجلسات الموقّعة، التحقق من الصلاحيات والأجهزة والمقاعد | كل استدعاء خدمة يتحقق من `AuthContext` وصلاحية القسم والعملية |
| 4 | **Industrial Formulations** | `packages/services/src/formulation.service.ts` | الأقسام الـ 3 (منظفات/تجميل/عطور)، التركيبات، التكبير التلقائي، الإصدارات، المقارنة، خطوات التحضير | مجموع النسب يساوي 100% عند الاعتماد؛ حفظ النسب بدقة `NUMERIC(10,4)` |
| 5 | **Inventory & Warehouses** | `packages/services/src/inventory.service.ts` | المستودعات، الأصناف، التشغيلات، FIFO/FEFO، التحويلات، الجرد، الحجز، سجل الحركات، التنبيهات | كل حركة لها سجل غير قابل للتعديل + `operation_id`؛ استبعاد التشغيلات المعزولة (`quarantined`) من الصرف |
| 6 | **Costing Engine** | `packages/services/src/costing.service.ts` | حساب تكلفة التركيبات والطلبيات، التشغيل، العبوات، الفاقد، الضرائب، هامش الربح، نقطة التعادل، مقارنة السيناريوهات | فصل تام بين التكلفة المخططة (`planned`) والفعلية (`actual`) |
| 7 | **Manufacturing** | `packages/services/src/manufacturing.service.ts` | دورة الـ 19 خطوة الكاملة، جدول النواقص، تحويل النواقص لطلب شراء، الحجز، الصرف، المراحل، الهالك، إعادة التشغيل | **لا يُخصم المخزون عند فتح الأمر**؛ الحجز عند الاعتماد، الخصم عند الصرف الفعلي فقط |
| 8 | **Quality Control (QC)** | `packages/services/src/qc.service.ts` | فحص الوارد، أثناء التصنيع، المنتج النهائي، المعايير، الاعتماد/الرفض | الرفض يؤدي تلقائيًا لعزل التشغيلة (`quarantined`) وتسجيل أثر تدقيق |
| 9 | **Purchasing** | `packages/services/src/purchasing.service.ts` | طلبات الشراء، مقارنة عروض الموردين، أوامر الشراء، الاستلام، فواتير المشتريات، المرتجعات، تاريخ الأسعار | الاستلام يُنشئ تشغيلة جديدة ويُحدّث متوسط التكلفة المتحرك (`avg_cost`) بدقة عشرية |
| 10 | **Sales, Invoices & POS** | `packages/services/src/sales.service.ts` | عروض الأسعار، طلبات العملاء، الفواتير، المرتجعات، الكاشير، فتح/إغلاق الوردية، درج النقدية | حفظ `exchange_rate` وقت المعاملة؛ منع تكرار الفاتورة عبر `operation_id` |
| 11 | **Partners (CRM/SRM)** | `packages/services/src/partners.service.ts` | ملفات العملاء والموردين، الحدود الائتمانية، كشف الحساب التفصيلي | الرصيد يُشتق ويُراجع أمام الفواتير والمدفوعات والمرتجعات |
| 12 | **Accounting Engine** | `packages/services/src/accounting.service.ts` | الوضع المبسط/الكامل، شجرة الحسابات، القيد المزدوج، الأستاذ، الميزان، القوائم المالية، إقفال الفترات | `SUM(debit) === SUM(credit)`؛ منع تعديل القيود المرحّلة إلا بقيد عكسي موثق؛ منع الترحيل في فترة مغلقة |
| 13 | **Reports & Exports** | `packages/services/src/reports.service.ts` | تقارير الربحية، التباين المخطط/الفعلي، المخزون، الضرائب، التصدير Excel/CSV/Print | قراءة فقط؛ دعم تعدد العملات والفلاتر المتقدمة |
| 14 | **Courses & Books** | `packages/services/src/courses.service.ts` | الكورسات، الكتب، الملفات، الفيديوهات، المبيعات، تراخيص الوصول الرقمية | توليد مفتاح وصول فريد لكل عملية شراء/تسجيل |
| 15 | **Central Settings (10 Engines)** | `packages/services/src/settings.service.ts` | المحركات الـ 10، تفعيل/إيقاف، استعادة الافتراضي، معاينة، تفضيلات Table/Grid | كل تعديل يُسجّل في `settings_changelog` ويتطلب صلاحية `settings` |
| 16 | **Offline & Sync Engine** | `packages/services/src/sync.service.ts` | استقبال العمليات (Push)، إرسال التحديثات (Pull)، كشف التعارضات وحلّها، إعادة المحاولة | عدم استخدام LWW على المخزون/القيود/الفواتير؛ تسجيل تعارض صريح عند تجاوز الحد الآمن Offline |
| 17 | **Update Center** | `packages/services/src/update-center.service.ts` | إدارة الإصدارات الموقّعة، النشر التدريجي، الإيقاف، التراجع Rollback، ترحيل قواعد البيانات | أخذ نسخة احتياطية مشفّرة إلزاميًا قبل أي Migration؛ التحقق من التوقيع الرقمي وأحقية الباقة |
| 18 | **Backup & Audit** | `packages/services/src/backup.service.ts` | نسخ احتياطية مشفّرة `AES-256-GCM`، اختبار الاستعادة، الاستعادة المستهدفة، التدقيق | فحص `SHA-256` و`auth_tag` قبل أي استعادة؛ عدم فقد البيانات |

### قاعدة اتجاه الاعتماديات (Strict Acyclic Dependencies)
`apps/*` → `packages/services` → `packages/db` → `packages/core`  
- يُمنع استيراد `apps/*` من داخل أي حزمة في `packages/*`.
- يُمنع استيراد `packages/db` من داخل `packages/core`.
