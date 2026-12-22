import { app, BrowserWindow, Menu, MessageChannelMain, dialog, ipcMain, nativeTheme, protocol, safeStorage, screen, session, shell } from 'electron';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Library } from './library.js';
import { Organizer, safeName } from './organize.js';
import { Jev } from './jev.js';
import { checkUpdate } from './update.js';

const here = import.meta.dirname, SRC = path.join(here, '..');
const DEV = !app.isPackaged, TEST = DEV && process.env.PT_TEST === '1';
const CONFIG = JSON.parse(fs.readFileSync(path.join(SRC, 'config.json'), 'utf8'));
if (DEV && process.env.PT_RELAY) CONFIG.relayUrl = process.env.PT_RELAY;
if (DEV && process.env.PT_DATA) app.setPath('userData', process.env.PT_DATA);
const MODELS = DEV ? process.env.PT_MODELS || path.join(SRC, '..', 'models') : path.join(process.resourcesPath, 'models');
const LICENSES = DEV ? path.join(SRC, '..', 'licenses') : path.join(process.resourcesPath, 'licenses');

app.commandLine.appendSwitch('disable-backgrounding-occluded-windows');
app.commandLine.appendSwitch('disable-features', 'CalculateNativeWinOcclusion');
protocol.registerSchemesAsPrivileged([{ scheme: 'pt', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, codeCache: true } }]);
if (!TEST && !app.requestSingleInstanceLock()) app.quit();

let ui, engine, lib, org, jev, st = {};
const data = f => path.join(app.getPath('userData'), f);
const readJson = (f, d) => { for (const n of [f, f + '.bak']) try { return JSON.parse(fs.readFileSync(data(n), 'utf8')); } catch { /* 다음 */ } return d; };
const writeJson = (f, o) => { const t = data(f + '.tmp'); fs.writeFileSync(t, JSON.stringify(o)); try { fs.copyFileSync(data(f), data(f + '.bak')); } catch { /* 처음 */ } fs.renameSync(t, data(f)); };
const saveSt = () => writeJson('settings.json', st);
const err = (where, e) => { try { fs.appendFileSync(data('error.log'), `${new Date().toISOString()} ${where} ${e?.code || ''} ${String(e?.stack || e).slice(0, 600)}\n`); } catch { /* */ } };
process.on('uncaughtException', e => err('main', e)); process.on('unhandledRejection', e => err('main', e));

/* ── 파일 주기: 앱 파일·모델·사진·작은 그림 ── */
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.wasm': 'application/wasm', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.jfif': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.gif': 'image/gif', '.bmp': 'image/bmp', '.avif': 'image/avif' };
const CSP = "default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self' blob:; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; font-src 'self'; connect-src 'self' blob: data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";
const HEAD = { 'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Embedder-Policy': 'require-corp', 'Cross-Origin-Resource-Policy': 'same-origin', 'Content-Security-Policy': CSP, 'X-Content-Type-Options': 'nosniff' };
async function serve(req) {
  const u = new URL(req.url), p = decodeURIComponent(u.pathname), miss = () => new Response('', { status: 404, headers: HEAD });
  if (u.host !== 'app' || req.method !== 'GET') return miss();
  try {
    let m;
    if ((m = /^\/photo\/(\d+)$/.exec(p))) {
      const id = +m[1], ph = lib.photos.get(id); if (!ph) return miss();
      const buf = await lib.read(id);
      return new Response(buf, { headers: { ...HEAD, 'Content-Type': MIME[path.extname(ph.name).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-store' } });
    }
    if ((m = /^\/thumb\/([0-9a-f]{40})$/.exec(p))) return new Response(await fs.promises.readFile(lib.thumb(m[1])), { headers: { ...HEAD, 'Content-Type': 'image/webp', 'Cache-Control': 'max-age=31536000, immutable' } });
    const base = p.startsWith('/models/') ? MODELS : SRC, f = path.normalize(path.join(base, p.replace(/^\/models/, '')));
    if (!f.startsWith(path.normalize(base) + path.sep) || f.startsWith(path.join(SRC, 'main'))) return miss();
    return new Response(await fs.promises.readFile(f), { headers: { ...HEAD, 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' } });
  } catch { return miss(); }
}

/* ── 창 ── */
const lock = wc => { wc.setWindowOpenHandler(() => ({ action: 'deny' })); wc.on('will-navigate', e => e.preventDefault()); wc.on('will-attach-webview', e => e.preventDefault()); };
const prefs = preload => ({ preload: path.join(SRC, preload), contextIsolation: true, nodeIntegration: false, sandbox: true, webSecurity: true, spellcheck: false, devTools: DEV, backgroundThrottling: false });
const bar = () => ({ color: '#00000000', symbolColor: nativeTheme.shouldUseDarkColors ? '#f5f5f7' : '#1d1d1f', height: 44 });
function openUi() {
  const b = st.win && screen.getAllDisplays().some(d => st.win.x >= d.bounds.x - 50 && st.win.x < d.bounds.x + d.bounds.width - 100 && st.win.y >= d.bounds.y - 10 && st.win.y < d.bounds.y + d.bounds.height - 100) ? st.win : {};
  ui = new BrowserWindow({
    width: b.width || 1280, height: b.height || 820, x: b.x, y: b.y, minWidth: 760, minHeight: 560, show: false, title: '주르륵',
    backgroundColor: nativeTheme.shouldUseDarkColors ? '#000000' : '#f5f5f7', titleBarStyle: 'hidden', ...(process.platform === 'win32' ? { titleBarOverlay: bar() } : {}), autoHideMenuBar: true, webPreferences: prefs('preload-ui.cjs'),
  });
  lock(ui.webContents); ui.loadURL('pt://app/ui/index.html');
  ui.once('ready-to-show', () => { if (TEST) { ui.setOpacity(0); ui.setIgnoreMouseEvents(true); ui.setFocusable(false); ui.setHiddenInMissionControl?.(true); ui.showInactive(); } else { if (st.win?.max) ui.maximize(); ui.show(); } });
  ui.on('close', () => { st.win = { ...ui.getNormalBounds(), max: ui.isMaximized() }; saveSt(); });
  ui.on('closed', () => { ui = null; if (!busy) quitting = true; if (quitting) { engine?.destroy(); engine = null; } app.quit(); });
  if (process.platform === 'win32') nativeTheme.on('updated', () => ui?.setTitleBarOverlay(bar()));
}
/* 분석은 보이지 않는 별도 창(별도 프로세스)에서 한다. 큰 사진 때문에 죽어도 화면은 그대로고, 다시 띄워 이어서 한다. */
const SHARE = Math.max(1, DEV && +process.env.PT_THREADS || Math.floor(os.availableParallelism() / 2));
const flight = new Map(); let crashes = 0, quitting = false;
function openEngine() {
  engine = new BrowserWindow({ show: false, webPreferences: prefs('preload-engine.cjs') });
  lock(engine.webContents); engine.loadURL('pt://app/engine/engine.html?n=' + SHARE);
  up.engine = false; engine.webContents.on('dom-ready', () => { try { os.setPriority(engine.webContents.getOSProcessId(), os.constants.priority.PRIORITY_BELOW_NORMAL); } catch { /* 못 낮춰도 동작은 같다 */ } up.engine = true; link(); });
  engine.webContents.on('render-process-gone', (e, d) => {
    if (d.reason === 'clean-exit' || !ui || quitting) return;
    err('engine', new Error(d.reason)); for (const [id, n] of flight) if (n >= 2) lib.save(id, { bad: true }, null); else flight.set(id, n + 1);
    engine.destroy(); if (++crashes < 6) openEngine(); else ui?.webContents.send('engine-down');
  });
}
const up = { ui: false, engine: false };
function link() { if (!ui || !engine || !up.ui || !up.engine) return; const { port1, port2 } = new MessageChannelMain(); ui.webContents.postMessage('port', null, [port1]); engine.webContents.postMessage('port', null, [port2]); }

/* ── 화면에서 부르는 일 ── */
const handle = (name, who, fn) => ipcMain.handle(name, async (e, ...a) => {
  if (e.sender !== (who === 'ui' ? ui : engine)?.webContents || !e.senderFrame?.url.startsWith('pt://app/')) throw new Error('DENIED');
  try { return await fn(...a); } catch (x) { err(name, x); throw new Error(x.message || 'ERR'); }
});
const list = () => [...lib.photos.keys()].map(id => { const v = lib.view(id); if (v.rec && !v.rec.bad && !lib.hasThumb(id)) v.rec = undefined; return v; });
const pub = () => ({ ...st, win: undefined, key: undefined, token: undefined, hasKey: !!st.key, relay: !!CONFIG.relayUrl, via: jev.via, version: app.getVersion(), privacyUrl: CONFIG.privacyUrl, test: TEST });
let busy = false, dest = null;

function wire() {
  handle('pick', 'ui', async () => { if (TEST) return process.env.PT_PICK || null; const r = await dialog.showOpenDialog(ui, { properties: ['openDirectory'], title: '사진 폴더 고르기' }); return r.canceled ? null : r.filePaths[0]; });
  handle('scan', 'ui', async root => {
    if (busy) throw new Error('BUSY'); root = path.resolve(String(root));
    let s; try { s = await fs.promises.stat(root); } catch { throw new Error('NO_FOLDER'); } if (!s.isDirectory()) root = path.dirname(root);
    const errs = await lib.scan(root, n => ui?.webContents.send('count', n)); dest = path.join(root, CONFIG.outName);
    st.recent = [root, ...(st.recent || []).filter(x => x !== root)].slice(0, 5); saveSt();
    return { root, name: path.basename(root) || root, dest, errs: errs.length, photos: list() };
  });
  handle('ext', 'ui', async p => { p = path.resolve(String(p)); const s = await fs.promises.stat(p); if (!s.isFile() || s.size > 3e8 || !(path.extname(p).toLowerCase() in MIME) && !/\.hei[cf]$/i.test(p)) throw new Error('EXT'); return lib.add(p, s); });   // 찾기용으로 끌어온 사진 한 장
  handle('dest', 'ui', async () => { const r = TEST ? { filePaths: [process.env.PT_DEST] } : await dialog.showOpenDialog(ui, { properties: ['openDirectory', 'createDirectory'], title: '정리해 넣을 폴더' }); if (!r.canceled && r.filePaths[0]) dest = r.filePaths[0]; return dest; });
  let buf = [], t = 0;
  const on = e => { if (e.to && e.mode !== 'copy' && lib.photos.get(e.pid)?.path === e.was) lib.moved(e.pid, e.to);   // 지난번 기록의 번호는 지금 번호와 다를 수 있어 자리까지 맞을 때만
    buf.push({ id: e.pid, folder: e.folder, err: e.err, skip: e.skip }); if (!t) t = setTimeout(flush, 16); };
  const flush = () => { clearTimeout(t); t = 0; if (buf.length) ui?.webContents.send('op', buf); buf = []; };
  const job = async fn => { if (busy) throw new Error('BUSY'); busy = true; try { return await fn(); } finally { flush(); busy = false; } };
  handle('organize', 'ui', (mode, items, by) => job(() => {
    const ok = items.map(x => ({ p: lib.photos.get(x.id), folder: x.folder })).filter(x => x.p).map(x => ({ pid: x.p.id, from: x.p.path, folder: x.folder, size: x.p.size }));
    return org.start({ mode: mode === 'copy' ? 'copy' : 'move', dest, root: lib.root, by }, ok, on);
  }));
  handle('resume', 'ui', id => job(() => org.run(id, on)));
  handle('undo', 'ui', id => job(() => org.undo(id, on)));
  handle('stop', 'ui', () => { org.stop = 'user'; });
  handle('history', 'ui', () => org.list().slice(0, 30).map(j => ({ id: j.id, t: j.t, by: j.by, mode: j.mode, n: j.n, done: j.ops.filter(o => 'dbu'.includes(o.s || 'x')).length, dest: j.dest, end: !!j.end, undo: !!j.undo, undone: !!j.undone })));
  handle('safe-name', 'ui', s => safeName(s));
  handle('trash', 'ui', ids => job(async () => {                                   // 휴지통으로만. 영구 삭제는 없다.
    const ok = [], bad = [];
    for (const id of ids) {
      const p = lib.photos.get(id); if (!p) continue;
      try { const s = await fs.promises.stat(p.path); if (s.size !== p.size) throw new Error('CHANGED'); await shell.trashItem(p.path); if (fs.existsSync(p.path)) throw new Error('STILL'); ok.push(id); lib.photos.delete(id); ui?.webContents.send('op', [{ id, trash: true }]); }
      catch (e) { err('trash', e); bad.push(id); }
    }
    fs.appendFileSync(data('trash.log'), JSON.stringify({ t: Date.now(), n: ok.length, bad: bad.length }) + '\n'); return { ok, bad };
  }));
  handle('show', 'ui', id => { const p = lib.photos.get(id); if (p) shell.showItemInFolder(p.path); });
  handle('open-dest', 'ui', async id => { const j = id && org.read(id), d = j ? j.dest : dest; if (!TEST && fs.existsSync(d)) await shell.openPath(d); });
  handle('licenses', 'ui', () => shell.openPath(LICENSES));
  handle('privacy', 'ui', () => shell.openPath(path.join(LICENSES, '개인정보_안내.txt')));
  handle('get', 'ui', pub);
  handle('set', 'ui', part => { for (const k of ['cats', 'jev', 'over', 'people', 'bans', 'theme']) if (k in part) st[k] = part[k]; saveSt(); if ('theme' in part) nativeTheme.themeSource = ['light', 'dark'].includes(st.theme) ? st.theme : 'system'; if (part.jev) jev.reset(); return pub(); });
  handle('key', 'ui', async k => {
    if (k === null) { delete st.key; saveSt(); jev.reset(); return 'ok'; }
    k = String(k).trim(); if (!/^sk-or-[\w-]{20,200}$/.test(k)) return 'bad';
    if (!safeStorage.isEncryptionAvailable()) return 'nosafe';
    const r = await Jev.check(k); if (r === 'ok') { st.key = safeStorage.encryptString(k).toString('base64'); saveSt(); jev.reset(); } return r;
  });
  handle('clear-cache', 'ui', () => { if (busy) throw new Error('BUSY'); lib.clear(); for (const p of lib.photos.values()) p.hash = undefined; });
  handle('update', 'ui', () => checkUpdate(CONFIG.updateFeed, app.getVersion()));
  handle('open-update', 'ui', async () => { const u = await checkUpdate(CONFIG.updateFeed, app.getVersion()); if (u?.url) shell.openExternal(u.url); });

  handle('begin', 'engine', async id => { const k = await lib.known(id).catch(() => null); if (!k) flight.set(id, flight.get(id) || 1); return k; });
  handle('save', 'engine', (id, rec, thumb) => { flight.delete(id); lib.save(id, rec, thumb); return lib.photos.get(id)?.hash; });
  handle('patch', 'engine', (id, part) => lib.patch(id, part));
  handle('jev-state', 'engine', () => ({ on: !!(st.jev?.on && st.jev?.agreed) && jev.usable(), via: jev.via, why: jev.why }));
  handle('jev', 'engine', (task, images, criteria) => { if (!(st.jev?.on && st.jev?.agreed)) throw new Error('OFF'); if (task !== 'look' && task !== 'best') throw new Error('TASK'); return jev.ask(task, images, criteria); });
}

app.whenReady().then(() => {
  if (process.platform === 'darwin' && TEST) app.setActivationPolicy('accessory');
  if (!DEV || TEST) Menu.setApplicationMenu(null);
  st = readJson('settings.json', {}); nativeTheme.themeSource = ['light', 'dark'].includes(st.theme) ? st.theme : 'system';
  lib = new Library(data('cache')); org = new Organizer(data('journal'), f => (TEST && process.env.PT_TRASH ? fs.promises.rename(f, path.join(process.env.PT_TRASH, path.basename(f) + '.' + Date.now() + Math.random())) : shell.trashItem(f)));
  if (TEST && process.env.PT_TRASH) shell.trashItem = f => fs.promises.rename(f, path.join(process.env.PT_TRASH, path.basename(f)));
  jev = new Jev({
    relay: String(CONFIG.relayUrl || '').replace(/\/+$/, ''), version: app.getVersion(),
    getKey: () => { if (DEV && process.env.PT_KEY_ENV) return process.env.OPENROUTER_API_KEY; try { return st.key ? safeStorage.decryptString(Buffer.from(st.key, 'base64')) : null; } catch { return null; } },
    getToken: () => st.token, setToken: t => { if (t) st.token = t; else delete st.token; saveSt(); },
    onUse: (n, u) => { const m = st.use ||= { n: 0, tokens: 0, cost: 0 }; m.n += n; m.tokens += u.tokens; m.cost += u.cost; clearTimeout(jev.tm); jev.tm = setTimeout(saveSt, 2000); },
  });
  session.defaultSession.setPermissionRequestHandler((w, p, cb) => cb(false));
  session.defaultSession.webRequest.onBeforeRequest((d, cb) => cb({ cancel: !/^(pt|blob|data|devtools):/.test(d.url) }));   // 화면·분석 쪽은 인터넷에 못 나간다
  protocol.handle('pt', serve); wire(); openUi(); openEngine(); ui.webContents.on('dom-ready', () => { up.ui = true; link(); });
});
app.on('second-instance', () => { if (ui) { if (ui.isMinimized()) ui.restore(); ui.focus(); } });
app.on('window-all-closed', () => app.quit());
if (TEST) for (const n of ['before-quit', 'will-quit', 'quit', 'window-all-closed', 'render-process-gone', 'child-process-gone']) app.on(n, (e, w, d) => fs.appendFileSync(data('quit.log'), `${new Date().toISOString()} ${n} ${JSON.stringify(d || (w?.reason ? w : ''))} ${new Error().stack.split('\n').slice(2, 5).join('|')}\n`));
if (TEST) for (const n of ['SIGTERM', 'SIGHUP', 'SIGINT']) process.on(n, () => { fs.appendFileSync(data('quit.log'), n + '\n'); app.quit(); });
app.on('before-quit', e => { if (!busy) quitting = true; if (busy) { e.preventDefault(); org.stop = true; const w = setInterval(() => { if (!busy) { clearInterval(w); app.quit(); } }, 100); } });
app.on('will-quit', () => { app.exit(0); });
