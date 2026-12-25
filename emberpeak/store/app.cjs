// The Windows app: one window that shows the web build from inside the app, with no internet needed.
const { app, BrowserWindow, Menu, net, protocol, shell } = require('electron'), path = require('node:path'), { pathToFileURL } = require('node:url');
const root = path.join(__dirname, 'web');
protocol.registerSchemesAsPrivileged([{ scheme: 'game', privileges: { standard: true, secure: true, supportFetchAPI: true } }]);
if (!app.requestSingleInstanceLock()) app.quit();
app.whenReady().then(() => {
  protocol.handle('game', q => { const f = path.normalize(path.join(root, decodeURIComponent(new URL(q.url).pathname))); return f.startsWith(root + path.sep) ? net.fetch(pathToFileURL(f).href) : new Response('Not found', { status: 404 }); });
  Menu.setApplicationMenu(null);
  const w = new BrowserWindow({ width: 1280, height: 800, minWidth: 900, minHeight: 600, backgroundColor: '#07201e', title: 'Dragon Master', icon: path.join(root, 'icon.png'), show: false, webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true } });
  w.once('ready-to-show', () => { w.maximize(); w.show(); });
  w.webContents.on('before-input-event', (e, k) => { if (k.type === 'keyDown' && k.key === 'F11') { w.setFullScreen(!w.isFullScreen()); e.preventDefault(); } });
  w.webContents.setWindowOpenHandler(({ url }) => { if (url.startsWith('https:')) shell.openExternal(url); return { action: 'deny' }; }); w.webContents.on('will-navigate', (e, url) => { if (!url.startsWith('game://')) e.preventDefault(); });
  w.loadURL('game://play/index.html');
});
app.on('second-instance', () => { const w = BrowserWindow.getAllWindows()[0]; if (w) { if (w.isMinimized()) w.restore(); w.focus(); } });
app.on('window-all-closed', () => app.quit());
