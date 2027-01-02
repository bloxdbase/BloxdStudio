import React, { useEffect, useRef, useState } from 'react';
import {
  X,
  Download,
  Copy,
  Check,
  ArrowRightLeft,
  Upload,
  FileArchive,
  FileCode2,
  AlertCircle,
  ChevronDown,
  ChevronRight,
  Folder,
  Box,
  Sparkles,
} from 'lucide-react';
import confetti from 'canvas-confetti';
import {
  VoxelMap,
  VoxelPosition,
  SkyPreset,
  StudioFolder,
  StudioScript,
} from '../../types/bloxd';
import { generateBloxdGameCode } from '../../utils/schematicUtils';
import {
  buildBxExport,
  convertBxToBloxdOutputs,
  ConvertedBxBundle,
  downloadBxFile,
  downloadConvertedBundleZip,
  downloadConvertedSchematic,
  downloadConvertedScript,
  serializeBxExport,
} from '../../utils/bxFormat';

export type ExportModalTab = 'bx' | 'convert' | 'command' | 'scripts' | 'json';

interface ExportModalProps {
  isOpen: boolean;
  onClose: () => void;
  voxels: VoxelMap;
  worldName: string;
  spawnPoint: VoxelPosition;
  skyPreset: SkyPreset;
  folders?: StudioFolder[];
  scripts?: StudioScript[];
  initialTab?: ExportModalTab;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const ExportModal: React.FC<ExportModalProps> = ({
  isOpen,
  onClose,
  voxels,
  worldName,
  spawnPoint,
  skyPreset,
  folders = [],
  scripts = [],
  initialTab = 'bx',
}) => {
  const [authorName, setAuthorName] = useState('BloxdPlayer');
  const [description, setDescription] = useState(
    'Custom world created with Bloxd Studio Builder.'
  );
  const [gameMode, setGameMode] = useState<
    'Peaceful' | 'Creative' | 'Parkour' | 'Survival' | 'Bedwars'
  >('Creative');
  const [copiedType, setCopiedType] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<ExportModalTab>(initialTab);

  // Converter state
  const converterInputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [converterError, setConverterError] = useState<string | null>(null);
  const [converterSourceLabel, setConverterSourceLabel] = useState<string | null>(null);
  const [convertedBundle, setConvertedBundle] = useState<ConvertedBxBundle | null>(null);
  const [expandedScriptIds, setExpandedScriptIds] = useState<Set<string>>(new Set());
  const [isZipping, setIsZipping] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setActiveTab(initialTab);
    }
  }, [isOpen, initialTab]);

  if (!isOpen) return null;

  const bxExport = buildBxExport(voxels, {
    name: worldName,
    author: authorName,
    description,
    spawnPoint,
    gameMode,
    skyPreset,
    folders,
    scripts,
    tags: ['bloxd', 'builder', gameMode.toLowerCase()],
  });

  const bxJsonString = serializeBxExport(bxExport);
  const inGameCommand = generateBloxdGameCode(bxExport.schematic);

  const fireConfetti = () => {
    try {
      confetti({
        particleCount: 70,
        spread: 60,
        origin: { y: 0.6 },
      });
    } catch {
      // Ignore if confetti fails in non-browser environment
    }
  };

  const handleDownloadBx = () => {
    downloadBxFile(bxExport);
    fireConfetti();
  };

  const handleCopy = (text: string, type: string) => {
    navigator.clipboard.writeText(text);
    setCopiedType(type);
    setTimeout(() => setCopiedType(null), 2000);
  };

  const runConversion = (content: string, sourceLabel: string) => {
    setConverterError(null);
    try {
      const bundle = convertBxToBloxdOutputs(content);
      setConvertedBundle(bundle);
      setConverterSourceLabel(sourceLabel);
      setExpandedScriptIds(new Set(bundle.scriptFiles.slice(0, 1).map((s) => s.id)));
    } catch (err: any) {
      setConvertedBundle(null);
      setConverterSourceLabel(null);
      setConverterError(err?.message || 'Could not convert the selected file.');
    }
  };

  const handleConvertCurrentProject = () => {
    runConversion(bxJsonString, `${bxExport.name}.bx (Current Studio Project)`);
  };

  const handleConverterFile = (file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      const content = String(event.target?.result ?? '');
      runConversion(content, file.name);
    };
    reader.onerror = () => {
      setConverterError(`Failed to read file "${file.name}".`);
    };
    reader.readAsText(file);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    handleConverterFile(file);
  };

  const toggleExpandedScript = (id: string) => {
    setExpandedScriptIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const handleDownloadZip = async () => {
    if (!convertedBundle || isZipping) return;
    setIsZipping(true);
    setConverterError(null);
    try {
      await downloadConvertedBundleZip(convertedBundle);
      fireConfetti();
    } catch (err: any) {
      setConverterError(err?.message || 'Failed to build ZIP bundle.');
    } finally {
      setIsZipping(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-4 select-none">
      <div className="bg-slate-900 border border-slate-800 rounded-xl shadow-2xl w-full max-w-3xl flex flex-col max-h-[90vh] overflow-hidden text-slate-100 animate-in fade-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between bg-slate-950/80">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded bg-cyan-500/10 border border-cyan-500/30 flex items-center justify-center text-cyan-400">
              {activeTab === 'convert' ? (
                <ArrowRightLeft className="w-4 h-4" />
              ) : (
                <Download className="w-4 h-4" />
              )}
            </div>
            <div>
              <h2 className="text-sm font-bold text-white">
                {activeTab === 'convert'
                  ? 'Convert .bx → .bloxdschem + .js / .ts'
                  : 'Export Bloxd Studio Project (.bx)'}
              </h2>
              <p className="text-xs text-slate-400">
                Save full projects as <span className="font-mono text-cyan-300">.bx</span> or convert them into 1 whole{' '}
                <span className="font-mono text-emerald-300">.bloxdschem</span>, required{' '}
                <span className="font-mono text-sky-300">index.js/.ts</span>,{' '}
                <span className="font-mono text-fuchsia-300">shop.js</span>, and script files
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-white rounded hover:bg-slate-800 transition-colors"
            title="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tab Navigation */}
        <div className="px-5 bg-slate-950/50 border-b border-slate-800 flex gap-1 pt-2 overflow-x-auto">
          {[
            { id: 'bx' as const, label: '1. Export .bx' },
            { id: 'convert' as const, label: '2. .bx → .bloxdschem + .js/.ts' },
            { id: 'command' as const, label: '3. In-Game Code' },
            { id: 'scripts' as const, label: `4. Scripts (${scripts.length})` },
            { id: 'json' as const, label: '5. Raw .bx JSON' },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`pb-2 px-3 text-xs font-semibold border-b-2 whitespace-nowrap transition-colors ${
                activeTab === tab.id
                  ? 'border-cyan-500 text-cyan-400'
                  : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {activeTab !== 'convert' && (
            <>
              {/* Metadata Quick Inputs */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-slate-950/60 border border-slate-800/80 rounded-lg p-3 text-xs">
                <div>
                  <label className="text-slate-400 block mb-1">Author Name</label>
                  <input
                    type="text"
                    value={authorName}
                    onChange={(e) => setAuthorName(e.target.value)}
                    className="w-full bg-slate-900 border border-slate-700 rounded px-2.5 py-1 text-white outline-none focus:border-cyan-500 font-mono"
                  />
                </div>
                <div>
                  <label className="text-slate-400 block mb-1">Game Mode Preset</label>
                  <select
                    value={gameMode}
                    onChange={(e) => setGameMode(e.target.value as any)}
                    className="w-full bg-slate-900 border border-slate-700 rounded px-2.5 py-1 text-white outline-none focus:border-cyan-500"
                  >
                    <option value="Creative">Creative</option>
                    <option value="Peaceful">Peaceful</option>
                    <option value="Parkour">Parkour / Obby</option>
                    <option value="Survival">Survival</option>
                    <option value="Bedwars">Bedwars</option>
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="text-slate-400 block mb-1">Project Description</label>
                  <input
                    type="text"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    className="w-full bg-slate-900 border border-slate-700 rounded px-2.5 py-1 text-white outline-none focus:border-cyan-500"
                  />
                </div>
              </div>

              {/* Project Statistics */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center text-xs">
                <div className="bg-slate-950/70 border border-slate-800 rounded p-2.5">
                  <span className="text-slate-500 text-[11px] block">Voxel Count</span>
                  <span className="font-mono text-cyan-400 font-bold text-sm">
                    {bxExport.metadata.totalBlocks}
                  </span>
                </div>
                <div className="bg-slate-950/70 border border-slate-800 rounded p-2.5">
                  <span className="text-slate-500 text-[11px] block">Dimensions (W×H×D)</span>
                  <span className="font-mono text-white font-medium text-xs">
                    {bxExport.schematic.dimensions.width} × {bxExport.schematic.dimensions.height} ×{' '}
                    {bxExport.schematic.dimensions.depth}
                  </span>
                </div>
                <div className="bg-slate-950/70 border border-slate-800 rounded p-2.5">
                  <span className="text-slate-500 text-[11px] block">Folders</span>
                  <span className="font-mono text-amber-400 font-bold text-sm">
                    {bxExport.metadata.totalFolders}
                  </span>
                </div>
                <div className="bg-slate-950/70 border border-slate-800 rounded p-2.5">
                  <span className="text-slate-500 text-[11px] block">Scripts</span>
                  <span className="font-mono text-emerald-400 font-bold text-sm">
                    {bxExport.metadata.totalScripts}
                  </span>
                </div>
              </div>
            </>
          )}

          {activeTab === 'bx' && (
            <div className="space-y-4">
              <div className="bg-gradient-to-br from-cyan-950/40 via-slate-950 to-slate-900 border border-cyan-500/30 rounded-xl p-5 flex flex-col items-center text-center">
                <div className="w-12 h-12 rounded-xl bg-cyan-500/10 border border-cyan-500/40 flex items-center justify-center text-cyan-400 mb-2">
                  <Download className="w-6 h-6" />
                </div>
                <h3 className="font-bold text-white text-base mb-1 font-mono">
                  {bxExport.name}.bx
                </h3>
                <p className="text-xs text-slate-300 max-w-lg mb-4 leading-relaxed">
                  BloxdStudio Export bundles your voxel build, spawn point, atmosphere, Explorer folders, and all Studio scripts into one portable{' '}
                  <span className="font-mono text-cyan-300">.bx</span> file.
                </p>

                <div className="flex flex-wrap items-center justify-center gap-2">
                  <button
                    onClick={handleDownloadBx}
                    className="px-6 py-2.5 bg-cyan-600 hover:bg-cyan-500 text-white rounded-lg text-sm font-semibold flex items-center gap-2 shadow-lg hover:shadow-cyan-500/25 transition-all"
                  >
                    <Download className="w-4 h-4" />
                    <span>Download .bx</span>
                  </button>
                  <button
                    onClick={() => {
                      handleConvertCurrentProject();
                      setActiveTab('convert');
                    }}
                    className="px-4 py-2.5 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100 rounded-lg text-xs font-semibold flex items-center gap-2 transition-colors"
                  >
                    <ArrowRightLeft className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Convert to .bloxdschem + .js</span>
                  </button>
                </div>
              </div>

              <div className="bg-slate-950/60 border border-slate-800 rounded-lg p-3 text-xs text-slate-400 space-y-1.5">
                <span className="font-semibold text-slate-300 block">What is inside a .bx file?</span>
                <p>
                  • <strong className="text-slate-200">Build:</strong> Complete voxel palette, blocks, dimensions, spawn point, and sky settings.
                </p>
                <p>
                  • <strong className="text-slate-200">Explorer:</strong> All folders and Studio scripts ready to reopen in Bloxd Studio.
                </p>
                <p>
                  • <strong className="text-slate-200">Need separate files?</strong> Open tab{' '}
                  <button
                    onClick={() => setActiveTab('convert')}
                    className="text-cyan-400 hover:underline font-medium"
                  >
                    2. .bx → .bloxdschem + .js
                  </button>{' '}
                  to split the build into a clean <span className="font-mono text-emerald-300">.bloxdschem</span> and each script into a{' '}
                  <span className="font-mono text-amber-300">.js</span> file keeping its exact Studio name.
                </p>
              </div>
            </div>
          )}

          {activeTab === 'convert' && (
            <div className="space-y-4">
              <input
                ref={converterInputRef}
                type="file"
                accept=".bx,.bloxdschem,.json"
                onChange={(e) => {
                  handleConverterFile(e.target.files?.[0]);
                  e.target.value = '';
                }}
                className="hidden"
              />

              {/* Drop zone / Source selector */}
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={handleDrop}
                className={`rounded-xl border-2 border-dashed p-5 text-center transition-colors ${
                  isDragging
                    ? 'border-cyan-400 bg-cyan-950/30'
                    : 'border-slate-700 bg-slate-950/60'
                }`}
              >
                <div className="w-10 h-10 rounded-lg bg-cyan-500/10 border border-cyan-500/30 text-cyan-400 flex items-center justify-center mx-auto mb-2.5">
                  <Upload className="w-5 h-5" />
                </div>
                <h3 className="text-sm font-semibold text-white mb-1">
                  Drop a <span className="font-mono text-cyan-300">.bx</span> file to convert
                </h3>
                <p className="text-xs text-slate-400 max-w-md mx-auto mb-3.5">
                  Combines all builds into 1 whole <span className="font-mono text-emerald-300">.bloxdschem</span>, guarantees a main{' '}
                  <span className="font-mono text-sky-300">index.js</span> / <span className="font-mono text-sky-300">index.ts</span>, exports folder scripts as{' '}
                  <span className="font-mono text-amber-300">foldername/filename.js</span>, converts nested scripts to{' '}
                  <span className="font-mono text-amber-300">.js</span> with parent imports, and compiles Shop Items into{' '}
                  <span className="font-mono text-fuchsia-300">Shop/shop.js</span>.
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <button
                    onClick={() => converterInputRef.current?.click()}
                    className="px-4 py-2 bg-cyan-600 hover:bg-cyan-500 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>Choose .bx File</span>
                  </button>
                  <button
                    onClick={handleConvertCurrentProject}
                    className="px-4 py-2 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-cyan-400" />
                    <span>Use Current Studio Project ({bxExport.name}.bx)</span>
                  </button>
                </div>
              </div>

              {converterError && (
                <div className="flex items-start gap-2.5 p-3 rounded-lg bg-rose-950/50 border border-rose-500/40 text-rose-200 text-xs">
                  <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                  <span>{converterError}</span>
                </div>
              )}

              {convertedBundle && (
                <div className="space-y-3">
                  {/* Bundle header & ZIP action */}
                  <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-950/80 border border-slate-800 rounded-lg px-3.5 py-2.5">
                    <div className="text-xs">
                      <div className="text-white font-semibold flex items-center gap-1.5">
                        <span>Converted Output</span>
                        <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-800 text-cyan-300 border border-slate-700">
                          {convertedBundle.sourceFormat === 'bx' ? '.bx' : 'legacy .bloxdschem'}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-400 truncate max-w-md">
                        Source: {converterSourceLabel} • 1 schematic + {convertedBundle.scriptFiles.length}{' '}
                        {convertedBundle.scriptFiles.length === 1 ? 'script' : 'scripts'}
                      </div>
                    </div>
                    <button
                      onClick={handleDownloadZip}
                      disabled={isZipping}
                      className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors"
                    >
                      <FileArchive className="w-3.5 h-3.5" />
                      <span>{isZipping ? 'Packing ZIP...' : 'Download All (.zip)'}</span>
                    </button>
                  </div>

                  {/* Converted .bloxdschem card */}
                  <div className="bg-slate-950 border border-emerald-500/30 rounded-lg p-3.5 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 flex items-center justify-center shrink-0">
                        <Box className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="font-mono text-xs font-semibold text-white truncate">
                          {convertedBundle.schematicFile.filename}
                        </div>
                        <div className="text-[11px] text-slate-400 mt-0.5">
                          {convertedBundle.schematicFile.schematic.metadata.totalBlocks} blocks •{' '}
                          {convertedBundle.schematicFile.schematic.dimensions.width}×
                          {convertedBundle.schematicFile.schematic.dimensions.height}×
                          {convertedBundle.schematicFile.schematic.dimensions.depth} •{' '}
                          {convertedBundle.schematicFile.schematic.palette.length} materials •{' '}
                          {formatBytes(convertedBundle.schematicFile.sizeBytes)}
                        </div>
                        <div className="text-[10px] text-emerald-300/80 mt-0.5">
                          Clean build schematic (Studio folders and scripts stripped)
                        </div>
                      </div>
                    </div>
                    <button
                      onClick={() => downloadConvertedSchematic(convertedBundle.schematicFile)}
                      className="px-3 py-1.5 bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/40 text-emerald-200 rounded text-xs font-semibold flex items-center gap-1.5 transition-colors shrink-0"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Download .bloxdschem</span>
                    </button>
                  </div>

                  {/* Converted .js script files */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs text-slate-400 px-0.5">
                      <span className="font-semibold text-slate-200">
                        Converted Script Files ({convertedBundle.scriptFiles.length})
                      </span>
                      <span className="text-[11px] text-slate-500">
                        index.js/.ts first • Shop Items → shop.js
                      </span>
                    </div>

                    {convertedBundle.scriptFiles.length === 0 ? (
                      <div className="p-4 bg-slate-950 border border-slate-800 rounded-lg text-center text-xs text-slate-500">
                        No scripts were embedded in this file. Only{' '}
                        <span className="font-mono text-emerald-300">
                          {convertedBundle.schematicFile.filename}
                        </span>{' '}
                        will be exported.
                      </div>
                    ) : (
                      <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                        {convertedBundle.scriptFiles.map((sf) => {
                          const isExpanded = expandedScriptIds.has(sf.id);
                          return (
                            <div
                              key={sf.id}
                              className="bg-slate-950 border border-slate-800 rounded-lg overflow-hidden"
                            >
                              <div className="px-3 py-2.5 flex items-center justify-between gap-2">
                                <button
                                  onClick={() => toggleExpandedScript(sf.id)}
                                  className="flex items-center gap-2 min-w-0 text-left flex-1"
                                >
                                  {isExpanded ? (
                                    <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                  ) : (
                                    <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                  )}
                                  <FileCode2 className="w-4 h-4 text-amber-400 shrink-0" />
                                  <div className="min-w-0">
                                    <div className="flex items-center gap-2 flex-wrap">
                                      <span className="font-mono text-xs font-semibold text-white truncate">
                                        {sf.filename}
                                      </span>
                                      {(sf.filename.toLowerCase() === 'index.js' ||
                                        sf.filename.toLowerCase() === 'index.ts') && (
                                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-sky-500/20 text-sky-300 border border-sky-500/40 font-semibold">
                                          main
                                        </span>
                                      )}
                                      {sf.isNested && (
                                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 font-semibold">
                                          nested .js{sf.parentScriptName ? ` ↳ ${sf.parentScriptName}` : ''}
                                        </span>
                                      )}
                                      {sf.id === 'generated_shop' && (
                                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-fuchsia-500/20 text-fuchsia-300 border border-fuchsia-500/40 font-semibold">
                                          api.createShopItem
                                        </span>
                                      )}
                                      {sf.folderName && (
                                        <span className="inline-flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded bg-slate-800 text-slate-300 border border-slate-700">
                                          <Folder className="w-2.5 h-2.5 text-amber-400" />
                                          {sf.folderName}
                                        </span>
                                      )}
                                      {!sf.enabled && (
                                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-800 text-slate-400 border border-slate-700">
                                          Disabled
                                        </span>
                                      )}
                                    </div>
                                    <div className="text-[10px] text-slate-500">
                                      {sf.lineCount} {sf.lineCount === 1 ? 'line' : 'lines'} •{' '}
                                      {formatBytes(sf.sizeBytes)}
                                      {sf.importStatement && (
                                        <span className="ml-2 font-mono text-cyan-400/90">
                                          linked via {sf.importStatement}
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                </button>

                                <div className="flex items-center gap-1.5 shrink-0">
                                  <button
                                    onClick={() => handleCopy(sf.content, `conv_${sf.id}`)}
                                    className="px-2 py-1 bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 rounded text-[11px] flex items-center gap-1 transition-colors"
                                    title={`Copy ${sf.filename}`}
                                  >
                                    {copiedType === `conv_${sf.id}` ? (
                                      <>
                                        <Check className="w-3 h-3 text-emerald-400" />
                                        <span className="text-emerald-400">Copied</span>
                                      </>
                                    ) : (
                                      <>
                                        <Copy className="w-3 h-3" />
                                        <span>Copy</span>
                                      </>
                                    )}
                                  </button>
                                  <button
                                    onClick={() => downloadConvertedScript(sf)}
                                    className="px-2.5 py-1 bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-amber-200 rounded text-[11px] font-semibold flex items-center gap-1 transition-colors"
                                  >
                                    <Download className="w-3 h-3" />
                                    <span>{sf.filename.toLowerCase().endsWith('.ts') ? '.ts' : '.js'}</span>
                                  </button>
                                </div>
                              </div>

                              {isExpanded && (
                                <pre className="border-t border-slate-800 bg-slate-900/90 p-3 text-[11px] font-mono text-emerald-300 overflow-x-auto max-h-40 select-text">
                                  {sf.content || '// (Empty script)'}
                                </pre>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {activeTab === 'command' && (
            <div className="space-y-3">
              <p className="text-xs text-slate-300">
                Copy this in-game console command to load the schematic directly via Bloxd in-game chat:
              </p>
              <div className="relative">
                <pre className="bg-slate-950 border border-slate-800 rounded-lg p-3 text-xs font-mono text-emerald-400 overflow-x-auto whitespace-pre-wrap break-all max-h-36 select-text">
                  {inGameCommand}
                </pre>
                <button
                  onClick={() => handleCopy(inGameCommand, 'command')}
                  className="absolute top-2 right-2 px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-white rounded text-xs flex items-center gap-1.5 transition-colors"
                >
                  {copiedType === 'command' ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                      <span>Copied!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copy Command</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          )}

          {activeTab === 'scripts' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>{scripts.length} scripts embedded in {bxExport.name}.bx</span>
                <button
                  onClick={() => {
                    handleConvertCurrentProject();
                    setActiveTab('convert');
                  }}
                  className="text-[11px] text-cyan-400 hover:underline flex items-center gap-1"
                >
                  <ArrowRightLeft className="w-3 h-3" />
                  <span>Export as .js files</span>
                </button>
              </div>

              {scripts.length === 0 ? (
                <div className="p-6 bg-slate-950 border border-slate-800 rounded-lg text-center text-slate-500 text-xs">
                  No scripts in project yet. Use the Explorer panel or Bloxd Studio AI to create scripts.
                </div>
              ) : (
                <div className="space-y-3 max-h-72 overflow-y-auto pr-1">
                  {scripts.map((sc) => {
                    const folderName = sc.folderId
                      ? folders.find((f) => f.id === sc.folderId)?.name
                      : null;
                    const parentName = sc.parentScriptId
                      ? scripts.find((p) => p.id === sc.parentScriptId)?.name?.replace(/\.(js|ts)$/i, '')
                      : null;
                    const baseName = sc.name.replace(/\.(js|ts)$/i, '');
                    const displayPath = [folderName, parentName, baseName].filter(Boolean).join('/');
                    return (
                    <div
                      key={sc.id}
                      className="bg-slate-950 border border-slate-800 rounded-lg p-3 space-y-2"
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2 min-w-0">
                          <i className="fa-solid fa-scroll text-emerald-400 text-xs shrink-0" />
                          <span className="font-mono text-xs text-white font-medium truncate">
                            {displayPath}
                          </span>
                          {parentName && (
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-cyan-500/15 text-cyan-300 border border-cyan-500/30 shrink-0">
                              nested
                            </span>
                          )}
                        </div>
                        <button
                          onClick={() => handleCopy(sc.code, sc.id)}
                          className="px-2 py-1 bg-slate-900 hover:bg-slate-800 text-slate-300 hover:text-white rounded text-[11px] flex items-center gap-1 border border-slate-700/60"
                        >
                          {copiedType === sc.id ? (
                            <>
                              <Check className="w-3 h-3 text-emerald-400" />
                              <span className="text-emerald-400">Copied</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3 h-3" />
                              <span>Copy Script</span>
                            </>
                          )}
                        </button>
                      </div>

                      {sc.description && (
                        <p className="text-[11px] text-slate-400">{sc.description}</p>
                      )}

                      <pre className="bg-slate-900/90 border border-slate-800 rounded p-2 text-[10px] font-mono text-emerald-300 overflow-x-auto max-h-24 select-text">
                        {sc.code}
                      </pre>
                    </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {activeTab === 'json' && (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>BloxdStudio Export Spec (.bx v{bxExport.version})</span>
                <button
                  onClick={() => handleCopy(bxJsonString, 'json')}
                  className="text-cyan-400 hover:underline flex items-center gap-1"
                >
                  {copiedType === 'json' ? (
                    <>
                      <Check className="w-3 h-3 text-emerald-400" />
                      <span>Copied JSON</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3 h-3" />
                      <span>Copy Full JSON</span>
                    </>
                  )}
                </button>
              </div>
              <pre className="bg-slate-950 border border-slate-800 rounded-lg p-3 text-[11px] font-mono text-slate-300 overflow-x-auto max-h-56 select-text">
                {bxJsonString.slice(0, 2000)}
                {bxJsonString.length > 2000 && '\n... (truncated for preview)'}
              </pre>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-slate-800 bg-slate-950/80 flex items-center justify-between">
          <span className="text-xs text-slate-500 font-mono">
            {activeTab === 'convert' && convertedBundle
              ? `${convertedBundle.schematicFile.filename} + ${convertedBundle.scriptFiles.length} script(s)`
              : `${bxExport.name}.bx`}
          </span>
          <button
            onClick={onClose}
            className="px-4 py-1.5 bg-slate-800 hover:bg-slate-700 text-white rounded text-xs font-medium transition-colors"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
