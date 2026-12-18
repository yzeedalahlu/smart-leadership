/* =====================================================================
   المنصة الموحدة · التشغيل والتنقل والحراسة
   الرحلة المعرفية: home ← entry ← setup ← pre ← booklet ← post ← result ← cert
   التصفح الحر:     home ← entry ← setup ← read
   لكل شاشة رابط (#/pre …) فيعمل الرجوع والتقدم والتحديث، والحراسة allowed()
   تعيد أي محاولة تجاوز إلى المرحلة المسموحة، وتمنع إعادة فتح قياس معتمد.
   الحالة المحفوظة هي المرجع دائمًا (تُعاد قراءتها عند الرجوع والتقدم).
   [ربط] الرحلة المعرفية متصلة بقاعدة البيانات (js/core/api.js):
   - بدء الرحلة sl_start، وتعديل المسار أو الاسم sl_update_setup.
   - عند فتح الصفحة تُستعاد الرحلة من الخادم برمزها (sl_get) قبل عرض أي
     شاشة من شاشاتها، فلا يُعتمد على حالة الإتمام في المتصفح وحدها.
   - اعتماد القياسين والإقرار في الخادم، ولا انتقال قبل تأكيد الحفظ.
   - التصفح الحر لا يتصل بالخادم إطلاقًا.
   ===================================================================== */
(function (SL) {
 'use strict';
 const { cleanName, nameError } = SL.text;
 const $ = (s, r = document) => r.querySelector(s);
 const view = $('#u-view'), bar = $('#u-bar'), stepper = $('#u-stepper'), tools = $('#u-tools'), who = $('#u-who');
 const reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
 const JOURNEY = ['pre', 'booklet', 'post', 'result', 'cert'];
 const STEP = { setup: 0, pre: 1, booklet: 2, post: 3, result: 4, cert: 5 };
 let S = SL.store.load();
 const save = () => SL.store.save(S);
 const J = () => S.journey;
 const API = SL.api, UI = () => SL.content.ui.net;

 /* ---------- [ربط] رسائل الحالة (سطر واحد تحت الشريط، بنبرة الهوية) ---------- */
 const noteEl = $('#u-note');
 const note = {
  show(text, tone = 'warn') {
   noteEl.className = 'u-note is-' + tone;
   noteEl.querySelector('.u-note-t').textContent = text;
   noteEl.hidden = false;
  },
  hide() { noteEl.hidden = true; }
 };
 noteEl.querySelector('.u-note-x').addEventListener('click', () => note.hide());
 /* زر في حالة انتظار: معطل مع مؤشر وتسمية مؤقتة، ويعود كما كان */
 function busy(btn, on, label) {
  if (!btn) return;
  const t = btn.querySelector('span') || btn;
  if (on) { btn.dataset.label = t.textContent; if (label) t.textContent = label; btn.disabled = true; btn.setAttribute('aria-busy', 'true'); btn.classList.add('is-busy'); }
  else { if (btn.dataset.label !== undefined) t.textContent = btn.dataset.label; btn.disabled = false; btn.removeAttribute('aria-busy'); btn.classList.remove('is-busy'); }
 }

 /* ---------- [ربط] مزامنة الرحلة مع الخادم ---------- */
 let synced = false;                  // تمت الاستعادة من الخادم في هذا التحميل للصفحة
 let bootWant = null;                 // شاشة الرحلة المطلوبة في الرابط عند الفتح، تُحرس بعد الاستعادة
 function lost() {                    // الرمز غير صالح أو مفقود: لا رحلة يمكن متابعتها
  S.journey = null; S.mode = 'journey'; synced = false; save();
  go('setup'); note.show(API.messageOf({ kind: 'rule', code: 'invalid_token' }));
 }
 async function resync() {
  const j = J(); if (!j) return 'none';
  try { SL.store.merge(j, await API.get(j.token)); synced = true; save(); return 'ok'; }
  catch (e) { if (e.kind === 'rule' && e.code === 'invalid_token') { lost(); return 'lost'; } return e; }
 }

 /* ---------- نافذة التأكيد (نافذة منصة القياس المعتمدة) ---------- */
 const modal = $('#modal');
 function confirmBox(o) {
  $('#modal-t').textContent = o.title; $('#modal-d').textContent = o.text;
  $('#modal-yes').textContent = o.yes; $('#modal-no').textContent = o.no;
  if (typeof modal.showModal !== 'function') return Promise.resolve(window.confirm(o.title + '\n' + o.text));
  return new Promise(res => {
   modal.returnValue = '';
   modal.addEventListener('close', () => res(modal.returnValue === 'yes'), { once: true });
   modal.showModal();
   $('#modal-no').focus();
  });
 }

 /* ---------- الحراسة ---------- */
 const nameOk = j => j && typeof j.name === 'string' && !nameError(j.name);
 function journeyPoint(j) {           // موضع استئناف الرحلة
  if (!j || !nameOk(j)) return 'setup';
  if (!j.pre.submittedAt) return 'pre';
  if (!j.post.submittedAt) return j.booklet.ackAt && j.last === 'post' ? 'post' : 'booklet';
  return j.last === 'cert' ? 'cert' : 'result';
 }
 function allowed(screen) {
  const j = J();
  if (screen === 'home' || screen === 'entry') return screen;
  if (screen === 'read') return S.browse.track ? 'read' : (S.mode === 'browse' ? 'setup' : 'entry');
  if (screen === 'setup') {
   if (!S.mode) return 'entry';
   if (S.mode === 'journey' && j && j.pre.submittedAt) return journeyPoint(j);   // لا تغيير للمسار بعد اعتماد القبلي
   return 'setup';
  }
  // شاشات الرحلة المعرفية
  if (!j || !nameOk(j)) return S.mode ? 'setup' : 'entry';
  if (screen === 'pre') return j.pre.submittedAt ? 'booklet' : 'pre';           // القبلي المعتمد لا يُعاد فتحه
  if (!j.pre.submittedAt) return 'pre';
  if (screen === 'booklet') return 'booklet';
  if (screen === 'post') return j.post.submittedAt ? 'result' : (j.booklet.ackAt ? 'post' : 'booklet');
  if (!j.post.submittedAt) return j.booklet.ackAt ? 'post' : 'booklet';
  return screen;                                                                // result | cert
 }
 const fromHash = () => { const h = (location.hash.match(/^#\/([a-z]+)$/) || [])[1]; return SL.store.SCREENS.includes(h) ? h : null; };
 const urlOf = t => t === 'home' ? location.pathname + location.search : '#/' + t;

 /* ---------- التنقل ---------- */
 function settle(target) {
  if (JOURNEY.includes(target)) { S.mode = 'journey'; J().last = target; }
  if (target === 'read') S.mode = 'browse';
  S.screen = target; save();
 }
 function go(screen, opts = {}) {
  const target = allowed(screen);
  settle(target);
  history[opts.replace ? 'replaceState' : 'pushState']({ s: target }, '', urlOf(target));
  render(opts);
 }
 window.addEventListener('popstate', () => {
  S = SL.store.load();
  const want = fromHash() || 'home';
  if (JOURNEY.includes(want)) S.mode = 'journey';
  if (want === 'read') S.mode = 'browse';
  if (!synced && J() && (JOURNEY.includes(want) || (want === 'setup' && S.mode === 'journey'))) { bootWant = want; settle(want); render({}); return; }   // [ربط] الحراسة بعد الاستعادة
  const t = allowed(want);
  if (t !== want) history.replaceState({ s: t }, '', urlOf(t));
  settle(t); render({});
 });

 /* ---------- مؤشر مراحل الرحلة (للعرض فقط، لا يُستخدم للتنقل) ---------- */
 function renderBar(sc) {
  const inJourney = S.mode === 'journey' && sc in STEP;
  bar.classList.toggle('is-journey', inJourney);
  bar.classList.toggle('is-home', sc === 'home');
  stepper.hidden = !inJourney; who.hidden = !(inJourney && J());
  if (inJourney) {
   const i = STEP[sc], st = SL.content.measure.stages;
   stepper.innerHTML = st.map((s, n) => `<li class="${n < i ? 'done' : n === i ? 'now' : ''}"${n === i ? ' aria-current="step"' : ''}>
     <span class="u-sp-node" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="${SL.geo.octagon(12, 12, 10.5)}"/></svg><em>${n < i ? '<svg class="u-ico"><use href="#i-check"/></svg>' : n + 1}</em></span>
     <span class="u-sp-t">${s.t}</span></li>`).join('');
   stepper.setAttribute('aria-label', `مراحل الرحلة: المرحلة ${i + 1} من ${st.length} · ${st[i].t}`);
  }
  if (inJourney && J()) {
   const t = SL.content.tracks.byId[J().track];
   who.innerHTML = `<span class="u-who-n"></span><span class="u-who-r">${t.role}</span>`;
   who.querySelector('.u-who-n').textContent = J().name;          // الاسم نصًا آمنًا
  }
 }

 /* ---------- العرض ---------- */
 let certFile = null;                    // آخر ملف شهادة نزل في هذه الجلسة (في الذاكرة فقط)
 const measureHost = {
  save, confirm: confirmBox,
  render(o = {}) {                       // القياس يضع j.stage عند الاعتماد أو الانتقال بين المراحل
   const j = J();
   if (j && j.stage) { const t = j.stage; delete j.stage; save(); go(t); return; }
   render(o);
  },
  restart() { S.journey = null; S.mode = 'journey'; save(); go('setup'); },
  bar() { renderBar(S.screen); },
  /* [ربط] اعتماد قياس في الخادم: 'ok' بعد تأكيد الحفظ فقط، أو 'fail' (الإجابات باقية محليًا)،
     أو 'moved' إذا تبيّن من الخادم أن المرحلة تغيّرت فانتقلت المنصة إلى الموضع الصحيح */
  async commit(ph) {
   const j = J();
   try { SL.store.merge(j, await API.submit(ph, j.token, j[ph].answers)); save(); return 'ok'; }
   catch (e) {
    if (e.kind === 'rule' && e.code === 'invalid_token') { lost(); return 'moved'; }
    if (e.kind === 'rule' && ['pre_already_submitted', 'post_already_submitted', 'ack_required', 'pre_required'].includes(e.code)) {
     const r = await resync(); if (r === 'lost') return 'moved';
     go(journeyPoint(J()), { keepNote: true }); note.show(API.messageOf(e), 'info'); return 'moved';
    }
    // ربما حُفظ القياس ولم تصل الاستجابة: الحالة من الخادم أولًا قبل أي إعادة إرسال
    if (['network', 'timeout', 'offline', 'server'].includes(e.kind)) {
     const r = await resync();
     if (r === 'lost') return 'moved';
     if (r === 'ok' && J()[ph].submittedAt) return 'ok';
    }
    note.show(API.messageOf(e)); return 'fail';
   }
  },
  /* [الإصدار الرسمي] طلب الشهادة الموقّعة من دالة الخادم. الإصدار يتحقق منه الخادم
     ويُعاد الرقم نفسه عند الإعادة (لا تكرار). الملف يبقى في الذاكرة فقط لهذه الجلسة. */
  async issue() {
   const j = J(), O = SL.content.certOfficial.errors;
   try {
    const r = await API.certificate(j.token);
    certFile = { ref: r.ref, blob: r.blob };
    try { SL.store.merge(j, await API.get(j.token)); } catch (e) { /* الحالة تُحدَّث لاحقًا */ }
    if (!j.cert || j.cert.ref !== r.ref) { j.cert = { ref: r.ref, name: j.name, issuedAt: r.issued }; j.certState = 'valid'; }
    save(); return { ok: true, ref: r.ref, blob: r.blob };
   } catch (e) {
    if ((e.kind === 'cert' && e.code === 'session') || (e.kind === 'rule' && e.code === 'invalid_token')) { lost(); return { ok: false, moved: true }; }
    const code = e.kind === 'cert' ? ({ signature_unavailable: 'generation_failed', unavailable: 'busy', origin_not_allowed: 'not_configured' }[e.code] || e.code)
      : e.kind === 'offline' || (e.kind === 'network' && navigator.onLine === false) ? 'offline' : ['network', 'timeout'].includes(e.kind) ? 'unreachable' : e.kind === 'config' ? 'not_configured' : 'unknown';
    if (code === 'certificate_revoked' || code === 'not_completed') { try { SL.store.merge(j, await API.get(j.token)); save(); } catch (x) { /* */ } }
    return { ok: false, code, msg: O[code] || O.unknown };
   }
  },
  certFile(ref) { return certFile && certFile.ref === ref ? certFile.blob : null; },
  /* [ربط] تصحيح الاسم من صفحة الشهادة (ما لم تصدر شهادة رسمية) */
  async rename(name) {
   const j = J();
   try { SL.store.merge(j, await API.updateSetup(j.token, null, name)); save(); return { ok: true }; }
   catch (e) { if (e.kind === 'rule' && e.code === 'invalid_token') { lost(); return { ok: false, moved: true }; } return { ok: false, msg: API.messageOf(e) }; }
  }
 };

 function syncView(err) {
  const N = UI();
  return `<section class="u-sync" aria-live="polite">${err
   ? `<h1 data-focus tabindex="-1">${N.syncFailTitle}</h1><p>${API.messageOf(err)}</p>
      <div class="u-act"><button class="u-btn u-btn-primary" type="button" data-act="resync"><span>${N.retry}</span></button>
      <button class="u-btn u-btn-ghost" type="button" data-u-go="home"><span>${N.home}</span></button></div>`
   : `<span class="u-spin" aria-hidden="true"></span><p data-focus tabindex="-1">${N.syncing}</p>`}</section>`;
 }
 function needsSync(sc) { return !synced && J() && (JOURNEY.includes(sc) || (sc === 'setup' && S.mode === 'journey')); }
 async function startSync(opts) {
  const r = await resync();
  if (r === 'lost') return;
  if (r === 'ok') {                    // الحالة المعتمدة قد تغيّر الشاشة المسموحة (مثلًا: قياس اعتُمد من تبويب آخر)
   const t = allowed(bootWant || S.screen); bootWant = null;          // الشاشة المطلوبة عند فتح الصفحة تُقرَّر بعد معرفة الحالة المعتمدة
   if (t !== S.screen) { settle(t); history.replaceState({ s: t }, '', urlOf(t)); }
   render(opts); return;
  }
  view.innerHTML = syncView(r);
  view.querySelector('[data-act=resync]').addEventListener('click', () => { view.innerHTML = syncView(); startSync(opts); });
  bind(view.firstElementChild, 'sync');
 }

 function render(opts = {}) {
  const sc = S.screen;
  SL.booklet.unmount();
  if (!opts.keepNote) note.hide();
  if (needsSync(sc)) {
   renderBar(sc); document.body.dataset.screen = sc;
   view.innerHTML = syncView(); startSync(opts); return;
  }
  document.body.dataset.screen = sc;
  renderBar(sc);
  const V = SL.views;
  if (sc === 'booklet' || sc === 'read') {
   view.innerHTML = '<div class="v3" id="sl-booklet"></div>';
   mountBooklet(sc);
  } else if (['pre', 'post', 'result', 'cert'].includes(sc)) {
   view.innerHTML = '<div class="pm u-measure-root"></div>';
   const root = view.firstElementChild;
   root.innerHTML = SL.measure.view(sc, J(), measureHost, view);
   SL.measure.bind(sc);
  } else {
   view.innerHTML = sc === 'home' ? V.home.render() : sc === 'entry' ? V.entry.render(S) : V.setup.render(S);
   const nm = view.querySelector('.u-resume-name'); if (nm && J()) nm.textContent = J().name;
   bind(view.firstElementChild, sc);
   if (sc === 'setup' && S.mode === 'journey' && !API.configured()) note.show(API.messageOf({ kind: 'config' }), 'info');
  }
  watchHero(view.firstElementChild);
  const root = view.firstElementChild;
  if (!reduce && !opts.still && root && sc !== 'booklet' && sc !== 'read') (sc in STEP && sc !== 'setup' ? root.firstElementChild || root : root).classList.add(sc in STEP && sc !== 'setup' ? 'v-in' : 'u-in');
  if (!opts.keepScroll) window.scrollTo(0, 0);
  const h = view.querySelector('[data-focus]');
  if (h && opts.focus !== false) h.focus({ preventScroll: true });
 }

 function mountBooklet(sc) {
  const root = $('#sl-booklet'), j = J(), journey = sc === 'booklet';
  SL.booklet.mount(root, {
   mode: journey ? 'journey' : 'browse',
   role: journey ? j.track : S.browse.track,
   trackName: journey ? SL.content.tracks.byId[j.track].track : '',
   toolsSlot: tools,
   page: journey ? j.booklet.page : S.browse.page,
   acked: journey && (!!j.booklet.ackAt || !!j.booklet.ackDraft),
   onPage: key => { if (journey) J().booklet.page = key; else S.browse.page = key; save(); },
   onRole: role => { S.browse.track = role; save(); },                       // التصفح الحر فقط
   onAck: on => { if (!J().booklet.ackAt) { J().booklet.ackDraft = on; save(); } },   // اختيار محلي حتى يُعتمد
   // [ربط] الإقرار يُحفظ في الخادم أولًا، ولا انتقال إلى البعدي قبل تأكيده
   onPost: async () => {
    const jj = J();
    if (!jj.booklet.ackAt) {
     try { SL.store.merge(jj, await API.acknowledge(jj.token)); save(); }
     catch (e) {
      if (e.kind === 'rule' && e.code === 'invalid_token') { lost(); return true; }
      if (['network', 'timeout', 'offline', 'server'].includes(e.kind)) { const r = await resync(); if (r === 'lost') return true; }
      if (!J().booklet.ackAt) { note.show(API.messageOf(e)); return false; }
     }
    }
    go('post'); return true;
   },
   onHome: () => go('home')
  });
 }

 /* زر «ابدئي الآن» في الشريط يظهر فقط بعد تجاوز الغلاف */
 let io = null;
 function watchHero(root) {
  if (io) { io.disconnect(); io = null; }
  bar.classList.remove('show-cta');
  const hero = root && root.querySelector('.u-hero');
  if (!hero || !('IntersectionObserver' in window)) return;
  io = new IntersectionObserver(([en]) => bar.classList.toggle('show-cta', !en.isIntersecting), { rootMargin: '-80px 0px 0px 0px' });
  io.observe(hero);
 }

 function bind(root, sc) {
  root.addEventListener('click', async e => {
   const g = e.target.closest('[data-u-go]'); if (g) { e.preventDefault(); go(g.dataset.uGo); return; }
   const sc2 = e.target.closest('[data-scroll]');
   if (sc2) { e.preventDefault(); const t = document.getElementById(sc2.dataset.scroll); t.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth' }); t.focus({ preventScroll: true }); return; }
   const m = e.target.closest('button[data-mode]');
   if (m) { S.mode = m.dataset.mode; save(); go(S.mode === 'journey' && J() ? journeyPoint(J()) : 'setup'); return; }
   if (e.target.closest('[data-act=new-journey]')) {
    const R = SL.content.ui.resume;
    if (await confirmBox({ title: R.title, text: R.text, yes: R.yes, no: R.no })) { S.journey = null; S.mode = 'journey'; save(); go('setup'); }
   }
  });
  if (sc === 'setup') bindSetup(root);
 }

 function bindSetup(root) {
  const form = $('#u-setup', root), name = $('#u-name', root);
  let pending = false;
  form.addEventListener('change', e => { if (e.target.name === 'u-track') $('#u-track-err', root).textContent = ''; });
  if (name) name.addEventListener('input', () => { $('#u-name-err', root).textContent = ''; name.removeAttribute('aria-invalid'); });
  form.addEventListener('submit', async e => {
   e.preventDefault();
   const t = form.querySelector('input[name=u-track]:checked');
   $('#u-track-err', root).textContent = t ? '' : SL.content.ui.setup.errTrack;
   let n = null, err = '';
   if (name) { n = cleanName(name.value); err = nameError(n); $('#u-name-err', root).textContent = err; if (err) name.setAttribute('aria-invalid', 'true'); }
   if (!t) { form.querySelector('input[name=u-track]').focus(); return; }
   if (err) { name.focus(); return; }
   if (S.mode === 'browse') { if (S.browse.track !== t.value) S.browse.page = null; S.browse.track = t.value; save(); go('read'); return; }
   // [ربط] الرحلة المعرفية: إنشاء السجل في الخادم أو تحديثه قبل اعتماد القبلي فقط
   if (pending) return;
   if (!API.configured()) { note.show(API.messageOf({ kind: 'config' }), 'info'); return; }
   let j = J();
   if (j && j.pre.submittedAt) { go(journeyPoint(j)); return; }
   let trackReset = false;
   if (j && j.track !== t.value && j.pre.answers.some(a => a !== null)) {
    const R = SL.content.ui.resume.trackChange;
    if (!(await confirmBox({ title: R.title, text: R.text, yes: R.yes, no: R.no }))) return;
    trackReset = true;
   }
   const btn = form.querySelector('button[type=submit]');
   pending = true; note.hide(); busy(btn, true, j ? UI().saving : UI().starting);
   try {
    if (!j) {
     const r = await API.start(t.value, n);                 // مرة واحدة لكل ضغطة؛ لا إعادة تلقائية حتى لا تتكرر السجلات
     j = S.journey = SL.store.newJourney(r.token, r.track, r.name);
     SL.store.merge(j, r); synced = true;
    } else if (j.track !== t.value || j.name !== n) {
     SL.store.merge(j, await API.updateSetup(j.token, j.track !== t.value ? t.value : null, j.name !== n ? n : null));
     if (trackReset) j.pre = SL.store.phase();
    }
    save(); pending = false; go('pre');
   } catch (e) {
    pending = false; busy(btn, false);
    if (e.kind === 'rule' && e.code === 'invalid_token') { lost(); return; }
    if (e.kind === 'rule' && e.code === 'invalid_name' && name) { $('#u-name-err', root).textContent = API.messageOf(e); name.setAttribute('aria-invalid', 'true'); name.focus(); return; }
    if (e.kind === 'rule' && e.code === 'track_locked') { const r = await resync(); if (r !== 'lost') { go(journeyPoint(J()), { keepNote: true }); note.show(API.messageOf(e), 'info'); } return; }
    // عند بدء رحلة جديدة دون رد من الخادم: لا يُعرف إن كانت أُنشئت، فلا تُعاد المحاولة تلقائيًا
    note.show(!J() && ['network', 'timeout', 'offline'].includes(e.kind) ? UI().startUnknown : API.messageOf(e));
   }
  });
 }

 /* ---------- البدء ---------- */
 const want = fromHash() || 'home';
 if (JOURNEY.includes(want)) S.mode = 'journey';
 if (want === 'read') S.mode = 'browse';
 // [ربط] رحلة محفوظة ورابط إلى إحدى شاشاتها: تُستعاد الحالة من الخادم أولًا ثم تُطبق الحراسة
 let start;
 if (J() && (JOURNEY.includes(want) || (want === 'setup' && S.mode === 'journey'))) { bootWant = want; start = want; }
 else start = allowed(want);
 settle(start);
 history.replaceState({ s: start }, '', urlOf(start));
 render({ focus: false });
 bar.addEventListener('click', e => { const g = e.target.closest('[data-u-go]'); if (g) { e.preventDefault(); go(g.dataset.uGo); } });
})(window.SL = window.SL || {});
