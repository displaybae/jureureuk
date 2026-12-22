// 주르륵 중계 서버. 받는 사람이 키 없이 Jev 를 쓰게 해 준다. 외부 라이브러리 없음(Node 22 이상).
// - 모델·질문은 여기에 고정. 앱은 축소 사진과 작업 종류(look/best)만 보낸다. 다른 용도로 쓸 수 없다.
// - 사진은 메모리에서만 다루고 저장·기록하지 않는다. 남기는 것은 날짜별 장수·비용 합계뿐.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { ENDPOINT, PRESET, MAX_IMAGES, lookBody, bestBody, readLook, readBest, usageOf } from './jevtasks.js';
import { jpegInfo } from './jpeg.js';

const num = (v, d) => (v === undefined || v === '' || !Number.isFinite(+v) ? d : +v);
export function settings(e = process.env) {
  return {
    key: e.OPENROUTER_API_KEY_PHOTO || '',                   // 이 앱 전용 키
    secret: e.TOKEN_SECRET || '', admin: e.ADMIN_SECRET || '',
    endpoint: e.UPSTREAM_URL || ENDPOINT, port: num(e.PORT, 8787), dir: e.DATA_DIR || './data', realIp: e.TRUST_REAL_IP === '1',
    totalUsd: num(e.TOTAL_USD, 6.5), dayUsd: num(e.DAY_USD, 0.7),
    instDay: num(e.INSTALL_DAY, 2000), instMonth: num(e.INSTALL_MONTH, 6000),
    ipDay: num(e.IP_DAY, 6000), ipTokens: num(e.IP_TOKENS_DAY, 5), allTokens: num(e.TOKENS_DAY, 1000), ipMinute: num(e.IP_MINUTE, 400),
    maxImage: num(e.MAX_IMAGE_KB, 500) * 1024, inflight: num(e.MAX_INFLIGHT, 48), timeout: num(e.TIMEOUT_MS, 25000),
    usdPerM: num(e.USD_PER_MTOK, 0.042),                     // 미리 잡아 두는 비용 계산용(할인 전 정가)
  };
}
const day = () => new Date().toISOString().slice(0, 10);

/** 합계 저장: 바꿀 때마다 새 파일에 쓰고 바꿔치기해서, 꺼져도 누적이 이어진다. */
class Ledger {
  constructor(dir) { this.f = path.join(dir, 'usage.json'); fs.mkdirSync(dir, { recursive: true }); this.d = { usd: 0, photos: 0, days: {}, inst: {} }; if (fs.existsSync(this.f)) this.d = { ...this.d, ...JSON.parse(fs.readFileSync(this.f, 'utf8')) }; this.hold = 0; }
  today() { return this.d.days[day()] ||= { usd: 0, photos: 0, calls: 0, tokens: 0 }; }
  inst(id) { const m = day().slice(0, 7), t = day(), i = this.d.inst[id] ||= { m, mn: 0, t, tn: 0 }; if (i.m !== m) { i.m = m; i.mn = 0; } if (i.t !== t) { i.t = t; i.tn = 0; } return i; }
  save() { if (this.q) return; this.q = setTimeout(() => { this.q = null; this.flush(); }, 500); }
  flush() {
    const m = day().slice(0, 7); for (const k in this.d.inst) if (this.d.inst[k].m !== m) delete this.d.inst[k];
    const t = this.f + '.tmp', h = fs.openSync(t, 'w'); fs.writeSync(h, JSON.stringify(this.d)); fs.fsyncSync(h); fs.closeSync(h); fs.renameSync(t, this.f);
  }
}

export function createServer(S = settings()) {
  if (!S.key || S.secret.length < 24) throw new Error('OPENROUTER_API_KEY_PHOTO 와 TOKEN_SECRET(24자 이상)이 필요합니다');
  const L = new Ledger(S.dir), ips = new Map(); let ipDay = day(), salt = crypto.randomBytes(16), live = 0;
  const mac = s => crypto.createHmac('sha256', S.secret).update(s).digest('base64url').slice(0, 27);
  const same = (a, b) => { const x = crypto.createHash('sha256').update(String(a)).digest(), y = crypto.createHash('sha256').update(String(b)).digest(); return crypto.timingSafeEqual(x, y); };
  const mint = () => { const id = crypto.randomBytes(12).toString('base64url'); return `${id}.${mac(id)}`; };
  const who = req => { const m = /^Bearer ([\w-]{16})\.([\w-]{27})$/.exec(req.headers.authorization || ''); return m && same(mac(m[1]), m[2]) ? m[1] : null; };
  const ipOf = req => {                                       // 주소 자체는 두지 않고, 날마다 바뀌는 값으로 뒤섞은 것만 메모리에 둔다
    if (ipDay !== day()) { ips.clear(); ipDay = day(); salt = crypto.randomBytes(16); }
    let a = (S.realIp && req.headers['x-real-ip']) || req.socket.remoteAddress || ''; if (a.includes(':') && !a.startsWith('::ffff:')) a = a.split(':').slice(0, 4).join(':');
    const k = crypto.createHmac('sha256', salt).update(String(a)).digest('base64url').slice(0, 16); let r = ips.get(k); if (!r) { if (ips.size > 200000) ips.clear(); ips.set(k, r = { n: 0, t: 0, m: 0, mn: 0 }); }
    const now = Date.now() / 60000 | 0; if (r.m !== now) { r.m = now; r.mn = 0; } r.mn++; return r;
  };
  const send = (res, code, o, h = {}) => { const b = JSON.stringify(o); res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...h }); res.end(b); };
  const bad = (code, error) => Object.assign(new Error(error), { code, error });
  const body = (req, max) => new Promise((ok, no) => {
    if (!/^application\/json\b/.test(req.headers['content-type'] || '')) return no(bad(415, 'type'));
    if (+req.headers['content-length'] > max) return no(bad(413, 'size'));
    let n = 0; const c = []; req.on('data', d => { n += d.length; if (n > max) { no(bad(413, 'size')); req.destroy(); } else c.push(d); });
    req.on('end', () => { try { const o = JSON.parse(Buffer.concat(c)); if (!o || typeof o !== 'object' || Array.isArray(o)) throw 0; ok(o); } catch { no(bad(400, 'json')); } }); req.on('error', () => no(bad(400, 'read')));
  });
  const only = (o, keys) => { for (const k in o) if (!keys.includes(k)) throw bad(400, 'field'); };   // 모델·질문 같은 다른 항목이 섞이면 거절
  const photo = b => {
    if (typeof b !== 'string' || b.length > S.maxImage * 1.4 || !/^[A-Za-z0-9+/]+={0,2}$/.test(b)) throw bad(400, 'image');
    const u = Buffer.from(b, 'base64'); if (u.length > S.maxImage) throw bad(413, 'size');
    const i = jpegInfo(u); if (!i) throw bad(400, 'image'); if (i.exif) throw bad(400, 'exif');
    if (Math.min(i.w, i.h) < 256 || Math.max(i.w, i.h) > 1024) throw bad(400, 'dims'); return i;
  };

  async function task(kind, req, res) {
    const id = who(req); if (!id) throw bad(401, 'token');
    const ip = ipOf(req); if (ip.mn > S.ipMinute) throw bad(429, 'fast');
    const o = await body(req, kind === 'look' ? S.maxImage * 1.4 + 2000 : S.maxImage * 1.4 * MAX_IMAGES + 2000);
    let list, up;
    if (kind === 'look') {
      only(o, ['image', 'albums']); if (!Array.isArray(o.albums) || o.albums.length < 1 || o.albums.length > 20 || !o.albums.every(k => typeof k === 'string' && Object.hasOwn(PRESET, k))) throw bad(400, 'albums');
      list = [o.image]; const cr = Object.fromEntries([...new Set([...o.albums, 'etc'])].map(k => [k, PRESET[k]])); up = () => lookBody(o.image, cr);
    } else { only(o, ['images']); if (!Array.isArray(o.images) || o.images.length < 2 || o.images.length > MAX_IMAGES) throw bad(400, 'images'); list = o.images; up = () => bestBody(o.images); }
    const info = list.map(photo), n = list.length, I = L.inst(id), T = L.today();
    if (I.tn + n > S.instDay || I.mn + n > S.instMonth || ip.n + n > S.ipDay) throw bad(429, 'limit');
    const est = (info.reduce((a, i) => a + i.w * i.h / 384, 0) + 900) * S.usdPerM / 1e6 * 1.3;   // 실측: 사진 토큰 ≈ 가로×세로÷384. 어긋남을 생각해 30% 넉넉히
    if (L.d.usd + L.hold + est > S.totalUsd || T.usd + L.hold + est > S.dayUsd) throw bad(429, 'budget');
    if (live >= S.inflight) throw bad(503, 'busy');
    I.tn += n; I.mn += n; ip.n += n; L.hold += est; live++;                                   // 묻기 전에 먼저 잡아 둔다(동시에 몰려도 상한을 넘지 않게)
    let cost = 0, tokens = 0;
    try {
      let r; try { r = await fetch(S.endpoint, { method: 'POST', headers: { Authorization: 'Bearer ' + S.key, 'Content-Type': 'application/json' }, body: JSON.stringify(up()), signal: AbortSignal.timeout(S.timeout), redirect: 'error' }); }
      catch { cost = est; throw bad(502, 'upstream'); }                                       // 답을 못 받으면 돈이 나갔을 수 있으니 쓴 것으로 센다
      if (!r.ok) { await r.arrayBuffer().catch(() => {}); if (r.status === 402 || r.status === 401 || r.status === 403) throw bad(429, 'budget'); throw bad(502, 'upstream'); }
      const j = await r.json(), u = usageOf(j); tokens = u.tokens; cost = u.cost || tokens * S.usdPerM / 1e6 || est;
      send(res, 200, kind === 'look' ? readLook(j) : readBest(j));
    } catch (e) { if (!e.error) throw bad(502, 'upstream'); if (!cost) { I.tn -= n; I.mn -= n; ip.n -= n; } throw e; }
    finally { live--; L.hold = Math.max(0, L.hold - est); if (cost) { L.d.usd += cost; L.d.photos += n; T.usd += cost; T.photos += n; T.calls++; T.tokens += tokens; L.save(); } }
  }

  const srv = http.createServer(async (req, res) => {
    try {
      const p = (req.url || '').split('?')[0];
      if (req.method === 'GET' && p === '/health') return send(res, 200, { ok: true });
      if (req.method === 'GET' && p === '/admin/status') {
        if (S.admin.length < 16 || !same((req.headers.authorization || '').replace(/^Bearer /, ''), S.admin)) throw bad(404, 'none');
        const T = L.today(); return send(res, 200, { 남은금액_달러: +(S.totalUsd - L.d.usd).toFixed(5), 쓴금액_달러: +L.d.usd.toFixed(5), 상한_달러: S.totalUsd, 오늘_달러: +T.usd.toFixed(4), 하루상한_달러: S.dayUsd, 오늘_장수: T.photos, 전체_장수: L.d.photos, 이번달_설치수: Object.keys(L.d.inst).length, 최근: Object.fromEntries(Object.entries(L.d.days).slice(-14)) });
      }
      if (req.method === 'POST' && p === '/v1/token') {
        const ip = ipOf(req); if (ip.mn > S.ipMinute) throw bad(429, 'fast'); const o = await body(req, 500); if (o.app !== 'photo-tidy') throw bad(400, 'app');
        const T = L.today(); if (ip.t >= S.ipTokens || (T.tokensIssued || 0) >= S.allTokens) throw bad(429, 'limit'); ip.t++; T.tokensIssued = (T.tokensIssued || 0) + 1; L.save(); return send(res, 200, { token: mint() });
      }
      if (req.method === 'POST' && p === '/v1/look') return await task('look', req, res);
      if (req.method === 'POST' && p === '/v1/best') return await task('best', req, res);
      throw bad(404, 'none');
    } catch (e) { if (!res.headersSent) send(res, e.code >= 400 && e.code < 600 ? e.code : 500, { error: e.error || 'server' }, req.complete ? {} : { Connection: 'close' }); }
  });
  srv.headersTimeout = 10000; srv.requestTimeout = 30000; srv.keepAliveTimeout = 15000; srv.maxConnections = 2000; srv.ledger = L;
  srv.on('close', () => { clearTimeout(L.q); L.flush(); });
  return srv;
}

if (process.argv[1] && import.meta.filename === fs.realpathSync(process.argv[1])) {
  const S = settings(), srv = createServer(S).listen(S.port, () => console.log('중계 서버 시작', S.port));
  for (const s of ['SIGTERM', 'SIGINT']) process.on(s, () => { srv.ledger.flush(); srv.close(() => process.exit(0)); setTimeout(() => process.exit(0), 5000).unref(); });
}
