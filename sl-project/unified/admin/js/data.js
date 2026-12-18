/* =====================================================================
   لوحة القيادة المدرسية · طبقة البيانات
   الواجهة كلها تقرأ البيانات من هنا فقط: load() ← { rows, asOf, source }.
   الوضع يحدَّد مرة واحدة عند فتح اللوحة:
   - live : الاتصال مضبوط في ../js/config.js ← البيانات الفعلية من Supabase
            عبر الدالة sl_admin_dashboard (003)، بجلسة المديرة فقط.
            لا بيانات افتراضية إطلاقًا، حتى عند فشل الاتصال.
   - demo : الاتصال غير مضبوط و ?demo= في الرابط ← النموذج التجريبي (للتطوير
            والاختبار المحلي فقط؛ لا يظهر في النسخة الفعلية).
   - none : الاتصال غير مضبوط ولا ?demo= ← رسالة «لم يُضبط الاتصال».
   الجلب على دفعات (PAGE صف في كل طلب) بمؤشر ثابت حتى آخر صفحة، ثم تُحسب
   كل الإحصائيات من كامل البيانات، لا من صفحة واحدة. لا تخزين لأي نسخة.
   ===================================================================== */
(function (SL) {
 'use strict';
 const A = SL.admin = SL.admin || {};
 const MAX_PAGES = 200;   // حد أمان: 200 × 500 = 100 ألف مشاركة
 const scenario = () => {
  const m = /[?&]demo=(full|few|empty)\b/.exec(location.search);
  return m ? m[1] : null;
 };
 const mode = A.auth && A.auth.configured() ? 'live' : scenario() && A.demo ? 'demo' : 'none';   // النموذج التجريبي غير موجود في نسخة النشر
 const pageSize = () => Math.min(1000, Math.max(1, +window.SL_ADMIN_PAGE || 500));

 async function live(onProgress) {
  const rows = []; let asOf = null, cur = null, pages = 0;
  do {
   const r = await A.auth.rpc('sl_admin_dashboard', { p_limit: pageSize(), p_before_started: cur ? cur.started_at : null, p_before_id: cur ? cur.id : null });
   if (!r || !Array.isArray(r.rows)) throw new A.auth.AuthError('server');
   if (!asOf) asOf = r.as_of;
   rows.push(...r.rows);
   cur = r.next || null;
   if (onProgress) onProgress(rows.length);
  } while (cur && ++pages < MAX_PAGES);
  if (cur) throw new A.auth.AuthError('server');   // لم تكتمل البيانات: لا تُعرض أرقام ناقصة
  return { rows, asOf, source: 'live', scenario: null };
 }

 A.data = {
  mode,
  scenario,
  async load(onProgress) {
   if (mode === 'live') return live(onProgress);
   if (mode === 'demo') { const s = scenario(); return { rows: A.demo.build(s), asOf: A.demo.AS_OF, source: 'demo', scenario: s }; }
   throw new A.auth.AuthError('config');
  }
 };
})(window.SL = window.SL || {});
