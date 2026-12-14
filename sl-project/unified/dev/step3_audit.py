"""
المنصة الموحدة · فحص تخطيط الشاشات الصغيرة (أداة مراجعة، لا تُنشر)
التشغيل من مجلد sl-project بعد تشغيل الخادم المحلي على 8765:
    python3 unified/dev/step3_audit.py [مجلد_اللقطات] [عرض ...]
يمر على كل شاشات الرحلة والكتيب ويبلّغ عن:
  - أهداف لمس أصغر من 40×40 بكسل (أزرار وروابط وحقول ظاهرة)
  - نصوص أصغر من 12 بكسل
  - عناصر تتجاوز عرض الشاشة أو تمرير أفقي
  - تداخل عناصر الشريط العلوي
بأسماء افتراضية فقط.
"""
import asyncio, json, os, re, sys
from playwright.async_api import async_playwright

U = 'http://localhost:8765/unified/index.html'
ARGS = sys.argv[1:]
SHOTS = ARGS[0] if ARGS and not ARGS[0].isdigit() else None
WIDTHS = [int(a) for a in ARGS if a.isdigit()] or [360, 390]
REPORT = {}

AUDIT_JS = r"""(label)=>{
  const W=innerWidth, out={label, hscroll:document.documentElement.scrollWidth-W, small:[], tiny:[], over:[], bar:[]};
  const vis=e=>{const r=e.getBoundingClientRect(),s=getComputedStyle(e);return r.width>0&&r.height>0&&s.visibility!=='hidden'&&s.display!=='none'&&!e.closest('[hidden],dialog:not([open])')};
  const name=e=>(e.id?'#'+e.id:e.tagName.toLowerCase()+(e.className&&typeof e.className==='string'?'.'+e.className.trim().split(/\s+/).slice(0,2).join('.'):''))+' «'+(e.getAttribute('aria-label')||e.textContent||'').trim().replace(/\s+/g,' ').slice(0,24)+'»';
  // أهداف اللمس: يعتد بالمساحة الفعلية للعنصر أو لعنصر label المحيط
  document.querySelectorAll('button,a[href],summary,input:not([type=hidden]),select,textarea,[role=tab],[tabindex="0"]').forEach(e=>{
    if(!vis(e)) return; if(e.closest('.cert, .pl-body pre')) return;
    let r=e.getBoundingClientRect(); const lb=e.closest('label'); if(lb) r=lb.getBoundingClientRect();
    if((e.type==='radio'||e.type==='checkbox')&&lb) return;  // الحقل المخفي داخل بطاقة
    const inline=e.tagName==='A'&&getComputedStyle(e).display==='inline'&&e.closest('p,li');  // روابط داخل فقرة
    if(!inline && (r.width<40||r.height<40)) out.small.push(name(e)+` ${Math.round(r.width)}×${Math.round(r.height)}`);
  });
  // النصوص الصغيرة
  const walker=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);let n;const seen=new Set();
  while(n=walker.nextNode()){ if(!n.textContent.trim())continue; const e=n.parentElement; if(!e||seen.has(e)||!vis(e)||e.closest('.cert,svg,#pmStage'))continue; seen.add(e);
    const fs=parseFloat(getComputedStyle(e).fontSize); if(fs<12) out.tiny.push(name(e)+' '+fs.toFixed(1)+'px'); }
  // التجاوز الأفقي
  document.querySelectorAll('body *').forEach(e=>{ if(!vis(e)||e.closest('.cert,#pmStage,svg,.rail-list,.tabs,.lib-cats,.u-stepper'))return; const r=e.getBoundingClientRect();
    if(r.right>W+1||r.left<-1){ const s=getComputedStyle(e); if(s.position!=='fixed') out.over.push(name(e)+` [${Math.round(r.left)},${Math.round(r.right)}]`);} });
  out.over=out.over.slice(0,8);
  // تداخل الشريط العلوي
  const items=[...document.querySelectorAll('.u-bar .u-brand, .u-bar .u-stepper:not([hidden]), .u-bar #u-who, .u-bar #u-tools > *, .u-bar .u-bar-nav')].filter(vis);
  for(let i=0;i<items.length;i++)for(let j=i+1;j<items.length;j++){const a=items[i].getBoundingClientRect(),b=items[j].getBoundingClientRect();
    if(items[i].contains(items[j])||items[j].contains(items[i]))continue;
    if(a.left<b.right-1&&b.left<a.right-1&&a.top<b.bottom-1&&b.top<a.bottom-1) out.bar.push(name(items[i])+' × '+name(items[j]));}
  const bar=document.querySelector('.u-bar'); out.barH=bar?Math.round(bar.getBoundingClientRect().height):0;
  return out;}"""

async def main():
    if SHOTS: os.makedirs(SHOTS, exist_ok=True)
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome')
        for w in WIDTHS:
            ctx = await b.new_context(viewport={'width': w, 'height': 780}, device_scale_factor=2, has_touch=True, is_mobile=True)
            await ctx.route(re.compile(r'https://(fonts\.(googleapis|gstatic)\.com|cdnjs\.cloudflare\.com)/.*'), lambda r: r.abort())
            pg = await ctx.new_page(); errs = []
            pg.on('pageerror', lambda e: errs.append(str(e)))
            res = []
            async def A(label, full=False):
                await pg.wait_for_timeout(300)
                res.append(await pg.evaluate(AUDIT_JS, label))
                if SHOTS: await pg.screenshot(path=os.path.join(SHOTS, f'{w}-{len(res):02d}-{label}.png'), full_page=full)
            await pg.goto(U); await A('cover')
            await pg.goto(U + '#/entry'); await pg.wait_for_selector('.u-entry'); await A('entry')
            await pg.click('[data-mode=journey]'); await pg.wait_for_selector('.u-setup'); await A('setup')
            await pg.click('.u-track input[value=teach] + .u-track-box'); await pg.fill('#u-name', 'نورة عبدالله السالم')
            await pg.click('#u-setup button[type=submit]'); await pg.wait_for_selector('.pm .intro'); await A('pre-intro')
            qs = (await pg.evaluate('SL.content.questions.sets'))['teach']
            await pg.click('[data-act=begin]'); await pg.wait_for_selector('.pm .qcard'); await A('pre-q1')
            for i in range(6):
                await pg.wait_for_selector(f'.qcount b:text-is("{i + 1}")')
                await pg.click(f'.opt[data-opt="{qs["pre"][i]["answer"] if i % 2 else (qs["pre"][i]["answer"] + 1) % 3}"]'); await pg.wait_for_timeout(560)
            await pg.wait_for_selector('.pm .review'); await A('pre-review')
            await pg.click('[data-act=submit]'); await pg.wait_for_selector('#modal[open]'); await A('pre-confirm')
            await pg.click('#modal-yes'); await pg.wait_for_selector('#sl-booklet .screen.is-current'); await A('booklet-index')
            await pg.click('#idx'); await pg.wait_for_timeout(350); await A('booklet-rail-open')
            await pg.keyboard.press('Escape'); await pg.wait_for_timeout(250)
            await pg.click('#next'); await pg.wait_for_selector('#sl-booklet .screen.app.is-current'); await A('booklet-app')
            for t in range(1, 6):
                await pg.click(f'#sl-booklet .screen.is-current [data-tab="{t}"]'); await pg.wait_for_timeout(120)
                await A(f'booklet-app-tab{t}')
            await pg.evaluate("document.querySelectorAll('#railList .stop')[[...document.querySelectorAll('#railList .stop')].findIndex(b=>b.textContent.includes('مكتبتي'))].click()")
            await pg.wait_for_selector('#sl-booklet .screen.lib.is-current'); await A('booklet-library')
            await pg.click('#sl-booklet .pl summary'); await A('booklet-library-open')
            for key, lbl in [('المراجع', 'booklet-refs'), ('كلمة', 'booklet-closing'), ('قياس الأثر', 'booklet-measure')]:
                await pg.evaluate(f"document.querySelectorAll('#railList .stop')[[...document.querySelectorAll('#railList .stop')].findIndex(b=>b.textContent.includes('{key}'))].click()")
                await pg.wait_for_timeout(300); await A(lbl)
            await pg.click('.u-ack-c'); await pg.click('#slToPost'); await pg.wait_for_selector('.pm .intro'); await A('post-intro')
            await pg.click('[data-act=begin]')
            for i in range(6):
                await pg.wait_for_selector(f'.qcount b:text-is("{i + 1}")')
                await pg.click(f'.opt[data-opt="{qs["post"][i]["answer"]}"]'); await pg.wait_for_timeout(560)
            await pg.wait_for_selector('.pm .review'); await pg.click('[data-act=submit]'); await pg.click('#modal-yes')
            await pg.wait_for_selector('.pm .result'); await pg.wait_for_timeout(1700); await A('result')
            await pg.click('[data-act=cert]'); await pg.wait_for_selector('.pm .cert'); await A('cert')
            await pg.click('[data-act=edit]'); await pg.wait_for_timeout(200); await A('cert-edit')
            REPORT[w] = {'pages': res, 'errors': errs}
            await ctx.close()
        await b.close()
    for w, r in REPORT.items():
        print(f'\n===== {w}px  (أخطاء JS: {len(r["errors"])})')
        for x in r['pages']:
            flags = [f'تمرير {x["hscroll"]}' if x['hscroll'] > 0 else '', f'لمس {len(x["small"])}' if x['small'] else '',
                     f'خط {len(x["tiny"])}' if x['tiny'] else '', f'تجاوز {len(x["over"])}' if x['over'] else '', f'تداخل الشريط {len(x["bar"])}' if x['bar'] else '']
            print(f'{x["label"]:22} شريط {x["barH"]}px  ' + ' · '.join(f for f in flags if f))
            for k in ('small', 'tiny', 'over', 'bar'):
                for item in x[k][:6]: print(f'      {k}: {item}')
    json.dump(REPORT, open('/tmp/audit.json', 'w'), ensure_ascii=False, indent=1)

asyncio.run(main())
