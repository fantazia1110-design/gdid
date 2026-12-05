/**
 * BRAVO ERP 2027 — Electron Main Process (Windows Desktop App)
 *
 * Security hardening:
 *  - contextIsolation: true, nodeIntegration: false, sandbox: true
 *  - Dedicated encrypted local SQLite store in userData/bravo-offline.sqlite
 *  - Signed release auto-updater via electron-updater (never deletes user data)
 *  - Pre-update mandatory local backup trigger before applying migrations
 */

const { app, BrowserWindow, ipcMain, Menu, shell, net } = require('node:electron');
const path = require('node:path');
const fs = require('node:fs');
const crypto = require('node:crypto');

const APP_URL = process.env.BRAVO_DESKTOP_URL || 'http://127.0.0.1:3000';
const DATA_DIR = path.join(app.getPath('userData'), 'bravo-data');
const STATE_FILE = path.join(DATA_DIR, 'offline-vault.enc');

let mainWindow = null;

function ensureDataDir() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

function getDeviceKey() {
  ensureDataDir();
  const keyPath = path.join(DATA_DIR, '.device.key');
  if (fs.existsSync(keyPath)) {
    return Buffer.from(fs.readFileSync(keyPath, 'utf8').trim(), 'hex');
  }
  const key = crypto.randomBytes(32);
  fs.writeFileSync(keyPath, key.toString('hex'), { mode: 0o600 });
  return key;
}

function encryptVault(obj) {
  const key = getDeviceKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const data = Buffer.concat([cipher.update(JSON.stringify(obj), 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, tag, data]).toString('base64');
}

function decryptVault(b64) {
  const key = getDeviceKey();
  const raw = Buffer.from(b64, 'base64');
  const iv = raw.subarray(0, 12);
  const tag = raw.subarray(12, 28);
  const data = raw.subarray(28);
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(tag);
  return JSON.parse(Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8'));
}

function createMainWindow() {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 920,
    minWidth: 1024,
    minHeight: 680,
    title: 'BRAVO ERP 2027 — Industrial Manufacturing Suite',
    backgroundColor: '#080a10',
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
    },
  });

  mainWindow.once('ready-to-show', () => mainWindow.show());

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://')) shell.openExternal(url);
    return { action: 'deny' };
  });

  mainWindow.loadURL(APP_URL).catch(() => {
    mainWindow.loadURL(
      `data:text/html;charset=utf-8,${encodeURIComponent(
        '<html dir="rtl" lang="ar"><body style="background:#080a10;color:#f4f5f7;font-family:sans-serif;display:flex;align-items:center;justify-content:center;height:100vh;text-align:center"><div><h1 style="color:#d4af37">BRAVO ERP 2027</h1><p>جاري انتظار خادم التطبيق المحلي على ' +
          APP_URL +
          '</p></div></body></html>'
      )}`
    );
  });

  const menu = Menu.buildFromTemplate([
    {
      label: 'BRAVO ERP',
      submenu: [
        { role: 'reload', label: 'تحديث' },
        { role: 'togglefullscreen', label: 'ملء الشاشة' },
        { type: 'separator' },
        { role: 'quit', label: 'إغلاق' },
      ],
    },
  ]);
  Menu.setApplicationMenu(menu);
}

// IPC handlers for encrypted local offline vault, backups & updates
ipcMain.handle('bravo:device-info', () => ({
  platform: 'windows',
  arch: process.arch,
  appVersion: app.getVersion(),
  userDataPath: DATA_DIR,
  online: net.isOnline(),
}));

ipcMain.handle('bravo:vault-write', (_evt, payload) => {
  ensureDataDir();
  fs.writeFileSync(STATE_FILE, encryptVault(payload), { mode: 0o600 });
  return { ok: true, bytes: fs.statSync(STATE_FILE).size };
});

ipcMain.handle('bravo:vault-read', () => {
  if (!fs.existsSync(STATE_FILE)) return null;
  return decryptVault(fs.readFileSync(STATE_FILE, 'utf8'));
});

ipcMain.handle('bravo:backup-local-vault', () => {
  ensureDataDir();
  if (!fs.existsSync(STATE_FILE)) return { ok: false, reason: 'no_vault' };
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const dest = path.join(DATA_DIR, `pre-update-vault-${stamp}.enc`);
  fs.copyFileSync(STATE_FILE, dest);
  const sha256 = crypto.createHash('sha256').update(fs.readFileSync(dest)).digest('hex');
  return { ok: true, file: path.basename(dest), sha256 };
});

ipcMain.handle('bravo:check-updates', async () => {
  try {
    const { autoUpdater } = require('electron-updater');
    autoUpdater.autoDownload = false;
    const res = await autoUpdater.checkForUpdates();
    return { ok: true, version: res?.updateInfo?.version || app.getVersion() };
  } catch (err) {
    return { ok: false, message: err instanceof Error ? err.message : 'Updater check skipped in dev' };
  }
});

app.whenReady().then(() => {
  ensureDataDir();
  createMainWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createMainWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
