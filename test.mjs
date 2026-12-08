// EcomModa — Stylebox Catalog Stock Sort · اختبارات الـ Worker
// skills: worker-builder v4.5.0 · woocommerce-sync-helper v2.3.0 — 08-12-2026
//
// التشغيل:  node test.mjs        (بلا أي تنصيب — مفيش dependencies خالص)
//
// بتشغّل `fetch` بتاع الـ Worker الحقيقي جوّه Node، بـ D1 مزيّف وشبكة مزيّفة.
// 🔴 حدود التغطية: مفيش أي نداء شبكة حقيقي (لا ووردبريس ولا D1). الاختبارات بتقول إن
// **منطق الـ Worker** صح (الحراسة · تصنيف ردود ووردبريس · اللوج) — مش إن السنيپت شغّال على الموقع.
//
// ⚠️ بننسخ index.js لملف .mjs مؤقّت بدل ما نستورده على طول: index.js فيه `export default` (ESM)
// والريبو مافيهوش package.json بقصد (إضافة {"type":"module"} ممكن تغيّر سلوك Workers Builds).

import { writeFileSync, readFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';

const tmp = mkdtempSync(join(tmpdir(), 'catalog-stock-sort-test-'));
const workerPath = join(tmp, 'worker.mjs');
writeFileSync(workerPath, readFileSync(new URL('./index.js', import.meta.url)));
const worker = (await import(pathToFileURL(workerPath).href)).default;
process.on('exit', () => rmSync(tmp, { recursive: true, force: true }));

// ══════════════════════════════════════════════════════
// §HARNESS
// ══════════════════════════════════════════════════════
function makeDB() {
  const logs = [];
  const alerts = [];
  const db = {
    logs, alerts,
    prepare(sql) {
      return {
        bind(...args) {
          return {
            async run() {
              if (/INSERT INTO logs/i.test(sql)) {
                const [timestamp, tool, type, employee, , orderName, , , , valueBefore, valueAfter, notes, extra] = args;
                logs.push({ timestamp, tool, type, employee, orderName, valueBefore, valueAfter, notes, extra: extra ? JSON.parse(extra) : null });
              } else if (/INSERT INTO log_value_alerts/i.test(sql)) {
                alerts.push({ tool: args[1], type: args[2] });
              }
              return { success: true };
            },
            async first() {
              if (/SELECT COUNT\(\*\) AS n FROM logs/i.test(sql)) return { n: logs.length };
              if (/SELECT COUNT\(\*\) as total/i.test(sql)) return { total: logs.length };
              return null;
            },
            async all() { return { results: [] }; },
          };
        },
      };
    },
  };
  return db;
}

const SECRET = 'worker-secret-test';
const WPSECRET = 'wp-secret-test';
const baseEnv = (db) => ({ WORKER_SECRET: SECRET, WP_STOCK_SORT_SECRET: WPSECRET, WP_BASE_URL: 'https://stylebox.online', DB: db });

const realFetch = globalThis.fetch;
let wpCalls = [];
function mockWP(handler) {
  wpCalls = [];
  globalThis.fetch = async (url, init = {}) => {
    wpCalls.push({ url: String(url), method: init.method || 'GET', headers: init.headers || {}, body: init.body ? JSON.parse(init.body) : null });
    return handler(String(url), init);
  };
}
const wpJson = (obj, status = 200, headers = {}) =>
  new Response(JSON.stringify(obj), { status, headers: { 'Content-Type': 'application/json', ...headers } });

async function call(env, action, { method = 'GET', body = null, params = {}, secret = SECRET, origin = 'https://ecommoda-dev.github.io' } = {}) {
  const qs = new URLSearchParams({ action, ...params });
  const req = new Request(`https://w.example/?${qs}`, {
    method,
    headers: { ...(secret === null ? {} : { Authorization: `Bearer ${secret}` }), Origin: origin, ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const res = await worker.fetch(req, env);
  let data = null;
  try { data = await res.json(); } catch { /* */ }
  return { status: res.status, data, res };
}

let passed = 0, failed = 0;
const failures = [];
async function test(name, fn) {
  try { await fn(); passed++; console.log(`  ✓ ${name}`); }
  catch (e) { failed++; failures.push(name); console.log(`  ✗ ${name}\n      ${e.message}`); }
  finally { globalThis.fetch = realFetch; }
}

// ══════════════════════════════════════════════════════
console.log('\n§AUTH · CORS · الحراسة');
// ══════════════════════════════════════════════════════
await test('OPTIONS preflight = 204 + CORS صارم', async () => {
  const res = await worker.fetch(new Request('https://w.example/', { method: 'OPTIONS', headers: { Origin: 'https://evil.example' } }), baseEnv(makeDB()));
  assert.equal(res.status, 204);
  assert.equal(res.headers.get('Access-Control-Allow-Origin'), 'https://ecommoda-dev.github.io');
});

await test('بدون Authorization = 401', async () => {
  const r = await call(baseEnv(makeDB()), 'get_config', { secret: null });
  assert.equal(r.status, 401);
});

await test('WORKER_SECRET غايب = 500 مش "Bearer undefined" بيعدّي', async () => {
  const env = baseEnv(makeDB()); delete env.WORKER_SECRET;
  const r = await call(env, 'get_config', { secret: 'undefined' });
  assert.equal(r.status, 500);
  assert.equal(r.data.step, 'env');
});

await test('get_config بيرجّع version (الواجهة بتقراه) و WORKER_VERSION', async () => {
  const r = await call(baseEnv(makeDB()), 'get_config');
  assert.equal(r.status, 200);
  assert.match(r.data.version, /^\d+\.\d+\.\d+$/);
  assert.equal(r.data.WORKER_VERSION, r.data.version);
});

await test('action مجهول = 404', async () => {
  const r = await call(baseEnv(makeDB()), 'nope');
  assert.equal(r.status, 404);
});

// ══════════════════════════════════════════════════════
console.log('\n§WORDPRESS — تصنيف الردود');
// ══════════════════════════════════════════════════════
await test('get_overview: بيبعت السر بهيدر X-EcomModa-Secret ويمرّر الرد', async () => {
  mockWP(() => wpJson({ ok: true, global_enabled: false, categories: [] }));
  const r = await call(baseEnv(makeDB()), 'get_overview');
  assert.equal(r.status, 200);
  assert.equal(r.data.global_enabled, false);
  assert.equal(wpCalls.length, 1);
  assert.equal(wpCalls[0].headers['X-EcomModa-Secret'], WPSECRET);
  assert.match(wpCalls[0].url, /^https:\/\/stylebox\.online\/wp-json\/ecommoda\/v1\/stock-sort\/overview$/);
});

await test('429 بجسم فاضي = rateLimited (circuit breaker) مش خطأ عادي', async () => {
  mockWP(() => new Response('', { status: 429 }));
  const r = await call(baseEnv(makeDB()), 'get_overview');
  assert.equal(r.status, 429);
  assert.equal(r.data.rateLimited, true);
});

await test('429 بجسم JSON = خطأ عادي (مش rateLimited)', async () => {
  mockWP(() => wpJson({ code: 'something', message: 'plugin says no' }, 429));
  const r = await call(baseEnv(makeDB()), 'get_overview');
  assert.notEqual(r.data.rateLimited, true);
  assert.equal(r.data.ok, false);
});

await test('525 = wpUnavailable', async () => {
  mockWP(() => new Response('ssl handshake failed', { status: 525 }));
  const r = await call(baseEnv(makeDB()), 'get_overview');
  assert.equal(r.status, 503);
  assert.equal(r.data.wpUnavailable, true);
});

await test('فشل شبكة/timeout = wpUnavailable', async () => {
  mockWP(() => { throw new Error('connection reset'); });
  const r = await call(baseEnv(makeDB()), 'get_overview');
  assert.equal(r.status, 503);
  assert.equal(r.data.wpUnavailable, true);
});

await test('500 مش بيتعامل كعطل لحظي (فشل حقيقي)', async () => {
  mockWP(() => wpJson({ ok: false, error: 'boom' }, 500));
  const r = await call(baseEnv(makeDB()), 'get_overview');
  assert.notEqual(r.data.wpUnavailable, true);
  assert.equal(r.data.ok, false);
});

await test('404 rest_no_route = رسالة إن السنيپت لسه ما اتلصقش', async () => {
  mockWP(() => wpJson({ code: 'rest_no_route', message: 'No route' }, 404));
  const r = await call(baseEnv(makeDB()), 'get_overview');
  assert.match(r.data.error, /السنيپت لسه ما اتلصقش/);
});

await test('503 ec_secret_not_configured = رسالة السر placeholder (مش wpUnavailable)', async () => {
  mockWP(() => wpJson({ code: 'ec_secret_not_configured', message: 'x' }, 503));
  const r = await call(baseEnv(makeDB()), 'get_overview');
  assert.notEqual(r.data.wpUnavailable, true);
  assert.match(r.data.error, /placeholder/);
});

await test('401 من ووردبريس = السر مرفوض', async () => {
  mockWP(() => wpJson({ code: 'ec_unauthorized', message: 'Unauthorized' }, 401));
  const r = await call(baseEnv(makeDB()), 'get_overview');
  assert.match(r.data.error, /مرفوض/);
});

await test('WP_BASE_URL غايب = خطأ صريح من غير نداء', async () => {
  mockWP(() => wpJson({ ok: true }));
  const env = baseEnv(makeDB()); delete env.WP_BASE_URL;
  const r = await call(env, 'get_overview');
  assert.equal(r.data.ok, false);
  assert.match(r.data.error, /WP_BASE_URL/);
  assert.equal(wpCalls.length, 0);
});

await test('رد مش JSON = فشل حقيقي', async () => {
  mockWP(() => new Response('<html>oops</html>', { status: 200 }));
  const r = await call(baseEnv(makeDB()), 'get_overview');
  assert.equal(r.data.ok, false);
  assert.match(r.data.error, /مش JSON/);
});

// ══════════════════════════════════════════════════════
console.log('\n§ACTIONS');
// ══════════════════════════════════════════════════════
await test('get_preview: term_id مش رقم = 400 من غير نداء', async () => {
  mockWP(() => wpJson({ ok: true }));
  const r = await call(baseEnv(makeDB()), 'get_preview', { params: { term_id: 'abc' } });
  assert.equal(r.status, 400);
  assert.equal(wpCalls.length, 0);
});

await test('get_preview: بيمرّر term_id', async () => {
  mockWP(() => wpJson({ ok: true, products: [], is_monotonic: true }));
  const r = await call(baseEnv(makeDB()), 'get_preview', { params: { term_id: '20' } });
  assert.equal(r.status, 200);
  assert.match(wpCalls[0].url, /preview\?term_id=20$/);
});

await test('set_category: نجاح = صف category_toggle · result success · before/after', async () => {
  const db = makeDB();
  mockWP(() => wpJson({ ok: true, already: false, term_id: 54, slug: 'promo-code-collection', before: true, after: false }));
  const r = await call(baseEnv(db), 'set_category', { method: 'POST', body: { term_id: 54, enabled: false, employee: 'ahmed' } });
  assert.equal(r.status, 200);
  assert.equal(r.data.ok, true);
  assert.equal(r.data.logged, true);
  assert.equal(db.logs.length, 1);
  assert.equal(db.logs[0].type, 'category_toggle');
  assert.equal(db.logs[0].extra.result, 'success');
  assert.equal(db.logs[0].extra.slug, 'promo-code-collection');
  assert.equal(db.logs[0].extra._unregistered, undefined);
  assert.equal(db.alerts.length, 0);
  assert.deepEqual(wpCalls[0].body, { term_id: 54, enabled: false, employee: 'ahmed' });
});

await test('set_category: already = result already (مش نجاح ولا فشل)', async () => {
  const db = makeDB();
  mockWP(() => wpJson({ ok: true, already: true, term_id: 54, slug: 'x', before: false, after: false }));
  const r = await call(baseEnv(db), 'set_category', { method: 'POST', body: { term_id: 54, enabled: false, employee: 'ahmed' } });
  assert.equal(r.data.already, true);
  assert.equal(db.logs[0].extra.result, 'already');
});

await test('set_category: مدخل غلط = rejected قبل أي نداء + لوج rejected', async () => {
  const db = makeDB();
  mockWP(() => wpJson({ ok: true }));
  const r = await call(baseEnv(db), 'set_category', { method: 'POST', body: { term_id: 'x', enabled: 'yes', employee: 'ahmed' } });
  assert.equal(r.status, 400);
  assert.equal(wpCalls.length, 0);
  assert.equal(db.logs[0].type, 'rejected');
  assert.equal(db.logs[0].extra.result, 'rejected');
});

await test('set_category: بدون موظف = rejected', async () => {
  const db = makeDB();
  mockWP(() => wpJson({ ok: true }));
  const r = await call(baseEnv(db), 'set_category', { method: 'POST', body: { term_id: 5, enabled: true } });
  assert.equal(r.status, 400);
  assert.equal(wpCalls.length, 0);
});

await test('set_category: GET مرفوض 405', async () => {
  const r = await call(baseEnv(makeDB()), 'set_category', { method: 'GET' });
  assert.equal(r.status, 405);
});

await test('set_category: 429 فاضي = لوج error + rateLimited للواجهة', async () => {
  const db = makeDB();
  mockWP(() => new Response('', { status: 429 }));
  const r = await call(baseEnv(db), 'set_category', { method: 'POST', body: { term_id: 5, enabled: true, employee: 'ahmed' } });
  assert.equal(r.status, 429);
  assert.equal(r.data.rateLimited, true);
  assert.equal(db.logs[0].type, 'category_toggle');
  assert.equal(db.logs[0].extra.result, 'error');
});

await test('set_global: فتح ناجح = global_toggle success', async () => {
  const db = makeDB();
  mockWP(() => wpJson({ ok: true, already: false, before: false, after: true }));
  const r = await call(baseEnv(db), 'set_global', { method: 'POST', body: { enabled: true, employee: 'ahmed' } });
  assert.equal(r.status, 200);
  assert.equal(db.logs[0].type, 'global_toggle');
  assert.equal(db.logs[0].extra.result, 'success');
  assert.equal(db.logs[0].extra.after, true);
});

await test('set_global: 409 من السنيپت = rejected (مش error) ومعاه drift_count و missing_count', async () => {
  const db = makeDB();
  mockWP(() => wpJson({ ok: false, code: 'ec_not_ready', error: 'مينفعش يتفتح', drift_count: 3, missing_count: 12 }, 409));
  const r = await call(baseEnv(db), 'set_global', { method: 'POST', body: { enabled: true, employee: 'ahmed' } });
  assert.equal(r.status, 409);
  assert.equal(r.data.rejected, true);
  assert.equal(r.data.drift_count, 3);
  assert.equal(r.data.missing_count, 12);
  assert.equal(db.logs[0].extra.result, 'rejected');
  assert.equal(db.logs[0].extra.stage, 'preflight');
  assert.equal(db.logs[0].extra.drift_count, 3);
});

await test('set_global: enabled مش boolean = rejected', async () => {
  const db = makeDB();
  mockWP(() => wpJson({ ok: true }));
  const r = await call(baseEnv(db), 'set_global', { method: 'POST', body: { enabled: 'true', employee: 'ahmed' } });
  assert.equal(r.status, 400);
  assert.equal(wpCalls.length, 0);
});

await test('recalc_batch: دفعة وسطى = من غير لوج', async () => {
  const db = makeDB();
  mockWP(() => wpJson({ ok: true, processed: 100, changed: 40, next_offset: 100, done: false, total: 271, run_processed: 100, run_changed: 40 }));
  const r = await call(baseEnv(db), 'recalc_batch', { method: 'POST', body: { offset: 0, employee: 'ahmed' } });
  assert.equal(r.status, 200);
  assert.equal(r.data.done, false);
  assert.equal(r.data.next_offset, 100);
  assert.equal(db.logs.length, 0);
  assert.deepEqual(wpCalls[0].body, { offset: 0, limit: 100 });
});

await test('recalc_batch: آخر دفعة (done) = لوج recalc_all واحد بالإجماليات', async () => {
  const db = makeDB();
  mockWP(() => wpJson({ ok: true, processed: 71, changed: 5, next_offset: 271, done: true, total: 271, run_processed: 271, run_changed: 120 }));
  const r = await call(baseEnv(db), 'recalc_batch', { method: 'POST', body: { offset: 200, employee: 'ahmed', batches: 3 } });
  assert.equal(r.data.done, true);
  assert.equal(r.data.logged, true);
  assert.equal(db.logs.length, 1);
  assert.equal(db.logs[0].type, 'recalc_all');
  assert.equal(db.logs[0].extra.processed, 271);
  assert.equal(db.logs[0].extra.changed, 120);
  assert.equal(db.logs[0].extra.batches, 3);
});

await test('recalc_batch: 429 فاضي في النص = rateLimited من غير لوج (الواجهة تكمّل من نفس offset)', async () => {
  const db = makeDB();
  mockWP(() => new Response('', { status: 429 }));
  const r = await call(baseEnv(db), 'recalc_batch', { method: 'POST', body: { offset: 100, employee: 'ahmed' } });
  assert.equal(r.status, 429);
  assert.equal(r.data.rateLimited, true);
  assert.equal(db.logs.length, 0);
});

await test('recalc_batch: offset سالب = rejected', async () => {
  const db = makeDB();
  mockWP(() => wpJson({ ok: true }));
  const r = await call(baseEnv(db), 'recalc_batch', { method: 'POST', body: { offset: -5, employee: 'ahmed' } });
  assert.equal(r.status, 400);
  assert.equal(wpCalls.length, 0);
});

await test('recalc_batch: فشل حقيقي بيتسجّل recalc_all result rejected (رد 500 JSON من ووردبريس)', async () => {
  const db = makeDB();
  mockWP(() => wpJson({ ok: false, error: 'boom' }, 500));
  await call(baseEnv(db), 'recalc_batch', { method: 'POST', body: { offset: 0, employee: 'ahmed' } });
  assert.equal(db.logs[0].type, 'recalc_all');
  assert.equal(db.logs[0].extra.result, 'rejected'); // WpHttpError (رد JSON من ووردبريس) = رفض مش عطل شبكة
});

// ══════════════════════════════════════════════════════
console.log('\n§DIAG');
// ══════════════════════════════════════════════════════
await test('diag: مصفوفة checks، مفيش أي قيمة سر في الرد، نداء واحد خفيف للموقع', async () => {
  mockWP(() => wpJson({ ok: true, snippet_version: '1.0.0', global_enabled: false, cron_disabled: false, next_cron: '2026-12-08T20:00:00Z' }));
  const r = await call(baseEnv(makeDB()), 'diag');
  assert.equal(r.status, 200);
  assert.ok(Array.isArray(r.data.checks));
  assert.equal(r.data.ok, true);
  const text = JSON.stringify(r.data);
  assert.ok(!text.includes(SECRET) && !text.includes(WPSECRET), 'السر ظهر في diag!');
  assert.equal(wpCalls.length, 1);
  assert.match(wpCalls[0].url, /overview\?light=1$/);
});

await test('diag: سر WP ناقص = ok:false باسمه', async () => {
  mockWP(() => wpJson({ ok: true, snippet_version: '1.0.0', global_enabled: false, cron_disabled: false }));
  const env = baseEnv(makeDB()); delete env.WP_STOCK_SORT_SECRET;
  const r = await call(env, 'diag');
  assert.equal(r.data.ok, false);
  assert.ok(r.data.checks.some(c => c.label === 'WP_STOCK_SORT_SECRET' && c.ok === false));
});

await test('diag: DISABLE_WP_CRON مفعّل = تحذير ok:false', async () => {
  mockWP(() => wpJson({ ok: true, snippet_version: '1.0.0', global_enabled: false, cron_disabled: true }));
  const r = await call(baseEnv(makeDB()), 'diag');
  assert.ok(r.data.checks.some(c => c.label === 'WP-Cron' && c.ok === false));
});

await test('diag: 429 فاضي على الموقع = ok:false بسبب واضح', async () => {
  mockWP(() => new Response('', { status: 429 }));
  const r = await call(baseEnv(makeDB()), 'diag');
  assert.equal(r.data.ok, false);
  assert.ok(r.data.checks.some(c => c.label === 'WordPress stock-sort' && /429/.test(c.detail)));
});

// ══════════════════════════════════════════════════════
console.log('\n§LOG-REG');
// ══════════════════════════════════════════════════════
await test('كل type الأداة الرسمية مسجّلة في LOG_REGISTRY (مفيش _unregistered)', async () => {
  const db = makeDB();
  mockWP(() => wpJson({ ok: true, already: false, term_id: 5, slug: 's', before: true, after: false }));
  await call(baseEnv(db), 'set_category', { method: 'POST', body: { term_id: 5, enabled: false, employee: 'a' } });
  assert.equal(db.alerts.length, 0);
});

await test('log-values.json مطابق LOG_REGISTRY في الكود', async () => {
  const reg = JSON.parse(readFileSync(new URL('./log-values.json', import.meta.url), 'utf8'));
  const src = readFileSync(new URL('./index.js', import.meta.url), 'utf8');
  const block = src.match(/stylebox_catalog_stock_sort: new Set\(\[([\s\S]*?)\]\)/)[1];
  const inCode = [...block.matchAll(/'([^']+)'/g)].map(m => m[1]).sort();
  assert.deepEqual(inCode, Object.keys(reg.types).sort());
});

// ══════════════════════════════════════════════════════
console.log(`\n${passed} نجح · ${failed} فشل`);
if (failed) { console.log('الفاشلة:\n - ' + failures.join('\n - ')); process.exit(1); }
