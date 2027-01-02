import JSZip from 'jszip';
import { buildWindowsExe, sanitizeWindowsAppUrl, withDesktopRoute } from './executableGenerators.ts';

export { sanitizeWindowsAppUrl };

export interface WindowsBundleOptions {
  appUrl: string;
  iconPngBuffer?: Buffer | null;
}

export async function buildWindowsBundleZip(options: WindowsBundleOptions): Promise<Buffer> {
  const baseSafeUrl = sanitizeWindowsAppUrl(options.appUrl);
  const safeUrl = `${baseSafeUrl}${baseSafeUrl.includes('?') ? '&' : '?'}desktop=1`;
  const converterUrl = withDesktopRoute(options.appUrl, '/robloxtobloxd');
  const zip = new JSZip();
  const exeBuffer = await buildWindowsExe(options);

  const installBat = `@echo off
setlocal
title Installing Bloxd Studio for Windows...
echo.
echo  =============================================
echo   Bloxd Studio - Windows Desktop Installer
echo  =============================================
echo.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\\Install-BloxdStudio.ps1" -AppUrl "${safeUrl}"
if errorlevel 1 (
  echo.
  echo  Installation encountered an error. You can still run "Launch Bloxd Studio.bat".
  pause
)
`;

  const launchBat = `@echo off
setlocal EnableDelayedExpansion
set "APP_URL=${safeUrl}"
set "CONVERTER_URL=${converterUrl}"
set "DATA_DIR=%LOCALAPPDATA%\\BloxdStudio\\Profile"
if exist "%LOCALAPPDATA%\\BloxdStudio\\app-url.txt" (
  set /p APP_URL=<"%LOCALAPPDATA%\\BloxdStudio\\app-url.txt"
)

if /i "%~1"=="--robloxtobloxd" set "APP_URL=%CONVERTER_URL%"
if /i "%~1"=="/robloxtobloxd" set "APP_URL=%CONVERTER_URL%"
if /i "%~1"=="--converter" set "APP_URL=%CONVERTER_URL%"
if /i "%~x1"==".rbxlx" set "APP_URL=%CONVERTER_URL%"
if /i "%~x1"==".rbxmx" set "APP_URL=%CONVERTER_URL%"
if /i "%~x1"==".rblx" set "APP_URL=%CONVERTER_URL%"
if /i "%~x1"==".rbxl" set "APP_URL=%CONVERTER_URL%"
if /i "%~x1"==".rbxm" set "APP_URL=%CONVERTER_URL%"
if /i "%~x1"==".lua" set "APP_URL=%CONVERTER_URL%"
if /i "%~x1"==".luau" set "APP_URL=%CONVERTER_URL%"

set "EDGE_EXE=%ProgramFiles(x86)%\\Microsoft\\Edge\\Application\\msedge.exe"
if not exist "!EDGE_EXE!" set "EDGE_EXE=%ProgramFiles%\\Microsoft\\Edge\\Application\\msedge.exe"

set "CHROME_EXE=%ProgramFiles%\\Google\\Chrome\\Application\\chrome.exe"
if not exist "!CHROME_EXE!" set "CHROME_EXE=%ProgramFiles(x86)%\\Google\\Chrome\\Application\\chrome.exe"
if not exist "!CHROME_EXE!" set "CHROME_EXE=%LocalAppData%\\Google\\Chrome\\Application\\chrome.exe"

if exist "%EDGE_EXE%" (
  start "" "%EDGE_EXE%" --app="%APP_URL%" --user-data-dir="%DATA_DIR%" --class="BloxdStudio"
  exit /b 0
)

if exist "%CHROME_EXE%" (
  start "" "%CHROME_EXE%" --app="%APP_URL%" --user-data-dir="%DATA_DIR%" --class="BloxdStudio"
  exit /b 0
)

start "" "%APP_URL%"
exit /b 0
`;

  const converterBat = `@echo off
setlocal
call "%~dp0Launch Bloxd Studio.bat" --robloxtobloxd
`;

  const uninstallBat = `@echo off
setlocal
title Uninstall Bloxd Studio
echo Removing Bloxd Studio shortcuts and local desktop profile...
del "%USERPROFILE%\\Desktop\\Bloxd Studio.lnk" 2>nul
del "%APPDATA%\\Microsoft\\Windows\\Start Menu\\Programs\\Bloxd Studio.lnk" 2>nul
if exist "%LOCALAPPDATA%\\BloxdStudio" (
  rmdir /s /q "%LOCALAPPDATA%\\BloxdStudio"
)
echo Done! Bloxd Studio has been removed from this Windows PC.
pause
`;

  const installPs1 = `param(
  [string]$AppUrl = "${safeUrl}"
)

$ErrorActionPreference = "Stop"
$InstallDir = Join-Path $env:LOCALAPPDATA "BloxdStudio"
$ProfileDir = Join-Path $InstallDir "Profile"
New-Item -ItemType Directory -Force -Path $InstallDir | Out-Null
New-Item -ItemType Directory -Force -Path $ProfileDir | Out-Null

$RootDir = Split-Path -Parent $PSScriptRoot
$PngSource = Join-Path $RootDir "assets\\bloxd_studio_logo.png"
$PngTarget = Join-Path $InstallDir "bloxd_studio_logo.png"
$IcoTarget = Join-Path $InstallDir "BloxdStudio.ico"
$UrlFile   = Join-Path $InstallDir "app-url.txt"
$LaunchBat = Join-Path $InstallDir "Launch Bloxd Studio.bat"
$LaunchVbs = Join-Path $InstallDir "Launch Bloxd Studio.vbs"

Set-Content -Path $UrlFile -Value $AppUrl -NoNewline -Encoding ASCII

Copy-Item -Path (Join-Path $RootDir "Launch Bloxd Studio.bat") -Destination $LaunchBat -Force

if (Test-Path $PngSource) {
  Copy-Item -Path $PngSource -Destination $PngTarget -Force
  try {
    Add-Type -AssemblyName System.Drawing
    $bmp = [System.Drawing.Bitmap]::FromFile($PngTarget)
    $resized = New-Object System.Drawing.Bitmap($bmp, 256, 256)
    $msPng = New-Object System.IO.MemoryStream
    $resized.Save($msPng, [System.Drawing.Imaging.ImageFormat]::Png)
    $pngBytes = $msPng.ToArray()

    $fs = [System.IO.File]::Open($IcoTarget, [System.IO.FileMode]::Create)
    $bw = New-Object System.IO.BinaryWriter($fs)
    # ICONDIR header: reserved(0), type(1=ICO), count(1)
    $bw.Write([UInt16]0)
    $bw.Write([UInt16]1)
    $bw.Write([UInt16]1)
    # ICONDIRENTRY: 256x256 stored as 0x0, 32bpp PNG payload
    $bw.Write([Byte]0)
    $bw.Write([Byte]0)
    $bw.Write([Byte]0)
    $bw.Write([Byte]0)
    $bw.Write([UInt16]1)
    $bw.Write([UInt16]32)
    $bw.Write([UInt32]$pngBytes.Length)
    $bw.Write([UInt32]22)
    $bw.Write($pngBytes)
    $bw.Flush()
    $bw.Close()
    $fs.Close()
    $msPng.Dispose()
    $resized.Dispose()
    $bmp.Dispose()
  } catch {
    Write-Host "Note: Could not build custom .ico, using default application icon."
  }
}

$vbsLines = @(
  'Set shell = CreateObject("WScript.Shell")',
  ("shell.Run Chr(34) & " + [char]34 + $LaunchBat + [char]34 + " & Chr(34), 0, False")
)
Set-Content -Path $LaunchVbs -Value ($vbsLines -join [Environment]::NewLine) -Encoding ASCII

$WshShell = New-Object -ComObject WScript.Shell
$DesktopPath = [Environment]::GetFolderPath("Desktop")
$StartMenuPath = Join-Path $env:APPDATA "Microsoft\\Windows\\Start Menu\\Programs"

foreach ($Dir in @($DesktopPath, $StartMenuPath)) {
  if (Test-Path $Dir) {
    $ShortcutPath = Join-Path $Dir "Bloxd Studio.lnk"
    $Shortcut = $WshShell.CreateShortcut($ShortcutPath)
    $Shortcut.TargetPath = "wscript.exe"
    $Shortcut.Arguments = """$LaunchVbs"""
    $Shortcut.WorkingDirectory = $InstallDir
    $Shortcut.Description = "Bloxd Studio - Build Bloxd.io Worlds & Code"
    if (Test-Path $IcoTarget) {
      $Shortcut.IconLocation = "$IcoTarget,0"
    }
    $Shortcut.Save()
  }
}

Write-Host ""
Write-Host "Bloxd Studio installed successfully!" -ForegroundColor Green
Write-Host "Shortcuts added to Desktop and Start Menu."
Write-Host "Launching Bloxd Studio..."
Start-Process "wscript.exe" -ArgumentList """$LaunchVbs"""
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
    autoHideMenuBar: true,
    backgroundColor: '#0f172a',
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

  const electronPkg = JSON.stringify(
    {
      name: 'bloxd-studio-desktop',
      version: '1.0.0',
      description: 'Bloxd Studio Desktop Application for Windows',
      main: 'main.cjs',
      scripts: {
        start: 'electron .',
        'dist:win': 'electron-builder --win nsis portable',
      },
      devDependencies: {
        electron: '^34.0.0',
        'electron-builder': '^25.1.8',
      },
      build: {
        appId: 'io.bloxd.studio',
        productName: 'Bloxd Studio',
        win: {
          icon: 'bloxd_studio_logo.png',
          target: [
            { target: 'nsis', arch: ['x64'] },
            { target: 'portable', arch: ['x64'] },
          ],
        },
        nsis: {
          oneClick: false,
          allowToChangeInstallationDirectory: true,
        },
      },
    },
    null,
    2
  );

  const buildExeBat = `@echo off
setlocal
title Build Bloxd Studio Windows EXE
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js is required to compile the standalone .exe installer.
  echo Download Node.js LTS from https://nodejs.org/ and re-run this script.
  pause
  exit /b 1
)
echo Installing Electron packager...
call npm install
if errorlevel 1 pause & exit /b 1
echo Building Bloxd Studio Setup EXE and Portable EXE...
call npm run dist:win
echo.
echo Output generated inside the "dist" subfolder!
pause
`;

  const readmeTxt = `BLOXD STUDIO FOR WINDOWS (v1.0.0)
==================================

OPTION 1 - Instant Windows Desktop App (Recommended, Zero Dependencies)
-----------------------------------------------------------------------
1. Extract this ZIP archive to any folder.
2. Double-click "Install Bloxd Studio (Windows).bat".
   - Creates a Desktop shortcut and Start Menu shortcut ("Bloxd Studio")
     with the official Bloxd Studio icon.
   - Launches Bloxd Studio in its own dedicated Windows desktop window.
3. Or double-click "Launch Bloxd Studio.bat" at any time to open directly.
4. To convert Roblox games (.rbxlx/.rbxmx) & Luau scripts to .bloxdschem, .js, .bx,
   and texture packs (.png/.glb + CSS), run "Roblox to Bloxd Converter.bat"
   or pass --robloxtobloxd to Bloxd-Studio-1.0.0-Setup.exe.

To uninstall shortcuts later, run "Uninstall Bloxd Studio (Windows).bat".

OPTION 2 - Real Standalone NSIS / Portable .EXE (Electron + server.ts)
----------------------------------------------------------------------
On GitHub, every push to main runs "Build Desktop Installers (.exe, .dmg & .deb)"
under the Actions tab and outputs:
  - Bloxd Studio-1.0.0-win-x64.exe (NSIS Installer)
  - Portable Windows .exe (with server.ts bundled inside)

Or build locally with Node.js:
1. Open the "electron" folder.
2. Double-click "Build-Windows-EXE.bat".
3. Your .exe installer will appear inside electron\\dist\\.
`;

  zip.file('Bloxd-Studio-1.0.0-Setup.exe', exeBuffer);
  zip.file('Install Bloxd Studio (Windows).bat', installBat.replace(/\n/g, '\r\n'));
  zip.file('Launch Bloxd Studio.bat', launchBat.replace(/\n/g, '\r\n'));
  zip.file('Roblox to Bloxd Converter.bat', converterBat.replace(/\n/g, '\r\n'));
  zip.file('Uninstall Bloxd Studio (Windows).bat', uninstallBat.replace(/\n/g, '\r\n'));
  zip.file('scripts/Install-BloxdStudio.ps1', installPs1.replace(/\n/g, '\r\n'));
  zip.file('electron/main.cjs', electronMain);
  zip.file('electron/package.json', electronPkg);
  zip.file('electron/Build-Windows-EXE.bat', buildExeBat.replace(/\n/g, '\r\n'));
  zip.file('README-WINDOWS.txt', readmeTxt.replace(/\n/g, '\r\n'));

  if (options.iconPngBuffer && options.iconPngBuffer.length > 0) {
    zip.file('bloxd_studio_logo.png', options.iconPngBuffer);
    zip.file('assets/bloxd_studio_logo.png', options.iconPngBuffer);
    zip.file('electron/bloxd_studio_logo.png', options.iconPngBuffer);
  }

  return zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
}
