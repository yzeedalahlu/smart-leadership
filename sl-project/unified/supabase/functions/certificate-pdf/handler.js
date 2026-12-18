// =====================================================================
// دالة الخادم certificate-pdf · إصدار الشهادة الرسمية الموقّعة وتنزيلها
// ---------------------------------------------------------------------
// POST { token }  ←  ملف PDF (A4 أفقي) مع الترويسات X-SL-Ref و X-SL-Issued
// 1) الحجز sl_certificate_reserve بمفتاح الخادم: يتحقق في القاعدة من إتمام
//    الرحلة وعدم الإلغاء، ويعيد الرقم المرجعي وتاريخ الإصدار نفسيهما عند
//    إعادة المحاولة (لا تكرار).
// 2) التوليد: الخلفية والخطوط المعتمدة (مع التحقق من بصماتها) والتوقيع من
//    مستودع خاص في Supabase Storage لا يصل إليه المتصفح.
// 3) الاعتماد sl_certificate_finalize بعد نجاح التوليد فقط؛ عند أي فشل تبقى
//    الشهادة «قيد الإصدار» ولا تُعد صادرة، وتعيد المستفيدة المحاولة.
// لا يُسجَّل الاسم ولا الرمز في السجلات، ولا تُحفظ ملفات PDF في أي مكان.
// =====================================================================
import { parseTTF } from './lib/ttf.js';
import { renderCertificate } from './lib/cert.js';
import { MANIFEST } from './manifest.js';

const TOKEN_RE = /^[A-Za-z0-9_-]{43}$/;
const TRACKS = new Set(['prin', 'teach', 'admin', 'stud']);
const cache = { assets: new Map(), signature: null, sigAt: 0 };

class Fail extends Error { constructor(status, code) { super(code); this.status = status; this.code = code; } }

function conf(env) {
  const url = String(env.SUPABASE_URL || '').replace(/\/+$/, '');
  const key = env.SL_SERVICE_KEY || env.SUPABASE_SERVICE_ROLE_KEY || '';
  const site = String(env.SITE_URL || '').replace(/\/+$/, '');
  const origins = String(env.ALLOWED_ORIGINS || site).split(',').map(s => s.trim().replace(/\/+$/, '')).filter(Boolean);
  const sig = String(env.SIGNATURE_OBJECT || 'sl-private/signature.png').replace(/^\/+/, '');
  return { url, key, site, origins, sig };
}
function keyHeaders(key) {
  const h = { apikey: key };
  if (key.split('.').length === 3) h.Authorization = 'Bearer ' + key;   // المفتاح القديم (JWT)
  return h;
}
function cors(origin, c) {
  const h = { Vary: 'Origin' };
  if (origin && c.origins.includes(origin)) {
    h['Access-Control-Allow-Origin'] = origin;
    h['Access-Control-Allow-Methods'] = 'POST, OPTIONS';
    h['Access-Control-Allow-Headers'] = 'content-type, apikey, authorization, x-client-info';
    h['Access-Control-Expose-Headers'] = 'X-SL-Ref, X-SL-Issued, X-SL-Status, Content-Disposition';
    h['Access-Control-Max-Age'] = '600';
  }
  return h;
}
const json = (status, body, extra) => new Response(JSON.stringify(body), { status, headers: Object.assign({ 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' }, extra) });

async function rpc(c, fn, args, fetchImpl) {
  let res;
  try {
    res = await fetchImpl(`${c.url}/rest/v1/rpc/${fn}`, { method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json' }, keyHeaders(c.key)), body: JSON.stringify(args) });
  } catch (e) { throw new Fail(503, 'unavailable'); }
  let body = null;
  try { body = await res.json(); } catch (e) { /* */ }
  if (res.ok) return body;
  const m = body && typeof body.message === 'string' ? body.message : '';
  const code = /^SL:[a-z_]+$/.test(m) ? m.slice(3) : '';
  if (code === 'invalid_token') throw new Fail(404, 'session');
  if (code === 'not_completed') throw new Fail(409, 'not_completed');
  if (code === 'certificate_revoked') throw new Fail(410, 'certificate_revoked');
  if (code) throw new Fail(409, code);
  throw new Fail(res.status === 401 || res.status === 403 ? 500 : 503, res.status === 401 || res.status === 403 ? 'not_configured' : 'unavailable');
}

async function sha256hex(bytes) {
  const d = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  return Array.from(d, b => b.toString(16).padStart(2, '0')).join('');
}
async function asset(c, path, fetchImpl, loadLocal) {
  if (cache.assets.has(path)) return cache.assets.get(path);
  const want = MANIFEST.files[path];
  if (!want) throw new Fail(500, 'generation_failed');
  let bytes;
  try {
    if (loadLocal) bytes = await loadLocal(path);
    else {
      const r = await fetchImpl(`${c.site}/assets/${path}`, { cache: 'no-store' });
      if (!r.ok) throw new Error('http ' + r.status);
      bytes = new Uint8Array(await r.arrayBuffer());
    }
  } catch (e) { throw new Fail(503, 'generation_failed'); }
  if (await sha256hex(bytes) !== want) { console.error('certificate-pdf: asset hash mismatch', path); throw new Fail(500, 'generation_failed'); }
  const v = path.endsWith('.ttf') ? parseTTF(bytes) : bytes;
  cache.assets.set(path, v);
  return v;
}
async function signature(c, fetchImpl) {
  if (cache.signature && Date.now() - cache.sigAt < 10 * 60 * 1000) return cache.signature;
  let r;
  try { r = await fetchImpl(`${c.url}/storage/v1/object/${c.sig}`, { headers: keyHeaders(c.key), cache: 'no-store' }); }
  catch (e) { throw new Fail(503, 'generation_failed'); }
  if (!r.ok) { console.error('certificate-pdf: signature object unavailable', r.status); throw new Fail(503, 'signature_unavailable'); }
  const b = new Uint8Array(await r.arrayBuffer());
  if (b.length > 2 * 1024 * 1024) throw new Fail(500, 'signature_unavailable');
  cache.signature = b; cache.sigAt = Date.now();
  return b;
}

// deps: { fetch, loadLocal, render } للاختبار المحلي فقط
export async function handle(req, env, deps = {}) {
  const c = conf(env), fetchImpl = deps.fetch || fetch;
  const origin = (req.headers.get('origin') || '').replace(/\/+$/, '');
  const ch = cors(origin, c);
  if (req.method === 'OPTIONS') return new Response(null, { status: origin && c.origins.includes(origin) ? 204 : 403, headers: ch });
  if (req.method !== 'POST') return json(405, { error: 'method_not_allowed' }, ch);
  if (origin && !c.origins.includes(origin)) return json(403, { error: 'origin_not_allowed' }, ch);
  if (!c.url || !c.key || (!c.site && !deps.loadLocal)) return json(500, { error: 'not_configured' }, ch);
  const len = Number(req.headers.get('content-length') || 0);
  if (len > 1024) return json(413, { error: 'too_large' }, ch);
  let token;
  try { token = (await req.json()).token; } catch (e) { return json(400, { error: 'bad_request' }, ch); }
  if (typeof token !== 'string' || !TOKEN_RE.test(token)) return json(400, { error: 'session' }, ch);

  try {
    const cert = await rpc(c, 'sl_certificate_reserve', { p_token: token }, fetchImpl);
    if (!cert || !TRACKS.has(cert.track) || !/^SL-\d{4}-[0-9A-Z]{4}-[0-9A-Z]{4}$/.test(cert.ref_no)) throw new Fail(500, 'generation_failed');
    const [bg, name, bold, regular, sig] = await Promise.all([
      asset(c, `cert/${cert.track}.jpg`, fetchImpl, deps.loadLocal),
      asset(c, 'fonts/pdf/ElMessiri-Bold.ttf', fetchImpl, deps.loadLocal),
      asset(c, 'fonts/pdf/Tajawal-Bold.ttf', fetchImpl, deps.loadLocal),
      asset(c, 'fonts/pdf/Tajawal-Regular.ttf', fetchImpl, deps.loadLocal),
      signature(c, fetchImpl)
    ]);
    let pdf;
    try {
      pdf = await (deps.render || renderCertificate)({ manifest: MANIFEST, background: bg, fonts: { name, bold, regular }, signature: sig,
        data: { name: cert.name, ref: cert.ref_no, completedAt: cert.completed_at, issuedAt: cert.issued_at } });
    } catch (e) { console.error('certificate-pdf: render failed', e && e.message); throw new Fail(500, 'generation_failed'); }
    if (!pdf || pdf.length < 1000) throw new Fail(500, 'generation_failed');
    // الاعتماد بعد نجاح التوليد فقط (مكرر الاعتماد لا يغير شيئًا)
    const fin = cert.status === 'valid' ? cert : await rpc(c, 'sl_certificate_finalize', { p_token: token, p_ref: cert.ref_no }, fetchImpl);
    if (!fin || fin.status !== 'valid') throw new Fail(503, 'generation_failed');
    return new Response(pdf, { status: 200, headers: Object.assign({
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="certificate-${cert.ref_no}.pdf"`,
      'Cache-Control': 'no-store, private',
      'X-Content-Type-Options': 'nosniff',
      'X-SL-Ref': cert.ref_no, 'X-SL-Issued': cert.issued_at, 'X-SL-Status': 'valid'
    }, ch) });
  } catch (e) {
    if (e instanceof Fail) return json(e.status, { error: e.code }, ch);
    console.error('certificate-pdf: unexpected', e && e.message);
    return json(500, { error: 'generation_failed' }, ch);
  }
}
