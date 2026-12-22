// 모델을 공식 배포처에서 받아 해시를 확인한다. 저장 위치: PT_MODELS 또는 ./models
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto'; import { Readable } from 'node:stream'; import { pipeline } from 'node:stream/promises';
const root = path.resolve(import.meta.dirname, '..'), dir = process.env.PT_MODELS || path.join(root, 'models');
fs.mkdirSync(dir, { recursive: true });
const sha = async f => { const h = crypto.createHash('sha256'); await pipeline(fs.createReadStream(f), h); return h.digest('hex'); };
for (const [name, m] of Object.entries(JSON.parse(fs.readFileSync(path.join(import.meta.dirname, 'models.json'), 'utf8')))) {
  const f = path.join(dir, name);
  if (!fs.existsSync(f) || await sha(f) !== m.sha256) {
    console.log('받는 중', name);
    const r = await fetch(m.url); if (!r.ok) throw new Error(`${name}: ${r.status}`);
    await pipeline(Readable.fromWeb(r.body), fs.createWriteStream(f));
    if (await sha(f) !== m.sha256) throw new Error(`${name}: 해시가 다릅니다`);
  }
  console.log('확인', name, (fs.statSync(f).size / 1e6).toFixed(1) + 'MB');
}
