/* =====================================================================
   لوحة القيادة المدرسية · الرسوم البيانية (CSS وSVG، بلا مكتبات)
   كل رسم يكتب قيمه نصًا بجانبه، فلا يُعتمد على الطول أو اللون وحده،
   ويُرفق بوصف نصي للقارئات الشاشية.
   ===================================================================== */
(function (SL) {
 'use strict';
 const A = SL.admin = SL.admin || {};
 const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
 const w = (v, max) => max ? Math.max(0, Math.min(100, v / max * 100)) : 0;
 const pc = v => v === null ? '—' : v + '%';

 /* شريطا القبلي والبعدي (مقياس 0–100) */
 function prePost(pre, post, o = {}) {
  if (pre === null) return `<p class="ad-nodata">${o.empty || 'لا توجد نتائج مكتملة بعد.'}</p>`;
  return `<div class="ad-pp${o.small ? ' sm' : ''}" role="img" aria-label="${esc(`القياس القبلي ${pc(pre)}، والقياس البعدي ${pc(post)}`)}">
   <div class="ad-pp-row pre"><span class="ad-pp-k">القبلي</span><span class="ad-pp-bar"><i style="width:${w(pre, 100)}%" data-v="${pre}"></i></span><b class="ad-pp-v">${pc(pre)}</b></div>
   <div class="ad-pp-row post"><span class="ad-pp-k">البعدي</span><span class="ad-pp-bar"><i style="width:${w(post, 100)}%" data-v="${post}"></i></span><b class="ad-pp-v">${pc(post)}</b></div>
  </div>`;
 }

 /* أعداد المشاركات والمكتملات لكل مسار */
 function counts(items) {
  const max = Math.max(1, ...items.map(x => x.total));
  return `<ul class="ad-counts">${items.map(x => `<li>
   <p class="ad-c-h"><b>${esc(x.label)}</b><span>${x.total} مشاركة · ${x.completed} مكتملة</span></p>
   <span class="ad-c-bar" aria-hidden="true"><i class="all" style="width:${w(x.total, max)}%" data-v="${x.total}"></i><i class="done" style="width:${w(x.completed, max)}%" data-v="${x.completed}"></i></span>
  </li>`).join('')}</ul>
  <p class="ad-legend"><span><i class="all"></i>جميع المشاركات</span><span><i class="done"></i>المكتملة</span></p>`;
 }

 /* النشاط الزمني: أعمدة HTML للمشاركات الجديدة (الأقدم يمينًا كاتجاه القراءة) */
 function timeline(tl, fmt) {
  const p = tl.points;
  if (!p.length) return '<p class="ad-nodata">لا توجد مشاركات في الفترة المحددة.</p>';
  const max = Math.max(1, ...p.map(x => x.started));
  const total = p.reduce((s, x) => s + x.started, 0);
  const peak = p.reduce((a, b) => b.started > a.started ? b : a);
  const u = tl.unit === 'week' ? 'أسبوع' : 'يوم';
  const marks = new Set([0, Math.floor((p.length - 1) / 2), p.length - 1]);
  return `<figure class="ad-tl"><div class="ad-tl-plot" role="img" aria-label="${esc(`المشاركات الجديدة ${tl.unit === 'week' ? 'أسبوعيًا' : 'يوميًا'}: المجموع ${total}، وأعلى قيمة ${peak.started} في ${fmt(peak.from)}`)}">
   <span class="ad-tl-max" aria-hidden="true">${max}</span>
   <div class="ad-tl-cols" style="--n:${p.length}">${p.map((x, k) => `<span class="ad-tl-c" title="${esc((tl.unit === 'week' ? 'أسبوع ' : '') + fmt(x.from))}: ${x.started} مشاركة جديدة"><i style="height:${(x.started / max * 100).toFixed(1)}%" data-v="${x.started}"></i>${marks.has(k) ? `<em>${esc(fmt(x.from))}</em>` : ''}</span>`).join('')}</div></div>
   <figcaption>المجموع في الفترة: <b>${total}</b> مشاركة · أعلى ${u}: <b>${peak.started}</b> (${esc(fmt(peak.from))})</figcaption></figure>`;
 }

 A.charts = { prePost, counts, timeline, esc };
})(window.SL = window.SL || {});
