"""
المنصة الموحدة · المرحلة الرابعة: اختبار التكامل مع قاعدة البيانات (Playwright + Chromium)
------------------------------------------------------------------------------------------
نوع الاختبار: «اتصال محاكي» — المتصفح يتصل عبر HTTP بخادم يحاكي واجهة Supabase REST
(dev/mock_supabase.py)، والخادم ينفّذ الدوال الحقيقية في PostgreSQL محلي نُفّذ عليه
001_initial_schema.sql كما هو. ليس اختبارًا على مشروع Supabase السحابي.
التشغيل من مجلد sl-project:
    python3 -m http.server 8765 &
    python3 unified/dev/mock_supabase.py &
    python3 unified/dev/step4_integration_test.py [مجلد_اللقطات]
أسماء افتراضية فقط. لا تُستدعى sl_issue_certificate، ولا يُستخدم توقيع.
"""
import asyncio, json, os, re, subprocess, sys
from playwright.async_api import async_playwright
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import sltest as T

BASE = 'http://localhost:8765/'; U = BASE + 'unified/index.html'
SHOTS = sys.argv[1] if len(sys.argv) > 1 else None
HERE = os.path.dirname(os.path.abspath(__file__)); UNI = os.path.normpath(os.path.join(HERE, '..'))
KEY = 'sl-unified-state'
R, ERR, CONSOLE = [], [], []
TR = {'prin': 'مسار القيادة المدرسية', 'teach': 'مسار المعلمة الذكية', 'admin': 'مسار الإدارة الذكية', 'stud': 'مسار الطالبة الذكية'}
NM = {'prin': 'هيفاء تجريبية الأولى', 'teach': 'نورة تجريبية الثانية', 'admin': 'ريم تجريبية الثالثة', 'stud': 'لمى تجريبية الرابعة'}
Tt, F = True, False

def check(c, label): R.append((bool(c), label)); print(('✔ ' if c else '✘ ') + label)
def calls(fn=None): return [x for x in T.mock_log() if fn is None or x['fn'] == fn]
def psql(sql):
    return subprocess.run(['psql', '-h', '/tmp', '-p', '54329', '-U', 'postgres', '-d', 'postgres', '-X', '-q', '-tA', '-c', sql], capture_output=True, text=True).stdout.strip()
def db_by_name(name):
    out = psql(f"select row_to_json(x) from (select p.status, p.track, p.display_name, p.pre_answers, p.pre_correct, p.post_answers, p.post_correct, "
               f"p.pre_submitted_at is not null as pre, p.ack_at is not null as ack, p.completed_at is not null as done, "
               f"(select count(*) from public.certificates c where c.participation_id = p.id) as certs from public.participations p "
               f"where p.display_name = '{name}') x")
    return [json.loads(l) for l in out.splitlines() if l]

async def newctx(b, w=1280, h=860, **kw):
    ctx = await b.new_context(viewport={'width': w, 'height': h}, **kw)
    await T.use_mock(ctx, timeout=3000)
    return ctx
async def page(ctx, tag=''):
    pg = await ctx.new_page()
    pg.on('pageerror', lambda e: ERR.append(f'{tag}: {e}'))
    def con(m):
        CONSOLE.append(m.text)
        # أخطاء الشبكة المقصودة في اختبارات الانقطاع ليست أخطاء برمجية
        if m.type == 'error' and not re.search(r'net::ERR_|Failed to load resource|ERR_INTERNET_DISCONNECTED|ERR_EMPTY_RESPONSE', m.text): ERR.append(f'{tag} console: {m.text}')
    pg.on('console', con)
    return pg
async def st(pg): return await pg.evaluate(f"JSON.parse(sessionStorage.getItem('{KEY}'))")
async def H(pg): return await pg.evaluate('location.hash')
async def note(pg): return (await pg.evaluate("(()=>{const n=document.querySelector('#u-note');return n&&!n.hidden?n.textContent.trim():''})()"))

async def to_setup(pg):
    await pg.goto(U + '#/entry'); await pg.wait_for_selector('.u-entry')
    await pg.click('[data-mode=journey]'); await pg.wait_for_selector('.u-setup')
async def start(pg, role, name):
    await to_setup(pg)
    await pg.click(f'.u-track input[value={role}] + .u-track-box'); await pg.fill('#u-name', name)
    await pg.click('#u-setup button[type=submit]'); await pg.wait_for_selector('.pm .intro', timeout=8000)
async def answer(pg, role, ph, pattern):
    a = T.answers(role, ph, pattern)
    await pg.click('[data-act=begin]')
    for i in range(6):
        await pg.wait_for_selector(f'.qcount b:text-is("{i + 1}")'); await pg.click(f'.opt[data-opt="{a[i]}"]'); await pg.wait_for_timeout(520)
    await pg.wait_for_selector('.pm .review')
async def submit(pg):
    await pg.click('[data-act=submit]'); await pg.wait_for_selector('#modal[open]'); await pg.click('#modal-yes')
async def rail(pg, text):
    n = await pg.evaluate(f"[...document.querySelectorAll('#railList .stop')].findIndex(b=>b.textContent.includes('{text}'))")
    await pg.evaluate(f"document.querySelectorAll('#railList .stop')[{n}].click()"); await pg.wait_for_timeout(250)
async def ack_and_go(pg):
    await rail(pg, 'قياس الأثر'); await pg.click('.u-ack-c'); await pg.click('#slToPost')

async def main():
    if SHOTS: os.makedirs(SHOTS, exist_ok=True)
    T.mock('purge'); T.mock('reset')
    # ==================================================== أ. فحوص ثابتة: حماية مفاتيح الإجابات والإعدادات والنشر
    q = open(os.path.join(UNI, 'js/content/source/questions.js'), encoding='utf-8').read()
    body = q.split('window.SL_QUESTIONS', 1)[1]
    check(not re.search(r'\banswer\s*:|\bbasis\s*:', body), 'بنك أسئلة القياس العام بلا مفاتيح إجابات (answer) ولا نصوص داعمة لها (basis)')
    r = subprocess.run(['node', os.path.join(UNI, 'tools/strip-answer-keys.js'), '--check'], capture_output=True, text=True)
    check(r.returncode == 0, 'نصوص الأسئلة والخيارات والمعرّفات والترتيب مطابقة للمصدر المعتمد (أداة التحقق)')
    v3 = open(os.path.join(UNI, 'js/content/source/v3-content.js'), encoding='utf-8').read()
    check(sum(1 for _ in re.finditer(r'\bc\s*:\s*[0-2]', v3)) > 0 and open(os.path.join(UNI, '../v3/js/content.js'), 'rb').read() == v3.encode(),
          'إجابات أسئلة الكتيب التعليمية باقية كما هي (جزء من المحتوى المعتمد، وليست بنك القياس)')
    cfg = open(os.path.join(UNI, 'js/config.js'), encoding='utf-8').read()
    check("SUPABASE_URL: ''" in cfg and "SUPABASE_PUBLISHABLE_KEY: ''" in cfg, 'ملف الإعدادات في المستودع فارغ (لا عنوان ولا مفتاح مرفوع)')
    pub = ''.join(open(os.path.join(dp, f), encoding='utf-8', errors='ignore').read() for dp, dn, fn in os.walk(os.path.join(UNI, 'js')) for f in fn)
    check(not re.search(r'sb_secret_[A-Za-z0-9]|eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}', pub), 'لا مفتاح سري ولا JWT في ملفات JavaScript')
    gi = open(os.path.join(UNI, '.gitignore')).read()
    check('dist/' in gi and '.env' in gi, '.gitignore يستبعد نسخة النشر المولّدة وملفات البيئة')
    r = subprocess.run(['python3', os.path.join(UNI, 'tools/build-public.py'), '/tmp/sl-dist-check'], capture_output=True, text=True, env=dict(os.environ, SUPABASE_URL='https://example-ref.supabase.co', SUPABASE_PUBLISHABLE_KEY='sb_publishable_EXAMPLEONLY'))
    names = [os.path.relpath(os.path.join(dp, f), '/tmp/sl-dist-check') for dp, dn, fn in os.walk('/tmp/sl-dist-check') for f in fn] if r.returncode == 0 else []
    check(r.returncode == 0 and names and not [n for n in names if re.search(r'(^|/)(supabase|dev|tools|docs)/|\.(sql|md|py|sh)$|signature|config\.example', n)],
          f'نسخة النشر ({len(names)} ملفًا): لا SQL ولا تقارير ولا اختبارات ولا أدوات تطوير ولا توقيع')
    gen = open('/tmp/sl-dist-check/js/config.js').read() if names else ''
    check('https://example-ref.supabase.co' in gen and 'sb_publishable_EXAMPLEONLY' in gen, 'نسخة النشر تولّد config.js من متغيرات البيئة')
    r2 = subprocess.run(['python3', os.path.join(UNI, 'tools/build-public.py'), '/tmp/sl-dist-bad'], capture_output=True, text=True, env=dict(os.environ, SUPABASE_URL='https://x.supabase.co', SUPABASE_PUBLISHABLE_KEY='sb_secret_shouldnotwork'))
    check(r2.returncode != 0 and not os.path.exists('/tmp/sl-dist-bad'), 'البناء يرفض المفتاح السري (sb_secret_) ولا ينتج نسخة')
    out = psql("select count(*) from information_schema.role_table_grants where grantee='anon' and table_schema='public' and table_name in ('participations','certificates')")
    check(out == '0', 'صلاحيات قاعدة البيانات كما اعتُمدت: anon بلا أي صلاحية على الجدولين (القاعدة المحلية)')

    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome')

        # ==================================================== ب. المسارات الأربعة كاملة عبر الخادم
        plans = {'prin': ([Tt, F, Tt, F, F, F], [Tt, Tt, Tt, F, Tt, Tt], 'up', 33, 83, 50),
                 'teach': ([Tt, Tt, F, Tt, Tt, F], [Tt, F, F, Tt, F, F], 'down', 67, 33, -33),
                 'admin': ([Tt, F, Tt, F, Tt, F], [F, Tt, F, Tt, F, Tt], 'same', 50, 50, 0),
                 'stud': ([Tt] * 6, [Tt] * 6, 'fullSame', 100, 100, 0)}
        for role, (prep, postp, kind, pp, qp, d) in plans.items():
            T.mock('reset')
            ctx = await newctx(b, 390 if role in ('teach', 'stud') else 1280, 844); pg = await page(ctx, role)
            await start(pg, role, NM[role])
            j = (await st(pg))['journey']; db = db_by_name(NM[role])
            check(len(calls('sl_start')) == 1 and len(db) == 1 and db[0]['status'] == 'started', f'{role}: 1) مشاركة واحدة في القاعدة عند بدء الرحلة')
            check(db[0]['track'] == role and db[0]['display_name'] == NM[role] and j['token'] and re.fullmatch(r'[A-Za-z0-9_-]{43}', j['token']), f'{role}: 2) الاسم والمسار محفوظان، ورمز الرحلة في تخزين الجلسة')
            check(j['token'] not in await pg.evaluate('location.href') and not any(j['token'] in c for c in CONSOLE), f'{role}: الرمز ليس في الرابط ولا في Console')
            await pg.reload(); await pg.wait_for_selector('.pm .intro')
            check(len(calls('sl_start')) == 1 and len(db_by_name(NM[role])) == 1, f'{role}: تحديث الصفحة لا ينشئ مشاركة جديدة')
            await answer(pg, role, 'pre', prep)
            await pg.reload(); await pg.wait_for_selector('.pm .review')
            check((await st(pg))['journey']['pre']['answers'] == T.answers(role, 'pre', prep), f'{role}: المسودة قبل الاعتماد تبقى بعد التحديث')
            await submit(pg); await pg.wait_for_selector('#sl-booklet .screen.is-current', timeout=8000)
            db = db_by_name(NM[role])[0]; j = (await st(pg))['journey']
            check(db['status'] == 'pre_submitted' and db['pre_answers'] == T.answers(role, 'pre', prep) and db['pre_correct'] == sum(prep) and j['pre']['correct'] == sum(prep) and j['pre']['percent'] == pp,
                  f'{role}: 3) القبلي محفوظ ومصحح في الخادم ({db["pre_correct"]}/6 = {pp}%)')
            r = T.rpc('sl_submit_pre', p_token=j['token'], p_answers=[0] * 6 if T.answers(role, 'pre', prep) != [0] * 6 else [1] * 6)
            await pg.goto(U + '#/pre'); await pg.wait_for_timeout(250)
            check(r.get('message') == 'SL:pre_already_submitted' and await H(pg) == '#/booklet', f'{role}: 4) لا إعادة اعتماد للقبلي (الخادم يرفض، والواجهة لا تفتحه)')
            r = T.rpc('sl_update_setup', p_token=j['token'], p_track='stud' if role != 'stud' else 'prin', p_name=None)
            await pg.goto(U + '#/setup'); await pg.wait_for_timeout(250)
            check(r.get('message') == 'SL:track_locked' and await H(pg) == '#/booklet' and db_by_name(NM[role])[0]['track'] == role, f'{role}: 5) لا تغيير للمسار بعد القبلي (الخادم يرفض، والواجهة تمنع)')
            r = T.rpc('sl_submit_post', p_token=j['token'], p_answers=T.answers(role, 'post', postp))
            await pg.goto(U + '#/post'); await pg.wait_for_timeout(250)
            check(r.get('message') == 'SL:ack_required' and await H(pg) == '#/booklet', f'{role}: 7) لا قياس بعدي قبل الإقرار (الخادم يرفض، والواجهة تعيد إلى الكتيب)')
            await rail(pg, 'قياس الأثر')
            check(await pg.get_attribute('#slToPost', 'disabled') is not None, f'{role}: زر البعدي معطل قبل اختيار الإقرار')
            await pg.click('.u-ack-c'); await pg.click('#slToPost'); await pg.wait_for_selector('.pm .intro', timeout=8000)
            check(db_by_name(NM[role])[0]['ack'] and db_by_name(NM[role])[0]['status'] == 'acknowledged', f'{role}: 6) الإقرار محفوظ في الخادم قبل الانتقال إلى البعدي')
            await answer(pg, role, 'post', postp); await submit(pg); await pg.wait_for_selector('.pm .result', timeout=8000); await pg.wait_for_timeout(1500)
            db = db_by_name(NM[role])[0]
            check(db['post_correct'] == sum(postp) and db['post_answers'] == T.answers(role, 'post', postp), f'{role}: 8) البعدي محفوظ ومصحح في الخادم ({db["post_correct"]}/6)')
            check(db['status'] == 'completed' and db['done'], f'{role}: 9) الإتمام مسجل في الخادم')
            stats = await pg.eval_on_selector_all('.pm .st b', 'e=>e.map(x=>x.textContent.trim())')
            sign = '+' if d > 0 else '−' if d < 0 else ''
            check(stats == [f'{pp}%', f'{qp}%', f'{sign}{abs(d)}'], f'{role}: 10) النتائج المعروضة من الخادم {stats}')
            check(await pg.get_attribute('.pm .result', 'data-kind') == kind, f'{role}: 11) حالة النتيجة «{kind}»')
            k = T.KEYS[role]
            exp = [f"{sum(T.answers(role, 'pre', prep)[2*i+x] == k['pre'][2*i+x] for x in (0, 1))}/2 ← {sum(T.answers(role, 'post', postp)[2*i+x] == k['post'][2*i+x] for x in (0, 1))}/2" for i in range(3)]
            check(await pg.eval_on_selector_all('.pm .ba-v', 'e=>e.map(x=>x.textContent.trim())') == exp, f'{role}: المقارنة حسب التطبيقات من الخادم {exp}')
            if SHOTS and role in ('prin', 'teach'): await pg.screenshot(path=os.path.join(SHOTS, f'{role}-result.png'), full_page=True)
            await pg.reload(); await pg.wait_for_selector('.pm .result', timeout=8000)
            check(await pg.get_attribute('.pm .result', 'data-kind') == kind, f'{role}: 12) التحديث في النتيجة يستعيدها من الخادم')
            await pg.click('[data-act=cert]'); await pg.wait_for_selector('.pm .cert')
            txt = await pg.text_content('.pm .cert')
            check(NM[role] in txt and TR[role] in txt and 'SL-0000-0000' in txt, f'{role}: معاينة الشهادة التجريبية كما هي (الرقم التجريبي، والاسم والمسار من الخادم)')
            check(db_by_name(NM[role])[0]['certs'] == 0 and not calls('sl_issue_certificate'), f'{role}: 16) لا شهادة رسمية ولا استدعاء لـ sl_issue_certificate')
            if role == 'prin':
                await pg.click('[data-act=edit]'); await pg.fill('#ed-n', 'هيفاء تجريبية المعدلة'); await pg.click('#ed button[type=submit]'); await pg.wait_for_selector('#ed', state='hidden')
                check(db_by_name('هيفاء تجريبية المعدلة') and 'هيفاء تجريبية المعدلة' in await pg.text_content('.pm .cert'), 'prin: تصحيح الاسم من صفحة الشهادة محفوظ في الخادم')
                await pg.click('[data-act=edit]'); await pg.fill('#ed-n', 'هيفاء 123'); await pg.click('#ed button[type=submit]')
                check(await pg.text_content('#ed-err') != '' and db_by_name('هيفاء تجريبية المعدلة'), 'prin: اسم غير صالح يُرفض دون حفظ')
            fns = [x['fn'] for x in T.mock_log()]
            check(set(fns) <= {'sl_start', 'sl_get', 'sl_submit_pre', 'sl_acknowledge', 'sl_submit_post', 'sl_update_setup'}, f'{role}: الدوال المستخدمة فقط الدوال المعتمدة {sorted(set(fns))}')
            await ctx.close()

        # ==================================================== ج. الضغط المتكرر
        T.mock('reset'); T.mock('latency', ms=900)
        ctx = await newctx(b); pg = await page(ctx, 'dbl')
        await to_setup(pg); await pg.click('.u-track input[value=admin] + .u-track-box'); await pg.fill('#u-name', 'سارة تجريبية مكررة')
        await pg.click('#u-setup button[type=submit]', no_wait_after=True)
        for _ in range(3):
            await pg.click('#u-setup button[type=submit]', force=True, no_wait_after=True, timeout=2000) if await pg.query_selector('#u-setup') else None
            await pg.press('#u-name', 'Enter') if await pg.query_selector('#u-name') else None
        busy = await pg.evaluate("(()=>{const b=document.querySelector('#u-setup button[type=submit]');return b?[b.disabled,b.getAttribute('aria-busy'),b.textContent.trim()]:null})()")
        await pg.wait_for_selector('.pm .intro', timeout=8000)
        T.mock('latency', ms=0)
        check(len(calls('sl_start')) == 1 and len(db_by_name('سارة تجريبية مكررة')) == 1, f'14) الضغط المتكرر على «ابدئي» ينشئ مشاركة واحدة فقط ({len(calls("sl_start"))} طلب)')
        check(busy and busy[0] and busy[1] == 'true' and 'جارٍ' in busy[2], f'حالة الانتظار: الزر معطل مع «{busy[2] if busy else ""}»')
        await answer(pg, 'admin', 'pre', [Tt] * 6)
        T.mock('latency', ms=900)
        await pg.click('[data-act=submit]'); await pg.click('#modal-yes')
        await pg.wait_for_timeout(100)
        sb = await pg.evaluate("(()=>{const b=document.querySelector('[data-act=submit]');return b?[b.disabled,b.textContent.trim()]:null})()")
        await pg.evaluate("document.querySelector('[data-act=submit]') && document.querySelector('[data-act=submit]').click()")
        await pg.wait_for_selector('#sl-booklet .screen.is-current', timeout=8000); T.mock('latency', ms=0)
        check(sb and sb[0] and 'جارٍ' in sb[1] and len(calls('sl_submit_pre')) == 1, f'14) اعتماد القبلي: الزر في انتظار ولا يرسل مرتين ({len(calls("sl_submit_pre"))} طلب)')
        await ctx.close()

        # ==================================================== د. انقطاع الاتصال وفقد الاستجابة
        # 13-أ: لا إنترنت عند الاعتماد ← رسالة، والإجابات باقية، ثم ينجح بعد عودة الاتصال
        T.mock('reset')
        ctx = await newctx(b); pg = await page(ctx, 'offline')
        await start(pg, 'teach', 'منى تجريبية الاتصال'); await answer(pg, 'teach', 'pre', [Tt, F, Tt, F, Tt, F])
        await ctx.set_offline(True)
        await submit(pg); await pg.wait_for_timeout(600)
        n1 = await note(pg); s1 = await st(pg)
        check('الاتصال' in n1 and await H(pg) == '#/pre' and await pg.query_selector('.pm .review') and s1['journey']['pre']['answers'] == T.answers('teach', 'pre', [Tt, F, Tt, F, Tt, F]) and not s1['journey']['pre']['submittedAt'],
              f'13) انقطاع الإنترنت: رسالة عربية واضحة، والإجابات محفوظة، ولا نجاح وهمي «{n1[:40]}…»')
        check(not re.search(r'P0001|SQL|postgres|Error|TypeError', n1), 'لا رسائل تقنية للمستفيدة')
        if SHOTS: await pg.screenshot(path=os.path.join(SHOTS, 'offline-note.png'))
        await ctx.set_offline(False); await submit(pg); await pg.wait_for_selector('#sl-booklet .screen.is-current', timeout=8000)
        check(db_by_name('منى تجريبية الاتصال')[0]['pre_correct'] == 3, '13) بعد عودة الاتصال: الاعتماد ينجح بالإجابات نفسها')
        # 13-ب: حُفظ في الخادم ولم تصل الاستجابة ← sl_get أولًا، ثم المتابعة دون إعادة إرسال
        # يعيد Chrome نفسه إرسال الطلب مرة إذا انقطع اتصال مُعاد الاستخدام قبل أي رد؛ لذا يُسقط الخادم المحاكي الرد مرتين
        T.mock('reset'); T.mock('fail', fn='sl_acknowledge', mode='drop', times=2)
        await ack_and_go(pg); await pg.wait_for_selector('.pm .intro', timeout=8000)
        seq = [x['fn'] for x in T.mock_log()]
        acks = psql("select count(*) from public.participations where display_name='منى تجريبية الاتصال' and ack_at is not null")
        check(seq.count('sl_acknowledge') <= 2 and seq[seq.index('sl_acknowledge'):].count('sl_get') >= 1 and seq[-1] == 'sl_get' and acks == '1',
              f'13) الإقرار حُفظ وضاعت الاستجابة: استعادة الحالة (sl_get) ثم المتابعة دون إرسال جديد من المنصة {seq}')
        T.mock('reset'); T.mock('fail', fn='sl_submit_post', mode='timeout', delay=5)
        await answer(pg, 'teach', 'post', [Tt] * 6); await submit(pg); await pg.wait_for_selector('.pm .result', timeout=12000)
        seq = [x['fn'] for x in T.mock_log()]
        check(seq.count('sl_submit_post') == 1 and 'sl_get' in seq and db_by_name('منى تجريبية الاتصال')[0]['status'] == 'completed',
              f'13) انتهاء مهلة البعدي بعد حفظه: الاستعادة من الخادم ثم عرض النتيجة المعتمدة {seq}')
        await ctx.close()
        # 13-ج: خطأ خادم مؤقت (503) دون حفظ ← رسالة، ثم إعادة المحاولة تنجح
        T.mock('reset')
        ctx = await newctx(b); pg = await page(ctx, '503')
        await start(pg, 'stud', 'هند تجريبية الخادم'); await answer(pg, 'stud', 'pre', [Tt] * 6)
        T.mock('fail', fn='sl_submit_pre', mode='down'); T.mock('fail', fn='sl_get', mode='down')
        await submit(pg); await pg.wait_for_timeout(700)
        n2 = await note(pg)
        check(n2 and await pg.query_selector('.pm .review') and not db_by_name('هند تجريبية الخادم')[0]['pre'], f'خطأ خادم مؤقت: رسالة «{n2[:40]}…» دون فقد الإجابات')
        await submit(pg); await pg.wait_for_selector('#sl-booklet .screen.is-current', timeout=8000)
        check(db_by_name('هند تجريبية الخادم')[0]['pre_correct'] == 6, 'إعادة المحاولة بعد خطأ الخادم تنجح')
        await ctx.close()
        # 13-د: انقطاع عند بدء الرحلة ← لا إعادة تلقائية
        T.mock('reset'); T.mock('fail', fn='sl_start', mode='drop')
        ctx = await newctx(b); pg = await page(ctx, 'startdrop')
        await to_setup(pg); await pg.click('.u-track input[value=prin] + .u-track-box'); await pg.fill('#u-name', 'وعد تجريبية البدء')
        await pg.click('#u-setup button[type=submit]'); await pg.wait_for_timeout(900)
        n3 = await note(pg)
        check(len(calls('sl_start')) == 1 and await pg.query_selector('.u-setup') and 'لم يصل رد' in n3 and (await st(pg))['journey'] is None,
              'بدء الرحلة دون رد: رسالة واضحة، ولا إعادة تلقائية قد تنشئ سجلًا مكررًا')
        await ctx.close()
        # 13-هـ: تحديث الصفحة أثناء الحفظ
        T.mock('reset'); T.mock('latency', ms=1500)
        ctx = await newctx(b); pg = await page(ctx, 'reload-saving')
        T.mock('latency', ms=0); await start(pg, 'admin', 'غادة تجريبية التحديث'); await answer(pg, 'admin', 'pre', [Tt, Tt, F, F, Tt, Tt])
        T.mock('latency', ms=1500); await submit(pg); await pg.wait_for_timeout(300)
        await pg.reload(); T.mock('latency', ms=0)
        await pg.wait_for_function("!document.querySelector('.u-sync')", timeout=10000); await pg.wait_for_timeout(300)
        db = db_by_name('غادة تجريبية التحديث')
        h = await H(pg)
        check(len(db) == 1 and ((db[0]['pre'] and h == '#/booklet') or (not db[0]['pre'] and h == '#/pre')),
              f'تحديث الصفحة أثناء الحفظ: الحالة بعد التحديث مطابقة للخادم ({h}، معتمد={db[0]["pre"] if db else None})')
        await ctx.close()

        # ==================================================== هـ. فقدان الرمز ورموز غير صالحة
        T.mock('reset')
        ctx = await newctx(b); pg = await page(ctx, 'token')
        await pg.goto(U)
        fake = 'A' * 43
        await pg.evaluate(f"s=>sessionStorage.setItem('{KEY}',s)", json.dumps(T.state_for(fake, 'prin', 'اسم تجريبي', 'booklet'), ensure_ascii=False))
        await pg.goto(U + '#/booklet'); await pg.reload(); await pg.wait_for_selector('.u-setup', timeout=8000)
        check(await H(pg) == '#/setup' and 'تعذّر العثور على رحلتكِ' in await note(pg) and (await st(pg))['journey'] is None, 'رمز غير صالح: رسالة واضحة وبدء رحلة جديدة دون كشف أي بيانات')
        await pg.evaluate('sessionStorage.clear()'); await pg.goto(U + '#/result'); await pg.reload(); await pg.wait_for_timeout(500)
        check(await H(pg) in ('#/setup', '#/entry'), 'فقدان رمز الرحلة (مسح تخزين الجلسة): لا وصول إلى أي شاشة من شاشات الرحلة')
        tok_a = T.make_journey('prin', 'عزل تجريبي أول', 'result'); tok_b = T.make_journey('teach', 'عزل تجريبي ثان', 'pre')
        ga = T.rpc('sl_get', p_token=tok_a); gb = T.rpc('sl_get', p_token=tok_b)
        check(ga['name'] == 'عزل تجريبي أول' and 'عزل تجريبي ثان' not in json.dumps(ga, ensure_ascii=False) and gb['name'] == 'عزل تجريبي ثان', 'عزل المشاركات: كل رمز يعيد مشاركته فقط')
        check(not ({'id', 'token', 'token_hash', 'key', 'answer_key'} & set(ga)) and 'answer' not in json.dumps({k: v for k, v in ga.items() if k not in ('pre', 'post')}),
              'استجابة الخادم لا تتضمن المعرّف الداخلي ولا البصمة ولا مفتاح الإجابات')
        check(T.rpc('sl_submit_post', p_token=tok_b, p_answers=[0] * 6, p_post_correct=6).get('code') == 'PGRST202' and T.rpc('sl_get', p_token=tok_b)['status'] == 'started',
              'إرسال درجة مصطنعة يُرفض (لا معامل للدرجة في الدوال)')
        check(T.rpc('sl_submit_pre', p_token=tok_b, p_answers=[0, 1, 2, 3, 0, 0]).get('message') == 'SL:invalid_answers', 'إجابات غير صالحة تُرفض في الخادم')
        check(T.rpc('sl_acknowledge', p_token=tok_b).get('message') == 'SL:pre_required', 'تجاوز المراحل يُرفض في الخادم')
        check(T.rpc('sl_start', p_track='prin', p_name='<b>اسم</b> تجريبي').get('message') == 'SL:invalid_name', 'اسم بأكواد HTML يُرفض في الخادم')
        await ctx.close()

        # ==================================================== و. حد إنشاء المشاركات
        T.mock('purge'); T.mock('reset')
        for i in range(60): T.rpc('sl_start', p_track='stud', p_name='طالبة حد تجريبية')
        ctx = await newctx(b); pg = await page(ctx, 'busy')
        await to_setup(pg); await pg.click('.u-track input[value=stud] + .u-track-box'); await pg.fill('#u-name', 'طالبة بعد الحد')
        await pg.click('#u-setup button[type=submit]'); await pg.wait_for_timeout(700)
        n4 = await note(pg)
        check('مزدحمة' in n4 and await pg.query_selector('.u-setup') and not db_by_name('طالبة بعد الحد'), f'بلوغ حد الإنشاء: «{n4[:45]}…»')
        if SHOTS: await pg.screenshot(path=os.path.join(SHOTS, 'busy-note.png'))
        await ctx.close(); T.mock('purge'); T.mock('reset')

        # ==================================================== ز. التصفح الحر دون اتصال
        ctx = await newctx(b); pg = await page(ctx, 'browse')
        await pg.goto(U + '#/entry'); await pg.click('[data-mode=browse]'); await pg.click('.u-track input[value=all] + .u-track-box'); await pg.click('#u-setup button[type=submit]')
        await pg.wait_for_selector('#sl-booklet .screen.is-current')
        await ctx.set_offline(True)
        for t in ['Reading', 'مكتبتي', 'المراجع', 'كلمة']:
            await rail(pg, t)
        await pg.click('#home'); await pg.click('#next'); await pg.wait_for_selector('#sl-booklet .screen.app.is-current'); await pg.click('#sl-booklet .screen.is-current [data-tab="3"]')
        await ctx.set_offline(False)
        check(not T.mock_log(), '15) التصفح الحر: لا أي طلب إلى قاعدة البيانات، ولا مشاركة ولا اسم')
        check(psql("select count(*) from public.participations") == '0', '15) التصفح الحر لا ينشئ أي سجل')
        check(await pg.query_selector('#sl-booklet .screen.is-current') is not None, 'الكتيب يعمل دون اتصال بعد تحميل ملفاته')
        await ctx.close()
        # دون إعدادات اتصال: التصفح يعمل، والرحلة برسالة واضحة
        ctx = await b.new_context(viewport={'width': 1280, 'height': 860}); pg = await page(ctx, 'noconfig')
        await pg.goto(U + '#/entry'); await pg.click('[data-mode=journey]'); await pg.wait_for_selector('.u-setup')
        n5 = await note(pg)
        await pg.click('.u-track input[value=prin] + .u-track-box'); await pg.fill('#u-name', 'اسم تجريبي')
        await pg.click('#u-setup button[type=submit]'); await pg.wait_for_timeout(300)
        check('لم يُضبط' in n5 and await pg.query_selector('.u-setup') and (await st(pg))['journey'] is None, 'دون إعدادات الاتصال: رسالة واضحة، ولا رحلة محلية بديلة')
        if SHOTS: await pg.screenshot(path=os.path.join(SHOTS, 'no-config-note.png'))
        await ctx.close()
        # مفتاح سري في الإعدادات: يُرفض ولا يُرسل
        ctx = await b.new_context(); sent = []
        await T.use_mock(ctx, key='sb_secret_SHOULD_NOT_BE_USED')
        pg = await page(ctx, 'secret'); pg.on('request', lambda r: sent.append(r.url) if '/rpc/' in r.url else None)
        await to_setup(pg); await pg.click('.u-track input[value=prin] + .u-track-box'); await pg.fill('#u-name', 'اسم تجريبي'); await pg.click('#u-setup button[type=submit]'); await pg.wait_for_timeout(300)
        check(not sent and any('سري' in c for c in CONSOLE) and not any('SHOULD_NOT' in c for c in CONSOLE), 'مفتاح سري في الإعدادات: لا يُستخدم ولا يُطبع، مع تنبيه للمطورة')
        await ctx.close()

        # ==================================================== ح. المقاسات والطباعة والخطوط
        for w in [360, 390, 768, 1024, 1440]:
            T.mock('reset')
            ctx = await newctx(b, w, 800, is_mobile=w < 700, has_touch=w < 700); pg = await page(ctx, f'w{w}')
            hs = []
            async def hcheck(lbl):
                d = await pg.evaluate('document.documentElement.scrollWidth - innerWidth')
                if d > 0: hs.append(f'{lbl}:{d}')
            await pg.goto(U); await pg.wait_for_timeout(300); await hcheck('cover')
            await start(pg, 'teach', 'نوال تجريبية المقاس'); await hcheck('pre')
            await answer(pg, 'teach', 'pre', [Tt] * 6); await hcheck('review')
            await submit(pg); await pg.wait_for_selector('#sl-booklet .screen.is-current'); await hcheck('booklet')
            await rail(pg, 'مكتبتي'); await hcheck('library')
            await rail(pg, 'قياس الأثر'); await hcheck('measure')
            await pg.click('.u-ack-c'); await pg.click('#slToPost'); await pg.wait_for_selector('.pm .intro')
            await answer(pg, 'teach', 'post', [Tt, F, Tt, Tt, Tt, F]); await submit(pg); await pg.wait_for_selector('.pm .result'); await pg.wait_for_timeout(1600); await hcheck('result')
            if SHOTS and w in (360, 1440): await pg.screenshot(path=os.path.join(SHOTS, f'{"mobile360" if w == 360 else "desktop"}-result.png'), full_page=True)
            await pg.click('[data-act=cert]'); await pg.wait_for_selector('.pm .cert'); await hcheck('cert')
            if SHOTS and w in (360, 1440): await pg.screenshot(path=os.path.join(SHOTS, f'{"mobile360" if w == 360 else "desktop"}-cert.png'))
            # حالة الانتظار والتنبيه على هذا المقاس
            await pg.evaluate("document.querySelector('#u-note').hidden=false;document.querySelector('#u-note .u-note-t').textContent='تعذّر الوصول إلى المنصة. تحققي من الاتصال ثم حاولي مرة أخرى. إجاباتكِ محفوظة على هذا الجهاز.'")
            await hcheck('note')
            nb = await pg.evaluate("(()=>{const n=document.querySelector('#u-note').getBoundingClientRect(),x=document.querySelector('.u-note-x').getBoundingClientRect();return n.right<=innerWidth+1&&x.width>=40&&x.height>=40})()")
            check(not hs and nb, f'{w}px: لا تمرير أفقي في الرحلة المتصلة، والتنبيه وزر إغلاقه مناسبان للمس {hs}')
            if w == 1440:
                await pg.emulate_media(media='print'); pdf = await pg.pdf(prefer_css_page_size=True, print_background=True)
                mb = re.search(rb'/MediaBox\s*\[\s*0\s+0\s+([\d.]+)\s+([\d.]+)', pdf)
                check(len(re.findall(rb'/Type\s*/Page[^s]', pdf)) == 1 and abs(float(mb.group(1)) - 841.9) < 3, 'طباعة الشهادة التجريبية: صفحة A4 أفقية واحدة (التنبيه لا يُطبع)')
                await pg.emulate_media(media='screen'); await pg.goto(U + '#/booklet'); await pg.wait_for_selector('#sl-booklet .screen.is-current')
                await pg.emulate_media(media='print'); pdf = await pg.pdf(prefer_css_page_size=True)
                boxes = set(re.findall(rb'/MediaBox\s*\[\s*0\s+0\s+([\d.]+)\s+([\d.]+)', pdf))
                check(len(re.findall(rb'/Type\s*/Page[^s]', pdf)) >= 9 and all(float(a) < float(c) for a, c in boxes), 'طباعة الكتيب: صفحات عمودية كما كانت')
                fs = await pg.evaluate("document.fonts.ready.then(()=>[...document.fonts].filter(f=>f.status==='loaded').length)")
                check(fs == 5, f'الخطوط المحلية محمّلة ({fs}/5)')
            await ctx.close()
        if SHOTS:
            ctx = await newctx(b, 1440, 900); pg = await page(ctx, 'sync-shot')
            T.mock('latency', ms=2500)
            tok = T.make_journey('prin', 'استعادة تجريبية', 'booklet')
            await pg.goto(U); await pg.evaluate(f"s=>sessionStorage.setItem('{KEY}',s)", json.dumps(T.state_for(tok, 'prin', 'استعادة تجريبية', 'booklet'), ensure_ascii=False))
            await pg.goto(U + '#/booklet'); await pg.reload(); await pg.wait_for_selector('.u-sync'); await pg.screenshot(path=os.path.join(SHOTS, 'sync-loading.png'))
            T.mock('latency', ms=0); await ctx.close()
        await b.close()

    check(not any(re.search(r'[A-Za-z0-9_-]{43}', c) and 'sl-' not in c for c in CONSOLE), 'لا رموز سرية في Console طوال الاختبار')
    fails = [l for ok, l in R if not ok]
    print(f'\nالنتيجة: {len(R) - len(fails)}/{len(R)} ناجح')
    print('أخطاء JavaScript:', ERR if ERR else 'لا يوجد')
    if SHOTS:
        json.dump({'type': 'اتصال محاكي: المتصفح ← HTTP ← خادم محاكاة PostgREST ← دوال 001 الحقيقية في PostgreSQL 16 محلي',
                   'passed': len(R) - len(fails), 'total': len(R), 'fails': fails, 'js_errors': ERR, 'checks': [[ok, l] for ok, l in R]},
                  open(os.path.join(SHOTS, '..', 'test-results-step4-integration.json'), 'w'), ensure_ascii=False, indent=1)
    sys.exit(1 if fails or ERR else 0)

asyncio.run(main())
