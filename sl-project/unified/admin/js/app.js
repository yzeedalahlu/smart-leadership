/* =====================================================================
   لوحة القيادة المدرسية · التشغيل: الدخول والأقسام والتصفية وحالات الاتصال
   - النسخة الفعلية (live): دخول Supabase Auth، والبيانات من الخادم بجلسة
     المديرة فقط؛ والصلاحية تفرضها قاعدة البيانات لا الواجهة.
   - النموذج التجريبي (demo): للتطوير والاختبار المحلي فقط، حين لا يكون
     الاتصال مضبوطًا ويُطلب ?demo= صراحة؛ لا يظهر في النسخة الفعلية.
   - أربعة أقسام فقط، وحالة تصفية مشتركة فتتطابق الأرقام في كل الصفحات.
   - حالات واضحة: التحميل، وانقطاع الإنترنت، وتعذر الاتصال، وانتهاء الجلسة،
     والحساب غير المصرح له، وعدم وجود مشاركات أو نتائج مطابقة.
   ===================================================================== */
(function (SL) {
 'use strict';
 const A = SL.admin;
 const $ = (s, r = document) => r.querySelector(s);
 const $$ = (s, r = document) => [...r.querySelectorAll(s)];
 const ico = A.ico;
 const MODE = A.data.mode;
 const DEMO_KEY = 'sl-admin-demo-session';
 const SECTIONS = [
  { id: 'overview', t: 'نظرة عامة', icon: 'index' },
  { id: 'analysis', t: 'تحليل النتائج', icon: 'gauge' },
  { id: 'records', t: 'سجل المستفيدات', icon: 'users' },
  { id: 'reports', t: 'التقارير والشواهد', icon: 'file' }
 ];
 const blankF = () => ({ track: 'all', period: 'all', from: '', to: '' });
 const blankQ = () => ({ search: '', done: 'all', cert: 'all' });
 const st = { data: null, f: blankF(), q: blankQ(), sec: 'overview', shown: 0, recovery: null, busy: false };

 /* ============================ الدخول ============================ */
 function login(notice, kind) {
  document.body.dataset.view = 'login';
  $('#adApp').innerHTML = '';
  $('#adLogin').hidden = false;
  const n = $('#lgNotice');
  n.textContent = notice || ''; n.className = 'ad-login-notice' + (kind ? ' ' + kind : '');
  showPanel(st.recovery ? 'new' : 'login');
  const f = st.recovery ? $('#lgNew1') : $('#lgEmail'); if (f && !f.disabled) f.focus();
 }
 function showPanel(p) {
  $('#lgForm').hidden = p !== 'login'; $('#lgForgot').hidden = p !== 'login';
  $('#lgNewForm').hidden = p !== 'new';
  if (p !== 'login') $('#lgReset').hidden = true;
 }
 function busy(btn, on, label) {
  if (!btn) return;
  if (on) { btn._t = btn.textContent; btn.disabled = true; btn.setAttribute('aria-busy', 'true'); btn.textContent = label; }
  else { btn.disabled = false; btn.removeAttribute('aria-busy'); if (btn._t) btn.textContent = btn._t; }
 }
 function eye(btn, input) {
  const show = input.type === 'password';
  input.type = show ? 'text' : 'password';
  btn.setAttribute('aria-pressed', show);
  $('span', btn).textContent = show ? 'إخفاء' : 'إظهار';
  $('use', btn).setAttribute('href', show ? '#i-eyeoff' : '#i-view');
 }
 const validEmail = v => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
 function initLogin() {
  const form = $('#lgForm'), err = $('#lgErr');
  if (MODE === 'demo') $('#lgDemo').hidden = false;
  if (MODE === 'none') {
   $('#lgConfig').hidden = false;
   $$('#lgForm input, #lgForm button, #lgForgot').forEach(x => x.disabled = true);
  }
  $('#lgEye').addEventListener('click', e => eye(e.currentTarget, $('#lgPass')));
  $('#lgNewEye').addEventListener('click', e => { eye(e.currentTarget, $('#lgNew1')); $('#lgNew2').type = $('#lgNew1').type; });
  form.addEventListener('submit', async e => {
   e.preventDefault();
   const em = $('#lgEmail').value.trim(), pw = $('#lgPass').value;
   const bad = !validEmail(em) ? ['lgEmail', 'اكتبي البريد الإلكتروني بصيغة صحيحة، مثل: name@example.com'] : !pw ? ['lgPass', 'اكتبي كلمة المرور.'] : null;
   $$('#lgForm input').forEach(i => i.removeAttribute('aria-invalid'));
   $('#lgNotice').textContent = '';
   if (bad) { err.textContent = bad[1]; $('#' + bad[0]).setAttribute('aria-invalid', 'true'); $('#' + bad[0]).focus(); return; }
   err.textContent = '';
   const btn = $('#lgForm button[type=submit]');
   if (MODE === 'demo') { form.reset(); try { sessionStorage.setItem(DEMO_KEY, '1'); } catch (x) { /* */ } enter(); return; }
   busy(btn, true, 'جارٍ تسجيل الدخول…');
   try {
    await A.auth.signIn(em, pw);
    form.reset(); $('#lgPass').type = 'password';
    busy(btn, false);
    enter();
   } catch (x) {
    busy(btn, false);
    err.textContent = A.auth.message(x);
    $('#lgPass').value = ''; $('#lgPass').focus();
   }
  });
  $('#lgForgot').addEventListener('click', () => { $('#lgReset').hidden = false; $('#lgResetEmail').value = $('#lgEmail').value.trim(); $('#lgResetEmail').focus(); });
  $('#lgResetForm').addEventListener('submit', async e => {
   e.preventDefault();
   const msg = $('#lgResetMsg'), em = $('#lgResetEmail').value.trim();
   if (!validEmail(em)) { msg.textContent = 'اكتبي البريد الإلكتروني بصيغة صحيحة.'; msg.className = 'ad-reset-msg err'; return; }
   if (MODE === 'demo') { msg.textContent = 'هذا نموذج تجريبي، ولن يُرسل أي بريد.'; msg.className = 'ad-reset-msg'; return; }
   const btn = $('#lgResetForm button[type=submit]');
   busy(btn, true, 'جارٍ الإرسال…');
   try {
    await A.auth.recover(em);
    msg.textContent = 'إذا كان هذا البريد مسجلًا للوحة، فستصلكِ رسالة فيها رابط لتعيين كلمة مرور جديدة. افتحي الرابط من الجهاز نفسه.';
    msg.className = 'ad-reset-msg';
   } catch (x) { msg.textContent = A.auth.message(x); msg.className = 'ad-reset-msg err'; }
   busy(btn, false);
  });
  $('#lgResetClose').addEventListener('click', () => { $('#lgReset').hidden = true; $('#lgResetMsg').textContent = ''; $('#lgForgot').focus(); });
  // تعيين كلمة مرور جديدة بعد فتح رابط الاستعادة
  $('#lgNewForm').addEventListener('submit', async e => {
   e.preventDefault();
   const p1 = $('#lgNew1').value, p2 = $('#lgNew2').value, er = $('#lgNewErr');
   if (p1.length < 8) { er.textContent = 'اختاري كلمة مرور من 8 أحرف على الأقل.'; $('#lgNew1').focus(); return; }
   if (p1 !== p2) { er.textContent = 'كلمتا المرور غير متطابقتين.'; $('#lgNew2').focus(); return; }
   const btn = $('#lgNewForm button[type=submit]');
   busy(btn, true, 'جارٍ الحفظ…');
   try {
    await A.auth.setPassword(st.recovery, p1);
    st.recovery = null; $('#lgNewForm').reset(); er.textContent = '';
    busy(btn, false);
    login('تم تعيين كلمة المرور الجديدة. سجّلي الدخول بها الآن.', 'ok');
   } catch (x) {
    busy(btn, false);
    if (x.kind === 'expired') { st.recovery = null; login('انتهت صلاحية رابط الاستعادة. اطلبي رابطًا جديدًا من «نسيتِ كلمة المرور؟».', 'warn'); }
    else er.textContent = A.auth.message(x);
   }
  });
 }

 /* ============================ اللوحة ============================ */
 async function enter() {
  $('#adLogin').hidden = true;
  document.body.dataset.view = 'app';
  shell(); state('loading');
  const ok = await load();
  if (!ok) return;
  const h = location.hash.replace('#/', '');
  go(SECTIONS.some(s => s.id === h) ? h : 'overview', { focus: false });
 }
 // يجلب البيانات كاملة. عند الفشل لا تُعرض أي أرقام (ولا بيانات افتراضية)
 async function load() {
  try {
   const d = await A.data.load(n => { const p = $('#adProgress'); if (p) p.textContent = `تم تحميل ${n} مشاركة…`; });
   st.data = d; shell(); return true;
  } catch (x) {
   st.data = null;
   if (x && x.kind === 'expired') { await A.auth.signOut(); login(A.auth.message(x), 'warn'); return false; }
   if (x && x.kind === 'forbidden') { await A.auth.signOut(); login(A.auth.message(x), 'err'); return false; }
   shell(); state('error', x); return false;
  }
 }
 function shell() {
  const d = st.data;
  $('#adApp').innerHTML = `
  <header class="ad-bar">
   <div class="ad-brand"><svg class="ad-mark" viewBox="0 0 32 32" aria-hidden="true"><rect width="32" height="32" rx="10" fill="#14525C"/><g fill="none" stroke="#C9A45C" stroke-width="1.7"><rect x="9" y="9" width="14" height="14"/><rect x="9" y="9" width="14" height="14" transform="rotate(45 16 16)"/></g><circle cx="16" cy="16" r="2.2" fill="#fff"/></svg>
    <span><b>لوحة القيادة المدرسية</b><small>مبادرة القيادة الذكية</small></span></div>
   <div class="ad-bar-act">
    <button type="button" class="ad-btn ghost sm" data-guide>${ico('help')}<span>دليل الاستخدام</span></button>
    <button type="button" class="ad-btn ghost sm" data-logout>${ico('logout')}<span>تسجيل الخروج</span></button>
   </div>
  </header>
  ${MODE === 'demo' ? `<p class="ad-demo" role="note"><span class="ad-demo-t">${ico('about')}نسخة تجريبية — بيانات افتراضية</span>
   <label class="ad-demo-s"><span>بيانات العرض التجريبي:</span><select id="adScenario"><option value="full">مجموعة كاملة</option><option value="few">نتائج غير كافية</option><option value="empty">بلا مشاركات</option></select></label></p>` : ''}
  <div class="ad-wrap">
   <section class="ad-hello" aria-labelledby="adHello">
    <svg class="ad-hello-orn" viewBox="0 0 120 120" aria-hidden="true">${SL.geo.rosette(60, 60, 56, { sw: .9 })}</svg>
    <div class="ad-hello-t"><h1 id="adHello" tabindex="-1">مرحبًا أ. هيفاء خالد الثبيتي</h1><p>تابعي أثر مبادرتكِ وإنجازات المستفيدات بكل سهولة.</p></div>
    <div class="ad-hello-side"><img class="ad-moe" src="../assets/moe-logo.svg" alt="شعار وزارة التعليم" width="541" height="411">
     <p class="ad-upd">${ico('time')}<span>آخر تحديث للبيانات:<br><b id="adUpd">${d ? A.fmtTime(d.asOf) : '—'}</b></span></p>
     <button type="button" class="ad-btn" data-refresh>${ico('restart')}<span>تحديث البيانات</span></button></div>
   </section>
   ${d ? `<nav class="ad-nav" aria-label="أقسام اللوحة"><ul>${SECTIONS.map(s => `<li><a href="#/${s.id}" data-sec="${s.id}">${ico(s.icon)}<span>${s.t}</span></a></li>`).join('')}</ul></nav>
   <div class="ad-filters" role="group" aria-label="تصفية البيانات">
    <label class="ad-field"><span>المسار</span><select id="adTrack"><option value="all">جميع المسارات</option>${A.analytics.TRACKS.map(t => `<option value="${t}">${A.labels.track(t)}</option>`).join('')}</select></label>
    <label class="ad-field"><span>الفترة</span><select id="adPeriod" aria-describedby="adPeriodHint"><option value="all">كل الفترة</option><option value="7">آخر 7 أيام</option><option value="30">آخر 30 يومًا</option><option value="month">هذا الشهر</option><option value="custom">فترة محددة</option></select></label>
    <label class="ad-field ad-date" hidden><span>من تاريخ</span><input type="date" id="adFrom"></label>
    <label class="ad-field ad-date" hidden><span>إلى تاريخ</span><input type="date" id="adTo"></label>
    <p class="ad-scope" id="adScope" aria-live="polite"></p>
    <p class="ad-period-hint" id="adPeriodHint">${ico('time')}<span>الفترة تُحسب بتاريخ <b>بدء المشاركة</b>، لا بتاريخ إتمامها أو إصدار الشهادة.</span></p>
   </div>` : ''}
   <main id="adMain" tabindex="-1"></main>
   <footer class="ad-foot"><p class="n">مبادرة القيادة الذكية</p><p>إعداد المبادرة وتنفيذها: أ. هيفاء خالد الثبيتي</p><p class="r">جميع الحقوق محفوظة © 2026</p></footer>
  </div>
  <div class="ad-toast" id="adToast" role="status" aria-live="polite"></div>`;
  if ($('#adScenario')) $('#adScenario').value = d ? d.scenario : 'full';
  if (d) {
   $('#adTrack').value = st.f.track; $('#adPeriod').value = st.f.period; $('#adFrom').value = st.f.from; $('#adTo').value = st.f.to;
   $$('.ad-date').forEach(x => x.hidden = st.f.period !== 'custom');
  }
 }
 /* حالات الانتظار والخطأ داخل منطقة المحتوى */
 function state(kind, err) {
  const m = $('#adMain'); if (!m) return;
  m.dataset.sec = kind;
  if (kind === 'loading') {
   m.innerHTML = `<section class="ad-state loading" role="status" aria-live="polite"><span class="ad-spin" aria-hidden="true"></span><h2>جارٍ تحميل البيانات…</h2><p id="adProgress">لحظات من فضلكِ.</p></section>`;
   return;
  }
  const off = err && (err.kind === 'offline' || err.kind === 'network');
  m.innerHTML = `<section class="ad-state error" role="alert"><span class="ad-state-ic">${ico(off ? 'about' : 'shield')}</span>
   <h2>${off ? 'لا يوجد اتصال بالإنترنت' : err && err.kind === 'config' ? 'لم يُضبط الاتصال بعد' : 'تعذّر تحميل البيانات'}</h2>
   <p>${off ? 'تحققي من اتصال الجهاز بالإنترنت، ثم اضغطي «إعادة المحاولة».' : A.auth.message(err)}</p>
   <p class="ad-state-n">لا تُعرض أي أرقام حتى يكتمل تحميل البيانات، حرصًا على دقتها.</p>
   ${err && err.kind === 'config' ? '' : `<button type="button" class="ad-btn lg" data-retry>${ico('restart')}<span>إعادة المحاولة</span></button>`}</section>`;
 }

 function ctx() {
  const d = st.data, an = A.analytics;
  const rows = an.filter(d.rows, st.f, d.asOf);
  return { all: d.rows, rows, asOf: d.asOf, f: st.f, q: st.q, s: an.summary(rows), tracks: an.byTrack(rows), apps: an.byApp(rows), tl: an.timeline(rows, st.f, d.asOf), rec: an.records(rows, st.q), shown: st.shown || A.views.PAGE };
 }
 function draw() {
  if (!st.data) return;
  const c = ctx(), m = $('#adMain');
  m.dataset.sec = st.sec;
  m.innerHTML = `<h2 class="u-sr">${SECTIONS.find(s => s.id === st.sec).t}</h2>` + A.views[st.sec](c);
  $('#adScope').innerHTML = `${ico('filter')}<span>البيانات المعروضة: <b>${st.f.track === 'all' ? 'جميع المسارات' : A.labels.track(st.f.track)}</b> · <b>${A.previews.periodText(c)}</b> · <b>${c.rows.length}</b> مشاركة</span>`;
  $$('[data-sec]').forEach(a => { if (a.dataset.sec === st.sec) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
  if (st.sec === 'records') {
   const s = $('#adSearch');
   s.addEventListener('input', () => { st.q.search = s.value; st.shown = 0; redrawRecords(); });
   $('#adDone').addEventListener('change', e => { st.q.done = e.target.value; st.shown = 0; redrawRecords(); });
   $('#adCert').addEventListener('change', e => { st.q.cert = e.target.value; st.shown = 0; redrawRecords(); });
  }
 }
 // إعادة رسم السجل مع إبقاء التركيز وموضع المؤشر في حقل البحث
 function redrawRecords() {
  const a = document.activeElement, id = a && a.id, pos = a && a.selectionStart;
  draw();
  const n = id && document.getElementById(id);
  if (n) { n.focus(); if (id === 'adSearch' && pos !== null) n.setSelectionRange(pos, pos); }
 }
 function go(sec, o = {}) {
  if (!st.data) return;
  st.sec = sec;
  if (location.hash !== '#/' + sec) history.replaceState(null, '', '#/' + sec);
  draw();
  if (o.focus !== false) { window.scrollTo(0, 0); $('#adMain').focus({ preventScroll: true }); }
 }
 // «تحديث البيانات» و«إعادة المحاولة»: طلب واحد فقط عند الضغط (لا تحديث دوري)
 async function reload(btn) {
  if (st.busy) return;
  st.busy = true;
  const sec = st.sec, had = !!st.data;
  if (btn) { btn.disabled = true; btn.setAttribute('aria-busy', 'true'); $('span', btn).textContent = 'جارٍ التحديث…'; }
  if (!had) state('loading');
  const ok = await load();
  st.busy = false;
  if (!ok) return;
  if (SECTIONS.some(s => s.id === sec)) st.sec = sec;
  go(st.sec, { focus: false });
  toast('تم تحديث البيانات.');
 }

 /* ============================ النوافذ ============================ */
 let lastFocus = null;
 function open(html, cls) {
  const dlg = $('#adDlg');
  lastFocus = document.activeElement;
  dlg.className = 'ad-dlg ' + (cls || '');
  $('#adDlgBody').innerHTML = html;
  dlg.showModal();
  $('#adDlgBody').scrollTop = 0;
  $('.ad-dlg-close', dlg).focus();
 }
 function guide() {
  open(`<header class="ad-dlg-h"><div><p class="ad-dlg-k">دليل مختصر</p><h2 id="dlgTitle">كيف أستخدم اللوحة؟</h2></div></header>
   <ol class="ad-guide">
    <li><b>نظرة عامة</b><span>تعرض أهم الأرقام: عدد المشاركات والمكتملة والشهادات ونسبة الإتمام، ومقارنة القياسين.</span></li>
    <li><b>تحليل النتائج</b><span>يوضح النتائج حسب المسارات والتطبيقات، مع قراءة مكتوبة وتوصيات جاهزة.</span></li>
    <li><b>سجل المستفيدات</b><span>ابحثي بالاسم، واضغطي على اسم أي مستفيدة لعرض تفاصيل مشاركتها.</span></li>
    <li><b>التقارير والشواهد</b><span>اضغطي «معاينة» لرؤية التقرير قبل تحميله.</span></li>
    <li><b>المسار والفترة</b><span>اختاري من القائمتين أعلى الصفحة لتتغير كل الأرقام معًا. الفترة تُحسب بتاريخ بدء المشاركة. ولإلغاء الاختيار اختاري «جميع المسارات» و«كل الفترة».</span></li>
    <li><b>تحديث البيانات</b><span>زر «تحديث البيانات» يجلب أحدث الأرقام، ويظهر وقت آخر تحديث بجانبه.</span></li>
    <li><b>المشاركات</b><span>تُعد الأرقام «مشاركات» لا «أشخاصًا»؛ فالمنصة لا تتطلب حسابات للمستفيدات، وقد تبدأ المستفيدة أكثر من مشاركة.</span></li>
   </ol>
   <p class="ad-note">${ico('shield')}<span>اللوحة للاطلاع فقط: لا تعدّل النتائج ولا تحذف المشاركات.</span></p>`, 'guide');
 }
 /* التصدير: ملف حقيقي عند الطلب بالبيانات المعروضة؛ يتطلب جلسة المديرة (النسخة الفعلية) */
 async function exportFile(btn, id, fmt) {
  if (!st.data || btn.getAttribute('aria-busy') === 'true') return;
  const label = $('span', btn), was = label.textContent;
  btn.setAttribute('aria-busy', 'true'); btn.disabled = true; label.textContent = 'جارٍ إعداد الملف…';
  try {
   if (MODE === 'live' && !A.auth.has()) throw new A.auth.AuthError('expired');
   await A.exports.run(id, fmt, ctx());
   toast('تم تنزيل الملف.');
  } catch (x) {
   if (x && (x.kind === 'expired' || x.kind === 'forbidden')) { await A.auth.signOut(); st.data = null; login(A.auth.message(x), 'warn'); return; }
   console.error('SL admin export failed', x && x.message);
   toast(x && (x.kind === 'offline' || x.kind === 'network') ? 'تعذّر إعداد الملف: لا يوجد اتصال بالإنترنت.' : 'تعذّر إعداد الملف. أعيدي المحاولة.');
  } finally { if (btn.isConnected) { btn.removeAttribute('aria-busy'); btn.disabled = false; label.textContent = was; } }
 }
 function toast(t) { const x = $('#adToast'); if (!x) return; x.textContent = t; x.classList.add('on'); clearTimeout(x._t); x._t = setTimeout(() => x.classList.remove('on'), 2600); }

 /* ============================ الأحداث ============================ */
 async function logout() {
  st.data = null; st.shown = 0; st.f = blankF(); st.q = blankQ();
  const dlg = $('#adDlg'); if (dlg.open) dlg.close(); $('#adDlgBody').innerHTML = '';     // لا تبقى أسماء أو أرقام معروضة بعد الخروج
  if (MODE === 'demo') { try { sessionStorage.removeItem(DEMO_KEY); } catch (x) { /* */ } }
  else await A.auth.signOut();
  history.replaceState(null, '', location.pathname + location.search);
  login('تم تسجيل الخروج.', 'ok');
 }
 function wire() {
  document.addEventListener('click', e => {
   const b = e.target.closest('a,button'); if (!b) return;
   const d = b.dataset;
   if (d.sec) { e.preventDefault(); go(d.sec); return; }
   if (d.go) { go(d.go); return; }
   if (d.more !== undefined) { st.shown = (st.shown || A.views.PAGE) + A.views.PAGE; const n = st.shown - A.views.PAGE; draw(); const vis = $$('#adMain .ad-name').filter(x => x.offsetParent); if (vis[n]) vis[n].focus(); return; }
   if (d.person) { const x = st.data && st.data.rows.find(r => r.id === d.person); if (x) open(A.views.person(x), 'person'); return; }
   if (d.preview) { open(A.previews.render(d.preview, d.fmt, ctx()), 'preview'); return; }
   if (d.export) { exportFile(b, d.export, d.fmt); return; }
   if (d.clear !== undefined) { st.q = blankQ(); st.f = blankF(); st.shown = 0; shell(); draw(); const s = $('#adSearch'); if (s) s.focus(); toast('تم مسح عوامل التصفية.'); return; }
   if (d.refresh !== undefined) { reload(b); return; }
   if (d.retry !== undefined) { reload(null); return; }
   if (d.guide !== undefined) { guide(); return; }
   if (d.logout !== undefined) { logout(); return; }
  });
  document.addEventListener('change', e => {
   const t = e.target;
   if (/^ad(Track|Period|From|To)$/.test(t.id)) st.shown = 0;
   if (t.id === 'adTrack') { st.f.track = t.value; draw(); }
   if (t.id === 'adPeriod') { st.f.period = t.value; $$('.ad-date').forEach(x => x.hidden = t.value !== 'custom'); draw(); }
   if (t.id === 'adFrom' || t.id === 'adTo') { st.f[t.id === 'adFrom' ? 'from' : 'to'] = t.value; draw(); }
   if (t.id === 'adScenario' && MODE === 'demo') { const u = new URL(location.href); u.searchParams.set('demo', t.value); location.href = u.toString(); }
  });
  const dlg = $('#adDlg');
  $('.ad-dlg-close', dlg).addEventListener('click', () => dlg.close());
  dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });
  dlg.addEventListener('close', () => { if (lastFocus && lastFocus.isConnected) lastFocus.focus(); });
  addEventListener('hashchange', () => { const h = location.hash.replace('#/', ''); if (st.data && SECTIONS.some(s => s.id === h) && h !== st.sec) go(h); });
  addEventListener('offline', () => toast('انقطع الاتصال بالإنترنت. الأرقام المعروضة من آخر تحديث.'));
 }

 /* ============================ البدء ============================ */
 wire(); initLogin();
 if (MODE === 'live') {
  st.recovery = A.auth.takeRecovery();
  if (st.recovery) login('اكتبي كلمة مرور جديدة للوحة، ثم احفظيها.', 'ok');
  else if (A.auth.has()) enter();
  else login();
 } else if (MODE === 'demo') {
  let ok = false; try { ok = sessionStorage.getItem(DEMO_KEY) === '1'; } catch (x) { /* */ }
  ok ? enter() : login();
 } else login();
})(window.SL = window.SL || {});
