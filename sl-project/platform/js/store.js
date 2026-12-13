/* =====================================================================
   منصة قياس الأثر · طبقة حفظ الرحلة
   المرحلة الأولى: تخزين مؤقت للجلسة (sessionStorage) في هذا التبويب فقط.
   يبقى بعد تحديث الصفحة والعودة من الكتيب، ويُحذف بإغلاق التبويب.
   المرحلة الثانية: يُستبدل المحوّل adapter بمحوّل يرسل السجل نفسه إلى
   قاعدة البيانات دون تغيير بقية المنصة؛ بنية السجل موضحة في blank().
   ===================================================================== */
(function () {
 'use strict';
 const KEY = 'sl-impact-journey';
 const VERSION = 1;

 // محوّل التخزين: sessionStorage، وذاكرة مؤقتة عند تعذّره (التصفح الخاص المقيّد مثلًا)
 const memory = {};
 const adapter = {
  get(k) { try { return window.sessionStorage.getItem(k); } catch (e) { return memory[k] || null; } },
  set(k, v) { try { window.sessionStorage.setItem(k, v); } catch (e) { memory[k] = v; } },
  del(k) { try { window.sessionStorage.removeItem(k); } catch (e) { delete memory[k]; } }
 };

 function uid() {
  if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
  return 'j-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
 }

 const phase = () => ({ answers: [null, null, null, null, null, null], cursor: -1, reviewing: false, submittedAt: null, correct: null, percent: null, percentExact: null });

 /* سجل الرحلة: الحقول نفسها ستُرسل إلى قاعدة البيانات لاحقًا */
 function blank(role, name) {
  return {
   v: VERSION,
   journeyId: uid(),        // معرّف الرحلة
   role,                    // prin | admin | teach | stud
   name,                    // الاسم كما يظهر في الشهادة (نص منقّى)
   createdAt: new Date().toISOString(),
   stage: 'pre',            // pre | bridge | post | result | cert
   pre: phase(),            // القياس القبلي
   booklet: { openedAt: null, ackAt: null },
   post: phase(),           // القياس البعدي
   completedAt: null        // تاريخ الإتمام = اعتماد القياس البعدي
  };
 }

 function valid(s) {
  return s && s.v === VERSION && typeof s.journeyId === 'string' && ['prin', 'admin', 'teach', 'stud'].includes(s.role) &&
   typeof s.name === 'string' && ['pre', 'bridge', 'post', 'result', 'cert'].includes(s.stage) &&
   s.pre && Array.isArray(s.pre.answers) && s.pre.answers.length === 6 &&
   s.post && Array.isArray(s.post.answers) && s.post.answers.length === 6;
 }

 window.SL_STORE = {
  blank,
  load() {
   const raw = adapter.get(KEY);
   if (!raw) return null;
   try { const s = JSON.parse(raw); return valid(s) ? s : null; } catch (e) { return null; }
  },
  save(s) { adapter.set(KEY, JSON.stringify(s)); },
  clear() { adapter.del(KEY); }
 };
})();
