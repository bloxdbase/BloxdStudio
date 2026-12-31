import * as monaco from 'monaco-editor';
import { loader } from '@monaco-editor/react';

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
        loadedCount = loaded;
        return loadedCount;
      }
    } catch {
      // Offline fallback: keep default completions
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
