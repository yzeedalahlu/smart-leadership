"""يزيل مؤشر إضافة المتصفح ووسومه البرتقالية («Clicking/Typing» وإطار «Claude is working here») من تسجيل الواجهة،
بإعادة آخر قيمة نظيفة لكل بكسل. لا يغيّر أي عنصر من واجهة Whiteboard نفسها.
الاستخدام: python3 clean_overlay.py in.mp4 out.mp4"""
import sys, subprocess, cv2, numpy as np
src, dst = sys.argv[1], sys.argv[2]
W, H = 2160, 1154
dec = subprocess.Popen(['ffmpeg', '-v', 'error', '-i', src, '-vf', 'fps=30', '-f', 'rawvideo', '-pix_fmt', 'bgr24', '-'], stdout=subprocess.PIPE)
enc = subprocess.Popen(['ffmpeg', '-y', '-v', 'error', '-f', 'rawvideo', '-pix_fmt', 'bgr24', '-s', f'{W}x{H}', '-r', '30', '-i', '-',
                        '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '8', '-g', '1', '-pix_fmt', 'yuv444p', dst], stdin=subprocess.PIPE)
bg = None; k = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (23, 23)); n = 0; masked = 0; hist = []
while True:
    buf = dec.stdout.read(W * H * 3)
    if len(buf) < W * H * 3: break
    f = np.frombuffer(buf, np.uint8).reshape(H, W, 3).copy()
    hsv = cv2.cvtColor(f, cv2.COLOR_BGR2HSV)
    m = cv2.inRange(hsv, (0, 40, 110), (12, 255, 255))            # برتقالي الإضافة (H≈7)، لا يطابق ألوان الملاحظات (H≈19)
    band = cv2.inRange(hsv[960:], (6, 160, 188), (8, 186, 206))   # شريط الأدوات: لون الإضافة الدقيق فقط حتى لا تُمسّ أيقونات Whiteboard
    m[960:] = band
    edge = np.zeros_like(m); E_ = 16
    edge[:E_] = m[:E_]; edge[:, :E_] = m[:, :E_]; edge[:, -E_:] = m[:, -E_:]; edge[1058:] = m[1058:]
    core = m.copy(); core[:E_] = 0; core[:, :E_] = 0; core[:, -E_:] = 0; core[1058:] = 0
    # الوسوم تتلاشى تدريجيًا فتبهت ألوانها: نغطي مستطيل كل عنصر مضافًا إليه هامش، ونُبقيه نصف ثانية بعد اختفائه
    boxes = np.zeros_like(m)
    cnt, _, st, _ = cv2.connectedComponentsWithStats(core)
    for i in range(1, cnt):
        x, y, w, h, a = st[i]
        if a >= 25: cv2.rectangle(boxes, (max(0, x - 22), max(0, y - 22)), (x + w + 22, y + h + 22), 255, -1)
    hist.append(boxes); hist[:] = hist[-15:]
    m = cv2.dilate(edge, k) | cv2.dilate(core, k)
    for b_ in hist: m |= b_
    if bg is None: bg = f.copy()
    mb = m > 0
    if mb.any():
        masked += 1
        f[mb] = bg[mb]
    bg[~mb] = f[~mb]
    enc.stdin.write(f.tobytes()); n += 1
enc.stdin.close(); enc.wait(); print('frames', n, 'with overlay', masked)
