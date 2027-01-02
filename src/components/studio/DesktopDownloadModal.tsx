import React, { useEffect, useState } from 'react';
import {
  X,
  Download,
  Monitor,
  CheckCircle2,
  Terminal,
  Laptop,
  AppWindow,
  Package,
  ExternalLink,
} from 'lucide-react';

export type DesktopPlatformKey = 'windows' | 'mac' | 'linux';

interface DesktopDownloadModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialPlatform?: DesktopPlatformKey;
}

export const DesktopDownloadModal: React.FC<DesktopDownloadModalProps> = ({
  isOpen,
  onClose,
  initialPlatform = 'windows',
}) => {
  const [selectedPlatform, setSelectedPlatform] = useState<DesktopPlatformKey>(initialPlatform);
  const [isDownloading, setIsDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const [downloadSuccess, setDownloadSuccess] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setSelectedPlatform(initialPlatform);
      setDownloadError(null);
      setDownloadSuccess(null);
    }
  }, [isOpen, initialPlatform]);

  if (!isOpen) return null;

  const handleDownloadApp = async (
    platform: DesktopPlatformKey,
    type: 'exe' | 'dmg' | 'appimage' | 'deb' | 'zip' | 'all'
  ) => {
    if (isDownloading) return;
    setIsDownloading(true);
    setDownloadError(null);
    setDownloadSuccess(null);
    try {
      const appUrl = window.location.origin;
      let endpoint = '';
      let filename = '';
      let msg = '';

      if (type === 'all') {
        endpoint = `/api/download/all?appUrl=${encodeURIComponent(appUrl)}`;
        filename = 'Bloxd-Studio-Desktop-All.zip';
        msg = 'Downloaded Bloxd-Studio-Desktop-All.zip (.exe, .dmg, .deb, .AppImage & logo)!';
      } else if (platform === 'windows') {
        if (type === 'exe') {
          endpoint = `/api/download/windows/exe?appUrl=${encodeURIComponent(appUrl)}`;
          filename = 'Bloxd-Studio-1.0.0-Setup.exe';
          msg = 'Downloaded Bloxd-Studio-1.0.0-Setup.exe!';
        } else {
          endpoint = `/api/download/windows?appUrl=${encodeURIComponent(appUrl)}`;
          filename = 'Bloxd-Studio-Windows.zip';
          msg = 'Downloaded Bloxd-Studio-Windows.zip!';
        }
      } else if (platform === 'mac') {
        if (type === 'dmg') {
          endpoint = `/api/download/macos/dmg?appUrl=${encodeURIComponent(appUrl)}`;
          filename = 'Bloxd-Studio-1.0.0.dmg';
          msg = 'Downloaded Bloxd-Studio-1.0.0.dmg!';
        } else {
          endpoint = `/api/download/macos?appUrl=${encodeURIComponent(appUrl)}`;
          filename = 'Bloxd-Studio-macOS.zip';
          msg = 'Downloaded Bloxd-Studio-macOS.zip!';
        }
      } else if (platform === 'linux') {
        if (type === 'appimage') {
          endpoint = `/api/download/linux/appimage?appUrl=${encodeURIComponent(appUrl)}`;
          filename = 'Bloxd-Studio-1.0.0-x86_64.AppImage';
          msg = 'Downloaded Bloxd-Studio-1.0.0-x86_64.AppImage!';
        } else if (type === 'deb') {
          endpoint = `/api/download/linux/deb?appUrl=${encodeURIComponent(appUrl)}`;
          filename = 'bloxd-studio_1.0.0_amd64.deb';
          msg = 'Downloaded bloxd-studio_1.0.0_amd64.deb!';
        } else {
          endpoint = `/api/download/linux?appUrl=${encodeURIComponent(appUrl)}`;
          filename = 'Bloxd-Studio-Linux.zip';
          msg = 'Downloaded Bloxd-Studio-Linux.zip!';
        }
      }

      const res = await fetch(endpoint);
      if (!res.ok) {
        const errPayload = await res.json().catch(() => ({}));
        throw new Error(errPayload.error || `Download failed (${res.status})`);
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
      setDownloadSuccess(msg);
    } catch (err: any) {
      setDownloadError(err?.message || 'Failed to prepare desktop download.');
    } finally {
      setIsDownloading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-[2px] flex items-center justify-center p-4 select-none"
      role="dialog"
      aria-modal="true"
      aria-label="Download Bloxd Studio Desktop App"
    >
      <div className="bg-[#18181b] border border-[#27272a] rounded-2xl w-full max-w-2xl shadow-2xl overflow-hidden flex flex-col text-[#e2e8f0]">
        {/* Header */}
        <div className="px-5 py-4 bg-[#121214] border-b border-[#27272a] flex items-center justify-between">
          <div className="flex items-center gap-3">
            <img
              src="./assets/aistudio/bloxd_studio_logo_9c6320de.png"
              alt="Bloxd Studio"
              className="w-8 h-8 object-contain"
              draggable={false}
            />
            <div>
              <h2 className="font-bold text-base text-white leading-tight">
                Download Bloxd Studio Desktop App
              </h2>
              <p className="text-xs text-zinc-400">
                Native applications for Windows (.exe), macOS (.dmg), and Linux (.AppImage &amp; .deb)
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-[#27272a] transition-colors"
            title="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Platform Selector */}
        <div className="px-5 pt-4 bg-[#151518] border-b border-[#27272a]">
          <div className="grid grid-cols-3 gap-2.5 pb-4">
            <button
              onClick={() => setSelectedPlatform('windows')}
              className={`p-3 rounded-xl border text-left transition-all flex flex-col gap-1.5 ${
                selectedPlatform === 'windows'
                  ? 'bg-sky-950/50 border-[#0284c7] ring-1 ring-[#0284c7]/40'
                  : 'bg-[#18181b] border-[#27272a] hover:border-[#3f3f46]'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 font-semibold text-sm text-white">
                  <Monitor className="w-4 h-4 text-[#38bdf8]" />
                  Windows (.exe)
                </span>
                <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-emerald-950/70 text-emerald-300 border border-emerald-700/60">
                  Ready
                </span>
              </div>
              <span className="text-[11px] text-zinc-400">Win 10 / 11 (x64)</span>
            </button>

            <button
              onClick={() => setSelectedPlatform('mac')}
              className={`p-3 rounded-xl border text-left transition-all flex flex-col gap-1.5 ${
                selectedPlatform === 'mac'
                  ? 'bg-sky-950/50 border-[#0284c7] ring-1 ring-[#0284c7]/40'
                  : 'bg-[#18181b] border-[#27272a] hover:border-[#3f3f46]'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 font-semibold text-sm text-white">
                  <Laptop className="w-4 h-4 text-[#38bdf8]" />
                  macOS (.dmg)
                </span>
                <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-emerald-950/70 text-emerald-300 border border-emerald-700/60">
                  Ready
                </span>
              </div>
              <span className="text-[11px] text-zinc-400">Apple Silicon &amp; Intel</span>
            </button>

            <button
              onClick={() => setSelectedPlatform('linux')}
              className={`p-3 rounded-xl border text-left transition-all flex flex-col gap-1.5 ${
                selectedPlatform === 'linux'
                  ? 'bg-sky-950/50 border-[#0284c7] ring-1 ring-[#0284c7]/40'
                  : 'bg-[#18181b] border-[#27272a] hover:border-[#3f3f46]'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 font-semibold text-sm text-white">
                  <Terminal className="w-4 h-4 text-[#38bdf8]" />
                  Linux (.AppImage)
                </span>
                <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-emerald-950/70 text-emerald-300 border border-emerald-700/60">
                  Ready
                </span>
              </div>
              <span className="text-[11px] text-zinc-400">All Linux Distros</span>
            </button>
          </div>
        </div>

        {/* Body Content */}
        <div className="p-5 space-y-4 bg-[#18181b]">
          {selectedPlatform === 'windows' && (
            <div className="space-y-3">
              <div className="rounded-xl border border-sky-800/60 bg-sky-950/30 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <AppWindow className="w-4 h-4 text-[#38bdf8]" />
                    <span className="font-bold text-sm text-white">
                      Bloxd Studio for Windows (.exe)
                    </span>
                    <span className="text-[10px] font-mono bg-[#121214] border border-sky-700/60 text-sky-300 px-1.5 py-0.5 rounded">
                      v1.0.0 · x64
                    </span>
                  </div>
                  <p className="text-xs text-zinc-300 leading-relaxed">
                    Standalone Windows <code>.exe</code> with offline places, code editor, and Roblox → Bloxd converter (<code>.bloxdschem</code>, <code>.js</code>, <code>.bx</code>).
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    onClick={() => handleDownloadApp('windows', 'exe')}
                    disabled={isDownloading}
                    className="px-4 py-2.5 rounded-xl bg-[#0284c7] hover:bg-[#0369a1] disabled:opacity-60 text-white font-semibold text-xs flex items-center justify-center gap-2 transition-colors"
                  >
                    <Download className="w-4 h-4" />
                    <span>Download .exe</span>
                  </button>
                  <button
                    onClick={() => handleDownloadApp('windows', 'zip')}
                    disabled={isDownloading}
                    className="px-3 py-2.5 rounded-xl bg-[#202024] hover:bg-[#27272a] border border-[#3f3f46] text-zinc-300 font-medium text-xs flex items-center justify-center gap-1.5 transition-colors"
                    title="Download complete zip bundle"
                  >
                    <span>.zip</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {selectedPlatform === 'mac' && (
            <div className="space-y-3">
              <div className="rounded-xl border border-sky-800/60 bg-sky-950/30 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <Laptop className="w-4 h-4 text-[#38bdf8]" />
                    <span className="font-bold text-sm text-white">
                      Bloxd Studio for macOS (.dmg)
                    </span>
                    <span className="text-[10px] font-mono bg-[#121214] border border-sky-700/60 text-sky-300 px-1.5 py-0.5 rounded">
                      v1.0.0 · Universal
                    </span>
                  </div>
                  <p className="text-xs text-zinc-300 leading-relaxed">
                    Native macOS <code>.dmg</code> installer for Apple Silicon &amp; Intel Macs with Roblox → Bloxd converter (<code>.bloxdschem</code>, <code>.js</code>, <code>.bx</code>).
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    onClick={() => handleDownloadApp('mac', 'dmg')}
                    disabled={isDownloading}
                    className="px-4 py-2.5 rounded-xl bg-[#0284c7] hover:bg-[#0369a1] disabled:opacity-60 text-white font-semibold text-xs flex items-center justify-center gap-2 transition-colors"
                  >
                    <Download className="w-4 h-4" />
                    <span>Download .dmg</span>
                  </button>
                  <button
                    onClick={() => handleDownloadApp('mac', 'zip')}
                    disabled={isDownloading}
                    className="px-3 py-2.5 rounded-xl bg-[#202024] hover:bg-[#27272a] border border-[#3f3f46] text-zinc-300 font-medium text-xs flex items-center justify-center gap-1.5 transition-colors"
                    title="Download complete zip bundle"
                  >
                    <span>.zip</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {selectedPlatform === 'linux' && (
            <div className="space-y-3">
              <div className="rounded-xl border border-sky-800/60 bg-sky-950/30 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <Terminal className="w-4 h-4 text-[#38bdf8]" />
                    <span className="font-bold text-sm text-white">
                      Bloxd Studio for Linux (.AppImage / .deb)
                    </span>
                    <span className="text-[10px] font-mono bg-[#121214] border border-sky-700/60 text-sky-300 px-1.5 py-0.5 rounded">
                      v1.0.0 · x86_64
                    </span>
                  </div>
                  <p className="text-xs text-zinc-300 leading-relaxed">
                    Portable <code>.AppImage</code> &amp; native Debian <code>.deb</code> with the built-in Roblox → Bloxd converter (<code>.bloxdschem</code>, <code>.js</code>, <code>.bx</code>).
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    onClick={() => handleDownloadApp('linux', 'appimage')}
                    disabled={isDownloading}
                    className="px-4 py-2.5 rounded-xl bg-[#0284c7] hover:bg-[#0369a1] disabled:opacity-60 text-white font-semibold text-xs flex items-center justify-center gap-2 transition-colors"
                  >
                    <Download className="w-4 h-4" />
                    <span>Download .AppImage</span>
                  </button>
                  <button
                    onClick={() => handleDownloadApp('linux', 'deb')}
                    disabled={isDownloading}
                    className="px-3 py-2.5 rounded-xl bg-[#1e293b] hover:bg-[#273549] border border-sky-700/70 text-sky-200 font-medium text-xs flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <span>.deb</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* All-in-One ZIP */}
          <div className="pt-3 border-t border-[#27272a] flex flex-col sm:flex-row items-center justify-between gap-2.5 text-xs">
            <div className="flex items-center gap-2 text-zinc-400">
              <img
                src="./assets/aistudio/bloxd_studio_logo_9c6320de.png"
                alt="Bloxd Studio logo"
                className="w-5 h-5 object-contain shrink-0"
                draggable={false}
              />
              <span>
                All-in-one <code>.zip</code>: <code>.exe</code>, <code>.dmg</code>, <code>.deb</code>, <code>.AppImage</code> + logo
              </span>
            </div>
            <button
              onClick={() => handleDownloadApp(selectedPlatform, 'all')}
              disabled={isDownloading}
              className="px-3 py-1.5 rounded-lg bg-[#202024] hover:bg-[#27272a] disabled:opacity-60 border border-[#3f3f46] text-zinc-200 font-medium text-xs flex items-center gap-1.5 shrink-0 transition-colors"
            >
              <Package className="w-3.5 h-3.5 text-[#38bdf8]" />
              <span>All (.zip)</span>
            </button>
          </div>

          {downloadError && (
            <div className="rounded-lg bg-rose-950/60 border border-rose-700/70 px-3 py-2 text-xs text-rose-200">
              {downloadError}
            </div>
          )}

          {downloadSuccess && (
            <div className="rounded-lg bg-emerald-950/60 border border-emerald-700/70 px-3 py-2 text-xs text-emerald-200 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>{downloadSuccess}</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
