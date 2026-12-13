/* =====================================================================
   المنصة الموحدة · جسر المحتوى
   يربط مصادر المحتوى المنقولة حرفيًا بنطاق SL دون نسخ نصوصها:
   - source/v3-content.js و source/v3-prompt-library.js: نسختان مطابقتان
     بالبايت لملفي الكتيب V3 (يعرّفان apps و roles و cover و about و PE
     و LIB_UI و REFS_PAGE و closing و ready و LIBRARY و REFS_DATE).
   - source/questions.js: نسخة مطابقة بالبايت لبنك الأسئلة (SL_QUESTIONS).
   التعديل الوحيد: العبارة التعريفية المعتمدة الجديدة تحل محل القديمة
   حيثما عُرضت داخل المنصة (الغلاف والكتيب)، دون المساس بملف المصدر.
   ===================================================================== */
(function (SL) {
 'use strict';
 const TAGLINE = 'مبادرة للتمكين القيادي باستخدام أدوات الذكاء الاصطناعي وتطبيقات منصة مدرستي';
 const C = SL.content;
 /* global apps, roles, cover, about, PE, LIB_UI, REFS_PAGE, closing, ready, LIBRARY, REFS_DATE */
 const cov = Object.assign({}, cover, { tagline: TAGLINE });
 C.initiative = { cover: cov, about };
 C.booklet = { apps, roles, ready, cover: cov, about, PE, LIB_UI, REFS_PAGE, closing, LIBRARY, REFS_DATE };
 C.questions = window.SL_QUESTIONS;
 // الاسم الكامل ووصف كل تطبيق من الصفحة التعريفية للكتيب (مصدر واحد)
 C.apps.forEach(a => { a.full = about.apps[a.v3].en; a.d = about.apps[a.v3].d; });
 // وصف كل فئة من «الفئات المستفيدة» في الكتيب
 Object.values(C.tracks.byId).forEach(t => { t.d = about.roles.find(r => r.k === t.id).d; });
 // سلامة الربط: توزيع التطبيقات على المسارات يطابق الكتيب وبنك الأسئلة
 Object.values(C.tracks.byId).forEach(t => {
  const fromV3 = apps.filter(a => a.r.includes(t.id)).map(a => C.apps.find(x => x.v3 === apps.indexOf(a)).key);
  const fromQ = [...new Set(C.questions.sets[t.id].pre.map(q => q.app))];
  if (fromV3.join() !== t.apps.join() || fromQ.join() !== t.apps.join()) console.error('تعارض في توزيع التطبيقات للمسار', t.id);
 });
 window.SL_GEO = SL.geo;   // certificate.js (منقول كما هو) يقرأ الزخارف من هذا الاسم
})(window.SL = window.SL || {});
