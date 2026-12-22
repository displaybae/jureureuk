// 폴더 하나를 분석해 결과를 통째로 꺼낸다: dump.mjs 폴더 데이터폴더 출력.json [화면.png] [jev]
import fs from 'node:fs';
import { launch } from './launch.mjs';
const [dir, data, out, shot, jev] = process.argv.slice(2);
const a = await launch({ data, env: jev ? { PT_KEY_ENV: '1' } : {} });
if (jev) await a.ui.evaluate(() => window.pc.call('set', { jev: { on: true, agreed: 1, seen: 1 } }));
const t = Date.now(); await a.open(dir); const r = await a.state('ready'); console.log('걸린 시간', Date.now() - t, 'ms, 새로', r.fresh, '분석', Math.round(r.ms));
const d = await a.ui.evaluate(async () => ({ R: window.__pt.state().R, all: await window.__pt.ask('dump'), sims: await window.__pt.ask('simsOf'), embs: await window.__pt.ask('embs') }));
fs.writeFileSync(out, JSON.stringify(d)); if (shot && shot !== '-') await a.ui.screenshot({ path: shot });
console.log('읽지 못함', d.all.filter(p => p.rec.bad).map(p => p.name + ' ' + p.rec.why)); if (jev) console.log('사용', (await a.ui.evaluate(() => window.pc.call('get'))).use);
await a.quit(); process.exit(0);
