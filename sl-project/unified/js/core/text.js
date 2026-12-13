/* =====================================================================
   المنصة الموحدة · أدوات النص الآمن والتحقق من الاسم
   منقولة من منصة القياس المعتمدة (platform/js/app.js) دون تغيير في القواعد.
   الاسم يُعرض دائمًا نصًا آمنًا عبر esc() ولا يُدرج بصيغة HTML.
   ===================================================================== */
(function (SL) {
 'use strict';
 const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
 const esc = s => String(s).replace(/[&<>"']/g, c => ESC[c]);
 function cleanName(raw) {
  return String(raw || '').normalize('NFC')
   .replace(/[\u0000-\u001F\u007F-\u009F​-‏‪-‮⁠-⁩﻿]/g, '')
   .replace(/\s+/g, ' ').trim();
 }
 function nameError(n) {
  if (!n) return 'اكتبي اسمكِ الكامل.';
  if (/[0-9٠-٩۰-۹<>{}\[\]\/\\@#$%^&*=+_|~`"؟?!،؛;:,()]/.test(n)) return 'استخدمي الحروف فقط، دون أرقام أو رموز.';
  if (!/[ء-يA-Za-z]/.test(n)) return 'اكتبي اسمكِ بالحروف.';
  if (n.split(' ').length < 2) return 'اكتبي الاسم الكامل: الاسم الأول واسم العائلة على الأقل.';
  if (n.length > 60) return 'الاسم أطول من المسموح (60 حرفًا).';
  return '';
 }
 const ico = (n, c = '') => `<svg class="u-ico ${c}" aria-hidden="true" focusable="false"><use href="#i-${n}"/></svg>`;
 SL.text = { esc, cleanName, nameError, ico };
})(window.SL = window.SL || {});
