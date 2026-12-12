// Farsi Insight - desktop wrapper (Electron)
// این فایل سرور داخلی برنامه را اجرا می‌کند و سپس برنامه را در یک پنجره نشان می‌دهد.
const { app, BrowserWindow, dialog, Menu, shell } = require('electron');
const { fork } = require('child_process');
const path = require('path');
const fs = require('fs');
const net = require('net');
const http = require('http');

let serverProcess = null;
let mainWindow = null;

const LOADING_HTML = 'data:text/html;charset=utf-8,' + encodeURIComponent(`
<html dir="rtl"><body style="font-family:Tahoma,sans-serif;background:#0f172a;color:#e2e8f0;
display:flex;align-items:center;justify-content:center;height:100vh;margin:0;flex-direction:column">
<h2>Farsi Insight</h2><p>در حال آماده‌سازی برنامه...</p></body></html>`);

function getFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.listen(0, '127.0.0.1', () => {
      const { port } = srv.address();
      srv.close(() => resolve(port));
    });
    srv.on('error', reject);
  });
}

function waitForServer(port, timeoutMs = 60000) {
  const start = Date.now();
  return new Promise((resolve, reject) => {
    const attempt = () => {
      const req = http.get({ host: '127.0.0.1', port, path: '/api/health', timeout: 1500 }, (res) => {
        res.resume();
        if (res.statusCode === 200) resolve();
        else retry();
      });
      req.on('error', retry);
      req.on('timeout', () => { req.destroy(); retry(); });
    };
    const retry = () => {
      if (Date.now() - start > timeoutMs) reject(new Error('سرور برنامه در زمان مناسب آماده نشد.'));
      else setTimeout(attempt, 400);
    };
    attempt();
  });
}

function prepareUserFolders() {
  const userData = app.getPath('userData');
  const dataDir = path.join(userData, 'data');
  const modelsDir = path.join(userData, 'models_cache');
  fs.mkdirSync(dataDir, { recursive: true });
  fs.mkdirSync(modelsDir, { recursive: true });
  // کپی فایل‌های اولیه مدل‌ها (فقط فایل‌هایی که وجود ندارند)
  const seed = path.join(process.resourcesPath || '', 'models_seed');
  if (app.isPackaged && fs.existsSync(seed)) {
    try { fs.cpSync(seed, modelsDir, { recursive: true, force: false, errorOnExist: false }); } catch (_) {}
  }
  return { dataDir, modelsDir, userData };
}

async function startServer() {
  const { dataDir, modelsDir, userData } = prepareUserFolders();
  const port = await getFreePort();
  const root = app.getAppPath();
  const serverFile = path.join(root, 'server-dist', 'server.mjs');

  serverProcess = fork(serverFile, [], {
    cwd: userData,
    env: {
      ...process.env,
      ELECTRON_RUN_AS_NODE: '1',
      NODE_ENV: 'production',
      PORT: String(port),
      HOST: '127.0.0.1',
      DATA_DIR: dataDir,
      MODELS_DIR: modelsDir,
      APP_DIST: path.join(root, 'dist'),
    },
    stdio: 'ignore',
  });
  serverProcess.on('exit', (code) => {
    serverProcess = null;
    if (!app.isQuitting && code) {
      dialog.showErrorBox('Farsi Insight', 'سرور داخلی برنامه به صورت غیرمنتظره بسته شد.');
      app.quit();
    }
  });

  await waitForServer(port);
  return port;
}

async function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 900,
    minHeight: 600,
    backgroundColor: '#0f172a',
    title: 'Farsi Insight',
    autoHideMenuBar: true,
    webPreferences: { contextIsolation: true, nodeIntegration: false },
  });
  Menu.setApplicationMenu(null);
  mainWindow.loadURL(LOADING_HTML);

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: 'deny' };
  });

  try {
    const port = await startServer();
    await mainWindow.loadURL(`http://127.0.0.1:${port}`);
  } catch (err) {
    dialog.showErrorBox('Farsi Insight', String(err && err.message ? err.message : err));
    app.quit();
  }
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });
  app.whenReady().then(createWindow);
  app.on('before-quit', () => {
    app.isQuitting = true;
    if (serverProcess) serverProcess.kill();
  });
  app.on('window-all-closed', () => app.quit());
}
