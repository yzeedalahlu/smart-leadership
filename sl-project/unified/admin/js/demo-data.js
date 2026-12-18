/* =====================================================================
   لوحة القيادة المدرسية · البيانات الافتراضية (نسخة تجريبية)
   مجموعة بيانات واحدة متسقة تُشتق منها كل المؤشرات والرسوم والقراءات.
   - تُولَّد حتميًا (بذرة ثابتة)، فتتطابق الأرقام في كل مرة وفي كل الصفحات.
   - أسماء افتراضية مركّبة (اسم + اسم أب)، لا تخص أشخاصًا بعينهم.
   - كل صف بشكل عرض sl_admin_participations في قاعدة البيانات نفسه، مع حقلين
     إضافيين للتجربة: pre_by_app و post_by_app (الصحيح من 2 لكل تطبيق من
     تطبيقات المسار الثلاثة). انظري ملاحظة الربط في data.js.
   السيناريوهات: full (افتراضي) · few (بيانات غير كافية) · empty (بلا مشاركات)
   ===================================================================== */
(function (SL) {
 'use strict';
 const A = SL.admin = SL.admin || {};

 const AS_OF = '2026-12-17T19:40:00+03:00';   // «اليوم» في النسخة التجريبية
 const START = Date.parse('2026-11-02T08:00:00+03:00');
 const DAY = 864e5;

 function rng(seed) {   // mulberry32
  return function () {
   seed |= 0; seed = seed + 0x6D2B79F5 | 0;
   let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
   t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
   return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
 }

 const FIRST = ['ريم', 'نورة', 'سارة', 'هند', 'لمى', 'جود', 'رهف', 'شهد', 'غلا', 'دانة', 'ليان', 'رغد', 'أسماء', 'منيرة', 'عبير', 'مها', 'وعد', 'أريج', 'هيا', 'فاطمة', 'العنود', 'بشاير', 'تهاني', 'خلود', 'ديما', 'روان', 'سلمى', 'شوق', 'عهود', 'لطيفة', 'مشاعل', 'ندى'];
 const FATHER = ['عبدالله', 'محمد', 'سعد', 'خالد', 'فهد', 'ناصر', 'سلطان', 'إبراهيم', 'عبدالرحمن', 'تركي', 'فيصل', 'ماجد'];
 const TRACK_APPS = { prin: ['copilot', 'automate', 'lists'], admin: ['copilot', 'automate', 'lists'], teach: ['reading', 'whiteboard', 'notebook'], stud: ['reading', 'whiteboard', 'notebook'] };
 // احتمال الإجابة الصحيحة لكل تطبيق قبل وبعد (تصنع فروقًا واقعية بين التطبيقات)
 const P = {
  copilot: [.42, .74], automate: [.38, .63], lists: [.55, .72],
  reading: [.52, .8], whiteboard: [.6, .83], notebook: [.4, .5]
 };
 const CROCK = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

 function iso(ms) {   // بتوقيت الرياض +03:00
  const d = new Date(ms + 3 * 36e5);
  return d.toISOString().slice(0, 19) + '+03:00';
 }

 function build(scenario) {
  if (scenario === 'empty') return [];
  const r = rng(scenario === 'few' ? 7 : 20261217);
  const asOf = Date.parse(AS_OF);
  const plan = scenario === 'few'
   ? [['teach', 'completed'], ['teach', 'completed'], ['stud', 'completed'], ['stud', 'pre_submitted'], ['prin', 'started']]
   : null;
  const counts = { prin: 4, admin: 9, teach: 23, stud: 30 };
  const list = plan || Object.entries(counts).flatMap(([t, n]) => Array.from({ length: n }, () => [t, null]));
  const used = new Set(), rows = [];
  list.forEach(([track, forced], k) => {
   let name;
   do { name = FIRST[Math.floor(r() * FIRST.length)] + ' ' + FATHER[Math.floor(r() * FATHER.length)]; } while (used.has(name));
   used.add(name);
   // يوم البدء: إقبال أعلى بعد الإطلاق، وتراجع تدريجي
   const span = (asOf - START) / DAY - 1;
   const day = Math.floor(Math.pow(r(), 1.35) * span);
   const started = START + day * DAY + Math.floor(r() * 10 * 36e5);
   const ability = (r() - .5) * .3;
   const apps = TRACK_APPS[track];
   const sc = ph => apps.map(a => { const p = Math.min(.97, Math.max(.05, P[a][ph] + ability)); return (r() < p) + (r() < p); });
   let status = forced;
   if (!status) { const x = r(); status = x < .7 ? 'completed' : x < .77 ? 'acknowledged' : x < .88 ? 'pre_submitted' : 'started'; }
   const row = { id: 'demo-' + String(k + 1).padStart(3, '0'), display_name: name, track, status,
    started_at: iso(started), pre_submitted_at: null, ack_at: null, completed_at: null,
    pre_correct: null, post_correct: null, pre_by_app: null, post_by_app: null,
    certificate_ref: null, certificate_status: 'none' };
   let t = started;
   if (status !== 'started') {
    t += (6 + r() * 20) * 6e4; row.pre_submitted_at = iso(t);
    row.pre_by_app = sc(0); row.pre_correct = row.pre_by_app.reduce((a, b) => a + b, 0);
   }
   if (status === 'acknowledged' || status === 'completed') {
    t += (r() < .6 ? r() * 3 : 1 + r() * 4) * DAY * .5; row.ack_at = iso(Math.min(t, asOf - 36e5));
    t = Math.min(t, asOf - 36e5);
   }
   if (status === 'completed') {
    t = Math.min(t + (5 + r() * 15) * 6e4, asOf - 30 * 6e4);
    row.post_by_app = sc(1); row.post_correct = row.post_by_app.reduce((a, b) => a + b, 0);
    row.completed_at = iso(t);
    const c = r();
    if (c < .86) {
     const y = new Date(t).getUTCFullYear();
     const g = () => Array.from({ length: 4 }, () => CROCK[Math.floor(r() * 32)]).join('');
     row.certificate_ref = `SL-${y}-${g()}-${g()}`; row.certificate_status = 'valid'; row.certificate_issued_at = iso(t + 2 * 6e4);
    } else if (c < .88) row.certificate_status = 'revoked';
   }
   rows.push(row);
  });
  // الاشتقاق مثل العرض: النسب المئوية والفرق ونوع النتيجة
  rows.forEach(x => {
   x.pre_percent = x.pre_correct === null ? null : Math.round(x.pre_correct * 100 / 6);
   x.post_percent = x.post_correct === null ? null : Math.round(x.post_correct * 100 / 6);
   x.diff_points = x.post_correct === null ? null : Math.sign(x.post_correct - x.pre_correct) * Math.round(Math.abs(x.post_correct - x.pre_correct) * 100 / 6);
   x.result_kind = x.post_correct === null ? null : x.post_correct > x.pre_correct ? 'up' : x.post_correct < x.pre_correct ? 'down' : x.pre_correct === 6 ? 'fullSame' : 'same';
  });
  return rows.sort((a, b) => a.started_at < b.started_at ? 1 : -1);
 }

 A.demo = { AS_OF, build };
})(window.SL = window.SL || {});
