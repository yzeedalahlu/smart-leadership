"""
المنصة الموحدة · اختبار الخطوة الأولى (Playwright + Chromium)
التشغيل من مجلد sl-project:
    python3 -m http.server 8765
    python3 unified/dev/step1_test.py [مجلد_اللقطات]
بيانات الاختبار أسماء افتراضية، ولا تُستخدم بيانات شخصية حقيقية.
"""
import asyncio, json, os, re, sys
from playwright.async_api import async_playwright

URL = 'http://localhost:8765/unified/index.html'
SHOTS = sys.argv[1] if len(sys.argv) > 1 else None
RESULTS, ERRORS = [], []
WIDTHS = [360, 390, 768, 1024, 1440]
KEY = 'sl-unified-state'
TAGLINE = 'مبادرة للتمكين القيادي باستخدام أدوات الذكاء الاصطناعي وتطبيقات منصة مدرستي'
TRACKS = {'prin': 'مسار القيادة المدرسية', 'teach': 'مسار المعلمة الذكية', 'admin': 'مسار الإدارة الذكية', 'stud': 'مسار الطالبة الذكية'}
APPS = {'prin': ['Copilot Studio', 'Power Automate', 'Microsoft Lists'], 'admin': ['Copilot Studio', 'Power Automate', 'Microsoft Lists'],
        'teach': ['Reading Coach', 'Microsoft Whiteboard', 'OneNote Class Notebook'], 'stud': ['Reading Coach', 'Microsoft Whiteboard', 'OneNote Class Notebook']}

def check(cond, label):
    RESULTS.append((bool(cond), label)); print(('✔ ' if cond else '✘ ') + label)

async def page(b, w, h=900):
    ctx = await b.new_context(viewport={'width': w, 'height': h})
    await ctx.route(re.compile(r'https://fonts\.(googleapis|gstatic)\.com/.*'), lambda r: r.abort())
    pg = await ctx.new_page()
    pg.on('pageerror', lambda e: ERRORS.append(f'{w}: {e}'))
    pg.on('console', lambda m: ERRORS.append(f'{w} console: {m.text}') if m.type == 'error' and 'ERR_FAILED' not in m.text else None)
    return ctx, pg

async def state(pg): return await pg.evaluate(f"JSON.parse(sessionStorage.getItem('{KEY}'))")

async def overflow(pg, label):
    d = await pg.evaluate("""(()=>{const W=document.documentElement.clientWidth;let bad=[];
      document.querySelectorAll('#u-view *, .u-bar *').forEach(e=>{const r=e.getBoundingClientRect();if(r.width&&(r.right>W+1||r.left<-1)&&!e.closest('svg'))bad.push(e.className&&e.className.baseVal===undefined?e.className:e.tagName)});
      return {sx:document.documentElement.scrollWidth-window.innerWidth,bad:bad.slice(0,4)}})()""")
    check(d['sx'] <= 0 and not d['bad'], f'{label}: لا تمرير أفقي ولا عناصر خارج الشاشة {d["bad"] if d["bad"] else ""}')

async def overlap(pg, sel, label):
    n = await pg.evaluate("""(sel)=>{const els=[...document.querySelectorAll(sel)];let c=0;
      for(let i=0;i<els.length;i++)for(let j=i+1;j<els.length;j++){const a=els[i].getBoundingClientRect(),b=els[j].getBoundingClientRect();
      if(a.width&&b.width&&a.left<b.right-1&&a.right>b.left+1&&a.top<b.bottom-1&&a.bottom>b.top+1)c++}return c}""", sel)
    check(n == 0, f'{label}: لا تداخل بين العناصر ({sel})')

async def main():
    if SHOTS: os.makedirs(SHOTS, exist_ok=True)
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome')

        # 1–3) الغلاف والتعريف والهوية وخيارا الدخول، على كل العروض
        for w in WIDTHS:
            ctx, pg = await page(b, w)
            await pg.goto(URL); await pg.wait_for_timeout(1300)
            txt = await pg.text_content('#u-view')
            if w == 1440:
                logo = await pg.evaluate("(()=>{const i=document.querySelector('.u-moe');return i.complete&&i.naturalWidth>0&&i.getAttribute('src')==='assets/moe-logo.svg'})()")
                check(logo, 'شعار وزارة التعليم الأصلي يُحمَّل')
                for t, lab in [('وج للطفولة المبكرة والروضة الملحقة بها والابتدائية 47', 'اسم المدرسة'), ('القيادة الذكية', 'اسم المبادرة'),
                               ('هيفاء خالد الثبيتي', 'اسم المديرة'), ('إعداد المبادرة وتنفيذها', 'عبارة الإعداد والتنفيذ'), (TAGLINE, 'العبارة التعريفية الجديدة')]:
                    check(t in txt, f'الغلاف: {lab}')
                check('التمكين الرقمي وتوظيف التقنيات' not in await pg.content(), 'لا أثر للعبارة التعريفية القديمة')
                counts = await pg.evaluate("""({intro:document.querySelectorAll('.u-intro p').length,goals:document.querySelectorAll('.u-goals li').length,
                   apps:document.querySelectorAll('.u-apps li').length,roles:document.querySelectorAll('.u-roles li').length,guide:document.querySelectorAll('.u-steps li').length,
                   vision:!!document.querySelector('.u-vision p')})""")
                check(counts == {'intro': 3, 'goals': 6, 'apps': 6, 'roles': 4, 'guide': 6, 'vision': True}, f'الصفحة التعريفية كاملة: المقدمة 3، والرؤية، والأهداف 6، والتطبيقات 6، والفئات 4، والدليل 6 ({counts})')
                v3 = await pg.evaluate("window.SL.content.initiative.about.intro")
                check(all(x in txt for x in v3), 'فقرات المقدمة مطابقة حرفيًا لمحتوى الكتيب V3')
                cta_hidden = await pg.evaluate("getComputedStyle(document.querySelector('.u-bar-nav')).visibility")
                await pg.evaluate("window.scrollTo(0,document.querySelector('.u-about').offsetTop)"); await pg.wait_for_timeout(500)
                cta_shown = await pg.evaluate("getComputedStyle(document.querySelector('.u-bar-nav')).visibility")
                check(cta_hidden == 'hidden' and cta_shown == 'visible', 'زر البدء في الشريط لا يتكرر مع زر الغلاف، ويظهر بعد تجاوزه')
                await pg.evaluate("window.scrollTo(0,0)")
            await overflow(pg, f'الرئيسية {w}px')
            await overlap(pg, '.u-hero-copy > *, .u-hero-art', f'الغلاف {w}px')
            if SHOTS and w in (390, 1440):
                tag = 'mobile' if w == 390 else 'desktop'
                await pg.screenshot(path=f'{SHOTS}/{tag}-01-cover.png')
                await pg.evaluate("window.scrollTo(0,0)"); await pg.wait_for_timeout(200)
                await pg.screenshot(path=f'{SHOTS}/{tag}-02-cover-and-about-full.png', full_page=True)
            # الانتقال إلى التعريف
            await pg.click('.u-hero [data-scroll]'); await pg.wait_for_timeout(700)
            check(await pg.evaluate("document.activeElement.id") == 'u-about', f'{w}px: زر «تعرّفي على المبادرة» ينقل إلى التعريف')
            await pg.evaluate("window.scrollTo(0,0)"); await pg.click('.u-hero [data-go=entry]'); await pg.wait_for_selector('.u-entry')
            await pg.wait_for_timeout(600)
            cards = await pg.eval_on_selector_all('.u-entry-card', 'e=>e.map(x=>x.querySelector(".u-ec-t").textContent.trim())')
            check(cards == ['ابدئي رحلتكِ المعرفية', 'تصفحي الكتيب الإلكتروني'], f'{w}px: خيارا الدخول فقط وبالعناوين المعتمدة')
            big = await pg.evaluate("(()=>{const [a,b]=[...document.querySelectorAll('.u-entry-card')].map(e=>e.getBoundingClientRect());return a.width*a.height>=b.width*b.height})()")
            check(big, f'{w}px: الرحلة المعرفية هي الخيار الأبرز')
            await overflow(pg, f'طريقة الدخول {w}px')
            await overlap(pg, '.u-entry-card', f'طريقة الدخول {w}px')
            if SHOTS and w in (390, 1440):
                await pg.screenshot(path=f'{SHOTS}/{"mobile" if w == 390 else "desktop"}-03-entry.png', full_page=True)
            await pg.click('[data-mode=journey]'); await pg.wait_for_selector('.u-setup'); await pg.wait_for_timeout(600)
            await overflow(pg, f'اختيار المسار {w}px')
            await overlap(pg, '.u-track', f'المسارات {w}px')
            if SHOTS and w in (390, 1440):
                await pg.click('.u-track input[value=teach] + .u-track-box'); await pg.fill('#u-name', 'نورة عبدالله السالم'); await pg.wait_for_timeout(300)
                await pg.screenshot(path=f'{SHOTS}/{"mobile" if w == 390 else "desktop"}-04-tracks-journey.png', full_page=True)
            await ctx.close()

        # 4–8) المسارات الأربعة، والتحقق من الاسم، والتصفح الحر، والحفظ، والرجوع
        ctx, pg = await page(b, 390, 844)
        await pg.goto(URL + '#/entry'); await pg.wait_for_selector('.u-entry')
        await pg.click('[data-mode=journey]'); await pg.wait_for_selector('.u-setup')
        for tid, tname in TRACKS.items():
            box = pg.locator(f'.u-track input[value={tid}] + .u-track-box')
            t = await box.text_content()
            check(tname in t and all(a in t for a in APPS[tid]), f'{tname}: الاسم الحرفي والتطبيقات الثلاثة المعتمدة')
            await box.click(); st = await state(pg)
            check(st['track'] == tid, f'اختيار {tname} يُحفظ بمعرّفه «{tid}»')
        # التحقق من الاسم
        await pg.click('.u-track input[value=stud] + .u-track-box')
        for bad, why in [('', 'فارغ'), ('سارة', 'كلمة واحدة'), ('سارة 12 علي', 'أرقام'), ('<img src=x onerror=alert(1)>', 'وسوم HTML')]:
            await pg.fill('#u-name', bad); await pg.click('#u-setup button[type=submit]')
            err = await pg.text_content('#u-name-err')
            check(err and await pg.query_selector('.u-setup') is not None, f'رفض الاسم: {why} («{err}»)')
        await pg.fill('#u-name', 'أ' * 40 + ' ' + 'ب' * 40)
        check(len(await pg.input_value('#u-name')) <= 60, 'حقل الاسم لا يقبل أكثر من 60 حرفًا')
        await pg.fill('#u-name', '  لمى   فهد القحطاني  ')
        await pg.click('#u-setup button[type=submit]'); await pg.wait_for_selector('.u-pending')
        st = await state(pg)
        check(st['mode'] == 'journey' and st['track'] == 'stud' and st['name'] == 'لمى فهد القحطاني' and st['screen'] == 'pre', 'حفظ طريقة الدخول والمسار والاسم المنقّى مؤقتًا')
        pend = await pg.text_content('.u-pending')
        check('معاينة تجريبية' in pend and 'الخطوة الثانية' in pend and 'لا يبدأ أي قياس' in pend, 'نقطة القياس القبلي حالة تجريبية واضحة ولا تدّعي الاكتمال')
        check(await pg.query_selector('.u-pending .u-opt, .u-pending .opts, .u-pending input') is None, 'لا قياس فعلي في هذه الخطوة')
        if SHOTS: await pg.wait_for_timeout(700); await pg.screenshot(path=f'{SHOTS}/mobile-05-pre-placeholder.png', full_page=True)
        # التحديث يعيد الشاشة والاختيارات
        await pg.reload(); await pg.wait_for_selector('.u-pending')
        check('لمى فهد القحطاني' in await pg.text_content('.u-sum-name'), 'بعد التحديث: الشاشة والاختيارات محفوظة')
        # الرجوع بزر المتصفح وتعديل الاختيارات قبل بدء القياس
        await pg.go_back(); await pg.wait_for_selector('.u-setup')
        checked = await pg.evaluate("document.querySelector('input[name=u-track]:checked').value")
        check(checked == 'stud' and await pg.input_value('#u-name') == 'لمى فهد القحطاني', 'زر الرجوع يعيد اختيار المسار مع الاختيارات المحفوظة')
        await pg.click('.u-track input[value=admin] + .u-track-box'); await pg.fill('#u-name', 'ريم سعد العتيبي')
        await pg.click('#u-setup button[type=submit]'); await pg.wait_for_selector('.u-pending')
        st = await state(pg)
        check(st['track'] == 'admin' and st['name'] == 'ريم سعد العتيبي', 'تغيير المسار والاسم قبل بدء القياس')
        # الحراسة: لا قفز إلى نقطة القياس دون اسم
        await pg.evaluate(f"(()=>{{const s=JSON.parse(sessionStorage.getItem('{KEY}'));s.name=null;sessionStorage.setItem('{KEY}',JSON.stringify(s))}})()")
        await pg.goto(URL + '#/pre'); await pg.wait_for_timeout(300)
        check(await pg.query_selector('.u-setup') is not None, 'لا وصول إلى نقطة القياس القبلي دون اسم صالح')
        # التصفح الحر: لا اسم ولا بيانات شخصية
        await pg.click('#u-view [data-go=entry]'); await pg.wait_for_selector('.u-entry')
        await pg.click('[data-mode=browse]'); await pg.wait_for_selector('.u-setup')
        check(await pg.query_selector('#u-name') is None and 'الاسم' not in await pg.text_content('.u-setup'), 'التصفح الحر: لا حقل اسم ولا طلب بيانات شخصية')
        st = await state(pg); check(st['mode'] == 'browse' and st['name'] is None, 'التحول إلى التصفح الحر يمحو أي اسم محفوظ')
        if SHOTS: await pg.wait_for_timeout(700); await pg.screenshot(path=f'{SHOTS}/mobile-06-tracks-browse.png', full_page=True)
        pre = await pg.evaluate("(document.querySelector('input[name=u-track]:checked')||{}).value")
        check(pre == 'admin', 'المسار المختار سابقًا يبقى محددًا عند تغيير طريقة الدخول (لا يُطلب اختياره مجددًا)')
        await pg.click('.u-track input[value=all] + .u-track-box'); await pg.click('#u-setup button[type=submit]'); await pg.wait_for_selector('.u-pending')
        st = await state(pg)
        check(st['screen'] == 'booklet' and st['track'] == 'all' and st['name'] is None, 'نقطة دخول الكتيب: محفوظة دون اسم')
        check('معاينة تجريبية' in await pg.text_content('.u-pending'), 'نقطة دخول الكتيب حالة تجريبية واضحة')
        # العودة إلى الرحلة: «جميع التطبيقات» ليس مسارًا للرحلة
        await pg.click('#u-view [data-go=setup]'); await pg.click('#u-view [data-go=entry]'); await pg.click('[data-mode=journey]'); await pg.wait_for_selector('.u-setup')
        st = await state(pg)
        check(st['track'] is None and await pg.query_selector('input[value=all]') is None, 'في الرحلة المعرفية تظهر المسارات الأربعة فقط')
        await pg.evaluate(f"sessionStorage.removeItem('{KEY}')"); await pg.goto(URL + '#/entry'); await pg.wait_for_selector('.u-entry')
        await pg.click('[data-mode=browse]'); await pg.wait_for_selector('.u-setup'); await pg.click('#u-setup button[type=submit]')
        check(await pg.text_content('#u-track-err') != '' and await pg.query_selector('.u-setup') is not None, 'يُطلب اختيار المسار قبل المتابعة')
        # حقن عبر التخزين: يُعرض نصًا
        await pg.evaluate(f"""sessionStorage.setItem('{KEY}',JSON.stringify({{v:1,mode:'journey',track:'teach',name:'<img src=x onerror="window.__x=1"> سارة',screen:'setup',startedAt:null}}))""")
        await pg.goto(URL + '#/setup'); await pg.wait_for_selector('.u-setup')
        check(await pg.evaluate("document.querySelectorAll('#u-view img:not(.u-moe)').length") == 0 and await pg.evaluate('window.__x') is None, 'الاسم يُعرض نصًا آمنًا حتى لو عُدّل التخزين')
        await pg.evaluate(f"sessionStorage.setItem('{KEY}','{{broken')"); await pg.goto(URL); await pg.wait_for_timeout(300)
        check(await pg.query_selector('.u-hero') is not None, 'بيانات التخزين التالفة لا تعطل المنصة')
        await ctx.close()
        await b.close()

    fails = [l for ok, l in RESULTS if not ok]
    print(f'\nالنتيجة: {len(RESULTS) - len(fails)}/{len(RESULTS)} ناجح')
    print('أخطاء JavaScript:', ERRORS if ERRORS else 'لا يوجد')
    if SHOTS:
        json.dump({'passed': len(RESULTS) - len(fails), 'total': len(RESULTS), 'fails': fails, 'js_errors': ERRORS, 'checks': [[ok, l] for ok, l in RESULTS]},
                  open(os.path.join(SHOTS, '..', 'test-results.json'), 'w'), ensure_ascii=False, indent=1)
    sys.exit(1 if fails or ERRORS else 0)

asyncio.run(main())
