// 파일 옮기기. 하려는 일을 먼저 적고(디스크에 확정) 그다음 옮긴다. 덮어쓰지 않고, 중간에 꺼져도 이어서 하거나 되돌린다.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { pipeline } from 'node:stream/promises';

const P = fs.promises;
const exists = async f => { try { return await P.lstat(f); } catch { return null; } };
const sha = async f => { const h = crypto.createHash('sha256'); await pipeline(fs.createReadStream(f), h); return h.digest('hex'); };
export const io = { rename: P.rename };                        // 시험에서 다른 드라이브 상황을 만들 때 바꿔 끼운다

/** 백신·탐색기가 잠깐 붙잡고 있으면 조금 기다렸다 다시 한다(윈도우에서 흔함) */
const again = async fn => { for (let i = 0; ; i++) try { return await fn(); } catch (e) { if (i >= 5 || !['EPERM', 'EACCES', 'EBUSY'].includes(e.code)) throw e; await new Promise(r => setTimeout(r, 60 * 2 ** i)); } };

export function safeName(s) {
  let n = String(s ?? '').normalize('NFC').replace(/[<>:"/\\|?*\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60).replace(/[. ]+$/, '');
  if (/^(con|prn|aux|nul|com\d|lpt\d)(\..*)?$/i.test(n)) n = '_' + n;
  return n || '이름 없음';
}

/** 비어 있는 이름을 하나 차지한다(0바이트로 먼저 만들어, 있는 파일을 덮어쓸 일이 없게 한다). */
export async function reserve(dir, name) {
  const e = path.extname(name), b = name.slice(0, name.length - e.length);
  for (let i = 1; i < 10000; i++) {
    const f = path.join(dir, i === 1 ? name : `${b} (${i})${e}`);
    try { await (await P.open(f, 'wx')).close(); return f; } catch (x) { if (x.code !== 'EEXIST') throw x; }
  }
  throw new Error('NAME');
}

async function copyOver(from, to) {                            // to 는 우리가 차지한 0바이트 파일
  const st = await P.stat(from), tmp = to + '.part~';
  try {
    await again(() => P.copyFile(from, tmp));
    try { await P.utimes(tmp, st.atime, st.mtime); const h = await P.open(tmp, 'r+'); await h.sync(); await h.close(); } catch { /* 읽기 전용 사진은 날짜·확정을 건너뛴다. 내용은 아래에서 확인 */ }
    if (await sha(from) !== await sha(tmp)) throw new Error('VERIFY');
    await again(() => P.rename(tmp, to));
  } catch (e) { await P.rm(tmp, { force: true }); throw e; }
}
async function moveOver(from, to) {
  try { await again(() => io.rename(from, to)); } catch (e) {
    if (e.code !== 'EXDEV') throw e;
    await copyOver(from, to); await again(() => P.unlink(from));
  }
}
const dropEmpty = async f => { const s = await exists(f); if (s && s.size === 0) await P.unlink(f); };

export class Organizer {
  constructor(dir, trash) { this.dir = dir; this.trash = trash; fs.mkdirSync(dir, { recursive: true }); }
  file(id) { if (!/^[\w-]+$/.test(id)) throw new Error('ID'); return path.join(this.dir, id + '.jsonl'); }

  read(id) {
    const j = { id, ops: [], dirs: [] };
    for (const l of fs.readFileSync(this.file(id), 'utf8').split('\n')) {
      let o; try { o = JSON.parse(l); } catch { continue; }
      if (o.head) Object.assign(j, o.head);
      else if (o.p != null) j.ops[o.p] = { i: o.p, from: o.from, folder: o.folder, pid: o.pid, size: o.size };
      else if (o.mk) j.dirs.push(o.mk);
      else if (o.b != null) { j.ops[o.b].to = o.to; j.ops[o.b].s = 'b'; }
      else if (o.d != null) j.ops[o.d].s = 'd';
      else if (o.f != null) { j.ops[o.f].s = 'f'; j.ops[o.f].err = o.err; }
      else if (o.u != null) { j.ops[o.u].back = o.to; j.ops[o.u].s = 'u'; }
      else if (o.v != null) j.ops[o.v].s = 'v';
      else if (o.end) j.end = true;
      else if (o.undo) j.undo = true;
      else if (o.undone) j.undone = true;
    }
    return j;
  }
  list() {
    return fs.readdirSync(this.dir).filter(f => f.endsWith('.jsonl')).sort().reverse()
      .map(f => { try { return this.read(f.slice(0, -6)); } catch { return null; } }).filter(j => j?.mode);
  }
  async open(id) {
    const f = this.file(id); let nl = '';
    try { const t = fs.readFileSync(f, 'utf8'); if (t && !t.endsWith('\n')) nl = '\n'; } catch { /* 새 기록 */ }
    const h = await P.open(f, 'a'); if (nl) await h.appendFile(nl);
    return { put: (...o) => h.appendFile(o.map(x => JSON.stringify(x) + '\n').join('')), sync: () => h.sync(), close: () => h.close() };
  }

  /** items: [{pid, from, folder, size}] */
  async start({ mode, dest, root, by }, items, on) {
    const id = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14) + '-' + crypto.randomBytes(3).toString('hex');
    const w = await this.open(id);
    await w.put({ head: { mode, dest, root, by, n: items.length, t: Date.now() } }, ...items.map((x, p) => ({ p, from: x.from, folder: safeName(x.folder), pid: x.pid, size: x.size })));
    await w.sync(); await w.close();
    return this.run(id, on);
  }

  /** 남은 일을 한다(새로 시작·이어서 하기 공통) */
  async run(id, on = () => {}) {
    const j = this.read(id), w = await this.open(id); let ok = 0, bad = 0; this.stop = false;
    const ready = new Set(j.dirs);
    const mk = async d => {
      if (ready.has(d)) { await P.mkdir(d, { recursive: true }); return; }
      if (!await exists(d)) { const up = path.dirname(d); if (up !== d) await mk(up); await w.put({ mk: d }); await w.sync(); await P.mkdir(d, { recursive: true }); }
      ready.add(d);
    };
    const fail = async (o, e) => { bad++; const err = e.code || e.message; await w.put({ f: o.i, err }); on({ pid: o.pid, err }); };
    try {
      for (const o of j.ops) if (o.s === 'b') await this.settle(o, j, w);          // 지난번에 하다 만 것부터 확인
      const todo = j.ops.filter(o => !o.s || o.s === 'r'), B = 16;
      for (let k = 0; k < todo.length && !this.stop; k += B) {
        const batch = [];
        for (const o of todo.slice(k, k + B)) {
          try {
            if (!await exists(o.from)) throw new Error('GONE');
            const dir = path.join(j.dest, o.folder);
            if (path.dirname(o.from) === dir) { await w.put({ f: o.i, err: 'SAME' }); on({ pid: o.pid, skip: true }); continue; }
            await mk(dir);
            o.to = await reserve(dir, path.basename(o.from)); batch.push(o);
          } catch (e) { await fail(o, e); }
        }
        await w.put(...batch.map(o => ({ b: o.i, to: o.to }))); await w.sync();
        for (const o of batch) {
          try {
            await (j.mode === 'copy' ? copyOver : moveOver)(o.from, o.to);
            await w.put({ d: o.i }); ok++; on({ pid: o.pid, was: o.from, to: o.to, folder: o.folder, mode: j.mode });
          } catch (e) { if (await exists(o.from)) await dropEmpty(o.to); await fail(o, e); }
        }
      }
      if (!this.stop || this.stop === 'user') await w.put({ end: true });      // 창을 닫아 멈춘 것만 「이어서 하기」를 묻는다
      await w.sync();
    } finally { await w.close(); }
    return { id, ok, bad, stopped: !!this.stop };
  }

  /** 「하려고 했다」만 적히고 끝이 안 적힌 것: 실제 파일을 보고 어느 쪽인지 정한다. 지우는 것은 우리가 만든 0바이트·임시 파일과, 똑같은 사본이 확인된 원본뿐. */
  async settle(o, j, w) {
    await P.rm(o.to + '.part~', { force: true });
    const a = await exists(o.from), b = await exists(o.to), done = async () => { o.s = 'd'; await w.put({ d: o.i }); };
    if (a && b && b.size === 0 && a.size > 0) { await P.unlink(o.to); o.s = 'r'; }
    else if (a && b) {
      if (await sha(o.from) !== await sha(o.to)) o.s = 'r';
      else { if (j.mode !== 'copy') await P.unlink(o.from); await done(); }
    } else if (b) await done(); else o.s = 'r';
  }

  async undo(id, on = () => {}) {
    const j = this.read(id), w = await this.open(id); let ok = 0; const lost = [], renamed = [];
    try {
      await w.put({ undo: true }); await w.sync();
      for (const o of j.ops) if (o.s === 'b') await this.settle(o, j, w);
      for (const o of j.ops) if (o.s === 'u') {                                    // 되돌리다 꺼진 것
        await P.rm(o.back + '.part~', { force: true });
        const a = await exists(o.back), b = await exists(o.to);
        if (a && b && a.size === 0 && b.size > 0) { await P.unlink(o.back); o.s = 'd'; }
        else if (a && b && await sha(o.back) === await sha(o.to)) { await P.unlink(o.to); o.s = 'v'; }
        else o.s = a && !b ? 'v' : 'd';
        if (o.s === 'v') { ok++; await w.put({ v: o.i }); }
      }
      for (const o of j.ops.filter(x => x.s === 'd').reverse()) {
        const st = await exists(o.to);
        if (!st) { lost.push(o.to); await w.put({ v: o.i }); continue; }            // 그 사이 사용자가 옮기거나 지운 것
        try {
          if (j.mode === 'copy') {                                                 // 원본이 그대로 있을 때만 복사본을 휴지통으로
            const src = await exists(o.from);
            if (!src || src.size !== st.size || await sha(o.from) !== await sha(o.to)) { lost.push(o.to); await w.put({ v: o.i }); continue; }
            await this.trash(o.to); on({ pid: o.pid, folder: o.folder });
          } else {
            await P.mkdir(path.dirname(o.from), { recursive: true });
            const back = await reserve(path.dirname(o.from), path.basename(o.from));
            await w.put({ u: o.i, to: back }); await w.sync();
            try { await moveOver(o.to, back); } catch (e) { if (await exists(o.to)) await dropEmpty(back); throw e; }
            if (back !== o.from) renamed.push(back);
            on({ pid: o.pid, was: o.to, to: back, folder: o.folder });
          }
          await w.put({ v: o.i }); ok++;
        } catch { lost.push(o.to); }
      }
      for (const d of j.dirs.slice().reverse()) await P.rmdir(d).catch(() => {});   // 우리가 만든, 비어 있는 폴더만
      await w.put({ undone: true }); await w.sync();
    } finally { await w.close(); }
    return { ok, lost, renamed };
  }
}
