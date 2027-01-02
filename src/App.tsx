import React, { useState, useEffect, useRef, useCallback, Suspense, lazy } from 'react';
import {
  VoxelMap,
  VoxelData,
  VoxelPosition,
  ToolType,
  CameraMode,
  SkyPreset,
  HistoryStep,
  PrefabItem,
  StudioFolder,
  StudioScript,
} from './types/bloxd';
import { BLOXD_PREFABS } from './data/prefabs';
import {
  BLANK_BASEPLATE_SCRIPTS,
  INITIAL_FOLDERS,
  INITIAL_SCRIPTS,
} from './data/starterScripts';
import { getTemplateScriptsAndFolders } from './data/templateScripts';
import { makeCoordKey, parseCoordKey } from './utils/schematicUtils';
import { parseBxExport } from './utils/bxFormat';
import {
  ConvertedModelResult,
  LoadedExternalModel,
  isExternalModelFileName,
  loadExternalModelFile,
} from './utils/modelImporter';

import { TopRibbon, RibbonTabType } from './components/studio/TopRibbon';
import { StudioHomePage } from './components/studio/StudioHomePage';
import { DownloadPage } from './components/download/DownloadPage';
import { RobloxToBloxdPage } from './components/roblox/RobloxToBloxdPage';
import type { RobloxToBloxdResult } from './utils/robloxToBloxd';
import { isDesktopApp } from './utils/environment';
import { AccountModal } from './components/studio/AccountModal';
import { ModelImportModal, ModelPlaceMode } from './components/studio/ModelImportModal';
import { Viewport3D } from './components/studio/Viewport3D';
import { PaletteBar } from './components/studio/PaletteBar';
import { ExplorerPanel, ExplorerAddScriptOptions } from './components/studio/ExplorerPanel';
import { PropertiesPanel } from './components/studio/PropertiesPanel';
import { type ExportModalTab } from './components/studio/ExportModal';
import { type DesktopPlatformKey } from './components/studio/DesktopDownloadModal';
import type { ScriptEditorController } from './components/studio/ScriptEditorPane';
import {
  BloxdNodeModuleFilePath,
  getBloxdNodeModuleContent,
  loadBloxdNodeModuleTypes,
} from './utils/monacoSetup';

const ScriptEditorPane = lazy(() =>
  import('./components/studio/ScriptEditorPane').then((m) => ({ default: m.ScriptEditorPane }))
);
const AIAssistantPanel = lazy(() =>
  import('./components/studio/AIAssistantPanel').then((m) => ({ default: m.AIAssistantPanel }))
);
const LazyToolboxModal = lazy(() =>
  import('./components/studio/ToolboxModal').then((m) => ({ default: m.ToolboxModal }))
);
const ExportModal = lazy(() =>
  import('./components/studio/ExportModal').then((m) => ({ default: m.ExportModal }))
);
const CommunityModal = lazy(() =>
  import('./components/studio/CommunityModal').then((m) => ({ default: m.CommunityModal }))
);
const WorldSettingsModal = lazy(() =>
  import('./components/studio/WorldSettingsModal').then((m) => ({ default: m.WorldSettingsModal }))
);
const TexturePackModal = lazy(() =>
  import('./components/studio/TexturePackModal').then((m) => ({ default: m.TexturePackModal }))
);
const DesktopDownloadModal = lazy(() =>
  import('./components/studio/DesktopDownloadModal').then((m) => ({
    default: m.DesktopDownloadModal,
  }))
);
import { getActiveTexturePackLabel, preloadAllBloxdyTextures } from './utils/bloxdyTextures';
import { type ShaderPackConfig } from './utils/packImporter';
import {
  RecentPlaceSummary,
  deleteRecentPlace,
  loadRecentPlacePayload,
  loadRecentPlaces,
  saveRecentPlace,
} from './utils/recentPlaces';
import {
  BloxdAccount,
  clearStoredBloxdAccount,
  loadStoredBloxdAccount,
  saveStoredBloxdAccount,
} from './utils/bloxdAccount';
import { ScriptChatMessage, runScriptOnPlace1 } from './utils/bloxdScriptRuntime';
import { AssistantErrorEntry } from './utils/assistantHelpers';
import { Box, X } from 'lucide-react';
import bloxdAiLogo from './assets/images/bloxd_ai_logo_1798822175496.jpg';

export default function App() {
  // Bloxd.io Account (verified directly by username lookup — no Google sign-in)
  const [account, setAccount] = useState<BloxdAccount | null>(() => loadStoredBloxdAccount());
  const [isAccountOpen, setIsAccountOpen] = useState(false);

  // Environment detection: the download page is NOT shown inside the native desktop apps
  const isDesktop = isDesktopApp();
  const [isDownloadPageOpen, setIsDownloadPageOpen] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    if (isDesktopApp()) return false;
    return window.location.pathname.startsWith('/download');
  });
  const [isRobloxToBloxdOpen, setIsRobloxToBloxdOpen] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.location.pathname.toLowerCase().startsWith('/robloxtobloxd');
  });

  useEffect(() => {
    if (isDesktop && typeof window !== 'undefined' && window.location.pathname.startsWith('/download')) {
      window.history.replaceState({}, '', '/');
    }
  }, [isDesktop]);

  useEffect(() => {
    const handlePopState = () => {
      const lowerPath = window.location.pathname.toLowerCase();
      setIsRobloxToBloxdOpen(lowerPath.startsWith('/robloxtobloxd'));
      if (isDesktopApp()) {
        setIsDownloadPageOpen(false);
        if (window.location.pathname.startsWith('/download')) {
          window.history.replaceState({}, '', '/');
        }
      } else {
        setIsDownloadPageOpen(window.location.pathname.startsWith('/download'));
      }
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  // Start Page (Roblox Studio-style homepage) & Local Recent Places
  const [showHomePage, setShowHomePage] = useState(true);
  const [hasActiveSession, setHasActiveSession] = useState(false);
  const [currentPlaceId, setCurrentPlaceId] = useState<string>(() => `place_${Date.now()}`);
  const [currentTemplateId, setCurrentTemplateId] = useState<string | undefined>(undefined);
  const [recentPlaces, setRecentPlaces] = useState<RecentPlaceSummary[]>(() => loadRecentPlaces());
  // World State (starts with an empty Your Bloxd World; load prefabs via Toolbox or ask AI with blueprints)
  const [worldName, setWorldName] = useState('Your Bloxd World');
  const [voxels, setVoxels] = useState<VoxelMap>(() => new Map());

  const [spawnPoint, setSpawnPoint] = useState<VoxelPosition>({ x: 0, y: 1, z: 0 });
  const [skyPreset, setSkyPreset] = useState<SkyPreset>('day');
  const [gridSize, setGridSize] = useState(32);
  const [showGrid, setShowGrid] = useState(true);

  // Folders & Scripts State
  const [folders, setFolders] = useState<StudioFolder[]>(INITIAL_FOLDERS);
  const [scripts, setScripts] = useState<StudioScript[]>(INITIAL_SCRIPTS);

  // Document Tabs (Place1 + open Script tabs like Roblox Studio)
  const [openScriptIds, setOpenScriptIds] = useState<string[]>([]);
  const [activeDocumentTab, setActiveDocumentTab] = useState<'place' | string>('place');
  const [ribbonTab, setRibbonTab] = useState<RibbonTabType>('home');
  const scriptEditorControllerRef = useRef<ScriptEditorController | null>(null);

  // Studio Tools & Palette
  const [activeTool, setActiveTool] = useState<ToolType>('pencil');
  const [activeBlockId, setActiveBlockId] = useState<string>('stone_brick');
  const [hotbar, setHotbar] = useState<string[]>([
    'grass_block',
    'stone_brick',
    'maple_log',
    'maple_planks',
    'glass',
    'dim_lamp_on',
    'jump_pad',
    'checkpoint',
    'water',
  ]);

  // Parameters
  const [sphereRadius, setSphereRadius] = useState<number>(4);
  const [wallHeight, setWallHeight] = useState<number>(3);

  // Studio Dock Panels (stacked on right like Roblox Studio)
  const [showExplorer, setShowExplorer] = useState(true);
  const [showProperties, setShowProperties] = useState(true);
  const [cameraMode, setCameraMode] = useState<CameraMode>('orbit');

  // Play Mode
  const [isPlaying, setIsPlaying] = useState(false);

  // Hover Inspector state
  const [hoverCoord, setHoverCoord] = useState<VoxelPosition | null>(null);
  const [hoverBlockId, setHoverBlockId] = useState<string | null>(null);

  // Undo / Redo History
  const [history, setHistory] = useState<HistoryStep[]>([]);
  const [historyIndex, setHistoryIndex] = useState(-1);

  // Modals & AI Panel
  const [isPrefabsOpen, setIsPrefabsOpen] = useState(false);
  const [isExportOpen, setIsExportOpen] = useState(false);
  const [exportInitialTab, setExportInitialTab] = useState<ExportModalTab>('bx');
  const [isCommunityOpen, setIsCommunityOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isAssistantOpen, setIsAssistantOpen] = useState(false);
  const [hasOpenedAssistant, setHasOpenedAssistant] = useState(false);
  const [isTexturePackOpen, setIsTexturePackOpen] = useState(false);
  const [isDesktopDownloadOpen, setIsDesktopDownloadOpen] = useState(false);
  const [downloadPlatform, setDownloadPlatform] = useState<DesktopPlatformKey>('windows');
  const [texturePackVersion, setTexturePackVersion] = useState(0);
  const [shaderPack, setShaderPack] = useState<ShaderPackConfig | null>(null);
  const [pendingModel, setPendingModel] = useState<LoadedExternalModel | null>(null);
  const [isDraggingModel, setIsDraggingModel] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [runtimeErrors, setRuntimeErrors] = useState<AssistantErrorEntry[]>([]);

  const handleRuntimeLog = useCallback((msg: ScriptChatMessage) => {
    if (msg.type === 'error') {
      setRuntimeErrors((prev) => [
        ...prev.slice(-9),
        { text: msg.text, timestamp: msg.timestamp },
      ]);
    }
  }, []);

  // File Input Ref for .bx / .bloxdschem loading
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Active Script object (when a script document tab is open and selected)
  const NODE_MOD_TAB_PREFIX = 'node_modules::';
  const [openNodeModulePaths, setOpenNodeModulePaths] = useState<BloxdNodeModuleFilePath[]>([]);
  const [nodeModuleContents, setNodeModuleContents] = useState<Record<string, string>>({});

  const activeNodeModulePath: BloxdNodeModuleFilePath | null =
    typeof activeDocumentTab === 'string' && activeDocumentTab.startsWith(NODE_MOD_TAB_PREFIX)
      ? (activeDocumentTab.slice(NODE_MOD_TAB_PREFIX.length) as BloxdNodeModuleFilePath)
      : null;

  const activeScript =
    activeDocumentTab !== 'place' && !activeNodeModulePath
      ? scripts.find((s) => s.id === activeDocumentTab) || null
      : null;

  const activeNodeModuleScript: StudioScript | null = activeNodeModulePath
    ? {
        id: `${NODE_MOD_TAB_PREFIX}${activeNodeModulePath}`,
        name: activeNodeModulePath,
        code:
          nodeModuleContents[activeNodeModulePath] ??
          getBloxdNodeModuleContent(activeNodeModulePath) ??
          `// Loading ${activeNodeModulePath}...`,
        enabled: false,
        folderId: null,
        language: activeNodeModulePath.endsWith('.json') ? 'javascript' : 'typescript',
        kind: 'script',
      }
    : null;

  useEffect(() => {
    if (isAssistantOpen) {
      setHasOpenedAssistant(true);
    }
  }, [isAssistantOpen]);

  // Preload starter textures and Bloxd node_modules typings on initial mount
  useEffect(() => {
    preloadAllBloxdyTextures();
    void loadBloxdNodeModuleTypes();
  }, []);

  // Bloxd.io Account Sign-In / Sign-Out handlers
  const handleBloxdSignIn = useCallback((nextAccount: BloxdAccount) => {
    saveStoredBloxdAccount(nextAccount);
    setAccount(nextAccount);
    setStatusMessage(`Signed in as ${nextAccount.username}`);
    setTimeout(() => setStatusMessage(null), 3500);
  }, []);

  const handleBloxdSignOut = useCallback(() => {
    clearStoredBloxdAccount();
    setAccount(null);
    setStatusMessage('Signed out');
    setTimeout(() => setStatusMessage(null), 3000);
  }, []);

  // Folder Operations
  const handleAddFolder = useCallback((name: string) => {
    const newFolder: StudioFolder = {
      id: `folder_${Date.now()}`,
      name,
      isOpen: true,
    };
    setFolders((prev) => [...prev, newFolder]);
  }, []);

  const handleDeleteFolder = useCallback((folderId: string) => {
    setFolders((prev) => prev.filter((f) => f.id !== folderId));
    setScripts((prev) =>
      prev.map((s) => (s.folderId === folderId ? { ...s, folderId: null } : s))
    );
  }, []);

  // Script Operations (never append .js / .ts in Studio UI)
  const handleAddScript = useCallback(
    (name: string, folderId?: string | null, optsOrCode?: string | ExplorerAddScriptOptions) => {
      const opts: ExplorerAddScriptOptions =
        typeof optsOrCode === 'string' ? { code: optsOrCode } : optsOrCode || {};
      const cleanName = name.trim().replace(/\.(js|ts)$/i, '') || 'Script';
      const defaultCode =
        opts.code ||
        (opts.language === 'typescript'
          ? `// ${cleanName} (TypeScript)\nonBlockStandStart = (playerId: PlayerId, x: number, y: number, z: number, blockName: BlockName) => {\n  // Official Bloxd.io typed world code\n};\n`
          : `// ${cleanName}\nonBlockStandStart = (playerId, x, y, z, blockName) => {\n  // Custom Bloxd.io game logic\n};\n`);
      const newScript: StudioScript = {
        id: `script_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
        name: cleanName,
        code: defaultCode,
        enabled: true,
        folderId: folderId ?? null,
        parentScriptId: opts.parentScriptId ?? null,
        language: opts.language || 'javascript',
        kind: opts.kind || (cleanName.toLowerCase() === 'index' ? 'index' : 'script'),
        description: opts.description,
        shopItem: opts.shopItem,
      };
      setScripts((prev) => [...prev, newScript]);
      setOpenScriptIds((prev) => (prev.includes(newScript.id) ? prev : [...prev, newScript.id]));
      setActiveDocumentTab(newScript.id);
      setRibbonTab('script');
    },
    []
  );

  const handleOpenNodeModule = useCallback(async (relPath: BloxdNodeModuleFilePath) => {
    const tabId = `node_modules::${relPath}`;
    setOpenNodeModulePaths((prev) => (prev.includes(relPath) ? prev : [...prev, relPath]));
    setActiveDocumentTab(tabId);
    setRibbonTab('script');

    let text = getBloxdNodeModuleContent(relPath);
    if (text === null) {
      await loadBloxdNodeModuleTypes();
      text = getBloxdNodeModuleContent(relPath);
    }
    if (text === null) {
      try {
        const res = await fetch(`./bloxd-node-modules/${relPath}`);
        if (res.ok) text = await res.text();
      } catch {
        // Ignore fetch errors
      }
    }
    if (text !== null) {
      setNodeModuleContents((prev) => ({ ...prev, [relPath]: text! }));
    }
  }, []);

  const handleCloseNodeModuleTab = useCallback(
    (relPath: BloxdNodeModuleFilePath) => {
      const tabId = `node_modules::${relPath}`;
      setOpenNodeModulePaths((prev) => {
        const next = prev.filter((p) => p !== relPath);
        if (activeDocumentTab === tabId) {
          if (next.length > 0) {
            setActiveDocumentTab(`node_modules::${next[next.length - 1]}`);
          } else if (openScriptIds.length > 0) {
            setActiveDocumentTab(openScriptIds[openScriptIds.length - 1]);
          } else {
            setActiveDocumentTab('place');
            setRibbonTab('home');
          }
        }
        return next;
      });
    },
    [activeDocumentTab, openScriptIds]
  );

  const handleSelectScript = useCallback((script: StudioScript) => {
    setOpenScriptIds((prev) => (prev.includes(script.id) ? prev : [...prev, script.id]));
    setActiveDocumentTab(script.id);
    setRibbonTab('script');
  }, []);

  const handleCloseScriptTab = useCallback(
    (scriptId: string) => {
      setOpenScriptIds((prev) => {
        const next = prev.filter((id) => id !== scriptId);
        if (activeDocumentTab === scriptId) {
          if (next.length > 0) {
            setActiveDocumentTab(next[next.length - 1]);
            setRibbonTab('script');
          } else if (openNodeModulePaths.length > 0) {
            setActiveDocumentTab(`node_modules::${openNodeModulePaths[openNodeModulePaths.length - 1]}`);
            setRibbonTab('script');
          } else {
            setActiveDocumentTab('place');
            setRibbonTab('home');
          }
        }
        return next;
      });
    },
    [activeDocumentTab, openNodeModulePaths]
  );

  const handleSwitchToPlace = useCallback(() => {
    setActiveDocumentTab('place');
    if (ribbonTab === 'script') {
      setRibbonTab('home');
    }
  }, [ribbonTab]);

  const handleUpdateScript = useCallback((updated: StudioScript) => {
    const isMain = updated.kind === 'index' || /^index(\.(js|ts))?$/i.test(updated.name.trim());
    const ext = updated.language === 'typescript' ? '.ts' : '.js';
    const baseName = updated.name.replace(/\.(js|ts)$/i, '');
    const cleanUpdated = {
      ...updated,
      name: isMain ? `${baseName || 'index'}${ext}` : baseName,
    };
    setScripts((prev) => prev.map((s) => (s.id === cleanUpdated.id ? cleanUpdated : s)));
  }, []);

  const handleChangeScriptCode = useCallback((scriptId: string, newCode: string) => {
    setScripts((prev) => prev.map((s) => (s.id === scriptId ? { ...s, code: newCode } : s)));
  }, []);

  const handleDeleteScript = useCallback(
    (id: string) => {
      let didDelete = false;
      setScripts((prev) => {
        const target = prev.find((s) => s.id === id);
        if (!target) return prev;
        const isMain =
          target.kind === 'index' || /^index(\.(js|ts))?$/i.test(target.name.trim());
        if (isMain) return prev;
        didDelete = true;
        const fallbackParent = target.parentScriptId ?? null;
        return prev
          .filter((s) => s.id !== id)
          .map((s) =>
            s.parentScriptId === id ? { ...s, parentScriptId: fallbackParent } : s
          );
      });
      if (didDelete) {
        handleCloseScriptTab(id);
      }
    },
    [handleCloseScriptTab]
  );

  const handleMonetiseInsert = useCallback(
    (code: string, suggestedScriptName: string, replace = false, kind?: StudioScript['kind']) => {
      if (activeScript && scriptEditorControllerRef.current) {
        if (replace) {
          scriptEditorControllerRef.current.insertTemplate(code);
        } else {
          scriptEditorControllerRef.current.insertSnippet(code);
        }
        setActiveDocumentTab(activeScript.id);
        return;
      }
      handleAddScript(suggestedScriptName, folders[0]?.id ?? null, { code, kind });
      setStatusMessage(`Created ${suggestedScriptName} script`);
      setTimeout(() => setStatusMessage(null), 3500);
    },
    [activeScript, folders, handleAddScript]
  );

  const handleToggleScript = useCallback((id: string) => {
    setScripts((prev) =>
      prev.map((s) => (s.id === id ? { ...s, enabled: !s.enabled } : s))
    );
  }, []);

  // Apply Voxel Modifications with History Record
  const handleModifyVoxels = useCallback(
    (
      toAdd: Map<string, { blockId: string }>,
      toRemove: Map<string, { blockId: string }>,
      description: string
    ) => {
      setVoxels((prev) => {
        const next = new Map(prev);
        const recordedRemoved = new Map<string, VoxelData>();
        const recordedAdded = new Map<string, VoxelData>();

        for (const [key] of toRemove) {
          if (next.has(key)) {
            recordedRemoved.set(key, next.get(key)!);
            next.delete(key);
          }
        }

        for (const [key, data] of toAdd) {
          if (next.has(key)) {
            recordedRemoved.set(key, next.get(key)!);
          }
          next.set(key, data);
          recordedAdded.set(key, data);
        }

        setHistory((currHist) => {
          const truncated = currHist.slice(0, historyIndex + 1);
          return [
            ...truncated,
            {
              description,
              added: recordedAdded,
              removed: recordedRemoved,
            },
          ];
        });
        setHistoryIndex((idx) => idx + 1);

        return next;
      });
    },
    [historyIndex]
  );

  // Apply Voxel Actions from AI Assistant
  const handleApplyAIActions = useCallback(
    (
      actions: Array<{ type: string; x: number; y: number; z: number; blockId?: string }>,
      description: string
    ) => {
      const toAdd = new Map<string, { blockId: string }>();
      const toRemove = new Map<string, { blockId: string }>();

      for (const action of actions) {
        const key = makeCoordKey(action.x, action.y, action.z);
        if (action.type === 'remove') {
          toRemove.set(key, { blockId: 'air' });
        } else {
          toAdd.set(key, { blockId: action.blockId || activeBlockId });
        }
      }

      handleModifyVoxels(toAdd, toRemove, description);
    },
    [activeBlockId, handleModifyVoxels]
  );

  // Execute the active script's official Bloxd.io world API calls directly on Place1
  const handleRunScriptOnPlace1 = useCallback(() => {
    if (!activeScript) return;
    const result = runScriptOnPlace1(activeScript, voxels, spawnPoint);
    for (const log of result.logs) {
      handleRuntimeLog(log);
    }
    if (result.error) {
      setStatusMessage(`Script error: ${result.error}`);
      setTimeout(() => setStatusMessage(null), 5000);
      return;
    }
    if (result.added.size > 0 || result.removed.size > 0) {
      const cleanName = activeScript.name.replace(/\.(js|ts)$/i, '');
      handleModifyVoxels(result.added, result.removed, `Run script: ${cleanName}`);
      setActiveDocumentTab('place');
      setStatusMessage(
        `${cleanName} updated ${worldName} (${result.added.size} placed, ${result.removed.size} removed)`
      );
    } else {
      setStatusMessage(
        `${activeScript.name.replace(/\.(js|ts)$/i, '')} ran on ${worldName} (no top-level block changes)`
      );
    }
    setTimeout(() => setStatusMessage(null), 4500);
  }, [activeScript, voxels, spawnPoint, worldName, handleModifyVoxels, handleRuntimeLog]);

  // Undo Handler
  const handleUndo = useCallback(() => {
    if (historyIndex < 0) return;
    const step = history[historyIndex];

    setVoxels((prev) => {
      const next = new Map(prev);
      for (const [key] of step.added) {
        next.delete(key);
      }
      for (const [key, data] of step.removed) {
        next.set(key, data);
      }
      return next;
    });

    setHistoryIndex((idx) => idx - 1);
  }, [history, historyIndex]);

  // Redo Handler
  const handleRedo = useCallback(() => {
    if (historyIndex >= history.length - 1) return;
    const step = history[historyIndex + 1];

    setVoxels((prev) => {
      const next = new Map(prev);
      for (const [key] of step.removed) {
        next.delete(key);
      }
      for (const [key, data] of step.added) {
        next.set(key, data);
      }
      return next;
    });

    setHistoryIndex((idx) => idx + 1);
  }, [history, historyIndex]);

  // Global Keyboard Shortcuts (Ctrl+Z, Ctrl+Y, 1-9 Hotbar)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (
        document.activeElement?.tagName === 'INPUT' ||
        document.activeElement?.tagName === 'TEXTAREA' ||
        document.activeElement?.tagName === 'SELECT' ||
        Boolean(document.activeElement?.closest('.monaco-editor'))
      ) {
        return;
      }

      if (e.ctrlKey || e.metaKey) {
        if (e.key === 'z') {
          e.preventDefault();
          if (e.shiftKey) {
            handleRedo();
          } else {
            handleUndo();
          }
        } else if (e.key === 'y') {
          e.preventDefault();
          handleRedo();
        }
      } else {
        const keyNum = parseInt(e.key, 10);
        if (!isNaN(keyNum) && keyNum >= 1 && keyNum <= 9) {
          const selected = hotbar[keyNum - 1];
          if (selected) {
            setActiveBlockId(selected);
          }
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleUndo, handleRedo, hotbar]);

  // Load Prefab Item
  const handleInsertPrefab = (prefab: PrefabItem) => {
    const toAdd = new Map<string, { blockId: string }>();
    for (const v of prefab.voxels) {
      toAdd.set(makeCoordKey(v.x, v.y, v.z), { blockId: v.blockId });
    }
    handleModifyVoxels(toAdd, new Map(), `Insert Prefab: ${prefab.name}`);
    setWorldName(prefab.name);
    setActiveDocumentTab('place');
    setRibbonTab('home');
  };

  // Load Community World
  const handleLoadCommunityWorld = (name: string, loadedVoxels: VoxelMap) => {
    setVoxels(loadedVoxels);
    setWorldName(name);
    setHistory([]);
    setHistoryIndex(-1);
    setCurrentPlaceId(`place_${Date.now()}`);
    setCurrentTemplateId(undefined);
    setHasActiveSession(true);
    setShowHomePage(false);
    setActiveDocumentTab('place');
    setRibbonTab('home');
  };

  // Open any supported 3D model file in the live Convert-to-Blocks modal
  const openExternalModelFile = useCallback(async (file: File) => {
    try {
      setStatusMessage(`Loading 3D model ${file.name}...`);
      const handle = await loadExternalModelFile(file);
      setPendingModel((prev) => {
        prev?.dispose();
        return handle;
      });
      setStatusMessage(null);
    } catch (err: any) {
      setStatusMessage(`Import failed: ${err?.message || 'Unable to parse 3D model file'}`);
      setTimeout(() => setStatusMessage(null), 6000);
    }
  }, []);

  const handleCloseModelImport = useCallback(() => {
    setPendingModel((prev) => {
      prev?.dispose();
      return null;
    });
  }, []);

  const handleConfirmModelImport = useCallback(
    (result: ConvertedModelResult, placeMode: ModelPlaceMode) => {
      if (placeMode === 'replace') {
        setVoxels(new Map(result.voxels));
        setWorldName(result.name);
        setHistory([]);
        setHistoryIndex(-1);
        setCurrentPlaceId(`place_${Date.now()}`);
        setCurrentTemplateId(undefined);
      } else {
        const toAdd = new Map<string, { blockId: string }>();
        for (const [key, data] of result.voxels) {
          const { x, y, z } = parseCoordKey(key);
          toAdd.set(
            makeCoordKey(x + spawnPoint.x, y + Math.max(0, spawnPoint.y - 1), z + spawnPoint.z),
            data
          );
        }
        handleModifyVoxels(toAdd, new Map(), `Convert 3D model: ${result.name}`);
      }
      setHasActiveSession(true);
      setShowHomePage(false);
      setActiveDocumentTab('place');
      setRibbonTab('home');
      setPendingModel((prev) => {
        prev?.dispose();
        return null;
      });
      setStatusMessage(
        `Converted ${result.name}${result.formatLabel} to ${result.voxels.size.toLocaleString()} blocks`
      );
      setTimeout(() => setStatusMessage(null), 4500);
    },
    [spawnPoint, handleModifyVoxels]
  );

  // Import .bx, .bloxdschem, .glb, .gltf, .obj, .stl, .ply, .fbx, or .rblx/.rbxlx/.rbxl file
  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';

    if (isExternalModelFileName(file.name)) {
      await openExternalModelFile(file);
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const content = event.target?.result as string;
        const {
          bx,
          voxels: loadedVoxels,
          folders: loadedFolders,
          scripts: loadedScripts,
          sourceFormat,
        } = parseBxExport(content);

        setVoxels(loadedVoxels);
        setWorldName(bx.name);
        setSpawnPoint(bx.spawnPoint);
        setSkyPreset(bx.environment.skyPreset);
        if (sourceFormat === 'bx' || loadedFolders.length > 0) {
          setFolders(loadedFolders);
        }
        if (sourceFormat === 'bx' || loadedScripts.length > 0) {
          const cleanScripts = loadedScripts.map((sc) => {
            const isMain = sc.kind === 'index' || /^index(\.(js|ts))?$/i.test(sc.name.trim());
            const ext = sc.language === 'typescript' ? '.ts' : '.js';
            const base = sc.name.replace(/\.(js|ts)$/i, '');
            return {
              ...sc,
              name: isMain ? `${base || 'index'}${ext}` : base,
            };
          });
          setScripts(cleanScripts);
          setOpenScriptIds([]);
          setActiveDocumentTab('place');
          if (ribbonTab === 'script') setRibbonTab('home');
        }
        setHistory([]);
        setHistoryIndex(-1);
        setCurrentPlaceId(`place_${Date.now()}`);
        setCurrentTemplateId(undefined);
        setHasActiveSession(true);
        setShowHomePage(false);
        const loadedExt = sourceFormat === 'bx' ? '.bx' : '.bloxdschem';
        setStatusMessage(`Loaded ${bx.name}${loadedExt}`);
        setTimeout(() => setStatusMessage(null), 4000);
      } catch (err: any) {
        setStatusMessage(`Failed to parse file: ${err.message}`);
        setTimeout(() => setStatusMessage(null), 5000);
      }
    };
    reader.readAsText(file);
  };

  // Persist current world into local Recent Places
  const persistCurrentPlace = useCallback(
    (overrideId?: string) => {
      const idToSave = overrideId || currentPlaceId;
      const updated = saveRecentPlace({
        id: idToSave,
        name: worldName,
        voxels,
        spawnPoint,
        skyPreset,
        folders,
        scripts,
        templateId: currentTemplateId,
      });
      setRecentPlaces(updated);
    },
    [currentPlaceId, worldName, voxels, spawnPoint, skyPreset, folders, scripts, currentTemplateId]
  );

  // Clear or New World (Blank Baseplate — only index.js, no extra folders or scripts)
  const handleNewWorld = () => {
    const newId = `place_${Date.now()}`;
    setVoxels(new Map());
    setWorldName('Your Bloxd World');
    setSpawnPoint({ x: 0, y: 1, z: 0 });
    setSkyPreset('day');
    setFolders([]);
    setScripts(BLANK_BASEPLATE_SCRIPTS);
    setOpenScriptIds([]);
    setHistory([]);
    setHistoryIndex(-1);
    setCurrentPlaceId(newId);
    setCurrentTemplateId(undefined);
    setHasActiveSession(true);
    setShowHomePage(false);
    setActiveDocumentTab('place');
    setRibbonTab('home');
  };

  // Launch a template from the Studio Homepage
  const handleOpenTemplateFromHome = (prefab: PrefabItem) => {
    const map: VoxelMap = new Map();
    for (const v of prefab.voxels) {
      map.set(makeCoordKey(v.x, v.y, v.z), { blockId: v.blockId });
    }
    const newId = `place_${Date.now()}`;
    const nextSky: SkyPreset =
      prefab.id === 'cyber_arena'
        ? 'night'
        : prefab.id === 'medieval_watchtower'
        ? 'sunset'
        : prefab.id === 'cozy_cottage'
        ? 'autumn'
        : 'day';
    const nextSpawn: VoxelPosition =
      prefab.id === 'cyber_arena'
        ? { x: 0, y: 3, z: -5 }
        : prefab.id === 'medieval_watchtower'
        ? { x: 0, y: 2, z: 4 }
        : { x: 0, y: 1, z: 0 };
    const { folders: templateFolders, scripts: templateScripts } = getTemplateScriptsAndFolders(
      prefab.id
    );

    setVoxels(map);
    setWorldName(prefab.name);
    setSpawnPoint(nextSpawn);
    setSkyPreset(nextSky);
    setFolders(templateFolders);
    setScripts(templateScripts);
    setOpenScriptIds([]);
    setHistory([]);
    setHistoryIndex(-1);
    setCurrentPlaceId(newId);
    setCurrentTemplateId(prefab.id);
    setHasActiveSession(true);
    setShowHomePage(false);
    setActiveDocumentTab('place');
    setRibbonTab('home');

    const updated = saveRecentPlace({
      id: newId,
      name: prefab.name,
      voxels: map,
      spawnPoint: nextSpawn,
      skyPreset: nextSky,
      folders: templateFolders,
      scripts: templateScripts,
      templateId: prefab.id,
    });
    setRecentPlaces(updated);
  };

  // Open a saved Recent Place
  const handleOpenRecentPlace = (placeId: string) => {
    const localPayload = loadRecentPlacePayload(placeId);
    if (!localPayload) {
      setStatusMessage('Saved place could not be loaded.');
      setTimeout(() => setStatusMessage(null), 4000);
      return;
    }
    const summary = recentPlaces.find((p) => p.id === placeId);
    setVoxels(localPayload.voxels);
    setWorldName(localPayload.bx.name);
    setSpawnPoint(localPayload.bx.spawnPoint);
    setSkyPreset(localPayload.bx.environment.skyPreset);
    setFolders(
      localPayload.scripts.length > 0 ? localPayload.folders : INITIAL_FOLDERS
    );
    setScripts(
      localPayload.scripts.length > 0
        ? localPayload.scripts.map((sc) => {
            const isMain = sc.kind === 'index' || /^index(\.(js|ts))?$/i.test(sc.name.trim());
            const ext = sc.language === 'typescript' ? '.ts' : '.js';
            const base = sc.name.replace(/\.(js|ts)$/i, '');
            return {
              ...sc,
              name: isMain ? `${base || 'index'}${ext}` : base,
            };
          })
        : BLANK_BASEPLATE_SCRIPTS
    );
    setOpenScriptIds([]);
    setHistory([]);
    setHistoryIndex(-1);
    setCurrentPlaceId(placeId);
    setCurrentTemplateId(summary?.templateId);
    setHasActiveSession(true);
    setShowHomePage(false);
    setActiveDocumentTab('place');
    setRibbonTab('home');
  };

  // Delete a saved Recent Place
  const handleDeleteRecentPlace = (placeId: string) => {
    const updated = deleteRecentPlace(placeId);
    setRecentPlaces(updated);
  };

  // Save current place snapshot & return to Homepage
  const handleOpenHome = () => {
    if (hasActiveSession) {
      persistCurrentPlace();
    }
    setIsPlaying(false);
    setShowHomePage(true);
  };

  // Explicit save button on Homepage
  const handleSaveCurrentToRecent = () => {
    persistCurrentPlace();
    setStatusMessage(
      account
        ? `Saved ${worldName} for ${account.username}`
        : `Saved ${worldName} to Recent Experiences`
    );
    setTimeout(() => setStatusMessage(null), 3500);
  };

  // Calculate World Bounding Dimensions
  const worldDimensions = (() => {
    if (voxels.size === 0) return { width: 0, height: 0, depth: 0 };
    let minX = Infinity,
      minY = Infinity,
      minZ = Infinity;
    let maxX = -Infinity,
      maxY = -Infinity,
      maxZ = -Infinity;

    for (const key of voxels.keys()) {
      const [x, y, z] = key.split(',').map(Number);
      minX = Math.min(minX, x);
      minY = Math.min(minY, y);
      minZ = Math.min(minZ, z);
      maxX = Math.max(maxX, x);
      maxY = Math.max(maxY, y);
      maxZ = Math.max(maxZ, z);
    }
    return {
      width: maxX - minX + 1,
      height: maxY - minY + 1,
      depth: maxZ - minZ + 1,
    };
  })();

  const openScripts = openScriptIds
    .map((id) => scripts.find((s) => s.id === id))
    .filter((s): s is StudioScript => Boolean(s));

  // Dedicated /robloxtobloxd Converter Page
  if (isRobloxToBloxdOpen) {
    return (
      <RobloxToBloxdPage
        onOpenStudio={() => {
          if (window.location.pathname.toLowerCase().startsWith('/robloxtobloxd')) {
            window.history.pushState({}, '', '/');
          }
          setIsRobloxToBloxdOpen(false);
        }}
        onImportToStudio={(conv: RobloxToBloxdResult) => {
          const newId = `place_${Date.now()}`;
          setCurrentPlaceId(newId);
          setCurrentTemplateId(undefined);
          setWorldName(conv.gameName);
          setVoxels(new Map(conv.voxels));
          setSpawnPoint(conv.spawnPoint);
          setSkyPreset(conv.skyPreset);
          setFolders(conv.folders);
          setScripts(conv.scripts);
          const indexScript = conv.scripts.find((s) => s.kind === 'index') ?? conv.scripts[0];
          setOpenScriptIds(indexScript ? [indexScript.id] : []);
          setActiveDocumentTab('place');
          setHasActiveSession(true);
          setShowHomePage(false);
          setStatusMessage(
            `Imported ${conv.gameName}: ${conv.stats.voxelCount.toLocaleString()} blocks, ${conv.stats.scriptCount} scripts, ${conv.stats.customAssetCount} custom .glb/.png assets.`
          );
          setTimeout(() => setStatusMessage(null), 5000);
          window.history.pushState({}, '', '/');
          setIsRobloxToBloxdOpen(false);
        }}
      />
    );
  }

  // Dedicated Download Page: ONLY rendered on the web, NOT inside the native desktop apps (.exe, .dmg, Linux)
  if (!isDesktop && isDownloadPageOpen) {
    return (
      <DownloadPage
        onOpenStudio={() => {
          if (window.location.pathname.startsWith('/download')) {
            window.history.pushState({}, '', '/');
          }
          setIsDownloadPageOpen(false);
        }}
      />
    );
  }

  return (
    <div
      className="flex flex-col h-screen w-screen overflow-hidden bg-[#121214] text-[#e2e8f0] font-sans select-none relative"
      onDragOver={(e) => {
        if (e.dataTransfer?.types?.includes('Files')) {
          e.preventDefault();
          if (!isDraggingModel) setIsDraggingModel(true);
        }
      }}
      onDragLeave={(e) => {
        if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
        setIsDraggingModel(false);
      }}
      onDrop={(e) => {
        if (!e.dataTransfer?.files?.length) return;
        e.preventDefault();
        setIsDraggingModel(false);
        const file = e.dataTransfer.files[0];
        if (isExternalModelFileName(file.name)) {
          void openExternalModelFile(file);
        } else {
          setStatusMessage('Drop a .glb, .gltf, .obj, .stl, .ply, .fbx, or .rblx 3D model to convert it to blocks.');
          setTimeout(() => setStatusMessage(null), 4500);
        }
      }}
    >
      {/* Drag-and-drop overlay for 3D model -> blocks */}
      {isDraggingModel && (
        <div className="absolute inset-0 bg-[#0284c7]/25 backdrop-blur-[2px] border-2 border-dashed border-[#38bdf8] flex items-center justify-center z-[60] pointer-events-none">
          <div className="bg-[#18181b]/95 border border-[#38bdf8] rounded-lg px-6 py-4 text-center shadow-2xl">
            <Box className="w-8 h-8 text-[#38bdf8] mx-auto mb-2" />
            <div className="text-sm font-semibold text-white">Drop 3D model to convert to blocks</div>
            <div className="text-xs text-zinc-400 mt-0.5">
              Supports .glb, .gltf, .obj, .stl, .ply, .fbx, .rblx
            </div>
          </div>
        </div>
      )}

      {/* Hidden File Input for .bx, .bloxdschem, .glb, .gltf, .obj, .stl, .ply, .fbx, .rblx Import */}
      <input
        type="file"
        ref={fileInputRef}
        onChange={handleFileChange}
        accept=".bx,.bloxdschem,.json,.glb,.gltf,.obj,.stl,.ply,.fbx,.rblx,.rbxlx,.rbxl"
        className="hidden"
      />

      {/* Roblox Studio-style Homepage OR Active 3D Studio Workspace */}
      {showHomePage ? (
        <StudioHomePage
          activeWorldName={worldName}
          activeBlockCount={voxels.size}
          activeScriptCount={scripts.length}
          hasActiveSession={hasActiveSession}
          recentPlaces={recentPlaces}
          onResumeEditor={() => setShowHomePage(false)}
          onCreateBlankPlace={handleNewWorld}
          onOpenTemplate={handleOpenTemplateFromHome}
          onOpenRecentPlace={handleOpenRecentPlace}
          onDeleteRecentPlace={handleDeleteRecentPlace}
          onSaveCurrentToRecent={handleSaveCurrentToRecent}
          onOpenImport={() => fileInputRef.current?.click()}
          onOpenTexturePack={() => setIsTexturePackOpen(true)}
          onOpenCommunity={() => setIsCommunityOpen(true)}
          onOpenConverter={() => {
            setExportInitialTab('convert');
            setIsExportOpen(true);
          }}
          onOpenDownload={() => {
            window.history.pushState({}, '', '/download');
            setIsDownloadPageOpen(true);
          }}
          onOpenRobloxToBloxd={() => {
            window.history.pushState({}, '', '/robloxtobloxd');
            setIsRobloxToBloxdOpen(true);
          }}
          account={account}
          onOpenAccount={() => setIsAccountOpen(true)}
        />
      ) : (
        <>
          {/* Top Ribbon & Menu Bar */}
          <TopRibbon
            worldName={worldName}
            setWorldName={setWorldName}
            activeTab={ribbonTab}
            setActiveTab={setRibbonTab}
            hasActiveScript={Boolean(activeScript || activeNodeModuleScript)}
            activeTool={activeTool}
            setActiveTool={setActiveTool}
            canUndo={historyIndex >= 0}
            canRedo={historyIndex < history.length - 1}
            onUndo={handleUndo}
            onRedo={handleRedo}
            onOpenHome={handleOpenHome}
            onNewWorld={handleNewWorld}
            onOpenImport={() => fileInputRef.current?.click()}
            onOpenExport={() => {
              setExportInitialTab('bx');
              setIsExportOpen(true);
            }}
        onOpenConverter={() => {
          setExportInitialTab('convert');
          setIsExportOpen(true);
        }}
        onOpenPrefabs={() => setIsPrefabsOpen(true)}
        onOpenCommunity={() => setIsCommunityOpen(true)}
        onOpenSettings={() => setIsSettingsOpen(true)}
        onClearWorld={() => {
          const removed = new Map(voxels);
          handleModifyVoxels(new Map(), removed, 'Clear Baseplate');
        }}
        isPlaying={isPlaying}
        onTogglePlay={() => setIsPlaying(!isPlaying)}
        cameraMode={cameraMode}
        setCameraMode={setCameraMode}
        skyPreset={skyPreset}
        setSkyPreset={setSkyPreset}
        showGrid={showGrid}
        setShowGrid={setShowGrid}
        showExplorer={showExplorer}
        setShowExplorer={setShowExplorer}
        showProperties={showProperties}
        setShowProperties={setShowProperties}
        sphereRadius={sphereRadius}
        setSphereRadius={setSphereRadius}
        onOpenAssistant={() => setIsAssistantOpen((v) => !v)}
        isAssistantOpen={isAssistantOpen}
        onOpenDesktopDownload={(plat = 'windows') => {
          setDownloadPlatform(plat);
          setIsDesktopDownloadOpen(true);
        }}
        onOpenTexturePack={() => setIsTexturePackOpen(true)}
        texturePackName={
          shaderPack
            ? `${getActiveTexturePackLabel()} + ${shaderPack.name}`
            : getActiveTexturePackLabel()
        }
        onScriptFind={() => scriptEditorControllerRef.current?.toggleFind()}
        onScriptFormat={() => scriptEditorControllerRef.current?.formatCode()}
        onScriptToggleComment={() => scriptEditorControllerRef.current?.toggleComment()}
        onScriptInsertTemplate={(code) => scriptEditorControllerRef.current?.insertTemplate(code)}
        onScriptInsertSnippet={(code) => scriptEditorControllerRef.current?.insertSnippet(code)}
        onMonetiseInsert={handleMonetiseInsert}
        onRunScriptOnPlace1={activeScript ? handleRunScriptOnPlace1 : undefined}
        onScriptAskAssistant={() => setIsAssistantOpen(true)}
        onCloseActiveScript={
          activeScript
            ? () => handleCloseScriptTab(activeScript.id)
            : activeNodeModulePath
            ? () => handleCloseNodeModuleTab(activeNodeModulePath)
            : undefined
        }
        bloxdUsername={account?.username || null}
        onOpenAccount={() => setIsAccountOpen(true)}
      />

      {/* Main Studio Workspace: Left Docked Bloxd Studio AI + Center Main Area (Place1 / Script Editor) + Right Stacked Docks */}
      <div className="flex-1 flex overflow-hidden relative">
        {/* Left Dock: Connected Bloxd Studio AI Side Panel or Dock Rail */}
        {!isPlaying && (
          <>
            {!isAssistantOpen && (
              <button
                onClick={() => setIsAssistantOpen(true)}
                className="w-8 h-full shrink-0 bg-[#18191c] hover:bg-[#22242a] border-r border-[#2d2e30] text-zinc-200 flex flex-col items-center justify-start pt-3 gap-2.5 transition-colors group"
                title="Open Bloxd Studio AI Dock"
                aria-label="Open Bloxd Studio AI Dock"
              >
                <img
                  src={bloxdAiLogo}
                  alt="Bloxd Studio AI"
                  referrerPolicy="no-referrer"
                  className="w-5 h-5 rounded object-cover border border-sky-500/40 shadow-xs group-hover:scale-105 transition-transform"
                  draggable={false}
                />
                <span className="text-[11px] font-semibold tracking-wide text-zinc-300 group-hover:text-white [writing-mode:vertical-rl] rotate-180">
                  Bloxd Studio AI
                </span>
              </button>
            )}

            {hasOpenedAssistant && (
              <Suspense
                fallback={
                  isAssistantOpen ? (
                    <aside className="w-[340px] lg:w-[376px] h-full shrink-0 border-r border-[#2d2e30] bg-[#131314] text-zinc-400 text-xs flex items-center justify-center">
                      Loading Bloxd Studio AI...
                    </aside>
                  ) : null
                }
              >
                <AIAssistantPanel
                  isOpen={isAssistantOpen}
                  onClose={() => setIsAssistantOpen(false)}
                  worldName={worldName}
                  setWorldName={setWorldName}
                  voxelsCount={voxels.size}
                  worldDimensions={worldDimensions}
                  skyPreset={skyPreset}
                  activeBlockId={activeBlockId}
                  activeTool={activeTool}
                  hoverCoord={hoverCoord}
                  hoverBlockId={hoverBlockId}
                  spawnPoint={spawnPoint}
                  folders={folders}
                  scripts={scripts}
                  activeScript={activeScript}
                  recentErrors={runtimeErrors}
                  onClearErrors={() => setRuntimeErrors([])}
                  onApplyVoxelActions={handleApplyAIActions}
                  onAddScript={(name, code, folderId) => handleAddScript(name, folderId, code)}
                  onUpdateScript={handleUpdateScript}
                  onAddFolder={handleAddFolder}
                />
              </Suspense>
            )}
          </>
        )}

        {/* Main Center Area */}
        <div className="flex-1 flex flex-col min-w-0 overflow-hidden bg-[#121214]">
          {/* Bloxd Studio Document Tabs Bar (Place1 + open Script tabs) */}
          {!isPlaying && (
            <div className="h-7 bg-[#18181b] border-b border-[#27272a] flex items-center px-1 gap-0.5 overflow-x-auto shrink-0 select-none">
              {/* Place1 Tab */}
              <button
                onClick={handleSwitchToPlace}
                className={`h-full px-3 flex items-center gap-1.5 text-xs border-r border-[#27272a] transition-colors shrink-0 ${
                  activeDocumentTab === 'place'
                    ? 'bg-[#121214] text-white font-medium border-t-2 border-t-[#0284c7]'
                    : 'bg-[#18181b] text-zinc-400 hover:bg-[#202024] hover:text-zinc-200'
                }`}
              >
                <Box className="w-3.5 h-3.5 text-[#38bdf8]" />
                <span>{worldName}</span>
              </button>

              {/* Open Script Document Tabs */}
              {openScripts.map((script) => {
                const isActive = activeDocumentTab === script.id;
                const isMain =
                  script.kind === 'index' || /^index(\.(js|ts))?$/i.test(script.name.trim());
                const ext = script.language === 'typescript' ? '.ts' : '.js';
                const baseName = script.name.replace(/\.(js|ts)$/i, '');
                const displayName = isMain ? `${baseName || 'index'}${ext}` : baseName;
                return (
                  <div
                    key={script.id}
                    className={`h-full flex items-center border-r border-[#27272a] transition-colors shrink-0 group ${
                      isActive
                        ? 'bg-[#121214] text-white font-medium border-t-2 border-t-[#0284c7]'
                        : 'bg-[#18181b] text-zinc-400 hover:bg-[#202024] hover:text-zinc-200'
                    }`}
                  >
                    <button
                      onClick={() => handleSelectScript(script)}
                      className="h-full pl-3 pr-1.5 flex items-center gap-1.5 text-xs"
                    >
                      <i className="fa-solid fa-scroll text-emerald-400 text-[11px]" />
                      <span>{displayName}</span>
                    </button>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        handleCloseScriptTab(script.id);
                      }}
                      className="mr-1.5 p-0.5 rounded hover:bg-zinc-800 text-zinc-400 hover:text-white"
                      title={`Close ${displayName}`}
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                );
              })}
              {/* Open node_modules Read-Only Document Tabs */}
              {openNodeModulePaths.map((relPath) => {
                const tabId = `node_modules::${relPath}`;
                const isActive = activeDocumentTab === tabId;
                return (
                  <div
                    key={tabId}
                    className={`h-full flex items-center border-r border-[#27272a] transition-colors shrink-0 group ${
                      isActive
                        ? 'bg-[#121214] text-white font-medium border-t-2 border-t-[#38bdf8]'
                        : 'bg-[#18181b] text-zinc-400 hover:bg-[#202024] hover:text-zinc-200'
                    }`}
                  >
                    <button
                      onClick={() => handleOpenNodeModule(relPath)}
                      className="h-full pl-3 pr-1.5 flex items-center gap-1.5 text-xs font-mono"
                      title={relPath}
                    >
                      <span className="text-[#38bdf8] text-[10px]">.d.ts</span>
                      <span>{relPath}</span>
                    </button>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        handleCloseNodeModuleTab(relPath);
                      }}
                      className="mr-1.5 p-0.5 rounded hover:bg-zinc-800 text-zinc-400 hover:text-white"
                      title={`Close ${relPath}`}
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {/* Active Workspace Canvas: Either Full-Area Script Editor OR 3D Viewport + Block Palette */}
          {(activeScript || activeNodeModuleScript) && !isPlaying ? (
            <Suspense
              fallback={
                <div className="flex-1 flex items-center justify-center bg-[#121214] text-xs text-zinc-400">
                  Loading script editor...
                </div>
              }
            >
              <ScriptEditorPane
                script={activeScript || activeNodeModuleScript!}
                scripts={scripts}
                readOnly={Boolean(activeNodeModuleScript)}
                readOnlyPath={activeNodeModulePath || undefined}
                onOpenNodeModule={handleOpenNodeModule}
                onChangeCode={handleChangeScriptCode}
                controllerRef={scriptEditorControllerRef}
              />
            </Suspense>
          ) : (
            <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
              <main className="flex-1 h-full relative overflow-hidden bg-slate-950">
                <Viewport3D
                  key={texturePackVersion}
                  voxels={voxels}
                  scripts={scripts}
                  worldName={worldName}
                  playerName={account?.username || null}
                  onModifyVoxels={handleModifyVoxels}
                  activeBlockId={activeBlockId}
                  setActiveBlockId={setActiveBlockId}
                  activeTool={activeTool}
                  cameraMode={cameraMode}
                  skyPreset={skyPreset}
                  showGrid={showGrid}
                  spawnPoint={spawnPoint}
                  isPlaying={isPlaying}
                  onStopPlay={() => setIsPlaying(false)}
                  sphereRadius={sphereRadius}
                  wallHeight={wallHeight}
                  setHoverCoord={setHoverCoord}
                  setHoverBlockId={setHoverBlockId}
                  onRuntimeLog={handleRuntimeLog}
                  shaderPack={shaderPack}
                />
              </main>

              {/* Bottom Block Palette & 1-9 Hotbar inside Place1 column */}
              {!isPlaying && (
                <PaletteBar
                  activeBlockId={activeBlockId}
                  onSelectBlock={(id) => setActiveBlockId(id)}
                  hotbar={hotbar}
                  setHotbarSlot={(idx, id) => {
                    const next = [...hotbar];
                    next[idx] = id;
                    setHotbar(next);
                  }}
                />
              )}
            </div>
          )}
        </div>

        {/* Right Dock: Stacked Explorer (Top) + Properties (Bottom) like Roblox Studio */}
        {!isPlaying && (showExplorer || showProperties) && (
          <aside className="w-72 flex flex-col border-l border-[#27272a] bg-[#121214] shrink-0 overflow-hidden">
            {showExplorer && (
              <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
                <ExplorerPanel
                  voxels={voxels}
                  spawnPoint={spawnPoint}
                  setSpawnPoint={setSpawnPoint}
                  showGrid={showGrid}
                  setShowGrid={setShowGrid}
                  skyPreset={skyPreset}
                  onFocusCoordinates={(coord) => {
                    setSpawnPoint(coord);
                    handleSwitchToPlace();
                  }}
                  onSelectBlockType={(blockId) => {
                    setActiveBlockId(blockId);
                    handleSwitchToPlace();
                  }}
                  worldDimensions={worldDimensions}
                  folders={folders}
                  scripts={scripts}
                  activeScriptId={activeScript?.id || null}
                  selectedBlockId={activeBlockId}
                  onAddFolder={handleAddFolder}
                  onDeleteFolder={handleDeleteFolder}
                  onAddScript={(name, fId, opts) => handleAddScript(name, fId, opts)}
                  onSelectScript={handleSelectScript}
                  onToggleScript={handleToggleScript}
                  onDeleteScript={handleDeleteScript}
                  activeNodeModulePath={activeNodeModulePath}
                  onOpenNodeModule={handleOpenNodeModule}
                />
              </div>
            )}

            {showProperties && (
              <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
                <PropertiesPanel
                  activeBlockId={activeBlockId}
                  activeTool={activeTool}
                  sphereRadius={sphereRadius}
                  setSphereRadius={setSphereRadius}
                  wallHeight={wallHeight}
                  setWallHeight={setWallHeight}
                  skyPreset={skyPreset}
                  setSkyPreset={setSkyPreset}
                  hoverCoord={hoverCoord}
                  hoverBlockId={hoverBlockId}
                  activeScript={activeScript}
                  folders={folders}
                  onUpdateScript={handleUpdateScript}
                />
              </div>
            )}
          </aside>
        )}
      </div>

      {/* Bottom Bloxd Studio Status / Output Bar */}
      <footer className="h-6 bg-[#18181b] border-t border-[#27272a] px-3 flex items-center justify-between text-[11px] text-zinc-400 shrink-0">
        <div className="flex items-center gap-3 truncate">
          <span>
            {statusMessage
              ? statusMessage
              : activeNodeModulePath
              ? `Viewing Bloxd Definition: ${activeNodeModulePath}`
              : activeScript
              ? `Editing Script: ${
                  activeScript.kind === 'index' ||
                  /^index(\.(js|ts))?$/i.test(activeScript.name.trim())
                    ? `${activeScript.name.replace(/\.(js|ts)$/i, '') || 'index'}${
                        activeScript.language === 'typescript' ? '.ts' : '.js'
                      }`
                    : activeScript.name.replace(/\.(js|ts)$/i, '')
                }`
              : `${worldName} — ${voxels.size} voxels`}
          </span>
        </div>
        <div className="flex items-center gap-3 text-[10px] text-zinc-500 font-mono shrink-0">
          <span>{scripts.length} scripts</span>
          <span>.bx / .glb / .obj / .stl / .fbx / .rblx</span>
        </div>
      </footer>
        </>
      )}

      {/* Lazy-Mounted Modals & Dialogs (only loaded when opened to prevent startup request bursts) */}
      {isPrefabsOpen && (
        <Suspense fallback={null}>
          <LazyToolboxModal
            isOpen={isPrefabsOpen}
            onClose={() => setIsPrefabsOpen(false)}
            onInsertPrefab={handleInsertPrefab}
          />
        </Suspense>
      )}

      {isExportOpen && (
        <Suspense fallback={null}>
          <ExportModal
            isOpen={isExportOpen}
            onClose={() => setIsExportOpen(false)}
            voxels={voxels}
            worldName={worldName}
            spawnPoint={spawnPoint}
            skyPreset={skyPreset}
            folders={folders}
            scripts={scripts}
            initialTab={exportInitialTab}
          />
        </Suspense>
      )}

      {isCommunityOpen && (
        <Suspense fallback={null}>
          <CommunityModal
            isOpen={isCommunityOpen}
            onClose={() => setIsCommunityOpen(false)}
            onLoadCommunityWorld={handleLoadCommunityWorld}
          />
        </Suspense>
      )}

      {isSettingsOpen && (
        <Suspense fallback={null}>
          <WorldSettingsModal
            isOpen={isSettingsOpen}
            onClose={() => setIsSettingsOpen(false)}
            worldName={worldName}
            setWorldName={setWorldName}
            spawnPoint={spawnPoint}
            setSpawnPoint={setSpawnPoint}
            skyPreset={skyPreset}
            setSkyPreset={setSkyPreset}
            gridSize={gridSize}
            setGridSize={setGridSize}
          />
        </Suspense>
      )}

      {/* Desktop App Download Modal (Windows / macOS / Linux) */}
      {isDesktopDownloadOpen && (
        <Suspense fallback={null}>
          <DesktopDownloadModal
            isOpen={isDesktopDownloadOpen}
            onClose={() => setIsDesktopDownloadOpen(false)}
            initialPlatform={downloadPlatform}
          />
        </Suspense>
      )}

      {/* Texture & Shader Pack Manager Modal */}
      {isTexturePackOpen && (
        <Suspense fallback={null}>
          <TexturePackModal
            isOpen={isTexturePackOpen}
            onClose={() => setIsTexturePackOpen(false)}
            onTexturePackChanged={() => setTexturePackVersion((v) => v + 1)}
            activeShaderPack={shaderPack}
            onShaderPackChanged={(pack) => setShaderPack(pack)}
          />
        </Suspense>
      )}

      {/* 3D Model -> Bloxd.io Blocks Conversion Modal */}
      <ModelImportModal
        model={pendingModel}
        onClose={handleCloseModelImport}
        onConfirm={handleConfirmModelImport}
      />

      {/* Bloxd.io Account Modal (live username verification & profile lookup — no Google sign-in) */}
      <AccountModal
        isOpen={isAccountOpen}
        onClose={() => setIsAccountOpen(false)}
        account={account}
        onSignIn={handleBloxdSignIn}
        onSignOut={handleBloxdSignOut}
      />
    </div>
  );
}

