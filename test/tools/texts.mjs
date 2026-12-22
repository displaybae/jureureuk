// 문장 벡터 꺼내기(문구 고르기용): texts.mjs 데이터폴더 출력.json < 문장목록
import fs from 'node:fs'; import { launch } from './launch.mjs';
const l = fs.readFileSync(0, 'utf8').split('\n').filter(Boolean), a = await launch({ data: process.argv[2] });
await a.ui.waitForFunction(() => window.__pt); fs.writeFileSync(process.argv[3], JSON.stringify(await a.ui.evaluate(async l => { const r = await window.__pt.ask('texts', l); return Object.fromEntries(l.map((t, i) => [t, r[i]])); }, l))); await a.quit(); process.exit(0);
