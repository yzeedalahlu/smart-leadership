/* =====================================================================
   لوحة القيادة المدرسية · مكونات العرض
   تأخذ نتائج التحليل الجاهزة (ctx) وتعيد HTML فقط؛ لا حسابات هنا.
   ===================================================================== */
(function (SL) {
 'use strict';
 const A = SL.admin = SL.admin || {};
 const { esc } = A.charts;
 const ico = (n, c = '') => `<svg class="u-ico ${c}" aria-hidden="true" focusable="false"><use href="#i-${n}"/></svg>`;
 const pc = v => v === null ? '—' : v + '%';
 const pts = v => v === null ? '—' : (v > 0 ? '+' : '') + v;

 const L = A.labels = {
  track: id => SL.content.tracks.byId[id].track,
  app: { copilot: 'Microsoft Copilot Studio', automate: 'Power Automate', lists: 'Microsoft Lists', reading: 'Reading Coach', whiteboard: 'Microsoft Whiteboard', notebook: 'OneNote Class Notebook' },
  appIcon: { copilot: 'copilot', automate: 'flow', lists: 'list', reading: 'book', whiteboard: 'board', notebook: 'notebook' },
  trackIcon: { prin: 'star8', teach: 'teacher', stud: 'student', admin: 'admin' },
  stage: { started: 'بدأت الرحلة', pre_submitted: 'أتمّت القياس القبلي', acknowledged: 'اطّلعت على المحتوى', completed: 'مكتملة' },
  cert: { valid: 'صادرة', none: 'لم تصدر', revoked: 'ملغاة', pending: 'قيد الإصدار' },
  result: { up: 'تحسنت', same: 'ثابتة', fullSame: 'ثابتة (كاملة)', down: 'انخفضت' }
 };
 const names = () => ({ track: Object.fromEntries(A.analytics.TRACKS.map(t => [t, L.track(t)])), app: L.app });
 const fmtDate = t => t ? new Intl.DateTimeFormat('ar-SA-u-ca-gregory-nu-latn', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Riyadh' }).format(new Date(t)) : '—';
 const fmtShort = d => new Intl.DateTimeFormat('ar-SA-u-ca-gregory-nu-latn', { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(d + 'T00:00:00Z'));
 const fmtTime = t => new Intl.DateTimeFormat('ar-SA-u-ca-gregory-nu-latn', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Riyadh' }).format(new Date(t));
 Object.assign(A, { fmtDate, fmtShort, fmtTime, ico });

 /* شارات الحالة: نص + أيقونة + لون (لا اعتماد على اللون وحده) */
 const chip = (kind, text, icon) => `<span class="ad-chip ${kind}">${ico(icon)}<span>${text}</span></span>`;
 const stageChip = x => x.status === 'completed' ? chip('ok', 'مكتملة', 'check') : chip('wait', 'غير مكتملة', 'pending');
 const certChip = x => x.certificate_status === 'valid' ? chip('ok', L.cert.valid, 'award') : x.certificate_status === 'revoked' ? chip('no', L.cert.revoked, 'close') : x.certificate_status === 'pending' ? chip('wait', L.cert.pending, 'pending') : chip('none', L.cert.none, 'about');
 const resChip = x => !x.result_kind ? '<span class="ad-muted">—</span>' : x.result_kind === 'up' ? chip('ok', L.result.up, 'next') : x.result_kind === 'down' ? chip('no', L.result.down, 'prev') : chip('mid', L.result[x.result_kind], 'check');
 Object.assign(A, { stageChip, certChip, resChip });

 const sec = (id, title, sub, body, extra = '') => `<section class="ad-card ${extra}" aria-labelledby="${id}"><header class="ad-card-h"><h2 id="${id}">${title}</h2>${sub ? `<p>${sub}</p>` : ''}</header>${body}</section>`;
 const sample = s => `<p class="ad-sample">${ico('users')}<span>محسوبة من المشاركات التي اكتمل فيها القياسان القبلي والبعدي: <b>${s.n}</b></span></p>`;

 /* ============ 1) نظرة عامة ============ */
 function overview(c) {
  const s = c.s;
  const kpi = (k, v, label, sub, icon, more = '') => `<article class="ad-kpi ${k}"><span class="ad-kpi-ic">${ico(icon)}</span><p class="ad-kpi-l">${label}</p><p class="ad-kpi-v" data-kpi="${k}">${v}</p><p class="ad-kpi-s">${sub}</p>${more}</article>`;
  const stages = `<details class="ad-more"><summary>غير المكتملة: <b data-kpi="incomplete">${s.incomplete}</b><span class="ad-more-t">عرض التفاصيل</span></summary><ul>
    <li><span>بدأت الرحلة ولم تُجب عن القياس القبلي</span><b>${s.stages.started}</b></li>
    <li><span>أتمّت القياس القبلي</span><b>${s.stages.pre}</b></li>
    <li><span>اطّلعت على المحتوى ولم تُتم القياس البعدي</span><b>${s.stages.ack}</b></li></ul></details>`;
  const rateBar = `<span class="ad-kpi-bar" aria-hidden="true"><i style="width:${s.rate || 0}%"></i></span>`;
  return `<div class="ad-kpis">
   ${kpi('total', s.total, 'إجمالي المشاركات', 'كل رحلة معرفية بدأت', 'users')}
   ${kpi('completed', s.completed, 'المشاركات المكتملة', 'اكتمل فيها القياسان القبلي والبعدي', 'check')}
   ${kpi('certs', s.certs, 'الشهادات الصادرة', 'شهادات إتمام سارية', 'award')}
   ${kpi('rate', s.rate === null ? '—' : s.rate + '%', 'نسبة إتمام المبادرة', 'المكتملة من إجمالي المشاركات', 'target', rateBar + stages)}
  </div>
  <div class="ad-grid2">
   ${sec('ov-impact', 'قياس الأثر المعرفي', 'مقارنة متوسط القياسين لدى المجموعة نفسها', `
    <div class="ad-impact">${A.charts.prePost(s.avgPre, s.avgPost)}
     ${s.n ? `<p class="ad-diff ${A.narrative.changeKind(s.diff)}"><b data-kpi="diff">${pts(s.diff)}</b><span>نقطة مئوية<br>الفرق بين القياسين</span></p>` : ''}</div>
    <p class="ad-read">${ico('bulb')}<span data-short>${esc(A.narrative.short(s))}</span></p>
    ${s.n ? sample(s) : ''}
    <button type="button" class="ad-btn ghost" data-go="analysis">${ico('gauge')}<span>عرض التحليل المفصل</span></button>`, 'impact')}
   ${sec('ov-tracks', 'توزيع المشاركات حسب المسارات', 'عدد المشاركات والمكتملات في كل مسار', A.charts.counts(c.tracks.map(t => ({ label: L.track(t.track), total: t.total, completed: t.completed }))))}
  </div>
  ${sec('ov-time', 'النشاط الزمني', c.tl.unit === 'week' ? 'عدد المشاركات الجديدة في كل أسبوع' : 'عدد المشاركات الجديدة في كل يوم', A.charts.timeline(c.tl, fmtShort))}
  <div class="ad-quick">
   <div><h2>${ico('file')}التقرير الشامل للمبادرة</h2><p>معاينة تقرير جاهز يجمع الإحصائيات وتحليل النتائج والتوصيات.</p></div>
   <button type="button" class="ad-btn gold lg" data-preview="full">${ico('view')}<span>التقرير الشامل للمبادرة</span></button>
  </div>`;
 }

 /* ============ 2) تحليل النتائج ============ */
 function analysis(c) {
  const s = c.s, N = names();
  const tile = (k, v, label, hint) => `<div class="ad-tile ${k}"><p class="ad-tile-v" data-a="${k}">${v}</p><p class="ad-tile-l">${label}</p>${hint ? `<p class="ad-tile-h">${hint}</p>` : ''}</div>`;
  const lvl1 = `<div class="ad-tiles">
    ${tile('pre', pc(s.avgPre), 'متوسط القياس القبلي', 'قبل الرحلة')}
    ${tile('post', pc(s.avgPost), 'متوسط القياس البعدي', 'بعد الرحلة')}
    ${tile('diff', pts(s.diff), 'الفرق بالنقاط المئوية', 'البعدي ناقص القبلي')}
    ${tile('up', s.n ? s.improved : '—', 'تحسنت النتائج', 'عدد المشاركات')}
    ${tile('same', s.n ? s.same : '—', 'بقيت النتائج ثابتة', s.sameFull ? `منها ${s.sameFull} بالدرجة الكاملة` : 'عدد المشاركات')}
    ${tile('down', s.n ? s.declined : '—', 'انخفضت النتائج', 'عدد المشاركات')}
   </div>${sample(s)}
   <details class="ad-explain"><summary>${ico('about')}ماذا تعني هذه الأرقام؟</summary><ul>
    <li><b>متوسط القياس:</b> متوسط الدرجات محوّلًا إلى نسبة من 100.</li>
    <li><b>الفرق بالنقاط المئوية:</b> كم ارتفع المتوسط أو انخفض. مثلًا من 50% إلى 70% فرق قدره +20 نقطة.</li>
    <li><b>المقارنة عادلة:</b> تُحسب من المشاركات التي اكتمل فيها القياسان كلاهما فقط.</li>
    <li><b>المشاركات لا الأشخاص:</b> المنصة بلا حسابات للمستفيدات، فقد تبدأ المستفيدة أكثر من مشاركة.</li>
    <li><b>قواعد القراءة المكتوبة:</b> لا استنتاج قبل اكتمال ${A.narrative.MIN_N} مشاركات، ولا مقارنة لمسار أو تطبيق فيه أقل من ${A.narrative.MIN_GROUP}، والفرق الأقل من نقطتين يُعد تقاربًا، ومتوسط بعدي أقل من ${A.narrative.STRONG}% يُقترح معه دعم إضافي. هذه قواعد وصفية داخل اللوحة، وليست معايير إحصائية رسمية.</li></ul></details>`;
  const groupCard = (title, icon, x, sub) => `<article class="ad-group">
    <header><span class="ad-g-ic">${ico(icon)}</span><div><h3>${esc(title)}</h3><p>${sub}</p></div>
     ${x.n >= A.narrative.MIN_GROUP ? `<span class="ad-g-diff ${A.narrative.changeKind(x.diff)}">${pts(x.diff)} <small>نقطة</small></span>` : ''}</header>
    ${x.n ? A.charts.prePost(x.avgPre, x.avgPost, { small: true }) : '<p class="ad-nodata">لا توجد نتائج مكتملة.</p>'}
    ${x.n && x.n < A.narrative.MIN_GROUP ? `<p class="ad-warn">${ico('about')}<span>العدد غير كافٍ للمقارنة (أقل من ${A.narrative.MIN_GROUP}).</span></p>` : ''}
   </article>`;
  const lvl2 = `<div class="ad-groups">${c.tracks.map(t => groupCard(L.track(t.track), L.trackIcon[t.track], t, `المكتملات: <b data-n>${t.n}</b> من ${t.total}`)).join('')}</div>`;
  const lvl3 = `<div class="ad-groups apps">${c.apps.map(a => groupCard(L.app[a.app], L.appIcon[a.app], a, `المشمولات في التحليل: <b data-n>${a.n}</b>`)).join('')}</div>
   <p class="ad-note">${ico('about')}<span>كل تطبيق يُقاس بسؤالين في كل قياس، ويُحسب من مسارَي التطبيق فقط.</span></p>`;
  const r = A.narrative.reading(s, c.tracks, c.apps, N);
  const reading = `<div class="ad-reading ${r.level}" data-reading="${r.level}">
    ${r.paragraphs.map(p => `<p>${esc(p)}</p>`).join('')}
    ${r.recs.length ? `<h3>${ico('bulb')}توصيات تطويرية</h3><ol>${r.recs.map(x => `<li>${esc(x)}</li>`).join('')}</ol>` : ''}
    ${r.level === 'ok' ? `<p class="ad-caveat">${ico('shield')}<span>${esc(r.caveat)}</span></p>` : ''}
   </div>`;
  return `${sec('an-1', 'التحليل العام', 'الصورة الكاملة لنتائج القياسين', lvl1)}
   ${sec('an-2', 'تحليل المسارات', 'متوسط القياسين القبلي والبعدي في كل مسار', lvl2)}
   ${sec('an-3', 'تحليل التطبيقات', 'متوسط القياسين في أسئلة كل تطبيق من التطبيقات الستة', lvl3)}
   ${sec('an-4', 'القراءة التحليلية لنتائج المبادرة', 'نص يُكتب تلقائيًا من الأرقام المعروضة أعلاه', reading, 'reading')}`;
 }

 /* ============ 3) سجل المستفيدات ============ */
 const PAGE = 20;
 function records(c) {
  const q = c.q, all = c.rec, rows = all.slice(0, c.shown || PAGE);
  const opt = (v, t, cur) => `<option value="${v}"${cur === v ? ' selected' : ''}>${t}</option>`;
  const tools = `<div class="ad-rtools" role="search">
    <label class="ad-field ad-search"><span>البحث بالاسم</span><span class="ad-input">${ico('search')}<input type="search" id="adSearch" value="${esc(q.search || '')}" placeholder="اكتبي اسم المستفيدة" autocomplete="off"></span></label>
    <label class="ad-field"><span>حالة الإتمام</span><select id="adDone">${opt('all', 'الكل', q.done)}${opt('done', 'مكتملة', q.done)}${opt('open', 'غير مكتملة', q.done)}</select></label>
    <label class="ad-field"><span>حالة الشهادة</span><select id="adCert">${opt('all', 'الكل', q.cert)}${opt('valid', 'صادرة', q.cert)}${opt('none', 'لم تصدر', q.cert)}${opt('revoked', 'ملغاة', q.cert)}</select></label>
    <button type="button" class="ad-btn ghost" data-clear>${ico('close')}<span>مسح عوامل التصفية</span></button>
   </div>
   <p class="ad-count" role="status" aria-live="polite">عدد النتائج: <b id="adCount">${all.length}</b> من ${c.rows.length} مشاركة</p>`;
  const more = all.length > rows.length ? `<div class="ad-moreRows"><p>المعروض ${rows.length} من ${all.length}</p><button type="button" class="ad-btn ghost" data-more>${ico('next')}<span>عرض المزيد</span></button></div>` : '';
  if (!rows.length) return sec('rc', 'سجل المستفيدات', 'اضغطي على اسم المستفيدة لعرض تفاصيل مشاركتها', `${tools}<div class="ad-empty">${ico('search')}<p>${c.rows.length ? 'لا توجد نتائج مطابقة للبحث أو للتصفية المحددة.' : 'لا توجد مشاركات في المسار والفترة المحددين.'}</p>${c.rows.length || c.f.track !== 'all' || c.f.period !== 'all' ? '<button type="button" class="ad-btn" data-clear>مسح عوامل التصفية</button>' : ''}</div>`);
  const name = x => `<button type="button" class="ad-name" data-person="${x.id}">${esc(x.display_name)}</button>`;
  const table = `<div class="ad-table-wrap"><table class="ad-table"><caption class="u-sr">سجل المستفيدات</caption><thead><tr>
    <th scope="col">اسم المستفيدة</th><th scope="col">المسار</th><th scope="col">القبلي</th><th scope="col">البعدي</th><th scope="col">الفرق</th><th scope="col">حالة المشاركة</th><th scope="col">تاريخ الإتمام</th><th scope="col">الشهادة</th><th scope="col">الرقم المرجعي</th></tr></thead>
    <tbody>${rows.map(x => `<tr data-row="${x.id}"><th scope="row">${name(x)}</th><td>${esc(L.track(x.track))}</td><td>${pc(x.pre_percent)}</td><td>${pc(x.post_percent)}</td><td>${x.diff_points === null ? '—' : pts(x.diff_points)}</td><td>${stageChip(x)}</td><td>${x.completed_at ? fmtDate(x.completed_at) : '—'}</td><td>${certChip(x)}</td><td>${x.certificate_ref ? `<bdi dir="ltr" class="ad-ref">${x.certificate_ref}</bdi>` : '—'}</td></tr>`).join('')}</tbody></table></div>`;
  const cards = `<ul class="ad-rcards">${rows.map(x => `<li data-row="${x.id}">
    <div class="ad-rc-h">${name(x)}<span>${esc(L.track(x.track))}</span></div>
    <dl><div><dt>القبلي</dt><dd>${pc(x.pre_percent)}</dd></div><div><dt>البعدي</dt><dd>${pc(x.post_percent)}</dd></div><div><dt>الفرق</dt><dd>${x.diff_points === null ? '—' : pts(x.diff_points)}</dd></div></dl>
    <p class="ad-rc-s">${stageChip(x)}${certChip(x)}</p></li>`).join('')}</ul>`;
  return sec('rc', 'سجل المستفيدات', 'اضغطي على اسم المستفيدة لعرض تفاصيل مشاركتها', tools + table + cards + more);
 }

 /* تفاصيل مستفيدة (قراءة فقط، دون رموز سرية أو بيانات تقنية) */
 function person(x) {
  const step = (done, label, t) => `<li class="${done ? 'done' : ''}">${ico(done ? 'check' : 'pending')}<span><b>${label}</b><small>${done ? fmtDate(t) : 'لم تتم بعد'}</small></span></li>`;
  return `<header class="ad-dlg-h"><div><p class="ad-dlg-k">تفاصيل المشاركة</p><h2 id="dlgTitle">${esc(x.display_name)}</h2><p>${esc(L.track(x.track))}</p></div></header>
   <ol class="ad-steps">${step(true, 'بدء الرحلة', x.started_at)}${step(!!x.pre_submitted_at, 'القياس القبلي', x.pre_submitted_at)}${step(!!x.ack_at, 'الاطلاع على المحتوى', x.ack_at)}${step(!!x.completed_at, 'القياس البعدي وإتمام الرحلة', x.completed_at)}</ol>
   <dl class="ad-dl">
    <div><dt>نتيجة القياس القبلي</dt><dd>${x.pre_correct === null ? '—' : `${pc(x.pre_percent)} <small>(${x.pre_correct} من 6)</small>`}</dd></div>
    <div><dt>نتيجة القياس البعدي</dt><dd>${x.post_correct === null ? '—' : `${pc(x.post_percent)} <small>(${x.post_correct} من 6)</small>`}</dd></div>
    <div><dt>فرق القياس</dt><dd>${x.diff_points === null ? '—' : pts(x.diff_points) + ' نقطة'} ${resChip(x)}</dd></div>
    <div><dt>حالة المشاركة</dt><dd>${stageChip(x)} <small>${L.stage[x.status]}</small></dd></div>
    <div><dt>الشهادة</dt><dd>${certChip(x)}</dd></div>
    <div><dt>الرقم المرجعي للشهادة</dt><dd>${x.certificate_ref ? `<bdi dir="ltr" class="ad-ref">${x.certificate_ref}</bdi>` : '—'}</dd></div>
   </dl>
   <p class="ad-note">${ico('shield')}<span>للاطلاع فقط: لا يمكن تعديل نتائج القياسات أو حذف المشاركات من اللوحة.</span></p>`;
 }

 /* ============ 4) التقارير والشواهد ============ */
 const REPORTS = [
  { id: 'full', t: 'التقرير الشامل للمبادرة', f: ['PDF'], icon: 'file', d: 'غلاف رسمي، والتعريف بالمبادرة وأهدافها، وإحصائيات المشاركات والشهادات، وتحليل النتائج والرسوم، والقراءة التحليلية والتوصيات.' },
  { id: 'impact', t: 'تقرير قياس الأثر', f: ['PDF'], icon: 'gauge', d: 'نتائج القياسين القبلي والبعدي، وتحليل المسارات الأربعة والتطبيقات الستة، ومؤشرات التحسن والثبات والانخفاض، والقراءة التحليلية.' },
  { id: 'people', t: 'كشف المستفيدات', f: ['Excel'], icon: 'users', d: 'أسماء المستفيدات ومساراتهن ونتائج القياسين وحالة الإتمام والشهادات.' },
  { id: 'certs', t: 'كشف الشهادات الصادرة', f: ['PDF', 'Excel'], icon: 'award', d: 'أسماء الحاصلات على الشهادات ومساراتهن وتواريخ الإصدار والأرقام المرجعية.' }
 ];
 function reports(c) {
  return `<div class="ad-reports">${REPORTS.map((r, k) => `<article class="ad-report" data-report="${r.id}">
    <span class="ad-rp-n" aria-hidden="true">${k + 1}</span>
    <span class="ad-rp-ic">${ico(r.icon)}</span>
    <h2>${r.t}</h2><p class="ad-rp-f">${r.f.map(x => `<span class="ad-fmt ${x.toLowerCase()}">${x}</span>`).join('')}</p>
    <p class="ad-rp-d">${r.d}</p>
    <div class="ad-rp-act">${r.f.map(f => `<button type="button" class="ad-btn" data-preview="${r.id}" data-fmt="${f}">${ico('view')}<span>معاينة${r.f.length > 1 ? ' ' + f : ''}</span></button>`).join('')}
     ${r.f.map(f => `<button type="button" class="ad-btn gold" data-export="${r.id}" data-fmt="${f}" aria-describedby="dl-note">${ico('download')}<span>تحميل ${f}</span></button>`).join('')}</div>
   </article>`).join('')}</div>
   <p class="ad-note" id="dl-note">${ico('about')}<span>${A.data.mode === 'demo' ? 'نسخة تجريبية: الملفات ببيانات افتراضية وعليها وسم «نسخة تجريبية». ' : ''}يُنشأ الملف عند الطلب بالمسار والفترة المحددين أعلى الصفحة، ولا تُحفظ منه نسخة في المنصة. كشفا المستفيدات والشهادات فيهما أسماء: احفظيهما في مكان آمن.</span></p>`;
 }

 A.views = { PAGE, overview, analysis, records, person, reports, REPORTS, names };
})(window.SL = window.SL || {});
