// IMPACT Learning World for Windows: Electron shell around the React app in dist/.
const { app, BrowserWindow, Menu, shell, ipcMain, session } = require('electron');
const path = require('node:path');
const { initUpdater } = require('./updater.cjs');

const DEV_URL = process.env.IMPACT_DEV_URL; // set to the Vite dev server URL when developing
const SITE = 'https://impactlearningworld.com/';

// The app was called "IMPACT Learning Hub" before. Its data stays in that
// folder, so a PC that updates keeps its sign-in and downloads.
app.setPath('userData', path.join(app.getPath('appData'), 'IMPACT Learning Hub'));

// One window per PC: a second launch focuses the first.
if (!app.requestSingleInstanceLock()) app.quit();

let win = null;
let updater = null;

function createWindow() {
  win = new BrowserWindow({
    width: 1366, height: 860, minWidth: 1100, minHeight: 680,
    show: false, backgroundColor: '#F6F7FB', title: 'IMPACT Learning World',
    icon: path.join(__dirname, '..', 'build', 'icon.png'),
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: true,
    },
  });
  Menu.setApplicationMenu(null);

  // Links to the website, live classes and recordings open in the normal browser.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https:\/\//i.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (e, url) => {
    const inside = DEV_URL ? url.startsWith(DEV_URL) : url.startsWith('file://');
    if (!inside) { e.preventDefault(); if (/^https:\/\//i.test(url)) shell.openExternal(url); }
  });
  win.once('ready-to-show', () => win.show());
  if (DEV_URL) win.loadURL(DEV_URL);
  else win.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
}

// Website pages (class hub, workspace, library) open in an app window that is
// already signed in: the renderer passes its Supabase session in the URL hash,
// which never reaches the server. Only impactlearningworld.com may load here.
let webWin = null;
const SITE_ORIGIN = new URL(SITE).origin;
const onSite = (url) => { try { return new URL(url).origin === SITE_ORIGIN; } catch { return false; } };

function openWeb({ path: p, at, rt } = {}) {
  if (typeof p !== 'string' || !/^\/(?!\/)[\w\-./?=&%#]*$/.test(p)) return false;
  const sep = p.includes('?') ? '&' : '?';
  let url = SITE_ORIGIN + p + sep + 'app=1';
  if (typeof at === 'string' && typeof rt === 'string' && at && rt) {
    url += `#at=${encodeURIComponent(at)}&rt=${encodeURIComponent(rt)}`;
  }
  if (!webWin || webWin.isDestroyed()) {
    webWin = new BrowserWindow({
      width: 1280, height: 860, minWidth: 900, minHeight: 600,
      parent: undefined, show: false, backgroundColor: '#F7F5F0', title: 'IMPACT Learning World',
      icon: path.join(__dirname, '..', 'build', 'icon.png'),
      autoHideMenuBar: true,
      webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: true },
    });
    webWin.webContents.setWindowOpenHandler(({ url: u }) => {
      if (/^https:\/\//i.test(u)) shell.openExternal(u);
      return { action: 'deny' };
    });
    webWin.webContents.on('will-navigate', (e, u) => {
      if (!onSite(u)) { e.preventDefault(); if (/^https:\/\//i.test(u)) shell.openExternal(u); }
    });
    webWin.once('ready-to-show', () => webWin.show());
  }
  webWin.loadURL(url);
  if (webWin.isMinimized()) webWin.restore();
  webWin.focus();
  return true;
}

app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });

app.whenReady().then(() => {
  // A page loaded from disk sends no referrer; the lesson video CDN expects the IMPACT site.
  session.defaultSession.webRequest.onBeforeSendHeaders({ urls: ['https://*.b-cdn.net/*'] }, (d, cb) => {
    d.requestHeaders.Referer = SITE;
    cb({ requestHeaders: d.requestHeaders });
  });
  // Only the microphone (and fullscreen video) may be asked for.
  session.defaultSession.setPermissionRequestHandler((_wc, perm, cb) => cb(perm === 'media' || perm === 'fullscreen'));

  ipcMain.handle('impact:version', () => app.getVersion());
  ipcMain.handle('impact:update:status', () => updater.status());
  ipcMain.handle('impact:update:check', () => updater.check());
  ipcMain.handle('impact:update:install', () => updater.install());
  ipcMain.handle('impact:open-web', (_e, args) => openWeb(args));

  createWindow();
  updater = initUpdater({ onStatus: (s) => { if (win && !win.isDestroyed()) win.webContents.send('impact:update', s); } });
});

app.on('window-all-closed', () => app.quit());
