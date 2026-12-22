"""시험 사진 모으기: Wikimedia Commons 의 자유 이용 사진만. 출처·라이선스를 sources.json 에 남긴다."""
import json, os, re, sys, time, urllib.parse, urllib.request
OUT = sys.argv[1]
UA = {"User-Agent": "photo-sorter-test/1.0 (test image fetcher)"}
API = "https://commons.wikimedia.org/w/api.php?"
Q = 'filetype:bitmap incategory:"Quality images" '
EYES = [('눈감음', 'eyes%d' % i, q, 8) for i, q in enumerate(['filetype:bitmap incategory:"People with closed eyes"', 'filetype:bitmap incategory:"Women with closed eyes"', 'filetype:bitmap incategory:"Men with closed eyes"', 'filetype:bitmap portrait eyes closed'])]
SETS = [
    # (정답 목적, 세부 태그, 검색식, 장수)
    *[("사람", "p:" + n, 'filetype:bitmap incategory:"%s"' % n, 16) for n in
      ["Christina Koch", "Jessica Meir", "Victor J. Glover", "Reid Wiseman", "Jeanette Epps", "Jonny Kim", "Frank Rubio", "Anne McClain", "Sunita Williams", "Kate Rubins"]],
    ("음식", "pizza", Q + "pizza", 5), ("음식", "coffee", Q + "coffee cup", 5), ("음식", "korean", "filetype:bitmap bibimbap", 5),
    ("음식", "sushi", Q + "sushi", 4), ("음식", "cake", 'filetype:bitmap birthday cake candles', 6), ("음식", "salad", Q + "dish meal plate", 6),
    ("풍경", "beach", Q + "beach sea", 7), ("풍경", "mountain", Q + "mountain lake", 6), ("풍경", "sunset", Q + "sunset", 5),
    ("풍경", "fog", Q + "fog forest", 6), ("풍경", "snow", Q + "snow winter landscape", 5), ("풍경", "night", Q + "night sky stars", 5),
    ("여행", "eiffel", 'filetype:bitmap incategory:"Quality images" Eiffel Tower', 5), ("여행", "temple", Q + "Kyoto temple", 5), ("여행", "palace", "filetype:bitmap Gyeongbokgung", 5),
    ("여행", "street", Q + "Venice canal", 5), ("여행", "nightcity", Q + "night bridge city", 5),
    ("반려동물", "dog", Q + "dog portrait", 8), ("반려동물", "cat", Q + "domestic cat", 8), ("반려동물", "puppy", "filetype:bitmap puppy", 5),
    ("문서·영수증", "receipt", "filetype:bitmap receipt paper shop", 8), ("문서·영수증", "letter", "filetype:bitmap typewritten letter document scan", 6),
    ("행사", "wedding", "filetype:bitmap wedding ceremony guests", 7), ("행사", "concert", Q + "concert stage", 6), ("행사", "graduation", "filetype:bitmap graduation ceremony", 6), ("행사", "party", "filetype:bitmap birthday party", 6),
    ("화면", "screenshot", 'filetype:bitmap incategory:"Screenshots of free software" ', 6), ("화면", "screenshot2", "filetype:bitmap screenshot GNOME desktop", 6), ("화면", "screenshot3", "filetype:bitmap screenshot Android app", 6),
    ("기타", "flower", Q + "flower macro", 6), ("기타", "car", Q + "car", 5), ("기타", "bokeh", Q + "bokeh shallow depth of field", 7),
    ("음식", "coffee2", "filetype:bitmap latte coffee cup", 5), ("음식", "cake2", "filetype:bitmap birthday cake", 6), ("음식", "noodle", "filetype:bitmap ramen noodles bowl", 5),
    ("풍경", "lake2", "filetype:bitmap mountain lake landscape", 5), ("풍경", "snow2", "filetype:bitmap snow covered trees winter", 5),
    ("반려동물", "dog2", "filetype:bitmap golden retriever dog", 6), ("행사", "wedding2", "filetype:bitmap bride groom wedding", 6),
    ("기타", "flower2", "filetype:bitmap rose flower closeup", 5), ("기타", "car2", "filetype:bitmap parked car side view", 4), ("기타", "bokeh2", "filetype:bitmap bokeh", 6),
    ("문서·영수증", "letter2", "filetype:bitmap handwritten letter", 5), ("화면", "phone", "filetype:bitmap smartphone app screenshot", 5), ("음식", "korean2", "filetype:bitmap Korean food table", 5),
    ("흐림", "oof2", "filetype:bitmap out of focus", 8), ("흐림", "shake2", "filetype:bitmap camera shake blur", 6),
    ("흐림", "blurry", 'filetype:bitmap incategory:"Blurred images"', 10), ("흐림", "oof", 'filetype:bitmap incategory:"Out of focus photographs"', 10), ("흐림", "motion", "filetype:bitmap blurry photo out of focus", 8),
]


def get(url, binary=False):
    for i in range(5):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=60) as r:
                b = r.read()
                return b if binary else json.loads(b)
        except Exception as e:
            if i == 4:
                print("  실패", e); return None
            time.sleep(20 * (i + 1) if "429" in str(e) else 3)


src = {}
sj = os.path.join(OUT, "sources.json")
if os.path.exists(sj):
    src = json.load(open(sj))
os.makedirs(OUT, exist_ok=True)
for label, tag, query, n in (EYES if len(sys.argv) > 2 else SETS):
    if sum(1 for s in src.values() if s["tag"] == tag):
        continue
    p = dict(action="query", format="json", generator="search", gsrsearch=query, gsrnamespace=6, gsrlimit=n * 2,
             prop="imageinfo", iiprop="url|extmetadata|size|mime", iiurlwidth=1280)
    d = get(API + urllib.parse.urlencode(p))
    pages = sorted(((d or {}).get("query") or {}).get("pages", {}).values(), key=lambda x: x.get("index", 0))
    k = 0
    for pg in pages:
        if k >= n:
            break
        ii = pg["imageinfo"][0]
        lic = ii["extmetadata"].get("LicenseShortName", {}).get("value", "")
        if ii["mime"] not in ("image/jpeg", "image/png") or not re.search(r"public domain|^pd|cc0|cc by|gpl|mit|bsd|no restrictions", lic, re.I) or min(ii["width"], ii["height"]) < 500:
            continue
        b = get(ii.get("thumburl") or ii["url"], True)
        time.sleep(1.2)
        if not b or len(b) < 8000:
            continue
        ext = "png" if b[:4] == b"\x89PNG" else "jpg"
        name = "%s_%02d.%s" % (re.sub(r"[^A-Za-z0-9]+", "", tag), k, ext)
        open(os.path.join(OUT, name), "wb").write(b)
        src[name] = dict(label=label, tag=tag, title=pg["title"], license=lic, page=ii["descriptionurl"])
        k += 1
    json.dump(src, open(sj, "w"), ensure_ascii=False, indent=1)
    print(tag, k, flush=True)
