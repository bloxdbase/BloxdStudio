import { StudioFolder, StudioScript } from '../types/bloxd';

export const INITIAL_FOLDERS: StudioFolder[] = [
  { id: 'folder_gameplay', name: 'Gameplay Mechanics', isOpen: true },
  { id: 'folder_parkour', name: 'Parkour & Obby Systems', isOpen: true },
  { id: 'folder_utilities', name: 'World Utilities', isOpen: false },
];

export const BLANK_BASEPLATE_SCRIPTS: StudioScript[] = [
  {
    id: 'script_index',
    name: 'index.js',
    folderId: null,
    enabled: true,
    language: 'javascript',
    kind: 'index',
    description: 'Main Bloxd.io entry point (index.js).',
    code: `/**
 * Bloxd.io Main Entry Point (index.js)
 */

onPlayerJoin = (playerId, fromGameReset) => {
  const name = api.getEntityName(playerId);
  api.broadcastMessage(name + " joined", { color: "yellow" });
};

tick = (ms) => {
  // Runs 20 times per second (50ms timestep)
};
`,
  },
];

export const INITIAL_SCRIPTS: StudioScript[] = [
  {
    id: 'script_index',
    name: 'index',
    folderId: null,
    enabled: true,
    language: 'javascript',
    kind: 'index',
    description: 'Main Bloxd.io entry point (index.js / index.ts). Required for game code to run.',
    code: `/**
 * Bloxd.io Main Entry Point (index)
 * Required by Bloxd.io world code to run callbacks and register modules.
 */

onPlayerJoin = (playerId, fromGameReset) => {
  const name = api.getEntityName(playerId);
  api.broadcastMessage(name + " joined", { color: "yellow" });
};

tick = (ms) => {
  // Runs 20 times per second (50ms timestep)
};
`,
  },
  {
    id: 'script_checkpoint',
    name: 'CheckpointSystem',
    folderId: 'folder_parkour',
    enabled: true,
    description: 'Saves player checkpoint coordinates using onBlockStandStart and handles void respawns with tick.',
    code: `/**
 * Bloxd.io Checkpoint System
 * Uses official globals.d.ts callbacks: onBlockStandStart & tick
 * Uses official GameApi methods: api.getPlayerIds, api.getPosition, api.setPosition, api.sendMessage, api.playSound
 */

const playerCheckpoints = new Map();
let checkTickMs = 0;

onBlockStandStart = (playerId, x, y, z, blockName) => {
  if (blockName === "Checkpoint Block") {
    const last = playerCheckpoints.get(playerId);
    const isNew = !last || last[0] !== x || last[2] !== z;

    if (isNew) {
      playerCheckpoints.set(playerId, [x, y + 1, z]);
      api.sendMessage(
        playerId,
        "Checkpoint saved! (" + x + ", " + (y + 1) + ", " + z + ")",
        { color: "lime" }
      );
      api.playSound(playerId, "checkpoint_chime", 0.7, 1);
    }
  }
};

// Check for players falling into the void using official tick(ms)
tick = (ms) => {
  checkTickMs += Number(ms) || 50;
  if (checkTickMs < 200) return;
  checkTickMs = 0;

  for (const playerId of api.getPlayerIds()) {
    const pos = api.getPosition(playerId);
    if (pos[1] < -15) {
      const respawn = playerCheckpoints.get(playerId) || [0, 2, 1];
      api.setPosition(playerId, respawn);
      api.sendMessage(playerId, "Respawned at your latest checkpoint!", { color: "orange" });
    }
  }
};

console.log("[Bloxd Studio] CheckpointSystem loaded.");`,
  },
  {
    id: 'script_boosters',
    name: 'SpeedAndJumpBooster',
    folderId: 'folder_parkour',
    enabled: true,
    description: 'Uses onBlockStandStart and api.applyImpulse to launch players on Jump Pads, Strong Jump Pads, and Landing Pads.',
    code: `/**
 * Bloxd.io Velocity Pads & Boosters
 * Official callbacks & GameApi: onBlockStandStart, api.applyImpulse, api.getPlayerFacingInfo, api.playSound, api.sendFlyingMiddleMessage
 */

onBlockStandStart = (playerId, x, y, z, blockName) => {
  if (blockName === "Jump Pad") {
    api.applyImpulse(playerId, 0, 16.5, 0);
    api.playSound(playerId, "jump_boing", 0.7, 1);
    api.sendFlyingMiddleMessage(playerId, "Jump Boost!", 2, 1200);
  }

  if (blockName === "Strong Jump Pad") {
    const facing = api.getPlayerFacingInfo(playerId);
    api.applyImpulse(playerId, facing.dir[0] * 12, 20, facing.dir[2] * 12);
    api.playSound(playerId, "speed_whoosh", 0.6, 1.1);
  }

  if (blockName === "Landing Pad") {
    api.applyImpulse(playerId, 0, 9, 0);
  }
};`,
  },
  {
    id: 'script_doublejump',
    name: 'DoubleJumpAndFlight',
    folderId: 'folder_parkour',
    enabled: true,
    description: 'Enables double jumping in midair with alt action / double jump and creative flight via chat command /fly.',
    code: `/**
 * Bloxd.io Double Jump & Flight System
 * - Double tap jump / alt action to double jump in midair.
 * - Type /fly or /creative in chat to toggle flight mode.
 */

const playerJumpCounts = new Map();
const playerLastJumpTime = new Map();

// Enable creative flight via chat command /fly
playerCommand = (playerId, command) => {
  const cmd = command.trim().toLowerCase();
  if (cmd === "fly" || cmd === "flight") {
    const isCreative = !api.getClientOption(playerId, "creative");
    api.setClientOption(playerId, "creative", isCreative);
    api.sendMessage(playerId, isCreative ? "Flight ENABLED (/fly)" : "Flight DISABLED", { color: "aqua" });
    return true;
  }
  return false;
};

// Double jump handler on player alt action
onPlayerAltAction = (playerId) => {
  const now = Date.now();
  const lastTime = playerLastJumpTime.get(playerId) || 0;
  const count = playerJumpCounts.get(playerId) || 0;

  if (now - lastTime < 350 && count < 2) {
    api.applyImpulse(playerId, 0, 14.5, 0);
    api.playSound(playerId, "jump_boing", 0.7, 1.4);
    api.sendFlyingMiddleMessage(playerId, "Double Jump!", 1.5, 1000);
    playerJumpCounts.set(playerId, count + 1);
  } else {
    playerLastJumpTime.set(playerId, now);
    playerJumpCounts.set(playerId, 1);
  }
};

// Reset jump count when standing on a block
onBlockStandStart = (playerId, x, y, z, blockName) => {
  playerJumpCounts.set(playerId, 0);
};

console.log("[Bloxd Studio] DoubleJumpAndFlight system loaded.");`,
  },
  {
    id: 'script_doortoggle',
    name: 'AutomaticDoorTrigger',
    folderId: 'folder_gameplay',
    enabled: true,
    description: 'Opens a 3x3 sliding gate when players approach within 4.5 blocks using tick and api.setBlockRect.',
    code: `/**
 * Automatic Sliding Gate
 * Official callback: tick(ms)
 * Official GameApi: api.getPlayerIds, api.getPosition, api.setBlockRect, api.broadcastSound
 */

const DOOR_POS_1 = [0, 1, -3];
const DOOR_POS_2 = [2, 3, -3];
let isDoorOpen = false;
let doorTickMs = 0;

/** @param {boolean} open */
function setDoorState(open) {
  if (isDoorOpen === open) return;
  isDoorOpen = open;

  api.setBlockRect(DOOR_POS_1, DOOR_POS_2, open ? "Air" : "Stone Bricks");
  api.broadcastSound(open ? "door_open" : "door_close", 0.6, 1, {
    playerIdOrPos: DOOR_POS_1,
    maxHearDist: 20,
  });
}

tick = (ms) => {
  doorTickMs += Number(ms) || 50;
  if (doorTickMs < 250) return;
  doorTickMs = 0;

  let someoneNear = false;
  for (const playerId of api.getPlayerIds()) {
    const pos = api.getPosition(playerId);
    const dist = Math.hypot(pos[0] - DOOR_POS_1[0], pos[2] - DOOR_POS_1[2]);
    if (dist <= 4.5 && Math.abs(pos[1] - DOOR_POS_1[1]) <= 3) {
      someoneNear = true;
      break;
    }
  }

  setDoorState(someoneNear);
};`,
  },
  {
    id: 'script_commands',
    name: 'CustomChatCommands',
    folderId: 'folder_utilities',
    enabled: true,
    description: 'Registers chat commands (/spawn, /heal, /creative, /day, /night) via playerCommand.',
    code: `/**
 * Bloxd.io Custom Chat Commands
 * Official callback: playerCommand(playerId, command)
 * Official GameApi: api.setPosition, api.setHealth, api.getClientOption, api.setClientOption, api.getEntityName, api.sendMessage, api.broadcastMessage
 */

playerCommand = (playerId, command) => {
  const parts = command.trim().split(/\\s+/);
  const cmd = (parts[0] || "").toLowerCase();

  switch (cmd) {
    case "spawn":
      api.setPosition(playerId, 0, 2, 1);
      api.sendMessage(playerId, "Teleported to world spawn!", { color: "lime" });
      return true;

    case "heal":
      api.setHealth(playerId, 100);
      api.sendMessage(playerId, "Health restored to 100!", { color: "lime" });
      return true;

    case "fly":
    case "creative": {
      const next = !api.getClientOption(playerId, "creative");
      api.setClientOption(playerId, "creative", next);
      api.sendMessage(playerId, next ? "Creative fly ENABLED" : "Creative fly DISABLED", { color: "aqua" });
      return true;
    }

    case "day":
      api.setClientOption(playerId, "skyBox", "day");
      api.broadcastMessage("Time set to Day by " + api.getEntityName(playerId), { color: "yellow" });
      return true;

    case "night":
      api.setClientOption(playerId, "skyBox", "night");
      api.broadcastMessage("Time set to Night by " + api.getEntityName(playerId), { color: "lightblue" });
      return true;

    default:
      api.sendMessage(playerId, "Commands: /spawn, /heal, /fly, /day, /night", { color: "silver" });
      return false;
  }
};`,
  },
];
