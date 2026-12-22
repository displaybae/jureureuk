// 목적 분류 채점: eval_purpose.mjs 결과.json [all|dev|test] — dev(짝수)로 맞추고 test(홀수)로 잰다
import fs from 'node:fs';
import { purposeTruth } from '../truth.mjs';
import { purpose, CATS } from '../../src/shared/judge.js';
const d = JSON.parse(fs.readFileSync(process.argv[2])), part = process.argv[3] || 'all', S = new Map(d.sims.sims), J = !!process.argv[4]; let ok = 0, n = 0; const miss = [];
const names = d.all.map(p => p.name).sort(), idx = new Map(names.map((x, i) => [x, i]));
for (const p of d.all) {
  if (part !== 'all' && (idx.get(p.name) % 2 === 0) !== (part === 'dev')) continue;
  const t = purposeTruth(p.name); if (!t || !S.get(p.id)) continue; n++;
  const r = purpose(p.rec, S.get(p.id), CATS); let g = r.i < 0 ? 'etc' : CATS[r.i].id; if (J && p.rec.jev) g = p.rec.jev.purpose;
  if (t.includes(g)) ok++; else miss.push(`${p.name}: ${g}(${r.p.toFixed(2)}, ${r.raw.toFixed(3)}) ← ${t.join('/')}`);
}
console.log(part, ok, '/', n, (ok / n * 100).toFixed(1) + '%'); console.log(miss.join('\n'));
