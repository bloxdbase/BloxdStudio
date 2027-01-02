import JSZip from 'jszip';
import { buildMacOsDmg, sanitizeWindowsAppUrl, withDesktopRoute } from './executableGenerators.ts';

export interface MacOsBundleOptions {
  appUrl: string;
  iconPngBuffer?: Buffer | null;
}

export async function buildMacOsBundleZip(options: MacOsBundleOptions): Promise<Buffer> {
  const baseSafeUrl = sanitizeWindowsAppUrl(options.appUrl);
  const safeUrl = `${baseSafeUrl}${baseSafeUrl.includes('?') ? '&' : '?'}desktop=1`;
  const converterUrl = withDesktopRoute(options.appUrl, '/robloxtobloxd');
  const zip = new JSZip();
  const dmgBuffer = await buildMacOsDmg(options);

  const launchCommand = `#!/bin/bash
set -e
DATA_DIR="$HOME/Library/Application Support/BloxdStudio"
PROFILE_DIR="$DATA_DIR/Profile"
APP_URL="${safeUrl}"
CONVERTER_URL="${converterUrl}"
if [ -f "$DATA_DIR/app-url.txt" ]; then
  SAVED_URL="$(cat "$DATA_DIR/app-url.txt" | tr -d '\\r\\n')"
  if [ -n "$SAVED_URL" ]; then
    APP_URL="$SAVED_URL"
  fi
fi

case "\${1:-}" in
  --robloxtobloxd|--roblox-to-bloxd|--converter)
    APP_URL="$CONVERTER_URL"
    shift
    ;;
  *.rbxlx|*.rbxmx|*.rblx|*.rbxl|*.rbxm|*.lua|*.luau)
    APP_URL="$CONVERTER_URL"
    ;;
esac

mkdir -p "$PROFILE_DIR"

CHROME_BIN="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
BRAVE_BIN="/Applications/Brave Browser.app/Contents/MacOS/Brave Browser"
EDGE_BIN="/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge"
ARC_BIN="/Applications/Arc.app/Contents/MacOS/Arc"

if [ -x "$CHROME_BIN" ]; then
  exec "$CHROME_BIN" --app="$APP_URL" --user-data-dir="$PROFILE_DIR" >/dev/null 2>&1 &
  exit 0
fi

if [ -x "$EDGE_BIN" ]; then
  exec "$EDGE_BIN" --app="$APP_URL" --user-data-dir="$PROFILE_DIR" >/dev/null 2>&1 &
  exit 0
fi

if [ -x "$BRAVE_BIN" ]; then
  exec "$BRAVE_BIN" --app="$APP_URL" --user-data-dir="$PROFILE_DIR" >/dev/null 2>&1 &
  exit 0
fi

if [ -x "$ARC_BIN" ]; then
  open -a "Arc" "$APP_URL"
  exit 0
fi

open "$APP_URL"
`;

  const converterCommand = `#!/bin/bash
set -e
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
exec "$SCRIPT_DIR/Launch Bloxd Studio.command" --robloxtobloxd "$@"
`;

  const installCommand = `#!/bin/bash
set -e
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
APP_URL="${safeUrl}"
DATA_DIR="$HOME/Library/Application Support/BloxdStudio"
mkdir -p "$DATA_DIR/Profile"
printf "%s" "$APP_URL" > "$DATA_DIR/app-url.txt"

TARGET_DIR="/Applications"
if [ ! -w "$TARGET_DIR" ]; then
  TARGET_DIR="$HOME/Applications"
  mkdir -p "$TARGET_DIR"
fi

APP_BUNDLE="$TARGET_DIR/Bloxd Studio.app"
rm -rf "$APP_BUNDLE"
mkdir -p "$APP_BUNDLE/Contents/MacOS"
mkdir -p "$APP_BUNDLE/Contents/Resources"

cat > "$APP_BUNDLE/Contents/Info.plist" << 'PLIST_EOF'
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleDevelopmentRegion</key>
  <string>en</string>
  <key>CFBundleExecutable</key>
  <string>Bloxd Studio</string>
  <key>CFBundleIconFile</key>
  <string>AppIcon</string>
  <key>CFBundleIdentifier</key>
  <string>io.bloxd.studio</string>
  <key>CFBundleInfoDictionaryVersion</key>
  <string>6.0</string>
  <key>CFBundleName</key>
  <string>Bloxd Studio</string>
  <key>CFBundleDisplayName</key>
  <string>Bloxd Studio</string>
  <key>CFBundlePackageType</key>
  <string>APPL</string>
  <key>CFBundleShortVersionString</key>
  <string>1.0.0</string>
  <key>CFBundleVersion</key>
  <string>1</string>
  <key>LSMinimumSystemVersion</key>
  <string>11.0</string>
  <key>NSHighResolutionCapable</key>
  <true/>
</dict>
</plist>
PLIST_EOF

cp "$SCRIPT_DIR/Launch Bloxd Studio.command" "$APP_BUNDLE/Contents/MacOS/Bloxd Studio"
chmod +x "$APP_BUNDLE/Contents/MacOS/Bloxd Studio"

PNG_SRC="$SCRIPT_DIR/assets/bloxd_studio_logo.png"
if [ -f "$PNG_SRC" ] && command -v sips >/dev/null 2>&1 && command -v iconutil >/dev/null 2>&1; then
  ICONSET_DIR="$DATA_DIR/AppIcon.iconset"
  rm -rf "$ICONSET_DIR"
  mkdir -p "$ICONSET_DIR"
  sips -z 16 16     "$PNG_SRC" --out "$ICONSET_DIR/icon_16x16.png" >/dev/null 2>&1 || true
  sips -z 32 32     "$PNG_SRC" --out "$ICONSET_DIR/icon_16x16@2x.png" >/dev/null 2>&1 || true
  sips -z 32 32     "$PNG_SRC" --out "$ICONSET_DIR/icon_32x32.png" >/dev/null 2>&1 || true
  sips -z 64 64     "$PNG_SRC" --out "$ICONSET_DIR/icon_32x32@2x.png" >/dev/null 2>&1 || true
  sips -z 128 128   "$PNG_SRC" --out "$ICONSET_DIR/icon_128x128.png" >/dev/null 2>&1 || true
  sips -z 256 256   "$PNG_SRC" --out "$ICONSET_DIR/icon_128x128@2x.png" >/dev/null 2>&1 || true
  sips -z 256 256   "$PNG_SRC" --out "$ICONSET_DIR/icon_256x256.png" >/dev/null 2>&1 || true
  sips -z 512 512   "$PNG_SRC" --out "$ICONSET_DIR/icon_256x256@2x.png" >/dev/null 2>&1 || true
  sips -z 512 512   "$PNG_SRC" --out "$ICONSET_DIR/icon_512x512.png" >/dev/null 2>&1 || true
  iconutil -c icns "$ICONSET_DIR" -o "$APP_BUNDLE/Contents/Resources/AppIcon.icns" >/dev/null 2>&1 || true
  rm -rf "$ICONSET_DIR"
fi

xattr -cr "$APP_BUNDLE" >/dev/null 2>&1 || true

echo ""
echo "Bloxd Studio installed to: $APP_BUNDLE"
echo "Launching Bloxd Studio..."
open "$APP_BUNDLE"
`;

  const uninstallCommand = `#!/bin/bash
set -e
rm -rf "/Applications/Bloxd Studio.app" "$HOME/Applications/Bloxd Studio.app" "$HOME/Library/Application Support/BloxdStudio"
echo "Bloxd Studio has been removed from this Mac."
`;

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
    backgroundColor: '#0f172a',
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  const menu = Menu.buildFromTemplate([
    { role: 'appMenu' },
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

  const electronPkg = JSON.stringify(
    {
      name: 'bloxd-studio-desktop',
      version: '1.0.0',
      description: 'Bloxd Studio Desktop Application for macOS (Apple Silicon & Intel)',
      main: 'main.cjs',
      scripts: {
        start: 'electron .',
        'dist:mac': 'electron-builder --mac dmg zip',
      },
      devDependencies: {
        electron: '^34.0.0',
        'electron-builder': '^25.1.8',
      },
      build: {
        appId: 'io.bloxd.studio',
        productName: 'Bloxd Studio',
        mac: {
          category: 'public.app-category.developer-tools',
          icon: 'bloxd_studio_logo.png',
          target: [
            { target: 'dmg', arch: ['arm64', 'x64'] },
            { target: 'zip', arch: ['arm64', 'x64'] },
          ],
        },
      },
    },
    null,
    2
  );

  const buildDmgCommand = `#!/bin/bash
set -e
cd "$(dirname "$0")"
if ! command -v node >/dev/null 2>&1; then
  echo "Node.js is required to compile Bloxd Studio.dmg."
  echo "Install Node.js LTS from https://nodejs.org/ and re-run."
  exit 1
fi
echo "Installing Electron packager..."
npm install
echo "Building Bloxd Studio .dmg (Apple Silicon + Intel)..."
npm run dist:mac
echo "Done! Check the dist/ folder for Bloxd Studio .dmg"
open dist/
`;

  const readmeTxt = `BLOXD STUDIO FOR macOS (Apple Silicon & Intel, v1.0.0)
=======================================================

OPTION 1 - Instant macOS .app Installer (Recommended, Zero Dependencies)
------------------------------------------------------------------------
1. Extract this ZIP archive in Downloads.
2. Double-click "Install Bloxd Studio (macOS).command" (or right-click -> Open
   if macOS Gatekeeper asks the first time).
   - Creates "/Applications/Bloxd Studio.app" with the official Bloxd Studio icon.
   - Opens Bloxd Studio in its own dedicated macOS desktop window.
3. Or run "Launch Bloxd Studio.command" at any time.
4. To convert Roblox games (.rbxlx/.rbxmx) & Luau scripts to .bloxdschem, .js, .bx,
   and texture packs (.png/.glb + CSS), run "Roblox to Bloxd Converter.command"
   or pass --robloxtobloxd to Bloxd-Studio-1.0.0.dmg.

To uninstall later, run "Uninstall Bloxd Studio (macOS).command".

OPTION 2 - Real Standalone .DMG & .APP (Electron + server.ts)
-------------------------------------------------------------
On GitHub, every push to main runs "Build Desktop Installers (.exe, .dmg & .deb)"
under the Actions tab and outputs:
  - Bloxd Studio-1.0.0-mac-arm64.dmg (Apple Silicon)
  - Bloxd Studio-1.0.0-mac-x64.dmg (Intel)
  Both bundle server.ts locally so all API routes work offline/locally.

Or build locally with Node.js:
1. Open the "electron" folder.
2. Run "Build-macOS-DMG.command".
3. Your .dmg and .app appear inside electron/dist/.
`;

  zip.file('Bloxd-Studio-1.0.0.dmg', dmgBuffer, { unixPermissions: '755' });
  zip.file('Install Bloxd Studio (macOS).command', installCommand, { unixPermissions: '755' });
  zip.file('Launch Bloxd Studio.command', launchCommand, { unixPermissions: '755' });
  zip.file('Roblox to Bloxd Converter.command', converterCommand, { unixPermissions: '755' });
  zip.file('Uninstall Bloxd Studio (macOS).command', uninstallCommand, { unixPermissions: '755' });
  zip.file('electron/main.cjs', electronMain);
  zip.file('electron/package.json', electronPkg);
  zip.file('electron/Build-macOS-DMG.command', buildDmgCommand, { unixPermissions: '755' });
  zip.file('README-MACOS.txt', readmeTxt);

  if (options.iconPngBuffer && options.iconPngBuffer.length > 0) {
    zip.file('bloxd_studio_logo.png', options.iconPngBuffer);
    zip.file('assets/bloxd_studio_logo.png', options.iconPngBuffer);
    zip.file('electron/bloxd_studio_logo.png', options.iconPngBuffer);
  }

  return zip.generateAsync({
    type: 'nodebuffer',
    platform: 'UNIX',
    compression: 'DEFLATE',
  });
}
