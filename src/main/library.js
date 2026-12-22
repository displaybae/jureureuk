// 폴더 읽기와 분석 결과 보관. 원본은 읽기만 한다.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const EXT = new Set(['.jpg', '.jpeg', '.jfif', '.png', '.webp', '.heic', '.heif', '.bmp', '.gif', '.avif']);
const SKIP = new Set(['$recycle.bin', 'system volume information', 'node_modules', '@eadir', '.git']);
const VER = 3;                                               // 분석 방식이 바뀌면 올린다(옛 결과를 다시 계산)

export class Library {
  constructor(dir) {
    this.dir = dir; this.thumbs = path.join(dir, 'thumbs');
    this.photos = new Map(); this.next = 1; this.root = null;
    this.files = new Map(); this.recs = new Map(); this.load();
  }
  load() {
    fs.mkdirSync(this.thumbs, { recursive: true });
    const f = path.join(this.dir, 'index.jsonl'); let lines = 0, tail = true;
    try {
      const txt = fs.readFileSync(f, 'utf8'); tail = !txt || txt.endsWith('\n');
      for (const l of txt.split('\n')) {
        if (!l) continue; lines++;
        try { const o = JSON.parse(l); if (o.k) this.files.set(o.k, o.h); else if (o.r?.ver === VER) this.recs.set(o.h, o.r); } catch { /* 쓰다 만 줄은 버린다 */ }
      }
    } catch { /* 처음 실행 */ }
    if (lines > 200 && lines > 2 * (this.files.size + this.recs.size)) {
      const t = f + '.new', o = fs.openSync(t, 'w');
      for (const [k, h] of this.files) fs.writeSync(o, JSON.stringify({ k, h }) + '\n');
      for (const [h, r] of this.recs) fs.writeSync(o, JSON.stringify({ h, r }) + '\n');
      fs.fsyncSync(o); fs.closeSync(o); fs.renameSync(t, f); tail = true;
    }
    const fd = fs.openSync(f, 'a'); this.log = { write: l => { try { fs.writeSync(fd, l); } catch { /* 디스크가 가득 차도 분석은 계속(저장만 못 함) */ } }, end: () => fs.closeSync(fd) };
    if (!tail) this.log.write('\n');
  }
  async scan(root, onCount = () => {}) {
    const st = await fs.promises.stat(root); if (!st.isDirectory()) throw new Error('NOT_DIR');
    this.root = root; this.photos.clear(); const errs = []; let last = 0;
    const walk = async dir => {
      let list; try { list = await fs.promises.readdir(dir, { withFileTypes: true }); } catch { errs.push(dir); return; }
      list.sort((a, b) => a.name.localeCompare(b.name, 'ko', { numeric: true }));
      for (const d of list) {
        const p = path.join(dir, d.name), low = d.name.toLowerCase();
        if (d.isSymbolicLink() || low.startsWith('._')) continue;
        if (d.isDirectory()) { if (!SKIP.has(low) && !d.name.startsWith('.')) await walk(p); continue; }
        if (!EXT.has(path.extname(low))) continue;
        try { const s = await fs.promises.stat(p); if (s.size > 100) this.add(p, s); } catch { errs.push(p); }
        if (this.photos.size - last >= 50) { last = this.photos.size; onCount(last); }
      }
    };
    await walk(root); return errs;
  }
  static key(p, size, mtime) { return `${p}|${size}|${Math.floor(mtime)}`; }
  add(p, s) { const id = this.next++; this.photos.set(id, { id, path: p, name: path.basename(p), size: s.size, mtime: s.mtimeMs, hash: this.files.get(Library.key(p, s.size, s.mtimeMs)) }); return id; }
  view(id) { const p = this.photos.get(id); return { id, name: p.name, dir: path.relative(this.root, path.dirname(p.path)), size: p.size, mtime: p.mtime, hash: p.hash, rec: p.hash ? this.recs.get(p.hash) : undefined }; }
  async read(id) {
    const p = this.photos.get(id), buf = await fs.promises.readFile(p.path);
    p.hash = crypto.createHash('sha1').update(buf).digest('hex'); return buf;
  }
  /** 폴더를 옮기거나 이름을 바꿨어도 내용이 같은 사진이면 전에 본 결과를 쓴다 */
  async known(id) { const p = this.photos.get(id); if (!p || !this.recs.size) return null; await this.read(id); const r = this.recs.get(p.hash); if (!r || !r.bad && !fs.existsSync(this.thumb(p.hash))) return null; this.remember(p); return { rec: r, hash: p.hash }; }
  save(id, rec, thumb) {
    const p = this.photos.get(id); if (!p?.hash) return; rec.ver = VER;
    if (thumb) { const f = this.thumb(p.hash); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, Buffer.from(thumb)); }
    this.recs.set(p.hash, rec); this.log.write(JSON.stringify({ h: p.hash, r: rec }) + '\n'); this.remember(p);
  }
  patch(id, part) { const p = this.photos.get(id), r = p && this.recs.get(p.hash); if (!r) return; Object.assign(r, part); this.log.write(JSON.stringify({ h: p.hash, r }) + '\n'); }
  remember(p) { const k = Library.key(p.path, p.size, p.mtime); if (this.files.get(k) !== p.hash) { this.files.set(k, p.hash); this.log.write(JSON.stringify({ k, h: p.hash }) + '\n'); } }
  thumb(hash) { return path.join(this.thumbs, hash.slice(0, 2), hash + '.webp'); }
  hasThumb(id) { const p = this.photos.get(id); return !!p?.hash && fs.existsSync(this.thumb(p.hash)); }
  moved(id, to) { const p = this.photos.get(id); if (!p) return; p.path = to; p.name = path.basename(to); try { p.mtime = fs.statSync(to).mtimeMs; } catch { /* 이미 옮겨짐 */ } if (p.hash) this.remember(p); }
  /** 분석 캐시만 비운다. 사진은 건드리지 않는다. */
  clear() { this.log.end(); fs.rmSync(path.join(this.dir, 'index.jsonl'), { force: true }); fs.rmSync(this.thumbs, { recursive: true, force: true }); this.files.clear(); this.recs.clear(); this.load(); }
}
