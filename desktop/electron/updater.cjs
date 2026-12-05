// Automatic updates for the installed app. Each new version is a GitHub Release on the IMPACT repo
// (package.json → build.publish). It downloads quietly; it installs when the app closes or on "Restart now".
const { app } = require('electron');

let autoUpdater = null;
try { ({ autoUpdater } = require('electron-updater')); } catch { /* updater not packaged: stay off */ }

const CHECK_EVERY_MS = 6 * 3600 * 1000;

function initUpdater({ onStatus = () => {} } = {}) {
  const status = { enabled: false, state: 'off', version: null, percent: null, error: null };
  const emit = (patch) => { Object.assign(status, patch); onStatus({ ...status }); };

  if (!autoUpdater || !app.isPackaged) return { status: () => ({ ...status }), check: async () => ({ ...status }), install: () => false };

  status.enabled = true; status.state = 'idle';
  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.allowPrerelease = false;
  autoUpdater.logger = null;

  autoUpdater.on('checking-for-update', () => emit({ state: 'checking', error: null }));
  autoUpdater.on('update-available', (i) => emit({ state: 'downloading', version: i?.version ?? null, percent: 0 }));
  autoUpdater.on('update-not-available', () => emit({ state: 'current', percent: null }));
  autoUpdater.on('download-progress', (p) => emit({ state: 'downloading', percent: Math.round(p?.percent ?? 0) }));
  autoUpdater.on('update-downloaded', (i) => emit({ state: 'ready', version: i?.version ?? status.version, percent: 100 }));
  // being offline is normal: try again later
  autoUpdater.on('error', (e) => emit({ state: status.state === 'ready' ? 'ready' : 'idle', error: String(e?.message ?? e).slice(0, 200) }));

  const check = async () => { try { await autoUpdater.checkForUpdates(); } catch { /* reported through 'error' */ } return { ...status }; };
  setTimeout(check, 20000);
  setInterval(check, CHECK_EVERY_MS).unref?.();

  return {
    status: () => ({ ...status }),
    check,
    install: () => {
      if (status.state !== 'ready') return false;
      setImmediate(() => autoUpdater.quitAndInstall(true, true));
      return true;
    },
  };
}

module.exports = { initUpdater };
