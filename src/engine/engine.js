// 분석 본부. 화면과 다른 프로세스에서 돈다. 화면과는 메시지 통로 하나로만 이야기한다.
import { unpack, dot, clusterFaces, similarGroups, norm } from '../shared/analyze.js';
import { CATS, OTHER, purpose, flaws, eyesClosed, shotScore, BLUR_TEXT, MEAN, MEAN_SIZE, LEAN, PLAIN } from '../shared/judge.js';
import { PRESET } from '../shared/jevtasks.js';
import { VEC } from '../shared/textvec.js';
import { toEnglish } from '../shared/words.js';

// 쓰는 스레드는 모두 합쳐 코어 수의 절반까지만(다른 일을 하는 데 방해되지 않게). 숫자는 main.js 가 정해 준다.
const SHARE = Math.max(1, +new URL(location).searchParams.get('n') || 2), EYES = SHARE >= 6 ? 2 : 1, TH = Math.max(1, Math.min(4, SHARE - EYES));
class Crew {                                                 // 작업자 묶음: 노는 쪽에 맡긴다
  constructor(url, n) { this.w = Array.from({ length: n }, () => this.make(url)); this.n = 0; this.q = []; }
  make(url) { const w = new Worker(url, { type: 'module' }); w.wait = null; w.onmessage = ({ data }) => { const p = w.wait; w.wait = null; this.next(); if (p) data.e ? p.no(new Error(data.e)) : p.ok(data.r); }; w.onerror = e => { const p = w.wait; w.wait = null; p?.no(new Error(e.message || 'WORKER')); this.next(); }; return w; }
  next() { const w = this.w.find(x => !x.wait), j = w && this.q.shift(); if (j) { w.wait = j; w.postMessage({ n: ++this.n, ...j.m }, j.t); this.next(); } }
  run(m, t = [], first) { return new Promise((ok, no) => { this.q[first ? 'unshift' : 'push']({ m, t, ok, no }); this.next(); }); }
}
const eyes = new Crew('./eye.worker.js', EYES); let vis, txt;
const eye = (job, a, first) => eyes.run({ job, a }, [], first);
const seeImage = px => (vis ||= new Crew('./mind.worker.js?r=vision&t=' + TH, 1)).run({ a: px }, [px.buffer]);
const vecs = new Map();
async function readText(s) {
  if (Object.hasOwn(VEC, s)) { if (!vecs.has(s)) vecs.set(s, unpack(VEC[s])); return vecs.get(s); }
  const k = 'v1|' + s; let b; try { b = localStorage.getItem(k); } catch { /* */ }
  if (!b) { b = await (txt ||= new Crew('./mind.worker.js?r=text&t=' + TH, 1)).run({ a: s }); try { localStorage.setItem(k, b); } catch { localStorage.clear(); } }
  return unpack(b);
}

let P = new Map(), gen = 0, port, conf = { cats: null, people: [], bans: [], over: {}, jev: {} }, done = Promise.resolve();
const say = (t, d) => port?.postMessage({ t, d }), vec = p => (p.v ||= unpack(p.rec.emb)), good = () => [...P.values()].filter(p => p.rec && !p.rec.bad && p.rec.emb);
const lite = p => ({ id: p.id, hash: p.hash, bad: p.rec?.bad, w: p.rec?.w, h: p.rec?.h, date: p.rec?.date, faces: p.rec?.faces?.map(f => f.b) });
const cats = () => (conf.cats?.length ? conf.cats : CATS).map(c => ({ ...CATS.find(d => d.id === c.id), ...c, p: CATS.find(d => d.id === c.id && (!c.words || d.name === c.name))?.p || [...new Set([c.name, ...String(c.words || '').split(/[,·\n]/).map(s => s.trim()).filter(Boolean).slice(0, 8)].flatMap(w => { const e = toEnglish(w); return e ? [w + ' 사진', 'a photo of ' + e] : [w, w + ' 사진']; }))] }));
const sleep = ms => new Promise(r => setTimeout(r, ms));

/* ── 읽기 ── */
async function load(list) {
  const me = ++gen; P = new Map(list.map(p => [p.id, p])); const todo = list.filter(p => !p.rec), t0 = performance.now(); let n = list.length - todo.length;
  say('progress', { stage: 'read', n, total: list.length, items: list.filter(p => p.rec).map(lite) });
  let i = 0, out = [], tm = 0, same = 0; const flush = () => { clearTimeout(tm); tm = 0; if (me === gen) say('progress', { stage: 'read', n, total: list.length, items: out }); out = []; };
  const one = async () => {
    while (i < todo.length && me === gen) {
      const p = todo[i++]; let rec, thumb = null; const old = await pc.call('begin', p.id); if (me !== gen) return;
      if (old) { p.rec = old.rec; p.hash = old.hash; same++; n++; out.push(lite(p)); if (!tm) tm = setTimeout(flush, 60); continue; }
      try { const r = await eye('look', [p.id, p.name]); if (me !== gen) return; rec = r.rec; thumb = r.thumb; rec.emb = await seeImage(r.px); } catch (e) { rec = { bad: true, why: String(e.message).slice(0, 80) }; }
      if (me !== gen) return; p.hash = await pc.call('save', p.id, rec, thumb); p.rec = rec; n++; out.push(lite(p)); if (!tm) tm = setTimeout(flush, 60);
    }
  };
  await Promise.all(Array.from({ length: EYES + (SHARE > 2 ? 1 : 0) }, one)); if (me !== gen) return; flush();
  await askJev(me); if (me !== gen) return;
  const r = await compute(); say('ready', { ...r, ms: performance.now() - t0, fresh: todo.length - same });
}

/* ── Jev(켰을 때만) ── */
const jevSig = c => c.map(x => x.id + ':' + (PRESET[x.id] && !x.words ? '' : x.name + '|' + (x.words || ''))).join(',');
async function pool(list, n, fn) { let i = 0; await Promise.all(Array.from({ length: n }, async () => { while (i < list.length) await fn(list[i++]); })); }
async function askJev(me) {
  let s = await pc.call('jev-state'); if (!s.on) return;
  const c = cats(), sig = jevSig(c), crit = {}, local = await sims(c);
  for (const x of c) crit[x.id] = PRESET[x.id] && !x.words ? PRESET[x.id] : `An album named "${x.name}"${x.words ? ': ' + x.words : ''}`; crit.etc = PRESET.etc;
  // 문서·스크린샷처럼 보이는 사진은 개인정보가 많아 보내지 않는다
  const list = good().filter(p => { if (p.rec.jev?.sig === sig) return false; const r = purpose(p.rec, local.get(p.id), c), id = c[r.i]?.id; return !((id === 'doc' || id === 'screen') && r.p > .5) || conf.jev.docs; });
  let n = 0; if (list.length) say('progress', { stage: 'jev', n, total: list.length, items: [] });
  await pool(list, 6, async p => {
    if (me !== gen || !s.on) return;
    try { const r = await pc.call('jev', 'look', [await eye('small', [p.id, 768, 280])], crit); p.rec.jev = { sig, ...r }; await pc.call('patch', p.id, { jev: p.rec.jev }); }
    catch { s = await pc.call('jev-state'); }                 // 한도·끊김이면 조용히 컴퓨터 안 모델로
    if (++n % 5 === 0 || n === list.length) say('progress', { stage: 'jev', n, total: list.length, items: [] });
  });
}
async function bestByJev(g) {
  const key = g.map(p => p.hash).sort().join('').slice(0, 400), had = g.find(p => p.rec.bk?.k === key); if (had) return g.find(p => p.hash === had.rec.bk.h);
  const s = await pc.call('jev-state'); if (!s.on) return null;
  try {
    const l = g.slice(0, 8), r = await pc.call('jev', 'best', await Promise.all(l.map(p => eye('small', [p.id, 768, 280]))), null), b = l[r.best]; if (!b) return null;
    b.rec.bk = { k: key, h: b.hash, p: r.p }; await pc.call('patch', b.id, { bk: b.rec.bk }); return b;
  } catch { return null; }
}

/* ── 정리 계산 ── */
const mean = unpack(MEAN);
async function sims(c) {
  const T = []; for (const x of c) T.push((await Promise.all(x.p.map(readText))).map(t => [t, dot(mean, t) * MEAN_SIZE * LEAN]));
  return new Map(good().map(p => [p.id, T.map(a => a.map(([t, b]) => dot(vec(p), t) - b))]));
}
async function compute() {
  const c = cats(), S = await sims(c), ph = good(), sig = jevSig(c), out = { purpose: [], junk: [], groups: [], people: [], cats: [...c.map(x => ({ id: x.id, name: x.name })), { id: OTHER.id, name: OTHER.name }] };
  const [bl, sh] = await Promise.all(BLUR_TEXT.map(l => Promise.all(l.map(readText)))), avg = (p, l) => l.reduce((a, t) => a + dot(vec(p), t), 0) / l.length;
  for (const p of ph) {
    const r = purpose(p.rec, S.get(p.id), c); let id = r.i < 0 ? OTHER.id : c[r.i].id, by = 'local';
    if (p.rec.jev?.sig === sig) { const j = p.rec.jev; if (j.purpose === 'etc' || c.some(x => x.id === j.purpose)) { const mine = r.i >= 0 && !PRESET[id]; if (!(mine && r.p > .6)) { id = j.purpose; by = 'jev'; } } }
    p.cat = conf.over[p.hash] || id; p.rec.docLike = (id === 'doc' || id === 'screen') && (by === 'jev' || r.p > .5 || !!conf.over[p.hash]); p.rec.blurSem = Math.max(0, Math.min(1, (avg(p, bl) - avg(p, sh) - .008) / .025));
    out.purpose.push([p.id, p.cat, +r.p.toFixed(2), conf.over[p.hash] ? 'user' : by]);
  }
  // 비슷한 사진
  const gs = similarGroups(ph.map(p => ({ v: vec(p), hash: p.rec.hash, date: p.rec.date, w: p.rec.w, h: p.rec.h }))).map(g => g.map(i => ph[i])), junk = new Map(), add = (p, t, w) => { const a = junk.get(p.id) || []; if (!a.some(x => x.t === t)) a.push({ t, w }); junk.set(p.id, a); };
  for (const p of ph) for (const f of flaws(p.rec)) add(p, f.t, f.w);
  await pool(gs, 3, async g => {
    g.sort((a, b) => shotScore(b.rec) - shotScore(a.rec) || a.id - b.id); let best = g[0], by = 'local';
    if (!best.rec.docLike) { const b = await bestByJev(g); if (b) { best = b; by = 'jev'; } }
    if (junk.has(best.id)) { const ok = g.find(p => !junk.has(p.id)); if (ok) best = ok; }
    out.groups.push({ best: best.id, ids: g.map(p => p.id), by });
    for (const p of g) if (p !== best) { if (eyesClosed(p.rec) > eyesClosed(best.rec)) add(p, 'eyes', .8); add(p, 'dup', .7); }
  });
  out.junk = [...junk].map(([id, why]) => ({ id, why: why.sort((a, b) => b.w - a.w).map(x => x.t) }));
  out.people = people(); return out;
}

/* ── 사람 ── */
let F = [];
function people() {
  F = []; for (const p of good()) p.rec.faces.forEach((f, k) => { if (f.px >= 28 && f.s >= .75) F.push({ v: (f.vec ||= unpack(f.e)), photo: p.id, key: p.hash + '#' + k, b: f.b, px: f.px, q: f.q, w: f.s * Math.min(1, f.px / 90) * (1 - Math.min(.6, f.yaw)) * (.4 + Math.max(0, Math.min(1.2, (f.q < 0 ? 1.4 : f.q) - 1))) }); });
  const at = new Map(F.map((f, i) => [f.key, i])), fixed = conf.people.map(p => ({ id: p.id, members: p.faces.map(k => at.get(k)).filter(i => i != null) }));
  const bans = new Set(conf.bans.map(([k, id]) => at.get(k) + '>' + id)), cl = F.length ? clusterFaces(F, { fixed, bans }) : [], out = [];
  for (const c of cl) {
    const ph = new Map(); for (const i of c.m) { const f = F[i], a = f.b[2] * f.b[3]; if (!ph.has(f.photo) || a > ph.get(f.photo)[1]) ph.set(f.photo, [i, a]); }
    const face = c.m.slice().sort((a, b) => F[b].w * Math.sqrt(F[b].b[2] * F[b].b[3]) - F[a].w * Math.sqrt(F[a].b[2] * F[a].b[3]))[0]; if (face == null) continue;
    if (c.id == null && ph.size === 1 && !(F[face].px >= 56 && F[face].q > 1.45 && F[face].b[2] * F[face].b[3] > .0025)) continue;   // 배경에 한 번 스친 작은·흐린 얼굴은 보이지 않는다
    out.push({ id: c.id, name: conf.people.find(p => p.id === c.id)?.name, face: { id: F[face].photo, b: F[face].b }, photos: [...ph].map(([id, [i, a]]) => ({ id, k: F[i].key, a: +a.toFixed(4) })), keys: c.m.map(i => F[i].key) });
  }
  return out.sort((a, b) => !!b.name - !!a.name || b.photos.length - a.photos.length);
}

/* ── 찾기 ── */
const rank = (l, f, n = 400) => l.map(p => [p.id, f(p)]).filter(x => x[1] != null).sort((a, b) => b[1] - a[1]).slice(0, n);
/** 찾는 말 → 벡터. 아는 낱말이면 영어 짝을 함께 넣고, 한국어 몫에서는 「한국어다움」을 뺀다. */
let plain; async function query(s) {
  const mix = l => { const o = new Float32Array(768); for (const [v, w] of l) for (let i = 0; i < 768; i++) o[i] += v[i] * w; return o; };
  if (/^[\x20-\x7e]+$/.test(s)) return mix([[await readText(s), .5], [await readText('a photo of ' + s), .5]]);
  plain ||= mix((await Promise.all(PLAIN.map(readText))).map(v => [v, 1 / PLAIN.length])); const en = toEnglish(s), ko = await readText(s);
  return en ? mix([[ko, .25], [await readText('a photo of ' + en), .75], [plain, -.15]]) : mix([[ko, .5], [await readText(s + ' 사진'), .5], [plain, -1]]);
}
async function search(q) {
  const s = q.trim(); if (!s) return { list: [] };
  const who = conf.people.filter(p => p.name && s.replace(/\s/g, '').includes(p.name.replace(/\s/g, '')));
  if (who.length) { const ids = who.map(w => new Set(people().find(x => x.id === w.id)?.photos.map(x => x.id))), all = [...ids[0]].filter(i => ids.every(x => x.has(i))); if (s.replace(/\s/g, '') === who.map(w => w.name.replace(/\s/g, '')).join('')) return { list: all.map(i => [i, 1]), who: who.map(w => w.name) }; const rest = who.reduce((a, w) => a.replace(w.name, ''), s).trim(), t = await query(rest || s); return { list: rank(all.map(i => P.get(i)), p => dot(vec(p), t)), who: who.map(w => w.name) }; }
  const t = await query(s); return { list: cut(rank(good(), p => dot(vec(p), t))) };
}
/** 뒤로 갈수록 관련이 없으니, 1등과 너무 벌어진 것은 잘라 낸다 */
function cut(l) { if (l.length < 13) return l; const top = l[0][1], base = l[l.length >> 1][1]; return l.filter(([, s], i) => i < 12 || s > base + (top - base) * .42); }
/** 장면이 닮은 정도: 모든 사진에 공통인 몫을 빼고 잰다 */
const off = v => { const o = new Float32Array(v.length); for (let i = 0; i < v.length; i++) o[i] = v[i] - mean[i] * MEAN_SIZE; return norm(o); }, alike = v => { const a = off(v); return p => dot(a, p.c ||= off(vec(p))); };
async function byImage(id, face) {
  const p = P.get(id); if (!p?.rec?.emb) return { list: [], faces: [] };
  return face != null && p.rec.faces[face] ? { list: byFace(unpack(p.rec.faces[face].e), id) } : { list: cut(rank(good().filter(x => x !== p), alike(vec(p)))) };
}
const byFace = (v, skip) => rank(good().filter(p => p.id !== skip), p => { let m = null; for (const f of p.rec.faces) { const s = dot(v, f.vec ||= unpack(f.e)); if (m == null || s > m) m = s; } return m; }).filter(x => x[1] > .3);
let ext = null;                                              // 폴더 밖에서 끌어온 사진(저장하지 않는다)
async function external(id) { const r = await eye('look', [id, ''], true); ext = { v: unpack(await seeImage(r.px)), faces: r.rec.faces }; return { faces: ext.faces.map(f => f.b), w: r.rec.w, h: r.rec.h, thumb: r.thumb }; }
const extSearch = face => (face != null ? { list: byFace(unpack(ext.faces[face].e)) } : { list: cut(rank(good(), alike(ext.v))) });

const api = {
  load: l => { done = load(l).catch(e => say('fail', String(e?.message || e))); return true; },
  conf: c => { Object.assign(conf, c); return true; }, compute: () => compute(), jev: async () => { const me = gen; await askJev(me); return compute(); },
  people: () => people(), warm: async () => { await readText('사진'); return true; }, search, byImage, external, extSearch, gone: ids => { for (const i of ids) P.delete(i); return true; },
  preview: async (id, max) => eye('small', [id, max || 1600, 0, .9], true), dump: () => [...P.values()].map(p => ({ id: p.id, name: p.name, cat: p.cat, rec: { ...p.rec, emb: undefined } })), simsOf: async () => { const c = cats(), s = await sims(c); return { cats: c.map(x => x.id), sims: [...s] }; }, embs: () => good().map(p => [p.name, p.rec.emb]), texts: l => Promise.all(l.map(async t => [...(await readText(t))])),
};
addEventListener('message', e => {
  if (e.data !== 'pt-port' || !e.ports[0]) return; port?.close(); port = e.ports[0];
  port.onmessage = async ({ data: { n, m, a } }) => { try { if (!Object.hasOwn(api, m)) throw new Error('NO'); port.postMessage({ n, r: await api[m](...a) }); } catch (x) { port.postMessage({ n, e: String(x?.message || x) }); } };
  say('hello');
});
