import { StudioFolder, StudioScript } from '../types/bloxd';
import { INITIAL_FOLDERS, INITIAL_SCRIPTS } from './starterScripts';

export interface TemplateProjectScripts {
  folders: StudioFolder[];
  scripts: StudioScript[];
}

/**
 * Returns tailored Explorer folders, scripts, and nested scripts that match
 * what each Studio template actually is.
 */
export function getTemplateScriptsAndFolders(templateId: string): TemplateProjectScripts {
  switch (templateId) {
    case 'bloxd_meadow_spawn':
      return {
        folders: [
          { id: 'folder_meadow', name: 'Meadow World', isOpen: true },
          { id: 'folder_mini_obby', name: 'Mini Obby', isOpen: true },
        ],
        scripts: [
          {
            id: 'meadow_index',
            name: 'index',
            folderId: null,
            enabled: true,
            language: 'javascript',
            kind: 'index',
            description: 'Main entry point for Bloxd Meadow Spawn.',
            code: `/**
 * Bloxd Meadow Spawn - Main Entry Point (index.js)
 */

onPlayerJoin = (playerId, fromGameReset) => {
  const name = api.getEntityName(playerId);
  api.setClientOption(playerId, "skyBox", "day");
  api.sendMessage(playerId, "Welcome to Bloxd Meadow Spawn, " + name + "!", { color: "lime" });
  api.sendMessage(playerId, "Explore the cottage, pond, or try the mini obby to the east.", { color: "yellow" });
};

tick = (ms) => {
  // Runs 20 times per second (50ms timestep)
};
`,
          },
          {
            id: 'meadow_cottage_door',
            name: 'CottageDoor',
            folderId: 'folder_meadow',
            enabled: true,
            description: 'Proximity doorway and welcome message for the meadow cottage.',
            code: `/**
 * Meadow Cottage Doorway
 * Opens when players approach the front entrance at z = -7.
 */

const DOOR_POS_1 = [0, 2, -7];
const DOOR_POS_2 = [1, 3, -7];
let cottageTickMs = 0;
let doorOpen = false;

tick = (ms) => {
  cottageTickMs += Number(ms) || 50;
  if (cottageTickMs < 250) return;
  cottageTickMs = 0;

  let nearDoor = false;
  for (const playerId of api.getPlayerIds()) {
    const pos = api.getPosition(playerId);
    const dist = Math.hypot(pos[0] - 0.5, pos[2] - -7);
    if (dist <= 3.5 && Math.abs(pos[1] - 2) <= 2.5) {
      nearDoor = true;
      break;
    }
  }

  if (nearDoor !== doorOpen) {
    doorOpen = nearDoor;
    api.setBlockRect(DOOR_POS_1, DOOR_POS_2, doorOpen ? "Air" : "Aspen Wood Planks");
    api.broadcastSound(doorOpen ? "door_open" : "door_close", 0.5, 1, {
      playerIdOrPos: DOOR_POS_1,
      maxHearDist: 16,
    });
  }
};
`,
          },
          {
            id: 'meadow_cottage_lamp',
            name: 'InteriorLight',
            folderId: 'folder_meadow',
            parentScriptId: 'meadow_cottage_door',
            enabled: true,
            description: 'Nested helper script to toggle the meadow cottage ceiling lamp via /lamp.',
            code: `/**
 * Nested under CottageDoor -> toggles the cottage lamp at [0, 4, -10].
 */

let lampOn = true;

playerCommand = (playerId, command) => {
  if (command.trim().toLowerCase() === "lamp") {
    lampOn = !lampOn;
    api.setBlock([0, 4, -10], lampOn ? "Dim Lamp On" : "Dim Lamp Off");
    api.sendMessage(playerId, lampOn ? "Cottage lamp turned ON." : "Cottage lamp turned OFF.", {
      color: "yellow",
    });
    return true;
  }
  return false;
};
`,
          },
          {
            id: 'meadow_pond',
            name: 'PondAmbient',
            folderId: 'folder_meadow',
            enabled: true,
            description: 'Gentle healing and ambient feedback when visiting the meadow pond.',
            code: `/**
 * Meadow Pond Ambient Zone
 * Located around (-7, 0, 6).
 */

let pondTickMs = 0;

tick = (ms) => {
  pondTickMs += Number(ms) || 50;
  if (pondTickMs < 1500) return;
  pondTickMs = 0;

  for (const playerId of api.getPlayerIds()) {
    const pos = api.getPosition(playerId);
    const dist = Math.hypot(pos[0] + 7, pos[2] - 6);
    if (dist <= 4.5 && pos[1] <= 1.5) {
      api.setHealth(playerId, 100);
    }
  }
};
`,
          },
          {
            id: 'meadow_mini_obby',
            name: 'MeadowMiniObby',
            folderId: 'folder_mini_obby',
            enabled: true,
            description: 'Handles the meadow checkpoint, jump pad, and gold finish block.',
            code: `/**
 * Meadow Mini Obby
 * Checkpoint: (8, 0, 0) | Jump Pad: (10, 0, 0) | Finish: (10, 4, 7)
 */

const meadowCheckpoints = new Map();

onBlockStandStart = (playerId, x, y, z, blockName) => {
  if (blockName === "Checkpoint Block") {
    meadowCheckpoints.set(playerId, [x, y + 1, z]);
    api.sendMessage(playerId, "Mini obby checkpoint saved!", { color: "lime" });
    api.playSound(playerId, "checkpoint_chime", 0.6, 1);
  } else if (blockName === "Jump Pad") {
    api.applyImpulse(playerId, 0, 14, 0);
    api.playSound(playerId, "jump_boing", 0.6, 1);
  } else if (blockName === "Block of Gold" && x === 10 && z === 7) {
    api.sendFlyingMiddleMessage(playerId, "Mini Obby Complete!", 2, 1600);
    api.playSound(playerId, "levelup", 0.7, 1);
  }
};
`,
          },
        ],
      };

    case 'medieval_watchtower':
      return {
        folders: [
          { id: 'folder_watchtower', name: 'Watchtower Defense', isOpen: true },
          { id: 'folder_beacon', name: 'Beacon & Signals', isOpen: true },
        ],
        scripts: [
          {
            id: 'tower_index',
            name: 'index',
            folderId: null,
            enabled: true,
            language: 'javascript',
            kind: 'index',
            description: 'Main entry point for Medieval Watchtower.',
            code: `/**
 * Medieval Watchtower - Main Entry Point (index.js)
 */

onPlayerJoin = (playerId, fromGameReset) => {
  const name = api.getEntityName(playerId);
  api.setClientOption(playerId, "skyBox", "sunset");
  api.sendMessage(playerId, "Hold the battlements, " + name + "! Use /lookout or /beacon.", {
    color: "gold",
  });
};

tick = (ms) => {
  // Runs 20 times per second
};
`,
          },
          {
            id: 'tower_guard',
            name: 'BattlementGuard',
            folderId: 'folder_watchtower',
            enabled: true,
            description: 'Alerts players when reaching the fortified watchtower battlements.',
            code: `/**
 * Watchtower Battlement Lookout Detection
 */

const alertedPlayers = new Set();
let guardTickMs = 0;

tick = (ms) => {
  guardTickMs += Number(ms) || 50;
  if (guardTickMs < 400) return;
  guardTickMs = 0;

  for (const playerId of api.getPlayerIds()) {
    const pos = api.getPosition(playerId);
    const onTop = pos[1] >= 12.5 && Math.abs(pos[0]) <= 3.5 && Math.abs(pos[2]) <= 3.5;

    if (onTop && !alertedPlayers.has(playerId)) {
      alertedPlayers.add(playerId);
      api.sendFlyingMiddleMessage(playerId, "Lookout Deck Reached!", 2, 1400);
      api.playSound(playerId, "chime", 0.6, 1.1);
    } else if (!onTop && alertedPlayers.has(playerId)) {
      alertedPlayers.delete(playerId);
    }
  }
};
`,
          },
          {
            id: 'tower_commands',
            name: 'TowerCommands',
            folderId: 'folder_watchtower',
            parentScriptId: 'tower_guard',
            enabled: true,
            description: 'Nested commands to travel between the base gate and lookout deck.',
            code: `/**
 * Nested under BattlementGuard -> /lookout and /base commands.
 */

playerCommand = (playerId, command) => {
  const cmd = command.trim().toLowerCase();
  if (cmd === "lookout" || cmd === "top") {
    api.setPosition(playerId, 0, 14, 0);
    api.sendMessage(playerId, "Warped to the watchtower lookout deck!", { color: "aqua" });
    return true;
  }
  if (cmd === "base" || cmd === "gate") {
    api.setPosition(playerId, 0, 2, 4);
    api.sendMessage(playerId, "Returned to the watchtower base.", { color: "yellow" });
    return true;
  }
  return false;
};
`,
          },
          {
            id: 'tower_beacon',
            name: 'LookoutBeacon',
            folderId: 'folder_beacon',
            enabled: true,
            description: 'Controls the signal beacon lamp at the top of the tower [0, 13, 0].',
            code: `/**
 * Signal Beacon Control
 * Toggle the watchtower beacon with /beacon.
 */

const BEACON_POS = [0, 13, 0];
let beaconLit = true;

playerCommand = (playerId, command) => {
  if (command.trim().toLowerCase() === "beacon") {
    beaconLit = !beaconLit;
    api.setBlock(BEACON_POS, beaconLit ? "Dim Lamp On" : "Dim Lamp Off");
    api.broadcastMessage(
      api.getEntityName(playerId) + (beaconLit ? " LIT the watchtower beacon!" : " dimmed the beacon."),
      { color: beaconLit ? "orange" : "silver" }
    );
    api.broadcastSound("chime", 0.7, beaconLit ? 1.2 : 0.7, {
      playerIdOrPos: BEACON_POS,
      maxHearDist: 40,
    });
    return true;
  }
  return false;
};
`,
          },
        ],
      };

    case 'cozy_cottage':
      return {
        folders: [
          { id: 'folder_cottage', name: 'Cottage Interior', isOpen: true },
          { id: 'folder_hearth', name: 'Chimney & Hearth', isOpen: true },
        ],
        scripts: [
          {
            id: 'cottage_index',
            name: 'index',
            folderId: null,
            enabled: true,
            language: 'javascript',
            kind: 'index',
            description: 'Main entry point for Cozy Timber Cottage.',
            code: `/**
 * Cozy Timber Cottage - Main Entry Point (index.js)
 */

onPlayerJoin = (playerId, fromGameReset) => {
  const name = api.getEntityName(playerId);
  api.setClientOption(playerId, "skyBox", "autumn");
  api.sendMessage(playerId, "Welcome home, " + name + "! Try /lamp or rest by the hearth.", {
    color: "orange",
  });
};

tick = (ms) => {
  // Runs 20 times per second
};
`,
          },
          {
            id: 'cottage_door_lights',
            name: 'CozyDoorAndLights',
            folderId: 'folder_cottage',
            enabled: true,
            description: 'Toggles the cottage front door and warm interior ceiling lamp.',
            code: `/**
 * Cozy Door & Interior Lamp Controller
 * Front door gap at [0, 1..2, -4], ceiling lamp at [0, 4, 0].
 */

let lampLit = true;
let doorClosed = false;

playerCommand = (playerId, command) => {
  const cmd = command.trim().toLowerCase();
  if (cmd === "lamp" || cmd === "lights") {
    lampLit = !lampLit;
    api.setBlock([0, 4, 0], lampLit ? "Dim Lamp On" : "Dim Lamp Off");
    api.sendMessage(playerId, lampLit ? "Lights turned ON." : "Lights dimmed.", { color: "yellow" });
    return true;
  }
  if (cmd === "door") {
    doorClosed = !doorClosed;
    api.setBlockRect([0, 1, -4], [0, 2, -4], doorClosed ? "Maple Wood Planks" : "Air");
    api.playSound(playerId, doorClosed ? "door_close" : "door_open", 0.6, 1);
    return true;
  }
  return false;
};
`,
          },
          {
            id: 'cottage_bookshelf',
            name: 'BookshelfLore',
            folderId: 'folder_cottage',
            parentScriptId: 'cottage_door_lights',
            enabled: true,
            description: 'Nested script showing cozy cottage tips when interacting with the bookshelf.',
            code: `/**
 * Nested under CozyDoorAndLights -> Bookshelf interaction tips.
 */

const TIPS = [
  "Tip: Use /lamp to dim the cottage lights for a cozy evening.",
  "Tip: Use /door to close the front entrance against the wind.",
  "Tip: Stand inside the cottage to slowly restore health by the hearth.",
];

onPlayerAltAction = (playerId, x, y, z, blockName) => {
  if (blockName === "Bookshelf") {
    const tip = TIPS[Math.floor(Math.random() * TIPS.length)];
    api.sendMessage(playerId, tip, { color: "aqua" });
  }
};
`,
          },
          {
            id: 'cottage_hearth',
            name: 'HearthWarmth',
            folderId: 'folder_hearth',
            enabled: true,
            description: 'Restores health gently while resting inside the timber cottage.',
            code: `/**
 * Chimney & Hearth Warmth
 * Players inside the cottage walls slowly heal.
 */

let hearthTickMs = 0;

tick = (ms) => {
  hearthTickMs += Number(ms) || 50;
  if (hearthTickMs < 2000) return;
  hearthTickMs = 0;

  for (const playerId of api.getPlayerIds()) {
    const pos = api.getPosition(playerId);
    const inside =
      Math.abs(pos[0]) <= 3.5 && Math.abs(pos[2]) <= 3.5 && pos[1] >= 0 && pos[1] <= 4.5;
    if (inside) {
      api.setHealth(playerId, 100);
    }
  }
};
`,
          },
        ],
      };

    case 'bloxd_obby_spiral':
      return {
        folders: [
          { id: 'folder_parkour', name: 'Parkour Course', isOpen: true },
          { id: 'folder_obby_controls', name: 'Obby Controls', isOpen: true },
        ],
        scripts: [
          {
            id: 'obby_index',
            name: 'index',
            folderId: null,
            enabled: true,
            language: 'javascript',
            kind: 'index',
            description: 'Main entry point for Bloxd Obby Parkour Spiral.',
            code: `/**
 * Bloxd Obby Parkour Spiral - Main Entry Point (index.js)
 */

onPlayerJoin = (playerId, fromGameReset) => {
  const name = api.getEntityName(playerId);
  api.setClientOption(playerId, "skyBox", "day");
  api.sendMessage(playerId, "Welcome to the Obby Spiral, " + name + "! Reach the Diamond summit!", {
    color: "aqua",
  });
};

tick = (ms) => {
  // Runs 20 times per second
};
`,
          },
          {
            id: 'obby_checkpoints',
            name: 'CheckpointSystem',
            folderId: 'folder_parkour',
            enabled: true,
            description: 'Saves Checkpoint Block progress and respawns players after void falls.',
            code: `/**
 * Obby Spiral Checkpoint & Void Recovery
 */

const playerCheckpoints = new Map();
let checkTickMs = 0;

onBlockStandStart = (playerId, x, y, z, blockName) => {
  if (blockName === "Checkpoint Block") {
    const last = playerCheckpoints.get(playerId);
    if (!last || last[0] !== x || last[1] !== y + 1 || last[2] !== z) {
      playerCheckpoints.set(playerId, [x, y + 1, z]);
      api.sendFlyingMiddleMessage(playerId, "Checkpoint Saved!", 1.5, 1000);
      api.playSound(playerId, "checkpoint_chime", 0.7, 1);
    }
  }
};

tick = (ms) => {
  checkTickMs += Number(ms) || 50;
  if (checkTickMs < 200) return;
  checkTickMs = 0;

  for (const playerId of api.getPlayerIds()) {
    const pos = api.getPosition(playerId);
    if (pos[1] < -5) {
      const respawn = playerCheckpoints.get(playerId) || [0, 2, 0];
      api.setPosition(playerId, respawn);
      api.sendMessage(playerId, "Back to your last checkpoint!", { color: "orange" });
    }
  }
};
`,
          },
          {
            id: 'obby_timer',
            name: 'ObbyTimer',
            folderId: 'folder_parkour',
            parentScriptId: 'obby_checkpoints',
            enabled: true,
            description: 'Nested stopwatch that measures each climb to the gold/diamond summit.',
            code: `/**
 * Nested under CheckpointSystem -> measures run time to the summit.
 */

const runStartTimes = new Map();

onBlockStandStart = (playerId, x, y, z, blockName) => {
  if (blockName === "White Concrete") {
    if (!runStartTimes.has(playerId)) {
      runStartTimes.set(playerId, api.now());
      api.sendMessage(playerId, "Timer started! Climb the spiral!", { color: "yellow" });
    }
  } else if (blockName === "Block of Gold" || blockName === "Block of Diamond") {
    const start = runStartTimes.get(playerId);
    if (start) {
      const secs = ((api.now() - start) / 1000).toFixed(2);
      api.broadcastMessage(
        api.getEntityName(playerId) + " conquered the Obby Spiral in " + secs + "s!",
        { color: "gold" }
      );
      api.playSound(playerId, "levelup", 0.8, 1);
      runStartTimes.delete(playerId);
    }
  }
};
`,
          },
          {
            id: 'obby_pads',
            name: 'BounceAndIcePads',
            folderId: 'folder_parkour',
            enabled: true,
            description: 'Powers Jump Pad, Strong Jump Pad, Landing Pad, and Ice leaps.',
            code: `/**
 * Spiral Obby Velocity Pads & Ice Boosts
 */

onBlockStandStart = (playerId, x, y, z, blockName) => {
  if (blockName === "Jump Pad") {
    api.applyImpulse(playerId, 0, 16, 0);
    api.playSound(playerId, "jump_boing", 0.7, 1);
  } else if (blockName === "Strong Jump Pad") {
    const facing = api.getPlayerFacingInfo(playerId);
    api.applyImpulse(playerId, facing.dir[0] * 10, 20, facing.dir[2] * 10);
    api.playSound(playerId, "speed_whoosh", 0.7, 1.1);
  } else if (blockName === "Landing Pad") {
    api.applyImpulse(playerId, 0, 9, 0);
  } else if (blockName === "Ice") {
    api.sendFlyingMiddleMessage(playerId, "Slippery Ice!", 1.2, 800);
  }
};
`,
          },
          {
            id: 'obby_controls',
            name: 'ObbyCommands',
            folderId: 'folder_obby_controls',
            enabled: true,
            description: 'Chat commands (/restart, /summit, /fly) for playing or testing the spiral.',
            code: `/**
 * Obby Commands: /restart, /summit, /fly
 */

playerCommand = (playerId, command) => {
  const cmd = command.trim().toLowerCase();
  if (cmd === "restart" || cmd === "reset") {
    api.setPosition(playerId, 0, 2, 0);
    api.sendMessage(playerId, "Restarted at the base of the spiral.", { color: "lime" });
    return true;
  }
  if (cmd === "summit") {
    api.setPosition(playerId, 0, 21, 0);
    api.sendMessage(playerId, "Warped to the summit!", { color: "gold" });
    return true;
  }
  if (cmd === "fly") {
    const next = !api.getClientOption(playerId, "creative");
    api.setClientOption(playerId, "creative", next);
    api.sendMessage(playerId, next ? "Flight ENABLED" : "Flight DISABLED", { color: "aqua" });
    return true;
  }
  return false;
};
`,
          },
        ],
      };

    case 'cyber_arena':
      return {
        folders: [
          { id: 'folder_arena_combat', name: 'Arena Combat', isOpen: true },
          { id: 'folder_arena_neon', name: 'Neon Systems', isOpen: true },
        ],
        scripts: [
          {
            id: 'arena_index',
            name: 'index',
            folderId: null,
            enabled: true,
            language: 'javascript',
            kind: 'index',
            description: 'Main entry point for Cyberpunk PVP Arena.',
            code: `/**
 * Cyberpunk PVP Arena - Main Entry Point (index.js)
 */

onPlayerJoin = (playerId, fromGameReset) => {
  const name = api.getEntityName(playerId);
  api.setClientOption(playerId, "skyBox", "night");
  api.sendMessage(playerId, "Enter the Cyber Arena, " + name + "! Hold the center beacon!", {
    color: "aqua",
  });
};

tick = (ms) => {
  // Runs 20 times per second
};
`,
          },
          {
            id: 'arena_teams',
            name: 'SpawnBases',
            folderId: 'folder_arena_combat',
            enabled: true,
            description: 'Assigns fighters to Red (z=-5) or Blue (z=5) spawn bases.',
            code: `/**
 * Red vs Blue Cyber Spawn Bases
 */

const playerTeams = new Map();

onPlayerJoin = (playerId) => {
  const ids = api.getPlayerIds();
  const team = ids.length % 2 === 0 ? "Blue" : "Red";
  playerTeams.set(playerId, team);
  const spawn = team === "Red" ? [0, 3, -5] : [0, 3, 5];
  api.setPosition(playerId, spawn);
  api.sendMessage(playerId, "Assigned to " + team + " Team!", {
    color: team === "Red" ? "red" : "aqua",
  });
};
`,
          },
          {
            id: 'arena_scoreboard',
            name: 'ArenaScoreboard',
            folderId: 'folder_arena_combat',
            parentScriptId: 'arena_teams',
            enabled: true,
            description: 'Nested script tracking arena scores and /score command.',
            code: `/**
 * Nested under SpawnBases -> tracks team points and /score command.
 */

const teamScores = { Red: 0, Blue: 0 };

playerCommand = (playerId, command) => {
  if (command.trim().toLowerCase() === "score") {
    api.sendMessage(
      playerId,
      "Cyber Arena Score — Red: " + teamScores.Red + " | Blue: " + teamScores.Blue,
      { color: "yellow" }
    );
    return true;
  }
  return false;
};
`,
          },
          {
            id: 'arena_beacon',
            name: 'CenterBeacon',
            folderId: 'folder_arena_neon',
            enabled: true,
            description: 'Awards control messages for holding the center moonstone/neon core.',
            code: `/**
 * Center Moonstone Objective at (0, 2..3, 0)
 */

let beaconTickMs = 0;

tick = (ms) => {
  beaconTickMs += Number(ms) || 50;
  if (beaconTickMs < 2000) return;
  beaconTickMs = 0;

  for (const playerId of api.getPlayerIds()) {
    const pos = api.getPosition(playerId);
    const dist = Math.hypot(pos[0], pos[2]);
    if (dist <= 2.2 && pos[1] >= 1) {
      api.sendFlyingMiddleMessage(playerId, "Controlling Center Core!", 1.5, 1100);
      api.playSound(playerId, "chime", 0.5, 1.3);
    }
  }
};
`,
          },
          {
            id: 'arena_pads',
            name: 'ArenaJumpPads',
            folderId: 'folder_arena_neon',
            enabled: true,
            description: 'Launches fighters from either spawn base toward the center platform.',
            code: `/**
 * Spawn Base Jump Pads -> launch players toward (0, 2, 0).
 */

onBlockStandStart = (playerId, x, y, z, blockName) => {
  if (blockName === "Jump Pad") {
    const dirZ = z < 0 ? 11 : -11;
    api.applyImpulse(playerId, 0, 12, dirZ);
    api.playSound(playerId, "speed_whoosh", 0.7, 1.2);
  }
};
`,
          },
        ],
      };

    case 'floating_sky_island':
      return {
        folders: [
          { id: 'folder_sky_island', name: 'Sky Island', isOpen: true },
          { id: 'folder_sky_fountain', name: 'Fountain & Breeze', isOpen: true },
        ],
        scripts: [
          {
            id: 'sky_index',
            name: 'index',
            folderId: null,
            enabled: true,
            language: 'javascript',
            kind: 'index',
            description: 'Main entry point for Floating Sky Island.',
            code: `/**
 * Floating Sky Island - Main Entry Point (index.js)
 */

onPlayerJoin = (playerId, fromGameReset) => {
  const name = api.getEntityName(playerId);
  api.setClientOption(playerId, "skyBox", "day");
  api.sendMessage(playerId, "Welcome to the Floating Sky Island, " + name + "!", { color: "aqua" });
  api.sendMessage(playerId, "Use /island to return or /glide to toggle flight.", { color: "yellow" });
};

tick = (ms) => {
  // Runs 20 times per second
};
`,
          },
          {
            id: 'sky_void_rescue',
            name: 'VoidRescue',
            folderId: 'folder_sky_island',
            enabled: true,
            description: 'Catches players who fall off the floating island and returns them safely.',
            code: `/**
 * Sky Island Void Rescue
 */

let rescueTickMs = 0;

tick = (ms) => {
  rescueTickMs += Number(ms) || 50;
  if (rescueTickMs < 250) return;
  rescueTickMs = 0;

  for (const playerId of api.getPlayerIds()) {
    const pos = api.getPosition(playerId);
    if (pos[1] < -18) {
      api.setPosition(playerId, 0, 2, 0);
      api.sendFlyingMiddleMessage(playerId, "Rescued by Sky Winds!", 1.8, 1200);
      api.playSound(playerId, "chime", 0.7, 1.1);
    }
  }
};
`,
          },
          {
            id: 'sky_commands',
            name: 'SkyCommands',
            folderId: 'folder_sky_island',
            parentScriptId: 'sky_void_rescue',
            enabled: true,
            description: 'Nested commands (/island, /glide) for navigating around the sky island.',
            code: `/**
 * Nested under VoidRescue -> /island and /glide commands.
 */

playerCommand = (playerId, command) => {
  const cmd = command.trim().toLowerCase();
  if (cmd === "island" || cmd === "home") {
    api.setPosition(playerId, 0, 2, 0);
    api.sendMessage(playerId, "Returned to the Sky Island!", { color: "lime" });
    return true;
  }
  if (cmd === "glide" || cmd === "fly") {
    const next = !api.getClientOption(playerId, "creative");
    api.setClientOption(playerId, "creative", next);
    api.sendMessage(playerId, next ? "Sky Glide ENABLED" : "Sky Glide DISABLED", {
      color: "aqua",
    });
    return true;
  }
  return false;
};
`,
          },
          {
            id: 'sky_fountain',
            name: 'CrystalFountain',
            folderId: 'folder_sky_fountain',
            enabled: true,
            description: 'Heals players visiting the crystal water fountain at [2, 0, 2].',
            code: `/**
 * Crystal Fountain Restoration Zone [2, 0, 2]
 */

let fountainTickMs = 0;

tick = (ms) => {
  fountainTickMs += Number(ms) || 50;
  if (fountainTickMs < 1200) return;
  fountainTickMs = 0;

  for (const playerId of api.getPlayerIds()) {
    const pos = api.getPosition(playerId);
    const dist = Math.hypot(pos[0] - 2, pos[2] - 2);
    if (dist <= 2.4 && pos[1] >= -1 && pos[1] <= 3) {
      api.setHealth(playerId, 100);
    }
  }
};
`,
          },
        ],
      };

    default:
      return {
        folders: INITIAL_FOLDERS,
        scripts: INITIAL_SCRIPTS,
      };
  }
}
