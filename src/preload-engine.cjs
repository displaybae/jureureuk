const { contextBridge, ipcRenderer } = require('electron');
const CALLS = ['begin', 'save', 'patch', 'jev', 'jev-state'];
contextBridge.exposeInMainWorld('pc', { call: (n, ...a) => (CALLS.includes(n) ? ipcRenderer.invoke(n, ...a) : Promise.reject(new Error('NO'))) });
ipcRenderer.on('port', e => window.postMessage('pt-port', 'pt://app', e.ports));
