const { app, BrowserWindow, Menu, shell, dialog } = require('electron');
const { spawn } = require('child_process');
const http = require('http');
const net = require('net');
const path = require('path');
const fs = require('fs');

let serverProcess = null;
let mainWindow = null;

function findFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address();
      const port = typeof addr === 'object' && addr ? addr.port : 3000;
      srv.close(() => resolve(port));
    });
  });
}

function waitForHealth(url, timeoutMs = 20000) {
  const started = Date.now();
  return new Promise((resolve, reject) => {
    const check = () => {
      const req = http.get(url, (res) => {
        res.resume();
        if (res.statusCode && res.statusCode >= 200 && res.statusCode < 400) {
          resolve();
        } else if (Date.now() - started > timeoutMs) {
          reject(new Error(`Server responded with HTTP ${res.statusCode}`));
        } else {
          setTimeout(check, 200);
        }
      });
      req.on('error', () => {
        if (Date.now() - started > timeoutMs) {
          reject(new Error('Timed out waiting for local Bloxd Studio server'));
        } else {
          setTimeout(check, 200);
        }
      });
      req.setTimeout(1500, () => {
        req.destroy();
      });
    };
    check();
  });
}

function resolveAppRoot() {
  if (app.isPackaged) {
    return path.join(process.resourcesPath, 'bloxd-app');
  }
  return path.resolve(__dirname, '..');
}

function resolveServerEntry(appRoot) {
  const bundledCjs = path.join(appRoot, 'dist-server', 'server.cjs');
  if (fs.existsSync(bundledCjs)) return bundledCjs;
  const bundledMjs = path.join(appRoot, 'dist-server', 'server.mjs');
  if (fs.existsSync(bundledMjs)) return bundledMjs;
  return null;
}

async function startLocalServer(appRoot) {
  const entry = resolveServerEntry(appRoot);
  if (!entry) {
    throw new Error('Could not find compiled server bundle (dist-server/server.mjs). Run npm run build && npm run build:server first.');
  }

  const port = await findFreePort();
  const env = {
    ...process.env,
    NODE_ENV: 'production',
    HOST: '127.0.0.1',
    PORT: String(port),
    BLOXD_APP_ROOT: appRoot,
    ELECTRON_RUN_AS_NODE: '1',
  };

  serverProcess = spawn(process.execPath, [entry], {
    cwd: appRoot,
    env,
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  serverProcess.stdout?.on('data', (d) => process.stdout.write(`[server] ${d}`));
  serverProcess.stderr?.on('data', (d) => process.stderr.write(`[server] ${d}`));

  const url = `http://127.0.0.1:${port}`;
  await waitForHealth(`${url}/api/health`);
  return url;
}

function stopLocalServer() {
  if (serverProcess && !serverProcess.killed) {
    try {
      serverProcess.kill('SIGTERM');
    } catch {
      // Ignore cleanup errors
    }
    serverProcess = null;
  }
}

function shouldStartOnConverter(argv) {
  return argv.some((arg) => {
    const lower = String(arg || '').toLowerCase();
    return (
      lower === '--robloxtobloxd' ||
      lower === '--roblox-to-bloxd' ||
      lower === '--converter' ||
      /\.(rbxlx|rbxmx|rblx|rbxl|rbxm|lua|luau)$/.test(lower)
    );
  });
}

function resolveRouteUrl(baseUrl, routePath) {
  try {
    const parsed = new URL(baseUrl);
    parsed.pathname = routePath;
    return parsed.toString();
  } catch {
    return `${String(baseUrl).replace(/\/+$/, '')}${routePath}`;
  }
}

async function createWindow() {
  const remoteUrl = process.env.BLOXD_STUDIO_URL;
  let targetUrl = remoteUrl;

  if (!targetUrl) {
    const appRoot = resolveAppRoot();
    targetUrl = await startLocalServer(appRoot);
  }

  const converterUrl = resolveRouteUrl(targetUrl, '/robloxtobloxd');
  const initialUrl = shouldStartOnConverter(process.argv) ? converterUrl : targetUrl;

  const iconCandidate = path.join(
    resolveAppRoot(),
    'public',
    'assets',
    'aistudio',
    'bloxd_studio_logo_9c6320de.png'
  );

  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1024,
    minHeight: 680,
    title: 'Bloxd Studio',
    icon: fs.existsSync(iconCandidate) ? iconCandidate : undefined,
    autoHideMenuBar: true,
    backgroundColor: '#121214',
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  const menuTemplate = [
    ...(process.platform === 'darwin' ? [{ role: 'appMenu' }] : []),
    {
      label: 'Tools',
      submenu: [
        {
          label: 'Bloxd Studio Editor',
          accelerator: 'CmdOrCtrl+Shift+S',
          click: () => mainWindow && mainWindow.loadURL(targetUrl),
        },
        {
          label: 'Roblox to Bloxd Converter',
          accelerator: 'CmdOrCtrl+Shift+R',
          click: () => mainWindow && mainWindow.loadURL(converterUrl),
        },
      ],
    },
    { role: 'editMenu' },
    { role: 'viewMenu' },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(menuTemplate));

  // Inject desktop app identifier into the window user agent
  mainWindow.webContents.setUserAgent(
    `${mainWindow.webContents.getUserAgent()} BloxdStudio-Desktop/1.0.0`
  );

  // In the desktop app, prevent navigating to the download page
  mainWindow.webContents.on('will-navigate', (event, url) => {
    try {
      const parsed = new URL(url);
      if (parsed.pathname.startsWith('/download')) {
        event.preventDefault();
        mainWindow.loadURL(targetUrl);
      }
    } catch {
      // Ignore URL parse error
    }
  });

  mainWindow.loadURL(initialUrl);
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: 'deny' };
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

app.whenReady().then(async () => {
  try {
    await createWindow();
  } catch (err) {
    dialog.showErrorBox(
      'Bloxd Studio failed to start',
      err && err.message ? err.message : String(err)
    );
    stopLocalServer();
    app.quit();
  }

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow().catch(() => {});
    }
  });
});

app.on('before-quit', () => {
  stopLocalServer();
});

app.on('window-all-closed', () => {
  stopLocalServer();
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
