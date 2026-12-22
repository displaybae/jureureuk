// 정리되는 모습. 파일 하나가 실제로 옮겨졌다는 소식이 올 때마다 그 사진이 떠올라 폴더로 흘러 들어간다.
// 쉬고 있는 사진은 한 번 그린 바탕에 두고, 날고 있는 사진만 매 프레임 그려서 수천 장도 가볍다.
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const $ = id => document.getElementById(id), rnd = s => { s = Math.sin(s * 127.1) * 43758.5453; return s - Math.floor(s); };
const ease = t => (t < .5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

export class Flow {
  /** items: [{id, hash, folder}], folders: [{name, n}], back: 되돌리기면 true */
  constructor(items, folders, { back = false, onCount, from } = {}) {
    Object.assign(this, { items, back, onCount, q: [], fly: [], landed: 0, frames: [], over: false });
    this.root = $('flow'); this.still = $('f-still').getContext('2d'); this.air = $('f-fly').getContext('2d'); $('f-done').hidden = true;
    this.at = new Map(items.map((x, i) => [x.id, i])); this.folders = folders.map(f => ({ ...f, c: back ? f.n : 0, last: 0, peek: 0 })); this.fi = new Map(this.folders.map((f, i) => [f.name, i]));
    this.place();
    if (from?.pages && items.every(x => from.items[from.at.get(x.id)]?.ok)) { this.pages = from.pages; this.c = from.c; for (const x of items) { const o = from.items[from.at.get(x.id)]; Object.assign(x, { p: o.p, u: o.u, v: o.v, ok: true }); } this.has = true; }   // 방금 모은 그림을 그대로 쓴다
  }
  place() {
    const W = innerWidth, H = innerHeight, d = this.d = Math.min(2, devicePixelRatio || 1), n = this.folders.length;
    for (const g of [this.still, this.air]) { g.canvas.width = W * d; g.canvas.height = H * d; g.setTransform(d, 0, 0, d, 0, 0); g.imageSmoothingQuality = 'medium'; }
    // 폴더: 한 줄에 최대 7개, 넘으면 두 줄
    const rows = n > 7 ? 2 : 1, per = Math.ceil(n / rows), gap = 22, fw = Math.min(172, (W - 80 - gap * (per - 1)) / per), fh = fw * (rows > 1 ? .62 : .74), base = H - 44; this.fw = fw;
    this.folders.forEach((f, i) => { const r = Math.floor(i / per), k = i % per, m = r === rows - 1 ? n - per * r : per; f.x = W / 2 - (m * fw + (m - 1) * gap) / 2 + k * (fw + gap); f.y = base - (rows - r) * fh - (rows - 1 - r) * 34; f.h = fh; });
    const top = this.folders[0]?.y ?? H * .7, box = { x: 40, y: 82, w: W - 80, h: Math.max(120, top - 82 - 78) }, N = this.items.length;
    let s = 76; const fits = s => Math.floor((box.w + 3) / (s + 3)) * Math.floor((box.h + 3) / (s + 3)); while (s > 9 && fits(s) < N) s -= s > 30 ? 1 : .5; this.s = s;
    const cols = Math.floor((box.w + 3) / (s + 3)), used = Math.min(cols, N), rowsN = Math.ceil(N / cols), ox = box.x + (box.w - used * (s + 3) + 3) / 2, oy = box.y + Math.max(0, (box.h - rowsN * (s + 3)) / 2);
    this.items.forEach((x, i) => { x.x = ox + (i % cols) * (s + 3); x.y = oy + Math.floor(i / cols) * (s + 3); });
  }
  dom() {
    const B = $('f-back'), F = $('f-front'); B.textContent = ''; F.textContent = '';
    for (const f of this.folders) {
      f.b = document.createElement('div'); f.b.className = 'fb'; f.f = document.createElement('div'); f.f.className = 'ff';
      Object.assign(f.b.style, { left: f.x + 'px', top: f.y + 'px', width: this.fw + 'px', height: f.h + 'px' }); const fh = f.h * .66; Object.assign(f.f.style, { left: f.x + 'px', top: f.y + f.h - fh + 'px', width: this.fw + 'px', height: fh + 'px' });
      const n = document.createElement('b'); n.textContent = f.name; f.t = document.createElement('span'); f.t.textContent = f.c; f.f.append(n, f.t); B.append(f.b); F.append(f.f);
      if (this.back) for (const x of this.items.filter(x => x.folder === f.name).slice(-3)) this.peek(f, x);
    }
  }
  peek(f, x) { if (!x?.hash) return; const i = document.createElement('img'); i.src = '/thumb/' + x.hash; const k = f.peek++, r = [-7, 6, -1][k % 3]; i.style.transform = `translateX(${[-14, 14, 0][k % 3]}%) rotate(${r}deg)`; f.b.append(i); if (f.b.children.length > 3) f.b.firstChild.remove(); if (!calm.matches) i.animate([{ transform: `translateY(-26%) rotate(${r * 1.6}deg)`, opacity: .2 }, { transform: i.style.transform, opacity: 1 }], { duration: 260, easing: 'ease-out' }); }
  /** 작은 그림들을 큰 판 몇 장에 모아 둔다(그릴 때 그림을 바꿔 끼우지 않아 빠르다) */
  async atlas() {
    const N = this.items.length, c = this.c = N <= 600 ? 160 : N <= 1600 ? 112 : N <= 4000 ? 72 : 48, per = Math.floor(2048 / c), pg = per * per; this.pages = [];
    for (let i = 0; i < Math.ceil(N / pg); i++) { const o = new OffscreenCanvas(2048, Math.min(2048, Math.ceil(Math.min(pg, N - i * pg) / per) * c)); this.pages.push(o.getContext('2d')); }
    let next = 0; const one = async () => {
      while (next < N && !this.over) {
        const i = next++, x = this.items[i], g = this.pages[Math.floor(i / pg)], k = i % pg, X = (k % per) * c, Y = Math.floor(k / per) * c, m = Math.max(1, c * .035), r = c * .13; let b = null;
        try { b = await createImageBitmap(await (await fetch('/thumb/' + x.hash)).blob()); } catch { /* 그림이 없으면 회색 칸 */ }
        if (this.over) { b?.close(); return; }
        // 여기부터는 끊기지 않고 한 번에 그린다(여러 장을 동시에 읽어 오므로 중간에 기다리면 서로 섞인다)
        x.p = g.canvas; x.u = X; x.v = Y; g.fillStyle = '#fff'; g.beginPath(); g.roundRect(X + 1, Y + 1, c - 2, c - 2, r); g.fill(); g.save(); g.beginPath(); g.roundRect(X + 1 + m, Y + 1 + m, c - 2 - 2 * m, c - 2 - 2 * m, r - m); g.clip();
        if (b) { const q = Math.min(b.width, b.height); g.drawImage(b, (b.width - q) / 2, (b.height - q) / 2, q, q, X + 1, Y + 1, c - 2, c - 2); b.close(); } else { g.fillStyle = '#c8c8cd'; g.fillRect(X, Y, c, c); }
        g.restore(); x.ok = true; if (!this.back && !x.go) this.put(x);
      }
    };
    await Promise.all(Array.from({ length: 6 }, one));
  }
  put(x, a = 1) { const g = this.still; g.globalAlpha = a; g.drawImage(x.p, x.u, x.v, this.c, this.c, x.x, x.y, this.s, this.s); g.globalAlpha = 1; }
  async open() { this.root.hidden = false; this.dom(); const t = this.has ? Promise.resolve() : this.atlas(); await Promise.race([t, new Promise(r => setTimeout(r, 6000))]); this.fill = t; }

  start() {
    const N = this.items.length, sec = Math.min(15, Math.max(3.2, 2.4 + N / 95)); this.rate = N / sec; this.debt = 0; this.t0 = this.tp = performance.now();
    this.end = new Promise(r => { this.fin = r; }); this.raf = requestAnimationFrame(t => this.tick(t)); return this.end;
  }
  /** 실제로 끝난 일 */
  push(ops) { for (const o of ops) { const i = this.at.get(o.id); if (i == null) continue; if (o.err || o.skip) { this.items[i].bad = true; this.landed++; } else this.q.push(i); } }
  close() { this.closed = true; }
  hurry() { this.fast = true; }
  tick(t) {
    const dt = Math.min(50, t - this.tp); this.frames.push(t - this.tp); this.tp = t;
    const rate = this.rate * (this.fast ? 8 : this.closed && this.q.length > this.rate * 6 ? 1.6 : 1); this.debt = Math.min(rate * .2 + 1, this.debt + rate * dt / 1000);
    if (calm.matches) { for (const i of this.q.splice(0)) { const x = this.items[i], f = this.folders[this.fi.get(x.folder)]; if (this.back) this.put(x); else this.still.clearRect(x.x - 1, x.y - 1, this.s + 2, this.s + 2); this.land(x, f, t); } }
    while (this.debt >= 1 && this.q.length) { this.debt--; const i = this.q.shift(), x = this.items[i], f = this.folders[this.fi.get(x.folder)]; x.go = true; if (!this.back) this.still.clearRect(x.x - 1, x.y - 1, this.s + 2, this.s + 2); if (!f || !x.p) { this.land(x, f, t); continue; } this.fly.push(this.path(x, f, i, t)); if (this.back) { f.c--; f.dirty = true; this.bump(f, t); } }
    const g = this.air, W = innerWidth, H = innerHeight; g.clearRect(0, 0, W, H); let k = 0;
    for (const a of this.fly) {
      const p = (t - a.t) / (this.fast ? a.d * .5 : a.d); if (p >= 1) { if (this.back) { this.put(a.x); this.landed++; } else this.land(a.x, a.f, t); continue; } this.fly[k++] = a;
      const e = this.back ? 1 - ease(p) : ease(p), u = 1 - e, x = u * u * u * a.a[0] + 3 * u * u * e * a.b[0] + 3 * u * e * e * a.c[0] + e * e * e * a.e[0], y = u * u * u * a.a[1] + 3 * u * u * e * a.b[1] + 3 * u * e * e * a.c[1] + e * e * e * a.e[1];
      const s = e < .42 ? this.s + (a.big - this.s) * (1 - (1 - e / .42) ** 2) : a.big + (this.fw * .6 - a.big) * ((e - .42) / .58) ** 2, r = a.r * Math.sin(Math.PI * Math.min(1, e * 1.05)), al = e > .94 ? Math.max(0, (1 - e) / .06) : 1, co = Math.cos(r) * this.d, si = Math.sin(r) * this.d;
      g.globalAlpha = al; g.setTransform(co, si, -si, co, x * this.d, y * this.d); g.drawImage(a.x.p, a.x.u, a.x.v, this.c, this.c, -s / 2, -s / 2, s, s);
    }
    this.top = Math.max(this.top || 0, k);
    this.fly.length = k; g.globalAlpha = 1; g.setTransform(this.d, 0, 0, this.d, 0, 0);
    for (const f of this.folders) if (f.dirty) { f.dirty = false; f.t.textContent = f.c; }
    this.onCount?.(this.landed);
    if (this.closed && !this.q.length && !this.fly.length) { this.fin(); return; }
    this.raf = requestAnimationFrame(t => this.tick(t));
  }
  path(x, f, i, t) {
    const a = rnd(i + 1), b = rnd(i + 77), s = this.s, x0 = x.x + s / 2, y0 = x.y + s / 2, x1 = f.x + this.fw / 2 + (a - .5) * this.fw * .22, y1 = f.y + f.h * .42;
    return { x, f, t, d: 1050 + b * 420, r: (a - .5) * 1.5, big: Math.max(s, Math.min(108, 62 + b * 34)), a: [x0, y0], b: [x0 + (innerWidth / 2 - x0) * .12 + (b - .5) * 90, y0 - 70 - a * 60], c: [x1 + (x0 - x1) * .16, f.y - 190 - b * 90], e: [x1, y1] };
  }
  bump(f, t) { if (t - f.last < 95 || calm.matches) return; f.last = t; f.f.animate([{ transform: 'none' }, { transform: 'scale(1.025, .955)' }, { transform: 'none' }], { duration: 240, easing: 'ease-out' }); }
  land(x, f, t) { this.landed++; if (!f) return; if (this.back) { f.c--; } else f.c++; f.dirty = true; this.bump(f, t); if (!this.back && t - (f.pt || 0) > 210) { f.pt = t; this.peek(f, x); } }
  stats() { const f = this.frames.slice(3).sort((a, b) => a - b), q = p => +(f[Math.floor(f.length * p)] || 0).toFixed(1); return { n: f.length, fps: +(1000 * f.length / f.reduce((a, b) => a + b, 0)).toFixed(1), p50: q(.5), p95: q(.95), p99: q(.99), max: q(.9999), over50: f.filter(x => x > 50).length, flying: this.top }; }
  hide() { this.over = true; cancelAnimationFrame(this.raf); this.root.hidden = true; this.pages = null; $('f-back').textContent = ''; $('f-front').textContent = ''; for (const g of [this.still, this.air]) { g.canvas.width = 1; g.canvas.height = 1; } }
}
