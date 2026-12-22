// Jev 연결. 켜지 않으면 아무것도 보내지 않는다. 길은 둘: 내 키가 있으면 OpenRouter 로 바로, 없으면 중계 서버로.
import { ENDPOINT, PRESET, MAX_IMAGES, lookBody, bestBody, readLook, readBest, usageOf } from '../shared/jevtasks.js';
const wait = ms => new Promise(r => setTimeout(r, ms));

export class Jev {
  /** opt: {relay, getKey, getToken, setToken, version, onUse, endpoint?} */
  constructor(opt) { Object.assign(this, opt); this.endpoint ||= ENDPOINT; this.offUntil = 0; this.why = ''; }
  get via() { return this.getKey() ? 'key' : this.relay ? 'relay' : null; }
  reset() { this.offUntil = 0; this.why = ''; }
  pause(ms, why) { this.offUntil = Date.now() + ms; this.why = why; }
  usable() { return !!this.via && Date.now() >= this.offUntil; }

  async post(url, headers, body, tries = 4) {
    for (let i = 0; ; i++) {
      let r;
      try { r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body), signal: AbortSignal.timeout(30000), redirect: 'error' }); }
      catch (e) { if (i + 1 >= Math.min(tries, 2)) { this.pause(60e3, 'net'); throw new Error('NET'); } await wait(800); continue; }
      if (r.ok) return r.json();
      const t = await r.json().catch(() => ({})), code = t?.error?.code || t?.error;
      if (r.status === 401 || r.status === 403) { this.pause(3600e3, 'auth'); throw new Error('AUTH'); }
      if (r.status === 402 || code === 'budget' || code === 'limit') { this.pause(3600e3, 'limit'); throw new Error('LIMIT'); }
      if ((r.status === 429 || r.status >= 500) && i + 1 < tries) { const ra = +r.headers.get('retry-after'); await wait(Math.min(15000, ra ? ra * 1000 : 700 * 2 ** i + Math.random() * 300)); continue; }
      if (r.status === 429 || r.status >= 500) this.pause(120e3, 'busy');
      throw new Error('HTTP' + r.status);
    }
  }
  /** 토큰은 한 번만 받는다(여러 장을 동시에 보내도 발급 요청은 하나) */
  async token() {
    const t = this.getToken(); if (t) return t;
    this.minting ||= this.post(this.relay + '/v1/token', {}, { app: 'photo-tidy', v: this.version }, 2)
      .then(r => { if (typeof r.token !== 'string') throw new Error('TOKEN'); this.setToken(r.token); return r.token; }).finally(() => { this.minting = null; });
    return this.minting;
  }
  async ask(task, images, criteria) {
    if (!this.usable()) throw new Error('OFF');
    const b64 = images.slice(0, MAX_IMAGES).map(b => Buffer.from(b).toString('base64'));
    if (this.via === 'key') {
      const r = await this.post(this.endpoint, { Authorization: 'Bearer ' + this.getKey() }, task === 'look' ? lookBody(b64[0], criteria) : bestBody(b64));
      this.onUse?.(images.length, usageOf(r)); return task === 'look' ? readLook(r) : readBest(r);
    }
    let used; const send = async () => this.post(this.relay + '/v1/' + task, { Authorization: 'Bearer ' + (used = await this.token()) }, task === 'look' ? { image: b64[0], albums: Object.keys(criteria).filter(k => k in PRESET) } : { images: b64 });
    let r; try { r = await send(); } catch (e) { if (e.message !== 'AUTH') throw e; if (this.getToken() === used) this.setToken(null); this.reset(); r = await send(); }
    this.onUse?.(images.length, { tokens: 0, cost: 0 }); return r;
  }
  /** 키 확인: 사진 없이 키 정보만 묻는다(비용 0) */
  static async check(key) {
    try { const r = await fetch('https://openrouter.ai/api/v1/key', { headers: { Authorization: 'Bearer ' + key }, signal: AbortSignal.timeout(15000) }); return r.ok ? 'ok' : r.status === 401 ? 'bad' : 'net'; } catch { return 'net'; }
  }
}
