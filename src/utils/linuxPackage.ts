import JSZip from 'jszip';
import { buildLinuxAppImage, buildLinuxDeb, withDesktopQuery, withDesktopRoute } from './executableGenerators.ts';

export interface LinuxBundleOptions {
  appUrl: string;
  iconPngBuffer?: Buffer | null;
  version?: string;
}

export async function buildLinuxBundleZip(options: LinuxBundleOptions): Promise<Buffer> {
  const safeUrl = withDesktopQuery(options.appUrl);
  const converterUrl = withDesktopRoute(options.appUrl, '/robloxtobloxd');
  const zip = new JSZip();

  // 1. Generate AppImage and .deb
  const appImageBuf = await buildLinuxAppImage(options);
  const debBuf = await buildLinuxDeb(options);

  // 2. Direct run script
  const runScript = `#!/usr/bin/env bash
set -e
echo "Starting Bloxd Studio for Linux..."
chmod +x ./Bloxd-Studio-1.0.0-x86_64.AppImage
./Bloxd-Studio-1.0.0-x86_64.AppImage "$@"
`;

  // 2b. Direct Roblox -> Bloxd converter launcher
  const converterScript = `#!/usr/bin/env bash
set -e
echo "Starting Roblox to Bloxd Converter..."
chmod +x ./Bloxd-Studio-1.0.0-x86_64.AppImage
./Bloxd-Studio-1.0.0-x86_64.AppImage --robloxtobloxd "$@"
`;

  // 3. Install script for Debian/Ubuntu
  const installDebScript = `#!/usr/bin/env bash
set -e
echo "Installing Bloxd Studio (.deb) to system..."
if command -v sudo >/dev/null 2>&1; then
  sudo dpkg -i ./bloxd-studio_1.0.0_amd64.deb || sudo apt-get install -f -y
else
  dpkg -i ./bloxd-studio_1.0.0_amd64.deb
fi
echo "Bloxd Studio installed successfully! Launch it from your applications menu or type 'bloxd-studio'."
`;

  // 4. Electron builder script for compiling from source if desired
  const electronPkg = JSON.stringify(
    {
      name: 'bloxd-studio-desktop',
      version: '1.0.0',
      description: 'Bloxd Studio Desktop Application for Linux',
      main: 'main.cjs',
      scripts: {
        start: 'electron .',
        'dist:linux': 'electron-builder --linux AppImage deb',
      },
      devDependencies: {
        electron: '^34.0.0',
        'electron-builder': '^25.1.8',
      },
      build: {
        appId: 'io.bloxd.studio',
        productName: 'Bloxd Studio',
        linux: {
          icon: 'bloxd_studio_logo.png',
          category: 'Development',
          target: ['AppImage', 'deb'],
        },
      },
    },
    null,
    2
  );

  const electronMain = `const { app, BrowserWindow, Menu, shell } = require('electron');
const path = require('path');

const APP_URL = process.env.BLOXD_STUDIO_URL || '${safeUrl}';
const CONVERTER_URL = '${converterUrl}';

function hasConverterArg(argv) {
  return argv.some((arg) => {
    const lower = String(arg || '').toLowerCase();
    return (
      lower === '--robloxtobloxd' ||
      lower === '--roblox-to-bloxd' ||
      lower === '--converter' ||
      /\\.(rbxlx|rbxmx|rblx|rbxl|rbxm|lua|luau)$/.test(lower)
    );
  });
}

function createWindow() {
  const startUrl = hasConverterArg(process.argv) ? CONVERTER_URL : APP_URL;
  const win = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1024,
    minHeight: 680,
    title: 'Bloxd Studio',
    icon: path.join(__dirname, 'bloxd_studio_logo.png'),
    autoHideMenuBar: true,
    backgroundColor: '#121214',
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  const menu = Menu.buildFromTemplate([
    {
      label: 'Tools',
      submenu: [
        { label: 'Bloxd Studio Editor', accelerator: 'CmdOrCtrl+Shift+S', click: () => win.loadURL(APP_URL) },
        { label: 'Roblox to Bloxd Converter', accelerator: 'CmdOrCtrl+Shift+R', click: () => win.loadURL(CONVERTER_URL) },
      ],
    },
  ]);
  Menu.setApplicationMenu(menu);

  win.webContents.setUserAgent(
    \`\${win.webContents.getUserAgent()} BloxdStudio-Desktop/1.0.0\`
  );
  win.webContents.on('will-navigate', (event, url) => {
    try {
      const parsed = new URL(url);
      if (parsed.pathname.startsWith('/download')) {
        event.preventDefault();
        win.loadURL(APP_URL);
      }
    } catch {
      // Ignore URL parse error
    }
  });

  win.loadURL(startUrl);
  win.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: 'deny' };
  });
}

app.whenReady().then(() => {
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
`;

  const readme = `BLOXD STUDIO FOR LINUX (v1.0.0)
================================

OPTION 1 - Standalone AppImage (Recommended, Zero Dependencies)
---------------------------------------------------------------
1. Extract this archive:
   tar -xzf Bloxd-Studio-Linux.tar.gz   (or unzip Bloxd-Studio-Linux.zip)
2. Make the AppImage executable:
   chmod +x Bloxd-Studio-1.0.0-x86_64.AppImage
3. Run it directly:
   ./Bloxd-Studio-1.0.0-x86_64.AppImage

OPTION 2 - Debian / Ubuntu Package (.deb)
-----------------------------------------
Install system-wide with:
   sudo dpkg -i bloxd-studio_1.0.0_amd64.deb
Or run:
   ./install-deb.sh

Built-in Roblox -> Bloxd Converter (.bloxdschem, .js, .bx, .png/.glb & CSS):
   ./launch-roblox-to-bloxd.sh
   ./Bloxd-Studio-1.0.0-x86_64.AppImage --robloxtobloxd
   roblox-to-bloxd   (installed by the .deb package, plus a desktop menu entry)
`;

  zip.file('Bloxd-Studio-1.0.0-x86_64.AppImage', appImageBuf, { unixPermissions: '755' });
  zip.file('bloxd-studio_1.0.0_amd64.deb', debBuf, { unixPermissions: '644' });
  zip.file('launch-bloxd-studio.sh', runScript, { unixPermissions: '755' });
  zip.file('launch-roblox-to-bloxd.sh', converterScript, { unixPermissions: '755' });
  zip.file('install-deb.sh', installDebScript, { unixPermissions: '755' });
  zip.file('README-LINUX.txt', readme);
  zip.file('electron/main.cjs', electronMain);
  zip.file('electron/package.json', electronPkg);

  if (options.iconPngBuffer && options.iconPngBuffer.length > 0) {
    zip.file('bloxd_studio_logo.png', options.iconPngBuffer);
    zip.file('assets/bloxd_studio_logo.png', options.iconPngBuffer);
    zip.file('electron/bloxd_studio_logo.png', options.iconPngBuffer);
  }

  return zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
}
