// 설치 안내 한 장 만들기: guide.mjs 설치파일.exe 내보낼폴더 — 파일 이름과 확인값(SHA-256)을 채운다
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto'; import { pipeline } from 'node:stream/promises';
const [exe, out] = process.argv.slice(2), root = path.resolve(import.meta.dirname, '..'), h = crypto.createHash('sha256'); await pipeline(fs.createReadStream(exe), h); const sha = h.digest('hex').toUpperCase();
fs.writeFileSync(path.join(out, '설치_안내.html'), fs.readFileSync(path.join(root, 'docs/설치_안내.html'), 'utf8').replaceAll('__FILE__', path.basename(exe)).replaceAll('__SHA__', sha).replaceAll('__ICON__', fs.readFileSync(path.join(root, 'build/icon_192.png')).toString('base64'))); console.log(sha);
