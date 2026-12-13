/* =====================================================================
   المنصة الموحدة · طريقة الدخول، واختيار المسار والاسم، ونقاط الانتقال
   ===================================================================== */
(function (SL) {
 'use strict';
 const { ico, esc } = SL.text;
 const U = () => SL.content.ui;
 const appName = k => SL.content.apps.find(a => a.key === k).name;

 /* ---------------- طريقة الدخول ---------------- */
 function entry(S) {
  const E = U().entry, G = SL.geo;
  const path = E.journey.steps.map((t, n) => `<li><span class="u-pn"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${G.octagon(12, 12, 10.5)}"/></svg><em>${n + 1}</em></span><span>${t}</span></li>`).join('');
  return `<section class="u-screen u-entry">
   <header class="u-screen-head">
    <p class="u-kicker">${E.kicker}</p>
    <h1 data-focus tabindex="-1">${E.title}</h1>
    <p class="u-lead2">${E.lead}</p>
   </header>
   <div class="u-entry-grid">
    <button type="button" class="u-entry-card u-ec-journey${S.mode === 'journey' ? ' is-last' : ''}" data-mode="journey">
     <svg class="u-ec-art" viewBox="0 0 400 400" preserveAspectRatio="xMinYMin slice" aria-hidden="true" focusable="false"><defs>${G.latticePattern('u-lat3', 52, 'rgba(216,182,110,.15)', .8)}</defs><rect width="400" height="400" fill="url(#u-lat3)"/>${G.rosette(26, 26, 110, { sw: 1, cls: 'u-ec-ros' })}</svg>
     <span class="u-ec-badge">${ico('star8')}${E.journey.badge}</span>
     <span class="u-ec-ic">${ico('target')}</span>
     <span class="u-ec-t">${E.journey.t}</span>
     <span class="u-ec-d">${E.journey.d}</span>
     <ol class="u-ec-path" aria-label="مراحل الرحلة">${path}</ol>
     <span class="u-btn u-btn-gold u-ec-go"><span>${E.journey.go}</span>${ico('next')}</span>
    </button>
    <button type="button" class="u-entry-card u-ec-browse${S.mode === 'browse' ? ' is-last' : ''}" data-mode="browse">
     <span class="u-ec-ic">${ico('book')}</span>
     <span class="u-ec-t">${E.browse.t}</span>
     <span class="u-ec-d">${E.browse.d}</span>
     <span class="u-ec-note">${ico('shield')}${E.browse.note}</span>
     <span class="u-btn u-btn-ghost u-ec-go"><span>${E.browse.go}</span>${ico('next')}</span>
    </button>
   </div>
  </section>`;
 }

 /* ---------------- المسار والاسم ---------------- */
 function trackCard(id, S) {
  const t = SL.content.tracks.byId[id];
  return `<label class="u-track">
   <input type="radio" name="u-track" value="${id}"${S.track === id ? ' checked' : ''}>
   <span class="u-track-box">
    <span class="u-track-ic">${ico(t.icon)}</span>
    <span class="u-track-role">${t.role}</span>
    <span class="u-track-t">${t.track}</span>
    <span class="u-track-d">${t.d}</span>
    <span class="u-track-apps">${t.apps.map(k => `<bdi dir="ltr">${appName(k)}</bdi>`).join('')}</span>
    <span class="u-tick" aria-hidden="true">${ico('check')}</span>
   </span></label>`;
 }
 function setup(S) {
  const P = U().setup, H = P[S.mode], journey = S.mode === 'journey', T = SL.content.tracks;
  const all = journey ? '' : `<label class="u-track u-track-all">
    <input type="radio" name="u-track" value="all"${S.track === 'all' ? ' checked' : ''}>
    <span class="u-track-box"><span class="u-track-ic">${ico('layers')}</span><span class="u-track-t">${P.allApps.t}</span><span class="u-track-d">${P.allApps.d}</span><span class="u-tick" aria-hidden="true">${ico('check')}</span></span></label>`;
  const name = journey ? `<div class="u-field">
     <label for="u-name">${P.nameLabel}</label>
     <input id="u-name" type="text" maxlength="60" autocomplete="name" spellcheck="false" placeholder="${P.namePlaceholder}" value="${S.name ? esc(S.name) : ''}" aria-describedby="u-name-hint u-name-err">
     <p class="u-hint" id="u-name-hint">${P.nameHint}</p>
     <p class="u-err" id="u-name-err" role="alert"></p>
    </div>
    <p class="u-privacy">${ico('shield')}<span>${P.privacy}</span></p>` : '';
  return `<section class="u-screen u-setup" data-flow="${S.mode}">
   <header class="u-screen-head">
    <p class="u-kicker">${journey ? ico('target') : ico('book')}${H.kicker}</p>
    <h1 data-focus tabindex="-1">${H.title}</h1>
    <p class="u-lead2">${H.lead}</p>
   </header>
   <form id="u-setup" novalidate>
    <fieldset class="u-tracks">
     <legend class="u-sr">${P.trackLegend}</legend>
     <div class="u-track-grid">${T.order.map(id => trackCard(id, S)).join('')}${all}</div>
     <p class="u-err" id="u-track-err" role="alert"></p>
    </fieldset>
    ${name}
    <div class="u-act">
     <button class="u-btn u-btn-ghost" type="button" data-go="entry">${ico('prev')}<span>${P.back}</span></button>
     <button class="u-btn u-btn-primary u-btn-lg" type="submit"><span>${journey ? P.goJourney : P.goBrowse}</span>${ico('next')}</button>
    </div>
   </form>
  </section>`;
 }

 /* ---------------- نقاط الانتقال (حالة تجريبية واضحة) ---------------- */
 function pending(S, which) {
  const P = U().pending, D = P[which], E = U().entry, T = SL.content.tracks;
  const track = S.track === 'all' ? U().setup.allApps.t : T.byId[S.track].track;
  const rows = [[P.mode, S.mode === 'journey' ? E.journey.t : E.browse.t], [P.track, track]];
  if (S.mode === 'journey') rows.push([P.name, null]);
  return `<section class="u-screen u-pending">
   <div class="u-pend-card">
    <p class="u-pend-tag">${ico('about')}${P.tag}</p>
    <h1 data-focus tabindex="-1">${D.title}</h1>
    <p class="u-pend-text">${D.text}</p>
    <div class="u-summary"><h2>${P.summary}</h2><dl>${rows.map(([k, v]) => `<div><dt>${k}</dt><dd${v === null ? ' class="u-sum-name"' : ''}>${v === null ? '' : v}</dd></div>`).join('')}</dl></div>
    <div class="u-act">
     <button class="u-btn u-btn-ghost" type="button" data-go="setup">${ico('prev')}<span>${P.edit}</span></button>
     <button class="u-btn u-btn-link" type="button" data-go="home">${P.home}</button>
    </div>
   </div>
  </section>`;
 }

 SL.views = SL.views || {};
 Object.assign(SL.views, { entry: { render: entry }, setup: { render: setup }, pending: { render: pending } });
})(window.SL = window.SL || {});
