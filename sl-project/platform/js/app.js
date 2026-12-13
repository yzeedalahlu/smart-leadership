/* =====================================================================
   منصة قياس أثر مبادرة القيادة الذكية · منطق الرحلة والعرض
   رحلة خطية واحدة:  البداية ← القبلي ← الكتيب ← البعدي ← الأثر ← الشهادة
   المحتوى في content.js، والأسئلة في questions.js، والحفظ في store.js.
   ===================================================================== */
(function () {
 'use strict';
 const C = window.SL_CONTENT, Q = window.SL_QUESTIONS, STORE = window.SL_STORE, G = window.SL_GEO, CERT = window.SL_CERT;
 const $ = (s, r = document) => r.querySelector(s);
 const view = $('#view'), topbar = $('#topbar'), stepperEl = $('#stepper'), whoEl = $('#who');
 const STEP = { home: 0, pre: 1, bridge: 2, post: 3, result: 4, cert: 5 };
 const LETTERS = ['أ', 'ب', 'ج'];
 const reduceMotion = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

 let S = STORE.load();

 /* ---------- أدوات ---------- */
 const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
 const esc = s => String(s).replace(/[&<>"']/g, c => ESC[c]);
 // أسماء التطبيقات اللاتينية داخل النص العربي: عزل الاتجاه ومنع انقسامها بين سطرين
 const LATIN = ['OneNote Class Notebook', 'Microsoft Whiteboard', 'Microsoft Lists', 'Copilot Studio', 'Power Automate', 'Reading Coach', 'Class Notebook', 'coach.microsoft.com', 'Whiteboard', 'OneNote', 'OneDrive', 'Teams', 'Word', 'Lists'];
 const LATIN_RE = new RegExp('(' + LATIN.map(x => x.replace(/\./g, '\\.')).join('|') + ')', 'g');
 const rich = s => esc(s).replace(LATIN_RE, '<bdi dir="ltr" class="nw">$1</bdi>');
 const ico = (n, c = '') => `<svg class="ico ${c}" aria-hidden="true"><use href="#i-${n}"/></svg>`;
 const ltr = s => `<bdi dir="ltr">${s}</bdi>`;
 const role = () => C.roles[S.role];
 const set = ph => Q.sets[S.role][ph];
 const pct = n => Math.round(n / 6 * 100);
 const diffPoints = (a, b) => Math.sign(b - a) * Math.round(Math.abs(b - a) * 100 / 6);
 const signed = d => d > 0 ? '+' + d : d < 0 ? '−' + Math.abs(d) : '0';
 function save() { STORE.save(S); }

 /* ---------- الاسم: تنقية وتحقق (يُعرض دائمًا نصًا آمنًا) ---------- */
 function cleanName(raw) {
  return String(raw || '').normalize('NFC')
   .replace(/[\u0000-\u001F\u007F-\u009F​-‏‪-‮⁠-⁩﻿]/g, '')
   .replace(/\s+/g, ' ').trim();
 }
 function nameError(n) {
  if (!n) return 'اكتبي اسمكِ الكامل.';
  if (/[0-9٠-٩۰-۹<>{}\[\]\/\\@#$%^&*=+_|~`"؟?!،؛;:,()]/.test(n)) return 'استخدمي الحروف فقط، دون أرقام أو رموز.';
  if (!/[ء-يA-Za-z]/.test(n)) return 'اكتبي اسمكِ بالحروف.';
  if (n.split(' ').length < 2) return 'اكتبي الاسم الكامل: الاسم الأول واسم العائلة على الأقل.';
  if (n.length > 60) return 'الاسم أطول من المسموح (60 حرفًا).';
  return '';
 }

 /* ---------- نافذة التأكيد ---------- */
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

 /* ---------- الحراسة: لا تجاوز لأي مرحلة ---------- */
 function guard() {
  if (!S) return 'home';
  let st = S.stage;
  if (st !== 'pre' && !S.pre.submittedAt) st = 'pre';
  else if ((st === 'post' || st === 'result' || st === 'cert') && !S.booklet.ackAt) st = 'bridge';
  else if ((st === 'result' || st === 'cert') && !S.post.submittedAt) st = 'post';
  else if (st === 'pre' && S.pre.submittedAt) st = 'bridge';          // القبلي مثبّت ولا يُعاد
  else if ((st === 'bridge' || st === 'post') && S.post.submittedAt) st = 'result';
  if (st !== S.stage) { S.stage = st; save(); }
  return st;
 }

 /* ---------- العرض ---------- */
 function render(opts = {}) {
  const st = guard();
  document.body.dataset.stage = st;
  topbar.hidden = st === 'home';
  if (st !== 'home') renderBar(st);
  const html = st === 'home' ? homeView() : st === 'pre' || st === 'post' ? quizView(st) :
   st === 'bridge' ? bridgeView() : st === 'result' ? resultView() : certView();
  view.innerHTML = html;
  const root = view.firstElementChild;
  if (root && !reduceMotion && !opts.still) root.classList.add('v-in');
  bind(st);
  if (!opts.keepScroll) window.scrollTo(0, 0);
  const h = view.querySelector('[data-focus]');
  if (h && opts.focus !== false) h.focus({ preventScroll: true });
 }

 function renderBar(st) {
  const i = STEP[st];
  stepperEl.innerHTML = C.stages.map((s, n) =>
   `<li class="${n < i ? 'done' : n === i ? 'now' : ''}"${n === i ? ' aria-current="step"' : ''}>
     <span class="sp-node" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="${G.octagon(12, 12, 10.5)}"/></svg><em>${n < i ? ico('check') : n + 1}</em></span>
     <span class="sp-t">${s.t}</span></li>`).join('');
  stepperEl.setAttribute('data-label', `المرحلة ${i + 1} من 6 · ${C.stages[i].t}`);
  whoEl.innerHTML = `<span class="who-n">${esc(S.name)}</span><span class="who-r">${role().t}</span>`;
 }

 /* ============================ الواجهة الرئيسية ============================ */
 function homeView() {
  const h = C.home, ini = C.initiative;
  const roles = ['prin', 'teach', 'admin', 'stud'].map(k => {
   const r = C.roles[k];
   return `<label class="role">
     <input type="radio" name="role" value="${k}" required>
     <span class="role-box">
      <span class="role-i">${ico(r.icon)}</span>
      <span class="role-t">${r.t}</span>
      <span class="role-d">${r.d}</span>
      <span class="role-tick" aria-hidden="true">${ico('check')}</span>
     </span></label>`;
  }).join('');
  const steps = C.stages.map((s, n) => `<li><span class="jr-n" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="${G.star8(12, 12, 11)}"/></svg><em>${n + 1}</em></span><span class="jr-t">${s.t}</span><span class="jr-d">${s.d}</span></li>`).join('');
  const art = `<svg class="pf-art" viewBox="0 0 400 400" preserveAspectRatio="xMinYMin slice" aria-hidden="true" focusable="false">
    <defs>${G.latticePattern('lat', 56, 'rgba(201,164,92,.16)', .8)}</defs>
    <rect width="400" height="400" fill="url(#lat)"/>
    ${G.rosette(24, 24, 112, { sw: 1, cls: 'pf-ros' })}</svg>`;
  return `<div class="home">
   <section class="home-id">
    <div class="home-top">
     <img class="moe" src="assets/moe-logo.svg" alt="شعار وزارة التعليم" width="541" height="411" decoding="async">
     <p class="school">${C.school}</p>
    </div>
    <p class="ini"><svg class="mark" viewBox="0 0 32 32" aria-hidden="true"><rect width="32" height="32" rx="10" fill="#0B3A42"/><g fill="none" stroke="#C9A45C" stroke-width="1.7"><rect x="9" y="9" width="14" height="14"/><rect x="9" y="9" width="14" height="14" transform="rotate(45 16 16)"/></g><circle cx="16" cy="16" r="2.2" fill="#fff"/></svg>
     <span><b>مبادرة ${ini.ar}</b><i>${ini.en}</i></span></p>
    <h1 data-focus tabindex="-1">${h.title}</h1>
    <p class="welcome">${h.welcome}</p>
    <p class="purpose">${h.purpose}</p>
   </section>
   <form class="home-form" id="start" novalidate>
    ${art}
    <div class="hf-in">
     <h2>${h.formTitle}</h2>
     <fieldset class="roles">
      <legend>${h.roleLabel}</legend>
      <div class="role-grid">${roles}</div>
      <p class="err" id="role-err" role="alert"></p>
     </fieldset>
     <div class="field">
      <label for="nm">${h.nameLabel}</label>
      <input id="nm" name="name" type="text" maxlength="60" autocomplete="name" spellcheck="false" placeholder="${h.namePlaceholder}" aria-describedby="nm-hint nm-err">
      <p class="hint" id="nm-hint">${h.nameHint}</p>
      <p class="err" id="nm-err" role="alert"></p>
     </div>
     <button class="btn btn-gold btn-lg" type="submit"><span>${h.start}</span>${ico('next')}</button>
     <p class="privacy">${ico('shield')}<span>${h.privacy}</span></p>
    </div>
   </form>
   <div class="journey">
     <h2 class="mini-h">${h.journeyTitle}</h2>
     <ol class="jr">${steps}</ol>
    </div>
   <footer class="home-foot">
    <p><span>${C.credit}</span> <b>${C.principal.role}: ${C.principal.name}</b></p>
    <p class="tag">${ini.tagline}</p>
   </footer>
  </div>`;
 }

 function bindHome() {
  const form = $('#start'), nm = $('#nm');
  nm.addEventListener('input', () => { $('#nm-err').textContent = ''; nm.removeAttribute('aria-invalid'); });
  form.addEventListener('change', e => { if (e.target.name === 'role') $('#role-err').textContent = ''; });
  form.addEventListener('submit', e => {
   e.preventDefault();
   const r = form.querySelector('input[name=role]:checked');
   const n = cleanName(nm.value);
   const ne = nameError(n);
   $('#role-err').textContent = r ? '' : 'اختاري فئتكِ.';
   $('#nm-err').textContent = ne;
   if (ne) nm.setAttribute('aria-invalid', 'true');
   if (!r) { form.querySelector('input[name=role]').focus(); return; }
   if (ne) { nm.focus(); return; }
   S = STORE.blank(r.value, n);
   save(); render();
  });
 }

 /* ============================ القياس ============================ */
 function quizView(ph) {
  const P = S[ph];
  if (P.reviewing) return reviewView(ph);
  if (P.cursor < 0) return introView(ph);
  return questionView(ph, P.cursor);
 }

 const phaseName = ph => ph === 'pre' ? 'القياس القبلي' : 'القياس البعدي';
 const appChips = () => `<ul class="chips">${role().apps.map(a => `<li>${ico(a)}${ltr(Q.apps[a])}</li>`).join('')}</ul>`;

 function introView(ph) {
  const t = C.intro[ph];
  return `<section class="screen intro">
   <p class="kicker">${phaseName(ph)} · ${role().track}</p>
   <h1 data-focus tabindex="-1">${t.title}</h1>
   <p class="lead">${t.lead}</p>
   ${appChips()}
   <ul class="facts">${C.intro.facts.map(f => `<li>${ico(f.i)}<span>${f.t}</span></li>`).join('')}</ul>
   <div class="act"><button class="btn btn-primary btn-lg" type="button" data-act="begin"><span>${t.go}</span>${ico('next')}</button></div>
  </section>`;
 }

 function questionView(ph, i) {
  const P = S[ph], q = set(ph)[i], sel = P.answers[i], last = i === 5;
  const bar = P.answers.map((a, n) => `<li><button type="button" class="${a !== null ? 'ok' : ''}${n === i ? ' now' : ''}" data-jump="${n}" aria-label="السؤال ${n + 1}${a !== null ? '، تمت الإجابة' : ''}"${n === i ? ' aria-current="true"' : ''}></button></li>`).join('');
  const opts = q.options.map((o, n) => `<button type="button" class="opt" role="radio" aria-checked="${sel === n}" data-opt="${n}" tabindex="${sel === n || (sel === null && n === 0) ? 0 : -1}">
     <span class="opt-k" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="${G.octagon(12, 12, 11)}"/></svg><em>${LETTERS[n]}</em></span>
     <span class="opt-t">${rich(o)}</span></button>`).join('');
  return `<section class="screen quiz" data-ph="${ph}">
   <div class="qhead">
    <p class="kicker">${phaseName(ph)}</p>
    <p class="qcount" aria-live="polite">السؤال <b>${i + 1}</b> من <b>6</b></p>
   </div>
   <ol class="qbar" aria-label="الأسئلة">${bar}</ol>
   <article class="qcard" id="qcard">
    <p class="qapp">${ico(q.app)}${ltr(Q.apps[q.app])}</p>
    <h1 class="qtext" id="qt" data-focus tabindex="-1">${rich(q.q)}</h1>
    <div class="opts" role="radiogroup" aria-labelledby="qt">${opts}</div>
   </article>
   <nav class="qnav">
    <button class="btn btn-ghost" type="button" data-act="prev"${i === 0 ? ' disabled' : ''}>${ico('prev')}<span>السابق</span></button>
    <button class="btn btn-primary" type="button" data-act="next"${sel === null ? ' disabled' : ''}><span>${last ? 'مراجعة الإجابات' : 'التالي'}</span>${ico(last ? 'review' : 'next')}</button>
   </nav>
  </section>`;
 }

 function reviewView(ph) {
  const P = S[ph], R = C.review, qs = set(ph);
  const all = P.answers.every(a => a !== null);
  const items = qs.map((q, n) => {
   const a = P.answers[n];
   return `<li class="${a === null ? 'miss' : ''}">
     <span class="rv-n">${n + 1}</span>
     <div class="rv-b"><p class="rv-q">${rich(q.q)}</p>
      <p class="rv-a">${a === null ? 'لم تُجيبي بعد' : `<span class="rv-k">${LETTERS[a]}</span><span>${rich(q.options[a])}</span>`}</p></div>
     <button class="btn btn-link" type="button" data-edit="${n}">${ico('edit')}<span>${a === null ? 'أجيبي' : 'تعديل'}</span></button></li>`;
  }).join('');
  return `<section class="screen review">
   <p class="kicker">${phaseName(ph)} · ${role().track}</p>
   <h1 data-focus tabindex="-1">${R.title[ph]}</h1>
   <p class="lead">${R.lead}</p>
   <ol class="rv">${items}</ol>
   ${all ? '' : `<p class="note warn" role="status">${R.missing}</p>`}
   <div class="act act-split">
    <button class="btn btn-ghost" type="button" data-edit="5">${ico('prev')}<span>العودة إلى الأسئلة</span></button>
    <button class="btn btn-primary btn-lg" type="button" data-act="submit"${all ? '' : ' disabled'}>${ico('check')}<span>${R.submit[ph]}</span></button>
   </div>
  </section>`;
 }

 function bindQuiz(ph) {
  const P = S[ph];
  view.firstElementChild.addEventListener('click', onQuizClick);
  function onQuizClick(e) {
   const b = e.target.closest('button'); if (!b || b.disabled) return;
   if (b.dataset.act === 'begin') { P.cursor = 0; save(); render(); return; }
   if (b.dataset.opt !== undefined) { choose(+b.dataset.opt); return; }
   if (b.dataset.jump !== undefined) { move(+b.dataset.jump); return; }
   if (b.dataset.act === 'prev') { move(P.cursor - 1); return; }
   if (b.dataset.act === 'next') { if (P.cursor === 5) { P.reviewing = true; save(); render(); } else move(P.cursor + 1); return; }
   if (b.dataset.edit !== undefined) { P.reviewing = false; P.cursor = +b.dataset.edit; save(); render(); return; }
   if (b.dataset.act === 'submit') submit(ph);
  }
  // التنقل بين الخيارات بالأسهم
  const group = view.querySelector('.opts');
  if (group) group.addEventListener('keydown', e => {
   const keys = { ArrowDown: 1, ArrowLeft: 1, ArrowUp: -1, ArrowRight: -1 };
   if (!(e.key in keys)) return;
   e.preventDefault();
   const cur = P.answers[P.cursor] === null ? 0 : P.answers[P.cursor];
   choose((cur + keys[e.key] + 3) % 3, true);
  });
  function choose(n, kb) {
   const fresh = P.answers[P.cursor] === null;
   P.answers[P.cursor] = n; save();
   view.querySelectorAll('.opt').forEach((o, k) => { o.setAttribute('aria-checked', k === n); o.tabIndex = k === n ? 0 : -1; });
   if (kb) view.querySelectorAll('.opt')[n].focus();
   const nx = view.querySelector('[data-act=next]'); nx.disabled = false;
   view.querySelectorAll('.qbar button')[P.cursor].classList.add('ok');
   // انتقال تلقائي هادئ عند الإجابة الأولى عن السؤال
   const at = P.cursor;
   if (fresh && !kb) setTimeout(() => { if (nx.isConnected && S && S[ph] === P && P.cursor === at && P.answers[at] === n && !P.reviewing) nx.click(); }, reduceMotion ? 150 : 450);
  }
  function move(i) {
   if (i < 0 || i > 5 || i === P.cursor) return;
   const dir = i > P.cursor ? 'fw' : 'bw';
   P.cursor = i; save();
   render({ still: true, keepScroll: true });
   const card = $('#qcard');
   if (card && !reduceMotion) card.classList.add('in-' + dir);
   if (window.scrollY > 120) window.scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' });
  }
 }

 async function submit(ph) {
  const P = S[ph]; const R = C.review;
  if (!P.answers.every(a => a !== null) || P.submittedAt) return;
  const ok = await confirmBox({ title: R.confirmTitle, text: R.confirmText, yes: R.confirmYes, no: R.confirmNo });
  if (!ok) return;
  const qs = set(ph);
  P.correct = P.answers.reduce((n, a, i) => n + (a === qs[i].answer ? 1 : 0), 0);
  P.percent = pct(P.correct);
  P.percentExact = +(P.correct / 6 * 100).toFixed(2);
  P.submittedAt = new Date().toISOString();
  P.reviewing = false;
  if (ph === 'pre') S.stage = 'bridge';
  else { S.stage = 'result'; S.completedAt = P.submittedAt; }
  save(); render();
 }

 /* ============================ الانتقال إلى الكتيب ============================ */
 function bridgeView() {
  const B = C.bridge, opened = !!S.booklet.openedAt;
  return `<section class="screen bridge">
   <div class="br-art" aria-hidden="true">
    <svg viewBox="0 0 220 220">${G.rosette(110, 110, 100, { sw: 1.2, cls: 'br-ros' })}</svg>
    <span class="br-book">${ico('book')}</span>
   </div>
   <p class="kicker ok">${ico('check')}${B.kicker}</p>
   <h1 data-focus tabindex="-1">${B.title}</h1>
   <p class="lead">${B.lead}</p>
   <div class="focus"><p>${B.focus}</p>${appChips()}</div>
   <a class="btn btn-gold btn-lg" id="open-book" href="${C.bookletUrl}" target="_blank" rel="noopener noreferrer">${ico('book')}<span>${B.open}</span>${ico('ext', 'sm')}</a>
   <p class="opened" id="opened"${opened ? '' : ' hidden'}>${ico('check')}${B.opened}</p>
   <div class="ack-box">
    <label class="ack"><input type="checkbox" id="ack"${S.booklet.ackAt ? ' checked' : ''}><span class="ack-c" aria-hidden="true">${ico('check')}</span><span>${B.ack}</span></label>
    <p class="hint">${B.note}</p>
   </div>
   <div class="act"><button class="btn btn-primary btn-lg" type="button" data-act="post"${S.booklet.ackAt ? '' : ' disabled'}><span>${B.go}</span>${ico('next')}</button></div>
  </section>`;
 }
 function bindBridge() {
  $('#open-book').addEventListener('click', () => { if (!S.booklet.openedAt) { S.booklet.openedAt = new Date().toISOString(); save(); } $('#opened').hidden = false; });
  const ack = $('#ack'), go = view.querySelector('[data-act=post]');
  ack.addEventListener('change', () => { S.booklet.ackAt = ack.checked ? new Date().toISOString() : null; save(); go.disabled = !ack.checked; });
  go.addEventListener('click', () => { if (!S.booklet.ackAt) return; S.stage = 'post'; save(); render(); });
 }

 /* ============================ نتيجة الأثر ============================ */
 function ring(pre, post, d) {
  const C1 = 2 * Math.PI * 92, C2 = 2 * Math.PI * 70;
  const arc = (r, c, v, cls) => `<circle class="trk" cx="120" cy="120" r="${r}"/>
   <circle class="arc ${cls}" cx="120" cy="120" r="${r}" transform="rotate(-90 120 120)" style="--c:${c.toFixed(1)};--o:${(c * (1 - v / 100)).toFixed(1)}"/>`;
  return `<svg class="ring" viewBox="0 0 240 240" role="img" aria-label="قبل الكتيب ${pre}%، بعد الكتيب ${post}%">
   <defs><linearGradient id="gpost" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2A9D95"/><stop offset="1" stop-color="#14525C"/></linearGradient></defs>
   <path class="ring-frame" d="${G.octagon(120, 120, 117)}"/>
   <path class="ring-frame in" d="${G.star8(120, 120, 112, 22.5)}"/>
   ${arc(92, C1, post, 'post')}${arc(70, C2, pre, 'pre')}
   <text class="ring-d" x="120" y="124" text-anchor="middle" direction="ltr">${signed(d)}</text>
   <text class="ring-u" x="120" y="150" text-anchor="middle">${C.result.unit}</text>
  </svg>`;
 }
 function resultView() {
  const R = C.result, pre = S.pre.percent, post = S.post.percent;
  // الفرق يُحسب من عدد الإجابات الصحيحة مباشرة، لا من النسبتين المقرّبتين
  const d = diffPoints(S.pre.correct, S.post.correct);
  const kind = d > 0 ? 'up' : d < 0 ? 'down' : S.pre.correct === 6 ? 'fullSame' : 'same';
  const m = R.msg[kind];
  const byApp = role().apps.map((a, k) => {
   const c = ph => [0, 1].reduce((n, j) => n + (S[ph].answers[k * 2 + j] === set(ph)[k * 2 + j].answer ? 1 : 0), 0);
   const b = c('pre'), f = c('post');
   return `<li><span class="ba-n">${ico(a)}${ltr(Q.apps[a])}</span>
     <span class="ba-bars"><i class="pre" style="--w:${b * 50}%"></i><i class="post" style="--w:${f * 50}%"></i></span>
     <span class="ba-v">${ltr(b + '/2')} ← ${ltr(f + '/2')}</span></li>`;
  }).join('');
  return `<section class="screen result" data-kind="${kind}">
   <p class="kicker">${R.kicker}</p>
   <h1 class="rs-name" data-focus tabindex="-1"><span>${esc(S.name)}</span></h1>
   <p class="rs-role">${role().t} · ${role().track}</p>
   <div class="rs-main">
    <div class="rs-chart">${ring(pre, post, d)}</div>
    <div class="rs-stats">
     <div class="st pre"><span class="st-l"><i></i>${R.pre}</span><b>${ltr(pre + '%')}</b><small>${ltr(S.pre.correct + ' / 6')}</small></div>
     <div class="st post"><span class="st-l"><i></i>${R.post}</span><b>${ltr(post + '%')}</b><small>${ltr(S.post.correct + ' / 6')}</small></div>
     <div class="st diff"><span class="st-l">الفرق</span><b>${ltr(signed(d))}</b><small>${R.unit}</small></div>
    </div>
   </div>
   <p class="hint rs-round">النسب مقرّبة إلى أقرب عدد صحيح، والفرق محسوب من عدد الإجابات الصحيحة.</p>
   <div class="rs-msg"><h2>${m.t}</h2><p>${m.d.replace('{d}', ltr(String(Math.abs(d))))}</p></div>
   <div class="rs-apps"><h2 class="mini-h">${R.byApp}</h2><ul class="ba">${byApp}</ul></div>
   <div class="act"><button class="btn btn-gold btn-lg" type="button" data-act="cert">${ico('award')}<span>${R.toCert}</span></button></div>
   <p class="hint center">${R.certNote}</p>
  </section>`;
 }
 function bindResult() {
  view.querySelector('[data-act=cert]').addEventListener('click', () => { S.stage = 'cert'; save(); render(); });
 }

 /* ============================ الشهادة ============================ */
 function certView() {
  const K = C.cert;
  return `<section class="screen certs">
   <div class="cs-head">
    <div><p class="kicker">${ico('award')}${K.title}</p><h1 data-focus tabindex="-1">معاينة الشهادة</h1></div>
    <div class="cs-tools">
     <button class="btn btn-ghost" type="button" data-act="back">${ico('prev')}<span>${K.back}</span></button>
     <button class="btn btn-ghost" type="button" data-act="edit" aria-expanded="false" aria-controls="ed">${ico('edit')}<span>${K.edit}</span></button>
     <button class="btn btn-primary" type="button" data-act="print">${ico('print')}<span>${K.print}</span></button>
    </div>
   </div>
   <p class="note draft-note">${ico('shield')}<span>${K.banner}</span></p>
   <form class="ed" id="ed" hidden novalidate>
    <label for="ed-n">الاسم كما يظهر في الشهادة</label>
    <div class="ed-row"><input id="ed-n" type="text" maxlength="60" spellcheck="false" aria-describedby="ed-err"><button class="btn btn-primary" type="submit">حفظ</button></div>
    <p class="err" id="ed-err" role="alert"></p>
   </form>
   <div class="cert-stage" id="stage"><div class="cert-scale" id="scale">${CERT.render(S, C, Q)}</div></div>
   <div class="act"><button class="btn btn-link" type="button" data-act="restart">${ico('restart')}<span>${K.restart}</span></button></div>
  </section>`;
 }
 function fitStage() {
  const stage = $('#stage'), scale = $('#scale'); if (!stage || !scale) return;
  const sheet = scale.firstElementChild;
  const w = sheet.offsetWidth, h = sheet.offsetHeight;
  const k = Math.min(1, stage.clientWidth / w);
  scale.style.transform = `scale(${k})`;
  stage.style.height = Math.ceil(h * k) + 'px';
 }
 function bindCert() {
  const sheet = view.querySelector('.cert');
  const refit = () => { CERT.fit(sheet); fitStage(); };
  refit();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(refit);
  view.firstElementChild.addEventListener('click', async e => {
   const b = e.target.closest('button'); if (!b) return;
   const a = b.dataset.act;
   if (a === 'back') { S.stage = 'result'; save(); render(); }
   else if (a === 'print') { CERT.fit(sheet); window.print(); }
   else if (a === 'edit') {
    const ed = $('#ed'), open = ed.hidden; ed.hidden = !open; b.setAttribute('aria-expanded', open);
    if (open) { const i = $('#ed-n'); i.value = S.name; i.focus(); }
   } else if (a === 'restart') {
    const K = C.cert;
    if (await confirmBox({ title: K.restartTitle, text: K.restartText, yes: K.restartYes, no: 'إلغاء' })) { STORE.clear(); S = null; render(); }
   }
  });
  $('#ed').addEventListener('submit', e => {
   e.preventDefault();
   const n = cleanName($('#ed-n').value), err = nameError(n);
   $('#ed-err').textContent = err; if (err) return;
   S.name = n; save();
   CERT.setName(sheet, n); refit(); renderBar('cert');
   $('#ed').hidden = true; view.querySelector('[data-act=edit]').setAttribute('aria-expanded', 'false');
  });
 }
 let rz; window.addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(fitStage, 80); });
 window.addEventListener('beforeprint', () => { const s = view.querySelector('.cert'); if (s) CERT.fit(s); });

 function bind(st) {
  if (st === 'home') bindHome();
  else if (st === 'pre' || st === 'post') bindQuiz(st);
  else if (st === 'bridge') bindBridge();
  else if (st === 'result') bindResult();
  else if (st === 'cert') bindCert();
 }

 /* المزامنة بين التبويبات غير مطلوبة؛ عند العودة من الكتيب يُعاد العرض من الحالة المحفوظة */
 document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && S && S.stage === 'bridge') {
   const fresh = STORE.load(); if (fresh) S = fresh;
  }
 });

 render();
})();
