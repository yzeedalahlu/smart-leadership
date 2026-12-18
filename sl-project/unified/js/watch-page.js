/* صفحة مشاهدة فيديو الشرح (watch.html) — نُقل من نص مضمّن إلى ملف لتسمح سياسة أمان المحتوى بالسكربتات من الموقع فقط */
(function () {
 'use strict';
 var V = window.SL.videos, slug = new URLSearchParams(location.search).get('v') || '', v = V.bySlug(slug);
 var box = document.getElementById('w-v');
 if (!v) {
  box.outerHTML = '<p class="w-miss">لم يُعثر على الفيديو المطلوب. اختاري التطبيق من منصة المبادرة.</p>';
  return;
 }
 document.title = v.name + ' · فيديو الشرح · القيادة الذكية';
 document.getElementById('w-eb').textContent = 'فيديو الشرح ' + v.who + ' · ' + v.dur + ' دقيقة';
 var h = document.getElementById('w-t'); h.textContent = ''; var b = document.createElement('bdi'); b.textContent = v.name; h.append(b);
 var el = document.createElement('video');
 el.controls = true; el.playsInline = true; el.setAttribute('playsinline', '');
 el.preload = 'none'; el.poster = V.poster(v); el.src = V.src(v);
 el.setAttribute('aria-label', 'فيديو شرح ' + v.name);
 box.append(el);
})();
