#!/usr/bin/env python3
"""
أداة تطوير (لا تُنشر): توليد «دليل استخدام لوحة القيادة المدرسية» PDF للمديرة.
- لقطات حقيقية من اللوحة نفسها ببيانات افتراضية (النموذج التجريبي ?demo=full، والمحاكي المحلي
  لحالات الدخول وانقطاع الاتصال وانتهاء الجلسة) — لا بيانات حقيقية ولا بيانات دخول حقيقية.
- أسهم وأرقام توضيحية فوق اللقطات بمواضع العناصر الفعلية المقيسة من الصفحة.
- يُطبع الدليل من HTML عربي بخطوط المنصة إلى PDF (A4 عمودي) عبر Chrome.
التشغيل (مع الخوادم المحلية 8765 و8799):  python3 tools/guide/build_guide.py [مجلد_الإخراج]
"""
import asyncio, base64, json, os, sys, urllib.request
from playwright.async_api import async_playwright

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
OUT = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'docs', 'final-release'))
BASE = 'http://localhost:8765/unified/admin/index.html'
MOCK = 'http://localhost:8799'
KEY = 'sb_publishable_LOCALTEST_only_not_a_real_key'
EMAIL, PASS = 'principal.demo@example.test', 'Demo-Only-Pass-2026'   # حساب وهمي للمحاكي المحلي فقط
SHOTS = {}

def mock(path, body):
    req = urllib.request.Request(MOCK + path, data=json.dumps(body).encode(), method='POST', headers={'Content-Type': 'application/json'})
    with urllib.request.urlopen(req) as r: return json.loads(r.read() or b'{}')

async def shot(pg, name, marks=(), full=False, clip=None):
    """يلتقط الصفحة ويقيس مواضع العناصر المعلَّمة (بالنسبة المئوية من الصورة)"""
    await pg.wait_for_timeout(450)
    vp = pg.viewport_size
    boxes = []
    for sel in marks:
        el = await pg.query_selector(sel)
        b = await el.bounding_box() if el else None
        if b and clip: b = {'x': b['x'] - clip['x'], 'y': b['y'] - clip['y'], 'width': b['width'], 'height': b['height']}
        boxes.append(b)
    data = await pg.screenshot(full_page=full, clip=clip, type='jpeg', quality=86)
    W = clip['width'] if clip else vp['width']
    H = clip['height'] if clip else (await pg.evaluate('document.documentElement.scrollHeight') if full else vp['height'])
    SHOTS[name] = {'src': 'data:image/jpeg;base64,' + base64.b64encode(data).decode(), 'ratio': H / W,
                   'marks': [None if not b else {'x': 100 * (b['x'] + b['width'] / 2) / W, 'y': 100 * (b['y'] + b['height'] / 2) / H, 'w': 100 * b['width'] / W, 'h': 100 * b['height'] / H} for b in boxes]}

async def capture():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome')
        # 1) النسخة الفعلية فوق المحاكي: الدخول، والأخطاء، والانقطاع، والخروج
        ctx = await b.new_context(viewport={'width': 1280, 'height': 800}, device_scale_factor=1.5, locale='ar-SA')
        cfg = f"window.SL_CONFIG={{SUPABASE_URL:'{MOCK}',SUPABASE_PUBLISHABLE_KEY:'{KEY}',TIMEOUT_MS:4000}};"
        await ctx.route('**/js/config.js', lambda r: r.fulfill(body=cfg, content_type='application/javascript'))
        mock('/__mock/user', {'email': EMAIL, 'password': PASS, 'id': '00000000-0000-4000-8000-0000000a11ce', 'admin': True})
        pg = await ctx.new_page()
        await pg.goto(BASE); await pg.wait_for_selector('#lgForm')
        await shot(pg, 'login', ['#lgEmail', '#lgPass', '#lgForm button[type=submit]', '#lgForgot'])
        await pg.fill('#lgEmail', EMAIL); await pg.fill('#lgPass', 'wrong-password'); await pg.click('#lgForm button[type=submit]')
        await pg.wait_for_function("document.querySelector('#lgErr').textContent.length>0")
        await shot(pg, 'login-error', ['#lgErr'])
        await pg.click('#lgForgot'); await pg.fill('#lgResetEmail', EMAIL)
        await shot(pg, 'forgot', ['#lgResetEmail', '#lgResetForm button[type=submit]'])
        await pg.click('#lgResetClose')
        await pg.fill('#lgEmail', EMAIL); await pg.fill('#lgPass', PASS); await pg.click('#lgForm button[type=submit]')
        await pg.wait_for_selector('.ad-bar')
        await ctx.set_offline(True)
        await pg.click('[data-refresh]'); await pg.wait_for_timeout(800)
        await shot(pg, 'offline', ['#adToast'])
        await ctx.set_offline(False)
        await pg.click('[data-logout]'); await pg.wait_for_selector('#lgForm:not([hidden])')
        await shot(pg, 'logout', ['#lgNotice'])
        await ctx.close()
        # 2) النموذج التجريبي ببيانات افتراضية: الأقسام الأربعة
        ctx = await b.new_context(viewport={'width': 1280, 'height': 860}, device_scale_factor=1.5, locale='ar-SA')
        pg = await ctx.new_page()
        await pg.goto(BASE + '?demo=full'); await pg.fill('#lgEmail', EMAIL); await pg.fill('#lgPass', 'x'); await pg.click('#lgForm button[type=submit]')
        await pg.wait_for_selector('.ad-nav')
        await pg.evaluate("document.querySelector('.ad-demo') && (document.querySelector('.ad-demo').style.display='none')")
        await shot(pg, 'overview', ['[data-refresh]', '.ad-nav', '#adTrack', '#adPeriod', '[data-logout]'])
        await pg.evaluate("window.scrollTo(0, document.querySelector('#adMain').offsetTop - 20)")
        await shot(pg, 'overview-kpis', [])
        await pg.select_option('#adTrack', 'teach'); await pg.select_option('#adPeriod', '30')
        await pg.evaluate("window.scrollTo(0, document.querySelector('.ad-filters').offsetTop - 80)")
        await shot(pg, 'filters', ['#adTrack', '#adPeriod', '#adScope'])
        await pg.select_option('#adTrack', 'all'); await pg.select_option('#adPeriod', 'all')
        await pg.click('[data-sec=analysis]'); await pg.wait_for_timeout(300)
        await pg.evaluate("window.scrollTo(0, document.querySelector('#adMain').offsetTop - 20)")
        await shot(pg, 'analysis', [])
        await pg.evaluate("document.querySelector('#an-4') && document.querySelector('#an-4').scrollIntoView()")
        await shot(pg, 'reading', [])
        await pg.click('[data-sec=records]'); await pg.wait_for_selector('#adSearch')
        await pg.fill('#adSearch', 'نورة'); await pg.wait_for_timeout(300)
        await pg.evaluate("window.scrollTo(0, document.querySelector('#adMain').offsetTop - 20)")
        await shot(pg, 'records', ['#adSearch', '#adDone', '#adCert', '.ad-name'])
        await pg.fill('#adSearch', '')
        await pg.select_option('#adCert', 'valid')
        await pg.evaluate("window.scrollTo(0, document.querySelector('#adMain').offsetTop - 20)")
        await shot(pg, 'certs-filter', ['#adCert'])
        await pg.click('.ad-name'); await pg.wait_for_selector('#adDlg[open]')
        await shot(pg, 'person', ['#adDlg .ad-steps', '#adDlg .ad-dl'])
        await pg.keyboard.press('Escape')
        await pg.select_option('#adCert', 'all')
        await pg.click('[data-sec=reports]'); await pg.wait_for_selector('.ad-reports')
        await pg.evaluate("window.scrollTo(0, document.querySelector('#adMain').offsetTop - 20)")
        await shot(pg, 'reports', ['[data-export=full]', '[data-export=impact]', '[data-export=people]', '[data-export=certs][data-fmt=PDF]', '[data-export=certs][data-fmt=Excel]'])
        await pg.click('[data-preview=full]'); await pg.wait_for_selector('#adDlg[open]')
        await shot(pg, 'preview', ['#adDlg [data-export]'])
        await pg.keyboard.press('Escape')
        await ctx.close()
        # 3) الجوال
        ctx = await b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, locale='ar-SA', is_mobile=True, has_touch=True)
        pg = await ctx.new_page()
        await pg.goto(BASE + '?demo=full'); await pg.fill('#lgEmail', EMAIL); await pg.fill('#lgPass', 'x'); await pg.click('#lgForm button[type=submit]')
        await pg.wait_for_selector('.ad-nav'); await pg.evaluate("document.querySelector('.ad-demo') && (document.querySelector('.ad-demo').style.display='none')")
        await shot(pg, 'mobile', [])
        await ctx.close(); await b.close()

def fig(name, caption, notes=(), width='94%'):
    s = SHOTS[name]
    pins = ''.join(f'<span class="pin" style="right:{100 - m["x"] - m["w"] / 2:.2f}%;top:{m["y"]:.2f}%">{i + 1}</span>'
                   f'<span class="ring" style="right:{100 - m["x"] - m["w"] / 2 - .6:.2f}%;top:{m["y"] - m["h"] / 2 - .6:.2f}%;width:{m["w"] + 1.2:.2f}%;height:{m["h"] + 1.2:.2f}%"></span>'
                   for i, m in enumerate(s['marks']) if m)
    lst = ''.join(f'<li><b>{i + 1}</b><span>{t}</span></li>' for i, t in enumerate(notes))
    return f'<figure style="width:{width}"><div class="shot" style="padding-top:{s["ratio"] * 100:.3f}%"><img src="{s["src"]}" alt="">{pins}</div><figcaption>{caption}</figcaption>{f"<ol class=legend>{lst}</ol>" if lst else ""}</figure>'

def html():
    return f"""<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>دليل استخدام لوحة القيادة المدرسية</title>
<base href="http://localhost:8765/unified/">
<link rel="stylesheet" href="css/fonts.css">
<style>
@page{{size:A4;margin:16mm 15mm 18mm}}
body{{font-family:Tajawal,sans-serif;color:#0F3C44;font-size:11pt;line-height:1.8;margin:0}}
h1,h2,h3{{font-family:"El Messiri",sans-serif;color:#0B3A42;line-height:1.4;margin:0}}
.cover{{height:255mm;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;border:1.2mm double #C9A45C;padding:10mm;box-sizing:border-box;break-after:page}}
.cover img{{width:46mm}} .cover .k{{color:#8A6A2A;font:700 15pt "El Messiri"}} .cover h1{{font-size:28pt;margin:8mm 0 4mm}} .cover p{{color:#44656B}}
.cover .meta{{margin-top:14mm;background:#F5FAF9;border:1px solid #D9EAE7;border-radius:3mm;padding:5mm 9mm;font-size:10.5pt}}
section{{margin-top:9mm}} section:first-of-type{{break-before:page;margin-top:0}} h2{{break-after:avoid}} h3{{break-after:avoid}}
h2{{font-size:17pt;margin-bottom:3mm;padding-bottom:1.5mm;border-bottom:.6mm solid #C9A45C;display:inline-block}}
h3{{font-size:12.5pt;margin:5mm 0 1.5mm;color:#14525C}}
p,li{{margin:0 0 2mm}} ol.steps{{padding-inline-start:6mm}} ol.steps li{{margin-bottom:1.5mm}}
figure{{margin:4mm auto 5mm;break-inside:avoid}}
.shot{{position:relative;height:0;border:1px solid #D9EAE7;border-radius:2mm;overflow:hidden;box-shadow:0 1mm 3mm rgba(11,58,66,.12)}}
.shot img{{position:absolute;inset:0;width:100%;height:100%}}
.pin{{position:absolute;transform:translate(115%,-50%);width:6mm;height:6mm;border-radius:50%;background:#A23B22;color:#fff;font:700 9pt/6mm Tajawal;text-align:center;box-shadow:0 0 0 .6mm #fff;z-index:2}}
.ring{{position:absolute;border:.6mm solid #A23B22;border-radius:1.5mm;box-sizing:border-box}}
figcaption{{font-size:9.5pt;color:#5C7478;text-align:center;margin-top:1.5mm}}
ol.legend{{list-style:none;padding:0;margin:2mm 0 0;font-size:10pt}} ol.legend li{{display:flex;gap:2mm;align-items:flex-start}}
ol.legend b{{flex:none;width:5.5mm;height:5.5mm;border-radius:50%;background:#A23B22;color:#fff;text-align:center;font-size:9pt;line-height:5.5mm}}
.tip{{background:#FBF4E3;border-inline-start:1.2mm solid #C9A45C;padding:2.5mm 4mm;border-radius:1.5mm;font-size:10pt;margin:3mm 0;break-inside:avoid}}
.warn{{background:#FBECE8;border-inline-start:1.2mm solid #A23B22;padding:2.5mm 4mm;border-radius:1.5mm;font-size:10pt;margin:3mm 0;break-inside:avoid}}
.two{{display:flex;gap:5mm;align-items:flex-start}} .two>*{{flex:1}}
.toc li{{margin-bottom:1mm}}
</style></head><body>
<div class="cover"><img src="assets/moe-logo.svg" alt=""><p style="margin-top:6mm">مدرسة وج للطفولة المبكرة والروضة الملحقة بها والابتدائية 47</p>
<p class="k">مبادرة القيادة الذكية</p><h1>دليل استخدام لوحة القيادة المدرسية</h1><p>دليل مصوّر مختصر لمديرة المدرسة</p>
<div class="meta">إعداد المبادرة وتنفيذها: أ. هيفاء خالد الثبيتي<br>الصور في هذا الدليل من اللوحة نفسها ببيانات افتراضية للتوضيح فقط</div></div>

<section><h2>محتويات الدليل</h2><ol class="toc">
<li>فتح اللوحة وتسجيل الدخول</li><li>نسيان كلمة المرور</li><li>قراءة الأرقام والنتائج (نظرة عامة)</li><li>المسار والفترة (التصفية)</li>
<li>تحليل النتائج والقراءة التحليلية</li><li>سجل المستفيدات: البحث والتصفية والتفاصيل</li><li>الشهادات وحالاتها</li>
<li>تنزيل التقارير: الشامل، وقياس الأثر، وكشفا المستفيدات والشهادات</li><li>انقطاع الإنترنت وانتهاء الجلسة</li><li>تسجيل الخروج والاستخدام على الجوال</li><li>تنبيهات الخصوصية</li></ol>
<h3>فتح اللوحة</h3><p>افتحي رابط اللوحة الذي يصلكِ من مسؤول المنصة (ينتهي بـ <b dir="ltr">/admin/</b>) من متصفح حديث على الحاسب أو الجوال. لا تظهر اللوحة في محركات البحث، ولا يوجد رابط لها في الصفحة العامة.</p>
<div class="tip">احفظي رابط اللوحة في المفضلة. ولا تشاركيه مع غيركِ؛ فالدخول بكلمة المرور، ولا يرى البيانات إلا حساب المديرة المصرّح له.</div></section>

<section><h2>1. تسجيل الدخول</h2>
{fig('login', 'شاشة الدخول', ['اكتبي البريد الإلكتروني لحسابكِ في اللوحة.', 'اكتبي كلمة المرور. يمكنكِ إظهارها للتأكد من كتابتها.', 'اضغطي «تسجيل الدخول».', 'إن نسيتِ كلمة المرور اضغطي «نسيتِ كلمة المرور؟».'])}
{fig('login-error', 'رسالة واضحة عند خطأ البريد أو كلمة المرور', ['تظهر رسالة الخطأ هنا، وتُمسح كلمة المرور لإعادة كتابتها.'], '74%')}</section>

<section><h2>2. نسيان كلمة المرور</h2>
<ol class="steps"><li>اضغطي «نسيتِ كلمة المرور؟» واكتبي بريدكِ ثم «إرسال الرابط».</li><li>افتحي الرسالة من البريد نفسه على الجهاز نفسه، واضغطي الرابط؛ تعود بكِ إلى اللوحة لتكتبي كلمة مرور جديدة (8 أحرف على الأقل) مرتين.</li><li>سجّلي الدخول بكلمة المرور الجديدة.</li></ol>
{fig('forgot', 'طلب رابط تعيين كلمة المرور', ['البريد الإلكتروني المسجل للوحة.', 'إرسال الرابط.'], '74%')}
<div class="tip">إن لم تصلكِ الرسالة خلال دقائق، فتحققي من مجلد الرسائل غير المرغوب فيها. وإن تعذّر ذلك، يعيّن مسؤول المنصة كلمة مرور مؤقتة من لوحة Supabase وفق «دليل النشر» (الاستعادة الآمنة عبر المسؤول).</div></section>

<section><h2>3. قراءة الأرقام والنتائج</h2>
<p>بعد الدخول تظهر «نظرة عامة»: عدد المشاركات والمكتملة ونسبة الإتمام والشهادات، ومقارنة متوسطي القياسين القبلي والبعدي.</p>
{fig('overview', 'أعلى اللوحة', ['«تحديث البيانات» لجلب أحدث الأرقام (يظهر وقت آخر تحديث بجانبه).', 'الأقسام الأربعة: نظرة عامة، تحليل النتائج، سجل المستفيدات، التقارير والشواهد.', 'اختيار المسار.', 'اختيار الفترة.', 'تسجيل الخروج.'])}
{fig('overview-kpis', 'بطاقات الأرقام ومقارنة القياسين')}
<div class="tip">الأرقام «مشاركات» وليست «أشخاصًا»؛ فقد تبدأ المستفيدة أكثر من مشاركة. ومتوسطات القياس من المشاركات المكتملة فقط.</div></section>

<section><h2>4. المسار والفترة</h2>
{fig('filters', 'تتغير كل الأرقام والتقارير معًا بحسب الاختيار', ['المسار: جميع المسارات أو مسار واحد.', 'الفترة: كل الفترة، أو آخر 7 أيام، أو آخر 30 يومًا، أو هذا الشهر، أو فترة محددة.', 'سطر يوضح البيانات المعروضة حاليًا وعددها.'])}
<div class="tip">الفترة تُحسب بتاريخ <b>بدء المشاركة</b>. ولإلغاء التصفية اختاري «جميع المسارات» و«كل الفترة».</div></section>

<section><h2>5. تحليل النتائج والقراءة التحليلية</h2>
{fig('analysis', 'التحليل العام وتحليل المسارات والتطبيقات الستة')}
{fig('reading', 'القراءة التحليلية تُكتب آليًا من الأرقام نفسها، مع التوصيات')}
<div class="tip">لا تظهر استنتاجات عند قلة المشاركات المكتملة، ويُذكر حجم العينة دائمًا. والقراءة وصفية: ارتفاع النتائج وحده ليس دليلًا سببيًا.</div></section>

<section><h2>6. سجل المستفيدات</h2>
{fig('records', 'البحث والتصفية', ['ابحثي بالاسم (يتجاهل الهمزات والتاء المربوطة).', 'حالة الإتمام: الكل، أو مكتملة، أو غير مكتملة.', 'حالة الشهادة: الكل، أو صادرة، أو لم تصدر، أو ملغاة.', 'اضغطي الاسم لعرض تفاصيل المشاركة.'])}
{fig('person', 'تفاصيل مشاركة (للاطلاع فقط)', ['مراحل الرحلة وتواريخها.', 'النتائج والحالة والرقم المرجعي للشهادة.'], '74%')}</section>

<section><h2>7. الشهادات</h2>
<p>تصدر الشهادة الرسمية الموقّعة حين تؤكد المستفيدة اسمها بعد إتمام القياس البعدي، ويحمل كل منها رقمًا مرجعيًا فريدًا يمكن التحقق منه في صفحة «التحقق من الشهادة» العامة دون إظهار الاسم.</p>
{fig('certs-filter', 'عرض الشهادات الصادرة فقط من «حالة الشهادة»', ['اختاري «صادرة» أو «ملغاة».'])}
<p><b>حالات الشهادة:</b> «صادرة» سارية · «قيد الإصدار» بدأ إصدارها ولم يكتمل (تكتمل تلقائيًا حين تعيد المستفيدة المحاولة) · «ملغاة» لا تُحسب ضمن السارية · «لم تصدر».</p>
<div class="tip">تصحيح اسم بعد صدور الشهادة إجراء إداري يلغي الشهادة القديمة ويصدر شهادة جديدة برقم جديد؛ ويتم وفق «دليل التسليم» بالتنسيق مع مسؤول المنصة.</div></section>

<section><h2>8. تنزيل التقارير</h2>
{fig('reports', 'قسم «التقارير والشواهد»', ['التقرير الشامل للمبادرة (PDF).', 'تقرير قياس الأثر (PDF).', 'كشف المستفيدات (Excel).', 'كشف الشهادات (PDF).', 'كشف الشهادات (Excel).'])}
<ol class="steps"><li>اختاري المسار والفترة أعلى الصفحة أولًا؛ فالتقارير تُنشأ بالبيانات المعروضة نفسها.</li><li>اضغطي «معاينة» لرؤية ملخص سريع، أو «تحميل» مباشرة.</li><li>ينزل الملف إلى مجلد التنزيلات باسم واضح يتضمن تاريخ التصدير، مثل:<br><bdi style="unicode-bidi:isolate">التقرير الشامل للمبادرة - مبادرة القيادة الذكية - <span dir="ltr">2026-12-18.pdf</span></bdi></li></ol>
{fig('preview', 'المعاينة وزر التحميل', ['تحميل الملف من نافذة المعاينة.'], '74%')}
<div class="warn">كشف المستفيدات وكشف الشهادات يتضمنان أسماء: احفظيهما في مكان آمن، ولا تُرسليهما إلا لمن يحق له الاطلاع. والتقرير الشامل وتقرير قياس الأثر بلا أسماء.</div></section>

<section><h2>9. انقطاع الإنترنت وانتهاء الجلسة</h2>
{fig('offline', 'رسالة واضحة عند انقطاع الاتصال؛ تبقى الأرقام من آخر تحديث', ['رسالة الحالة.'], '74%')}
<p>إذا انتهت الجلسة (بعد مدة من عدم الاستخدام) تعود اللوحة إلى شاشة الدخول برسالة توضيحية؛ سجّلي الدخول مرة أخرى. ولا تُعرض أي أرقام قبل اكتمال تحميل البيانات، حرصًا على دقتها.</p></section>

<section><h2>10. تسجيل الخروج والجوال</h2>
<div class="two">{fig('logout', 'بعد تسجيل الخروج تُمسح البيانات من الشاشة', ['رسالة تأكيد الخروج.'])}{fig('mobile', 'اللوحة على الجوال')}</div>
<h3>11. تنبيهات الخصوصية</h3><ul><li>سجّلي الخروج دائمًا بعد الانتهاء، خاصة على الأجهزة المشتركة.</li><li>لا تشاركي كلمة المرور، ولا تحفظيها في جهاز مشترك.</li><li>اللوحة للاطلاع فقط: لا تعدّل النتائج ولا تحذف المشاركات.</li><li>أسماء المستفيدات ونتائجهن سرية، وتُستخدم لأغراض المبادرة فقط.</li></ul></section>
</body></html>"""

async def main():
    await capture()
    os.makedirs(OUT, exist_ok=True)
    hp = os.path.join(OUT, 'principal-guide.html')
    open(hp, 'w', encoding='utf-8').write(html())
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome'); pg = await b.new_page()
        await pg.goto('file://' + hp); await pg.wait_for_load_state('networkidle'); await pg.evaluate('document.fonts.ready')
        # لا عنوان يتيم: كل عنوان مع الكتلة التي تليه في وحدة لا تنقسم بين صفحتين
        await pg.evaluate("""() => document.querySelectorAll('section h2, section h3').forEach(h => {
          const n = h.nextElementSibling; if (!n) return;
          const k = document.createElement('div'); k.style.breakInside = 'avoid'; h.before(k); k.append(h, n); })""")
        await pg.pdf(path=os.path.join(OUT, 'دليل استخدام لوحة القيادة المدرسية.pdf'), format='A4', print_background=True, prefer_css_page_size=True)
        await b.close()
    os.remove(hp)
    print('guide:', os.path.join(OUT, 'دليل استخدام لوحة القيادة المدرسية.pdf'))

if __name__ == '__main__':
    asyncio.run(main())
