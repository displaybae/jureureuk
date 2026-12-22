// 화면 모양 확인용 캡처: shots.mjs 사진폴더 데이터폴더 출력폴더 [dark]
import fs from 'node:fs';
import { launch } from './launch.mjs';
const [dir, data, out, dark] = process.argv.slice(2); fs.mkdirSync(out, { recursive: true });
const a = await launch({ data, dark: !!dark }), s = async n => { await new Promise(r => setTimeout(r, 1300)); await a.ui.screenshot({ path: `${out}/${n}.png`, scale: 'css' }); };
await s('0_처음'); await a.open(dir); await a.state('ready');
for (const [v, n] of [['purpose', '1_목적별'], ['people', '2_사람별'], ['junk', '3_지울후보']]) { await a.ui.click(`[data-v=${v}]`); await s(n); }
await a.ui.click('[data-v=people]'); await a.ui.waitForTimeout(500); await a.ui.click('.who .face'); await s('4_한사람');
await a.ui.fill('#q', '생일 케이크'); await a.state('found'); await s('5_낱말찾기');
await a.ui.click('#q-x'); await a.ui.click('[data-v=purpose]'); await a.ui.waitForTimeout(800); await a.ui.click('.tile'); await s('6_크게보기'); await a.ui.keyboard.press('Escape');
await a.ui.click('#act .btn-1'); await s('7_계획'); await a.ui.keyboard.press('Escape'); await a.ui.click('#gear'); await s('8_설정');
await a.quit(); process.exit(0);
