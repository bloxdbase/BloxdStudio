import React, { useState, useRef, useEffect } from 'react';
import Editor, { OnMount } from '@monaco-editor/react';
import type * as monaco from 'monaco-editor';
import { StudioScript } from '../../types/bloxd';
import {
  ensureMonacoConfigured,
  loadBloxdNodeModuleTypes,
  getBloxdTypesStatus,
} from '../../utils/monacoSetup';

ensureMonacoConfigured();

export interface ScriptEditorController {
  toggleFind: () => void;
  toggleComment: () => void;
  formatCode: () => void;
  insertTemplate: (templateCode: string) => void;
  insertSnippet: (snippetCode: string) => void;
}

interface ScriptEditorPaneProps {
  script: StudioScript;
  onChangeCode: (scriptId: string, newCode: string) => void;
  controllerRef?: React.MutableRefObject<ScriptEditorController | null>;
}

export const ScriptEditorPane: React.FC<ScriptEditorPaneProps> = ({
  script,
  onChangeCode,
  controllerRef,
}) => {
  const editorRef = useRef<monaco.editor.IStandaloneCodeEditor | null>(null);
  const activeScriptIdRef = useRef(script.id);
  const [cursorLine, setCursorLine] = useState(1);
  const [cursorCol, setCursorCol] = useState(1);
  const [lineCount, setLineCount] = useState(() => script.code.split('\n').length);
  const [typesStatus, setTypesStatus] = useState(() => getBloxdTypesStatus());

  activeScriptIdRef.current = script.id;

  useEffect(() => {
    let mounted = true;
    loadBloxdNodeModuleTypes().then((count) => {
      if (mounted) {
        setTypesStatus({
          loadedCount: count,
          totalCount: getBloxdTypesStatus().totalCount,
        });
      }
    });
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    setLineCount(script.code.split('\n').length);
  }, [script.code]);

  useEffect(() => {
    const editor = editorRef.current;
    if (editor) {
      const pos = editor.getPosition();
      setCursorLine(pos?.lineNumber ?? 1);
      setCursorCol(pos?.column ?? 1);
      const model = editor.getModel();
      if (model) {
        setLineCount(model.getLineCount());
      }
      editor.focus();
    }
  }, [script.id]);

  const applyControllerBindings = () => {
    if (!controllerRef) return;
    controllerRef.current = {
      toggleFind: () => {
        const editor = editorRef.current;
        if (!editor) return;
        editor.focus();
        editor.getAction('actions.find')?.run();
      },
      toggleComment: () => {
        const editor = editorRef.current;
        if (!editor) return;
        editor.focus();
        editor.getAction('editor.action.commentLine')?.run();
      },
      formatCode: () => {
        const editor = editorRef.current;
        if (!editor) return;
        editor.focus();
        editor.getAction('editor.action.formatDocument')?.run();
      },
      insertTemplate: (templateCode: string) => {
        const editor = editorRef.current;
        if (!editor) {
          onChangeCode(activeScriptIdRef.current, templateCode);
          return;
        }
        const model = editor.getModel();
        if (!model) return;
        editor.executeEdits('bloxd-template', [
          {
            range: model.getFullModelRange(),
            text: templateCode,
            forceMoveMarkers: true,
          },
        ]);
        editor.setPosition({ lineNumber: 1, column: 1 });
        editor.focus();
      },
      insertSnippet: (snippetCode: string) => {
        const editor = editorRef.current;
        if (!editor) {
          onChangeCode(activeScriptIdRef.current, snippetCode);
          return;
        }
        const model = editor.getModel();
        const selection = editor.getSelection();
        if (!model || !selection) return;

        const beforeText = model.getValueInRange({
          startLineNumber: selection.startLineNumber,
          startColumn: 1,
          endLineNumber: selection.startLineNumber,
          endColumn: selection.startColumn,
        });
        const afterLineText = model.getLineContent(selection.endLineNumber).slice(selection.endColumn - 1);

        const prefix = beforeText.length > 0 ? '\n' : '';
        const suffix = afterLineText.length > 0 ? '\n' : '';

        editor.executeEdits('bloxd-snippet', [
          {
            range: selection,
            text: prefix + snippetCode + suffix,
            forceMoveMarkers: true,
          },
        ]);
        editor.focus();
      },
    };
  };

  useEffect(() => {
    applyControllerBindings();
  });

  const handleEditorMount: OnMount = (editor) => {
    editorRef.current = editor;
    applyControllerBindings();

    const model = editor.getModel();
    if (model) {
      setLineCount(model.getLineCount());
    }

    editor.onDidChangeCursorPosition((e) => {
      setCursorLine(e.position.lineNumber);
      setCursorCol(e.position.column);
    });

    editor.onDidChangeModelContent(() => {
      const m = editor.getModel();
      if (m) {
        setLineCount(m.getLineCount());
      }
    });

    editor.focus();
  };

  const isTs = script.language === 'typescript';
  const ext = isTs ? 'ts' : 'js';
  const cleanFileName = script.name.replace(/\.(js|ts)$/i, '').replace(/[^a-zA-Z0-9_-]/g, '_') || 'Script';
  const virtualPath = `file:///workspace/${cleanFileName}_${script.id}.${ext}`;

  return (
    <div className="flex-1 h-full w-full flex flex-col bg-white text-[#1f2328] relative overflow-hidden select-text">
      {/* Monaco VS Code Editor Canvas */}
      <div className="flex-1 min-h-0 w-full relative">
        <Editor
          height="100%"
          width="100%"
          path={virtualPath}
          defaultLanguage={isTs ? 'typescript' : 'javascript'}
          language={isTs ? 'typescript' : 'javascript'}
          theme="bloxd-studio-light"
          value={script.code}
          onChange={(value) => {
            onChangeCode(script.id, value ?? '');
          }}
          onMount={handleEditorMount}
          options={{
            automaticLayout: true,
            fontSize: 14,
            lineHeight: 22,
            fontFamily:
              'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace',
            minimap: { enabled: true },
            scrollBeyondLastLine: false,
            tabSize: 2,
            insertSpaces: true,
            wordWrap: 'off',
            smoothScrolling: true,
            cursorBlinking: 'smooth',
            formatOnPaste: true,
            bracketPairColorization: { enabled: true },
            suggestOnTriggerCharacters: true,
            quickSuggestions: {
              other: true,
              comments: false,
              strings: true,
            },
            parameterHints: { enabled: true },
            hover: { enabled: 'on' },
            renderLineHighlight: 'all',
            fixedOverflowWidgets: true,
          }}
        />
      </div>

      {/* Bottom Editor Status Strip */}
      <div className="h-5 px-3 bg-[#f8f9fa] border-t border-[#e5e7eb] flex items-center justify-between text-[10px] text-[#6b7280] select-none shrink-0">
        <div className="flex items-center gap-3">
          <span>{isTs ? 'TypeScript' : 'JavaScript'} · Monaco Editor</span>
          <span className="text-[#0078d4] font-medium">
            {typesStatus.loadedCount > 0
              ? `@bloxd & @plugins types (${typesStatus.loadedCount}/${typesStatus.totalCount})`
              : 'Loading @bloxd & @plugins types...'}
          </span>
        </div>
        <span className="font-mono">
          Ln {cursorLine}, Col {cursorCol} · {lineCount} lines
        </span>
      </div>
    </div>
  );
};
