const { contextBridge, ipcRenderer, webUtils } = require('electron');
const CALLS = ['pick', 'scan', 'ext', 'dest', 'organize', 'resume', 'undo', 'stop', 'history', 'safe-name', 'trash', 'show', 'open-dest', 'licenses', 'privacy', 'get', 'set', 'key', 'clear-cache', 'update', 'open-update'];
const EVENTS = ['count', 'op', 'engine-down'];
contextBridge.exposeInMainWorld('pc', {
  call: (n, ...a) => (CALLS.includes(n) ? ipcRenderer.invoke(n, ...a) : Promise.reject(new Error('NO'))),
  on: (n, f) => { if (EVENTS.includes(n)) ipcRenderer.on(n, (e, x) => f(x)); },
  pathOf: f => webUtils.getPathForFile(f), win: process.platform === 'win32',
});
ipcRenderer.on('port', e => window.postMessage('pt-port', 'pt://app', e.ports));
