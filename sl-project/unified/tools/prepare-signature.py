#!/usr/bin/env python3
"""
أداة إعداد ملف التوقيع الخاص قبل رفعه إلى المستودع الخاص في Supabase Storage (sl-private/signature.png).
تُشغَّل على جهاز موثوق فقط. لا تحفظي الناتج داخل مجلد المشروع، ولا ترفعيه إلى GitHub.

  python3 tools/prepare-signature.py <صورة التوقيع الأصلية> <ملف الناتج خارج المشروع>.png

ما تفعله:
- تحويل الخلفية البيضاء أو الفاتحة إلى شفافية (إن لم تكن الصورة شفافة أصلًا) مع حواف ناعمة.
- قص الفراغ حول التوقيع.
- تصغيره إلى حاجة الطباعة فقط: موضع التوقيع في الشهادة 30×16.5 ملم، فيكفي نحو 420×240 بكسل
  (قرابة 350 نقطة/بوصة)؛ فلا تُرسل الصورة الأصلية عالية الدقة إلى أي مكان.
- حفظه PNG بعمق 8 بت بلا تشابك (الصيغة التي تقرؤها دالة الخادم).
"""
import os, sys
from PIL import Image, ImageChops

MAX_W, MAX_H = 420, 240

def prepare(src, dst):
    ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
    if os.path.abspath(dst).startswith(ROOT + os.sep):
        sys.exit('رُفض: احفظي ملف التوقيع خارج مجلد المشروع (لا يُرفع إلى GitHub).')
    im = Image.open(src)
    im = im.convert('RGBA')
    a = im.getchannel('A')
    if a.getextrema()[0] == 255:                          # بلا شفافية: الخلفية الفاتحة ← شفافة
        g = im.convert('L')
        alpha = g.point(lambda v: 0 if v >= 235 else 255 if v <= 150 else int((235 - v) * 255 / 85))
        im.putalpha(alpha)
    bbox = im.getchannel('A').point(lambda v: 255 if v > 12 else 0).getbbox()
    if not bbox: sys.exit('لم يُعثر على توقيع في الصورة.')
    pad = 6
    im = im.crop((max(0, bbox[0] - pad), max(0, bbox[1] - pad), min(im.width, bbox[2] + pad), min(im.height, bbox[3] + pad)))
    k = min(1, MAX_W / im.width, MAX_H / im.height)
    if k < 1: im = im.resize((max(1, round(im.width * k)), max(1, round(im.height * k))), Image.LANCZOS)
    im.save(dst, 'PNG', optimize=True)
    print(f'تم: {dst} ({im.width}×{im.height} بكسل، {os.path.getsize(dst)} بايت). ارفعيه باسم signature.png إلى المستودع الخاص sl-private.')

if __name__ == '__main__':
    if len(sys.argv) != 3: sys.exit(__doc__)
    prepare(sys.argv[1], sys.argv[2])
