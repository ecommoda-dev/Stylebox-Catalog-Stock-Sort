<div dir="rtl" style="text-align: right;">

# خطة أداة Stylebox-Catalog-Stock-Sort — ترتيب منتجات ستايل بوكس بإجمالي مخزون المقاسات

<div style="display:inline-block;padding:2px 10px;border-radius:12px;background:#eef2ff;border:1px solid #6366f1;font-weight:bold;">v1.1.0</div>

آخر تحديث: 📅 2026-12-08 🕐 15:40

> **v1.1.0 (08-12-2026):** **مفيش أي تعديل في الثيم** — الترتيب بقى من السنيپت لوحده عبر `pre_get_posts` بشروط تعرّف دقيقة (القسم ٧ اتكتب من جديد بعد فحص كل ملفات الثيم الـ 50). اتشال تعديل الثيم والنسخة الاحتياطية وسؤال ريبو الثيم. اتضاف **مفتاح تشغيل عام** مقفول افتراضيًا. اسم الأداة اتحدد: `Stylebox-Catalog-Stock-Sort`.

> **الملف ده موجّه لجلسة Claude Code** هتبني الأداة في ريبو فاضي.
> فيه كل اللي اتقرر مع أحمد، وكل اللي اتفحص على الموقع الحي يوم 08-12-2026، وترتيب التنفيذ.
> **القواعد العامة مش مكتوبة هنا بالتفصيل عن قصد** — مكانها المهارات (القسم ٣).
> الملف ده بيحدد **إيه** اللي هيتبني، والمهارات بتحدد **إزاي**.
> لو حاجة هنا اتعارضت مع مهارة: **وقف واسأل أحمد** — متختارش واحدة لوحدك.

---

## ٠. قبل أول سطر — نقط وقف إلزامية

| # | الشرط | لو مش متحقق |
|---|---|---|
| ١ | الريبو = `ecommoda-dev/Stylebox-Catalog-Stock-Sort` (فاضي — اتعمل من أحمد) | لو مش فاضي أو الاسم مختلف → **وقف واسأل** |
| ٢ | قريت المهارات في القسم ٣ (مش من الذاكرة) | اقراها الأول |
| ٣ | أي ID أو اسم سر أو endpoint مش موجود هنا ولا في `ecommoda-constants` | **وقف واسأل** — ممنوع التخمين |
| ٤ | أي خطوة بتغيّر **الموقع الحي** (تفعيل السنيپت · الملء الأول · فتح المفتاح العام) | محتاجة **موافقة صريحة من أحمد** في نفس الجلسة |
| ٥ | فتح **المفتاح العام** للترتيب (المرحلة ٥) | **ممنوع** قبل ما المراحل ١–٤ تخلص وأحمد يوافق |
| ٦ | **أي تعديل في ملفات الثيم** | **ممنوع نهائيًا** — قرار أحمد. لو وصلت لنقطة شايف فيها إن الثيم لازم يتعدّل → **وقف واسأل** |

---

## ١. الهدف في سطرين

جوه كل **صفحة كاتيجوري** على موقع **ستايل بوكس** (`stylebox.online` — WordPress/WooCommerce **فقط**، مش شوبيفاي)، المنتجات تظهر وقت فتح الصفحة مرتبة **من الأكتر مخزونًا للأقل**، والمخزون = **مجموع مخزون مقاسات المنتج**.
والتحكم (أنهي كاتيجوريز داخلة) والمراقبة بيبقوا من **أداة EcomModa كاملة** (Worker + صفحة HTML).

---

## ٢. القرارات المعتمدة من أحمد (08-12-2026) — متتناقشش تاني

| # | القرار |
|---|---|
| ق١ | الترتيب **بالرقم المخزّن** على كل منتج (مش الحساب اللحظي وقت الزيارة). أحمد رفض الحساب اللحظي لقلق من البطء ولأنه عايز الترتيب يبان في الداشبورد |
| ق٢ | الاتجاه: **الأكبر مخزونًا أولًا** |
| ق٣ | المنتج اللي مجموعه **صفر ينزل آخر** الكاتيجوري — **مايتخفاش** |
| ق٤ | التعادل يتحسم **بالأحدث أولًا** (تاريخ نشر المنتج) |
| ق٥ | **مفيش خيار جديد في قايمة الترتيب**. الترتيب بالمخزون بيتطبّق **بس** على الترتيب الافتراضي («Default sorting») في الكاتيجوريز المفعّلة. باقي خيارات القايمة تفضل زي ما هي وتشتغل عادي. لو العميل اختار «Default sorting» بنفسه بيرجع للترتيب بالمخزون (مقبول) |
| ق٦ | **النطاق: صفحات الكاتيجوري بس** (`product_cat` — شاملة الكاتيجوريز الأب زي Footwear وMEN وBrands وكاتيجوريز البراندات). **مش** الشوب ولا البحث ولا التاجات |
| ق٧ | التحكم في الكاتيجوريز **لكل كاتيجوري لوحدها** من الأداة (تشغيل/إيقاف). الكاتيجوري **الجديدة بتتفعّل تلقائيًا** |
| ق٨ | الأداة = **أداة EcomModa كاملة** (Worker + HTML + ريبو) — مش صفحة إعدادات جوه wp-admin |
| ق٩ | الضمانات المعتمدة: التحديث جوه ووردبريس لحظة تغيّر المخزون · إعادة حساب دورية · زرار فحص فروقات في الأداة · المنتج اللي مالوش رقم يتعامل **صفر** (مايختفيش) |
| ق١٠ | عمود **«Total stock»** قابل للترتيب في قايمة المنتجات في wp-admin، بيتضاف من السنيپت (مش من الثيم). بيظهر للإدارة بس |
| ق١١ | الترتيب **للزائر بس** — شاشة المنتجات في الداشبورد وترتيبها اليدوي (Products → Sorting) **ما بتتأثرش** |
| ق١٢ | مفيش أي بيانات بتتمسح. التعطيل = رجوع فوري للترتيب اليدوي |
| ق١٣ | **صفر تعديل في الثيم** (08-12-2026). الترتيب بيتعمل من السنيپت لوحده عبر `pre_get_posts` (القسم ٧) |
| ق١٤ | اسم الأداة: **`Stylebox-Catalog-Stock-Sort`** — الريبو اتعمل فاضي |

### قرارات اتاخدت في التخطيط ومحتاجة تأكيد أحمد (مش وقف — نفّذها وذكّره بيها في التسليم)

| # | القرار المقترح | السبب |
|---|---|---|
| م١ | الكاتيجوريز **المقفولة من البداية**: `new-arrivals` (32) · `best-sellers` (22) · `home-page` (30) · `limited-quantity` (71) · `promo-code-collection` (54). الباقي مفعّل | ترتيبها بالمخزون بيبوّظ معناها. أحمد يقدر يغيّرها من الأداة |
| م٢ | كتابة الرقم المخزّن بـ `update_post_meta()` **مش** `$product->save()` | الـ `save()` على المنتج الأب بيطلّع مزامنة **Meta for WooCommerce** (بلجن شغّال على الموقع) وهوكات `woocommerce_update_product` (يعني تكرار لا نهائي مع هوكاتنا) وبيغيّر `date_modified` — مع **كل** تغيير مخزون. ده حقل مشتق خاص بينا على منتج (مش أوردر)، فقاعدة HPOS في `stylebox-mcp-access` Step 6 مش بتنطبق عليه. **استثناء واعي ولازم يتوثّق في `CLAUDE.md`** |
| م٣ | إعادة الحساب الدورية **كل ٦ ساعات** | أحمد قال «كل كام ساعة» من غير رقم |
| م٤ | تحديث الرقم بيتأجّل لآخر الطلب (`shutdown`) مع إزالة التكرار | دفعة مزامنة فيها ٢٠ مقاس من نفس المنتج = حساب واحد بدل ٢٠ |
| م٥ | **مفتاح تشغيل عام** (`enabled`) مقفول افتراضيًا، والسيرفر بيرفض فتحه لو فيه أرقام ناقصة أو فروقات | من غير تعديل الثيم، تفعيل السنيپت كان هيغيّر ترتيب الزوار **فورًا** قبل الملء الأول. المفتاح بيرجّع الترتيب الآمن: تركيب ← ملء ← تحقق ← فتح |

---

## ٣. المهارات اللي لازم تتقري قبل الكود

| المهارة | ليه هنا |
|---|---|
| `ecommoda-constants` | الـ D1 ID · Account ID · قاعدة اسم الريبو↔الـ Worker (§5.1) · فهرس `tool` (§7.1) · `extra.result` المقفولة (§12) · دوال توقيت القاهرة (§13) · قواعد الأسرار (§6) |
| `ecommoda-worker-builder` | كل الـ Worker: القواعد الثمانية · Auth · CORS · `diag`/`get_config` · `log-values.json` + الحارس (Step 7 و7-ج) · `MAX_BATCH` · بصمة المهارات |
| `ecommoda-html-builder` | كل الواجهة: App Shell · الدخول · تاب السجل · About · الخروج التلقائي ٦٠ د · حارس نسخة الـ Worker · Step 3C · تأكيد قبل الفعل · Step 9 + `css-check.js` |
| `ecommoda-tool-migration-playbook` | §9 أداة جديدة · §5 Pages وCORS · §13-ب watch paths · §11 قائمة التحقق · §0-ب صيغة التسليم |
| `stylebox-mcp-access` | **المالك الوحيد لقواعد كتابة PHP على الموقع** (Step 6): مكان السنيپت · شكل `register_rest_route` تحت `ecommoda/v1` · `X-EcomModa-Secret` · فخ `<?php` |
| `woocommerce-sync-helper` | Step 3.5 (سقف 429) و3.6 (تصنيف ردود ووردبريس + `wpBatchPost` بالمهلة) — إلزامي لأي نداء من الـ Worker للموقع |
| `ecommoda-skill-versioning` | Step 4: شكل جدول البصمة في `CLAUDE.md` وسطري الكود |

إصدارات المهارات وقت كتابة الخطة (للمقارنة بس — البصمة تتكتب بالإصدار **وقت التنفيذ**):
`worker-builder v4.5.0` · `html-builder v10.3.0` · `constants v6.4.0` · `stylebox-mcp-access v1.2.0` · `woocommerce-sync-helper v2.3.0` · `skill-versioning v1.1.8`.

---

## ٤. حقائق متأكدة على الموقع الحي (08-12-2026) — متعيدش اكتشافها

### ٤.١ البيئة

| البند | القيمة |
|---|---|
| WooCommerce | 11.3.1 |
| الثيم | `Ecommoda Child` (`ecommoda-child`) — ابن `hello-elementor` |
| البلجنز الشغّالة | CheckoutWC · Ecommoda Core · Elementor 4.4.1 · Elementor Pro 4.2.3 · Jetpack 16.4 · MCP Adapter 0.7.2 · **Meta for WooCommerce 3.7.8** · PixelYourSite · WooCommerce · WPCode Lite 2.4.0 |
| بلجن كاش صفحات | **مفيش** |
| رد صفحة الكاتيجوري للزائر | `cache-control: no-store, no-cache, must-revalidate` · `server: LiteSpeed` · مفيش هيدر `x-litespeed-cache` (يعني مفيش كاش صفحات على السيرفر حاليًا) |
| `woocommerce_manage_stock` | مفعّل |
| `woocommerce_hide_out_of_stock_items` | **مقفول** (المنتجات اللي خلصت بتظهر — متوافق مع ق٣) |
| المنتجات | 271 إجمالي · 181 منشور · 90 درافت |
| الكاتيجوريز | 31 (`product_cat`) |
| `wpcom_site` للكونيكتور | `"255617701"` (مش الدومين — فيه موقع قديم `/oldsite` بنفس الدومين) |

### ٤.٢ شكل المخزون

- المنتجات **variable**، والمخزون على **المقاسات بس**. الأب `stock_quantity = null`.
  مثال: منتج 14645 مقاساته (0 + 1 + 0 + 1 + 0) = **2**.
- عشان كده أي ترتيب جاهز بـ `_stock` على الأب **مابيشتغلش** (الأب فاضي).
- خاصية المقاس اسمها `shoe-size`.

### ٤.٣ كل مسارات كتابة المخزون الموجودة بتستخدم WC CRUD

| المسار | السنيپت / المصدر | الكتابة |
|---|---|---|
| مزامنة المخزون من شوبيفاي (مقاس واحد) | `EcomModa – Variation Stock Sync API` (WPCode 22056) — `POST ecommoda/v1/variation-stock/{id}` | `set_stock_quantity()` + `save()` |
| نفس المزامنة (دفعة) | نفس السنيپت — `POST ecommoda/v1/variation-stocks` | `set_stock_quantity()` + `save()` ثم `WC_Product_Variable::sync()` + `wc_delete_product_transients()` |
| حالة المنتج (draft/publish) | نفس السنيپت — `POST ecommoda/v1/product-status` | `set_status()` + `save()` |
| ربط/إنشاء منتج | `Ecommoda Stylebox Link Product API` (WPCode 23575) — `ecommoda/v1/link-product/{id}` | `set_stock_quantity()` + `save()` |
| قدرات MCP | `EcomModa – MCP Abilities` (WPCode 23577) — `variation-update-stock` · `variation-create` · `variation-remove` | CRUD (حسب `stylebox-mcp-access`) |
| أوردرات ووكومرس | WooCommerce نفسه | تخفيض/زيادة المخزون الأساسي |
| تعديل يدوي | wp-admin | CRUD |

**النتيجة:** مفيش مسار معروف بيكتب `_stock` بـ SQL مباشر، فالهوكات القياسية بتاعة WooCommerce هي الطريق الصح لالتقاط التغيير (القسم ٦.٣).
⚠️ أسماء الهوكات في ٦.٣ **من المعرفة العامة بـ WooCommerce** — **اتأكد منها في سورس WooCommerce 11.3.1** قبل الاعتماد عليها (القسم ١٠ بند ٢).

### ٤.٤ صفحة الكاتيجوري — الودجت المسؤول (الأهم في الملف)

- الرابط الفعلي: `https://stylebox.online/collections/<parent>/<slug>/` (مثال: `/collections/footwear/walking-shoes/` · `/collections/brands/ecco/`). **مش** `/product-category/...` (بيرجّع 404).
- الشبكة **مش** شبكة WooCommerce العادية ولا Loop Grid بتاع Elementor. هي ودجت Elementor مخصص من الثيم الابن:
  - الملف: `wp-content/themes/ecommoda-child/inc/elementor/widgets/class-ecommoda-product-archive-widget.php` (777 سطر)
  - الكلاس: `Ecommoda_Widget_Product_Archive` · `data-widget_type="ecommoda_product_archive.default"`
  - `PER_PAGE = 12` · `AJAX_ACTION = 'ecommoda_product_archive'`
- **الودجت فيه صفر `apply_filters` / `do_action`** — `woocommerce_get_catalog_ordering_args` **مش هيأثر**. لكن الودجت بيبني استعلامه بـ `new WP_Query(...)`، وووردبريس بيشغّل `pre_get_posts` على **كل** `WP_Query` (مش الاستعلام الرئيسي بس) — وده الطريق المعتمد (القسم ٧). **مفيش تعديل في الودجت.**
- قايمة الترتيب بتاعته (`sort_options()` سطر ~200) — المفتاح في الرابط `ec_sort`:

| المفتاح | النص |
|---|---|
| `featured` | Default sorting ← **الافتراضي** |
| `relevance` | Most relevant |
| `best_selling` | Best selling |
| `title_asc` · `title_desc` | Alphabetically |
| `price_asc` · `price_desc` | Price |
| `date_asc` · `date_desc` | Date |

- دالة الاستعلام الوحيدة: `private static function query_args( $context, $state, $page = 1, $per_page = self::PER_PAGE, $ids_only = false )` (سطر ~390). بتستخدمها:
  - `run_query()` (العرض الأول + الصفحات + الفلاتر)
  - `ajax_products()` (طلبات AJAX للفلتر/الصفحة التالية)
  - العدّ (`count_args`)
  - **يعني أي تعديل في `query_args()` بيغطّي العرض والـ AJAX والعدّ مرة واحدة.**
- جوه `query_args()`:
  - كاتيجوري: `if ( 'category' === $context['type'] && $context['term_id'] )` ← `tax_query` على `product_cat` بالـ `term_id` (افتراضي `include_children` = true، فالأب بيعرض منتجات الأبناء).
  - `$meta_query = array( 'relation' => 'AND' )` وبيتحط في `$args` **بس** لو `count($meta_query) > 1` (فلاتر المخزون/السعر).
  - `if ( $ids_only )` بيرجع بدري **قبل** الـ `switch` (`orderby = array( 'ID' => 'ASC' )` + `fields = ids`).
  - الـ `switch ( $state['sort'] )`: حالة `featured` (سطر 452) بالحرف:
    `$args['orderby'] = array( 'menu_order' => 'ASC', 'title' => 'ASC', 'ID' => 'ASC' );`
    ← دي **البصمة** اللي السنيپت بيتعرّف بيها على الاستعلام (القسم ٧).
  - باقي الحالات: `relevance` (للبحث) · `best_selling` (`meta_key total_sales`) · `title_*` · `price_*` (`meta_key _price`) · `date_*` — كلها `orderby` مختلف، فمش هتتطابق مع البصمة.
- مصدر السياق (`context`):
  - العرض الأول: `current_context()` ← `is_product_category()` + `get_queried_object()` → `{ type: 'category', term_id }`.
  - AJAX: `ajax_products()` (action `ecommoda_product_archive` + `check_ajax_referer`) بياخد `$_POST['context']` JSON ويعدّيه على `sanitize_context()` (بيتأكد إن الـ term موجود في `product_cat`).
- في `query_args()` فيه **بندين** ممكن يضيفوا `product_cat` للـ `tax_query`: سياق الكاتيجوري (سطر 397: `'terms' => array( $context['term_id'] )`) **وفلتر الكاتيجوريز** اللي العميل بيختاره (سطر 403: `'terms' => $state['categories']`). عشان كده السنيپت بياخد رقم الكاتيجوري من **سياق الصفحة** مش من الـ `tax_query` (القسم ٧).
- استعلام العدّ (سطر 501–504) بيتبني من نفس `query_args()` بنفس الـ `orderby` — فهيتطابق مع البصمة برضه. ده مقبول (الترتيب مالوش أثر على العدد) بشرط إن الـ `meta_query` اللي بنضيفه **مايغيّرش عدد الصفوف** (القسم ٧ قاعدة ٦).
- `visibility_tax_query()` بيستبعد `exclude-from-catalog` (والـ `outofstock` بس لو إخفاء المنتهي مفعّل — وهو مقفول).
- `run_query()` بيفلتر بعد الاستعلام بـ `$product->is_visible()`.

### ٤.٤-ب فحص كل استعلامات المنتجات في الثيم (08-12-2026 — 50 ملف PHP)

اتقرا كل ملف PHP في `ecommoda-child` (عرض فقط) بحثًا عن `new WP_Query` · `wc_get_products` · `WC_Product_Query` · `get_posts(` · `menu_order` · `pre_get_posts`. النتيجة:

| الملف | الاستعلام | يتطابق مع البصمة؟ |
|---|---|---|
| `class-ecommoda-product-archive-widget.php` | `WP_Query` بـ `query_args()` (العرض · AJAX · العدّ · `ids_only`) | ✅ **ده الهدف** (حالة `featured` بس) |
| `class-ecommoda-single-product-widgets.php` (سطر 333) | `WP_Query` للمنتجات المرتبطة — `orderby = array( 'menu_order' => 'ASC', 'date' => 'DESC', 'ID' => 'DESC' )` | ❌ (`date` مش `title`) |
| `class-ecommoda-product-tabs-widget.php` (سطر 102 · 692) | `wc_get_products` / `WC_Product_Query` — تابات الصفحة الرئيسية، `orderby` نص واحد من قايمة (`date` · `title` · `price` · `popularity` · `rating` · `menu_order` …) | ❌ (مش المصفوفة الثلاثية) |
| `inc/woocommerce.php` (سطر 222) | بحث الهيدر — `WP_Query` بـ `s` و`fields => ids` | ❌ (مفيش `orderby` المصفوفة ولا كاتيجوري) |
| `class-ecommoda-collection-carousel-widget.php` | كاروسيل **كاتيجوريز** (مش منتجات) | ❌ |
| footer · instagram · videos · shipping-benefits | `get_posts` على المرفقات (صور) | ❌ |
| WooCommerce نفسه — الاستعلام **الرئيسي** لصفحة الكاتيجوري | `is_main_query()` = true · `orderby` نص `menu_order title` | ❌ ومستبعَد صراحةً (القسم ٧ شرط ٢) |

**النتيجة:** الاستعلام الوحيد في الثيم اللي بيستخدم المصفوفة `menu_order/title/ID` هو استعلام الودجت في حالة `featured`. مع شرط سياق الكاتيجوري (القسم ٧) احتمال التطابق الغلط عملي = صفر.
⚠️ اللي **ماتفحصش**: استعلامات البلجنز (Elementor Pro · CheckoutWC · Meta for WooCommerce · PixelYourSite). مستبعدة بشروط القسم ٧، وبتتأكد بالاختبار في المرحلة ٥.

### ٤.٥ الترتيب اليدوي الحالي

- الـ Default الحالي = `menu_order` = ترتيب أحمد اليدوي من **Products → Sorting**.
- اتأكد بالمقارنة: صفحة `collections/brands/ecco/` بتعرض الـ 12 منتج **بنفس ترتيب** شاشة Sorting في الداشبورد بالظبط.
- `menu_order` **رقم واحد لكل منتج** (مش لكل كاتيجوري). التعديل مش هيلمسه — الكاتيجوري المقفولة تفضل عليه.

### ٤.٦ الكاتيجوريز الـ 31 (id · slug · عدد المنتجات وقت الفحص)

`81 alexander-mcqueen 3` · `21 all-products 181` · `22 best-sellers 3` · `33 columbia 2` · `27 columbia-the-north-face 31` · `38 ecco 12` · `88 flat-shoes 9` · `89 half-boots 19` · `29 hiking-shoes 59` · `30 home-page 113` · `71 limited-quantity 1` · `23 men 169` · `32 new-arrivals 54` · `54 promo-code-collection 0` · `19 skechers 104` · `60 skechers-collection 81` · `68 sneakers 0` · `64 super-sale 0` · `35 the-north-face 34` · `67 timberland 25` · `15 uncategorized 0` · `20 walking-shoes 98` · `55 woman 10` · `90 big-size 6` · `200 brands 180` · `195 casual-shoes 28` · `91 cat 0` · `194 footwear 181` · `196 lifestyle-shoes 3` · `144 new-collection 0` · `197 running-shoes 0`

> القايمة دي للمرجع. الأداة **بتقراها حيّة** من الموقع كل مرة — متكتبهاش ثابتة في الكود.

---

## ٥. المعمارية

```
┌──────────────── stylebox.online (WordPress) ────────────────┐
│  سنيپت WPCode جديد ومنفصل: "EcomModa – Catalog Stock Sort" │
│   • يحسب ويخزّن _ecommoda_total_stock على كل منتج            │
│   • هوكات تحديث لحظي + Cron كل ٦ ساعات                       │
│   • عمود Total stock في wp-admin                             │
│   • pre_get_posts: يعدّل ترتيب استعلام الودجت (featured بس)  │
│   • إعدادات: مفتاح عام + الكاتيجوريز المقفولة (option)        │
│   • REST تحت ecommoda/v1/stock-sort/* (X-EcomModa-Secret)    │
│                                                              │
│  الثيم: صفر تعديل                                            │
└──────────────────────────────────────────────────────────────┘
              ▲  HTTPS (بيعدّي على سقف 429 — قليل جدًا)
┌─────────────┴──── Cloudflare Worker (الأداة) ───────────────┐
│ Auth D1 · CORS صارم · diag/get_config · logs في D1            │
└──────────────────────────────────────────────────────────────┘
              ▲
      صفحة HTML على GitHub Pages (عربي RTL)
```

- **مصدر الحقيقة للإعدادات** = option على ووردبريس (لأن الصفحة بتقراه مع كل زيارة ومينفعش تسأل حاجة برّه الموقع). D1 = **سجل مين غيّر إيه ومتى** بس.
- **مفيش جدول D1 جديد** في المرحلة دي — `logs` المشترك كفاية.
- **مصدر كود PHP = الريبو.** نسخة السنيپت الرسمية تتحفظ في الريبو (`wordpress/`)، وأحمد بيلزقها في WPCode. أي تعديل يبدأ في الريبو.

---

## ٦. السنيپت على ووردبريس — المواصفات

> القواعد العامة لكتابته: `stylebox-mcp-access` Step 6. اللي تحت خاص بالأداة دي.

### ٦.١ مكان وتسمية

- سنيپت WPCode **جديد ومنفصل** (نوع PHP · Run Everywhere): `EcomModa – Catalog Stock Sort`.
- **مش** جوه `EcomModa – MCP Abilities` ولا سنيپتات المزامنة — عشان أي خطأ فيه ما يوقعش حاجة تانية، وتعطيله لوحده = إيقاف الميزة.
- ⚠️ WPCode بيضيف `<?php` لوحده — النسخة في الريبو تبدأ من غير `<?php` (أو بتعليق يوضح ده).
- البادئة لكل الدوال والثوابت: `ecommoda_ss_` / `ECOMMODA_SS_` (عشان مفيش تصادم مع السنيپتات التانية).
- ثابت إصدار: `ECOMMODA_SS_VERSION` + سطر بصمة المهارات في رأس السنيپت (السنيپت مالوش `CLAUDE.md` خاص بيه، فبصمته في رأسه **و** في `CLAUDE.md` الريبو).

### ٦.٢ الرقم المخزّن

| البند | القيمة |
|---|---|
| مفتاح الميتا | `_ecommoda_total_stock` (بشرطة سفلية = مخفي من Custom Fields) |
| بيتكتب على | المنتج **الأب** (وعلى المنتج البسيط لو موجود) |
| الحساب — variable | مجموع `max(0, stock_quantity)` لكل مقاس **حالته `publish`** و**بيدير مخزونه على مستوى المقاس** |
| مقاس `private` (اتخفى بـ `variation-remove mode:hide`) | **مايتحسبش** |
| مقاس مخزونه سالب | يتحسب **صفر** |
| مقاس `manage_stock = 'parent'` | ميتجمعش — يتاخد مخزون الأب **مرة واحدة** لو الأب بيدير مخزونه (حالة نادرة، اتعامل معاها صح ومتفترضش إنها مش موجودة) |
| الحساب — simple | `max(0, stock_quantity)` لو بيدير مخزونه، غير كده `0` |
| طريقة الكتابة | `update_post_meta()` — **م٢**. اكتب بس لو القيمة اتغيّرت |
| خيار إضافي | `ecommoda_ss_last_full_recalc` = وقت آخر إعادة حساب كاملة + عدد المنتجات + عدد اللي اتغيّر |

### ٦.٣ التحديث اللحظي (هوكات)

الهدف: أي تغيير في مخزون مقاس أو حالته أو وجوده **يعيد حساب أبوه**.

| الحدث | الهوك المقترح (⚠️ اتأكد منه في سورس WC 11.3.1) |
|---|---|
| تغيّر مخزون مقاس (CRUD أو أوردر) | `woocommerce_variation_set_stock` |
| تغيّر مخزون منتج بسيط/أب | `woocommerce_product_set_stock` |
| حفظ/إنشاء مقاس (حالة · إدارة مخزون) | `woocommerce_update_product_variation` · `woocommerce_new_product_variation` |
| حفظ/إنشاء منتج | `woocommerce_update_product` · `woocommerce_new_product` |
| حذف/سلة/استرجاع مقاس | احفظ `post_parent` **قبل** الحذف، وأعد الحساب بعده |

قواعد إلزامية:
1. **الكود ده عمره ما يوقف حفظ المخزون.** كل handler في `try { … } catch ( \Throwable $e ) { error_log(…) }` — فشل حسابنا ≠ فشل المزامنة.
2. **تجميع لآخر الطلب (م٤):** الهوكات بتضيف `parent_id` لمجموعة ثابتة (static set)، والحساب الفعلي مرة واحدة لكل أب على `shutdown`.
3. **مفيش `save()` على الأب** (م٢) — فمفيش تكرار لا نهائي ومفيش مزامنة Meta زيادة.
4. الحساب بيقرا المقاسات بـ WC CRUD (`wc_get_products` / `wc_get_product`) — **ممنوع SQL مباشر**.

### ٦.٤ إعادة الحساب الدورية

- حدث WP-Cron باسم `ecommoda_ss_recalc_all` كل **٦ ساعات** (interval مخصّص عبر `cron_schedules`)، بيتسجّل على `init` لو مش متسجّل (`wp_next_scheduled`). السنيپت مالوش activation hook.
- بيمشي على **كل** المنتجات (منشور + درافت) على دفعات، وبيصلّح أي رقم غلط أو ناقص، وبيكتب نتيجته في `ecommoda_ss_last_full_recalc`.
- ⚠️ WP-Cron بيشتغل مع الزيارات. لو الموقع هادي وقت طويل ممكن يتأخر — ده مقبول، والأداة بتعرض «آخر إعادة حساب» عشان التأخير يبان. (لو `DISABLE_WP_CRON` مفعّل على الاستضافة — اتأكد في المرحلة ١ — الأداة لازم تقول كده.)

### ٦.٥ دالة بناء الترتيب (مصدر واحد)

```php
/**
 * بتعدّل args استعلام (مصفوفة أو WP_Query) للترتيب بالمخزون.
 * بيستخدمها هوك pre_get_posts (القسم ٧) **و** endpoint المعاينة — نفس المنطق بالحرف.
 */
function ecommoda_ss_build_order( array $existing_meta_query ): array  // يرجّع [ 'meta_query' => …, 'orderby' => … ]
```

- **المنتج اللي مالوش الميتا لازم يفضل ظاهر** (ق٩): `meta_query` فيها مجموعة `OR` بعبارتين مسمّاتين — `ecommoda_ss_has` (المفتاح، `type => NUMERIC`) و`ecommoda_ss_missing` (`compare => NOT EXISTS`) — والترتيب بالعبارة المسمّاة.
- ⚠️ الـ `meta_query` الموجود ممكن يكون **فيه فلاتر العميل** (مخزون `_stock_status` · سعر `_price` بعلاقة `AND`) أو **مش موجود خالص** (الثيم مابيحطّوش غير لو فيه فلتر). ادمج مجموعتك **كعنصر جوه** الموجود بعلاقة `AND` — **متستبدلهوش**، وإلا فلاتر العميل تتلغي بصمت.
- الترتيب: `array( 'ecommoda_ss_has' => 'DESC', 'date' => 'DESC', 'ID' => 'DESC' )`.
- في MySQL الـ `NULL` بيجي **آخر** في `DESC`، فالمنتج اللي مالوش رقم بيتعامل كأقل من أي رقم. **اتأكد بالتجربة** (المرحلة ٥).
- **متلمسش** غير `orderby` / `meta_query`. `paged` · `posts_per_page` · `tax_query` · `post__in` · `ignore_sticky_posts` · `no_found_rows` تفضل زي ما الودجت حطها.

### ٦.٦ الإعدادات

- option واحد: `ecommoda_ss_settings` =
  `{ "version": 1, "enabled": false, "disabled_term_ids": [ ... ], "updated_at": "…", "updated_by": "…" }`
- **`enabled` = المفتاح العام.** القيمة الأولية **`false`** — يعني تركيب السنيپت **مابيغيّرش أي حاجة للزوار** (الهوك بيخرج فورًا). بيتفتح من الأداة في المرحلة ٥ بعد الملء الأول والتحقق، **بموافقة أحمد**. ده بديل «تعديل الثيم كآخر خطوة» في v1.0.0.
- **قايمة المقفول مش قايمة المفعّل** — عشان الكاتيجوري الجديدة تبقى مفعّلة تلقائيًا (ق٧).
- القيمة الأولية للمقفول (م١): `[32, 22, 30, 71, 54]`.
- ID مش موجود في `product_cat` يترفض (`400`) — مش يتخزّن.
- قراءة الإعداد في الهوك بـ `get_option` (autoload) — مرة واحدة لكل طلب (static cache)، لأن الهوك بيتنادى على **كل** `WP_Query` في الصفحة.

### ٦.٧ عمود wp-admin (ق١٠)

- عمود «Total stock» في قايمة المنتجات (`manage_edit-product_columns` / `manage_product_posts_custom_column`) + قابل للترتيب (`manage_edit-product_sortable_columns` + `pre_get_posts` في الأدمن بس لما `orderby` = مفتاحنا، **وبنفس حماية الـ NOT EXISTS** عشان مفيش منتج يختفي من القايمة).
- المنتج اللي مالوش رقم يتعرض `—` مش `0`.
- ⚠️ الأسماء دي هوكات WordPress القياسية للأعمدة. WooCommerce بيرسم قايمة المنتجات بكلاس خاص — **اتأكد إن العمود ظهر وإن الترتيب شغال على الشاشة نفسها**.

### ٦.٨ REST endpoints (للـ Worker بس)

القواعد: `stylebox-mcp-access` Step 6 «الشكل التاني». تحت `ecommoda/v1/stock-sort/…`، والحماية بهيدر `X-EcomModa-Secret` بـ `hash_equals`.

**السر:** بنفس النمط الموجود في سنيپت المخزون (`if ( ! defined( 'X' ) ) define( 'X', '…' );`) باسم ثابت جديد `EC_STOCK_SORT_SECRET`.
- النسخة في الريبو فيها placeholder **مش** السر.
- لو القيمة لسه placeholder أو فاضية → كل الـ endpoints ترجع `503` برسالة واضحة (**fail closed**).
- السر **فريد للأداة** — **مش** نفس سر سنيپت المخزون.

| الـ endpoint | الطريقة | بيعمل إيه |
|---|---|---|
| `/stock-sort/overview` | GET | كل الكاتيجوريز: `id` · `name` · `slug` · `parent` · `count` · `enabled` · عدد المنتجات المنشورة اللي مجموعها صفر · عدد اللي مالوش رقم · **أعلى 5** (اسم + رقم). ومعاهم: **`global_enabled`** · `snippet_version` · `last_full_recalc` · `next_cron` · `cron_disabled` · `last_hook_hit` (آخر مرة الهوك طبّق الترتيب فعلًا — القسم ٧ قاعدة ٨) |
| `/stock-sort/global` | POST | body: `{ enabled, employee }` — المفتاح العام. يرجّع `before` / `after`. **يرفض الفتح** (`409`) لو `drift_count > 0` أو فيه منتجات منشورة بلا رقم — مايتفتحش على أرقام ناقصة |
| `/stock-sort/preview?term_id=` | GET | منتجات الكاتيجوري **بنفس ترتيب الزائر** (منشور · مرئي في الكتالوج · الكاتيجوري وأبناؤها). لكل منتج: `id` · الاسم · الرابط · الرقم المخزّن · **الرقم المحسوب دلوقتي** · تفصيل المقاسات (اسم المقاس + المخزون) · التاريخ. ومعاهم: `is_monotonic` (الترتيب متناقص فعلًا؟) و`drift_count`. **الرد بيتقص** عند حد معقول (مثلًا 200) مع `truncated: true` — `all-products` فيها 181 |
| `/stock-sort/drift` | GET | يقارن المخزّن بالمحسوب لكل المنتجات، **من غير كتابة**. يرجّع الإجماليات + قايمة المختلفين (id · مخزّن · محسوب) + عدد اللي مالوش رقم |
| `/stock-sort/settings` | POST | body: `{ term_id, enabled, employee }` — يغيّر كاتيجوري واحدة. يرجّع `before` / `after`. idempotent: لو الحالة هي هي → `already` |
| `/stock-sort/recalc` | POST | body: `{ offset, limit }` (limit ≤ 100). يعيد الحساب لدفعة ويرجّع `processed` · `changed` · `next_offset` · `done`. ده اللي بيعمل الملء الأول |

- كل الردود فيها `ok` صريحة وأرقام نصها `en-US`.
- **الـ preview لازم يستخدم نفس منطق الترتيب بالظبط** (نادي `ecommoda_ss_build_order()` نفسها، ونفس شروط الظهور: منشور · مش مستبعد من الكتالوج · الكاتيجوري وأبناؤها) — مش نسخة تانية من المنطق، وإلا المعاينة تكذب.

---

## ٧. الترتيب للزوار — هوك `pre_get_posts` (من غير أي تعديل في الثيم)

### ٧.١ الفكرة

السنيپت بيسجّل `add_action( 'pre_get_posts', 'ecommoda_ss_pre_get_posts', 20 )`. الهوك ده بيتنادى على **كل** `WP_Query` قبل تنفيذه، فبيلحق الاستعلام اللي الودجت بيبنيه بـ `new WP_Query( self::query_args(...) )` — في العرض الأول وفي AJAX وفي العدّ — ويغيّر ترتيبه **بس** لو كل الشروط تحت اتحققت. أي شرط ناقص = `return` فورًا من غير أي تغيير.

### ٧.٢ شروط التعرّف — كلها لازم تتحقق (بالترتيب، الأرخص الأول)

| # | الشرط | ليه |
|---|---|---|
| ١ | `ecommoda_ss_settings.enabled === true` | المفتاح العام |
| ٢ | `! $q->is_main_query()` | الاستعلام الرئيسي لصفحة الكاتيجوري (بتاع WooCommerce) مش هو اللي بيرسم الشبكة |
| ٣ | مش أدمن: `! is_admin()` — **إلا** لو `wp_doing_ajax()` والـ `action` = `ecommoda_product_archive` | الـ AJAX بيعدّي على `admin-ajax.php` فـ `is_admin()` بيرجّع true فيه |
| ٤ | `$q->get( 'post_type' ) === 'product'` | |
| ٥ | `$q->get( 'orderby' ) === array( 'menu_order' => 'ASC', 'title' => 'ASC', 'ID' => 'ASC' )` — **مقارنة تامة** (نفس المفاتيح ونفس الترتيب ونفس القيم) | **البصمة**: حالة `featured` في الودجت (٤.٤). مفيش استعلام تاني في الثيم بيستخدمها (٤.٤-ب) |
| ٦ | `$q->get( 'fields' ) !== 'ids'` | استبعاد استعلام `ids_only` (ترتيبه `ID ASC` أصلًا، فمش هيتطابق — بس الشرط حارس إضافي) |
| ٧ | **رقم الكاتيجوري من سياق الصفحة**: في العرض العادي `is_product_category()` ← `get_queried_object_id()`. في AJAX: `json_decode( wp_unslash( $_POST['context'] ) )` ← `type === 'category'` و`term_id` رقم موجود في `product_cat` | **مش** من الـ `tax_query` — لأن فلتر الكاتيجوريز في الشوب بيضيف `product_cat` كمان (سطر 403) |
| ٨ | الـ `tax_query` بتاع الاستعلام فيه بند `taxonomy = product_cat` · `field = term_id` · `terms = array( <رقم الكاتيجوري من شرط ٧> )` | تأكيد إن ده استعلام الودجت **لنفس الكاتيجوري** مش استعلام تاني في نفس الصفحة |
| ٩ | الكاتيجوري **مش** في `disabled_term_ids` | التحكم لكل كاتيجوري |

لو كله اتحقق: `ecommoda_ss_build_order( $q->get( 'meta_query' ) ?: array() )` ← `$q->set( 'meta_query', … )` و`$q->set( 'orderby', … )`.

### ٧.٣ قواعد إلزامية

1. **مقارنة البصمة تامة** (`===` على المصفوفة). لو الثيم اتغيّر يومًا والبصمة اختلفت، الهوك **مايلحقش** وكل الكاتيجوريز ترجع للترتيب اليدوي — **فشل آمن**، والأداة بتكشفه (قاعدة ٨).
2. **الهوك عمره ما يرمي.** كله جوه `try { … } catch ( \Throwable $e ) { error_log( … ); }` — أي خطأ = الاستعلام يكمّل بترتيبه الأصلي.
3. **رخيص:** بيتنادى على كل `WP_Query` في كل صفحة. الشروط الرخيصة الأول (١–٦)، و`get_term` / `json_decode` بعدها بس. الإعداد في static cache.
4. **مفيش تأثير على الشوب ولا البحث ولا التاجات** (سياقهم مش `category` — شرط ٧).
5. **مفيش تأثير على باقي خيارات الترتيب** — `orderby` بتاعهم مختلف (شرط ٥). لو العميل اختار «Default sorting» بنفسه بيرجع `featured` = ترتيب المخزون (ق٥).
6. **عدد النتايج مايتغيّرش:** استعلام العدّ بيتطابق برضه، والـ `meta_query` (`OR` مع `NOT EXISTS`) بيعمل `LEFT JOIN` — لازم كل منتج يبقى عليه **صف ميتا واحد بس** للمفتاح (`update_post_meta` بيضمن ده؛ متستخدمش `add_post_meta`) عشان مفيش صفوف تتكرر. اتأكد في المرحلة ٥ إن «عدد المنتجات» في الصفحة هو هو قبل وبعد.
7. **فلتر «على الخصم» (`on_sale`)** بيضيف `post__in` للاستعلام. الترتيب بالمخزون بيتطبّق عادي جوه نتيجة الفلتر، و`post__in` نفسه **مايتلمسش**.
8. **علامة حياة:** أول مرة في كل ساعة الهوك يطبّق الترتيب فعلًا، يكتب `ecommoda_ss_last_hook_hit` (option بـ `autoload = no`، والكتابة مرة في الساعة بحد أقصى — مش مع كل زيارة). الأداة بتعرضه: لو المفتاح العام مفتوح وفيه زيارات والعلامة قديمة → البصمة غالبًا اتغيّرت. والمعاينة بتقارن كمان (المرحلة ٥).

### ٧.٤ ليه مش تعديل الثيم (للتوثيق في `CLAUDE.md`)

v1.0.0 من الخطة كانت بتعدّل `case 'featured'` في ملف الودجت. اتلغى بقرار أحمد (ق١٣) بعد ما اتأكد إن `pre_get_posts` بيوصل لاستعلام الودجت. المكسب: صفر لمس للثيم، ومفيش خطر إن نشر جديد للثيم يمسح التعديل، والإيقاف = قفل السنيپت أو المفتاح العام. التكلفة: الاعتماد على البصمة (قاعدة ١ — فشل آمن).

---

## ٨. الأداة (Worker + HTML)

### ٨.١ الهوية

| البند | القيمة |
|---|---|
| الريبو | **`ecommoda-dev/Stylebox-Catalog-Stock-Sort`** (اتعمل فاضي من أحمد) |
| الـ Worker | **`stylebox-catalog-stock-sort-worker`** (قاعدة `ecommoda-constants` §5.1 من غير استثناء = `name` في `wrangler.toml` = Project name في Cloudflare) |
| `tool` في D1 | **`stylebox_catalog_stock_sort`** (= `TOOL_NAME` = حقل `tool` في `log-values.json`) |
| الروابط | الواجهة `https://ecommoda-dev.github.io/Stylebox-Catalog-Stock-Sort/` · الـ Worker `https://stylebox-catalog-stock-sort-worker.ecommoda-dev.workers.dev` |
| فهرس `tool` | يتسجّل في `ecommoda-constants` §7.1 — **ده تحديث مهارة** وبيتسلّم لأحمد كملف `.skill` منفصل (تفضيله الصريح: ملف `.skill` واحد متعبّى بـ `package_skill.py`)، أو يتسجّل كبند معلّق في التسليم لو الجلسة مش هتلمس المهارات |
| مين بيستخدمها | أحمد (الإدارة). مستخدمين تانيين = سؤال مفتوح (القسم ١٠ بند ٥) |
| CORS | **Option B صارم** (`https://ecommoda-dev.github.io`) — الأداة بتكتب على متجر حي |
| السر | `WORKER_SECRET` **فريد** — مش عضو في أي مجموعة سر. مفتاح `localStorage`: `stylebox_catalog_stock_sort_worker_secret` |
| `ADMIN_WORKER_URL` | **مش محتاجه** إلا لو الأداة بتنادي الأدمن بانل (`ecommoda-constants` §5b) |

### ٨.٢ المتغيّرات (صنّفها بجدول `ecommoda-tool-migration-playbook` §4-أ-٢)

| الاسم | النوع | القيمة / المصدر |
|---|---|---|
| `WORKER_SECRET` | سر | جديد وفريد |
| `WP_STOCK_SORT_SECRET` | سر | **نفس قيمة** `EC_STOCK_SORT_SECRET` في السنيپت |
| `WP_BASE_URL` | var في `wrangler.toml` | `https://stylebox.online` — **من غير fallback** (غيابه يرمي بخطأ صريح) |
| D1 | binding `DB` | `ecommoda-dev-logs` / `90db62d3-bd7e-4d92-912b-10fc78eeb565` |

- **مفيش** `CLIENT_ID` / `CLIENT_SECRET` / `SHOP_DOMAIN` — الأداة مابتكلمش شوبيفاي. لو الـ Universal D1 Auth أو أي جزء من القالب محتاج حاجة منهم → **وقف واسأل** بدل ما تضيفهم احتياطي.
- اسم `WP_STOCK_SORT_SECRET` جديد وخاص بالأداة → يتوثّق في `CLAUDE.md` الريبو.

### ٨.٣ endpoints الـ Worker

| `?action=` | الطريقة | بيعمل إيه | نداءات للموقع |
|---|---|---|---|
| auth الستة + `get_logs` · `get_logs_count` · `get_logs_export` | — | زي `ecommoda-worker-builder` | 0 |
| `diag` | GET | env (أسماء + أطوال) · D1 · وصول للموقع (`overview` بـ `limit` صغير أو نداء خفيف) · `WP_BASE_URL` · **مفيش أي سر في الرد** | 1 |
| `get_config` | GET | `WORKER_VERSION` | 0 |
| `get_overview` | GET | → `/stock-sort/overview` | 1 |
| `get_preview` | GET | `term_id` → `/stock-sort/preview` | 1 |
| `get_drift` | GET | → `/stock-sort/drift` | 1 |
| `set_category` | POST | `{ term_id, enabled }` (+ الموظف من الجلسة) → `/stock-sort/settings` + لوج | 1 |
| `set_global` | POST | `{ enabled }` → `/stock-sort/global` + لوج. الفتح بيترفض من السيرفر لو فيه فروقات أو منتجات بلا رقم | 1 |
| `recalc_batch` | POST | `{ offset }` → `/stock-sort/recalc` (دفعة واحدة لكل نداء) + لوج عند `done` | 1 |

- **نداء واحد للموقع لكل action** (`woocommerce-sync-helper` Step 3.5 قاعدة ٢). الواجهة هي اللي بتلف على دفعات `recalc_batch` **بالتتابع** (≈3 نداءات لـ 271 منتج).
- كل نداء للموقع بالنمط المقاوم (Step 3.6): `AbortSignal.timeout` · 429 بجسم فاضي ≠ 429 JSON · 502/503/504/520–526 · 500 مش بيتعاد. **مفيش طابور D1 ولا Cron** — كل الأفعال يدوية؛ الفشل يرجع للواجهة بسبب واضح، وأول 429 بيوقف اللفة (circuit breaker).
- **الأداة مابتتحركش مع تحديثات المخزون** — بتسحب لما تتفتح بس (عشان ماتاكلش من ميزانية الـ 429 المشتركة مع `Stylebox-Stock-Sync` و`Stylebox-Price-Sync`).

### ٨.٤ سجل D1 (`log-values.json` — قيم مقترحة، تتراجع وقت الكود)

| `type` | `result` | امتى |
|---|---|---|
| `login` · `logout` | — | auth |
| `category_toggle` | `success` / `already` / `error` / `rejected` | تشغيل/إيقاف كاتيجوري — `extra`: `term_id` · `slug` · `before` · `after` |
| `global_toggle` | `success` / `already` / `error` / `rejected` | المفتاح العام — `extra`: `before` · `after` · ولو اترفض: `drift_count` · `missing_count` |
| `recalc_all` | `success` / `warning` / `error` | انتهاء لفة إعادة حساب كاملة — `extra`: `processed` · `changed` · `batches` |
| `rejected` | `rejected` | مدخل مرفوض قبل أي نداء (term_id مش رقم …) |

- القراءات (`overview` / `preview` / `drift`) **مابتتسجّلش** (مفيش أثر خارجي).
- `check-log-values.mjs` **مش موجود في المهارة** — انسخه من ريبو أداة شغّالة (مثلًا `Stylebox-Stock-Sync`) واتأكد `CHECK_VERSION = 'v3.2'`. وحارس الطبقة ٥ (Step 7-ج) في `writeLog`.

### ٨.٥ شاشات الواجهة

| التاب | المحتوى |
|---|---|
| **الكاتيجوريز** | جدول (`data-table-standard`): الاسم · الأب · عدد المنتجات · مفعّل؟ (زرار تبديل) · عدد صفر المخزون · عدد بلا رقم · أعلى 3 منتجات. التبديل **بتأكيد قبل التنفيذ** (بيغيّر ترتيب صفحة حية) وبعده الصف بيتحدّث من رد السيرفر |
| **المعاينة** | اختيار كاتيجوري ← المنتجات بالترتيب: الترتيب · الصورة/الاسم (لينك للمنتج) · الرقم المخزّن · المحسوب · المقاسات (الصفر مظلّل). بانر أخضر لو `is_monotonic` وصفر فروقات، أصفر لو فيه فروقات (Step 3C — مش أحمر). ملحوظة واضحة: «ده الترتيب اللي الزائر بيشوفه لو الكاتيجوري مفعّلة» |
| **الصحة** | إصدار السنيپت · آخر إعادة حساب كاملة · ميعاد الـ Cron الجاي · Cron مقفول؟ · إجمالي بلا رقم · إجمالي الفروقات + زرار **«فحص الفروقات»** + زرار **«إعادة حساب الكل»** (بتأكيد + شريط تقدّم بالدفعات الحقيقية مش مزوّر) |
| **السجل** | تاب السجل القياسي |

- كل المعايير الإلزامية من `ecommoda-html-builder` (الدخول · About · Changelog · الخروج التلقائي 60 د · `apiRequest` بمهلة · `esc()` · حارس نسخة الـ Worker · زرار الفحص الذاتي · أرقام `en-US` · توقيت القاهرة بـ `Intl`).
- مفيش سكانر في الأداة دي.

---

## ٩. مراحل التنفيذ والتحقق

> ⚠️ **ممنوع فتح المفتاح العام قبل ما الملء الأول يخلص وعدّاد «بلا رقم» = 0 وفروقات = 0.** والسيرفر نفسه بيرفض الفتح في الحالة دي (`/stock-sort/global` → `409`).

### المرحلة ١ — السنيپت (من غير أي أثر على الزوار — المفتاح العام مقفول)
1. اكتب السنيپت في `wordpress/ecommoda-catalog-stock-sort.php` + `wordpress/SNIPPET-INSTALL.md` (خطوات اللزق في WPCode وضبط السر).
2. أحمد يلزقه ويفعّله (**موافقة**). بعدها: `wpcode/detect-snippet-errors` (قدرة قراءة على الكونيكتور الرسمي، `wpcom_site: "255617701"`) = مفيش errors.
3. اتأكد إن الموقع شغّال عادي وإن **الترتيب ما اتغيّرش**: `collections/brands/ecco/` لسه بنفس ترتيب Products → Sorting.
4. اتأكد من `DISABLE_WP_CRON` (Site Health → Info) وسجّل النتيجة.

### المرحلة ٢ — الملء الأول والتحقق من الرقم
1. شغّل `/stock-sort/recalc` على دفعات لحد `done` (من الأداة بعد المرحلة ٣، أو بنداء مؤقت لو أحمد وافق).
2. `/stock-sort/drift` ← **فروقات = 0 · بلا رقم = 0**.
3. قارن **3 منتجات يدويًا** بـ `ecommoda/variations-query` (قدرة قراءة على الكونيكتور): المجموع = الرقم المخزّن. منهم منتج 14645 (كان **2** يوم 08-12-2026 — اتأكد من القيمة الحالية، متفترضهاش).
4. **اختبار التحديث اللحظي** (بموافقة أحمد — كتابة على متجر حي): غيّر مخزون مقاس واحد بـ `variation-update-stock` ← اتأكد إن الرقم المخزّن اتغيّر ← **رجّع القيمة الأصلية في نفس الجلسة** (نمط الاختبار الآمن في `stylebox-mcp-access` Step 4).
5. عمود Total stock ظاهر في wp-admin وبيترتّب، ومفيش منتج اختفى من القايمة.

### المرحلة ٣ — الأداة
1. الريبو + الـ Worker + Pages حسب `ecommoda-tool-migration-playbook` §9 و§11 (Project name = `stylebox-catalog-stock-sort-worker` · watch paths: chip لـ `index.js` وchip لـ `wrangler.toml`).
2. الأسرار + **Promote**.
3. التحقق: `diag` كله ✅ · `overview` بيرجّع 31 كاتيجوري و`global_enabled = false` · `preview` لـ `walking-shoes` متناقص · `set_category` على `promo-code-collection` (فاضية) ← لوج في D1.

### المرحلة ٤ — قياس السرعة (قبل)
- TTFB لـ 3 صفحات (`/collections/footwear/walking-shoes/` · `/collections/brands/skechers/` · `/collections/men/`) — 5 مرات لكل صفحة، الوسيط. من متصفح أحمد أو Claude in Chrome — **مش** لفّة طلبات من سيرفر cloud (سقف الـ 429 بيضرب نطاقات الكلاود).
- سجّل الأرقام في `CLAUDE.md` كخط أساس.

### المرحلة ٥ — فتح المفتاح العام والتحقق على الموقع الحي (موافقة صريحة)
1. أحمد يوافق ← `set_global { enabled: true }` من الأداة.
2. **3 كاتيجوريز مفعّلة** (`walking-shoes` · `brands/ecco` · `men`): ترتيب الصفحة الحية = ترتيب `preview` بالظبط — الصفحة الأولى (12) **والتانية عبر AJAX** (زرار المزيد/الصفحات).
3. **كاتيجوري مقفولة** (`new-arrivals`): الترتيب = الترتيب اليدوي القديم.
4. **خيار تاني** («Price, low to high») على كاتيجوري مفعّلة ← ترتيب السعر شغّال عادي.
5. **فلتر + ترتيب افتراضي** (فلتر مقاس أو سعر على كاتيجوري مفعّلة) ← النتايج مفلترة **ومرتبة بالمخزون** (يثبت إن `meta_query` العميل ما اتلغاش).
6. **عدد المنتجات** في صفحة الكاتيجوري هو هو قبل وبعد (القسم ٧ قاعدة ٦).
7. **اللي مش المفروض يتأثر — اتأكد إنه ما اتأثرش:**
   - الصفحة الرئيسية: تابات المنتجات وكاروسيل الكاتيجوريز بنفس الترتيب اللي قبل الفتح.
   - صفحة منتج: «منتجات مرتبطة» بنفس الترتيب.
   - الشوب (`/shop/`) والبحث: ترتيبهم الافتراضي ما اتغيّرش — **وكمان الشوب مع فلتر كاتيجوري واحدة** (ده اللي القسم ٧ شرط ٧ معمول عشانه).
   - بحث الهيدر (type-ahead) شغّال.
   - شاشة المنتجات في wp-admin وترتيبها اليدوي ما اتغيّرش (ق١١).
   - الطريقة: خد لقطة ترتيب (أسماء أول 12) لكل مكان من دول **قبل** الفتح وقارن بعده.
8. منتج مالوش رقم (امسح الميتا لمنتج واحد **بموافقة** ثم رجّعها بإعادة الحساب): لسه ظاهر وآخر القايمة.
9. علامة الحياة `last_hook_hit` اتحدّثت.
10. **قياس السرعة (بعد)** بنفس طريقة المرحلة ٤، وقارن.

### الرجوع (Rollback)
| المستوى | الخطوة | الأثر |
|---|---|---|
| ١ | قفل كاتيجوري من الأداة | الكاتيجوري دي ترجع يدوي |
| ٢ | قفل **المفتاح العام** من الأداة | **كل** الكاتيجوريز ترجع يدوي فورًا. العمود والتحديث اللحظي يفضلوا شغّالين |
| ٣ | تعطيل السنيپت في WPCode | كل حاجة ترجع زي ما كانت. الميتا تفضل ومالهاش ضرر |

---

## ١٠. أسئلة ومخاطر مفتوحة

| # | البند | التصرّف |
|---|---|---|
| ١ | البصمة (القسم ٧ شرط ٥) | لو الثيم اتغيّر يومًا في حالة `featured`، الترتيب يرجع يدوي **بأمان**. الأداة بتكشفه بعلامة الحياة والمعاينة. يتكتب في `CLAUDE.md` كفخ |
| ٢ | أسماء هوكات WooCommerce في ٦.٣ | اتأكد منها في سورس WC 11.3.1 (`class-wc-product-data-store-cpt.php` · `wc-stock-functions.php`) قبل الكود. هوك مش بيطلع = رقم بيتأخر لحد الـ Cron |
| ٣ | استعلامات البلجنز | مافتحصتش (٤.٤-ب). مستبعدة بالشروط، والمرحلة ٥ بند ٧ بيأكد |
| ٤ | Meta for WooCommerce | م٢ بيتجنّب أي مزامنة زيادة. اتأكد بعد المرحلة ١ إن مفيش طلبات مزامنة جديدة طلعت (لو البلجن بيعرض سجل) |
| ٥ | مستخدمين الأداة | أحمد بس ولا موظفين؟ (بيأثر على قايمة الدخول) — اسأل |
| ٦ | كاش صفحات مستقبلًا | لو اتفعّل LiteSpeed Cache أو كاش Hostinger، الترتيب هيتأخر لحد تنضيف الكاش ← محتاج purge عند تغيّر الرقم. **مش في النطاق دلوقتي** — يتكتب في `CLAUDE.md` كفخ |
| ٧ | المقاس المحجوز في أوردر `pending` | بيتحسب حسب `stock_quantity` الفعلي اللي WooCommerce بيكتبه — مفيش منطق حجز خاص |
| ٨ | قايمة المقفول الأولية (م١) | ذكّر أحمد في التسليم |
| ٩ | تنبيهات / لقطات يومية للترتيب | **مرحلة تانية** — مش دلوقتي (بتاكل من ميزانية 429) |

---

## ١١. اسم الأداة — ✅ اتحدد (08-12-2026)

```
الريبو    : ecommoda-dev/Stylebox-Catalog-Stock-Sort   (اتعمل فاضي)
الـ Worker : stylebox-catalog-stock-sort-worker
tool      : stylebox_catalog_stock_sort
السنيپت   : EcomModa – Catalog Stock Sort
```

---

## ١٢. ملفات الريبو المتوقعة

```
index.js                       ← الـ Worker
wrangler.toml                  ← name = stylebox-catalog-stock-sort-worker · D1 DB · WP_BASE_URL
index.html                     ← الواجهة
log-values.json
check-log-values.mjs           ← منسوخ (CHECK_VERSION v3.2)
CLAUDE.md                      ← قالب ecommoda-tool-migration-playbook + بصمة المهارات
                                  + الاستثناء الواعي م٢ + فخ البصمة + فخ الكاش + خط أساس السرعة
wordpress/ecommoda-catalog-stock-sort.php
wordpress/SNIPPET-INSTALL.md
.gitattributes                 ← * text=auto eol=lf
STYLEBOX-CATALOG-STOCK-SORT-PLAN.md   ← الملف ده (مرجع)
```

- ملفات `wordpress/` **مش** بتأثر على البناء (watch paths = `index.js` + `wrangler.toml` بس).
- ⛔ ممنوع أي سر في أي ملف في الريبو.
- ⛔ مفيش أي ملف ثيم في الريبو — الثيم مش بيتلمس.

---

## ١٣. التسليم النهائي (صيغة `ecommoda-tool-migration-playbook` §0-ب)

1. روابط الـ PRs بعد الدمج
2. قايمة `env.*` مقسومة تلاتة
3. اللي على أحمد بإيده — بالترتيب (لزق السنيپت وضبط السر · Worker مربوط من GitHub · الأسرار + Promote · Pages · watch paths)
4. الفروع التجريبية اللي محتاجة مسح
5. قرارات محتاجة تأكيد (م١–م٤ + أي جديد) — أو «لا شيء»
6. **إضافي للأداة دي:** نتايج التحقق من المرحلة ٢ و٥ (مع لقطات «قبل/بعد» لبند ٧) + أرقام السرعة قبل/بعد + تسجيل `stylebox_catalog_stock_sort` في `ecommoda-constants` §7.1 (ملف `.skill` أو بند معلّق)

---

## ١٤. مصادر

- فحص حي للموقع والكود (Claude · 08-12-2026): صفحات `collections/*` · **كل ملفات PHP في الثيم الابن (50 ملف — عرض فقط)** · سنيپتات WPCode 22056 / 22002 / 23575 (عرض فقط) · إعدادات المخزون · قدرات `ecommoda/*` (قراءة فقط). **مفيش أي حاجة اتعدّلت على الموقع.**
- [WooCommerce custom sorting options](https://woocommerce.com/document/custom-sorting-options-ascdesc/) — نمط `woocommerce_get_catalog_ordering_args` (مش منطبق هنا لأن الودجت مالوش هوكات — للمرجع).
- [Bricks forum — sorting by stock with variable products](https://forum.bricksbuilder.io/t/no-bug-problem-in-sorting-products-based-on-stock-quantity/28446) — الدليل إن `_stock` على الأب مابيجمعش المقاسات.
- [WP Stock Sync plugin](https://wordpress.org/plugins/wp-stock-sync/) — بلجن بيكتب المجموع في مخزون الأب نفسه — **اترفض** لأنه بيلمس مخزون حقيقي ممكن يتعارض مع مزامنة شوبيفاي.
- [Hostinger 429 on automated integrations](https://www.hostinger.com/support/429-errors-on-automated-integrations-and-link-previews/) — سقف الـ 429 (`woocommerce-sync-helper` Step 3.5).

---

آخر تحديث: 08-12-2026 — 15:40

</div>
