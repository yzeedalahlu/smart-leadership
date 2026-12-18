"""
أداة بناء نسخة النشر العامة للمنصة الموحدة (لا تُنشر هي نفسها).
تنسخ ما تحتاجه المتصفحات فقط إلى مجلد مستقل، وتولّد js/config.js من متغيرات البيئة:
    SUPABASE_URL=https://xxxx.supabase.co SUPABASE_PUBLISHABLE_KEY=sb_publishable_... \
    [CERTIFICATE_URL=https://xxxx.supabase.co/functions/v1/certificate-pdf] \
    python3 tools/build-public.py [مجلد_الإخراج=dist] [--zip ملف.zip]
بدون المتغيرين تُبنى النسخة بإعدادات فارغة (التصفح الحر يعمل، والرحلة تعرض رسالة «لم يُضبط الاتصال»).

تُضمَّن فقط:
  الصفحات: index.html · watch.html · verify.html (التحقق من الشهادة) · privacy.html (إشعار الخصوصية)
  admin/ (لوحة المديرة: index.html و css و js، دون النموذج التجريبي demo-data.js)
  css/ · js/ (دون config.example.js) · assets/ (دون assets/cert/manifest.json)
  _headers (ترويسات الأمان وسياسة أمان المحتوى في Netlify)
تُستبعد دائمًا: supabase/ (SQL ودالة الخادم والمراجعات) · dev/ (الاختبارات والمحاكي) · tools/ ·
  docs/ (اللقطات والتقارير) · كل ملف .md أو .py أو .sh أو .sql · ملفات البيئة · أي ملف توقيع.
وتفحص الناتج قبل الانتهاء، وتتوقف بخطأ إن وجدت: مفتاح إجابات، أو ملف داخلي، أو مفتاحًا سريًا،
أو صورة توقيع، أو بيانات تجريبية، أو نصًا مضمّنًا (script) يخالف سياسة أمان المحتوى.
"""
import json, os, re, shutil, sys, zipfile, base64

HERE = os.path.dirname(os.path.abspath(__file__)); SRC = os.path.normpath(os.path.join(HERE, '..'))
args = sys.argv[1:]; ZIP = None
if '--zip' in args: k = args.index('--zip'); ZIP = args[k + 1]; del args[k:k + 2]
OUT = os.path.abspath(args[0] if args else os.path.join(SRC, 'dist'))
if OUT == SRC or OUT.startswith(SRC + os.sep) and os.path.basename(OUT) != 'dist':
    sys.exit('مجلد الإخراج يجب أن يكون dist أو خارج مجلد المصدر')

url = os.environ.get('SUPABASE_URL', '').strip().rstrip('/')
key = os.environ.get('SUPABASE_PUBLISHABLE_KEY', '').strip()
cert = os.environ.get('CERTIFICATE_URL', '').strip()
def secret(k):
    if k.lower().startswith('sb_secret_'): return True
    p = k.split('.')
    if len(p) == 3:
        try: return json.loads(base64.urlsafe_b64decode(p[1] + '==')).get('role') != 'anon'
        except Exception: return True
    return False
if key and secret(key): sys.exit('رُفض البناء: المفتاح سري (service_role أو sb_secret_). استخدمي المفتاح المنشور فقط.')
if url and not re.fullmatch(r'https://[a-z0-9-]+(\.[a-z0-9-]+)+', url, re.I): sys.exit('عنوان SUPABASE_URL غير صالح (يجب أن يبدأ بـ https://)')
if cert and not re.fullmatch(r'https://[a-z0-9.-]+(/[A-Za-z0-9._/-]*)?', cert): sys.exit('عنوان CERTIFICATE_URL غير صالح (https فقط)')

if os.path.exists(OUT): shutil.rmtree(OUT)
os.makedirs(OUT)
for f in ('index.html', 'watch.html', 'verify.html', 'privacy.html'):
    shutil.copy2(os.path.join(SRC, f), OUT)
INTERNAL = re.compile(r'\.(md|py|sh|sql|mjs|ts)$|signature|^\.|^config\.example\.js$|^demo-data\.js$|^manifest\.json$', re.I)
skip = lambda d, names: [n for n in names if INTERNAL.search(n)]
for d in ('css', 'js', 'assets'):
    shutil.copytree(os.path.join(SRC, d), os.path.join(OUT, d), ignore=skip)
# لوحة المديرة: دون النموذج التجريبي، ومع حذف وسم تحميله من الصفحة
shutil.copytree(os.path.join(SRC, 'admin'), os.path.join(OUT, 'admin'), ignore=skip)
ah = os.path.join(OUT, 'admin/index.html')
t = open(ah, encoding='utf-8').read()
t = t.replace('<script src="js/demo-data.js"></script>\n', '')
open(ah, 'w', encoding='utf-8').write(t)

cfg = open(os.path.join(SRC, 'js/config.js'), encoding='utf-8').read()
cfg = re.sub(r"SUPABASE_URL: '[^']*'", f"SUPABASE_URL: {json.dumps(url)}", cfg)
cfg = re.sub(r"SUPABASE_PUBLISHABLE_KEY: '[^']*'", f"SUPABASE_PUBLISHABLE_KEY: {json.dumps(key)}", cfg)
if cert: cfg = cfg.replace('\n};', f',\n  CERTIFICATE_URL: {json.dumps(cert)}\n}};', 1)
open(os.path.join(OUT, 'js/config.js'), 'w', encoding='utf-8').write(cfg)

# ترويسات Netlify: سياسة أمان المحتوى وترويسات الحماية
supa = 'https://*.supabase.co'
csp = ("default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; "
       f"connect-src 'self' {supa}; media-src 'self' blob:; worker-src 'none'; object-src 'none'; frame-src 'none'; "
       "base-uri 'self'; form-action 'self'; frame-ancestors 'none'; upgrade-insecure-requests")
open(os.path.join(OUT, '_headers'), 'w', encoding='utf-8').write(f"""/*
  Content-Security-Policy: {csp}
  X-Content-Type-Options: nosniff
  X-Frame-Options: DENY
  Referrer-Policy: strict-origin-when-cross-origin
  Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()
  Strict-Transport-Security: max-age=31536000
  Cross-Origin-Opener-Policy: same-origin
/admin/*
  Cache-Control: no-store
  X-Robots-Tag: noindex, nofollow
/verify.html
  X-Robots-Tag: noindex
/assets/videos/*
  Cache-Control: public, max-age=604800
/assets/fonts/*
  Cache-Control: public, max-age=2592000
""")

# فحوص الناتج
problems = []
for dp, dn, fn in os.walk(OUT):
    for f in fn:
        p = os.path.join(dp, f); rel = os.path.relpath(p, OUT)
        if f != '_headers' and (INTERNAL.search(f) or re.search(r'\.env|\.(sql|md|py|sh)$', f, re.I)): problems.append('ملف داخلي: ' + rel)
        if re.search(r'signature', rel, re.I): problems.append('ملف توقيع: ' + rel)
        if f.endswith(('.js', '.html', '.css')):
            t = open(p, encoding='utf-8', errors='ignore').read()
            if re.search(r'sb_secret_[A-Za-z0-9]|eyJhbGciOi[A-Za-z0-9_-]+\.eyJ[A-Za-z0-9_-]*cm9sZSI6InNlcnZpY2Vfcm9sZS', t): problems.append('مفتاح سري: ' + rel)
            if f.endswith('.html') and re.search(r'<script(?![^>]*\bsrc=)[^>]*>', t): problems.append('نص script مضمّن (يخالف CSP): ' + rel)
            if f.endswith('.html') and re.search(r'\son[a-z]+\s*=\s*"', t): problems.append('معالج أحداث مضمّن (يخالف CSP): ' + rel)
            if 'LOCALTEST' in t: problems.append('مفتاح اختبار محلي: ' + rel)
q = open(os.path.join(OUT, 'js/content/source/questions.js'), encoding='utf-8').read().split('window.SL_QUESTIONS', 1)[1]
if re.search(r'\banswer\s*:|\bbasis\s*:', q): problems.append('مفتاح إجابات في js/content/source/questions.js')
if os.path.exists(os.path.join(OUT, 'admin/js/demo-data.js')) or 'demo-data.js' in open(ah, encoding='utf-8').read(): problems.append('النموذج التجريبي في لوحة المديرة')
for need in ('verify.html', 'privacy.html', 'admin/index.html', 'assets/fonts/pdf/ElMessiri-Bold.ttf', 'assets/cert/prin.jpg', 'js/pdf/pdf.js', '_headers'):
    if not os.path.exists(os.path.join(OUT, need)): problems.append('ملف لازم مفقود: ' + need)
if problems: shutil.rmtree(OUT); sys.exit('رُفض البناء:\n' + '\n'.join(problems))

n = sum(len(fn) for _, _, fn in os.walk(OUT)); size = sum(os.path.getsize(os.path.join(dp, f)) for dp, _, fn in os.walk(OUT) for f in fn)
print(f'تم بناء نسخة النشر: {OUT} ({n} ملفًا، {size / 1048576:.1f} م.ب) · الاتصال: {"مضبوط" if url and key else "غير مضبوط (فارغ)"} · الشهادات: {cert or (url + "/functions/v1/certificate-pdf" if url else "غير مضبوطة")}')
if ZIP:
    with zipfile.ZipFile(ZIP, 'w', zipfile.ZIP_DEFLATED) as z:
        for dp, dn, fn in os.walk(OUT):
            for f in sorted(fn):
                p = os.path.join(dp, f); z.write(p, 'smart-leadership-unified/' + os.path.relpath(p, OUT))
    print('ZIP:', ZIP, os.path.getsize(ZIP), 'بايت')
