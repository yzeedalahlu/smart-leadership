"""يزيل طبقة إضافة المتصفح من تسجيل Power Automate دون المساس بواجهة التطبيق:
إطار الحواف البرتقالي، وشارة «Claude is working here» أعلى الوسط، والمؤشر البرتقالي ووسمه («Clicking/Typing»).
يُقصر الإزالة على مواضع معروفة: الحواف، ومستطيل الشارة (يُستبدل برقعة الشريط العلوي من إطار نظيف قبل ظهورها)،
ومربع حول موضع المؤشر المسجّل في ui_events_pa.json؛ فلا تتأثر الأيقونات الحمراء أو البرتقالية في بقية الواجهة.
الاستخدام: python3 clean_overlay_pa.py in.mp4 events.json out.mp4"""
import sys, json, subprocess, cv2, numpy as np
src, evp, dst = sys.argv[1], sys.argv[2], sys.argv[3]
W, H = map(int, subprocess.run(['ffprobe', '-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', src], capture_output=True, text=True).stdout.strip().split(','))
ev = json.load(open(evp)); S = ev['scale']
pts = sorted([(t / 1000, x * S, y * S) for t, x, y in ev['downs']] + [(t / 1000, x * S, y * S) for t, x, y in ev['hovers']])
def cur(ts):
    # الموضع الحالي، والمواضع التالية خلال 1.5 ث (المؤشر يتحرك نحوها قبل تسجيل الحدث)، وخط الحركة بينها
    p = None; out = []
    for t, x, y in pts:
        if t <= ts + 0.05: p = (x, y)
        elif t <= ts + 1.5: out.append((x, y))
        else: break
    return ([p] if p else []) + out
PILL = (820, 0, 1340, 72)          # مستطيل الشارة بوحدات بكسل التسجيل
E_ = 14
dec = subprocess.Popen(['ffmpeg', '-v', 'error', '-i', src, '-vf', 'fps=30', '-f', 'rawvideo', '-pix_fmt', 'bgr24', '-'], stdout=subprocess.PIPE)
enc = subprocess.Popen(['ffmpeg', '-y', '-v', 'error', '-f', 'rawvideo', '-pix_fmt', 'bgr24', '-s', f'{W}x{H}', '-r', '30', '-i', '-',
                        '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '12', '-g', '15', '-pix_fmt', 'yuv444p', dst], stdin=subprocess.PIPE)
k = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (25, 25))
bg = None; pill_ref = None; n = 0; hist = []
while True:
    buf = dec.stdout.read(W * H * 3)
    if len(buf) < W * H * 3: break
    f = np.frombuffer(buf, np.uint8).reshape(H, W, 3).copy(); ts = n / 30
    if n == 150: pill_ref = f[PILL[1]:PILL[3], PILL[0]:PILL[2]].copy()   # الثانية 5: قبل ظهور أي طبقة
    hsv = cv2.cvtColor(f, cv2.COLOR_BGR2HSV)
    strict = cv2.inRange(hsv, (0, 110, 110), (13, 255, 245))
    pale = cv2.inRange(hsv, (0, 28, 150), (14, 255, 255)) | cv2.inRange(hsv, (0, 110, 110), (14, 255, 255)) | cv2.inRange(hsv, (170, 60, 150), (180, 255, 255))
    m = np.zeros((H, W), np.uint8)
    # الحواف
    for sl in [(slice(0, E_), slice(None)), (slice(None), slice(0, E_)), (slice(None), slice(W - E_, W)), (slice(1050, H), slice(None))]:
        m[sl] = strict[sl]
    # المؤشر ووسمه
    ps = cur(ts)
    box = np.zeros((H, W), np.uint8)
    for (x, y) in ps:
        x, y = int(x), int(y); cv2.rectangle(box, (max(0, x - 40), max(0, y - 40)), (min(W, x + 300), min(H, y + 120)), 255, -1)
    for a, b in zip(ps, ps[1:]):   # مسار الحركة
        cv2.line(box, (int(a[0]) + 120, int(a[1]) + 40), (int(b[0]) + 120, int(b[1]) + 40), 255, 200)
    hist.append(box); hist[:] = hist[-10:]
    ub = np.zeros((H, W), np.uint8)
    for b in hist: ub |= b
    m |= (pale & ub)
    m = cv2.dilate(m, k)
    if bg is None: bg = f.copy()
    mb = m > 0
    f[mb] = bg[mb]
    bg[~mb] = f[~mb]
    if n == 150:
        ref_nb = np.concatenate([f[PILL[1]:PILL[3], PILL[0] - 60:PILL[0]], f[PILL[1]:PILL[3], PILL[2]:PILL[2] + 60]], 1).reshape(-1, 3).mean(0)
    if pill_ref is not None and n > 150:   # الشريط العلوي ثابت؛ تُلصق الرقعة النظيفة دائمًا، مع مطابقة تعتيم النوافذ المنبثقة
        nb = np.concatenate([f[PILL[1]:PILL[3], PILL[0] - 60:PILL[0]], f[PILL[1]:PILL[3], PILL[2]:PILL[2] + 60]], 1).reshape(-1, 3).mean(0)
        f[PILL[1]:PILL[3], PILL[0]:PILL[2]] = np.clip(pill_ref.astype(np.float32) * (nb / np.maximum(ref_nb, 1)), 0, 255).astype(np.uint8)
    enc.stdin.write(f.tobytes()); n += 1
enc.stdin.close(); enc.wait(); print('frames', n)
