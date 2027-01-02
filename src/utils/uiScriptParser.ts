import { StudioScript } from '../types/bloxd';

export interface ParsedTextSpan {
  str: string;
  style?: {
    color?: string;
    fontWeight?: string;
    fontSize?: string;
  };
}

export interface ParsedCustomButton {
  id: string;
  icon?: string;
  keycode?: string;
  description?: string;
}

export interface ParsedMiddleTextItem {
  spans: ParsedTextSpan[];
  durationMs: number;
}

export interface ParsedBloxdUiState {
  customButtons: ParsedCustomButton[];
  middleTextQueue: ParsedMiddleTextItem[];
  rightInfoText: ParsedTextSpan[];
  hasAnyUi: boolean;
}

type UiOptionKey =
  | 'customButtons'
  | 'middleTextTop'
  | 'middleTextUpper'
  | 'middleTextLower'
  | 'RightInfoText';

const UI_OPTION_KEYS: UiOptionKey[] = [
  'customButtons',
  'middleTextTop',
  'middleTextUpper',
  'middleTextLower',
  'RightInfoText',
];

/**
 * Strips JS/TS line and block comments without touching string literals.
 */
function stripCommentsPreservingStrings(code: string): string {
  let out = '';
  let i = 0;
  const len = code.length;

  while (i < len) {
    const ch = code[i];
    const next = code[i + 1];

    if (ch === '"' || ch === "'" || ch === '`') {
      const quote = ch;
      out += ch;
      i++;
      while (i < len) {
        const c = code[i];
        out += c;
        if (c === '\\' && i + 1 < len) {
          out += code[i + 1];
          i += 2;
          continue;
        }
        i++;
        if (c === quote) break;
      }
      continue;
    }

    if (ch === '/' && next === '/') {
      while (i < len && code[i] !== '\n') i++;
      continue;
    }

    if (ch === '/' && next === '*') {
      i += 2;
      while (i < len && !(code[i] === '*' && code[i + 1] === '/')) i++;
      i += 2;
      continue;
    }

    out += ch;
    i++;
  }

  return out;
}

/**
 * Reads a balanced delimiter block ([...], {...}, (...)) starting at startIdx.
 */
function extractBalanced(
  code: string,
  startIdx: number,
  openChar: string,
  closeChar: string
): { content: string; endIdx: number } | null {
  if (code[startIdx] !== openChar) return null;
  let depth = 0;
  let i = startIdx;
  const len = code.length;

  while (i < len) {
    const ch = code[i];
    if (ch === '"' || ch === "'" || ch === '`') {
      const quote = ch;
      i++;
      while (i < len) {
        if (code[i] === '\\' && i + 1 < len) {
          i += 2;
          continue;
        }
        if (code[i] === quote) {
          i++;
          break;
        }
        i++;
      }
      continue;
    }

    if (ch === openChar) depth++;
    else if (ch === closeChar) {
      depth--;
      if (depth === 0) {
        return { content: code.slice(startIdx + 1, i), endIdx: i };
      }
    }
    i++;
  }

  return null;
}

function unescapeJsString(raw: string): string {
  return raw.replace(/\\(n|r|t|\\|"|'|`)/g, (_m, seq: string) => {
    switch (seq) {
      case 'n':
        return '\n';
      case 'r':
        return '\r';
      case 't':
        return '\t';
      default:
        return seq;
    }
  });
}

/**
 * Splits a comma-separated list at nesting depth 0 (safe for strings & nested objects/arrays).
 */
function splitTopLevel(input: string, delimiter = ','): string[] {
  const parts: string[] = [];
  let depth = 0;
  let start = 0;
  let i = 0;

  while (i < input.length) {
    const ch = input[i];
    if (ch === '"' || ch === "'" || ch === '`') {
      const quote = ch;
      i++;
      while (i < input.length) {
        if (input[i] === '\\' && i + 1 < input.length) {
          i += 2;
          continue;
        }
        if (input[i] === quote) {
          i++;
          break;
        }
        i++;
      }
      continue;
    }

    if (ch === '{' || ch === '[' || ch === '(') depth++;
    else if (ch === '}' || ch === ']' || ch === ')') depth = Math.max(0, depth - 1);
    else if (ch === delimiter && depth === 0) {
      const piece = input.slice(start, i).trim();
      if (piece) parts.push(piece);
      start = i + 1;
    }
    i++;
  }

  const tail = input.slice(start).trim();
  if (tail) parts.push(tail);
  return parts;
}

function parseStringLiteral(expr: string): string | null {
  const trimmed = expr.trim();
  if (trimmed.length < 2) return null;
  const first = trimmed[0];
  const last = trimmed[trimmed.length - 1];
  if ((first === '"' || first === "'" || first === '`') && last === first) {
    return unescapeJsString(trimmed.slice(1, -1));
  }
  return null;
}

function parseObjectProps(objectBody: string): Record<string, string> {
  const map: Record<string, string> = {};
  const entries = splitTopLevel(objectBody, ',');

  for (const entry of entries) {
    const colonIdx = findTopLevelColon(entry);
    if (colonIdx === -1) continue;
    const rawKey = entry.slice(0, colonIdx).trim();
    const rawVal = entry.slice(colonIdx + 1).trim();
    const key = parseStringLiteral(rawKey) ?? rawKey;
    if (key) {
      map[key] = rawVal;
    }
  }
  return map;
}

function findTopLevelColon(entry: string): number {
  let depth = 0;
  let i = 0;
  while (i < entry.length) {
    const ch = entry[i];
    if (ch === '"' || ch === "'" || ch === '`') {
      const quote = ch;
      i++;
      while (i < entry.length) {
        if (entry[i] === '\\' && i + 1 < entry.length) {
          i += 2;
          continue;
        }
        if (entry[i] === quote) {
          i++;
          break;
        }
        i++;
      }
      continue;
    }
    if (ch === '{' || ch === '[' || ch === '(') depth++;
    else if (ch === '}' || ch === ']' || ch === ')') depth = Math.max(0, depth - 1);
    else if (ch === ':' && depth === 0) return i;
    i++;
  }
  return -1;
}

/**
 * Resolves a simple const/let/var identifier referencing an array literal or string literal.
 */
function findDeclaredValue(code: string, identifier: string): string | null {
  const escaped = identifier.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const declRegex = new RegExp(`\\b(?:const|let|var)\\s+${escaped}\\s*=\\s*`, 'm');
  const match = declRegex.exec(code);
  if (!match) return null;

  let idx = match.index + match[0].length;
  while (idx < code.length && /\s/.test(code[idx])) idx++;

  const ch = code[idx];
  if (ch === '[') {
    const block = extractBalanced(code, idx, '[', ']');
    return block ? `[${block.content}]` : null;
  }
  if (ch === '"' || ch === "'" || ch === '`') {
    const quote = ch;
    let i = idx + 1;
    while (i < code.length) {
      if (code[i] === '\\' && i + 1 < code.length) {
        i += 2;
        continue;
      }
      if (code[i] === quote) {
        return code.slice(idx, i + 1);
      }
      i++;
    }
  }
  return null;
}

function parseTextSpans(rawExpr: string, code: string): ParsedTextSpan[] {
  let expr = rawExpr.trim();
  if (/^[a-zA-Z_$][a-zA-Z0-9_$]*$/.test(expr)) {
    const resolved = findDeclaredValue(code, expr);
    if (resolved) expr = resolved;
  }

  const singleStr = parseStringLiteral(expr);
  if (singleStr !== null) {
    return singleStr ? [{ str: singleStr }] : [];
  }

  if (expr.startsWith('[') && expr.endsWith(']')) {
    const inner = expr.slice(1, -1);
    const items = splitTopLevel(inner, ',');
    const spans: ParsedTextSpan[] = [];

    for (const item of items) {
      const strItem = parseStringLiteral(item);
      if (strItem !== null) {
        spans.push({ str: strItem });
        continue;
      }

      if (item.startsWith('{') && item.endsWith('}')) {
        const props = parseObjectProps(item.slice(1, -1));
        const text = props.str ? parseStringLiteral(props.str) : null;
        if (text === null) continue;

        let style: ParsedTextSpan['style'];
        if (props.style && props.style.startsWith('{') && props.style.endsWith('}')) {
          const styleProps = parseObjectProps(props.style.slice(1, -1));
          const color = styleProps.color ? parseStringLiteral(styleProps.color) ?? undefined : undefined;
          const fontWeight = styleProps.fontWeight
            ? parseStringLiteral(styleProps.fontWeight) ?? styleProps.fontWeight
            : undefined;
          const fontSize = styleProps.fontSize
            ? parseStringLiteral(styleProps.fontSize) ?? undefined
            : undefined;
          if (color || fontWeight || fontSize) {
            style = { color, fontWeight, fontSize };
          }
        }
        spans.push({ str: text, style });
      }
    }
    return spans;
  }

  return [];
}

function parseCustomButtons(rawExpr: string, code: string): ParsedCustomButton[] {
  let expr = rawExpr.trim();
  if (/^[a-zA-Z_$][a-zA-Z0-9_$]*$/.test(expr)) {
    const resolved = findDeclaredValue(code, expr);
    if (resolved) expr = resolved;
  }

  if (!expr.startsWith('[') || !expr.endsWith(']')) return [];
  const items = splitTopLevel(expr.slice(1, -1), ',');
  const buttons: ParsedCustomButton[] = [];

  for (let idx = 0; idx < items.length; idx++) {
    const item = items[idx].trim();
    if (!item.startsWith('{') || !item.endsWith('}')) continue;
    const props = parseObjectProps(item.slice(1, -1));
    const id = (props.id ? parseStringLiteral(props.id) : null) || `btn_${idx}`;
    const icon = props.icon ? parseStringLiteral(props.icon) ?? undefined : undefined;
    const keycode = props.keycode ? parseStringLiteral(props.keycode) ?? undefined : undefined;
    const description = props.description
      ? parseStringLiteral(props.description) ?? undefined
      : undefined;
    buttons.push({ id, icon, keycode, description });
  }

  return buttons;
}

interface ExtractedUiCall {
  key: UiOptionKey | 'queueMiddleText';
  valueExpr: string;
  durationMs?: number;
}

function extractUiCalls(code: string): ExtractedUiCall[] {
  const indexed: Array<{ index: number; call: ExtractedUiCall }> = [];

  const optionRegex = /\bapi\.setClientOption\s*\(/g;
  let match: RegExpExecArray | null;
  while ((match = optionRegex.exec(code)) !== null) {
    const openIdx = match.index + match[0].length - 1;
    const balanced = extractBalanced(code, openIdx, '(', ')');
    if (!balanced) continue;

    const args = splitTopLevel(balanced.content, ',');
    if (args.length < 3) continue;
    const optionKey = parseStringLiteral(args[1]);
    if (!optionKey || !UI_OPTION_KEYS.includes(optionKey as UiOptionKey)) continue;

    indexed.push({
      index: match.index,
      call: {
        key: optionKey as UiOptionKey,
        valueExpr: args[2],
      },
    });
  }

  const queueRegex = /\bapi\.(?:queueMiddleTextUpper|queueMiddleTextLower)\s*\(/g;
  while ((match = queueRegex.exec(code)) !== null) {
    const openIdx = match.index + match[0].length - 1;
    const balanced = extractBalanced(code, openIdx, '(', ')');
    if (!balanced) continue;

    const args = splitTopLevel(balanced.content, ',');
    if (args.length < 2) continue;
    const rawDur = args[2] ? Number(args[2].trim()) : 2400;
    const durationMs = Number.isFinite(rawDur) && rawDur > 0 ? Math.min(Math.max(rawDur, 600), 10000) : 2400;

    indexed.push({
      index: match.index,
      call: {
        key: 'queueMiddleText',
        valueExpr: args[1],
        durationMs,
      },
    });
  }

  indexed.sort((a, b) => a.index - b.index);
  return indexed.map((entry) => entry.call);
}

/**
 * Safely parses enabled StudioScript[] for Bloxd.io UI client options
 * (customButtons, single queued middleText, RightInfoText) without executing arbitrary code.
 */
export function parseBloxdUiFromScripts(scripts: StudioScript[]): ParsedBloxdUiState {
  const state: ParsedBloxdUiState = {
    customButtons: [],
    middleTextQueue: [],
    rightInfoText: [],
    hasAnyUi: false,
  };

  for (const script of scripts) {
    if (!script.enabled || !script.code) continue;
    const clean = stripCommentsPreservingStrings(script.code);
    const calls = extractUiCalls(clean);

    for (const call of calls) {
      if (call.key === 'customButtons') {
        const buttons = parseCustomButtons(call.valueExpr, clean);
        if (buttons.length > 0) {
          state.customButtons = buttons;
          state.hasAnyUi = true;
        }
      } else if (call.key === 'RightInfoText') {
        const spans = parseTextSpans(call.valueExpr, clean);
        if (spans.length > 0) {
          state.rightInfoText = spans;
          state.hasAnyUi = true;
        }
      } else {
        const spans = parseTextSpans(call.valueExpr, clean);
        if (spans.length > 0) {
          state.middleTextQueue.push({
            spans,
            durationMs: call.durationMs || 2600,
          });
          state.hasAnyUi = true;
        }
      }
    }
  }

  return state;
}

/**
 * Returns a short readable text summary for a single script if it defines any
 * Bloxd.io UI client option, used to display UI text directly inside Explorer.
 */
export function extractUiPreviewSummary(script: StudioScript): string | null {
  if (!script.code) return null;
  const clean = stripCommentsPreservingStrings(script.code);
  const calls = extractUiCalls(clean);
  if (calls.length === 0) return null;

  const pieces: string[] = [];
  for (const call of calls) {
    if (call.key === 'customButtons') {
      const buttons = parseCustomButtons(call.valueExpr, clean);
      const labels = buttons
        .map((b) => b.description || b.id)
        .filter(Boolean)
        .join(', ');
      if (labels) pieces.push(labels);
    } else {
      const spans = parseTextSpans(call.valueExpr, clean);
      const text = spans
        .map((s) => s.str)
        .join('')
        .replace(/\s*\n\s*/g, ' · ')
        .trim();
      if (text) pieces.push(text);
    }
  }

  return pieces.length > 0 ? pieces.join(' | ') : null;
}

/**
 * Converts a KeyboardEvent.code like "KeyB" or "Digit1" into a short keycap label.
 */
export function formatBloxdKeycode(keycode?: string): string {
  if (!keycode) return '';
  if (keycode.startsWith('Key')) return keycode.slice(3);
  if (keycode.startsWith('Digit')) return keycode.slice(5);
  return keycode;
}
