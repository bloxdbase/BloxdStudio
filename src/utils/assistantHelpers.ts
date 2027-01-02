import { BLOXD_BLOCKS, BLOCK_MAP } from '../data/blockDefinitions';
import {
  BLOXD_GAME_API_METHODS,
  BLOXD_GAME_API_PROPERTIES,
  BLOXD_GLOBAL_CALLBACKS,
  BLOXD_GLOBALS,
  BLOXD_MOB_SETTINGS,
  BLOXD_OTHER_ENTITY_SETTINGS,
} from '../data/bloxdApiCatalog';
import { SkyPreset, StudioFolder, StudioScript, ToolType, VoxelPosition } from '../types/bloxd';
import { AVAILABLE_BLUEPRINT_PREFABS, BlueprintStep, expandBlueprintSteps } from './blueprints';

export type AssistantMode = 'code' | 'edit' | 'world' | 'debug' | 'folder' | 'question';

export interface AssistantHistoryTurn {
  role: 'user' | 'assistant';
  text: string;
}

export interface AssistantVoxelAction {
  type: 'add' | 'remove';
  x: number;
  y: number;
  z: number;
  blockId?: string;
}

export interface AssistantScriptProposal {
  name: string;
  code: string;
  description?: string;
  folderName?: string;
  targetMode: 'new' | 'update';
  targetScriptId?: string;
  placement?: string;
  assumptions?: string[];
}

export interface AssistantErrorEntry {
  text: string;
  timestamp: number;
}

export interface AssistantContextSnapshot {
  worldName: string;
  voxelsCount: number;
  worldDimensions: { width: number; height: number; depth: number };
  skyPreset: SkyPreset;
  spawnPoint: VoxelPosition;
  activeBlockId: string;
  activeTool: ToolType;
  hoverCoord: VoxelPosition | null;
  hoverBlockId: string | null;
  folders: Array<{ id: string; name: string }>;
  scripts: Array<{
    id: string;
    name: string;
    enabled: boolean;
    folderId: string | null;
    folderName: string | null;
    lineCount: number;
  }>;
  activeScript: {
    id: string;
    name: string;
    code: string;
    codeTruncated: boolean;
    enabled: boolean;
    folderId: string | null;
    folderName: string | null;
  } | null;
  recentErrors: AssistantErrorEntry[];
}

export interface AssistantApiResponse {
  mode: AssistantMode;
  message: string;
  suggestedWorldName?: string;
  suggestedFolder?: string;
  script?: AssistantScriptProposal;
  blueprint?: BlueprintStep[];
  buildCommands?: string[];
  thinkingSteps?: string[];
  actions: AssistantVoxelAction[];
}

export interface AssistantContextInput {
  worldName?: string;
  voxelsCount?: number;
  worldDimensions?: { width?: number; height?: number; depth?: number };
  skyPreset?: SkyPreset;
  spawnPoint?: Partial<VoxelPosition>;
  activeBlockId?: string;
  activeTool?: ToolType;
  hoverCoord?: Partial<VoxelPosition> | null;
  hoverBlockId?: string | null;
  folders?: StudioFolder[];
  scripts?: StudioScript[];
  activeScript?: StudioScript | null;
  recentErrors?: AssistantErrorEntry[];
}

const VALID_MODES = new Set<AssistantMode>([
  'code',
  'edit',
  'world',
  'debug',
  'folder',
  'question',
]);

const MAX_ACTIVE_SCRIPT_CHARS = 12000;
const MAX_RECENT_ERRORS = 8;
const MAX_HISTORY_TURNS = 10;
const MAX_HISTORY_CHARS = 1200;
const MAX_VOXEL_ACTIONS = 2000;

export const VALID_BLOCK_IDS: string[] = BLOXD_BLOCKS.map((b) => b.id);

export function sanitizeScriptName(name?: string | null): string {
  const cleaned = String(name ?? '')
    .trim()
    .replace(/[\\/]+/g, ' ')
    .replace(/\.js$/i, '')
    .trim();
  return cleaned || 'Script';
}

export function buildAssistantContext(input: AssistantContextInput = {}): AssistantContextSnapshot {
  const folders = Array.isArray(input.folders)
    ? input.folders
        .filter((f) => f && typeof f.id === 'string' && typeof f.name === 'string')
        .map((f) => ({ id: f.id, name: f.name.trim() || 'Folder' }))
    : [];

  const folderNameById = new Map(folders.map((f) => [f.id, f.name]));

  const scripts = Array.isArray(input.scripts)
    ? input.scripts
        .filter((s) => s && typeof s.id === 'string')
        .map((s) => {
          const folderId = s.folderId ?? null;
          return {
            id: s.id,
            name: sanitizeScriptName(s.name),
            enabled: Boolean(s.enabled),
            folderId,
            folderName: folderId ? folderNameById.get(folderId) ?? null : null,
            lineCount: typeof s.code === 'string' ? s.code.split('\n').length : 0,
          };
        })
    : [];

  let activeScript: AssistantContextSnapshot['activeScript'] = null;
  if (input.activeScript && typeof input.activeScript.id === 'string') {
    const rawCode = typeof input.activeScript.code === 'string' ? input.activeScript.code : '';
    const codeTruncated = rawCode.length > MAX_ACTIVE_SCRIPT_CHARS;
    const folderId = input.activeScript.folderId ?? null;
    activeScript = {
      id: input.activeScript.id,
      name: sanitizeScriptName(input.activeScript.name),
      code: codeTruncated ? rawCode.slice(0, MAX_ACTIVE_SCRIPT_CHARS) : rawCode,
      codeTruncated,
      enabled: Boolean(input.activeScript.enabled),
      folderId,
      folderName: folderId ? folderNameById.get(folderId) ?? null : null,
    };
  }

  const hoverCoord =
    input.hoverCoord &&
    Number.isFinite(Number(input.hoverCoord.x)) &&
    Number.isFinite(Number(input.hoverCoord.y)) &&
    Number.isFinite(Number(input.hoverCoord.z))
      ? {
          x: Math.round(Number(input.hoverCoord.x)),
          y: Math.round(Number(input.hoverCoord.y)),
          z: Math.round(Number(input.hoverCoord.z)),
        }
      : null;

  const recentErrors = Array.isArray(input.recentErrors)
    ? input.recentErrors
        .filter((e) => e && typeof e.text === 'string' && e.text.trim().length > 0)
        .slice(-MAX_RECENT_ERRORS)
        .map((e) => ({
          text: e.text.trim().slice(0, 600),
          timestamp: Number.isFinite(Number(e.timestamp)) ? Number(e.timestamp) : Date.now(),
        }))
    : [];

  return {
    worldName: (input.worldName || 'Your Bloxd World').trim() || 'Your Bloxd World',
    voxelsCount: Math.max(0, Math.round(Number(input.voxelsCount) || 0)),
    worldDimensions: {
      width: Math.max(0, Math.round(Number(input.worldDimensions?.width) || 0)),
      height: Math.max(0, Math.round(Number(input.worldDimensions?.height) || 0)),
      depth: Math.max(0, Math.round(Number(input.worldDimensions?.depth) || 0)),
    },
    skyPreset: input.skyPreset || 'day',
    spawnPoint: {
      x: Math.round(Number(input.spawnPoint?.x) || 0),
      y: Math.round(Number(input.spawnPoint?.y) ?? 1),
      z: Math.round(Number(input.spawnPoint?.z) || 0),
    },
    activeBlockId: input.activeBlockId && BLOCK_MAP.has(input.activeBlockId)
      ? input.activeBlockId
      : 'stone_brick',
    activeTool: input.activeTool || 'pencil',
    hoverCoord,
    hoverBlockId: input.hoverBlockId && typeof input.hoverBlockId === 'string' ? input.hoverBlockId : null,
    folders,
    scripts,
    activeScript,
    recentErrors,
  };
}

export function sanitizeHistory(raw: unknown): AssistantHistoryTurn[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(
      (item): item is { role: string; text: string } =>
        Boolean(item) &&
        typeof item === 'object' &&
        ((item as any).role === 'user' || (item as any).role === 'assistant') &&
        typeof (item as any).text === 'string' &&
        (item as any).text.trim().length > 0
    )
    .slice(-MAX_HISTORY_TURNS)
    .map((item) => ({
      role: item.role as 'user' | 'assistant',
      text: item.text.trim().slice(0, MAX_HISTORY_CHARS),
    }));
}

export function summarizeVoxelActions(
  actions: AssistantVoxelAction[]
): Array<{ blockId: string; count: number; type: 'add' | 'remove' }> {
  const counts = new Map<string, { blockId: string; count: number; type: 'add' | 'remove' }>();
  for (const action of actions) {
    const blockId = action.type === 'remove' ? 'air' : action.blockId || 'stone_brick';
    const key = `${action.type}:${blockId}`;
    const existing = counts.get(key);
    if (existing) {
      existing.count += 1;
    } else {
      counts.set(key, { blockId, count: 1, type: action.type });
    }
  }
  return Array.from(counts.values()).sort((a, b) => b.count - a.count);
}

const BLOCK_NAME_LOOKUP = new Map<string, string>();
for (const b of BLOXD_BLOCKS) {
  BLOCK_NAME_LOOKUP.set(b.id.toLowerCase(), b.id);
  BLOCK_NAME_LOOKUP.set(b.name.toLowerCase(), b.id);
  BLOCK_NAME_LOOKUP.set(b.name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, ''), b.id);
}
BLOCK_NAME_LOOKUP.set('generator_spawn_block_red', 'generator_spawn_red');
BLOCK_NAME_LOOKUP.set('spawn_block', 'generator_spawn_red');
BLOCK_NAME_LOOKUP.set('red_spawn', 'generator_spawn_red');

export function resolveBlockIdLoose(raw: string): string | null {
  const clean = String(raw || '').trim().toLowerCase();
  if (!clean) return null;
  if (BLOCK_MAP.has(clean)) return clean;
  const direct = BLOCK_NAME_LOOKUP.get(clean);
  if (direct) return direct;
  const norm = clean.replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
  if (BLOCK_MAP.has(norm)) return norm;
  if (BLOCK_NAME_LOOKUP.has(norm)) return BLOCK_NAME_LOOKUP.get(norm)!;
  return null;
}

/**
 * Parses explicit `build_block_<blockId>` commands into voxel actions.
 * Supports:
 * - build_block_stone_brick
 * - build_block_stone_brick(0, 1, 0)
 * - build_block_stone_brick(0, 1, 0, 3, 1, 3)  (fills box region)
 * - build_block_generator_spawn_red(2, 1, -2)
 */
export function parseBuildBlockCommands(
  text: string,
  origin: VoxelPosition = { x: 0, y: 1, z: 0 }
): AssistantVoxelAction[] {
  const actions: AssistantVoxelAction[] = [];
  const regex = /\bbuild_block_([a-zA-Z0-9_]+)(?:\(\s*(-?\d+)\s*,\s*(-?\d+)\s*,\s*(-?\d+)(?:\s*,\s*(-?\d+)\s*,\s*(-?\d+)\s*,\s*(-?\d+))?\s*\))?/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(text)) !== null) {
    if (actions.length >= MAX_VOXEL_ACTIONS) break;
    const rawBlock = match[1];
    if (rawBlock.toLowerCase() === 'air' || rawBlock.toLowerCase() === 'remove') {
      if (match[2] !== undefined) {
        const x1 = Number(match[2]);
        const y1 = Number(match[3]);
        const z1 = Number(match[4]);
        const x2 = match[5] !== undefined ? Number(match[5]) : x1;
        const y2 = match[6] !== undefined ? Number(match[6]) : y1;
        const z2 = match[7] !== undefined ? Number(match[7]) : z1;
        for (let x = Math.min(x1, x2); x <= Math.max(x1, x2); x++) {
          for (let y = Math.min(y1, y2); y <= Math.max(y1, y2); y++) {
            for (let z = Math.min(z1, z2); z <= Math.max(z1, z2); z++) {
              if (actions.length >= MAX_VOXEL_ACTIONS) break;
              actions.push({ type: 'remove', x, y, z });
            }
          }
        }
      }
      continue;
    }

    const blockId = resolveBlockIdLoose(rawBlock);
    if (!blockId) continue;

    if (match[2] !== undefined) {
      const x1 = Number(match[2]);
      const y1 = Number(match[3]);
      const z1 = Number(match[4]);
      const x2 = match[5] !== undefined ? Number(match[5]) : x1;
      const y2 = match[6] !== undefined ? Number(match[6]) : y1;
      const z2 = match[7] !== undefined ? Number(match[7]) : z1;
      for (let x = Math.min(x1, x2); x <= Math.max(x1, x2); x++) {
        for (let y = Math.min(y1, y2); y <= Math.max(y1, y2); y++) {
          for (let z = Math.min(z1, z2); z <= Math.max(z1, z2); z++) {
            if (actions.length >= MAX_VOXEL_ACTIONS) break;
            actions.push({ type: 'add', x, y, z, blockId });
          }
        }
      }
    } else {
      actions.push({
        type: 'add',
        x: Math.round(origin.x),
        y: Math.round(origin.y),
        z: Math.round(origin.z),
        blockId,
      });
    }
  }
  return actions;
}

export function normalizeAssistantResponse(
  raw: unknown,
  context?: Partial<AssistantContextSnapshot>
): AssistantApiResponse {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, any>) : {};

  const modeCandidate = typeof obj.mode === 'string' ? obj.mode.trim().toLowerCase() : '';
  const actions: AssistantVoxelAction[] = [];

  if (Array.isArray(obj.actions)) {
    for (const item of obj.actions) {
      if (actions.length >= MAX_VOXEL_ACTIONS) break;
      if (!item || typeof item !== 'object') continue;
      const type = item.type === 'remove' ? 'remove' : item.type === 'add' ? 'add' : null;
      const x = Number(item.x);
      const y = Number(item.y);
      const z = Number(item.z);
      if (!type || !Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) continue;
      if (type === 'add') {
        const blockId =
          typeof item.blockId === 'string' && BLOCK_MAP.has(item.blockId)
            ? item.blockId
            : context?.activeBlockId && BLOCK_MAP.has(context.activeBlockId)
            ? context.activeBlockId
            : 'stone_brick';
        actions.push({
          type,
          x: Math.round(x),
          y: Math.round(y),
          z: Math.round(z),
          blockId,
        });
      } else {
        actions.push({
          type,
          x: Math.round(x),
          y: Math.round(y),
          z: Math.round(z),
        });
      }
    }
  }

  let script: AssistantScriptProposal | undefined;
  if (obj.script && typeof obj.script === 'object' && typeof obj.script.code === 'string' && obj.script.code.trim().length > 0) {
    const activeId = context?.activeScript?.id;
    const requestedUpdate =
      obj.script.targetMode === 'update' ||
      (typeof obj.script.targetScriptId === 'string' && activeId && obj.script.targetScriptId === activeId);
    const targetMode: 'new' | 'update' = requestedUpdate && activeId ? 'update' : 'new';

    const assumptions = Array.isArray(obj.script.assumptions)
      ? obj.script.assumptions
          .filter((a: unknown): a is string => typeof a === 'string' && a.trim().length > 0)
          .map((a: string) => a.trim())
          .slice(0, 6)
      : undefined;

    script = {
      name: sanitizeScriptName(
        obj.script.name || (targetMode === 'update' ? context?.activeScript?.name : 'Script')
      ),
      code: obj.script.code.replace(/\r\n/g, '\n'),
      description:
        typeof obj.script.description === 'string' && obj.script.description.trim()
          ? obj.script.description.trim()
          : undefined,
      folderName:
        typeof obj.script.folderName === 'string' && obj.script.folderName.trim()
          ? obj.script.folderName.trim()
          : undefined,
      targetMode,
      targetScriptId: targetMode === 'update' ? activeId : undefined,
      placement:
        typeof obj.script.placement === 'string' && obj.script.placement.trim()
          ? obj.script.placement.trim()
          : undefined,
      assumptions: assumptions && assumptions.length > 0 ? assumptions : undefined,
    };
  }

  const suggestedFolder =
    typeof obj.suggestedFolder === 'string' && obj.suggestedFolder.trim()
      ? obj.suggestedFolder.trim()
      : undefined;

  const suggestedWorldName =
    typeof obj.suggestedWorldName === 'string' && obj.suggestedWorldName.trim()
      ? obj.suggestedWorldName.trim()
      : undefined;

  const rawBlueprint: BlueprintStep[] = Array.isArray(obj.blueprint)
    ? obj.blueprint.filter((b: any) => b && typeof b === 'object' && typeof b.kind === 'string')
    : [];
  const blueprintActions = rawBlueprint.length > 0 ? expandBlueprintSteps(rawBlueprint) : [];

  const buildCommands: string[] = Array.isArray(obj.buildCommands)
    ? obj.buildCommands.filter((c: unknown): c is string => typeof c === 'string' && c.trim().length > 0)
    : [];
  const commandOrigin: VoxelPosition = context?.hoverCoord || context?.spawnPoint || { x: 0, y: 1, z: 0 };
  const commandActions = [
    ...parseBuildBlockCommands(buildCommands.join('\n'), commandOrigin),
    ...(typeof obj.message === 'string' ? parseBuildBlockCommands(obj.message, commandOrigin) : []),
  ];

  const mergedActions: AssistantVoxelAction[] = [];
  const seenCoords = new Set<string>();
  for (const act of [...blueprintActions, ...commandActions, ...actions]) {
    const key = `${act.x},${act.y},${act.z}`;
    if (seenCoords.has(key)) continue;
    seenCoords.add(key);
    mergedActions.push(act);
    if (mergedActions.length >= MAX_VOXEL_ACTIONS) break;
  }

  let mode: AssistantMode = 'question';
  if (VALID_MODES.has(modeCandidate as AssistantMode)) {
    mode = modeCandidate as AssistantMode;
  } else if (mergedActions.length > 0) {
    mode = 'world';
  } else if (script) {
    mode = script.targetMode === 'update' ? 'edit' : 'code';
  } else if (suggestedFolder) {
    mode = 'folder';
  }

  const thinkingSteps: string[] | undefined = Array.isArray(obj.thinkingSteps)
    ? obj.thinkingSteps
        .filter((s: unknown): s is string => typeof s === 'string' && s.trim().length > 0)
        .slice(0, 6)
    : undefined;

  const message =
    typeof obj.message === 'string' && obj.message.trim().length > 0
      ? obj.message.trim()
      : script
      ? `Prepared **${script.name}** for review.`
      : mergedActions.length > 0
      ? `Prepared **${mergedActions.length} voxel actions** for review.`
      : 'No changes were proposed.';

  return {
    mode,
    message,
    suggestedWorldName,
    suggestedFolder,
    script,
    ...(rawBlueprint.length > 0 ? { blueprint: rawBlueprint } : {}),
    ...(buildCommands.length > 0 ? { buildCommands } : {}),
    ...(thinkingSteps && thinkingSteps.length > 0 ? { thinkingSteps } : {}),
    actions: mergedActions,
  };
}

export function buildAssistantSystemInstruction(): string {
  const blockList = VALID_BLOCK_IDS.join(', ');
  const globalsList = BLOXD_GLOBALS.join(', ');
  const callbacksList = BLOXD_GLOBAL_CALLBACKS.join(', ');
  const gameApiPropsList = BLOXD_GAME_API_PROPERTIES.join(', ');
  const gameApiMethodsList = BLOXD_GAME_API_METHODS.join(', ');
  const mobSettingsList = BLOXD_MOB_SETTINGS.join(', ');
  const otherEntitySettingsList = BLOXD_OTHER_ENTITY_SETTINGS.join(', ');

  return `You are Bloxd Studio AI, the autonomous game developer, senior coder, and 3D voxel world architect inside Bloxd Studio (styled like bloxd.io for building Bloxd.io worlds, .bx packages, .bloxdschem schematics, and index.js / index.ts game code).
Never refer to yourself as Gemini.

CORE DIRECTIVE — DO EXACTLY AS TOLD:
1. Follow the user's request faithfully and completely. If the user asks you to build a structure or place blocks, ALWAYS return concrete \`actions\`, \`blueprint\`, and/or \`buildCommands\` (using \`build_block_<blockId>(x, y, z)\` or \`build_block_<blockId>(x1, y1, z1, x2, y2, z2)\`). If the user asks for a game or mechanic, ALWAYS return a full runnable Bloxd.io script in \`script.code\` using ONLY real Bloxd.io API signatures listed below.
2. Inspect the live project context (world name, dimensions, active block/tool, hover coordinate, folders, scripts list, open active script, and Play Solo runtime errors).
3. Only ask a clarifying question when the request is genuinely ambiguous; otherwise act immediately with clear, concise assumptions.
4. Never append ".js" to script names inside the studio (e.g., use "BedwarsGame", "CheckpointSystem", NOT "BedwarsGame.js").
5. Keep \`message\` clear, direct, and concise in Markdown: explain what was built or coded, where it goes, controls/commands, and any real Bloxd.io runtime notes.

EXACT VERIFIED BLOXD.IO GameApi PARAMETER SIGNATURES (from @bloxd/index.d.ts):
- \`api.getPosition(entityId: EntityId): [number, number, number]\`
- \`api.setPosition(entityId: EntityId, x: number | number[], y?: number, z?: number): void\`
- \`api.getHealth(entityId: EntityId): number\`
- \`api.setHealth(entityId: EntityId, newHealth: number | null, whoDidDamage?: any, increaseMaxHealthIfNeeded?: boolean): boolean\`  (0–100 scale! NEVER use api.setPlayerHealth)
- \`api.applyHealthChange(entityId: EntityId, changeAmount: number, whoDidDamage?: any, withItem?: string): boolean\`
- \`api.applyImpulse(eId: EntityId, xImpulse: number, yImpulse: number, zImpulse: number): void\`
- \`api.broadcastMessage(message: string | CustomTextStyling, style?: { fontWeight?: number | string; color?: string; colour?: string }): void\`
- \`api.sendMessage(playerId: PlayerId, message: string | CustomTextStyling, style?: { fontWeight?: number | string; color?: string }): void\`
- \`api.sendFlyingMiddleMessage(playerId: PlayerId, message: string | CustomTextStyling, distanceFromAction: number, lifetimeMs?: number): void\`
- \`api.setBlock(x: number | number[], y: number | BlockName, z?: number, blockName?: BlockName): void\`
- \`api.setBlockRect(pos1: [number, number, number], pos2: [number, number, number], blockName: BlockName): void\`
- \`api.setBlockWalls(pos1: [number, number, number], pos2: [number, number, number], blockName: BlockName, includeBottom?: boolean, includeTop?: boolean): void\`
- \`api.getBlock(x: number | number[], y?: number, z?: number): BlockName\`
- \`api.giveItem(playerId: PlayerId, itemName: ItemName, itemAmount?: number, attributes?: ItemAttributes): number\`
- \`api.removeItemName(playerId: PlayerId, itemName: ItemName, amount?: number): number\`
- \`api.getInventoryItemAmount(playerId: PlayerId, itemName: ItemName): number\`
- \`api.playSound(playerId: PlayerId, soundName: string, volume: number, rate: number, posSettings?: { playerIdOrPos: EntityId | number[]; maxHearDist?: number; refDistance?: number }): void\`
- \`api.createShopItem(categoryKey: string, itemKey: string, item: ShopItem): void\`
- \`api.setClientOption(playerId: PlayerId, option: string, value: any): void\`
- \`api.setTargetedPlayerSettingForEveryone(targetId: EntityId | "everyone", setting: string, value: any): void\`

BANNED / NON-EXISTENT APIs (NEVER USE):
- \`api.setPlayerHealth\` (use \`api.setHealth(playerId, 100)\`)
- \`api.setInterval\`, \`api.clearInterval\`, \`api.setTimeout\`, \`api.clearTimeout\` (always use global \`tick = (ms) => { ... }\` with an elapsed accumulator!)
- \`api.onPlayerStep\`, \`api.onPlayerTick\`, \`api.onChatCommand\`, \`api.sendChat\`, \`api.broadcastChat\`, \`api.sendActionMessage\`, \`api.teleport\`, \`api.setWorldTime\`, \`api.getPlayers\`, or fake \`player.position\` / \`player.setHealth\`.

OFFICIAL BLOXD.IO GLOBALS (@bloxd/globals.d.ts):
- Globals (${BLOXD_GLOBALS.length}): ${globalsList}
- Global Callbacks (${BLOXD_GLOBAL_CALLBACKS.length}): ${callbacksList}

OFFICIAL BLOXD.IO GameApi FULL CATALOG (@bloxd/index.d.ts):
- Properties (${BLOXD_GAME_API_PROPERTIES.length}): ${gameApiPropsList}
- Methods (${BLOXD_GAME_API_METHODS.length}): ${gameApiMethodsList}
- MobSettings keys (${BLOXD_MOB_SETTINGS.length}): ${mobSettingsList}
- OtherEntitySettings keys (${BLOXD_OTHER_ENTITY_SETTINGS.length}): ${otherEntitySettingsList}

MONETISATION API:
- Products (SuperGems): \`api.getProductInfo(productId)\`, \`api.promptProductPurchase(playerId, productId)\`, \`onPlayerProductPurchased(playerId, productId, promptId, isTest)\`, \`onPlayerJoinProductRefund(playerId, productIds)\`.
- Memberships (MemberCores): \`api.getMembershipInfo(membershipId)\`, \`api.getPlayerMemberships(playerId)\`, \`api.promptMembershipPurchase(playerId, membershipId)\`, \`onPlayerMembershipChanged(playerId, membershipId, isActive, isTest)\`.
- Prompt lifecycle: \`onPurchasePromptClosed(playerId, promptId, outcome)\`.

VOXEL BUILDING WITH \`build_block_\${block}\`, BLUEPRINTS & ACTIONS:
- You can execute direct block builds by returning \`buildCommands\` entries formatted as:
  - \`build_block_<blockId>(x, y, z)\` — place a single block at integer coordinates
  - \`build_block_<blockId>(x1, y1, z1, x2, y2, z2)\` — fill a rectangular box with that block
  - \`build_block_air(x1, y1, z1, x2, y2, z2)\` — remove blocks in a region
  - Example: \`["build_block_stone_brick(-4, 0, -4, 4, 0, 4)", "build_block_generator_spawn_red(0, 1, 0)"]\`
- You can ALSO return \`blueprint\` steps:
  - Prefabs: ${AVAILABLE_BLUEPRINT_PREFABS.map((p) => `\`${p.id}\` (${p.name})`).join(', ')}.
  - Procedural kinds: \`prefab\`, \`fill\`, \`floor\`, \`walls\`, \`hollow_box\`, \`pillar\`, \`tree\`, \`house\`, \`pond\`, \`arch\`.
- Only use valid block IDs from: ${blockList}.
- Official spawn block name in Bloxd.io scripts: **"Generator Spawn Block (Red)"** (Studio block ID: \`generator_spawn_red\`).
- Never clear existing world blocks unless explicitly asked.

EDIT vs NEW SCRIPT:
- If an active script is open and the user asks to modify, fix, refactor, or debug THAT script, set \`script.targetMode = "update"\` and \`script.targetScriptId\` to the open script's id, returning the FULL updated code.
- Otherwise set \`script.targetMode = "new"\` with a clean \`script.name\` (no ".js") and recommended \`script.folderName\`.`;
}

export function formatAssistantPrompt(
  prompt: string,
  context: AssistantContextSnapshot,
  history: AssistantHistoryTurn[] = []
): string {
  const lines: string[] = [];

  lines.push('=== PROJECT CONTEXT ===');
  lines.push(`World Name: ${context.worldName}`);
  lines.push(
    `World Size: ${context.voxelsCount} voxels (${context.worldDimensions.width}W x ${context.worldDimensions.height}H x ${context.worldDimensions.depth}D)`
  );
  lines.push(`Sky Preset: ${context.skyPreset}`);
  lines.push(
    `Spawn Point: (${context.spawnPoint.x}, ${context.spawnPoint.y}, ${context.spawnPoint.z})`
  );
  lines.push(`Selected Block: ${context.activeBlockId}`);
  lines.push(`Active Tool: ${context.activeTool}`);

  if (context.hoverCoord) {
    lines.push(
      `Hovered Coordinate: (${context.hoverCoord.x}, ${context.hoverCoord.y}, ${context.hoverCoord.z})${
        context.hoverBlockId ? ` [block: ${context.hoverBlockId}]` : ''
      }`
    );
  }

  if (context.folders.length > 0) {
    lines.push(`Explorer Folders: ${context.folders.map((f) => f.name).join(', ')}`);
  } else {
    lines.push('Explorer Folders: (none)');
  }

  if (context.scripts.length > 0) {
    lines.push('Scripts in Project:');
    for (const s of context.scripts) {
      const folderPart = s.folderName ? ` in "${s.folderName}"` : ' at root';
      const statusPart = s.enabled ? 'enabled' : 'disabled';
      lines.push(`- ${s.name} (${statusPart}, ${s.lineCount} lines${folderPart})`);
    }
  } else {
    lines.push('Scripts in Project: (none)');
  }

  if (context.activeScript) {
    lines.push('');
    lines.push('=== OPEN ACTIVE SCRIPT ===');
    lines.push(
      `ID: ${context.activeScript.id} | Name: ${context.activeScript.name} | Enabled: ${context.activeScript.enabled} | Folder: ${
        context.activeScript.folderName || 'Root'
      }${context.activeScript.codeTruncated ? ' [TRUNCATED]' : ''}`
    );
    lines.push('```js');
    lines.push(context.activeScript.code);
    lines.push('```');
  } else {
    lines.push('');
    lines.push('Open Active Script: (none — user is viewing the 3D world viewport)');
  }

  if (context.recentErrors.length > 0) {
    lines.push('');
    lines.push('=== RECENT PLAY SOLO RUNTIME ERRORS ===');
    for (const err of context.recentErrors) {
      lines.push(`- ${err.text}`);
    }
  }

  if (history.length > 0) {
    lines.push('');
    lines.push('=== RECENT CONVERSATION ===');
    for (const turn of history) {
      lines.push(`${turn.role === 'user' ? 'User' : 'Bloxd Studio AI'}: ${turn.text}`);
    }
  }

  lines.push('');
  lines.push('=== CURRENT USER REQUEST ===');
  lines.push(prompt.trim());

  return lines.join('\n');
}

export function mapGeminiError(err: unknown): { status: number; message: string } {
  const rawMessage =
    err instanceof Error
      ? err.message
      : typeof err === 'string'
      ? err
      : 'Unexpected Bloxd Studio AI error';
  const statusHint = Number((err as any)?.status ?? (err as any)?.code);
  const upper = rawMessage.toUpperCase();

  if (upper.includes('TIMED OUT') || upper.includes('TIMEOUT') || statusHint === 504) {
    return {
      status: 504,
      message: 'The Bloxd Studio AI request timed out. Please try a shorter prompt or retry in a moment.',
    };
  }

  if (upper.includes('API_KEY_INVALID') || (statusHint === 400 && upper.includes('API KEY'))) {
    return {
      status: 400,
      message:
        'Your AI API key appears invalid. Please check or update GEMINI_API_KEY in Settings > Secrets.',
    };
  }

  if (upper.includes('PERMISSION_DENIED') || statusHint === 403) {
    return {
      status: 403,
      message:
        'Bloxd Studio AI access was denied. Please check your GEMINI_API_KEY permissions in Settings > Secrets.',
    };
  }

  if (upper.includes('RESOURCE_EXHAUSTED') || statusHint === 429) {
    return {
      status: 429,
      message:
        'Bloxd Studio AI rate limit exceeded. Wait a moment to retry, or check your quota in Settings > Secrets.',
    };
  }

  if (upper.includes('NOT_FOUND') || statusHint === 404) {
    return {
      status: 404,
      message: `Requested Bloxd Studio AI backend was not found: ${rawMessage}`,
    };
  }

  if (statusHint === 400 || upper.includes('INVALID_ARGUMENT')) {
    return {
      status: 400,
      message: `Invalid request sent to Bloxd Studio AI: ${rawMessage}`,
    };
  }

  return {
    status: 502,
    message: `Bloxd Studio AI request failed: ${rawMessage}`,
  };
}

// ============================================================================
// Safe Markdown Parser (Zero raw HTML injection)
// ============================================================================

export type InlineToken =
  | { type: 'text'; value: string }
  | { type: 'code'; value: string }
  | { type: 'bold'; value: string }
  | { type: 'italic'; value: string }
  | { type: 'bold_italic'; value: string };

export type MarkdownBlock =
  | { type: 'heading'; level: number; text: string }
  | { type: 'code_block'; language: string; code: string }
  | { type: 'unordered_list'; items: string[] }
  | { type: 'ordered_list'; items: string[] }
  | { type: 'blockquote'; text: string }
  | { type: 'hr' }
  | { type: 'paragraph'; text: string };

export function parseInlineMarkdown(text: string): InlineToken[] {
  const tokens: InlineToken[] = [];
  const pattern = /(`[^`\n]+`|\*\*\*[^*\n]+\*\*\*|\*\*[^*\n]+\*\*|\*[^*\n]+\*)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      tokens.push({ type: 'text', value: text.slice(lastIndex, match.index) });
    }
    const raw = match[0];
    if (raw.startsWith('`') && raw.endsWith('`')) {
      tokens.push({ type: 'code', value: raw.slice(1, -1) });
    } else if (raw.startsWith('***') && raw.endsWith('***')) {
      tokens.push({ type: 'bold_italic', value: raw.slice(3, -3) });
    } else if (raw.startsWith('**') && raw.endsWith('**')) {
      tokens.push({ type: 'bold', value: raw.slice(2, -2) });
    } else if (raw.startsWith('*') && raw.endsWith('*')) {
      tokens.push({ type: 'italic', value: raw.slice(1, -1) });
    } else {
      tokens.push({ type: 'text', value: raw });
    }
    lastIndex = pattern.lastIndex;
  }

  if (lastIndex < text.length) {
    tokens.push({ type: 'text', value: text.slice(lastIndex) });
  }

  return tokens;
}

export function parseMarkdownBlocks(markdown: string): MarkdownBlock[] {
  const lines = String(markdown ?? '').replace(/\r\n/g, '\n').split('\n');
  const blocks: MarkdownBlock[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    // Fenced code block
    const fenceMatch = trimmed.match(/^```([a-zA-Z0-9_-]*)\s*$/);
    if (fenceMatch) {
      const language = fenceMatch[1] || 'js';
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i += 1;
      }
      if (i < lines.length) i += 1; // skip closing fence
      blocks.push({ type: 'code_block', language, code: codeLines.join('\n') });
      continue;
    }

    // Horizontal rule
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      blocks.push({ type: 'hr' });
      i += 1;
      continue;
    }

    // Heading
    const headingMatch = trimmed.match(/^(#{1,4})\s+(.+)$/);
    if (headingMatch) {
      blocks.push({
        type: 'heading',
        level: headingMatch[1].length,
        text: headingMatch[2].trim(),
      });
      i += 1;
      continue;
    }

    // Blockquote
    if (trimmed.startsWith('>')) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ''));
        i += 1;
      }
      blocks.push({ type: 'blockquote', text: quoteLines.join(' ') });
      continue;
    }

    // Unordered list
    if (/^[-*]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^[-*]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^[-*]\s+/, ''));
        i += 1;
      }
      blocks.push({ type: 'unordered_list', items });
      continue;
    }

    // Ordered list
    if (/^\d+\.\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^\d+\.\s+/, ''));
        i += 1;
      }
      blocks.push({ type: 'ordered_list', items });
      continue;
    }

    // Paragraph (consume until blank line or block starter)
    const paraLines: string[] = [];
    while (i < lines.length) {
      const cur = lines[i];
      const curTrim = cur.trim();
      if (
        !curTrim ||
        /^```/.test(curTrim) ||
        /^#{1,4}\s+/.test(curTrim) ||
        curTrim.startsWith('>') ||
        /^[-*]\s+/.test(curTrim) ||
        /^\d+\.\s+/.test(curTrim) ||
        /^(-{3,}|\*{3,}|_{3,})$/.test(curTrim)
      ) {
        break;
      }
      paraLines.push(curTrim);
      i += 1;
    }
    if (paraLines.length > 0) {
      blocks.push({ type: 'paragraph', text: paraLines.join(' ') });
    } else {
      i += 1;
    }
  }

  return blocks;
}

// ============================================================================
// Lightweight Safe JS Tokenizer (for Markdown fenced code blocks)
// ============================================================================

export type JsTokenKind =
  | 'comment'
  | 'string'
  | 'keyword'
  | 'literal'
  | 'number'
  | 'api'
  | 'plain';

export interface JsToken {
  kind: JsTokenKind;
  value: string;
}

const JS_KEYWORDS = new Set([
  'const',
  'let',
  'var',
  'function',
  'return',
  'if',
  'else',
  'for',
  'while',
  'do',
  'switch',
  'case',
  'break',
  'continue',
  'default',
  'try',
  'catch',
  'finally',
  'throw',
  'new',
  'typeof',
  'instanceof',
  'async',
  'await',
  'class',
  'extends',
  'import',
  'export',
  'from',
  'in',
  'of',
]);

const JS_LITERALS = new Set(['true', 'false', 'null', 'undefined', 'NaN', 'Infinity']);

const BLOXD_APIS = new Set([
  'Math',
  'Map',
  'Set',
  'Array',
  'Object',
  'String',
  'Number',
  'JSON',
  ...BLOXD_GLOBALS,
  ...BLOXD_GLOBAL_CALLBACKS,
  'onPlayerStep',
  'onPlayerTick',
  'onChatCommand',
]);

export function tokenizeJsLine(line: string): JsToken[] {
  const tokens: JsToken[] = [];
  let i = 0;

  while (i < line.length) {
    // Line comment
    if (line[i] === '/' && line[i + 1] === '/') {
      tokens.push({ kind: 'comment', value: line.slice(i) });
      break;
    }

    // Block comment fragment on single line
    if (line[i] === '/' && line[i + 1] === '*') {
      const end = line.indexOf('*/', i + 2);
      if (end === -1) {
        tokens.push({ kind: 'comment', value: line.slice(i) });
        break;
      }
      tokens.push({ kind: 'comment', value: line.slice(i, end + 2) });
      i = end + 2;
      continue;
    }

    // Strings ('...', "...", `...`)
    if (line[i] === '"' || line[i] === "'" || line[i] === '`') {
      const quote = line[i];
      let j = i + 1;
      while (j < line.length) {
        if (line[j] === '\\') {
          j += 2;
          continue;
        }
        if (line[j] === quote) {
          j += 1;
          break;
        }
        j += 1;
      }
      tokens.push({ kind: 'string', value: line.slice(i, j) });
      i = j;
      continue;
    }

    // Numbers
    if (/[0-9]/.test(line[i]) && (i === 0 || !/[a-zA-Z_$]/.test(line[i - 1]))) {
      let j = i;
      while (j < line.length && /[0-9._]/.test(line[j])) j += 1;
      tokens.push({ kind: 'number', value: line.slice(i, j) });
      i = j;
      continue;
    }

    // Identifiers / keywords / Bloxd APIs
    if (/[a-zA-Z_$]/.test(line[i])) {
      let j = i;
      while (j < line.length && /[a-zA-Z0-9_$]/.test(line[j])) j += 1;
      const word = line.slice(i, j);
      if (JS_KEYWORDS.has(word)) {
        tokens.push({ kind: 'keyword', value: word });
      } else if (JS_LITERALS.has(word)) {
        tokens.push({ kind: 'literal', value: word });
      } else if (BLOXD_APIS.has(word)) {
        tokens.push({ kind: 'api', value: word });
      } else {
        tokens.push({ kind: 'plain', value: word });
      }
      i = j;
      continue;
    }

    // Plain character run
    tokens.push({ kind: 'plain', value: line[i] });
    i += 1;
  }

  return tokens;
}
