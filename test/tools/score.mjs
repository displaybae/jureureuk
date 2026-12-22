// 시험 폴더 채점: score.mjs 결과.json truth.json [dev|test|all] — 앱이 실제로 내놓은 판단(R)만 가지고 잰다
import fs from 'node:fs';
import { purposeTruth, tagOf } from '../truth.mjs';
const d = JSON.parse(fs.readFileSync(process.argv[2])), T = JSON.parse(fs.readFileSync(process.argv[3])), part = process.argv[4] || 'all', V = process.argv[5];
const src = [...new Set(Object.values(T).map(t => t.src))].sort(), half = new Map(src.map((s, i) => [s, i % 2 ? 'test' : 'dev'])), inn = n => part === 'all' || half.get(T[n].src) === part;
const P = new Map(d.all.map(p => [p.id, p])), R = d.R, pr = (a, b) => `${a}/${b} (${(a / b * 100).toFixed(1)}%)`;
// 목적
let ok = 0, n = 0; const miss = [];
for (const [id, c] of R.purpose) { const p = P.get(id); if (!inn(p.name) || T[p.name].bad) continue; const t = purposeTruth(T[p.name].src); if (!t) continue; n++; if (t.includes(c)) ok++; else miss.push(`${T[p.name].src}: ${c} ← ${t}`); }
console.log(`[${part}] 목적 정확도`, pr(ok, n)); if (V) console.log('   ' + miss.join('\n   '));
// 못 나온 사진(흔들림·초점·노출)
const J = new Map(R.junk.map(j => [j.id, j.why])), single = w => w?.some(x => ['blur', 'shake', 'dark', 'bright'].includes(x)); let tp = 0, bad = 0, fp = 0, good = 0; const F = [], M = [];
for (const p of d.all) { const t = T[p.name]; if (!inn(p.name) || t.bad == null) continue; if (t.group && !t.best) continue; const s = single(J.get(p.id)); if (t.bad) { bad++; if (s) tp++; else M.push(`${t.src} ${t.kind || '실제'} s=${p.rec.q.s} sem=${p.rec.blurSem?.toFixed(2)} jev=${p.rec.jev?.blur ?? '-'} p95=${p.rec.x.p95}`); } else { good++; if (s) { fp++; F.push(`${t.src} ${J.get(p.id)} s=${p.rec.q.s} sem=${p.rec.blurSem?.toFixed(2)} jev=${p.rec.jev?.blur ?? '-'}`); } } }
console.log(`[${part}] 실패 사진을 찾은 비율`, pr(tp, bad), '· 좋은 사진을 잘못 올린 비율', pr(fp, good)); if (V) console.log('  잘못 올림\n   ' + F.join('\n   ') + '\n  놓침\n   ' + M.join('\n   '));
// 연속 사진
const G = new Map(); for (const p of d.all) { const g = T[p.name].group; if (g && inn(p.name)) (G.get(g) || G.set(g, []).get(g)).push(p); }
let found = 0, best = 0, tot = 0; for (const [g, l] of G) { tot++; const h = R.groups.find(x => l.filter(p => x.ids.includes(p.id)).length === l.length); if (!h) { if (V) console.log('   묶지 못함', g); continue; } found++; const b = T[P.get(h.best).name]; if (b.best) best++; else if (V) console.log('   다른 장을 고름', g, h.by); }
console.log(`[${part}] 연속 사진 묶기`, pr(found, tot), '· 제일 잘 나온 한 장 맞힘', pr(best, tot));
const odd = R.groups.filter(g => { const s = new Set(g.ids.map(i => T[P.get(i).name].group || T[P.get(i).name].src)); return s.size > 1; }); console.log('   정답표에 없는 묶음', odd.length, odd.map(g => g.ids.map(i => T[P.get(i).name].src).join(' + ')).slice(0, 12)); void tagOf;
