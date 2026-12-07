/* القيادة الذكية: منطق الكتيب (V3 · المرحلة الثانية: كتيب معرفي دون نظام إنجاز).
   المحتوى (apps و roles و ready و cover و about) في content.js.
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
const KIND_ICON = { cover: 'star8', about: 'about', role: 'target', guide: 'wand', build: 'spark', };
const KIND_SUB = { cover: 'Smart Leadership', about: 'About the Initiative', role: 'Choose your role', guide: 'Prompt Engineering', build: 'Prompt Builder' };
const EMPTY_PROMPT = 'يظهر البرومبت هنا.';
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
const copyBox = t => `<div class="prompt">${ico('wand', 'pi')}<span class="ptext">${t}</span><button type="button" class="btn mini" data-copy>${ico('copy')}<span class="lbl">انسخ البرومبت</span></button></div>`;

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
   <section class="req"><h4>${ico('about')}المتطلبات والحدود</h4><ul>${ab.req.map(t => `<li>${t}</li>`).join('')}</ul></section>
   <details class="refs"><summary>${ico('book')}المراجع الرسمية</summary><ul>${a.refs.map(r => `<li><a href="${r.url}" target="_blank" rel="noopener"><bdi>${r.t}</bdi>${ico('ext')}</a></li>`).join('')}</ul><p>تاريخ الاطلاع: ${REFS_DATE}</p></details>`;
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
    else box.textContent = 'QR';
    box.removeAttribute('title');
  }
});

/* ---------- هندسة البرومبت ---------- */
const guide = screen(`<header class="sec-head"><h2>هندسة البرومبت<span class="en">Prompt Engineering</span></h2>
 <p>البرومبت هو الطلب الذي تكتبه للذكاء الاصطناعي. كلما كان أوضح، كانت الإجابة أقرب لما تريد، ووصلت إليها أسرع.</p></header>
 <section class="blk"><h3>خمسة عناصر لبرومبت قوي</h3>
 <ul class="five">
  <li><strong>الدور:</strong> <span>من تريده أن يكون؟</span></li><li><strong>المهمة:</strong> <span>ماذا تريد بالضبط؟</span></li><li><strong>السياق:</strong> <span>لمن، ولماذا؟</span></li><li><strong>الشكل:</strong> <span>جدول، نقاط، خطاب، وبأي طول؟</span></li><li><strong>الشروط:</strong> <span>ما الذي يلتزم به أو يتجنبه؟</span></li></ul></section>
 <section class="blk versus"><div class="vs weak"><h3>ضعيف</h3><p>اكتب نشاطاً عن الماء.</p></div>
  <div class="vs strong"><h3>قوي</h3>${copyBox('أنت معلمة علوم. صممي نشاطاً جماعياً عن دورة الماء لطالبات الصف الرابع، مدته 10 دقائق، بأدوات متوفرة في الصف، واكتبيه في خطوات مرقمة مع سؤال تقويم.')}</div></section>
 <section class="blk"><h3>لتصل أسرع</h3><ul class="fast"><li>اطلب شيئاً واحداً في كل مرة.</li><li>أعطه مثالاً للشكل الذي يعجبك.</li><li>حسن النتيجة بطلب متابعة: اختصر، بسط، حولها لجدول.</li><li>قل له: اسألني قبل أن تبدأ إذا نقصت معلومة.</li></ul></section>
 <div class="note">${ico('shield')}<p><strong>استخدام مسؤول:</strong> لا تكتب أسماء الطلاب أو بياناتهم، وراجع الإجابة قبل اعتمادها لأنها قد تخطئ. استخدام الصغار يكون بإشراف.</p></div>`,
 'guide', { kind: 'guide', title: 'هندسة البرومبت', toc: '1' });

/* ---------- ابن برومبتك ---------- */
const FIELDS = [['الدور', 'معلمة لغتي'], ['المهمة', 'إعداد 5 أسئلة فهم'], ['السياق', 'لطالبات الصف الثالث'], ['الشكل', 'قائمة مرقمة'], ['الشروط', 'لغة بسيطة']];
const build = screen(`<header class="sec-head"><h2>ابن برومبتك<span class="en">Prompt Builder</span></h2><p>املأ الخانات، ويتكون البرومبت أمامك.</p></header>
 <div class="builder">
  <div class="fields">${FIELDS.map(f => `<label class="field">${f[0]}<input type="text" data-f="${f[0]}" placeholder="مثال: ${f[1]}" autocomplete="off"></label>`).join('')}</div>
  <div class="preview"><div class="prompt live">${ico('wand', 'pi')}<span class="ptext" id="out" aria-live="polite">${EMPTY_PROMPT}</span><button type="button" class="btn mini" data-copy id="copyOut" disabled>${ico('copy')}<span class="lbl">انسخ البرومبت</span></button></div></div>
 </div>
 <header class="sec-head sub"><h3>برومبتات جاهزة</h3></header>
 <div class="ready">${Object.keys(roles).map(r => `<div class="rcard" data-for="${r}"><div class="rhead"><span class="role-ic">${ico(ROLE_ICON[r])}</span><strong>${roles[r]}</strong></div>${copyBox(ready[r])}</div>`).join('')}</div>`,
 'build', { kind: 'build', title: 'ابن برومبتك', toc: '1' });
build.addEventListener('input', () => {
  const parts = $$('[data-f]', build).map(x => {
    const v = x.value.trim().replace(/[.。]+$/, '').trim();
    return v ? (x.dataset.f === 'الدور' ? 'أنت: ' : x.dataset.f + ': ') + v : '';
  }).filter(Boolean);
  const txt = parts.length ? parts.join('. ') + '.' : '';
  $('#out').textContent = txt || EMPTY_PROMPT;
  $('#copyOut').disabled = !txt;
});

/* ---------- التصفية بحسب الفئة والتنقل ---------- */
const prev = $('#prev'), next = $('#next'), home = $('#home'), num = $('#num'), fill = $('#fill'), where = $('#where');
const visible = () => pages.filter(p => p.dataset.app === undefined || st.role === 'all' || apps[p.dataset.app].r.includes(st.role));
let i = 0, cur = null;
// V3: الانتقال إلى صفحة بعينها مهما تغير ترتيبها أو عدد الصفحات الظاهرة
const NAMED = { about: aboutPage, pick: pickPage };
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
function quizOf(q) { const [k, n] = q.dataset.qz.split('-').map(Number); return apps[k].quiz[n]; }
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
  if (d.copy !== undefined) {
    const t = b.closest('.prompt').querySelector('.ptext'), lbl = b.querySelector('.lbl');
    const done = m => { lbl.textContent = m; clearTimeout(b._t); b._t = setTimeout(() => lbl.textContent = 'انسخ البرومبت', 1800); };
    const pick = () => { const g = getSelection(), r = document.createRange(); r.selectNodeContents(t); g.removeAllRanges(); g.addRange(r); done('حدد النص، انسخه يدوياً'); };
    try { navigator.clipboard ? navigator.clipboard.writeText(t.textContent).then(() => done('تم النسخ'), pick) : pick(); } catch (err) { pick(); }
    return;
  }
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
