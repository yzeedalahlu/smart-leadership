"""
منصة قياس الأثر · اختبار شامل للمرحلة الأولى (Playwright + Chromium)
التشغيل من مجلد sl-project:
    python3 -m http.server 8765
    python3 platform/dev/e2e_test.py [مجلد_اللقطات]
    معاينة محلية بالتوقيع (لا تُرفع نتائجها):
    python3 platform/dev/e2e_test.py <مجلد_خارج_المستودع> --signature <مسار_صورة_التوقيع>
يختبر: المسارات الأربعة حتى الشهادة، دقة الحساب، حالات التحسن والثبات
والانخفاض، منع التجاوز، العودة من الكتيب وتحديث الصفحة، الأسماء الطويلة،
حقن HTML، الطباعة في صفحة واحدة، الجوال والكمبيوتر، وأخطاء JavaScript.
"""
import asyncio, json, os, re, sys
from playwright.async_api import async_playwright

URL = 'http://localhost:8765/platform/index.html'
ARGS = sys.argv[1:]
SIG = None
if '--signature' in ARGS:   # معاينة محلية بالتوقيع الحقيقي: مسار الصورة خارج المستودع
    i = ARGS.index('--signature'); SIG = ARGS[i + 1]; del ARGS[i:i + 2]
SHOTS = ARGS[0] if ARGS else None
SIG_JS = None
if SIG:
    import base64
    SIG_JS = "window.SL_SIGNATURE={src:'data:image/png;base64," + base64.b64encode(open(SIG, 'rb').read()).decode() + "'};"

RESULTS, ERRORS = [], []
DESK = {'width': 1440, 'height': 900}
MOB = {'width': 390, 'height': 844}

def check(cond, label):
    RESULTS.append((bool(cond), label))
    print(('✔ ' if cond else '✘ ') + label)

async def new_page(browser, vp, dpr=1):
    ctx = await browser.new_context(viewport=vp, device_scale_factor=dpr)
    if SIG_JS: await ctx.add_init_script(SIG_JS)
    pg = await ctx.new_page()
    await ctx.route(re.compile(r'https://(fonts\.googleapis|fonts\.gstatic)\.com/.*'), lambda r: r.abort())
    await ctx.route('https://testhaifa.netlify.app/**', lambda r: r.fulfill(status=200, content_type='text/html', body='<html dir=rtl><body>الكتيب (محاكاة)</body></html>'))
    pg.on('pageerror', lambda e: ERRORS.append(f'{vp["width"]}: {e}'))
    pg.on('console', lambda m: ERRORS.append(f'console {m.text}') if m.type == 'error' and 'ERR_FAILED' not in m.text else None)
    return ctx, pg

async def shot(pg, name, full=False):
    if SHOTS:
        await pg.wait_for_timeout(250)
        await pg.screenshot(path=os.path.join(SHOTS, name + '.png'), full_page=full)

async def no_hscroll(pg, label):
    over = await pg.evaluate('document.documentElement.scrollWidth - window.innerWidth')
    check(over <= 1, f'{label}: لا تمرير أفقي ({over}px)')

async def answer_phase(pg, ph, pattern, qs, shots_prefix=None, snap=False):
    """pattern: قائمة True/False لكل سؤال (صحيح/خطأ)"""
    await pg.click('[data-act=begin]')
    for i, ok in enumerate(pattern):
        await pg.wait_for_selector(f'.qcount b:text-is("{i+1}")')
        ans = qs[i]['answer']
        pick = ans if ok else (ans + 1) % 3
        # لا تظهر صحة الإجابة أثناء القياس
        await pg.click(f'.opt[data-opt="{pick}"]')
        if i == 0:
            fb = await pg.evaluate("document.querySelectorAll('.opt.correct,.opt.wrong,[data-correct]').length")
            check(fb == 0, f'{ph}: لا تظهر صحة الإجابة بعد الاختيار')
            if snap: await shot(pg, shots_prefix + '-question')
        await pg.wait_for_timeout(560)
    await pg.wait_for_selector('.review')

async def submit(pg):
    await pg.click('[data-act=submit]')
    await pg.wait_for_selector('#modal[open]')
    await pg.click('#modal-yes')

async def journey(browser, vp, role, name, pre_pat, post_pat, tag, snaps=False):
    ctx, pg = await new_page(browser, vp)
    await pg.goto(URL)
    sets = await pg.evaluate('window.SL_QUESTIONS.sets')
    content = await pg.evaluate('window.SL_CONTENT')
    pre_qs, post_qs = sets[role]['pre'], sets[role]['post']
    foot = await pg.text_content('.home-foot')
    check('مبادرة للتمكين القيادي باستخدام أدوات الذكاء الاصطناعي وتطبيقات منصة مدرستي' in foot and 'التمكين الرقمي وتوظيف' not in await pg.content(), f'{tag}: العبارة التعريفية الجديدة في الهامش السفلي، ولا أثر للقديمة')
    check(content['school'] in await pg.text_content('.school'), f'{tag}: اسم المدرسة في الواجهة الرئيسية دون تغيير')
    if snaps: await shot(pg, f'{tag}-01-home', full=True)
    await no_hscroll(pg, f'{tag} الرئيسية')

    # التحقق من الاسم قبل البدء
    await pg.click(f'.role input[value={role}] + .role-box')
    await pg.click('#start button[type=submit]')
    check(await pg.text_content('#nm-err') != '', f'{tag}: يمنع البدء دون اسم')
    await pg.fill('#nm', name)
    await pg.click('#start button[type=submit]')
    await pg.wait_for_selector('.intro')
    check(content['roles'][role]['track'] in await pg.text_content('.intro .kicker'), f'{tag}: اسم المسار المعتمد في شاشة القياس')
    if snaps: await pg.wait_for_timeout(500); await shot(pg, f'{tag}-02-intro')

    # القياس القبلي، مع تحديث الصفحة في منتصفه
    await pg.click('[data-act=begin]')
    for i in range(3):
        await pg.click(f'.opt[data-opt="{pre_qs[i]["answer"] if pre_pat[i] else (pre_qs[i]["answer"]+1)%3}"]')
        if i == 0 and snaps: await shot(pg, f'{tag}-03-question')
        await pg.wait_for_timeout(560)
    await pg.reload(); await pg.wait_for_selector('.qcard')
    cnt = await pg.text_content('.qcount')
    check('4' in cnt, f'{tag}: بعد التحديث يعود إلى السؤال 4 نفسه ({cnt.strip()})')
    answered = await pg.evaluate("document.querySelectorAll('.qbar button.ok').length")
    check(answered == 3, f'{tag}: الإجابات الثلاث محفوظة بعد التحديث')
    for i in range(3, 6):
        await pg.click(f'.opt[data-opt="{pre_qs[i]["answer"] if pre_pat[i] else (pre_qs[i]["answer"]+1)%3}"]')
        await pg.wait_for_timeout(560)
    await pg.wait_for_selector('.review')
    if snaps: await shot(pg, f'{tag}-04-review', full=True)
    await no_hscroll(pg, f'{tag} المراجعة')
    # تعديل إجابة من المراجعة ثم العودة
    await pg.click('[data-edit="0"]'); await pg.wait_for_selector('.qcard')
    sel = await pg.get_attribute('.opt[aria-checked=true]', 'data-opt')
    check(sel is not None, f'{tag}: المراجعة تفتح السؤال مع إجابته المحفوظة')
    await pg.goto(URL); await pg.wait_for_selector('.qcard')
    for _ in range(5): await pg.click('[data-act=next]'); await pg.wait_for_timeout(80)
    await pg.click('[data-act=next]'); await pg.wait_for_selector('.review')
    await pg.click('[data-act=submit]'); await pg.wait_for_selector('#modal[open]')
    if snaps: await shot(pg, f'{tag}-05-confirm')
    await pg.click('#modal-no'); await pg.wait_for_timeout(200)
    check(await pg.query_selector('.review') is not None, f'{tag}: إلغاء التأكيد يبقي المراجعة')
    await submit(pg)
    await pg.wait_for_selector('.bridge')
    st = await pg.evaluate("JSON.parse(sessionStorage.getItem('sl-impact-journey'))")
    exp_pre = sum(pre_pat)
    check(st['pre']['correct'] == exp_pre and st['pre']['percent'] == round(exp_pre / 6 * 100), f'{tag}: نتيجة القبلي {st["pre"]["correct"]}/6 = {st["pre"]["percent"]}%')

    # لا إعادة للقبلي: محاولة الرجوع بالتلاعب بالمرحلة
    await pg.evaluate("(()=>{const s=JSON.parse(sessionStorage.getItem('sl-impact-journey'));s.stage='pre';s.pre.reviewing=true;sessionStorage.setItem('sl-impact-journey',JSON.stringify(s))})()")
    await pg.reload(); await pg.wait_for_timeout(200)
    check(await pg.query_selector('.bridge') is not None, f'{tag}: لا يمكن إعادة القبلي بعد اعتماده')
    # لا تجاوز للبعدي قبل الإقرار
    await pg.evaluate("(()=>{const s=JSON.parse(sessionStorage.getItem('sl-impact-journey'));s.stage='cert';sessionStorage.setItem('sl-impact-journey',JSON.stringify(s))})()")
    await pg.reload(); await pg.wait_for_timeout(200)
    check(await pg.query_selector('.bridge') is not None, f'{tag}: لا وصول للشهادة قبل الإقرار والقياس البعدي')
    dis = await pg.get_attribute('[data-act=post]', 'disabled')
    check(dis is not None, f'{tag}: زر القياس البعدي معطل قبل الإقرار')
    if snaps: await pg.wait_for_timeout(1800); await shot(pg, f'{tag}-06-bridge', full=True)
    await no_hscroll(pg, f'{tag} الكتيب')

    # فتح الكتيب في تبويب جديد ثم العودة والتحديث
    href = await pg.get_attribute('#open-book', 'href'); tgt = await pg.get_attribute('#open-book', 'target')
    check(href == content['bookletUrl'] and tgt == '_blank', f'{tag}: رابط الكتيب يفتح في تبويب جديد')
    async with ctx.expect_page() as pop:
        await pg.click('#open-book')
    bp = await pop.value; await bp.wait_for_load_state(); await bp.close()
    await pg.bring_to_front(); await pg.reload(); await pg.wait_for_selector('.bridge')
    check(not await pg.is_hidden('#opened'), f'{tag}: الحالة محفوظة بعد العودة من الكتيب والتحديث')
    await pg.click('.ack-c')
    await pg.click('[data-act=post]')
    await pg.wait_for_selector('.intro')

    # القياس البعدي: لا اعتماد قبل إكمال الأسئلة
    await pg.click('[data-act=begin]')
    for i in range(5):
        await pg.click(f'.opt[data-opt="{post_qs[i]["answer"] if post_pat[i] else (post_qs[i]["answer"]+1)%3}"]'); await pg.wait_for_timeout(560)
    await pg.evaluate("(()=>{const s=JSON.parse(sessionStorage.getItem('sl-impact-journey'));s.post.reviewing=true;sessionStorage.setItem('sl-impact-journey',JSON.stringify(s))})()")
    await pg.reload(); await pg.wait_for_selector('.review')
    check(await pg.get_attribute('[data-act=submit]', 'disabled') is not None, f'{tag}: يمنع اعتماد البعدي قبل الإجابة عن جميع الأسئلة')
    await pg.click('[data-edit="5"]'); await pg.wait_for_selector('.qcard')
    i = 5
    await pg.click(f'.opt[data-opt="{post_qs[i]["answer"] if post_pat[i] else (post_qs[i]["answer"]+1)%3}"]')
    await pg.wait_for_selector('.review')
    await submit(pg)
    await pg.wait_for_selector('.result'); await pg.wait_for_timeout(1800)
    st = await pg.evaluate("JSON.parse(sessionStorage.getItem('sl-impact-journey'))")
    pre_p, post_p = round(sum(pre_pat) / 6 * 100), round(sum(post_pat) / 6 * 100)
    db = sum(post_pat) - sum(pre_pat)
    d = (1 if db > 0 else -1 if db < 0 else 0) * round(abs(db) * 100 / 6)   # الفرق الدقيق من عدد الإجابات
    kind = 'up' if d > 0 else 'down' if d < 0 else ('fullSame' if pre_p == 100 else 'same')
    page_kind = await pg.get_attribute('.result', 'data-kind')
    check(st['post']['percent'] == post_p and page_kind == kind, f'{tag}: البعدي {post_p}% والحالة «{kind}»')
    stats = await pg.eval_on_selector_all('.st b', 'e=>e.map(x=>x.textContent.trim())')
    sign = '+' if d > 0 else '−' if d < 0 else ''
    check(stats == [f'{pre_p}%', f'{post_p}%', f'{sign}{abs(d)}'], f'{tag}: الأرقام المعروضة {stats}')
    msg = await pg.text_content('.rs-msg')
    check((str(abs(d)) in msg) if d else ('متساوية' in msg or 'جميع' in msg), f'{tag}: رسالة الأثر متسقة مع النتيجة')
    check(st['completedAt'] == st['post']['submittedAt'], f'{tag}: تاريخ الإتمام = اعتماد البعدي')
    check(abs(st['post']['percentExact'] - sum(post_pat) / 6 * 100) < .01, f'{tag}: النسبة الدقيقة محفوظة ({st["post"]["percentExact"]})')
    check(r_track := (content['roles'][role]['track'] in await pg.text_content('.rs-role')), f'{tag}: اسم المسار المعتمد في صفحة النتيجة')
    if snaps: await shot(pg, f'{tag}-07-result', full=True)
    await no_hscroll(pg, f'{tag} النتيجة')

    # الشهادة
    await pg.click('[data-act=cert]'); await pg.wait_for_selector('.cert')
    await pg.wait_for_timeout(300)
    r = content['roles'][role]
    txt = await pg.text_content('.cert')
    K = content['cert']
    check(all(x in txt for x in [K['institution'], K['title'], K['initiative'], K['initiativeSub'], K['before'], K['body'], K['wish'], content['principal']['name'], r['track'], K['lead'] + ' ' + r['honorific']]),
          f'{tag}: الشهادة تضم النصوص المعتمدة كاملة والمسار «{r["track"]}» والصفة «{r["honorific"]}»')
    check('ختم' not in txt and await pg.query_selector('.seal') is None and 'ختم' not in await pg.text_content('.draft-note'), f'{tag}: لا خانة ختم ولا إشارة إليه')
    check(content['initiative']['tagline'] in txt and 'التمكين الرقمي وتوظيف التقنيات' not in txt, f'{tag}: العبارة التعريفية الجديدة على الشهادة')
    check(not any(a in txt for a in ['Copilot', 'Automate', 'Reading Coach', 'Whiteboard', 'Notebook']), f'{tag}: لا تكرار لأسماء التطبيقات على الشهادة')
    check(dt_ok := bool(await pg.evaluate("/هـ/.test(document.querySelector('.m-date').textContent) && /م$/.test(document.querySelector('.m-date .v2').textContent.trim())")), f'{tag}: التاريخ الهجري والميلادي')
    check('SL-0000-0000' in txt, f'{tag}: الرقم المرجعي التجريبي')
    sg = await pg.evaluate('''(()=>{const s=document.querySelector('.cert'),i=s.querySelector('.sig-img');
      if(!i) return {img:false,line:!!s.querySelector('.sig-line')};
      const R=e=>e.getBoundingClientRect(),hit=(a,b)=>a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top;
      const r=R(i),S=R(s);
      return {img:true,loaded:i.complete&&i.naturalWidth>0,ratio:Math.abs(r.width/r.height-i.naturalWidth/i.naturalHeight)<.02,
        below:r.top>=R(s.querySelector('.sig-n')).bottom-0.5,
        clear:![s.querySelector('.sig-n'),s.querySelector('.m-date'),s.querySelector('.m-ref'),s.querySelector('.cm-tag'),s.querySelector('.draft')].some(e=>hit(r,R(e))),
        inside:r.left>=S.left&&r.right<=S.right&&r.bottom<=S.bottom,line:!!s.querySelector('.sig-line,.sig-l'),h:(r.height/96*25.4).toFixed(1)}})()''')
    if SIG:
        check(sg['img'] and sg['loaded'] and sg['ratio'] and not sg['line'], f'{tag}: التوقيع المعتمد ظاهر دون تمديد، دون خط أو كلمة «التوقيع» (ارتفاعه {sg.get("h")} ملم)')
        check(sg['below'] and sg['clear'] and sg['inside'], f'{tag}: التوقيع أسفل اسم المديرة ولا يتداخل مع الاسم أو التاريخ أو الرقم المرجعي')
    else:
        check(not sg['img'] and sg['line'], f'{tag}: دون توقيع محقون يبقى موضع التوقيع فارغًا (لا صورة في الواجهة العامة)')
    check(name in txt, f'{tag}: الاسم في الشهادة')
    check('نموذج تجريبي غير معتمد' in txt, f'{tag}: وسم النموذج التجريبي ظاهر')
    check(not re.search(r'\d+\s*%', txt), f'{tag}: لا درجات على الشهادة')
    check(await pg.query_selector('.cert img.cm-moe[src="assets/moe-logo.svg"]') is not None, f'{tag}: شعار الوزارة الأصلي')
    fit = await pg.evaluate("""(()=>{const s=document.querySelector('.cert'),n=s.querySelector('.cm-name'),b=s.querySelector('.cm-name-box');
      const nr=n.getBoundingClientRect(),br=b.getBoundingClientRect();
      const inside=[...s.querySelectorAll('.cert-main p,.cert-main h2,.cert-side p,.cert-side li')].every(e=>{const r=e.getBoundingClientRect(),S=s.getBoundingClientRect();return r.left>=S.left-1&&r.right<=S.right+1&&r.top>=S.top-1&&r.bottom<=S.bottom+1});
      return {w:n.scrollWidth<=b.clientWidth+1,h:n.scrollHeight<=b.clientHeight+1,inside,size:s.dataset.nameSize}})()""")
    check(fit['w'] and fit['h'] and fit['inside'], f'{tag}: الاسم والنصوص داخل حدود الشهادة (حجم الاسم {fit["size"]} ملم)')
    if snaps:
        await shot(pg, f'{tag}-08-cert-page', full=True)
    await no_hscroll(pg, f'{tag} الشهادة')
    # الطباعة: صفحة A4 أفقية واحدة
    await pg.emulate_media(media='print')
    pdf = await pg.pdf(prefer_css_page_size=True, print_background=True)
    pages = len(re.findall(rb'/Type\s*/Page[^s]', pdf))
    mb = re.search(rb'/MediaBox\s*\[\s*0\s+0\s+([\d.]+)\s+([\d.]+)', pdf)
    w, h = (float(mb.group(1)), float(mb.group(2))) if mb else (0, 0)
    check(pages == 1 and abs(w - 841.9) < 3 and abs(h - 595.3) < 3, f'{tag}: الطباعة صفحة واحدة A4 أفقية ({pages} صفحة، {w:.0f}×{h:.0f}pt)')
    if SIG:
        check(b'/Subtype /Image' in pdf or b'/Subtype/Image' in pdf, f'{tag}: التوقيع مضمَّن في ملف الطباعة PDF')
    if SHOTS and snaps:
        open(os.path.join(SHOTS, f'{tag}-certificate-print-test.pdf'), 'wb').write(pdf)
    await pg.emulate_media(media='screen')
    await ctx.close()

async def cert_shots(browser):
    """لقطة الشهادة كاملة لكل فئة بالحجم الحقيقي"""
    names = {'prin': 'هيفاء خالد الثبيتي', 'teach': 'نورة عبدالله السالم', 'admin': 'ريم سعد العتيبي', 'stud': 'لمى فهد القحطاني'}
    for role, nm in names.items():
        ctx, pg = await new_page(browser, {'width': 1200, 'height': 900}, dpr=2)
        await pg.goto(URL)
        await pg.evaluate("""([role,nm])=>{const s=window.SL_STORE.blank(role,nm);const t=new Date().toISOString();
          s.pre.answers=[0,0,0,0,0,0];s.post.answers=[0,0,0,0,0,0];s.pre.submittedAt=t;s.post.submittedAt=t;s.pre.correct=2;s.pre.percent=33;s.post.correct=4;s.post.percent=67;
          s.booklet.ackAt=t;s.completedAt=t;s.stage='cert';window.SL_STORE.save(s)}""", [role, nm])
        await pg.reload(); await pg.wait_for_selector('.cert'); await pg.wait_for_timeout(300)
        await pg.evaluate("document.querySelector('#scale').style.transform='none';document.querySelector('#stage').style.height='auto';document.querySelector('#stage').style.overflow='visible'")
        el = await pg.query_selector('.cert'); await el.screenshot(path=os.path.join(SHOTS, f'certificate-{role}.png'))
        await ctx.close()

async def security_and_names(browser):
    ctx, pg = await new_page(browser, MOB)
    await pg.goto(URL)
    await pg.click('.role input[value=teach] + .role-box')
    for bad, why in [('<img src=x onerror=alert(1)>', 'وسوم HTML'), ('نورة 123', 'أرقام'), ('نورة', 'اسم واحد')]:
        await pg.fill('#nm', bad); await pg.click('#start button[type=submit]')
        check(await pg.query_selector('.intro') is None and (await pg.text_content('#nm-err')) != '', f'رفض الاسم: {why}')
    # حقن عبر التخزين: يجب أن يظهر نصًا لا عنصرًا
    await pg.evaluate("""()=>{const s=window.SL_STORE.blank('stud','<img src=x onerror="window.__x=1"> سارة');s.stage='pre';window.SL_STORE.save(s)}""")
    await pg.reload(); await pg.wait_for_timeout(300)
    imgs = await pg.evaluate("document.querySelectorAll('.tb-who img').length"); flag = await pg.evaluate('window.__x')
    check(imgs == 0 and flag is None, 'الاسم يُعرض نصًا آمنًا حتى لو عُدّل التخزين')
    # بيانات تالفة في التخزين: تعود الرئيسية دون خطأ
    await pg.evaluate("sessionStorage.setItem('sl-impact-journey','{broken')"); await pg.reload(); await pg.wait_for_timeout(200)
    check(await pg.query_selector('#start') is not None, 'بيانات التخزين التالفة لا تعطل المنصة')
    # الرحلة الجديدة تمسح الحالة
    await pg.evaluate("""()=>{const s=window.SL_STORE.blank('admin','منى علي');const t=new Date().toISOString();s.pre.submittedAt=t;s.post.submittedAt=t;s.pre.percent=50;s.post.percent=50;s.pre.correct=3;s.post.correct=3;s.booklet.ackAt=t;s.completedAt=t;s.stage='cert';window.SL_STORE.save(s)}""")
    await pg.reload(); await pg.wait_for_selector('.cert')
    # تصحيح الاسم من صفحة الشهادة
    await pg.click('[data-act=edit]'); await pg.fill('#ed-n', 'منى علي الزهراني'); await pg.click('#ed button[type=submit]')
    check('منى علي الزهراني' in await pg.text_content('.cm-name'), 'تصحيح الاسم يحدّث الشهادة')
    await pg.click('[data-act=restart]'); await pg.click('#modal-yes'); await pg.wait_for_selector('#start')
    check(await pg.evaluate("sessionStorage.getItem('sl-impact-journey')") is None, 'الرحلة الجديدة تمسح الحالة السابقة')
    await ctx.close()

async def main():
    if SHOTS: os.makedirs(SHOTS, exist_ok=True)
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--disable-features=Translate', '--no-first-run'])
        T, F = True, False
        await journey(b, DESK, 'prin', 'هيفاء خالد الثبيتي', [T, F, T, F, F, F], [T, T, T, F, T, T], 'desktop-prin', snaps=True)            # تحسن 33 → 83
        await journey(b, MOB, 'teach', 'نورة عبدالله بن سعيد آل مشبب القحطاني', [T, T, F, T, T, F], [T, F, F, T, F, F], 'mobile-teach', snaps=True)  # انخفاض 67 → 33
        await journey(b, MOB, 'admin', 'ريم سعد العتيبي', [T, F, T, F, T, F], [F, T, F, T, F, T], 'mobile-admin')                   # ثبات 50 → 50
        await journey(b, DESK, 'stud', 'لمى فهد القحطاني', [T] * 6, [T] * 6, 'desktop-stud')                                       # ثبات كامل 100 → 100
        await journey(b, DESK, 'teach', 'عبدالرحمنة بنت محمد بن عبدالعزيز بن سليمان بن ناصر آل الشيخ', [F] * 6, [T, F, F, F, F, F], 'desktop-longname')  # 0 → 17 واسم 60 حرفًا
        await security_and_names(b)
        if SHOTS: await cert_shots(b)
        await b.close()
    fails = [l for ok, l in RESULTS if not ok]
    print(f'\nالنتيجة: {len(RESULTS) - len(fails)}/{len(RESULTS)} ناجح')
    print('أخطاء JavaScript:', ERRORS if ERRORS else 'لا يوجد')
    if SHOTS and not SIG: json.dump({'passed': len(RESULTS) - len(fails), 'total': len(RESULTS), 'fails': fails, 'js_errors': ERRORS, 'checks': [[ok, l] for ok, l in RESULTS]}, open(os.path.join(SHOTS, '..', 'test-results.json'), 'w'), ensure_ascii=False, indent=1)
    sys.exit(1 if fails or ERRORS else 0)

asyncio.run(main())
