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
import type { BloxdNodeModuleFilePath } from '../../utils/monacoSetup';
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
import { extractUiPreviewSummary } from '../../utils/uiScriptParser';

export interface ExplorerAddScriptOptions {
  language?: ScriptLanguage;
  kind?: ScriptKind;
  code?: string;
  description?: string;
  shopItem?: ShopItemParams;
  parentScriptId?: string | null;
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
  activeNodeModulePath?: BloxdNodeModuleFilePath | null;
  onOpenNodeModule?: (relPath: BloxdNodeModuleFilePath) => void;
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
  activeNodeModulePath = null,
  onOpenNodeModule,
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

  const [openScriptsState, setOpenScriptsState] = useState<Record<string, boolean>>({});

  // + Insert Menu state (fixed viewport-clamped positioning so scrolling never clips)
  const [addMenuState, setAddMenuState] = useState<{
    folderId: string | null;
    parentScriptId: string | null;
    top: number;
    left: number;
    maxHeight: number;
  } | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const addBtnRef = useRef<HTMLButtonElement | null>(null);

  // Inline creation state
  const [creatingItem, setCreatingItem] = useState<{
    type: 'folder' | 'preset';
    folderId?: string | null;
    parentScriptId?: string | null;
    preset?: ExplorerCreatePreset;
  } | null>(null);
  const [createNameInput, setCreateNameInput] = useState('');

  const openAddMenuAtButton = (
    target: HTMLElement,
    folderId: string | null,
    parentScriptId: string | null = null
  ) => {
    setAddMenuState((prev) => {
      if (prev && prev.folderId === folderId && prev.parentScriptId === parentScriptId) return null;
      const rect = target.getBoundingClientRect();
      const menuWidth = 232;
      const viewportPad = 12;
      const maxLeft = Math.max(viewportPad, window.innerWidth - menuWidth - viewportPad);
      const left = Math.min(Math.max(viewportPad, rect.right - menuWidth), maxLeft);
      const spaceBelow = window.innerHeight - rect.bottom - viewportPad;
      const spaceAbove = rect.top - viewportPad;
      const openBelow = spaceBelow >= 200 || spaceBelow >= spaceAbove;
      const maxHeight = Math.max(160, Math.min(360, openBelow ? spaceBelow : spaceAbove));
      const top = openBelow ? rect.bottom + 4 : Math.max(viewportPad, rect.top - maxHeight - 4);
      return { folderId, parentScriptId, top, left, maxHeight };
    });
  };

  useEffect(() => {
    if (!addMenuState) return;
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        menuRef.current &&
        !menuRef.current.contains(target) &&
        !(addBtnRef.current && addBtnRef.current.contains(target))
      ) {
        setAddMenuState(null);
      }
    };
    const handleResize = () => setAddMenuState(null);
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setAddMenuState(null);
    };
    window.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('resize', handleResize);
    window.addEventListener('keydown', handleKey);
    return () => {
      window.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('keydown', handleKey);
    };
  }, [addMenuState]);

  const toggleFolder = (folderId: string) => {
    setOpenFoldersState((prev) => ({
      ...prev,
      [folderId]: !prev[folderId],
    }));
  };

  const toggleScriptExpand = (scriptId: string) => {
    setOpenScriptsState((prev) => ({
      ...prev,
      [scriptId]: !(prev[scriptId] ?? true),
    }));
  };

  const handleStartCreateFolder = () => {
    setAddMenuState(null);
    setCreatingItem({ type: 'folder' });
    setCreateNameInput('ShopCategory');
  };

  const handleStartCreatePreset = (
    preset: ExplorerCreatePreset,
    folderId: string | null,
    parentScriptId: string | null = null
  ) => {
    setAddMenuState(null);
    setCreatingItem({ type: 'preset', preset, folderId, parentScriptId });
    setCreateNameInput(preset.defaultName);
    if (folderId) {
      setOpenFoldersState((prev) => ({ ...prev, [folderId]: true }));
    }
    if (parentScriptId) {
      setOpenScriptsState((prev) => ({ ...prev, [parentScriptId]: true }));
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
      const parentScriptId = creatingItem.parentScriptId ?? null;
      const parentScript = parentScriptId
        ? scripts.find((s) => s.id === parentScriptId)
        : null;
      const resolvedFolderId = creatingItem.folderId ?? parentScript?.folderId ?? null;
      const folder = resolvedFolderId
        ? folders.find((f) => f.id === resolvedFolderId)
        : null;
      const categoryKey = folderNameToCategoryKey(folder?.name);
      const shopItem = preset.defaultShopItem
        ? {
            ...preset.defaultShopItem,
            itemKey: trimmed.replace(/\s+/g, '_').toLowerCase() || 'item',
            customTitle: trimmed,
          }
        : undefined;

      let code = preset.defaultCode(trimmed, categoryKey);
      if (parentScript && preset.kind === 'script') {
        const parentDisplay = parentScript.name.replace(/\.(js|ts)$/i, '') || 'index';
        if (preset.language === 'typescript') {
          code = `// Nested module script: ${trimmed} (inside ${parentDisplay})\n// Import in ${parentDisplay}: import { onModuleInit, MODULE_CONFIG } from "./${trimmed}";\n\nexport const MODULE_CONFIG = {\n  name: ${JSON.stringify(trimmed)},\n};\n\nexport function onModuleInit(playerId: PlayerId): void {\n  api.sendMessage(playerId, "Loaded module: " + MODULE_CONFIG.name, { color: "aqua" });\n}\n`;
        } else {
          code = `// Nested module script: ${trimmed} (inside ${parentDisplay})\n// Import in ${parentDisplay}: import { onModuleInit, MODULE_CONFIG } from "./${trimmed}";\n\nexport const MODULE_CONFIG = {\n  name: ${JSON.stringify(trimmed)},\n};\n\n/** @param {PlayerId} playerId */\nexport function onModuleInit(playerId) {\n  api.sendMessage(playerId, "Loaded module: " + MODULE_CONFIG.name, { color: "aqua" });\n}\n`;
        }
      }

      onAddScript(trimmed, resolvedFolderId, {
        language: preset.language,
        kind: preset.kind,
        description: preset.description,
        shopItem,
        parentScriptId,
        code,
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

  const scriptIds = new Set(scripts.map((s) => s.id));
  const scriptMatchesFilter = (s: StudioScript): boolean => {
    if (!normalizedFilter) return true;
    const uiSummary = extractUiPreviewSummary(s)?.toLowerCase() || '';
    return (
      s.name.toLowerCase().includes(normalizedFilter) ||
      uiSummary.includes(normalizedFilter)
    );
  };

  const getDirectChildScripts = (parentId: string): StudioScript[] =>
    scripts.filter((s) => s.parentScriptId === parentId);

  const scriptOrDescendantMatchesFilter = (s: StudioScript, visited = new Set<string>()): boolean => {
    if (visited.has(s.id)) return false;
    visited.add(s.id);
    if (scriptMatchesFilter(s)) return true;
    return getDirectChildScripts(s.id).some((child) =>
      scriptOrDescendantMatchesFilter(child, visited)
    );
  };

  const renderScriptRow = (script: StudioScript, depth = 0, visited = new Set<string>()) => {
    if (visited.has(script.id)) return null;
    const nextVisited = new Set(visited);
    nextVisited.add(script.id);

    const isSelected = activeScriptId === script.id;
    const meta = getScriptKindMeta(script);
    const cleanName = script.name.replace(/\.(js|ts)$/i, '');
    const ext = script.language === 'typescript' ? '.ts' : '.js';
    const isMain = script.kind === 'index' || cleanName.toLowerCase() === 'index';
    const displayName = isMain ? `${cleanName || 'index'}${ext}` : cleanName;
    const uiSummary = extractUiPreviewSummary(script);
    const childScripts = getDirectChildScripts(script.id).filter((c) =>
      scriptOrDescendantMatchesFilter(c)
    );
    const hasChildren = childScripts.length > 0;
    const isExpanded = openScriptsState[script.id] ?? true;

    return (
      <div key={script.id} className="space-y-0.5">
        <div
          className={`rounded transition-colors ${
            isSelected ? 'bg-[#0284c7] text-white' : 'hover:bg-[#202024] text-zinc-200'
          }`}
        >
          <div className="flex items-center justify-between px-1.5 py-0.5 group">
            <div className="flex items-center gap-1 flex-1 min-w-0">
              {hasChildren ? (
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    toggleScriptExpand(script.id);
                  }}
                  className={`p-0.5 shrink-0 rounded ${
                    isSelected ? 'text-white/90 hover:text-white' : 'text-zinc-400 hover:text-white'
                  }`}
                  title={isExpanded ? 'Collapse nested scripts' : 'Expand nested scripts'}
                >
                  {isExpanded ? (
                    <ChevronDown className="w-3 h-3" />
                  ) : (
                    <ChevronRight className="w-3 h-3" />
                  )}
                </button>
              ) : null}

              <button
                onClick={() => onSelectScript(script)}
                className="flex items-center gap-1.5 truncate text-left flex-1 min-w-0"
                title={
                  uiSummary
                    ? `${meta.label}: ${displayName} — "${uiSummary}"`
                    : `${meta.label}: ${cleanName}${ext}`
                }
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
                  {displayName}
                </span>
                {!isMain && script.language === 'typescript' && (
                  <span
                    className={`text-[9px] font-mono px-1 rounded shrink-0 ${
                      isSelected
                        ? 'bg-white/20 text-white'
                        : 'bg-sky-950/80 text-sky-300 border border-sky-700/60'
                    }`}
                  >
                    TS
                  </span>
                )}
                {script.kind === 'shop_item' && (
                  <span
                    className={`text-[9px] font-mono px-1 rounded shrink-0 ${
                      isSelected
                        ? 'bg-white/20 text-white'
                        : 'bg-teal-950/80 text-teal-300 border border-teal-700/60'
                    }`}
                  >
                    shop
                  </span>
                )}
              </button>

              {onOpenNodeModule && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onOpenNodeModule('@bloxd/globals.d.ts');
                  }}
                  className={`text-[9px] font-mono px-1 rounded shrink-0 transition-opacity ${
                    activeNodeModulePath === '@bloxd/globals.d.ts'
                      ? 'bg-[#38bdf8] text-black font-semibold opacity-100'
                      : isSelected
                      ? 'bg-white/20 text-white hover:bg-white/30 opacity-100'
                      : isMain
                      ? 'bg-sky-950/80 text-[#38bdf8] border border-sky-800/60 hover:bg-sky-900/80 opacity-90 group-hover:opacity-100'
                      : 'bg-sky-950/80 text-[#38bdf8] border border-sky-800/60 hover:bg-sky-900/80 opacity-0 group-hover:opacity-100'
                  }`}
                  title="View @bloxd globals (globals.d.ts) attached to this script"
                >
                  globals
                </button>
              )}
            </div>

            <div
              className={`flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity shrink-0 ${
                isSelected ? 'opacity-100' : ''
              }`}
            >
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  openAddMenuAtButton(e.currentTarget, script.folderId ?? null, script.id);
                }}
                className={
                  isSelected
                    ? 'text-white/90 hover:text-white'
                    : 'text-zinc-400 hover:text-[#38bdf8]'
                }
                title={`Add nested Script or UI inside ${displayName}`}
              >
                <Plus className="w-3 h-3" />
              </button>
              <button
                onClick={() => onToggleScript(script.id)}
                className={isSelected ? 'text-white/90 hover:text-white' : 'text-zinc-400 hover:text-white'}
                title={script.enabled ? 'Disable Script' : 'Enable Script'}
              >
                {script.enabled ? (
                  <CheckCircle2 className="w-3 h-3 text-emerald-400" />
                ) : (
                  <Circle className="w-3 h-3 text-zinc-500" />
                )}
              </button>
              {!isMain && (
                <button
                  onClick={() => onDeleteScript(script.id)}
                  className={isSelected ? 'text-white/90 hover:text-white' : 'text-zinc-400 hover:text-rose-400'}
                  title="Delete Script"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              )}
            </div>
          </div>

          {uiSummary && (
            <button
              onClick={() => onSelectScript(script)}
              className={`w-full text-left pl-6 pr-2 pb-1 text-[10px] truncate block ${
                isSelected ? 'text-sky-100' : 'text-sky-300/85'
              } ${!script.enabled ? 'opacity-50 line-through' : ''}`}
              title={uiSummary}
            >
              {uiSummary}
            </button>
          )}
        </div>

        {hasChildren && isExpanded && (
          <div className="pl-3.5 ml-1.5 border-l border-[#27272a] space-y-0.5">
            {childScripts.map((child) => renderScriptRow(child, depth + 1, nextVisited))}
          </div>
        )}
      </div>
    );
  };

  const scriptPresets = EXPLORER_CREATE_PRESETS.filter((p) => p.kind === 'script');
  const uiPresets = EXPLORER_CREATE_PRESETS.filter((p) => p.kind.startsWith('ui_'));
  const meshEntityPresets = EXPLORER_CREATE_PRESETS.filter((p) => p.kind.startsWith('mesh_entity'));
  const entityPresets = EXPLORER_CREATE_PRESETS.filter((p) => p.kind.startsWith('entity_'));
  const altActionPresets = EXPLORER_CREATE_PRESETS.filter((p) => p.kind.startsWith('alt_'));
  const monetisePresets = EXPLORER_CREATE_PRESETS.filter(
    (p) =>
      p.kind !== 'script' &&
      p.kind !== 'shop_item' &&
      !p.kind.startsWith('ui_') &&
      !p.kind.startsWith('mesh_entity') &&
      !p.kind.startsWith('entity_') &&
      !p.kind.startsWith('alt_')
  );
  const shopPresets = EXPLORER_CREATE_PRESETS.filter((p) => p.kind === 'shop_item');

  return (
    <div className="flex flex-col flex-1 min-h-0 bg-[#121214] text-[#e2e8f0] text-xs select-none overflow-hidden relative">
      {/* Bloxd Studio Explorer Title Bar */}
      <div className="px-2.5 py-1.5 border-b border-[#27272a] flex items-center justify-between bg-[#18181b] font-semibold text-white shrink-0">
        <span className="text-[12px] tracking-tight">Explorer</span>

        {/* Unified + Insert Menu */}
        <div className="relative">
          <button
            ref={addBtnRef}
            onClick={(e) => openAddMenuAtButton(e.currentTarget, null, null)}
            className="w-6 h-5 bg-[#202024] hover:bg-[#27272a] hover:border-[#0284c7] border border-[#3f3f46] text-white rounded flex items-center justify-center transition-colors"
            title="Add Folder, Script (JS/TS), UI, Mesh Entity, or Shop Item"
          >
            <Plus className="w-3.5 h-3.5 text-[#38bdf8]" />
          </button>

          {addMenuState && (
            <div
              ref={menuRef}
              style={{
                top: `${addMenuState.top}px`,
                left: `${addMenuState.left}px`,
                maxHeight: `${addMenuState.maxHeight}px`,
              }}
              className="fixed w-[232px] bg-[#18181b] border border-[#3f3f46] rounded-md shadow-2xl z-[100] py-1 overflow-y-auto overscroll-contain text-[11px] scrollbar-thin"
            >
              {addMenuState.parentScriptId ? (
                <div className="px-2.5 py-1 text-[10px] font-medium text-emerald-300 bg-emerald-950/60 border-b border-emerald-800/60 truncate sticky top-0 z-10">
                  Inside Script:{' '}
                  {scripts.find((s) => s.id === addMenuState.parentScriptId)?.name || 'Script'}
                </div>
              ) : addMenuState.folderId ? (
                <div className="px-2.5 py-1 text-[10px] font-medium text-[#38bdf8] bg-sky-950/60 border-b border-sky-800/60 truncate sticky top-0 z-10">
                  Inside: {folders.find((f) => f.id === addMenuState.folderId)?.name || 'Folder'}
                </div>
              ) : null}

              <div className="px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-zinc-500">
                {addMenuState.parentScriptId ? 'Nested Script (Imports / Exports)' : 'Structure & Scripts'}
              </div>
              {!addMenuState.parentScriptId && (
                <button
                  onClick={handleStartCreateFolder}
                  className="w-full px-2.5 py-1.5 text-left flex items-center gap-2 hover:bg-[#27272a] text-zinc-200"
                >
                  <Folder className="w-3.5 h-3.5 text-amber-400 fill-amber-400/25 shrink-0" />
                  <span>Folder</span>
                </button>
              )}
              {scriptPresets.map((preset) => (
                <button
                  key={`${preset.kind}_${preset.language}`}
                  onClick={() =>
                    handleStartCreatePreset(
                      preset,
                      addMenuState.folderId,
                      addMenuState.parentScriptId
                    )
                  }
                  className="w-full px-2.5 py-1.5 text-left flex items-center gap-2 hover:bg-[#27272a] text-zinc-200"
                  title={
                    addMenuState.parentScriptId
                      ? 'Add nested module script with export & import starter'
                      : preset.description
                  }
                >
                  <i className={`${preset.iconClass} ${preset.iconColor} w-3.5 text-center shrink-0`} />
                  <span>
                    {addMenuState.parentScriptId
                      ? `Nested ${preset.label}`
                      : preset.label}
                  </span>
                </button>
              ))}

              <div className="my-1 border-t border-[#27272a]" />
              <div className="px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-zinc-500">
                UI (Client Options)
              </div>
              {uiPresets.map((preset) => (
                <button
                  key={preset.kind}
                  onClick={() =>
                    handleStartCreatePreset(
                      preset,
                      addMenuState.folderId,
                      addMenuState.parentScriptId
                    )
                  }
                  className="w-full px-2.5 py-1.5 text-left flex items-center gap-2 hover:bg-sky-950/60 text-zinc-200"
                  title={preset.description}
                >
                  <i className={`${preset.iconClass} ${preset.iconColor} w-3.5 text-center shrink-0`} />
                  <span>{preset.label}</span>
                </button>
              ))}

              <div className="my-1 border-t border-[#27272a]" />
              <div className="px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-zinc-500">
                Mesh Entity (attemptCreateMeshEntity)
              </div>
              {meshEntityPresets.map((preset) => (
                <button
                  key={preset.kind}
                  onClick={() =>
                    handleStartCreatePreset(
                      preset,
                      addMenuState.folderId,
                      addMenuState.parentScriptId
                    )
                  }
                  className="w-full px-2.5 py-1.5 text-left flex items-center gap-2 hover:bg-teal-950/60 text-zinc-200"
                  title={preset.description}
                >
                  <i className={`${preset.iconClass} ${preset.iconColor} w-3.5 text-center shrink-0`} />
                  <span>{preset.label}</span>
                </button>
              ))}

              <div className="my-1 border-t border-[#27272a]" />
              <div className="px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-zinc-500">
                Entity Setting
              </div>
              {entityPresets.map((preset) => (
                <button
                  key={preset.kind}
                  onClick={() =>
                    handleStartCreatePreset(
                      preset,
                      addMenuState.folderId,
                      addMenuState.parentScriptId
                    )
                  }
                  className="w-full px-2.5 py-1.5 text-left flex items-center gap-2 hover:bg-violet-950/60 text-zinc-200"
                  title={preset.description}
                >
                  <i className={`${preset.iconClass} ${preset.iconColor} w-3.5 text-center shrink-0`} />
                  <span>{preset.label}</span>
                </button>
              ))}

              <div className="my-1 border-t border-[#27272a]" />
              <div className="px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-zinc-500">
                Alt Action
              </div>
              {altActionPresets.map((preset) => (
                <button
                  key={preset.kind}
                  onClick={() =>
                    handleStartCreatePreset(
                      preset,
                      addMenuState.folderId,
                      addMenuState.parentScriptId
                    )
                  }
                  className="w-full px-2.5 py-1.5 text-left flex items-center gap-2 hover:bg-rose-950/60 text-zinc-200"
                  title={preset.description}
                >
                  <i className={`${preset.iconClass} ${preset.iconColor} w-3.5 text-center shrink-0`} />
                  <span>{preset.label}</span>
                </button>
              ))}

              <div className="my-1 border-t border-[#27272a]" />
              <div className="px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-zinc-500">
                Shop (shop.js)
              </div>
              {shopPresets.map((preset) => (
                <button
                  key={preset.kind}
                  onClick={() =>
                    handleStartCreatePreset(
                      preset,
                      addMenuState.folderId,
                      addMenuState.parentScriptId
                    )
                  }
                  className="w-full px-2.5 py-1.5 text-left flex items-center gap-2 hover:bg-teal-950/60 text-zinc-200"
                  title={preset.description}
                >
                  <i className={`${preset.iconClass} ${preset.iconColor} w-3.5 text-center shrink-0`} />
                  <span>{preset.label}</span>
                </button>
              ))}

              <div className="my-1 border-t border-[#27272a]" />
              <div className="px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-zinc-500">
                Monetise
              </div>
              {monetisePresets.map((preset) => (
                <button
                  key={preset.kind}
                  onClick={() =>
                    handleStartCreatePreset(
                      preset,
                      addMenuState.folderId,
                      addMenuState.parentScriptId
                    )
                  }
                  className="w-full px-2.5 py-1.5 text-left flex items-center gap-2 hover:bg-amber-950/60 text-zinc-200"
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
      <div className="px-2 py-1.5 border-b border-[#27272a] bg-[#151518] shrink-0">
        <div className="relative flex items-center">
          <Search className="w-3 h-3 absolute left-2 text-zinc-400" />
          <input
            type="text"
            value={filterText}
            onChange={(e) => setFilterText(e.target.value)}
            placeholder="Filter workspace (Ctrl+Shift+X)"
            className="w-full bg-[#18181b] border border-[#3f3f46] rounded pl-6 pr-6 py-0.5 text-[11px] text-white placeholder-zinc-500 outline-none focus:border-[#0284c7]"
          />
          {filterText && (
            <button
              onClick={() => setFilterText('')}
              className="absolute right-1.5 text-zinc-400 hover:text-white"
            >
              <X className="w-3 h-3" />
            </button>
          )}
        </div>
      </div>

      {/* Inline Item Creator Row */}
      {creatingItem && (
        <div className="px-2.5 py-1.5 bg-sky-950/50 border-b border-sky-800/70 flex items-center gap-1.5 shrink-0">
          {creatingItem.type === 'folder' ? (
            <Folder className="w-3.5 h-3.5 text-amber-400 shrink-0" />
          ) : (
            <i
              className={`${creatingItem.preset?.iconClass || 'fa-solid fa-scroll'} ${
                creatingItem.preset?.iconColor || 'text-emerald-400'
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
            className="flex-1 bg-[#121214] border border-[#0284c7] rounded px-1.5 py-0.5 text-xs text-white placeholder-zinc-500 outline-none"
          />
          <button
            onClick={handleSubmitCreate}
            className="px-1.5 py-0.5 bg-[#0284c7] hover:bg-[#0369a1] text-white rounded text-[10px] font-medium"
          >
            Add
          </button>
          <button
            onClick={handleCancelCreate}
            className="px-1 py-0.5 hover:text-white text-zinc-400 text-[10px]"
          >
            ✕
          </button>
        </div>
      )}

      {/* Hierarchy Tree */}
      <div className="flex-1 overflow-y-auto p-1 space-y-0.5 bg-[#121214]">
        {/* Workspace Root */}
        <div>
          <button
            onClick={() => setOpenWorkspace(!openWorkspace)}
            className="w-full flex items-center gap-1.5 px-1.5 py-0.5 hover:bg-[#202024] rounded text-zinc-200 text-left font-medium"
          >
            {openWorkspace ? (
              <ChevronDown className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
            ) : (
              <ChevronRight className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
            )}
            <i className="fa-solid fa-globe text-[#38bdf8] text-[12px]" />
            <span>Workspace</span>
          </button>

          {openWorkspace && (
            <div className="pl-4 space-y-0.5 mt-0.5">
              {/* Baseplate Item */}
              {(!normalizedFilter || 'baseplate'.includes(normalizedFilter)) && (
                <div className="flex items-center justify-between px-1.5 py-0.5 hover:bg-[#202024] rounded group">
                  <div className="flex items-center gap-1.5 text-zinc-300">
                    <Box className="w-3.5 h-3.5 text-zinc-400" />
                    <span>Baseplate</span>
                  </div>
                  <button
                    onClick={() => setShowGrid(!showGrid)}
                    className="opacity-70 group-hover:opacity-100 hover:text-[#38bdf8]"
                    title={showGrid ? 'Hide Baseplate Grid' : 'Show Baseplate Grid'}
                  >
                    {showGrid ? (
                      <Eye className="w-3.5 h-3.5 text-[#38bdf8]" />
                    ) : (
                      <EyeOff className="w-3.5 h-3.5 text-zinc-500" />
                    )}
                  </button>
                </div>
              )}

              {/* SpawnLocation Item */}
              {(!normalizedFilter || 'spawnlocation'.includes(normalizedFilter)) && (
                <div className="flex items-center justify-between px-1.5 py-0.5 hover:bg-[#202024] rounded group">
                  <button
                    onClick={() => onFocusCoordinates(spawnPoint)}
                    className="flex items-center gap-1.5 text-zinc-300 hover:text-[#38bdf8]"
                    title="Click to focus camera on SpawnLocation"
                  >
                    <MapPin className="w-3.5 h-3.5 text-zinc-400" />
                    <span>SpawnLocation</span>
                  </button>
                  <span className="text-[10px] text-zinc-500 font-mono">
                    {spawnPoint.x},{spawnPoint.y},{spawnPoint.z}
                  </span>
                </div>
              )}

              {/* Loose Scripts in Workspace (including main index.js / index.ts) */}
              <div className="space-y-0.5">
                {scripts
                  .filter((s) => {
                    if (s.folderId) return false;
                    if (s.parentScriptId && scriptIds.has(s.parentScriptId)) return false;
                    return scriptOrDescendantMatchesFilter(s);
                  })
                  .map((s) => renderScriptRow(s, 0))}
              </div>

              {/* Folders & Scripts */}
              <div className="space-y-0.5">
                {folders.map((folder) => {
                  const isFolderOpen = openFoldersState[folder.id] ?? true;
                  const folderMatches = folder.name.toLowerCase().includes(normalizedFilter);
                  const folderScripts = scripts.filter((s) => {
                    if (s.folderId !== folder.id) return false;
                    if (s.parentScriptId && scriptIds.has(s.parentScriptId)) return false;
                    if (!normalizedFilter || folderMatches) return true;
                    return scriptOrDescendantMatchesFilter(s);
                  });

                  if (
                    normalizedFilter &&
                    !folderMatches &&
                    folderScripts.length === 0
                  ) {
                    return null;
                  }

                  return (
                    <div key={folder.id} className="space-y-0.5">
                      <div className="flex items-center justify-between px-1.5 py-0.5 hover:bg-[#202024] rounded group">
                        <button
                          onClick={() => toggleFolder(folder.id)}
                          className="flex items-center gap-1.5 text-zinc-200 font-medium truncate text-left flex-1"
                        >
                          {isFolderOpen ? (
                            <ChevronDown className="w-3 h-3 text-zinc-400 shrink-0" />
                          ) : (
                            <ChevronRight className="w-3 h-3 text-zinc-400 shrink-0" />
                          )}
                          <Folder className="w-3.5 h-3.5 text-amber-400 fill-amber-400/25 shrink-0" />
                          <span className="truncate">{folder.name}</span>
                        </button>

                        <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              openAddMenuAtButton(e.currentTarget, folder.id);
                            }}
                            className="p-0.5 hover:text-[#38bdf8] text-zinc-400"
                            title={`Add item inside ${folder.name}`}
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                          <button
                            onClick={() => onDeleteFolder(folder.id)}
                            className="p-0.5 hover:text-rose-400 text-zinc-400"
                            title="Delete folder"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      </div>

                      {isFolderOpen && (
                        <div className="pl-4 space-y-0.5">
                          {folderScripts.map((s) => renderScriptRow(s, 0))}
                          {folderScripts.length === 0 && !normalizedFilter && (
                            <div className="px-2 py-0.5 text-zinc-500 italic text-[10px]">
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
                  className="w-full flex items-center justify-between px-1.5 py-0.5 hover:bg-[#202024] rounded text-zinc-200"
                >
                  <div className="flex items-center gap-1.5">
                    {openBlocks ? (
                      <ChevronDown className="w-3 h-3 text-zinc-400" />
                    ) : (
                      <ChevronRight className="w-3 h-3 text-zinc-400" />
                    )}
                    <Box className="w-3.5 h-3.5 text-[#38bdf8]" />
                    <span>Blocks</span>
                  </div>
                  <span className="text-[10px] text-zinc-400 font-mono pr-1">
                    {voxels.size}
                  </span>
                </button>

                {openBlocks && (
                  <div className="pl-4 space-y-0.5 mt-0.5">
                    {sortedBlockEntries.length === 0 ? (
                      <div className="px-2 py-0.5 text-zinc-500 italic text-[11px]">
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
                                ? 'bg-[#0284c7] text-white'
                                : 'hover:bg-[#202024] text-zinc-200'
                            }`}
                            title={`Select ${def.name}`}
                          >
                            <div className="flex items-center gap-1.5 truncate">
                              <div className="w-3.5 h-3.5 rounded-xs overflow-hidden bg-zinc-800 border border-zinc-700 shrink-0">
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
                                isSelected ? 'text-white/90' : 'text-zinc-400'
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
            className="w-full flex items-center gap-1.5 px-1.5 py-0.5 hover:bg-[#202024] rounded text-zinc-200 text-left font-medium"
          >
            {openLighting ? (
              <ChevronDown className="w-3.5 h-3.5 text-zinc-400" />
            ) : (
              <ChevronRight className="w-3.5 h-3.5 text-zinc-400" />
            )}
            <Sun className="w-3.5 h-3.5 text-amber-400" />
            <span>Lighting</span>
          </button>

          {openLighting && (
            <div className="pl-6 space-y-1 py-1 text-[11px] text-zinc-400">
              <div className="flex items-center justify-between pr-2">
                <span>Sky Preset</span>
                <span className="capitalize text-zinc-200 font-mono">{skyPreset}</span>
              </div>
              <div className="flex items-center justify-between pr-2">
                <span>Shadows</span>
                <span className="text-emerald-400 font-mono">Enabled</span>
              </div>
            </div>
          )}
        </div>

        {/* World Info */}
        <div>
          <button
            onClick={() => setOpenWorldInfo(!openWorldInfo)}
            className="w-full flex items-center gap-1.5 px-1.5 py-0.5 hover:bg-[#202024] rounded text-zinc-200 text-left font-medium"
          >
            {openWorldInfo ? (
              <ChevronDown className="w-3.5 h-3.5 text-zinc-400" />
            ) : (
              <ChevronRight className="w-3.5 h-3.5 text-zinc-400" />
            )}
            <Info className="w-3.5 h-3.5 text-[#38bdf8]" />
            <span>WorldInfo</span>
          </button>

          {openWorldInfo && (
            <div className="pl-6 space-y-1 py-1 text-[11px] text-zinc-400">
              <div className="flex items-center justify-between pr-2">
                <span>Size</span>
                <span className="text-zinc-200 font-mono">
                  {worldDimensions.width}×{worldDimensions.height}×{worldDimensions.depth}
                </span>
              </div>
              <div className="flex items-center justify-between pr-2">
                <span>Voxels</span>
                <span className="text-zinc-200 font-mono">{voxels.size}</span>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Compact Spawn Focus Footer */}
      <div className="px-2.5 py-1 border-t border-[#27272a] bg-[#18181b] flex items-center justify-between text-[10px] text-zinc-400 shrink-0">
        <span>
          Spawn:{' '}
          <span className="font-mono text-zinc-200">
            {spawnPoint.x}, {spawnPoint.y}, {spawnPoint.z}
          </span>
        </span>
        <button
          onClick={() => onFocusCoordinates(spawnPoint)}
          className="text-[#38bdf8] hover:underline flex items-center gap-1 font-medium"
        >
          <Crosshair className="w-3 h-3" />
          <span>Focus</span>
        </button>
      </div>
    </div>
  );
};
