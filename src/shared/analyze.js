// 순수 계산부: 선명도·노출·지문·얼굴 정렬·묶기. 화면이나 파일을 건드리지 않는다.

/* ── 선명도 ──
   가장자리가 얼마나 날카로운지 잰다: 살짝 흐린 것과 많이 흐린 것의 기울기 비. 또렷하면 2 이상, 흐리면 1 에 가깝다.
   먼저 살짝 흐리므로 어두운 사진의 잡음을 선명함으로 착각하지 않고, 방향별로 재서 한쪽으로만 번진 흔들림도 잡는다.
   칸마다 재서 제일 또렷한 쪽을 쓰므로, 배경만 흐린 사진은 흔들림으로 보지 않는다. */
function gauss(a, w, h, s) {
  const r = Math.ceil(2.6 * s), k = new Float32Array(2 * r + 1); let t = 0; for (let i = -r; i <= r; i++) t += k[i + r] = Math.exp(-i * i / (2 * s * s)); for (let i = 0; i < k.length; i++) k[i] /= t;
  const m = new Float32Array(w * h), o = new Float32Array(w * h), p = new Float32Array(w + 2 * r);
  for (let y = 0; y < h; y++) {
    const q = y * w; for (let x = 0; x < w; x++) p[x + r] = a[q + x]; for (let i = 0; i < r; i++) { p[i] = a[q]; p[w + r + i] = a[q + w - 1]; }
    for (let i = 0; i <= 2 * r; i++) { const c = k[i]; for (let x = 0; x < w; x++) m[q + x] += c * p[x + i]; }
  }
  for (let y = 0; y < h; y++) for (let i = -r; i <= r; i++) { const c = k[i + r], q = clamp(y + i, 0, h - 1) * w, z = y * w; for (let x = 0; x < w; x++) o[z + x] += c * m[q + x]; }
  return o;
}
export function measure(gray, w, h, N = 6) {
  const A = gauss(gray, w, h, 1.2), B = gauss(gray, w, h, 3), out = [], few = N > 3 ? 60 : 24;
  for (let ty = 0; ty < N; ty++) for (let tx = 0; tx < N; tx++) {
    const x0 = Math.max(1, tx * w / N | 0), x1 = Math.min(w - 1, (tx + 1) * w / N | 0), y0 = Math.max(1, ty * h / N | 0), y1 = Math.min(h - 1, (ty + 1) * h / N | 0), M = [[], [], [], []], R = [[], [], [], []]; let mx = 0;
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
      const i = y * w + x, gx = B[i + 1] - B[i - 1], gy = B[i + w] - B[i - w], m2 = gx * gx + gy * gy; if (m2 < 16) continue;
      if (m2 > mx) mx = m2; const b = Math.round((Math.atan2(gy, gx) + Math.PI) % Math.PI / Math.PI * 4) & 3; M[b].push(m2); R[b].push(Math.abs((A[i + 1] - A[i - 1]) * gx + (A[i + w] - A[i - w]) * gy) / m2);
    }
    if (mx < 64) continue;                                                       // 하늘·벽처럼 밋밋한 칸은 판단에서 뺀다
    const dir = [];
    for (let b = 0; b < 4; b++) { const n = M[b].length; if (n < few) continue; const th = Float32Array.from(M[b]).sort()[Math.floor(n * .9)], q = []; for (let i = 0; i < n; i++) if (M[b][i] >= th) q.push(R[b][i]); if (q.length >= few / 3) dir.push(pct(q, .75)); }
    if (dir.length > 1) out.push([Math.min(...dir), Math.max(...dir)]);
  }
  const lo = out.map(o => o[0]), hi = out.map(o => o[1]);
  return { s: pct(lo, .9), hi: pct(hi, .9), med: pct(lo, .5), tiles: out.length / (N * N) };
}
export function exposure(gray) {
  const hist = new Uint32Array(256); let sum = 0;
  for (let i = 0; i < gray.length; i++) { hist[gray[i]]++; sum += gray[i]; }
  const N = gray.length, cut = q => { let a = 0; for (let i = 0; i < 256; i++) { a += hist[i]; if (a >= q * N) return i; } return 255; };
  let lo = 0, hi = 0; for (let i = 0; i <= 12; i++) lo += hist[i]; for (let i = 250; i < 256; i++) hi += hist[i];
  return { mean: sum / N, p5: cut(.05), p50: cut(.5), p95: cut(.95), p99: cut(.99), lo: lo / N, hi: hi / N };
}
/** 9x8 밝기 비교 지문 */
export function dhash(gray, w, h) {
  const g = new Float64Array(72);
  for (let r = 0; r < 8; r++) for (let c = 0; c < 9; c++) {
    let s = 0, n = 0; const xa = c * w / 9 | 0, xb = (c + 1) * w / 9 | 0, ya = r * h / 8 | 0, yb = (r + 1) * h / 8 | 0;
    for (let y = ya; y < yb; y += 3) for (let x = xa; x < xb; x += 3) { s += gray[y * w + x]; n++; }
    g[r * 9 + c] = s / n;
  }
  let a = 0, b = 0;
  for (let i = 0; i < 64; i++) { const r = i >> 3, c = i & 7, bit = g[r * 9 + c] > g[r * 9 + c + 1] ? 1 : 0; if (i < 32) a = (a << 1 | bit) >>> 0; else b = (b << 1 | bit) >>> 0; }
  return [a, b];
}
const pop = x => { x -= x >>> 1 & 0x55555555; x = (x & 0x33333333) + (x >>> 2 & 0x33333333); return (x + (x >>> 4) & 0x0f0f0f0f) * 0x01010101 >>> 24; };
export const hamming = (a, b) => pop(a[0] ^ b[0]) + pop(a[1] ^ b[1]);
export const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export function pct(arr, q) { if (!arr.length) return -1; const a = arr.slice().sort((x, y) => x - y); return a[Math.min(a.length - 1, Math.floor(q * a.length))]; }
export const dot = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s; };
export function norm(v) { let s = 0; for (const x of v) s += x * x; s = Math.sqrt(s) || 1; const o = new Float32Array(v.length); for (let i = 0; i < v.length; i++) o[i] = v[i] / s; return o; }

/* ── 벡터 저장(8비트) ── */
export function pack(v) { let m = 0; for (const x of v) m = Math.max(m, Math.abs(x)); const o = new Uint8Array(v.length); for (let i = 0; i < v.length; i++) o[i] = Math.round(v[i] / m * 127) & 255; let s = ''; for (const b of o) s += String.fromCharCode(b); return btoa(s); }
export function unpack(b64) { const s = atob(b64), v = new Float32Array(s.length); for (let i = 0; i < s.length; i++) v[i] = s.charCodeAt(i) << 24 >> 24; return norm(v); }

/* ── 촬영 시각(EXIF) ── */
export function exifDate(u8) {
  const N = Math.min(u8.length - 20, 3e6);
  for (let i = 0; i < N; i++) {
    if (u8[i] !== 0x45 || u8[i + 1] !== 0x78 || u8[i + 2] !== 0x69 || u8[i + 3] !== 0x66 || u8[i + 4] || u8[i + 5]) continue;   // "Exif\0\0"
    const t = i + 6, dv = new DataView(u8.buffer, u8.byteOffset + t, u8.length - t);
    try {
      const le = dv.getUint16(0) === 0x4949, u16 = o => dv.getUint16(o, le), u32 = o => dv.getUint32(o, le);
      if (u16(2) !== 42) continue;
      const read = (ifd, tag) => { const n = u16(ifd); for (let k = 0; k < n && k < 200; k++) { const e = ifd + 2 + k * 12; if (u16(e) === tag) return e; } };
      const sub = read(u32(4), 0x8769); if (!sub) return null;
      const ex = u32(sub + 8), e = read(ex, 0x9003) || read(ex, 0x9004); if (!e) return null;
      let s = ''; const o = u32(e + 8); for (let k = 0; k < 19; k++) s += String.fromCharCode(dv.getUint8(o + k));
      const m = s.match(/(\d{4}):(\d\d):(\d\d) (\d\d):(\d\d):(\d\d)/); if (!m || +m[1] < 1980) return null;
      let ms = 0; const ss = read(ex, 0x9291); if (ss) { let f = ''; const c = u32(ss + 4), so = c <= 4 ? ss + 8 : u32(ss + 8); for (let k = 0; k < Math.min(c, 3); k++) f += String.fromCharCode(dv.getUint8(so + k)); if (/^\d+/.test(f)) ms = Math.round(Number('0.' + f.match(/^\d+/)[0]) * 1000); }
      return Date.UTC(+m[1], m[2] - 1, +m[3], +m[4], +m[5], +m[6]) + ms;
    } catch { return null; }
  }
  return null;
}

/* ── 얼굴 ── */
export function decodeYuNet(out, size, th = .7) {
  const c = [];
  for (const s of [8, 16, 32]) {
    const n = size / s, cls = out['cls_' + s].data, obj = out['obj_' + s].data, bb = out['bbox_' + s].data, kp = out['kps_' + s].data;
    for (let i = 0; i < n * n; i++) {
      const sc = Math.sqrt(clamp(cls[i], 0, 1) * clamp(obj[i], 0, 1)); if (sc < th) continue;
      const cx = i % n, cy = i / n | 0, w = Math.exp(bb[i * 4 + 2]) * s, h = Math.exp(bb[i * 4 + 3]) * s, k = [];
      for (let j = 0; j < 5; j++) k.push((kp[i * 10 + j * 2] + cx) * s, (kp[i * 10 + j * 2 + 1] + cy) * s);
      c.push({ x: (cx + bb[i * 4]) * s - w / 2, y: (cy + bb[i * 4 + 1]) * s - h / 2, w, h, s: sc, k });
    }
  }
  c.sort((a, b) => b.s - a.s); const keep = [];
  for (const f of c) if (keep.every(g => iou(f, g) < .3)) keep.push(f);
  return keep;
}
const iou = (a, b) => { const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x), h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y); if (w <= 0 || h <= 0) return 0; const i = w * h; return i / (a.w * a.h + b.w * b.h - i); };
const REF = [38.2946, 51.6963, 73.5318, 51.5014, 56.0252, 71.7366, 41.5493, 92.3655, 70.7299, 92.2041];
/** 눈·코·입 5점을 기준 위치(112x112)로 옮기는 회전·확대 값 [a,b,c,d,e,f] (캔버스 setTransform 순서) */
export function alignMatrix(k) {
  let px = 0, py = 0, qx = 0, qy = 0;
  for (let i = 0; i < 5; i++) { px += k[i * 2] / 5; py += k[i * 2 + 1] / 5; qx += REF[i * 2] / 5; qy += REF[i * 2 + 1] / 5; }
  let re = 0, im = 0, d = 0;
  for (let i = 0; i < 5; i++) { const a = k[i * 2] - px, b = k[i * 2 + 1] - py, u = REF[i * 2] - qx, v = REF[i * 2 + 1] - qy; re += a * u + b * v; im += a * v - b * u; d += a * a + b * b; }
  re /= d; im /= d;
  return [re, im, -im, re, qx - re * px + im * py, qy - im * px - re * py];
}

/** 얼굴 묶기. faces: [{v: 벡터, photo, w: 믿을 만한 정도}], fixed: [{id, members:[얼굴 번호]}], bans: Set("얼굴번호>사람id")
    평균끼리의 닮음(average linkage)으로 합쳐 가며, 한 사진 안의 두 얼굴은 같은 사람으로 묶지 않는다. */
export function clusterFaces(faces, { join = .5, merge = .42, fixed = [], bans = new Set() } = {}) {
  const D = faces[0]?.v.length || 0, cl = [], of = new Int32Array(faces.length).fill(-1);
  const add = (c, i) => { const v = faces[i].v; for (let k = 0; k < D; k++) c.sum[k] += v[k]; c.m.push(i); c.photos.add(faces[i].photo); of[i] = c.i; };
  const mk = id => { const c = { i: cl.length, id, sum: new Float64Array(D), m: [], photos: new Set() }; cl.push(c); return c; };
  for (const f of fixed) { const c = mk(f.id); for (const i of f.members) if (of[i] < 0) add(c, i); }
  const order = faces.map((_, i) => i).filter(i => of[i] < 0).sort((a, b) => faces[b].w - faces[a].w);
  for (const i of order) {
    let best = null, bs = join;
    for (const c of cl) { if (!c.m.length || c.photos.has(faces[i].photo) || c.id != null && bans.has(i + '>' + c.id)) continue; const s = dot(faces[i].v, c.sum) / c.m.length; if (s > bs) { bs = s; best = c; } }
    add(best || mk(null), i);
  }
  // 합치기
  const clash = (a, b) => { const [s, l] = a.photos.size < b.photos.size ? [a, b] : [b, a]; for (const p of s.photos) if (l.photos.has(p)) return true; return false; };
  const banned = (a, b) => { const [n, o] = a.id != null ? [a, b] : [b, a]; return n.id != null && o.m.some(i => bans.has(i + '>' + n.id)); };
  const sim = (a, b) => dot(a.sum, b.sum) / (a.m.length * b.m.length);
  let live = cl.filter(c => c.m.length);
  const near = c => { c.n = null; c.ns = merge; for (const o of live) if (o !== c && !(c.id != null && o.id != null)) { const s = sim(c, o); if (s > c.ns && !clash(c, o) && !banned(c, o)) { c.ns = s; c.n = o; } } };
  live.forEach(near);
  for (;;) {
    let a = null; for (const c of live) if (c.n && (!a || c.ns > a.ns)) a = c;
    if (!a) break;
    let b = a.n; if (b.id != null || a.id == null && b.m.length > a.m.length) [a, b] = [b, a];
    for (let k = 0; k < D; k++) a.sum[k] += b.sum[k]; for (const i of b.m) { a.m.push(i); of[i] = a.i; } for (const p of b.photos) a.photos.add(p);
    live = live.filter(c => c !== b); for (const c of live) if (c === a || c.n === a || c.n === b) near(c); else { const s = sim(c, a); if (s > c.ns && !(c.id != null && a.id != null) && !clash(c, a) && !banned(c, a)) { c.ns = s; c.n = a; } }
  }
  return live.map(c => ({ id: c.id, m: c.m }));
}

/** 거의 같은 사진 묶기: 지문·촬영 시각으로 후보를 좁히고, 묶음 안의 모두와 닮아야 들어간다. */
export function similarGroups(ph, { cos = .93, cosBurst = .88, gap = 12e3 } = {}) {
  const N = ph.length, ed = [];
  const byT = ph.map((_, i) => i).filter(i => ph[i].date).sort((a, b) => ph[a].date - ph[b].date);
  const seen = new Set(), test = (i, j, d) => {
    if (i > j) [i, j] = [j, i]; const k = i * N + j; if (seen.has(k)) return; seen.add(k);
    const a = ph[i], b = ph[j], burst = a.date && b.date && Math.abs(a.date - b.date) <= gap;
    if (Math.abs(Math.log(a.w / a.h * b.h / b.w)) > .12) return;
    const c = dot(a.v, b.v);
    if (burst ? c >= cosBurst - (Math.abs(a.date - b.date) <= 4000 ? .04 : 0) && d <= 28 : (c >= cos && d <= 10) || (c >= .97 && d <= 16)) ed.push([c, i, j]);
  };
  for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) { const d = hamming(ph[i].hash, ph[j].hash); if (d <= 16) test(i, j, d); }
  for (let x = 0; x < byT.length; x++) for (let y = x + 1; y < byT.length && y < x + 40 && ph[byT[y]].date - ph[byT[x]].date <= gap; y++) test(byT[x], byT[y], hamming(ph[byT[x]].hash, ph[byT[y]].hash));
  ed.sort((a, b) => b[0] - a[0]); const g = ph.map((_, i) => [i]), ok = new Set(ed.map(e => e[1] * N + e[2]));
  for (const [, i, j] of ed) { const a = g[i], b = g[j]; if (a === b) continue; let y = 0; for (const p of a) for (const q of b) if (ok.has(Math.min(p, q) * N + Math.max(p, q))) y++; if (y < a.length * b.length * .6) continue; for (const q of b) { a.push(q); g[q] = a; } }
  return [...new Set(g)].filter(a => a.length > 1);
}
