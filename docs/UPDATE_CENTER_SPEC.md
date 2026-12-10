# BRAVO ERP 2027 — مواصفة مركز التحديثات المركزي والتغليف متعدد المنصات
## Update Center & Multi-Platform Packaging Guide

---

## 1. مركز التحديثات المركزي (BRAVO Update Center)

### دورة حياة الإصدار
1. **إنشاء الإصدار (Draft):** تحديد رقم الإصدار الدلالي (`SemVer`), القناة (`stable | beta | security_critical`), المنصات المستهدفة (`web, windows, android, ios, ipados`), أنواع التحديث (نظام، تصميم، وظائف، قاعدة بيانات، أمان، محتوى)، وسجل التغييرات بالعربية والإنجليزية.
2. **السلامة والتوقيع:** حساب بصمة `SHA-256` وتوقيع بيان الإصدار رقميًا بـ **Ed25519**.
3. **الاستهداف والنشر التدريجي (Phased Rollout):**
   - استهداف العملاء التجريبيين (`Canary / Beta`) أولًا.
   - رفع نسبة النشر تدريجيًا (`10% → 25% → 50% → 100%`) أو اختيار عملاء محددين.
   - جدولة زمنية، إيقاف فوري (`Pause / Halt`)، أو تراجع آمن (`Rollback`).
4. **قاعدة ترحيل قواعد البيانات الإلزامية:**
   - قبل تنفيذ أي `Database Migration` على قاعدة بيانات أي عميل، يُنفّذ النظام تلقائيًا **نسخة احتياطية مشفّرة `AES-256-GCM`** مع حفظ بصمتها `SHA-256`.
   - تُنفّذ الترحيلات داخل معاملة آمنة مع تسجيل النتيجة في `schema_migrations`.
   - في حال الفشل، يتوقف النشر ويُتاح الاسترجاع الفوري دون فقد أي بيانات.
5. **مسار التحديثات الأمنية الحرجة:**
   - القناة `security_critical` تحظى بأولوية نشر وتُمنح حتى للتراخيص الدائمة لحماية أمان بيانات العملاء.
6. **قنوات التوزيع حسب المنصة:**
   - **Web:** نشر مركزي فوري من الخادم.
   - **Windows EXE:** تحديث موقّع عبر `electron-updater` (SHA-512 blockmap + Ed25519 manifest verify).
   - **Android:** Google Play Console أو APK/AAB موقّع للتوزيع المؤسسي الداخلي.
   - **iPhone & iPad:** Apple App Store أو Apple Business Manager (قنوات Apple الرسمية فقط التزامًا بسياساتها).
7. **أحقية التحديثات:**
   - **الاشتراكات (شهري/سنوي):** تحصل على كافة التحديثات طوال فترة سريان الاشتراك.
   - **التراخيص الدائمة (Lifetime):** تحصل على التحديثات حتى `cloud_updates_until` + التحديثات الأمنية الحرجة، مع إمكانية تجديد باقة التحديثات/الدعم سنويًا دون المساس بحق استخدام الإصدار الدائم.

---

## 2. مصفوفة بناء الحزم الأصلية (Honest Build & Verification Matrix)

> التزامًا بالشفافية والقاعدة #12 (عدم ادعاء تنفيذ ما لم يُنفّذ فعليًا):

| المنصة | المجلد | التقنية | حالة التحقق داخل بيئة Linux Sandbox | بيئة البناء الإنتاجية (`.github/workflows/release.yml`) |
| --- | --- | --- | --- | --- |
| **Web + REST API v1** | `apps/web` | Next.js 15 + Tailwind v4 | ✅ مبني ويعمل فعليًا ومختبر بالكامل | أي خادم Linux / Docker / Node 22 |
| **Windows Setup EXE** | `apps/desktop` | Electron + `electron-builder` (NSIS) | ⚠️ إعدادات المشروع وكود Main/Preload/Updater/SQLite جاهزة ومُتحقق من أنواعها، لكن بناء `.exe` الفعلي وتوقيعه يتطلب Windows runner (أو Wine غير مثبت هنا) | `windows-latest` في GitHub Actions |
| **Android APK/AAB** | `apps/mobile` | Capacitor + Android plugins | ⚠️ مشروع Capacitor وجسر الوظائف الأصلية (كاميرا، باركود، SQLite، شبكة، تخزين آمن) جاهز، لكن بناء `.apk/.aab` يتطلب Android SDK + Gradle | `ubuntu-latest` + Android SDK في GitHub Actions |
| **iPhone & iPad (iOS/iPadOS)** | `apps/mobile` | Capacitor + iOS plugins | ⚠️ الإعدادات و`Info.plist` وجسر المزايا جاهزة، لكن بناء `.ipa` والرفع لـ App Store يتطلب macOS + Xcode + شهادة Apple | `macos-latest` + Xcode في GitHub Actions |
