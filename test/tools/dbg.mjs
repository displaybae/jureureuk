import { launch } from './launch.mjs';
const a = await launch({ data: '/tmp/pt-d2' });
a.en.on('worker', w => { console.log('worker', w.url()); w.on('console', m => console.log('W', m.text().slice(0, 300))); });
a.app.on('close', () => console.log('CLOSED'));
await a.open(process.argv[2]); await new Promise(r => setTimeout(r, +process.argv[3] || 25000));
console.log(await a.ui.evaluate(() => [document.body.dataset.state, document.getElementById('strip').innerText, typeof window.__pt]), a.en.url());
console.log(await Promise.race([a.en.evaluate(async () => { const o = [crossOriginIsolated, navigator.hardwareConcurrency]; for (const u of ['./eye.worker.js']) { const w = new Worker(u, { type: 'module' }); w.onerror = e => o.push('err ' + e.message + e.filename + e.lineno); w.onmessage = e => o.push(JSON.stringify(e.data).slice(0, 200)); w.postMessage({ n: 1, job: 'ready', a: [] }); } await new Promise(r => setTimeout(r, 12000)); return o; }), new Promise(r => setTimeout(() => r('TIMEOUT'), 20000))]));
await a.quit(); process.exit(0);
