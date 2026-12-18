/* =====================================================================
   المنصة الموحدة · جسر المحتوى
   يربط مصادر المحتوى المنقولة حرفيًا بنطاق SL دون نسخ نصوصها:
   - source/v3-content.js و source/v3-prompt-library.js: نسختان مطابقتان
     بالبايت لملفي الكتيب V3 (يعرّفان apps و roles و cover و about و PE
     و LIB_UI و REFS_PAGE و closing و ready و LIBRARY و REFS_DATE).
   - source/questions.js: نسخة مطابقة بالبايت لبنك الأسئلة (SL_QUESTIONS).
   التعديلات المعتمدة تُطبَّق هنا على نسخ من الكائنات، دون المساس بملفات المصدر:
   - العبارة التعريفية (tagline) والعنوان الفرعي للغلاف (desc).
   - فقرة «عن المبادرة» الجديدة (ثلاث فقرات) ووسوم بطاقاتها، وبند المحتوى
     الإثرائي في دليل الاستكشاف (موضوعان إثرائيان).
   - تحية الكلمة الختامية للمديرة.
   ===================================================================== */
(function (SL) {
 'use strict';
 const C = SL.content;
 const TAGLINE = C.approved.tagline;
 /* global apps, roles, cover, about, PE, LIB_UI, REFS_PAGE, closing, ready, LIBRARY, REFS_DATE */
 const O = C.approved;   // النصوص المعتمدة في approved.js (مصدر واحد للمنصة ولوحة المديرة)
 const cov = Object.assign({}, cover, { tagline: TAGLINE, desc: O.desc });
 const ab = Object.assign({}, about, { intro: O.intro, introTags: O.introTags, introIcons: O.introIcons,
  guide: about.guide.map(x => x.i === 'wand' && x.t === 'محتوى إثرائي' ? Object.assign({}, x, { d: O.enrich }) : x) });
 const cl = Object.assign({}, closing, { greeting: O.greeting, draft: O.closingDraft,
  body: closing.body.map(t => O.closingReplace.reduce((s, [a, b]) => s.replace(a, b), t)) });
 C.initiative = { cover: cov, about: ab };
 C.booklet = { apps, roles, ready, cover: cov, about: ab, PE, LIB_UI, REFS_PAGE, closing: cl, LIBRARY, REFS_DATE };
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
