// 단계별 시간 재기(이미 읽은 폴더로): prof.mjs 폴더 데이터폴더
import { launch } from './launch.mjs';
const a = await launch({ data: process.argv[3] }); await a.open(process.argv[2]); await a.state('ready');
console.log(await a.en.evaluate(async () => {
  const run = (w, m, t = []) => new Promise((ok, no) => { w.onmessage = e => (e.data.e ? no(new Error(e.data.e)) : ok(e.data.r)); w.postMessage(m, t); }), o = {};
  const e = new Worker('./eye.worker.js', { type: 'module' }); let t = performance.now(); await run(e, { n: 1, job: 'ready', a: [] }); o['얼굴 모델 켜기'] = performance.now() - t;
  const px = []; for (let k = 0; k < 2; k++) { t = performance.now(); for (let i = 1; i <= 12; i++) px.push((await run(e, { n: i, job: 'look', a: [i, 'x.jpg'] })).px); o['한 장 읽기·얼굴·선명도 ' + k] = (performance.now() - t) / 12; }
  for (const th of [1, 4]) { const v = new Worker('./mind.worker.js?r=vision&t=' + th, { type: 'module' }); t = performance.now(); await run(v, { n: 0, a: new Float32Array(px[0]) }); o[`찾기 모델 켜기(${th})`] = performance.now() - t; t = performance.now(); for (let i = 1; i < 9; i++) await run(v, { n: i, a: new Float32Array(px[i]) }); o[`한 장 찾기 벡터(${th}갈래)`] = (performance.now() - t) / 8; v.terminate(); }
  const x = new Worker('./mind.worker.js?r=text&t=4', { type: 'module' }); t = performance.now(); await run(x, { n: 0, a: '바다' }); o['글 모델 켜기'] = performance.now() - t; t = performance.now(); for (const s of ['산', '강아지', '생일']) await run(x, { n: 1, a: s }); o['낱말 하나'] = (performance.now() - t) / 3; return Object.fromEntries(Object.entries(o).map(([k, v]) => [k, Math.round(v)]));
})); await a.quit(); process.exit(0);
