import React, { useEffect, useState } from 'react';
import {
  X,
  Download,
  Monitor,
  CheckCircle2,
  Clock,
  Terminal,
  Laptop,
  AppWindow,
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
  const [downloadedPlatform, setDownloadedPlatform] = useState<'windows' | 'mac' | null>(null);

  useEffect(() => {
    if (isOpen) {
      setSelectedPlatform(initialPlatform);
      setDownloadError(null);
    }
  }, [isOpen, initialPlatform]);

  if (!isOpen) return null;

  const handleDownload = async (platform: 'windows' | 'mac') => {
    if (isDownloading) return;
    setIsDownloading(true);
    setDownloadError(null);
    try {
      const appUrl = window.location.origin;
      const endpoint =
        platform === 'windows'
          ? `/api/download/windows?appUrl=${encodeURIComponent(appUrl)}`
          : `/api/download/macos?appUrl=${encodeURIComponent(appUrl)}`;
      const res = await fetch(endpoint);
      if (!res.ok) {
        const errPayload = await res.json().catch(() => ({}));
        throw new Error(errPayload.error || `Download failed (${res.status})`);
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = platform === 'windows' ? 'Bloxd-Studio-Windows.zip' : 'Bloxd-Studio-macOS.zip';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      setDownloadedPlatform(platform);
    } catch (err: any) {
      setDownloadError(err?.message || 'Failed to prepare desktop download package.');
    } finally {
      setIsDownloading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] flex items-center justify-center p-4 select-none"
      role="dialog"
      aria-modal="true"
      aria-label="Download Bloxd Studio for Computer"
    >
      <div className="bg-white border border-[#d4d4d8] rounded-2xl w-full max-w-2xl shadow-2xl overflow-hidden flex flex-col text-[#1f2328]">
        {/* Header */}
        <div className="px-5 py-4 bg-[#f7f8fa] border-b border-[#e5e7eb] flex items-center justify-between">
          <div className="flex items-center gap-3">
            <img
              src="/assets/aistudio/bloxd_studio_logo_9c6320de.png"
              alt="Bloxd Studio"
              className="w-8 h-8 object-contain"
              draggable={false}
            />
            <div>
              <h2 className="font-bold text-base text-[#111827] leading-tight">
                Download Bloxd Studio for Computer
              </h2>
              <p className="text-xs text-[#6b7280]">
                Dedicated desktop app packages for Windows &amp; macOS — Linux coming next
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#6b7280] hover:text-[#111827] hover:bg-[#e5e7eb] transition-colors"
            title="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Platform Selector */}
        <div className="px-5 pt-4 bg-[#fcfcfd] border-b border-[#e5e7eb]">
          <div className="grid grid-cols-3 gap-2.5 pb-4">
            <button
              onClick={() => setSelectedPlatform('windows')}
              className={`p-3 rounded-xl border text-left transition-all flex flex-col gap-1.5 ${
                selectedPlatform === 'windows'
                  ? 'bg-[#eff6ff] border-[#0078d4] ring-1 ring-[#0078d4]/30'
                  : 'bg-white border-[#d4d4d8] hover:border-[#94a3b8]'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 font-semibold text-sm text-[#111827]">
                  <Monitor className="w-4 h-4 text-[#0078d4]" />
                  Windows
                </span>
                <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-700 border border-emerald-200">
                  Available
                </span>
              </div>
              <span className="text-[11px] text-[#4b5563]">Windows 10 / 11 (x64)</span>
            </button>

            <button
              onClick={() => setSelectedPlatform('mac')}
              className={`p-3 rounded-xl border text-left transition-all flex flex-col gap-1.5 ${
                selectedPlatform === 'mac'
                  ? 'bg-[#eff6ff] border-[#0078d4] ring-1 ring-[#0078d4]/30'
                  : 'bg-white border-[#d4d4d8] hover:border-[#94a3b8]'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 font-semibold text-sm text-[#111827]">
                  <Laptop className="w-4 h-4 text-[#0078d4]" />
                  macOS
                </span>
                <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-700 border border-emerald-200">
                  Available
                </span>
              </div>
              <span className="text-[11px] text-[#4b5563]">Apple Silicon &amp; Intel</span>
            </button>

            <button
              onClick={() => setSelectedPlatform('linux')}
              className={`p-3 rounded-xl border text-left transition-all flex flex-col gap-1.5 ${
                selectedPlatform === 'linux'
                  ? 'bg-[#f8fafc] border-[#64748b] ring-1 ring-[#64748b]/20'
                  : 'bg-white border-[#d4d4d8] hover:border-[#94a3b8]'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 font-semibold text-sm text-[#111827]">
                  <Terminal className="w-4 h-4 text-[#475569]" />
                  Linux
                </span>
                <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 border border-amber-200">
                  Coming Soon
                </span>
              </div>
              <span className="text-[11px] text-[#6b7280]">After macOS</span>
            </button>
          </div>
        </div>

        {/* Body Content */}
        <div className="p-5 space-y-4 bg-white">
          {selectedPlatform === 'windows' && (
            <>
              <div className="rounded-xl border border-[#dbeafe] bg-[#f8fbff] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <AppWindow className="w-4 h-4 text-[#0078d4]" />
                    <span className="font-bold text-sm text-[#111827]">
                      Bloxd-Studio-Windows.zip
                    </span>
                    <span className="text-[10px] font-mono bg-white border border-[#bfdbfe] text-[#1d4ed8] px-1.5 py-0.5 rounded">
                      v1.0.0 · Win 10/11
                    </span>
                  </div>
                  <p className="text-xs text-[#4b5563] leading-relaxed">
                    Includes a 1-click Windows Desktop Installer (Desktop &amp; Start Menu shortcuts
                    with the Bloxd Studio icon) plus an Electron standalone <code>.exe</code>{' '}
                    builder.
                  </p>
                </div>

                <button
                  onClick={() => handleDownload('windows')}
                  disabled={isDownloading}
                  className="shrink-0 px-4 py-2.5 rounded-xl bg-[#0078d4] hover:bg-[#006abc] disabled:opacity-60 text-white font-semibold text-xs flex items-center justify-center gap-2 shadow-sm transition-colors"
                >
                  <Download className="w-4 h-4" />
                  <span>
                    {isDownloading
                      ? 'Preparing ZIP...'
                      : downloadedPlatform === 'windows'
                      ? 'Download Windows ZIP Again'
                      : 'Download for Windows'}
                  </span>
                </button>
              </div>

              {downloadError && (
                <div className="rounded-lg bg-rose-50 border border-rose-200 px-3 py-2 text-xs text-rose-700">
                  {downloadError}
                </div>
              )}

              {downloadedPlatform === 'windows' && !downloadError && (
                <div className="rounded-lg bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs text-emerald-800 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>
                    Downloaded <strong>Bloxd-Studio-Windows.zip</strong>! Extract it and
                    double-click <strong>Install Bloxd Studio (Windows).bat</strong>.
                  </span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="rounded-xl border border-[#e5e7eb] p-3.5 bg-[#fafafa] space-y-1.5">
                  <div className="font-semibold text-[#111827] flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Option 1: Instant Desktop Installer</span>
                  </div>
                  <ol className="list-decimal pl-4 space-y-1 text-[#4b5563]">
                    <li>
                      Extract <code>Bloxd-Studio-Windows.zip</code>.
                    </li>
                    <li>
                      Run <code>Install Bloxd Studio (Windows).bat</code>.
                    </li>
                    <li>
                      Launch from your Desktop or Start Menu shortcut in a frameless app window.
                    </li>
                  </ol>
                </div>

                <div className="rounded-xl border border-[#e5e7eb] p-3.5 bg-[#fafafa] space-y-1.5">
                  <div className="font-semibold text-[#111827] flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#0078d4]" />
                    <span>Option 2: Standalone Windows .EXE</span>
                  </div>
                  <ol className="list-decimal pl-4 space-y-1 text-[#4b5563]">
                    <li>
                      Open the included <code>electron</code> folder.
                    </li>
                    <li>
                      Run <code>Build-Windows-EXE.bat</code> (uses Node.js).
                    </li>
                    <li>
                      Produces <code>Bloxd Studio Setup 1.0.0.exe</code> &amp; portable{' '}
                      <code>.exe</code>.
                    </li>
                  </ol>
                </div>
              </div>
            </>
          )}

          {selectedPlatform === 'mac' && (
            <>
              <div className="rounded-xl border border-[#dbeafe] bg-[#f8fbff] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <Laptop className="w-4 h-4 text-[#0078d4]" />
                    <span className="font-bold text-sm text-[#111827]">
                      Bloxd-Studio-macOS.zip
                    </span>
                    <span className="text-[10px] font-mono bg-white border border-[#bfdbfe] text-[#1d4ed8] px-1.5 py-0.5 rounded">
                      v1.0.0 · M1-M4 &amp; Intel
                    </span>
                  </div>
                  <p className="text-xs text-[#4b5563] leading-relaxed">
                    Creates a native <code>/Applications/Bloxd Studio.app</code> bundle with a
                    retina <code>AppIcon.icns</code> and includes an Electron universal{' '}
                    <code>.dmg</code> builder.
                  </p>
                </div>

                <button
                  onClick={() => handleDownload('mac')}
                  disabled={isDownloading}
                  className="shrink-0 px-4 py-2.5 rounded-xl bg-[#0078d4] hover:bg-[#006abc] disabled:opacity-60 text-white font-semibold text-xs flex items-center justify-center gap-2 shadow-sm transition-colors"
                >
                  <Download className="w-4 h-4" />
                  <span>
                    {isDownloading
                      ? 'Preparing ZIP...'
                      : downloadedPlatform === 'mac'
                      ? 'Download macOS ZIP Again'
                      : 'Download for macOS'}
                  </span>
                </button>
              </div>

              {downloadError && (
                <div className="rounded-lg bg-rose-50 border border-rose-200 px-3 py-2 text-xs text-rose-700">
                  {downloadError}
                </div>
              )}

              {downloadedPlatform === 'mac' && !downloadError && (
                <div className="rounded-lg bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs text-emerald-800 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>
                    Downloaded <strong>Bloxd-Studio-macOS.zip</strong>! Extract it and run{' '}
                    <strong>Install Bloxd Studio (macOS).command</strong>.
                  </span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="rounded-xl border border-[#e5e7eb] p-3.5 bg-[#fafafa] space-y-1.5">
                  <div className="font-semibold text-[#111827] flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Option 1: Native .APP Installer</span>
                  </div>
                  <ol className="list-decimal pl-4 space-y-1 text-[#4b5563]">
                    <li>
                      Extract <code>Bloxd-Studio-macOS.zip</code>.
                    </li>
                    <li>
                      Open <code>Install Bloxd Studio (macOS).command</code>.
                    </li>
                    <li>
                      Installs <code>Bloxd Studio.app</code> into <code>/Applications</code>.
                    </li>
                  </ol>
                </div>

                <div className="rounded-xl border border-[#e5e7eb] p-3.5 bg-[#fafafa] space-y-1.5">
                  <div className="font-semibold text-[#111827] flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#0078d4]" />
                    <span>Option 2: Universal .DMG Builder</span>
                  </div>
                  <ol className="list-decimal pl-4 space-y-1 text-[#4b5563]">
                    <li>
                      Open the included <code>electron</code> folder.
                    </li>
                    <li>
                      Run <code>Build-macOS-DMG.command</code> (uses Node.js).
                    </li>
                    <li>
                      Generates universal Apple Silicon + Intel <code>.dmg</code> &amp;{' '}
                      <code>.app</code>.
                    </li>
                  </ol>
                </div>
              </div>
            </>
          )}

          {selectedPlatform === 'linux' && (
            <div className="rounded-xl border border-[#e5e7eb] bg-[#f8fafc] p-5 flex items-start gap-3.5">
              <div className="p-2.5 rounded-xl bg-amber-100 text-amber-700 shrink-0">
                <Clock className="w-5 h-5" />
              </div>
              <div className="space-y-2">
                <h3 className="font-bold text-sm text-[#111827]">
                  Bloxd Studio for Linux — Coming Next
                </h3>
                <p className="text-xs text-[#4b5563] leading-relaxed">
                  Windows and macOS desktop downloads are ready now. Linux (<code>.AppImage</code>{' '}
                  and <code>.deb</code>) will follow next!
                </p>
                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    onClick={() => setSelectedPlatform('windows')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0078d4] text-white text-xs font-medium hover:bg-[#006abc] transition-colors"
                  >
                    <Monitor className="w-3.5 h-3.5" />
                    <span>Windows Download</span>
                  </button>
                  <button
                    onClick={() => setSelectedPlatform('mac')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-[#d4d4d8] text-[#111827] text-xs font-medium hover:bg-[#f3f4f6] transition-colors"
                  >
                    <Laptop className="w-3.5 h-3.5" />
                    <span>macOS Download</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
