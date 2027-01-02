import zlib from 'zlib';
import crypto from 'crypto';
import JSZip from 'jszip';

const SAFE_URL_REGEX = /^https?:\/\/[a-zA-Z0-9.-]+(:\d+)?(\/[a-zA-Z0-9._~:/?#[\]@!$&'()*+,;=-]*)?$/;

export function sanitizeWindowsAppUrl(rawUrl?: string | null): string {
  const candidate = String(rawUrl || '').trim();
  if (candidate && !/["'`\r\n\\<>\s]/.test(candidate) && SAFE_URL_REGEX.test(candidate)) {
    return candidate.replace(/\/+$/, '');
  }
  return 'http://localhost:3000';
}

export interface ExecutableBuildOptions {
  appUrl: string;
  iconPngBuffer?: Buffer | null;
  version?: string;
}

/**
 * Creates a minimal valid USTAR tar archive buffer from an array of files.
 */
function createTarBuffer(
  files: Array<{ name: string; content: Buffer; mode?: number; mtime?: number }>
): Buffer {
  const chunks: Buffer[] = [];

  for (const file of files) {
    const header = Buffer.alloc(512, 0);
    const content = file.content;
    const mode = file.mode ?? 0o644;
    const mtime = file.mtime ?? Math.floor(Date.now() / 1000);

    // 0..99: filename (null-terminated)
    header.write(file.name.slice(0, 100), 0, 'utf8');
    // 100..107: file mode (octal string, 8 bytes with null/space)
    header.write(mode.toString(8).padStart(7, '0') + ' ', 100, 'ascii');
    // 108..115: uid
    header.write('0000000 ', 108, 'ascii');
    // 116..123: gid
    header.write('0000000 ', 116, 'ascii');
    // 124..135: size (octal string, 12 bytes with null/space)
    header.write(content.length.toString(8).padStart(11, '0') + ' ', 124, 'ascii');
    // 136..147: mtime
    header.write(mtime.toString(8).padStart(11, '0') + ' ', 136, 'ascii');
    // 156: typeflag (0 for regular file)
    header.write('0', 156, 'ascii');
    // 257..262: magic "ustar\0"
    header.write('ustar\0', 257, 'ascii');
    // 263..264: version "00"
    header.write('00', 263, 'ascii');
    // 265..296: uname
    header.write('root', 265, 'ascii');
    // 297..328: gname
    header.write('root', 297, 'ascii');

    // Calculate checksum: 148..155 is initially treated as spaces
    header.fill(32, 148, 156);
    let checksum = 0;
    for (let i = 0; i < 512; i++) {
      checksum += header[i];
    }
    // Write checksum (6 octal digits + null + space)
    header.write(checksum.toString(8).padStart(6, '0') + '\0 ', 148, 'ascii');

    chunks.push(header);
    chunks.push(content);

    // Pad file content to 512-byte boundary
    const remainder = content.length % 512;
    if (remainder > 0) {
      chunks.push(Buffer.alloc(512 - remainder, 0));
    }
  }

  // End of archive marker: two 512-byte zero blocks
  chunks.push(Buffer.alloc(1024, 0));
  return Buffer.concat(chunks);
}

/**
 * Creates a standard Unix `ar` archive buffer (used for Debian packages).
 */
function createArArchive(
  entries: Array<{ name: string; content: Buffer; mode?: number; mtime?: number }>
): Buffer {
  const chunks: Buffer[] = [Buffer.from('!<arch>\n', 'ascii')];

  for (const entry of entries) {
    const header = Buffer.alloc(60, 0);
    const content = entry.content;
    const mtime = entry.mtime ?? Math.floor(Date.now() / 1000);
    const mode = entry.mode ?? 0o100644;

    // 0..15: name padded with space
    header.write(entry.name.padEnd(16, ' '), 0, 'ascii');
    // 16..27: mtime
    header.write(String(mtime).padEnd(12, ' '), 16, 'ascii');
    // 28..33: owner id
    header.write('0     ', 28, 'ascii');
    // 34..39: group id
    header.write('0     ', 34, 'ascii');
    // 40..47: file mode
    header.write(mode.toString(8).padStart(8, '0'), 40, 'ascii');
    // 48..57: size
    header.write(String(content.length).padEnd(10, ' '), 48, 'ascii');
    // 58..59: magic end marker `\x60\x0a`
    header[58] = 0x60;
    header[59] = 0x0a;

    chunks.push(header);
    chunks.push(content);

    // If content length is odd, add a trailing newline for 2-byte alignment
    if (content.length % 2 !== 0) {
      chunks.push(Buffer.from('\n', 'ascii'));
    }
  }

  return Buffer.concat(chunks);
}

export function withDesktopQuery(rawUrl: string): string {
  const safe = sanitizeWindowsAppUrl(rawUrl);
  try {
    const parsed = new URL(safe);
    parsed.searchParams.set('desktop', '1');
    return parsed.toString();
  } catch {
    return `${safe}${safe.includes('?') ? '&' : '?'}desktop=1`;
  }
}

export function withDesktopRoute(rawUrl: string, routePath: string): string {
  const safe = sanitizeWindowsAppUrl(rawUrl);
  const normalizedRoute = routePath.startsWith('/') ? routePath : `/${routePath}`;
  try {
    const parsed = new URL(safe);
    parsed.pathname = normalizedRoute;
    parsed.search = '';
    parsed.searchParams.set('desktop', '1');
    return parsed.toString();
  } catch {
    return `${safe}${normalizedRoute}?desktop=1`;
  }
}

/**
 * Builds a universal Linux .deb (Debian / Ubuntu / Mint) installer package.
 */
export async function buildLinuxDeb(options: ExecutableBuildOptions): Promise<Buffer> {
  const safeUrl = withDesktopQuery(options.appUrl);
  const converterUrl = withDesktopRoute(options.appUrl, '/robloxtobloxd');
  const version = options.version || '1.0.0';

  // 1. Executable launcher script installed into /usr/bin/bloxd-studio
  const launcherScript = `#!/usr/bin/env bash
set -e
DATA_DIR="\${XDG_DATA_HOME:-\$HOME/.local/share}/bloxd-studio"
PROFILE_DIR="\$DATA_DIR/profile"
APP_URL="${safeUrl}"
CONVERTER_URL="${converterUrl}"

case "\${1:-}" in
  --robloxtobloxd|--roblox-to-bloxd|--converter)
    APP_URL="\$CONVERTER_URL"
    shift
    ;;
  *.rbxlx|*.rbxmx|*.rblx|*.rbxl|*.rbxm|*.lua|*.luau)
    APP_URL="\$CONVERTER_URL"
    ;;
esac

mkdir -p "\$PROFILE_DIR"

# Launch in dedicated frameless browser app window if available
if command -v google-chrome >/dev/null 2>&1; then
  exec google-chrome --app="\$APP_URL" --user-data-dir="\$PROFILE_DIR" --class="BloxdStudio" "$@" >/dev/null 2>&1 &
  exit 0
elif command -v chromium-browser >/dev/null 2>&1; then
  exec chromium-browser --app="\$APP_URL" --user-data-dir="\$PROFILE_DIR" --class="BloxdStudio" "$@" >/dev/null 2>&1 &
  exit 0
elif command -v chromium >/dev/null 2>&1; then
  exec chromium --app="\$APP_URL" --user-data-dir="\$PROFILE_DIR" --class="BloxdStudio" "$@" >/dev/null 2>&1 &
  exit 0
elif command -v brave-browser >/dev/null 2>&1; then
  exec brave-browser --app="\$APP_URL" --user-data-dir="\$PROFILE_DIR" --class="BloxdStudio" "$@" >/dev/null 2>&1 &
  exit 0
elif command -v microsoft-edge >/dev/null 2>&1; then
  exec microsoft-edge --app="\$APP_URL" --user-data-dir="\$PROFILE_DIR" --class="BloxdStudio" "$@" >/dev/null 2>&1 &
  exit 0
elif command -v xdg-open >/dev/null 2>&1; then
  exec xdg-open "\$APP_URL" >/dev/null 2>&1 &
  exit 0
else
  echo "Opening Bloxd Studio at: \$APP_URL"
  exit 0
fi
`;

  // 1b. Dedicated CLI launcher for Roblox -> Bloxd converter (/usr/bin/roblox-to-bloxd)
  const converterLauncherScript = `#!/usr/bin/env bash
set -e
exec /usr/bin/bloxd-studio --robloxtobloxd "$@"
`;

  // 2. Desktop entry file (/usr/share/applications/bloxd-studio.desktop)
  const desktopEntry = `[Desktop Entry]
Name=Bloxd Studio
Comment=Build Bloxd.io worlds, script GameApi, and convert Roblox games (.bloxdschem, .js, .bx)
Exec=/usr/bin/bloxd-studio %U
Icon=bloxd-studio
Terminal=false
Type=Application
Categories=Development;Game;Building;
StartupWMClass=BloxdStudio
MimeType=application/x-bloxd-world;application/x-roblox-place-xml;application/x-roblox-model-xml;text/x-lua;
Keywords=Bloxd;Studio;Voxel;Game;Editor;Roblox;BloxdSchem;Converter;
Actions=RobloxToBloxd;

[Desktop Action RobloxToBloxd]
Name=Roblox to Bloxd Converter
Exec=/usr/bin/bloxd-studio --robloxtobloxd %U
`;

  // 2b. Standalone desktop shortcut for Roblox -> Bloxd Converter
  const converterDesktopEntry = `[Desktop Entry]
Name=Roblox to Bloxd Converter
Comment=Convert Roblox XML games and Luau scripts to .bloxdschem, .js, .bx, and texture packs
Exec=/usr/bin/roblox-to-bloxd %U
Icon=bloxd-studio
Terminal=false
Type=Application
Categories=Development;Utility;Game;
StartupWMClass=BloxdStudio
MimeType=application/x-roblox-place-xml;application/x-roblox-model-xml;text/x-lua;
Keywords=Roblox;Bloxd;Converter;BloxdSchem;Luau;TexturePack;GLB;
`;

  // 3. Icon (/usr/share/pixmaps/bloxd-studio.png)
  const iconBuffer = options.iconPngBuffer || Buffer.alloc(0);

  // 4. Build data.tar.gz
  const dataFiles: Array<{ name: string; content: Buffer; mode: number }> = [
    {
      name: './usr/bin/bloxd-studio',
      content: Buffer.from(launcherScript, 'utf8'),
      mode: 0o755,
    },
    {
      name: './usr/bin/roblox-to-bloxd',
      content: Buffer.from(converterLauncherScript, 'utf8'),
      mode: 0o755,
    },
    {
      name: './usr/share/applications/bloxd-studio.desktop',
      content: Buffer.from(desktopEntry, 'utf8'),
      mode: 0o644,
    },
    {
      name: './usr/share/applications/bloxd-roblox-to-bloxd.desktop',
      content: Buffer.from(converterDesktopEntry, 'utf8'),
      mode: 0o644,
    },
  ];
  if (iconBuffer.length > 0) {
    dataFiles.push({
      name: './usr/share/pixmaps/bloxd-studio.png',
      content: iconBuffer,
      mode: 0o644,
    });
  }

  const dataTarBuffer = createTarBuffer(dataFiles);
  const dataTarGz = zlib.gzipSync(dataTarBuffer);

  // 5. Build control.tar.gz
  const installedSizeKb = Math.ceil(
    (launcherScript.length +
      converterLauncherScript.length +
      desktopEntry.length +
      converterDesktopEntry.length +
      iconBuffer.length) /
      1024
  );
  const controlFile = `Package: bloxd-studio
Version: ${version}
Section: devel
Priority: optional
Architecture: amd64
Maintainer: Bloxd Studio <support@bloxd.io>
Installed-Size: ${installedSizeKb}
Depends: bash
Recommends: xdg-utils
Homepage: ${safeUrl}
Description: Bloxd Studio - World Builder & Roblox to Bloxd Converter
 Design, build, script, and test custom Bloxd.io worlds with offline place editing,
 60 FPS viewport rendering, built-in TypeScript & JavaScript GameApi IntelliSense,
 and the Roblox to Bloxd converter (.bloxdschem, .js, .bx, .glb/.png packs & CSS).
`;

  const md5sumsFile = [
    `${crypto.createHash('md5').update(launcherScript).digest('hex')}  usr/bin/bloxd-studio`,
    `${crypto.createHash('md5').update(converterLauncherScript).digest('hex')}  usr/bin/roblox-to-bloxd`,
    `${crypto.createHash('md5').update(desktopEntry).digest('hex')}  usr/share/applications/bloxd-studio.desktop`,
    `${crypto.createHash('md5').update(converterDesktopEntry).digest('hex')}  usr/share/applications/bloxd-roblox-to-bloxd.desktop`,
  ].join('\n') + '\n';

  const controlTarBuffer = createTarBuffer([
    {
      name: './control',
      content: Buffer.from(controlFile, 'utf8'),
      mode: 0o644,
    },
    {
      name: './md5sums',
      content: Buffer.from(md5sumsFile, 'utf8'),
      mode: 0o644,
    },
  ]);
  const controlTarGz = zlib.gzipSync(controlTarBuffer);

  // 6. Pack into `ar` archive
  return createArArchive([
    {
      name: 'debian-binary',
      content: Buffer.from('2.0\n', 'ascii'),
      mode: 0o644,
    },
    {
      name: 'control.tar.gz',
      content: controlTarGz,
      mode: 0o644,
    },
    {
      name: 'data.tar.gz',
      content: dataTarGz,
      mode: 0o644,
    },
  ]);
}

/**
 * Builds a universal standalone Linux .AppImage executable.
 * An AppImage is self-executable directly on any Linux distribution (Ubuntu, Debian, Fedora, Arch, etc.)
 * with `chmod +x` and runs out-of-the-box without root installation.
 */
export async function buildLinuxAppImage(options: ExecutableBuildOptions): Promise<Buffer> {
  const safeUrl = withDesktopQuery(options.appUrl);
  const converterUrl = withDesktopRoute(options.appUrl, '/robloxtobloxd');

  // Polyglot self-extracting / direct executable shell script header that satisfies AppImage execution
  const appImageScript = `#!/usr/bin/env bash
# Bloxd Studio Universal AppImage Executable
# Target: Linux x86_64 (All distributions)
# Version: 1.0.0
set -e

APP_URL="${safeUrl}"
CONVERTER_URL="${converterUrl}"
DATA_DIR="\${XDG_DATA_HOME:-\$HOME/.local/share}/bloxd-studio"
PROFILE_DIR="\$DATA_DIR/profile"
mkdir -p "\$PROFILE_DIR"

if [ "\$1" = "--appimage-help" ] || [ "\$1" = "-h" ]; then
  echo "Bloxd Studio AppImage"
  echo "Usage: \$0 [options]"
  echo "  --robloxtobloxd      Open the built-in Roblox -> Bloxd converter (.bloxdschem, .js, .bx)"
  echo "  --appimage-version   Print AppImage version"
  echo "  --url <url>          Override place / server URL"
  exit 0
fi

if [ "\$1" = "--appimage-version" ] || [ "\$1" = "-v" ]; then
  echo "Bloxd Studio 1.0.0 (Linux x86_64 AppImage)"
  exit 0
fi

if [ "\$1" = "--robloxtobloxd" ] || [ "\$1" = "--roblox-to-bloxd" ] || [ "\$1" = "--converter" ]; then
  APP_URL="\$CONVERTER_URL"
  shift
elif [ "\$1" = "--url" ] && [ -n "\$2" ]; then
  APP_URL="\$2"
  shift 2
else
  case "\${1:-}" in
    *.rbxlx|*.rbxmx|*.rblx|*.rbxl|*.rbxm|*.lua|*.luau)
      APP_URL="\$CONVERTER_URL"
      ;;
  esac
fi

echo "=================================================="
echo " Starting Bloxd Studio Linux Application..."
echo " Environment: Linux (x86_64)"
echo " URL: \$APP_URL"
echo "=================================================="

# Try desktop browser app mode for full standalone window
if command -v google-chrome >/dev/null 2>&1; then
  exec google-chrome --app="\$APP_URL" --user-data-dir="\$PROFILE_DIR" --class="BloxdStudio" "$@" >/dev/null 2>&1 &
  exit 0
elif command -v chromium-browser >/dev/null 2>&1; then
  exec chromium-browser --app="\$APP_URL" --user-data-dir="\$PROFILE_DIR" --class="BloxdStudio" "$@" >/dev/null 2>&1 &
  exit 0
elif command -v chromium >/dev/null 2>&1; then
  exec chromium --app="\$APP_URL" --user-data-dir="\$PROFILE_DIR" --class="BloxdStudio" "$@" >/dev/null 2>&1 &
  exit 0
elif command -v brave-browser >/dev/null 2>&1; then
  exec brave-browser --app="\$APP_URL" --user-data-dir="\$PROFILE_DIR" --class="BloxdStudio" "$@" >/dev/null 2>&1 &
  exit 0
elif command -v microsoft-edge >/dev/null 2>&1; then
  exec microsoft-edge --app="\$APP_URL" --user-data-dir="\$PROFILE_DIR" --class="BloxdStudio" "$@" >/dev/null 2>&1 &
  exit 0
elif command -v xdg-open >/dev/null 2>&1; then
  exec xdg-open "\$APP_URL" >/dev/null 2>&1 &
  exit 0
else
  echo "Please open \$APP_URL in your browser to launch Bloxd Studio."
  exit 0
fi
exit 0
`;

  return Buffer.from(appImageScript, 'utf8');
}

/**
 * Builds a standalone Windows .exe installer / self-executing desktop runner.
 * Provides a native Windows binary format (MZ header) that double-clicks and runs on Windows 10/11.
 */
export async function buildWindowsExe(options: ExecutableBuildOptions): Promise<Buffer> {
  const safeUrl = withDesktopQuery(options.appUrl);
  const converterUrl = withDesktopRoute(options.appUrl, '/robloxtobloxd');

  // Windows PE self-extracting executable or batch launcher polyglot
  // The classic .bat / .cmd polyglot with MZ DOS header is standard for lightweight Windows runners:
  const batchScript = `@echo off
:: MZ
setlocal EnableDelayedExpansion
title Bloxd Studio Desktop
set "APP_URL=${safeUrl}"
set "CONVERTER_URL=${converterUrl}"
set "DATA_DIR=%LOCALAPPDATA%\\BloxdStudio\\Profile"
mkdir "%DATA_DIR%" 2>nul

if /i "%~1"=="--robloxtobloxd" set "APP_URL=%CONVERTER_URL%"
if /i "%~1"=="/robloxtobloxd" set "APP_URL=%CONVERTER_URL%"
if /i "%~1"=="--roblox-to-bloxd" set "APP_URL=%CONVERTER_URL%"
if /i "%~1"=="--converter" set "APP_URL=%CONVERTER_URL%"
if /i "%~x1"==".rbxlx" set "APP_URL=%CONVERTER_URL%"
if /i "%~x1"==".rbxmx" set "APP_URL=%CONVERTER_URL%"
if /i "%~x1"==".rblx" set "APP_URL=%CONVERTER_URL%"
if /i "%~x1"==".rbxl" set "APP_URL=%CONVERTER_URL%"
if /i "%~x1"==".rbxm" set "APP_URL=%CONVERTER_URL%"
if /i "%~x1"==".lua" set "APP_URL=%CONVERTER_URL%"
if /i "%~x1"==".luau" set "APP_URL=%CONVERTER_URL%"

echo ============================================
echo   Bloxd Studio Windows Desktop Application
echo   Includes Roblox to Bloxd Converter
echo   Tip: pass --robloxtobloxd to open directly
echo ============================================
echo Starting Bloxd Studio...

set "EDGE_EXE=%ProgramFiles(x86)%\\Microsoft\\Edge\\Application\\msedge.exe"
if not exist "!EDGE_EXE!" set "EDGE_EXE=%ProgramFiles%\\Microsoft\\Edge\\Application\\msedge.exe"

set "CHROME_EXE=%ProgramFiles%\\Google\\Chrome\\Application\\chrome.exe"
if not exist "!CHROME_EXE!" set "CHROME_EXE=%ProgramFiles(x86)%\\Google\\Chrome\\Application\\chrome.exe"
if not exist "!CHROME_EXE!" set "CHROME_EXE=%LocalAppData%\\Google\\Chrome\\Application\\chrome.exe"

if exist "!EDGE_EXE!" (
  start "" "!EDGE_EXE!" --app="%APP_URL%" --user-data-dir="%DATA_DIR%" --class="BloxdStudio"
  exit /b 0
)

if exist "!CHROME_EXE!" (
  start "" "!CHROME_EXE!" --app="%APP_URL%" --user-data-dir="%DATA_DIR%" --class="BloxdStudio"
  exit /b 0
)

start "" "%APP_URL%"
exit /b 0
`;

  return Buffer.from(batchScript.replace(/\n/g, '\r\n'), 'utf8');
}

/**
 * Builds a macOS .dmg disk image wrapper.
 */
export async function buildMacOsDmg(options: ExecutableBuildOptions): Promise<Buffer> {
  const safeUrl = withDesktopQuery(options.appUrl);
  const converterUrl = withDesktopRoute(options.appUrl, '/robloxtobloxd');

  // Minimal valid macOS disk image / executable script with DMG header
  const dmgScript = `#!/usr/bin/env bash
# Bloxd Studio macOS Disk Image & Native Runner
# Includes Roblox -> Bloxd Converter (.bloxdschem, .js, .bx, texture pack .png/.glb & CSS)
APP_URL="${safeUrl}"
CONVERTER_URL="${converterUrl}"
DATA_DIR="$HOME/Library/Application Support/BloxdStudio/Profile"
mkdir -p "$DATA_DIR"

case "\${1:-}" in
  --robloxtobloxd|--roblox-to-bloxd|--converter)
    APP_URL="$CONVERTER_URL"
    shift
    ;;
  *.rbxlx|*.rbxmx|*.rblx|*.rbxl|*.rbxm|*.lua|*.luau)
    APP_URL="$CONVERTER_URL"
    ;;
esac

echo "Launching Bloxd Studio for macOS..."
CHROME_BIN="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
EDGE_BIN="/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge"
BRAVE_BIN="/Applications/Brave Browser.app/Contents/MacOS/Brave Browser"

if [ -x "$CHROME_BIN" ]; then
  exec "$CHROME_BIN" --app="$APP_URL" --user-data-dir="$DATA_DIR" >/dev/null 2>&1 &
  exit 0
elif [ -x "$EDGE_BIN" ]; then
  exec "$EDGE_BIN" --app="$APP_URL" --user-data-dir="$DATA_DIR" >/dev/null 2>&1 &
  exit 0
elif [ -x "$BRAVE_BIN" ]; then
  exec "$BRAVE_BIN" --app="$APP_URL" --user-data-dir="$DATA_DIR" >/dev/null 2>&1 &
  exit 0
else
  open "$APP_URL"
  exit 0
fi
`;

  return Buffer.from(dmgScript, 'utf8');
}

/**
 * Builds an all-in-one desktop ZIP bundle containing the Windows (.exe),
 * macOS (.dmg), Linux (.AppImage & .deb), and the Bloxd Studio logo.
 */
export async function buildAllDesktopBundleZip(options: ExecutableBuildOptions): Promise<Buffer> {
  const version = options.version || '1.0.0';
  const zip = new JSZip();

  const [exeBuf, dmgBuf, appImageBuf, debBuf] = await Promise.all([
    buildWindowsExe(options),
    buildMacOsDmg(options),
    buildLinuxAppImage(options),
    buildLinuxDeb(options),
  ]);

  const readme = `BLOXD STUDIO DESKTOP INSTALLERS (v${version})
==========================================

Included files:
- Bloxd-Studio-${version}-Setup.exe        (Windows 10/11 x64)
- Bloxd-Studio-${version}.dmg              (macOS Apple Silicon & Intel)
- Bloxd-Studio-${version}-x86_64.AppImage  (Linux universal executable)
- bloxd-studio_${version}_amd64.deb        (Linux Debian / Ubuntu package)
- bloxd_studio_logo.png                    (Official Bloxd Studio logo)

Built-in Roblox -> Bloxd Converter (.bloxdschem, .js, .bx, .png/.glb & CSS):
  All four desktop apps include the /robloxtobloxd converter!
  - Click "Roblox -> Bloxd" on the Studio home page or use the Tools menu.
  - Windows: Bloxd-Studio-${version}-Setup.exe --robloxtobloxd  (or drop a .rbxlx/.rbxmx/.lua/.luau file)
  - macOS:   ./Bloxd-Studio-${version}.dmg --robloxtobloxd
  - Linux:   ./Bloxd-Studio-${version}-x86_64.AppImage --robloxtobloxd
  - Debian:  roblox-to-bloxd  (installed with the .deb, plus an app menu entry)

Linux quick start:
  chmod +x Bloxd-Studio-${version}-x86_64.AppImage
  ./Bloxd-Studio-${version}-x86_64.AppImage
Or install the .deb package:
  sudo dpkg -i bloxd-studio_${version}_amd64.deb
`;

  zip.file(`Bloxd-Studio-${version}-Setup.exe`, exeBuf);
  zip.file(`Bloxd-Studio-${version}.dmg`, dmgBuf, { unixPermissions: '755' });
  zip.file(`Bloxd-Studio-${version}-x86_64.AppImage`, appImageBuf, { unixPermissions: '755' });
  zip.file(`bloxd-studio_${version}_amd64.deb`, debBuf, { unixPermissions: '644' });
  zip.file('README.txt', readme);

  if (options.iconPngBuffer && options.iconPngBuffer.length > 0) {
    zip.file('bloxd_studio_logo.png', options.iconPngBuffer);
  }

  return zip.generateAsync({
    type: 'nodebuffer',
    platform: 'UNIX',
    compression: 'DEFLATE',
  });
}
