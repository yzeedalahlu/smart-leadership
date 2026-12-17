// تسلسل تسجيل واجهة Copilot Studio الحقيقية (دون حفظ أو إنشاء): الرئيسية ← العامل ← الاسم ← التعليمات ← المعرفة (عرض الملف دون إضافته) ← النشر (إبراز فقط) ← المعاينة.
// mode: 'dry' للتجربة دون تسجيل، 'rec' لتسجيل التبويب نفسه (Tab Capture) ثم حفظ الملف.
window.__csRun = async function (mode, b64) {
  const R = (window.__rec = { log: [], state: 'start', err: null, t0: null, mode });
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const Z = parseFloat(document.documentElement.style.zoom || '1');
  // المواضع تُسجَّل بإحداثيات منطقة العرض الفعلية (CSS px قبل التكبير × Z = px بعده)
  const rect = (el) => { const r = el.getBoundingClientRect(); return [r.left * Z, r.top * Z, r.width * Z, r.height * Z]; };
  const L = (k, el, extra) => R.log.push({ t: Date.now(), k, r: el ? rect(el) : null, ...(extra || {}) });
  const q = (sel) => document.querySelector(sel);
  const T = (s) => s.replace(/[\u200e\u200f\u202a-\u202e]/g, '').trim();
  const deep = (root, pred, out = []) => { for (const e of root.querySelectorAll('*')) { if (pred(e)) out.push(e); if (e.shadowRoot) deep(e.shadowRoot, pred, out); } return out; };
  const btn = (t) => deep(document, (e) => e.tagName === 'BUTTON' && T(e.textContent) === t)[0];
  const byText = (sel, txt) => [...document.querySelectorAll(sel)].find((e) => e.textContent.trim().startsWith(txt));
  let stream, mr, chunks = [], stopped;
  if (mode === 'rec') {
    R.state = 'requesting';
    stream = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: { ideal: 30, max: 30 }, width: { ideal: 2160 }, height: { ideal: 1238 }, cursor: 'never' }, audio: false,
      preferCurrentTab: true, selfBrowserSurface: 'include', surfaceSwitching: 'exclude', monitorTypeSurfaces: 'exclude' });
    const tr = stream.getVideoTracks()[0];
    if (tr.getSettings().displaySurface !== 'browser') { tr.stop(); throw new Error('not tab'); }
    R.state = 'waiting_clear';
    const ih0 = innerHeight, tw = Date.now();
    while (innerHeight <= ih0 + 20 && Date.now() - tw < 90000) await sleep(200);
    await sleep(2000);
    R.track = tr.getSettings();
    const mime = 'video/mp4;codecs=avc1.640033';
    mr = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 40000000 });
    mr.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    stopped = new Promise((r) => (mr.onstop = r));
    mr.start(1000);
  }
  R.t0 = Date.now(); R.state = 'running';
  const guard = setTimeout(() => { if (mr && mr.state === 'recording') { R.err = 'watchdog'; mr.stop(); } }, 150000);
  try {
    // 1) الصفحة الرئيسية وبطاقة «العامل»
    const card = byText('button', 'العامل');
    L('home'); await sleep(2200);
    L('point', card); await sleep(900); L('click', card); card.click();
    await sleep(3800);
    // 2) الاسم
    const ta = q('textarea[aria-label="تسمية وكيلك"]');
    const set = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set;
    L('point', ta); await sleep(700); L('click', ta); ta.focus(); set.call(ta, ''); ta.dispatchEvent(new Event('input', { bubbles: true }));
    const name = 'مساعد الإجراءات العامة';
    L('type_start', ta);
    for (let i = 1; i <= name.length; i++) { set.call(ta, name.slice(0, i)); ta.dispatchEvent(new Event('input', { bubbles: true })); await sleep(55); }
    L('type_end', ta); ta.blur(); await sleep(1000);
    // 3) التعليمات (نص المثال المعتمد في الكتيب)
    const ed = q('[aria-label="تعليمات الوكيل"]');
    L('point', ed); await sleep(700); L('click', ed); ed.focus();
    const ins = 'أنت مساعد للإجراءات المدرسية العامة في مدرسة ابتدائية. أجب فقط اعتمادًا على مصادر المعرفة المرفقة. اكتب بعربية فصيحة واضحة في نقاط قصيرة، واذكر اسم القسم أو النموذج الذي أخذت منه الإجابة. إذا لم تجد الإجابة في المصادر فقل: «لا تتوفر لدي هذه المعلومة في المصادر المعتمدة، يُرجى التواصل مع إدارة المدرسة»، ولا تخمّن. لا تطلب أي بيانات شخصية، ولا تقدم آراء أو قرارات إدارية.';
    L('type_start', ed);
    for (const w of ins.split(' ')) { document.execCommand('insertText', false, w + ' '); await sleep(70); }
    L('type_end', ed); await sleep(1800);
    // 4) الاعتماد على الملف فقط: إزالة البحث العام في الويب من المعرفة
    const web = q('button[aria-label="إزالة البحث في جميع مواقع الويب"]');
    if (web) { L('point', web); await sleep(600); L('click', web); web.click(); await sleep(1200); }
    // 5) إضافة معرفة: النافذة ثم ظهور الملف التجريبي في قائمة التحميل (دون إضافته إلى الوكيل)
    const addK = q('button[aria-label="إضافة معرفة"]');
    L('point', addK); await sleep(700); L('click', addK); addK.click();
    await sleep(2800);
    const inp = deep(document, (e) => e.tagName === 'INPUT' && e.type === 'file')[0];
    L('dialog'); await sleep(2500);
    if (inp && b64) {
      const bin = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
      const f = new File([bin], 'دليل الإجراءات العامة - نسخة تجريبية.docx', { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
      const dt = new DataTransfer(); dt.items.add(f); inp.files = dt.files; inp.dispatchEvent(new Event('change', { bubbles: true }));
      L('uploaded'); await sleep(3500);
      const row = [...document.querySelectorAll('[role=dialog] *')].find((e) => e.children.length === 0 && /دليل الإجراءات العامة/.test(e.textContent));
      L('file_row', row ? row : null); await sleep(2500);
    }
    const cancel = btn('إلغاء');
    if (cancel) { L('point', cancel); await sleep(600); L('click', cancel); cancel.click(); }
    await sleep(1500);
    // 6) النشر: إبراز الزر فقط دون الضغط
    deep(document, (e) => e.scrollTop > 0).forEach((e) => (e.scrollTop = 0));
    const pub = btn('نشر');
    L('publish', pub); await sleep(2600);
    L('end');
  } catch (e) { R.err = String(e).slice(0, 200); }
  clearTimeout(guard);
  if (mode === 'rec') {
    if (mr.state === 'recording') mr.stop();
    await stopped; stream.getTracks().forEach((t) => t.stop());
    const blob = new Blob(chunks, { type: 'video/mp4' });
    R.size = blob.size; R.dur = (Date.now() - R.t0) / 1000;
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'sl_v01_copilot_ui_raw.mp4'; document.body.appendChild(a); a.click(); a.remove();
  }
  R.state = 'done';
};
'defined';
