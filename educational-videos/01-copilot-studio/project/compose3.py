#!/usr/bin/env python3
"""المسودة الثالثة — فيديو Copilot Studio.
يركّب: مشاهد الحركة (frames/<scene>/#####.jpg من scenes.html) + لقطات الواجهة الحقيقية (take3) + التوثيق الثابت + صوت منى والموسيقى.
لاستبدال المشهد المؤقت للاختبار بتسجيل حقيقي: غيّري TIMELINE['phtest'] إلى لقطة ui (انظري README_draft2.md).
الاستخدام: python3 compose2.py            (الفيديو كاملًا)
           python3 compose2.py --stills 43,48  (صور ثابتة للمراجعة)
"""
import json, os, sys, subprocess, math
import cv2, numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
FPS, W, H = 30, 1920, 1080
DUR = 89.6
OUT = os.path.join(HERE, 'out', 'SL_V01_CopilotStudio_final_1080p30.mp4')
RAW = os.path.join(HERE, 'media', 'ui_recording_take3.mp4')
EVENTS = os.path.join(HERE, 'media', 'ui_click_events_take3.json')
VO = os.path.join(HERE, 'media', 'mona_vo_main.mp3')          # اللقطة المعتمدة (65.15 ث)
VO3 = os.path.join(HERE, 'media', 'mona_vo_how_features.mp3')  # الجملتان الجديدتان (23.2 ث)
VO3_TEMPO = 1.07
# (الملف، من، إلى، موضعه في الفيديو)
VO_PARTS = [(VO, 0.0, 20.70, 1.2), (VO3, 0.30, 10.45, 22.25), (VO3, 10.80, 23.92, 32.1), (VO, 20.70, 65.15, 44.55)]

# نافذة الواجهة على الشاشة
UX, UY, UW, UH = 40, 104, 1840, 856
ASPECT = UW / UH

# ---------------- الخط الزمني ----------------
# motion: مشهد حركة مرسوم مسبقًا. ui: لقطة من التسجيل الحقيقي. z: مفاتيح التكبير (u, cx, cy, عرض القص بالبكسل الخام)
TIMELINE = [
    dict(id='intro', kind='motion', t0=0.0, t1=11.6, remap=[(0, 0), (1.1, 1.5), (11.1, 11.5), (11.6, 12.2)]),
    dict(id='diff', kind='motion', t0=11.6, t1=22.0, remap=[(0, 0), (3.64, 3.4), (7.76, 7.56), (9.95, 9.95), (10.4, 10.8)]),
    dict(id='how', kind='motion', t0=22.0, t1=31.95, remap=[(0, 0), (0.3, 0.45), (2.05, 1.3), (3.15, 2.1), (4.3, 3.3), (5.4, 4.6), (6.45, 5.3), (7.5, 6.6), (8.6, 7.4), (9.5, 8.05), (9.95, 8.5)]),
    dict(id='feat', kind='motion', t0=31.95, t1=44.25, xfade_out=0.4),
    dict(id='ui_access', kind='ui', t0=44.25, t1=48.45, r0=0.2, r1=3.62, rail='rail_1', cap='cap_access', enter=True,
         z=[(0, 1080, 577, 2160), (0.25, 1080, 577, 2160), (0.7, 1260, 760, 1500), (1, 1270, 770, 1480)], focus=([1089, 560, 423, 479], 0.45)),
    dict(id='ui_name', kind='ui', t0=48.45, t1=52.95, r0=7.8, r1=16.0, rail='rail_1', cap='cap_name', cut=True,
         z=[(0, 1080, 577, 2160), (0.2, 1120, 330, 1300), (1, 1120, 330, 1300)], focus=([800, 226, 650, 72], 0.15)),
    dict(id='ui_ins', kind='ui', t0=52.95, t1=59.25, r0=16.3, r1=23.6, rail='rail_2', cap='cap_ins', cut=True,
         z=[(0, 1120, 330, 1300), (0.2, 1235, 590, 1350), (1, 1235, 600, 1350)], focus=([790, 470, 880, 250], 0.1)),
    dict(id='ui_web', kind='ui', t0=59.25, t1=60.55, r0=24.6, r1=26.5, rail='rail_3', cap='cap_kn', cut=True,
         z=[(0, 600, 760, 1300), (1, 600, 760, 1300)], focus=([30, 650, 700, 200], 0.0)),
    dict(id='ui_kn', kind='ui', t0=60.55, t1=63.25, r0=27.0, r1=31.4, rail='rail_3', cap='cap_kn', cut=True,
         z=[(0, 600, 760, 1500), (0.45, 1080, 577, 2160), (1, 1080, 577, 2160)], overlays=[('kn_note', 61.75)], xfade_out=0.35),
    # مشهد مؤقت قابل للاستبدال (يتطلب ترخيص Copilot Studio) — انظري README
    dict(id='phtest', kind='motion', t0=63.25, t1=72.65, rail='rail_4', cap='cap_test', xfade_out=0.35, placeholder=True),
    dict(id='ui_pub', kind='ui', t0=72.65, t1=79.25, r0=33.9, r1=38.3, hold=True, rail='rail_5', cap='cap_pub', xfade_out=0.4,
         z=[(0, 1080, 577, 2160), (0.12, 1080, 577, 2160), (0.3, 700, 330, 1300), (1, 700, 330, 1300)],
         spot=('publish', 73.25), overlays=[('pub_1', 73.65), ('pub_2', 74.65), ('pub_3', 77.3), ('pub_note', 77.9)]),
    dict(id='finale', kind='motion', t0=79.25, t1=89.3, remap=[(0, 0), (7.9, 8.95), (8.3, 9.6), (9.2, 11.0), (10.05, 11.95)]),
]
# إزاحة مشاهد الواجهة وما بعدها لتطابق موضع الجزء الثاني من التعليق (44.55 ث)
SHIFT = 0.30
for _s in TIMELINE:
    if _s['t0'] >= 44.25:
        _s['t0'] += SHIFT; _s['t1'] += SHIFT
        if 'overlays' in _s: _s['overlays'] = [(n, x + SHIFT) for n, x in _s['overlays']]
        if 'spot' in _s: _s['spot'] = (_s['spot'][0], _s['spot'][1] + SHIFT)
    elif _s['t1'] == 44.25: _s['t1'] += SHIFT

def L(name, _c={}):
    if name not in _c:
        im = cv2.imread(os.path.join(HERE, 'L', name + '.png'), cv2.IMREAD_UNCHANGED)
        if im.shape[2] == 3: im = np.dstack([im, np.full(im.shape[:2], 255, np.uint8)])
        a = im[:, :, 3:4].astype(np.float32) / 255
        _c[name] = (im[:, :, :3].astype(np.float32) * a, a)
    return _c[name]

def over(base, name, alpha=1.0, dy=0.0):
    if alpha <= 0.004: return
    pm, a = L(name)
    if abs(dy) >= 1:
        M = np.float32([[1, 0, 0], [0, 1, dy]])
        pm = cv2.warpAffine(pm, M, (W, H)); a = cv2.warpAffine(a[:, :, 0], M, (W, H))[:, :, None]
    base *= 1 - a * alpha; base += pm * alpha

def ease(x):
    x = min(max(x, 0.0), 1.0); return x * x * (3 - 2 * x)

def eout(x):
    x = min(max(x, 0.0), 1.0); return 1 - (1 - x) ** 3

# ---------------- مصادر الإطارات ----------------
class Motion:
    def __init__(self): self.cache = {}
    def get(self, sid, lt):
        d = os.path.join(HERE, 'frames', sid)
        i = int(round(lt * FPS)); n = len([f for f in os.listdir(d) if f[0].isdigit()]) if sid not in self.cache else self.cache[sid]
        self.cache[sid] = n; i = min(max(i, 0), n - 1)
        return cv2.imread(os.path.join(d, f'{i:05d}.jpg')).astype(np.float32)

class UISrc:
    def __init__(self):
        self.cfr = os.path.join(HERE, 'cache_take3_cfr.mp4')
        if not os.path.exists(self.cfr):
            subprocess.run(['ffmpeg', '-y', '-v', 'error', '-i', RAW, '-vf', 'fps=30', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '8',
                            '-g', '1', '-pix_fmt', 'yuv444p', self.cfr], check=True)
        self.cap = cv2.VideoCapture(self.cfr); self.idx = -1; self.f = None
        self.n = int(self.cap.get(cv2.CAP_PROP_FRAME_COUNT))
    def get(self, t):
        want = min(max(int(round(t * FPS)), 0), self.n - 1)
        if want < self.idx: self.cap.set(cv2.CAP_PROP_POS_FRAMES, want); self.idx = want - 1
        while self.idx < want:
            ok, f = self.cap.read()
            if not ok: break
            self.f = f; self.idx += 1
        return self.f

EV = json.load(open(EVENTS)); S = EV['scale']
LOG = [(k, t / 1000.0, r) for k, t, r in EV['log']]
PTS = [(t, ((r[0] + r[2] / 2) * S, (r[1] + r[3] / 2) * S), r) for k, t, r in LOG if k in ('point', 'publish') and r]
CLICKS = [(t, r) for k, t, r in LOG if k == 'click' and r]

def cursor(ts):
    """موضع المؤشر بإحداثيات التسجيل الخام: حركة منحنية ناعمة بين الأهداف."""
    if ts < PTS[0][0] - 0.8: return None
    pos = PTS[0][1]
    for i, (t, c, _) in enumerate(PTS):
        if ts >= t: pos = c
        elif ts >= t - 0.75:
            p = PTS[i - 1][1] if i else (c[0] + 260, c[1] + 220)
            u = ease((ts - (t - 0.75)) / 0.75)
            mx, my = (p[0] + c[0]) / 2, (p[1] + c[1]) / 2 - 0.18 * math.hypot(c[0] - p[0], c[1] - p[1])
            pos = ((1 - u) ** 2 * p[0] + 2 * (1 - u) * u * mx + u * u * c[0], (1 - u) ** 2 * p[1] + 2 * (1 - u) * u * my + u * u * c[1]); break
        else: break
    return pos

ARROW = np.array([[0, 0], [0, 30], [7.5, 23], [12.5, 34], [17.5, 31.5], [12.5, 21], [22, 21]], np.float32)

def draw_pointer(img, x, y, press):
    s = 1.45 * (0.86 if press else 1.0)
    pts = ARROW * s + [x, y]
    sh = np.zeros(img.shape[:2], np.float32)
    cv2.fillPoly(sh, [(pts + [3, 6]).astype(np.int32)], 1.0, cv2.LINE_AA)
    sh = cv2.GaussianBlur(sh, (0, 0), 4)[:, :, None] * 0.45
    img *= 1 - sh
    cv2.fillPoly(img, [(pts * 16).astype(np.int32)], (255, 255, 255), cv2.LINE_AA, shift=4)
    cv2.polylines(img, [(pts * 16).astype(np.int32)], True, (40, 30, 20), 2, cv2.LINE_AA, shift=4)

def ui_frame(src, ts, z):
    f = src.get(ts); fh, fw = f.shape[:2]
    cx, cy, cw = z; cw = min(cw, fw); ch = cw / ASPECT
    if ch > fh: ch = fh; cw = ch * ASPECT
    x0 = min(max(cx - cw / 2, 0), fw - cw); y0 = min(max(cy - ch / 2, 0), fh - ch)
    M = np.float32([[UW / cw, 0, -x0 * UW / cw], [0, UH / ch, -y0 * UH / ch]])
    interp = cv2.INTER_AREA if cw >= UW else cv2.INTER_LANCZOS4
    out = cv2.warpAffine(f, M, (UW, UH), flags=interp).astype(np.float32)
    if cw < UW:  # تكبير طفيف: شحذ خفيف للنص
        bl = cv2.GaussianBlur(out, (0, 0), 1.1); out = np.clip(out * 1.45 - bl * 0.45, 0, 255)
    return out, (x0, y0, UW / cw)

def interp_z(keys, u):
    for a, b in zip(keys, keys[1:]):
        if a[0] <= u <= b[0]:
            w = ease((u - a[0]) / max(b[0] - a[0], 1e-6))
            return tuple(a[i] + (b[i] - a[i]) * w for i in (1, 2, 3))
    return keys[-1][1:]

MASK = None
def win_mask():
    global MASK
    if MASK is None:
        m = np.zeros((UH, UW), np.uint8); r = 26
        cv2.rectangle(m, (r, 0), (UW - r, UH), 255, -1); cv2.rectangle(m, (0, r), (UW, UH - r), 255, -1)
        for c in [(r, r), (UW - r - 1, r), (r, UH - r - 1), (UW - r - 1, UH - r - 1)]: cv2.circle(m, c, r, 255, -1, cv2.LINE_AA)
        MASK = (m.astype(np.float32) / 255)[:, :, None]
    return MASK

SHADOW = None
def win_shadow():
    global SHADOW
    if SHADOW is None:
        sh = np.zeros((H, W), np.float32); cv2.rectangle(sh, (UX + 20, UY + 30), (UX + UW - 20, UY + UH + 14), 1, -1)
        SHADOW = cv2.GaussianBlur(sh, (0, 0), 26)[:, :, None] * 0.38
    return SHADOW

def render_ui(sc, t, src):
    lt = t - sc['t0']; d = sc['t1'] - sc['t0']; u = lt / d
    if sc.get('hold'): ts = min(sc['r0'] + lt, sc['r1'])
    else: ts = sc['r0'] + u * (sc['r1'] - sc['r0'])
    base = L('uibg')[0].copy()
    img, (x0, y0, k) = ui_frame(src, ts, interp_z(sc['z'], u))
    to_scr = lambda px, py: ((px - x0) * k, (py - y0) * k)
    # إبراز الهدف قبل النقر وبعده + تموّج النقر
    for tc, r in CLICKS:
        dt = ts - tc
        if -0.45 <= dt <= 0.9:
            a = eout((dt + 0.45) / 0.3) * (1 - ease((dt - 0.5) / 0.4))
            x1, y1 = to_scr(r[0] * S, r[1] * S); x2, y2 = to_scr((r[0] + r[2]) * S, (r[1] + r[3]) * S)
            pad = 10
            glow = np.zeros(img.shape[:2], np.float32)
            cv2.rectangle(glow, (int(x1 - pad), int(y1 - pad)), (int(x2 + pad), int(y2 + pad)), 1.0, 5, cv2.LINE_AA)
            glow = cv2.GaussianBlur(glow, (0, 0), 7)[:, :, None]
            img = img * (1 - glow * a * 0.9) + np.array([196, 222, 95], np.float32) * glow * a * 0.9
            cv2.rectangle(img, (int(x1 - pad), int(y1 - pad)), (int(x2 + pad), int(y2 + pad)), (168, 179, 47), 3, cv2.LINE_AA)
        if 0 <= dt <= 0.6:
            p = cursor(tc)
            if p:
                cx, cy = to_scr(*p); rr = 12 + 46 * eout(dt / 0.6); a = 1 - dt / 0.6
                ov = img.copy(); cv2.circle(ov, (int(cx), int(cy)), int(rr), (180, 200, 60), 5, cv2.LINE_AA)
                cv2.circle(ov, (int(cx), int(cy)), int(rr * 0.55), (220, 235, 150), -1, cv2.LINE_AA)
                img = img * (1 - a * 0.7) + ov * a * 0.7
    p = cursor(ts)
    if p:
        cx, cy = to_scr(*p)
        press = any(0 <= ts - tc <= 0.15 for tc, _ in CLICKS)
        if -40 < cx < UW and -40 < cy < UH: draw_pointer(img, cx, cy, press)
    # الإضاءة على زر النشر
    if sc.get('spot') and t >= sc['spot'][1]:
        w = ease((t - sc['spot'][1]) / 0.6)
        r = [rr for kk, tt, rr in LOG if kk == sc['spot'][0]][0]
        x1, y1 = to_scr(r[0] * S, r[1] * S); x2, y2 = to_scr((r[0] + r[2]) * S, (r[1] + r[3]) * S)
        dim = np.full(img.shape[:2], 0.6 * w, np.float32)
        cv2.rectangle(dim, (int(x1 - 14), int(y1 - 12)), (int(x2 + 14), int(y2 + 12)), 0, -1)
        dim = cv2.GaussianBlur(dim, (0, 0), 8)[:, :, None]; img *= 1 - dim
        puls = 0.5 + 0.5 * math.sin((t - sc['spot'][1]) * 5)
        cv2.rectangle(img, (int(x1 - 14), int(y1 - 12)), (int(x2 + 14), int(y2 + 12)), (130 + 60 * puls, 200, 230), 4, cv2.LINE_AA)
    # التركيز البصري: تعتيم ما حول العنصر المشروح
    if sc.get('focus'):
        (fx, fy, fw_, fh_), fu = sc['focus']
        w = ease((u - fu) / 0.12) if u >= fu else 0.0
        if w > 0:
            x1, y1 = to_scr(fx, fy); x2, y2 = to_scr(fx + fw_, fy + fh_)
            dim = np.full(img.shape[:2], 0.42 * w, np.float32)
            cv2.rectangle(dim, (int(x1 - 18), int(y1 - 18)), (int(x2 + 18), int(y2 + 18)), 0, -1)
            dim = cv2.GaussianBlur(dim, (0, 0), 16)[:, :, None]; img = img * (1 - dim)
    # تركيب النافذة
    ent = 1.0
    if sc.get('enter'): ent = eout(lt / 0.5)
    sh = win_shadow(); base *= 1 - sh * ent
    m = win_mask() * ent
    if ent < 1:
        s = 0.94 + 0.06 * ent
        M = cv2.getRotationMatrix2D((UW / 2, UH / 2), 0, s)
        img = cv2.warpAffine(img, M, (UW, UH)); m = cv2.warpAffine(m[:, :, 0], M, (UW, UH))[:, :, None]
    reg = base[UY:UY + UH, UX:UX + UW]
    reg[:] = reg * (1 - m) + img * m
    for name, st in sc.get('overlays', []):
        a = eout((t - st) / 0.4); over(base, name, a, (1 - a) * 30)
    return base

def chrome(base, sc, t):
    """شريط الخطوات والتعليق فوق مشاهد الواجهة والمشهد المؤقت."""
    if sc.get('rail'):
        first = sc['id'] in ('ui_access',)
        a = eout((t - sc['t0']) / 0.45) if first else 1.0
        over(base, sc['rail'], a, (1 - a) * 60)
        lt = t - sc['t0']
        # التعليق يتبدّل بحركة خفيفة عند تغيّره
        prev = None
        for s2 in TIMELINE:
            if s2['t1'] == sc['t0']: prev = s2
        if prev is not None and prev.get('cap') == sc.get('cap'): ca = 1.0
        else: ca = eout(lt / 0.35)
        over(base, sc['cap'], a * ca, (1 - ca) * 20)

def remap(sc, lt):
    k = sc.get('remap')
    if not k: return lt
    for a, b in zip(k, k[1:]):
        if a[0] <= lt <= b[0]: return a[1] + (lt - a[0]) * (b[1] - a[1]) / (b[0] - a[0])
    return k[-1][1]

def scene_at(t):
    for s in TIMELINE:
        if s['t0'] <= t < s['t1']: return s
    return TIMELINE[-1]

def render(t, mo, src):
    sc = scene_at(t)
    if sc['kind'] == 'motion': fr = mo.get(sc['id'], remap(sc, t - sc['t0']))
    else: fr = render_ui(sc, t, src)
    chrome(fr, sc, t)
    # انتقال متداخل مع المشهد التالي
    i = TIMELINE.index(sc)
    if sc.get('xfade_out') and i + 1 < len(TIMELINE) and t > sc['t1'] - sc['xfade_out']:
        nx = TIMELINE[i + 1]
        nf = mo.get(nx['id'], remap(nx, 0)) if nx['kind'] == 'motion' else render_ui(nx, nx['t0'], src)
        chrome(nf, nx, nx['t0'])
        a = ease((t - (sc['t1'] - sc['xfade_out'])) / sc['xfade_out'])
        fr = fr * (1 - a) + nf * a
    if sc.get('cut') and t - sc['t0'] < 0.2:  # قطع ناعم داخل الواجهة
        pv = TIMELINE[i - 1]
        pf = render_ui(pv, pv['t1'] - 1e-3, src); chrome(pf, pv, pv['t1'] - 1e-3)
        a = ease((t - sc['t0']) / 0.2); fr = pf * (1 - a) + fr * a
    over(fr, 'badge', 1.0)   # التوثيق الثابت من أول إطار إلى آخره
    return np.clip(fr, 0, 255).astype(np.uint8)

# ---------------- الصوت ----------------
def build_audio(path):
    sr = 48000; n = int(DUR * sr); tt = np.arange(n) / sr
    # صوت منى
    vo = np.zeros(n, np.float32)
    def load(fp, tempo=1.0):
        if not os.path.exists(fp):
            print('تنبيه: ملف الصوت غير موجود، سيُترك صامتًا:', fp); return None
        af = ['-af', f'atempo={tempo}'] if tempo != 1.0 else []
        raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', fp] + af + ['-f', 'f32le', '-ac', '1', '-ar', str(sr), '-'], capture_output=True, check=True).stdout
        return np.frombuffer(raw, np.float32)
    src = {VO: load(VO), VO3: load(VO3, VO3_TEMPO)}
    vo_on = np.zeros(n, np.float32)
    for vpath, a, b, at in VO_PARTS:
        v = src[vpath]; tmp = VO3_TEMPO if vpath == VO3 else 1.0
        i0 = int(at * sr); L_ = int((b - a) / tmp * sr)
        vo_on[i0:i0 + L_] = 1
        if v is None: continue
        seg = v[int(a / tmp * sr):int(b / tmp * sr)].copy()
        f = int(0.015 * sr); seg[:f] *= np.linspace(0, 1, f); seg[-f:] *= np.linspace(1, 0, f)   # منع النقرات عند القطع
        vo[i0:i0 + len(seg)] += seg[:max(0, n - i0)]
    # موسيقى هادئة مولّدة محليًا: وسادة أوتار + نقرات أربيجيو خفيفة
    chords = [[261.63, 329.63, 392.0, 493.88], [220.0, 261.63, 329.63, 392.0], [174.61, 220.0, 261.63, 329.63], [196.0, 246.94, 293.66, 392.0]]
    pad = np.zeros(n, np.float32); arp = np.zeros(n, np.float32)
    bar = 4.8
    for ci in range(int(DUR / bar) + 1):
        c = chords[ci % 4]; s0 = int(ci * bar * sr); s1 = min(n, int((ci + 1) * bar * sr + 0.8 * sr))
        if s0 >= n: break
        x = tt[s0:s1] - ci * bar; env = np.minimum(1, x / 1.2) * np.clip((bar + 0.8 - x) / 1.0, 0, 1)
        for f in c:
            pad[s0:s1] += (np.sin(2 * np.pi * f / 2 * x) + 0.4 * np.sin(2 * np.pi * f * x * 1.003)) * env * 0.12
        for j in range(8):
            f = c[j % 4] * 2; st = s0 + int(j * bar / 8 * sr); en = min(n, st + int(0.9 * sr))
            if st >= n: break
            y = tt[st:en] - tt[st]; arp[st:en] += np.sin(2 * np.pi * f * y) * np.exp(-y * 5) * 0.10
    music = pad + arp
    k = int(0.05 * sr); music = np.convolve(music, np.ones(k) / k, mode='same') * 0.6 + music * 0.4  # تنعيم
    # خفض الموسيقى تحت التعليق
    # سدّ الوقفات القصيرة بين الجمل (أقل من 1.5 ث) حتى لا ترتفع الموسيقى بينها
    on = vo_on.copy(); idx = np.flatnonzero(np.diff(np.r_[0, (on > 0).astype(np.int8), 0]))
    for st_, en_ in zip(idx[1:-1:2], idx[2::2]):
        if (en_ - st_) / sr < 1.5: on[st_:en_] = 1
    duck = np.where(on > 0, 0.14, 0.5).astype(np.float32)
    kk = int(0.5 * sr); duck = np.convolve(np.pad(duck, (kk, kk), mode='edge'), np.ones(kk) / kk, mode='same')[kk:-kk]
    fade = np.clip(tt / 1.5, 0, 1) * np.clip((DUR - tt) / 2.5, 0, 1)
    music *= duck * fade
    # نقرات خفيفة متزامنة مع الضغطات في الواجهة
    fx = np.zeros(n, np.float32)
    for sc in TIMELINE:
        if sc['kind'] != 'ui': continue
        for tc, _ in CLICKS:
            if sc['r0'] <= tc <= sc['r1']:
                gt = sc['t0'] + (tc - sc['r0']) / (sc['r1'] - sc['r0']) * (sc['t1'] - sc['t0']) if not sc.get('hold') else sc['t0'] + tc - sc['r0']
                st = int(gt * sr); y = np.arange(int(0.08 * sr)) / sr
                fx[st:st + len(y)] += (np.sin(2 * np.pi * 1900 * y) * np.exp(-y * 70) * 0.18)[:max(0, n - st)]
    mix = vo * 1.0 + music * 0.5 + fx
    pcm = np.clip(mix, -1, 1)
    tmp = path + '.raw.wav'
    subprocess.run(['ffmpeg', '-y', '-v', 'error', '-f', 'f32le', '-ar', str(sr), '-ac', '1', '-i', '-', '-ac', '2', tmp], input=pcm.astype(np.float32).tobytes(), check=True)
    subprocess.run(['ffmpeg', '-y', '-v', 'error', '-i', tmp, '-af', 'loudnorm=I=-16:TP=-1.5:LRA=9', '-ar', '48000', path], check=True)
    os.remove(tmp)

def main():
    mo, src = Motion(), UISrc()
    if '--audio-only' in sys.argv:   # إعادة بناء الصوت ودمجه دون إعادة رسم الصورة
        wav = os.path.join(HERE, 'mix3.wav'); build_audio(wav)
        tmpv = OUT + '.tmp.mp4'
        subprocess.run(['ffmpeg', '-y', '-v', 'error', '-i', OUT, '-i', wav, '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k',
                        '-movflags', '+faststart', '-shortest', tmpv], check=True)
        os.replace(tmpv, OUT); print('audio updated'); return
    if '--stills' in sys.argv:
        os.makedirs(os.path.join(HERE, 'stills'), exist_ok=True)
        for x in sys.argv[sys.argv.index('--stills') + 1].split(','):
            cv2.imwrite(os.path.join(HERE, 'stills', f'st_{float(x):05.1f}.jpg'), render(float(x), mo, src), [cv2.IMWRITE_JPEG_QUALITY, 92])
        return
    wav = os.path.join(HERE, 'mix3.wav'); build_audio(wav)
    enc = subprocess.Popen(['ffmpeg', '-y', '-v', 'error', '-f', 'rawvideo', '-pix_fmt', 'bgr24', '-s', f'{W}x{H}', '-r', str(FPS), '-i', '-',
                            '-i', wav, '-c:v', 'libx264', '-preset', 'slow', '-crf', '14', '-profile:v', 'high', '-pix_fmt', 'yuv420p',
                            '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', '-shortest', OUT], stdin=subprocess.PIPE)
    N = int(round(DUR * FPS))
    for i in range(N):
        enc.stdin.write(render(i / FPS, mo, src).tobytes())
        if i % 300 == 0: print('frame', i, '/', N, flush=True)
    enc.stdin.close(); enc.wait(); print('done', OUT)

if __name__ == '__main__':
    main()
