"""시험 폴더 만들기: 모은 사진 + 일부러 만든 흔들림·초점 나감·어두움·연속 사진.
이름은 IMG_0001 처럼 바꿔 정답이 새지 않게 하고, truth.json 에 정답을 적는다."""
import json, os, random, sys
import numpy as np
from PIL import Image, ImageFilter, ImageEnhance
RAW, OUT = sys.argv[1], sys.argv[2]
random.seed(7); os.makedirs(OUT, exist_ok=True)
names = sorted(f for f in os.listdir(RAW) if f.lower().endswith((".jpg", ".png")) and not f.startswith("._"))
truth, n = {}, 0
KEEP_BLUR = set(sys.argv[3].split(",")) if len(sys.argv) > 3 else set()      # 눈으로 보고 정말 흐린 실제 사진

AMBIG = {'blurry_00', 'blurry_02', 'blurry_03', 'blurry_06'}                # 살짝 부드러워 사람도 의견이 갈리는 것은 셈에서 뺀다


def exif(t):
    e = Image.Exif(); ifd = e.get_ifd(0x8769); ifd[0x9003] = "2026:05:%02d %02d:%02d:%02d" % t; return e


def put(im, src, t, **k):
    global n
    n += 1; f = "IMG_%04d.jpg" % n; im.convert("RGB").save(os.path.join(OUT, f), quality=92, exif=exif(t)); truth[f] = dict(src=src, **k); return f


def motion(im, L, ang):
    a = np.asarray(im.convert("RGB"), np.float32); o = np.zeros_like(a); dx, dy = np.cos(ang), np.sin(ang)
    for i in range(L):
        d = i - L / 2; o += np.roll(np.roll(a, int(round(d * dx)), 1), int(round(d * dy)), 0)
    o = Image.fromarray((o / L).astype(np.uint8)); m = L // 2 + 1; return o.crop((m, m, o.width - m, o.height - m))


def noise(im, s):
    a = np.asarray(im.convert("RGB"), np.float32); return Image.fromarray(np.clip(a + np.random.default_rng(1).normal(0, s, a.shape), 0, 255).astype(np.uint8))


shuf = names[:]; random.shuffle(shuf); tm = 0
sharp = [f for f in names if not f.startswith(("blurry", "oof", "shake", "motion", "screenshot", "phone", "receipt", "letter", "party_00", "party_03", "fog_00", "fog_02"))]
random.shuffle(sharp); burst, blur, dark = sharp[:14], sharp[14:54], sharp[54:60]
for f in shuf:
    tm += 1; t = (1 + tm // 24, tm % 24, (tm * 7) % 60, 5); im = Image.open(os.path.join(RAW, f)).convert("RGB")
    if f in burst:                                                          # 같은 순간 3~4장: 하나만 또렷하고 구도가 온전
        W, H = im.size; g = "g_" + f; k = burst.index(f); order = [0, 1, 2] + ([3] if k % 2 else []); random.shuffle(order)
        for j, v in enumerate(order):
            a = im.rotate([0, .5, -.6, .3][v], resample=Image.BICUBIC).crop((int(W * (.012 + .006 * v)), int(H * (.012 + .004 * v)), int(W * (.988 - .003 * v)), int(H * (.988 - .005 * v))))
            if v == 1: a = motion(a, 9 + k % 4 * 2, k)
            if v == 2: a = a.filter(ImageFilter.GaussianBlur(2.2 + k % 3 * .6))
            if v == 3: a = noise(ImageEnhance.Brightness(a).enhance(.55), 6)
            put(a, f, (t[0], t[1], t[2], 5 + j), group=g, best=v == 0, blur=v in (1, 2) and None, bad=False)
        continue
    b = None if f.split('.')[0] in AMBIG else f in KEEP_BLUR; put(im, f, t, blur=b, bad=b)
for i, f in enumerate(blur):                                                # 원본과 다른 날 찍힌 따로 떨어진 실패 사진
    tm += 1; t = (1 + tm // 24, tm % 24, (tm * 7) % 60, 5); im = Image.open(os.path.join(RAW, f)).convert("RGB"); W, H = im.size
    im = im.crop((int(W * .1), int(H * .08), int(W * .9), int(H * .94))).transpose(Image.FLIP_LEFT_RIGHT)
    a = motion(im, 14 + i % 5 * 5, i * .7) if i % 2 else im.filter(ImageFilter.GaussianBlur(4 + i % 4 * 1.3)); a = noise(a, 3 + i % 3 * 2)
    put(a, f, t, blur=True, bad=True, kind="shake" if i % 2 else "blur")
for i, f in enumerate(dark):
    tm += 1; t = (1 + tm // 24, tm % 24, (tm * 7) % 60, 5); im = Image.open(os.path.join(RAW, f)).convert("RGB"); W, H = im.size; im = im.crop((int(W * .1), 0, int(W * .95), int(H * .9))).transpose(Image.FLIP_LEFT_RIGHT)
    a = noise(ImageEnhance.Brightness(im).enhance(.07), 2) if i < 4 else Image.fromarray(np.clip(np.asarray(im, np.float32) * 5 + 90, 0, 255).astype(np.uint8)); put(a, f, t, bad=True, kind="dark" if i < 4 else "bright")
json.dump(truth, open(os.path.join(os.path.dirname(OUT.rstrip("/")), "truth.json"), "w"), ensure_ascii=False, indent=0); print(n, "장")
