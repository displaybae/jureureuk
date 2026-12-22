// 처음부터 끝까지 자동으로 눌러 본다: 읽기 → 목적별 → 사람별 → 지울 후보 → 정리 → 되돌리기 → 낱말 찾기 → 사진 찾기 → 휴지통
// 쓰는 법: node test/e2e.mjs 사진폴더 [출력폴더]  (사진은 임시 폴더에 복사해서 쓴다)
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import assert from 'node:assert/strict';
import { launch } from './tools/launch.mjs';
const from = process.argv[2], out = process.argv[3]; if (out) fs.mkdirSync(out, { recursive: true });
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pt-e2e-')), dir = path.join(tmp, '우리 가족 사진 모음'), trash = path.join(tmp, 'trash'); fs.mkdirSync(trash);
const deep = path.join(dir, ...Array.from({ length: 7 }, (_, i) => `아주 긴 이름의 하위 폴더를 여러 겹으로 만든 시험용 폴더 ${i}`)); fs.mkdirSync(deep, { recursive: true });
fs.readdirSync(from).filter(f => !f.startsWith('.') && /\.(jpg|png|heic|webp|gif|bmp)$/i.test(f)).forEach((f, i) => fs.copyFileSync(path.join(from, f), path.join(i % 9 === 0 ? deep : i % 5 === 0 ? path.dirname(deep) : dir, i % 7 === 0 ? `사진 (${i}) 한글이름${path.extname(f)}` : f)));
fs.writeFileSync(path.join(dir, '메모.txt'), '사진 아님'); fs.writeFileSync(path.join(dir, '깨진 사진.jpg'), crypto.randomBytes(3000));
const sha = f => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex'), tree = d => Object.fromEntries(fs.readdirSync(d, { recursive: true, withFileTypes: true }).filter(e => e.isFile()).map(e => path.join(e.parentPath, e.name)).sort().map(f => [path.relative(d, f), sha(f)]));
const before = tree(dir), N = Object.keys(before).length, vals = o => Object.values(o).sort(), step = (s, x = '') => console.log('✓', s, x);
const a = await launch({ data: path.join(tmp, 'data'), env: { PT_TRASH: trash } }), { ui } = a, shot = async n => { if (out) await ui.screenshot({ path: path.join(out, n + '.png') }); }, nap = ms => ui.waitForTimeout(ms);
const errs = []; ui.on('pageerror', e => errs.push(e.message));

const t0 = Date.now(); await a.open(dir); const r = await a.state('ready'); step('읽기', `${N}개 파일, ${((Date.now() - t0) / 1000).toFixed(1)}초`); assert.deepEqual(tree(dir), before, '읽기만으로 원본이 바뀌면 안 된다');
const st = () => ui.evaluate(() => { const s = window.__pt.state(); return { bad: [...s.P.values()].filter(p => p.bad).map(p => p.name), n: s.P.size }; }); assert.deepEqual((await st()).bad, ['깨진 사진.jpg']); step('깨진 사진은 건너뜀');
await ui.click('[data-v=purpose]'); await nap(1200); await shot('목적별'); assert.ok(await ui.locator('.sec').count() >= 1); step('목적별', r.cats.length + '가지');
await ui.click('[data-v=people]'); await nap(1200); const who = await ui.locator('.who').count(); assert.ok(who > 2); await ui.locator('.who .name').first().fill('민지'); await ui.locator('.who .name').first().press('Enter'); await nap(900); assert.ok(await ui.evaluate(() => window.__pt.state().R.people.some(p => p.name === '민지'))); await shot('사람별'); step('사람별', `${who}명 보임, 이름 붙이기`);
{ // 끌어다 합치기
  await nap(1200); const key = i => ui.evaluate(i => document.querySelectorAll('.who')[i].c.who.keys[0], i), kA = await key(1), kB = await key(3), A = await ui.locator('.who .face').nth(1).boundingBox(), B = await ui.locator('.who .face').nth(3).boundingBox();
  await ui.mouse.move(B.x + 50, B.y + 50); await ui.mouse.down(); await ui.mouse.move(A.x + 60, A.y + 50, { steps: 12 }); await nap(150); await ui.mouse.up(); await nap(2000); assert.ok(await ui.evaluate(([a, b]) => window.__pt.state().R.people.some(p => p.keys.includes(a) && p.keys.includes(b)), [kA, kB]), '합쳐져야 한다'); step('두 묶음 합치기');
  await ui.locator('.who .face').nth(0).click(); await nap(900); const k0 = await ui.locator('.tile').count(); await ui.locator('.tile').nth(k0 - 1).click(); await ui.click('#act .btn-1'); await nap(1200); assert.equal(await ui.locator('.tile').count(), k0 - 1); step('「이 사람 아님」 빼기');
}
await ui.click('[data-v=junk]'); await nap(1200); await shot('지울후보'); const J = await ui.evaluate(() => window.__pt.state().R.junk.length); step('지울 후보', J + '장'); assert.deepEqual(tree(dir), before);

await ui.click('[data-v=purpose]'); await nap(700); await ui.click('#act .btn-1'); await nap(500); assert.deepEqual(tree(dir), before, '계획만 봐서는 옮기지 않는다'); await shot('계획');
await ui.click('#sheet .btn-1:last-child'); const d = await a.state('done'); await nap(700); await shot('정리끝'); const mid = tree(dir); assert.deepEqual(vals(mid), vals(before), '옮긴 뒤 해시 전부 같음'); assert.equal(Object.keys(mid).filter(f => f.startsWith('정리된 사진')).length, d.ok); step('정리', `${d.ok}장, 옮기기 ${(d.ms / 1000).toFixed(1)}초, 화면 ${JSON.stringify(d.flow)}`);
await ui.click('#undo'); const u = await a.state('undone'); await a.state('ready'); assert.deepEqual(tree(dir), before, '되돌린 뒤 이름·자리·해시 전부 같음'); assert.ok(!fs.existsSync(path.join(dir, '정리된 사진'))); step('되돌리기', `${u.ok}장, 이름·자리·해시 전부 일치`);
{ const t = Date.now(); await ui.fill('#q', '바다'); const f = await a.state('found'); step('낱말 찾기', `${f.list.length}장, ${Date.now() - t}ms`); assert.ok(f.list.length); await nap(900); await shot('낱말'); await ui.fill('#q', '민지'); await nap(1200); assert.ok((await ui.evaluate(() => window.__pt.state().find.list)).length); step('이름으로 찾기'); }
{ const pick = await ui.evaluate(() => { const s = window.__pt.state(), w = s.R.people.find(p => p.name === '민지'); return s.P.get(w.face.id).name; }), f = Object.keys(before).find(x => path.basename(x) === pick); await ui.evaluate(() => { document.body.dataset.state = ''; }); await ui.evaluate(p => { window.__pt.byFile(p); }, path.join(dir, f)); const x = await a.state('found'); await nap(900); await shot('얼굴찾기'); assert.ok(x.list.length); step('사진으로 사람 찾기', x.list.length + '장'); assert.deepEqual(tree(dir), before); }
await ui.click('#q-x'); await ui.click('[data-v=junk]'); await nap(600); const n = await ui.evaluate(() => window.__pt.state().R.junk.length); if (n) { await ui.click('#act .btn-1'); await nap(300); assert.deepEqual(tree(dir), before, '확인 전에는 안 지운다'); await ui.click('#sheet .btn-1'); await nap(4000); assert.deepEqual(vals({ ...tree(dir), ...Object.fromEntries(Object.entries(tree(trash)).map(([k, v]) => ['t' + k, v])) }), vals(before), '휴지통까지 합치면 전부 그대로'); step('휴지통', fs.readdirSync(trash).length + '장'); }
{ const h = await ui.evaluate(() => window.pc.call('history')); assert.ok(h[0].undone); }
assert.deepEqual(errs, []); step('화면 오류 없음'); await a.quit(); process.exit(0);
