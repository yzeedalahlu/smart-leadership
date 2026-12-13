/* =====================================================================
   منصة قياس الأثر · شهادة الإتمام (نموذج تجريبي غير معتمد)
   صفحة A4 أفقية بقياس 297×210 ملم، تُبنى من بيانات الرحلة:
   الاسم والفئة والمسار وتاريخ الإتمام. لا تُعرض الدرجات على الشهادة.
   الرقم المرجعي والتوقيع والختم مواضع فارغة حتى الإصدار الرسمي.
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

 /* أسماء التطبيقات داخل الفقرة العربية: عزل اتجاهها حتى لا تضطرب الجملة */
 function joinApps(keys, apps) {
  const n = keys.map(k => `<bdi dir="ltr">${esc(apps[k])}</bdi>`);
  return n.slice(0, -1).join('، ') + ' و ' + n[n.length - 1];
 }

 function render(S, C, Q) {
  const g = G(), r = C.roles[S.role], K = C.cert, dt = dates(S.completedAt);
  const body = r.cert.replace('{apps}', joinApps(r.apps, Q.apps));
  const corner = cls => `<span class="cc ${cls}">${g.corner(60, '#B08C45', 1.1)}</span>`;
  return `<div class="cert" data-role="${S.role}" lang="ar" dir="rtl">
   <svg class="cert-bg" viewBox="0 0 297 210" preserveAspectRatio="none" aria-hidden="true">
    <defs>${g.latticePattern('cbg', 16, 'rgba(20,82,92,.045)', .25)}</defs>
    <rect width="297" height="210" fill="url(#cbg)"/>
   </svg>
   <aside class="cert-side">
    <svg class="side-pat" viewBox="0 0 74 210" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
     <defs>${g.latticePattern('cside', 18.5, 'rgba(201,164,92,.17)', .3)}</defs>
     <rect width="74" height="210" fill="url(#cside)"/>
     ${g.rosette(74, 105, 46, { sw: .45, cls: 'side-ros' })}
    </svg>
    <div class="side-top">
     <svg class="side-mark" viewBox="0 0 40 40" aria-hidden="true"><g fill="none" stroke="#D8B66E" stroke-width="1.4"><path d="${g.star8(20, 20, 17)}"/><path d="${g.octagon(20, 20, 8)}"/></g><circle cx="20" cy="20" r="2.6" fill="#fff"/></svg>
     <p class="side-ini">${C.initiative.ar}</p>
     <p class="side-en">${C.initiative.en}</p>
    </div>
    <div class="side-track">
     <p class="lbl">${K.trackLabel}</p>
     <p class="trk">${r.track}</p>
     <ul class="side-apps">${r.apps.map(a => `<li><bdi dir="ltr">${esc(Q.apps[a])}</bdi></li>`).join('')}</ul>
    </div>
    <div class="side-meta">
     <div class="sm-date"><p class="lbl">${K.dateLabel}</p><p class="v">${dt.hijri}</p><p class="v2">${dt.greg}</p></div>
     <div class="sm-ref"><p class="lbl">${K.refLabel}</p><p class="ref-v"><bdi dir="ltr">${K.refValue}</bdi></p><p class="ref-n">${K.refNote}</p></div>
    </div>
   </aside>
   <section class="cert-main">
    <span class="frame" aria-hidden="true"></span>
    ${corner('tr')}${corner('tl')}${corner('br')}${corner('bl')}
    <svg class="cm-water" viewBox="0 0 200 200" aria-hidden="true">${g.rosette(100, 100, 96, { sw: .5 })}</svg>
    <p class="draft">${K.draft}</p>
    <header class="cm-top">
     <img class="cm-moe" src="assets/moe-logo.svg" alt="شعار وزارة التعليم" width="541" height="411">
     <p class="cm-school">${C.school}</p>
    </header>
    <div class="cm-center">
    <div class="cm-title">
     <h2>${K.title}</h2>
     <p class="en">${K.titleEn}</p>
    </div>
    <p class="cm-lead">${K.lead}</p>
    <p class="cm-hon">${r.honorific}</p>
    <div class="cm-name-box"><p class="cm-name">${esc(S.name)}</p></div>
    <div class="cm-div">${g.divider(220, '#B08C45')}</div>
    <p class="cm-body">${body}</p>
    </div>
    <footer class="cm-sign">
     <div class="sig">
      <p class="lbl">${C.principal.role}</p>
      <p class="sig-n">${C.principal.name}</p>
      <span class="sig-line" aria-hidden="true"></span>
      <p class="lbl sm">${K.signLabel}</p>
     </div>
     <div class="cm-ini">
      <svg viewBox="0 0 40 40" aria-hidden="true"><g fill="none" stroke="#B08C45" stroke-width="1.2"><path d="${g.star8(20, 20, 16)}"/><path d="${g.octagon(20, 20, 7.5)}"/></g></svg>
      <p>${C.initiative.tagline}</p>
     </div>
     <div class="seal"><span>${K.sealLabel}</span></div>
    </footer>
   </section>
  </div>`;
 }

 /* ملاءمة الاسم: تصغير تدريجي، ثم سطران عند الأسماء الطويلة جدًا */
 function fit(sheet) {
  if (!sheet) return;
  const el = sheet.querySelector('.cm-name'), box = sheet.querySelector('.cm-name-box');
  if (!el || !box) return;
  const MAX = 16, MIN1 = 10, MIN2 = 7.8;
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
