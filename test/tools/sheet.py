"""사진 여러 장을 번호 붙은 한 장으로(눈으로 정답 확인용): sheet.py 폴더 출력.jpg 접두어[,접두어]"""
import sys, os
from PIL import Image, ImageDraw
d, out, pre = sys.argv[1], sys.argv[2], sys.argv[3].split(",")
fs = sorted(f for f in os.listdir(d) if not f.startswith("._") and f.lower().endswith((".jpg", ".png")) and any(f.startswith(p) for p in pre))
C, S = 10, 190
im = Image.new("RGB", (C * S, ((len(fs) + C - 1) // C) * (S + 16)), "white"); g = ImageDraw.Draw(im)
for i, f in enumerate(fs):
    a = Image.open(os.path.join(d, f)).convert("RGB"); a.thumbnail((S - 4, S - 4))
    x, y = (i % C) * S, (i // C) * (S + 16); im.paste(a, (x, y + 14)); g.text((x + 2, y), f[:30], fill="black")
im.save(out, quality=80); print(len(fs))
