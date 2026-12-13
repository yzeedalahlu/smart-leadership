/* =====================================================================
   منصة قياس الأثر · شهادة الإتمام (نموذج تجريبي غير معتمد)
   صفحة A4 أفقية بقياس 297×210 ملم، تُبنى من بيانات الرحلة:
   الاسم والفئة والمسار وتاريخ الإتمام. لا تُعرض الدرجات على الشهادة.
   النصوص المعتمدة في content.js (C.cert). الرقم المرجعي تجريبي حتى
   الإصدار الرسمي. التوقيع المعتمد يُدمج عبر مكوّن signature() أدناه.
   ===================================================================== */
(function () {
 'use strict';
 const G = () => window.SL_GEO;
 const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
 const esc = s => String(s).replace(/[&<>"']/g, c => ESC[c]);

 /* التاريخ الهجري (أم القرى) والميلادي بأرقام عربية غربية */
 function dates(iso) {
  const d = iso ? new Date(iso) : new Date();
  const fmt = (loc, o) => { try { return new Intl.DateTimeFormat(loc, o).format(d); } catch (e) { return ''; } };
  let hijri = fmt('ar-SA-u-ca-islamic-umalqura-nu-latn', { day: 'numeric', month: 'long', year: 'numeric' });
  hijri = hijri.replace(/\s*هـ$/, '').trim();
  const greg = fmt('ar-SA-u-ca-gregory-nu-latn', { day: 'numeric', month: 'long', year: 'numeric' });
  return { hijri: hijri ? hijri + ' هـ' : '', greg: greg ? greg + 'م' : d.toISOString().slice(0, 10) };
 }

 /* مكوّن التوقيع الموحد لكل الشهادات.
    صورة التوقيع الحقيقي لا تُحفظ في المستودع ولا في ملفات الواجهة العامة.
    تُمرَّر عند الحاجة عبر window.SL_SIGNATURE = { src } :
    - المرحلة الأولى: حقن محلي للمعاينة والاختبار فقط (dev/e2e_test.py --signature).
    - المرحلة الثانية: يدمجها الخادم عند إصدار الشهادة الرسمية (انظري التقرير).
    عند غيابها يظهر موضع التوقيع الفارغ (خط وكلمة «التوقيع»). */
 const SIG_SRC = /^(data:image\/(png|webp);base64,[A-Za-z0-9+/=]+|blob:[^"'<>\s]+)$/;
 function signature(C, K) {
  const s = window.SL_SIGNATURE;
  if (s && typeof s.src === 'string' && SIG_SRC.test(s.src)) {
   return `<img class="sig-img" src="${s.src}" alt="توقيع ${esc(C.principal.role)}: ${esc(C.principal.name)}" decoding="sync" draggable="false">`;
  }
  return `<span class="sig-line" aria-hidden="true"></span><p class="sig-l">${K.signLabel}</p>`;
 }

 /* عمود جانبي بترولي: نقش شبكي ووسام هندسي في المنتصف */
 function spine(g, id, side) {
  return `<aside class="spine ${side}" aria-hidden="true">
   <svg viewBox="0 0 17 210" preserveAspectRatio="xMidYMid slice">
    <defs>${g.latticePattern(id, 8.5, 'rgba(216,182,110,.22)', .18)}</defs>
    <rect width="17" height="210" fill="url(#${id})"/>
    <g fill="#0B3A42"><circle cx="8.5" cy="105" r="7.6"/><circle cx="8.5" cy="22" r="4"/><circle cx="8.5" cy="188" r="4"/></g>
    ${g.rosette(8.5, 105, 7, { sw: .28, cls: 'sp-ros' })}
    <g fill="none" stroke="#D8B66E" stroke-width=".3"><path d="${g.star8(8.5, 22, 3.4)}"/><path d="${g.star8(8.5, 188, 3.4)}"/></g>
    <g fill="#D8B66E"><circle cx="8.5" cy="22" r=".7"/><circle cx="8.5" cy="188" r=".7"/></g>
    <path d="M8.5,30V95M8.5,115V180" stroke="rgba(216,182,110,.55)" stroke-width=".25" stroke-dasharray=".6 1.2"/>
   </svg></aside>`;
 }

 function render(S, C, Q) {
  const g = G(), r = C.roles[S.role], K = C.cert, dt = dates(S.completedAt);
  const corner = cls => `<span class="cc ${cls}">${g.corner(60, '#B08C45', 1.1)}</span>`;
  const st = (sz, c) => `<svg viewBox="0 0 20 20" class="${c}" aria-hidden="true"><path d="${g.star8(10, 10, sz)}"/><circle cx="10" cy="10" r="1.6"/></svg>`;
  return `<div class="cert" data-role="${S.role}" lang="ar" dir="rtl">
   <svg class="cert-bg" viewBox="0 0 297 210" preserveAspectRatio="none" aria-hidden="true">
    <defs>${g.latticePattern('cbg', 16, 'rgba(20,82,92,.04)', .25)}</defs>
    <rect width="297" height="210" fill="url(#cbg)"/>
   </svg>
   ${spine(g, 'spr', 'sp-r')}
   <section class="cert-main">
    <span class="frame" aria-hidden="true"></span>
    ${corner('tr')}${corner('tl')}${corner('br')}${corner('bl')}
    <svg class="cm-water" viewBox="0 0 200 200" aria-hidden="true">${g.rosette(100, 100, 96, { sw: .5 })}</svg>
    <p class="draft">${K.draft}</p>

    <header class="cm-head">
     <img class="cm-moe" src="assets/moe-logo.svg" alt="شعار وزارة التعليم" width="541" height="411">
     <p class="cm-inst">${K.institution}</p>
    </header>

    <div class="cm-center">
     <div class="cm-title">
      <h2>${K.title}</h2>
      <p class="en">${K.titleEn}</p>
     </div>
     <div class="cm-ini">
      <p class="ini-n">${st(8.6, 'st-g')}<span>${K.initiative}</span>${st(8.6, 'st-g')}</p>
      <p class="ini-s">${K.initiativeSub}</p>
     </div>
     <p class="cm-lead">${K.lead} <b>${r.honorific}</b></p>
     <div class="cm-name-box"><p class="cm-name">${esc(S.name)}</p></div>
     <div class="cm-div">${g.divider(220, '#B08C45')}</div>
     <p class="cm-before">${K.before}</p>
     <p class="cm-track"><span>${r.track}</span></p>
     <p class="cm-body">${K.body}</p>
     <p class="cm-wish">${K.wish}</p>
    </div>

    <footer class="cm-foot">
     <div class="meta m-date"><p class="lbl">${K.dateLabel}</p><p class="v">${dt.hijri}</p><p class="v2">${dt.greg}</p></div>
     <div class="sig">
      <p class="sig-r">${C.principal.role}</p>
      <p class="sig-n">${C.principal.name}</p>
      ${signature(C, K)}
     </div>
     <div class="meta m-ref"><p class="lbl">${K.refLabel}</p><p class="ref-v"><bdi dir="ltr">${K.refValue}</bdi></p><p class="v2">${K.refNote}</p></div>
    </footer>
    <p class="cm-tag"><span>${C.initiative.tagline}</span></p>
   </section>
   ${spine(g, 'spl', 'sp-l')}
  </div>`;
 }

 /* ملاءمة الاسم: تصغير تدريجي، ثم سطران متوازنان عند الأسماء الطويلة جدًا */
 function fit(sheet) {
  if (!sheet) return;
  const el = sheet.querySelector('.cm-name'), box = sheet.querySelector('.cm-name-box');
  if (!el || !box) return;
  const MAX = 16, MIN1 = 10, MIN2 = 7.6;
  el.classList.remove('wrap');
  let s = MAX;
  el.style.fontSize = s + 'mm';
  while (s > MIN1 && el.scrollWidth > box.clientWidth + 1) { s -= .25; el.style.fontSize = s + 'mm'; }
  if (el.scrollWidth > box.clientWidth + 1) {
   el.classList.add('wrap');
   s = MIN1;
   el.style.fontSize = s + 'mm';
   while (s > MIN2 && (el.scrollHeight > box.clientHeight + 1 || el.scrollWidth > box.clientWidth + 1)) { s -= .2; el.style.fontSize = s + 'mm'; }
  }
  sheet.dataset.nameSize = s.toFixed(2);
 }
 function setName(sheet, name) {
  const el = sheet && sheet.querySelector('.cm-name');
  if (el) el.textContent = name;
 }

 window.SL_CERT = { render, fit, setName, dates };
})();
