const { app, BrowserWindow, ipcMain, shell } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const http = require('node:http');
const { pathToFileURL } = require('node:url');
const { getMcDir, launchRealMinecraft } = require('./mcRunner.cjs');

let mainWindow = null;
let localPort = 0;

if (process.defaultApp && process.argv.length >= 2) {
  app.setAsDefaultProtocolClient('lenzylauncher', process.execPath, [path.resolve(process.argv[1])]);
} else {
  app.setAsDefaultProtocolClient('lenzylauncher');
}

const gotTheLock = app.requestSingleInstanceLock();
if (!gotTheLock) {
  app.quit();
} else {
  app.on('second-instance', (_event, argv) => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
    const deepUrl = argv.find((a) => typeof a === 'string' && a.startsWith('lenzylauncher://'));
    if (deepUrl) handleProtocolLaunch(deepUrl);
  });
}

function getFreePort() {
  return new Promise((resolve, reject) => {
    const srv = http.createServer();
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address();
      const port = typeof addr === 'object' && addr ? addr.port : 34120;
      srv.close(() => resolve(port));
    });
    srv.on('error', reject);
  });
}

async function startBundledBackend() {
  const remoteUrl = process.env.LENZY_REMOTE_URL;
  if (remoteUrl && remoteUrl.startsWith('http')) {
    return remoteUrl;
  }

  const appBundleDir = path.join(__dirname, 'app');
  const bundledServerPath = path.join(appBundleDir, 'server.cjs');
  if (!fs.existsSync(bundledServerPath)) {
    return 'http://localhost:3000';
  }

  localPort = await getFreePort();
  process.env.NODE_ENV = 'production';
  process.env.PORT = String(localPort);

  // Switch cwd to desktop/app so Express serves dist/ and reads firebase-applet-config.json cleanly
  process.chdir(appBundleDir);
  require(bundledServerPath);
  return `http://127.0.0.1:${localPort}`;
}

function handleProtocolLaunch(uriStr) {
  try {
    const u = new URL(uriStr);
    const payload = {
      versionId: u.searchParams.get('version') || '1.21.11-Fabric',
      username: u.searchParams.get('user') || 'LenzyPlayer',
      ramMb: Number(u.searchParams.get('ram') || 4096),
      serverAddress: u.searchParams.get('server') || '',
      mods: [],
    };
    if (mainWindow) {
      mainWindow.webContents.send('lenzy:deep-link', payload);
    }
    void launchRealMinecraft(payload, (progress) => {
      mainWindow?.webContents.send('lenzy:mc-progress', progress);
    });
  } catch {
    // ignore invalid protocol URI
  }
}

async function createWindow() {
  const targetUrl = await startBundledBackend();

  mainWindow = new BrowserWindow({
    width: 1320,
    height: 840,
    minWidth: 960,
    minHeight: 640,
    title: 'LenzyLauncher — Haqiqiy Minecraft',
    backgroundColor: '#070A0E',
    autoHideMenuBar: true,
    icon: path.join(__dirname, 'build', process.platform === 'win32' ? 'icon.ico' : 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: 'deny' };
  });

  await mainWindow.loadURL(targetUrl);

  const initialDeepUrl = process.argv.find((a) => typeof a === 'string' && a.startsWith('lenzylauncher://'));
  if (initialDeepUrl) {
    handleProtocolLaunch(initialDeepUrl);
  }
}

ipcMain.handle('lenzy:launch-minecraft', async (_event, payload) => {
  return launchRealMinecraft(payload || {}, (progress) => {
    mainWindow?.webContents.send('lenzy:mc-progress', progress);
  });
});

ipcMain.handle('lenzy:open-mc-dir', async () => {
  const dir = getMcDir();
  fs.mkdirSync(dir, { recursive: true });
  await shell.openPath(dir);
  return dir;
});

app.whenReady().then(createWindow);

app.on('open-url', (event, url) => {
  event.preventDefault();
  handleProtocolLaunch(url);
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
