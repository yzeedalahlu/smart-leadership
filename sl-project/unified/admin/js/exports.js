/* =====================================================================
   لوحة القيادة المدرسية · تصدير التقارير (PDF وExcel) عند الطلب
   - البيانات نفسها المعروضة في اللوحة (المسار والفترة المحددان)، فتتطابق
     الأرقام مع ما تراه المديرة. لا تُحفظ نسخ من الملفات في أي مكان.
   - التقرير الشامل وتقرير قياس الأثر لا يتضمنان أسماء المستفيدات.
   - كشف المستفيدات وكشف الشهادات للمديرة فقط (بجلستها المصرح لها).
   - أسماء الملفات واضحة وتتضمن تاريخ التصدير.
   ===================================================================== */
(function (SL) {
 'use strict';
 const A = SL.admin;
 const L = () => A.labels;
 const pc = v => v === null || v === undefined ? '—' : v + '%';
 const pts = v => v === null || v === undefined ? '—' : (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v);
 const today = () => new Date(Date.now() + 3 * 36e5).toISOString().slice(0, 10);
 const PRINCIPAL = 'أ. هيفاء خالد الثبيتي';
 /* global about, cover */
 const SCHOOL = () => 'مدرسة ' + (typeof cover !== 'undefined' ? cover.school : '');
 const demo = () => A.data.mode === 'demo';
 const WATERMARK = 'نسخة تجريبية — بيانات افتراضية';

 function save(blob, name) {
  const url = URL.createObjectURL(blob), a = document.createElement('a');
  a.href = url; a.download = name; a.rel = 'noopener';
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
 }
 const fileName = (title, ext) => `${title} - مبادرة القيادة الذكية - ${today()}.${ext}`;
 const trackText = c => !c.f.track || c.f.track === 'all' ? 'جميع المسارات' : L().track(c.f.track);

 /* شعار الوزارة نقطيًا من ملف SVG المعتمد (لا يُرسل إلى أي خدمة) */
 let LOGO = null;
 async function logo() {
  if (LOGO) return LOGO;
  const img = new Image(); img.decoding = 'sync';
  img.src = '../assets/moe-logo.svg';
  await img.decode();
  const W = 812, H = Math.round(W * 411 / 541), cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const g = cv.getContext('2d'); g.drawImage(img, 0, 0, W, H);
  const d = g.getImageData(0, 0, W, H);
  LOGO = { width: W, height: H, rgba: new Uint8Array(d.data.buffer.slice(0)) };
  return LOGO;
 }

 async function report(title, c, subtitle) {
  const mod = await import('./report-pdf.js');
  const R = await mod.create({ fontBase: '../assets/fonts/pdf/', title, dateLine: `تاريخ التقرير: ${A.fmtDate(new Date().toISOString())}`, watermark: demo() ? WATERMARK : '' });
  let lg = null; try { lg = await logo(); } catch (e) { /* يُكمل التقرير دون الشعار */ }
  await R.cover({ logo: lg, school: SCHOOL(), title, subtitle, credit: `إعداد المبادرة وتنفيذها: ${PRINCIPAL}`, watermark: demo() ? WATERMARK : '',
   meta: [['المسار', trackText(c)], ['الفترة', A.previews.periodText(c)], ['أساس الفترة', 'تاريخ بدء المشاركة'], ['تاريخ البيانات', A.fmtTime(c.asOf)], ['تاريخ التقرير', A.fmtDate(new Date().toISOString())]] });
  return R;
 }
 const kpis = (R, s) => R.kpis([
  { v: String(s.total), t: 'إجمالي المشاركات' }, { v: String(s.completed), t: 'المشاركات المكتملة' },
  { v: s.rate === null ? '—' : s.rate + '%', t: 'نسبة الإتمام', accent: '#C9A45C' }, { v: String(s.certs), t: 'الشهادات الصادرة', accent: '#C9A45C' }]);
 function impactSection(R, c) {
  const s = c.s;
  R.kpis([{ v: pc(s.avgPre), t: 'متوسط القياس القبلي', accent: '#C9A45C' }, { v: pc(s.avgPost), t: 'متوسط القياس البعدي' }, { v: pts(s.diff), t: 'الفرق (نقطة مئوية)', accent: '#14525C' }, { v: String(s.n), t: 'المشاركات المشمولة' }]);
  R.table(['تحسنت النتائج', 'بقيت ثابتة', 'منها بالدرجة الكاملة', 'انخفضت النتائج'], [[s.improved, s.same, s.sameFull, s.declined]], { align: ['center', 'center', 'center', 'center'] });
  R.para(`المتوسطات محسوبة من المشاركات التي اكتمل فيها القياسان القبلي والبعدي (${s.n}) فقط، فتكون المقارنة على المجموعة نفسها.`, { size: 9, color: '#5C7478' });
 }
 function trackSection(R, c) {
  const t = c.tracks;
  R.bars(t.map(x => ({ label: L().track(x.track), sub: `المكتملة: ${x.n}`, pre: x.avgPre, post: x.avgPost })));
  R.table(['المسار', 'المشاركات', 'المكتملة', 'القبلي', 'البعدي', 'الفرق'], t.map(x => [L().track(x.track), x.total, x.n, pc(x.avgPre), pc(x.avgPost), pts(x.diff)]), { widths: [2.6, 1, 1, 1, 1, 1], align: ['right', 'center', 'center', 'center', 'center', 'center'] });
 }
 function appSection(R, c) {
  R.bars(c.apps.map(x => ({ label: L().app[x.app], sub: `المشمولات: ${x.n}`, pre: x.avgPre, post: x.avgPost })), { labelW: 52 });
  R.table(['التطبيق', 'المشمولات', 'القبلي', 'البعدي', 'الفرق'], c.apps.map(x => [L().app[x.app], x.n, pc(x.avgPre), pc(x.avgPost), pts(x.diff)]), { widths: [2.8, 1, 1, 1, 1], align: ['right', 'center', 'center', 'center', 'center'] });
  R.para('نتيجة كل تطبيق من سؤاليه في القياس (من 2)، وتشمل المشاركات المكتملة في المسارين اللذين يتضمنانه.', { size: 9, color: '#5C7478' });
 }
 function readingSection(R, c) {
  const r = A.narrative.reading(c.s, c.tracks, c.apps, A.views.names());
  r.paragraphs.forEach(p => R.para(p));
  if (r.recs.length) { R.heading('التوصيات', 2); R.bullets(r.recs, { numbered: true }); }
  if (r.level === 'ok') R.note(r.caveat);
  return r;
 }
 const METHOD = [
  'تُقاس معرفة المستفيدة بستة أسئلة قبل الاطلاع على محتوى الكتيب (القياس القبلي) وستة أسئلة بعده (القياس البعدي)، سؤالان لكل تطبيق من تطبيقات مسارها الثلاثة.',
  'التصحيح والحساب في قاعدة البيانات نفسها، والنسبة المئوية لكل مشاركة = عدد الإجابات الصحيحة × 100 ÷ 6، والفرق بالنقاط المئوية = متوسط البعدي − متوسط القبلي.',
  'المتوسطات من المشاركات المكتملة فقط، والأعداد «مشاركات» لا «أشخاص»؛ فالمنصة لا تتطلب حسابات للمستفيدات.',
  'الفترة تُحسب بتاريخ بدء المشاركة. والقراءة التحليلية نص يُكتب آليًا بقواعد ثابتة من الأرقام نفسها، ولا تُستنتج منها أحكام عند قلة المشاركات.'
 ];

 async function full(c) {
  const R = await report('التقرير الشامل للمبادرة', c, SL.content.approved.tagline);
  const ap = SL.content.approved, s = c.s;
  R.newPage();
  R.heading('التعريف بالمبادرة'); ap.intro.forEach(t => R.para(t));
  if (typeof about !== 'undefined') {
   R.heading('أهداف المبادرة'); R.bullets(about.goals.map(g => `${g.t}: ${g.d}`), { numbered: true });
   R.heading('الفئات المستفيدة'); R.bullets(about.roles.map(x => `${x.t}`));
  }
  R.heading('المسارات الأربعة');
  R.table(['المسار', 'الفئة', 'التطبيقات'], A.analytics.TRACKS.map(t => [L().track(t), SL.content.tracks.byId[t].roleFull, A.analytics.TRACK_APPS[t].map(a => L().app[a]).join('، ')]), { widths: [1.6, 1, 2.6] });
  R.heading('التطبيقات الستة');
  R.table(['التطبيق', 'الوصف'], A.analytics.APPS.map((a, k) => [L().app[a], typeof about !== 'undefined' && about.apps[k] ? about.apps[k].d : '']), { widths: [1.3, 3] });
  R.heading('آلية التنفيذ');
  R.bullets(['تبدأ المستفيدة رحلتها باختيار مسارها وكتابة اسمها كما سيظهر في الشهادة.', 'تجيب عن القياس القبلي، ثم تطّلع على محتوى الكتيب التفاعلي ومقاطع الشرح والمحتوى الإثرائي.', 'تقرّ بالاطلاع، ثم تجيب عن القياس البعدي وتطّلع على نتيجة الأثر.', 'تؤكد اسمها وتُصدر شهادة الإتمام الموقّعة برقم مرجعي يمكن التحقق منه.'], { numbered: true });
  R.heading('إحصائيات المشاركات والإتمام');
  kpis(R, s);
  R.table(['مكتملة', 'غير مكتملة', 'بدأت الرحلة فقط', 'أتمّت القياس القبلي', 'اطّلعت على المحتوى'], [[s.completed, s.incomplete, s.stages.started, s.stages.pre, s.stages.ack]], { align: ['center', 'center', 'center', 'center', 'center'] });
  R.heading('توزيع المشاركات حسب المسارات', 2);
  R.counts(c.tracks.map(t => ({ label: L().track(t.track), total: t.total, completed: t.completed })));
  R.heading('الشهادات', 2);
  const revoked = c.rows.filter(x => x.certificate_status === 'revoked').length, pending = c.rows.filter(x => x.certificate_status === 'pending').length;
  R.table(['الشهادات السارية', 'مكتملة دون شهادة سارية', 'قيد الإصدار', 'ملغاة'], [[s.certs, s.completedNoCert, pending, revoked]], { align: ['center', 'center', 'center', 'center'] });
  R.heading('نتائج القياسين القبلي والبعدي'); impactSection(R, c);
  R.heading('تحليل المسارات'); trackSection(R, c);
  R.heading('تحليل التطبيقات'); appSection(R, c);
  R.heading('القراءة التحليلية والتوصيات'); const r = readingSection(R, c);
  R.heading('ملاحظات منهجية'); R.bullets(METHOD, { size: 9.5 });
  R.heading('الخاتمة');
  R.para(r.level === 'ok' ? 'يعرض هذا التقرير صورة شاملة لمشاركة المستفيدات في مبادرة القيادة الذكية ونتائج قياس الأثر في المسار والفترة المحددين. وتبقى قراءة النتائج وصفية للمجموعة المشاركة، وتُستكمل بملاحظات الميدان لدعم قرارات التطوير.'
   : 'يعرض هذا التقرير بيانات المشاركة المتاحة في المسار والفترة المحددين. ولم يبلغ عدد المشاركات المكتملة الحد اللازم لقراءة تحليلية، فتُستكمل القراءة بعد اكتمال عدد أكبر من المشاركات.');
  save(new Blob([await R.save()], { type: 'application/pdf' }), fileName('التقرير الشامل للمبادرة', 'pdf'));
 }

 async function impact(c) {
  const R = await report('تقرير قياس الأثر لمبادرة القيادة الذكية', c);
  const s = c.s;
  R.newPage();
  R.heading('هدف القياس');
  R.para('قياس التغير في معرفة المستفيدات بتطبيقات المبادرة الستة وتوظيفها، بمقارنة نتائج القياس القبلي بنتائج القياس البعدي للمشاركات نفسها.');
  R.heading('المنهجية'); R.bullets(METHOD, { size: 9.5 });
  R.heading('المشاركات المشمولة');
  R.table(['إجمالي المشاركات', 'المكتملة (المشمولة في القياس)', 'غير المكتملة'], [[s.total, s.n, s.incomplete]], { align: ['center', 'center', 'center'] });
  R.heading('نتائج القياسين'); impactSection(R, c);
  R.heading('المقارنة حسب المسارات'); trackSection(R, c);
  R.heading('المقارنة حسب التطبيقات'); appSection(R, c);
  R.heading('القراءة التحليلية والتوصيات'); readingSection(R, c);
  R.heading('حدود القياس');
  R.bullets([
   'المقارنة وصفية لمجموعة المشاركات المكتملة، ولا تُعد دليلًا سببيًا على أثر المبادرة وحدها.',
   `حجم العينة ${s.n}${s.n < 10 ? '، وهو صغير فتُقرأ النتائج بحذر' : ''}، والمسارات والتطبيقات ذات الأعداد القليلة لا تدخل في المقارنات التحليلية.`,
   'الأسئلة ستة في كل قياس، فيتغير متوسط النسبة بمقدار كبير عند اختلاف إجابة واحدة لدى عدد قليل من المشاركات.',
   'قد تسهم عوامل أخرى في التغير، مثل الألفة بنمط الأسئلة أو التعلم من مصادر أخرى.'], { size: 9.5 });
  save(new Blob([await R.save()], { type: 'application/pdf' }), fileName('تقرير قياس الأثر', 'pdf'));
 }

 /* كشف المستفيدات (Excel) */
 const ymd = t => t ? A.analytics.day(t) : null;
 const partStatus = x => x.status === 'completed' ? 'مكتملة' : 'غير مكتملة — ' + L().stage[x.status];
 const certStatus = x => ({ valid: 'سارية', revoked: 'ملغاة', pending: 'قيد الإصدار', none: 'لم تصدر' })[x.certificate_status] || 'لم تصدر';
 function people(c) {
  const rows = c.rows.slice().sort((a, b) => a.started_at < b.started_at ? -1 : 1);
  const blob = A.xlsx.build({
   sheet: 'كشف المستفيدات',
   title: 'كشف المستفيدات · مبادرة القيادة الذكية',
   notes: [`${SCHOOL()} · المسار: ${trackText(c)} · الفترة: ${A.previews.periodText(c)} (بحسب تاريخ بدء المشاركة)`, `تاريخ التصدير: ${today()} · عدد المشاركات: ${rows.length}${demo() ? ' · ' + WATERMARK : ''} · سري: للاستخدام الداخلي لإدارة المدرسة`],
   columns: [{ t: 'م', w: 6, type: 'int' }, { t: 'الاسم', w: 30 }, { t: 'المسار', w: 22 }, { t: 'تاريخ البدء', w: 13, type: 'date' }, { t: 'القياس القبلي %', w: 12, type: 'int' }, { t: 'القياس البعدي %', w: 12, type: 'int' }, { t: 'الفرق (نقطة)', w: 11, type: 'int' }, { t: 'حالة المشاركة', w: 26 }, { t: 'تاريخ الإتمام', w: 13, type: 'date' }, { t: 'حالة الشهادة', w: 13 }, { t: 'الرقم المرجعي', w: 21 }, { t: 'تاريخ إصدار الشهادة', w: 15, type: 'date' }],
   rows: rows.map((x, n) => [n + 1, x.display_name, L().track(x.track), ymd(x.started_at), x.pre_percent, x.post_percent, x.diff_points, partStatus(x), ymd(x.completed_at), certStatus(x), x.certificate_status === 'valid' ? x.certificate_ref : null, x.certificate_status === 'valid' ? ymd(x.certificate_issued_at) : null])
  });
  save(blob, fileName('كشف المستفيدات', 'xlsx'));
 }

 /* سجل الشهادات: من القاعدة (السارية والملغاة) بالمسار والفترة نفسيهما */
 async function certList(c) {
  let list;
  if (A.data.mode === 'live') {
   list = []; let off = 0;
   for (let i = 0; i < 100; i++) {
    const r = await A.auth.rpc('sl_admin_certificates', { p_limit: 1000, p_offset: off });
    if (!r || !Array.isArray(r.rows)) throw new A.auth.AuthError('server');
    list.push(...r.rows);
    if (r.next_offset == null) break;
    off = r.next_offset;
   }
  } else list = c.all.filter(x => x.certificate_status === 'valid' || x.certificate_status === 'revoked').map(x => ({ ref_no: x.certificate_ref || '—', name_on_cert: x.display_name, track: x.track, status: x.certificate_status, issued_at: x.certificate_issued_at || x.started_at, revoked_at: x.certificate_revoked_at || null, participation_started_at: x.started_at }));
  const { from, to } = A.analytics.range(c.f, c.asOf), day = A.analytics.day;
  return list.filter(x => x.status !== 'pending' && (!c.f.track || c.f.track === 'all' || x.track === c.f.track)
   && (!from || day(x.participation_started_at) >= from) && (!to || day(x.participation_started_at) <= to))
   .sort((a, b) => (a.status === b.status ? 0 : a.status === 'valid' ? -1 : 1) || (a.issued_at < b.issued_at ? -1 : 1));
 }
 async function certs(c, fmt) {
  const list = await certList(c);
  const valid = list.filter(x => x.status === 'valid').length, revoked = list.length - valid;
  const st = x => x.status === 'valid' ? 'سارية' : 'ملغاة';
  if (fmt === 'Excel') {
   const blob = A.xlsx.build({
    sheet: 'كشف الشهادات',
    title: 'كشف الشهادات · مبادرة القيادة الذكية',
    notes: [`${SCHOOL()} · المسار: ${trackText(c)} · الفترة: ${A.previews.periodText(c)} (بحسب تاريخ بدء المشاركة)`, `تاريخ التصدير: ${today()} · السارية: ${valid} · الملغاة: ${revoked} (لا تُحسب ضمن السارية)${demo() ? ' · ' + WATERMARK : ''}`],
    columns: [{ t: 'م', w: 6, type: 'int' }, { t: 'الاسم في الشهادة', w: 30 }, { t: 'المسار', w: 22 }, { t: 'الرقم المرجعي', w: 21 }, { t: 'تاريخ الإصدار', w: 14, type: 'date' }, { t: 'الحالة', w: 10 }, { t: 'تاريخ الإلغاء', w: 14, type: 'date' }],
    rows: list.map((x, n) => [n + 1, x.name_on_cert, L().track(x.track), x.ref_no, ymd(x.issued_at), st(x), x.revoked_at ? ymd(x.revoked_at) : null])
   });
   save(blob, fileName('كشف الشهادات', 'xlsx')); return;
  }
  const R = await report('كشف الشهادات', c);
  R.newPage();
  R.kpis([{ v: String(valid), t: 'الشهادات السارية' }, { v: String(revoked), t: 'الشهادات الملغاة', accent: '#A23B22' }]);
  R.para('الملغاة لا تُحسب ضمن السارية، وقد تشمل شهادات استُبدلت بأخرى بعد تصحيح الاسم. والفترة بحسب تاريخ بدء المشاركة، كما في اللوحة.', { size: 9, color: '#5C7478' });
  R.table(['م', 'الاسم في الشهادة', 'المسار', 'الرقم المرجعي', 'تاريخ الإصدار', 'الحالة'],
   list.map((x, n) => [n + 1, x.name_on_cert, L().track(x.track), x.ref_no, ymd(x.issued_at), st(x)]),
   { widths: [.45, 2.3, 1.7, 1.7, 1.1, .8], align: ['center', 'right', 'right', 'center', 'center', 'center'], empty: 'لا توجد شهادات في المسار والفترة المحددين.' });
  save(new Blob([await R.save()], { type: 'application/pdf' }), fileName('كشف الشهادات', 'pdf'));
 }

 async function run(id, fmt, c) {
  if (id === 'full') return full(c);
  if (id === 'impact') return impact(c);
  if (id === 'people') return people(c);
  if (id === 'certs') return certs(c, fmt);
  throw new Error('unknown report');
 }
 A.exports = { run, fileName };
})(window.SL = window.SL || {});
