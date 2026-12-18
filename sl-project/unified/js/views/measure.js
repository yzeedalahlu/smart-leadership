/* =====================================================================
   المنصة الموحدة · القياس القبلي والبعدي ونتيجة الأثر ومعاينة الشهادة
   منقول من platform/js/app.js (الأجزاء: القياس، النتيجة، الشهادة) كما هو،
   مع تكييف الربط بالمنصة فقط [دمج]:
   - الحالة S هي الحالة الموحدة للمنصة، والمسار S.track (بدل S.role).
   - بعد اعتماد القبلي تنتقل الرحلة إلى الكتيب داخل المنصة (لا شاشة جسر).
   - النصوص من SL.content.measure (مستخرجة حرفيًا)، والمسارات من tracks.js،
     والأسئلة SL_QUESTIONS (نسخة مطابقة بالبايت)، والشهادة certificate.js
     (نسخة مطابقة بالبايت) بمكوّن التوقيع نفسه.
   - العرض داخل .pm لعزل الأنماط، ومعرّفات الشهادة pmStage/pmScale.
   الحساب والتقريب والرسائل والحالات الأربع دون أي تغيير.
   [ربط] التصحيح والحساب صارا في قاعدة البيانات: الاعتماد يرسل الاختيارات
   فقط (host.commit)، والنتيجة تُعرض من أرقام الخادم (النسبتان والفرق
   والحالة والمقارنة حسب التطبيق) بالقواعد والتقريب أنفسهما. ملف الأسئلة
   العام لم يعد يحتوي مفاتيح الإجابات.
   ===================================================================== */
(function (SL) {
 'use strict';
 const Q = window.SL_QUESTIONS, CERT = window.SL_CERT, G = SL.geo;
 const C = SL.content.measure;
 const $ = (s, r = document) => r.querySelector(s);
 const LETTERS = ['أ', 'ب', 'ج'];
 const reduceMotion = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
 const { esc, cleanName, nameError } = SL.text;
 // أسماء التطبيقات اللاتينية داخل النص العربي: عزل الاتجاه ومنع انقسامها بين سطرين (كما في منصة القياس)
 const LATIN = ['OneNote Class Notebook', 'Microsoft Whiteboard', 'Microsoft Lists', 'Copilot Studio', 'Power Automate', 'Reading Coach', 'Class Notebook', 'coach.microsoft.com', 'Whiteboard', 'OneNote', 'OneDrive', 'Teams', 'Word', 'Lists'];
 const LATIN_RE = new RegExp('(' + LATIN.map(x => x.replace(/\./g, '\\.')).join('|') + ')', 'g');
 const rich = s => esc(s).replace(LATIN_RE, '<bdi dir="ltr" class="nw">$1</bdi>');
 const ico = (n, c = '') => `<svg class="ico ${c}" aria-hidden="true"><use href="#i-${n}"/></svg>`;
 const ltr = s => `<bdi dir="ltr">${s}</bdi>`;
 const pct = n => Math.round(n / 6 * 100);
 const diffPoints = (a, b) => Math.sign(b - a) * Math.round(Math.abs(b - a) * 100 / 6);
 const signed = d => d > 0 ? '+' + d : d < 0 ? '\u2212' + Math.abs(d) : '0';

 /* [دمج] الربط بالمنصة */
 let S, host, view;
 const save = () => host.save();
 const render = o => host.render(o);
 const confirmBox = o => host.confirm(o);
 const trackOf = () => SL.content.tracks.byId[S.track];
 const role = () => { const t = trackOf(); return { t: t.role, track: t.track, apps: t.apps }; };
 const set = ph => Q.sets[S.track][ph];
 // الشهادة تُبنى بالبنية التي تتوقعها certificate.js المعتمدة
 const certState = () => ({ role: S.track, name: S.name, completedAt: S.completedAt });
 function certContent() {
  const roles = {}; Object.values(SL.content.tracks.byId).forEach(t => { roles[t.id] = { track: t.track, honorific: t.honorific }; });
  return { roles, cert: C.cert, principal: C.principal, initiative: { tagline: SL.content.initiative.cover.tagline } };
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
  if (!ok || submitting) return;
  // [ربط] الاعتماد في الخادم: لا انتقال ولا رسالة نجاح قبل تأكيد الحفظ
  const btn = view.querySelector('[data-act=submit]');
  submitting = true; setBusy(btn, true);
  const r = await host.commit(ph);
  submitting = false;
  if (r === 'moved') return;
  if (r !== 'ok') { if (btn.isConnected) setBusy(btn, false); return; }
  if (ph === 'pre') S.stage = 'booklet';                                // [دمج] إلى الكتيب داخل المنصة
  else S.stage = 'result';
  save(); render();
 }
 let submitting = false;
 function setBusy(btn, on) {
  if (!btn) return;
  const t = btn.querySelector('span');
  if (on) { btn.dataset.label = t.textContent; t.textContent = SL.content.ui.net.submitting; btn.disabled = true; btn.setAttribute('aria-busy', 'true'); btn.classList.add('is-busy'); }
  else { t.textContent = btn.dataset.label; btn.disabled = false; btn.removeAttribute('aria-busy'); btn.classList.remove('is-busy'); }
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
  // [ربط] الأرقام من الخادم: الفرق محسوب هناك من عدد الإجابات الصحيحة مباشرة، والحالة الأربع كذلك
  const d = S.result.diff;
  const kind = S.result.kind;
  const m = R.msg[kind];
  const byApp = role().apps.map((a, k) => {
   const b = S.pre.byApp[k], f = S.post.byApp[k];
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
 /* [الإصدار الرسمي] ثلاث حالات من الخادم:
    - قبل الإصدار (none/pending): معاينة الشهادة المعتمدة + تأكيد الاسم ثم الإصدار.
    - سارية (valid): الرقم المرجعي وتاريخ الإصدار، وتنزيل PDF الموقّع وإعادة تنزيله دون إصدار جديد.
    - ملغاة (revoked): رسالة واضحة، ولا إصدار ذاتي.
    تصميم الشهادة نفسه دون تغيير (certificate.js مطابق بالبايت)؛ في الحالة السارية
    يُعرض الرقم الحقيقي ويُزال وسم «نموذج تجريبي» من المعاينة. التوقيع في ملف PDF فقط. */
 const O = () => SL.content.certOfficial;
 const issuedOn = iso => { try { return new Intl.DateTimeFormat('ar-SA-u-ca-gregory-nu-latn', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Riyadh' }).format(new Date(iso)) + 'م'; } catch (e) { return String(iso).slice(0, 10); } };
 const issuedOnHijri = iso => { try { return new Intl.DateTimeFormat('ar-SA-u-ca-islamic-umalqura-nu-latn', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Riyadh' }).format(new Date(iso)).replace(/\s*هـ$/, '') + ' هـ'; } catch (e) { return ''; } };
 const official = () => S.certState === 'valid' && S.cert;
 function certContentFor() {
  const c = certContent();
  if (official()) c.cert = Object.assign({}, c.cert, { refValue: esc(S.cert.ref), refNote: O().refNoteOfficial });
  return c;
 }
 function issuePanel() {
  const K = O();
  if (S.certState === 'revoked') return `<div class="co-panel co-revoked" role="status">${ico('shield')}<p>${K.errors.certificate_revoked}</p></div>`;
  if (official()) {
   return `<div class="co-panel co-done" aria-live="polite">
    <p class="co-title">${ico('check')}<span>${K.issuedTitle}</span></p>
    <dl class="co-meta">
     <div><dt>${K.refLabel}</dt><dd><bdi dir="ltr" class="co-ref">${esc(S.cert.ref)}</bdi></dd></div>
     <div><dt>${K.issuedLabel}</dt><dd>${issuedOnHijri(S.cert.issuedAt)} · ${issuedOn(S.cert.issuedAt)}</dd></div>
    </dl>
    <div class="co-act">
     <button class="btn btn-gold" type="button" data-act="download">${ico('download')}<span>${K.download}</span></button>
     <a class="btn btn-ghost" href="verify.html?ref=${encodeURIComponent(S.cert.ref)}" target="_blank" rel="noopener">${ico('shield')}<span>${K.verify}</span></a>
    </div>
    <p class="err" id="co-err" role="alert"></p>
    <p class="hint">${K.lockedNote}</p>
   </div>`;
  }
  const pending = S.certState === 'pending';
  return `<form class="co-panel co-confirm" id="co-form" novalidate>
   <h2 class="co-h">${K.confirmTitle}</h2>
   <p class="co-text">${K.confirmText}</p>
   <p class="co-lbl">${K.confirmLabel}</p>
   <p class="co-name" id="co-name"></p>
   <label class="co-check"><input type="checkbox" id="co-ok"${pending ? ' checked' : ''}><span>${K.confirmCheck}</span></label>
   <p class="err" id="co-err" role="alert"></p>
   <button class="btn btn-gold btn-lg" type="submit" id="co-issue"${pending ? '' : ' disabled'}>${ico('award')}<span>${K.issue}</span></button>
  </form>`;
 }
 function certView() {
  const K = C.cert, X = O(), off = official(), locked = S.certState !== 'none';
  return `<section class="screen certs">
   <div class="cs-head">
    <div><p class="kicker">${ico('award')}${K.title}</p><h1 data-focus tabindex="-1">${off ? X.officialHeading : X.previewHeading}</h1></div>
    <div class="cs-tools">
     <button class="btn btn-ghost" type="button" data-act="back">${ico('prev')}<span>${K.back}</span></button>
     ${locked ? '' : `<button class="btn btn-ghost" type="button" data-act="edit" aria-expanded="false" aria-controls="ed">${ico('edit')}<span>${K.edit}</span></button>`}
     ${off ? '' : `<button class="btn btn-primary" type="button" data-act="print">${ico('print')}<span>${K.print}</span></button>`}
    </div>
   </div>
   <p class="note draft-note">${ico('shield')}<span>${off ? X.officialBanner : X.previewBanner}</span></p>
   <form class="ed" id="ed" hidden novalidate>
    <label for="ed-n">الاسم كما يظهر في الشهادة</label>
    <div class="ed-row"><input id="ed-n" type="text" maxlength="60" spellcheck="false" aria-describedby="ed-err"><button class="btn btn-primary" type="submit">حفظ</button></div>
    <p class="err" id="ed-err" role="alert"></p>
   </form>
   ${issuePanel()}
   <div class="cert-stage" id="pmStage"><div class="cert-scale" id="pmScale">${CERT.render(certState(), certContentFor(), Q)}</div></div>
   <div class="act"><button class="btn btn-link" type="button" data-act="restart">${ico('restart')}<span>${K.restart}</span></button></div>
  </section>`;
 }
 function fitStage() {
  const stage = $('#pmStage'), scale = $('#pmScale'); if (!stage || !scale) return;
  const sheet = scale.firstElementChild;
  const w = sheet.offsetWidth, h = sheet.offsetHeight;
  const k = Math.min(1, stage.clientWidth / w);
  scale.style.transform = `scale(${k})`;
  stage.style.height = Math.ceil(h * k) + 'px';
 }
 function saveBlob(blob, ref) {
  const url = URL.createObjectURL(blob), a = document.createElement('a');
  a.href = url; a.download = `certificate-${ref}.pdf`; a.rel = 'noopener';
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
 }
 function bindCert() {
  const sheet = view.querySelector('.cert');
  if (official()) { const d = sheet.querySelector('.draft'); if (d) d.remove(); sheet.dataset.official = 'true'; }
  const refit = () => { CERT.fit(sheet); fitStage(); };
  refit();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(refit);
  const nm = $('#co-name'); if (nm) nm.textContent = S.name;          // الاسم نصًا آمنًا
  const ok = $('#co-ok'), issueBtn = $('#co-issue');
  if (ok && issueBtn) ok.addEventListener('change', () => { issueBtn.disabled = !ok.checked; });
  const form = $('#co-form');
  if (form) form.addEventListener('submit', async e => {
   e.preventDefault();
   if (issueBtn.disabled || issueBtn.getAttribute('aria-busy') === 'true') return;
   if (!ok.checked) { $('#co-err').textContent = O().confirmCheck; return; }
   issueBtn.disabled = true; issueBtn.setAttribute('aria-busy', 'true');
   const label = issueBtn.querySelector('span'), was = label.textContent; label.textContent = O().issuing;
   $('#co-err').textContent = '';
   const r = await host.issue();
   if (r.moved) return;
   if (r.ok) { saveBlob(r.blob, r.ref); render({ focus: true }); return; }
   issueBtn.disabled = false; issueBtn.removeAttribute('aria-busy'); label.textContent = was;
   $('#co-err').textContent = r.msg;
   if (r.code === 'certificate_revoked' || r.code === 'not_completed') render({ keepScroll: true });
  });
  view.firstElementChild.addEventListener('click', async e => {
   const b = e.target.closest('button'); if (!b) return;
   const a = b.dataset.act;
   if (a === 'back') { S.stage = 'result'; save(); render(); }
   else if (a === 'print') { CERT.fit(sheet); window.print(); }
   else if (a === 'download') {
    if (b.getAttribute('aria-busy') === 'true') return;
    const cached = host.certFile(S.cert.ref);
    if (cached) { saveBlob(cached, S.cert.ref); return; }
    b.setAttribute('aria-busy', 'true'); b.disabled = true;
    const r = await host.issue();                      // إعادة التنزيل: الخادم يعيد الشهادة نفسها برقمها، دون إصدار جديد
    b.removeAttribute('aria-busy'); b.disabled = false;
    if (r.moved) return;
    if (r.ok) saveBlob(r.blob, r.ref); else $('#co-err').textContent = r.msg;
   }
   else if (a === 'edit') {
    const ed = $('#ed'), open = ed.hidden; ed.hidden = !open; b.setAttribute('aria-expanded', open);
    if (open) { const i = $('#ed-n'); i.value = S.name; i.focus(); }
   } else if (a === 'restart') {
    const K = C.cert;
    if (await confirmBox({ title: K.restartTitle, text: K.restartText, yes: K.restartYes, no: 'إلغاء' })) host.restart();   // [دمج] مسح الرحلة عبر المنصة
   }
  });
  const ed = $('#ed');
  if (ed) ed.addEventListener('submit', async e => {
   e.preventDefault();
   const btn = $('#ed button[type=submit]'); if (btn.disabled) return;
   const n = cleanName($('#ed-n').value), err = nameError(n);
   $('#ed-err').textContent = err; if (err) return;
   if (n !== S.name) {                                      // [ربط] الاسم يُحفظ في الخادم أولًا
    btn.disabled = true; btn.setAttribute('aria-busy', 'true');
    const r = await host.rename(n);
    if (r.moved) return;
    btn.disabled = false; btn.removeAttribute('aria-busy');
    if (!r.ok) { $('#ed-err').textContent = r.msg; return; }
   }
   CERT.setName(sheet, S.name); refit(); host.bar();
   if (nm) nm.textContent = S.name;
   $('#ed').hidden = true; view.querySelector('[data-act=edit]').setAttribute('aria-expanded', 'false');
  });
 }

 let rz; window.addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(fitStage, 80); });
 window.addEventListener('beforeprint', () => { const s = view && view.querySelector('.cert'); if (s) CERT.fit(s); });

 /* [دمج] واجهة المكوّن: تعيد HTML الشاشة وتربط أحداثها */
 SL.measure = {
  view(screen, state, hostApi, root) {
   S = state; host = hostApi; view = root;
   return screen === 'pre' || screen === 'post' ? quizView(screen) : screen === 'result' ? resultView() : certView();
  },
  bind(screen) {
   if (screen === 'pre' || screen === 'post') bindQuiz(screen);
   else if (screen === 'result') bindResult();
   else if (screen === 'cert') bindCert();
  },
  diffPoints, pct
 };
})(window.SL = window.SL || {});
