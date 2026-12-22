// 정리되는 모습을 영상으로: film.mjs 사진폴더 데이터폴더 출력.mp4 [dark]
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { launch } from './launch.mjs';
const [from, data, out, dark] = process.argv.slice(2), dir = '/tmp/pt-film/우리 가족 사진'; fs.rmSync('/tmp/pt-film', { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
for (const f of fs.readdirSync(from)) if (/\.(jpg|png)$/i.test(f) && !f.startsWith('.')) fs.copyFileSync(path.join(from, f), path.join(dir, f), fs.constants.COPYFILE_FICLONE);
const a = await launch({ data, dark: !!dark, w: 1280, h: 800 }), { ui } = a; await a.open(dir); await a.state('ready'); await ui.click('[data-v=purpose]'); await ui.waitForTimeout(900);
// 녹화가 프레임을 놓치지 않게, 화면의 시계를 멈추고 1/30초씩 넘기며 한 장씩 찍는다(움직임 계산은 앱 코드 그대로)
const F = '/tmp/pt-film/f'; fs.mkdirSync(F); let n = 0; const cdp = await ui.context().newCDPSession(ui);
const shot = async () => { const { data } = await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 90 }); fs.writeFileSync(`${F}/${String(n++).padStart(5, '0')}.jpg`, Buffer.from(data, 'base64')); };
await ui.evaluate(() => {
  let vt = performance.now(), q = [], id = 0; const st = new WeakMap(); window.__vt = true; performance.now = () => vt; window.requestAnimationFrame = f => { q.push([++id, f]); return id; }; window.cancelAnimationFrame = i => { q = q.filter(x => x[0] !== i); };
  window.__step = ms => { vt += ms; const l = q; q = []; for (const [, f] of l) f(vt); for (const a of document.getAnimations()) { if (!st.has(a)) { st.set(a, vt); a.pause(); } const e = a.effect.getComputedTiming().endTime, c = vt - st.get(a); if (c >= e) { try { a.finish(); } catch { a.cancel(); } } else a.currentTime = c; } return document.body.dataset.state; };
});
const tap = q => ui.evaluate(q => document.querySelector(q).click(), q);
const step = async k => { let s; for (let i = 0; i < k; i++) { s = await ui.evaluate(() => window.__step(1000 / 30)); await shot(); } return s; }, until = async (w, max = 700) => { for (let i = 0; i < max; i++) if (await step(1) === w) return; };
await step(16); await tap('#act .btn-1'); await step(38); await tap('#sheet .btn-1:last-child'); for (let i = 0; i < 60 && !(await ui.evaluate(() => document.body.dataset.state === 'flow')); i++) await ui.waitForTimeout(200); await until('done'); await step(50);
if (!process.env.NO_UNDO) { await tap('#undo'); for (let i = 0; i < 60 && (await ui.evaluate(() => document.body.dataset.state)) !== 'undoing'; i++) await ui.waitForTimeout(200); await ui.waitForTimeout(1500); for (let i = 0; i < 500; i++) { const s = await step(1); if (s !== 'undoing') break; } await step(8); }
console.log('프레임', n); execFileSync('/opt/homebrew/bin/ffmpeg', ['-v', 'error', '-y', '-framerate', '30', '-i', F + '/%05d.jpg', '-vf', 'scale=1280:-2', '-c:v', 'libx264', '-crf', '26', '-preset', 'medium', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', out]); console.log((fs.statSync(out).size / 1e6).toFixed(1) + 'MB'); await a.quit(); process.exit(0);
