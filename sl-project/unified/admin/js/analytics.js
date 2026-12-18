/* =====================================================================
   لوحة القيادة المدرسية · منطق التحليل (دوال خالصة، بلا واجهة)
   يطابق تعريفات قاعدة البيانات (sl_admin_participations و
   sl_admin_impact_summary):
   - النسبة المئوية للمستفيدة = round(صحيح × 100 / 6).
   - متوسطات قياس الأثر من المشاركات المكتملة فقط (من أتممن القياسين)،
     فالمقارنة القبلية والبعدية على المجموعة نفسها، ويُعرض حجمها دائمًا.
   - الفرق بالنقاط المئوية = متوسط البعدي − متوسط القبلي (بعد التقريب
     المعروض، فيتطابق ما تراه المديرة حسابيًا).
   - تحسن / ثبات / انخفاض بمقارنة عدد الإجابات الصحيحة لكل مستفيدة.
   التقريب إلى منزلة عشرية واحدة بطريقة PostgreSQL (النصف بعيدًا عن الصفر).
   ===================================================================== */
(function (SL) {
 'use strict';
 const A = SL.admin = SL.admin || {};
 const TRACKS = ['prin', 'teach', 'stud', 'admin'];   // ترتيب العرض في اللوحة
 const TRACK_APPS = { prin: ['copilot', 'automate', 'lists'], admin: ['copilot', 'automate', 'lists'], teach: ['reading', 'whiteboard', 'notebook'], stud: ['reading', 'whiteboard', 'notebook'] };
 const APPS = ['copilot', 'automate', 'lists', 'reading', 'whiteboard', 'notebook'];

 const r1 = x => x === null || x === undefined || Number.isNaN(x) ? null : Math.sign(x) * Math.round(Math.abs(x) * 10 + 1e-9) / 10;
 const avg = a => a.length ? a.reduce((s, x) => s + x, 0) / a.length : null;
 // اليوم المحلي (الرياض +03:00) لأي طابع زمني
 const day = t => t ? new Date(Date.parse(t) + 3 * 36e5).toISOString().slice(0, 10) : null;
 const addDays = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);

 /* الفترة: all | 7 | 30 | month | custom(from,to) — بحسب تاريخ بدء المشاركة */
 function range(f, asOf) {
  const today = day(asOf);
  if (f.period === '7') return { from: addDays(today, -6), to: today };
  if (f.period === '30') return { from: addDays(today, -29), to: today };
  if (f.period === 'month') return { from: today.slice(0, 8) + '01', to: today };
  if (f.period === 'custom') {
   let a = f.from || null, b = f.to || null;
   if (a && b && a > b) [a, b] = [b, a];
   return { from: a, to: b };
  }
  return { from: null, to: null };
 }
 function filter(rows, f, asOf) {
  const { from, to } = range(f, asOf);
  return rows.filter(x => (!f.track || f.track === 'all' || x.track === f.track)
   && (!from || day(x.started_at) >= from) && (!to || day(x.started_at) <= to));
 }

 function summary(rows) {
  const total = rows.length;
  const comp = rows.filter(x => x.status === 'completed');
  const n = comp.length;
  const pre = r1(avg(comp.map(x => x.pre_correct * 100 / 6)));
  const post = r1(avg(comp.map(x => x.post_correct * 100 / 6)));
  return {
   total,
   preSubmitted: rows.filter(x => x.status !== 'started').length,
   completed: n,
   incomplete: total - n,
   stages: { started: rows.filter(x => x.status === 'started').length, pre: rows.filter(x => x.status === 'pre_submitted').length, ack: rows.filter(x => x.status === 'acknowledged').length },
   rate: total ? r1(100 * n / total) : null,
   certs: rows.filter(x => x.certificate_status === 'valid').length,
   completedNoCert: comp.filter(x => x.certificate_status !== 'valid').length,
   n, avgPre: pre, avgPost: post, diff: n ? r1(post - pre) : null,
   improved: comp.filter(x => x.post_correct > x.pre_correct).length,
   same: comp.filter(x => x.post_correct === x.pre_correct).length,
   sameFull: comp.filter(x => x.post_correct === 6 && x.pre_correct === 6).length,
   declined: comp.filter(x => x.post_correct < x.pre_correct).length
  };
 }
 const byTrack = rows => TRACKS.map(t => Object.assign({ track: t }, summary(rows.filter(x => x.track === t))));

 /* التطبيقات: من المكتملات في المسارات التي تشمل التطبيق؛ الصحيح من 2 ← نسبة مئوية */
 function byApp(rows) {
  const comp = rows.filter(x => x.status === 'completed' && x.pre_by_app && x.post_by_app);
  return APPS.map(app => {
   const v = [];
   comp.forEach(x => { const k = TRACK_APPS[x.track].indexOf(app); if (k >= 0) v.push([x.pre_by_app[k], x.post_by_app[k]]); });
   const pre = r1(avg(v.map(p => p[0] * 50))), post = r1(avg(v.map(p => p[1] * 50)));
   return { app, n: v.length, avgPre: pre, avgPost: post, diff: v.length ? r1(post - pre) : null };
  });
 }

 /* النشاط الزمني: المشاركات الجديدة لكل يوم (أو لكل أسبوع إذا طالت الفترة) */
 function timeline(rows, f, asOf) {
  if (!rows.length) return { unit: 'day', points: [] };
  let { from, to } = range(f, asOf);
  const days = rows.map(x => day(x.started_at)).sort();
  from = from || days[0]; to = to || day(asOf);
  const len = Math.round((Date.parse(to) - Date.parse(from)) / 864e5) + 1;
  const unit = len > 62 ? 'week' : 'day';
  const step = unit === 'week' ? 7 : 1;
  const points = [];
  for (let d = from; d <= to; d = addDays(d, step)) {
   const end = unit === 'week' ? (addDays(d, 6) < to ? addDays(d, 6) : to) : d;
   points.push({ from: d, to: end, started: days.filter(x => x >= d && x <= end).length,
    completed: rows.filter(x => x.completed_at && day(x.completed_at) >= d && day(x.completed_at) <= end).length });
  }
  return { unit, points };
 }

 /* سجل المستفيدات: البحث والتصفية (بعد تصفية المسار والفترة) */
 const norm = t => String(t || '').replace(/[ً-ْـ]/g, '').replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/\s+/g, ' ').trim().toLowerCase();
 function records(rows, q) {
  const s = norm(q.search);
  return rows.filter(x => (!s || norm(x.display_name).includes(s))
   && (!q.done || q.done === 'all' || (q.done === 'done' ? x.status === 'completed' : x.status !== 'completed'))
   && (!q.cert || q.cert === 'all' || (q.cert === 'valid' ? x.certificate_status === 'valid' : q.cert === 'revoked' ? x.certificate_status === 'revoked' : x.certificate_status !== 'valid')));
 }

 A.analytics = { TRACKS, TRACK_APPS, APPS, r1, day, addDays, range, filter, summary, byTrack, byApp, timeline, records, norm };
})(window.SL = window.SL || {});
