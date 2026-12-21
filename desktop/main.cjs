// Desktop window for Late to the Gallows. Serves the game folder over a private scheme, so nothing touches the network.
const { app, BrowserWindow, protocol, net, Menu } = require('electron'); const path = require('node:path'); const { pathToFileURL } = require('node:url');
const root = app.isPackaged ? path.join(process.resourcesPath, 'game') : path.join(__dirname, '..');
protocol.registerSchemesAsPrivileged([{ scheme:'game', privileges:{ standard:true, secure:true, supportFetchAPI:true } }]);
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
app.whenReady().then(() => {
  protocol.handle('game', q => { const f = path.normalize(path.join(root, decodeURIComponent(new URL(q.url).pathname))); if (f !== root && !f.startsWith(root + path.sep)) return new Response('', { status:403 }); return net.fetch(pathToFileURL(f).toString()); });
  Menu.setApplicationMenu(null);
  const w = new BrowserWindow({ width:1600, height:900, minWidth:800, minHeight:450, backgroundColor:'#1d1118', title:'Late to the Gallows', fullscreen:!process.argv.includes('--window'), webPreferences:{ contextIsolation:true, sandbox:true, nodeIntegration:false } });
  w.webContents.on('before-input-event', (e, i) => { if (i.type === 'keyDown' && (i.key === 'F11' || (i.alt && i.key === 'Enter'))) { w.setFullScreen(!w.isFullScreen()); e.preventDefault(); } });
  w.webContents.setWindowOpenHandler(() => ({ action:'deny' })); w.webContents.on('will-navigate', e => e.preventDefault());
  w.loadURL('game://local/index.html');
});
app.on('window-all-closed', () => app.quit());
