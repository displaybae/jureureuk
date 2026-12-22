// 사진 벽. 보이는 만큼만 그려서 수만 장도 가볍고, 묶는 방식이 바뀌면 사진이 새 자리로 주르륵 옮겨 간다.
const calm = matchMedia('(prefers-reduced-motion: reduce)');
export class Grid {
  /** make(cell) → 요소. cell: {k, id, type, ...} */
  constructor(el, scroller, make, update) { Object.assign(this, { el, scroller, make, update, cells: [], heads: [], live: new Map(), size: 150, H: 0 }); scroller.addEventListener('scroll', () => this.draw(), { passive: true }); new ResizeObserver(() => { if (this.secs && scroller.clientWidth !== this.w) this.layout(false); }).observe(scroller); }
  /** secs: [{key, title, n, items|groups, act, big, cell}] */
  set(secs, { move = true, top = false } = {}) { this.secs = secs; if (top) this.scroller.scrollTop = 0; this.layout(move); }
  layout(move) {
    this.w = this.scroller.clientWidth; const W = this.w - 44, was = new Map(); if (!(W > 0)) return;
    if (move && !calm.matches) for (const [k, n] of this.live) was.set(k, n.pos);
    const cells = [], heads = []; let y = 74;
    for (const s of this.secs) {
      if (s.title != null) { heads.push({ s, y }); y += 62; }
      const gap = s.type === 'who' ? 18 : 6, cols = Math.max(2, Math.floor((W + gap) / ((s.size || this.size) + gap))), sz = s.type === 'who' ? s.size : (W - gap * (cols - 1)) / cols, h = s.type === 'who' ? 176 : sz;
      let c = 0; const put = (it, extra = 0) => { cells.push({ ...it, k: (s.key || '') + '/' + (it.k ?? it.id), type: s.type || 'photo', x: c * (sz + gap) + extra, y, s: sz, h }); c++; };
      if (s.groups) for (const g of s.groups) { if (c && c + g.length > cols) { c = 0; y += h + 22; } for (const it of g) { if (c >= cols) { c = 0; y += h + gap; } put(it); } if (c) { c++; if (c >= cols) { c = 0; y += h + 22; } } }
      else for (const it of s.items) { if (c >= cols) { c = 0; y += h + gap; } put(it); }
      if (c) y += h; y += 26;
    }
    this.cells = cells; this.heads = heads; this.H = y + 130; this.el.style.height = this.H + 'px';
    this.ys = cells.map(c => c.y); this.draw(was, move);
  }
  draw(was, fresh) {
    if (!this.secs) return; const t = this.scroller.scrollTop, a = t - 500, b = t + this.scroller.clientHeight + 500, need = new Map();
    let lo = 0, hi = this.cells.length; while (lo < hi) { const m = (lo + hi) >> 1; if (this.ys[m] + this.cells[m].h < a) lo = m + 1; else hi = m; }
    for (let i = lo; i < this.cells.length && this.ys[i] < b; i++) need.set(this.cells[i].k, this.cells[i]);
    const from = was?.size ? new Map([...was].map(([k, p]) => [k.slice(k.indexOf('/') + 1), p])) : null, spare = [];
    for (const [k, n] of this.live) if (!need.has(k)) { spare.push(n); this.live.delete(k); }
    let i = 0;
    for (const [k, c] of need) {
      let n = this.live.get(k), el = n?.el; const id = k.slice(k.indexOf('/') + 1);
      if (!n) { const j = spare.findIndex(s => s.id === id && s.type === c.type); el = j >= 0 ? spare.splice(j, 1)[0].el : this.make(c); this.live.set(k, n = { el, id, type: c.type }); if (!el.isConnected) this.el.append(el); }
      const old = n.pos; n.pos = { x: c.x, y: c.y, s: c.s };
      if (!old || old.x !== c.x || old.y !== c.y || old.s !== c.s) { el.style.transform = `translate3d(${c.x}px,${c.y}px,0)`; el.style.width = c.s + 'px'; if (c.type !== 'who') el.style.height = c.h + 'px'; }
      this.update(el, c);
      if (fresh && !calm.matches && c.y < t + this.scroller.clientHeight) {
        const p = from?.get(id), d = Math.min(420, i++ * 7), e = 'cubic-bezier(.22,1.12,.36,1)';
        if (p && (p.x !== c.x || p.y !== c.y)) el.animate([{ transform: `translate3d(${p.x}px,${p.y}px,0) scale(${p.s / c.s})`, zIndex: 2 }, { transform: `translate3d(${c.x}px,${c.y}px,0)`, zIndex: 2 }], { duration: 620, delay: d * .6, easing: e, fill: 'backwards' });
        else if (!p) el.animate([{ transform: `translate3d(${c.x}px,${c.y + 46}px,0) scale(.9)`, opacity: 0 }, { transform: `translate3d(${c.x}px,${c.y}px,0)`, opacity: 1 }], { duration: 520, delay: d, easing: e, fill: 'backwards' });
      }
    }
    for (const s of spare) s.el.remove();
    this.hs ||= new Map(); const hk = new Set();
    for (const h of this.heads) if (h.y > a - 100 && h.y < b) { const k = h.s.key + '|' + h.s.title; hk.add(k); let e = this.hs.get(k); if (!e) { e = document.createElement('div'); e.className = 'sec'; e.innerHTML = '<h2></h2><span></span>'; this.hs.set(k, e); this.el.append(e); } e.style.transform = `translateY(${h.y}px)`; e.children[0].textContent = h.s.title; e.children[1].textContent = h.s.n ?? ''; let g = e.children[2]; if (h.s.act && !g) { g = document.createElement('button'); g.className = 'ghost'; e.append(g); } if (g) { g.hidden = !h.s.act; g.textContent = h.s.act?.[0] || ''; g.onclick = h.s.act?.[1] || null; } }
    for (const [k, e] of this.hs) if (!hk.has(k)) { e.remove(); this.hs.delete(k); }
  }
  refresh() { const m = new Map(this.cells.map(c => [c.k, c])); for (const [k, n] of this.live) if (m.has(k)) this.update(n.el, m.get(k)); }
  clear() { for (const n of this.live.values()) n.el.remove(); this.live.clear(); for (const e of this.hs?.values() || []) e.remove(); this.hs?.clear(); this.secs = null; this.cells = []; }
}
