import * as monaco from 'monaco-editor';
import { loader } from '@monaco-editor/react';
import editorWorker from 'monaco-editor/editor/editor.worker?worker';
import tsWorker from 'monaco-editor/languages/features/typescript/ts.worker?worker';

const BLOXD_NODE_MODULE_FILES = [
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

let isConfigured = false;
let typesLoadPromise: Promise<number> | null = null;
let loadedCount = 0;

export function ensureMonacoConfigured(): void {
  if (isConfigured) return;
  isConfigured = true;

  // Serve Monaco workers locally through Vite (no external CDN dependency)
  (self as unknown as { MonacoEnvironment?: monaco.Environment }).MonacoEnvironment = {
    getWorker(_workerId: string, label: string) {
      if (label === 'typescript' || label === 'javascript') {
        return new tsWorker();
      }
      return new editorWorker();
    },
  };

  // Bind @monaco-editor/react to the locally installed monaco-editor package
  loader.config({ monaco });

  // Clean light VS Code / Roblox Studio theme
  monaco.editor.defineTheme('bloxd-studio-light', {
    base: 'vs',
    inherit: true,
    rules: [
      { token: 'comment', foreground: '008000', fontStyle: 'italic' },
      { token: 'keyword', foreground: '0000FF', fontStyle: 'bold' },
      { token: 'keyword.flow', foreground: 'AF00DB', fontStyle: 'bold' },
      { token: 'string', foreground: 'A31515' },
      { token: 'number', foreground: '098658' },
      { token: 'identifier', foreground: '001080' },
      { token: 'type', foreground: '267F99' },
      { token: 'delimiter', foreground: '383A42' },
    ],
    colors: {
      'editor.background': '#FFFFFF',
      'editor.foreground': '#1F2328',
      'editor.lineHighlightBackground': '#EEF3F8',
      'editorLineNumber.foreground': '#6B7280',
      'editorLineNumber.activeForeground': '#111827',
      'editorGutter.background': '#F8F9FA',
      'editor.selectionBackground': '#ADD6FF88',
      'editorCursor.foreground': '#111827',
      'editorIndentGuide.background1': '#E5E7EB',
      'editorIndentGuide.activeBackground1': '#9CA3AF',
    },
  });

  // Match bloxdbase.github.io compilerOptions for full @bloxd & @plugins IntelliSense
  const compilerOptions: monaco.typescript.CompilerOptions = {
    allowJs: true,
    checkJs: false,
    strict: false,
    skipLibCheck: true,
    noEmit: true,
    allowNonTsExtensions: true,
    target: monaco.typescript.ScriptTarget.ES2015,
    module: monaco.typescript.ModuleKind.ESNext,
    moduleResolution: monaco.typescript.ModuleResolutionKind.NodeJs,
    baseUrl: 'file:///',
    paths: {
      '@bloxd': ['node_modules/@bloxd/index.d.ts'],
      '@plugins/debug': ['node_modules/@plugins/debug/index.d.ts'],
      '@plugins/dialogue': ['node_modules/@plugins/dialogue/index.d.ts'],
      '@plugins/helpers': ['node_modules/@plugins/helpers/index.d.ts'],
      '@plugins/sessionBasedGame': ['node_modules/@plugins/sessionBasedGame/index.d.ts'],
    },
  };

  monaco.typescript.javascriptDefaults.setCompilerOptions(compilerOptions);
  monaco.typescript.typescriptDefaults.setCompilerOptions(compilerOptions);

  // Keep IntelliSense snappy and diagnostics helpful without nagging about implicit globals
  const diagnosticsOptions: monaco.typescript.DiagnosticsOptions = {
    noSemanticValidation: true,
    noSyntaxValidation: false,
    noSuggestionDiagnostics: false,
  };
  monaco.typescript.javascriptDefaults.setDiagnosticsOptions(diagnosticsOptions);
  monaco.typescript.typescriptDefaults.setDiagnosticsOptions(diagnosticsOptions);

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
            const uri = `file:///node_modules/${relPath}`;
            monaco.typescript.javascriptDefaults.addExtraLib(content, uri);
            monaco.typescript.typescriptDefaults.addExtraLib(content, uri);
            loaded++;
          }
        }
        if (loaded > 0) {
          loadedCount = loaded;
          return loadedCount;
        }
      }
    } catch {
      // Fall back below if bundle route is unavailable
    }

    for (const relPath of BLOXD_NODE_MODULE_FILES) {
      try {
        const res = await fetch(`/bloxd-node-modules/${relPath}`);
        if (!res.ok) continue;
        const content = await res.text();
        const uri = `file:///node_modules/${relPath}`;
        monaco.typescript.javascriptDefaults.addExtraLib(content, uri);
        monaco.typescript.typescriptDefaults.addExtraLib(content, uri);
        loaded++;
      } catch {
        // Ignore single file error
      }
    }

    loadedCount = loaded;
    return loadedCount;
  })();

  return typesLoadPromise;
}

export function getBloxdTypesStatus(): { loadedCount: number; totalCount: number } {
  return {
    loadedCount,
    totalCount: BLOXD_NODE_MODULE_FILES.length,
  };
}
