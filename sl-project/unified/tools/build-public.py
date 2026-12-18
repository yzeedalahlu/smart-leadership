"""
أداة بناء نسخة النشر العامة للمنصة الموحدة (لا تُنشر هي نفسها).
تنسخ ما تحتاجه المتصفحات فقط إلى مجلد مستقل، وتولّد js/config.js من متغيرات البيئة:
    SUPABASE_URL=https://xxxx.supabase.co SUPABASE_PUBLISHABLE_KEY=sb_publishable_... \
    python3 tools/build-public.py [مجلد_الإخراج=dist] [--zip ملف.zip]
بدون المتغيرين تُبنى النسخة بإعدادات فارغة (التصفح الحر يعمل، والرحلة تعرض رسالة «لم يُضبط الاتصال»).
تُضمَّن فقط:  index.html · watch.html · css/ · js/ (دون config.example.js) · assets/
تُستبعد دائمًا: supabase/ (SQL والمراجعة الأمنية) · dev/ (الاختبارات وخادم المحاكاة) · tools/ · docs/ (اللقطات)
               · التقارير *.md · .gitignore · أي ملف توقيع أو .env
وتفحص الناتج قبل الانتهاء، وتتوقف بخطأ إن وجدت:
  مفتاح إجابات في بنك الأسئلة، أو ملف SQL/MD، أو مفتاحًا سريًا، أو صورة توقيع.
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
def secret(k):
    if k.lower().startswith('sb_secret_'): return True
    p = k.split('.')
    if len(p) == 3:
        try: return json.loads(base64.urlsafe_b64decode(p[1] + '==')).get('role') != 'anon'
        except Exception: return True
    return False
if key and secret(key): sys.exit('رُفض البناء: المفتاح سري (service_role أو sb_secret_). استخدمي المفتاح المنشور فقط.')
if url and not re.fullmatch(r'https://[a-z0-9-]+(\.[a-z0-9-]+)+', url, re.I): sys.exit('عنوان SUPABASE_URL غير صالح (يجب أن يبدأ بـ https://)')

if os.path.exists(OUT): shutil.rmtree(OUT)
os.makedirs(OUT)
for f in ('index.html', 'watch.html'):   # watch.html: صفحة مشاهدة فيديو الشرح (رموز QR)
    shutil.copy2(os.path.join(SRC, f), OUT)
skip = lambda d, names: [n for n in names if n in ('config.example.js',) or re.search(r'signature', n, re.I) or n.startswith('.')]
for d in ('css', 'js', 'assets'):
    shutil.copytree(os.path.join(SRC, d), os.path.join(OUT, d), ignore=skip)
cfg = open(os.path.join(SRC, 'js/config.js'), encoding='utf-8').read()
cfg = re.sub(r"SUPABASE_URL: '[^']*'", f"SUPABASE_URL: {json.dumps(url)}", cfg)
cfg = re.sub(r"SUPABASE_PUBLISHABLE_KEY: '[^']*'", f"SUPABASE_PUBLISHABLE_KEY: {json.dumps(key)}", cfg)
open(os.path.join(OUT, 'js/config.js'), 'w', encoding='utf-8').write(cfg)

# فحوص الناتج
problems = []
for dp, dn, fn in os.walk(OUT):
    for f in fn:
        p = os.path.join(dp, f); rel = os.path.relpath(p, OUT)
        if re.search(r'\.(sql|md|py|sh)$|signature|\.env', f, re.I): problems.append('ملف داخلي: ' + rel)
        if f.endswith(('.js', '.html', '.css')):
            t = open(p, encoding='utf-8', errors='ignore').read()
            if re.search(r'sb_secret_|service_role', t) and not rel.endswith(('js/core/api.js', 'js/config.js')): problems.append('ذكر مفتاح سري: ' + rel)
q = open(os.path.join(OUT, 'js/content/source/questions.js'), encoding='utf-8').read().split('window.SL_QUESTIONS', 1)[1]
if re.search(r'\banswer\s*:|\bbasis\s*:', q): problems.append('مفتاح إجابات في js/content/source/questions.js')
if problems: shutil.rmtree(OUT); sys.exit('رُفض البناء:\n' + '\n'.join(problems))

n = sum(len(fn) for _, _, fn in os.walk(OUT))
print(f'تم بناء نسخة النشر: {OUT} ({n} ملفًا) · الاتصال: {"مضبوط" if url and key else "غير مضبوط (فارغ)"}')
if ZIP:
    with zipfile.ZipFile(ZIP, 'w', zipfile.ZIP_DEFLATED) as z:
        for dp, dn, fn in os.walk(OUT):
            for f in sorted(fn):
                p = os.path.join(dp, f); z.write(p, 'smart-leadership-unified/' + os.path.relpath(p, OUT))
    print('ZIP:', ZIP, os.path.getsize(ZIP), 'بايت')
