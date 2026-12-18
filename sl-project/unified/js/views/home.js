/* =====================================================================
   المنصة الموحدة · الغلاف والصفحة التعريفية
   أساسه البصري غلاف الكتيب V3، مع إعادة توزيع تناسب منصة متكاملة.
   كل النصوص من initiative.js وapps.js وtracks.js دون تكرار.
   ===================================================================== */
(function (SL) {
 'use strict';
 const { ico, esc } = SL.text;

 /* رسم الغلاف: التطبيقات الستة حول النجمة الثمانية (مستلهم من art('cover') في V3) */
 function orbit() {
  const apps = SL.content.apps, cx = 200, cy = 200, R = 150;
  let lines = '', nodes = '';
  apps.forEach((a, k) => {
   const ang = (-90 + k * 60) * Math.PI / 180, x = cx + R * Math.cos(ang), y = cy + R * Math.sin(ang);
   lines += `<line x1="${cx}" y1="${cy}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}"/>`;
   nodes += `<g class="u-node" style="--k:${k}"><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="33" class="u-node-ring"/><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="26" class="u-node-c"/>
    <svg x="${(x - 14).toFixed(1)}" y="${(y - 14).toFixed(1)}" width="28" height="28" class="u-node-i"><use href="#i-${a.icon}"/></svg><title>${esc(a.name)}</title></g>`;
  });
  return `<svg class="u-orbit" viewBox="0 0 400 400" role="img" aria-label="التطبيقات الستة للمبادرة حول علامتها">
   <defs><radialGradient id="u-glow"><stop offset="0" stop-color="#2A9D95" stop-opacity=".22"/><stop offset="1" stop-color="#2A9D95" stop-opacity="0"/></radialGradient></defs>
   <circle cx="200" cy="200" r="198" fill="url(#u-glow)"/>
   <circle class="u-orb-a" cx="200" cy="200" r="192"/>
   <circle class="u-orb-b" cx="200" cy="200" r="104"/>
   <g class="u-orb-lines">${lines}</g>
   ${nodes}
   <circle class="u-core" cx="200" cy="200" r="64"/>
   ${SL.geo.rosette(200, 200, 46, { sw: 1.4, cls: 'u-core-ros' })}
   <circle cx="200" cy="200" r="6" fill="#fff"/>
  </svg>`;
 }

 function render() {
  const I = SL.content.initiative, C = I.cover, A = I.about, U = SL.content.ui;
  const T = SL.content.tracks, apps = SL.content.apps;
  const st8 = ico('star8', 'u-st8');
  const rolesOf = key => T.order.filter(id => T.byId[id].apps.includes(key)).map(id => `<em>${T.byId[id].role}</em>`).join('');
  return `<div class="u-home">
  <section class="u-hero" aria-label="الغلاف">
   <svg class="u-hero-pat" aria-hidden="true" focusable="false"><defs>${SL.geo.latticePattern('u-lat', 64, 'rgba(42,157,149,.10)', .8)}</defs><rect width="100%" height="100%" fill="url(#u-lat)"/></svg>
   <div class="u-hero-in">
    <div class="u-hero-copy">
     <div class="u-moe-row">
      <img class="u-moe" src="assets/moe-logo.svg" alt="${C.logoAlt}" width="541" height="411" decoding="async">
      <p class="u-school">${C.school}</p>
     </div>
     <h1 class="u-title" data-focus tabindex="-1">${C.title}<span class="u-en">${C.titleEn}</span></h1>
     <p class="u-desc">${C.desc}</p>
     <p class="u-lead">${C.lead}</p>
     <div class="u-credit">
      <p class="u-credit-k">${st8}<span>${C.creditLabel}</span>${st8}</p>
      <p class="u-credit-r">${C.creditRole}</p>
      <strong class="u-credit-n">${C.creditName}</strong>
     </div>
     <div class="u-hero-act">
      <button class="u-btn u-btn-gold u-btn-lg" type="button" data-u-go="entry"><span>${U.hero.start}</span>${ico('next')}</button>
      <a class="u-btn u-btn-ghost u-btn-lg" href="#u-about" data-scroll="u-about">${ico('about')}<span>${U.hero.about}</span></a>
     </div>
     <p class="u-tagline">${ico('star8', 'u-st8')}<span>${C.tagline}</span></p>
    </div>
    <div class="u-hero-art">${orbit()}</div>
   </div>
  </section>

  <section class="u-about" id="u-about" aria-labelledby="u-about-h" tabindex="-1">
   <header class="u-sec-head"><h2 id="u-about-h">${A.title}<span class="u-en">${A.titleEn}</span></h2></header>

   <div class="u-intro">
    <div class="u-intro-hero"><span class="u-intro-tag">${ico(A.introIcons[0])}${A.introTags[0]}</span><p>${A.intro[0]}</p>
     <svg class="u-intro-orn" viewBox="0 0 120 120" aria-hidden="true">${SL.geo.rosette(120, 0, 92, { sw: .9 })}</svg></div>
    <div class="u-intro-pair">${A.intro.slice(1).map((t, n) => `<article class="u-card"><h3 class="u-card-tag"><span class="u-ic">${ico(A.introIcons[n + 1])}</span>${A.introTags[n + 1]}</h3><p>${t}</p></article>`).join('')}</div>
   </div>

   <section class="u-vision" aria-labelledby="u-vision-h">
    <span class="u-vision-orn" aria-hidden="true">${ico('star8')}</span>
    <div><h3 id="u-vision-h">رؤية المبادرة<span class="u-en">Vision</span></h3><p>${A.vision}</p></div>
   </section>

   <section class="u-blk" aria-labelledby="u-goals-h">
    <header class="u-sec-head sub"><h3 id="u-goals-h">أهداف المبادرة<span class="u-en">Objectives</span></h3></header>
    <ol class="u-goals">${A.goals.map((g, n) => `<li><span class="u-gi">${ico(g.i)}</span><span class="u-gn" aria-hidden="true">${n + 1}</span><h4>${g.t}</h4><p>${g.d}</p></li>`).join('')}</ol>
   </section>

   <section class="u-blk" aria-labelledby="u-apps-h">
    <header class="u-sec-head sub"><h3 id="u-apps-h">${A.appsTitle}<span class="u-en">Six applications</span></h3></header>
    <ul class="u-apps">${apps.map(a => `<li><span class="u-app-ic">${ico(a.icon)}</span><div><h4><bdi dir="ltr">${a.full}</bdi></h4><p>${a.d}</p><span class="u-who">${rolesOf(a.key)}</span></div></li>`).join('')}</ul>
    <p class="u-note">${ico('about')}<span>${A.appsNote}</span></p>
   </section>

   <section class="u-blk" aria-labelledby="u-roles-h">
    <header class="u-sec-head sub"><h3 id="u-roles-h">${A.rolesTitle}<span class="u-en">Who it serves</span></h3><p>${A.rolesLead}</p></header>
    <ul class="u-roles">${T.order.map(id => { const t = T.byId[id]; return `<li><span class="u-role-ic">${ico(t.icon)}</span><h4>${t.roleFull}</h4><p class="u-role-track">${t.track}</p><p>${t.d}</p><span class="u-role-apps">${t.apps.map(k => `<bdi dir="ltr">${apps.find(a => a.key === k).name}</bdi>`).join('')}</span></li>`; }).join('')}</ul>
   </section>

   <section class="u-blk u-guide" aria-labelledby="u-guide-h">
    <header class="u-sec-head sub"><h3 id="u-guide-h">${A.guideTitle}<span class="u-en">How to explore</span></h3></header>
    <ol class="u-steps">${A.guide.map(x => `<li><span class="u-si">${ico(x.i)}</span><div><h4>${x.t}</h4><p>${x.d}</p></div></li>`).join('')}</ol>
    <p class="u-quote">${ico('bulb')}<span>«${A.guideNote}»</span></p>
   </section>
  </section>

  <section class="u-band" aria-label="ابدئي">
   <svg class="u-band-pat" aria-hidden="true" focusable="false"><defs>${SL.geo.latticePattern('u-lat2', 56, 'rgba(216,182,110,.16)', .8)}</defs><rect width="100%" height="100%" fill="url(#u-lat2)"/></svg>
   <div class="u-band-in">
    <p class="u-band-k">${st8}<span>${C.title}</span>${st8}</p>
    <h2>${U.band.t}</h2>
    <p class="u-band-d">${U.band.d}</p>
    <button class="u-btn u-btn-gold u-btn-lg" type="button" data-u-go="entry"><span>${U.hero.start}</span>${ico('next')}</button>
   </div>
  </section>

  <footer class="u-foot">
   <p><span>${C.creditLabel}</span> <b>${C.creditRole}: ${C.creditName}</b></p>
   <p class="u-foot-tag">${C.tagline}</p>
   <p class="u-foot-links"><a href="verify.html">التحقق من الشهادة</a><span aria-hidden="true"> · </span><a href="privacy.html">إشعار الخصوصية</a></p>
  </footer>
 </div>`;
 }

 SL.views = SL.views || {};
 SL.views.home = { render };
})(window.SL = window.SL || {});
