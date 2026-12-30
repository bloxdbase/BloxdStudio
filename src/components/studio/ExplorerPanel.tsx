import React, { useState, useRef, useEffect } from 'react';
import {
  Folder,
  ChevronRight,
  ChevronDown,
  Box,
  Sun,
  Eye,
  EyeOff,
  Crosshair,
  Info,
  MapPin,
  Plus,
  Trash2,
  CheckCircle2,
  Circle,
  Search,
  X,
} from 'lucide-react';
import {
  VoxelMap,
  VoxelPosition,
  SkyPreset,
  StudioFolder,
  StudioScript,
  ScriptKind,
  ScriptLanguage,
  ShopItemParams,
} from '../../types/bloxd';
import { getBlockDef } from '../../data/blockDefinitions';
import { getBloxdyTextureUrl, useBloxdyTextureVersion } from '../../utils/bloxdyTextures';
import {
  EXPLORER_CREATE_PRESETS,
  ExplorerCreatePreset,
  folderNameToCategoryKey,
  getScriptKindMeta,
} from '../../utils/shopHelper';

export interface ExplorerAddScriptOptions {
  language?: ScriptLanguage;
  kind?: ScriptKind;
  code?: string;
  description?: string;
  shopItem?: ShopItemParams;
}

interface ExplorerPanelProps {
  voxels: VoxelMap;
  spawnPoint: VoxelPosition;
  setSpawnPoint: (pos: VoxelPosition) => void;
  showGrid: boolean;
  setShowGrid: (show: boolean) => void;
  skyPreset: SkyPreset;
  onFocusCoordinates: (pos: VoxelPosition) => void;
  onSelectBlockType: (blockId: string) => void;
  worldDimensions: { width: number; height: number; depth: number };
  folders: StudioFolder[];
  scripts: StudioScript[];
  activeScriptId: string | null;
  selectedBlockId: string;
  onAddFolder: (name: string) => void;
  onDeleteFolder: (id: string) => void;
  onAddScript: (name: string, folderId?: string | null, opts?: ExplorerAddScriptOptions) => void;
  onSelectScript: (script: StudioScript) => void;
  onToggleScript: (id: string) => void;
  onDeleteScript: (id: string) => void;
}

export const ExplorerPanel: React.FC<ExplorerPanelProps> = ({
  voxels,
  spawnPoint,
  showGrid,
  setShowGrid,
  skyPreset,
  onFocusCoordinates,
  onSelectBlockType,
  worldDimensions,
  folders,
  scripts,
  activeScriptId,
  selectedBlockId,
  onAddFolder,
  onDeleteFolder,
  onAddScript,
  onSelectScript,
  onToggleScript,
  onDeleteScript,
}) => {
  useBloxdyTextureVersion();
  const [filterText, setFilterText] = useState('');
  const [openWorkspace, setOpenWorkspace] = useState(true);
  const [openBlocks, setOpenBlocks] = useState(true);
  const [openLighting, setOpenLighting] = useState(false);
  const [openWorldInfo, setOpenWorldInfo] = useState(false);
  const [openFoldersState, setOpenFoldersState] = useState<Record<string, boolean>>({
    folder_gameplay: true,
    folder_parkour: true,
    folder_utilities: true,
  });

  // + Insert Menu state
  const [addMenuState, setAddMenuState] = useState<{ folderId: string | null } | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  // Inline creation state
  const [creatingItem, setCreatingItem] = useState<{
    type: 'folder' | 'preset';
    folderId?: string | null;
    preset?: ExplorerCreatePreset;
  } | null>(null);
  const [createNameInput, setCreateNameInput] = useState('');

  useEffect(() => {
    if (!addMenuState) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setAddMenuState(null);
      }
    };
    window.addEventListener('mousedown', handleClickOutside);
    return () => window.removeEventListener('mousedown', handleClickOutside);
  }, [addMenuState]);

  const toggleFolder = (folderId: string) => {
    setOpenFoldersState((prev) => ({
      ...prev,
      [folderId]: !prev[folderId],
    }));
  };

  const handleStartCreateFolder = () => {
    setAddMenuState(null);
    setCreatingItem({ type: 'folder' });
    setCreateNameInput('ShopCategory');
  };

  const handleStartCreatePreset = (preset: ExplorerCreatePreset, folderId: string | null) => {
    setAddMenuState(null);
    setCreatingItem({ type: 'preset', preset, folderId });
    setCreateNameInput(preset.defaultName);
    if (folderId) {
      setOpenFoldersState((prev) => ({ ...prev, [folderId]: true }));
    }
  };

  const handleSubmitCreate = () => {
    if (!creatingItem) return;
    const trimmed = createNameInput.trim().replace(/\.(js|ts)$/i, '');
    if (!trimmed) {
      setCreatingItem(null);
      return;
    }

    if (creatingItem.type === 'folder') {
      onAddFolder(trimmed);
    } else if (creatingItem.preset) {
      const preset = creatingItem.preset;
      const folder = creatingItem.folderId
        ? folders.find((f) => f.id === creatingItem.folderId)
        : null;
      const categoryKey = folderNameToCategoryKey(folder?.name);
      const shopItem = preset.defaultShopItem
        ? {
            ...preset.defaultShopItem,
            itemKey: trimmed.replace(/\s+/g, '_').toLowerCase() || 'item',
            customTitle: trimmed,
          }
        : undefined;

      onAddScript(trimmed, creatingItem.folderId ?? null, {
        language: preset.language,
        kind: preset.kind,
        description: preset.description,
        shopItem,
        code: preset.defaultCode(trimmed, categoryKey),
      });
    }

    setCreatingItem(null);
    setCreateNameInput('');
  };

  const handleCancelCreate = () => {
    setCreatingItem(null);
    setCreateNameInput('');
  };

  const normalizedFilter = filterText.trim().toLowerCase();

  const blockCounts = new Map<string, number>();
  for (const voxel of voxels.values()) {
    blockCounts.set(voxel.blockId, (blockCounts.get(voxel.blockId) || 0) + 1);
  }

  const sortedBlockEntries = Array.from(blockCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .filter(([blockId]) => {
      if (!normalizedFilter) return true;
      const def = getBlockDef(blockId);
      return (
        def.name.toLowerCase().includes(normalizedFilter) ||
        blockId.toLowerCase().includes(normalizedFilter)
      );
    });

  const renderScriptRow = (script: StudioScript) => {
    const isSelected = activeScriptId === script.id;
    const meta = getScriptKindMeta(script);
    const cleanName = script.name.replace(/\.(js|ts)$/i, '');
    const ext = script.language === 'typescript' ? '.ts' : '.js';
    const isMain = script.kind === 'index' || cleanName.toLowerCase() === 'index';

    return (
      <div
        key={script.id}
        className={`flex items-center justify-between px-1.5 py-0.5 rounded group transition-colors ${
          isSelected ? 'bg-[#3574f0] text-white' : 'hover:bg-[#e8f0fe] text-[#1f2328]'
        }`}
      >
        <button
          onClick={() => onSelectScript(script)}
          className="flex items-center gap-1.5 truncate text-left flex-1 min-w-0"
          title={`${meta.label}: ${cleanName}${ext}`}
        >
          <i
            className={`${meta.iconClass} text-[11px] shrink-0 ${
              isSelected ? 'text-white' : meta.iconColor
            }`}
          />
          <span
            className={`truncate text-xs ${
              !script.enabled ? 'opacity-50 line-through' : ''
            }`}
          >
            {cleanName}
          </span>
          {isMain && (
            <span
              className={`text-[9px] font-mono px-1 rounded shrink-0 ${
                isSelected ? 'bg-white/20 text-white' : 'bg-amber-100 text-amber-800'
              }`}
            >
              main{ext}
            </span>
          )}
          {!isMain && script.language === 'typescript' && (
            <span
              className={`text-[9px] font-mono px-1 rounded shrink-0 ${
                isSelected ? 'bg-white/20 text-white' : 'bg-blue-100 text-blue-700'
              }`}
            >
              TS
            </span>
          )}
          {script.kind === 'shop_item' && (
            <span
              className={`text-[9px] font-mono px-1 rounded shrink-0 ${
                isSelected ? 'bg-white/20 text-white' : 'bg-teal-100 text-teal-800'
              }`}
            >
              shop
            </span>
          )}
        </button>

        <div
          className={`flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity shrink-0 ${
            isSelected ? 'opacity-100' : ''
          }`}
        >
          <button
            onClick={() => onToggleScript(script.id)}
            className={isSelected ? 'text-white/90 hover:text-white' : 'text-[#6b7280] hover:text-[#111827]'}
            title={script.enabled ? 'Disable Script' : 'Enable Script'}
          >
            {script.enabled ? (
              <CheckCircle2 className="w-3 h-3 text-emerald-500" />
            ) : (
              <Circle className="w-3 h-3" />
            )}
          </button>
          <button
            onClick={() => onDeleteScript(script.id)}
            className={isSelected ? 'text-white/90 hover:text-white' : 'text-[#6b7280] hover:text-rose-600'}
            title="Delete Script"
          >
            <Trash2 className="w-3 h-3" />
          </button>
        </div>
      </div>
    );
  };

  const scriptPresets = EXPLORER_CREATE_PRESETS.filter((p) => p.kind === 'script');
  const monetisePresets = EXPLORER_CREATE_PRESETS.filter(
    (p) => p.kind !== 'script' && p.kind !== 'shop_item'
  );
  const shopPresets = EXPLORER_CREATE_PRESETS.filter((p) => p.kind === 'shop_item');

  return (
    <div className="flex flex-col flex-1 min-h-0 bg-white text-[#1f2328] text-xs select-none overflow-hidden relative">
      {/* Roblox Studio Explorer Title Bar */}
      <div className="px-2.5 py-1.5 border-b border-[#d4d4d8] flex items-center justify-between bg-[#f3f4f6] font-semibold text-[#1f2328] shrink-0">
        <span className="text-[12px] tracking-tight">Explorer</span>

        {/* Unified + Insert Menu */}
        <div className="relative" ref={menuRef}>
          <button
            onClick={() =>
              setAddMenuState((prev) => (prev ? null : { folderId: null }))
            }
            className="w-6 h-5 bg-white hover:bg-[#dbeafe] hover:border-[#0078d4] border border-[#d4d4d8] text-[#1f2328] rounded flex items-center justify-center transition-colors"
            title="Add Folder, Script (JS/TS), Monetise Event, or Shop Item"
          >
            <Plus className="w-3.5 h-3.5 text-[#0078d4]" />
          </button>

          {addMenuState && (
            <div className="absolute right-0 top-6 w-56 bg-white border border-[#cbd5e1] rounded-md shadow-xl z-50 py-1 max-h-96 overflow-y-auto text-[11px]">
              {addMenuState.folderId && (
                <div className="px-2.5 py-1 text-[10px] font-medium text-[#0078d4] bg-blue-50 border-b border-blue-100 truncate">
                  Inside: {folders.find((f) => f.id === addMenuState.folderId)?.name || 'Folder'}
                </div>
              )}

              <div className="px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-[#6b7280]">
                Structure & Scripts
              </div>
              <button
                onClick={handleStartCreateFolder}
                className="w-full px-2.5 py-1 text-left flex items-center gap-2 hover:bg-[#eff6ff] text-[#1f2328]"
              >
                <Folder className="w-3.5 h-3.5 text-amber-500 fill-amber-400/25 shrink-0" />
                <span>Folder</span>
              </button>
              {scriptPresets.map((preset) => (
                <button
                  key={`${preset.kind}_${preset.language}`}
                  onClick={() => handleStartCreatePreset(preset, addMenuState.folderId)}
                  className="w-full px-2.5 py-1 text-left flex items-center gap-2 hover:bg-[#eff6ff] text-[#1f2328]"
                  title={preset.description}
                >
                  <i className={`${preset.iconClass} ${preset.iconColor} w-3.5 text-center shrink-0`} />
                  <span>{preset.label}</span>
                </button>
              ))}

              <div className="my-1 border-t border-[#e5e7eb]" />
              <div className="px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-[#6b7280]">
                Shop (shop.js)
              </div>
              {shopPresets.map((preset) => (
                <button
                  key={preset.kind}
                  onClick={() => handleStartCreatePreset(preset, addMenuState.folderId)}
                  className="w-full px-2.5 py-1 text-left flex items-center gap-2 hover:bg-teal-50 text-[#1f2328]"
                  title={preset.description}
                >
                  <i className={`${preset.iconClass} ${preset.iconColor} w-3.5 text-center shrink-0`} />
                  <span>{preset.label}</span>
                </button>
              ))}

              <div className="my-1 border-t border-[#e5e7eb]" />
              <div className="px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-[#6b7280]">
                Monetise
              </div>
              {monetisePresets.map((preset) => (
                <button
                  key={preset.kind}
                  onClick={() => handleStartCreatePreset(preset, addMenuState.folderId)}
                  className="w-full px-2.5 py-1 text-left flex items-center gap-2 hover:bg-amber-50 text-[#1f2328]"
                  title={preset.description}
                >
                  <i className={`${preset.iconClass} ${preset.iconColor} w-3.5 text-center shrink-0`} />
                  <span>{preset.label}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Filter Workspace Bar */}
      <div className="px-2 py-1.5 border-b border-[#e5e7eb] bg-[#fafafa] shrink-0">
        <div className="relative flex items-center">
          <Search className="w-3 h-3 absolute left-2 text-[#6b7280]" />
          <input
            type="text"
            value={filterText}
            onChange={(e) => setFilterText(e.target.value)}
            placeholder="Filter workspace (Ctrl+Shift+X)"
            className="w-full bg-white border border-[#d4d4d8] rounded pl-6 pr-6 py-0.5 text-[11px] text-[#1f2328] placeholder-[#9ca3af] outline-none focus:border-[#0078d4]"
          />
          {filterText && (
            <button
              onClick={() => setFilterText('')}
              className="absolute right-1.5 text-[#6b7280] hover:text-[#111827]"
            >
              <X className="w-3 h-3" />
            </button>
          )}
        </div>
      </div>

      {/* Inline Item Creator Row */}
      {creatingItem && (
        <div className="px-2.5 py-1.5 bg-[#eff6ff] border-b border-[#bfdbfe] flex items-center gap-1.5 shrink-0">
          {creatingItem.type === 'folder' ? (
            <Folder className="w-3.5 h-3.5 text-amber-500 shrink-0" />
          ) : (
            <i
              className={`${creatingItem.preset?.iconClass || 'fa-solid fa-scroll'} ${
                creatingItem.preset?.iconColor || 'text-emerald-600'
              } text-xs shrink-0`}
            />
          )}
          <input
            type="text"
            autoFocus
            value={createNameInput}
            onChange={(e) => setCreateNameInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') handleSubmitCreate();
              if (e.key === 'Escape') handleCancelCreate();
            }}
            placeholder={
              creatingItem.type === 'folder'
                ? 'Folder Name...'
                : `${creatingItem.preset?.label || 'Script'} Name...`
            }
            className="flex-1 bg-white border border-[#0078d4] rounded px-1.5 py-0.5 text-xs text-[#1f2328] outline-none"
          />
          <button
            onClick={handleSubmitCreate}
            className="px-1.5 py-0.5 bg-[#0078d4] hover:bg-[#006abc] text-white rounded text-[10px] font-medium"
          >
            Add
          </button>
          <button
            onClick={handleCancelCreate}
            className="px-1 py-0.5 hover:text-[#111827] text-[#6b7280] text-[10px]"
          >
            ✕
          </button>
        </div>
      )}

      {/* Hierarchy Tree */}
      <div className="flex-1 overflow-y-auto p-1 space-y-0.5 bg-white">
        {/* Workspace Root */}
        <div>
          <button
            onClick={() => setOpenWorkspace(!openWorkspace)}
            className="w-full flex items-center gap-1.5 px-1.5 py-0.5 hover:bg-[#e8f0fe] rounded text-[#1f2328] text-left font-medium"
          >
            {openWorkspace ? (
              <ChevronDown className="w-3.5 h-3.5 text-[#6b7280] shrink-0" />
            ) : (
              <ChevronRight className="w-3.5 h-3.5 text-[#6b7280] shrink-0" />
            )}
            <i className="fa-solid fa-globe text-[#0284c7] text-[12px]" />
            <span>Workspace</span>
          </button>

          {openWorkspace && (
            <div className="pl-4 space-y-0.5 mt-0.5">
              {/* Baseplate Item */}
              {(!normalizedFilter || 'baseplate'.includes(normalizedFilter)) && (
                <div className="flex items-center justify-between px-1.5 py-0.5 hover:bg-[#e8f0fe] rounded group">
                  <div className="flex items-center gap-1.5 text-[#1f2328]">
                    <Box className="w-3.5 h-3.5 text-[#64748b]" />
                    <span>Baseplate</span>
                  </div>
                  <button
                    onClick={() => setShowGrid(!showGrid)}
                    className="opacity-70 group-hover:opacity-100 hover:text-[#0078d4]"
                    title={showGrid ? 'Hide Baseplate Grid' : 'Show Baseplate Grid'}
                  >
                    {showGrid ? (
                      <Eye className="w-3.5 h-3.5 text-[#0078d4]" />
                    ) : (
                      <EyeOff className="w-3.5 h-3.5 text-[#9ca3af]" />
                    )}
                  </button>
                </div>
              )}

              {/* SpawnLocation Item */}
              {(!normalizedFilter || 'spawnlocation'.includes(normalizedFilter)) && (
                <div className="flex items-center justify-between px-1.5 py-0.5 hover:bg-[#e8f0fe] rounded group">
                  <button
                    onClick={() => onFocusCoordinates(spawnPoint)}
                    className="flex items-center gap-1.5 text-[#1f2328] hover:text-[#0078d4]"
                    title="Click to focus camera on SpawnLocation"
                  >
                    <MapPin className="w-3.5 h-3.5 text-[#64748b]" />
                    <span>SpawnLocation</span>
                  </button>
                  <span className="text-[10px] text-[#6b7280] font-mono">
                    {spawnPoint.x},{spawnPoint.y},{spawnPoint.z}
                  </span>
                </div>
              )}

              {/* Loose Scripts in Workspace (including main index.js / index.ts) */}
              <div className="space-y-0.5">
                {scripts
                  .filter((s) => {
                    if (s.folderId) return false;
                    if (!normalizedFilter) return true;
                    return s.name.toLowerCase().includes(normalizedFilter);
                  })
                  .map(renderScriptRow)}
              </div>

              {/* Folders & Scripts */}
              <div className="space-y-0.5">
                {folders.map((folder) => {
                  const isFolderOpen = openFoldersState[folder.id] ?? true;
                  const folderScripts = scripts.filter((s) => {
                    if (s.folderId !== folder.id) return false;
                    if (!normalizedFilter) return true;
                    return (
                      s.name.toLowerCase().includes(normalizedFilter) ||
                      folder.name.toLowerCase().includes(normalizedFilter)
                    );
                  });

                  if (
                    normalizedFilter &&
                    !folder.name.toLowerCase().includes(normalizedFilter) &&
                    folderScripts.length === 0
                  ) {
                    return null;
                  }

                  return (
                    <div key={folder.id} className="space-y-0.5">
                      <div className="flex items-center justify-between px-1.5 py-0.5 hover:bg-[#e8f0fe] rounded group">
                        <button
                          onClick={() => toggleFolder(folder.id)}
                          className="flex items-center gap-1.5 text-[#1f2328] font-medium truncate text-left flex-1"
                        >
                          {isFolderOpen ? (
                            <ChevronDown className="w-3 h-3 text-[#6b7280] shrink-0" />
                          ) : (
                            <ChevronRight className="w-3 h-3 text-[#6b7280] shrink-0" />
                          )}
                          <Folder className="w-3.5 h-3.5 text-amber-500 fill-amber-400/25 shrink-0" />
                          <span className="truncate">{folder.name}</span>
                        </button>

                        <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                          <button
                            onClick={() => setAddMenuState({ folderId: folder.id })}
                            className="p-0.5 hover:text-[#0078d4] text-[#6b7280]"
                            title={`Add item inside ${folder.name}`}
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                          <button
                            onClick={() => onDeleteFolder(folder.id)}
                            className="p-0.5 hover:text-rose-600 text-[#6b7280]"
                            title="Delete folder"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      </div>

                      {isFolderOpen && (
                        <div className="pl-4 space-y-0.5">
                          {folderScripts.map(renderScriptRow)}
                          {folderScripts.length === 0 && !normalizedFilter && (
                            <div className="px-2 py-0.5 text-[#9ca3af] italic text-[10px]">
                              Empty folder
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Placed Voxel Parts Breakdown */}
              <div>
                <button
                  onClick={() => setOpenBlocks(!openBlocks)}
                  className="w-full flex items-center justify-between px-1.5 py-0.5 hover:bg-[#e8f0fe] rounded text-[#1f2328]"
                >
                  <div className="flex items-center gap-1.5">
                    {openBlocks ? (
                      <ChevronDown className="w-3 h-3 text-[#6b7280]" />
                    ) : (
                      <ChevronRight className="w-3 h-3 text-[#6b7280]" />
                    )}
                    <Box className="w-3.5 h-3.5 text-[#0284c7]" />
                    <span>Blocks</span>
                  </div>
                  <span className="text-[10px] text-[#6b7280] font-mono pr-1">
                    {voxels.size}
                  </span>
                </button>

                {openBlocks && (
                  <div className="pl-4 space-y-0.5 mt-0.5">
                    {sortedBlockEntries.length === 0 ? (
                      <div className="px-2 py-0.5 text-[#9ca3af] italic text-[11px]">
                        Empty world — build or ask AI
                      </div>
                    ) : (
                      sortedBlockEntries.map(([blockId, count]) => {
                        const def = getBlockDef(blockId);
                        const texUrl = getBloxdyTextureUrl(blockId);
                        const isSelected = !activeScriptId && selectedBlockId === blockId;
                        return (
                          <button
                            key={blockId}
                            onClick={() => onSelectBlockType(blockId)}
                            className={`w-full flex items-center justify-between px-1.5 py-0.5 rounded group text-left transition-colors ${
                              isSelected
                                ? 'bg-[#3574f0] text-white'
                                : 'hover:bg-[#e8f0fe] text-[#1f2328]'
                            }`}
                            title={`Select ${def.name}`}
                          >
                            <div className="flex items-center gap-1.5 truncate">
                              <div className="w-3.5 h-3.5 rounded-xs overflow-hidden bg-slate-200 border border-[#cbd5e1] shrink-0">
                                <img
                                  src={texUrl}
                                  alt={def.name}
                                  className="w-full h-full object-cover [image-rendering:pixelated]"
                                  onError={(e) => {
                                    (e.target as HTMLImageElement).style.display = 'none';
                                  }}
                                />
                              </div>
                              <span className="truncate">{def.name}</span>
                            </div>
                            <span
                              className={`text-[10px] font-mono shrink-0 ${
                                isSelected ? 'text-white/90' : 'text-[#6b7280]'
                              }`}
                            >
                              {count}
                            </span>
                          </button>
                        );
                      })
                    )}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Lighting Item */}
        <div>
          <button
            onClick={() => setOpenLighting(!openLighting)}
            className="w-full flex items-center gap-1.5 px-1.5 py-0.5 hover:bg-[#e8f0fe] rounded text-[#1f2328] text-left font-medium"
          >
            {openLighting ? (
              <ChevronDown className="w-3.5 h-3.5 text-[#6b7280]" />
            ) : (
              <ChevronRight className="w-3.5 h-3.5 text-[#6b7280]" />
            )}
            <Sun className="w-3.5 h-3.5 text-amber-500" />
            <span>Lighting</span>
          </button>

          {openLighting && (
            <div className="pl-6 space-y-1 py-1 text-[11px] text-[#4b5563]">
              <div className="flex items-center justify-between pr-2">
                <span>Sky Preset</span>
                <span className="capitalize text-[#111827] font-mono">{skyPreset}</span>
              </div>
              <div className="flex items-center justify-between pr-2">
                <span>Shadows</span>
                <span className="text-emerald-600 font-mono">Enabled</span>
              </div>
            </div>
          )}
        </div>

        {/* World Info */}
        <div>
          <button
            onClick={() => setOpenWorldInfo(!openWorldInfo)}
            className="w-full flex items-center gap-1.5 px-1.5 py-0.5 hover:bg-[#e8f0fe] rounded text-[#1f2328] text-left font-medium"
          >
            {openWorldInfo ? (
              <ChevronDown className="w-3.5 h-3.5 text-[#6b7280]" />
            ) : (
              <ChevronRight className="w-3.5 h-3.5 text-[#6b7280]" />
            )}
            <Info className="w-3.5 h-3.5 text-[#0284c7]" />
            <span>WorldInfo</span>
          </button>

          {openWorldInfo && (
            <div className="pl-6 space-y-1 py-1 text-[11px] text-[#4b5563]">
              <div className="flex items-center justify-between pr-2">
                <span>Size</span>
                <span className="text-[#111827] font-mono">
                  {worldDimensions.width}×{worldDimensions.height}×{worldDimensions.depth}
                </span>
              </div>
              <div className="flex items-center justify-between pr-2">
                <span>Voxels</span>
                <span className="text-[#111827] font-mono">{voxels.size}</span>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Compact Spawn Focus Footer */}
      <div className="px-2.5 py-1 border-t border-[#e5e7eb] bg-[#f9fafb] flex items-center justify-between text-[10px] text-[#4b5563] shrink-0">
        <span>
          Spawn:{' '}
          <span className="font-mono text-[#111827]">
            {spawnPoint.x}, {spawnPoint.y}, {spawnPoint.z}
          </span>
        </span>
        <button
          onClick={() => onFocusCoordinates(spawnPoint)}
          className="text-[#0078d4] hover:underline flex items-center gap-1 font-medium"
        >
          <Crosshair className="w-3 h-3" />
          <span>Focus</span>
        </button>
      </div>
    </div>
  );
};
