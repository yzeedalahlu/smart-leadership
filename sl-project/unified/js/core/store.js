/* =====================================================================
   المنصة الموحدة · الحالة الموحدة للرحلة
   تُحفظ في تخزين الجلسة (sessionStorage) فتبقى بعد التحديث والعودة.
   السجل نفسه سيحمل في الخطوة الثانية حقول القياسين والإقرار والإتمام
   (بنية منصة القياس المعتمدة: pre / booklet / post / completedAt).
   ===================================================================== */
(function (SL) {
 'use strict';
 const KEY = 'sl-unified-state';
 const VERSION = 1;
 const MODES = ['journey', 'browse'];
 const SCREENS = ['home', 'entry', 'setup', 'pre', 'booklet'];
 const mem = {};
 const io = {
  get(k) { try { return sessionStorage.getItem(k); } catch (e) { return mem[k] || null; } },
  set(k, v) { try { sessionStorage.setItem(k, v); } catch (e) { mem[k] = v; } },
  del(k) { try { sessionStorage.removeItem(k); } catch (e) { delete mem[k]; } }
 };
 const blank = () => ({
  v: VERSION,
  mode: null,        // journey الرحلة المعرفية | browse التصفح الحر
  track: null,       // prin | teach | admin | stud | all (all للتصفح فقط)
  name: null,        // للرحلة المعرفية فقط؛ لا يُحفظ أي اسم في التصفح الحر
  screen: 'home',    // home | entry | setup | pre | booklet
  startedAt: null    // وقت الوصول إلى نقطة بدء القياس القبلي
 });
 function valid(s) {
  const tracks = Object.keys(SL.content.tracks.byId);
  return s && s.v === VERSION && SCREENS.includes(s.screen) &&
   (s.mode === null || MODES.includes(s.mode)) &&
   (s.track === null || tracks.includes(s.track) || (s.track === 'all' && s.mode === 'browse')) &&
   (s.name === null || typeof s.name === 'string');
 }
 SL.store = {
  blank, SCREENS,
  load() { try { const s = JSON.parse(io.get(KEY)); return valid(s) ? s : blank(); } catch (e) { return blank(); } },
  save(s) { io.set(KEY, JSON.stringify(s)); },
  clear() { io.del(KEY); }
 };
})(window.SL = window.SL || {});
