/* =====================================================================
   لوحة القيادة المدرسية · نماذج معاينة التقارير والشواهد
   معاينة سريعة ببيانات اللوحة نفسها (المسار والفترة المحددان)؛ والملفات
   الفعلية (PDF وExcel) يولّدها exports.js عند الضغط على «تحميل».
   النصوص التعريفية من مصادر المنصة المعتمدة: approved.js (عن المبادرة)
   و v3-content.js (الأهداف واسم المدرسة)، دون نسخها هنا.
   ===================================================================== */
(function (SL) {
 'use strict';
 const A = SL.admin;
 const { esc } = A.charts;
 const ico = A.ico, L = A.labels;
 const pc = v => v === null ? '—' : v + '%';
 const pts = v => v === null ? '—' : (v > 0 ? '+' : '') + v;
 /* global about, cover */
 const SCHOOL = typeof cover !== 'undefined' ? cover.school : '';
 const GOALS = typeof about !== 'undefined' ? about.goals : [];
 const PRINCIPAL = 'أ. هيفاء خالد الثبيتي';

 function periodText(c) {
  const r = A.analytics.range(c.f, c.asOf);
  if (!r.from && !r.to) return 'كل فترة المبادرة' + (c.all.length ? ` (منذ ${A.fmtDate(c.all[c.all.length - 1].started_at)})` : '');
  return `من ${r.from ? A.fmtShort(r.from) : 'البداية'} إلى ${r.to ? A.fmtShort(r.to) + ' ' + r.to.slice(0, 4) : 'اليوم'}`;
 }
 const trackText = c => !c.f.track || c.f.track === 'all' ? 'جميع المسارات' : L.track(c.f.track);
 const stamp = A.data.mode === 'demo' ? '<p class="rp-demo">نسخة تجريبية — بيانات افتراضية</p>' : '';
 const foot = n => `<footer class="rp-foot"><span>مبادرة القيادة الذكية · إعداد المبادرة وتنفيذها: ${PRINCIPAL}</span><span>صفحة ${n}</span></footer>`;
 const page = (n, body, cls = '') => `<section class="rp-page ${cls}">${stamp}${body}${foot(n)}</section>`;

 function coverPage(title, c) {
  return page(1, `<div class="rp-cover">
   <div class="rp-cv-top"><img src="../assets/moe-logo.svg" alt="شعار وزارة التعليم" width="541" height="411"><p>${esc(SCHOOL)}</p></div>
   <svg class="rp-cv-orn" viewBox="0 0 120 120" aria-hidden="true">${SL.geo.rosette(60, 60, 54, { sw: 1 })}</svg>
   <p class="rp-cv-k">مبادرة القيادة الذكية</p>
   <h1>${title}</h1>
   <p class="rp-cv-tag">${esc(SL.content.approved.tagline)}</p>
   <dl class="rp-cv-meta">
    <div><dt>إعداد المبادرة وتنفيذها</dt><dd>${PRINCIPAL}</dd></div>
    <div><dt>الفترة</dt><dd>${esc(periodText(c))}</dd></div>
    <div><dt>المسار</dt><dd>${esc(trackText(c))}</dd></div>
    <div><dt>تاريخ البيانات</dt><dd>${A.fmtDate(c.asOf)}</dd></div>
   </dl></div>`, 'cover');
 }
 const table = (head, rows) => `<table class="rp-table"><thead><tr>${head.map(h => `<th scope="col">${h}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${r.map(x => `<td>${x}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
 const kpis = s => `<div class="rp-kpis"><div><b>${s.total}</b><span>إجمالي المشاركات</span></div><div><b>${s.completed}</b><span>المشاركات المكتملة</span></div><div><b>${s.rate === null ? '—' : s.rate + '%'}</b><span>نسبة الإتمام</span></div><div><b>${s.certs}</b><span>الشهادات الصادرة</span></div></div>`;
 const trackTable = c => table(['المسار', 'المشاركات', 'المكتملة', 'القبلي', 'البعدي', 'الفرق'], c.tracks.map(t => [esc(L.track(t.track)), t.total, t.n, pc(t.avgPre), pc(t.avgPost), pts(t.diff)]));
 const appTable = c => table(['التطبيق', 'المشمولات', 'القبلي', 'البعدي', 'الفرق'], c.apps.map(a => [`<bdi>${L.app[a.app]}</bdi>`, a.n, pc(a.avgPre), pc(a.avgPost), pts(a.diff)]));
 const impactBlock = c => `<div class="rp-impact">${A.charts.prePost(c.s.avgPre, c.s.avgPost)}<p class="rp-diff">الفرق: <b>${pts(c.s.diff)}</b> نقطة مئوية</p></div>
   <p class="rp-small">محسوبة من المشاركات التي اكتمل فيها القياسان (${c.s.n}).</p>
   ${table(['تحسنت النتائج', 'بقيت ثابتة', 'منها بالدرجة الكاملة', 'انخفضت النتائج'], [[c.s.improved, c.s.same, c.s.sameFull, c.s.declined]])}`;
 function readingBlock(c) {
  const r = A.narrative.reading(c.s, c.tracks, c.apps, A.views.names());
  return `${r.paragraphs.map(p => `<p>${esc(p)}</p>`).join('')}
   ${r.recs.length ? `<h3>التوصيات التطويرية</h3><ol>${r.recs.map(x => `<li>${esc(x)}</li>`).join('')}</ol>` : ''}
   ${r.level === 'ok' ? `<p class="rp-caveat">${esc(r.caveat)}</p>` : ''}`;
 }

 function full(c) {
  const ap = SL.content.approved;
  return [coverPage('التقرير الشامل للمبادرة', c),
   page(2, `<h2>التعريف بالمبادرة</h2>${ap.intro.map(t => `<p>${esc(t)}</p>`).join('')}
    <h2>أهداف المبادرة</h2><ol class="rp-goals">${GOALS.map(g => `<li><b>${esc(g.t)}</b><span>${esc(g.d)}</span></li>`).join('')}</ol>`),
   page(3, `<h2>إحصائيات المشاركات والإتمام</h2>${kpis(c.s)}
    ${table(['بدأت الرحلة فقط', 'أتمّت القياس القبلي', 'اطّلعت على المحتوى', 'مكتملة'], [[c.s.stages.started, c.s.stages.pre, c.s.stages.ack, c.s.completed]])}
    <h2>توزيع المشاركات حسب المسارات</h2>${A.charts.counts(c.tracks.map(t => ({ label: L.track(t.track), total: t.total, completed: t.completed })))}
    <h2>إحصائيات الشهادات</h2>${table(['الشهادات الصادرة', 'مكتملة دون شهادة', 'شهادات ملغاة'], [[c.s.certs, c.s.completedNoCert, c.rows.filter(x => x.certificate_status === 'revoked').length]])}
    <h2>النشاط الزمني</h2>${A.charts.timeline(c.tl, A.fmtShort)}`),
   page(4, `<h2>تحليل نتائج القياسات</h2>${impactBlock(c)}<h3>حسب المسارات</h3>${trackTable(c)}<h3>حسب التطبيقات</h3>${appTable(c)}`),
   page(5, `<h2>القراءة التحليلية لنتائج المبادرة</h2>${readingBlock(c)}`)].join('');
 }
 function impact(c) {
  return [coverPage('تقرير قياس الأثر', c),
   page(2, `<h2>نتائج القياس القبلي والبعدي</h2>${impactBlock(c)}<h2>تحليل المسارات الأربعة</h2>${trackTable(c)}`),
   page(3, `<h2>تحليل التطبيقات الستة</h2>${appTable(c)}<h2>القراءة التحليلية والتوصيات</h2>${readingBlock(c)}`)].join('');
 }

 /* معاينة Excel: شكل ورقة عمل بأعمدة وصفوف مرقمة */
 const COLS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
 function sheet(name, head, rows) {
  return `<div class="xl"><div class="xl-bar">${ico('file')}<b>${name}.xlsx</b><span>معاينة ورقة العمل</span></div>
   <div class="xl-wrap" tabindex="0" role="region" aria-label="${name}"><table class="xl-t"><thead><tr><th class="xl-c"></th>${head.map((_, k) => `<th class="xl-c">${COLS[k]}</th>`).join('')}</tr>
    <tr><th class="xl-r">1</th>${head.map(h => `<th scope="col">${h}</th>`).join('')}</tr></thead>
    <tbody>${rows.length ? rows.map((r, n) => `<tr><th class="xl-r">${n + 2}</th>${r.map(x => `<td>${x}</td>`).join('')}</tr>`).join('') : `<tr><th class="xl-r">2</th><td colspan="${head.length}">لا توجد بيانات في المسار والفترة المحددين.</td></tr>`}</tbody></table></div>
   <div class="xl-tabs"><span class="on">${name}</span></div></div>`;
 }
 const ymd = t => t ? A.analytics.day(t) : '';
 function people(c) {
  return sheet('كشف المستفيدات', ['م', 'اسم المستفيدة', 'المسار', 'حالة المشاركة', 'المرحلة', 'القبلي %', 'البعدي %', 'الفرق', 'تاريخ البدء', 'تاريخ الإتمام', 'الشهادة', 'الرقم المرجعي'],
   c.rows.map((x, n) => [n + 1, esc(x.display_name), esc(L.track(x.track)), x.status === 'completed' ? 'مكتملة' : 'غير مكتملة', L.stage[x.status], x.pre_percent ?? '', x.post_percent ?? '', x.diff_points ?? '', ymd(x.started_at), ymd(x.completed_at), L.cert[x.certificate_status], x.certificate_ref ? `<bdi dir="ltr">${x.certificate_ref}</bdi>` : '']));
 }
 function certs(c, fmt) {
  const list = c.rows.filter(x => x.certificate_status === 'valid').sort((a, b) => a.certificate_issued_at < b.certificate_issued_at ? -1 : 1);
  if (fmt === 'Excel') return sheet('كشف الشهادات الصادرة', ['م', 'الاسم في الشهادة', 'المسار', 'تاريخ الإصدار', 'الرقم المرجعي'],
   list.map((x, n) => [n + 1, esc(x.display_name), esc(L.track(x.track)), ymd(x.certificate_issued_at), `<bdi dir="ltr">${x.certificate_ref}</bdi>`]));
  return page(1, `<div class="rp-head"><img src="../assets/moe-logo.svg" alt="شعار وزارة التعليم" width="541" height="411"><div><p class="rp-cv-k">مبادرة القيادة الذكية</p><h1>كشف الشهادات الصادرة</h1><p>${esc(SCHOOL)} · ${esc(trackText(c))} · ${esc(periodText(c))}</p></div></div>
   <p class="rp-small">عدد الشهادات: <b>${list.length}</b></p>
   ${list.length ? table(['م', 'الاسم', 'المسار', 'تاريخ الإصدار', 'الرقم المرجعي'], list.map((x, n) => [n + 1, esc(x.display_name), esc(L.track(x.track)), A.fmtDate(x.certificate_issued_at), `<bdi dir="ltr" class="ad-ref">${x.certificate_ref}</bdi>`])) : '<p>لا توجد شهادات صادرة في المسار والفترة المحددين.</p>'}`);
 }

 function render(id, fmt, c) {
  const R = A.views.REPORTS.find(r => r.id === id);
  const body = id === 'full' ? full(c) : id === 'impact' ? impact(c) : id === 'people' ? people(c) : certs(c, fmt);
  const f = fmt || R.f[0];
  return `<header class="ad-dlg-h"><div><p class="ad-dlg-k">معاينة ${f}</p><h2 id="dlgTitle">${R.t}</h2><p>${esc(trackText(c))} · ${esc(periodText(c))}</p></div>
   <button type="button" class="ad-btn gold" data-export="${id}" data-fmt="${f}">${ico('download')}<span>تحميل ${f}</span></button></header>
   <p class="ad-note">${ico('about')}<span>معاينة سريعة${A.data.mode === 'demo' ? ' ببيانات افتراضية' : ''}؛ الملف المنزَّل يتضمن الأقسام كاملة بتنسيق الطباعة.</span></p>
   <div class="rp ${f === 'Excel' ? 'is-xl' : 'is-pdf'}" data-doc="${id}-${f}">${body}</div>`;
 }

 A.previews = { render, periodText };
})(window.SL = window.SL || {});
