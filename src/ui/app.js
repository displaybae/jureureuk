import { Grid } from './grid.js';
import { Flow } from './flow.js';
import { glass } from './glass.js';
import { CATS, OTHER, REASON } from '../shared/judge.js';

const $ = id => document.getElementById(id), pc = window.pc, nf = new Intl.NumberFormat('ko-KR'), N = n => nf.format(n);
const el = (tag, a = {}, ...kids) => { const e = document.createElement(tag); for (const k in a) { const v = a[k]; if (v == null || v === false) continue; if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'text') e.textContent = v; else if (k === 'class') e.className = v; else if (k === 'style') Object.assign(e.style, v); else e.setAttribute(k, v === true ? '' : v); } e.append(...kids.flat().filter(x => x != null && x !== false)); return e; };
const svg = d => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 20 20'); for (const [k, v] of Object.entries({ fill: 'none', stroke: 'currentColor', 'stroke-width': 1.8, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' })) s.setAttribute(k, v); const p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('d', d); s.append(p); return s; };
const I = { x: 'm5 5 10 10M15 5 5 15', l: 'M12 4 6 10l6 6', r: 'm8 4 6 6-6 6', ck: 'm4.500 10.500 3.500 3.500 7.500-8' };
let S = {}, root = null, P = new Map(), order = [], R = null, view = 'all', person = null, find = null, drop = new Set(), ready = false, busy = false, flow = null, stage = 'read';

/* ── 분석 쪽과 이야기 ── */
let port, seq = 0, waits = new Map(), linked, link = new Promise(r => { linked = r; });
addEventListener('message', e => { if (e.data !== 'pt-port' || !e.ports[0]) return; port = e.ports[0]; port.onmessage = ({ data: m }) => { if (m.t) return heard(m.t, m.d); const w = waits.get(m.n); waits.delete(m.n); if (w) m.e ? w[1](new Error(m.e)) : w[0](m.r); }; });
const ask = async (m, ...a) => { await link; return new Promise((ok, no) => { waits.set(++seq, [ok, no]); port.postMessage({ n: seq, m, a }); }); };
const conf = () => ask('conf', { cats: S.cats || null, people: S.people || [], bans: S.bans || [], over: S.over || {}, jev: S.jev || {} });
async function heard(t, d) {
  if (t === 'hello') { linked(); await conf(); if (root && !ready) { const l = await pc.call('scan', root.root); await ask('load', l.photos); } return; }
  if (t === 'progress') { for (const x of d.items) { const p = P.get(x.id); if (p) Object.assign(p, x); } stage = d.stage; strip(d.stage === 'jev' ? 'Jev 가 보는 중' : '사진 읽는 중', d.n, d.total); if (d.items.length && view === 'all' && !find) showSoon(); }
  if (t === 'ready') { ready = true; R = d; strip(null); tabs(); show({ move: true }); body('ready', d); }
  if (t === 'fail') { strip(null); toast('사진을 읽다가 멈췄어요. 폴더를 다시 열어 주세요'); }
}
const body = (k, v) => { document.body.dataset.state = k; if (S.test) { window.__last = v; if (k === 'undone') window.__seen = { undone: v }; } };
pc.on('count', n => strip('사진 찾는 중', n)); pc.on('engine-down', () => toast('분석이 멈췄어요. 프로그램을 다시 켜 주세요'));
pc.on('op', l => { if (l[0]?.trash) return; flow?.push(l); });

/* ── 공통 ── */
let tt; function toast(s, ms = 3200) { const t = $('toast'); t.textContent = s; t.hidden = true; void t.offsetWidth; t.hidden = false; clearTimeout(tt); tt = setTimeout(() => { t.hidden = true; }, ms); }
function strip(what, n, total, stop) { const s = $('strip'); if (!what) { s.hidden = true; return; } s.hidden = false; $('s-what').textContent = what; $('s-n').textContent = total ? `${N(n)} / ${N(total)}` : N(n || 0); $('pct').textContent = total ? Math.floor(n / total * 100) + '%' : ''; $('pct').hidden = !total; $('s-bar').style.transform = `scaleX(${total ? n / total : 0})`; $('s-stop').hidden = !stop; $('s-stop').onclick = stop || null; }
async function set(part) { S = { ...S, ...await pc.call('set', part) }; await conf(); }
const thumb = p => (p?.hash && !p.bad ? '/thumb/' + p.hash : '');
/** 얼굴이 동그라미 가운데 오게 */
function faceBg(e, p, b, size) { if (!p?.hash) return; const ar = p.w / p.h, bw = b[2] * 1.75, w = size / bw, h = w / ar, cx = b[0] + b[2] / 2, cy = b[1] + b[3] / 2 - b[3] * .04; e.style.backgroundImage = `url(${p.url || thumb(p)})`; e.style.backgroundSize = `${w}px ${h}px`; e.style.backgroundPosition = `${Math.min(0, Math.max(size - w, size / 2 - cx * w))}px ${Math.min(0, Math.max(size - h, size / 2 - cy * h))}px`; }
const sheet = (wide, ...k) => { const s = $('sheet'); s.className = 'sheet' + (wide ? ' wide' : ''); s.replaceChildren(...k.flat().filter(Boolean)); $('shade').hidden = false; s.scrollTop = 0; (s.querySelector('[autofocus]') || s.querySelector('.row .btn') || s.querySelector('button'))?.focus({ preventScroll: true }); };
const shut = () => { $('shade').hidden = true; $('sheet').textContent = ''; };
const sw = (on, fn, label) => { const b = el('button', { class: 'sw', role: 'switch', 'aria-checked': String(!!on), 'aria-label': label }); b.onclick = async () => { const v = b.getAttribute('aria-checked') !== 'true'; b.setAttribute('aria-checked', String(v)); if (await fn(v) === false) b.setAttribute('aria-checked', String(!v)); }; return b; };

/* ── 폴더 열기 ── */
async function open(path) {
  if (busy) return; if (!path) return;
  let l; strip('사진 찾는 중', 0); try { l = await pc.call('scan', path); } catch (e) { strip(null); toast(/NO_FOLDER/.test(e.message) ? '폴더를 찾을 수 없어요' : '폴더를 열 수 없어요'); return; }
  if (!l.photos.length) { strip(null); toast('이 폴더에는 사진이 없어요'); return; }
  root = l; P = new Map(l.photos.map(p => [p.id, { ...p, rec: undefined, ...(p.rec ? { w: p.rec.w, h: p.rec.h, bad: p.rec.bad } : { hash: null }) }])); order = l.photos.map(p => p.id); ready = false; R = null; find = null; person = null; drop.clear(); body('reading');
  $('q').value = ''; $('title').textContent = l.name; document.body.classList.remove('is-empty'); $('hello').hidden = true; $('grid').hidden = false; $('dock').hidden = false; flow?.hide(); flow = null; grid.clear(); view = 'all'; tabs(); show({ top: true });
  if (l.errs) toast(`${N(l.errs)}곳은 열 수 없어 건너뛰었어요`);
  await conf(); await ask('load', l.photos); interrupted();
}
function home() { if (busy) return; document.body.classList.add('is-empty'); $('title').textContent = '주르륵'; $('hello').hidden = false; $('grid').hidden = true; $('dock').hidden = true; flow?.hide(); flow = null; root = null; strip(null); recent(); }
function recent() { $('recent').replaceChildren(...(S.recent || []).slice(0, 3).map(r => el('button', { class: 'chip', text: r.split(/[\\/]/).filter(Boolean).pop() || r, title: r, onclick: () => open(r) }))); }
async function interrupted() { const h = await pc.call('history'), j = h.find(x => !x.undone && (!x.end || x.undo)); if (!j || j.id === interrupted.seen) return; interrupted.seen = j.id; sheet(false, el('h2', { text: '지난번 정리가 중간에 멈췄어요' }), el('p', { class: 'dim', text: `${N(j.done)} / ${N(j.n)}장까지 했어요. 사진은 모두 그대로 있어요.` }), el('div', { class: 'row' }, el('button', { class: 'btn btn-2', text: '되돌리기', onclick: () => { shut(); undo(j.id); } }), !j.undo && el('button', { class: 'btn btn-1', text: '이어서 하기', onclick: async () => { shut(); const r = await pc.call('resume', j.id).catch(() => null); toast(r ? `${N(r.ok)}장을 마저 옮겼어요` : '옮기지 못했어요'); if (root) open(root.root); } }))); }

/* ── 사진 벽 ── */
const grid = new Grid($('grid'), $('stage'), make, paint);
function make(c) {
  if (c.type === 'who') { const f = el('button', { class: 'face' }), n = el('input', { class: 'name', placeholder: '이름 붙이기', maxlength: 24, spellcheck: 'false' }), w = el('div', { class: 'who' }, f, n, el('small')); f.onclick = () => { if (!w.moved) { person = w.c.who; show({ move: true, top: true }); } }; n.onkeydown = e => { if (e.key === 'Enter') n.blur(); }; n.onchange = () => rename(w.c.who, n.value); hold(w, f); return w; }
  const i = el('img', { alt: '', draggable: 'false' }), b = el('button', { class: 'tile' }, i); b.onclick = () => tap(b.c); return b;
}
function paint(e, c) {
  e.c = c; if (c.type === 'who') { const w = c.who, k = w.face.id + '|' + w.photos.length; if (e.k !== k) { e.k = k; faceBg(e.children[0], P.get(w.face.id), w.face.b, 116); e.children[2].textContent = N(w.photos.length) + '장'; } if (document.activeElement !== e.children[1]) e.children[1].value = w.name || ''; e.children[0].setAttribute('aria-label', (w.name || '이름 없는 사람') + ' 사진 보기'); return; }
  const p = P.get(c.id), i = e.firstChild, src = thumb(p); if (i.getAttribute('src') !== src) { if (src) i.src = src; else i.removeAttribute('src'); } if (e.title !== p?.name) { e.title = p?.name || ''; e.setAttribute('aria-label', p?.name || '사진'); }
  e.classList.toggle('keep', !!c.keep); e.classList.toggle('on', !!c.can && drop.has(c.id)); e.classList.toggle('sel', !!c.sel && picked.has(c.id));
  if (c.can && !e.children[1]) e.append(el('span', { class: 'ck' }, svg(I.ck))); if (!c.can && e.children[1]) e.children[1].remove();
}
let raf; const showSoon = () => { raf ||= requestAnimationFrame(() => { raf = 0; grid.refresh(); }); };
let picked = new Set();
function tap(c) { if (c.can) { drop.has(c.id) ? drop.delete(c.id) : drop.add(c.id); grid.refresh(); act(); return; } if (c.sel) { picked.has(c.id) ? picked.delete(c.id) : picked.add(c.id); grid.refresh(); act(); return; } look(c.id); }
const catOf = id => { const o = S.over?.[P.get(id)?.hash]; return o || M.get(id) || OTHER.id; }; let M = new Map();
const catList = () => [...(S.cats?.length ? S.cats : CATS), OTHER];

function show({ move = true, top = false } = {}) {
  if (!root) return; const live = order.filter(i => P.has(i)); if (R) M = new Map(R.purpose.map(x => [x[0], x[1]]));
  if (!person) picked.clear(); let secs;
  if (find) secs = [{ key: '', title: find.title, n: find.list.length ? '' : '찾지 못했어요', items: find.list.filter(x => P.has(x[0])).map(x => ({ id: x[0] })), size: 172 }];
  else if (view === 'all' || !R) secs = [{ key: '', items: live.map(id => ({ id })) }];
  else if (view === 'purpose') { const g = new Map(catList().map(c => [c.id, []])); for (const i of live) { if (P.get(i).bad) continue; (g.get(catOf(i)) || g.get(OTHER.id)).push(i); } secs = catList().map(c => ({ key: c.id, title: c.name, n: g.get(c.id).length, items: g.get(c.id).map(id => ({ id })) })).filter(s => s.n); }
  else if (view === 'people') {
    if (person) { const w = person = R.people.find(x => x.keys.some(k => person.keys.includes(k))) || person; secs = [{ key: 'p', title: w.name || '이름 없는 사람', n: N(w.photos.length) + '장', act: ['모두 보기', () => { person = null; show({ top: true }); }], items: w.photos.filter(x => P.has(x.id)).map(x => ({ id: x.id, sel: true })), size: 172 }]; }
    else { const a = R.people.filter(p => p.photos.length > 1 || p.name), b = R.people.filter(p => !(p.photos.length > 1 || p.name)), cell = w => ({ k: w.keys[0], who: w }); secs = [{ key: 'w', type: 'who', size: 132, items: a.map(cell) }]; if (b.length) secs.push({ key: 'one', type: 'who', size: 132, title: '한 번만 나온 사람', n: b.length, items: b.slice(0, 200).map(cell) }); if (!a.length && !b.length) secs = []; }
  } else secs = junkSecs();
  $('stage').querySelector('.empty')?.remove(); const none = !secs.some(s => (s.items || s.groups).length);
  if (none && !find) $('stage').append(el('p', { class: 'empty', text: view === 'junk' ? '지울 만한 사진이 없어요' : view === 'people' ? '얼굴이 나온 사진이 없어요' : '사진이 없어요' }));
  grid.set(secs, { move, top }); act();
}
function junkSecs() {
  const why = new Map(R.junk.filter(j => P.has(j.id)).map(j => [j.id, j.why])), out = [], used = new Set();
  const gs = R.groups.map(g => ({ best: g.best, ids: g.ids.filter(i => P.has(i)) })).filter(g => g.ids.length > 1); for (const g of gs) for (const i of g.ids) used.add(i);
  for (const [k, t] of [['blur', '흔들렸거나 초점이 나간 사진'], ['dark', '너무 어둡거나 밝은 사진']]) { const l = [...why].filter(([i, w]) => !used.has(i) && (k === 'blur' ? w[0] === 'blur' || w[0] === 'shake' : w[0] === 'dark' || w[0] === 'bright')).map(([id]) => ({ id, can: true })); if (l.length) out.push({ key: k, title: t, n: l.length, items: l, size: 172 }); }
  if (gs.length) out.push({ key: 'dup', title: '비슷한 사진', n: `${N(gs.length)}묶음 · 테두리가 제일 잘 나온 사진`, size: 172, groups: gs.map(g => [{ id: g.best, can: true, keep: true }, ...g.ids.filter(i => i !== g.best).map(id => ({ id, can: true }))]) });
  return out;
}
function tabs() { for (const b of $('tabs').children) { b.setAttribute('aria-selected', String(b.dataset.v === view && !find)); b.disabled = b.dataset.v !== 'all' && !ready; b.style.opacity = b.disabled ? .4 : ''; } }
$('tabs').onclick = e => { const v = e.target.dataset?.v; if (!v || busy) return; if (v === 'junk' && view !== 'junk') drop = new Set(R.junk.filter(j => P.has(j.id)).map(j => j.id)); view = v; person = null; clearFind(); tabs(); show({ top: true }); };

/** 입력창 바로 위 큰 버튼 */
function act() {
  const a = $('act'), b = (t, f, c = 'btn-1', d) => el('button', { class: 'btn ' + c, text: t, onclick: f, disabled: d }); a.replaceChildren();
  if (!ready || busy) return;
  if (find) { if (find.faces?.length) { a.append(...find.faces.map((f, i) => { const q = el('button', { class: 'qface', 'aria-pressed': String(find.face === i), 'aria-label': '이 얼굴로 찾기', onclick: () => find.go(i) }); if (find.src) faceBg(q, find.src, f, 40); return q; }), el('button', { class: 'chip', text: '사진 전체로', 'aria-pressed': String(find.face == null), onclick: () => find.go(null) })); } return; }
  if (view === 'purpose') a.append(b('폴더로 정리', () => plan('purpose')));
  if (view === 'people' && R.people.length) { if (person) { a.append(b('다른 사람과 합치기', () => mergeWith(person), 'btn-2')); if (picked.size) a.append(b(`${N(picked.size)}장은 이 사람 아님`, notThis)); } else a.append(b('폴더로 정리', () => plan('people'))); }
  if (view === 'junk') { const n = [...drop].filter(i => P.has(i)).length; if (R.junk.some(j => P.has(j.id))) a.append(n ? b('모두 남기기', () => { drop.clear(); grid.refresh(); act(); }, 'btn-2') : b('모두 고르기', () => { drop = new Set(R.junk.map(j => j.id)); grid.refresh(); act(); }, 'btn-2'), b(n ? `${N(n)}장 휴지통으로` : '휴지통으로', trash, 'btn-1', !n)); }
}

/* ── 지우기(휴지통) ── */
function trash() {
  const ids = [...drop].filter(i => P.has(i)), all = R.groups.filter(g => g.ids.every(i => !P.has(i) || drop.has(i))).length;
  sheet(false, el('h2', { text: `${N(ids.length)}장을 휴지통으로 보낼까요?` }), el('p', { class: 'dim', text: '윈도우 휴지통에서 언제든 다시 꺼낼 수 있어요.' }), all ? el('p', { text: `비슷한 사진 ${N(all)}묶음은 한 장도 남지 않아요.`, style: { color: 'var(--err)' } }) : null,
    el('div', { class: 'row' }, el('button', { class: 'btn btn-2', text: '취소', onclick: shut }), el('button', { class: 'btn btn-1', text: '휴지통으로', onclick: async () => {
      shut(); busy = true; act(); strip('휴지통으로 보내는 중', 0, ids.length); let r; try { r = await pc.call('trash', ids); } catch { r = { ok: [], bad: ids }; } busy = false; strip(null);
      for (const i of r.ok) { P.delete(i); drop.delete(i); } await ask('gone', r.ok); R = await ask('compute'); drop = new Set([...drop].filter(i => R.junk.some(j => j.id === i))); show(); toast(r.bad.length ? `${N(r.ok.length)}장을 보냈어요. ${N(r.bad.length)}장은 보내지 못해 그대로 두었어요` : `${N(r.ok.length)}장을 휴지통으로 보냈어요`);
    } })));
}

/* ── 폴더로 정리 ── */
let mode = 'move';
async function plan(by) {
  const f = new Map(), add = (n, id) => { if (!f.has(n)) f.set(n, []); f.get(n).push(id); }; let left = 0;
  if (by === 'purpose') for (const i of order) { const p = P.get(i); if (!p || p.bad) { left += !!p; continue; } add((catList().find(c => c.id === catOf(i)) || OTHER).name, i); }
  else {                                                      // 여럿이 나온 사진은 가장 크게 나온 사람 폴더로
    let k = 0; const who = new Map(), nm = new Map(); for (const w of R.people) { const many = w.photos.length > 1 || w.name; nm.set(w, w.name || (many ? `사람 ${++k}` : '그 밖의 사람')); for (const x of w.photos) { const a = who.get(x.id), s = x.a * (w.name ? 1.6 : many ? 1.2 : 1); if (!a || s > a[1]) who.set(x.id, [w, s]); } }
    for (const w of R.people) for (const i of order) if (P.has(i) && who.get(i)?.[0] === w) add(nm.get(w), i); left = order.filter(i => P.has(i) && !who.has(i)).length;
  }
  const names = await Promise.all([...f.keys()].map(n => pc.call('safe-name', n))), L = new Map(); [...f.values()].forEach((v, i) => L.set(names[i], [...(L.get(names[i]) || []), ...v]));
  const list = [...L].map(([name, ids]) => ({ name, ids })).sort((a, b) => b.ids.length - a.ids.length), n = list.reduce((a, x) => a + x.ids.length, 0); if (!n) { toast('옮길 사진이 없어요'); return; }
  const path = el('span', { class: 'p', text: '‎' + root.dest, title: root.dest }), go = el('button', { class: 'btn btn-1', autofocus: true, onclick: () => { shut(); run(by, list, n); } }), seg = el('div', { class: 'seg' }), say = el('span', { class: 'dim' });
  const draw = () => { seg.replaceChildren(...[['move', '옮기기'], ['copy', '복사']].map(([k, t]) => el('button', { text: t, 'aria-pressed': String(mode === k), onclick: () => { mode = k; draw(); } }))); go.textContent = `${N(n)}장 ${mode === 'move' ? '옮기기' : '복사하기'}`; say.textContent = mode === 'move' ? '언제든 한 번에 되돌릴 수 있어요' : '원본은 그대로 둬요'; }; draw();
  sheet(true, el('h2', { text: `${N(n)}장을 ${N(list.length)}개 폴더로` }), el('div', { class: 'plan' }, list.map(x => el('div', { class: 'pf' }, el('div', { class: 'st' }, x.ids.slice(0, 3).reverse().map(i => el('img', { src: thumb(P.get(i)), alt: '' }))), el('b', { text: x.name }), el('span', { text: N(x.ids.length) + '장' })))),
    left ? el('p', { class: 'dim', text: by === 'people' ? `얼굴이 없는 ${N(left)}장은 그대로 둬요.` : `읽지 못한 ${N(left)}장은 그대로 둬요.` }) : null, el('hr'),
    el('div', { class: 'kv' }, el('b', { text: '넣을 곳' }), path, el('button', { class: 'btn btn-2 btn-sm', text: '바꾸기', onclick: async () => { root.dest = await pc.call('dest'); path.textContent = '‎' + root.dest; } }), el('b', { text: '방법' }), say, seg),
    el('div', { class: 'row' }, el('button', { class: 'btn btn-2', text: '취소', onclick: shut }), go));
}
async function run(by, list, n) {
  busy = true; $('dock').hidden = true; const fold = new Map(list.flatMap(x => x.ids.map(i => [i, x.name]))), items = order.filter(i => fold.has(i)).map(id => ({ id, hash: P.get(id).hash, folder: fold.get(id) }));
  const word = mode === 'move' ? '옮기는 중' : '복사하는 중', top = list.slice(0, 13).map(x => x.name), more = list.length > 14, F = more ? [...list.slice(0, 13).map(x => ({ name: x.name, n: x.ids.length })), { name: `그 밖의 ${list.length - 13}개`, n: 0 }] : list.map(x => ({ name: x.name, n: x.ids.length }));
  flow = new Flow(items.map(x => ({ ...x, folder: more && !top.includes(x.folder) ? F[13].name : x.folder })), F, { onCount: k => { if (k !== flow.k) { flow.k = k; strip(word, k, n, stop); } } });
  let stopped = false; const stop = async () => { stopped = true; await pc.call('stop'); flow.hurry(); };
  strip(word, 0, n, stop); await flow.open(); const end = flow.start(), t0 = performance.now(); let r; body('flow');
  try { r = await pc.call('organize', mode, items.map(({ id, folder }) => ({ id, folder })), by); } catch (e) { r = { ok: 0, bad: n, err: e.message }; } r.ms = performance.now() - t0;
  flow.close(); await end; busy = false; strip(null); done(r, list, n, stopped);
}
function done(r, list, n, stopped) {
  const d = $('f-done'), w = mode === 'move' ? '정리했어요' : '복사했어요'; d.hidden = false; const left = stopped ? n - r.ok : r.err ? n : r.bad;
  d.replaceChildren(...[el('h1', { class: 'display', text: r.ok ? `${N(r.ok)}장을 ${w}` : '옮기지 못했어요' }), left ? el('p', { text: stopped ? `멈춰서 ${N(left)}장은 그대로 있어요` : `${N(left)}장은 옮기지 못해 그대로 있어요` }) : null,
    el('div', { class: 'row' }, r.ok ? el('button', { class: 'btn btn-1 btn-lg', text: '폴더 열기', onclick: () => pc.call('open-dest', r.id) }) : null, r.ok ? el('button', { class: 'btn btn-2 btn-lg', text: '되돌리기', id: 'undo', onclick: () => undo(r.id) }) : null, el('button', { class: 'btn btn-2 btn-lg', text: '사진 보기', id: 'back', onclick: again }))].filter(Boolean));
  d.querySelector('button')?.focus({ preventScroll: true }); body('done', { ...r, flow: flow.stats() });
}
const again = () => { flow?.hide(); flow = null; if (root) open(root.root); };
async function undo(id) {
  if (busy) return; busy = true; strip('되돌리는 중', 0); const f = flow; if (f) { const items = f.items.filter(x => !x.bad && f.folders.some(y => y.name === x.folder)), F = f.folders.map(y => ({ name: y.name, n: items.filter(x => x.folder === y.name).length })); const g = new Flow(items, F, { back: true, from: f, onCount: k => strip('되돌리는 중', k, items.length) }); f.hide(); flow = g; g.place(); await flow.open(); flow.start(); body('undoing'); }
  let r; try { r = await pc.call('undo', id); } catch { r = null; } if (flow) { flow.close(); await flow.end; } busy = false; strip(null);
  toast(!r ? '되돌리지 못했어요' : r.lost.length ? `${N(r.ok)}장을 되돌렸어요. ${N(r.lost.length)}장은 그 사이 바뀌어 그대로 두었어요` : `${N(r.ok)}장을 제자리로 되돌렸어요`); body('undone', { ...r, flow: flow?.stats() }); if (root) again();
}

/* ── 사람 ── */
const pid = () => 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
/** 이름을 붙이거나 합치면 그 얼굴들을 한 사람으로 고정해 둔다 */
async function fix(w, name, extra = []) { const id = w.id || pid(), keys = [...new Set([...w.keys, ...extra.flatMap(x => x.keys)])], gone = new Set(extra.map(x => x.id).filter(Boolean)), had = (S.people || []).find(p => p.id === id), rest = (S.people || []).filter(p => p.id !== id && !gone.has(p.id)); await set({ people: [...rest, { id, name: name ?? had?.name ?? extra.find(x => x.name)?.name ?? '', faces: [...new Set([...(had?.faces || []), ...keys])] }], bans: (S.bans || []).filter(([k, i]) => !(i === id && keys.includes(k)) && !gone.has(i)) }); R.people = await ask('people'); }
async function rename(w, v) { v = v.trim(); if (v === (w.name || '')) return; const same = v && R.people.find(x => x !== w && x.name === v); if (same) { await fix(same, v, [w]); toast(`${v} 님과 합쳤어요`); } else await fix(w, v); show(); }
async function merge(a, b) { const [x, y] = b.name && !a.name ? [b, a] : [a, b]; await fix(x, x.name || y.name || '', [y]); person = person ? x : null; show(); toast('한 사람으로 합쳤어요'); }
function mergeWith(w) { sheet(true, el('h2', { text: '누구와 합칠까요?' }), el('div', { class: 'faces' }, R.people.filter(x => x !== w).slice(0, 60).map(x => { const f = el('span', { class: 'face' }); faceBg(f, P.get(x.face.id), x.face.b, 72); return el('button', { onclick: () => { shut(); merge(w, x); } }, f, x.name || N(x.photos.length) + '장'); })), el('div', { class: 'row' }, el('button', { class: 'btn btn-2', text: '취소', onclick: shut }))); }
async function notThis() { let w = person; const keys = w.photos.filter(x => picked.has(x.id)).map(x => x.k), n = keys.length; if (!w.id) { await fix({ ...w, keys: w.keys.filter(k => !keys.includes(k)) }, ''); } else await set({ people: S.people.map(p => (p.id === w.id ? { ...p, faces: p.faces.filter(k => !keys.includes(k)) } : p)) }); const id = w.id || S.people.at(-1).id; await set({ bans: [...(S.bans || []), ...keys.map(k => [k, id])] }); R.people = await ask('people'); person = R.people.find(x => x.id === id) || null; picked.clear(); show(); toast(`${N(n)}장을 뺐어요`); }
/** 얼굴을 다른 얼굴 위로 끌어다 놓으면 합친다 */
function hold(w, f) {
  f.addEventListener('pointerdown', e => {
    if (e.button) return; const sx = e.clientX, sy = e.clientY, t0 = w.style.transform; let on = null; w.moved = false; f.setPointerCapture(e.pointerId);
    const mv = e => { if (!w.moved && Math.hypot(e.clientX - sx, e.clientY - sy) < 8) return; w.moved = true; w.classList.add('drag'); w.style.transform = `${t0} translate(${e.clientX - sx}px,${e.clientY - sy}px) scale(.8)`; const o = document.elementsFromPoint(e.clientX, e.clientY).map(x => x.closest?.('.who')).find(x => x && x !== w); if (o !== on) { on?.classList.remove('over'); on = o; on?.classList.add('over'); } };
    const up = () => { f.removeEventListener('pointermove', mv); f.removeEventListener('pointerup', up); f.removeEventListener('pointercancel', up); w.classList.remove('drag'); on?.classList.remove('over'); w.style.transform = t0; if (on) merge(on.c.who, w.c.who); setTimeout(() => { w.moved = false; }); };
    f.addEventListener('pointermove', mv); f.addEventListener('pointerup', up); f.addEventListener('pointercancel', up);
  });
}

/* ── 찾기 ── */
let qt, qn = 0;
function clearFind() { find = null; $('q').value = ''; $('q-x').hidden = true; }
async function search(q) { const me = ++qn; if (!q.trim()) { if (find) { clearFind(); tabs(); show({ top: true }); } return; } if (!ready) { toast('사진을 다 읽으면 찾을 수 있어요'); return; } const t = setTimeout(() => { if (me === qn) strip('찾는 중', 0); }, 500); let r; try { r = await ask('search', q); } catch { r = { list: [] }; } clearTimeout(t); if (me !== qn) return; strip(null); find = { title: `“${q.trim()}”`, list: r.list }; $('q-x').hidden = false; tabs(); show({ top: true }); body('found', r); }
$('q').addEventListener('focus', () => { if (ready) ask('warm').catch(() => {}); });   // 첫 찾기를 기다리지 않게 글 모델을 미리 켠다
$('q').addEventListener('input', () => { clearTimeout(qt); qt = setTimeout(() => search($('q').value), 380); }); $('composer').addEventListener('submit', e => { e.preventDefault(); clearTimeout(qt); search($('q').value); }); $('q-x').onclick = () => { clearFind(); tabs(); show({ top: true }); };
$('q-img').onclick = () => $('q-file').click(); $('q-file').onchange = e => { const f = e.target.files[0]; e.target.value = ''; if (f) byFile(pc.pathOf(f)); };
/** 폴더 안의 사진으로 찾기 */
async function like(id, face) { const p = P.get(id), go = async f => { const r = await ask('byImage', id, f); find = { title: f == null ? '이 사진과 비슷한 순서' : '이 사람과 닮은 순서', list: r.list, faces: p.faces, face: f, src: p, go }; $('q').value = ''; $('q-x').hidden = false; tabs(); show({ top: true }); body('found', r); }; await go(face); }
/** 밖에서 끌어온 사진으로 찾기 */
async function byFile(path) {
  if (!ready) { toast('사진을 다 읽으면 찾을 수 있어요'); return; } strip('찾는 중', 0); let x; try { x = await ask('external', await pc.call('ext', path)); } catch { strip(null); toast('이 사진은 읽을 수 없어요'); return; } strip(null);
  const src = { hash: 'x', w: x.w, h: x.h, url: URL.createObjectURL(new Blob([x.thumb], { type: 'image/webp' })) }, big = x.faces.map((b, i) => [b[2] * b[3], i]).sort((a, b) => b[0] - a[0])[0];
  const go = async f => { const r = await ask('extSearch', f); find = { title: f == null ? '이 사진과 비슷한 순서' : '이 사람과 닮은 순서', list: r.list, faces: x.faces, face: f, src, go }; $('q').value = ''; $('q-x').hidden = false; tabs(); show({ top: true }); body('found', r); };
  await go(big && big[0] > .012 ? big[1] : null);
}

/* ── 크게 보기 ── */
let blob; function look(id) {
  const list = grid.cells.filter(c => c.type === 'photo').map(c => c.id), v = $('view'); let k = list.indexOf(id);
  const go = async d => { k = Math.max(0, Math.min(list.length - 1, k + d)); await draw(); }, close = () => { v.hidden = true; v.textContent = ''; removeEventListener('keydown', key, true); if (dirty) show(); }; let dirty = false;
  const key = e => { if (e.key === 'Escape') close(); else if (e.key === 'ArrowLeft') go(-1); else if (e.key === 'ArrowRight') go(1); else return; e.preventDefault(); e.stopPropagation(); };
  async function draw() {
    const p = P.get(list[k]); if (!p) return close(); const im = el('img', { src: thumb(p), alt: p.name }), box = el('div', {}, im), foot = el('div', { class: 'view-foot' });
    for (const [i, b] of (p.faces || []).entries()) if (ready) box.append(el('button', { class: 'fbox', title: '이 사람 찾기', 'aria-label': '이 사람 찾기', style: { left: b[0] * 100 + '%', top: b[1] * 100 + '%', width: b[2] * 100 + '%', height: b[3] * 100 + '%' }, onclick: () => { close(); like(p.id, i); } }));
    if (ready) foot.append(el('div', { class: 'row' }, catList().map(c => el('button', { class: 'chip', text: c.name, 'aria-pressed': String(catOf(p.id) === c.id), onclick: async () => { dirty = true; await set({ over: { ...S.over, [p.hash]: c.id } }); draw(); } }))));
    foot.append(el('div', { class: 'row' }, ready && el('button', { class: 'ghost', text: '비슷한 사진', onclick: () => { close(); like(p.id, null); } }), el('button', { class: 'ghost', text: '탐색기에서 보기', onclick: () => pc.call('show', p.id) })), el('p', { class: 'cap', text: (p.dir ? p.dir + ' · ' : '') + p.name }));
    v.replaceChildren(el('button', { class: 'round close', 'aria-label': '닫기', onclick: close }, svg(I.x)), el('div', { class: 'pic' }, box, k > 0 && el('button', { class: 'round side prev', 'aria-label': '앞 사진', onclick: () => go(-1) }, svg(I.l)), k < list.length - 1 && el('button', { class: 'round side next', 'aria-label': '다음 사진', onclick: () => go(1) }, svg(I.r))), foot); v.hidden = false;
    im.style.width = Math.min(p.w || 380, innerWidth - 140, (innerHeight - 220) * (p.w || 1) / (p.h || 1)) + 'px'; const me = p.id, big = new Image(); big.onload = () => { if (list[k] === me) im.src = big.src; };
    big.onerror = async () => { try { const b = await ask('preview', me, 1600); if (blob) URL.revokeObjectURL(blob); blob = URL.createObjectURL(new Blob([b], { type: 'image/jpeg' })); if (list[k] === me) im.src = blob; } catch { /* 작은 그림 그대로 */ } }; big.src = '/photo/' + p.id;
  }
  addEventListener('keydown', key, true); draw();
}

/* ── 설정 ── */
const WHY = '사진을 작게 줄인 사본이 인터넷으로 나가요';
function consent(first) {                                     // 켜기 전에 무엇이 어디로 가는지 먼저 알린다
  return new Promise(ok => {
    const via = S.via, end = v => { shut(); ok(v); };
    sheet(false, el('h2', { text: 'Jev 로 더 정확하게 정리할까요?' }), el('p', { text: `켜면 ${WHY}.` }),
      el('dl', { class: 'facts' }, el('dt', { text: '보내는 것' }), el('dd', { text: '긴 쪽 768픽셀로 줄인 사진. 위치·촬영 정보와 파일 이름은 빼요.' }), el('dt', { text: '안 보내는 것' }), el('dd', { text: '문서·스크린샷으로 보이는 사진, 얼굴 이름, 찾은 낱말' }),
        el('dt', { text: '어디로' }), el('dd', { text: (via === 'key' ? '' : '주르륵 중계 서버 → ') + 'OpenRouter → TypeSafe AI(해외)' }), el('dt', { text: '저장' }), el('dd', { text: '처리한 뒤 보관하지 않고 학습에도 쓰지 않는 경로로만 보내요. 아동 성착취물 검사에 걸린 경우만 예외예요.' }), el('dt', { text: '비용' }), el('dd', { text: via === 'key' ? '1,000장에 약 0.04~0.08달러(내 OpenRouter 계정)' : '무료. 하루에 쓸 수 있는 양이 정해져 있어요.' })),
      el('p', { class: 'dim', text: '켜지 않아도 모든 기능이 컴퓨터 안에서 돌아가요. 설정에서 언제든 끌 수 있어요.' }), el('button', { class: 'ghost', text: '개인정보 안내 읽기', style: { justifySelf: 'start', marginLeft: '-12px' }, onclick: () => pc.call('privacy') }),
      el('div', { class: 'row' }, el('button', { class: 'btn btn-2', text: first ? '컴퓨터 안에서만' : '켜지 않기', onclick: () => end(false) }), el('button', { class: 'btn btn-2', text: '동의하고 켜기', id: 'agree', onclick: () => end(true) })));
  });
}
async function jevOn(v, first) { if (v && !await consent(first)) { await set({ jev: { ...S.jev, on: false, seen: 1 } }); return false; } await set({ jev: { ...S.jev, on: v, seen: 1, agreed: v ? Date.now() : S.jev?.agreed } }); if (root && ready) { if (v) { R = await ask('jev'); strip(null); show(); } } return true; }
async function settings() {
  S = { ...S, ...await pc.call('get') }; const cats = (S.cats?.length ? S.cats : CATS).map(c => ({ id: c.id, name: c.name, words: c.words || '' })), ul = el('ul', { class: 'catl' }); let touched = false;
  const row = c => el('li', CATS.some(d => d.id === c.id) ? { class: 'std' } : {}, el('input', { class: 'field', value: c.name, 'aria-label': '폴더 이름', maxlength: 20, oninput: e => { c.name = e.target.value; touched = true; } }), !CATS.some(d => d.id === c.id) && el('input', { class: 'field', value: c.words, placeholder: '어떤 사진인지 (예: 캠핑, 텐트)', 'aria-label': '어떤 사진인지', maxlength: 80, oninput: e => { c.words = e.target.value; touched = true; } }), el('button', { class: 'round', 'aria-label': '빼기', onclick: () => { cats.splice(cats.indexOf(c), 1); touched = true; list(); } }, svg(I.x)));
  const list = () => ul.replaceChildren(...cats.map(row)); list();
  const key = el('input', { class: 'field', type: 'password', placeholder: S.hasKey ? '저장됨' : 'sk-or-…', autocomplete: 'off', 'aria-label': 'OpenRouter 키' }), kb = el('button', { class: 'btn btn-2 btn-sm', text: S.hasKey ? '지우기' : '저장', onclick: async () => { if (S.hasKey && !key.value) { await pc.call('key', null); if (!S.relay) await set({ jev: { ...S.jev, on: false } }); return settings(); } kb.disabled = true; const r = await pc.call('key', key.value); kb.disabled = false; key.value = ''; if (r === 'ok') { toast('키를 이 컴퓨터에 암호화해 저장했어요'); settings(); } else toast({ bad: '키가 맞지 않아요', nosafe: '이 컴퓨터에서는 안전하게 저장할 수 없어 저장하지 않았어요', net: '인터넷이 안 돼 확인하지 못했어요' }[r]); } });
  const can = !!S.via, use = S.use, h = (await pc.call('history')).slice(0, 8);
  const close = async () => { shut(); if (touched) { const c = cats.map(c => ({ ...c, name: c.name.trim(), words: c.words.trim() })).filter(c => c.name); await set({ cats: c.length ? c : null }); if (root && ready) { strip('다시 나누는 중', 0); R = await ask(S.jev?.on ? 'jev' : 'compute'); strip(null); show(); } } };
  sheet(true, el('div', { class: 'line' }, el('h2', { text: '설정' }), el('button', { class: 'round', 'aria-label': '닫기', id: 'set-x', onclick: close }, svg(I.x))),
    el('div', { class: 'line' }, el('div', {}, el('h3', { text: 'Jev 로 더 정확하게' }), el('p', { class: 'dim', text: can ? `${WHY}. 끄면 모두 컴퓨터 안에서 해요.` : '지금은 연결할 곳이 없어 모두 컴퓨터 안에서 해요.' }), use?.cost ? el('p', { class: 'dim', text: `지금까지 ${N(use.n)}장, ${use.cost.toFixed(3)}달러` }) : null), sw(S.jev?.on && can, v => (can ? jevOn(v) : (toast('아래 「내 OpenRouter 키」를 먼저 넣어 주세요'), false)), 'Jev 쓰기')),
    el('details', S.hasKey ? { open: true } : {}, el('summary', { text: '고급: 내 OpenRouter 키' }), el('div', { class: 'line' }, key, kb)), el('hr'),
    el('div', { class: 'line' }, el('h3', { text: '목적별 폴더' }), el('div', { class: 'row' }, el('button', { class: 'ghost', text: '처음대로', onclick: () => { cats.splice(0, 99, ...CATS.map(c => ({ id: c.id, name: c.name, words: '' }))); touched = true; list(); } }), el('button', { class: 'btn btn-2 btn-sm', text: '추가', onclick: () => { if (cats.length >= 20) return; cats.push({ id: 'c' + Date.now().toString(36), name: '', words: '' }); touched = true; list(); ul.lastChild.firstChild.focus(); } }))), ul,
    h.length ? [el('hr'), el('h3', { text: '정리 기록' }), el('ul', { class: 'hist' }, h.map(j => el('li', {}, el('span', {}, `${N(j.undone ? j.n : j.done)}장 ${j.mode === 'move' ? '옮김' : '복사'} `, el('span', { class: 'dim', text: new Date(j.t).toLocaleString('ko-KR', { month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' }) })), j.undone ? el('span', { class: 'dim', text: '되돌림' }) : el('button', { class: 'btn btn-2 btn-sm', text: '되돌리기', onclick: async () => { shut(); flow?.hide(); flow = null; await undo(j.id); } }))))] : null, el('hr'),
    el('div', { class: 'row l', style: { marginLeft: '-12px' } }, el('button', { class: 'ghost', text: '개인정보 안내', onclick: () => pc.call('privacy') }), el('button', { class: 'ghost', text: '라이선스', onclick: () => pc.call('licenses') }), el('button', { class: 'ghost', text: '분석 결과 비우기', onclick: async () => { await pc.call('clear-cache'); toast('비웠어요. 사진은 그대로예요'); shut(); if (root) open(root.root); } }), el('span', { class: 'dim', text: `주르륵 ${S.version}`, style: { alignSelf: 'center' } })));
  $('shade').onclick = e => { if (e.target === $('shade')) close(); };
}

/* ── 시작 ── */
for (const id of ['top', 'strip', 'composer']) glass($(id));
$('home').onclick = async () => { if (document.body.classList.contains('is-empty')) return; home(); }; $('gear').onclick = () => { if (!busy) settings(); };
$('pick').onclick = async () => open(await pc.call('pick'));
let depth = 0; const hasFile = e => [...(e.dataTransfer?.types || [])].includes('Files');
addEventListener('dragenter', e => { if (!hasFile(e) || busy) return; depth++; document.body.classList.add('is-drop'); $('droph').hidden = false; }); addEventListener('dragleave', () => { if (--depth <= 0) { depth = 0; document.body.classList.remove('is-drop'); $('droph').hidden = true; } }); addEventListener('dragover', e => { e.preventDefault(); if (e.dataTransfer) e.dataTransfer.dropEffect = busy ? 'none' : 'copy'; });
addEventListener('drop', e => { e.preventDefault(); depth = 0; document.body.classList.remove('is-drop'); $('droph').hidden = true; if (busy) return; const it = [...e.dataTransfer.items].filter(i => i.kind === 'file'), f = it[0]?.getAsFile(), dir = it[0]?.webkitGetAsEntry?.()?.isDirectory; if (!f) return; const p = pc.pathOf(f); if (!p) return; if (dir || !root || it.length > 1) open(p); else byFile(p); });
addEventListener('keydown', e => { if (e.key === 'Escape' && !$('shade').hidden) $('set-x') ? $('set-x').click() : ($('sheet').querySelector('.row .btn-2') || $('sheet').querySelector('button'))?.click(); if ((e.ctrlKey || e.metaKey) && e.key === 'f' && root) { e.preventDefault(); $('q').focus(); } });
S = await pc.call('get'); recent(); body('home');
if (S.via === 'relay' && !S.jev?.seen) jevOn(true, true);
pc.call('update').then(u => { if (u) $('recent').after(el('button', { class: 'chip', text: `새 버전 ${u.version} 받기`, onclick: () => pc.call('open-update') })); });
if (S.test) window.__pt = ({ open, byFile, like, ask, state: () => ({ view, R, find, root, P, order }) });
