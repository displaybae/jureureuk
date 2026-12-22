// 처음 켤 때 동의 화면 → 켜기 → 중계로 분석
import fs from 'node:fs'; import { launch } from './launch.mjs';
const [dir, data, out, shot] = process.argv.slice(2), a = await launch({ data, env: { PT_RELAY: process.env.PT_RELAY } });
await a.ui.waitForSelector('#agree'); if (shot) await a.ui.screenshot({ path: shot }); console.log('처음 켤 때 동의 화면 뜸, 기본 꺼짐:', !(await a.ui.evaluate(() => window.pc.call('get'))).jev?.on);
await a.ui.click('#agree'); await a.ui.waitForTimeout(500); const t = Date.now(); await a.open(dir); const r = await a.state('ready'); console.log('걸린 시간', Date.now() - t);
const by = r.purpose.reduce((o, x) => ({ ...o, [x[3]]: (o[x[3]] || 0) + 1 }), {}); console.log('누가 정했나', by); fs.writeFileSync(out, JSON.stringify(await a.ui.evaluate(async () => ({ R: window.__pt.state().R, all: await window.__pt.ask('dump'), sims: { sims: [] } }))));
await a.quit(); process.exit(0);
