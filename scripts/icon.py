"""앱 아이콘: 사진 세 장이 폴더로 들어가는 모습. build/icon.ico, build/icon.png"""
import os
from PIL import Image, ImageDraw, ImageFilter
S = 1024; K = 2; N = S * K; out = os.path.join(os.path.dirname(__file__), '..', 'build')
def grad(w, h, a, b):
    g = Image.new('RGB', (1, h)); [g.putpixel((0, y), tuple(int(a[i] + (b[i] - a[i]) * y / h) for i in range(3))) for y in range(h)]; return g.resize((w, h))
def rr(w, h, r): m = Image.new('L', (w, h), 0); ImageDraw.Draw(m).rounded_rectangle((0, 0, w - 1, h - 1), r, fill=255); return m
im = Image.new('RGBA', (N, N), (0, 0, 0, 0)); base = grad(N, N, (255, 255, 255), (228, 229, 235)).convert('RGBA'); base.putalpha(rr(N, N, int(N * .225))); im.alpha_composite(base)
def shadow(m, xy, blur, a, dy):
    s = Image.new('RGBA', (N, N), (0, 0, 0, 0)); c = Image.new('RGBA', m.size, (20, 22, 40, a)); c.putalpha(m.point(lambda v: v * a // 255)); s.alpha_composite(c, (xy[0], xy[1] + dy)); im.alpha_composite(s.filter(ImageFilter.GaussianBlur(blur)))
def back(x, y, w, h):
    m = Image.new('L', (w, h), 0); d = ImageDraw.Draw(m); d.rounded_rectangle((0, int(h * .13), w - 1, h - 1), int(h * .16), fill=255); d.rounded_rectangle((0, 0, int(w * .44), int(h * .4)), int(h * .12), fill=255); shadow(m, (x, y), 30, 60, 20); c = grad(w, h, (58, 58, 64), (29, 29, 31)).convert('RGBA'); c.putalpha(m); im.alpha_composite(c, (x, y))
u = N / 1024
back(int(172 * u), int(400 * u), int(680 * u), int(470 * u))
def photo(cx, cy, s, ang, a, b):
    s = int(s * u); p = Image.new('RGBA', (s, s), (255, 255, 255, 255)); p.putalpha(rr(s, s, int(s * .2))); q = int(s * .84); g = grad(q, q, a, b).convert('RGBA'); g.putalpha(rr(q, q, int(q * .16))); p.alpha_composite(g, ((s - q) // 2, (s - q) // 2)); p = p.rotate(ang, expand=True, resample=Image.BICUBIC); xy = (int(cx * u - p.width / 2), int(cy * u - p.height / 2)); shadow(p.getchannel('A'), xy, 22, 80, 14); im.alpha_composite(p, xy)
photo(352, 420, 300, 11, (142, 197, 252), (224, 195, 252)); photo(676, 424, 300, -11, (246, 211, 101), (253, 160, 133)); photo(514, 350, 336, 2, (132, 250, 176), (63, 167, 214))
w, h = int(680 * u), int(330 * u); m = rr(w, h, int(74 * u)); xy = (int(172 * u), int(545 * u)); shadow(m, xy, 40, 70, 16); f = grad(w, h, (76, 76, 84), (34, 34, 38)).convert('RGBA'); f.putalpha(m.point(lambda v: v * 246 // 255)); im.alpha_composite(f, xy)
im = im.resize((S, S), Image.LANCZOS); im.save(os.path.join(out, 'icon.png')); im.save(os.path.join(out, 'icon.ico'), sizes=[(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)])
