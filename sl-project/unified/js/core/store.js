/* =====================================================================
   المنصة الموحدة · الحالة الموحدة (الإصدار 3: متصلة بقاعدة البيانات)
   تُحفظ في تخزين الجلسة (sessionStorage): تبقى بعد التحديث، وتُحذف
   بإغلاق التبويب. المرجع لكل ما اعتُمد هو قاعدة البيانات: عند فتح الصفحة
   تُستعاد الرحلة من الخادم برمزها (sl_get)، وما في المتصفح نسخة للعرض
   ومسودات لم تُعتمد بعد فقط.

   البنية:
   v        إصدار البنية
   mode     طريقة الدخول الحالية: journey | browse | null
   screen   الشاشة الحالية
   journey  الرحلة المعرفية، أو null:
            token     رمز الرحلة السري (من sl_start). لا يوضع في الرابط ولا يُطبع
            track · name · status · startedAt · completedAt   ← من الخادم
            pre/post  { answers[6], cursor, reviewing,          ← مسودة محلية قبل الاعتماد
                        submittedAt, correct, percent, byApp }  ← من الخادم بعد الاعتماد
            booklet   { ackAt (من الخادم), page (محلي) }
            result    { diff, kind } من الخادم بعد الإتمام
            cert      { ref, name, issuedAt } للشهادة الرسمية السارية، أو null   ← من الخادم
            certState none | pending | valid | revoked                          ← من الخادم
            last      آخر شاشة في الرحلة (محلي)
   browse   التصفح الحر، منفصل تمامًا ولا يتصل بالخادم: { track, page }
   ===================================================================== */
(function (SL) {
 'use strict';
 const KEY = 'sl-unified-state';
 const VERSION = 3;
 const SCREENS = ['home', 'entry', 'setup', 'pre', 'booklet', 'post', 'result', 'cert', 'read'];
 const TOKEN_RE = /^[A-Za-z0-9_-]{43}$/;
 const mem = {};
 const io = {
  get(k) { try { return sessionStorage.getItem(k); } catch (e) { return mem[k] || null; } },
  set(k, v) { try { sessionStorage.setItem(k, v); } catch (e) { mem[k] = v; } },
  del(k) { try { sessionStorage.removeItem(k); } catch (e) { delete mem[k]; } }
 };
 const phase = () => ({ answers: [null, null, null, null, null, null], cursor: -1, reviewing: false, submittedAt: null, correct: null, percent: null, byApp: null });
 const blank = () => ({ v: VERSION, mode: null, screen: 'home', journey: null, browse: { track: null, page: null } });
 const newJourney = (token, track, name) => ({
  token, track, name, status: 'started', startedAt: null, completedAt: null,
  pre: phase(), booklet: { ackAt: null, page: null }, post: phase(), result: null, last: 'pre'
 });

 /* دمج حالة الخادم (استجابة أي دالة RPC) في الرحلة المحلية.
    كل ما اعتمده الخادم يُكتب فوق المحلي؛ وتبقى المسودة المحلية فقط لقياس لم يُعتمد. */
 function merge(j, srv) {
  j.track = srv.track; j.name = srv.name; j.status = srv.status;
  j.startedAt = srv.started_at; j.completedAt = srv.completed_at || null;
  ['pre', 'post'].forEach(ph => {
   const P = j[ph], R = srv[ph];
   if (R) {
    P.answers = R.answers.slice(); P.correct = R.correct; P.percent = R.percent; P.byApp = R.by_app;
    P.submittedAt = srv[ph + '_submitted_at']; P.reviewing = false;
   } else {
    P.submittedAt = null; P.correct = null; P.percent = null; P.byApp = null;
   }
  });
  j.booklet.ackAt = srv.ack_at || null;
  j.result = srv.result ? { diff: srv.result.diff_points, kind: srv.result.kind } : null;
  j.cert = srv.certificate ? { ref: srv.certificate.ref_no, name: srv.certificate.name, issuedAt: srv.certificate.issued_at } : null;
  j.certState = srv.certificate_state || (srv.certificate ? 'valid' : 'none');
  return j;
 }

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
  return typeof j.token === 'string' && TOKEN_RE.test(j.token) && TRACKS().includes(j.track) && typeof j.name === 'string' &&
   validPhase(j.pre) && validPhase(j.post) && j.booklet && typeof j.booklet === 'object';
 }
 SL.store = {
  SCREENS, blank, newJourney, phase, merge, TOKEN_RE,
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
