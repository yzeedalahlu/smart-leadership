// إخفاء بصري آمن لبيانات الحساب داخل صفحة Copilot Studio قبل التسجيل (لا يغيّر أي بيانات فعلية، ويزول بإعادة تحميل الصفحة).
(() => {
  if (window.__slMask) return 'already';
  const css = document.createElement('style');
  css.id = 'sl-privacy-mask';
  css.textContent = `
    button[aria-label^="تبديل البيئة"], button[aria-label^="فتح قائمة العميل"],
    [aria-label^="تبديل البيئة"], [aria-label^="فتح قائمة العميل"],
    [role="tooltip"], .fui-Avatar, [class*="Persona"], [class*="avatar" i] { visibility: hidden !important; }
  `;
  document.head.appendChild(css);
  // أسماء وعبارات تُمحى من أي نص يظهر (الاسم، البيئة، البريد)
  const SECRET = /(يزيد|سلطان|الجعيد|MKHB|[\w.+-]+@[\w-]+\.[\w.]+)/;
  const scrub = (node) => {
    const w = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
    let n; while ((n = w.nextNode())) {
      if (SECRET.test(n.nodeValue)) {
        n.nodeValue = n.nodeValue.replace(/مرحب[اًا]+\s*[^،,]*[،,]\s*/, 'مرحبًا، ').replace(new RegExp(SECRET.source, 'g'), '');
      }
    }
    if (node.querySelectorAll) node.querySelectorAll('[title],[aria-label]').forEach((e) => {
      ['title', 'aria-label'].forEach((a) => { const v = e.getAttribute(a); if (v && SECRET.test(v) && !/^(تبديل البيئة|فتح قائمة العميل)/.test(v)) e.setAttribute(a, v.replace(new RegExp(SECRET.source, 'g'), '')); });
    });
  };
  scrub(document.body);
  const mo = new MutationObserver((ms) => { for (const m of ms) { m.addedNodes.forEach((a) => a.nodeType === 1 ? scrub(a) : (a.nodeType === 3 && scrub(a.parentNode || document.body))); if (m.type === 'characterData' && m.target.parentNode) scrub(m.target.parentNode); } });
  mo.observe(document.body, { childList: true, subtree: true, characterData: true });
  window.__slMask = { mo, check: () => SECRET.test(document.body.innerText) };
  return 'masked';
})();
