import { SkyPreset, StudioScript, VoxelData, VoxelMap, VoxelPosition } from '../types/bloxd';
import { BLOXD_BLOCKS } from '../data/blockDefinitions';
import { makeCoordKey } from './schematicUtils';

export interface ScriptChatMessage {
  id: string;
  text: string;
  type: 'chat' | 'system' | 'error' | 'log';
  timestamp: number;
}

export interface RuntimeCallbacks {
  getPlayVoxels: () => VoxelMap;
  setPlayVoxel: (x: number, y: number, z: number, blockId: string) => void;
  getPlayerPos: () => VoxelPosition;
  getPlayerName?: () => string;
  getPlayerLook: () => { x: number; y: number; z: number };
  teleportPlayer: (x: number, y: number, z: number) => void;
  applyImpulse: (x: number, y: number, z: number) => void;
  setVelocity?: (x: number, y: number, z: number) => void;
  getVelocity?: () => { x: number; y: number; z: number };
  setPlayerHealth: (hp: number) => void;
  getPlayerHealth: () => number;
  togglePlayerFly: (force?: boolean) => boolean;
  setSpawnPoint: (pos: VoxelPosition) => void;
  setPlaySky: (sky: SkyPreset) => void;
  playSound: (soundName: string) => void;
  onChatLog: (msg: ScriptChatMessage) => void;
  onActionMessage: (text: string, durationMs?: number) => void;
  onInteractionPromptChanged: () => void;
}

export interface Place1ScriptResult {
  added: Map<string, VoxelData>;
  removed: Map<string, VoxelData>;
  logs: ScriptChatMessage[];
  changedCount: number;
  error?: string;
}

type RegisteredHandler = (...args: any[]) => any;

// Bidirectional mapping between Studio block IDs (e.g. "stone_brick") and Bloxd.io BlockNames (e.g. "Stone Bricks")
const ID_TO_BLOXD_NAME = new Map<string, string>();
const NAME_OR_ALIAS_TO_ID = new Map<string, string>();

for (const block of BLOXD_BLOCKS) {
  const cleanDisplay = block.name.replace(/\s*\([^)]*\)\s*$/, '').trim();
  ID_TO_BLOXD_NAME.set(block.id, cleanDisplay);
  NAME_OR_ALIAS_TO_ID.set(block.id.toLowerCase(), block.id);
  NAME_OR_ALIAS_TO_ID.set(block.name.toLowerCase(), block.id);
  NAME_OR_ALIAS_TO_ID.set(cleanDisplay.toLowerCase(), block.id);
  NAME_OR_ALIAS_TO_ID.set(cleanDisplay.toLowerCase().replace(/\s+/g, '_'), block.id);
}

// Common official Bloxd.io BlockName aliases
const BLOXD_ALIASES: Record<string, string> = {
  'stone brick': 'stone_brick',
  'stone bricks': 'stone_brick',
  'messy stone': 'messy_stone',
  'mossy messy stone': 'mossy_messy_stone',
  'grass': 'grass_block',
  'grass block': 'grass_block',
  'maple log': 'maple_log',
  'pine log': 'pine_log',
  'aspen log': 'aspen_log',
  'cedar log': 'cedar_log',
  'maple wood planks': 'maple_planks',
  'aspen wood planks': 'aspen_planks',
  'cedar wood planks': 'cedar_planks',
  'pine wood planks': 'pine_planks',
  'plum wood planks': 'plum_planks',
  'jungle wood planks': 'jungle_planks',
  'maple leaves': 'maple_leaves',
  'cherry leaves': 'cherry_leaves',
  'pine leaves': 'pine_leaves',
  'aspen leaves': 'aspen_leaves',
  'brick': 'bricks',
  'bricks': 'bricks',
  'block of gold': 'gold_block',
  'gold block': 'gold_block',
  'block of iron': 'iron_block',
  'iron block': 'iron_block',
  'block of diamond': 'diamond_block',
  'diamond block': 'diamond_block',
  'block of emerald': 'emerald_block',
  'emerald block': 'emerald_block',
  'block of moonstone': 'moonstone_block',
  'moonstone block': 'moonstone_block',
  'dim lamp on': 'dim_lamp_on',
  'white neon': 'white_neon',
  'cyan neon': 'neon_cyan',
  'magenta neon': 'neon_magenta',
  'checkpoint': 'checkpoint',
  'checkpoint block': 'checkpoint',
  'jump pad': 'jump_pad',
  'strong jump pad': 'strong_jump_pad',
  'landing pad': 'landing_pad',
  'bouncy bomb block': 'bouncy_bomb_block',
  'moonstone explosive': 'moonstone_explosive',
  'generator spawn block (red)': 'generator_spawn_red',
  'generator spawn block red': 'generator_spawn_red',
  'generator spawn red': 'generator_spawn_red',
  'red generator spawn block': 'generator_spawn_red',
  'spawn block': 'generator_spawn_red',
};

for (const [alias, id] of Object.entries(BLOXD_ALIASES)) {
  NAME_OR_ALIAS_TO_ID.set(alias, id);
}

export function blockIdToBloxdName(blockId: string | undefined | null): string {
  if (!blockId || blockId.toLowerCase() === 'air') return 'Air';
  return ID_TO_BLOXD_NAME.get(blockId) || blockId;
}

export function normalizeBloxdBlockNameToId(blockName: string | undefined | null): string {
  if (blockName === undefined || blockName === null) return 'air';
  const raw = String(blockName).trim();
  if (!raw || raw.toLowerCase() === 'air') return 'air';
  const lower = raw.toLowerCase();
  const mapped = NAME_OR_ALIAS_TO_ID.get(lower) || NAME_OR_ALIAS_TO_ID.get(lower.replace(/_/g, ' '));
  return mapped || lower.replace(/\s+/g, '_');
}

function formatStyledMessage(message: any): string {
  if (typeof message === 'string') return message;
  if (Array.isArray(message)) {
    return message
      .map((part) => {
        if (typeof part === 'string') return part;
        if (part && typeof part === 'object' && 'str' in part) return String(part.str);
        return '';
      })
      .join('');
  }
  return String(message ?? '');
}

const VALID_SKY_PRESETS = new Set<string>([
  'day',
  'sunset',
  'night',
  'cyber_void',
  'autumn',
  'dreamy',
]);

function resolveSkyPreset(skyVal: any): SkyPreset | null {
  if (typeof skyVal === 'string') {
    const lower = skyVal.toLowerCase();
    if (VALID_SKY_PRESETS.has(lower)) return lower as SkyPreset;
    if (lower.includes('night') || lower.includes('moon') || lower.includes('star')) return 'night';
    if (lower.includes('sunset') || lower.includes('dusk') || lower.includes('evening')) return 'sunset';
    if (lower.includes('autumn') || lower.includes('fall')) return 'autumn';
    if (lower.includes('dream')) return 'dreamy';
    if (lower.includes('void') || lower.includes('cyber') || lower.includes('space')) return 'cyber_void';
    if (lower.includes('day') || lower.includes('default') || lower.includes('earth')) return 'day';
  }
  if (skyVal && typeof skyVal === 'object' && skyVal.type === 'earth') {
    const inc = Number(skyVal.inclination ?? 0.25);
    if (inc <= -0.1 || inc >= 0.85) return 'night';
    if (inc < 0.1 || inc > 0.65) return 'sunset';
    return 'day';
  }
  return null;
}

export class BloxdScriptRuntime {
  private scripts: StudioScript[];
  private callbacks: RuntimeCallbacks;

  // Official Bloxd.io global callbacks (@bloxd/globals.d.ts)
  private rawTickFunctions: RegisteredHandler[] = [];
  private onCloseHandlers: RegisteredHandler[] = [];
  private joinHandlers: RegisteredHandler[] = [];
  private leaveHandlers: RegisteredHandler[] = [];
  private jumpHandlers: RegisteredHandler[] = [];
  private respawnRequestHandlers: RegisteredHandler[] = [];
  private playerCommandHandlers: RegisteredHandler[] = [];
  private playerChatHandlers: RegisteredHandler[] = [];
  private blockChangeHandlers: RegisteredHandler[] = [];
  private blockStandHandlers: RegisteredHandler[] = [];
  private blockStandStartHandlers: RegisteredHandler[] = [];
  private blockStandStopHandlers: RegisteredHandler[] = [];
  private clickHandlers: RegisteredHandler[] = [];
  private clickUpHandlers: RegisteredHandler[] = [];
  private altActionHandlers: RegisteredHandler[] = [];
  private attemptAltActionHandlers: RegisteredHandler[] = [];
  private clientOptionUpdatedHandlers: RegisteredHandler[] = [];
  private mobSettingUpdatedHandlers: RegisteredHandler[] = [];
  private productPurchasedHandlers: RegisteredHandler[] = [];
  private joinProductRefundHandlers: RegisteredHandler[] = [];
  private membershipChangedHandlers: RegisteredHandler[] = [];
  private purchasePromptClosedHandlers: RegisteredHandler[] = [];
  private doPeriodicSaveHandlers: RegisteredHandler[] = [];

  // Runtime state
  private entityPrompts: Map<string, string> = new Map();
  private globalPrompt: string | null = null;
  private targetedSettings: Map<string, Record<string, any>> = new Map();
  private clientOptions: Map<string, Record<string, any>> = new Map();
  private inventories: Map<string, Map<string, number>> = new Map();
  private lobbyDb: Map<string, any> = new Map();
  private playerDb: Map<string, Map<string, any>> = new Map();
  private defaultMobSettings: Map<string, Record<string, any>> = new Map();
  private mobSettings: Map<string, Record<string, any>> = new Map();
  private mobTypes: Map<string, string> = new Map();
  private playerMemberships: Map<string, Set<string>> = new Map();
  private meshEntities: Map<string, { id: string; type: string; name?: string; opts: any; pos: [number, number, number] }> = new Map();
  private meshEntityCounter = 0;
  private queuedCommandCounter = 0;
  private promptCounter = 0;
  private activeTimeoutIds: Set<number> = new Set();
  private activeIntervalIds: Set<number> = new Set();

  private lastStandingBlock: { key: string; x: number; y: number; z: number; blockName: string } | null = null;
  private playerSpawn: VoxelPosition;
  private running = false;
  private modifiedKeys: Set<string> = new Set();

  constructor(scripts: StudioScript[], initialSpawn: VoxelPosition, callbacks: RuntimeCallbacks) {
    this.scripts = scripts.filter((s) => s.enabled);
    this.playerSpawn = { ...initialSpawn };
    this.callbacks = callbacks;
  }

  private log(text: string, type: ScriptChatMessage['type'] = 'log') {
    this.callbacks.onChatLog({
      id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      text,
      type,
      timestamp: Date.now(),
    });
  }

  private getInventoryMap(playerId: string): Map<string, number> {
    const pid = String(playerId || 'local_player');
    let inv = this.inventories.get(pid);
    if (!inv) {
      inv = new Map<string, number>();
      this.inventories.set(pid, inv);
    }
    return inv;
  }

  private getBlockAtCoords(x: number, y: number, z: number): string {
    const key = makeCoordKey(Math.round(x), Math.round(y), Math.round(z));
    const v: VoxelData | undefined = this.callbacks.getPlayVoxels().get(key);
    return v ? blockIdToBloxdName(v.blockId) : 'Air';
  }

  private setBlockAtCoords(x: number, y: number, z: number, blockName: string) {
    const rx = Math.round(x);
    const ry = Math.round(y);
    const rz = Math.round(z);
    const blockId = normalizeBloxdBlockNameToId(blockName);
    this.modifiedKeys.add(makeCoordKey(rx, ry, rz));
    this.callbacks.setPlayVoxel(rx, ry, rz, blockId);
  }

  private createApiProxy() {
    const self = this;
    const myId = 'local_player';

    const resolveCoords = (
      xOrPos: number | number[],
      y?: number,
      z?: number
    ): [number, number, number] => {
      if (Array.isArray(xOrPos)) {
        return [Number(xOrPos[0]) || 0, Number(xOrPos[1]) || 0, Number(xOrPos[2]) || 0];
      }
      return [Number(xOrPos) || 0, Number(y) || 0, Number(z) || 0];
    };

    const setClientOptionInternal = (playerId: string, option: string, value: any) => {
      const pid = String(playerId || myId);
      const opts = self.clientOptions.get(pid) || {};
      opts[option] = value;
      self.clientOptions.set(pid, opts);

      if (option === 'creative') {
        self.callbacks.togglePlayerFly(Boolean(value));
      } else if (option === 'skyBox') {
        const preset = resolveSkyPreset(value);
        if (preset) self.callbacks.setPlaySky(preset);
      } else if (
        option === 'middleTextUpper' ||
        option === 'middleTextLower' ||
        option === 'middleTextTop' ||
        option === 'crosshairText'
      ) {
        if (value !== null && value !== undefined) {
          const text =
            typeof value === 'object' && !Array.isArray(value) && 'str' in value
              ? formatStyledMessage(value.str)
              : formatStyledMessage(value);
          if (text) self.callbacks.onActionMessage(text);
        }
      } else if (option === 'maxHealth' || option === 'initialHealth') {
        if (typeof value === 'number') {
          self.callbacks.setPlayerHealth(Math.round((value / 100) * 20));
        }
      }

      for (const h of self.clientOptionUpdatedHandlers) {
        try {
          h(pid, option, value);
        } catch (err: any) {
          self.log(`onClientOptionUpdated error: ${err?.message || err}`, 'error');
        }
      }
    };

    return {
      // Official GameApi properties (@bloxd/index.d.ts)
      myId,
      thisPos: [self.playerSpawn.x, self.playerSpawn.y, self.playerSpawn.z] as [number, number, number],
      lobbyOwnerId: myId,

      // Position & Movement
      getPosition(entityId: string): [number, number, number] {
        const mesh = self.meshEntities.get(String(entityId));
        if (mesh) return [...mesh.pos] as [number, number, number];
        const p = self.callbacks.getPlayerPos();
        return [p.x, p.y, p.z];
      },
      setPosition(entityId: string, xOrPos: number | number[], y?: number, z?: number) {
        const [tx, ty, tz] = resolveCoords(xOrPos, y, z);
        const mesh = self.meshEntities.get(String(entityId));
        if (mesh) {
          mesh.pos = [tx, ty, tz];
          return;
        }
        self.callbacks.teleportPlayer(tx, ty, tz);
      },
      applyImpulse(_eId: string, xImpulse: number, yImpulse: number, zImpulse: number) {
        self.callbacks.applyImpulse(
          Number(xImpulse) || 0,
          Number(yImpulse) || 0,
          Number(zImpulse) || 0
        );
      },
      setVelocity(_eId: string, x: number, y: number, z: number) {
        if (self.callbacks.setVelocity) {
          self.callbacks.setVelocity(Number(x) || 0, Number(y) || 0, Number(z) || 0);
        } else {
          self.callbacks.applyImpulse(Number(x) || 0, Number(y) || 0, Number(z) || 0);
        }
      },
      getVelocity(_eId: string): [number, number, number] {
        if (self.callbacks.getVelocity) {
          const v = self.callbacks.getVelocity();
          return [v.x, v.y, v.z];
        }
        return [0, 0, 0];
      },
      getPlayerFacingInfo(_playerId: string) {
        const p = self.callbacks.getPlayerPos();
        const dir = self.callbacks.getPlayerLook();
        const moveHeading = Math.atan2(dir.x, dir.z);
        return {
          camPos: [p.x, p.y + 1.6, p.z],
          dir: [dir.x, dir.y, dir.z],
          angleDir: { theta: moveHeading, phi: Math.asin(Math.max(-1, Math.min(1, dir.y))) },
          moveHeading,
        };
      },

      // Players & Entities
      getPlayerIds(): string[] {
        return [myId];
      },
      getNumPlayers(): number {
        return 1;
      },
      playerIsInGame(playerId: string): boolean {
        return playerId === myId;
      },
      playerIsLoggedIn(playerId: string): boolean {
        return playerId === myId;
      },
      getEntityName(entityId: string): string {
        if (entityId === myId) {
          return self.callbacks.getPlayerName?.() || 'Guest';
        }
        const mesh = self.meshEntities.get(String(entityId));
        if (mesh?.name) return mesh.name;
        return String(entityId);
      },
      getEntityType(entityId: string): string {
        if (entityId === myId) return 'Player';
        const mesh = self.meshEntities.get(String(entityId));
        if (mesh) return `MeshEntity:${mesh.type}`;
        return 'MeshEntity';
      },
      attemptCreateMeshEntity(
        type: string,
        opts: Record<string, any>,
        name?: string,
        _physicsOptions?: Record<string, any>,
        _initiatorId?: string
      ): string {
        self.meshEntityCounter += 1;
        const id = `mesh_${self.meshEntityCounter}`;
        const p = self.callbacks.getPlayerPos();
        self.meshEntities.set(id, {
          id,
          type: String(type || 'Box'),
          name: name ? String(name) : undefined,
          opts: opts || {},
          pos: [p.x, p.y, p.z],
        });
        self.log(`[MeshEntity] Created ${type}${name ? ` "${name}"` : ''} (${id})`, 'system');
        return id;
      },
      updateMeshEntity(eId: string, type: string, opts: Record<string, any>) {
        const mesh = self.meshEntities.get(String(eId));
        if (!mesh) return;
        mesh.type = String(type || mesh.type);
        mesh.opts = { ...(mesh.opts || {}), ...(opts || {}) };
      },
      deleteMeshEntity(eId: string): boolean {
        return self.meshEntities.delete(String(eId));
      },
      deleteEntity(eId: string): boolean {
        return self.meshEntities.delete(String(eId));
      },
      getBlockCoordinatesPlayerStandingOn(_playerId: string): number[][] {
        if (self.lastStandingBlock) {
          return [[self.lastStandingBlock.x, self.lastStandingBlock.y, self.lastStandingBlock.z]];
        }
        const p = self.callbacks.getPlayerPos();
        return [[Math.round(p.x), Math.floor(p.y - 0.1), Math.round(p.z)]];
      },
      getBlockTypesPlayerStandingOn(_playerId: string): string[] {
        if (self.lastStandingBlock) return [self.lastStandingBlock.blockName];
        const p = self.callbacks.getPlayerPos();
        const b = self.getBlockAtCoords(Math.round(p.x), Math.floor(p.y - 0.1), Math.round(p.z));
        return b === 'Air' ? [] : [b];
      },

      // Health (Bloxd.io uses 0–100 health scale)
      getHealth(_entityId: string): number {
        return Math.round((self.callbacks.getPlayerHealth() / 20) * 100);
      },
      setHealth(_entityId: string, newHealth: number | null): boolean {
        const val = newHealth === null ? 100 : Math.max(0, Math.min(100, Number(newHealth) || 0));
        self.callbacks.setPlayerHealth(Math.round((val / 100) * 20));
        return true;
      },
      applyHealthChange(_entityId: string, changeAmount: number): boolean {
        const current = Math.round((self.callbacks.getPlayerHealth() / 20) * 100);
        const next = Math.max(0, Math.min(100, current + (Number(changeAmount) || 0)));
        self.callbacks.setPlayerHealth(Math.round((next / 100) * 20));
        return true;
      },
      isAlive(_entityId: string): boolean {
        return self.callbacks.getPlayerHealth() > 0;
      },
      forceRespawn(_playerId: string, respawnPos?: number[]) {
        if (Array.isArray(respawnPos) && respawnPos.length >= 3) {
          self.callbacks.teleportPlayer(respawnPos[0], respawnPos[1], respawnPos[2]);
        } else {
          self.callbacks.teleportPlayer(self.playerSpawn.x, self.playerSpawn.y, self.playerSpawn.z);
        }
        self.callbacks.setPlayerHealth(20);
      },

      // World Blocks (reads/writes live Play Solo voxels & Place1)
      getBlock(xOrPos: number | number[], y?: number, z?: number): string {
        const [bx, by, bz] = resolveCoords(xOrPos, y, z);
        return self.getBlockAtCoords(bx, by, bz);
      },
      getBlockId(x: number, y: number, z: number): number {
        const name = self.getBlockAtCoords(x, y, z);
        if (name === 'Air') return 0;
        const id = normalizeBloxdBlockNameToId(name);
        const idx = BLOXD_BLOCKS.findIndex((b) => b.id === id);
        return idx >= 0 ? idx + 1 : 1;
      },
      getBlockSolidity(xOrPos: number | number[], y?: number, z?: number): boolean {
        const [bx, by, bz] = resolveCoords(xOrPos, y, z);
        const name = self.getBlockAtCoords(bx, by, bz);
        return name !== 'Air' && name !== 'Water' && name !== 'Lava';
      },
      setBlock(
        xOrPos: number | number[],
        yOrBlock: number | string,
        z?: number,
        blockName?: string
      ) {
        if (Array.isArray(xOrPos)) {
          self.setBlockAtCoords(xOrPos[0], xOrPos[1], xOrPos[2], String(yOrBlock ?? 'Air'));
        } else {
          self.setBlockAtCoords(
            Number(xOrPos) || 0,
            Number(yOrBlock) || 0,
            Number(z) || 0,
            String(blockName ?? 'Air')
          );
        }
      },
      attemptWorldChangeBlock(
        _initiatorDbId: string | null,
        x: number,
        y: number,
        z: number,
        blockName: string
      ) {
        self.setBlockAtCoords(x, y, z, blockName);
      },
      setBlockRect(pos1: number[], pos2: number[], blockName: string) {
        if (!Array.isArray(pos1) || !Array.isArray(pos2)) return;
        const minX = Math.round(Math.min(pos1[0], pos2[0]));
        const maxX = Math.round(Math.max(pos1[0], pos2[0]));
        const minY = Math.round(Math.min(pos1[1], pos2[1]));
        const maxY = Math.round(Math.max(pos1[1], pos2[1]));
        const minZ = Math.round(Math.min(pos1[2], pos2[2]));
        const maxZ = Math.round(Math.max(pos1[2], pos2[2]));
        // Safety cap to prevent freezing the browser tab on accidental giant rects
        const total = (maxX - minX + 1) * (maxY - minY + 1) * (maxZ - minZ + 1);
        if (total > 8000) {
          self.log(`setBlockRect skipped: volume (${total}) exceeds Studio safety limit of 8000 blocks.`, 'error');
          return;
        }
        for (let x = minX; x <= maxX; x++) {
          for (let y = minY; y <= maxY; y++) {
            for (let z = minZ; z <= maxZ; z++) {
              self.setBlockAtCoords(x, y, z, blockName);
            }
          }
        }
      },
      setBlockWalls(
        pos1: number[],
        pos2: number[],
        blockName: string,
        hasFloor = false,
        hasCeiling = false
      ) {
        if (!Array.isArray(pos1) || !Array.isArray(pos2)) return;
        const minX = Math.round(Math.min(pos1[0], pos2[0]));
        const maxX = Math.round(Math.max(pos1[0], pos2[0]));
        const minY = Math.round(Math.min(pos1[1], pos2[1]));
        const maxY = Math.round(Math.max(pos1[1], pos2[1]));
        const minZ = Math.round(Math.min(pos1[2], pos2[2]));
        const maxZ = Math.round(Math.max(pos1[2], pos2[2]));
        let placed = 0;
        for (let x = minX; x <= maxX; x++) {
          for (let y = minY; y <= maxY; y++) {
            for (let z = minZ; z <= maxZ; z++) {
              const isWall = x === minX || x === maxX || z === minZ || z === maxZ;
              const isFloor = hasFloor && y === minY;
              const isCeiling = hasCeiling && y === maxY;
              if (isWall || isFloor || isCeiling) {
                self.setBlockAtCoords(x, y, z, blockName);
                placed += 1;
                if (placed >= 8000) return;
              }
            }
          }
        }
      },

      // Messaging & UI
      sendMessage(_playerId: string, message: any) {
        self.log(formatStyledMessage(message), 'chat');
      },
      broadcastMessage(message: any) {
        self.log(formatStyledMessage(message), 'chat');
      },
      sendFlyingMiddleMessage(_playerId: string, message: any, _distanceFromAction?: number, lifetimeMs?: number) {
        const dur = Number.isFinite(Number(lifetimeMs)) && Number(lifetimeMs) > 0 ? Number(lifetimeMs) : 2200;
        self.callbacks.onActionMessage(formatStyledMessage(message), dur);
      },
      queueMiddleTextUpper(_playerId: string, text: any, duration = 2400): string {
        self.queuedCommandCounter += 1;
        const dur = Number.isFinite(Number(duration)) && Number(duration) > 0 ? Number(duration) : 2400;
        self.callbacks.onActionMessage(formatStyledMessage(text), dur);
        return `q_${self.queuedCommandCounter}`;
      },
      queueMiddleTextLower(_playerId: string, text: any, duration = 2400): string {
        self.queuedCommandCounter += 1;
        const dur = Number.isFinite(Number(duration)) && Number(duration) > 0 ? Number(duration) : 2400;
        self.callbacks.onActionMessage(formatStyledMessage(text), dur);
        return `q_${self.queuedCommandCounter}`;
      },

      // Audio
      playSound(_playerId: string, soundName: string) {
        self.callbacks.playSound(String(soundName));
      },
      broadcastSound(soundName: string) {
        self.callbacks.playSound(String(soundName));
      },

      // Client Options
      setClientOption(playerId: string, option: string, value: any) {
        setClientOptionInternal(playerId, option, value);
      },
      getClientOption(playerId: string, option: string) {
        const pid = String(playerId || myId);
        return self.clientOptions.get(pid)?.[option];
      },
      setClientOptions(playerId: string, optionsObj: Record<string, any>) {
        if (!optionsObj || typeof optionsObj !== 'object') return;
        for (const [k, v] of Object.entries(optionsObj)) {
          setClientOptionInternal(playerId, k, v);
        }
      },
      setClientOptionToDefault(playerId: string, option: string) {
        setClientOptionInternal(playerId, option, undefined);
      },

      // Inventory
      giveItem(playerId: string, itemName: string, itemAmount = 1): number {
        const inv = self.getInventoryMap(playerId);
        const name = String(itemName);
        const amt = Math.max(0, Math.round(Number(itemAmount) || 0));
        inv.set(name, (inv.get(name) || 0) + amt);
        return amt;
      },
      removeItemName(playerId: string, itemName: string, amount: number) {
        const inv = self.getInventoryMap(playerId);
        const name = String(itemName);
        const next = Math.max(0, (inv.get(name) || 0) - Math.max(0, Number(amount) || 0));
        if (next === 0) inv.delete(name);
        else inv.set(name, next);
      },
      getInventoryItemAmount(playerId: string, itemName: string): number {
        return self.getInventoryMap(playerId).get(String(itemName)) || 0;
      },
      hasItem(playerId: string, itemName: string): boolean {
        return (self.getInventoryMap(playerId).get(String(itemName)) || 0) > 0;
      },
      clearInventory(playerId: string) {
        self.getInventoryMap(playerId).clear();
      },

      // Utilities
      now(): number {
        return Date.now();
      },
      log(...args: any[]) {
        self.log(args.map((a) => String(a)).join(' '), 'log');
      },

      // Database (in-memory during Play Solo session)
      getLobbyDbValue(key: string) {
        return self.lobbyDb.get(String(key));
      },
      setLobbyDbValue(key: string, value: any) {
        self.lobbyDb.set(String(key), value);
      },
      deleteLobbyDbValue(key: string) {
        self.lobbyDb.delete(String(key));
      },
      getPlayerDbValue(playerId: string, key: string) {
        return self.playerDb.get(String(playerId))?.get(String(key));
      },
      setPlayerDbValue(playerId: string, key: string, value: any) {
        const pid = String(playerId);
        const map = self.playerDb.get(pid) || new Map<string, any>();
        map.set(String(key), value);
        self.playerDb.set(pid, map);
      },
      deletePlayerDbValue(playerId: string, key: string) {
        self.playerDb.get(String(playerId))?.delete(String(key));
      },

      // OtherEntitySettings (e.g. interactionPrompt)
      setTargetedPlayerSettingForEveryone(
        entityId: any,
        settingName: string,
        settingValue: any
      ) {
        const idStr = entityId !== undefined && entityId !== null ? String(entityId) : '';
        const prev = self.targetedSettings.get(idStr) || {};
        prev[settingName] = settingValue;
        self.targetedSettings.set(idStr, prev);

        if (settingName === 'interactionPrompt') {
          const promptText =
            settingValue === null || settingValue === undefined ? '' : String(settingValue);

          if (!idStr || idStr === 'everyone' || idStr === 'local_player' || idStr === 'player') {
            self.globalPrompt = promptText || null;
          } else {
            if (promptText) {
              self.entityPrompts.set(idStr, promptText);
              if (!idStr.startsWith('entity_')) {
                self.globalPrompt = promptText;
              }
            } else {
              self.entityPrompts.delete(idStr);
              if (!idStr.startsWith('entity_')) {
                self.globalPrompt = null;
              }
            }
          }
          self.callbacks.onInteractionPromptChanged();
        }
      },

      // MobSettings API
      getDefaultMobSetting(mobType: string, setting: string) {
        return self.defaultMobSettings.get(String(mobType))?.[setting];
      },
      setDefaultMobSetting(mobType: string, setting: string, value: any) {
        const key = String(mobType);
        const prev = self.defaultMobSettings.get(key) || {};
        prev[setting] = value;
        self.defaultMobSettings.set(key, prev);
      },
      getMobSetting(mobId: string, setting: string, returnDefaultIfNotOverridden = true) {
        const idStr = String(mobId);
        const overrides = self.mobSettings.get(idStr);
        if (overrides && Object.prototype.hasOwnProperty.call(overrides, setting)) {
          return overrides[setting];
        }
        if (returnDefaultIfNotOverridden) {
          const mobType = self.mobTypes.get(idStr);
          if (mobType) return self.defaultMobSettings.get(mobType)?.[setting];
        }
        return undefined;
      },
      setMobSetting(mobId: string, setting: string, value: any) {
        const idStr = String(mobId);
        const prev = self.mobSettings.get(idStr) || {};
        prev[setting] = value;
        self.mobSettings.set(idStr, prev);
        for (const h of self.mobSettingUpdatedHandlers) {
          try {
            h(idStr, setting, value);
          } catch (err: any) {
            self.log(`onMobSettingUpdated error: ${err?.message || err}`, 'error');
          }
        }
      },

      isUsingCustomGameTexturePack(): boolean {
        return false;
      },
      setJoinsWaitForAds(_wait: boolean) {
        // Ad-wait configuration for published Bloxd lobbies
      },
      // Monetisation API (SuperGems Products & MemberCores Memberships — free test mode in Play Solo)
      getProductInfo(productId: string) {
        const id = String(productId);
        return {
          id,
          name: id,
          description: `Test product (${id})`,
          price: 250,
          onSale: true,
        };
      },
      getMembershipInfo(membershipId: string) {
        const id = String(membershipId);
        return {
          id,
          name: id,
          description: `Test membership (${id})`,
          price: 100,
          onSale: true,
        };
      },
      getPlayerMemberships(playerId: string) {
        const id = String(playerId);
        return Array.from(self.playerMemberships.get(id) || []);
      },
      promptProductPurchase(playerId: string, productId: string) {
        const pid = String(playerId);
        const prodId = String(productId);
        self.promptCounter += 1;
        const promptId = `test_prompt_${self.promptCounter}`;
        self.log(`[Test Monetisation] Product purchase prompted: ${prodId} (${promptId})`, 'system');
        for (const h of self.productPurchasedHandlers) {
          try {
            h(pid, prodId, promptId, true);
          } catch (err: any) {
            self.log(`onPlayerProductPurchased error: ${err?.message || err}`, 'error');
          }
        }
        for (const h of self.purchasePromptClosedHandlers) {
          try {
            h(pid, promptId, 'purchased');
          } catch (err: any) {
            self.log(`onPurchasePromptClosed error: ${err?.message || err}`, 'error');
          }
        }
        return promptId;
      },
      promptMembershipPurchase(playerId: string, membershipId: string) {
        const pid = String(playerId);
        const memId = String(membershipId);
        self.promptCounter += 1;
        const promptId = `test_prompt_${self.promptCounter}`;
        const existing = self.playerMemberships.get(pid) || new Set<string>();
        existing.add(memId);
        self.playerMemberships.set(pid, existing);
        self.log(`[Test Monetisation] Membership activated: ${memId} (${promptId})`, 'system');
        for (const h of self.membershipChangedHandlers) {
          try {
            h(pid, memId, true, true);
          } catch (err: any) {
            self.log(`onPlayerMembershipChanged error: ${err?.message || err}`, 'error');
          }
        }
        for (const h of self.purchasePromptClosedHandlers) {
          try {
            h(pid, promptId, 'purchased');
          } catch (err: any) {
            self.log(`onPurchasePromptClosed error: ${err?.message || err}`, 'error');
          }
        }
        return promptId;
      },
    };
  }

  start() {
    this.running = true;
    const api = this.createApiProxy();
    const myId = 'local_player';
    const thisPos: [number, number, number] = [
      this.playerSpawn.x,
      this.playerSpawn.y,
      this.playerSpawn.z,
    ];
    const lobbyOwnerId = 'local_player';

    const customConsole = {
      log: (...args: any[]) => this.log(args.map((a) => String(a)).join(' '), 'log'),
      warn: (...args: any[]) => this.log(args.map((a) => String(a)).join(' '), 'system'),
      error: (...args: any[]) => this.log(args.map((a) => String(a)).join(' '), 'error'),
    };

    const stripImportExportSyntax = (rawCode: string, modIdx: number): string => {
      let idx = 0;
      let code = rawCode;

      // Rewrite ES import statements into __import(...) calls
      code = code.replace(
        /^\s*import\s+([\s\S]*?)\s+from\s+(['"`])([^'"`]+)\2\s*;?/gm,
        (_m, clause: string, _q: string, spec: string) => {
          const cleanSpec = JSON.stringify(spec);
          const trimmed = clause.trim();
          const tmpVar = `__mod_${modIdx}_${idx++}`;
          if (trimmed.startsWith('* as ')) {
            const nsName = trimmed.slice(5).trim();
            return `const ${nsName} = __import(${cleanSpec});`;
          }
          if (trimmed.startsWith('{')) {
            const bindings = trimmed.replace(/\bas\b/g, ':');
            return `const ${bindings} = __import(${cleanSpec});`;
          }
          const braceIdx = trimmed.indexOf('{');
          if (braceIdx > -1) {
            const defName = trimmed.slice(0, braceIdx).replace(/,$/, '').trim();
            const named = trimmed.slice(braceIdx).replace(/\bas\b/g, ':');
            return `const ${tmpVar} = __import(${cleanSpec}); const ${defName} = ${tmpVar}.default !== undefined ? ${tmpVar}.default : ${tmpVar}; const ${named} = ${tmpVar};`;
          }
          return `const ${tmpVar} = __import(${cleanSpec}); const ${trimmed} = ${tmpVar}.default !== undefined ? ${tmpVar}.default : ${tmpVar};`;
        }
      );

      code = code.replace(/^\s*import\s+(['"`])([^'"`]+)\1\s*;?/gm, (_m, _q: string, spec: string) => {
        return `__import(${JSON.stringify(spec)});`;
      });

      // Rewrite ES export declarations into __exports bindings
      code = code.replace(/^\s*export\s+default\s+/gm, '__exports.default = ');
      code = code.replace(
        /^\s*export\s+(async\s+)?function\s+([a-zA-Z_$][a-zA-Z0-9_$]*)/gm,
        (_m, asyncKw: string, fnName: string) =>
          `${asyncKw || ''}function ${fnName}`
      );
      // Track exported function declarations for binding at end
      const exportedFnNames: string[] = [];
      for (const match of rawCode.matchAll(/^\s*export\s+(?:async\s+)?function\s+([a-zA-Z_$][a-zA-Z0-9_$]*)/gm)) {
        exportedFnNames.push(match[1]);
      }

      code = code.replace(
        /^\s*export\s+(const|let|var)\s+([a-zA-Z_$][a-zA-Z0-9_$]*)\s*=/gm,
        (_m, decl: string, varName: string) => `${decl} ${varName} = __exports.${varName} =`
      );

      code = code.replace(/^\s*export\s*\{([^}]+)\}\s*;?/gm, (_m, list: string) => {
        const mapped = list
          .split(',')
          .map((item) => item.trim())
          .filter(Boolean)
          .map((item) => {
            const parts = item.split(/\s+as\s+/);
            if (parts.length === 2) return `${parts[1].trim()}: ${parts[0].trim()}`;
            return item;
          })
          .join(', ');
        return `Object.assign(__exports, { ${mapped} });`;
      });

      if (exportedFnNames.length > 0) {
        const tail = exportedFnNames.map((n) => `if (typeof ${n} !== 'undefined') __exports.${n} = ${n};`).join('\n');
        code = `${code}\n${tail}`;
      }

      return code;
    };

    const executedIds = new Set<string>();
    const moduleCache = new Map<string, Record<string, any>>();
    const resolvingIds = new Set<string>();

    const findScriptBySpecifier = (spec: string): StudioScript | undefined => {
      const cleaned = spec
        .trim()
        .replace(/^\.\//, '')
        .replace(/^\.\.\//, '')
        .replace(/\.(js|ts)$/i, '')
        .toLowerCase();
      return this.scripts.find(
        (s) => s.name.replace(/\.(js|ts)$/i, '').toLowerCase() === cleaned || s.id === spec
      );
    };

    const runScriptModule = (script: StudioScript, scriptIdx: number): Record<string, any> => {
      if (moduleCache.has(script.id)) return moduleCache.get(script.id)!;
      if (resolvingIds.has(script.id)) return {};
      resolvingIds.add(script.id);
      executedIds.add(script.id);

      const cleanName = script.name.replace(/\.(js|ts)$/i, '');
      const moduleExports: Record<string, any> = {};
      moduleCache.set(script.id, moduleExports);

      const resolveBuiltinNodeModule = (spec: string): Record<string, any> | null => {
        if (spec === '@bloxd') {
          return { api, myId, thisPos, lobbyOwnerId };
        }
        if (spec === '@plugins/debug') {
          return {
            debugLog: (message: any) => customConsole.log('[debug]', message),
          };
        }
        if (spec === '@plugins/dialogue') {
          return {
            sayDialogue: (_playerId: string, text: any, opts?: { speakerName?: any; durationMs?: number }) => {
              const speaker = opts?.speakerName ? `${formatStyledMessage(opts.speakerName)}: ` : '';
              const formatted = `${speaker}${formatStyledMessage(text)}`;
              this.callbacks.onActionMessage(formatted, Number(opts?.durationMs) || 4000);
              this.log(formatted, 'system');
            },
            clearDialogue: () => {
              this.callbacks.onActionMessage('', 1);
            },
          };
        }
        if (spec === '@plugins/helpers') {
          return {
            setTimeout: (cb: () => void, delay: number) => {
              const id = window.setTimeout(() => {
                this.activeTimeoutIds.delete(id);
                if (!this.running) return;
                try {
                  cb?.();
                } catch (err: any) {
                  this.log(`[@plugins/helpers setTimeout] ${err?.message || err}`, 'error');
                }
              }, Math.max(0, Number(delay) || 0));
              this.activeTimeoutIds.add(id);
              return id;
            },
            clearTimeout: (id: number) => {
              window.clearTimeout(id);
              this.activeTimeoutIds.delete(id);
            },
            setInterval: (cb: () => void, interval: number) => {
              const id = window.setInterval(() => {
                if (!this.running) return;
                try {
                  cb?.();
                } catch (err: any) {
                  this.log(`[@plugins/helpers setInterval] ${err?.message || err}`, 'error');
                }
              }, Math.max(16, Number(interval) || 50));
              this.activeIntervalIds.add(id);
              return id;
            },
            clearInterval: (id: number) => {
              window.clearInterval(id);
              this.activeIntervalIds.delete(id);
            },
            forceLoadChunk: (_x: number, _y: number, _z: number, onLoaded?: () => void) => {
              try {
                onLoaded?.();
              } catch (err: any) {
                this.log(`[@plugins/helpers forceLoadChunk] ${err?.message || err}`, 'error');
              }
            },
            randomInt: (min: number, max: number, includeMax = false) => {
              const lo = Math.ceil(Number(min) || 0);
              const hi = Math.floor(Number(max) || 0);
              const span = includeMax ? hi - lo + 1 : hi - lo;
              return lo + Math.floor(Math.random() * Math.max(1, span));
            },
            shuffleArray: <T>(arr: T[]): T[] => {
              for (let i = arr.length - 1; i > 0; i--) {
                const j = Math.floor(Math.random() * (i + 1));
                [arr[i], arr[j]] = [arr[j], arr[i]];
              }
              return arr;
            },
            getRandomItem: <T>(arr: readonly T[]): T => arr[Math.floor(Math.random() * arr.length)],
          };
        }
        if (spec === '@plugins/sessionBasedGame') {
          class SessionBasedPlayer {
            readonly playerId: string;
            readonly game: any;
            isSpectating = false;
            team: any = null;
            requestedTeam: any = null;
            qTextId: string | null = null;
            constructor(playerId: string, game: any) {
              this.playerId = playerId;
              this.game = game;
            }
            startPlaying() {
              this.isSpectating = false;
            }
            startSpectating() {
              this.isSpectating = true;
            }
            onMessage() {
              return {};
            }
            onRespawnRequest() {
              return this.game?.gameOptions?.lobby?.spawn;
            }
            getPositionInPlayArea() {
              return api.getPosition(this.playerId);
            }
          }
          class SessionBasedGame {
            readonly gameOptions: any;
            gamePhase: 'beforeGame' | 'inGame' | 'gameFinished' = 'beforeGame';
            map: any = null;
            private playersMap = new Map<string, SessionBasedPlayer>();
            constructor(gameOptions: any) {
              this.gameOptions = gameOptions || {};
              this.map = this.gameOptions.maps?.[0] ?? null;
            }
            getPlayer(playerId: string) {
              return this.playersMap.get(playerId);
            }
            *getPlayers() {
              yield* this.playersMap.values();
            }
            getStartingInText() {
              return 'Starting soon...';
            }
            giveColouredArmourToEveryone() {}
            onPlayerJoin(playerId: string) {
              const PlayerCtor = this.gameOptions.playerConstructor || SessionBasedPlayer;
              const p = new PlayerCtor(playerId, this);
              p.team = this.gameOptions.teams?.[0] ?? null;
              this.playersMap.set(playerId, p);
              this.gamePhase = 'inGame';
              this.gameOptions.onStart?.();
            }
            onPlayerLeave(playerId: string) {
              this.playersMap.delete(playerId);
            }
            onPlayerDie(playerId: string) {
              this.playersMap.get(playerId)?.startSpectating();
            }
            checkWin() {}
            onPlayerChat() {
              return {};
            }
            onPlayerBoughtShopItem() {}
            onPlayerDamagingMob() {
              return undefined;
            }
            tick() {}
            spectatorsAreFaded() {
              return true;
            }
            makeTeamWin(winningTeam: any) {
              this.gamePhase = 'gameFinished';
              this.gameOptions.onFinish?.(winningTeam);
            }
            onBlockStandStart() {}
          }
          return {
            SessionBasedGame,
            SessionBasedPlayer,
            createGame: (opts: any) => new SessionBasedGame(opts),
          };
        }
        return null;
      };

      const localImport = (specifier: string): Record<string, any> => {
        const cleanSpec = specifier.trim();
        const builtin = resolveBuiltinNodeModule(cleanSpec);
        if (builtin) {
          return builtin;
        }
        const target = findScriptBySpecifier(cleanSpec);
        if (!target) {
          this.log(`[${cleanName}] Module "${cleanSpec}" not found in workspace scripts or node_modules.`, 'system');
          return {};
        }
        const tIdx = this.scripts.indexOf(target);
        return runScriptModule(target, tIdx >= 0 ? tIdx : scriptIdx);
      };

      try {
        const transformedCode = stripImportExportSyntax(script.code, scriptIdx);
        // Expose official Bloxd.io globals.d.ts callbacks for assignment or function declaration
        const wrappedSource = `
          const require = __import;
          let tick = undefined;
          let onClose = undefined;
          let onPlayerJoin = undefined;
          let onPlayerLeave = undefined;
          let onPlayerJump = undefined;
          let onRespawnRequest = undefined;
          let playerCommand = undefined;
          let onPlayerChat = undefined;
          let onPlayerChangeBlock = undefined;
          let onBlockStand = undefined;
          let onBlockStandStart = undefined;
          let onBlockStandStop = undefined;
          let onPlayerAttemptAltAction = undefined;
          let onPlayerAltAction = undefined;
          let onPlayerClick = undefined;
          let onPlayerClickUp = undefined;
          let onClientOptionUpdated = undefined;
          let onMobSettingUpdated = undefined;
          let onPlayerReceivingKnockback = undefined;
          let onPlayerProductPurchased = undefined;
          let onPlayerJoinProductRefund = undefined;
          let onPlayerMembershipChanged = undefined;
          let onPurchasePromptClosed = undefined;
          let doPeriodicSave = undefined;
          ${transformedCode}
          return {
            tick: typeof tick === 'function' ? tick : undefined,
            onClose: typeof onClose === 'function' ? onClose : undefined,
            onPlayerJoin: typeof onPlayerJoin === 'function' ? onPlayerJoin : undefined,
            onPlayerLeave: typeof onPlayerLeave === 'function' ? onPlayerLeave : undefined,
            onPlayerJump: typeof onPlayerJump === 'function' ? onPlayerJump : undefined,
            onRespawnRequest: typeof onRespawnRequest === 'function' ? onRespawnRequest : undefined,
            playerCommand: typeof playerCommand === 'function' ? playerCommand : undefined,
            onPlayerChat: typeof onPlayerChat === 'function' ? onPlayerChat : undefined,
            onPlayerChangeBlock: typeof onPlayerChangeBlock === 'function' ? onPlayerChangeBlock : undefined,
            onBlockStand: typeof onBlockStand === 'function' ? onBlockStand : undefined,
            onBlockStandStart: typeof onBlockStandStart === 'function' ? onBlockStandStart : undefined,
            onBlockStandStop: typeof onBlockStandStop === 'function' ? onBlockStandStop : undefined,
            onPlayerAttemptAltAction: typeof onPlayerAttemptAltAction === 'function' ? onPlayerAttemptAltAction : undefined,
            onPlayerAltAction: typeof onPlayerAltAction === 'function' ? onPlayerAltAction : undefined,
            onPlayerClick: typeof onPlayerClick === 'function' ? onPlayerClick : undefined,
            onPlayerClickUp: typeof onPlayerClickUp === 'function' ? onPlayerClickUp : undefined,
            onClientOptionUpdated: typeof onClientOptionUpdated === 'function' ? onClientOptionUpdated : undefined,
            onMobSettingUpdated: typeof onMobSettingUpdated === 'function' ? onMobSettingUpdated : undefined,
            onPlayerProductPurchased: typeof onPlayerProductPurchased === 'function' ? onPlayerProductPurchased : undefined,
            onPlayerJoinProductRefund: typeof onPlayerJoinProductRefund === 'function' ? onPlayerJoinProductRefund : undefined,
            onPlayerMembershipChanged: typeof onPlayerMembershipChanged === 'function' ? onPlayerMembershipChanged : undefined,
            onPurchasePromptClosed: typeof onPurchasePromptClosed === 'function' ? onPurchasePromptClosed : undefined,
            doPeriodicSave: typeof doPeriodicSave === 'function' ? doPeriodicSave : undefined,
          };
        `;

        const fn = new Function(
          'api',
          'console',
          'myId',
          'thisPos',
          'lobbyOwnerId',
          '__import',
          '__exports',
          wrappedSource
        );
        const exported = fn(
          api,
          customConsole,
          myId,
          thisPos,
          lobbyOwnerId,
          localImport,
          moduleExports
        );

        if (exported) {
          if (exported.tick) this.rawTickFunctions.push(exported.tick);
          if (exported.onClose) this.onCloseHandlers.push(exported.onClose);
          if (exported.onPlayerJoin) this.joinHandlers.push(exported.onPlayerJoin);
          if (exported.onPlayerLeave) this.leaveHandlers.push(exported.onPlayerLeave);
          if (exported.onPlayerJump) this.jumpHandlers.push(exported.onPlayerJump);
          if (exported.onRespawnRequest) this.respawnRequestHandlers.push(exported.onRespawnRequest);
          if (exported.playerCommand) this.playerCommandHandlers.push(exported.playerCommand);
          if (exported.onPlayerChat) this.playerChatHandlers.push(exported.onPlayerChat);
          if (exported.onPlayerChangeBlock) this.blockChangeHandlers.push(exported.onPlayerChangeBlock);
          if (exported.onBlockStand) this.blockStandHandlers.push(exported.onBlockStand);
          if (exported.onBlockStandStart) this.blockStandStartHandlers.push(exported.onBlockStandStart);
          if (exported.onBlockStandStop) this.blockStandStopHandlers.push(exported.onBlockStandStop);
          if (exported.onPlayerAttemptAltAction)
            this.attemptAltActionHandlers.push(exported.onPlayerAttemptAltAction);
          if (exported.onPlayerAltAction) this.altActionHandlers.push(exported.onPlayerAltAction);
          if (exported.onPlayerClick) this.clickHandlers.push(exported.onPlayerClick);
          if (exported.onPlayerClickUp) this.clickUpHandlers.push(exported.onPlayerClickUp);
          if (exported.onClientOptionUpdated)
            this.clientOptionUpdatedHandlers.push(exported.onClientOptionUpdated);
          if (exported.onMobSettingUpdated)
            this.mobSettingUpdatedHandlers.push(exported.onMobSettingUpdated);
          if (exported.onPlayerProductPurchased)
            this.productPurchasedHandlers.push(exported.onPlayerProductPurchased);
          if (exported.onPlayerJoinProductRefund)
            this.joinProductRefundHandlers.push(exported.onPlayerJoinProductRefund);
          if (exported.onPlayerMembershipChanged)
            this.membershipChangedHandlers.push(exported.onPlayerMembershipChanged);
          if (exported.onPurchasePromptClosed)
            this.purchasePromptClosedHandlers.push(exported.onPurchasePromptClosed);
          if (exported.doPeriodicSave) this.doPeriodicSaveHandlers.push(exported.doPeriodicSave);
        }
      } catch (err: any) {
        this.log(`[${cleanName}] Error: ${err?.message || err}`, 'error');
      } finally {
        resolvingIds.delete(script.id);
      }
      return moduleExports;
    };

    for (let i = 0; i < this.scripts.length; i++) {
      const script = this.scripts[i];
      if (!executedIds.has(script.id)) {
        runScriptModule(script, i);
      }
    }

    // Fire official onPlayerJoin(playerId, fromGameReset)
    for (const h of this.joinHandlers) {
      try {
        h(myId, false);
      } catch (err: any) {
        this.log(`onPlayerJoin error: ${err?.message || err}`, 'error');
      }
    }
  }

  stop() {
    if (!this.running) return;
    this.running = false;
    for (const tid of this.activeTimeoutIds) {
      window.clearTimeout(tid);
    }
    this.activeTimeoutIds.clear();
    for (const iid of this.activeIntervalIds) {
      window.clearInterval(iid);
    }
    this.activeIntervalIds.clear();
    for (const h of this.leaveHandlers) {
      try {
        h('local_player', true);
      } catch {
        // ignore teardown errors
      }
    }
    for (const h of this.doPeriodicSaveHandlers) {
      try {
        h();
      } catch {
        // ignore teardown errors
      }
    }
    for (const h of this.onCloseHandlers) {
      try {
        h(true);
      } catch {
        // ignore teardown errors
      }
    }
  }

  getModifiedBlockKeys(): string[] {
    return Array.from(this.modifiedKeys);
  }

  triggerStep(x: number, y: number, z: number, blockId: string) {
    if (!this.running) return;
    const blockName = blockIdToBloxdName(blockId);
    const key = makeCoordKey(x, y, z);
    const prev = this.lastStandingBlock;
    const changedBlock = !prev || prev.key !== key;

    if (changedBlock) {
      this.lastStandingBlock = { key, x, y, z, blockName };
      for (const h of this.blockStandStartHandlers) {
        try {
          h('local_player', x, y, z, blockName);
        } catch (err: any) {
          this.log(`onBlockStandStart error: ${err?.message || err}`, 'error');
        }
      }
      if (prev) {
        for (const h of this.blockStandStopHandlers) {
          try {
            h('local_player', prev.x, prev.y, prev.z, prev.blockName);
          } catch (err: any) {
            this.log(`onBlockStandStop error: ${err?.message || err}`, 'error');
          }
        }
      }
    }

    for (const h of this.blockStandHandlers) {
      try {
        h('local_player', x, y, z, blockName);
      } catch (err: any) {
        this.log(`onBlockStand error: ${err?.message || err}`, 'error');
      }
    }
  }

  triggerJump() {
    if (!this.running || this.jumpHandlers.length === 0) return;
    for (const h of this.jumpHandlers) {
      try {
        h('local_player');
      } catch (err: any) {
        this.log(`onPlayerJump error: ${err?.message || err}`, 'error');
      }
    }
  }

  triggerTick(dtSeconds: number) {
    if (!this.running || this.rawTickFunctions.length === 0) return;
    const ms = Math.round(dtSeconds * 1000);
    for (const h of this.rawTickFunctions) {
      try {
        h(ms);
      } catch (err: any) {
        this.log(`tick error: ${err?.message || err}`, 'error');
      }
    }
  }

  triggerClick(
    wasAltClick: boolean,
    x?: number,
    y?: number,
    z?: number,
    blockId?: string,
    targetEntityId?: string | null
  ) {
    if (!this.running || this.clickHandlers.length === 0) return;
    const blockName = blockIdToBloxdName(blockId);
    const eid = targetEntityId || (x !== undefined ? `entity_${x}_${y}_${z}` : null);
    for (const h of this.clickHandlers) {
      try {
        h('local_player', wasAltClick, x, y, z, blockName, eid);
      } catch (err: any) {
        this.log(`onPlayerClick error: ${err?.message || err}`, 'error');
      }
    }
  }

  triggerClickUp(
    wasAltClick: boolean,
    x?: number,
    y?: number,
    z?: number,
    blockId?: string,
    targetEntityId?: string | null
  ) {
    if (!this.running || this.clickUpHandlers.length === 0) return;
    const blockName = blockIdToBloxdName(blockId);
    const eid = targetEntityId || (x !== undefined ? `entity_${x}_${y}_${z}` : null);
    for (const h of this.clickUpHandlers) {
      try {
        h('local_player', wasAltClick, x, y, z, blockName, eid);
      } catch (err: any) {
        this.log(`onPlayerClickUp error: ${err?.message || err}`, 'error');
      }
    }
  }

  triggerAltAction(
    x?: number,
    y?: number,
    z?: number,
    blockId?: string,
    targetEntityId?: string | null
  ) {
    if (!this.running) return;
    const blockName = blockIdToBloxdName(blockId);
    const eid = targetEntityId || (x !== undefined ? `entity_${x}_${y}_${z}` : null);

    let cancelled = false;
    for (const h of this.attemptAltActionHandlers) {
      try {
        const res = h('local_player', x, y, z, blockName, eid);
        if (res === 'preventAction' || res === false) {
          cancelled = true;
        }
      } catch (err: any) {
        this.log(`onPlayerAttemptAltAction error: ${err?.message || err}`, 'error');
      }
    }

    if (cancelled) return;

    for (const h of this.altActionHandlers) {
      try {
        h('local_player', x, y, z, blockName, eid);
      } catch (err: any) {
        this.log(`onPlayerAltAction error: ${err?.message || err}`, 'error');
      }
    }
  }

  triggerChat(rawInput: string) {
    if (!this.running) return;
    const trimmed = rawInput.trim();
    if (!trimmed) return;

    if (trimmed.startsWith('/')) {
      const command = trimmed.slice(1).trim();
      if (this.playerCommandHandlers.length === 0) {
        this.log(`Command "/${command}" sent (no playerCommand callback enabled).`, 'system');
        return;
      }
      let handled = false;
      for (const h of this.playerCommandHandlers) {
        try {
          if (h('local_player', command)) handled = true;
        } catch (err: any) {
          this.log(`playerCommand error: ${err?.message || err}`, 'error');
        }
      }
      if (!handled) {
        this.log(`Unknown command "/${command}".`, 'system');
      }
    } else {
      let allowBroadcast = true;
      for (const h of this.playerChatHandlers) {
        try {
          const res = h('local_player', trimmed);
          if (res === false || res === null) allowBroadcast = false;
        } catch (err: any) {
          this.log(`onPlayerChat error: ${err?.message || err}`, 'error');
        }
      }
      if (allowBroadcast) {
        this.log(`${this.callbacks.getPlayerName?.() || 'Guest'}: ${trimmed}`, 'chat');
      }
    }
  }

  getInteractionPrompt(targetEntityId: string | null): string | null {
    if (targetEntityId && this.entityPrompts.has(targetEntityId)) {
      return this.entityPrompts.get(targetEntityId) || null;
    }
    return this.globalPrompt;
  }

  hasAnyScriptHandlers(): boolean {
    return (
      this.rawTickFunctions.length > 0 ||
      this.joinHandlers.length > 0 ||
      this.jumpHandlers.length > 0 ||
      this.playerCommandHandlers.length > 0 ||
      this.playerChatHandlers.length > 0 ||
      this.blockStandHandlers.length > 0 ||
      this.blockStandStartHandlers.length > 0 ||
      this.blockStandStopHandlers.length > 0 ||
      this.clickHandlers.length > 0 ||
      this.clickUpHandlers.length > 0 ||
      this.altActionHandlers.length > 0 ||
      this.attemptAltActionHandlers.length > 0 ||
      this.mobSettingUpdatedHandlers.length > 0 ||
      this.productPurchasedHandlers.length > 0 ||
      this.joinProductRefundHandlers.length > 0 ||
      this.membershipChangedHandlers.length > 0 ||
      this.purchasePromptClosedHandlers.length > 0
    );
  }
}

/**
 * Executes a script's top-level official Bloxd.io world API calls
 * (`api.setBlock`, `api.setBlockRect`, `api.setBlockWalls`, `api.getBlock`, etc.)
 * directly against Place1 voxels and returns the resulting voxel diff.
 */
export function runScriptOnPlace1(
  script: StudioScript,
  currentVoxels: VoxelMap,
  spawnPoint: VoxelPosition
): Place1ScriptResult {
  const working: VoxelMap = new Map(currentVoxels);
  const added = new Map<string, VoxelData>();
  const removed = new Map<string, VoxelData>();
  const logs: ScriptChatMessage[] = [];
  let changedCount = 0;

  const pushLog = (text: string, type: ScriptChatMessage['type'] = 'log') => {
    logs.push({
      id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      text,
      type,
      timestamp: Date.now(),
    });
  };

  const applyVoxel = (x: number, y: number, z: number, blockId: string) => {
    const rx = Math.round(x);
    const ry = Math.round(y);
    const rz = Math.round(z);
    const key = makeCoordKey(rx, ry, rz);
    const prev = working.get(key);
    if (!blockId || blockId === 'air') {
      if (prev) {
        working.delete(key);
        added.delete(key);
        removed.set(key, prev);
        changedCount += 1;
      }
    } else if (!prev || prev.blockId !== blockId) {
      working.set(key, { blockId });
      added.set(key, { blockId });
      changedCount += 1;
    }
  };

  const runtime = new BloxdScriptRuntime([script], spawnPoint, {
    getPlayVoxels: () => working,
    setPlayVoxel: applyVoxel,
    getPlayerPos: () => ({ ...spawnPoint }),
    getPlayerLook: () => ({ x: 0, y: 0, z: -1 }),
    teleportPlayer: () => {},
    applyImpulse: () => {},
    setPlayerHealth: () => {},
    getPlayerHealth: () => 20,
    togglePlayerFly: () => false,
    setSpawnPoint: () => {},
    setPlaySky: () => {},
    playSound: () => {},
    onChatLog: (msg) => logs.push(msg),
    onActionMessage: (text) => pushLog(text, 'system'),
    onInteractionPromptChanged: () => {},
  });

  runtime.start();
  const errorLog = logs.find((l) => l.type === 'error');
  return {
    added,
    removed,
    logs,
    changedCount,
    error: errorLog?.text,
  };
}
