import React, { useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Box,
  Check,
  Code2,
  Copy,
  Download,
  FileCode2,
  FolderArchive,
  Image as ImageIcon,
  Palette,
  Play,
  Sparkles,
  Upload,
} from 'lucide-react';
import {
  convertRobloxXmlToBloxd,
  convertStandaloneLuauToBloxd,
  ROBLOX_SAMPLE_PRESETS,
  RobloxToBloxdResult,
} from '../../utils/robloxToBloxd';
import {
  downloadArrayBuffer,
  downloadBlob,
  downloadRobloxToBloxdBundleZip,
  downloadTextFile,
  generateAllAssetFiles,
  GeneratedAssetFiles,
} from '../../utils/robloxAssetPack';
import { downloadBxFile, downloadConvertedSchematic } from '../../utils/bxFormat';

interface RobloxToBloxdPageProps {
  onOpenStudio: () => void;
  onImportToStudio?: (result: RobloxToBloxdResult) => void;
}

type InputMode = 'file' | 'script';
type ResultTab = 'overview' | 'scripts' | 'assets' | 'css';

const SAMPLE_LUAU_SCRIPT = `-- Emergency City vehicle dispatch script
local Players = game:GetService("Players")
local RunService = game:GetService("RunService")

Players.PlayerAdded:Connect(function(player)
  print("Welcome to Emergency City! Firetruck, Police Car, and Ambulance ready.")
end)

local elapsed = 0
RunService.Heartbeat:Connect(function(dt)
  elapsed = elapsed + dt
  if elapsed >= 5 then
    elapsed = 0
    warn("Patrol tick running!")
  end
end)`;

export const RobloxToBloxdPage: React.FC<RobloxToBloxdPageProps> = ({
  onOpenStudio,
  onImportToStudio,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [inputMode, setInputMode] = useState<InputMode>('file');
  const [luauName, setLuauName] = useState('EmergencyDispatch');
  const [luauText, setLuauText] = useState(SAMPLE_LUAU_SCRIPT);
  const [isDragging, setIsDragging] = useState(false);
  const [isConverting, setIsConverting] = useState(false);
  const [isExportingZip, setIsExportingZip] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<RobloxToBloxdResult | null>(null);
  const [assetFiles, setAssetFiles] = useState<Record<string, GeneratedAssetFiles>>({});
  const [activeTab, setActiveTab] = useState<ResultTab>('overview');
  const [selectedScriptId, setSelectedScriptId] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const finalizeResult = async (conv: RobloxToBloxdResult) => {
    setResult(conv);
    setSelectedScriptId(conv.convertedScripts[0]?.id ?? null);
    setActiveTab('overview');
    if (conv.customAssets.length > 0) {
      const generated = await generateAllAssetFiles(conv.customAssets);
      setAssetFiles(generated);
    } else {
      setAssetFiles({});
    }
  };

  const handleFile = async (file: File) => {
    setError(null);
    setIsConverting(true);
    try {
      const text = await file.text();
      const lower = file.name.toLowerCase();
      if (lower.endsWith('.lua') || lower.endsWith('.luau') || lower.endsWith('.txt')) {
        const conv = convertStandaloneLuauToBloxd(text, file.name);
        await finalizeResult(conv);
      } else {
        const conv = convertRobloxXmlToBloxd(text, file.name);
        await finalizeResult(conv);
      }
    } catch (err: any) {
      setError(err?.message || 'Failed to convert Roblox file.');
      setResult(null);
    } finally {
      setIsConverting(false);
    }
  };

  const handleConvertLuau = async () => {
    if (!luauText.trim()) {
      setError('Paste a Roblox Luau script before converting.');
      return;
    }
    setError(null);
    setIsConverting(true);
    try {
      const conv = convertStandaloneLuauToBloxd(luauText, luauName || 'ConvertedScript');
      await finalizeResult(conv);
    } catch (err: any) {
      setError(err?.message || 'Failed to convert Luau script.');
    } finally {
      setIsConverting(false);
    }
  };

  const handleLoadPreset = async (presetId: string) => {
    const preset = ROBLOX_SAMPLE_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    setError(null);
    setIsConverting(true);
    try {
      const conv = convertRobloxXmlToBloxd(preset.xml, preset.fileName);
      await finalizeResult(conv);
    } catch (err: any) {
      setError(err?.message || 'Failed to load sample preset.');
    } finally {
      setIsConverting(false);
    }
  };

  const handleDownloadFullZip = async () => {
    if (!result || isExportingZip) return;
    setIsExportingZip(true);
    try {
      await downloadRobloxToBloxdBundleZip(result, assetFiles);
    } catch (err: any) {
      setError(err?.message || 'Failed to generate ZIP bundle.');
    } finally {
      setIsExportingZip(false);
    }
  };

  const handleCopy = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1800);
    } catch {
      /* ignore clipboard error */
    }
  };

  const activeScript =
    result?.convertedScripts.find((s) => s.id === selectedScriptId) ??
    result?.convertedScripts[0] ??
    null;

  return (
    <div className="min-h-screen bg-[#0d0e12] text-[#e2e8f0] flex flex-col font-sans">
      {/* Header */}
      <header className="h-16 px-6 bg-[#121318]/95 border-b border-[#27272a] flex items-center justify-between sticky top-0 z-30">
        <div className="flex items-center gap-3">
          <img
            src="./assets/aistudio/bloxd_studio_logo_9c6320de.png"
            alt="Bloxd Studio"
            className="w-8 h-8 object-contain"
            draggable={false}
          />
          <div>
            <div className="flex items-center gap-2">
              <span className="font-bold text-base text-white tracking-tight">Bloxd Studio</span>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-sky-950/80 text-[#38bdf8] border border-sky-800/60 font-semibold uppercase">
                /robloxtobloxd
              </span>
            </div>
            <p className="text-[11px] text-zinc-400">
              Convert Roblox games &amp; scripts to Bloxd.io worlds, .glb/.png packs &amp; CSS
            </p>
          </div>
        </div>

        <button
          onClick={onOpenStudio}
          className="px-3.5 py-1.5 rounded-lg border border-[#3f3f46] hover:bg-[#202024] text-zinc-200 transition-colors flex items-center gap-1.5 text-xs font-medium"
        >
          <ArrowLeft className="w-3.5 h-3.5 text-[#38bdf8]" />
          <span>Back to Studio</span>
        </button>
      </header>

      <main className="flex-1 max-w-6xl mx-auto w-full px-4 sm:px-6 py-8 space-y-6">
        {/* Hero */}
        <section className="text-center max-w-2xl mx-auto space-y-2.5">
          <h1 className="text-3xl sm:text-4xl font-extrabold text-white tracking-tight">
            Roblox to Bloxd Converter
          </h1>
          <p className="text-sm text-zinc-400 leading-relaxed">
            Upload a Roblox <code className="text-zinc-200">.rbxlx</code> / <code className="text-zinc-200">.rbxmx</code> place
            or <code className="text-zinc-200">.luau</code> script. Standard parts become Bloxd blocks, scripts convert to
            JavaScript (multiline <code className="text-zinc-200">/* */</code> comments), unsupported objects like
            firetrucks, police cars, and ambulances export as a <code className="text-zinc-200">.glb</code> +{' '}
            <code className="text-zinc-200">.png</code> texture pack, and the game style becomes a texture pack{' '}
            <code className="text-zinc-200">style.css</code>.
          </p>
        </section>

        {/* Input Card */}
        <section className="bg-[#15161b] border border-[#27272a] rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex bg-[#0f1014] border border-[#27272a] rounded-lg p-1 text-xs">
              <button
                onClick={() => setInputMode('file')}
                className={`px-3 py-1.5 rounded-md font-medium transition-colors flex items-center gap-1.5 ${
                  inputMode === 'file'
                    ? 'bg-[#0284c7] text-white'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Upload Game / Script</span>
              </button>
              <button
                onClick={() => setInputMode('script')}
                className={`px-3 py-1.5 rounded-md font-medium transition-colors flex items-center gap-1.5 ${
                  inputMode === 'script'
                    ? 'bg-[#0284c7] text-white'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <Code2 className="w-3.5 h-3.5" />
                <span>Paste Luau Script</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="text-zinc-500">Try sample:</span>
              {ROBLOX_SAMPLE_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  onClick={() => void handleLoadPreset(preset.id)}
                  disabled={isConverting}
                  className="px-2.5 py-1 rounded-md bg-[#1e2028] hover:bg-[#272a36] border border-[#3f3f46] text-sky-300 font-medium transition-colors"
                  title={preset.description}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          {inputMode === 'file' ? (
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragging(false);
                const file = e.dataTransfer.files?.[0];
                if (file) void handleFile(file);
              }}
              onClick={() => fileInputRef.current?.click()}
              className={`border-2 border-dashed rounded-xl p-8 text-center cursor-pointer transition-all ${
                isDragging
                  ? 'border-[#38bdf8] bg-sky-950/30'
                  : 'border-[#3f3f46] hover:border-[#0284c7] bg-[#101116]'
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".rbxlx,.rbxmx,.rblx,.rbxl,.rbxm,.xml,.lua,.luau,.txt"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void handleFile(file);
                  e.target.value = '';
                }}
              />
              <Upload className="w-8 h-8 text-[#38bdf8] mx-auto mb-2.5" />
              <div className="text-sm font-semibold text-white">
                {isConverting ? 'Converting Roblox assets...' : 'Drop a Roblox file here or click to browse'}
              </div>
              <div className="text-xs text-zinc-400 mt-1">
                Supports <span className="text-zinc-200 font-mono">.rbxlx</span>,{' '}
                <span className="text-zinc-200 font-mono">.rbxmx</span>, XML{' '}
                <span className="text-zinc-200 font-mono">.rblx</span>,{' '}
                <span className="text-zinc-200 font-mono">.luau</span>, and{' '}
                <span className="text-zinc-200 font-mono">.lua</span>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex flex-col sm:flex-row gap-2.5">
                <input
                  type="text"
                  value={luauName}
                  onChange={(e) => setLuauName(e.target.value)}
                  placeholder="Script name (e.g. EmergencyDispatch)"
                  className="bg-[#0f1014] border border-[#3f3f46] focus:border-[#0284c7] rounded-lg px-3 py-2 text-xs text-white outline-none sm:w-64"
                />
                <button
                  onClick={() => void handleConvertLuau()}
                  disabled={isConverting}
                  className="px-4 py-2 rounded-lg bg-[#0284c7] hover:bg-[#0369a1] disabled:opacity-60 text-white text-xs font-semibold flex items-center justify-center gap-1.5"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>{isConverting ? 'Converting...' : 'Convert Script to Bloxd'}</span>
                </button>
              </div>
              <textarea
                value={luauText}
                onChange={(e) => setLuauText(e.target.value)}
                rows={8}
                spellCheck={false}
                className="w-full bg-[#09090b] border border-[#27272a] focus:border-[#0284c7] rounded-xl p-3.5 font-mono text-xs text-zinc-100 outline-none resize-y"
              />
            </div>
          )}

          {error && (
            <div className="rounded-lg bg-rose-950/60 border border-rose-700/70 px-3.5 py-2.5 text-xs text-rose-200">
              {error}
            </div>
          )}
        </section>

        {/* Conversion Output */}
        {result && (
          <section className="bg-[#15161b] border border-[#27272a] rounded-2xl overflow-hidden shadow-2xl">
            {/* Output Action Bar */}
            <div className="px-5 py-4 bg-[#121318] border-b border-[#27272a] flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-base font-bold text-white">{result.gameName}</h2>
                  <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-emerald-950/70 text-emerald-300 border border-emerald-700/60">
                    {result.sourceFormat} → Bloxd
                  </span>
                </div>
                <p className="text-xs text-zinc-400 mt-0.5">
                  {result.stats.voxelCount.toLocaleString()} blocks · {result.stats.scriptCount} JS scripts ·{' '}
                  {result.stats.customAssetCount} custom .glb/.png assets · Sky: {result.skyPreset}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  onClick={() => downloadBxFile(result.bxExport)}
                  className="px-3.5 py-2 rounded-lg bg-[#0284c7] hover:bg-[#0369a1] text-white text-xs font-bold flex items-center gap-1.5 transition-colors"
                  title="Download all-in-one Bloxd Studio project (.bx with world + folders + .js scripts)"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download .bx</span>
                </button>
                <button
                  onClick={() => downloadConvertedSchematic(result.convertedBundle.schematicFile)}
                  className="px-3 py-2 rounded-lg bg-[#1e293b] hover:bg-[#283548] border border-sky-700/60 text-sky-200 text-xs font-semibold flex items-center gap-1.5 transition-colors"
                  title="Download Bloxd voxel schematic (.bloxdschem)"
                >
                  <Download className="w-3.5 h-3.5 text-[#38bdf8]" />
                  <span>.bloxdschem</span>
                </button>
                <button
                  onClick={() =>
                    downloadTextFile(
                      result.combinedScriptJs,
                      `${result.gameName.replace(/[^a-zA-Z0-9_-]+/g, '_') || 'script'}.js`,
                      'text/javascript;charset=utf-8'
                    )
                  }
                  className="px-3 py-2 rounded-lg bg-[#1e293b] hover:bg-[#283548] border border-emerald-700/60 text-emerald-200 text-xs font-semibold flex items-center gap-1.5 transition-colors"
                  title="Download converted Bloxd.io JavaScript (.js)"
                >
                  <Download className="w-3.5 h-3.5 text-emerald-400" />
                  <span>.js</span>
                </button>
                {onImportToStudio && (
                  <button
                    onClick={() => onImportToStudio(result)}
                    className="px-3 py-2 rounded-lg bg-[#202024] hover:bg-[#27272a] border border-[#3f3f46] text-zinc-100 text-xs font-medium flex items-center gap-1.5 transition-colors"
                  >
                    <Play className="w-3.5 h-3.5 fill-current text-[#38bdf8]" />
                    <span>Open in Studio</span>
                  </button>
                )}
                <button
                  onClick={() => void handleDownloadFullZip()}
                  disabled={isExportingZip}
                  className="px-3 py-2 rounded-lg bg-[#202024] hover:bg-[#27272a] disabled:opacity-60 border border-[#3f3f46] text-zinc-200 text-xs font-medium flex items-center gap-1.5 transition-colors"
                  title="Download .bx, .bloxdschem, .js, .glb models, .png textures, and style.css in one ZIP"
                >
                  <FolderArchive className="w-3.5 h-3.5 text-amber-300" />
                  <span>{isExportingZip ? 'Bundling...' : 'Full .zip'}</span>
                </button>
              </div>
            </div>

            {/* Tabs */}
            <div className="px-4 bg-[#121318] border-b border-[#27272a] flex items-center gap-1 overflow-x-auto text-xs">
              {(
                [
                  { id: 'overview', label: 'Overview', icon: <Box className="w-3.5 h-3.5" /> },
                  {
                    id: 'scripts',
                    label: `Scripts (${result.convertedScripts.length})`,
                    icon: <FileCode2 className="w-3.5 h-3.5" />,
                  },
                  {
                    id: 'assets',
                    label: `Texture Pack (.glb & .png) (${result.customAssets.length})`,
                    icon: <ImageIcon className="w-3.5 h-3.5" />,
                  },
                  { id: 'css', label: 'Texture Pack CSS', icon: <Palette className="w-3.5 h-3.5" /> },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`px-3.5 py-2.5 flex items-center gap-1.5 border-b-2 transition-colors whitespace-nowrap font-medium ${
                    activeTab === tab.id
                      ? 'border-[#0284c7] text-white'
                      : 'border-transparent text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {tab.icon}
                  <span>{tab.label}</span>
                </button>
              ))}
            </div>

            {/* Tab Body */}
            <div className="p-5 sm:p-6">
              {activeTab === 'overview' && (
                <div className="space-y-5">
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                    <div className="rounded-xl bg-[#101116] border border-[#27272a] p-4">
                      <div className="text-[11px] text-zinc-400">Bloxd Blocks</div>
                      <div className="text-xl font-bold text-white mt-0.5">
                        {result.stats.voxelCount.toLocaleString()}
                      </div>
                    </div>
                    <div className="rounded-xl bg-[#101116] border border-[#27272a] p-4">
                      <div className="text-[11px] text-zinc-400">Converted Scripts</div>
                      <div className="text-xl font-bold text-sky-400 mt-0.5">{result.stats.scriptCount}</div>
                    </div>
                    <div className="rounded-xl bg-[#101116] border border-[#27272a] p-4">
                      <div className="text-[11px] text-zinc-400">Custom .glb + .png</div>
                      <div className="text-xl font-bold text-emerald-400 mt-0.5">
                        {result.stats.customAssetCount}
                      </div>
                    </div>
                    <div className="rounded-xl bg-[#101116] border border-[#27272a] p-4">
                      <div className="text-[11px] text-zinc-400">Sky &amp; Style</div>
                      <div className="text-xl font-bold text-amber-300 mt-0.5 capitalize">{result.skyPreset}</div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="rounded-xl bg-[#101116] border border-[#27272a] p-4 space-y-3">
                      <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                        Direct File Downloads
                      </h3>
                      <div className="flex flex-wrap gap-2">
                        <button
                          onClick={() =>
                            downloadTextFile(
                              JSON.stringify(result.schematic, null, 2),
                              `${result.gameName.replace(/[^a-zA-Z0-9_-]+/g, '_')}.bloxdschem`,
                              'application/json'
                            )
                          }
                          className="px-3 py-1.5 rounded-lg bg-[#1d1f28] hover:bg-[#272a36] border border-[#3f3f46] text-xs text-zinc-100 flex items-center gap-1.5"
                        >
                          <Download className="w-3.5 h-3.5 text-[#38bdf8]" />
                          <span>.bloxdschem</span>
                        </button>
                        <button
                          onClick={() => downloadBxFile(result.bxExport)}
                          className="px-3 py-1.5 rounded-lg bg-[#1d1f28] hover:bg-[#272a36] border border-[#3f3f46] text-xs text-zinc-100 flex items-center gap-1.5"
                        >
                          <Download className="w-3.5 h-3.5 text-[#38bdf8]" />
                          <span>.bx project</span>
                        </button>
                        <button
                          onClick={() =>
                            downloadTextFile(result.texturePackCss, 'style.css', 'text/css;charset=utf-8')
                          }
                          className="px-3 py-1.5 rounded-lg bg-[#1d1f28] hover:bg-[#272a36] border border-[#3f3f46] text-xs text-zinc-100 flex items-center gap-1.5"
                        >
                          <Download className="w-3.5 h-3.5 text-emerald-400" />
                          <span>style.css</span>
                        </button>
                        <button
                          onClick={() =>
                            downloadTextFile(result.packJson, 'pack.json', 'application/json')
                          }
                          className="px-3 py-1.5 rounded-lg bg-[#1d1f28] hover:bg-[#272a36] border border-[#3f3f46] text-xs text-zinc-100 flex items-center gap-1.5"
                        >
                          <Download className="w-3.5 h-3.5 text-amber-300" />
                          <span>pack.json</span>
                        </button>
                      </div>
                    </div>

                    <div className="rounded-xl bg-[#101116] border border-[#27272a] p-4 space-y-2.5">
                      <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                        Extracted Style Palette
                      </h3>
                      <div className="flex items-center gap-2 flex-wrap">
                        {[
                          { label: 'Ambient', hex: result.lighting.ambientHex },
                          { label: 'Fog', hex: result.lighting.fogHex },
                          { label: 'Accent', hex: result.lighting.accentHex },
                          ...result.lighting.dominantPalette.map((hex, i) => ({
                            label: `Part ${i + 1}`,
                            hex,
                          })),
                        ].map((swatch) => (
                          <div
                            key={`${swatch.label}_${swatch.hex}`}
                            className="flex items-center gap-1.5 px-2 py-1 rounded-md bg-[#181920] border border-[#27272a] text-[11px] font-mono"
                          >
                            <span
                              className="w-3.5 h-3.5 rounded-sm border border-white/20"
                              style={{ backgroundColor: swatch.hex }}
                            />
                            <span className="text-zinc-300">{swatch.hex}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>

                  {result.customAssets.length > 0 && (
                    <div className="rounded-xl bg-sky-950/25 border border-sky-800/50 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                      <div className="text-sky-100">
                        Detected <strong>{result.customAssets.length}</strong> object(s) not native to Bloxd (
                        {result.customAssets.map((a) => a.name).join(', ')}). Generated real <strong>.glb</strong>{' '}
                        models and <strong>.png</strong> textures inside the texture pack.
                      </div>
                      <button
                        onClick={() => setActiveTab('assets')}
                        className="px-3 py-1.5 rounded-lg bg-[#0284c7] hover:bg-[#0369a1] text-white font-medium flex items-center gap-1 shrink-0"
                      >
                        <span>Inspect Pack</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              )}

              {activeTab === 'scripts' && (
                <div className="grid grid-cols-1 md:grid-cols-12 gap-4 min-h-[340px]">
                  <div className="md:col-span-4 space-y-1.5 max-h-[420px] overflow-y-auto pr-1">
                    {result.convertedScripts.map((s) => (
                      <button
                        key={s.id}
                        onClick={() => setSelectedScriptId(s.id)}
                        className={`w-full text-left px-3 py-2.5 rounded-lg border transition-colors ${
                          activeScript?.id === s.id
                            ? 'bg-sky-950/60 border-[#0284c7] text-white'
                            : 'bg-[#101116] border-[#27272a] text-zinc-300 hover:border-[#3f3f46]'
                        }`}
                      >
                        <div className="font-mono text-xs truncate">{s.outputPath}</div>
                        <div className="text-[10px] text-zinc-500 mt-0.5 flex items-center justify-between">
                          <span>{s.sourceClass}</span>
                          <span>{s.lineCount} lines</span>
                        </div>
                      </button>
                    ))}
                  </div>

                  <div className="md:col-span-8 flex flex-col bg-[#09090b] border border-[#27272a] rounded-xl overflow-hidden">
                    {activeScript ? (
                      <>
                        <div className="px-3.5 py-2 bg-[#121318] border-b border-[#27272a] flex items-center justify-between text-xs gap-2">
                          <span className="font-mono text-sky-300 truncate">{activeScript.outputPath}</span>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              onClick={() => void handleCopy(activeScript.id, activeScript.convertedCode)}
                              className="px-2 py-1 rounded bg-[#202024] hover:bg-[#27272a] text-zinc-200 flex items-center gap-1"
                            >
                              {copiedKey === activeScript.id ? (
                                <Check className="w-3 h-3 text-emerald-400" />
                              ) : (
                                <Copy className="w-3 h-3" />
                              )}
                              <span>{copiedKey === activeScript.id ? 'Copied' : 'Copy'}</span>
                            </button>
                            <button
                              onClick={() =>
                                downloadTextFile(
                                  activeScript.convertedCode,
                                  activeScript.outputPath.split('/').pop() || 'script.js',
                                  'text/javascript;charset=utf-8'
                                )
                              }
                              className="px-2 py-1 rounded bg-[#0284c7] hover:bg-[#0369a1] text-white flex items-center gap-1"
                            >
                              <Download className="w-3 h-3" />
                              <span>.js</span>
                            </button>
                          </div>
                        </div>
                        {activeScript.warnings.length > 0 && (
                          <div className="px-3.5 py-2 bg-amber-950/30 border-b border-amber-800/40 text-[11px] text-amber-200 space-y-0.5">
                            {activeScript.warnings.map((w, i) => (
                              <div key={i}>• {w}</div>
                            ))}
                          </div>
                        )}
                        <pre className="p-4 text-xs font-mono text-zinc-200 overflow-auto max-h-[380px] leading-relaxed whitespace-pre">
                          {activeScript.convertedCode}
                        </pre>
                      </>
                    ) : (
                      <div className="p-8 text-center text-xs text-zinc-500">No scripts found in this file.</div>
                    )}
                  </div>
                </div>
              )}

              {activeTab === 'assets' && (
                <div>
                  {result.customAssets.length === 0 ? (
                    <div className="rounded-xl bg-[#101116] border border-[#27272a] p-8 text-center text-xs text-zinc-400">
                      No non-Bloxd custom models (such as firetrucks, police cars, or ambulances) were detected in this
                      game. Try the <strong>Emergency City</strong> sample preset to preview `.glb` + `.png` asset
                      packing.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                      {result.customAssets.map((asset) => {
                        const files = assetFiles[asset.id];
                        return (
                          <div
                            key={asset.id}
                            className="rounded-xl bg-[#101116] border border-[#27272a] overflow-hidden flex flex-col"
                          >
                            <div className="aspect-square max-h-48 w-full bg-[#09090b] flex items-center justify-center border-b border-[#27272a] overflow-hidden">
                              {files?.textureDataUrl ? (
                                <img
                                  src={files.textureDataUrl}
                                  alt={`${asset.name} texture PNG`}
                                  className="w-full h-full object-contain p-2"
                                  referrerPolicy="no-referrer"
                                />
                              ) : (
                                <span className="text-xs text-zinc-500">Generating texture PNG...</span>
                              )}
                            </div>

                            <div className="p-4 space-y-2.5 flex-1 flex flex-col justify-between">
                              <div className="space-y-1">
                                <div className="flex items-center justify-between gap-2">
                                  <h4 className="font-bold text-sm text-white truncate">{asset.name}</h4>
                                  <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-sky-950/70 text-sky-300 border border-sky-800/60 shrink-0">
                                    {asset.category.replace('_', ' ')}
                                  </span>
                                </div>
                                <p className="text-[11px] text-zinc-400 leading-relaxed">{asset.reason}</p>
                                <div className="text-[10px] font-mono text-zinc-500 pt-1">
                                  models/{asset.glbFilename}
                                  {files ? ` (${(files.glbSizeBytes / 1024).toFixed(1)} KB)` : ''}
                                  <br />
                                  textures/{asset.textureFilename}
                                </div>
                              </div>

                              <div className="flex items-center gap-2 pt-2">
                                <button
                                  disabled={!files}
                                  onClick={() =>
                                    files && downloadArrayBuffer(files.glbBuffer, files.glbFilename)
                                  }
                                  className="flex-1 px-2.5 py-1.5 rounded-lg bg-[#0284c7] hover:bg-[#0369a1] disabled:opacity-50 text-white text-xs font-medium flex items-center justify-center gap-1"
                                >
                                  <Download className="w-3 h-3" />
                                  <span>.glb</span>
                                </button>
                                <button
                                  disabled={!files}
                                  onClick={() =>
                                    files && downloadBlob(files.textureBlob, files.textureFilename)
                                  }
                                  className="flex-1 px-2.5 py-1.5 rounded-lg bg-[#1d1f28] hover:bg-[#272a36] disabled:opacity-50 border border-[#3f3f46] text-zinc-100 text-xs font-medium flex items-center justify-center gap-1"
                                >
                                  <Download className="w-3 h-3 text-emerald-400" />
                                  <span>.png</span>
                                </button>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {activeTab === 'css' && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                  {/* Live Style Preview */}
                  <div className="lg:col-span-5 rounded-xl border border-[#27272a] overflow-hidden flex flex-col">
                    <div className="px-3.5 py-2 bg-[#121318] border-b border-[#27272a] text-xs font-semibold text-zinc-300">
                      Live Game Style Preview
                    </div>
                    <div
                      className="flex-1 min-h-[260px] p-4 flex flex-col justify-between"
                      style={{
                        background: `linear-gradient(180deg, ${
                          result.skyPreset === 'night'
                            ? '#090d1a'
                            : result.skyPreset === 'sunset'
                            ? '#2e1a47'
                            : '#38bdf8'
                        } 0%, ${
                          result.skyPreset === 'night'
                            ? '#1e293b'
                            : result.skyPreset === 'sunset'
                            ? '#fb923c'
                            : '#e0f2fe'
                        } 100%)`,
                      }}
                    >
                      <div
                        className="rounded-lg p-3 border text-xs max-w-[230px]"
                        style={{
                          backgroundColor: `${result.lighting.primarySurfaceHex}dd`,
                          borderColor: 'rgba(255,255,255,0.16)',
                          color: result.lighting.textHex,
                        }}
                      >
                        <div className="font-bold">{result.gameName}</div>
                        <div className="opacity-75 text-[11px] mt-0.5">
                          ClockTime {result.lighting.clockTime} · Fog {result.lighting.fogHex}
                        </div>
                        <div
                          className="inline-block mt-2 px-2.5 py-1 rounded text-[11px] font-semibold text-white"
                          style={{ backgroundColor: result.lighting.accentHex }}
                        >
                          Action Button
                        </div>
                      </div>

                      <div className="flex items-center justify-center gap-1.5">
                        {[1, 2, 3, 4, 5].map((slot) => (
                          <div
                            key={slot}
                            className="w-10 h-10 rounded-lg border flex items-center justify-center text-xs font-mono"
                            style={{
                              backgroundColor: 'rgba(15,23,42,0.75)',
                              borderColor:
                                slot === 1 ? result.lighting.accentHex : 'rgba(255,255,255,0.18)',
                              color: result.lighting.textHex,
                            }}
                          >
                            {slot}
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Generated CSS Source */}
                  <div className="lg:col-span-7 bg-[#09090b] border border-[#27272a] rounded-xl overflow-hidden flex flex-col">
                    <div className="px-3.5 py-2 bg-[#121318] border-b border-[#27272a] flex items-center justify-between text-xs">
                      <span className="font-mono text-emerald-300">texture_pack/style.css</span>
                      <div className="flex items-center gap-1.5">
                        <button
                          onClick={() => void handleCopy('css', result.texturePackCss)}
                          className="px-2 py-1 rounded bg-[#202024] hover:bg-[#27272a] text-zinc-200 flex items-center gap-1"
                        >
                          {copiedKey === 'css' ? (
                            <Check className="w-3 h-3 text-emerald-400" />
                          ) : (
                            <Copy className="w-3 h-3" />
                          )}
                          <span>{copiedKey === 'css' ? 'Copied' : 'Copy'}</span>
                        </button>
                        <button
                          onClick={() =>
                            downloadTextFile(result.texturePackCss, 'style.css', 'text/css;charset=utf-8')
                          }
                          className="px-2 py-1 rounded bg-[#0284c7] hover:bg-[#0369a1] text-white flex items-center gap-1"
                        >
                          <Download className="w-3 h-3" />
                          <span>Download CSS</span>
                        </button>
                      </div>
                    </div>
                    <pre className="p-4 text-xs font-mono text-zinc-200 overflow-auto max-h-[340px] leading-relaxed whitespace-pre">
                      {result.texturePackCss}
                    </pre>
                  </div>
                </div>
              )}
            </div>
          </section>
        )}
      </main>
    </div>
  );
};
