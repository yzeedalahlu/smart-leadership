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
 const TAGLINE = 'مبادرة للتمكين القيادي باستخدام أدوات الذكاء الاصطناعي وتطبيقات منصة مدرستي';
 const C = SL.content;
 /* global apps, roles, cover, about, PE, LIB_UI, REFS_PAGE, closing, ready, LIBRARY, REFS_DATE */
 const O = {   // [تحديث المحتوى النهائي] نصوص معتمدة من مديرة المدرسة
  desc: 'دليل تفاعلي للتمكين القيادي باستخدام الذكاء الاصطناعي وتطبيقات منصة مدرستي',
  intro: [
   'مبادرة «القيادة الذكية» مبادرة تعليمية رقمية تهدف إلى تعزيز التمكين القيادي وتنمية المهارات الرقمية لدى القيادات المدرسية والمعلمات والإداريات والطالبات، من خلال توظيف أدوات الذكاء الاصطناعي والتطبيقات الرقمية المرتبطة بالبيئة التعليمية لمنصة مدرستي.',
   'تقدم المبادرة دليلًا إلكترونيًا تفاعليًا يستعرض ستة تطبيقات رقمية، ويوضح إمكاناتها وطرق استخدامها وتوظيفها في تطوير الممارسات التعليمية والإدارية، مدعومًا بشروحات مرئية وأمثلة تطبيقية ومحتوى إثرائي يعزز الابتكار والاستخدام الواعي للتقنية.',
   'كما تتيح المبادرة رحلة معرفية متكاملة تشمل القياس القبلي والبعدي لقياس التطور المعرفي لدى المستفيدات، وصولًا إلى الحصول على شهادة إتمام المبادرة، بما يسهم في دعم التحول الرقمي والارتقاء بجودة الممارسات في البيئة التعليمية.'],
  introTags: ['المنطلق', 'الدليل التفاعلي', 'الرحلة المعرفية'],
  introIcons: ['layers', 'book', 'target'],
  enrich: 'موضوعان: هندسة البرومبت وصياغة الأوامر الذكية، ومن الفكرة إلى التطبيق مع Lovable.',
  greeting: 'الزميلات الكريمات، والمستفيدات العزيزات،'
 };
 const cov = Object.assign({}, cover, { tagline: TAGLINE, desc: O.desc });
 const ab = Object.assign({}, about, { intro: O.intro, introTags: O.introTags, introIcons: O.introIcons,
  guide: about.guide.map(x => x.i === 'wand' && x.t === 'محتوى إثرائي' ? Object.assign({}, x, { d: O.enrich }) : x) });
 const cl = Object.assign({}, closing, { greeting: O.greeting });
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
