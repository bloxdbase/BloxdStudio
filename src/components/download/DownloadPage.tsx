import React, { useState } from 'react';
import {
  Download,
  Monitor,
  Laptop,
  Terminal,
  CheckCircle2,
  ArrowRight,
  ShieldCheck,
  Cpu,
  HardDrive,
  Code2,
  Layers,
  Sparkles,
  ExternalLink,
  Package,
} from 'lucide-react';
import { isDesktopApp } from '../../utils/environment';

interface DownloadPageProps {
  onOpenStudio?: () => void;
}

type PlatformTab = 'windows' | 'mac' | 'linux';
type DownloadType = 'exe' | 'dmg' | 'appimage' | 'deb' | 'zip' | 'all';

export const DownloadPage: React.FC<DownloadPageProps> = ({ onOpenStudio }) => {
  const [selectedPlatform, setSelectedPlatform] = useState<PlatformTab>('windows');
  const [isDownloading, setIsDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const [downloadSuccess, setDownloadSuccess] = useState<string | null>(null);

  const runningAsDesktop = isDesktopApp();

  const handleDownloadApp = async (platform: PlatformTab, type: DownloadType) => {
    if (isDownloading) return;
    setIsDownloading(true);
    setDownloadError(null);
    setDownloadSuccess(null);

    try {
      const appUrl = window.location.origin;
      let endpoint = '';
      let filename = '';
      let successMsg = '';

      if (type === 'all') {
        endpoint = `/api/download/all?appUrl=${encodeURIComponent(appUrl)}`;
        filename = 'Bloxd-Studio-Desktop-All.zip';
        successMsg = 'Downloaded Bloxd-Studio-Desktop-All.zip (.exe, .dmg, .deb, .AppImage & logo)!';
      } else if (platform === 'windows') {
        if (type === 'exe') {
          endpoint = `/api/download/windows/exe?appUrl=${encodeURIComponent(appUrl)}`;
          filename = 'Bloxd-Studio-1.0.0-Setup.exe';
          successMsg = 'Downloaded Bloxd-Studio-1.0.0-Setup.exe! Double-click to launch.';
        } else {
          endpoint = `/api/download/windows?appUrl=${encodeURIComponent(appUrl)}`;
          filename = 'Bloxd-Studio-Windows.zip';
          successMsg = 'Downloaded Bloxd-Studio-Windows.zip with portable installer scripts.';
        }
      } else if (platform === 'mac') {
        if (type === 'dmg') {
          endpoint = `/api/download/macos/dmg?appUrl=${encodeURIComponent(appUrl)}`;
          filename = 'Bloxd-Studio-1.0.0.dmg';
          successMsg = 'Downloaded Bloxd-Studio-1.0.0.dmg! Open to install the macOS app.';
        } else {
          endpoint = `/api/download/macos?appUrl=${encodeURIComponent(appUrl)}`;
          filename = 'Bloxd-Studio-macOS.zip';
          successMsg = 'Downloaded Bloxd-Studio-macOS.zip with .app installer bundle.';
        }
      } else if (platform === 'linux') {
        if (type === 'appimage') {
          endpoint = `/api/download/linux/appimage?appUrl=${encodeURIComponent(appUrl)}`;
          filename = 'Bloxd-Studio-1.0.0-x86_64.AppImage';
          successMsg = 'Downloaded Bloxd-Studio-1.0.0-x86_64.AppImage! Run chmod +x and execute.';
        } else if (type === 'deb') {
          endpoint = `/api/download/linux/deb?appUrl=${encodeURIComponent(appUrl)}`;
          filename = 'bloxd-studio_1.0.0_amd64.deb';
          successMsg = 'Downloaded bloxd-studio_1.0.0_amd64.deb for Debian & Ubuntu!';
        } else {
          endpoint = `/api/download/linux?appUrl=${encodeURIComponent(appUrl)}`;
          filename = 'Bloxd-Studio-Linux.zip';
          successMsg = 'Downloaded Bloxd-Studio-Linux.zip containing AppImage & deb packages.';
        }
      }

      const res = await fetch(endpoint);
      if (!res.ok) {
        const errPayload = await res.json().catch(() => ({}));
        throw new Error(errPayload.error || `Download failed with HTTP ${res.status}`);
      }

      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      setDownloadSuccess(successMsg);
    } catch (err: any) {
      setDownloadError(err?.message || 'Failed to download the selected desktop package.');
    } finally {
      setIsDownloading(false);
    }
  };

  const navigateToStudio = () => {
    if (onOpenStudio) {
      onOpenStudio();
    } else {
      window.location.href = '/';
    }
  };

  return (
    <div className="min-h-screen bg-[#0d0e12] text-[#e2e8f0] flex flex-col font-sans select-none">
      {/* Top Header */}
      <header className="h-16 px-6 bg-[#121318]/90 border-b border-[#27272a] backdrop-blur-md flex items-center justify-between sticky top-0 z-30">
        <div className="flex items-center gap-3">
          <img
            src="./assets/aistudio/bloxd_studio_logo_9c6320de.png"
            alt="Bloxd Studio"
            className="w-8 h-8 object-contain"
            draggable={false}
          />
          <div>
            <span className="font-bold text-base text-white tracking-tight">Bloxd Studio</span>
            <span className="ml-2 text-[10px] font-mono px-2 py-0.5 rounded bg-sky-950/70 text-[#38bdf8] border border-sky-800/60 font-semibold uppercase">
              Desktop Apps
            </span>
          </div>
        </div>

        <div className="flex items-center gap-3 text-xs">
          <button
            onClick={navigateToStudio}
            className="px-3.5 py-1.5 rounded-lg border border-[#3f3f46] hover:bg-[#202024] text-zinc-200 transition-colors flex items-center gap-1.5 font-medium"
          >
            <span>Launch Studio Editor</span>
            <ArrowRight className="w-3.5 h-3.5 text-[#38bdf8]" />
          </button>
        </div>
      </header>

      {/* Main Download Content */}
      <main className="flex-1 max-w-5xl mx-auto w-full px-4 sm:px-6 py-10 space-y-8">
        {/* Notice when already running inside the native desktop app */}
        {runningAsDesktop && (
          <div className="bg-sky-950/40 border border-sky-700/60 rounded-xl p-4 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs">
            <div className="flex items-center gap-2.5 text-sky-200">
              <ShieldCheck className="w-5 h-5 text-sky-400 shrink-0" />
              <span>
                You are currently running <strong>Bloxd Studio Desktop App</strong>. The download page is for web users.
              </span>
            </div>
            <button
              onClick={navigateToStudio}
              className="px-4 py-1.5 bg-[#0284c7] hover:bg-[#0369a1] text-white font-medium rounded-lg shrink-0 flex items-center gap-1.5"
            >
              <span>Back to Studio</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Hero Section */}
        <div className="text-center space-y-4 max-w-2xl mx-auto">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-sky-950/60 border border-sky-800/60 text-xs text-[#38bdf8] font-medium">
            <Cpu className="w-3.5 h-3.5" />
            <span>Standalone Windows (.exe), macOS (.dmg) &amp; Linux (.AppImage)</span>
          </div>
          <h1 className="text-3xl sm:text-4xl font-extrabold text-white tracking-tight">
            Download Bloxd Studio Desktop App
          </h1>
          <p className="text-sm text-zinc-400 leading-relaxed">
            Build, script, and test Bloxd.io worlds with offline local storage, hardware-accelerated 60 FPS viewport,
            and complete TypeScript / JavaScript Bloxd GameApi IntelliSense.
          </p>
        </div>

        {/* Platform Tabs & Download Action Card */}
        <div className="bg-[#15161b] border border-[#27272a] rounded-2xl p-6 sm:p-8 shadow-2xl space-y-6">
          {/* OS Switcher Tabs */}
          <div className="grid grid-cols-3 gap-3 max-w-lg mx-auto">
            <button
              onClick={() => setSelectedPlatform('windows')}
              className={`p-3 rounded-xl border text-center transition-all flex flex-col items-center gap-1 ${
                selectedPlatform === 'windows'
                  ? 'bg-sky-950/70 border-[#0284c7] ring-2 ring-[#0284c7]/40 text-white'
                  : 'bg-[#18191f] border-[#27272a] text-zinc-400 hover:border-[#3f3f46] hover:text-zinc-200'
              }`}
            >
              <Monitor className="w-5 h-5 text-[#38bdf8]" />
              <span className="font-semibold text-xs">Windows (.exe)</span>
              <span className="text-[10px] text-emerald-400 font-medium">Available</span>
            </button>

            <button
              onClick={() => setSelectedPlatform('mac')}
              className={`p-3 rounded-xl border text-center transition-all flex flex-col items-center gap-1 ${
                selectedPlatform === 'mac'
                  ? 'bg-sky-950/70 border-[#0284c7] ring-2 ring-[#0284c7]/40 text-white'
                  : 'bg-[#18191f] border-[#27272a] text-zinc-400 hover:border-[#3f3f46] hover:text-zinc-200'
              }`}
            >
              <Laptop className="w-5 h-5 text-[#38bdf8]" />
              <span className="font-semibold text-xs">macOS (.dmg)</span>
              <span className="text-[10px] text-emerald-400 font-medium">Available</span>
            </button>

            <button
              onClick={() => setSelectedPlatform('linux')}
              className={`p-3 rounded-xl border text-center transition-all flex flex-col items-center gap-1 ${
                selectedPlatform === 'linux'
                  ? 'bg-sky-950/70 border-[#0284c7] ring-2 ring-[#0284c7]/40 text-white'
                  : 'bg-[#18191f] border-[#27272a] text-zinc-400 hover:border-[#3f3f46] hover:text-zinc-200'
              }`}
            >
              <Terminal className="w-5 h-5 text-[#38bdf8]" />
              <span className="font-semibold text-xs">Linux (.AppImage / .deb)</span>
              <span className="text-[10px] text-emerald-400 font-medium">Available</span>
            </button>
          </div>

          {/* Windows Platform Section */}
          {selectedPlatform === 'windows' && (
            <div className="space-y-4 pt-2">
              <div className="bg-[#181920] border border-sky-900/60 rounded-xl p-5 sm:p-6 flex flex-col sm:flex-row items-center justify-between gap-5">
                <div className="space-y-1 text-center sm:text-left">
                  <div className="flex items-center justify-center sm:justify-start gap-2">
                    <Monitor className="w-5 h-5 text-[#38bdf8]" />
                    <h2 className="font-bold text-base text-white">Bloxd Studio for Windows (.exe)</h2>
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-sky-950 border border-sky-700/60 text-sky-300">
                      v1.0.0 (x64)
                    </span>
                  </div>
                  <p className="text-xs text-zinc-300">
                    Windows 10 &amp; 11 · Standalone <code>.exe</code> with GPU acceleration, offline editor &amp; Roblox → Bloxd converter (<code>.bloxdschem</code>, <code>.js</code>, <code>.bx</code>).
                  </p>
                </div>

                <div className="flex flex-col sm:flex-row items-center gap-2.5 w-full sm:w-auto">
                  <button
                    onClick={() => handleDownloadApp('windows', 'exe')}
                    disabled={isDownloading}
                    className="w-full sm:w-auto px-6 py-3 rounded-xl bg-[#0284c7] hover:bg-[#0369a1] disabled:opacity-60 text-white font-bold text-sm flex items-center justify-center gap-2.5 transition-all shadow-lg hover:shadow-sky-500/20 active:scale-95"
                  >
                    <Download className="w-4 h-4" />
                    <span>{isDownloading ? 'Preparing Windows .exe...' : 'Download for Windows (.exe)'}</span>
                  </button>
                  <button
                    onClick={() => handleDownloadApp('windows', 'zip')}
                    disabled={isDownloading}
                    className="w-full sm:w-auto px-4 py-3 rounded-xl bg-[#202024] hover:bg-[#27272a] border border-[#3f3f46] text-zinc-200 font-medium text-xs flex items-center justify-center gap-2 transition-colors"
                    title="Download complete Windows bundle with installer scripts"
                  >
                    <Package className="w-4 h-4 text-zinc-400" />
                    <span>Bundle (.zip)</span>
                  </button>
                </div>
              </div>

              {/* Windows Instructions */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 text-xs">
                <div className="rounded-xl border border-[#27272a] p-4 bg-[#121318] space-y-1">
                  <div className="font-semibold text-white flex items-center gap-1.5">
                    <span className="w-4 h-4 rounded-full bg-[#0284c7] text-[10px] font-bold flex items-center justify-center">1</span>
                    <span>Download .exe</span>
                  </div>
                  <p className="text-zinc-400">
                    Click <strong>Download for Windows (.exe)</strong> to get <code>Bloxd-Studio-1.0.0-Setup.exe</code>.
                  </p>
                </div>
                <div className="rounded-xl border border-[#27272a] p-4 bg-[#121318] space-y-1">
                  <div className="font-semibold text-white flex items-center gap-1.5">
                    <span className="w-4 h-4 rounded-full bg-[#0284c7] text-[10px] font-bold flex items-center justify-center">2</span>
                    <span>Launch</span>
                  </div>
                  <p className="text-zinc-400">
                    Double-click the <code>.exe</code> file to run Bloxd Studio in its dedicated desktop window.
                  </p>
                </div>
                <div className="rounded-xl border border-[#27272a] p-4 bg-[#121318] space-y-1">
                  <div className="font-semibold text-white flex items-center gap-1.5">
                    <span className="w-4 h-4 rounded-full bg-[#0284c7] text-[10px] font-bold flex items-center justify-center">3</span>
                    <span>Build &amp; Script</span>
                  </div>
                  <p className="text-zinc-400">
                    Edit voxels, write GameApi scripts, and export <code>.bx</code> files directly onto your hard drive.
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* macOS Platform Section */}
          {selectedPlatform === 'mac' && (
            <div className="space-y-4 pt-2">
              <div className="bg-[#181920] border border-sky-900/60 rounded-xl p-5 sm:p-6 flex flex-col sm:flex-row items-center justify-between gap-5">
                <div className="space-y-1 text-center sm:text-left">
                  <div className="flex items-center justify-center sm:justify-start gap-2">
                    <Laptop className="w-5 h-5 text-[#38bdf8]" />
                    <h2 className="font-bold text-base text-white">Bloxd Studio for macOS (.dmg)</h2>
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-sky-950 border border-sky-700/60 text-sky-300">
                      v1.0.0 (Apple Silicon &amp; Intel)
                    </span>
                  </div>
                  <p className="text-xs text-zinc-300">
                    macOS 11.0+ · Native disk image <code>.dmg</code> with retina icon &amp; Roblox → Bloxd converter (<code>.bloxdschem</code>, <code>.js</code>, <code>.bx</code>).
                  </p>
                </div>

                <div className="flex flex-col sm:flex-row items-center gap-2.5 w-full sm:w-auto">
                  <button
                    onClick={() => handleDownloadApp('mac', 'dmg')}
                    disabled={isDownloading}
                    className="w-full sm:w-auto px-6 py-3 rounded-xl bg-[#0284c7] hover:bg-[#0369a1] disabled:opacity-60 text-white font-bold text-sm flex items-center justify-center gap-2.5 transition-all shadow-lg hover:shadow-sky-500/20 active:scale-95"
                  >
                    <Download className="w-4 h-4" />
                    <span>{isDownloading ? 'Preparing macOS .dmg...' : 'Download for macOS (.dmg)'}</span>
                  </button>
                  <button
                    onClick={() => handleDownloadApp('mac', 'zip')}
                    disabled={isDownloading}
                    className="w-full sm:w-auto px-4 py-3 rounded-xl bg-[#202024] hover:bg-[#27272a] border border-[#3f3f46] text-zinc-200 font-medium text-xs flex items-center justify-center gap-2 transition-colors"
                    title="Download complete macOS app bundle zip"
                  >
                    <Package className="w-4 h-4 text-zinc-400" />
                    <span>Bundle (.zip)</span>
                  </button>
                </div>
              </div>

              {/* Mac Instructions */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 text-xs">
                <div className="rounded-xl border border-[#27272a] p-4 bg-[#121318] space-y-1">
                  <div className="font-semibold text-white flex items-center gap-1.5">
                    <span className="w-4 h-4 rounded-full bg-[#0284c7] text-[10px] font-bold flex items-center justify-center">1</span>
                    <span>Download .dmg</span>
                  </div>
                  <p className="text-zinc-400">
                    Download <code>Bloxd-Studio-1.0.0.dmg</code> for your Mac.
                  </p>
                </div>
                <div className="rounded-xl border border-[#27272a] p-4 bg-[#121318] space-y-1">
                  <div className="font-semibold text-white flex items-center gap-1.5">
                    <span className="w-4 h-4 rounded-full bg-[#0284c7] text-[10px] font-bold flex items-center justify-center">2</span>
                    <span>Install to Applications</span>
                  </div>
                  <p className="text-zinc-400">
                    Open the disk image and drag <strong>Bloxd Studio.app</strong> to your <code>/Applications</code> folder.
                  </p>
                </div>
                <div className="rounded-xl border border-[#27272a] p-4 bg-[#121318] space-y-1">
                  <div className="font-semibold text-white flex items-center gap-1.5">
                    <span className="w-4 h-4 rounded-full bg-[#0284c7] text-[10px] font-bold flex items-center justify-center">3</span>
                    <span>Launch</span>
                  </div>
                  <p className="text-zinc-400">
                    Open from Launchpad or Spotlight with retina graphics and full keyboard shortcuts.
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Linux Platform Section ("whatever Linux uses") */}
          {selectedPlatform === 'linux' && (
            <div className="space-y-4 pt-2">
              <div className="bg-[#181920] border border-sky-900/60 rounded-xl p-5 sm:p-6 flex flex-col sm:flex-row items-center justify-between gap-5">
                <div className="space-y-1 text-center sm:text-left">
                  <div className="flex items-center justify-center sm:justify-start gap-2">
                    <Terminal className="w-5 h-5 text-[#38bdf8]" />
                    <h2 className="font-bold text-base text-white">Bloxd Studio for Linux (.AppImage &amp; .deb)</h2>
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-sky-950 border border-sky-700/60 text-sky-300">
                      v1.0.0 (x86_64)
                    </span>
                  </div>
                  <p className="text-xs text-zinc-300">
                    Universal <code>.AppImage</code> &amp; native Debian/Ubuntu <code>.deb</code> with the Roblox → Bloxd converter (<code>.bloxdschem</code>, <code>.js</code>, <code>.bx</code>).
                  </p>
                </div>

                <div className="flex flex-col sm:flex-row items-center gap-2.5 w-full sm:w-auto">
                  <button
                    onClick={() => handleDownloadApp('linux', 'appimage')}
                    disabled={isDownloading}
                    className="w-full sm:w-auto px-5 py-3 rounded-xl bg-[#0284c7] hover:bg-[#0369a1] disabled:opacity-60 text-white font-bold text-sm flex items-center justify-center gap-2 transition-all shadow-lg hover:shadow-sky-500/20 active:scale-95"
                    title="Universal portable Linux application (Ubuntu, Fedora, Arch, Debian, etc.)"
                  >
                    <Download className="w-4 h-4" />
                    <span>{isDownloading ? 'Preparing...' : 'Download .AppImage'}</span>
                  </button>

                  <button
                    onClick={() => handleDownloadApp('linux', 'deb')}
                    disabled={isDownloading}
                    className="w-full sm:w-auto px-4 py-3 rounded-xl bg-[#1e293b] hover:bg-[#273549] border border-sky-700/70 text-sky-200 font-medium text-xs flex items-center justify-center gap-2 transition-colors"
                    title="Debian & Ubuntu installer package"
                  >
                    <Package className="w-4 h-4 text-sky-400" />
                    <span>Download .deb</span>
                  </button>

                  <button
                    onClick={() => handleDownloadApp('linux', 'zip')}
                    disabled={isDownloading}
                    className="w-full sm:w-auto px-3.5 py-3 rounded-xl bg-[#202024] hover:bg-[#27272a] border border-[#3f3f46] text-zinc-300 font-medium text-xs flex items-center justify-center gap-1.5 transition-colors"
                    title="Download Linux bundle with AppImage, deb, and run script"
                  >
                    <span>Bundle (.zip)</span>
                  </button>
                </div>
              </div>

              {/* Linux Instructions */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 text-xs">
                <div className="rounded-xl border border-[#27272a] p-4 bg-[#121318] space-y-1">
                  <div className="font-semibold text-white flex items-center gap-1.5">
                    <span className="w-4 h-4 rounded-full bg-[#0284c7] text-[10px] font-bold flex items-center justify-center">1</span>
                    <span>Download AppImage</span>
                  </div>
                  <p className="text-zinc-400 font-mono text-[11px]">
                    Bloxd-Studio-1.0.0-x86_64.AppImage
                  </p>
                  <p className="text-zinc-400">
                    Universal executable requiring no dependencies or root permissions.
                  </p>
                </div>
                <div className="rounded-xl border border-[#27272a] p-4 bg-[#121318] space-y-1">
                  <div className="font-semibold text-white flex items-center gap-1.5">
                    <span className="w-4 h-4 rounded-full bg-[#0284c7] text-[10px] font-bold flex items-center justify-center">2</span>
                    <span>Make Executable</span>
                  </div>
                  <code className="block bg-black/50 text-[#38bdf8] p-1.5 rounded text-[11px] font-mono select-all">
                    chmod +x Bloxd-Studio*.AppImage
                  </code>
                </div>
                <div className="rounded-xl border border-[#27272a] p-4 bg-[#121318] space-y-1">
                  <div className="font-semibold text-white flex items-center gap-1.5">
                    <span className="w-4 h-4 rounded-full bg-[#0284c7] text-[10px] font-bold flex items-center justify-center">3</span>
                    <span>Run or Install</span>
                  </div>
                  <code className="block bg-black/50 text-emerald-400 p-1.5 rounded text-[11px] font-mono select-all">
                    ./Bloxd-Studio*.AppImage
                  </code>
                  <p className="text-zinc-400">
                    Or install <code>.deb</code> with <code>sudo dpkg -i bloxd-studio*.deb</code>.
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* All-in-One Bundle Strip */}
          <div className="pt-4 border-t border-[#27272a] flex flex-col sm:flex-row items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 text-xs text-zinc-300 text-center sm:text-left">
              <img
                src="./assets/aistudio/bloxd_studio_logo_9c6320de.png"
                alt="Bloxd Studio logo"
                className="w-6 h-6 object-contain shrink-0"
                draggable={false}
              />
              <span>
                Need every platform? Download one <strong>.zip</strong> containing <code>.exe</code>, <code>.dmg</code>, <code>.deb</code>, <code>.AppImage</code>, and the Bloxd Studio logo.
              </span>
            </div>
            <button
              onClick={() => handleDownloadApp(selectedPlatform, 'all')}
              disabled={isDownloading}
              className="w-full sm:w-auto px-4 py-2 rounded-xl bg-[#202024] hover:bg-[#27272a] disabled:opacity-60 border border-[#3f3f46] text-zinc-100 font-medium text-xs flex items-center justify-center gap-2 shrink-0 transition-colors"
            >
              <Package className="w-4 h-4 text-[#38bdf8]" />
              <span>All Platforms (.zip)</span>
            </button>
          </div>

          {/* Feedback messages */}
          {downloadSuccess && (
            <div className="rounded-xl bg-emerald-950/60 border border-emerald-700/70 p-3.5 text-xs text-emerald-200 flex items-center gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>{downloadSuccess}</span>
            </div>
          )}

          {downloadError && (
            <div className="rounded-xl bg-rose-950/60 border border-rose-700/70 p-3.5 text-xs text-rose-200">
              {downloadError}
            </div>
          )}
        </div>

        {/* Features Comparison */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-[#15161b] border border-[#27272a] rounded-xl p-5 space-y-2">
            <HardDrive className="w-5 h-5 text-[#38bdf8]" />
            <h3 className="font-bold text-sm text-white">Save Locally on Your Computer</h3>
            <p className="text-xs text-zinc-400 leading-relaxed">
              Export and save your worlds as native <code>.bx</code> files directly onto your hard drive with no upload limits.
            </p>
          </div>

          <div className="bg-[#15161b] border border-[#27272a] rounded-xl p-5 space-y-2">
            <Cpu className="w-5 h-5 text-emerald-400" />
            <h3 className="font-bold text-sm text-white">Dedicated GPU Acceleration</h3>
            <p className="text-xs text-zinc-400 leading-relaxed">
              Smooth 60 FPS viewport rendering with custom shaders and texture packs isolated from browser tabs.
            </p>
          </div>

          <div className="bg-[#15161b] border border-[#27272a] rounded-xl p-5 space-y-2">
            <Code2 className="w-5 h-5 text-amber-400" />
            <h3 className="font-bold text-sm text-white">Full Bloxd GameApi Editor</h3>
            <p className="text-xs text-zinc-400 leading-relaxed">
              Built-in VS Code Monaco editor with strongly-typed <code>@bloxd</code> node_modules and offline IntelliSense.
            </p>
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="h-14 px-6 border-t border-[#27272a] bg-[#101115] flex items-center justify-between text-xs text-zinc-500">
        <span>Bloxd Studio Desktop Edition · Free &amp; Open Source</span>
        <button onClick={navigateToStudio} className="hover:text-zinc-300 transition-colors">
          Open Web Studio (/)
        </button>
      </footer>
    </div>
  );
};
