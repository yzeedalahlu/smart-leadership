/* =====================================================================
   المنصة الموحدة · رموز QR لفيديوهات الشرح (الخطوة الثالثة)
   يحل محل مكتبة qrcodejs التي كان الكتيب V3 يحمّلها من CDN خارجي:
   المكتبة نفسها (qrcodejs 1.0.0، رخصة MIT) محفوظة محليًا في
   js/vendor/qrcode.min.js، ولا تُحمَّل إلا عند وجود رابط فيديو فعلي،
   فلا كلفة لها ما دامت روابط الفيديو فارغة.
   الرمز يُولَّد في المتصفح من الرابط المعتمد في ملف المحتوى فقط،
   ولا يُقبل إلا رابط https صالح؛ وعند التعذر يظهر زر المشاهدة وحده.
   ===================================================================== */
(function (SL) {
 'use strict';
 const SRC = 'js/vendor/qrcode.min.js';
 let loading = null;
 const valid = url => typeof url === 'string' && /^https:\/\/[^\s"'<>]+$/.test(url);
 function load() {
  if (window.QRCode) return Promise.resolve(true);
  if (!loading) loading = new Promise(res => {
   const s = document.createElement('script');
   s.src = SRC; s.async = true;
   s.onload = () => res(!!window.QRCode);
   s.onerror = () => { loading = null; res(false); };
   document.head.append(s);
  });
  return loading;
 }
 /* draw(box, url, fallback): يرسم الرمز داخل box، أو يستدعي fallback عند التعذر */
 function draw(box, url, fallback) {
  if (!valid(url)) { fallback(); return Promise.resolve(false); }
  return load().then(ok => {
   if (!ok || !box.isConnected) { if (box.isConnected) fallback(); return false; }
   new window.QRCode(box, { text: url, width: 120, height: 120, colorDark: '#0B3A42', colorLight: '#ffffff' });
   box.removeAttribute('title');
   return true;
  });
 }
 SL.qr = { draw, valid, load };
})(window.SL = window.SL || {});
