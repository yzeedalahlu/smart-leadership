/* =====================================================================
   لوحة القيادة المدرسية · الدخول (Supabase Auth) والطلبات المصادَق عليها
   ---------------------------------------------------------------------
   بلا مكتبات: واجهة Supabase Auth (GoTrue) عبر fetch، بالمفتاح المنشور فقط.
   - الدخول بالبريد وكلمة المرور، وتجديد الجلسة تلقائيًا قبل انتهائها،
     والخروج، واستعادة كلمة المرور برابط بريد ترسله Supabase نفسها.
   - لا تسجيل عام ولا إنشاء حسابات من اللوحة.
   - الصلاحية لا تُقرَّر هنا: قاعدة البيانات ترفض أي حساب غير مصرح له
     (sl_private.is_admin)، والواجهة تعرض الرفض فقط.
   - الجلسة في sessionStorage (تُمحى بإغلاق المتصفح أو الخروج)، ولا تُحفظ
     كلمة المرور أبدًا. لا مفاتيح سرية: SL.api.status يرفضها.
   ===================================================================== */
(function (SL) {
 'use strict';
 const A = SL.admin = SL.admin || {};
 const SKEY = 'sl-admin-session';
 const TIMEOUT = 15000;

 class AuthError extends Error { constructor(kind, code) { super(kind); this.kind = kind; this.code = code || ''; } }

 function cfg() {
  const c = window.SL_CONFIG || {};
  return { url: String(c.SUPABASE_URL || '').trim().replace(/\/+$/, ''), key: String(c.SUPABASE_PUBLISHABLE_KEY || '').trim(), timeout: Number(c.TIMEOUT_MS) > 0 ? Number(c.TIMEOUT_MS) : TIMEOUT };
 }
 const configured = () => SL.api && SL.api.status() === 'ok';

 let S = null;   // { access_token, refresh_token, expires_at, email }
 function load() { try { S = JSON.parse(sessionStorage.getItem(SKEY) || 'null'); } catch (e) { S = null; } return S; }
 function store(s) {
  S = s ? { access_token: s.access_token, refresh_token: s.refresh_token, expires_at: s.expires_at || Math.floor(Date.now() / 1000) + (s.expires_in || 3600), email: s.user && s.user.email || (S && S.email) || '' } : null;
  try { S ? sessionStorage.setItem(SKEY, JSON.stringify(S)) : sessionStorage.removeItem(SKEY); } catch (e) { /* التصفح الخاص */ }
 }

 async function http(path, o = {}) {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) throw new AuthError('offline');
  const { url, key, timeout } = cfg();
  const headers = Object.assign({ 'Content-Type': 'application/json', apikey: key }, o.token ? { Authorization: 'Bearer ' + o.token } : {});
  const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), timeout);
  let res;
  try { res = await fetch(url + path, { method: o.method || 'POST', headers, body: o.body ? JSON.stringify(o.body) : undefined, signal: ctl.signal, cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer' }); }
  catch (e) { throw new AuthError(ctl.signal.aborted ? 'timeout' : 'network'); }
  finally { clearTimeout(timer); }
  let body = null; try { body = res.status === 204 ? {} : await res.json(); } catch (e) { /* */ }
  return { ok: res.ok, status: res.status, body: body || {} };
 }
 const errCode = b => String(b.error_code || b.error || b.code || '');

 /* ---------- الدخول والخروج والاستعادة ---------- */
 async function signIn(email, password) {
  const r = await http('/auth/v1/token?grant_type=password', { body: { email, password } });
  if (r.ok && r.body.access_token) { store(r.body); return true; }
  const c = errCode(r.body);
  if (r.status === 429 || /rate|over_request/.test(c)) throw new AuthError('rate');
  if (/email_not_confirmed/.test(c)) throw new AuthError('unconfirmed');
  if (r.status === 400 || /invalid_credentials|invalid_grant/.test(c)) throw new AuthError('credentials');
  throw new AuthError('server');
 }
 async function refresh() {
  if (!S || !S.refresh_token) return false;
  let r;
  try { r = await http('/auth/v1/token?grant_type=refresh_token', { body: { refresh_token: S.refresh_token } }); }
  catch (e) { throw e; }
  if (r.ok && r.body.access_token) { store(r.body); return true; }
  store(null); return false;
 }
 async function signOut() {
  const t = S && S.access_token; store(null);
  if (t) { try { await http('/auth/v1/logout', { token: t }); } catch (e) { /* يكفي محو الجلسة محليًا */ } }
 }
 async function recover(email) {
  const back = location.origin + location.pathname;
  const r = await http('/auth/v1/recover?redirect_to=' + encodeURIComponent(back), { body: { email } });
  if (r.status === 429) throw new AuthError('rate');
  if (!r.ok) throw new AuthError('server');
  return true;   // الرد واحد دائمًا، ولا يكشف وجود الحساب من عدمه
 }
 /* رابط الاستعادة (أو دعوة الحساب) يعود إلى اللوحة بجلسة مؤقتة في الرابط (#access_token…&type=recovery|invite) */
 function takeRecovery() {
  const h = location.hash;
  if (!/access_token=/.test(h)) return null;
  const p = new URLSearchParams(h.slice(1));
  history.replaceState(null, '', location.pathname + location.search);   // إزالة الرمز من الرابط والسجل فورًا
  if (!['recovery', 'invite'].includes(p.get('type')) || !p.get('access_token')) return null;   // رابط الاستعادة أو دعوة الحساب
  return { access_token: p.get('access_token'), refresh_token: p.get('refresh_token'), expires_in: +p.get('expires_in') || 3600 };
 }
 async function setPassword(tmp, password) {
  const r = await http('/auth/v1/user', { method: 'PUT', token: tmp.access_token, body: { password } });
  if (r.ok) { try { await http('/auth/v1/logout', { token: tmp.access_token }); } catch (e) { /* */ } return true; }
  if (r.status === 401 || r.status === 403) throw new AuthError('expired');
  if (r.status === 422 || /weak_password|same_password/.test(errCode(r.body))) throw new AuthError(/same_password/.test(errCode(r.body)) ? 'same' : 'weak');
  throw new AuthError('server');
 }

 /* ---------- استدعاء دالة بجلسة المديرة، مع التجديد مرة واحدة عند الانتهاء ---------- */
 async function rpc(fn, args) {
  if (!S) throw new AuthError('expired');
  if (S.expires_at - 60 < Date.now() / 1000 && !(await refresh())) throw new AuthError('expired');
  let r = await http('/rest/v1/rpc/' + fn, { token: S.access_token, body: args });
  if (r.status === 401 && /PGRST30|JWT|jwt/.test(String(r.body.code) + String(r.body.message))) {
   if (!(await refresh())) throw new AuthError('expired');
   r = await http('/rest/v1/rpc/' + fn, { token: S.access_token, body: args });
  }
  if (r.ok) return r.body;
  const msg = String(r.body.message || '');
  if (msg === 'SL:forbidden' || r.status === 403) throw new AuthError('forbidden');
  if (r.status === 401) { store(null); throw new AuthError('expired'); }
  throw new AuthError('server');
 }

 const MSG = {
  credentials: 'البريد الإلكتروني أو كلمة المرور غير صحيحة. تحققي منهما ثم حاولي مرة أخرى.',
  unconfirmed: 'لم يُفعَّل هذا الحساب بعد. يُرجى التواصل مع المسؤول التقني.',
  rate: 'محاولات كثيرة في وقت قصير. انتظري دقيقة ثم حاولي مرة أخرى.',
  offline: 'لا يوجد اتصال بالإنترنت. تحققي من الاتصال ثم حاولي مرة أخرى.',
  network: 'تعذّر الوصول إلى الخادم. تحققي من الاتصال ثم حاولي مرة أخرى.',
  timeout: 'استغرق الاتصال وقتًا أطول من المعتاد. حاولي مرة أخرى بعد لحظات.',
  server: 'تعذّر الاتصال بقاعدة البيانات حاليًا. حاولي مرة أخرى بعد قليل.',
  expired: 'انتهت جلسة الدخول. سجّلي الدخول مرة أخرى للمتابعة.',
  forbidden: 'هذا الحساب غير مصرح له بالدخول إلى لوحة القيادة المدرسية.',
  weak: 'كلمة المرور قصيرة أو ضعيفة. اختاري كلمة مرور من 8 أحرف على الأقل.',
  same: 'كلمة المرور الجديدة مطابقة للقديمة. اختاري كلمة مرور مختلفة.',
  config: 'لم يُضبط الاتصال بقاعدة البيانات بعد. يُرجى التواصل مع المسؤول التقني.'
 };
 const message = e => MSG[e && e.kind] || MSG.server;

 A.auth = { configured, load, signIn, signOut, refresh, recover, takeRecovery, setPassword, rpc, message, AuthError, has: () => !!(S || load()), email: () => (S || load() || {}).email || '' };
})(window.SL = window.SL || {});
