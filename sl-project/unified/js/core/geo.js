/* =====================================================================
   المنصة الموحدة · الزخارف الهندسية (منقولة من platform/js/ornaments.js دون تغيير في الرسم)
   رسوم SVG تُولّد حسابيًا من النجمة الثمانية (خاتم) المستلهمة من
   علامة المبادرة في الكتيب: مربعان متداخلان بزاوية 45 درجة.
   ===================================================================== */
(function (SL) {
 'use strict';
 const f = n => +n.toFixed(2);
 const pt = (cx, cy, r, a) => [f(cx + r * Math.cos(a)), f(cy + r * Math.sin(a))];
 const rad = d => d * Math.PI / 180;

 /* النجمة الثمانية: 16 رأسًا تتناوب بين نصف القطر الخارجي والداخلي */
 function star8(cx, cy, R, rot = 0) {
  const ri = R * Math.cos(rad(45)) / Math.cos(rad(22.5));
  const p = [];
  for (let k = 0; k < 16; k++) {
   const r = k % 2 ? ri : R;
   p.push(pt(cx, cy, r, rad(rot - 90 + k * 22.5)).join(','));
  }
  return 'M' + p.join('L') + 'Z';
 }
 function octagon(cx, cy, R, rot = 22.5) {
  const p = [];
  for (let k = 0; k < 8; k++) p.push(pt(cx, cy, R, rad(rot - 90 + k * 45)).join(','));
  return 'M' + p.join('L') + 'Z';
 }

 /* وردة هندسية متعددة الطبقات */
 function rosette(cx, cy, R, o = {}) {
  const sw = o.sw || 1, cls = o.cls ? ` class="${o.cls}"` : '';
  let d = '';
  d += `<path d="${star8(cx, cy, R)}"/>`;
  d += `<path d="${octagon(cx, cy, R * .7654, 0)}"/>`;
  d += `<path d="${star8(cx, cy, R * .7654, 22.5)}"/>`;
  d += `<path d="${octagon(cx, cy, R * .5858)}"/>`;
  d += `<path d="${star8(cx, cy, R * .44)}"/>`;
  d += `<circle cx="${cx}" cy="${cy}" r="${f(R * .25)}"/>`;
  d += `<path d="${star8(cx, cy, R * .16, 22.5)}"/>`;
  let rays = '';
  for (let k = 0; k < 8; k++) {
   const a = rad(-90 + k * 45 + 22.5);
   const [x1, y1] = pt(cx, cy, R * .44 * .7654, a), [x2, y2] = pt(cx, cy, R * .7654 * .92, a);
   rays += `M${x1},${y1}L${x2},${y2}`;
  }
  d += `<path d="${rays}"/>`;
  return `<g fill="none" stroke-width="${sw}" stroke-linejoin="round"${cls}>${d}</g>`;
 }

 /* نقش شبكي متكرر من النجوم الثمانية والمعينات (للخلفيات) */
 function latticePattern(id, size, stroke, sw = 1) {
  const s = size, h = s / 2;
  return `<pattern id="${id}" width="${s}" height="${s}" patternUnits="userSpaceOnUse">
   <g fill="none" stroke="${stroke}" stroke-width="${sw}" stroke-linejoin="round">
    <path d="${star8(h, h, s * .3)}"/>
    <path d="${octagon(h, h, s * .14)}"/>
    <path d="M0,${h}L${f(h - s * .3)},${h}M${f(h + s * .3)},${h}L${s},${h}M${h},0L${h},${f(h - s * .3)}M${h},${f(h + s * .3)}L${h},${s}"/>
    <path d="${star8(0, 0, s * .12, 22.5)}"/><path d="${star8(s, 0, s * .12, 22.5)}"/><path d="${star8(0, s, s * .12, 22.5)}"/><path d="${star8(s, s, s * .12, 22.5)}"/>
   </g></pattern>`;
 }

 /* زاوية زخرفية: ربع وردة مع خطين */
 function corner(size, stroke, sw = 1) {
  const s = size;
  return `<svg viewBox="0 0 ${s} ${s}" aria-hidden="true"><g fill="none" stroke="${stroke}" stroke-width="${sw}" stroke-linejoin="round" stroke-linecap="round">
   <path d="${star8(s * .3, s * .3, s * .2)}"/><path d="${octagon(s * .3, s * .3, s * .09)}"/>
   <path d="M${f(s * .55)},${f(s * .3)}H${s}M${f(s * .3)},${f(s * .55)}V${s}M${f(s * .62)},${f(s * .16)}H${f(s * .9)}M${f(s * .16)},${f(s * .62)}V${f(s * .9)}"/>
   <circle cx="${f(s * .3)}" cy="${f(s * .3)}" r="${f(s * .03)}" fill="${stroke}"/>
  </g></svg>`;
 }

 /* فاصل زخرفي: خط ونجمة وخط */
 function divider(w, stroke) {
  const h = 14, c = w / 2;
  return `<svg viewBox="0 0 ${w} ${h}" aria-hidden="true"><g fill="none" stroke="${stroke}" stroke-width="1" stroke-linecap="round">
   <path d="M0,7H${c - 18}M${c + 18},7H${w}"/><path d="M${c - 30},7H${c - 22}M${c + 22},7H${c + 30}" stroke-width="2.2"/>
   <path d="${star8(c, 7, 6.5)}" fill="${stroke}" fill-opacity=".18"/><circle cx="${c}" cy="7" r="1.3" fill="${stroke}"/>
  </g></svg>`;
 }

 SL.geo = { star8, octagon, rosette, latticePattern, corner, divider };
})(window.SL = window.SL || {});
