import React, { useRef, useState } from 'react';
import {
  X,
  Check,
  Image as ImageIcon,
  Upload,
  FolderOpen,
  Sparkles,
  Trash2,
  SunMedium,
  FileArchive,
} from 'lucide-react';
import {
  getTexturePack,
  setTexturePack,
  getCustomTexturePackInfo,
  setCustomTexturePack,
  clearCustomTexturePack,
  getBloxdyTextureUrlByFilename,
  useBloxdyTextureVersion,
} from '../../utils/bloxdyTextures';
import { clearMaterialCache } from '../../utils/textureGenerator';
import {
  importTexturePackFromFiles,
  importShaderPackFromFiles,
  ShaderPackConfig,
} from '../../utils/packImporter';

interface TexturePackModalProps {
  isOpen: boolean;
  onClose: () => void;
  onTexturePackChanged: () => void;
  activeShaderPack: ShaderPackConfig | null;
  onShaderPackChanged: (pack: ShaderPackConfig | null) => void;
}

type ModalTab = 'textures' | 'shaders';

const SAMPLE_TEXTURES = [
  { name: 'Grass Top', file: 'grass_top.png' },
  { name: 'Grass Side', file: 'grass_block_side.png' },
  { name: 'Dirt', file: 'dirt.png' },
  { name: 'Stone', file: 'stone.png' },
  { name: 'Stone Bricks', file: 'stonebrick.png' },
  { name: 'Messy Stone', file: 'messy_stone.png' },
  { name: 'Maple Log', file: 'log_maple.png' },
  { name: 'Maple Planks', file: 'planks_maple.png' },
  { name: 'Brick', file: 'brick.png' },
  { name: 'Glass', file: 'glass.png' },
  { name: 'Bookshelf', file: 'bookshelf.png' },
  { name: 'Diamond', file: 'diamond_block.png' },
  { name: 'Gold', file: 'gold_block.png' },
  { name: 'Red Spawn', file: 'generator_spawn_block_red_top.png' },
  { name: 'Dim Lamp', file: 'redstone_lamp_on.png' },
  { name: 'Water', file: 'water.png' },
];

export const TexturePackModal: React.FC<TexturePackModalProps> = ({
  isOpen,
  onClose,
  onTexturePackChanged,
  activeShaderPack,
  onShaderPackChanged,
}) => {
  useBloxdyTextureVersion();
  const [tab, setTab] = useState<ModalTab>('textures');
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);

  const texZipRef = useRef<HTMLInputElement>(null);
  const texFolderRef = useRef<HTMLInputElement>(null);
  const shaderZipRef = useRef<HTMLInputElement>(null);
  const shaderFolderRef = useRef<HTMLInputElement>(null);

  if (!isOpen) return null;

  const currentPack = getTexturePack();
  const customInfo = getCustomTexturePackInfo();

  const handleUseDefault = () => {
    setTexturePack('bloxdy_default');
    clearMaterialCache();
    onTexturePackChanged();
    setStatus({ kind: 'ok', text: 'Switched to Bloxd Default textures.' });
  };

  const handleClearCustomPack = () => {
    clearCustomTexturePack();
    clearMaterialCache();
    onTexturePackChanged();
    setStatus({ kind: 'ok', text: 'Removed custom texture pack.' });
  };

  const handleTextureImport = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setBusy(true);
    setStatus(null);
    try {
      const imported = await importTexturePackFromFiles(files);
      setCustomTexturePack(imported.name, imported.textures, imported.fileCount);
      clearMaterialCache();
      onTexturePackChanged();

      if (imported.skybox) {
        onShaderPackChanged({
          ...(activeShaderPack || { name: `${imported.name} Skybox`, skyMode: imported.skybox.mode }),
          skyMode: imported.skybox.mode,
          skybox: imported.skybox,
        });
      }

      setStatus({
        kind: 'ok',
        text: `Imported "${imported.name}" (${imported.fileCount} textures${
          imported.skybox ? ` + ${imported.skybox.mode} skybox` : ''
        }).`,
      });
    } catch (err: any) {
      setStatus({
        kind: 'error',
        text: err?.message || 'Failed to import texture pack.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleShaderImport = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setBusy(true);
    setStatus(null);
    try {
      const imported = await importShaderPackFromFiles(files);
      onShaderPackChanged(imported);
      setStatus({
        kind: 'ok',
        text: `Applied shader pack "${imported.name}" (${
          imported.skybox ? `${imported.skybox.mode} skybox` : 'custom atmosphere'
        }${imported.glslFiles?.length ? `, ${imported.glslFiles.length} shader files` : ''}).`,
      });
    } catch (err: any) {
      setStatus({
        kind: 'error',
        text: err?.message || 'Failed to import shader pack.',
      });
    } finally {
      setBusy(false);
    }
  };

  const updateShaderField = <K extends keyof ShaderPackConfig>(
    key: K,
    value: ShaderPackConfig[K]
  ) => {
    const base: ShaderPackConfig = activeShaderPack || {
      name: 'Custom Atmosphere',
      skyMode: 'gradient',
    };
    onShaderPackChanged({ ...base, [key]: value });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-xs p-4 select-none">
      {/* Hidden File Inputs (ZIP & Folder) */}
      <input
        ref={texZipRef}
        type="file"
        accept=".zip"
        className="hidden"
        onChange={(e) => {
          handleTextureImport(e.target.files);
          e.target.value = '';
        }}
      />
      <input
        ref={texFolderRef}
        type="file"
        multiple
        {...({ webkitdirectory: '', directory: '' } as any)}
        className="hidden"
        onChange={(e) => {
          handleTextureImport(e.target.files);
          e.target.value = '';
        }}
      />
      <input
        ref={shaderZipRef}
        type="file"
        accept=".zip"
        className="hidden"
        onChange={(e) => {
          handleShaderImport(e.target.files);
          e.target.value = '';
        }}
      />
      <input
        ref={shaderFolderRef}
        type="file"
        multiple
        {...({ webkitdirectory: '', directory: '' } as any)}
        className="hidden"
        onChange={(e) => {
          handleShaderImport(e.target.files);
          e.target.value = '';
        }}
      />

      <div className="bg-[#18181b] border border-[#27272a] rounded-xl shadow-2xl w-full max-w-2xl flex flex-col max-h-[88vh] overflow-hidden text-[#e2e8f0]">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-[#27272a] flex items-center justify-between bg-[#121214]">
          <div className="flex items-center gap-2.5">
            <div className="w-7 h-7 rounded bg-sky-950/70 border border-[#0284c7]/60 flex items-center justify-center text-[#38bdf8]">
              {tab === 'textures' ? (
                <ImageIcon className="w-4 h-4" />
              ) : (
                <SunMedium className="w-4 h-4" />
              )}
            </div>
            <div>
              <h2 className="text-sm font-bold text-white">Texture &amp; Shader Packs</h2>
              <p className="text-xs text-zinc-400">
                Import a folder or .zip to change block textures, skyboxes, lighting, and atmosphere
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1 text-zinc-400 hover:text-white rounded hover:bg-[#27272a] transition-colors"
            title="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tab Strip */}
        <div className="px-5 bg-[#151518] border-b border-[#27272a] flex items-center gap-1 text-xs">
          <button
            onClick={() => {
              setTab('textures');
              setStatus(null);
            }}
            className={`px-3 py-2 font-medium border-b-2 -mb-px flex items-center gap-1.5 transition-colors ${
              tab === 'textures'
                ? 'border-[#38bdf8] text-white'
                : 'border-transparent text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <ImageIcon className="w-3.5 h-3.5" />
            <span>Texture Packs</span>
          </button>
          <button
            onClick={() => {
              setTab('shaders');
              setStatus(null);
            }}
            className={`px-3 py-2 font-medium border-b-2 -mb-px flex items-center gap-1.5 transition-colors ${
              tab === 'shaders'
                ? 'border-[#38bdf8] text-white'
                : 'border-transparent text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Shader Packs &amp; Skybox</span>
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-4 text-xs bg-[#18181b]">
          {status && (
            <div
              className={`rounded-lg px-3 py-2 border text-xs ${
                status.kind === 'ok'
                  ? 'bg-emerald-950/60 border-emerald-700/70 text-emerald-200'
                  : 'bg-rose-950/60 border-rose-700/70 text-rose-200'
              }`}
            >
              {status.text}
            </div>
          )}

          {tab === 'textures' && (
            <>
              {/* Active / Default Pack Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  onClick={handleUseDefault}
                  className={`p-3.5 rounded-xl border text-left transition-all ${
                    currentPack === 'bloxdy_default'
                      ? 'border-[#0284c7] bg-sky-950/40 ring-1 ring-[#0284c7]/50'
                      : 'border-[#27272a] bg-[#121214] hover:border-[#3f3f46]'
                  }`}
                >
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="font-bold text-white text-sm">Bloxd Default Pack</span>
                    {currentPack === 'bloxdy_default' && (
                      <Check className="w-4 h-4 text-[#38bdf8]" />
                    )}
                  </div>
                  <p className="text-zinc-400 text-xs leading-relaxed">
                    Built-in offline Bloxd block textures with zero network latency.
                  </p>
                </button>

                <div
                  className={`p-3.5 rounded-xl border transition-all ${
                    currentPack === 'custom'
                      ? 'border-[#0284c7] bg-sky-950/40 ring-1 ring-[#0284c7]/50'
                      : 'border-[#27272a] bg-[#121214]'
                  }`}
                >
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="font-bold text-white text-sm truncate">
                      {customInfo.name || 'Custom Texture Pack'}
                    </span>
                    {currentPack === 'custom' ? (
                      <button
                        onClick={handleClearCustomPack}
                        className="text-zinc-400 hover:text-rose-400 p-0.5"
                        title="Remove custom pack"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    ) : (
                      <Upload className="w-4 h-4 text-zinc-500" />
                    )}
                  </div>
                  <p className="text-zinc-400 text-xs leading-relaxed mb-2.5">
                    {customInfo.name
                      ? `${customInfo.fileCount} images loaded.`
                      : 'Import a folder or .zip with PNG/JPG/WebP textures (and optional skybox).'}
                  </p>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => texFolderRef.current?.click()}
                      disabled={busy}
                      className="flex-1 flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded bg-[#0284c7] hover:bg-[#0369a1] disabled:opacity-50 text-white font-medium text-[11px] transition-colors"
                    >
                      <FolderOpen className="w-3.5 h-3.5" />
                      <span>Folder</span>
                    </button>
                    <button
                      onClick={() => texZipRef.current?.click()}
                      disabled={busy}
                      className="flex-1 flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded bg-[#202024] hover:bg-[#27272a] border border-[#3f3f46] disabled:opacity-50 text-zinc-200 font-medium text-[11px] transition-colors"
                    >
                      <FileArchive className="w-3.5 h-3.5 text-[#38bdf8]" />
                      <span>.ZIP Pack</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Active Texture Gallery Preview */}
              <div className="bg-[#121214] border border-[#27272a] rounded-lg p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-white">Active Block Textures</span>
                  <span className="text-[11px] text-zinc-400">
                    Matches Bloxdy names, block IDs &amp; common aliases
                  </span>
                </div>

                <div className="grid grid-cols-4 sm:grid-cols-8 gap-2 pt-1">
                  {SAMPLE_TEXTURES.map((tex) => (
                    <div
                      key={tex.file}
                      className="bg-[#18181b] border border-[#27272a] rounded p-1.5 flex flex-col items-center text-center"
                      title={tex.file}
                    >
                      <div className="w-8 h-8 rounded bg-black border border-[#3f3f46] flex items-center justify-center overflow-hidden mb-1">
                        <img
                          src={getBloxdyTextureUrlByFilename(tex.file)}
                          alt={tex.name}
                          className="w-full h-full object-cover [image-rendering:pixelated]"
                        />
                      </div>
                      <span className="text-[10px] text-zinc-300 truncate w-full">
                        {tex.name}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}

          {tab === 'shaders' && (
            <>
              {/* Import Shader Pack Zone */}
              <div className="rounded-xl border border-[#27272a] bg-[#121214] p-4 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h3 className="font-bold text-white text-sm">
                      Import Shader Pack (Folder or .ZIP)
                    </h3>
                    <p className="text-zinc-400 text-xs mt-0.5">
                      Supports skybox images (equirectangular or 6-face cubemap),{' '}
                      <code className="text-sky-300">.json</code>,{' '}
                      <code className="text-sky-300">.properties</code>, and{' '}
                      <code className="text-sky-300">.fsh/.vsh/.glsl</code> files.
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      onClick={() => shaderFolderRef.current?.click()}
                      disabled={busy}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#0284c7] hover:bg-[#0369a1] disabled:opacity-50 text-white font-medium text-xs transition-colors"
                    >
                      <FolderOpen className="w-3.5 h-3.5" />
                      <span>Folder</span>
                    </button>
                    <button
                      onClick={() => shaderZipRef.current?.click()}
                      disabled={busy}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#202024] hover:bg-[#27272a] border border-[#3f3f46] disabled:opacity-50 text-zinc-200 font-medium text-xs transition-colors"
                    >
                      <FileArchive className="w-3.5 h-3.5 text-[#38bdf8]" />
                      <span>.ZIP Pack</span>
                    </button>
                  </div>
                </div>

                {activeShaderPack && (
                  <div className="pt-3 border-t border-[#27272a] flex items-center justify-between gap-2">
                    <div className="text-xs text-zinc-300 space-y-0.5">
                      <div>
                        Active: <strong className="text-white">{activeShaderPack.name}</strong> ·{' '}
                        <span className="text-[#38bdf8] capitalize">
                          {activeShaderPack.skyMode} sky
                        </span>
                      </div>
                      {activeShaderPack.glslFiles && activeShaderPack.glslFiles.length > 0 && (
                        <div className="text-[11px] text-zinc-500">
                          Loaded {activeShaderPack.glslFiles.length} shader file(s)
                        </div>
                      )}
                    </div>
                    <button
                      onClick={() => {
                        onShaderPackChanged(null);
                        setStatus({ kind: 'ok', text: 'Cleared shader pack and restored default sky.' });
                      }}
                      className="flex items-center gap-1 px-2.5 py-1 rounded border border-[#3f3f46] bg-[#18181b] hover:border-rose-500 hover:text-rose-300 text-zinc-300 text-[11px] transition-colors"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>Reset</span>
                    </button>
                  </div>
                )}
              </div>

              {/* Fine-Tune Shader Look */}
              <div className="rounded-xl border border-[#27272a] bg-[#121214] p-4 space-y-3">
                <div className="font-semibold text-white">Atmosphere Overrides</div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="space-y-1">
                    <div className="flex justify-between text-[11px] text-zinc-400">
                      <span>Brightness</span>
                      <span className="font-mono text-zinc-200">
                        {(activeShaderPack?.brightness ?? 1).toFixed(2)}
                      </span>
                    </div>
                    <input
                      type="range"
                      min="0.6"
                      max="1.5"
                      step="0.02"
                      value={activeShaderPack?.brightness ?? 1}
                      onChange={(e) => updateShaderField('brightness', Number(e.target.value))}
                      className="w-full accent-[#38bdf8]"
                    />
                  </label>

                  <label className="space-y-1">
                    <div className="flex justify-between text-[11px] text-zinc-400">
                      <span>Contrast</span>
                      <span className="font-mono text-zinc-200">
                        {(activeShaderPack?.contrast ?? 1).toFixed(2)}
                      </span>
                    </div>
                    <input
                      type="range"
                      min="0.7"
                      max="1.5"
                      step="0.02"
                      value={activeShaderPack?.contrast ?? 1}
                      onChange={(e) => updateShaderField('contrast', Number(e.target.value))}
                      className="w-full accent-[#38bdf8]"
                    />
                  </label>

                  <label className="space-y-1">
                    <div className="flex justify-between text-[11px] text-zinc-400">
                      <span>Saturation</span>
                      <span className="font-mono text-zinc-200">
                        {(activeShaderPack?.saturation ?? 1).toFixed(2)}
                      </span>
                    </div>
                    <input
                      type="range"
                      min="0.3"
                      max="1.8"
                      step="0.05"
                      value={activeShaderPack?.saturation ?? 1}
                      onChange={(e) => updateShaderField('saturation', Number(e.target.value))}
                      className="w-full accent-[#38bdf8]"
                    />
                  </label>

                  <label className="space-y-1">
                    <div className="flex justify-between text-[11px] text-zinc-400">
                      <span>Fog Distance</span>
                      <span className="font-mono text-zinc-200">
                        {activeShaderPack?.fogFar ?? 138}
                      </span>
                    </div>
                    <input
                      type="range"
                      min="30"
                      max="260"
                      step="5"
                      value={activeShaderPack?.fogFar ?? 138}
                      onChange={(e) => updateShaderField('fogFar', Number(e.target.value))}
                      className="w-full accent-[#38bdf8]"
                    />
                  </label>

                  <label className="flex items-center justify-between bg-[#18181b] border border-[#27272a] rounded px-2.5 py-1.5">
                    <span className="text-zinc-300">Sky Top</span>
                    <input
                      type="color"
                      value={activeShaderPack?.skyTopColor || '#4f9ee8'}
                      onChange={(e) => {
                        updateShaderField('skyTopColor', e.target.value);
                      }}
                      className="w-7 h-5 bg-transparent border-0 cursor-pointer"
                    />
                  </label>

                  <label className="flex items-center justify-between bg-[#18181b] border border-[#27272a] rounded px-2.5 py-1.5">
                    <span className="text-zinc-300">Sky Horizon / Fog</span>
                    <input
                      type="color"
                      value={activeShaderPack?.fogColor || activeShaderPack?.skyBottomColor || '#b8ddf8'}
                      onChange={(e) => {
                        const base: ShaderPackConfig = activeShaderPack || {
                          name: 'Custom Atmosphere',
                          skyMode: 'gradient',
                        };
                        onShaderPackChanged({
                          ...base,
                          skyBottomColor: e.target.value,
                          fogColor: e.target.value,
                        });
                      }}
                      className="w-7 h-5 bg-transparent border-0 cursor-pointer"
                    />
                  </label>
                </div>
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-[#27272a] bg-[#121214] flex items-center justify-between text-xs text-zinc-400">
          <div className="truncate pr-3">
            Textures:{' '}
            <strong className="text-white">
              {currentPack === 'custom' && customInfo.name ? customInfo.name : 'Bloxd Default'}
            </strong>
            {activeShaderPack && (
              <>
                {' '}· Shader: <strong className="text-[#38bdf8]">{activeShaderPack.name}</strong>
              </>
            )}
          </div>
          <button
            onClick={onClose}
            className="px-4 py-1.5 bg-[#0284c7] hover:bg-[#0369a1] text-white rounded text-xs font-semibold transition-colors shrink-0"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
