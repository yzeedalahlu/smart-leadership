/* =====================================================================
   المنصة الموحدة · الاتصال بقاعدة البيانات (Supabase RPC عبر Fetch)
   ---------------------------------------------------------------------
   لا مكتبات: طلب POST واحد لكل دالة إلى  <URL>/rest/v1/rpc/<fn>
   بالمفتاح العام في ترويسة apikey. رمز الرحلة السري يُرسل في جسم الطلب
   فقط: لا في الرابط، ولا في الترويسات، ولا يُطبع في Console.
   الدوال المستخدمة (كما في supabase/001_initial_schema.sql):
     sl_start(p_track, p_name)                   ← { token, ...الحالة }
     sl_get(p_token)                             ← الحالة
     sl_update_setup(p_token, p_track, p_name)   ← الحالة
     sl_submit_pre(p_token, p_answers)           ← الحالة
     sl_acknowledge(p_token)                     ← الحالة
     sl_submit_post(p_token, p_answers)          ← الحالة
     sl_verify_certificate(p_ref)                ← { found, status, track, issued_on } (صفحة التحقق)
   الشهادة الرسمية لا تُصدر من المتصفح مباشرة: يطلبها certificate() من دالة
   الخادم certificate-pdf (برمز الرحلة في الجسم فقط)، فتتحقق القاعدة من
   الإتمام وتولّد الخادم ملف PDF الموقّع ثم تعتمد الإصدار.
   كل خطأ يتحول إلى كائن { kind, code } ورسالة عربية من messageOf؛
   ولا تُعرض رسائل PostgreSQL التقنية للمستفيدة.
   ===================================================================== */
(function (SL) {
 'use strict';
 const DEFAULT_TIMEOUT = 15000;

 function cfg() {
  const c = window.SL_CONFIG || {};
  const url = String(c.SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const key = String(c.SUPABASE_PUBLISHABLE_KEY || '').trim();
  return { url, key, timeout: Number(c.TIMEOUT_MS) > 0 ? Number(c.TIMEOUT_MS) : DEFAULT_TIMEOUT };
 }
 // مفتاح سري؟ (sb_secret_… أو JWT دوره service_role): يُرفض ولا يُستخدم إطلاقًا
 function isSecret(key) {
  if (/^sb_secret_/i.test(key)) return true;
  const p = key.split('.');
  if (p.length === 3) {
   try {
    const claims = JSON.parse(atob(p[1].replace(/-/g, '+').replace(/_/g, '/')));
    return claims && claims.role !== 'anon';
   } catch (e) { return true; }
  }
  return false;
 }
 function status() {
  const { url, key } = cfg();
  if (!url || !key) return 'missing';
  if (isSecret(key)) return 'secret';
  // https لمشروع Supabase، أو http لخادم محلي على هذا الجهاز (للتطوير والاختبار فقط)
  if (!/^https:\/\/[a-z0-9-]+(\.[a-z0-9-]+)+$/i.test(url) && !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(url)) return 'invalid';
  return 'ok';
 }
 let warned = false;
 const configured = () => {
  const s = status();
  if (s === 'secret' && !warned) { warned = true; console.warn('SL: المفتاح في config.js سري ولن يُستخدم. ضعي المفتاح المنشور (publishable) فقط.'); }
  return s === 'ok';
 };

 class ApiError extends Error {
  constructor(kind, code, status) { super(kind + (code ? ':' + code : '')); this.kind = kind; this.code = code || ''; this.status = status || 0; }
 }

 async function call(fn, args) {
  if (!configured()) throw new ApiError('config', status());
  if (typeof navigator !== 'undefined' && navigator.onLine === false) throw new ApiError('offline');
  const { url, key, timeout } = cfg();
  const headers = { 'Content-Type': 'application/json', 'apikey': key };
  // المفتاح القديم (JWT) يُرسل أيضًا في Authorization؛ المفتاح المنشور الجديد في apikey وحده
  if (key.split('.').length === 3) headers.Authorization = 'Bearer ' + key;
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeout);
  let res;
  try {
   res = await fetch(`${url}/rest/v1/rpc/${fn}`, { method: 'POST', headers, body: JSON.stringify(args), signal: ctl.signal, cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer' });
  } catch (e) {
   throw new ApiError(ctl.signal.aborted ? 'timeout' : 'network');
  } finally { clearTimeout(timer); }
  let body = null;
  try { body = await res.json(); } catch (e) { /* استجابة غير JSON */ }
  if (res.ok && body && typeof body === 'object') return body;
  // أخطاء الدوال: الرسالة رمز ثابت مثل SL:invalid_token. ما عداه خطأ خادم عام
  const msg = body && typeof body.message === 'string' ? body.message : '';
  const code = /^SL:[a-z_]+$/.test(msg) ? msg.slice(3) : '';
  throw new ApiError(code ? 'rule' : (res.status === 401 || res.status === 403 ? 'auth' : 'server'), code || String(body && body.code || ''), res.status);
 }

 /* دالة الخادم certificate-pdf: تعيد ملف PDF والرقم المرجعي وتاريخ الإصدار */
 function certUrl() {
  const c = window.SL_CONFIG || {}, own = String(c.CERTIFICATE_URL || '').trim();
  if (own) return /^https:\/\//.test(own) || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?\//.test(own + '/') ? own : '';
  const { url } = cfg();
  return url ? url + '/functions/v1/certificate-pdf' : '';
 }
 async function certificate(token) {
  if (!configured()) throw new ApiError('config', status());
  if (typeof navigator !== 'undefined' && navigator.onLine === false) throw new ApiError('offline');
  const endpoint = certUrl(); if (!endpoint) throw new ApiError('config', 'certificate');
  const { key } = cfg();
  const headers = { 'Content-Type': 'application/json', 'apikey': key };
  if (key.split('.').length === 3) headers.Authorization = 'Bearer ' + key;
  const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 45000);
  let res;
  try {
   res = await fetch(endpoint, { method: 'POST', headers, body: JSON.stringify({ token }), signal: ctl.signal, cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer' });
   if (res.ok && (res.headers.get('content-type') || '').includes('application/pdf')) {
    const blob = await res.blob();
    const ref = res.headers.get('X-SL-Ref') || '', issued = res.headers.get('X-SL-Issued') || '';
    if (blob.size < 1000 || !/^SL-\d{4}-[0-9A-Z]{4}-[0-9A-Z]{4}$/.test(ref)) throw new ApiError('cert', 'generation_failed', res.status);
    return { blob, ref, issued };
   }
  } catch (e) {
   if (e instanceof ApiError) throw e;
   throw new ApiError(ctl.signal.aborted ? 'timeout' : 'network');
  } finally { clearTimeout(timer); }
  let body = null; try { body = await res.json(); } catch (e) { /* */ }
  const code = body && typeof body.error === 'string' && /^[a-z_]+$/.test(body.error) ? body.error : '';
  throw new ApiError('cert', code || (res.status >= 500 ? 'unavailable' : 'unknown'), res.status);
 }

 const MSG = {
  // الاتصال
  offline: 'لا يوجد اتصال بالإنترنت الآن. تحققي من الاتصال ثم حاولي مرة أخرى. إجاباتكِ محفوظة على هذا الجهاز.',
  network: 'تعذّر الوصول إلى المنصة. تحققي من الاتصال ثم حاولي مرة أخرى. إجاباتكِ محفوظة على هذا الجهاز.',
  timeout: 'استغرق الاتصال وقتًا أطول من المعتاد. حاولي مرة أخرى بعد لحظات. إجاباتكِ محفوظة على هذا الجهاز.',
  server: 'حدث خلل مؤقت في الخادم. حاولي مرة أخرى بعد قليل.',
  auth: 'تعذّر الاتصال بقاعدة البيانات بسبب إعدادات الاتصال. يُرجى إبلاغ إدارة المدرسة.',
  config: 'الرحلة المعرفية غير متاحة حاليًا لأن الاتصال بقاعدة البيانات لم يُضبط بعد. يمكنكِ تصفح الكتيب بحرية.',
  // قواعد الخادم
  busy: 'المنصة مزدحمة الآن ببدء رحلات كثيرة في الوقت نفسه. انتظري دقيقة ثم حاولي مرة أخرى.',
  invalid_token: 'تعذّر العثور على رحلتكِ المحفوظة في هذا المتصفح. يمكنكِ بدء رحلة جديدة.',
  invalid_name: 'تحققي من الاسم: اكتبيه بالحروف، من كلمتين على الأقل، دون أرقام أو رموز.',
  invalid_track: 'اختاري مسارًا من المسارات الأربعة.',
  invalid_answers: 'تعذّر قبول الإجابات. أجيبي عن الأسئلة الستة ثم حاولي مرة أخرى.',
  track_locked: 'لا يمكن تغيير المسار بعد اعتماد القياس القبلي.',
  name_locked: 'لا يمكن تعديل الاسم بعد صدور الشهادة. تواصلي مع إدارة المدرسة.',
  pre_already_submitted: 'سبق اعتماد القياس القبلي لهذه الرحلة، وتُعرض لكِ الإجابات المعتمدة.',
  post_already_submitted: 'سبق اعتماد القياس البعدي لهذه الرحلة، وتُعرض لكِ النتيجة المعتمدة.',
  pre_required: 'اعتمدي القياس القبلي أولًا.',
  ack_required: 'أكّدي الإقرار بالاطلاع قبل الانتقال إلى القياس البعدي.',
  generic: 'تعذّر إكمال الطلب. حاولي مرة أخرى.'
 };
 function messageOf(err) {
  if (!err) return MSG.generic;
  if (err.kind === 'rule') return MSG[err.code] || MSG.generic;
  return MSG[err.kind] || MSG.generic;
 }

 SL.api = {
  configured, status, messageOf, ApiError,
  start: (track, name) => call('sl_start', { p_track: track, p_name: name }),
  get: token => call('sl_get', { p_token: token }),
  updateSetup: (token, track, name) => call('sl_update_setup', { p_token: token, p_track: track || null, p_name: name || null }),
  submit: (ph, token, answers) => call(ph === 'pre' ? 'sl_submit_pre' : 'sl_submit_post', { p_token: token, p_answers: answers }),
  acknowledge: token => call('sl_acknowledge', { p_token: token }),
  certificate,
  verify: ref => call('sl_verify_certificate', { p_ref: ref })
 };
})(window.SL = window.SL || {});
