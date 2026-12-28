# ترتيب الكتالوج بالمخزون (`Stylebox-Catalog-Stock-Sort`)

> الخطة المعتمدة: `STYLEBOX-CATALOG-STOCK-SORT-PLAN.md` (v1.1.0) — قرارات §2 (ق١–ق١٤) نهائية.

**بتعمل إيه:** في صفحات الكاتيجوري على stylebox.online، المنتجات اللي ليها مخزون تظهر الأول والمخلّصة في الآخر — من غير أي تعديل في الثيم ولا إخفاء لأي منتج.
**مين بيستخدمها:** إدارة الكتالوج.
**الإصدار:** Worker `v1.0.0` · الواجهة `v1.1.0` · سنيپت WPCode `1.0.0`   ← مستقلين

## الأجزاء التلاتة

1. `wordpress/ecommoda-catalog-stock-sort.php` — سنيپت WPCode (بدون `<?php`): بيخزّن `_ecommoda_total_stock` ويرتّب `pre_get_posts` + REST تحت `ecommoda/v1/stock-sort/*` بسر `X-EcomModa-Secret`. التركيب: `wordpress/SNIPPET-INSTALL.md`.
2. `index.js` — Worker. يختبر: `node test.mjs` (بينسخ index.js لـ .mjs مؤقت — مفيش package.json عن قصد) و`node check-log-values.mjs`.
3. `index.html` — الواجهة (RTL عربي) على GitHub Pages.

## الروابط

```
الواجهة    : https://ecommoda-dev.github.io/Stylebox-Catalog-Stock-Sort/
الـ Worker : https://stylebox-catalog-stock-sort-worker.ecommoda-dev.workers.dev
اسم الـ Worker في الداشبورد: stylebox-catalog-stock-sort-worker   ← لازم يطابق name في wrangler.toml
```

## الـ Endpoints

| `?action=` | بيعمل إيه |
|---|---|
| `get_overview` · `get_preview` · `get_drift` | قراءة من السنيپت (بدون لوج) |
| `set_category` | تفعيل/قفل كاتيجوري (كتابة + لوج) |
| `set_global` | المفتاح العام — السنيپت بيرفض الفتح (409) لو فيه فروقات/أرقام ناقصة |
| `recalc_batch` | دفعة إعادة حساب؛ الواجهة بتلف بالتتابع، لوج `recalc_all` عند الانتهاء |
| `get_logs` · `get_logs_count` · `get_logs_export` | السجل |
| `check_employee` · `register_pin` · `verify_employee` · `log_logout` · `get_employees` | Universal D1 Auth |
| `diag` · `get_config` (`version`) | فحص ذاتي / نسخة الـ Worker |

## D1

```
tool  : stylebox_catalog_stock_sort
type  : category_toggle · global_toggle · recalc_all · rejected · login · logout
```

(الأنواع في `log-values.json` وبتتطابق مع `LOG_REGISTRY` — `node check-log-values.mjs`.)

## المضبوط فعليًا في الداشبورد

> المطلوب ضبطه — يتأكد من أحمد بعد أول نشر.

```
Bindings : DB → ecommoda-dev-logs
Secrets  : WORKER_SECRET · WP_STOCK_SORT_SECRET   (نفس قيمة EC_STOCK_SORT_SECRET في السنيپت)
Vars     : WP_BASE_URL = https://stylebox.online   ← من [vars] في wrangler.toml
Build watch paths : index.js + wrangler.toml   ← chips منفصلة
```

## CORS

صارمة (Option B): `https://ecommoda-dev.github.io` — الأداة كتابة.

## قواعد الأداة (قاعدة مش حالة)

- **ممنوع تعديل أي ملف ثيم.** لو ظهر إن التعديل لازم → وقف واسأل أحمد.
- المفتاح العام **مقفول افتراضيًا** ومايتفتحش قبل مراحل ١–٤ وموافقة أحمد. أي تغيير على الموقع الحي (تركيب السنيپت، أول تعبئة، فتح المفتاح) = موافقة صريحة في نفس الجلسة.
- مفيش سر/ID/endpoint يتخمّن. ناقص → اسأل.
- الكاتيجوريز المقفولة افتراضيًا: `[32, 22, 30, 71, 54]` (م١).
- استثناء واعي (م٢): `update_post_meta` بدل `save()` في السنيپت — عشان مايشغّلش هوكات تانية.

## فخاخ الأداة دي

- **فخ البصمة:** الترتيب بيتطبّق بس لو `orderby` = بالظبط `['menu_order'=>'ASC','title'=>'ASC','ID'=>'ASC']` (حالة `featured` في ويدجت `Ecommoda_Widget_Product_Archive`). لو الثيم غيّر الويدجت → السنيپت بيسكت ومابيرتّبش. راجع `ecommoda_ss_fingerprint`.
- **فخ كاش الصفحات:** التغيير ممكن يتأخّر لدقايق عند الزوار لو فيه كاش صفحات.
- الترتيب بـ meta_query OR (`EXISTS` / `NOT EXISTS`) — المنتج بلا رقم يفضل ظاهر (آخر الصفحة).
- `DISABLE_WP_CRON` لو مفعّل → الدورة كل ٦ ساعات مش هتشتغل (بيظهر في تاب الصحة).
- 429 بجسم فاضي = سقف الاستضافة → الواجهة بتوقف وتطلب الانتظار ~دقيقتين.

## خط الأساس

> بلا خط أساس — بند السرعة مفتوح بوعي (يتقاس في مرحلة ٣ قبل/بعد التفعيل بموافقة أحمد).

## بصمة المهارات

| المهارة | الإصدار وقت آخر تعديل |
|---|---|
| ecommoda-worker-builder | v4.6.1 |
| ecommoda-html-builder | v10.7.0 |
| ecommoda-constants | v6.4.0 |
| woocommerce-sync-helper | v2.3.0 |
| stylebox-mcp-access | v1.2.0 |
| ecommoda-skill-versioning | v1.1.8 |

آخر مطابقة: 28-12-2026 · `index.html` v1.1.0 (html-builder v10.3.0 → v10.7.0: جدول الكاتيجوريز `EcoTable` client وجدول السجل `EcoTable` server بنفس باراميترات `get_logs*` + فلتر `employees` اللي الـ Worker بيقبله أصلًا · شاشة الدخول على قالب v10.4.0 · `.toast-warning` · Tier M 1200px · بند #20 مالوش مكان — مفيش لينكات شوبيفاي) · محرّك الجدول: EcoTable v1.0.0 — أزرار الصفوف بـ `data-et-act` + `onAction` مش inline handlers · صفر تعديل Worker · `index.js` v1.0.0 بلا تعديل (worker-builder v4.5.0 → v4.6.1 اتراجعت: بنود v4.6.0 — سطور شوبيفاي في `diag` / `OAUTH_MAX_ATTEMPTS` / `queryCost` — مالهاش مكان لأن الأداة مابتكلّمش شوبيفاي، ومفيش endpoint بياخد مصفوفة؛ التشيك v3.2 والحارس والترتيب وحراسة `parseInt` موجودين أصلًا) · 08-12-2026 · `index.js` v1.0.0 · `index.html` v1.0.0 (اتطابقت مع أرقام المهارات الفعلية وقت التنفيذ)
🔴 معلّقة: تسجيل `stylebox_catalog_stock_sort` (tool + types) في `ecommoda-constants` §7.1 — تحديث سكيل لسه ما اتسلّمش.

## مسائل مفتوحة

- القرارات المقترحة م١–م٥ اتنفّذت بالقيم الافتراضية وتتأكد من أحمد (راجع تسليمة الجلسة).
- السنيپت اتفحص `php -l` بس، ماتشغّلش على WordPress حقيقي — التحقق الفعلي في مراحل ١/٢/٥ على الموقع بموافقة أحمد.
