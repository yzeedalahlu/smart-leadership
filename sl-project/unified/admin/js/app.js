/* =====================================================================
   لوحة القيادة المدرسية · التشغيل: الدخول التجريبي والأقسام والتصفية
   - الدخول نموذج تجريبي: لا مصادقة فعلية ولا بيانات اعتماد، ولا يُحفظ
     البريد أو كلمة المرور؛ تُحفظ علامة الجلسة التجريبية فقط في sessionStorage.
   - أربعة أقسام فقط: نظرة عامة · تحليل النتائج · سجل المستفيدات · التقارير.
   - حالة التصفية مشتركة بين الأقسام، فتتطابق الأرقام في كل الصفحات.
   ===================================================================== */
(function (SL) {
 'use strict';
 const A = SL.admin;
 const $ = (s, r = document) => r.querySelector(s);
 const $$ = (s, r = document) => [...r.querySelectorAll(s)];
 const ico = A.ico;
 const SKEY = 'sl-admin-demo-session';
 const SECTIONS = [
  { id: 'overview', t: 'نظرة عامة', icon: 'index' },
  { id: 'analysis', t: 'تحليل النتائج', icon: 'gauge' },
  { id: 'records', t: 'سجل المستفيدات', icon: 'users' },
  { id: 'reports', t: 'التقارير والشواهد', icon: 'file' }
 ];
 const st = { data: null, loadedAt: null, f: { track: 'all', period: 'all', from: '', to: '' }, q: { search: '', done: 'all', cert: 'all' }, sec: 'overview', shown: 0 };

 /* ---------- الدخول التجريبي ---------- */
 function login() {
  document.body.dataset.view = 'login';
  $('#adApp').innerHTML = '';
  const v = $('#adLogin'); v.hidden = false;
  $('#lgEmail').focus();
 }
 function initLogin() {
  const form = $('#lgForm'), err = $('#lgErr');
  $('#lgEye').addEventListener('click', e => {
   const p = $('#lgPass'), show = p.type === 'password';
   p.type = show ? 'text' : 'password';
   e.currentTarget.setAttribute('aria-pressed', show);
   $('span', e.currentTarget).textContent = show ? 'إخفاء' : 'إظهار';
   $('use', e.currentTarget).setAttribute('href', show ? '#i-eyeoff' : '#i-view');
  });
  form.addEventListener('submit', e => {
   e.preventDefault();
   const em = $('#lgEmail').value.trim(), pw = $('#lgPass').value;
   const bad = !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em) ? ['lgEmail', 'اكتبي البريد الإلكتروني بصيغة صحيحة، مثل: name@example.com'] : !pw ? ['lgPass', 'اكتبي كلمة المرور.'] : null;
   $$('#lgForm input').forEach(i => i.removeAttribute('aria-invalid'));
   if (bad) { err.textContent = bad[1]; $('#' + bad[0]).setAttribute('aria-invalid', 'true'); $('#' + bad[0]).focus(); return; }
   err.textContent = '';
   form.reset(); $('#lgPass').type = 'password';
   try { sessionStorage.setItem(SKEY, '1'); } catch (x) { /* التصفح الخاص */ }
   enter();
  });
  $('#lgForgot').addEventListener('click', () => { $('#lgReset').hidden = false; $('#lgResetEmail').focus(); });
  $('#lgResetForm').addEventListener('submit', e => {
   e.preventDefault();
   $('#lgResetMsg').textContent = 'هذا نموذج تجريبي، ولن يُرسل أي بريد في هذه المرحلة. ستعمل الاستعادة بعد الربط الفعلي.';
  });
  $('#lgResetClose').addEventListener('click', () => { $('#lgReset').hidden = true; $('#lgResetMsg').textContent = ''; $('#lgForgot').focus(); });
 }

 /* ---------- اللوحة ---------- */
 async function enter() {
  $('#adLogin').hidden = true;
  document.body.dataset.view = 'app';
  await refresh(false);
  const h = location.hash.replace('#/', '');
  go(SECTIONS.some(s => s.id === h) ? h : 'overview', { focus: false });
 }
 async function refresh(announce) {
  st.data = await A.data.load();
  st.loadedAt = new Date().toISOString();
  shell(); draw();
  if (announce) toast('تم تحديث البيانات.');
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
  <p class="ad-demo" role="note"><span class="ad-demo-t">${ico('about')}نسخة تجريبية — بيانات افتراضية</span>
   <label class="ad-demo-s"><span>بيانات العرض التجريبي:</span><select id="adScenario"><option value="full">مجموعة كاملة</option><option value="few">نتائج غير كافية</option><option value="empty">بلا مشاركات</option></select></label></p>
  <div class="ad-wrap">
   <section class="ad-hello" aria-labelledby="adHello">
    <svg class="ad-hello-orn" viewBox="0 0 120 120" aria-hidden="true">${SL.geo.rosette(60, 60, 56, { sw: .9 })}</svg>
    <div class="ad-hello-t"><h1 id="adHello" tabindex="-1">مرحبًا أ. هيفاء خالد الثبيتي</h1><p>تابعي أثر مبادرتكِ وإنجازات المستفيدات بكل سهولة.</p></div>
    <div class="ad-hello-side"><img class="ad-moe" src="../assets/moe-logo.svg" alt="شعار وزارة التعليم" width="541" height="411">
     <p class="ad-upd">${ico('time')}<span>آخر تحديث للبيانات:<br><b id="adUpd">${A.fmtTime(d.asOf)}</b></span></p>
     <button type="button" class="ad-btn" data-refresh>${ico('restart')}<span>تحديث البيانات</span></button></div>
   </section>
   <nav class="ad-nav" aria-label="أقسام اللوحة"><ul>${SECTIONS.map(s => `<li><a href="#/${s.id}" data-sec="${s.id}">${ico(s.icon)}<span>${s.t}</span></a></li>`).join('')}</ul></nav>
   <div class="ad-filters" role="group" aria-label="تصفية البيانات">
    <label class="ad-field"><span>المسار</span><select id="adTrack"><option value="all">جميع المسارات</option>${A.analytics.TRACKS.map(t => `<option value="${t}">${A.labels.track(t)}</option>`).join('')}</select></label>
    <label class="ad-field"><span>الفترة</span><select id="adPeriod"><option value="all">كل الفترة</option><option value="7">آخر 7 أيام</option><option value="30">آخر 30 يومًا</option><option value="month">هذا الشهر</option><option value="custom">فترة محددة</option></select></label>
    <label class="ad-field ad-date" hidden><span>من تاريخ</span><input type="date" id="adFrom"></label>
    <label class="ad-field ad-date" hidden><span>إلى تاريخ</span><input type="date" id="adTo"></label>
    <p class="ad-scope" id="adScope" aria-live="polite"></p>
   </div>
   <main id="adMain" tabindex="-1"></main>
   <footer class="ad-foot"><p class="n">مبادرة القيادة الذكية</p><p>إعداد المبادرة وتنفيذها: أ. هيفاء خالد الثبيتي</p><p class="r">جميع الحقوق محفوظة © 2026</p></footer>
  </div>
  <div class="ad-toast" id="adToast" role="status" aria-live="polite"></div>`;
  $('#adScenario').value = d.scenario;
  $('#adTrack').value = st.f.track; $('#adPeriod').value = st.f.period; $('#adFrom').value = st.f.from; $('#adTo').value = st.f.to;
  $$('.ad-date').forEach(x => x.hidden = st.f.period !== 'custom');
 }

 function ctx() {
  const d = st.data, an = A.analytics;
  const rows = an.filter(d.rows, st.f, d.asOf);
  return { all: d.rows, rows, asOf: d.asOf, f: st.f, q: st.q, s: an.summary(rows), tracks: an.byTrack(rows), apps: an.byApp(rows), tl: an.timeline(rows, st.f, d.asOf), rec: an.records(rows, st.q), shown: st.shown || A.views.PAGE };
 }
 function draw() {
  const c = ctx(), m = $('#adMain');
  m.dataset.sec = st.sec;
  m.innerHTML = `<h2 class="u-sr">${SECTIONS.find(s => s.id === st.sec).t}</h2>` + A.views[st.sec](c);
  $('#adScope').innerHTML = `${ico('filter')}<span>البيانات المعروضة: <b>${st.f.track === 'all' ? 'جميع المسارات' : A.labels.track(st.f.track)}</b> · <b>${A.previews.periodText(c)}</b> · <b>${c.rows.length}</b> مشاركة</span>`;
  $$('[data-sec]').forEach(a => { if (a.dataset.sec === st.sec) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
  if (st.sec === 'records') {
   const s = $('#adSearch');
   s.addEventListener('input', () => { st.q.search = s.value; st.shown = 0; redrawRecords(); });
   $('#adDone').addEventListener('change', e => { st.q.done = e.target.value; st.shown = 0; redrawRecords(true); });
   $('#adCert').addEventListener('change', e => { st.q.cert = e.target.value; st.shown = 0; redrawRecords(true); });
  }
 }
 // إعادة رسم السجل مع إبقاء التركيز وموضع المؤشر في حقل البحث
 function redrawRecords(keep) {
  const a = document.activeElement, id = a && a.id, pos = a && a.selectionStart;
  draw();
  const n = id && document.getElementById(id);
  if (n) { n.focus(); if (id === 'adSearch' && pos !== null) n.setSelectionRange(pos, pos); }
 }
 function go(sec, o = {}) {
  st.sec = sec;
  if (location.hash !== '#/' + sec) history.replaceState(null, '', '#/' + sec);
  draw();
  if (o.focus !== false) { window.scrollTo(0, 0); $('#adMain').focus({ preventScroll: true }); }
 }

 /* ---------- النوافذ: تفاصيل المستفيدة، معاينة التقارير، الدليل ---------- */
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
    <li><b>سجل المستفيدات</b><span>ابحثي بالاسم، واضغطي على اسم أي مستفيدة لعرض تفاصيلها.</span></li>
    <li><b>التقارير والشواهد</b><span>اضغطي «معاينة» لرؤية التقرير قبل تحميله.</span></li>
    <li><b>المسار والفترة</b><span>اختاري من القائمتين أعلى الصفحة لتتغير كل الأرقام معًا. ولإلغاء الاختيار اختاري «جميع المسارات» و«كل الفترة».</span></li>
    <li><b>تحديث البيانات</b><span>زر «تحديث البيانات» يجلب أحدث الأرقام، ويظهر وقت آخر تحديث بجانبه.</span></li>
   </ol>
   <p class="ad-note">${ico('shield')}<span>اللوحة للاطلاع فقط: لا تعدّل النتائج ولا تحذف المشاركات.</span></p>`, 'guide');
 }
 function toast(t) { const x = $('#adToast'); if (!x) return; x.textContent = t; x.classList.add('on'); clearTimeout(x._t); x._t = setTimeout(() => x.classList.remove('on'), 2600); }

 /* ---------- الأحداث ---------- */
 function wire() {
  document.addEventListener('click', e => {
   const b = e.target.closest('a,button'); if (!b) return;
   const d = b.dataset;
   if (d.sec) { e.preventDefault(); go(d.sec); return; }
   if (d.go) { go(d.go); return; }
   if (d.more !== undefined) { st.shown = (st.shown || A.views.PAGE) + A.views.PAGE; const n = st.shown - A.views.PAGE; draw(); const vis = $$('#adMain .ad-name').filter(x => x.offsetParent); if (vis[n]) vis[n].focus(); return; }
   if (d.person) { const x = st.data.rows.find(r => r.id === d.person); if (x) open(A.views.person(x), 'person'); return; }
   if (d.preview) { open(A.previews.render(d.preview, d.fmt, ctx()), 'preview'); return; }
   if (d.clear !== undefined) { st.q = { search: '', done: 'all', cert: 'all' }; st.f = { track: 'all', period: 'all', from: '', to: '' }; st.shown = 0; shell(); draw(); const s = $('#adSearch'); if (s) s.focus(); toast('تم مسح عوامل التصفية.'); return; }
   if (d.refresh !== undefined) { const sec = st.sec; refresh(true).then(() => go(sec, { focus: false })); return; }
   if (d.guide !== undefined) { guide(); return; }
   if (d.logout !== undefined) { try { sessionStorage.removeItem(SKEY); } catch (x) { /* */ } st.data = null; st.shown = 0; history.replaceState(null, '', location.pathname + location.search); login(); return; }
  });
  document.addEventListener('change', e => {
   const t = e.target;
   if (/^ad(Track|Period|From|To)$/.test(t.id)) st.shown = 0;
   if (t.id === 'adTrack') { st.f.track = t.value; draw(); }
   if (t.id === 'adPeriod') { st.f.period = t.value; $$('.ad-date').forEach(x => x.hidden = t.value !== 'custom'); draw(); }
   if (t.id === 'adFrom' || t.id === 'adTo') { st.f[t.id === 'adFrom' ? 'from' : 'to'] = t.value; draw(); }
   if (t.id === 'adScenario') { const u = new URL(location.href); u.searchParams.set('demo', t.value); location.href = u.toString(); }
  });
  const dlg = $('#adDlg');
  $('.ad-dlg-close', dlg).addEventListener('click', () => dlg.close());
  dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });
  dlg.addEventListener('close', () => { if (lastFocus && lastFocus.isConnected) lastFocus.focus(); });
  addEventListener('hashchange', () => { const h = location.hash.replace('#/', ''); if (st.data && SECTIONS.some(s => s.id === h) && h !== st.sec) go(h); });
 }

 wire(); initLogin();
 let ok = false; try { ok = sessionStorage.getItem(SKEY) === '1'; } catch (x) { /* */ }
 ok ? enter() : login();
})(window.SL = window.SL || {});
