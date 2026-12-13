/* =====================================================================
   المنصة الموحدة · الحالة الموحدة (الإصدار 2)
   تُحفظ في تخزين الجلسة (sessionStorage): تبقى بعد التحديث والعودة،
   وتُحذف بإغلاق التبويب. ليست وسيلة حماية للنتائج أو الشهادات؛ التحقق
   الرسمي في الخادم لاحقًا.

   البنية:
   v        إصدار البنية
   mode     طريقة الدخول الحالية في الواجهة: journey | browse | null
   screen   الشاشة الحالية
   journey  سجل الرحلة المعرفية (بنية منصة القياس المعتمدة)، أو null:
            journeyId · track · name · createdAt · startedAt
            pre  { answers[6], cursor, reviewing, submittedAt, correct, percent, percentExact }
            booklet { ackAt, page }
            post { مثل pre }
            completedAt (= اعتماد القياس البعدي) · last (آخر شاشة في الرحلة)
   browse   التصفح الحر، منفصل تمامًا عن الرحلة: { track, page }
            لا اسم فيه ولا قياس ولا نتائج.
   ===================================================================== */
(function (SL) {
 'use strict';
 const KEY = 'sl-unified-state';
 const VERSION = 2;
 const SCREENS = ['home', 'entry', 'setup', 'pre', 'booklet', 'post', 'result', 'cert', 'read'];
 const mem = {};
 const io = {
  get(k) { try { return sessionStorage.getItem(k); } catch (e) { return mem[k] || null; } },
  set(k, v) { try { sessionStorage.setItem(k, v); } catch (e) { mem[k] = v; } },
  del(k) { try { sessionStorage.removeItem(k); } catch (e) { delete mem[k]; } }
 };
 const uid = () => (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : 'j-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
 const phase = () => ({ answers: [null, null, null, null, null, null], cursor: -1, reviewing: false, submittedAt: null, correct: null, percent: null, percentExact: null });
 const blank = () => ({ v: VERSION, mode: null, screen: 'home', journey: null, browse: { track: null, page: null } });
 const newJourney = (track, name) => ({
  journeyId: uid(), track, name, createdAt: new Date().toISOString(), startedAt: null,
  pre: phase(), booklet: { ackAt: null, page: null }, post: phase(), completedAt: null, last: 'pre'
 });

 const TRACKS = () => Object.keys(SL.content.tracks.byId);
 function validPhase(p) {
  return p && Array.isArray(p.answers) && p.answers.length === 6 && p.answers.every(a => a === null || [0, 1, 2].includes(a)) &&
   Number.isInteger(p.cursor) && p.cursor >= -1 && p.cursor <= 5;
 }
 function valid(s) {
  if (!s || s.v !== VERSION || !SCREENS.includes(s.screen) || ![null, 'journey', 'browse'].includes(s.mode)) return false;
  if (!s.browse || !(s.browse.track === null || s.browse.track === 'all' || TRACKS().includes(s.browse.track))) return false;
  const j = s.journey;
  if (j === null) return true;
  return typeof j.journeyId === 'string' && TRACKS().includes(j.track) && typeof j.name === 'string' &&
   validPhase(j.pre) && validPhase(j.post) && j.booklet && typeof j.booklet === 'object';
 }
 SL.store = {
  SCREENS, blank, newJourney, phase,
  load() {
   const raw = io.get(KEY);
   if (!raw) return blank();
   try { const s = JSON.parse(raw); if (valid(s)) return s; } catch (e) {}
   io.del(KEY);                    // بيانات تالفة أو من إصدار سابق: تبدأ المنصة من جديد دون أعطال
   return blank();
  },
  save(s) { io.set(KEY, JSON.stringify(s)); },
  clear() { io.del(KEY); }
 };
})(window.SL = window.SL || {});
