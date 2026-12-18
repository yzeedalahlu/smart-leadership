/* =====================================================================
   المنصة الموحدة · مشغل فيديوهات الشرح
   mount(box, v): ينشئ عنصر <video> داخل box عند ضغط زر التشغيل فقط.
   - قبل الضغط لا يُطلب أي جزء من ملف الفيديو (صورة الغلاف وحدها).
   - التشغيل بفعل المستخدمة، ولا تشغيل تلقائي.
   - يتوقف الفيديو عند مغادرة الشاشة أو بدء فيديو آخر.
   ===================================================================== */
(function (SL) {
 'use strict';
 const playing = new Set();
 const io = 'IntersectionObserver' in window
  ? new IntersectionObserver(es => es.forEach(e => { if (!e.isIntersecting && !e.target.paused) e.target.pause(); }))
  : null;

 function mount(box, v) {
  if (box.querySelector('video')) return;
  const el = document.createElement('video');
  el.controls = true;
  el.playsInline = true;
  el.setAttribute('playsinline', '');
  el.preload = 'metadata';
  el.poster = SL.videos.poster(v);
  el.setAttribute('aria-label', 'فيديو شرح ' + v.name);
  el.src = SL.videos.src(v);
  el.addEventListener('play', () => { playing.forEach(o => { if (o !== el) o.pause(); }); playing.add(el); });
  el.addEventListener('pause', () => playing.delete(el));
  el.addEventListener('error', () => {
   const p = document.createElement('p');
   p.className = 'vp-err';
   p.innerHTML = 'تعذّر تشغيل الفيديو هنا. <a href="' + SL.videos.watch(v) + '" target="_blank" rel="noopener">افتحيه في صفحة مستقلة</a>.';
   box.replaceChildren(p);
  });
  box.replaceChildren(el);
  box.classList.add('on');
  if (io) io.observe(el);
  const pr = el.play();
  if (pr && pr.catch) pr.catch(() => {});
  el.focus({ preventScroll: true });
 }
 SL.player = { mount };
})(window.SL = window.SL || {});
