// glass.js — 리퀴드 글래스 재질. 가장자리에서 뒤 화면이 렌즈처럼 휘어 보이게 한다.
// 크롬 계열: SVG 변위 맵을 backdrop-filter 에 건다. 사파리·파이어폭스: 흐림+채도만(styles.css 기본값)으로 자연스럽게 떨어진다.
const NS = 'http://www.w3.org/2000/svg';
const LENS = CSS.supports('backdrop-filter', 'url(#a) blur(1px)') && !matchMedia('(prefers-reduced-transparency: reduce)').matches;
const EDGE = 22, BEND = 46;     // 휘는 띠 폭(px), 휘는 세기(px)
let defs, seq = 0;

function lensMap(w, h, r) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'), im = g.createImageData(w, h), d = im.data;
  r = Math.min(r, w / 2, h / 2);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const px = x + .5 - w / 2, py = y + .5 - h / 2;
    const qx = Math.abs(px) - (w / 2 - r), qy = Math.abs(py) - (h / 2 - r);
    const ax = Math.max(qx, 0), ay = Math.max(qy, 0), len = Math.hypot(ax, ay);
    const inside = r - len - Math.min(Math.max(qx, qy), 0) * 1;       // 가장자리까지 거리
    let nx = 0, ny = 0;
    if (len > 0) { nx = ax / len * Math.sign(px); ny = ay / len * Math.sign(py); }
    else if (qx > qy) nx = Math.sign(px); else ny = Math.sign(py);
    const t = Math.max(0, 1 - inside / EDGE), m = t * t * (3 - 2 * t);   // 안쪽은 평평, 끝에서만 휨
    const i = (y * w + x) * 4;
    d[i] = 127.5 - nx * m * 127.5; d[i + 1] = 127.5 - ny * m * 127.5; d[i + 2] = 127; d[i + 3] = 255;
  }
  g.putImageData(im, 0, 0);
  return c.toDataURL();
}
const mk = (n, a) => { const e = document.createElementNS(NS, n); for (const k in a) e.setAttribute(k, a[k]); return e; };

export function glass(el) {
  el.classList.add('glass');
  if (!LENS) return el;
  if (!defs) { const s = mk('svg', { width: 0, height: 0, 'aria-hidden': 'true', style: 'position:fixed' }); defs = mk('defs', {}); s.append(defs); document.body.append(s); }
  const id = `lens${++seq}`;
  const f = mk('filter', { id, filterUnits: 'userSpaceOnUse', primitiveUnits: 'userSpaceOnUse', 'color-interpolation-filters': 'sRGB', x: 0, y: 0 });
  const img = mk('feImage', { x: 0, y: 0, result: 'm', preserveAspectRatio: 'none' });
  f.append(img, mk('feDisplacementMap', { in: 'SourceGraphic', in2: 'm', scale: BEND, xChannelSelector: 'R', yChannelSelector: 'G' }));
  defs.append(f);
  let key = '', t = 0;
  const fit = () => {
    const w = Math.round(el.offsetWidth), h = Math.round(el.offsetHeight), r = parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0;
    if (!w || !h || key === `${w}|${h}|${r}`) return;
    key = `${w}|${h}|${r}`;
    for (const e of [f, img]) { e.setAttribute('width', w); e.setAttribute('height', h); }
    img.setAttribute('href', lensMap(w, h, r));
    el.style.backdropFilter = `blur(var(--g-blur)) url(#${id}) saturate(var(--g-sat))`;
  };
  new ResizeObserver(() => { clearTimeout(t); t = setTimeout(fit, 60); }).observe(el);
  return el;
}
