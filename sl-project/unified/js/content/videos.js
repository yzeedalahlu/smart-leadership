/* =====================================================================
   المنصة الموحدة · فيديوهات الشرح الستة المعتمدة (مصدر واحد)
   فيديو واحد لكل تطبيق، يُعرض في المسارين المستهدفين نفسيهما دون تكرار الملف.
   v3: موضع التطبيق في مصفوفة apps بالكتيب (كما في apps.js).
   الملفات في assets/videos/ (نسخ ويب مضغوطة من النسخ المعتمدة المحفوظة في
   مجلد educational-videos بفرعه في المستودع).
   لا يُحمَّل أي فيديو عند فتح الصفحة: تظهر صورة الغلاف فقط (تحميل كسول)،
   ويُنشأ مشغل الفيديو عند ضغط زر التشغيل، ولا يعمل تلقائيًا.
   ===================================================================== */
(function (SL) {
 'use strict';
 const list = [
  { v3: 0, slug: 'copilot-studio', name: 'Copilot Studio',         who: 'للمديرة والإدارية', dur: '1:30' },
  { v3: 1, slug: 'power-automate', name: 'Power Automate',         who: 'للمديرة والإدارية', dur: '1:26' },
  { v3: 2, slug: 'microsoft-lists', name: 'Microsoft Lists',       who: 'للمديرة والإدارية', dur: '1:26' },
  { v3: 3, slug: 'reading-coach',  name: 'Reading Coach',          who: 'للمعلمة والطالبة',  dur: '1:26' },
  { v3: 4, slug: 'whiteboard',     name: 'Microsoft Whiteboard',   who: 'للمعلمة والطالبة',  dur: '1:30' },
  { v3: 5, slug: 'class-notebook', name: 'OneNote Class Notebook', who: 'للمعلمة والطالبة',  dur: '1:28' }
 ];
 const DIR = 'assets/videos/';
 const bySlug = s => list.find(v => v.slug === s) || null;
 const byV3 = k => list.find(v => v.v3 === k) || null;
 const src = v => DIR + v.slug + '.mp4';
 const poster = v => DIR + v.slug + '.jpg';
 const watch = v => 'watch.html?v=' + v.slug;
 /* الرابط المطلق لصفحة المشاهدة (لرمز QR): يُبنى من عنوان الصفحة الحالية،
    فيشير إلى النسخة التي تُعرض منها المنصة (التجريبية أو الرسمية). */
 const watchAbs = v => { try { return new URL(watch(v), location.href).href; } catch (e) { return ''; } };
 SL.videos = { list, bySlug, byV3, src, poster, watch, watchAbs };
})(window.SL = window.SL || {});
