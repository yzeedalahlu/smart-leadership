/* القيادة الذكية: منطق الكتيب (V3 · المرحلة الخامسة: الإخراج النهائي).
   المحتوى (apps و roles و ready و cover و about و PE و LIB_UI و REFS_PAGE و closing) في content.js،
   وبيانات المكتبة (LIBRARY) في prompt-library.js مستخرجة حرفيًا من ملف Word.
   التخزين المحلي يحفظ تفضيلات الاستخدام فقط: الفئة المختارة وحجم الخط. */
(function () {
'use strict';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const ico = (n, c = '') => `<svg class="ico ${c}" aria-hidden="true" focusable="false"><use href="#i-${n}"/></svg>`;

// أيقونة لكل تطبيق بحسب ترتيبه في المصفوفة، وأيقونة لكل فئة
const APP_ICON = ['copilot', 'flow', 'list', 'book', 'board', 'notebook'];
const ROLE_ICON = { prin: 'star8', admin: 'admin', teach: 'teacher', stud: 'student', all: 'layers' };
const ROLE_ORDER = ['prin', 'admin', 'teach', 'stud', 'all'];
const KIND_ICON = { cover: 'star8', about: 'about', role: 'target', guide: 'wand', lib: 'library', refs: 'book', closing: 'star8' };
const KIND_SUB = { cover: 'Smart Leadership', about: 'About the Initiative', role: 'Choose your role', guide: 'Prompt Engineering', lib: 'Smart Prompt Library', refs: 'Official references', closing: 'Closing word' };
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- التفضيلات (الفئة فقط؛ حجم الخط بمفتاح مستقل) ---------- */
const KEY = 'smart-leadership';
let st = { role: 'all' };
try {
  const old = JSON.parse(localStorage.getItem(KEY)) || {};
  if (typeof old.role === 'string') st.role = old.role;
  // تنظيف آمن: حقول الإنجاز القديمة (done و right) تُهمل وتُحذف من مفتاح هذا المشروع وحده
  if ('done' in old || 'right' in old) localStorage.setItem(KEY, JSON.stringify(st));
} catch (e) {}
if (st.role !== 'all' && !roles[st.role]) st.role = 'all';
const save = () => { try { localStorage.setItem(KEY, JSON.stringify({ role: st.role })); } catch (e) {} };

/* ---------- عناصر مساعدة ---------- */
const book = $('#book'), body = document.body;
const pages = [];
function screen(html, cls, props) {
  const s = document.createElement('section');
  s.className = 'screen ' + cls;
  Object.assign(s.dataset, props);
  s.innerHTML = html;
  book.append(s); pages.push(s);
  return s;
}
const li = x => `<ul>${x.map(t => `<li>${t}</li>`).join('')}</ul>`;
const copyBox = t => `<div class="prompt">${ico('wand', 'pi')}<span class="ptext">${t}</span><button type="button" class="btn mini" data-copy>${ico('copy')}<span class="lbl">نسخ البرومبت</span></button></div>`;

/* كوكبة التطبيقات الستة: نقطة لكل تطبيق حول نجمة ثمانية (هوية الغلاف الأصلية) */
function art(uid, mode) {
  const R = 150;
  const pts = apps.map((a, k) => { const t = (-90 + k * 60) * Math.PI / 180; return [200 + R * Math.cos(t), 200 + R * Math.sin(t)]; });
  const lines = pts.map(([x, y]) => `<line x1="200" y1="200" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}"/>`).join('');
  const nodes = pts.map(([x, y], k) => {
    const X = x.toFixed(1), Y = y.toFixed(1);
    return `<g class="cn" style="--d:${(k * 0.55).toFixed(2)}s">
      <circle class="cn-track" cx="${X}" cy="${Y}" r="37"/>
      <circle class="cn-bg" cx="${X}" cy="${Y}" r="30"/>
      <svg class="cn-i" x="${(x - 15).toFixed(1)}" y="${(y - 15).toFixed(1)}" width="30" height="30" aria-hidden="true"><use href="#i-${APP_ICON[k]}"/></svg>
    </g>`;
  }).join('');
  return `<svg class="const ${mode}" viewBox="0 0 400 400" aria-hidden="true" focusable="false">
    <defs><radialGradient id="glow-${uid}"><stop offset="0" stop-color="#2A9D95" stop-opacity=".2"/><stop offset="1" stop-color="#2A9D95" stop-opacity="0"/></radialGradient></defs>
    <circle cx="200" cy="200" r="196" fill="url(#glow-${uid})"/>
    <circle class="orbit" cx="200" cy="200" r="192"/>
    <circle class="orbit2" cx="200" cy="200" r="104"/>
    <g class="lines">${lines}</g>
    ${nodes}
    <circle class="core" cx="200" cy="200" r="66"/>
    <svg class="core-i" x="156" y="156" width="88" height="88"><use href="#i-star8"/></svg>
    <circle cx="200" cy="200" r="7" fill="#fff"/>
  </svg>`;
}

/* ---------- الغلاف ---------- */
const st8 = `<svg class="orn" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><use href="#i-star8"/></svg>`;
screen(`<div class="cover-grid">
  <div class="cover-top">
   <img class="moe" src="assets/moe-logo.svg" alt="${cover.logoAlt}" width="541" height="411" decoding="async">
   <p class="school">${cover.school}</p>
  </div>
  <div class="cover-copy">
   <h1>${cover.title}<span class="en">${cover.titleEn}</span></h1>
   <h3>${cover.desc}</h3>
   <p class="lead">${cover.lead}</p>
   <div class="name">
    <p class="name-k">${st8}<span>${cover.creditLabel}</span>${st8}</p>
    <p class="name-r">${cover.creditRole}</p>
    <strong>${cover.creditName}</strong>
   </div>
   <button class="cta" type="button" data-goto="about"><span>${cover.cta}</span>${ico('next')}</button>
   <p class="tagline">${cover.tagline}</p>
  </div>
  <div class="cover-art">${art('cover', 'cover')}</div>
 </div>`, 'cover', { kind: 'cover', title: cover.title });

/* ---------- عن المبادرة (V3) ---------- */
const rv = (n) => ` rv" style="--i:${n}`;
const aboutPage = screen(`<header class="sec-head ab-head"><h2>${about.title}<span class="en">${about.titleEn}</span></h2></header>
 <section class="ab-intro" aria-label="تعريف بالمبادرة">
  <div class="ab-hero${rv(0)}"><p>${about.intro[0]}</p></div>
  <div class="ab-pair">${about.intro.slice(1).map((t, n) => `<article class="ab-card${rv(n + 1)}"><span class="ab-ic">${ico(about.introIcons[n + 1])}</span><h3 class="ab-tag">${about.introTags[n + 1]}</h3><p>${t}</p></article>`).join('')}</div>
 </section>
 <section class="ab-vision${rv(1)}" aria-labelledby="ab-vision-h">
  <span class="ab-vision-orn" aria-hidden="true">${ico('star8')}</span>
  <div><h3 id="ab-vision-h">رؤية المبادرة<span class="en">Vision</span></h3><p>${about.vision}</p></div>
 </section>
 <section class="blk" aria-labelledby="ab-goals-h">
  <header class="sec-head sub"><h3 id="ab-goals-h">أهداف المبادرة<span class="en">Objectives</span></h3></header>
  <ol class="ab-goals">${about.goals.map((g, n) => `<li class="ab-goal${rv(n)}"><span class="ab-gi">${ico(g.i)}</span><span class="ab-gn" aria-hidden="true">${n + 1}</span><h4>${g.t}</h4><p>${g.d}</p></li>`).join('')}</ol>
 </section>
 <section class="blk" aria-labelledby="ab-apps-h">
  <header class="sec-head sub"><h3 id="ab-apps-h">${about.appsTitle}<span class="en">Six applications</span></h3></header>
  <ul class="ab-apps">${about.apps.map((x, n) => `<li class="ab-app${rv(n)}"><span class="app-badge sm">${ico(APP_ICON[n])}</span><div><h4><bdi>${x.en}</bdi></h4><p>${x.d}</p><span class="who">${apps[n].r.map(r => `<em>${roles[r]}</em>`).join('')}</span></div></li>`).join('')}</ul>
  <p class="ab-note">${ico('about')}<span>${about.appsNote}</span></p>
 </section>
 <section class="blk" aria-labelledby="ab-roles-h">
  <header class="sec-head sub"><h3 id="ab-roles-h">${about.rolesTitle}<span class="en">Who it serves</span></h3><p>${about.rolesLead}</p></header>
  <ul class="ab-roles">${about.roles.map((x, n) => `<li class="ab-role${rv(n)}"><span class="role-ic">${ico(ROLE_ICON[x.k])}</span><h4>${x.t}</h4><p>${x.d}</p><span class="ab-rapps">${apps.filter(a => a.r.includes(x.k)).map(a => `<bdi>${a.n}</bdi>`).join('')}</span></li>`).join('')}</ul>
 </section>
 <section class="blk ab-guide" aria-labelledby="ab-guide-h">
  <header class="sec-head sub"><h3 id="ab-guide-h">${about.guideTitle}<span class="en">How to explore</span></h3></header>
  <ol class="ab-steps">${about.guide.map((x, n) => `<li class="${rv(n)}"><span class="ab-si">${ico(x.i)}</span><div><h4>${x.t}</h4><p>${x.d}</p></div></li>`).join('')}</ol>
  <p class="ab-quote${rv(2)}">${ico('bulb')}<span>«${about.guideNote}»</span></p>
 </section>
 <footer class="ab-foot">
  <p class="ab-credit"><span>${cover.creditLabel}</span> <strong>${cover.creditRole}: ${cover.creditName}</strong></p>
  <button class="btn solid" type="button" data-goto="pick"><span>${about.next}</span>${ico('next')}</button>
 </footer>`, 'about', { kind: 'about', title: about.title });

/* ---------- الترحيب واختيار الفئة والفهرس ---------- */
screen(`<div class="welcome">
  <p class="w-line">نحو قيادة مدرسية مبتكرة، وإدارة أكثر كفاءة، وتعليم أكثر ذكاءً</p>
  <p class="w-sub">مبادرة للتمكين الرقمي وتوظيف التقنيات الذكية في البيئة المدرسية</p>
 </div>
 <header class="sec-head"><h2>من أنتِ؟<span class="en">Choose your role</span></h2><p>اختاري فئتكِ لتظهر التطبيقات والمسارات المرتبطة بها.</p></header>
 <div class="roles" role="group" aria-label="الفئات">${ROLE_ORDER.map(r => {
   const n = r === 'all' ? apps.length : apps.filter(a => a.r.includes(r)).length;
   return `<button type="button" class="role" data-role="${r}" aria-pressed="false"><span class="role-ic">${ico(ROLE_ICON[r])}</span><strong>${r === 'all' ? 'الكل' : roles[r]}</strong><small>${n} تطبيقات</small><span class="tick">${ico('check')}</span></button>`;
 }).join('')}</div>
 <p class="role-note" id="roleNote" aria-live="polite"></p>
 <header class="sec-head sub"><h3>الفهرس<span class="en">Contents</span></h3></header>
 <ol class="route big" id="toc"></ol>`, 'pick', { kind: 'role', title: 'من أنتِ؟' });
const pickPage = pages[pages.length - 1];

/* ---------- صفحات التطبيقات الستة (المرحلة الثالثة: ستة تبويبات ومحتوى بحسب الفئة) ---------- */
const TAB_LABELS = ['عن التطبيق', 'كيف أستفيد؟', 'دليل الاستخدام', 'تطبيقات عملية', 'الاستخدام الآمن', 'اختبري معرفتك'];
const TAB_ICONS = ['about', 'target', 'guide', 'wand', 'shield', 'quiz'];
const QUIZ_LEAD = 'أسئلة تفاعلية تساعدكِ على تعزيز فهمكِ للتطبيق والتعرف على الاستخدام الصحيح له.';
const PATH = { prin: 'مسار المديرة', admin: 'مسار الإدارية', teach: 'مسار المعلمة', stud: 'مسار الطالبة' };
const forAttr = who => ` data-for="${[].concat(who).join(' ')}"`;
const chips = who => `<span class="who">${[].concat(who).map(r => `<em>${roles[r]}</em>`).join('')}</span>`;
const quizItem = (k, x, n, total) => `<div class="qz" data-qz="${k}-${n}">
     <h4 class="qz-q" id="qz-${k}-${n}">${total > 1 ? `<span class="qz-n">السؤال ${n + 1}</span>` : ''}${x.q}</h4>
     <div class="opts" role="group" aria-labelledby="qz-${k}-${n}">${x.a.map((t, j) => `<button type="button" class="opt" data-ans="${j}"><span class="lt" aria-hidden="true">${'أبجدهو'[j]}</span><span class="ot">${t}</span><span class="otag" aria-hidden="true"></span><span class="oi" aria-hidden="true">${ico('check', 'oi-ok')}${ico('close', 'oi-no')}</span></button>`).join('')}</div>
     <div class="fb" role="status" aria-live="polite"></div>
     <div class="qz-actions"><button type="button" class="btn mini" data-reveal hidden>${ico('bulb')}<span>إظهار الإجابة الصحيحة</span></button><button type="button" class="btn mini ghost" data-retry hidden>${ico('prev')}<span>إعادة المحاولة</span></button></div>
    </div>`;

/* رسوم توضيحية مبنية بـ HTML وCSS (ليست صورًا لواجهات التطبيقات) */
function visual(v) {
  if (!v) return '';
  const head = `<figcaption class="vis-h">${ico('star8')}<span><b>${v.title}</b>${v.sub ? `<small>${v.sub}</small>` : ''}</span></figcaption>`;
  const note = v.note ? `<p class="vis-note">${ico('about')}<span>${v.note}</span></p>` : '';
  if (v.type === 'flow') return `<figure class="vis vflow">${head}<ol class="vf">${v.steps.map(x => `<li><span class="vf-n" aria-hidden="true"></span><b>${x.t}</b><small>${x.d}</small></li>`).join('')}</ol>${note}</figure>`;
  if (v.type === 'table') {
    const st = { 'مكتمل': 'ok', 'جارٍ': 'on', 'متأخر': 'late', 'لم يبدأ': 'new' };
    return `<figure class="vis vtable">${head}<div class="vt-wrap" tabindex="0" role="region" aria-label="${v.title}"><table><thead><tr>${v.cols.map(c => `<th scope="col">${c}</th>`).join('')}</tr></thead><tbody>${v.rows.map(r => `<tr>${r.map((c, n) => n === v.status ? `<td><span class="st st-${st[c] || 'new'}">${c}</span></td>` : `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>${note}</figure>`;
  }
  if (v.type === 'board') return `<figure class="vis vboard">${head}<div class="vb" role="list">${v.cols.map((c, n) => `<div class="vb-col vb-${n}" role="listitem"><h5>${c.t}</h5><ul>${c.notes.map(t => `<li>${t}</li>`).join('')}</ul></div>`).join('')}</div>${note}</figure>`;
  if (v.type === 'sections') return `<figure class="vis vsec">${head}<ul class="vs-grid">${v.items.map(x => `<li><h5>${x.t}<span class="en">${x.en}</span></h5><p><span class="vs-who">${ico('teacher')}المعلمة</span>${x.teach}</p><p><span class="vs-who">${ico('student')}الطالبة</span>${x.stud}</p></li>`).join('')}</ul>${note}</figure>`;
  return '';
}
const listBlock = (icon, title, items) => items && items.length ? `<section class="sf-card"><h4>${ico(icon)}${title}</h4><ul>${items.map(t => `<li>${t}</li>`).join('')}</ul></section>` : '';

function aboutPanel(a) {
  const ab = a.about;
  return `<p class="kind">${ico(a.kind.includes('الذكاء') ? 'spark' : 'layers')}<span>${a.kind}</span></p>
   <div class="intro">${ab.intro.map(t => `<p>${t}</p>`).join('')}</div>
   <p class="goal">${ico('target')}<span><strong>الهدف الأساسي:</strong> ${ab.goal}</span></p>
   ${a.terms ? `<h3 class="ph">مفاهيم أساسية</h3><dl class="terms">${a.terms.map(x => `<div><dt>${x.t}<span class="en">${x.en}</span></dt><dd>${x.d}</dd></div>`).join('')}</dl>` : ''}
   ${a.vis && a.vis.at === 'about' ? visual(a.vis) : ''}
   <h3 class="ph">أهم الخصائص والإمكانات</h3>
   <ul class="fgrid">${ab.feat.map(f => `<li><b>${f.t}</b><span>${f.d}</span></li>`).join('')}</ul>
   ${a.path ? `<section class="rpath"><h4>${ico('book')}${a.path.title}</h4><p>${a.path.intro}</p><ol>${a.path.steps.map(t => `<li>${t}</li>`).join('')}</ol><p class="rpath-n">${ico('about')}<span>${a.path.note}</span></p></section>` : ''}
   <section class="req"><h4>${ico('about')}المتطلبات والحدود</h4><ul>${ab.req.map(t => `<li>${t}</li>`).join('')}</ul></section>
   <details class="refs"><summary>${ico('book')}المراجع الرسمية</summary><ul>${a.refs.map(r => `<li><a href="${r.url}" target="_blank" rel="noopener"><bdi>${r.t}</bdi>${ico('ext')}</a><span class="lang ${r.lang}">${r.lang === 'ar' ? 'بالعربية' : 'بالإنجليزية'}</span></li>`).join('')}</ul><p>تاريخ الاطلاع: ${REFS_DATE}</p></details>`;
}
function howPanel(a) {
  return `<h3>كيف أستفيد؟</h3><p class="panel-lead">استخدامات عملية بحسب الفئة، وما يضيفه كل استخدام.</p>
   ${a.r.map(r => `<section class="how"${forAttr(r)}><h4 class="path"><span class="role-ic">${ico(ROLE_ICON[r])}</span>${roles[r]}</h4>
    <ul class="uses">${a.how[r].map(x => `<li><p>${x.t}</p><p class="val">${ico('spark')}<span><strong>القيمة:</strong> ${x.v}</span></p></li>`).join('')}</ul></section>`).join('')}`;
}
function guidePanel(a) {
  return `<h3>دليل الاستخدام</h3><p class="panel-lead">تعرّفي على الخطوات الأساسية لاستخدام التطبيق والاستفادة من إمكاناته.</p>
   ${a.guide.map(g => `<section class="gpath"${g.for ? forAttr(g.for) : ''}>${g.for ? `<h4 class="path"><span class="role-ic">${ico(ROLE_ICON[g.for])}</span>${PATH[g.for]}</h4>` : ''}
    <ol class="usage">${g.steps.map(x => `<li><span class="u-n" aria-hidden="true"></span><div class="u-t"><b>${x.t}</b><span>${x.d}</span>${x.res ? `<small class="u-res">${ico('check')}<span>${x.res}</span></small>` : ''}</div></li>`).join('')}</ol></section>`).join('')}`;
}
function casesPanel(a) {
  return `<h3>تطبيقات عملية</h3><p class="panel-lead">سيناريوهات واقعية من البيئة المدرسية، ببيانات افتراضية.</p>
   ${a.vis && a.vis.at === 'cases' ? visual(a.vis) : ''}
   <div class="cases">${a.cases.map(c => `<article class="case"${forAttr(c.who)}>
     <header><h4>${c.t}</h4>${chips(c.who)}</header>
     <p class="c-goal"><strong>الهدف:</strong> ${c.goal}</p>
     <p class="c-k">طريقة التنفيذ</p><ol class="c-how">${c.how.map(t => `<li>${t}</li>`).join('')}</ol>
     <p class="c-res">${ico('check')}<span><strong>النتيجة المتوقعة:</strong> ${c.res}</span></p>
     ${c.p ? `<details class="c-p"><summary>${ico('wand')}برومبت مقترح</summary>${copyBox(c.p)}${c.pNote ? `<p class="p-note">${c.pNote}</p>` : ''}</details>` : ''}
    </article>`).join('')}</div>`;
}
function safePanel(a) {
  const f = a.safe;
  return `<h3>الاستخدام الآمن</h3><p class="panel-lead">الخصوصية والصلاحيات وأفضل الممارسات، وحدود الاعتماد على التطبيق.</p>
   <div class="sf-grid">${listBlock('shield', 'الخصوصية', f.privacy)}${listBlock('layers', 'الصلاحيات والمشاركة', f.share)}${listBlock('bulb', 'أفضل الممارسات', f.best)}${listBlock('about', 'حدود الاعتماد على التطبيق', f.limits)}</div>
   <h4 class="ph4">الأخطاء الشائعة وكيفية تجنبها</h4>
   <div class="mist">${f.mistakes.map(x => `<details><summary>${x.m}</summary><p>${ico('check')}<span>${x.fix}</span></p></details>`).join('')}</div>`;
}
function sidePanel(a) {
  const vid = a.video ? `<div class="qrc"><a class="code" href="${a.video}" target="_blank" rel="noopener" aria-label="شاهدي فيديو شرح ${a.n}"></a><div class="qrc-t"><p>امسحي الرمز أو اضغطي الزر لمشاهدة الشرح</p><a class="btn solid" href="${a.video}" target="_blank" rel="noopener"><span>مشاهدة فيديو الشرح</span>${ico('ext')}</a></div></div>`
    : `<div class="vid-soon">${ico('video')}<p>سيُضاف فيديو الشرح قريبًا</p></div>`;
  return `<div class="open-app"><a class="btn solid" href="${a.url}" target="_blank" rel="noopener"><span>فتح التطبيق</span>${ico('ext')}</a><small>يفتح الموقع الرسمي للتطبيق في نافذة جديدة</small></div>
    <section class="vid" aria-labelledby="vid-h-${a.n.replace(/\W/g, '')}"><h3 id="vid-h-${a.n.replace(/\W/g, '')}">${ico('video')}شرح التطبيق بالفيديو</h3>${vid}</section>
    <div class="tip">${ico('bulb')}<p><strong>نصيحة:</strong> ${a.tip}</p></div>`;
}
const PANELS = [aboutPanel, howPanel, guidePanel, casesPanel, safePanel,
  (a, k) => `<h3>اختبري معرفتك</h3><p class="panel-lead">${QUIZ_LEAD}</p>${a.quiz.map((x, n) => quizItem(k, x, n, a.quiz.length)).join('')}`];

apps.forEach((a, k) => {
  const s = screen(`
  <header class="app-head">
   <div class="app-badge">${ico(APP_ICON[k])}</div>
   <div class="app-ttl">
    <p class="eyebrow"><span data-eyebrow></span>${chips(a.r)}</p>
    <h2><bdi>${a.n}</bdi><span class="en">${a.en}</span></h2>
   </div>
  </header>
  <p class="what">${a.what}</p>
  <div class="app-grid">
   <div class="app-main">
    <div class="tabs" role="tablist" aria-label="أقسام الصفحة">${TAB_LABELS.map((t, j) => `<button type="button" role="tab" id="tab-${k}-${j}" aria-controls="panel-${k}-${j}" aria-selected="${j === 0}" tabindex="${j === 0 ? 0 : -1}" data-tab="${j}">${ico(TAB_ICONS[j])}<span>${t}</span></button>`).join('')}</div>
    ${PANELS.map((f, j) => `<div class="panel${j === 0 ? ' on' : ''}" role="tabpanel" id="panel-${k}-${j}" aria-labelledby="tab-${k}-${j}" data-panel="${j}" tabindex="0">${f(a, k)}</div>`).join('')}
   </div>
   <aside class="app-side" aria-label="روابط ${a.n}">${sidePanel(a)}</aside>
  </div>`, 'app', { kind: 'app', app: k, title: a.n, toc: '1' });
  const box = $('.code', s);
  if (box) {
    if (window.QRCode) new QRCode(box, { text: a.video, width: 120, height: 120, colorDark: '#0B3A42', colorLight: '#ffffff' });
    else { const q = box.closest('.qrc'); box.remove(); $('.qrc-t p', q).textContent = 'اضغطي الزر لمشاهدة فيديو الشرح.'; }
    box.removeAttribute('title');
  }
});

/* ---------- هندسة البرومبت (المرحلة الخامسة: صيغة مركزة في سبعة أقسام) ---------- */
const esc = t => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const PART = Object.fromEntries(PE.parts.map(x => [x.k, x]));
const badges = list => `<p class="badges">${list.map((t, n) => `<span class="badge${n === 0 ? ' gold' : ''}">${n === 0 ? ico('star8') : ''}${t}</span>`).join('')}</p>`;
const PE_SECTIONS = ['البرومبت وهندسته', 'مكونات البرومبت الاحترافي', 'خطوات الكتابة والتحسين', 'أمثلة قبل التحسين وبعده', 'أخطاء شائعة عند كتابة البرومبت', 'التحقق والاستخدام المسؤول', 'اختبري معرفتك'];
const peSec = (n, en, html, cls = '') => `<section class="pe-sec ${cls}" id="pe-${n}" aria-labelledby="pe-${n}-h">
  <header class="pe-h"><span class="pe-n" aria-hidden="true">${String(n).padStart(2, '0')}</span><h3 id="pe-${n}-h">${PE_SECTIONS[n - 1]}<span class="en">${en}</span></h3></header>${html}</section>`;
const ptag = k => `<span class="ptag pt-${k}">${PART[k].t}</span>`;
const examplesByRole = Object.keys(roles).map(r => `<div class="ex-role"${forAttr(r)}>
   <h4 class="path"><span class="role-ic">${ico(ROLE_ICON[r])}</span>${roles[r]}</h4>
   ${PE.examples.filter(x => x.for === r).map(x => `<article class="ex">
    <header><h5>${x.t}</h5><p><strong>الهدف:</strong> ${x.goal}</p></header>
    <div class="ex-cmp">
     <div class="ex-before"><p class="ex-k">${ico('close')}قبل التحسين</p><p class="ex-p">«${x.before}»</p></div>
     <div class="ex-after"><p class="ex-k">${ico('check')}بعد التحسين</p>${copyBox(x.after)}</div>
    </div>
    <details class="ex-why"><summary>لماذا هو أفضل؟<span class="ptags">${x.added.map(ptag).join('')}</span></summary><ul>${x.why.map(t => `<li>${t}</li>`).join('')}</ul></details>
   </article>`).join('')}
   ${r === 'stud' ? `<p class="ex-note">${ico('shield')}<span>${PE.studNote}</span></p>` : ''}
   <details class="ex-ready"><summary>${ico('wand')}برومبت جاهز للتجربة</summary>${copyBox(ready[r])}</details>
  </div>`).join('');

const guide = screen(`<header class="sec-head"><h2>${PE.title}<span class="en">${PE.en}</span></h2>${badges(PE.badges)}<p>${PE.lead}</p></header>
 <nav class="pe-nav" aria-label="أقسام صفحة هندسة البرومبت"><ol>${PE_SECTIONS.map((t, n) => `<li><button type="button" data-jump="pe-${n + 1}"><span aria-hidden="true">${n + 1}</span>${t}</button></li>`).join('')}</ol></nav>
 ${peSec(1, 'Prompts & prompt engineering', `<div class="pe-defs">
   <div class="pe-def"><p class="pe-dk">ما البرومبت؟</p><p>${PE.what.def}</p><p class="pe-eg"><span>مثال</span>«${PE.what.ex}»</p></div>
   <div class="pe-def alt"><p class="pe-dk">ما هندسة البرومبت؟</p><p>${PE.eng.def}</p></div></div>
  <p class="ex-k2">ما الذي يؤثر في جودة النتيجة؟</p><ul class="pe-factors">${PE.eng.factors.map(f => `<li><b>${f.t}</b><span>${f.d}</span></li>`).join('')}</ul>
  <p class="pe-caution">${ico('about')}<span>${PE.why.caution}</span></p>`)}
 ${peSec(2, 'Six elements', `<figure class="hub" aria-label="العناصر الستة للبرومبت الاحترافي">
   <div class="hub-core" aria-hidden="true">${ico('star8')}<b>برومبت احترافي</b></div>
   <ol class="hub-items">${PE.parts.map((x, n) => `<li class="pt-${x.k}"><span class="hub-i" aria-hidden="true">${n + 1}</span><b>${x.t}<span class="en">${x.en}</span></b><small>${x.q}</small></li>`).join('')}</ol>
  </figure>
  <p class="pe-note">${ico('bulb')}<span>${PE.partsNote}</span></p>
  <div class="anatomy"><p class="ex-k2">مثال: كل لون يمثل عنصرًا من العناصر الستة</p>
   <p class="ana-text">${PE.sample.map(x => `<span class="seg pt-${x.k}"><span class="seg-l">${PART[x.k].t}</span>${x.t}</span>`).join(' ')}</p>
   ${copyBox(PE.sample.map(x => x.t).join(' '))}</div>`)}
 ${peSec(3, 'Write & refine', `<ol class="usage pe-steps">${PE.steps.map(x => `<li><span class="u-n" aria-hidden="true"></span><div class="u-t"><b>${x.t}</b><span>${x.d}</span></div></li>`).join('')}</ol>
  <figure class="cycle"><figcaption>${ico('bulb')}<span>${PE.stepsNote}</span></figcaption>
   <ol aria-label="دورة تحسين البرومبت">${PE.cycle.map((t, n) => `<li><span aria-hidden="true">${n + 1}</span>${t}</li>`).join('')}</ol>
   <p class="cycle-back">${ico('prev')}<span>ثم تبدأ الدورة من جديد حتى تصل النتيجة إلى الهدف.</span></p></figure>
  <details class="pe-more"><summary>${ico('wand')}مثال على التحسين التدريجي</summary>
   <p class="panel-lead">${PE.iterate.intro}</p><ol class="iter">${PE.iterate.rounds.map(x => `<li><p class="it-t">${x.t}</p><p class="it-p">«${x.p}»</p><p class="it-r">${ico('next')}<span>${x.r}</span></p></li>`).join('')}</ol>
   <ul class="fast">${PE.iterate.tips.map(t => `<li>${t}</li>`).join('')}</ul></details>`)}
 ${peSec(4, 'Before & after', `<p class="panel-lead">تظهر الأمثلة بحسب الفئة المختارة، وعند اختيار «الكل» تظهر أمثلة الفئات جميعها.</p>${examplesByRole}`)}
 ${peSec(5, 'Common mistakes', `<ul class="mk">${PE.mistakes.map(x => `<li><p class="mk-m">${ico('close')}<span>${x.m}</span></p><p class="mk-f">${ico('check')}<span>${x.fix}</span></p></li>`).join('')}</ul>`)}
 ${peSec(6, 'Check & use responsibly', `<div class="pe-two">
   <section class="pe-col"><h4>${ico('check')}قبل الاعتماد على النتيجة</h4><ul class="verify">${PE.verify.map(x => `<li><b>${x.t}</b><span>${x.d}</span></li>`).join('')}</ul></section>
   <section class="pe-col"><h4>${ico('shield')}الاستخدام الآمن والمسؤول</h4><ul class="pe-safe">${PE.safe.map(x => `<li>${ico(x.i)}<div><b>${x.t}</b><span>${x.d}</span></div></li>`).join('')}</ul></section></div>`)}
 ${peSec(7, 'Optional questions', `<p class="panel-lead">${QUIZ_LEAD}</p>${PE.quiz.map((x, n) => quizItem('pe', x, n, PE.quiz.length)).join('')}`, 'pe-quiz')}
 <aside class="pe-lib" data-for="teach" aria-label="${PE.lib.t}"><span class="badge gold">${ico('star8')}${PE.lib.badge}</span>${ico('library')}<div><b>${PE.lib.t}</b><p>${PE.lib.d}</p></div><button type="button" class="btn solid" data-goto="lib"><span>${PE.lib.btn}</span>${ico('next')}</button></aside>
 <p class="pe-note" data-for="prin admin stud">${ico('about')}<span>${PE.libOther}</span></p>`,
 'guide', { kind: 'guide', title: PE.title, toc: '1' });

/* ---------- مكتبتي الذكية للبرومبتات التعليمية (المرحلة الرابعة) ---------- */
const L = LIBRARY, LM = L.meta, LS = L.source;
const CAT = Object.fromEntries(L.cats.map(c => [c.id, c]));
const bullet = t => t.replace(/^•\s*/, '');
// تطبيع للبحث فقط (التشكيل والتطويل وأشكال الألف والياء والتاء المربوطة والأرقام والمسافات)؛ النص المعروض والمنسوخ لا يتغير
const norm = t => String(t).replace(/[ؐ-ًؚ-ٰٟۖ-ۭـ]/g, '')
  .replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي')
  .replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d))
  .toLowerCase().replace(/\s+/g, ' ').trim();
const plGuide = x => {
  const g = [];
  const named = x.fields.filter(f => f !== '[..]');
  if (x.fields.includes('[..]')) g.push('استبدلي كل <code>[..]</code> بالمعلومة المطلوبة في موضعها، مثل عنوان الدرس أو الوحدة أو الصفحات أو الزمن.');
  if (named.length) g.push(`خصصي الحقول بين الأقواس بما يناسب درسكِ: ${named.map(f => `<code>${esc(f)}</code>`).join(' ')}`);
  if (!x.fields.length) g.push('لا يتضمن النص حقولًا بين أقواس؛ حددي الدرس أو النص المقصود عند استخدامه.');
  x.attach.forEach(a => g.push(LIB_UI.attach[a]));
  return `<div class="pl-guide"><p class="pl-gh">${ico('bulb')}إرشادات التخصيص <small>(ليست جزءًا من النص الأصلي، ولا تُنسخ معه)</small></p><ul>${g.map(t => `<li>${t}</li>`).join('')}</ul></div>`;
};
const plItem = x => `<details class="pl" id="pl-${x.id}" data-pid="${x.id}" data-cat="${x.cat}">
  <summary><span class="pl-no" aria-hidden="true">${x.no}</span><span class="pl-h"><b><span class="sr">البرومبت رقم ${x.n}: </span>${esc(x.title)}</b><small>الغرض: ${esc(x.purpose)}</small></span><span class="pl-cat">${CAT[x.cat].title}</span></summary>
  <div class="pl-body">
   <p class="pl-lbl">نص البرومبت كما ورد في المكتبة</p>
   <div class="prompt lib">${ico('wand', 'pi')}<span class="ptext">${esc(x.text)}</span><button type="button" class="btn mini" data-copy>${ico('copy')}<span class="lbl">نسخ البرومبت</span></button></div>
   <p class="pl-check">${ico('check')}<span><strong>تحقق من جودة الناتج:</strong> ${esc(x.check)}</span></p>
   ${plGuide(x)}
  </div></details>`;
const nPrompts = c => c.to - c.from + 1;
const lib = screen(`<header class="lib-head">
  <span class="lib-ic" aria-hidden="true">${ico('library')}</span>
  <div class="lib-tt"><h2>${LM.title1} ${LM.title2}<span class="en">Smart Prompt Library</span></h2>
   <p class="lib-sub">${LS.prep[1][1]}</p>${badges(LIB_UI.badges)}
   <p class="lib-by"><span>${LM.presenterLabel}</span><strong>${LM.presenter}</strong></p></div>
  <dl class="lib-stats"><div><dd>${L.prompts.length}</dd><dt>برومبتًا</dt></div><div><dd>${L.cats.length}</dd><dt>تصنيفات</dt></div></dl>
 </header>
 <p class="lib-intro">${LIB_UI.intro}</p>
 <ul class="lib-facts">${LIB_UI.facts.map(t => `<li>${ico('check')}<span>${t}</span></li>`).join('')}</ul>
 <section class="blk lib-how" aria-labelledby="lib-how-h"><header class="sec-head sub"><h3 id="lib-how-h">كيف تستخدمين المكتبة؟<span class="en">How to use</span></h3></header>
  <ol class="lh">${LIB_UI.how.map(t => `<li>${t}</li>`).join('')}</ol>
  <p class="pe-note">${ico('book')}<span>${LIB_UI.howNote}</span></p>
  <details class="lib-src"><summary>${ico('book')}<span>من مقدمة المكتبة الأصلية: ${LS.aboutTitle}، و${LS.usageTitle}، والبيانات المقترح تجهيزها</span></summary>
   <div class="src-body"><p class="src-cap">نصوص من ملف المكتبة كما وردت</p>
    <h4>${LS.aboutTitle}</h4>${LS.about.map(t => `<p>${esc(t)}</p>`).join('')}
    <h4>${LS.usageTitle}</h4><ul>${LS.usage.map(t => `<li>${esc(bullet(t))}</li>`).join('')}</ul>
    <h4>${LS.prepTitle}</h4><div class="vt-wrap" tabindex="0" role="region" aria-label="${LS.prepTitle}"><table><thead><tr>${LS.prep[0].map(c => `<th scope="col">${esc(c)}</th>`).join('')}</tr></thead><tbody>${LS.prep.slice(1).map(r => `<tr>${r.map(c => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
    <h4>${LS.closingTitle}</h4><ul>${LS.closing.map(t => `<li>${esc(bullet(t))}</li>`).join('')}</ul>
    <p class="src-credit">${esc(LS.credit)}</p></div></details>
 </section>
 <section class="blk" aria-labelledby="lib-cats-h"><header class="sec-head sub"><h3 id="lib-cats-h">تصنيفات المكتبة<span class="en">Categories</span></h3></header>
  <ul class="lib-cats">${L.cats.map((c, n) => `<li class="lc lc-${n}"><span class="lc-ic" aria-hidden="true">${ico(c.icon)}</span><h4>${c.title}</h4>
   <p class="lc-n">${nPrompts(c) === 1 ? 'برومبت واحد' : nPrompts(c) + ' برومبتات'} · ${c.from === c.to ? 'رقم ' + c.from : 'من ' + c.from + ' إلى ' + c.to}</p><p class="lc-d">${c.desc}</p>
   <button type="button" class="btn mini" data-libcat="${c.id}" aria-controls="libResults"><span>استكشفي التصنيف</span>${ico('next')}</button></li>`).join('')}</ul>
 </section>
 <section class="blk lib-browse" aria-labelledby="lib-list-h"><header class="sec-head sub"><h3 id="lib-list-h" tabindex="-1">البرومبتات التعليمية<span class="en">Prompts</span></h3></header>
  <div class="lib-tools" role="search">
   <label class="lib-search"><span class="sr">ابحثي في المكتبة</span>${ico('search')}<input type="search" id="libQ" placeholder="ابحثي عن برومبت تعليمي..." autocomplete="off" enterkeyhint="search"></label>
   <button type="button" class="btn mini ghost" data-libclear>${ico('close')}<span>مسح البحث</span></button>
  </div>
  <div class="lib-filter" role="group" aria-label="تصفية حسب التصنيف"><button type="button" data-libf="all" aria-pressed="true">جميع البرومبتات</button>${L.cats.map(c => `<button type="button" data-libf="${c.id}" aria-pressed="false">${c.title}</button>`).join('')}</div>
  <p class="lib-count" id="libCount" role="status" aria-live="polite"></p>
  <div id="libResults">${L.cats.map(c => `<section class="lib-group" data-gcat="${c.id}" aria-label="${c.title}"><h4 class="lg-h">${ico(c.icon)}${c.title}</h4>${L.prompts.filter(x => x.cat === c.id).map(plItem).join('')}</section>`).join('')}
   <p class="lib-empty" hidden>${ico('search')}<span>لم يتم العثور على برومبت مطابق. جرّبي كلمات بحث أخرى.</span></p></div>
 </section>`, 'lib', { kind: 'lib', title: 'مكتبتي الذكية', toc: '1', roles: 'teach' });

const LIX = L.prompts.map(x => ({ id: x.id, cat: x.cat, n: x.n, hay: norm([x.no, x.n, x.title, x.purpose, x.text, x.check, CAT[x.cat].title, CAT[x.cat].heading].join(' ')) }));
const libState = { q: '', cat: 'all' }; // لا يُحفظ البحث في التخزين المحلي
function libApply() {
  const q = norm(libState.q), terms = q ? q.split(' ') : [];
  const numOnly = /^\d+$/.test(q);
  let shown = 0;
  LIX.forEach(x => {
    const okCat = libState.cat === 'all' || x.cat === libState.cat;
    const okQ = !q || (numOnly ? x.n === +q : terms.every(t => x.hay.includes(t)));
    const el = $('#pl-' + x.id, lib); el.hidden = !(okCat && okQ); if (!el.hidden) shown++;
  });
  $$('.lib-group', lib).forEach(g => g.hidden = !$$('.pl', g).some(e => !e.hidden));
  $$('[data-libf]', lib).forEach(b => b.setAttribute('aria-pressed', b.dataset.libf === libState.cat));
  $('.lib-empty', lib).hidden = shown > 0;
  const scope = libState.cat === 'all' ? '' : ' في تصنيف «' + CAT[libState.cat].title + '»';
  $('#libCount').textContent = (q || libState.cat !== 'all') ? 'عدد النتائج: ' + shown + ' من ' + L.prompts.length + scope : 'جميع البرومبتات: ' + L.prompts.length + ' برومبتًا في ' + L.cats.length + ' تصنيفات';
}
$('#libQ').addEventListener('input', e => { libState.q = e.target.value; libApply(); });
libApply();

/* ---------- المراجع والمصادر الرسمية (المرحلة الخامسة) ---------- */
const refsPage = screen(`<header class="sec-head"><h2>${REFS_PAGE.title}<span class="en">${REFS_PAGE.en}</span></h2><p>${REFS_PAGE.lead}</p></header>
 <p class="refs-date">${ico('book')}<span>تاريخ الاطلاع على المراجع: ${REFS_DATE}</span></p>
 <ul class="refs-grid">${apps.map((a, k) => `<li class="rf">
   <header><span class="app-badge sm">${ico(APP_ICON[k])}</span><div><h3><bdi>${a.n}</bdi></h3><p>${a.kind}</p></div></header>
   <ul>${a.refs.map(r => `<li><a href="${r.url}" target="_blank" rel="noopener"><bdi>${r.t}</bdi>${ico('ext')}</a><span class="lang ${r.lang}">${r.lang === 'ar' ? 'بالعربية' : 'بالإنجليزية'}</span></li>`).join('')}</ul>
   <p class="rf-app"><a href="${a.url}" target="_blank" rel="noopener">${ico('ext')}<span>رابط فتح التطبيق</span></a></p></li>`).join('')}</ul>
 <p class="pe-note">${ico('book')}<span><strong>${REFS_PAGE.rc.t}:</strong> ${REFS_PAGE.rc.d}</span></p>
 <p class="pe-caution">${ico('about')}<span>${REFS_PAGE.note}</span></p>`,
 'refs', { kind: 'refs', title: 'المراجع الرسمية', toc: '1' });

/* ---------- الصفحة الختامية (المرحلة الخامسة) ---------- */
const closingPage = screen(`<div class="cl">
  <div class="cl-top"><img class="moe" src="assets/moe-logo.svg" alt="${cover.logoAlt}" width="541" height="411" decoding="async"><p class="school">${cover.school}</p></div>
  <span class="cl-orn" aria-hidden="true">${ico('star8')}</span>
  <h2>${closing.title}<span class="en">${closing.en}</span></h2>
  ${closing.draft ? `<p class="cl-draft">${ico('about')}${closing.draftLabel}</p>` : ''}
  <div class="cl-word"><p class="cl-greet">${closing.greeting}</p>${closing.body.map(t => `<p>${t}</p>`).join('')}<p class="cl-thanks">${closing.thanks}</p></div>
  <p class="cl-motto"><span aria-hidden="true">${ico('star8')}</span>${closing.motto}<span aria-hidden="true">${ico('star8')}</span></p>
  <div class="name cl-sign"><p class="name-r">${closing.signRole}</p><strong>${closing.signName}</strong></div>
  <p class="cl-brand"><b>${cover.title}</b><span class="en">${cover.titleEn}</span><small>${cover.tagline}</small></p>
  <div class="cl-actions"><button type="button" class="btn solid" data-goto="cover">${ico('prev')}<span>العودة إلى الغلاف</span></button><button type="button" class="btn" data-goto="pick">${ico('index')}<span>الفهرس</span></button></div>
 </div>`, 'closing', { kind: 'closing', title: closing.title });

/* ---------- التصفية بحسب الفئة والتنقل ---------- */
const prev = $('#prev'), next = $('#next'), home = $('#home'), num = $('#num'), fill = $('#fill'), where = $('#where');
const visible = () => pages.filter(p => st.role === 'all' || (p.dataset.app !== undefined ? apps[p.dataset.app].r.includes(st.role) : (!p.dataset.roles || p.dataset.roles.split(' ').includes(st.role))));
let i = 0, cur = null;
// V3: الانتقال إلى صفحة بعينها مهما تغير ترتيبها أو عدد الصفحات الظاهرة
const NAMED = { cover: pages[0], about: aboutPage, pick: pickPage, lib };
const at = p => Math.max(0, visible().indexOf(p));

function routeItem(p, k) {
  const isApp = p.dataset.app !== undefined;
  const icon = isApp ? APP_ICON[p.dataset.app] : KIND_ICON[p.dataset.kind];
  const sub = isApp ? apps[p.dataset.app].en : KIND_SUB[p.dataset.kind];
  return `<li><button type="button" class="stop" data-go="${k}"><span class="node">${ico(icon)}</span><span class="stop-t"><b><bdi>${p.dataset.title}</bdi></b><small>${sub}</small></span></button></li>`;
}
function toc() {
  const v = visible();
  $('#toc').innerHTML = v.map((p, k) => p.dataset.toc ? routeItem(p, k) : '').join('');
  $('#railList').innerHTML = v.map(routeItem).join('');
  $('#dots').innerHTML = v.map((p, k) => `<button type="button" class="dot" data-go="${k}" aria-label="${p.dataset.title}"><i></i></button>`).join('');
  $$('[data-role]', book).forEach(b => b.setAttribute('aria-pressed', b.dataset.role === st.role));
  $$('[data-for]', book).forEach(d => d.hidden = st.role !== 'all' && !d.dataset.for.split(' ').includes(st.role));
  const label = st.role === 'all' ? 'الكل' : roles[st.role];
  $('#roleNote').textContent = 'الفئة المختارة: ' + label + ' · ' + v.length + (v.length > 10 ? ' صفحة' : ' صفحات');
  const apv = v.filter(p => p.dataset.app !== undefined);
  pages.forEach(p => {
    if (p.dataset.app === undefined) return;
    const n = apv.indexOf(p);
    $('[data-eyebrow]', p).textContent = n < 0 ? '' : 'تطبيق ' + (n + 1) + ' من ' + apv.length;
  });
  mark();
}
function mark() {
  $$('[data-go]').forEach(b => {
    if (b.classList.contains('cta') || b.classList.contains('brand')) return;
    if (+b.dataset.go === i) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
  });
}

function show(n, o = {}) {
  const v = visible();
  const ni = Math.max(0, Math.min(v.length - 1, n));
  const nx = v[ni];
  const dir = o.dir || (ni >= i ? 1 : -1);
  const changed = nx !== cur;
  pages.forEach(p => { p.hidden = !v.includes(p); p.classList.remove('in-n', 'in-p'); p.classList.toggle('is-current', p === nx); });
  if (changed && !o.still && !reduceMotion) { void nx.offsetWidth; nx.classList.add(dir > 0 ? 'in-n' : 'in-p'); }
  cur = nx; i = ni;
  body.dataset.screen = nx.dataset.kind;
  prev.disabled = i === 0; next.disabled = i === v.length - 1;
  num.innerHTML = (i + 1) + ' من ' + v.length + '<span class="sr"> · ' + nx.dataset.title + '</span>';
  where.textContent = nx.dataset.kind === 'cover' ? '' : nx.dataset.title;
  fill.style.width = (v.length > 1 ? i / (v.length - 1) * 100 : 0) + '%';
  mark();
  const d = $('.dot[aria-current]'); if (d && d.scrollIntoView) d.scrollIntoView({ block: 'nearest', inline: 'center' });
  const r = $('#rail .stop[aria-current]'); if (r && r.scrollIntoView && !compact.matches) r.scrollIntoView({ block: 'nearest' });
  if (o.scroll !== false) window.scrollTo(0, 0);
  if (o.focus) { const h = $('h1,h2', nx); if (h) { h.tabIndex = -1; h.focus({ preventScroll: true }); } }
}

/* ---------- اختبري معرفتك: نشاط اختياري بلا درجات ولا حفظ ---------- */
function quizOf(q) { const [k, n] = q.dataset.qz.split('-'); return (k === 'pe' ? PE.quiz : apps[+k].quiz)[+n]; }
function settle(q, picked, how) {
  const x = quizOf(q), f = $('.fb', q);
  $$('.opt', q).forEach((o, j) => {
    const right = j === x.c;
    o.disabled = true;
    o.classList.toggle('is-right', right);
    o.classList.toggle('is-wrong', !right && j === picked);
    $('.otag', o).textContent = right ? 'الإجابة الصحيحة' : (j === picked ? 'اختياركِ' : '');
  });
  f.className = 'fb ok';
  f.innerHTML = `${ico('check')}<p><strong>${how === 'reveal' ? 'الإجابة الصحيحة: ' + x.a[x.c] + '.' : 'إجابة صحيحة.'}</strong> ${x.ok}</p>`;
  $('[data-reveal]', q).hidden = true;
  $('[data-retry]', q).hidden = false;
}
function miss(q, j) {
  const x = quizOf(q), f = $('.fb', q);
  $$('.opt', q).forEach((o, n) => { o.classList.toggle('is-wrong', n === j); $('.otag', o).textContent = n === j ? 'ليست الأنسب' : ''; });
  f.className = 'fb no';
  f.innerHTML = `${ico('bulb')}<p><strong>هذه الإجابة ليست الأنسب.</strong> ${x.no} اختاري إجابة أخرى مباشرة، أو أعيدي السؤال من البداية.</p>`;
  $('[data-reveal]', q).hidden = false;
  $('[data-retry]', q).hidden = false;
}
function resetQuiz(q) {
  $$('.opt', q).forEach(o => { o.disabled = false; o.classList.remove('is-right', 'is-wrong'); $('.otag', o).textContent = ''; });
  const f = $('.fb', q); f.className = 'fb'; f.textContent = '';
  $('[data-reveal]', q).hidden = true; $('[data-retry]', q).hidden = true;
  $('.opt', q).focus();
}

/* ---------- النسخ: Clipboard API ثم بديل execCommand ثم تحديد النص للنسخ اليدوي ---------- */
const live = document.createElement('div'); live.className = 'sr'; live.setAttribute('aria-live', 'polite'); document.body.append(live);
function copyPrompt(b) {
  const box = b.closest('.prompt'), t = box.querySelector('.ptext'), lbl = b.querySelector('.lbl'), txt = t.textContent;
  const say = (m, ok) => {
    lbl.textContent = ok ? 'تم النسخ' : 'تعذّر النسخ'; b.classList.toggle('copied', ok); b.classList.toggle('copy-fail', !ok);
    live.textContent = m; clearTimeout(b._t);
    b._t = setTimeout(() => { lbl.textContent = 'نسخ البرومبت'; b.classList.remove('copied', 'copy-fail'); }, ok ? 2000 : 7000);
    const n = box.nextElementSibling; if (n && n.classList.contains('copy-msg')) n.remove();
    if (!ok) box.insertAdjacentHTML('afterend', `<p class="copy-msg" role="alert">${m}</p>`);
  };
  const manual = () => {
    const g = getSelection(), r = document.createRange(); r.selectNodeContents(t); g.removeAllRanges(); g.addRange(r);
    say('تعذّر النسخ التلقائي في هذا المتصفح. حُدِّد النص لكِ: انسخيه يدويًا بالضغط على Ctrl+C، أو بالضغط المطوّل ثم «نسخ» في الجوال.', false);
  };
  const legacy = () => {
    const ta = document.createElement('textarea'); ta.value = txt; ta.setAttribute('readonly', ''); ta.style.cssText = 'position:fixed;top:0;opacity:0';
    document.body.append(ta); ta.select(); let ok = false; try { ok = document.execCommand('copy'); } catch (e) {} ta.remove();
    ok ? say('تم نسخ البرومبت.', true) : manual();
  };
  try { (navigator.clipboard && window.isSecureContext) ? navigator.clipboard.writeText(txt).then(() => say('تم نسخ البرومبت.', true), legacy) : legacy(); } catch (e) { manual(); }
}

/* ---------- النقرات ---------- */
const stage = $('#stage'), dock = $('.dock'), scrim = $('#scrim'), idx = $('#idx');
const compact = matchMedia('(max-width: 1023px)');
function openRail() {
  body.classList.add('rail-open'); idx.setAttribute('aria-expanded', 'true'); scrim.hidden = false;
  stage.inert = true; dock.inert = true;
  const c = $('#railList .stop[aria-current]') || $('#railList .stop'); if (c) c.focus();
}
function closeRail() {
  body.classList.remove('rail-open'); idx.setAttribute('aria-expanded', 'false'); scrim.hidden = true;
  stage.inert = false; dock.inert = false;
}
idx.onclick = () => body.classList.contains('rail-open') ? closeRail() : openRail();
$('#railClose').onclick = () => { closeRail(); idx.focus(); };
scrim.onclick = closeRail;
compact.addEventListener('change', () => { if (!compact.matches) closeRail(); });

document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  const d = b.dataset, s = b.closest('.screen');
  if (d.go !== undefined) {
    closeRail();
    show(+d.go, { focus: true, dir: +d.go >= i ? 1 : -1 });
    return;
  }
  if (d.goto && NAMED[d.goto]) {
    closeRail();
    const t = at(NAMED[d.goto]);
    show(t, { focus: true, dir: t >= i ? 1 : -1 });
    return;
  }
  if (d.copy !== undefined) { copyPrompt(b); return; }
  if (d.jump) { const t = document.getElementById(d.jump); if (t) { t.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' }); const h = $('h3', t); if (h) { h.tabIndex = -1; h.focus({ preventScroll: true }); } } return; }
  if (d.libf) { libState.cat = d.libf; libApply(); return; }
  if (d.libcat) { libState.cat = d.libcat; libApply(); const h = $('#lib-list-h'); h.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' }); h.focus({ preventScroll: true }); return; }
  if (d.libclear !== undefined) { libState.q = ''; libState.cat = 'all'; $('#libQ').value = ''; libApply(); $('#libQ').focus(); return; }
  if (d.role) { st.role = d.role; save(); toc(); show(at(pickPage), { still: true, scroll: false }); return; }
  if (d.tab !== undefined) { selectTab(s, +d.tab); return; }
  const q = b.closest('.qz');
  if (q && d.ans !== undefined) { const j = +d.ans; if (j === quizOf(q).c) settle(q, j, 'pick'); else miss(q, j); return; }
  if (q && d.reveal !== undefined) { settle(q, -1, 'reveal'); $('[data-retry]', q).focus(); return; }
  if (q && d.retry !== undefined) { resetQuiz(q); return; }
});

function selectTab(s, j, focus) {
  $$('[data-tab]', s).forEach((t, n) => { t.setAttribute('aria-selected', n === j); t.tabIndex = n === j ? 0 : -1; if (focus && n === j) t.focus(); });
  $$('[data-panel]', s).forEach(p => p.classList.toggle('on', +p.dataset.panel === j));
  const t = $$('[data-tab]', s)[j]; if (t && t.scrollIntoView) t.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}

/* ---------- لوحة المفاتيح واللمس ---------- */
addEventListener('keydown', e => {
  if (e.key === 'Escape' && body.classList.contains('rail-open')) { closeRail(); idx.focus(); return; }
  const tl = e.target.closest && e.target.closest('[role=tablist]');
  if (tl) {
    const tabs = $$('[role=tab]', tl), n = tabs.indexOf(e.target);
    let m = null;
    if (e.key === 'ArrowLeft') m = (n + 1) % tabs.length;
    if (e.key === 'ArrowRight') m = (n - 1 + tabs.length) % tabs.length;
    if (e.key === 'Home') m = 0;
    if (e.key === 'End') m = tabs.length - 1;
    if (m !== null) { e.preventDefault(); selectTab(tl.closest('.screen'), m, true); }
    return;
  }
  if (e.target.matches && e.target.matches('input,textarea,select')) return;
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (body.classList.contains('rail-open')) return;
  if (e.key === 'ArrowLeft') show(i + 1, { dir: 1 });
  if (e.key === 'ArrowRight') show(i - 1, { dir: -1 });
});
let sx = null, sy = 0;
book.addEventListener('pointerdown', e => {
  sx = (e.pointerType === 'mouse' || e.target.closest('button,a,label,input,.tabs,.prompt,summary,.vt-wrap')) ? null : e.clientX; sy = e.clientY;
});
book.addEventListener('pointerup', e => {
  if (sx === null) return;
  const dx = e.clientX - sx, dy = e.clientY - sy; sx = null;
  if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.6 && !String(getSelection())) show(i + (dx > 0 ? 1 : -1), { dir: dx > 0 ? 1 : -1 });
});
book.addEventListener('pointercancel', () => sx = null);
prev.onclick = () => show(i - 1, { dir: -1 });
next.onclick = () => show(i + 1, { dir: 1 });
home.onclick = () => { const t = at(pickPage); show(t, { dir: i > t ? -1 : 1 }); };

/* ---------- تكبير الخط وتصغيره ---------- */
let z = 1; try { z = +localStorage.getItem(KEY + '-z') || 1; } catch (e) {}
const zoom = d => { z = Math.round(Math.min(1.35, Math.max(.9, z + d)) * 100) / 100; document.documentElement.style.setProperty('--z', z); try { localStorage.setItem(KEY + '-z', z); } catch (e) {} $('#zm').disabled = z <= .9; $('#zp').disabled = z >= 1.35; };
$('#zm').onclick = () => zoom(-.1); $('#zp').onclick = () => zoom(.1); zoom(0);

/* ---------- V3: ظهور تدريجي خفيف لعناصر الصفحة التعريفية ---------- */
const rvs = $$('.rv', aboutPage);
if (!reduceMotion && 'IntersectionObserver' in window) {
  body.classList.add('motion');
  const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('seen'); io.unobserve(e.target); } }), { rootMargin: '0px 0px -6% 0px', threshold: .08 });
  rvs.forEach(el => io.observe(el));
} else rvs.forEach(el => el.classList.add('seen'));

addEventListener('beforeprint', () => $$('details', book).forEach(d => d.open = true));

toc(); show(0, { scroll: false, still: true });
})();
