import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { Organizer, safeName, io } from '../../src/main/organize.js';

const sha = f => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const tree = d => Object.fromEntries(fs.readdirSync(d, { recursive: true, withFileTypes: true }).filter(e => e.isFile()).map(e => path.join(e.parentPath, e.name)).sort().map(f => [path.relative(d, f), sha(f)]));
function world(n = 60) {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'pt-')), src = path.join(d, '내 사진 모음'), trash = path.join(d, 'trash');
  fs.mkdirSync(path.join(src, '하위'), { recursive: true }); fs.mkdirSync(trash);
  const items = [];
  for (let i = 0; i < n; i++) {
    const f = path.join(src, i % 2 ? '하위' : '', `사진${i >> 1}.jpg`); fs.writeFileSync(f, crypto.randomBytes(2000 + i));
    items.push({ pid: i, from: f, folder: ['음식', '여행', '사람'][i % 3], size: 2000 + i });
  }
  const org = new Organizer(path.join(d, 'j'), async f => fs.renameSync(f, path.join(trash, path.basename(f) + Math.random())));
  return { d, src, items, org, dest: path.join(src, '정리된 사진'), trash };
}
const vals = o => Object.values(o).sort();

test('옮기기와 되돌리기: 이름이 같아도 하나도 잃지 않는다', async () => {
  const w = world(), before = tree(w.src);
  const r = await w.org.start({ mode: 'move', dest: w.dest, root: w.src }, w.items);
  assert.equal(r.ok, 60); assert.deepEqual(vals(tree(w.src)), vals(before));
  const u = await w.org.undo(r.id); assert.equal(u.ok, 60); assert.deepEqual(tree(w.src), before); assert.equal(fs.existsSync(w.dest), false);
});
test('복사는 원본을 그대로 두고, 되돌리면 복사본만 휴지통으로', async () => {
  const w = world(10), before = tree(w.src);
  const r = await w.org.start({ mode: 'copy', dest: w.dest, root: w.src }, w.items); assert.equal(Object.keys(tree(w.src)).length, 20);
  await w.org.undo(r.id); assert.deepEqual(tree(w.src), before); assert.equal(fs.readdirSync(w.trash).length, 10);
});
test('다른 드라이브로 옮기기(복사, 해시 확인, 원본 제거)', async () => {
  const w = world(12), before = tree(w.src), keep = io.rename;
  io.rename = async () => { throw Object.assign(new Error('x'), { code: 'EXDEV' }); };
  try { const r = await w.org.start({ mode: 'move', dest: w.dest, root: w.src }, w.items); assert.equal(r.ok, 12); await w.org.undo(r.id); assert.deepEqual(tree(w.src), before); } finally { io.rename = keep; }
});
test('쓰기가 막혀도(디스크 가득 등) 원본은 그대로', async () => {
  const w = world(12), before = tree(w.src), keep = io.rename;
  io.rename = async () => { throw Object.assign(new Error('x'), { code: 'ENOSPC' }); };
  try { const r = await w.org.start({ mode: 'move', dest: w.dest, root: w.src }, w.items); assert.equal(r.bad, 12); assert.deepEqual(tree(w.src), before); } finally { io.rename = keep; }
});
test('도중에 꺼져도 이어서 하기·되돌리기 모두 온전', async () => {
  let k = 0;
  for (const how of ['run', 'undo']) for (const cut of [1, 7, 16, 17, 33]) {
    const w = world(40), before = tree(w.src); let n = 0;
    await w.org.start({ mode: 'move', dest: w.dest, root: w.src }, w.items, () => { if (++n >= cut) w.org.stop = true; });
    const f = path.join(w.d, 'j', fs.readdirSync(path.join(w.d, 'j'))[0]), id = path.basename(f, '.jsonl');
    // 강제 종료 흉내: 끝났다는 기록 절반을 잃고 마지막 줄은 쓰다 만 상태
    const lines = fs.readFileSync(f, 'utf8').trim().split('\n').filter(l => !/^\{"(d|end)"/.test(l) || k++ % 2);
    fs.writeFileSync(f, lines.join('\n') + '\n{"d":');
    if (how === 'run') { await w.org.run(id); assert.deepEqual(vals(tree(w.src)), vals(before)); }
    await w.org.undo(id); assert.deepEqual(tree(w.src), before, how + cut);
  }
});
test('원래 자리에 새 파일이 생겼으면 덮어쓰지 않고 다른 이름으로 되돌린다', async () => {
  const w = world(4), r = await w.org.start({ mode: 'move', dest: w.dest, root: w.src }, w.items); fs.writeFileSync(w.items[0].from, 'new');
  const u = await w.org.undo(r.id);
  assert.equal(u.renamed.length, 1); assert.equal(fs.readFileSync(w.items[0].from, 'utf8'), 'new'); assert.equal(Object.keys(tree(w.src)).length, 5);
});
test('폴더 이름 안전 처리', () => {
  assert.equal(safeName('문서·영수증'), '문서·영수증'); assert.equal(safeName('a/b:c?'), 'a b c'); assert.equal(safeName('CON'), '_CON');
  assert.equal(safeName('../..'), '이름 없음'); assert.equal(safeName('..\\..'), '이름 없음'); assert.equal(safeName('   '), '이름 없음');
});
