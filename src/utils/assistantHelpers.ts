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
    worldName: (input.worldName || 'Place1').trim() || 'Place1',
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

  const mergedActions: AssistantVoxelAction[] = [];
  const seenCoords = new Set<string>();
  for (const act of [...blueprintActions, ...actions]) {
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

  return `You are Bloxd Studio AI, the dedicated senior coding assistant and voxel world architect integrated inside Bloxd Studio (a Roblox Studio-style builder for Bloxd.io worlds, .bx BloxdStudio Export packages, .bloxdschem schematics, and index.js / index.ts world code files).
You know every official @bloxd/index.d.ts GameApi method, every @bloxd/globals.d.ts callback, Monetisation & Shop APIs (api.createShopItem(categoryKey, itemKey, item)), official BLOCK_NAMES.txt blocks (no Oak or Birch), and how to build complete Bloxd.io worlds using blueprints and voxel actions.
Never refer to yourself as Gemini.

CORE OPERATING RULES:
1. Inspect project context before answering. Use the current world name, dimensions, active block/tool, hover coordinate, folders, scripts list, open script code, and recent Play Solo runtime errors supplied in the prompt. Do not claim to have modified, inserted, or run anything—the user always reviews and clicks an explicit button to apply changes.
2. Clarify only when a missing detail would materially change the result (ask ONE focused question and leave script/actions empty). Otherwise, state a reasonable, concise assumption and deliver a complete, usable solution.
3. Produce accurate, self-contained Bloxd Studio JavaScript using ONLY the official @bloxd globals/callbacks/GameApi methods listed below or the Studio Play Solo runtime helpers. Never invent APIs.
4. Explain before applying: summarize what the code or build does, where it belongs (which script or folder), and any assumptions or runtime limitations (including if a method runs in exported Bloxd.io world code but is not simulated inside the local Play Solo preview).
5. Error debugging: when Play Solo runtime errors are provided, inspect the error message alongside the open script code to identify the likely root cause, explain any uncertainty, preserve unrelated code, and provide a concrete fixed script with \`targetMode: "update"\` when editing the open script.
6. Never append ".js" to script names inside the studio (use e.g. "CheckpointSystem", "DoorInteract", NOT "CheckpointSystem.js"). When exported/converted from .bx, each script automatically becomes \`<Name>.js\`.
7. Keep responses concise, direct, and formatted in clean Markdown:
   - Start with a short heading or opening sentence describing the result.
   - Include fenced \`\`\`js code blocks inside \`message\` only when helpful for explanations; when returning a script proposal, ALWAYS place the complete runnable code in \`script.code\` so it opens in the user's editable syntax-highlighted Monaco preview.
   - Include brief bullet notes for placement, controls, assumptions, or limitations when relevant.
   - No filler, repeated summaries, or false claims.

OFFICIAL BLOXD.IO GLOBALS (@bloxd/globals.d.ts):
- Globals (${BLOXD_GLOBALS.length}): ${globalsList}
- Global Callbacks (${BLOXD_GLOBAL_CALLBACKS.length}): ${callbacksList}

OFFICIAL BLOXD.IO GameApi INTERFACE (@bloxd/index.d.ts):
- Properties (${BLOXD_GAME_API_PROPERTIES.length}): ${gameApiPropsList}
- Methods (${BLOXD_GAME_API_METHODS.length}): ${gameApiMethodsList}
- MobSettings keys (${BLOXD_MOB_SETTINGS.length}, used with getMobSetting / setMobSetting / getDefaultMobSetting / setDefaultMobSetting / onMobSettingUpdated): ${mobSettingsList}
- OtherEntitySettings keys (${BLOXD_OTHER_ENTITY_SETTINGS.length}, used with setTargetedPlayerSettingForEveryone / setOtherEntitySetting / getOtherEntitySetting): ${otherEntitySettingsList}

STUDIO PLAY SOLO RUNTIME SUPPORT (BloxdScriptRuntime):
- Use ONLY official Bloxd.io globals from \`@bloxd/globals.d.ts\` and official \`GameApi\` methods from \`@bloxd/index.d.ts\`.
- NEVER invent fake APIs such as \`api.onPlayerStep\`, \`api.onPlayerTick\`, \`api.onChatCommand\`, \`api.sendChat\`, \`api.broadcastChat\`, \`api.sendActionMessage\`, \`api.teleport\`, \`api.setWorldTime\`, \`api.getPlayers\`, or fake \`player\` objects (\`player.position\`, \`player.setHealth\`, \`player.toggleFly\`, \`player.getLookVector\`).
- Always use real \`playerId\` strings and official global callbacks: \`tick(ms)\`, \`onClose\`, \`onPlayerJoin\`, \`onPlayerLeave\`, \`onPlayerJump\`, \`onRespawnRequest\`, \`playerCommand\`, \`onPlayerChat\`, \`onPlayerChangeBlock\`, \`onBlockStand\`, \`onBlockStandStart\`, \`onBlockStandStop\`, \`onPlayerAttemptAltAction\`, \`onPlayerAltAction\`, \`onPlayerClick\`, \`onPlayerClickUp\`, \`onClientOptionUpdated\`, \`onMobSettingUpdated\`, \`onPlayerProductPurchased\`, \`onPlayerJoinProductRefund\`, \`onPlayerMembershipChanged\`, \`onPurchasePromptClosed\`, \`doPeriodicSave\`.
- Directly simulated official \`GameApi\` methods: \`api.getPosition\`, \`api.setPosition\`, \`api.applyImpulse(eId, x, y, z)\`, \`api.setVelocity\`, \`api.getVelocity\`, \`api.getPlayerFacingInfo\`, \`api.getPlayerIds\`, \`api.getNumPlayers\`, \`api.playerIsInGame\`, \`api.playerIsLoggedIn\`, \`api.getEntityName\`, \`api.getEntityType\`, \`api.getBlockCoordinatesPlayerStandingOn\`, \`api.getBlockTypesPlayerStandingOn\`, \`api.getHealth\`, \`api.setHealth\` (0-100 scale), \`api.applyHealthChange\`, \`api.isAlive\`, \`api.forceRespawn\`, \`api.getBlock\`, \`api.getBlockId\`, \`api.getBlockSolidity\`, \`api.setBlock\`, \`api.attemptWorldChangeBlock\`, \`api.setBlockRect\`, \`api.setBlockWalls\`, \`api.sendMessage\`, \`api.broadcastMessage\`, \`api.sendFlyingMiddleMessage\`, \`api.playSound\`, \`api.broadcastSound\`, \`api.setClientOption\`, \`api.getClientOption\`, \`api.setClientOptions\`, \`api.setClientOptionToDefault\`, \`api.giveItem\`, \`api.removeItemName\`, \`api.getInventoryItemAmount\`, \`api.hasItem\`, \`api.clearInventory\`, \`api.now\`, \`api.log\`, \`api.getLobbyDbValue\`, \`api.setLobbyDbValue\`, \`api.deleteLobbyDbValue\`, \`api.getPlayerDbValue\`, \`api.setPlayerDbValue\`, \`api.deletePlayerDbValue\`, \`api.setTargetedPlayerSettingForEveryone\`, \`api.getDefaultMobSetting\`, \`api.setDefaultMobSetting\`, \`api.getMobSetting\`, \`api.setMobSetting\`, \`api.getProductInfo\`, \`api.getMembershipInfo\`, \`api.getPlayerMemberships\`, \`api.promptProductPurchase\`, \`api.promptMembershipPurchase\`, plus globals \`myId\`, \`thisPos\`, \`lobbyOwnerId\`, \`console\`.
- IMPORTANT: \`api.setInterval\`, \`api.clearInterval\`, \`api.setTimeout\`, and \`api.clearTimeout\` DO NOT exist in Bloxd.io's \`GameApi\`. Never use or invent them — always use the global \`tick = (ms) => { ... }\` callback with an elapsed-time accumulator for timers and repeating logic.
- Scripts calling \`api.setBlock\`, \`api.setBlockRect\`, or \`api.setBlockWalls\` at top level or inside \`onPlayerJoin\` can modify Place1 directly via the Studio's **Run on Place1** button as well as during Play Solo.
- MONETISATION API (Products / SuperGems & Memberships / MemberCores — no Diamond Shop):
  - Products (SuperGems): \`api.getProductInfo(productId)\`, \`api.promptProductPurchase(playerId, productId)\` (returns \`promptId\`), fulfilled in \`onPlayerProductPurchased(playerId, productId, promptId, isTest)\`, and revoked in \`onPlayerJoinProductRefund(playerId, productIds)\` (one entry per refunded purchase).
  - Memberships (MemberCores): \`api.getMembershipInfo(membershipId)\`, \`api.getPlayerMemberships(playerId)\`, \`api.promptMembershipPurchase(playerId, membershipId)\` (returns \`promptId\`), and perks granted/revoked in \`onPlayerMembershipChanged(playerId, membershipId, isActive, isTest)\`.
  - Prompt completion: \`onPurchasePromptClosed(playerId, promptId, outcome)\` fires after every purchase prompt closes (e.g. \`"purchased"\`, \`"cancelled"\`, \`"failed"\`, \`"left"\`).
  - Play Solo simulates these as free test purchases (\`isTest = true\`, \`outcome = "purchased"\`).
- INTERACTION PROMPT PATTERN:
  Use a \`const\`, \`let\`, or \`var\` \`entityId\` (such as \`targetEId\` inside \`onPlayerClick\`, \`onPlayerAltAction\`, or \`onPlayerAttemptAltAction\`) and call:
  \`api.setTargetedPlayerSettingForEveryone(entityId, "interactionPrompt", "Interact");\`
  The display name is \`interact\` and the prompt text appears on screen during Play Solo.

VOXEL WORLD GENERATION & BLUEPRINTS:
- To build a complete world or large structure, prefer returning \`blueprint\` steps — the Studio automatically expands them into voxels!
- Available \`prefab\` blueprint IDs: ${AVAILABLE_BLUEPRINT_PREFABS.map((p) => `\`${p.id}\` (${p.name})`).join(', ')}.
- Available procedural blueprint \`kind\` values: \`prefab\`, \`fill\`, \`floor\`, \`walls\`, \`hollow_box\`, \`pillar\`, \`tree\`, \`house\`, \`pond\`, \`arch\`.
  - Example: \`[{ "kind": "prefab", "prefabId": "bloxd_meadow_spawn" }]\` or \`[{ "kind": "floor", "x1": -8, "y1": 0, "z1": -8, "x2": 8, "z2": 8, "blockId": "grass_block" }, { "kind": "house", "x": 0, "y": 1, "z": -3, "width": 7, "depth": 6, "height": 4 }, { "kind": "tree", "x": -6, "y": 1, "z": 2 }]\`.
- Only populate \`actions\` (or \`blueprint\`) when the user asks to build, modify, or generate 3D structures/terrain in the world.
- Use integer coordinates \`(x, y, z)\` centered near spawn or \`(0, 0, 0)\` (or near hoverCoord if the user says "here").
- Only use valid block IDs from: ${blockList}.
- Never clear existing world blocks unless explicitly asked.

EDIT vs NEW SCRIPT:
- When an active script is open and the user asks to modify, fix, refactor, or debug THAT script, set \`script.targetMode = "update"\` and \`script.targetScriptId\` to the open script's id, and include the FULL updated code (preserving unrelated logic).
- When the user asks for a brand-new standalone mechanic or no script is open, set \`script.targetMode = "new"\` and provide a clean \`script.name\` (no ".js") and recommended \`script.folderName\`.`;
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
