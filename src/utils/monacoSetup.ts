import * as monaco from 'monaco-editor';
import editorWorker from 'monaco-editor/editor/editor.worker?worker';
import jsonWorker from 'monaco-editor/language/json/json.worker?worker';
import tsWorker from 'monaco-editor/language/typescript/ts.worker?worker';
import { loader } from '@monaco-editor/react';
import { StudioScript } from '../types/bloxd';

export const BLOXD_NODE_MODULE_FILES = [
  'tsconfig.json',
  '@bloxd/package.json',
  '@bloxd/index.d.ts',
  '@bloxd/globals.d.ts',
  '@bloxd/lib.d.ts',
  '@plugins/debug/package.json',
  '@plugins/debug/index.d.ts',
  '@plugins/dialogue/package.json',
  '@plugins/dialogue/index.d.ts',
  '@plugins/helpers/package.json',
  '@plugins/helpers/index.d.ts',
  '@plugins/sessionBasedGame/package.json',
  '@plugins/sessionBasedGame/index.d.ts',
] as const;

export type BloxdNodeModuleFilePath = (typeof BLOXD_NODE_MODULE_FILES)[number];

export interface BloxdNodeModulePreset {
  id: string;
  specifier: string;
  label: string;
  entryFile: BloxdNodeModuleFilePath;
  importSnippet: string;
  description: string;
}

export interface BloxdGlobalQuickInsert {
  id: string;
  label: string;
  description: string;
  snippet: string;
}

export const BLOXD_GLOBAL_QUICK_INSERTS: BloxdGlobalQuickInsert[] = [
  {
    id: 'onPlayerJoin',
    label: 'onPlayerJoin',
    description: 'Called when a player joins the lobby.',
    snippet: `onPlayerJoin = (playerId, fromGameReset) => {\n  const name = api.getEntityName(playerId);\n  api.broadcastMessage(name + " joined!", { color: "yellow" });\n};`,
  },
  {
    id: 'tick',
    label: 'tick',
    description: 'Called 20 times per second (50ms timestep).',
    snippet: `tick = (ms) => {\n  // Runs 20 times per second\n};`,
  },
  {
    id: 'playerCommand',
    label: 'playerCommand',
    description: 'Called when a player runs a /command in chat.',
    snippet: `playerCommand = (playerId, command) => {\n  if (command === "help") {\n    api.sendMessage(playerId, "Available commands: /help", { color: "aqua" });\n    return true;\n  }\n  return false;\n};`,
  },
  {
    id: 'onBlockStandStart',
    label: 'onBlockStandStart',
    description: 'Called when an entity starts standing on a block.',
    snippet: `onBlockStandStart = (playerId, x, y, z, blockName) => {\n  if (blockName === "Checkpoint Block") {\n    api.sendMessage(playerId, "Checkpoint!", { color: "lime" });\n  }\n};`,
  },
  {
    id: 'onPlayerClick',
    label: 'onPlayerClick',
    description: 'Called when a player clicks or right-clicks.',
    snippet: `onPlayerClick = (playerId, wasAltClick, x, y, z, blockName, targetEId) => {\n  // Handle click\n};`,
  },
  {
    id: 'onPlayerChat',
    label: 'onPlayerChat',
    description: 'Intercepts or formats player chat messages.',
    snippet: `onPlayerChat = (playerId, chatMessage, channelName) => {\n  return chatMessage;\n};`,
  },
  {
    id: 'onPlayerReceivingKnockback',
    label: 'onPlayerReceivingKnockback',
    description: 'Called when a player is about to receive knockback.',
    snippet: `onPlayerReceivingKnockback = (playerId, knockbackX, knockbackY, knockbackZ) => {\n  // Return modified knockback [x, y, z] or void\n};`,
  },
];

export const BLOXD_NODE_MODULE_PRESETS: BloxdNodeModulePreset[] = [
  {
    id: '@bloxd',
    specifier: '@bloxd',
    label: '@bloxd',
    entryFile: '@bloxd/globals.d.ts',
    importSnippet: `import type { GameApi, PlayerId, BlockName, Pos } from "@bloxd";`,
    description: 'Core Bloxd GameApi, global callbacks (onPlayerJoin, tick), and world types.',
  },
  {
    id: '@plugins/helpers',
    specifier: '@plugins/helpers',
    label: '@plugins/helpers',
    entryFile: '@plugins/helpers/index.d.ts',
    importSnippet: `import { setTimeout, clearTimeout, setInterval, clearInterval, randomInt, shuffleArray, getRandomItem } from "@plugins/helpers";`,
    description: 'Timers (setTimeout/setInterval), chunk loading, randomInt, and array helpers.',
  },
  {
    id: '@plugins/dialogue',
    specifier: '@plugins/dialogue',
    label: '@plugins/dialogue',
    entryFile: '@plugins/dialogue/index.d.ts',
    importSnippet: `import { sayDialogue, clearDialogue } from "@plugins/dialogue";`,
    description: 'NPC dialogue banner with custom speaker name, voice synth, and item icons.',
  },
  {
    id: '@plugins/debug',
    specifier: '@plugins/debug',
    label: '@plugins/debug',
    entryFile: '@plugins/debug/index.d.ts',
    importSnippet: `import { debugLog } from "@plugins/debug";`,
    description: 'Developer debug logging plugin.',
  },
  {
    id: '@plugins/sessionBasedGame',
    specifier: '@plugins/sessionBasedGame',
    label: '@plugins/sessionBasedGame',
    entryFile: '@plugins/sessionBasedGame/index.d.ts',
    importSnippet: `import { createGame, SessionBasedGame, SessionBasedPlayer } from "@plugins/sessionBasedGame";`,
    description: 'Team-based match, lobby voting, and round lifecycle framework.',
  },
];

const AMBIENT_BRIDGE_URI = 'file:///__bloxd_ambient_globals.d.ts';
const WORKSPACE_REQUIRE_URI = 'file:///__bloxd_workspace_require.d.ts';

let isConfigured = false;
let typesLoadPromise: Promise<number> | null = null;
let loadedCount = 0;
const loadedFilesMap = new Map<string, string>();
const nodeModuleExtraLibs = new Map<string, string>();
const workspaceScriptLibs = new Map<string, string>();
let ambientBridgeCode = '';
let workspaceRequireCode = '';
let lastWorkspaceSignature = '';
let lastExtraLibsSignature = '';

function setupMonacoWorkers(): void {
  if (typeof globalThis === 'undefined' || typeof Worker === 'undefined') return;
  const target = globalThis as unknown as {
    MonacoEnvironment?: {
      getWorker?: (_workerId: string, label: string) => Worker;
    };
  };
  if (target.MonacoEnvironment?.getWorker) return;

  target.MonacoEnvironment = {
    getWorker(_workerId: string, label: string): Worker {
      if (label === 'json') {
        return new jsonWorker();
      }
      if (label === 'typescript' || label === 'javascript') {
        return new tsWorker();
      }
      return new editorWorker();
    },
  };
}

function buildCompilerOptions(useBloxdLib: boolean): monaco.typescript.CompilerOptions {
  return {
    allowJs: true,
    checkJs: false,
    strict: false,
    skipLibCheck: true,
    noEmit: true,
    noLib: useBloxdLib,
    allowNonTsExtensions: true,
    allowSyntheticDefaultImports: true,
    esModuleInterop: true,
    target: monaco.typescript.ScriptTarget.ES2015,
    module: monaco.typescript.ModuleKind.ESNext,
    moduleResolution: monaco.typescript.ModuleResolutionKind.NodeJs,
    baseUrl: 'file:///',
    paths: {
      '@bloxd': ['node_modules/@bloxd/index.d.ts'],
      '@bloxd/*': ['node_modules/@bloxd/*'],
      '@plugins/debug': ['node_modules/@plugins/debug/index.d.ts'],
      '@plugins/dialogue': ['node_modules/@plugins/dialogue/index.d.ts'],
      '@plugins/helpers': ['node_modules/@plugins/helpers/index.d.ts'],
      '@plugins/sessionBasedGame': ['node_modules/@plugins/sessionBasedGame/index.d.ts'],
      '@plugins/*': ['node_modules/@plugins/*/index.d.ts'],
    },
  };
}

/**
 * Extracts top-level exported types/interfaces/classes/enums from `@bloxd/index.d.ts`
 * so TypeScript scripts and JSDoc comments can reference `PlayerId`, `BlockName`, `GameApi`, etc. globally.
 */
function buildGlobalBloxdTypeAliases(indexContent: string): string[] {
  if (!indexContent) return [];
  const matches = [
    ...indexContent.matchAll(/^export\s+(?:type|interface|class|enum)\s+([A-Za-z0-9_]+)(<([^={]+)>)?/gm),
  ];
  const exportedNames = new Set(matches.map((m) => m[1]));
  const aliases: string[] = [];

  for (const m of matches) {
    const name = m[1];
    const fullGeneric = m[2] || '';
    if (!fullGeneric) {
      aliases.push(`declare type ${name} = import('@bloxd').${name};`);
    } else {
      const inner = m[3] || '';
      const params = inner
        .split(',')
        .map((p) => p.trim().split(/\s+extends\s+/)[0].split('=')[0].trim())
        .filter(Boolean);
      const fixedGeneric = fullGeneric.replace(
        /\b([A-Z][A-Za-z0-9_]*|_TypeOf)\b(?!\s*\??:)/g,
        (tok) => {
          if (!exportedNames.has(tok) || params.includes(tok)) return tok;
          return `import('@bloxd').${tok}`;
        }
      );
      aliases.push(`declare type ${name}${fixedGeneric} = import('@bloxd').${name}<${params.join(', ')}>;`);
    }
  }
  return aliases;
}

/**
 * Converts @bloxd/globals.d.ts (which is an ES module because of top-level `import type` and `export {}`)
 * into a pure ambient script declaration file so every .js and .ts script directly inherits
 * api, myId, thisPos, lobbyOwnerId, console, typed require() overloads, Bloxd types, and all 90+ global callbacks.
 */
export function buildAmbientBridgeDts(globalsContent: string, indexContent = ''): string {
  const typeAliases = buildGlobalBloxdTypeAliases(indexContent);
  const explicitCameraAliases = [
    `declare type CameraSettings = import('@bloxd').CameraSettings;`,
    `declare type DefaultCameraSettings = import('@bloxd').DefaultCameraSettings;`,
    `declare type FixedCameraSettings = import('@bloxd').FixedCameraSettings;`,
    `declare type FollowCameraSettings = import('@bloxd').FollowCameraSettings;`,
    `declare type PathCameraSettings = import('@bloxd').PathCameraSettings;`,
    `declare type FrameCameraSettings = import('@bloxd').FrameCameraSettings;`,
    `declare type CameraSettingsBase = import('@bloxd').CameraSettingsBase;`,
  ];
  const requireOverloads = [
    `declare function require(id: '@bloxd'): typeof import('@bloxd');`,
    `declare function require(id: '@plugins/debug'): typeof import('@plugins/debug');`,
    `declare function require(id: '@plugins/dialogue'): typeof import('@plugins/dialogue');`,
    `declare function require(id: '@plugins/helpers'): typeof import('@plugins/helpers');`,
    `declare function require(id: '@plugins/sessionBasedGame'): typeof import('@plugins/sessionBasedGame');`,
  ];

  const importMatch = globalsContent.match(/import\s+type\s*\{([\s\S]*?)\}\s*from\s*["']@bloxd["']/);
  const importedTypes = new Set<string>();
  if (importMatch?.[1]) {
    for (const raw of importMatch[1].split(',')) {
      const clean = raw.trim();
      if (clean) importedTypes.add(clean);
    }
  }

  const globalStart = globalsContent.indexOf('declare global {');
  const exportIdx = globalsContent.lastIndexOf('export {}');
  if (globalStart === -1) {
    return [
      ...typeAliases,
      ...explicitCameraAliases,
      `declare const api: import('@bloxd').GameApi;`,
      `declare const myId: string | null;`,
      `declare const thisPos: [number, number, number];`,
      `declare const lobbyOwnerId: string | null;`,
      ...requireOverloads,
    ].join('\n');
  }

  const openBraceIdx = globalsContent.indexOf('{', globalStart);
  const lastBraceIdx = globalsContent.lastIndexOf('}', exportIdx !== -1 ? exportIdx : globalsContent.length);
  if (openBraceIdx === -1 || lastBraceIdx <= openBraceIdx) {
    return [...typeAliases, ...explicitCameraAliases, `declare const api: import('@bloxd').GameApi;`, ...requireOverloads].join('\n');
  }

  const inner = globalsContent.slice(openBraceIdx + 1, lastBraceIdx);
  const withoutBlockComments = inner.replace(/\/\*[\s\S]*?\*\//g, '');
  const withoutLineComments = withoutBlockComments.replace(/^\s*\/\/.*$/gm, '');

  const lines: string[] = [...typeAliases, ...explicitCameraAliases];

  for (const rawLine of withoutLineComments.split('\n')) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;
    if (/^function\s+require\b/.test(trimmed)) continue;

    if (/^(const|var|let|function|type|interface)\b/.test(trimmed)) {
      const transformed = trimmed.replace(/\b([A-Z][A-Za-z0-9_]*|_TypeOf)\b(?!\s*\??:)/g, (m, _g1, offset, str) => {
        if (!importedTypes.has(m)) return m;
        const prevChar = offset > 0 ? str[offset - 1] : '';
        if (prevChar === '.' || prevChar === '"') return m;
        return `import('@bloxd').${m}`;
      });
      lines.push(`declare ${transformed}`);
    }
  }

  lines.push(...requireOverloads);
  return lines.join('\n');
}

function syncExtraLibsSnapshot(): void {
  const entries: Array<{ filePath: string; content: string }> = [];

  for (const [filePath, content] of nodeModuleExtraLibs.entries()) {
    entries.push({ filePath, content });
  }
  if (ambientBridgeCode) {
    entries.push({ filePath: AMBIENT_BRIDGE_URI, content: ambientBridgeCode });
  }
  if (workspaceRequireCode) {
    entries.push({ filePath: WORKSPACE_REQUIRE_URI, content: workspaceRequireCode });
  }
  for (const [filePath, content] of workspaceScriptLibs.entries()) {
    entries.push({ filePath, content });
  }

  const signature = entries.map((e) => `${e.filePath}:${e.content.length}:${e.content.slice(0, 32)}`).join('|');
  if (signature === lastExtraLibsSignature) return;
  lastExtraLibsSignature = signature;

  monaco.typescript.javascriptDefaults.setExtraLibs(entries);
  monaco.typescript.typescriptDefaults.setExtraLibs(entries);
}

function registerExtraLibFile(relPath: string, content: string): void {
  loadedFilesMap.set(relPath, content);
  if (relPath === 'tsconfig.json') return;

  const uri = `file:///node_modules/${relPath}`;
  nodeModuleExtraLibs.set(uri, content);
}

function finalizeTypingsRegistration(): void {
  const hasLibDts = loadedFilesMap.has('@bloxd/lib.d.ts');
  const globalsContent = loadedFilesMap.get('@bloxd/globals.d.ts') || '';
  const indexContent = loadedFilesMap.get('@bloxd/index.d.ts') || '';

  if (globalsContent) {
    ambientBridgeCode = buildAmbientBridgeDts(globalsContent, indexContent);
  }

  syncExtraLibsSnapshot();

  const opts = buildCompilerOptions(hasLibDts);
  monaco.typescript.javascriptDefaults.setCompilerOptions(opts);
  monaco.typescript.typescriptDefaults.setCompilerOptions(opts);
}

export function ensureMonacoConfigured(): void {
  setupMonacoWorkers();
  if (isConfigured) return;
  isConfigured = true;

  // Bind @monaco-editor/react to the locally installed monaco-editor package
  loader.config({ monaco });

  // Pure black VS Code dark theme for Bloxd Studio
  monaco.editor.defineTheme('bloxd-studio-dark', {
    base: 'vs-dark',
    inherit: true,
    rules: [
      { token: 'comment', foreground: '6ee7b7', fontStyle: 'italic' },
      { token: 'keyword', foreground: '38bdf8', fontStyle: 'bold' },
      { token: 'keyword.flow', foreground: 'c084fc', fontStyle: 'bold' },
      { token: 'string', foreground: 'fcd34d' },
      { token: 'number', foreground: '34d399' },
      { token: 'identifier', foreground: 'e2e8f0' },
      { token: 'type', foreground: '67e8f9' },
      { token: 'delimiter', foreground: '94a3b8' },
    ],
    colors: {
      'editor.background': '#000000',
      'editor.foreground': '#e2e8f0',
      'editor.lineHighlightBackground': '#121216',
      'editor.lineHighlightBorder': '#18181b',
      'editorLineNumber.foreground': '#52525b',
      'editorLineNumber.activeForeground': '#38bdf8',
      'editorGutter.background': '#000000',
      'editor.selectionBackground': '#0284c755',
      'editor.inactiveSelectionBackground': '#0284c730',
      'editorCursor.foreground': '#38bdf8',
      'editorIndentGuide.background1': '#18181b',
      'editorIndentGuide.activeBackground1': '#38bdf866',
      'minimap.background': '#000000',
      'editorWidget.background': '#09090b',
      'editorWidget.border': '#27272a',
      'editorSuggestWidget.background': '#09090b',
      'editorSuggestWidget.border': '#27272a',
      'editorSuggestWidget.selectedBackground': '#0284c744',
      'editorHoverWidget.background': '#09090b',
      'editorHoverWidget.border': '#27272a',
      'input.background': '#09090b',
      'input.border': '#27272a',
      'scrollbarSlider.background': '#27272a88',
      'scrollbarSlider.hoverBackground': '#3f3f46aa',
      'scrollbarSlider.activeBackground': '#52525bcc',
    },
  });

  // Backward-compatibility alias (also pure black)
  monaco.editor.defineTheme('bloxd-studio-light', {
    base: 'vs-dark',
    inherit: true,
    rules: [],
    colors: {
      'editor.background': '#000000',
      'editor.foreground': '#e2e8f0',
      'editorGutter.background': '#000000',
      'minimap.background': '#000000',
    },
  });

  const initialOpts = buildCompilerOptions(loadedFilesMap.has('@bloxd/lib.d.ts'));
  monaco.typescript.javascriptDefaults.setCompilerOptions(initialOpts);
  monaco.typescript.typescriptDefaults.setCompilerOptions(initialOpts);

  monaco.typescript.javascriptDefaults.setDiagnosticsOptions({
    noSemanticValidation: true,
    noSyntaxValidation: false,
    noSuggestionDiagnostics: false,
  });
  monaco.typescript.typescriptDefaults.setDiagnosticsOptions({
    noSemanticValidation: false,
    noSyntaxValidation: false,
    noSuggestionDiagnostics: false,
  });

  monaco.typescript.javascriptDefaults.setEagerModelSync(true);
  monaco.typescript.typescriptDefaults.setEagerModelSync(true);
}

export function loadBloxdNodeModuleTypes(): Promise<number> {
  ensureMonacoConfigured();

  if (typesLoadPromise) {
    return typesLoadPromise;
  }

  typesLoadPromise = (async () => {
    let loaded = 0;
    try {
      const bundleRes = await fetch('/api/bloxd-typings/bundle');
      if (bundleRes.ok) {
        const data = (await bundleRes.json()) as { files?: Record<string, string> };
        const files = data?.files || {};
        for (const relPath of BLOXD_NODE_MODULE_FILES) {
          const content = files[relPath];
          if (typeof content === 'string') {
            registerExtraLibFile(relPath, content);
            loaded++;
          }
        }
        if (loaded > 0) {
          loadedCount = loaded;
          finalizeTypingsRegistration();
          return loadedCount;
        }
      }
    } catch {
      // Fall back to static files below (e.g. GitHub Pages HTML hosting)
    }

    // Static hosting fallback: fetch declarations directly from ./bloxd-node-modules/
    await Promise.all(
      BLOXD_NODE_MODULE_FILES.map(async (relPath) => {
        try {
          const res = await fetch(`./bloxd-node-modules/${relPath}`);
          if (!res.ok) return;
          const content = await res.text();
          registerExtraLibFile(relPath, content);
          loaded++;
        } catch {
          // Ignore missing static declaration file
        }
      })
    );

    loadedCount = loaded;
    if (loaded > 0) {
      finalizeTypingsRegistration();
    }
    return loadedCount;
  })();

  return typesLoadPromise;
}

/**
 * Syncs workspace & nested scripts into Monaco extraLibs and typed `require("./...")` overloads
 * so both `import ... from "./MyHelper"` and `require("./MyHelper")` resolve real types.
 */
export function syncWorkspaceScriptsToMonaco(
  scripts: StudioScript[],
  activeScriptId?: string | null
): void {
  ensureMonacoConfigured();

  const nextLibs = new Map<string, string>();
  const requireLines: string[] = [];

  for (const script of scripts) {
    if (!script.enabled) continue;
    const ext = script.language === 'typescript' ? 'ts' : 'js';
    const cleanName = script.name.replace(/\.(js|ts)$/i, '').replace(/[^a-zA-Z0-9_-]/g, '_') || 'Script';
    const relSpecifier = `./${cleanName}`;
    requireLines.push(`declare function require(id: '${relSpecifier}'): typeof import('${relSpecifier}');`);
    requireLines.push(`declare function require(id: '${relSpecifier}.${ext}'): typeof import('${relSpecifier}');`);

    if (script.id === activeScriptId) continue;
    const uri = `file:///${cleanName}.${ext}`;
    if (!nextLibs.has(uri)) {
      nextLibs.set(uri, script.code);
    }
  }

  const nextSignature = `${Array.from(nextLibs.entries())
    .map(([u, c]) => `${u}=${c}`)
    .join('\n---\n')}||${requireLines.join('\n')}`;

  if (nextSignature === lastWorkspaceSignature) return;
  lastWorkspaceSignature = nextSignature;

  workspaceScriptLibs.clear();
  for (const [uri, code] of nextLibs.entries()) {
    workspaceScriptLibs.set(uri, code);
  }
  workspaceRequireCode = requireLines.join('\n');

  syncExtraLibsSnapshot();
}

export function getBloxdNodeModuleContent(relPath: string): string | null {
  return loadedFilesMap.get(relPath) ?? null;
}

export function getBloxdTypesStatus(): { loadedCount: number; totalCount: number } {
  return {
    loadedCount,
    totalCount: BLOXD_NODE_MODULE_FILES.length,
  };
}
