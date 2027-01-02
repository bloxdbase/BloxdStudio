import React, { useState, useRef, useEffect, useMemo } from 'react';
import Editor from '@monaco-editor/react';
import {
  Send,
  X,
  Check,
  Box,
  Copy,
  FolderPlus,
  Trash2,
  AlertCircle,
  Folder,
  RotateCcw,
  RefreshCw,
  Bug,
  PanelLeftOpen,
  PanelLeftClose,
  FilePenLine,
  Brain,
  Code2,
  Hammer,
  CheckCircle2,
} from 'lucide-react';
import bloxdAiLogo from '../../assets/images/bloxd_ai_logo_1798822175496.jpg';
import confetti from 'canvas-confetti';
import {
  SkyPreset,
  StudioFolder,
  StudioScript,
  ToolType,
  VoxelPosition,
} from '../../types/bloxd';
import {
  AssistantErrorEntry,
  AssistantMode,
  AssistantScriptProposal,
  AssistantVoxelAction,
  buildAssistantContext,
  normalizeAssistantResponse,
  parseBuildBlockCommands,
  sanitizeScriptName,
  summarizeVoxelActions,
} from '../../utils/assistantHelpers';
import { ensureMonacoConfigured, loadBloxdNodeModuleTypes } from '../../utils/monacoSetup';
import { MarkdownMessage } from './MarkdownMessage';

interface AIAssistantPanelProps {
  isOpen: boolean;
  onClose: () => void;
  worldName: string;
  setWorldName: (name: string) => void;
  voxelsCount: number;
  worldDimensions: { width: number; height: number; depth: number };
  skyPreset: SkyPreset;
  activeBlockId: string;
  activeTool: ToolType;
  hoverCoord: VoxelPosition | null;
  hoverBlockId: string | null;
  spawnPoint: VoxelPosition;
  folders: StudioFolder[];
  scripts: StudioScript[];
  activeScript: StudioScript | null;
  recentErrors: AssistantErrorEntry[];
  onClearErrors?: () => void;
  onApplyVoxelActions: (actions: AssistantVoxelAction[], description: string) => void;
  onAddScript?: (name: string, code: string, folderId?: string | null) => void;
  onUpdateScript?: (updated: StudioScript) => void;
  onAddFolder?: (name: string) => void;
}

interface Message {
  id: string;
  sender: 'user' | 'assistant';
  text: string;
  mode?: AssistantMode;
  timestamp: string;
  actions?: AssistantVoxelAction[];
  script?: AssistantScriptProposal;
  draftCode?: string;
  draftScriptName?: string;
  suggestedFolder?: string;
  suggestedWorldName?: string;
  applied?: boolean;
  scriptInserted?: boolean;
  scriptUpdatedTarget?: string;
  folderInserted?: boolean;
  thinkingSteps?: string[];
}

const WELCOME_MESSAGE = `### Bloxd Studio AI Ready

Tell me what game mechanic to script or what structure to build in **your Bloxd world**. I use official **Bloxd.io GameApi** parameters and can build directly with \`build_block_<block>(x, y, z)\` commands.

- Example: \`build_block_generator_spawn_red(0, 1, 0)\` or \`build_block_stone_brick(-4, 0, -4, 4, 0, 4)\`
- Ask for a full game (parkour, Bedwars, PvP, tycoon) and I will write runnable Bloxd.io code.`;

const MODE_LABELS: Record<AssistantMode, string> = {
  code: 'New Script',
  edit: 'Script Edit',
  world: 'World Build',
  debug: 'Debug Fix',
  folder: 'Folder',
  question: 'Answer',
};

export const AIAssistantPanel: React.FC<AIAssistantPanelProps> = ({
  isOpen,
  onClose,
  worldName,
  setWorldName,
  voxelsCount,
  worldDimensions,
  skyPreset,
  activeBlockId,
  activeTool,
  hoverCoord,
  hoverBlockId,
  spawnPoint,
  folders,
  scripts,
  activeScript,
  recentErrors,
  onClearErrors,
  onApplyVoxelActions,
  onAddScript,
  onUpdateScript,
  onAddFolder,
}) => {
  const [messages, setMessages] = useState<Message[]>([
    {
      id: 'welcome',
      sender: 'assistant',
      text: WELCOME_MESSAGE,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    },
  ]);

  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [currentThinkingStep, setCurrentThinkingStep] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [lastPrompt, setLastPrompt] = useState<string | null>(null);
  const [isWide, setIsWide] = useState(false);
  const [autoApplyBuilds, setAutoApplyBuilds] = useState(true);
  const [copiedCodeId, setCopiedCodeId] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const [lastSentTime, setLastSentTime] = useState(0);

  useEffect(() => {
    if (isOpen) {
      ensureMonacoConfigured();
      loadBloxdNodeModuleTypes();
    }
  }, [isOpen]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, isLoading, currentThinkingStep, errorMessage]);

  const contextSnapshot = useMemo(
    () =>
      buildAssistantContext({
        worldName,
        voxelsCount,
        worldDimensions,
        skyPreset,
        spawnPoint,
        activeBlockId,
        activeTool,
        hoverCoord,
        hoverBlockId,
        folders,
        scripts,
        activeScript,
        recentErrors,
      }),
    [
      worldName,
      voxelsCount,
      worldDimensions,
      skyPreset,
      spawnPoint,
      activeBlockId,
      activeTool,
      hoverCoord,
      hoverBlockId,
      folders,
      scripts,
      activeScript,
      recentErrors,
    ]
  );

  if (!isOpen) return null;

  const quickPrompts = [
    ...(recentErrors.length > 0
      ? [
          {
            label: 'Diagnose Error',
            text: `Diagnose and fix the latest Play Solo runtime error: ${recentErrors[recentErrors.length - 1].text}`,
            isError: true,
          },
        ]
      : []),
    ...(activeScript
      ? [
          {
            label: `Explain ${sanitizeScriptName(activeScript.name)}`,
            text: `Explain what the open script "${sanitizeScriptName(activeScript.name)}" does and suggest one concrete improvement.`,
          },
        ]
      : []),
    {
      label: 'Shop & SuperGems',
      text: 'Write a Bloxd monetization script with promptProductPurchase and onPlayerProductPurchased for diamond packs.',
    },
    {
      label: 'Checkpoint System',
      text: 'Write a Bloxd checkpoint and void recovery script that saves player spawn positions.',
    },
    {
      label: 'Medieval Watchtower',
      text: 'Build an 8-block medieval watchtower with stone bricks, glass windows, and battlements near spawn.',
    },
    {
      label: 'Parkour Obby',
      text: 'Create a compact spiral parkour obby with landing pads, a strong jump pad, and a checkpoint block.',
    },
  ];

  const handleSend = async (textToSend?: string, options?: { skipUserBubble?: boolean }) => {
    const promptText = (textToSend ?? input).trim();
    const now = Date.now();
    if (!promptText || isLoading || now - lastSentTime < 400) return;
    setLastSentTime(now);

    setErrorMessage(null);
    setLastPrompt(promptText);
    if (!options?.skipUserBubble) {
      setInput('');
      if (inputRef.current) {
        inputRef.current.style.height = '84px';
      }
    }

    if (!options?.skipUserBubble) {
      const userMsg: Message = {
        id: `${Date.now()}_u`,
        sender: 'user',
        text: promptText,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };
      setMessages((prev) => [...prev, userMsg]);
    }

    // Instant client-side execution when user runs direct `build_block_<block>` commands
    const directBuildActions = parseBuildBlockCommands(
      promptText,
      hoverCoord || spawnPoint || { x: 0, y: 1, z: 0 }
    );
    const isPureBuildCommand =
      directBuildActions.length > 0 &&
      promptText.replace(/build_block_[a-zA-Z0-9_]+(\([^)]*\))?/g, '').replace(/[\s,;]/g, '').length === 0;

    if (isPureBuildCommand) {
      onApplyVoxelActions(directBuildActions, `Command: ${promptText.slice(0, 40)}`);
      const aiMsg: Message = {
        id: `${Date.now()}_a`,
        sender: 'assistant',
        mode: 'world',
        text: `Executed **${directBuildActions.length} block placement${directBuildActions.length === 1 ? '' : 's'}** on **${worldName}** (press **Ctrl+Z** to undo).`,
        actions: directBuildActions,
        applied: true,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };
      setMessages((prev) => [...prev, aiMsg]);
      return;
    }

    const historyPayload = messages
      .filter((m) => m.id !== 'welcome')
      .slice(-8)
      .map((m) => ({
        role: m.sender,
        text: m.script
          ? `${m.text}\n[Proposed script: ${m.script.name}]`
          : m.actions && m.actions.length > 0
          ? `${m.text}\n[Proposed ${m.actions.length} voxel actions]`
          : m.text,
      }));

    setIsLoading(true);
    setCurrentThinkingStep('Reading workspace context and calling Bloxd Studio AI...');

    try {
      const res = await fetch('/api/assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: promptText,
          context: contextSnapshot,
          history: historyPayload,
        }),
      });

      const payload = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(payload.error || `Server returned ${res.status}`);
      }

      const normalized = normalizeAssistantResponse(payload, contextSnapshot);
      const shouldAutoApply = autoApplyBuilds && normalized.actions.length > 0;
      if (shouldAutoApply) {
        const label = normalized.suggestedWorldName || promptText.slice(0, 32);
        onApplyVoxelActions(normalized.actions, `AI Build: ${label}`);
        if (normalized.suggestedWorldName) {
          setWorldName(normalized.suggestedWorldName);
        }
      }

      const aiMsg: Message = {
        id: `${Date.now()}_a`,
        sender: 'assistant',
        mode: normalized.mode,
        text: normalized.message,
        actions: normalized.actions,
        script: normalized.script,
        draftCode: normalized.script?.code,
        draftScriptName: normalized.script ? sanitizeScriptName(normalized.script.name) : undefined,
        suggestedFolder: normalized.suggestedFolder,
        suggestedWorldName: normalized.suggestedWorldName,
        applied: shouldAutoApply,
        scriptInserted: false,
        folderInserted: false,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        thinkingSteps: normalized.thinkingSteps,
      };

      setMessages((prev) => [...prev, aiMsg]);
    } catch (err: any) {
      setErrorMessage(err?.message || 'Failed to connect to Bloxd Studio AI.');
    } finally {
      setIsLoading(false);
      setCurrentThinkingStep(null);
    }
  };

  const handleApplyVoxels = (msg: Message) => {
    if (!msg.actions || msg.actions.length === 0) return;

    const cleanSummary = msg.suggestedWorldName || msg.text.replace(/[#*`]/g, '').slice(0, 32);
    onApplyVoxelActions(msg.actions, `Bloxd Studio AI Build: ${cleanSummary}`);

    if (msg.suggestedWorldName) {
      setWorldName(msg.suggestedWorldName);
    }

    try {
      confetti({
        particleCount: 50,
        spread: 55,
        origin: { y: 0.7 },
      });
    } catch {
      // Ignore confetti errors
    }

    setMessages((prev) =>
      prev.map((m) => (m.id === msg.id ? { ...m, applied: true } : m))
    );
  };

  const resolveFolderId = (folderName?: string): string | null => {
    if (!folderName) return null;
    const match = folders.find(
      (f) => f.name.trim().toLowerCase() === folderName.trim().toLowerCase()
    );
    return match ? match.id : null;
  };

  const handleInsertScript = (msg: Message) => {
    if (!msg.script || !onAddScript) return;
    const codeToInsert = msg.draftCode ?? msg.script.code;
    const nameToInsert = sanitizeScriptName(msg.draftScriptName ?? msg.script.name);
    const folderId = resolveFolderId(msg.script.folderName);
    onAddScript(nameToInsert, codeToInsert, folderId);
    setMessages((prev) =>
      prev.map((m) => (m.id === msg.id ? { ...m, scriptInserted: true } : m))
    );
  };

  const handleApplyToOpenScript = (msg: Message) => {
    if (!msg.script || !onUpdateScript) return;
    const targetId = msg.script.targetScriptId || activeScript?.id;
    const targetScript =
      scripts.find((s) => s.id === targetId) || (activeScript ? activeScript : null);
    if (!targetScript) return;

    const codeToApply = msg.draftCode ?? msg.script.code;
    onUpdateScript({
      ...targetScript,
      code: codeToApply,
    });
    setMessages((prev) =>
      prev.map((m) =>
        m.id === msg.id ? { ...m, scriptUpdatedTarget: sanitizeScriptName(targetScript.name) } : m
      )
    );
  };

  const handleDraftCodeChange = (msgId: string, nextCode: string) => {
    setMessages((prev) =>
      prev.map((m) => (m.id === msgId ? { ...m, draftCode: nextCode } : m))
    );
  };

  const handleDraftNameChange = (msgId: string, nextName: string) => {
    setMessages((prev) =>
      prev.map((m) => (m.id === msgId ? { ...m, draftScriptName: nextName } : m))
    );
  };

  const handleResetDraft = (msg: Message) => {
    if (!msg.script) return;
    setMessages((prev) =>
      prev.map((m) =>
        m.id === msg.id
          ? {
              ...m,
              draftCode: msg.script!.code,
              draftScriptName: sanitizeScriptName(msg.script!.name),
            }
          : m
      )
    );
  };

  const handleInsertFolder = (msg: Message) => {
    if (!msg.suggestedFolder || !onAddFolder) return;
    onAddFolder(msg.suggestedFolder);
    setMessages((prev) =>
      prev.map((m) => (m.id === msg.id ? { ...m, folderInserted: true } : m))
    );
  };

  const handleCopyCode = (id: string, code: string) => {
    navigator.clipboard?.writeText(code).catch(() => {});
    setCopiedCodeId(id);
    setTimeout(() => setCopiedCodeId(null), 1800);
  };

  const handleClearChat = () => {
    setErrorMessage(null);
    setLastPrompt(null);
    setMessages([
      {
        id: 'welcome',
        sender: 'assistant',
        text: `**Chat cleared.** Active context loaded from **${worldName}**${
          activeScript ? ` and **${sanitizeScriptName(activeScript.name)}**` : ''
        }. What would you like to build or code next?`,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      },
    ]);
  };

  const panelWidthClass = isWide
    ? 'w-[92vw] sm:w-[580px] lg:w-[700px]'
    : 'w-[90vw] sm:w-[440px] lg:w-[480px]';

  return (
    <aside
      className={`h-full shrink-0 border-r border-[#27272a] bg-[#121214] flex flex-col overflow-hidden text-[#e2e8f0] transition-[width] duration-150 shadow-2xl ${panelWidthClass}`}
      aria-label="Bloxd Studio AI Dock"
    >
      {/* Bloxd.io Dark Header */}
      <div className="px-4 py-3 bg-[#18181b] border-b border-[#27272a] flex items-center justify-between shrink-0 select-none">
        <div className="flex items-center gap-2.5 min-w-0">
          <img
            src={bloxdAiLogo}
            alt="Bloxd Studio AI"
            referrerPolicy="no-referrer"
            className="w-7 h-7 rounded-lg object-cover border border-sky-500/40 shrink-0"
            draggable={false}
          />
          <div className="min-w-0">
            <div className="tracking-tight text-sm font-bold text-white truncate">
              Bloxd Studio AI
            </div>
            <div className="text-[11px] text-zinc-400 truncate">
              GameApi Coder &amp; build_block World Builder
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1 text-zinc-400 shrink-0">
          <button
            onClick={() => setIsWide((v) => !v)}
            className="p-1 hover:text-white hover:bg-zinc-800 rounded transition-colors hidden sm:inline-flex"
            title={isWide ? 'Compact Dock Width' : 'Expand Dock Width for Code Review'}
          >
            {isWide ? (
              <PanelLeftClose className="w-3.5 h-3.5" />
            ) : (
              <PanelLeftOpen className="w-3.5 h-3.5" />
            )}
          </button>
          <button
            onClick={handleClearChat}
            className="p-1 hover:text-white hover:bg-zinc-800 rounded transition-colors"
            title="Clear Chat"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={onClose}
            className="p-1 hover:text-white hover:bg-zinc-800 rounded transition-colors"
            title="Collapse Bloxd Studio AI Dock"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <>
          {/* Live Context Strip */}
          <div className="px-3 py-1.5 bg-[#18181b]/80 border-b border-[#27272a] flex items-center gap-1.5 overflow-x-auto text-[10px] shrink-0 no-scrollbar select-none">
            <span
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#202024] border border-[#3f3f46] text-zinc-300 whitespace-nowrap"
              title={`World: ${worldName} (${voxelsCount} voxels)`}
            >
              <Box className="w-3 h-3 text-[#38bdf8]" />
              <span>{worldName}</span>
              <span className="text-zinc-500">· {voxelsCount}</span>
            </span>

            {activeScript ? (
              <span
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-950/60 border border-emerald-800/60 text-emerald-300 whitespace-nowrap"
                title={`Active open script: ${sanitizeScriptName(activeScript.name)}`}
              >
                <i className="fa-solid fa-scroll text-[10px]" />
                <span>{sanitizeScriptName(activeScript.name)}</span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#202024] border border-[#3f3f46] text-zinc-400 whitespace-nowrap">
                <span>Block: {activeBlockId}</span>
              </span>
            )}

            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#202024] border border-[#3f3f46] text-zinc-400 whitespace-nowrap">
              <span>{scripts.length} scripts</span>
            </span>

            {recentErrors.length > 0 && (
              <div className="inline-flex items-center gap-1 whitespace-nowrap">
                <button
                  onClick={() =>
                    handleSend(
                      `Diagnose and fix the latest Play Solo runtime error: ${
                        recentErrors[recentErrors.length - 1].text
                      }`
                    )
                  }
                  disabled={isLoading}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-rose-950/70 hover:bg-rose-900/80 border border-rose-700/70 text-rose-300 transition-colors"
                  title="Ask Bloxd Studio AI to diagnose error"
                >
                  <Bug className="w-3 h-3" />
                  <span>
                    {recentErrors.length} error{recentErrors.length > 1 ? 's' : ''}
                  </span>
                </button>
                {onClearErrors && (
                  <button
                    onClick={onClearErrors}
                    className="p-0.5 text-zinc-500 hover:text-zinc-300"
                    title="Dismiss error badge"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Chat Messages */}
          <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 space-y-4 text-xs">
            {messages.map((msg) => {
              const isDirty =
                msg.script &&
                ((msg.draftCode ?? msg.script.code) !== msg.script.code ||
                  sanitizeScriptName(msg.draftScriptName ?? msg.script.name) !==
                    sanitizeScriptName(msg.script.name));
              const updateTargetScript = msg.script
                ? scripts.find((s) => s.id === msg.script!.targetScriptId) || activeScript
                : null;
              const actionSummary =
                msg.actions && msg.actions.length > 0
                  ? summarizeVoxelActions(msg.actions)
                  : [];

              return (
                <div
                  key={msg.id}
                  className={`flex flex-col ${
                    msg.sender === 'user' ? 'items-end' : 'items-start'
                  }`}
                >
                  <div
                    className={`${
                      msg.script ? 'w-full' : 'max-w-[95%]'
                    } rounded-2xl px-4 py-3 ${
                      msg.sender === 'user'
                        ? 'bg-[#0284c7] text-white rounded-br-xs shadow-md'
                        : 'bg-[#18181b] border border-[#27272a] text-zinc-200 rounded-bl-xs shadow-md'
                    }`}
                  >
                    {msg.sender === 'assistant' && msg.mode && (
                      <div className="mb-2 flex items-center justify-between">
                        <span className="text-[9.5px] uppercase tracking-wider font-bold text-[#34d399] bg-[#064e3b]/80 border border-[#059669]/60 px-2 py-0.5 rounded">
                          {MODE_LABELS[msg.mode]}
                        </span>
                        {msg.thinkingSteps && msg.thinkingSteps.length > 0 && (
                          <span className="text-[10px] text-zinc-400 flex items-center gap-1 font-mono">
                            <Brain className="w-3 h-3 text-[#38bdf8]" />
                            <span>Thought &amp; Executed</span>
                          </span>
                        )}
                      </div>
                    )}

                    {/* ChatGPT Thinking Accordion / Preview */}
                    {msg.sender === 'assistant' && msg.thinkingSteps && msg.thinkingSteps.length > 0 && (
                      <details className="mb-2.5 rounded-lg bg-[#121214] border border-[#27272a] px-2.5 py-1.5 text-[11px] text-zinc-400 open:bg-[#151518] transition-colors">
                        <summary className="cursor-pointer font-medium text-zinc-300 flex items-center gap-1.5 select-none">
                          <Brain className="w-3 h-3 text-[#38bdf8]" />
                          <span>Thought Process &amp; API Verification</span>
                        </summary>
                        <ul className="mt-1.5 pl-4 space-y-1 list-disc text-zinc-400 text-[10.5px] font-mono">
                          {msg.thinkingSteps.map((step, sIdx) => (
                            <li key={sIdx}>{step}</li>
                          ))}
                        </ul>
                      </details>
                    )}

                    <MarkdownMessage content={msg.text} tone={msg.sender} />

                    {/* 3D Voxel Blueprint Action Card */}
                    {msg.actions && msg.actions.length > 0 && (
                      <div className="mt-3.5 pt-3 border-t border-[#27272a] space-y-2.5 select-none">
                        <div className="flex items-center justify-between text-[11px] text-[#38bdf8] font-mono">
                          <span className="flex items-center gap-1.5">
                            <Box className="w-3.5 h-3.5" />
                            <span>{msg.actions.length} voxel actions planned</span>
                          </span>
                          {msg.suggestedWorldName && (
                            <span className="text-zinc-400 truncate max-w-[160px]">
                              {msg.suggestedWorldName}
                            </span>
                          )}
                        </div>

                        {actionSummary.length > 0 && (
                          <div className="flex flex-wrap gap-1">
                            {actionSummary.slice(0, 6).map((s) => (
                              <span
                                key={`${s.type}:${s.blockId}`}
                                className="text-[10px] font-mono bg-[#121214] border border-[#27272a] text-zinc-300 px-1.5 py-0.5 rounded"
                              >
                                {s.type === 'remove' ? '-' : '+'}
                                {s.count} {s.blockId}
                              </span>
                            ))}
                            {actionSummary.length > 6 && (
                              <span className="text-[10px] font-mono text-zinc-500 px-1 py-0.5">
                                +{actionSummary.length - 6} more
                              </span>
                            )}
                          </div>
                        )}

                        <button
                          onClick={() => handleApplyVoxels(msg)}
                          disabled={msg.applied}
                          className={`w-full py-2 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 transition-all shadow-sm ${
                            msg.applied
                              ? 'bg-emerald-950/80 text-emerald-300 border border-emerald-700/60 cursor-default'
                              : 'bg-gradient-to-r from-emerald-600 to-teal-700 hover:from-emerald-500 hover:to-teal-600 text-white shadow-md'
                          }`}
                        >
                          {msg.applied ? (
                            <>
                              <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                              <span>Built in World</span>
                            </>
                          ) : (
                            <>
                              <Hammer className="w-4 h-4 text-emerald-300" />
                              <span>Build in World (+{msg.actions.length} voxels)</span>
                            </>
                          )}
                        </button>
                      </div>
                    )}

                    {/* Editable Monaco Script Proposal Card */}
                    {msg.script && (
                      <div className="mt-3.5 pt-3 border-t border-[#27272a] space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 min-w-0 flex-1">
                            <Code2 className="w-4 h-4 text-emerald-400 shrink-0" />
                            <input
                              type="text"
                              value={msg.draftScriptName ?? sanitizeScriptName(msg.script.name)}
                              onChange={(e) => handleDraftNameChange(msg.id, e.target.value)}
                              aria-label="Proposed script name"
                              className="bg-[#121214] border border-[#3f3f46] focus:border-[#0284c7] rounded px-2 py-1 text-[11px] font-mono text-emerald-300 outline-none min-w-0 w-full max-w-[200px]"
                            />
                            {isDirty && (
                              <span className="text-[9.5px] text-amber-300 bg-amber-950/50 border border-amber-700/50 px-1.5 py-0.5 rounded shrink-0">
                                Edited
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            {msg.script.folderName && (
                              <span className="text-[10px] bg-[#172536] text-sky-300 border border-sky-800/60 px-1.5 py-0.5 rounded">
                                {msg.script.folderName}
                              </span>
                            )}
                            {isDirty && (
                              <button
                                onClick={() => handleResetDraft(msg)}
                                className="p-1 text-zinc-400 hover:text-white bg-zinc-800 hover:bg-zinc-700 rounded text-[10px] flex items-center gap-1"
                                title="Reset edits to original proposal"
                              >
                                <RotateCcw className="w-3 h-3" />
                              </button>
                            )}
                            <button
                              onClick={() =>
                                handleCopyCode(msg.id, msg.draftCode ?? msg.script!.code)
                              }
                              className="px-2 py-1 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 rounded text-[10px] flex items-center gap-1"
                              title="Copy Code"
                            >
                              {copiedCodeId === msg.id ? (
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
                          </div>
                        </div>

                        {msg.script.description && (
                          <p className="text-[11px] text-zinc-300">{msg.script.description}</p>
                        )}

                        {/* Editable Syntax-Highlighted Monaco Editor */}
                        <div className="rounded-xl overflow-hidden border border-[#3f3f46] bg-[#18181b]">
                          <div className="px-3 py-1.5 bg-[#202024] border-b border-[#27272a] flex items-center justify-between text-[10px] text-zinc-400 select-none">
                            <span className="font-medium flex items-center gap-1.5">
                              <Code2 className="w-3 h-3 text-emerald-400" />
                              <span>Editable Monaco Preview · Bloxd GameApi IntelliSense</span>
                            </span>
                            <span className="font-mono">
                              {(msg.draftCode ?? msg.script.code).split('\n').length} lines
                            </span>
                          </div>
                          <div className={isWide ? 'h-64' : 'h-52'}>
                            <Editor
                              height="100%"
                              defaultLanguage="javascript"
                              theme="vs-dark"
                              path={`file:///bloxd-studio-ai/${msg.id}.js`}
                              value={msg.draftCode ?? msg.script.code}
                              onChange={(val) => handleDraftCodeChange(msg.id, val ?? '')}
                              options={{
                                minimap: { enabled: false },
                                fontSize: 12,
                                lineNumbers: 'on',
                                scrollBeyondLastLine: false,
                                automaticLayout: true,
                                wordWrap: 'on',
                                tabSize: 2,
                                folding: true,
                                renderLineHighlight: 'line',
                                hover: { enabled: 'on' },
                                quickSuggestions: { other: true, comments: false, strings: false },
                                padding: { top: 8, bottom: 8 },
                              }}
                            />
                          </div>
                        </div>

                        {msg.script.assumptions && msg.script.assumptions.length > 0 && (
                          <div className="rounded-xl bg-[#121214] border border-[#27272a] px-3 py-2 text-[10.5px] text-zinc-300 space-y-1">
                            <div className="font-semibold text-zinc-200">
                              API Assumptions &amp; Notes
                            </div>
                            <ul className="list-disc pl-4 space-y-0.5 text-zinc-400">
                              {msg.script.assumptions.map((note, idx) => (
                                <li key={idx}>{note}</li>
                              ))}
                            </ul>
                          </div>
                        )}

                        <div className="flex flex-wrap items-center gap-2 pt-1 select-none">
                          {updateTargetScript && onUpdateScript && (
                            <button
                              onClick={() => handleApplyToOpenScript(msg)}
                              disabled={Boolean(msg.scriptUpdatedTarget)}
                              className={`flex-1 min-w-[140px] py-2 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-all shadow-sm ${
                                msg.scriptUpdatedTarget
                                  ? 'bg-emerald-950/80 text-emerald-300 border border-emerald-700/60'
                                  : msg.script.targetMode === 'update'
                                  ? 'bg-[#0284c7] hover:bg-[#0369a1] text-white shadow-md'
                                  : 'bg-[#27272a] hover:bg-[#3f3f46] text-zinc-100 border border-[#52525b]'
                              }`}
                            >
                              {msg.scriptUpdatedTarget ? (
                                <>
                                  <Check className="w-3.5 h-3.5" />
                                  <span>Applied to {msg.scriptUpdatedTarget}</span>
                                </>
                              ) : (
                                <>
                                  <FilePenLine className="w-3.5 h-3.5" />
                                  <span>
                                    Apply to &ldquo;{sanitizeScriptName(updateTargetScript.name)}
                                    &rdquo;
                                  </span>
                                </>
                              )}
                            </button>
                          )}

                          {onAddScript && (
                            <button
                              onClick={() => handleInsertScript(msg)}
                              disabled={msg.scriptInserted}
                              className={`flex-1 min-w-[140px] py-2 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-all shadow-sm ${
                                msg.scriptInserted
                                  ? 'bg-emerald-950/80 text-emerald-300 border border-emerald-700/60'
                                  : 'bg-gradient-to-r from-emerald-600 to-teal-700 hover:from-emerald-500 hover:to-teal-600 text-white shadow-md'
                              }`}
                            >
                              {msg.scriptInserted ? (
                                <>
                                  <Check className="w-3.5 h-3.5" />
                                  <span>Added to Explorer</span>
                                </>
                              ) : (
                                <>
                                  <i className="fa-solid fa-scroll text-xs" />
                                  <span>Insert New Script</span>
                                </>
                              )}
                            </button>
                          )}
                        </div>
                      </div>
                    )}

                    {/* Suggested Folder Card */}
                    {msg.suggestedFolder && onAddFolder && (
                      <div className="mt-3.5 pt-3 border-t border-[#27272a] space-y-2 select-none">
                        <div className="flex items-center justify-between text-[11px] text-amber-400 font-mono">
                          <span className="flex items-center gap-1.5">
                            <Folder className="w-3.5 h-3.5" />
                            <span>Folder: {msg.suggestedFolder}</span>
                          </span>
                        </div>

                        <button
                          onClick={() => handleInsertFolder(msg)}
                          disabled={msg.folderInserted}
                          className={`w-full py-2 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-all shadow-sm ${
                            msg.folderInserted
                              ? 'bg-emerald-950/80 text-emerald-300 border border-emerald-700/60'
                              : 'bg-zinc-800 hover:bg-zinc-700 border border-zinc-600 text-white'
                          }`}
                        >
                          {msg.folderInserted ? (
                            <>
                              <Check className="w-3.5 h-3.5" />
                              <span>Folder Added to Explorer</span>
                            </>
                          ) : (
                            <>
                              <FolderPlus className="w-3.5 h-3.5 text-amber-400" />
                              <span>Create Folder &ldquo;{msg.suggestedFolder}&rdquo;</span>
                            </>
                          )}
                        </button>
                      </div>
                    )}
                  </div>
                  <span className="text-[10px] text-zinc-500 mt-1 px-1 select-none">
                    {msg.timestamp}
                  </span>
                </div>
              );
            })}

            {/* Active Request Indicator */}
            {isLoading && (
              <div className="flex items-start gap-2 select-none">
                <div className="bg-[#18181b] border border-[#27272a] rounded-xl px-4 py-3 text-xs text-zinc-300 flex items-center gap-3">
                  <Brain className="w-4 h-4 text-[#38bdf8] shrink-0" />
                  <div className="space-y-0.5">
                    <div className="font-semibold text-white">
                      Bloxd Studio AI is working...
                    </div>
                    {currentThinkingStep && (
                      <div className="text-[11px] text-zinc-400">
                        {currentThinkingStep}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}

            {errorMessage && (
              <div className="p-3 bg-rose-950/60 border border-rose-800/80 rounded-xl text-rose-200 text-xs flex items-start gap-2 shadow-md">
                <AlertCircle className="w-4 h-4 shrink-0 text-rose-400 mt-0.5" />
                <div className="flex-1 leading-snug space-y-1.5">
                  <div className="font-semibold text-rose-300">Bloxd Studio AI Error</div>
                  <div>{errorMessage}</div>
                  {lastPrompt && (
                    <button
                      onClick={() => handleSend(lastPrompt, { skipUserBubble: true })}
                      disabled={isLoading}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded bg-rose-900/60 hover:bg-rose-800/80 border border-rose-700/70 text-[10.5px] font-medium text-rose-100 transition-colors"
                    >
                      <RefreshCw className="w-3 h-3" />
                      <span>Retry</span>
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Prompt Suggestion Chips */}
          <div className="px-3.5 py-2 bg-[#18181b] border-t border-[#27272a] flex items-center gap-2 overflow-x-auto text-[11px] no-scrollbar select-none shrink-0">
            {quickPrompts.map((qp, i) => (
              <button
                key={i}
                onClick={() => handleSend(qp.text)}
                disabled={isLoading}
                className={`whitespace-nowrap px-3 py-1 rounded-full transition-colors text-[10.5px] font-medium border ${
                  'isError' in qp && qp.isError
                    ? 'bg-rose-950/60 hover:bg-rose-900/70 text-rose-200 border-rose-700/70'
                    : 'bg-[#202024] hover:bg-[#27272a] text-zinc-300 hover:text-white border-[#3f3f46]'
                }`}
              >
                {qp.label}
              </button>
            ))}
          </div>

          {/* Larger Bloxd.io-Style Chat Input Box */}
          <div className="p-3.5 bg-[#18181b] border-t border-[#27272a] space-y-2 shrink-0">
            <div className="flex items-end gap-2.5">
              <textarea
                ref={inputRef}
                rows={3}
                placeholder={
                  activeScript
                    ? `Tell Bloxd Studio AI how to edit ${sanitizeScriptName(activeScript.name)}, build with build_block_<block>(x,y,z), or write a game...`
                    : 'Tell Bloxd Studio AI what to build (e.g. build_block_generator_spawn_red(0,1,0)) or what Bloxd.io game to code...'
                }
                value={input}
                onChange={(e) => {
                  setInput(e.target.value);
                  e.target.style.height = 'auto';
                  e.target.style.height = `${Math.min(220, Math.max(84, e.target.scrollHeight))}px`;
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    handleSend();
                  }
                }}
                disabled={isLoading}
                className="flex-1 bg-[#121214] border border-[#3f3f46] rounded-xl px-4 py-3 text-[13px] leading-relaxed text-white placeholder-zinc-500 outline-none focus:border-[#0284c7] transition-colors resize-y min-h-[84px] max-h-[220px]"
              />
              <button
                onClick={() => handleSend()}
                disabled={!input.trim() || isLoading}
                className="h-11 w-11 bg-[#0284c7] hover:bg-[#0369a1] disabled:opacity-40 text-white rounded-xl transition-colors shrink-0 flex items-center justify-center"
                title="Send to Bloxd Studio AI (Enter)"
              >
                <Send className="w-4 h-4" />
              </button>
            </div>
            <div className="flex items-center justify-between text-[11px] text-zinc-400 select-none">
              <label className="inline-flex items-center gap-1.5 cursor-pointer hover:text-zinc-200">
                <input
                  type="checkbox"
                  checked={autoApplyBuilds}
                  onChange={(e) => setAutoApplyBuilds(e.target.checked)}
                  className="accent-[#0284c7] rounded"
                />
                <span>Auto-apply builds to {worldName}</span>
              </label>
              <span className="font-mono text-[10px] text-zinc-500">
                Enter send · Shift+Enter newline
              </span>
            </div>
          </div>
      </>
    </aside>
  );
};
