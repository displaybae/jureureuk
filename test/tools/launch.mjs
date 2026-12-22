// 앱을 화면 밖에 띄우고 자동으로 눌러 보는 도구(맥 개발용).
import { _electron } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';
export const ROOT = path.resolve(import.meta.dirname, '../..');
export async function launch({ data, env = {}, w = 1280, h = 820, dark = false } = {}) {
  fs.mkdirSync(data, { recursive: true });
  let app; for (let k = 0; !app; k++) try { app = await _electron.launch({ executablePath: path.join(ROOT, 'node_modules/electron/dist/Electron.app/Contents/MacOS/Electron'), args: [...(process.env.PT_ARGS || '').split(' ').filter(Boolean), process.env.PT_APP || ROOT], env: { ...process.env, PT_TEST: '1', PT_THREADS: process.env.PT_THREADS || '2', PT_DATA: data, ...env }, timeout: 25000 }); } catch (e) { if (k > 2) throw e; console.log('다시 띄움'); }
  let ui; for (let i = 0; i < 200 && !ui; i++) { ui = app.windows().find(p => p.url().includes('/ui/')); if (!ui) await new Promise(r => setTimeout(r, 100)); }
  ui.on('pageerror', e => console.log('화면 오류', e.message)); ui.on('console', m => { if (m.type() === 'error') console.log('화면', m.text().slice(0, 300)); });
  let en; for (let i = 0; i < 100 && !en; i++) { en = app.windows().find(p => p.url().includes('/engine/')); if (!en) await new Promise(r => setTimeout(r, 100)); }
  en?.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') console.log('분석', m.text().slice(0, 300)); }); en?.on('pageerror', e => console.log('분석 오류', e.message));
  await app.evaluate(({ BrowserWindow }, [w, h]) => { const b = BrowserWindow.getAllWindows().find(x => x.webContents.getURL().includes('/ui/')); b.setContentSize(w, h); }, [w, h]);
  await ui.emulateMedia({ colorScheme: dark ? 'dark' : 'light' });
  const state = async (s, t = 600000) => (await (await ui.waitForFunction(s => (document.body.dataset.state === s || window.__seen?.[s]) && { v: window.__seen?.[s] ?? window.__last }, s, { timeout: t })).jsonValue()).v;
  const quit = async () => { const p = app.process(); await Promise.race([app.close().catch(() => {}), new Promise(r => setTimeout(r, 2500))]); try { p.kill('SIGKILL'); } catch { /* 이미 끝남 */ } };
  return { app, ui, en, state, quit, open: async p => { await ui.waitForFunction(() => window.__pt); await ui.evaluate(p => { window.__pt.open(p); }, p); } };
}
