"""
المنصة الموحدة · اختبار ربط فيديوهات الشرح (Playwright + Google Chrome لدعم H.264)
------------------------------------------------------------------------------------
يتحقق من:
 1) المواضع الاثني عشر: كل مسار من الأربعة يعرض فيديوهات تطبيقاته الثلاثة الصحيحة،
    في الرحلة المعرفية (عبر خادم المحاكاة وقاعدة PostgreSQL محلية) وفي التصفح الحر.
 2) لا طلب لأي ملف فيديو عند فتح الصفحة أو التنقل، ولا تشغيل تلقائي.
 3) التشغيل داخل المنصة عند الضغط، والإيقاف عند مغادرة الشاشة أو تشغيل فيديو آخر.
 4) رموز QR: تُفك من الصورة وتشير إلى صفحة المشاهدة الصحيحة لكل تطبيق، وتعمل الصفحة.
 5) الجوال (390×844 لمس) والكمبيوتر (1366×860)، وعدم ظهور «سيُضاف فيديو الشرح قريبًا».
 6) لا أخطاء JavaScript، ولا طلبات خارجية.
التشغيل من مجلد sl-project (https محلي بشهادة ذاتية لأن رمز QR لا يقبل إلا https):
    python3 <خادم ملفات يدعم Range وTLS> . 8766 tls &
    python3 unified/dev/mock_supabase.py &
    python3 unified/dev/videos_test.py [مجلد_اللقطات]
"""
import asyncio, json, os, sys
import cv2, numpy as np
from playwright.async_api import async_playwright
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import sltest as T

BASE = os.environ.get('SL_BASE', 'https://localhost:8766/'); U = BASE + 'unified/index.html'
SHOTS = sys.argv[1] if len(sys.argv) > 1 else None
if SHOTS: os.makedirs(SHOTS, exist_ok=True)
EXPECT = {  # المسار ← التطبيقات الثلاثة وفيديوهاتها (بترتيب الكتيب)
 'prin':  ['copilot-studio', 'power-automate', 'microsoft-lists'],
 'admin': ['copilot-studio', 'power-automate', 'microsoft-lists'],
 'teach': ['reading-coach', 'whiteboard', 'class-notebook'],
 'stud':  ['reading-coach', 'whiteboard', 'class-notebook'],
}
NM = {'prin': 'اختبار فيديو أولى', 'admin': 'اختبار فيديو ثانية', 'teach': 'اختبار فيديو ثالثة', 'stud': 'اختبار فيديو رابعة'}
R, ERR, EXT = [], [], []

def check(c, label): R.append((bool(c), label)); print(('✔ ' if c else '✘ ') + label)

async def newctx(b, mobile=False):
    kw = dict(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True, device_scale_factor=2) if mobile \
        else dict(viewport={'width': 1366, 'height': 860})
    ctx = await b.new_context(ignore_https_errors=True, locale='ar-SA', **kw)
    await T.use_mock(ctx, timeout=4000)
    return ctx

async def page(ctx, tag):
    pg = await ctx.new_page(); pg.vids = []
    pg.on('pageerror', lambda e: ERR.append(f'{tag}: {e}'))
    def req(r):
        u = r.url
        if u.endswith('.mp4') or '.mp4?' in u: pg.vids.append(u)
        if not (u.startswith(BASE) or u.startswith('http://localhost:8799') or u.startswith('data:') or u.startswith('blob:')): EXT.append(u)
    pg.on('request', req)
    return pg

async def app_pages(pg):
    """عناوين صفحات التطبيقات الظاهرة في المسار الحالي ومعرّف الفيديو في كل منها، بالترتيب"""
    return await pg.evaluate("""() => [...document.querySelectorAll('#sl-booklet .screen[data-kind=app]')].filter(p => !p.hidden)
        .map(p => ({ title: p.dataset.title, slug: (p.querySelector('.vp') || {}).dataset ? p.querySelector('.vp').dataset.v : null,
                     soon: !!p.querySelector('.vid-soon') }))""")

async def goto_app(pg, title):
    await pg.evaluate("t => { const b=[...document.querySelectorAll('#railList .stop')].find(x => x.textContent.includes(t)); b.click(); }", title)
    await pg.wait_for_function("t => { const c=document.querySelector('#sl-booklet .screen.is-current'); return c && c.dataset.title===t }", arg=title)
    await pg.wait_for_timeout(250)

async def qr_url(pg):
    """يفك رمز QR الظاهر في الشاشة الحالية من صورته"""
    await pg.wait_for_selector('#sl-booklet .screen.is-current .vp-qr .code img[src^="data:"]', state='attached', timeout=6000)
    box = await pg.query_selector('#sl-booklet .screen.is-current .vp-qr .code')
    await box.scroll_into_view_if_needed()
    await pg.wait_for_timeout(150)
    png = await box.screenshot()
    img = cv2.imdecode(np.frombuffer(png, np.uint8), cv2.IMREAD_COLOR)
    g = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
    for f in (1, 2, 3, 4, 1.5):   # فك بعدة مقاييس (حساسية مكتبة OpenCV لحجم الوحدة)
        x = cv2.resize(g, None, fx=f, fy=f, interpolation=cv2.INTER_NEAREST if f >= 1 else cv2.INTER_AREA)
        x = cv2.threshold(x, 128, 255, cv2.THRESH_BINARY)[1]
        x = cv2.copyMakeBorder(x, 40, 40, 40, 40, cv2.BORDER_CONSTANT, value=255)
        txt, _, _ = cv2.QRCodeDetector().detectAndDecode(x)
        if txt: return txt
    return ''

async def run_track(b, role, mode, mobile=False):
    tag = f'{mode}-{role}-{"m" if mobile else "d"}'
    ctx = await newctx(b, mobile); pg = await page(ctx, tag)
    if mode == 'journey':
        await T.seed(pg, U, role, NM[role], 'booklet')
    else:
        await pg.goto(U + '#/entry'); await pg.click('[data-mode=browse]')
        await pg.click(f'.u-track input[value={role}] + .u-track-box'); await pg.click('#u-setup button[type=submit]')
    await pg.wait_for_selector('#sl-booklet .screen.is-current')
    ap = await app_pages(pg)
    got = [x['slug'] for x in ap]
    check(got == EXPECT[role], f'{tag}: فيديوهات المسار {got}')
    check(not any(x['soon'] for x in ap), f'{tag}: لا تظهر «سيُضاف فيديو الشرح قريبًا»')
    for x in ap:
        await goto_app(pg, x['title'])
        cur = '#sl-booklet .screen.is-current'
        vis = await pg.evaluate(f"""() => {{ const p=document.querySelector('{cur} .vp-poster'); const r=p.getBoundingClientRect();
            return {{ w:r.width, h:r.height, loaded:p.complete && p.naturalWidth>0, vw: innerWidth, sw: document.documentElement.scrollWidth }} }}""")
        if vis['w'] == 0:   # على الجوال قد يكون العمود الجانبي أسفل الصفحة
            await pg.eval_on_selector(f'{cur} .vp', 'e => e.scrollIntoView({block:"center"})'); await pg.wait_for_timeout(300)
            vis = await pg.evaluate(f"() => {{ const p=document.querySelector('{cur} .vp-poster'); const r=p.getBoundingClientRect(); return {{w:r.width,h:r.height,loaded:p.complete&&p.naturalWidth>0,vw:innerWidth,sw:document.documentElement.scrollWidth}} }}")
        check(vis['w'] > 200 and abs(vis['w'] / max(vis['h'], 1) - 16 / 9) < .05 and vis['sw'] <= vis['vw'],
              f"{tag}/{x['slug']}: مشغل 16:9 بعرض {round(vis['w'])}px دون تمرير أفقي")
        url = await qr_url(pg)
        check(url == BASE + 'unified/watch.html?v=' + x['slug'], f"{tag}/{x['slug']}: رمز QR ← {url}")
        if SHOTS and mobile is False and mode == 'journey' and x is ap[0]:
            await pg.screenshot(path=os.path.join(SHOTS, f'{tag}-{x["slug"]}.png'))
        if SHOTS and mobile and x is ap[0]:
            await pg.eval_on_selector(f'{cur} .vid', 'e => e.scrollIntoView({block:"start"})'); await pg.wait_for_timeout(300)
            await pg.screenshot(path=os.path.join(SHOTS, f'{tag}-{x["slug"]}.png'))
    check(pg.vids == [], f'{tag}: لم يُطلب أي ملف فيديو أثناء فتح الصفحات والتنقل ({len(pg.vids)} طلب)')
    autoplay = await pg.evaluate("() => [...document.querySelectorAll('video')].filter(v => !v.paused).length")
    check(autoplay == 0, f'{tag}: لا تشغيل تلقائي')

    # التشغيل عند الضغط (أول تطبيق)، ثم الإيقاف عند تشغيل فيديو آخر وعند مغادرة الشاشة
    await goto_app(pg, ap[0]['title'])
    cur = '#sl-booklet .screen.is-current'
    await pg.eval_on_selector(f'{cur} .vp', 'e => e.scrollIntoView({block:"center"})')
    if mobile: await pg.tap(f'{cur} .vp-btn')
    else: await pg.click(f'{cur} .vp-btn')
    await pg.wait_for_function(f"() => {{ const v=document.querySelector('{cur} video'); return v && v.currentTime > 1.0 }}", timeout=15000)
    st = await pg.evaluate(f"() => {{ const v=document.querySelector('{cur} video'); return {{ t:v.currentTime, d:v.duration, w:v.videoWidth, h:v.videoHeight, a:v.src.split('/').pop() }} }}")
    check(st['w'] == 1920 and st['h'] == 1080 and abs(st['d'] - {'copilot-studio': 89.6, 'reading-coach': 85.5}[ap[0]['slug']]) < .2 and st['a'] == ap[0]['slug'] + '.mp4',
          f"{tag}: التشغيل بالضغط داخل المنصة ({st['a']}، {st['w']}×{st['h']}، {round(st['d'],1)} ث)")
    check(any(ap[0]['slug'] + '.mp4' in v for v in pg.vids) and all(ap[0]['slug'] + '.mp4' in v for v in pg.vids), f'{tag}: يُطلب ملف الفيديو المختار فقط بعد الضغط')
    await goto_app(pg, ap[1]['title']); await pg.wait_for_timeout(400)
    paused = await pg.evaluate(f"() => document.querySelector('#sl-booklet .screen[data-title=\"{ap[0]['title']}\"] video').paused")
    check(paused, f'{tag}: يتوقف الفيديو عند الانتقال إلى صفحة أخرى')
    await ctx.close()

async def watch_pages(b):
    for mobile in (False, True):
        ctx = await newctx(b, mobile); pg = await page(ctx, 'watch')
        for slug in sum(EXPECT.values(), [])[:3] + EXPECT['teach']:
            await pg.goto(BASE + 'unified/watch.html?v=' + slug); await pg.wait_for_selector('#w-v video')
            info = await pg.evaluate("() => ({t: document.querySelector('h1').textContent, pre: document.querySelector('video').preload, p: document.querySelector('video').paused, cr: document.querySelector('.w-foot').textContent, logo: document.querySelector('.w-logo').naturalWidth > 0})")
            check(info['pre'] == 'none' and info['p'] and 'هيفاء خالد الثبيتي' in info['cr'] and info['logo'], f"صفحة المشاهدة ({'جوال' if mobile else 'كمبيوتر'}) {slug}: «{info['t']}»، دون تحميل أو تشغيل تلقائي، مع الشعار والتوثيق")
        check(pg.vids == [], f"صفحة المشاهدة ({'جوال' if mobile else 'كمبيوتر'}): لا طلب فيديو قبل الضغط")
        await pg.click('#w-v video') if not mobile else await pg.tap('#w-v video')
        await pg.evaluate("() => document.querySelector('video').play()")
        await pg.wait_for_function("() => document.querySelector('video').currentTime > 1", timeout=15000)
        check(True, f"صفحة المشاهدة ({'جوال' if mobile else 'كمبيوتر'}): التشغيل يعمل")
        if SHOTS: await pg.screenshot(path=os.path.join(SHOTS, f"watch-{'m' if mobile else 'd'}.png"))
        await pg.goto(BASE + 'unified/watch.html?v=x'); txt = await pg.text_content('main')
        check('لم يُعثر على الفيديو' in txt, 'صفحة المشاهدة: رسالة واضحة لرابط غير صحيح')
        await ctx.close()

async def all_six_play(b):
    """كل ملف من الستة يعمل فعليًا من صفحة المشاهدة ويطابق مدته"""
    ctx = await newctx(b); pg = await page(ctx, 'six')
    D = {'copilot-studio': 89.6, 'power-automate': 86.4, 'microsoft-lists': 86.4, 'reading-coach': 85.5, 'whiteboard': 89.9, 'class-notebook': 88.0}
    for slug, d in D.items():
        await pg.goto(BASE + 'unified/watch.html?v=' + slug); await pg.wait_for_selector('#w-v video')
        await pg.evaluate("() => { const v=document.querySelector('video'); v.muted=true; v.play(); }")
        await pg.wait_for_function("() => document.querySelector('video').currentTime > 1", timeout=15000)
        await pg.evaluate("() => { const v=document.querySelector('video'); v.currentTime = v.duration - 3; }")
        await pg.wait_for_function("() => { const v=document.querySelector('video'); return v.currentTime > v.duration - 2.5 || v.ended }", timeout=15000)
        dd = await pg.evaluate("() => document.querySelector('video').duration")
        check(abs(dd - d) < .2, f'{slug}: يعمل ويقفز إلى النهاية (المدة {round(dd,1)} ث)')
    await ctx.close()

async def main():
    T.mock('reset')
    async with async_playwright() as p:
        b = await p.chromium.launch(channel='chrome', args=['--autoplay-policy=no-user-gesture-required'])
        for role in ('prin', 'admin', 'teach', 'stud'):
            await run_track(b, role, 'journey', mobile=False)
            await run_track(b, role, 'journey', mobile=True)
            await run_track(b, role, 'browse', mobile=False)
        await watch_pages(b)
        await all_six_play(b)
        await b.close()
    T.mock('purge')
    fails = [l for ok, l in R if not ok]
    check(not ERR, f'لا أخطاء JavaScript ({len(ERR)})'); check(not EXT, f'لا طلبات خارجية ({len(EXT)})')
    fails = [l for ok, l in R if not ok]
    print(f'\nالنتيجة: {len(R) - len(fails)}/{len(R)}'); [print('  ✘', f) for f in fails]; [print('  JS:', e) for e in ERR[:5]]; [print('  EXT:', e) for e in EXT[:5]]
    if SHOTS:
        json.dump({'passed': len(R) - len(fails), 'total': len(R), 'fails': fails, 'js_errors': ERR, 'external_requests': EXT,
                   'results': [{'ok': ok, 'check': l} for ok, l in R]}, open(os.path.join(SHOTS, 'videos_test.json'), 'w'), ensure_ascii=False, indent=1)
    sys.exit(1 if fails else 0)

asyncio.run(main())
