import React, { useState } from 'react';
import {
  Play,
  Square,
  Undo2,
  Redo2,
  Download,
  FolderOpen,
  Plus,
  Box,
  Eraser,
  Pipette,
  Layers,
  Sparkles,
  Settings,
  Grid,
  Share2,
  Trash2,
  Globe2,
  Maximize2,
  Image as ImageIcon,
  Search,
  MessageSquareCode,
  Wand2,
  X,
  MousePointerClick,
  Hand,
  ArrowRightLeft,
  MonitorDown,
  Monitor,
  Laptop,
  Terminal,
  Home,
  UserCircle2,
} from 'lucide-react';
import { ToolType, CameraMode, SkyPreset, ScriptKind } from '../../types/bloxd';
import { EXPLORER_CREATE_PRESETS } from '../../utils/shopHelper';
import { BLOXD_GLOBAL_QUICK_INSERTS, BLOXD_NODE_MODULE_PRESETS } from '../../utils/monacoSetup';
import bloxdAiLogo from '../../assets/images/bloxd_ai_logo_1798822175496.jpg';

export type RibbonTabType =
  | 'file'
  | 'home'
  | 'model'
  | 'model2'
  | 'bloxd'
  | 'view'
  | 'publish'
  | 'monetise'
  | 'mesh_entity'
  | 'textures'
  | 'toolbox'
  | 'settings'
  | 'script';

interface TopRibbonProps {
  worldName: string;
  setWorldName: (name: string) => void;
  activeTab: RibbonTabType;
  setActiveTab: (tab: RibbonTabType) => void;
  hasActiveScript: boolean;
  activeTool: ToolType;
  setActiveTool: (tool: ToolType) => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onOpenHome?: () => void;
  onNewWorld: () => void;
  onOpenImport: () => void;
  onOpenExport: () => void;
  onOpenConverter?: () => void;
  onOpenPrefabs: () => void;
  onOpenCommunity: () => void;
  onOpenSettings: () => void;
  onClearWorld: () => void;
  isPlaying: boolean;
  onTogglePlay: () => void;
  cameraMode: CameraMode;
  setCameraMode: (mode: CameraMode) => void;
  skyPreset: SkyPreset;
  setSkyPreset: (preset: SkyPreset) => void;
  showGrid: boolean;
  setShowGrid: (show: boolean) => void;
  showExplorer: boolean;
  setShowExplorer: (show: boolean) => void;
  showProperties: boolean;
  setShowProperties: (show: boolean) => void;
  sphereRadius: number;
  setSphereRadius: (r: number) => void;
  onOpenAssistant: () => void;
  isAssistantOpen: boolean;
  onOpenDesktopDownload?: (platform?: 'windows' | 'mac' | 'linux') => void;
  onOpenTexturePack: () => void;
  texturePackName: string;
  // Script ribbon actions
  onScriptFind?: () => void;
  onScriptFormat?: () => void;
  onScriptToggleComment?: () => void;
  onScriptInsertTemplate?: (code: string) => void;
  onScriptInsertSnippet?: (code: string) => void;
  onMonetiseInsert?: (
    code: string,
    suggestedScriptName: string,
    replace?: boolean,
    kind?: ScriptKind
  ) => void;
  onRunScriptOnPlace1?: () => void;
  onScriptAskAssistant?: () => void;
  onCloseActiveScript?: () => void;
  bloxdUsername?: string | null;
  onOpenAccount?: () => void;
}

const SCRIPT_TEMPLATES: Record<string, { title: string; code: string }> = {
  place1Builder: {
    title: 'Build Structure in Your Bloxd World (setBlockRect / setBlockWalls)',
    code: `/* Builds a Stone Brick shrine directly in your Bloxd world when you click "Run on World" or Play Solo */
api.setBlockRect([-3, 0, -10], [3, 0, -4], "Stone Bricks");
api.setBlockWalls([-3, 1, -10], [3, 3, -4], "Maple Wood Planks", false, false);
api.setBlockRect([-1, 1, -4], [1, 2, -4], "Air");
api.setBlock([0, 3, -4], "Dim Lamp On");
api.setBlock([0, 1, -7], "Block of Gold");
api.log("Built shrine in your Bloxd world!");`,
  },
  interact: {
    title: 'Interact (interactionPrompt)',
    code: `// Interact Prompt on Mesh / Block Entity
// Use const, let, or var entityId inside onPlayerClick, onPlayerAltAction, or onPlayerAttemptAltAction
const entityId = "everyone";
api.setTargetedPlayerSettingForEveryone(entityId, "interactionPrompt", "Interact");

onPlayerAltAction = (playerId, x, y, z, block, targetEId) => {
  const meshEntityId = targetEId;
  api.setTargetedPlayerSettingForEveryone(meshEntityId, "interactionPrompt", "Interacted!");
  api.sendFlyingMiddleMessage(playerId, "Interacted with " + block + "!", 2, 1200);
};`,
  },
  checkpoint: {
    title: 'Checkpoint & Void Recovery',
    code: `// Bloxd.io Checkpoint Script (official onBlockStandStart + tick)
const checkpoints = new Map();
let tickMs = 0;

onBlockStandStart = (playerId, x, y, z, blockName) => {
  if (blockName === "Checkpoint Block") {
    checkpoints.set(playerId, [x, y + 1, z]);
    api.sendMessage(playerId, "Checkpoint saved!", { color: "lime" });
    api.playSound(playerId, "chime", 0.7, 1);
  }
};

tick = (ms) => {
  tickMs += Number(ms) || 50;
  if (tickMs < 200) return;
  tickMs = 0;
  for (const playerId of api.getPlayerIds()) {
    const pos = api.getPosition(playerId);
    if (pos[1] < -15) {
      api.setPosition(playerId, checkpoints.get(playerId) || [0, 2, 1]);
    }
  }
};`,
  },
  jumpPad: {
    title: 'High Velocity Launch Pad',
    code: `// Bloxd.io Launch Pad (official onBlockStandStart + api.applyImpulse)
onBlockStandStart = (playerId, x, y, z, blockName) => {
  if (blockName === "Jump Pad") {
    api.applyImpulse(playerId, 0, 18, 0);
    api.playSound(playerId, "boing", 0.7, 1);
    api.sendFlyingMiddleMessage(playerId, "Launched!", 2, 1200);
  }
};`,
  },
  teleportCommand: {
    title: 'Teleport Chat Command',
    code: `// Chat Command: /tp <x> <y> <z> (official playerCommand + api.setPosition)
playerCommand = (playerId, command) => {
  const parts = command.trim().split(/\\s+/);
  if ((parts[0] || "").toLowerCase() === "tp" && parts.length >= 4) {
    const x = parseFloat(parts[1]);
    const y = parseFloat(parts[2]);
    const z = parseFloat(parts[3]);
    api.setPosition(playerId, x, y, z);
    api.sendMessage(playerId, "Teleported to (" + x + ", " + y + ", " + z + ")", { color: "lime" });
    return true;
  }
  return false;
};`,
  },
  timer: {
    title: 'Parkour Stopwatch',
    code: `// Parkour Run Stopwatch (official onBlockStandStart + api.now + api.broadcastMessage)
const playerTimes = new Map();

onBlockStandStart = (playerId, x, y, z, blockName) => {
  if (blockName === "White Concrete") {
    playerTimes.set(playerId, api.now());
    api.sendFlyingMiddleMessage(playerId, "Timer Started!", 2, 1200);
  } else if (blockName === "Block of Gold") {
    const start = playerTimes.get(playerId);
    if (start) {
      const elapsed = ((api.now() - start) / 1000).toFixed(2);
      api.broadcastMessage(api.getEntityName(playerId) + " completed the obby in " + elapsed + "s!", { color: "gold" });
      playerTimes.delete(playerId);
    }
  }
};`,
  },
};

const MONETISE_TEMPLATES: Record<string, { title: string; scriptName: string; code: string }> = {
  superGemProduct: {
    title: 'Add SuperGem Product (promptProductPurchase)',
    scriptName: 'SuperGemProducts',
    code: `// SuperGem Product Purchase & Fulfillment (Monetisation API)
const PRODUCT_ID = "diamonds_10";

onPlayerProductPurchased = (playerId, productId, promptId, isTest) => {
  if (productId === PRODUCT_ID) {
    api.giveItem(playerId, "Diamond", 10);
    api.sendMessage(playerId, isTest ? "§e[Test] Granted 10 Diamonds!" : "§aThanks for your purchase!");
  }
};

onPurchasePromptClosed = (playerId, promptId, outcome) => {
  if (outcome === "purchased") {
    api.playSound(playerId, "levelup", 0.6, 1);
  }
};

onPlayerAltAction = (playerId) => {
  const promptId = api.promptProductPurchase(playerId, PRODUCT_ID);
  console.log("Opened product prompt:", promptId);
};`,
  },
  membershipProduct: {
    title: 'Add Membership Product (promptMembershipPurchase)',
    scriptName: 'MembershipPerks',
    code: `// MemberCores Membership Purchase & Perks (Monetisation API)
const MEMBERSHIP_ID = "vip";

onPlayerMembershipChanged = (playerId, membershipId, isActive, isTest) => {
  if (membershipId === MEMBERSHIP_ID) {
    api.setClientOption(playerId, "speedMultiplier", isActive ? 1.35 : 1);
    api.sendMessage(
      playerId,
      isActive ? (isTest ? "§e[Test] VIP Membership active!" : "§aVIP Membership active!") : "§7VIP Membership ended."
    );
  }
};

onPlayerAltAction = (playerId) => {
  const memberships = api.getPlayerMemberships(playerId);
  if (memberships.includes(MEMBERSHIP_ID)) {
    api.sendMessage(playerId, "§aYou already hold VIP Membership!");
    return;
  }
  const promptId = api.promptMembershipPurchase(playerId, MEMBERSHIP_ID);
  console.log("Opened membership prompt:", promptId);
};`,
  },
  refundProduct: {
    title: 'Refund Product (onPlayerJoinProductRefund)',
    scriptName: 'ProductRefunds',
    code: `// Handle SuperGem Product Refunds on Player Join (Monetisation API)
onPlayerJoinProductRefund = (playerId, productIds) => {
  for (const productId of productIds) {
    if (productId === "diamonds_10") {
      const held = api.getInventoryItemAmount(playerId, "Diamond");
      const removeAmt = Math.min(held, 10);
      if (removeAmt > 0) {
        api.removeItemName(playerId, "Diamond", removeAmt);
      }
      api.sendMessage(playerId, "§cRefund processed for " + productId);
    }
  }
};`,
  },
  membershipInfo: {
    title: 'Get Membership Info (getMembershipInfo)',
    scriptName: 'MembershipInfo',
    code: `// Check Membership Info before prompting (Monetisation API)
const MEMBERSHIP_ID = "vip";

onPlayerJoin = (playerId) => {
  const info = api.getMembershipInfo(MEMBERSHIP_ID);
  if (info) {
    api.sendMessage(playerId, "§b" + info.name + " — " + info.price + " MemberCores");
  }
};`,
  },
};

const MONETISATION_EVENTS: Array<{ id: string; label: string; apiName: string; code: string }> = [
  {
    id: 'add_supergem_product',
    label: 'Add SuperGem Product',
    apiName: 'api.promptProductPurchase',
    code: `// Add SuperGem Product (api.promptProductPurchase)
const productPromptId = api.promptProductPurchase(playerId, "diamonds_10");
console.log("SuperGem prompt opened:", productPromptId);`,
  },
  {
    id: 'add_membership_product',
    label: 'Add Membership Product',
    apiName: 'api.promptMembershipPurchase',
    code: `// Add Membership Product (api.promptMembershipPurchase)
const membershipPromptId = api.promptMembershipPurchase(playerId, "vip");
console.log("Membership prompt opened:", membershipPromptId);`,
  },
  {
    id: 'product_purchased',
    label: 'On Product Purchased',
    apiName: 'onPlayerProductPurchased',
    code: `onPlayerProductPurchased = (playerId, productId, promptId, isTest) => {
  if (productId === "diamonds_10") {
    api.giveItem(playerId, "Diamond", 10);
    api.sendMessage(playerId, isTest ? "§e[Test] Product granted!" : "§aPurchase complete!");
  }
};`,
  },
  {
    id: 'refund_product',
    label: 'Refund Product',
    apiName: 'onPlayerJoinProductRefund',
    code: `onPlayerJoinProductRefund = (playerId, productIds) => {
  for (const productId of productIds) {
    if (productId === "diamonds_10") {
      const held = api.getInventoryItemAmount(playerId, "Diamond");
      const removeAmt = Math.min(held, 10);
      if (removeAmt > 0) {
        api.removeItemName(playerId, "Diamond", removeAmt);
      }
      api.sendMessage(playerId, "§cRefund processed for " + productId);
    }
  }
};`,
  },
  {
    id: 'membership_changed',
    label: 'On Membership Changed',
    apiName: 'onPlayerMembershipChanged',
    code: `onPlayerMembershipChanged = (playerId, membershipId, isActive, isTest) => {
  if (membershipId === "vip") {
    api.setClientOption(playerId, "speedMultiplier", isActive ? 1.35 : 1);
  }
};`,
  },
  {
    id: 'prompt_closed',
    label: 'On Purchase Prompt Closed',
    apiName: 'onPurchasePromptClosed',
    code: `onPurchasePromptClosed = (playerId, promptId, outcome) => {
  if (outcome === "purchased") {
    api.playSound(playerId, "levelup", 0.6, 1);
  }
};`,
  },
  {
    id: 'get_product_info',
    label: 'Get Product Info',
    apiName: 'api.getProductInfo',
    code: `// Get SuperGem Product Info
const productInfo = api.getProductInfo("diamonds_10");
if (productInfo) {
  api.sendMessage(playerId, productInfo.name + ": " + productInfo.price + " SuperGems");
}`,
  },
  {
    id: 'get_membership_info',
    label: 'Get Membership Info',
    apiName: 'api.getMembershipInfo',
    code: `// Get MemberCores Membership Info
const membershipInfo = api.getMembershipInfo("vip");
if (membershipInfo) {
  api.sendMessage(playerId, membershipInfo.name + ": " + membershipInfo.price + " MemberCores");
}`,
  },
  {
    id: 'get_player_memberships',
    label: 'Get Player Memberships',
    apiName: 'api.getPlayerMemberships',
    code: `// Get Active Player Memberships
const memberships = api.getPlayerMemberships(playerId);
if (memberships.includes("vip")) {
  api.sendMessage(playerId, "§aVIP perks enabled!");
}`,
  },
];

const MESH_ENTITY_ACTIONS: Array<{
  id: string;
  label: string;
  scriptName: string;
  kind: ScriptKind;
  apiName: string;
  code: string;
}> = [
  {
    id: 'box',
    label: 'Box Mesh',
    scriptName: 'BoxMeshEntity',
    kind: 'mesh_entity_box',
    apiName: 'api.attemptCreateMeshEntity("Box", ...)',
    code: `// Create a Box Mesh Entity with api.attemptCreateMeshEntity
const meshId = api.attemptCreateMeshEntity(
  "Box",
  {
    width: 1.5,
    height: 1.5,
    depth: 1.5,
    diffuseColor: [56, 189, 248],
    autoRotate: true,
  },
  "BoxMesh",
  { doPhysics: false }
);
if (meshId) {
  const pos = api.getPosition(playerId);
  api.setPosition(meshId, pos[0] + 2, pos[1] + 1, pos[2] - 3);
}`,
  },
  {
    id: 'bloxd_block',
    label: 'BloxdBlock',
    scriptName: 'BloxdBlockMesh',
    kind: 'mesh_entity_block',
    apiName: 'api.attemptCreateMeshEntity("BloxdBlock", ...)',
    code: `// Create a BloxdBlock Mesh Entity with api.attemptCreateMeshEntity
const blockMeshId = api.attemptCreateMeshEntity(
  "BloxdBlock",
  {
    blockName: "Block of Gold",
    size: 1.4,
    autoRotate: true,
  },
  "FloatingGoldBlock"
);
if (blockMeshId) {
  const pos = api.getPosition(playerId);
  api.setPosition(blockMeshId, pos[0], pos[1] + 1.5, pos[2] - 4);
}`,
  },
  {
    id: 'person',
    label: 'Person NPC',
    scriptName: 'PersonMesh',
    kind: 'mesh_entity_person',
    apiName: 'api.attemptCreateMeshEntity("Person", ...)',
    code: `// Create a Person NPC Mesh Entity with api.attemptCreateMeshEntity
const npcId = api.attemptCreateMeshEntity(
  "Person",
  {
    size: 1,
    pose: "standing",
  },
  "GuideNPC"
);
if (npcId) {
  const pos = api.getPosition(playerId);
  api.setPosition(npcId, pos[0] - 2, pos[1], pos[2] - 3);
  api.setTargetedPlayerSettingForEveryone(npcId, "interactable", true);
  api.setTargetedPlayerSettingForEveryone(npcId, "interactionPrompt", "Talk to Guide");
}`,
  },
  {
    id: 'leaderboard',
    label: 'Leaderboard',
    scriptName: 'LeaderboardMesh',
    kind: 'mesh_entity_leaderboard',
    apiName: 'api.attemptCreateMeshEntity("Leaderboard", ...)',
    code: `// Create a 3D Leaderboard Mesh Entity with api.attemptCreateMeshEntity
const boardId = api.attemptCreateMeshEntity(
  "Leaderboard",
  {
    leaderboard: "Wins",
    title: "Top Players",
    scoreLabel: "Wins",
    size: 1,
  },
  "WinsLeaderboard"
);
if (boardId) {
  const pos = api.getPosition(playerId);
  api.setPosition(boardId, pos[0], pos[1] + 2, pos[2] - 5);
}`,
  },
  {
    id: 'particles',
    label: 'Particle Emitter',
    scriptName: 'ParticleEmitterMesh',
    kind: 'mesh_entity_particles',
    apiName: 'api.attemptCreateMeshEntity("ParticleEmitter", ...)',
    code: `// Create a ParticleEmitter Mesh Entity with api.attemptCreateMeshEntity
const emitterId = api.attemptCreateMeshEntity(
  "ParticleEmitter",
  {
    texture: "square",
    minLifeTime: 0.4,
    maxLifeTime: 1.2,
    minEmitPower: 1,
    maxEmitPower: 3,
    minSize: 0.15,
    maxSize: 0.35,
    gravity: [0, -1, 0],
    velocityGradients: [],
    colorGradients: [{ color: [56, 189, 248] }],
    blendMode: 0,
    width: 1,
    height: 1,
    depth: 1,
    emitRate: 25,
    emitterShape: "box",
  },
  "SparkleEmitter"
);
if (emitterId) {
  const pos = api.getPosition(playerId);
  api.setPosition(emitterId, pos[0], pos[1] + 1, pos[2] - 3);
}`,
  },
  {
    id: 'physics_box',
    label: 'Physics Box',
    scriptName: 'PhysicsMeshBox',
    kind: 'mesh_entity_box',
    apiName: 'api.attemptCreateMeshEntity("Box", ..., { doPhysics: true })',
    code: `// Create a Physics-enabled Box Mesh Entity
const crateId = api.attemptCreateMeshEntity(
  "Box",
  {
    width: 1,
    height: 1,
    depth: 1,
    texture: "Maple Wood Planks",
  },
  "PhysicsCrate",
  { doPhysics: true, collidesEntities: true }
);
if (crateId) {
  const pos = api.getPosition(playerId);
  api.setPosition(crateId, pos[0], pos[1] + 2, pos[2] - 3);
}`,
  },
  {
    id: 'update_mesh',
    label: 'Update Mesh',
    scriptName: 'MeshEntityUpdater',
    kind: 'mesh_entity',
    apiName: 'api.updateMeshEntity(eId, type, opts)',
    code: `// Update an existing Mesh Entity created with api.attemptCreateMeshEntity
api.updateMeshEntity(meshId, "Box", {
  width: 2,
  height: 2,
  depth: 2,
  diffuseColor: [34, 197, 94],
});`,
  },
  {
    id: 'delete_mesh',
    label: 'Delete Mesh',
    scriptName: 'MeshEntityCleaner',
    kind: 'mesh_entity',
    apiName: 'api.deleteMeshEntity(eId)',
    code: `// Remove a Mesh Entity from the world
api.deleteMeshEntity(meshId);`,
  },
];

const MESH_ENTITY_TEMPLATES: Record<
  string,
  { title: string; scriptName: string; kind: ScriptKind; code: string }
> = {
  floatingPrize: {
    title: 'Rotating Prize BloxdBlock (attemptCreateMeshEntity)',
    scriptName: 'FloatingPrizeMesh',
    kind: 'mesh_entity_block',
    code: `// Spawns a rotating Prize Block using api.attemptCreateMeshEntity
let prizeMeshId = null;

onPlayerJoin = (playerId) => {
  if (!prizeMeshId) {
    const pos = api.getPosition(playerId);
    prizeMeshId = api.attemptCreateMeshEntity(
      "BloxdBlock",
      {
        blockName: "Block of Gold",
        size: 1.5,
        autoRotate: true,
      },
      "PrizeBlock"
    );
    if (prizeMeshId) {
      api.setPosition(prizeMeshId, pos[0], pos[1] + 2, pos[2] - 4);
      api.setTargetedPlayerSettingForEveryone(prizeMeshId, "interactable", true);
      api.setTargetedPlayerSettingForEveryone(prizeMeshId, "interactionPrompt", "Claim Prize");
    }
  }
};

onPlayerAltAction = (playerId, _x, _y, _z, _block, targetEId) => {
  if (prizeMeshId && targetEId === prizeMeshId) {
    api.giveItem(playerId, "Gold Coin", 10);
    api.sendFlyingMiddleMessage(playerId, "+10 Gold Coins!", 2, 1600);
    api.deleteMeshEntity(prizeMeshId);
    prizeMeshId = null;
  }
};`,
  },
  npcGuide: {
    title: 'Interactive NPC Guide (Person + interactionPrompt)',
    scriptName: 'NPCGuideMesh',
    kind: 'mesh_entity_person',
    code: `// Spawns an interactive Person Mesh Entity using api.attemptCreateMeshEntity
let npcId = null;

onPlayerJoin = (playerId) => {
  if (!npcId) {
    const pos = api.getPosition(playerId);
    npcId = api.attemptCreateMeshEntity(
      "Person",
      { size: 1, pose: "standing" },
      "StudioGuide"
    );
    if (npcId) {
      api.setPosition(npcId, pos[0] + 2, pos[1], pos[2] - 4);
      api.setTargetedPlayerSettingForEveryone(npcId, "interactable", true);
      api.setTargetedPlayerSettingForEveryone(npcId, "interactionPrompt", "Talk to Guide");
    }
  }
};

onPlayerAltAction = (playerId, _x, _y, _z, _block, targetEId) => {
  if (npcId && targetEId === npcId) {
    api.sendMessage(playerId, "Guide: Welcome to your Bloxd world! Good luck exploring!", { color: "aqua" });
  }
};`,
  },
  physicsCrates: {
    title: 'Alt-Action Physics Box Spawner (Box + doPhysics)',
    scriptName: 'PhysicsBoxSpawner',
    kind: 'mesh_entity_box',
    code: `// Spawns physics-enabled Box Mesh Entities on Alt-Action
onPlayerAttemptAltAction = (playerId, x, y, z) => {
  if (x === undefined || y === undefined || z === undefined) return;
  const crateId = api.attemptCreateMeshEntity(
    "Box",
    {
      width: 1,
      height: 1,
      depth: 1,
      texture: "Maple Wood Planks",
    },
    "PhysicsCrate",
    { doPhysics: true, collidesEntities: true },
    playerId
  );
  if (crateId) {
    api.setPosition(crateId, x, y + 1.6, z);
    api.applyImpulse(crateId, 0, 5, 0);
  }
};`,
  },
};

const TICK_SNIPPET = `// Bloxd.io repeating timer using tick (api.setInterval does not exist)
let elapsedMs = 0;

tick = (ms) => {
  elapsedMs += Number(ms) || 50;
  if (elapsedMs < 1000) return;
  elapsedMs = 0;
  // Runs every ~1 second
};`;

const INTERACT_SNIPPET = `// Interact: place entityId at the mesh entity using onPlayerClick, onPlayerAltAction, or onPlayerAttemptAltAction (const, let, or var)
const entityId = "everyone";
api.setTargetedPlayerSettingForEveryone(entityId, "interactionPrompt", "Interact");

onPlayerAltAction = (playerId, x, y, z, block, targetEId) => {
  const clickedEntityId = targetEId;
  api.setTargetedPlayerSettingForEveryone(clickedEntityId, "interactionPrompt", "Interacted!");
  api.sendFlyingMiddleMessage(playerId, "Interacted with " + block + "!", 2, 1200);
};`;

const ON_CLICK_SNIPPET = `onPlayerClick = (playerId, wasAltClick, x, y, z, block, targetEId) => {
  const entityId = targetEId;
  api.sendFlyingMiddleMessage(playerId, "Clicked " + block + "!", 2, 1200);
};`;

const ON_ALT_ACTION_SNIPPET = `onPlayerAttemptAltAction = (playerId, x, y, z, block, targetEId) => {
  const entityId = targetEId;
  api.setTargetedPlayerSettingForEveryone(entityId, "interactionPrompt", "Interact");
};`;

const COMMENT_SNIPPETS: Array<{ id: string; label: string; title: string; code: string }> = [
  {
    id: 'jsdoc',
    label: 'JSDoc Comment',
    title: 'Insert a JSDoc documentation block (/** ... */)',
    code: `/**
 * Description
 */`,
  },
  {
    id: 'jsdoc_fn',
    label: 'JSDoc Function',
    title: 'Insert a JSDoc function comment with @param and @returns',
    code: `/**
 * Describes what this function does.
 * @param {string} playerId
 * @returns {void}
 */`,
  },
  {
    id: 'multiline',
    label: 'Multiline Comment',
    title: 'Insert a multiline block comment (/* ... */)',
    code: `/*
 * Multiline comment
 * (Bloxd does not support single-line // comments)
 */`,
  },
  {
    id: 'section',
    label: 'Section Header',
    title: 'Insert a multiline section header comment',
    code: `/* ========================================
 * SECTION TITLE
 * ======================================== */`,
  },
  {
    id: 'inline_block',
    label: 'Inline Block /* */',
    title: 'Insert a short inline block comment',
    code: `/* note */`,
  },
];

export const TopRibbon: React.FC<TopRibbonProps> = ({
  worldName,
  setWorldName,
  activeTab,
  setActiveTab,
  hasActiveScript,
  activeTool,
  setActiveTool,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  onOpenHome,
  onNewWorld,
  onOpenImport,
  onOpenExport,
  onOpenConverter,
  onOpenPrefabs,
  onOpenCommunity,
  onOpenSettings,
  onClearWorld,
  isPlaying,
  onTogglePlay,
  cameraMode,
  setCameraMode,
  skyPreset,
  setSkyPreset,
  showGrid,
  setShowGrid,
  showExplorer,
  setShowExplorer,
  showProperties,
  setShowProperties,
  sphereRadius,
  setSphereRadius,
  onOpenAssistant,
  isAssistantOpen,
  onOpenDesktopDownload,
  onOpenTexturePack,
  texturePackName,
  onScriptFind,
  onScriptFormat,
  onScriptToggleComment,
  onScriptInsertTemplate,
  onScriptInsertSnippet,
  onMonetiseInsert,
  onRunScriptOnPlace1,
  onScriptAskAssistant,
  onCloseActiveScript,
  bloxdUsername,
  onOpenAccount,
}) => {
  const [isEditingName, setIsEditingName] = useState(false);

  const ribbonTabs: Array<{ id: RibbonTabType; label: string }> = [
    { id: 'file', label: 'FILE' },
    { id: 'home', label: 'HOME' },
    { id: 'model', label: 'MODEL' },
    { id: 'model2', label: 'MODEL' },
    { id: 'bloxd', label: 'BLOXD' },
    { id: 'view', label: 'VIEW' },
    { id: 'publish', label: 'PUBLISH' },
    { id: 'monetise', label: 'MONETISE' },
    { id: 'mesh_entity', label: 'MESH ENTITY' },
    { id: 'textures', label: 'TEXTURES' },
    { id: 'toolbox', label: 'TOOLBOX / GALLERY' },
    { id: 'settings', label: 'GAME SETTINGS' },
    ...(hasActiveScript ? [{ id: 'script' as const, label: 'SCRIPT' }] : []),
  ];

  return (
    <header className="bg-[#18181b] border-b border-[#27272a] text-[#e2e8f0] select-none shrink-0 flex flex-col z-20">
      {/* Upper Quick Access & Window Title Bar */}
      <div className="flex items-center justify-between px-3 py-1 bg-[#121214] border-b border-[#27272a] text-xs">
        {/* Left: Brand + Quick Access Icons + Place Title */}
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1.5 pr-1">
            <button
              type="button"
              onClick={onOpenHome}
              className="w-7 h-7 shrink-0 flex items-center justify-center rounded hover:bg-[#27272a] transition-colors"
              title="Bloxd Studio Home"
              aria-label="Bloxd Studio Home"
            >
              <img
                src="./assets/aistudio/bloxd_studio_logo_9c6320de.png"
                alt="Bloxd Studio logo"
                className="w-6 h-6 object-contain"
                draggable={false}
              />
            </button>
          </div>

          {/* Quick Access Toolbar */}
          <div className="flex items-center gap-0.5">
            {onOpenHome && (
              <button
                type="button"
                onClick={onOpenHome}
                title="Start Page (Home)"
                aria-label="Start Page (Home)"
                className="p-1 hover:bg-[#27272a] text-zinc-300 hover:text-white rounded transition-colors"
              >
                <Home className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              onClick={onNewWorld}
              title="New Place"
              className="p-1 hover:bg-[#27272a] text-zinc-300 hover:text-white rounded transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={onOpenImport}
              title="Import .bx, .bloxdschem, or 3D model (.glb, .gltf, .obj, .stl, .ply, .fbx, .rblx → blocks)"
              className="p-1 hover:bg-[#27272a] text-zinc-300 hover:text-white rounded transition-colors"
            >
              <FolderOpen className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={onOpenExport}
              title="Export .bx (BloxdStudio Export) & Converter"
              className="p-1 hover:bg-[#27272a] text-zinc-300 hover:text-white rounded transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
            </button>
            <div className="h-3.5 w-px bg-[#27272a] mx-1" />
            <button
              onClick={onUndo}
              disabled={!canUndo}
              title="Undo (Ctrl+Z)"
              className="p-1 hover:bg-[#27272a] disabled:opacity-30 text-zinc-300 hover:text-white rounded transition-colors"
            >
              <Undo2 className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={onRedo}
              disabled={!canRedo}
              title="Redo (Ctrl+Y)"
              className="p-1 hover:bg-[#27272a] disabled:opacity-30 text-zinc-300 hover:text-white rounded transition-colors"
            >
              <Redo2 className="w-3.5 h-3.5" />
            </button>
            <div className="h-3.5 w-px bg-[#27272a] mx-1" />
            {isPlaying ? (
              <button
                onMouseDown={(e) => e.preventDefault()}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onTogglePlay();
                }}
                title="Stop Play Solo (ESC)"
                className="p-1 hover:bg-rose-950/60 text-rose-400 rounded transition-colors"
              >
                <Square className="w-3.5 h-3.5 fill-current" />
              </button>
            ) : (
              <button
                onMouseDown={(e) => e.preventDefault()}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onTogglePlay();
                }}
                title="Play Solo"
                className="p-1 hover:bg-sky-950/60 text-[#38bdf8] rounded transition-colors"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
              </button>
            )}
          </div>

          <div className="h-3.5 w-px bg-[#27272a] mx-1" />

          {/* Place Title */}
          {isEditingName ? (
            <input
              type="text"
              value={worldName}
              autoFocus
              onBlur={() => setIsEditingName(false)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') setIsEditingName(false);
              }}
              onChange={(e) => setWorldName(e.target.value)}
              className="bg-[#18181b] border border-[#0284c7] rounded px-2 py-0.5 text-xs text-white outline-none w-44"
            />
          ) : (
            <button
              onClick={() => setIsEditingName(true)}
              className="text-zinc-200 hover:text-white hover:bg-[#202024] px-2 py-0.5 rounded transition-colors font-medium text-xs"
              title="Click to rename your Bloxd world"
            >
              {worldName} - Bloxd Studio
            </button>
          )}
        </div>

        {/* Right Zone: Account + Bloxd Studio AI Dock + Export */}
        <div className="flex items-center gap-2">
          {onOpenAccount && (
            <button
              type="button"
              onClick={onOpenAccount}
              className="flex items-center gap-1.5 px-2.5 py-0.5 rounded text-xs font-medium bg-[#18181b] hover:bg-[#27272a] text-zinc-200 border border-[#3f3f46] transition-colors whitespace-nowrap"
              title={bloxdUsername ? `Bloxd account: ${bloxdUsername}` : 'Sign in with Bloxd account'}
            >
              <UserCircle2 className="w-3.5 h-3.5 text-[#38bdf8]" />
              <span className="max-w-[120px] truncate">
                {bloxdUsername || 'Sign in'}
              </span>
            </button>
          )}

          <button
            onClick={onOpenAssistant}
            className={`flex items-center gap-1.5 px-2.5 py-0.5 rounded text-xs font-semibold transition-all border ${
              isAssistantOpen
                ? 'bg-[#0284c7] border-[#38bdf8] text-white'
                : 'bg-[#18181b] hover:bg-[#27272a] text-[#38bdf8] border-[#3f3f46]'
            }`}
            title="Toggle Bloxd Studio AI Side Dock"
          >
            <img
              src={bloxdAiLogo}
              alt="Bloxd Studio AI"
              referrerPolicy="no-referrer"
              className="w-4 h-4 rounded-[3px] object-cover border border-sky-500/40 shrink-0"
              draggable={false}
            />
            <span>Bloxd Studio AI</span>
          </button>

          <button
            onClick={onOpenExport}
            className="flex items-center gap-1.5 px-2.5 py-0.5 bg-[#0284c7] hover:bg-[#0369a1] text-white font-medium rounded text-xs transition-colors"
          >
            <Share2 className="w-3 h-3" />
            <span>Export / .bx</span>
          </button>
        </div>
      </div>

      {/* Ribbon Tab Strip */}
      <div className="flex items-center justify-between px-3 bg-[#18181b] border-b border-[#27272a]">
        <nav className="flex items-center gap-0.5 text-[11px]">
          {ribbonTabs.map((tab) => {
            const isScript = tab.id === 'script';
            const isMonetise = tab.id === 'monetise';
            const isMeshEntity = tab.id === 'mesh_entity';
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => {
                  if (tab.id === 'file') {
                    onOpenImport();
                  } else if (tab.id === 'textures') {
                    onOpenTexturePack();
                    setActiveTab('textures');
                  } else if (tab.id === 'toolbox') {
                    onOpenCommunity();
                    setActiveTab('toolbox');
                  } else if (tab.id === 'settings') {
                    onOpenSettings();
                    setActiveTab('settings');
                  } else {
                    setActiveTab(tab.id);
                  }
                }}
                className={`px-3 py-1 font-medium transition-colors border-b-2 -mb-px ${
                  isActive
                    ? isScript
                      ? 'border-[#38bdf8] text-[#38bdf8] bg-[#202024]'
                      : isMonetise
                      ? 'border-amber-400 text-amber-300 bg-amber-950/40'
                      : isMeshEntity
                      ? 'border-teal-400 text-teal-300 bg-teal-950/40'
                      : 'border-[#38bdf8] text-white bg-[#202024]'
                    : isScript
                    ? 'border-transparent text-[#38bdf8] hover:bg-[#202024]'
                    : isMonetise
                    ? 'border-transparent text-amber-400 hover:bg-amber-950/30'
                    : isMeshEntity
                    ? 'border-transparent text-teal-400 hover:bg-teal-950/30'
                    : 'border-transparent text-zinc-400 hover:text-zinc-100 hover:bg-[#202024]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </nav>

        <div className="flex items-center gap-2 text-[11px] text-zinc-400">
          <button
            onClick={onOpenTexturePack}
            className="flex items-center gap-1 hover:text-[#38bdf8] px-2 py-0.5 rounded transition-colors hover:bg-[#202024]"
            title="Manage Bloxd Texture Pack"
          >
            <ImageIcon className="w-3.5 h-3.5 text-amber-400" />
            <span>
              Textures: <strong className="text-zinc-200 font-medium">{texturePackName}</strong>
            </span>
          </button>

          <button
            onClick={onOpenCommunity}
            className="flex items-center gap-1 hover:text-[#38bdf8] px-2 py-0.5 rounded transition-colors hover:bg-[#202024]"
          >
            <Globe2 className="w-3.5 h-3.5" />
            <span>Toolbox / Gallery</span>
          </button>

          <button
            onClick={onOpenSettings}
            className="flex items-center gap-1 hover:text-[#38bdf8] px-2 py-0.5 rounded transition-colors hover:bg-[#202024]"
          >
            <Settings className="w-3.5 h-3.5" />
            <span>Game Settings</span>
          </button>
        </div>
      </div>

      {/* Ribbon Toolbar Shelf */}
      <div className="px-3 py-1.5 bg-[#151518] flex items-center gap-2 overflow-x-auto min-h-[60px]">
        {activeTab === 'file' && (
          <div className="flex items-center gap-2">
            <button
              onClick={onOpenImport}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-[#0284c7] hover:bg-[#0369a1] text-white rounded text-xs font-medium"
            >
              <FolderOpen className="w-3.5 h-3.5" />
              <span>Import .bx / .bloxdschem / 3D Model</span>
            </button>
            <button
              onClick={onOpenExport}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-[#18181b] hover:bg-[#27272a] border border-[#3f3f46] text-zinc-200 rounded text-xs font-medium"
            >
              <Download className="w-3.5 h-3.5 text-emerald-400" />
              <span>Export .bx</span>
            </button>
            <button
              onClick={onNewWorld}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-[#18181b] hover:bg-[#27272a] border border-[#3f3f46] text-zinc-200 rounded text-xs font-medium"
            >
              <Plus className="w-3.5 h-3.5 text-amber-400" />
              <span>New World</span>
            </button>
          </div>
        )}
        {activeTab === 'textures' && (
          <div className="flex items-center gap-2">
            <button
              onClick={onOpenTexturePack}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white rounded text-xs font-medium"
            >
              <ImageIcon className="w-3.5 h-3.5" />
              <span>Manage Texture Pack ({texturePackName})</span>
            </button>
          </div>
        )}
        {activeTab === 'toolbox' && (
          <div className="flex items-center gap-2">
            <button
              onClick={onOpenCommunity}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-[#0284c7] hover:bg-[#0369a1] text-white rounded text-xs font-medium"
            >
              <Globe2 className="w-3.5 h-3.5" />
              <span>Open Toolbox / Community Gallery</span>
            </button>
            <button
              onClick={onOpenPrefabs}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-[#18181b] hover:bg-[#27272a] border border-[#3f3f46] text-zinc-200 rounded text-xs font-medium"
            >
              <Box className="w-3.5 h-3.5 text-amber-400" />
              <span>Prefabs Library</span>
            </button>
          </div>
        )}
        {activeTab === 'settings' && (
          <div className="flex items-center gap-2">
            <button
              onClick={onOpenSettings}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-[#0284c7] hover:bg-[#0369a1] text-white rounded text-xs font-medium"
            >
              <Settings className="w-3.5 h-3.5" />
              <span>World Settings &amp; Environment</span>
            </button>
          </div>
        )}
        {activeTab === 'home' && (
          <>
            {/* Tools Group */}
            <div className="flex items-center gap-1 pr-3 border-r border-[#27272a]">
              <button
                onClick={() => setActiveTool('pencil')}
                className={`flex flex-col items-center justify-center px-2.5 py-1 min-w-[46px] rounded transition-all text-[11px] border ${
                  activeTool === 'pencil'
                    ? 'bg-sky-950/70 border-[#0284c7] text-[#38bdf8] font-medium'
                    : 'border-transparent text-zinc-300 hover:bg-[#27272a] hover:text-white'
                }`}
                title="Pencil (Place single block)"
              >
                <Box className="w-4 h-4 mb-0.5" />
                <span>Pencil</span>
              </button>

              <button
                onClick={() => setActiveTool('box')}
                className={`flex flex-col items-center justify-center px-2.5 py-1 min-w-[46px] rounded transition-all text-[11px] border ${
                  activeTool === 'box'
                    ? 'bg-sky-950/70 border-[#0284c7] text-[#38bdf8] font-medium'
                    : 'border-transparent text-zinc-300 hover:bg-[#27272a] hover:text-white'
                }`}
                title="Box Fill"
              >
                <Maximize2 className="w-4 h-4 mb-0.5" />
                <span>Box Fill</span>
              </button>

              <button
                onClick={() => setActiveTool('hollow_box')}
                className={`flex flex-col items-center justify-center px-2.5 py-1 min-w-[46px] rounded transition-all text-[11px] border ${
                  activeTool === 'hollow_box'
                    ? 'bg-sky-950/70 border-[#0284c7] text-[#38bdf8] font-medium'
                    : 'border-transparent text-zinc-300 hover:bg-[#27272a] hover:text-white'
                }`}
                title="Hollow Box"
              >
                <Layers className="w-4 h-4 mb-0.5" />
                <span>Hollow</span>
              </button>

              <button
                onClick={() => setActiveTool('wall')}
                className={`flex flex-col items-center justify-center px-2.5 py-1 min-w-[46px] rounded transition-all text-[11px] border ${
                  activeTool === 'wall'
                    ? 'bg-sky-950/70 border-[#0284c7] text-[#38bdf8] font-medium'
                    : 'border-transparent text-zinc-300 hover:bg-[#27272a] hover:text-white'
                }`}
                title="Wall Line"
              >
                <Square className="w-4 h-4 mb-0.5" />
                <span>Wall</span>
              </button>

              <button
                onClick={() => setActiveTool('eraser')}
                className={`flex flex-col items-center justify-center px-2.5 py-1 min-w-[46px] rounded transition-all text-[11px] border ${
                  activeTool === 'eraser'
                    ? 'bg-rose-950/70 border-rose-500 text-rose-300 font-medium'
                    : 'border-transparent text-zinc-300 hover:bg-[#27272a] hover:text-white'
                }`}
                title="Eraser (Delete blocks)"
              >
                <Eraser className="w-4 h-4 mb-0.5" />
                <span>Eraser</span>
              </button>

              <button
                onClick={() => setActiveTool('paint_bucket')}
                className={`flex flex-col items-center justify-center px-2.5 py-1 min-w-[46px] rounded transition-all text-[11px] border ${
                  activeTool === 'paint_bucket'
                    ? 'bg-sky-950/70 border-[#0284c7] text-[#38bdf8] font-medium'
                    : 'border-transparent text-zinc-300 hover:bg-[#27272a] hover:text-white'
                }`}
                title="Fill Replace"
              >
                <Sparkles className="w-4 h-4 mb-0.5" />
                <span>Fill</span>
              </button>

              <button
                onClick={() => setActiveTool('eyedropper')}
                className={`flex flex-col items-center justify-center px-2.5 py-1 min-w-[46px] rounded transition-all text-[11px] border ${
                  activeTool === 'eyedropper'
                    ? 'bg-sky-950/70 border-[#0284c7] text-[#38bdf8] font-medium'
                    : 'border-transparent text-zinc-300 hover:bg-[#27272a] hover:text-white'
                }`}
                title="Picker"
              >
                <Pipette className="w-4 h-4 mb-0.5" />
                <span>Picker</span>
              </button>
            </div>

            {/* Insert & Edit Group */}
            <div className="flex items-center gap-1 pr-3 border-r border-[#27272a]">
              <button
                onClick={onOpenImport}
                className="flex flex-col items-center justify-center px-2.5 py-1 rounded text-[11px] text-zinc-300 hover:bg-[#27272a] hover:text-white transition-colors"
                title="Import .bx, .bloxdschem, or 3D model (.glb, .gltf, .obj, .stl, .ply, .fbx, .rblx → blocks)"
              >
                <FolderOpen className="w-4 h-4 mb-0.5 text-[#38bdf8]" />
                <span>Import</span>
              </button>

              <button
                onClick={onOpenPrefabs}
                className="flex flex-col items-center justify-center px-2.5 py-1 rounded text-[11px] text-zinc-300 hover:bg-[#27272a] hover:text-white transition-colors"
              >
                <Sparkles className="w-4 h-4 mb-0.5 text-amber-400" />
                <span>Toolbox</span>
              </button>

              <button
                onClick={onClearWorld}
                className="flex flex-col items-center justify-center px-2.5 py-1 rounded text-[11px] text-zinc-300 hover:bg-rose-950/60 hover:text-rose-300 transition-colors"
                title="Clear baseplate"
              >
                <Trash2 className="w-4 h-4 mb-0.5" />
                <span>Clear</span>
              </button>
            </div>

            {/* Test Group */}
            <div className="flex items-center gap-1 pr-3 border-r border-[#27272a]">
              <button
                onMouseDown={(e) => e.preventDefault()}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onTogglePlay();
                }}
                className={`flex flex-col items-center justify-center px-3 py-1 rounded text-[11px] font-medium transition-colors border ${
                  isPlaying
                    ? 'bg-rose-950/70 text-rose-300 border-rose-500'
                    : 'border-transparent text-zinc-200 hover:bg-[#27272a]'
                }`}
              >
                {isPlaying ? (
                  <Square className="w-4 h-4 mb-0.5 text-rose-400 fill-current" />
                ) : (
                  <Play className="w-4 h-4 mb-0.5 text-[#38bdf8] fill-current" />
                )}
                <span>{isPlaying ? 'Stop' : 'Play'}</span>
              </button>
            </div>

            {/* Camera View Mode */}
            <div className="flex items-center gap-1">
              <span className="text-[10px] text-zinc-500 uppercase tracking-wider mr-1 hidden xl:block">
                Camera
              </span>
              {(['orbit', 'top_down', 'fly'] as const).map((mode) => (
                <button
                  key={mode}
                  onClick={() => setCameraMode(mode)}
                  className={`px-2 py-1 rounded text-xs font-medium transition-colors border ${
                    cameraMode === mode
                      ? 'bg-sky-950/70 border-[#0284c7] text-[#38bdf8]'
                      : 'border-transparent text-zinc-400 hover:bg-[#27272a] hover:text-white'
                  }`}
                >
                  {mode === 'orbit' ? 'Orbit' : mode === 'top_down' ? 'Top-Down' : 'Free Fly'}
                </button>
              ))}
            </div>
          </>
        )}

        {activeTab === 'model' && (
          <>
            <div className="flex items-center gap-1.5 pr-3 border-r border-[#27272a]">
              <span className="text-[10px] font-semibold text-zinc-500 uppercase tracking-wider mr-1">
                Shapes
              </span>
              {(['sphere', 'cylinder', 'stair'] as const).map((tool) => (
                <button
                  key={tool}
                  onClick={() => setActiveTool(tool)}
                  className={`px-2.5 py-1 rounded text-xs border transition-colors ${
                    activeTool === tool
                      ? 'bg-sky-950/70 border-[#0284c7] text-[#38bdf8] font-medium'
                      : 'bg-[#18181b] border-[#3f3f46] text-zinc-300 hover:bg-[#27272a]'
                  }`}
                >
                  {tool === 'sphere' ? 'Sphere' : tool === 'cylinder' ? 'Cylinder' : 'Staircase'}
                </button>
              ))}

              {(activeTool === 'sphere' || activeTool === 'cylinder') && (
                <div className="flex items-center gap-2 px-2 py-1 bg-[#18181b] border border-[#3f3f46] rounded text-xs">
                  <span className="text-zinc-300">Radius: {sphereRadius}</span>
                  <input
                    type="range"
                    min="2"
                    max="10"
                    value={sphereRadius}
                    onChange={(e) => setSphereRadius(Number(e.target.value))}
                    className="w-20 accent-[#38bdf8]"
                  />
                </div>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={onOpenImport}
                className="flex items-center gap-1.5 px-2.5 py-1 rounded text-xs border bg-[#18181b] border-[#3f3f46] text-zinc-200 hover:border-[#0284c7] hover:text-white transition-colors"
                title="Import 3D model (.glb, .gltf, .obj, .stl, .ply, .fbx, .rblx) and convert to blocks"
              >
                <FolderOpen className="w-3.5 h-3.5 text-[#38bdf8]" />
                <span>Import 3D / .rblx</span>
              </button>

              <button
                onClick={() => setShowGrid(!showGrid)}
                className={`flex items-center gap-1 px-2.5 py-1 rounded text-xs border transition-colors ${
                  showGrid
                    ? 'bg-sky-950/70 border-[#0284c7] text-[#38bdf8] font-medium'
                    : 'bg-[#18181b] border-[#3f3f46] text-zinc-400 hover:text-white'
                }`}
              >
                <Grid className="w-3.5 h-3.5" />
                <span>{showGrid ? 'Baseplate Grid: On' : 'Baseplate Grid: Off'}</span>
              </button>
            </div>
          </>
        )}

        {activeTab === 'bloxd' && (
          <>
            <div className="flex items-center gap-2 pr-3 border-r border-[#27272a]">
              <button
                onClick={onOpenPrefabs}
                className="flex items-center gap-1.5 px-3 py-1 bg-[#0284c7] hover:bg-[#0369a1] text-white rounded text-xs font-medium transition-colors"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Bloxd Prefab Library</span>
              </button>

              <button
                onClick={onOpenCommunity}
                className="flex items-center gap-1.5 px-3 py-1 bg-[#18181b] hover:bg-[#27272a] border border-[#3f3f46] text-zinc-200 rounded text-xs font-medium transition-colors"
              >
                <Globe2 className="w-3.5 h-3.5 text-[#38bdf8]" />
                <span>Community Schematics</span>
              </button>
            </div>

            <div className="flex items-center gap-2 text-xs">
              <span className="text-zinc-500">Modes:</span>
              <span className="px-2 py-0.5 bg-emerald-950/60 text-emerald-300 rounded border border-emerald-800/70 font-medium">
                Parkour / Obby
              </span>
              <span className="px-2 py-0.5 bg-sky-950/60 text-sky-300 rounded border border-sky-800/70 font-medium">
                Creative
              </span>
              <span className="px-2 py-0.5 bg-rose-950/60 text-rose-300 rounded border border-rose-800/70 font-medium">
                Bedwars
              </span>
            </div>
          </>
        )}

        {activeTab === 'view' && (
          <>
            <div className="flex items-center gap-1.5 pr-3 border-r border-[#27272a]">
              <span className="text-[10px] font-semibold text-zinc-500 uppercase tracking-wider mr-1">
                Atmosphere
              </span>
              {[
                { id: 'day', label: 'Day' },
                { id: 'sunset', label: 'Sunset' },
                { id: 'night', label: 'Night' },
                { id: 'cyber_void', label: 'Cyber Void' },
                { id: 'autumn', label: 'Autumn' },
                { id: 'dreamy', label: 'Dreamy' },
              ].map((sky) => (
                <button
                  key={sky.id}
                  onClick={() => setSkyPreset(sky.id as SkyPreset)}
                  className={`px-2 py-1 rounded text-xs border transition-colors ${
                    skyPreset === sky.id
                      ? 'bg-sky-950/70 border-[#0284c7] text-[#38bdf8] font-medium'
                      : 'bg-[#18181b] border-[#3f3f46] text-zinc-300 hover:bg-[#27272a]'
                  }`}
                >
                  {sky.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1.5">
              <span className="text-[10px] text-zinc-500 uppercase tracking-wider">Panels</span>
              <button
                onClick={onOpenAssistant}
                className={`flex items-center gap-1 px-2.5 py-1 rounded text-xs border transition-colors ${
                  isAssistantOpen
                    ? 'bg-sky-950/70 border-[#0284c7] text-[#38bdf8] font-medium'
                    : 'bg-[#18181b] border-[#3f3f46] text-zinc-300 hover:bg-[#27272a]'
                }`}
              >
                <img
                  src={bloxdAiLogo}
                  alt="Bloxd Studio AI"
                  referrerPolicy="no-referrer"
                  className="w-4 h-4 rounded-[3px] object-cover border border-sky-500/40 shrink-0"
                  draggable={false}
                />
                <span>Bloxd Studio AI</span>
              </button>
              <button
                onClick={() => setShowExplorer(!showExplorer)}
                className={`flex items-center gap-1 px-2.5 py-1 rounded text-xs border transition-colors ${
                  showExplorer
                    ? 'bg-sky-950/70 border-[#0284c7] text-[#38bdf8] font-medium'
                    : 'bg-[#18181b] border-[#3f3f46] text-zinc-300 hover:bg-[#27272a]'
                }`}
              >
                <Layers className="w-3 h-3" />
                <span>Explorer</span>
              </button>
              <button
                onClick={() => setShowProperties(!showProperties)}
                className={`flex items-center gap-1 px-2.5 py-1 rounded text-xs border transition-colors ${
                  showProperties
                    ? 'bg-sky-950/70 border-[#0284c7] text-[#38bdf8] font-medium'
                    : 'bg-[#18181b] border-[#3f3f46] text-zinc-300 hover:bg-[#27272a]'
                }`}
              >
                <Settings className="w-3 h-3" />
                <span>Properties</span>
              </button>
            </div>
          </>
        )}

        {activeTab === 'publish' && (
          <div className="flex items-center gap-2">
            <button
              onClick={onOpenExport}
              className="flex items-center gap-1.5 px-3 py-1 bg-[#0284c7] hover:bg-[#0369a1] text-white rounded text-xs font-medium transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export .bx</span>
            </button>
            <button
              onClick={onOpenConverter || onOpenExport}
              className="flex items-center gap-1.5 px-3 py-1 bg-[#18181b] hover:bg-[#27272a] border border-[#3f3f46] text-zinc-200 rounded text-xs font-medium transition-colors"
            >
              <ArrowRightLeft className="w-3.5 h-3.5 text-emerald-400" />
              <span>Convert .bx → .bloxdschem + .js</span>
            </button>
            <button
              onClick={onOpenCommunity}
              className="flex items-center gap-1.5 px-3 py-1 bg-[#18181b] hover:bg-[#27272a] border border-[#3f3f46] text-zinc-200 rounded text-xs font-medium transition-colors"
            >
              <Globe2 className="w-3.5 h-3.5 text-[#38bdf8]" />
              <span>Community Gallery</span>
            </button>
          </div>
        )}

        {/* ---------------- MONETISE TAB ---------------- */}
        {activeTab === 'monetise' && (
          <>
            {/* SuperGems Products Group */}
            <div className="flex items-center gap-1 pr-3 border-r border-[#27272a]">
              <button
                onClick={() =>
                  onMonetiseInsert?.(
                    MONETISATION_EVENTS.find((e) => e.id === 'add_supergem_product')!.code,
                    'SuperGemProducts'
                  )
                }
                className="flex flex-col items-center justify-center px-2.5 py-1 rounded text-[11px] text-amber-300 font-medium hover:bg-amber-950/50 transition-colors"
                title="Insert api.promptProductPurchase (SuperGems)"
              >
                <i className="fa-solid fa-gem text-sm mb-0.5 text-amber-400" />
                <span>Add Product</span>
              </button>
              <button
                onClick={() =>
                  onMonetiseInsert?.(
                    MONETISATION_EVENTS.find((e) => e.id === 'product_purchased')!.code,
                    'SuperGemProducts'
                  )
                }
                className="flex flex-col items-center justify-center px-2.5 py-1 rounded text-[11px] text-zinc-300 hover:bg-[#27272a] transition-colors"
                title="Insert onPlayerProductPurchased callback"
              >
                <i className="fa-solid fa-bag-shopping text-sm mb-0.5 text-emerald-400" />
                <span>Purchased</span>
              </button>
              <button
                onClick={() =>
                  onMonetiseInsert?.(
                    MONETISATION_EVENTS.find((e) => e.id === 'refund_product')!.code,
                    'ProductRefunds'
                  )
                }
                className="flex flex-col items-center justify-center px-2.5 py-1 rounded text-[11px] text-zinc-300 hover:bg-[#27272a] transition-colors"
                title="Insert onPlayerJoinProductRefund callback"
              >
                <i className="fa-solid fa-rotate-left text-sm mb-0.5 text-rose-400" />
                <span>Refund</span>
              </button>
              <button
                onClick={() =>
                  onMonetiseInsert?.(
                    MONETISATION_EVENTS.find((e) => e.id === 'get_product_info')!.code,
                    'SuperGemProducts'
                  )
                }
                className="flex flex-col items-center justify-center px-2.5 py-1 rounded text-[11px] text-zinc-300 hover:bg-[#27272a] transition-colors"
                title="Insert api.getProductInfo"
              >
                <i className="fa-solid fa-circle-info text-sm mb-0.5 text-sky-400" />
                <span>Product Info</span>
              </button>
            </div>

            {/* MemberCores Memberships Group */}
            <div className="flex items-center gap-1 pr-3 border-r border-[#27272a]">
              <button
                onClick={() =>
                  onMonetiseInsert?.(
                    MONETISATION_EVENTS.find((e) => e.id === 'add_membership_product')!.code,
                    'MembershipPerks'
                  )
                }
                className="flex flex-col items-center justify-center px-2.5 py-1 rounded text-[11px] text-purple-300 font-medium hover:bg-purple-950/50 transition-colors"
                title="Insert api.promptMembershipPurchase (MemberCores)"
              >
                <i className="fa-solid fa-crown text-sm mb-0.5 text-purple-400" />
                <span>Add Membership</span>
              </button>
              <button
                onClick={() =>
                  onMonetiseInsert?.(
                    MONETISATION_EVENTS.find((e) => e.id === 'membership_changed')!.code,
                    'MembershipPerks'
                  )
                }
                className="flex flex-col items-center justify-center px-2.5 py-1 rounded text-[11px] text-zinc-300 hover:bg-[#27272a] transition-colors"
                title="Insert onPlayerMembershipChanged callback"
              >
                <i className="fa-solid fa-id-card text-sm mb-0.5 text-purple-400" />
                <span>Changed</span>
              </button>
              <button
                onClick={() =>
                  onMonetiseInsert?.(
                    MONETISATION_EVENTS.find((e) => e.id === 'get_membership_info')!.code,
                    'MembershipInfo'
                  )
                }
                className="flex flex-col items-center justify-center px-2.5 py-1 rounded text-[11px] text-zinc-300 hover:bg-[#27272a] transition-colors"
                title="Insert api.getMembershipInfo"
              >
                <i className="fa-solid fa-circle-question text-sm mb-0.5 text-indigo-400" />
                <span>Member Info</span>
              </button>
              <button
                onClick={() =>
                  onMonetiseInsert?.(
                    MONETISATION_EVENTS.find((e) => e.id === 'get_player_memberships')!.code,
                    'MembershipPerks'
                  )
                }
                className="flex flex-col items-center justify-center px-2.5 py-1 rounded text-[11px] text-zinc-300 hover:bg-[#27272a] transition-colors"
                title="Insert api.getPlayerMemberships"
              >
                <i className="fa-solid fa-users text-sm mb-0.5 text-zinc-400" />
                <span>Active List</span>
              </button>
            </div>

            {/* Prompt Lifecycle & Templates */}
            <div className="flex items-center gap-2">
              <button
                onClick={() =>
                  onMonetiseInsert?.(
                    MONETISATION_EVENTS.find((e) => e.id === 'prompt_closed')!.code,
                    'SuperGemProducts'
                  )
                }
                className="flex flex-col items-center justify-center px-2.5 py-1 rounded text-[11px] text-zinc-300 hover:bg-[#27272a] transition-colors"
                title="Insert onPurchasePromptClosed callback"
              >
                <i className="fa-solid fa-flag-checkered text-sm mb-0.5 text-amber-400" />
                <span>Prompt Closed</span>
              </button>

              <select
                onChange={(e) => {
                  const key = e.target.value;
                  const tmpl = MONETISE_TEMPLATES[key];
                  if (tmpl && onMonetiseInsert) {
                    onMonetiseInsert(tmpl.code, tmpl.scriptName, true);
                  }
                  e.target.value = '';
                }}
                defaultValue=""
                className="bg-[#18181b] border border-amber-700/70 rounded px-2 py-1 text-xs text-amber-200 font-medium outline-none hover:border-amber-500"
              >
                <option value="" disabled>
                  Full Monetise Template...
                </option>
                {Object.entries(MONETISE_TEMPLATES).map(([k, t]) => (
                  <option key={k} value={k}>
                    {t.title}
                  </option>
                ))}
              </select>
            </div>
          </>
        )}

        {/* ---------------- MESH ENTITY TAB (attemptCreateMeshEntity) ---------------- */}
        {activeTab === 'mesh_entity' && (
          <>
            {/* Create Mesh Entity Types */}
            <div className="flex items-center gap-1 pr-3 border-r border-[#27272a]">
              {MESH_ENTITY_ACTIONS.slice(0, 5).map((action) => (
                <button
                  key={action.id}
                  onClick={() =>
                    onMonetiseInsert?.(action.code, action.scriptName, false, action.kind)
                  }
                  className="flex flex-col items-center justify-center px-2.5 py-1 rounded text-[11px] text-zinc-300 hover:bg-teal-950/60 transition-colors"
                  title={action.apiName}
                >
                  <i
                    className={`${
                      action.id === 'box'
                        ? 'fa-solid fa-cube text-teal-400'
                        : action.id === 'bloxd_block'
                        ? 'fa-solid fa-cubes text-amber-400'
                        : action.id === 'person'
                        ? 'fa-solid fa-person text-sky-400'
                        : action.id === 'leaderboard'
                        ? 'fa-solid fa-ranking-star text-emerald-400'
                        : 'fa-solid fa-wand-magic-sparkles text-violet-400'
                    } text-sm mb-0.5`}
                  />
                  <span>{action.label}</span>
                </button>
              ))}
            </div>

            {/* Physics, Update & Delete Mesh Entity */}
            <div className="flex items-center gap-1 pr-3 border-r border-[#27272a]">
              {MESH_ENTITY_ACTIONS.slice(5).map((action) => (
                <button
                  key={action.id}
                  onClick={() =>
                    onMonetiseInsert?.(action.code, action.scriptName, false, action.kind)
                  }
                  className="flex flex-col items-center justify-center px-2.5 py-1 rounded text-[11px] text-zinc-300 hover:bg-[#27272a] transition-colors"
                  title={action.apiName}
                >
                  <i
                    className={`${
                      action.id === 'physics_box'
                        ? 'fa-solid fa-box-open text-orange-400'
                        : action.id === 'update_mesh'
                        ? 'fa-solid fa-pen-to-square text-cyan-400'
                        : 'fa-solid fa-trash-can text-rose-400'
                    } text-sm mb-0.5`}
                  />
                  <span>{action.label}</span>
                </button>
              ))}
            </div>

            {/* Full attemptCreateMeshEntity Starter Templates */}
            <div className="flex items-center gap-2">
              <select
                onChange={(e) => {
                  const key = e.target.value;
                  const tmpl = MESH_ENTITY_TEMPLATES[key];
                  if (tmpl && onMonetiseInsert) {
                    onMonetiseInsert(tmpl.code, tmpl.scriptName, true, tmpl.kind);
                  }
                  e.target.value = '';
                }}
                defaultValue=""
                className="bg-[#18181b] border border-teal-700/70 rounded px-2 py-1 text-xs text-teal-200 font-medium outline-none hover:border-teal-400"
              >
                <option value="" disabled>
                  Full Mesh Entity Template...
                </option>
                {Object.entries(MESH_ENTITY_TEMPLATES).map(([k, t]) => (
                  <option key={k} value={k}>
                    {t.title}
                  </option>
                ))}
              </select>
            </div>
          </>
        )}

        {activeTab === 'script' && (
          <>
            {/* Edit / Find Group */}
            <div className="flex items-center gap-1 pr-3 border-r border-[#27272a]">
              <button
                onClick={onScriptFind}
                className="flex flex-col items-center justify-center px-2.5 py-1 rounded text-[11px] text-zinc-300 hover:bg-[#27272a] transition-colors"
                title="Find & Replace (Ctrl+F)"
              >
                <Search className="w-4 h-4 mb-0.5 text-zinc-300" />
                <span>Find</span>
              </button>
              <button
                onClick={onScriptFormat}
                className="flex flex-col items-center justify-center px-2.5 py-1 rounded text-[11px] text-zinc-300 hover:bg-[#27272a] transition-colors"
                title="Format Selection / Document"
              >
                <Wand2 className="w-4 h-4 mb-0.5 text-[#38bdf8]" />
                <span>Format</span>
              </button>
              <button
                onClick={onScriptToggleComment}
                className="flex flex-col items-center justify-center px-2.5 py-1 rounded text-[11px] text-zinc-300 hover:bg-[#27272a] transition-colors"
                title="Toggle Multiline Comment (/* ... */) — Bloxd doesn't support //"
              >
                <MessageSquareCode className="w-4 h-4 mb-0.5 text-emerald-400" />
                <span>/* */</span>
              </button>
            </div>

            {/* COMMENTS Category (JSDoc & Multiline — Bloxd does not support //) */}
            <div className="flex items-center gap-1.5 pr-3 border-r border-[#27272a]">
              <span
                className="text-[10px] font-semibold uppercase tracking-wider text-emerald-400/90"
                title="Bloxd does not support single-line comments (//). Use JSDoc or Multiline block comments."
              >
                Comments
              </span>
              <button
                onClick={() => onScriptInsertSnippet?.(COMMENT_SNIPPETS[0].code)}
                className="flex flex-col items-center justify-center px-2 py-1 rounded text-[11px] text-emerald-300 hover:bg-emerald-950/60 transition-colors"
                title={COMMENT_SNIPPETS[0].title}
              >
                <span className="font-mono text-[11px] font-semibold leading-tight mb-0.5">/** */</span>
                <span>JSDoc</span>
              </button>
              <button
                onClick={() => onScriptInsertSnippet?.(COMMENT_SNIPPETS[2].code)}
                className="flex flex-col items-center justify-center px-2 py-1 rounded text-[11px] text-zinc-300 hover:bg-[#27272a] transition-colors"
                title={COMMENT_SNIPPETS[2].title}
              >
                <span className="font-mono text-[11px] font-semibold leading-tight mb-0.5">/* */</span>
                <span>Multiline</span>
              </button>
              <select
                onChange={(e) => {
                  const snippet = COMMENT_SNIPPETS.find((c) => c.id === e.target.value);
                  if (snippet) {
                    onScriptInsertSnippet?.(snippet.code);
                  }
                  e.target.value = '';
                }}
                defaultValue=""
                className="bg-[#18181b] border border-emerald-800/70 rounded px-2 py-1 text-xs text-emerald-300 outline-none hover:border-emerald-400"
                title="Insert JSDoc or Multiline comment (Bloxd does not support //)"
              >
                <option value="" disabled>
                  + Comment...
                </option>
                {COMMENT_SNIPPETS.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>

            {/* Insert Bloxd Snippets Group */}
            <div className="flex items-center gap-1 pr-3 border-r border-[#27272a]">
              <button
                onClick={() => onScriptInsertSnippet?.(INTERACT_SNIPPET)}
                className="flex flex-col items-center justify-center px-2.5 py-1 rounded text-[11px] text-[#38bdf8] font-medium hover:bg-sky-950/60 transition-colors"
                title='Insert Interact (api.setTargetedPlayerSettingForEveryone(..., "interactionPrompt", ...))'
              >
                <Hand className="w-4 h-4 mb-0.5 text-[#38bdf8]" />
                <span>Interact</span>
              </button>
              <button
                onClick={() => onScriptInsertSnippet?.(ON_CLICK_SNIPPET)}
                className="flex flex-col items-center justify-center px-2.5 py-1 rounded text-[11px] text-zinc-300 hover:bg-[#27272a] transition-colors"
                title="Insert onPlayerClick handler"
              >
                <MousePointerClick className="w-4 h-4 mb-0.5 text-amber-300" />
                <span>On Click</span>
              </button>
              <button
                onClick={() => onScriptInsertSnippet?.(ON_ALT_ACTION_SNIPPET)}
                className="flex flex-col items-center justify-center px-2.5 py-1 rounded text-[11px] text-zinc-300 hover:bg-[#27272a] transition-colors"
                title="Insert onPlayerAttemptAltAction handler"
              >
                <i className="fa-solid fa-bolt text-sm mb-0.5 text-amber-400" />
                <span>Alt Action</span>
              </button>
              <button
                onClick={() => onScriptInsertSnippet?.(TICK_SNIPPET)}
                className="flex flex-col items-center justify-center px-2.5 py-1 rounded text-[11px] text-zinc-300 hover:bg-[#27272a] transition-colors"
                title="Insert tick timer loop (Bloxd uses tick, not api.setInterval)"
              >
                <i className="fa-solid fa-clock text-sm mb-0.5 text-emerald-400" />
                <span>Tick</span>
              </button>
            </div>

            {/* UI, Entity Setting & Alt Action Quick Insert */}
            <div className="flex items-center gap-1.5 pr-3 border-r border-[#27272a]">
              <select
                onChange={(e) => {
                  const preset = EXPLORER_CREATE_PRESETS.find((p) => p.kind === e.target.value);
                  if (preset) {
                    onScriptInsertSnippet?.(preset.defaultCode(preset.defaultName));
                  }
                  e.target.value = '';
                }}
                defaultValue=""
                className="bg-[#18181b] border border-sky-800/70 rounded px-2 py-1 text-xs text-sky-300 outline-none hover:border-[#38bdf8]"
                title="Insert UI Client Option snippet"
              >
                <option value="" disabled>
                  + UI...
                </option>
                {EXPLORER_CREATE_PRESETS.filter((p) => p.kind.startsWith('ui_')).map((p) => (
                  <option key={p.kind} value={p.kind}>
                    {p.label}
                  </option>
                ))}
              </select>

              <select
                onChange={(e) => {
                  const preset = EXPLORER_CREATE_PRESETS.find((p) => p.kind === e.target.value);
                  if (preset) {
                    onScriptInsertSnippet?.(preset.defaultCode(preset.defaultName));
                  }
                  e.target.value = '';
                }}
                defaultValue=""
                className="bg-[#18181b] border border-violet-800/70 rounded px-2 py-1 text-xs text-violet-300 outline-none hover:border-violet-400"
                title="Insert Entity Setting snippet"
              >
                <option value="" disabled>
                  + Entity Setting...
                </option>
                {EXPLORER_CREATE_PRESETS.filter((p) => p.kind.startsWith('entity_')).map((p) => (
                  <option key={p.kind} value={p.kind}>
                    {p.label}
                  </option>
                ))}
              </select>

              <select
                onChange={(e) => {
                  const preset = EXPLORER_CREATE_PRESETS.find((p) => p.kind === e.target.value);
                  if (preset) {
                    onScriptInsertSnippet?.(preset.defaultCode(preset.defaultName));
                  }
                  e.target.value = '';
                }}
                defaultValue=""
                className="bg-[#18181b] border border-teal-800/70 rounded px-2 py-1 text-xs text-teal-300 outline-none hover:border-teal-400"
                title="Insert attemptCreateMeshEntity snippet"
              >
                <option value="" disabled>
                  + Mesh Entity...
                </option>
                {EXPLORER_CREATE_PRESETS.filter((p) => p.kind.startsWith('mesh_entity')).map((p) => (
                  <option key={p.kind} value={p.kind}>
                    {p.label}
                  </option>
                ))}
              </select>

              <select
                onChange={(e) => {
                  const preset = EXPLORER_CREATE_PRESETS.find((p) => p.kind === e.target.value);
                  if (preset) {
                    onScriptInsertSnippet?.(preset.defaultCode(preset.defaultName));
                  }
                  e.target.value = '';
                }}
                defaultValue=""
                className="bg-[#18181b] border border-rose-800/70 rounded px-2 py-1 text-xs text-rose-300 outline-none hover:border-rose-400"
                title="Insert Alt Action callback snippet"
              >
                <option value="" disabled>
                  + Alt Action...
                </option>
                {EXPLORER_CREATE_PRESETS.filter((p) => p.kind.startsWith('alt_')).map((p) => (
                  <option key={p.kind} value={p.kind}>
                    {p.label}
                  </option>
                ))}
              </select>

              <select
                onChange={(e) => {
                  const val = e.target.value;
                  const globalItem = BLOXD_GLOBAL_QUICK_INSERTS.find((g) => `global:${g.id}` === val);
                  if (globalItem) {
                    onScriptInsertSnippet?.(globalItem.snippet);
                  } else {
                    const pkg = BLOXD_NODE_MODULE_PRESETS.find((p) => p.id === val);
                    if (pkg) {
                      onScriptInsertSnippet?.(pkg.importSnippet);
                    }
                  }
                  e.target.value = '';
                }}
                defaultValue=""
                className="bg-[#18181b] border border-cyan-800/70 rounded px-2 py-1 text-xs text-cyan-300 outline-none hover:border-[#38bdf8]"
                title="Insert @bloxd global callback or @plugins import onto active script"
              >
                <option value="" disabled>
                  + Globals...
                </option>
                <optgroup label="Bloxd Globals (@bloxd/globals.d.ts)">
                  {BLOXD_GLOBAL_QUICK_INSERTS.map((g) => (
                    <option key={g.id} value={`global:${g.id}`}>
                      {g.label}
                    </option>
                  ))}
                </optgroup>
                <optgroup label="Imports (@bloxd & @plugins)">
                  {BLOXD_NODE_MODULE_PRESETS.map((pkg) => (
                    <option key={pkg.id} value={pkg.id}>
                      {pkg.label}
                    </option>
                  ))}
                </optgroup>
              </select>
            </div>

            {/* Templates & Test */}
            <div className="flex items-center gap-2 pr-3 border-r border-[#27272a]">
              <select
                onChange={(e) => {
                  const key = e.target.value;
                  if (key && SCRIPT_TEMPLATES[key] && onScriptInsertTemplate) {
                    onScriptInsertTemplate(SCRIPT_TEMPLATES[key].code);
                  }
                  e.target.value = '';
                }}
                defaultValue=""
                className="bg-[#18181b] border border-[#3f3f46] rounded px-2 py-1 text-xs text-zinc-200 outline-none hover:border-[#0284c7]"
              >
                <option value="" disabled>
                  Replace with Template...
                </option>
                {Object.entries(SCRIPT_TEMPLATES).map(([k, t]) => (
                  <option key={k} value={k}>
                    {t.title}
                  </option>
                ))}
              </select>

              {onRunScriptOnPlace1 && (
                <button
                  onClick={onRunScriptOnPlace1}
                  className="flex flex-col items-center justify-center px-2.5 py-1 rounded text-[11px] text-emerald-300 font-semibold hover:bg-emerald-950/60 border border-transparent hover:border-emerald-700/70 transition-colors"
                  title="Run active script directly in your Bloxd world (applies api.setBlock / api.setBlockRect / api.setBlockWalls with Undo)"
                >
                  <i className="fa-solid fa-cubes text-sm mb-0.5 text-emerald-400" />
                  <span>Run on World</span>
                </button>
              )}

              <button
                onMouseDown={(e) => e.preventDefault()}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onTogglePlay();
                }}
                className="flex flex-col items-center justify-center px-2.5 py-1 rounded text-[11px] text-[#38bdf8] font-semibold hover:bg-sky-950/60 transition-colors"
                title="Run scripts in Play Solo (ESC to stop)"
              >
                <Play className="w-4 h-4 mb-0.5 text-[#38bdf8] fill-current" />
                <span>Play</span>
              </button>
            </div>

            {/* Bloxd Studio AI & Close */}
            <div className="flex items-center gap-1.5">
              <button
                onClick={onScriptAskAssistant}
                className="flex items-center gap-1.5 px-2.5 py-1 bg-[#0284c7] hover:bg-[#0369a1] text-white rounded text-xs font-medium"
              >
                <img
                  src={bloxdAiLogo}
                  alt="Bloxd Studio AI"
                  referrerPolicy="no-referrer"
                  className="w-4 h-4 rounded-[3px] object-cover border border-sky-200/50 shrink-0"
                  draggable={false}
                />
                <span>Ask Bloxd Studio AI</span>
              </button>
              {onCloseActiveScript && (
                <button
                  onClick={onCloseActiveScript}
                  className="flex items-center gap-1 px-2 py-1 bg-[#18181b] hover:bg-[#27272a] border border-[#3f3f46] text-zinc-300 rounded text-xs"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>Close Script</span>
                </button>
              )}
            </div>
          </>
        )}
      </div>
    </header>
  );
};
