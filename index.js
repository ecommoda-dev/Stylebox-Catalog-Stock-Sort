// EcomModa — Stylebox Catalog Stock Sort (Worker)
// skills: worker-builder v4.5.0 · html-builder v10.3.0 · constants v6.4.0 · stylebox-mcp-access v1.2.0 · woocommerce-sync-helper v2.3.0 — 08-12-2026
// ══════════════════════════════════════════════════════
// §CONSTANTS
// ══════════════════════════════════════════════════════
const TOOL_NAME      = 'stylebox_catalog_stock_sort';
const WORKER_VERSION = '1.0.0';
const LOG_EXPORT_MAX = 2000;   // سقف التصدير — بيرجع للواجهة كـ `cap` عشان تعرف إن الملف اتقص

// الواجهة الوحيدة اللي بتخدمها الأداة دي — قايمة بيضاء مقفولة (appId جاي من العميل
// وجدول logs مشترك بين الستاك كله — worker-builder Step 4).
const AUTH_APPS = new Set([TOOL_NAME]);
function resolveAuthTool(appId) { return AUTH_APPS.has(appId) ? appId : TOOL_NAME; }

// ─── §CONSTANTS::wp — نداءات ووردبريس (woocommerce-sync-helper Step 3.5 + 3.6) ───
// الأداة بتسحب لما تتفتح بس (مفيش Cron ولا طابور D1) — عشان ماتاكلش من ميزانية الـ 429 المشتركة
// مع Stylebox-Stock-Sync و Stylebox-Price-Sync. نداء واحد للموقع لكل action.
const WP_UNAVAILABLE_STATUSES = new Set([502, 503, 504, 520, 521, 522, 523, 524, 525, 526]);
const WP_FETCH_TIMEOUT_MS = 25000;   // أطول من المعتاد قليلًا: overview/drift بيمسحوا كل المنتجات
const WP_RECALC_BATCH     = 100;     // حد السنيپت الأقصى في دفعة الإعادة
const SNIPPET_FILE        = 'wordpress/ecommoda-catalog-stock-sort.php';

// ════════════════════════════════════════════════════════════
// §LOG-REG — الحارس الديناميكي لقيم اللوج (الطبقة ٥)
// ════════════════════════════════════════════════════════════
// قطعة الأداة دي بس من log-values.json اللي جنبها — بتتحدّث معاه في نفس الـ commit.
// الأداة بتكتب تحت tool واحد بس، فمفيش override لحقل tool في log-values.json.
const LOG_REGISTRY = {
  stylebox_catalog_stock_sort: new Set([
    'login', 'logout', 'category_toggle', 'global_toggle', 'recalc_all', 'rejected',
  ]),
};

const isRegisteredLogValue = (tool, type) => !!LOG_REGISTRY[tool]?.has(type);

// UPSERT على (source_tool, tool, type) — صف واحد لكل قيمة، hits بيعدّ.
// الحدث الكامل مش بيضيع: الصف الأصلي موجود في logs وعليه _unregistered،
// والجدول ده فهرس مش سجل تاني — عشان كده dedupe مش صف لكل حدث.
const LOG_ALERT_SQL = `
  INSERT INTO log_value_alerts
    (source_tool, tool, type, first_seen, last_seen, hits,
     worker_version, sample_order_name, sample_employee, sample_notes)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  ON CONFLICT(source_tool, tool, type) DO UPDATE SET
    last_seen         = excluded.last_seen,
    hits              = log_value_alerts.hits + excluded.hits,
    worker_version    = excluded.worker_version,
    sample_order_name = excluded.sample_order_name,
    sample_employee   = excluded.sample_employee,
    sample_notes      = excluded.sample_notes,
    status            = CASE WHEN log_value_alerts.status = 'ignored'
                             THEN 'ignored' ELSE 'open' END
`;

// فشل التنبيه ممنوع يأثر على أي حاجة — try/catch صامت. بتجمّع التكرار
// جوّه نفس الدفعة في صف واحد (hits) قبل ما تكتب.
async function noteUnregisteredLogValues(db, entries) {
  const byPair = new Map();
  for (const e of entries) {
    const key = `${e.tool}\u0000${e.type}`;
    const acc = byPair.get(key);
    if (acc) { acc.hits++; continue; }
    byPair.set(key, { entry: e, hits: 1 });
  }
  const now = new Date().toISOString();
  for (const { entry, hits } of byPair.values()) {
    try {
      await db.prepare(LOG_ALERT_SQL).bind(
        TOOL_NAME, entry.tool ?? '(بدون tool)', entry.type ?? '(بدون type)',
        now, now, hits, WORKER_VERSION ?? null,
        entry.orderName ?? null, entry.employee ?? null,
        entry.notes ? String(entry.notes).slice(0, 200) : null,
      ).run();
    } catch (e) { /* متعمّد: التنبيه فهرس، وفشله أهون من تعطيل الأداة */ }
  }
}

// ══════════════════════════════════════════════════════
// §CORS — Option B (الأداة بتكتب على متجر حي → origins صارمة)
// ══════════════════════════════════════════════════════
const ALLOWED_ORIGINS = [
  'https://ecommoda-dev.github.io',
];
function getCORS(request) {
  const origin  = request.headers.get('Origin') || '';
  const allowed = ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0];
  return {
    'Access-Control-Allow-Origin':  allowed,
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Vary': 'Origin',
  };
}

// ══════════════════════════════════════════════════════
// §HELPERS
// ══════════════════════════════════════════════════════
function json(data, status = 200, request = null) {
  const headers = { 'Content-Type': 'application/json' };
  Object.assign(headers, request ? getCORS(request) : { 'Access-Control-Allow-Origin': '*' });
  return new Response(JSON.stringify(data), { status, headers });
}

// 🔴 فشل D1 مايتبلعش (Step 5A ⑦). بيرجّع false عشان المنادي يقدر يرجّعه للواجهة (`logged:false`).
async function safeWriteLog(db, entry) {
  try { await writeLog(db, entry); return true; }
  catch (e) {
    console.error('[writeLog FAILED]', entry.tool, entry.type, e.message);
    return false;
  }
}

// ── §DIAG — فحص: أي استثناء = ok:false. فحص من غير ok بيتعرض ℹ️ فالفشل بيستخبى (Step 5A ⑨) ──
// 🔴 fn لازم **ترمي** لو النتيجة غلط — الرجوع العادي معناه نجاح
async function diagCheck(label, fn) {
  try   { return { ok: true,  label, detail: String(await fn()) }; }
  catch (e) { return { ok: false, label, detail: e.message }; }
}
// معلومة: من غير ok
const diagInfo = (label, detail) =>
  ({ label, detail: Array.isArray(detail) ? detail.join(', ') : String(detail) });

// ══════════════════════════════════════════════════════
// §SHARED — Auth & Logging (EcomModa D1 Pattern v1.3.0)
// ⚠️ خروج عن «copy verbatim» بقصد في writeLog بس: الحارس الديناميكي §LOG-REG (Step 7-ج)
// بيتحط جوّاها. مفيش رفض كتابة أبدًا.
// ══════════════════════════════════════════════════════

/**
 * Verify employee and return display_name if correct.
 * Updates last_login automatically.
 * Returns: string (display_name) or null if wrong PIN.
 * Throws: Error if account is suspended.
 */
async function verifyEmployee(db, username, pin) {
  const row = await db.prepare(
    'SELECT display_name, is_active FROM employees WHERE username = ? AND pin = ?'
  ).bind(username, pin).first();

  if (!row) return null;

  if (!row.is_active) {
    throw new Error('الحساب موقوف — تواصل مع المسؤول');
  }

  db.prepare('UPDATE employees SET last_login = ? WHERE username = ?')
    .bind(new Date().toISOString(), username)
    .run()
    .catch(() => {});

  return row.display_name;
}

/**
 * Check if employee exists and has a PIN registered.
 * Used in Login screen to decide: normal login vs first-time PIN setup.
 */
async function checkEmployee(db, username) {
  const row = await db.prepare(
    'SELECT is_active, pin FROM employees WHERE username = ?'
  ).bind(username).first();

  if (!row) return { exists: false, hasPin: false, isActive: false };
  return {
    exists:   true,
    hasPin:   !!row.pin,
    isActive: !!row.is_active,
  };
}

/**
 * Register PIN for the first time.
 * Throws if: user not found / suspended / already has PIN.
 */
async function registerPin(db, username, pin) {
  const row = await db.prepare(
    'SELECT pin, is_active FROM employees WHERE username = ?'
  ).bind(username).first();

  if (!row)           throw new Error('اسم المستخدم غير موجود');
  if (!row.is_active) throw new Error('الحساب موقوف — تواصل مع المسؤول');
  if (row.pin)        throw new Error('هذا المستخدم مسجّل بالفعل — تواصل مع المسؤول لإعادة الضبط');

  await db.prepare('UPDATE employees SET pin = ? WHERE username = ?')
    .bind(pin, username)
    .run();

  return true;
}

/**
 * Write a log entry to D1.
 * Only tool and type are required. All other fields optional (null if not provided).
 */
async function writeLog(db, entry) {
  const unregistered = !isRegisteredLogValue(entry.tool, entry.type);
  const extra = unregistered
    ? { ...(entry.extra || {}), _unregistered: true }
    : entry.extra;

  await db.prepare(`
    INSERT INTO logs
      (timestamp, tool, type, employee, order_id, order_name,
       sku, product_title, delta, value_before, value_after, notes, extra)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).bind(
    entry.timestamp    ?? new Date().toISOString(),
    entry.tool,
    entry.type,
    entry.employee     ?? null,
    entry.orderId      ?? null,
    entry.orderName    ?? null,
    entry.sku          ?? null,
    entry.productTitle ?? null,
    entry.delta        ?? null,
    entry.valueBefore  ?? null,
    entry.valueAfter   ?? null,
    entry.notes        ?? null,
    extra ? JSON.stringify(extra) : null
  ).run();

  if (unregistered) await noteUnregisteredLogValues(db, [entry]);  // بعد الكتابة، مش قبلها
}

/**
 * بنّاء شرط الفلترة الموحّد للسجل — التلات دوال تحته بتستخدمه.
 * login/logout مستثنيين في SQL دايمًا — مش client-side.
 */
function buildLogFilterSQL(select, {
  tool      = null,
  employee  = null, employees = null,
  type      = null, types     = null,
  search    = null,
  dateFrom  = null, dateTo    = null,
} = {}) {
  let sql = `${select} FROM logs WHERE type NOT IN ('login','logout')`;
  const b = [];

  const emps = Array.isArray(employees) && employees.length ? employees : (employee ? [employee] : []);
  const typs = Array.isArray(types)     && types.length     ? types     : (type     ? [type]     : []);

  if (tool) { sql += ' AND tool = ?'; b.push(tool); }
  if (emps.length) {
    sql += ` AND employee IN (${emps.map(() => '?').join(',')})`; b.push(...emps);
  }
  if (typs.length) {
    sql += ` AND type IN (${typs.map(() => '?').join(',')})`; b.push(...typs);
  }
  if (search) {
    sql += ' AND notes LIKE ?';
    b.push(`%${search}%`);
  }
  if (dateFrom) { sql += ' AND substr(timestamp, 1, 10) >= ?'; b.push(dateFrom); }
  if (dateTo)   { sql += ' AND substr(timestamp, 1, 10) <= ?'; b.push(dateTo); }

  return { sql, b };
}

/**
 * Fetch logs from D1 with server-side filtering + pagination (max 100/page).
 * ⚠️ Do NOT use this for XLSX export — use getLogsExport() instead.
 */
async function getLogs(db, { limit = 100, offset = 0, sortBy, sortDir, ...filters } = {}) {
  const { sql, b } = buildLogFilterSQL('SELECT *', filters);
  const q = sql + orderByClause(sortBy, sortDir) + ' LIMIT ? OFFSET ?';
  return (await db.prepare(q)
    .bind(...b, Math.min(limit, 100), Math.max(offset, 0)).all()).results;
}

// ⚠️ قائمة **مقفولة** — القيمة جاية من العميل وبتتلزق في نص SQL مباشرةً
//    (ORDER BY مابيقبلش bind). أي قيمة بره القايمة بترجع للافتراضي بدون خطأ.
// ⚠️ المفاتيح لازم تطابق `data-sort-key` في الواجهة **حرفيًا**.
const LOG_SORT_COLUMNS = {
  date: 'timestamp', time: 'timestamp', type: 'type', employee: 'employee',
  result: `json_extract(extra, '$.result')`,
};

function orderByClause(sortBy, sortDir) {
  const col = LOG_SORT_COLUMNS[String(sortBy || '')] || 'timestamp';
  const dir = String(sortDir || '').toLowerCase() === 'asc' ? 'ASC' : 'DESC';
  // 🔴 كاسر تعادل إلزامي: من غيره صفوف نفس القيمة بترتيب عشوائي بين الصفحات.
  return col === 'timestamp' ? ` ORDER BY timestamp ${dir}`
                             : ` ORDER BY ${col} ${dir}, timestamp DESC`;
}

/** Count total matching log rows — بنفس فلاتر getLogs/getLogsExport بالظبط. */
async function getLogsCount(db, filters = {}) {
  const { sql, b } = buildLogFilterSQL('SELECT COUNT(*) as total', filters);
  const row = await db.prepare(sql).bind(...b).first();
  return row?.total ?? 0;
}

/**
 * Fetch all matching logs for XLSX export — up to LOG_EXPORT_MAX rows.
 * ⚠️ بتقص في السكوت — الـ endpoint لازم يرجّع cap/total/truncated.
 */
async function getLogsExport(db, filters = {}) {
  const { sql, b } = buildLogFilterSQL('SELECT *', filters);
  const q = sql + ' ORDER BY timestamp DESC LIMIT ?';
  return (await db.prepare(q).bind(...b, LOG_EXPORT_MAX).all()).results;
}

/** بيقرا فلاتر السجل من الـ query string — CSV للقوايم. */
function logParamsFrom(url, tool) {
  const csv = (k) => (url.searchParams.get(k) || '')
    .split(',').map(s => s.trim()).filter(Boolean);
  const employees = csv('employees'), types = csv('types');
  return {
    tool,
    employees: employees.length ? employees : null,
    employee:  url.searchParams.get('employee') || null,
    types:     types.length ? types : null,
    type:      url.searchParams.get('type')     || null,
    search:    url.searchParams.get('search')   || null,
    dateFrom:  url.searchParams.get('dateFrom') || null,
    dateTo:    url.searchParams.get('dateTo')   || null,
  };
}

// ══════════════════════════════════════════════════════
// §WORDPRESS — نمط «نداء ووردبريس المقاوم للأعطال» (woocommerce-sync-helper Step 3.6)
// ══════════════════════════════════════════════════════
// 429 بجسم **فاضي** = سقف الاستضافة (اتقفل قبل ما PHP يشتغل) → RateLimitError → circuit breaker.
// 429 بجسم JSON = حاجة تانية (بلجن/ووكومرس) → خطأ عادي.
// 502/503/504/520–526 + فشل شبكة/timeout = الموقع مش متاح لحظيًا → WpUnavailableError.
// 500 خارج القايمة عن قصد (الموقع بيرجّعه تحت ضغط التوازي) · 400/401/403/404 · رد مش JSON = فشل حقيقي.
class RateLimitError extends Error {
  constructor(retryAfterSec) {
    super('WP rate-limited (429)');
    this.name = 'RateLimitError';
    this.retryAfterSec = retryAfterSec;   // null لو Retry-After غايب
  }
}
class WpUnavailableError extends Error {
  constructor(httpStatus, detail) {
    super(httpStatus ? `WP ${httpStatus} ${detail || ''}`.trim() : `WP: فشل شبكة/timeout — ${detail || ''}`.trim());
    this.name = 'WpUnavailableError';
    this.httpStatus = httpStatus;
  }
}
// رد WordPress رفض بحالة HTTP + جسم JSON — body بيتحفظ (مثلًا 409 من /global بيشيل drift_count)
class WpHttpError extends Error {
  constructor(status, body, message) {
    super(message);
    this.name = 'WpHttpError';
    this.status = status;
    this.body = body;
  }
}

function wpBase(env) {
  // 🔴 من غير fallback: غياب WP_BASE_URL خطأ صريح، مش دومين مخمَّن
  const base = String(env.WP_BASE_URL || '').trim().replace(/\/$/, '');
  if (!base) throw new Error('WP_BASE_URL غير مضبوط — راجع [vars] في wrangler.toml');
  return base;
}

async function wpCall(env, method, path, { query = null, body = null } = {}) {
  const qs  = query ? '?' + new URLSearchParams(query).toString() : '';
  const url = `${wpBase(env)}/wp-json/ecommoda/v1/stock-sort/${path}${qs}`;
  let res, text;
  try {
    res = await fetch(url, {
      method,
      headers: {
        'X-EcomModa-Secret': env.WP_STOCK_SORT_SECRET,
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(WP_FETCH_TIMEOUT_MS),
    });
    text = await res.text();
  } catch (e) {
    throw new WpUnavailableError(null, e?.message || String(e));
  }
  if (WP_UNAVAILABLE_STATUSES.has(res.status) && !(res.status === 503 && /ec_secret_not_configured/.test(text))) {
    throw new WpUnavailableError(res.status, text.slice(0, 120));
  }
  if (res.status === 429) {
    if (!text.trim()) {
      const ra = parseInt(res.headers.get('Retry-After') || '', 10);
      throw new RateLimitError(Number.isFinite(ra) ? ra : null);
    }
    throw new Error(`WP 429: ${text.slice(0, 300)}`);
  }
  let data = null;
  try { data = JSON.parse(text); } catch { /* مش JSON */ }
  if (res.status === 404 && (data?.code === 'rest_no_route' || data?.code === 'rest_not_found')) {
    throw new Error(`endpoint stock-sort/${path} مش موجود على WordPress — السنيپت لسه ما اتلصقش (${SNIPPET_FILE})`);
  }
  if (res.status === 503 && data?.code === 'ec_secret_not_configured') {
    throw new Error('سنيپت WordPress: EC_STOCK_SORT_SECRET لسه placeholder — اضبطه (wordpress/SNIPPET-INSTALL.md)');
  }
  if (res.status === 401 || res.status === 403) {
    throw new Error(`WP ${res.status} — WP_STOCK_SORT_SECRET مرفوض من WordPress (لازم يساوي EC_STOCK_SORT_SECRET في السنيپت)`);
  }
  if (!data) throw new Error(`WP ${res.status}: رد مش JSON — ${text.slice(0, 200)}`);
  if (!res.ok) throw new WpHttpError(res.status, data, `WP ${res.status}: ${data?.error || data?.message || text.slice(0, 200)}`);
  if (data.ok !== true) throw new WpHttpError(res.status, data, `WP: الرد من غير ok — ${text.slice(0, 200)}`);
  return data;
}

/** يحوّل أخطاء wpCall لرد للواجهة بسبب واضح — circuit breaker على 429 الفاضي. */
function wpErrorResponse(e, request) {
  if (e instanceof RateLimitError) {
    return json({ ok: false, rateLimited: true, retryAfterSec: e.retryAfterSec ?? 120,
      error: 'سقف الاستضافة (429) — استنى ~دقيقتين وأعد المحاولة' }, 429, request);
  }
  if (e instanceof WpUnavailableError) {
    return json({ ok: false, wpUnavailable: true, httpStatus: e.httpStatus, error: `الموقع مش متاح لحظيًا — ${e.message}` }, 503, request);
  }
  if (e instanceof WpHttpError) {
    return json({ ok: false, error: e.message, wp: e.body }, e.status >= 400 && e.status < 600 ? e.status : 502, request);
  }
  return json({ ok: false, error: e.message }, 502, request);
}

/** نتيجة العملية للّوج: error لو نداء ووردبريس فشل. */
function wpFailureResult(e) {
  return e instanceof WpHttpError ? { result: 'rejected', stage: 'write' } : { result: 'error', stage: 'write' };
}

// ── §HELPERS::employee — الموظف جاي من الجلسة (الواجهة) — نص قصير، مش فاضي ──
function cleanEmployee(v) {
  const s = typeof v === 'string' ? v.trim() : '';
  return s ? s.slice(0, 60) : null;
}

// ══════════════════════════════════════════════════════
// §HANDLER
// ══════════════════════════════════════════════════════
export default {
  async fetch(request, env) {
    // ALWAYS first: CORS preflight
    if (request.method === 'OPTIONS')
      return new Response(null, { status: 204, headers: getCORS(request) });

    // ALWAYS second: missing-secret guard (before the auth check) — Step 8.
    // من غيره السر الغايب بيخلّي الفحص اللي بعده يقبل الحرفي "Bearer undefined".
    if (typeof env.WORKER_SECRET !== 'string' || !env.WORKER_SECRET.trim())
      return json({ ok: false, error: 'WORKER_SECRET غير مضبوط على الـ Worker', step: 'env' }, 500, request);

    // ALWAYS third: WORKER_SECRET check
    const auth = request.headers.get('Authorization');
    if (!auth || auth !== `Bearer ${env.WORKER_SECRET}`)
      return new Response(JSON.stringify({ error: 'Unauthorized' }), {
        status: 401, headers: getCORS(request),
      });

    const url    = new URL(request.url);
    const action = url.searchParams.get('action') || '';

    try {

      // ═══════════════════════════════════════════════════════════════
      // §AUTH — Universal D1 Auth
      // ═══════════════════════════════════════════════════════════════

      // ── check_employee — GET ──────────────────────────────────────
      if (action === 'check_employee') {
        const username = url.searchParams.get('username');
        if (!username) return json({ ok: false, error: 'username مطلوب' }, 400, request);
        const result = await checkEmployee(env.DB, username);
        return json({ ok: true, ...result }, 200, request);
      }

      // ── register_pin — POST (PIN in body — GET is FORBIDDEN) ──────
      if (action === 'register_pin') {
        if (request.method !== 'POST') return json({ error: 'POST required' }, 405, request);
        const { username, pin } = await request.json().catch(() => ({}));
        if (!username || !pin) return json({ ok: false, error: 'username و pin مطلوبان' }, 400, request);
        await registerPin(env.DB, username, pin);
        return json({ ok: true }, 200, request);
      }

      // ── verify_employee — POST (PIN in body — GET is FORBIDDEN) ───
      if (action === 'verify_employee') {
        if (request.method !== 'POST') return json({ error: 'POST required' }, 405, request);
        const { username, pin, appId } = await request.json().catch(() => ({}));
        if (!username || !pin) return json({ ok: false, error: 'username و pin مطلوبان' }, 400, request);

        const displayName = await verifyEmployee(env.DB, username, pin);
        if (!displayName) return json({ ok: false, error: 'PIN خطأ أو المستخدم غير موجود' }, 401, request);

        // الدخول نفسه نجح فعلاً — فشل D1 بعد كده يرجع كـ logged:false مش 500 (Step 5A ⑦)
        let logged = true;
        try {
          await writeLog(env.DB, {
            tool:     resolveAuthTool(appId),
            type:     'login',
            employee: username,
            notes:    `دخول: ${displayName}`,
          });
        } catch (e) {
          logged = false;
        }
        return json({ ok: true, displayName, logged }, 200, request);
      }

      // ── log_logout — GET ──────────────────────────────────────────
      if (action === 'log_logout') {
        const username = url.searchParams.get('username');
        const appId    = url.searchParams.get('appId');
        let logged = true;
        if (username) {
          try {
            await writeLog(env.DB, {
              tool:     resolveAuthTool(appId),
              type:     'logout',
              employee: username,
              notes:    `خروج: ${username.replace(/_/g, ' ')}`,
            });
          } catch (e) {
            logged = false;
          }
        }
        return json({ ok: true, logged }, 200, request);
      }

      // ── get_employees — GET (for HTML dropdown) ───────────────────
      if (action === 'get_employees') {
        const { results } = await env.DB.prepare(
          'SELECT username, display_name FROM employees WHERE is_active = 1 ORDER BY display_name'
        ).all();
        return json({ ok: true, employees: results }, 200, request);
      }

      // ═══════════════════════════════════════════════════════════════
      // §LOG-ENDPOINTS — get_logs / get_logs_count / get_logs_export (نفس الفلاتر بالظبط)
      // ═══════════════════════════════════════════════════════════════
      if (action === 'get_logs') {
        const p      = logParamsFrom(url, TOOL_NAME);
        // 🔴 parseInt('abc') → NaN وبيوصل لـ D1 كـ bind ويرجّع خطأ غامض — الحراسة إلزامية
        const limitRaw  = parseInt(url.searchParams.get('limit')  || '100', 10);
        const offsetRaw = parseInt(url.searchParams.get('offset') || '0',   10);
        const limit  = Number.isFinite(limitRaw)  ? Math.min(Math.max(limitRaw, 1), 100) : 100;
        const offset = Number.isFinite(offsetRaw) ? Math.max(offsetRaw, 0) : 0;
        const sortBy  = url.searchParams.get('sortBy');
        const sortDir = url.searchParams.get('sortDir');
        const entries = await getLogs(env.DB, { ...p, limit, offset, sortBy, sortDir });
        return json({ ok: true, entries }, 200, request);
      }

      if (action === 'get_logs_count') {
        const total = await getLogsCount(env.DB, logParamsFrom(url, TOOL_NAME));
        return json({ ok: true, total }, 200, request);
      }

      if (action === 'get_logs_export') {
        const p = logParamsFrom(url, TOOL_NAME);
        const [entries, total] = await Promise.all([
          getLogsExport(env.DB, p),
          getLogsCount(env.DB, p),          // العدّ الحقيقي جنب الصفوف
        ]);
        return json({ ok: true, entries, cap: LOG_EXPORT_MAX, total,
                      truncated: total > LOG_EXPORT_MAX }, 200, request);
      }

      // ═══════════════════════════════════════════════════════════════
      // §DIAG — فحص ذاتي **بدون أي كتابة**. ⚠️ ممنوع يرجّع قيمة أي سر: أسماء وأطوال بس.
      // الشكل المعتمد: مصفوفة [{ ok?, label, detail }] (worker-builder Step 5A ⑨)
      // ═══════════════════════════════════════════════════════════════
      if (action === 'diag') {
        const checks = [];
        for (const k of ['WORKER_SECRET', 'WP_STOCK_SORT_SECRET']) {
          const v = env[k];
          const ok = typeof v === 'string' && v.trim().length > 0;
          checks.push({ ok, label: k, detail: ok ? `مضبوط (${v.length} حرف)` : 'ناقص أو فاضي — ضِفه ثم Promote' });
        }
        checks.push({ ok: !!env.DB, label: 'DB (D1 binding)', detail: env.DB ? 'موجود' : 'ناقص — راجع [[d1_databases]] في wrangler.toml' });
        checks.push({ ok: !!String(env.WP_BASE_URL || '').trim(), label: 'WP_BASE_URL',
          detail: env.WP_BASE_URL || 'ناقص — راجع [vars] في wrangler.toml (مفيش fallback)' });
        checks.push(diagInfo('envKeys', Object.keys(env)));
        checks.push(diagInfo('Origin', request.headers.get('Origin') || '(بلا)'));
        checks.push(diagInfo('WORKER_VERSION', WORKER_VERSION));

        checks.push(await diagCheck('D1 logs', async () => {
          const r = await env.DB.prepare('SELECT COUNT(*) AS n FROM logs WHERE tool = ?').bind(TOOL_NAME).first();
          return `متصل — ${r?.n ?? 0} صف للأداة دي`;
        }));

        // وصول للموقع بنداء خفيف (overview?light=1 — من غير استعلامات الكاتيجوريز) — نداء واحد بس
        try {
          const ov = await wpCall(env, 'GET', 'overview', { query: { light: '1' } });
          checks.push({ ok: true, label: 'WordPress stock-sort', detail: `شغّال — السنيپت v${ov.snippet_version}` });
          checks.push(diagInfo('المفتاح العام', ov.global_enabled ? 'مفتوح' : 'مقفول'));
          checks.push({
            ok: !ov.cron_disabled,
            label: 'WP-Cron',
            detail: ov.cron_disabled
              ? 'DISABLE_WP_CRON مفعّل على الاستضافة — الإعادة الدورية ماتشتغلش من غير Cron حقيقي على السيرفر'
              : `شغّال — الدورة الجاية ${ov.next_cron || '؟'}`,
          });
        } catch (e) {
          const detail = e instanceof RateLimitError ? '429 — سقف الاستضافة (استنى ~دقيقتين وأعد الفحص)' : e.message;
          checks.push({ ok: false, label: 'WordPress stock-sort', detail });
        }

        return json({ ok: checks.every(c => c.ok !== false), checks }, 200, request);
      }

      // ── §VERSION — الإثبات إن الـ Worker الجديد اتنشر فعلاً (الواجهة بتقارنه بـ MIN_WORKER_VERSION) ──
      if (action === 'get_config' || action === 'version') {
        return json({
          ok: true,
          tool: TOOL_NAME,
          version: WORKER_VERSION,
          WORKER_VERSION,
          logExportMax: LOG_EXPORT_MAX,
          recalcBatch: WP_RECALC_BATCH,
        }, 200, request);
      }

      // ═══════════════════════════════════════════════════════════════
      // §STOCK-SORT — نداء واحد للموقع لكل action (woocommerce-sync-helper Step 3.5 قاعدة ٢)
      // القراءات (overview / preview / drift) مابتتسجّلش — مفيش أثر خارجي.
      // ═══════════════════════════════════════════════════════════════

      // ── get_overview — GET ───────────────────────────────────────
      if (action === 'get_overview') {
        try {
          const data = await wpCall(env, 'GET', 'overview');
          return json(data, 200, request);
        } catch (e) { return wpErrorResponse(e, request); }
      }

      // ── get_preview — GET ?term_id= ──────────────────────────────
      if (action === 'get_preview') {
        const termId = Number(url.searchParams.get('term_id'));
        if (!Number.isInteger(termId) || termId <= 0)
          return json({ ok: false, error: 'term_id لازم يكون رقم صحيح موجب' }, 400, request);
        try {
          const data = await wpCall(env, 'GET', 'preview', { query: { term_id: String(termId) } });
          return json(data, 200, request);
        } catch (e) { return wpErrorResponse(e, request); }
      }

      // ── get_drift — GET ──────────────────────────────────────────
      if (action === 'get_drift') {
        try {
          const data = await wpCall(env, 'GET', 'drift');
          return json(data, 200, request);
        } catch (e) { return wpErrorResponse(e, request); }
      }

      // ── set_category — POST { term_id, enabled, employee } ───────
      if (action === 'set_category') {
        if (request.method !== 'POST') return json({ error: 'POST required' }, 405, request);
        const b = await request.json().catch(() => ({}));
        const termId   = Number(b.term_id);
        const employee = cleanEmployee(b.employee);
        if (!Number.isInteger(termId) || termId <= 0 || typeof b.enabled !== 'boolean' || !employee) {
          const logged = await safeWriteLog(env.DB, {
            tool: TOOL_NAME, type: 'rejected', employee,
            notes: 'set_category: مدخل مرفوض (term_id / enabled / employee)',
            extra: { result: 'rejected', stage: 'preflight', action: 'set_category' },
          });
          return json({ ok: false, error: 'term_id (رقم صحيح) و enabled (true/false) والموظف مطلوبين', logged }, 400, request);
        }
        try {
          const wp = await wpCall(env, 'POST', 'settings', { body: { term_id: termId, enabled: b.enabled, employee } });
          const logged = await safeWriteLog(env.DB, {
            tool: TOOL_NAME, type: 'category_toggle', employee,
            notes: wp.already
              ? `الكاتيجوري ${wp.slug} كانت ${b.enabled ? 'مفعّلة' : 'مقفولة'} أصلًا`
              : `${b.enabled ? 'تفعيل' : 'قفل'} الترتيب بالمخزون: ${wp.slug}`,
            valueBefore: String(wp.before), valueAfter: String(wp.after),
            extra: { result: wp.already ? 'already' : 'success', stage: 'write',
                     term_id: termId, slug: wp.slug, before: wp.before, after: wp.after },
          });
          return json({ ok: true, already: !!wp.already, term_id: termId, slug: wp.slug,
                        before: wp.before, after: wp.after, logged }, 200, request);
        } catch (e) {
          const r = wpFailureResult(e);
          await safeWriteLog(env.DB, {
            tool: TOOL_NAME, type: 'category_toggle', employee,
            notes: `فشل تغيير الكاتيجوري ${termId}: ${String(e.message).slice(0, 160)}`,
            extra: { result: r.result, stage: r.stage, term_id: termId, after: b.enabled, error: String(e.message).slice(0, 200) },
          });
          return wpErrorResponse(e, request);
        }
      }

      // ── set_global — POST { enabled, employee } ──────────────────
      if (action === 'set_global') {
        if (request.method !== 'POST') return json({ error: 'POST required' }, 405, request);
        const b = await request.json().catch(() => ({}));
        const employee = cleanEmployee(b.employee);
        if (typeof b.enabled !== 'boolean' || !employee) {
          const logged = await safeWriteLog(env.DB, {
            tool: TOOL_NAME, type: 'rejected', employee,
            notes: 'set_global: مدخل مرفوض (enabled / employee)',
            extra: { result: 'rejected', stage: 'preflight', action: 'set_global' },
          });
          return json({ ok: false, error: 'enabled (true/false) والموظف مطلوبين', logged }, 400, request);
        }
        try {
          const wp = await wpCall(env, 'POST', 'global', { body: { enabled: b.enabled, employee } });
          const logged = await safeWriteLog(env.DB, {
            tool: TOOL_NAME, type: 'global_toggle', employee,
            notes: wp.already
              ? `المفتاح العام كان ${b.enabled ? 'مفتوح' : 'مقفول'} أصلًا`
              : `${b.enabled ? 'فتح' : 'قفل'} المفتاح العام للترتيب بالمخزون`,
            valueBefore: String(wp.before), valueAfter: String(wp.after),
            extra: { result: wp.already ? 'already' : 'success', stage: 'write', before: wp.before, after: wp.after },
          });
          return json({ ok: true, already: !!wp.already, before: wp.before, after: wp.after, logged }, 200, request);
        } catch (e) {
          // 409 من السنيپت = فيه فروقات أو منتجات بلا رقم → رفض مش فشل (مايتفتحش على أرقام ناقصة)
          if (e instanceof WpHttpError && e.status === 409) {
            const logged = await safeWriteLog(env.DB, {
              tool: TOOL_NAME, type: 'global_toggle', employee,
              notes: `اترفض فتح المفتاح العام — فروقات: ${e.body?.drift_count ?? '؟'} · بلا رقم: ${e.body?.missing_count ?? '؟'}`,
              extra: { result: 'rejected', stage: 'preflight', after: b.enabled,
                       drift_count: e.body?.drift_count ?? null, missing_count: e.body?.missing_count ?? null },
            });
            return json({ ok: false, rejected: true, error: e.body?.error || e.message,
                          drift_count: e.body?.drift_count ?? null, missing_count: e.body?.missing_count ?? null, logged }, 409, request);
          }
          const r = wpFailureResult(e);
          await safeWriteLog(env.DB, {
            tool: TOOL_NAME, type: 'global_toggle', employee,
            notes: `فشل تغيير المفتاح العام: ${String(e.message).slice(0, 160)}`,
            extra: { result: r.result, stage: r.stage, after: b.enabled, error: String(e.message).slice(0, 200) },
          });
          return wpErrorResponse(e, request);
        }
      }

      // ── recalc_batch — POST { offset, employee, batches? } — دفعة واحدة لكل نداء ──
      // الواجهة هي اللي بتلف على الدفعات **بالتتابع** (≈٣ نداءات لـ 271 منتج). لوج عند done بس.
      if (action === 'recalc_batch') {
        if (request.method !== 'POST') return json({ error: 'POST required' }, 405, request);
        const b = await request.json().catch(() => ({}));
        const employee = cleanEmployee(b.employee);
        const offset = b.offset === undefined ? 0 : Number(b.offset);
        if (!Number.isInteger(offset) || offset < 0 || !employee) {
          const logged = await safeWriteLog(env.DB, {
            tool: TOOL_NAME, type: 'rejected', employee,
            notes: 'recalc_batch: مدخل مرفوض (offset / employee)',
            extra: { result: 'rejected', stage: 'preflight', action: 'recalc_batch' },
          });
          return json({ ok: false, error: 'offset (رقم صحيح ≥ 0) والموظف مطلوبين', logged }, 400, request);
        }
        const batches = Number.isInteger(b.batches) && b.batches > 0 ? b.batches : null;
        try {
          const wp = await wpCall(env, 'POST', 'recalc', { body: { offset, limit: WP_RECALC_BATCH } });
          let logged = null;
          if (wp.done) {
            logged = await safeWriteLog(env.DB, {
              tool: TOOL_NAME, type: 'recalc_all', employee,
              notes: `إعادة حساب كاملة: ${wp.run_processed ?? wp.processed} منتج · اتغيّر ${wp.run_changed ?? wp.changed}`,
              extra: { result: 'success', stage: 'write',
                       processed: wp.run_processed ?? wp.processed, changed: wp.run_changed ?? wp.changed, batches },
            });
          }
          return json({ ok: true, processed: wp.processed, changed: wp.changed, next_offset: wp.next_offset,
                        done: !!wp.done, total: wp.total, run_processed: wp.run_processed, run_changed: wp.run_changed,
                        ...(logged === null ? {} : { logged }) }, 200, request);
        } catch (e) {
          // فشل نهائي جوه لفة بتتسجّل (مش كل دفعة نجحت) — 429/عطل لحظي بيرجع للواجهة تكمّل من نفس offset
          if (!(e instanceof RateLimitError) && !(e instanceof WpUnavailableError)) {
            const r = wpFailureResult(e);
            await safeWriteLog(env.DB, {
              tool: TOOL_NAME, type: 'recalc_all', employee,
              notes: `فشل إعادة الحساب عند offset ${offset}: ${String(e.message).slice(0, 160)}`,
              extra: { result: r.result, stage: r.stage, offset, error: String(e.message).slice(0, 200) },
            });
          }
          return wpErrorResponse(e, request);
        }
      }

      return json({ error: 'Unknown action' }, 404, request);
    } catch (err) {
      console.error(err);
      return json({ ok: false, error: err.message }, 500, request);
    }
  },
};
