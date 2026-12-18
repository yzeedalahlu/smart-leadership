#!/usr/bin/env python3
"""
أداة تطوير: نسخ مكتبة PDF المشتركة (الخطوط والتشكيل العربي وكاتب PDF) من
supabase/functions/certificate-pdf/lib/ إلى js/pdf/ لتستخدمها لوحة المديرة
في توليد التقارير داخل المتصفح. المصدر الوحيد هو مجلد دالة الخادم.
    python3 tools/sync-pdf-lib.py          ← نسخ
    python3 tools/sync-pdf-lib.py --check  ← فحص المطابقة بالبايت (للاختبارات)
"""
import filecmp, os, shutil, sys
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
SRC = os.path.join(ROOT, 'supabase/functions/certificate-pdf/lib'); DST = os.path.join(ROOT, 'js/pdf')
FILES = ['ttf.js', 'arabic.js', 'pdf.js', 'png.js']
if '--check' in sys.argv:
    bad = [f for f in FILES if not os.path.exists(os.path.join(DST, f)) or not filecmp.cmp(os.path.join(SRC, f), os.path.join(DST, f), shallow=False)]
    print('OK' if not bad else 'MISMATCH ' + ' '.join(bad)); sys.exit(1 if bad else 0)
os.makedirs(DST, exist_ok=True)
for f in FILES: shutil.copyfile(os.path.join(SRC, f), os.path.join(DST, f))
print('synced', len(FILES))
