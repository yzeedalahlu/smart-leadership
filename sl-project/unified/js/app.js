/* =====================================================================
   المنصة الموحدة · التشغيل والتنقل والحراسة (الخطوة الأولى)
   الشاشات:  home ← entry ← setup ← (pre | booklet)
   pre وbooklet نقطتا انتقال تُستكمل في الخطوة الثانية.
   الرابط يعكس الشاشة (#/entry …) فيعمل زر الرجوع في المتصفح، والحراسة
   تمنع الوصول إلى أي شاشة قبل استيفاء شروطها.
   ===================================================================== */
(function (SL) {
 'use strict';
 const { cleanName, nameError } = SL.text;
 const $ = (s, r = document) => r.querySelector(s);
 const view = $('#u-view'), bar = $('#u-bar');
 const reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
 let S = SL.store.load();
 const save = () => SL.store.save(S);

 /* ---------- الحراسة ---------- */
 function allowed(screen) {
  if (screen === 'home' || screen === 'entry') return screen;
  if (!S.mode) return 'entry';
  if (screen === 'setup') return 'setup';
  const trackOk = S.track && (S.track !== 'all' || S.mode === 'browse');
  if (screen === 'pre') return S.mode === 'journey' && trackOk && S.name && !nameError(S.name) ? 'pre' : 'setup';
  if (screen === 'booklet') return S.mode === 'browse' && trackOk ? 'booklet' : 'setup';
  return 'home';
 }
 const fromHash = () => { const h = (location.hash.match(/^#\/([a-z]+)$/) || [])[1]; return SL.store.SCREENS.includes(h) ? h : null; };

 /* ---------- التنقل ---------- */
 const urlOf = t => t === 'home' ? location.pathname + location.search : '#/' + t;
 function go(screen, opts = {}) {
  const target = allowed(screen);
  S.screen = target; save();
  history[opts.replace ? 'replaceState' : 'pushState']({ s: target }, '', urlOf(target));
  render(opts);
 }
 // زر الرجوع والتقدم في المتصفح: يعرض الشاشة المطلوبة بعد الحراسة
 window.addEventListener('popstate', () => {
  S = SL.store.load();                    // المصدر الموثوق هو الحالة المحفوظة
  const t = allowed(fromHash() || 'home');
  if (t !== (fromHash() || 'home')) history.replaceState({ s: t }, '', urlOf(t));
  S.screen = t; save(); render({});
 });

 /* ---------- العرض ---------- */
 function render(opts = {}) {
  const sc = S.screen;
  document.body.dataset.screen = sc;
  bar.classList.toggle('is-home', sc === 'home');
  const V = SL.views;
  view.innerHTML = sc === 'home' ? V.home.render() : sc === 'entry' ? V.entry.render(S) : sc === 'setup' ? V.setup.render(S) : V.pending.render(S, sc);
  const root = view.firstElementChild;
  if (!reduce) root.classList.add('u-in');
  const nm = view.querySelector('.u-sum-name'); if (nm) nm.textContent = S.name;   // الاسم نصًا آمنًا
  bind(root, sc);
  watchHero(root);
  if (opts.scroll !== false) window.scrollTo(0, 0);
  const h = view.querySelector('[data-focus]'); if (h && opts.focus !== false) h.focus({ preventScroll: true });
 }

 /* زر «ابدئي الآن» في الشريط يظهر فقط بعد تجاوز الغلاف، تجنبًا لتكرار الزر نفسه */
 let io = null;
 function watchHero(root) {
  if (io) { io.disconnect(); io = null; }
  bar.classList.remove('show-cta');
  const hero = root.querySelector('.u-hero');
  if (!hero || !('IntersectionObserver' in window)) return;
  io = new IntersectionObserver(([en]) => bar.classList.toggle('show-cta', !en.isIntersecting), { rootMargin: '-80px 0px 0px 0px' });
  io.observe(hero);
 }

 function bind(root, sc) {
  root.addEventListener('click', e => {
   const g = e.target.closest('[data-go]'); if (g) { e.preventDefault(); go(g.dataset.go); return; }
   const sc2 = e.target.closest('[data-scroll]');
   if (sc2) { e.preventDefault(); const t = document.getElementById(sc2.dataset.scroll); t.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth' }); t.focus({ preventScroll: true }); return; }
   const m = e.target.closest('button[data-mode]');
   if (m) { setMode(m.dataset.mode); go('setup'); }
  });
  if (sc === 'setup') bindSetup(root);
 }

 /* تغيير طريقة الدخول قبل بدء القياس: لا يبقى اسم في التصفح الحر */
 function setMode(mode) {
  if (S.mode !== mode) {
   S.mode = mode;
   if (mode === 'browse') S.name = null;
   if (mode === 'journey' && S.track === 'all') S.track = null;
  }
  save();
 }

 function bindSetup(root) {
  const form = $('#u-setup', root), name = $('#u-name', root);
  form.addEventListener('change', e => {
   if (e.target.name === 'u-track') { S.track = e.target.value; save(); $('#u-track-err', root).textContent = ''; }
  });
  if (name) name.addEventListener('input', () => { $('#u-name-err', root).textContent = ''; name.removeAttribute('aria-invalid'); });
  form.addEventListener('submit', e => {
   e.preventDefault();
   const t = form.querySelector('input[name=u-track]:checked');
   $('#u-track-err', root).textContent = t ? '' : SL.content.ui.setup.errTrack;
   let err = '';
   if (name) {
    const n = cleanName(name.value); err = nameError(n);
    $('#u-name-err', root).textContent = err;
    if (err) name.setAttribute('aria-invalid', 'true'); else S.name = n;
   }
   if (!t) { form.querySelector('input[name=u-track]').focus(); return; }
   if (err) { name.focus(); return; }
   S.track = t.value;
   if (S.mode === 'journey') S.startedAt = S.startedAt || new Date().toISOString();
   save();
   go(S.mode === 'journey' ? 'pre' : 'booklet');
  });
 }

 /* ---------- البدء ---------- */
 // الرابط المباشر بلا مسار يفتح الغلاف دائمًا، والتحديث يعيد الشاشة نفسها؛ والاختيارات محفوظة في الحالتين
 const start = allowed(fromHash() || 'home');
 S.screen = start; save();
 history.replaceState({ s: start }, '', urlOf(start));
 render({ focus: false });
 bar.addEventListener('click', e => { const g = e.target.closest('[data-go]'); if (g) { e.preventDefault(); go(g.dataset.go); } });
})(window.SL = window.SL || {});
