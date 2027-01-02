import {
  BloxdSchematic,
  BloxdStudioExport,
  SkyPreset,
  StudioFolder,
  StudioScript,
  VoxelMap,
} from '../types/bloxd';
import { BLOXD_BLOCKS } from '../data/blockDefinitions';
import {
  buildBxExport,
  ConvertedBxBundle,
  convertBxToBloxdOutputs,
  serializeBxExport,
} from './bxFormat';
import { buildSchematic, makeCoordKey } from './schematicUtils';

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '8').slice(0, 6);
  const num = parseInt(full, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function findClosestBlockId(r: number, g: number, b: number): string {
  let bestId = 'stone';
  let bestDist = Infinity;
  for (const block of BLOXD_BLOCKS) {
    const [br, bg, bb] = hexToRgb(block.color);
    const dr = r - br;
    const dg = g - bg;
    const db = b - bb;
    const dist = dr * dr * 0.3 + dg * dg * 0.59 + db * db * 0.11;
    if (dist < bestDist) {
      bestDist = dist;
      bestId = block.id;
    }
  }
  return bestId;
}

export type CustomAssetCategory =
  | 'firetruck'
  | 'police_car'
  | 'ambulance'
  | 'vehicle'
  | 'helicopter'
  | 'boat'
  | 'custom_model';

export interface ParsedRobloxPartData {
  name: string;
  className: string;
  cx: number;
  cy: number;
  cz: number;
  sx: number;
  sy: number;
  sz: number;
  rgb: [number, number, number];
  transparency: number;
  material: string;
  isSpawn: boolean;
}

export interface DetectedCustomAsset {
  id: string;
  slug: string;
  name: string;
  category: CustomAssetCategory;
  reason: string;
  position: [number, number, number];
  scale: [number, number, number];
  primaryColor: [number, number, number];
  secondaryColor: [number, number, number];
  accentColor: [number, number, number];
  parts: ParsedRobloxPartData[];
  glbFilename: string;
  textureFilename: string;
  meshEntitySnippet: string;
}

export interface RobloxLightingStyle {
  clockTime: number;
  brightness: number;
  skyPreset: SkyPreset;
  ambientHex: string;
  outdoorAmbientHex: string;
  fogHex: string;
  fogEnd: number;
  tintHex: string;
  accentHex: string;
  primarySurfaceHex: string;
  textHex: string;
  hasEmergencyVehicles: boolean;
  dominantPalette: string[];
}

export interface ConvertedRobloxScript {
  id: string;
  name: string;
  folderPath: string;
  outputPath: string;
  sourceClass: string;
  originalCode: string;
  convertedCode: string;
  lineCount: number;
  warnings: string[];
}

export interface RobloxToBloxdResult {
  gameName: string;
  sourceFormat: string;
  voxels: VoxelMap;
  spawnPoint: { x: number; y: number; z: number };
  skyPreset: SkyPreset;
  folders: StudioFolder[];
  scripts: StudioScript[];
  convertedScripts: ConvertedRobloxScript[];
  customAssets: DetectedCustomAsset[];
  lighting: RobloxLightingStyle;
  texturePackCss: string;
  packJson: string;
  schematic: BloxdSchematic;
  bxExport: BloxdStudioExport;
  convertedBundle: ConvertedBxBundle;
  combinedScriptJs: string;
  stats: {
    totalParts: number;
    voxelCount: number;
    scriptCount: number;
    customAssetCount: number;
    hasLighting: boolean;
  };
}

const MAX_VOXEL_BUDGET = 12000;

function slugify(input: string, fallback = 'asset'): string {
  const clean = input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 40);
  return clean || fallback;
}

function rgbToHex(rgb: [number, number, number]): string {
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return (
    '#' +
    [clamp(rgb[0]), clamp(rgb[1]), clamp(rgb[2])]
      .map((c) => c.toString(16).padStart(2, '0'))
      .join('')
  );
}

function parseColor3Element(el: Element | null, fallback: [number, number, number]): [number, number, number] {
  if (!el) return fallback;
  const r = Number(el.querySelector('R')?.textContent);
  const g = Number(el.querySelector('G')?.textContent);
  const b = Number(el.querySelector('B')?.textContent);
  if ([r, g, b].every((n) => Number.isFinite(n))) {
    const scale = r <= 1 && g <= 1 && b <= 1 ? 255 : 1;
    return [
      Math.max(0, Math.min(255, Math.round(r * scale))),
      Math.max(0, Math.min(255, Math.round(g * scale))),
      Math.max(0, Math.min(255, Math.round(b * scale))),
    ];
  }
  return fallback;
}

function parsePartColor(itemEl: Element): [number, number, number] {
  const props = itemEl.querySelector(':scope > Properties');
  if (!props) return [156, 163, 175];

  const uintEl = props.querySelector('Color3uint8[name="Color3uint8"]');
  if (uintEl?.textContent) {
    const val = Number(uintEl.textContent.trim()) >>> 0;
    return [(val >> 16) & 0xff, (val >> 8) & 0xff, val & 0xff];
  }
  const colorEl = props.querySelector('Color3[name="Color"]');
  if (colorEl) {
    return parseColor3Element(colorEl, [156, 163, 175]);
  }
  return [156, 163, 175];
}

function getPropString(itemEl: Element, name: string, fallback = ''): string {
  const props = itemEl.querySelector(':scope > Properties');
  if (!props) return fallback;
  const el = props.querySelector(
    `string[name="${name}"], ProtectedString[name="${name}"], token[name="${name}"]`
  );
  return el?.textContent ?? fallback;
}

function getPropNumber(itemEl: Element, name: string, fallback = 0): number {
  const props = itemEl.querySelector(':scope > Properties');
  if (!props) return fallback;
  const el = props.querySelector(`float[name="${name}"], double[name="${name}"], int[name="${name}"]`);
  const num = Number(el?.textContent);
  return Number.isFinite(num) ? num : fallback;
}

function parseSinglePart(itemEl: Element): ParsedRobloxPartData | null {
  const className = itemEl.getAttribute('class') || 'Part';
  const props = itemEl.querySelector(':scope > Properties');
  if (!props) return null;

  const cframeEl = props.querySelector('CoordinateFrame[name="CFrame"]');
  const sizeEl = props.querySelector('Vector3[name="size"], Vector3[name="Size"]');

  const cx = Number(cframeEl?.querySelector('X')?.textContent ?? 0);
  const cy = Number(cframeEl?.querySelector('Y')?.textContent ?? 0);
  const cz = Number(cframeEl?.querySelector('Z')?.textContent ?? 0);

  const sx = Math.max(0.5, Number(sizeEl?.querySelector('X')?.textContent ?? 4));
  const sy = Math.max(0.5, Number(sizeEl?.querySelector('Y')?.textContent ?? 1));
  const sz = Math.max(0.5, Number(sizeEl?.querySelector('Z')?.textContent ?? 4));

  const name = getPropString(itemEl, 'Name', className);
  const transparency = getPropNumber(itemEl, 'Transparency', 0);
  const material = getPropString(itemEl, 'Material', 'Plastic');

  return {
    name,
    className,
    cx: Number.isFinite(cx) ? cx : 0,
    cy: Number.isFinite(cy) ? cy : 0,
    cz: Number.isFinite(cz) ? cz : 0,
    sx: Number.isFinite(sx) ? sx : 4,
    sy: Number.isFinite(sy) ? sy : 1,
    sz: Number.isFinite(sz) ? sz : 4,
    rgb: parsePartColor(itemEl),
    transparency,
    material,
    isSpawn: className === 'SpawnLocation',
  };
}

const PART_CLASSES = new Set([
  'Part',
  'WedgePart',
  'CornerWedgePart',
  'MeshPart',
  'TrussPart',
  'UnionOperation',
  'SpawnLocation',
  'VehicleSeat',
  'Seat',
]);

const SCRIPT_CLASSES = new Set(['Script', 'LocalScript', 'ModuleScript']);

function detectCustomAssetCategory(name: string, hasVehicleSeat: boolean, hasComplexMesh: boolean): {
  category: CustomAssetCategory;
  reason: string;
} | null {
  const lower = name.toLowerCase();
  if (/fire\s*truck|firetruck|fire\s*engine|ladder\s*truck|pumper/.test(lower)) {
    return {
      category: 'firetruck',
      reason: 'Emergency firetruck is not a native Bloxd block — exported as .glb + .png texture pack asset.',
    };
  }
  if (/police|cop\s*car|cruiser|patrol|swat\s*van|sheriff/.test(lower)) {
    return {
      category: 'police_car',
      reason: 'Police vehicle is not native to Bloxd — exported as .glb + .png texture pack asset.',
    };
  }
  if (/ambulance|ems\b|paramedic|medic\s*van/.test(lower)) {
    return {
      category: 'ambulance',
      reason: 'Ambulance vehicle is not native to Bloxd — exported as .glb + .png texture pack asset.',
    };
  }
  if (/heli(copter)?|chopper|plane|jet|aircraft|drone/.test(lower)) {
    return {
      category: 'helicopter',
      reason: 'Aircraft model is not native to Bloxd — exported as .glb + .png texture pack asset.',
    };
  }
  if (/boat|yacht|ship|ferry|speedboat|jetski/.test(lower)) {
    return {
      category: 'boat',
      reason: 'Watercraft model is not native to Bloxd — exported as .glb + .png texture pack asset.',
    };
  }
  if (hasVehicleSeat || /\b(car|truck|van|bus|taxi|sedan|suv|jeep|tank|motorcycle|bike|train|wagon|vehicle)\b/.test(lower)) {
    return {
      category: 'vehicle',
      reason: 'Drivable vehicle uses Roblox physics/VehicleSeat — exported as .glb + .png mesh entity.',
    };
  }
  if (hasComplexMesh || /\b(turret|cannon|statue|mech|robot|boss|npc|monster|dragon|hydrant|siren|billboard|arcade|vending)\b/.test(lower)) {
    return {
      category: 'custom_model',
      reason: 'Custom multi-part / MeshPart prop is not a standard Bloxd block — exported as .glb + .png.',
    };
  }
  return null;
}

function getDefaultAssetPalette(
  category: CustomAssetCategory,
  fallbackParts: ParsedRobloxPartData[]
): { primary: [number, number, number]; secondary: [number, number, number]; accent: [number, number, number] } {
  switch (category) {
    case 'firetruck':
      return { primary: [215, 38, 45], secondary: [244, 244, 245], accent: [56, 189, 248] };
    case 'police_car':
      return { primary: [24, 28, 38], secondary: [245, 247, 250], accent: [59, 130, 246] };
    case 'ambulance':
      return { primary: [248, 250, 252], secondary: [220, 38, 38], accent: [239, 68, 68] };
    case 'helicopter':
      return { primary: [51, 65, 85], secondary: [148, 163, 184], accent: [56, 189, 248] };
    case 'boat':
      return { primary: [241, 245, 249], secondary: [14, 165, 233], accent: [249, 115, 22] };
    case 'vehicle':
      return {
        primary: fallbackParts[0]?.rgb ?? [59, 130, 246],
        secondary: [226, 232, 240],
        accent: [250, 204, 21],
      };
    default:
      return {
        primary: fallbackParts[0]?.rgb ?? [100, 116, 139],
        secondary: fallbackParts[1]?.rgb ?? [203, 213, 225],
        accent: [56, 189, 248],
      };
  }
}

function buildMeshEntitySnippet(asset: {
  name: string;
  glbFilename: string;
  textureFilename: string;
  position: [number, number, number];
  scale: [number, number, number];
  category: CustomAssetCategory;
}): string {
  const [x, y, z] = asset.position.map((v) => Math.round(v * 10) / 10);
  const [sx, sy, sz] = asset.scale.map((v) => Math.max(0.5, Math.round(v * 10) / 10));
  return `/**
 * Custom Mesh Entity: ${asset.name} (${asset.category.replace('_', ' ')})
 * Uses texture pack model "${asset.glbFilename}" and texture "${asset.textureFilename}"
 */
{
  const eId = api.attemptCreateMeshEntity([${x}, ${y}, ${z}], {
    meshType: "glb",
    meshUrl: "${asset.glbFilename}",
    textureUrl: "${asset.textureFilename}",
    scale: [${sx}, ${sy}, ${sz}],
    collidable: true,
    label: ${JSON.stringify(asset.name)}
  });
  if (eId) {
    api.setTargetedPlayerSettingForEveryone(eId, "interactionPrompt", "Inspect ${asset.name.replace(/"/g, '')}");
  }
}`;
}

/**
 * Converts Luau / Roblox script syntax into Bloxd.io JavaScript.
 * Strictly avoids single-line // comments (uses /* ... *\/ and JSDoc only).
 */
export function convertLuauToBloxdJs(
  source: string,
  scriptName: string,
  sourceClass = 'Script'
): { code: string; warnings: string[] } {
  const warnings: string[] = [];
  let text = source.replace(/\r\n/g, '\n');

  if (/\bRemoteEvent\b|\bRemoteFunction\b/.test(text)) {
    warnings.push('RemoteEvent/RemoteFunction detected — mapped to Bloxd server callbacks.');
  }
  if (/\bDataStoreService\b|\bGetDataStore\b/.test(text)) {
    warnings.push('DataStoreService detected — use api.setMoonstoneChestItemSlot / world state in Bloxd.');
  }
  if (/\bTweenService\b/.test(text)) {
    warnings.push('TweenService detected — animate smoothly inside tick = (ms) => { ... }.');
  }
  if (/\bVehicleSeat\b|\bDriveSeat\b/.test(text)) {
    warnings.push('VehicleSeat detected — drive custom .glb mesh entities with api.setPosition / api.applyImpulse.');
  }
  if (/\bSound\b|\bSoundId\b/.test(text)) {
    warnings.push('Sound detected — replace with api.playSound(playerId, "soundName", volume, rate).');
  }

  /* 1. Convert Luau block comments (--[[ ... ]]) and line comments (-- ...) to /* ... *\/ */
  text = text.replace(/--\[\[([\s\S]*?)\]\]/g, (_m, body: string) => `/*${body}*/`);
  text = text.replace(/^[ \t]*--[ \t]?(.*)$/gm, (_m, body: string) => {
    const safe = body.replace(/\*\//g, '* /').trim();
    return safe ? `/* ${safe} */` : '';
  });
  /* Inline -- comments outside strings (best-effort) */
  text = text.replace(/([^"'`\n])--[ \t]+([^\n]+)$/gm, (_m, pre: string, body: string) => {
    const safe = body.replace(/\*\//g, '* /').trim();
    return `${pre}/* ${safe} */`;
  });

  /* 2. Common Roblox services & event bindings */
  text = text.replace(
    /^\s*(?:local\s+)?\w+\s*=\s*game:GetService\(\s*['"]([^'"]+)['"]\s*\)\s*$/gm,
    (_m, service: string) => `/* Bloxd Studio: replaced Roblox service "${service}" with Bloxd global api */`
  );
  text = text.replace(
    /Players\.PlayerAdded:Connect\(\s*function\s*\(\s*(\w+)\s*\)/g,
    'onPlayerJoin = ($1, fromGameReset) => {'
  );
  text = text.replace(
    /Players\.PlayerRemoving:Connect\(\s*function\s*\(\s*(\w+)\s*\)/g,
    'onPlayerLeave = ($1) => {'
  );
  text = text.replace(
    /RunService\.(?:Heartbeat|Stepped|RenderStepped):Connect\(\s*function\s*\(\s*(\w*)\s*\)/g,
    (_m, dt: string) => `tick = (${dt || 'ms'}) => {`
  );
  text = text.replace(
    /(\w+)\.Touched:Connect\(\s*function\s*\(\s*(\w+)\s*\)/g,
    'onPlayerClick = ($2, wasAltClick, x, y, z, block, targetEId) => { /* Touched: $1 */'
  );
  text = text.replace(
    /(\w+)\.MouseClick:Connect\(\s*function\s*\(\s*(\w+)\s*\)/g,
    'onPlayerAltAction = ($2, x, y, z, block, targetEId) => { /* ClickDetector: $1 */'
  );

  /* 3. API & value translations */
  text = text.replace(/\bVector3\.new\(\s*([^)]+)\)/g, '[$1]');
  text = text.replace(/\bCFrame\.new\(\s*([^)]+)\)/g, '[$1]');
  text = text.replace(/\bColor3\.fromRGB\(\s*([^)]+)\)/g, '"rgb($1)"');
  text = text.replace(/\bprint\s*\(/g, 'api.log(');
  text = text.replace(/\bwarn\s*\(/g, 'api.log("[WARN]", ');
  text = text.replace(/\bmath\./g, 'Math.');
  text = text.replace(/\btostring\s*\(/g, 'String(');
  text = text.replace(/\btonumber\s*\(/g, 'Number(');
  text = text.replace(/\btable\.insert\s*\(\s*([^,]+),\s*([^)]+)\)/g, '$1.push($2)');
  text = text.replace(/\btable\.remove\s*\(\s*([^,]+),\s*([^)]+)\)/g, '$1.splice($2, 1)');
  text = text.replace(/\bInstance\.new\(\s*['"]Part['"]\s*\)/g, '{ blockType: "White Concrete", pos: [0, 1, 0] } /* set via api.setBlock */');
  text = text.replace(/\bInstance\.new\(\s*['"]([^'"]+)['"]\s*\)/g, '{ robloxClass: "$1" } /* map to Bloxd entity/UI */');

  /* 4. Operators & keywords (mask strings & block comments so words like "and" stay untouched) */
  const placeholders: string[] = [];
  const mask = (s: string) => {
    const id = placeholders.length;
    placeholders.push(s);
    return `__BLOXD_MASK_${id}__`;
  };
  text = text.replace(/\/\*[\s\S]*?\*\/|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'/g, mask);
  text = text.replace(/~=/g, '!==');
  text = text.replace(/\bnil\b/g, 'null');
  text = text.replace(/\band\b/g, '&&');
  text = text.replace(/\bor\b/g, '||');
  text = text.replace(/\bnot\s+/g, '!');
  text = text.replace(/([A-Za-z0-9_)"'])\s*\.\.\s*([A-Za-z0-9_("'])/g, '$1 + $2');
  text = text.replace(/\blocal\s+function\s+([A-Za-z_]\w*)\s*\(([^)]*)\)/g, 'function $1($2) {');
  text = text.replace(/\bfunction\s+([A-Za-z_]\w*)\s*\(([^)]*)\)/g, 'function $1($2) {');
  text = text.replace(/\blocal\s+/g, 'let ');
  text = text.replace(/__BLOXD_MASK_(\d+)__/g, (_m, idx: string) => placeholders[Number(idx)] ?? '');

  /* 5. Control flow blocks */
  text = text.replace(/^[ \t]*for\s+(\w+)\s*=\s*([^,]+),\s*([^\s]+)\s+do\b/gm, 'for (let $1 = $2; $1 <= $3; $1++) {');
  text = text.replace(
    /^[ \t]*for\s+(\w+)\s*,\s*(\w+)\s+in\s+ipairs\(([^)]+)\)\s+do\b/gm,
    'for (const [$1, $2] of ($3).entries()) {'
  );
  text = text.replace(
    /^[ \t]*for\s+(\w+)\s*,\s*(\w+)\s+in\s+pairs\(([^)]+)\)\s+do\b/gm,
    'for (const [$1, $2] of Object.entries($3)) {'
  );
  text = text.replace(/^[ \t]*while\s+(?:task\.)?wait\(([^)]*)\)\s+do\b/gm, (_m, secs: string) => {
    warnings.push(`while wait(${secs || '1'}) converted to tick-based timer.`);
    return `/* Run every ${secs || '1'}s via tick(ms) */\ntick = (ms) => {`;
  });
  text = text.replace(/^[ \t]*while\s+(.+)\s+do\b/gm, 'while ($1) {');
  text = text.replace(/^[ \t]*if\s+(.+)\s+then\b/gm, 'if ($1) {');
  text = text.replace(/^[ \t]*elseif\s+(.+)\s+then\b/gm, '} else if ($1) {');
  text = text.replace(/^[ \t]*else\b/gm, '} else {');
  text = text.replace(/\bend\)\s*$/gm, '};');
  text = text.replace(/^[ \t]*end\b/gm, '}');

  /* Guarantee zero stray single-line // comments */
  text = text.replace(/^[ \t]*\/\/[ \t]?(.*)$/gm, (_m, body: string) => {
    const safe = body.replace(/\*\//g, '* /').trim();
    return safe ? `/* ${safe} */` : '';
  });

  const header = [
    '/**',
    ` * Converted from Roblox ${sourceClass}: ${scriptName}`,
    ' * Target: Bloxd.io GameApi (JavaScript — multiline /* */ comments only)',
    ...(warnings.length > 0
      ? [' * Notes:', ...warnings.map((w) => ` * - ${w.replace(/\*\//g, '* /')}`)]
      : []),
    ' */',
    '',
  ].join('\n');

  return {
    code: header + text.trim() + '\n',
    warnings,
  };
}

function generateTexturePackCss(gameName: string, lighting: RobloxLightingStyle, assets: DetectedCustomAsset[]): string {
  const safeName = gameName.replace(/\*\//g, '* /');
  const isNight = lighting.skyPreset === 'night';
  const isSunset = lighting.skyPreset === 'sunset';
  const skyTop = isNight ? '#090d1a' : isSunset ? '#2e1a47' : '#38bdf8';
  const skyBottom = isNight ? '#1e293b' : isSunset ? '#fb923c' : '#e0f2fe';
  const glowAnim = lighting.hasEmergencyVehicles
    ? `
@keyframes bloxdEmergencyPulse {
  0%, 100% { box-shadow: 0 0 0 1px rgba(239, 68, 68, 0.55), 0 0 14px rgba(239, 68, 68, 0.35); }
  50% { box-shadow: 0 0 0 1px rgba(59, 130, 246, 0.55), 0 0 14px rgba(59, 130, 246, 0.35); }
}

.bloxd-vehicle-badge {
  animation: bloxdEmergencyPulse 1.4s ease-in-out infinite;
}`
    : '';

  const assetRules = assets
    .map(
      (a) => `.bloxd-asset-${a.slug} {
  --asset-primary: ${rgbToHex(a.primaryColor)};
  --asset-secondary: ${rgbToHex(a.secondaryColor)};
  --asset-accent: ${rgbToHex(a.accentColor)};
  background-image: url("./textures/${a.textureFilename}");
  background-size: cover;
}`
    )
    .join('\n\n');

  return `/**
 * Bloxd.io Texture Pack CSS — Converted from Roblox game "${safeName}"
 * Style mirrors Roblox Lighting (ClockTime: ${lighting.clockTime}, Brightness: ${lighting.brightness})
 */

:root {
  --bloxd-pack-name: "${safeName} Style Pack";
  --bloxd-sky-top: ${skyTop};
  --bloxd-sky-bottom: ${skyBottom};
  --bloxd-ambient: ${lighting.ambientHex};
  --bloxd-outdoor-ambient: ${lighting.outdoorAmbientHex};
  --bloxd-fog: ${lighting.fogHex};
  --bloxd-tint: ${lighting.tintHex};
  --bloxd-accent: ${lighting.accentHex};
  --bloxd-surface: ${lighting.primarySurfaceHex};
  --bloxd-text: ${lighting.textHex};
  --bloxd-border: rgba(255, 255, 255, 0.14);
  --bloxd-radius: 10px;
}

/* World Sky & Atmospheric Theme */
.bloxd-world-backdrop,
.GameCanvasOverlay {
  background: linear-gradient(180deg, var(--bloxd-sky-top) 0%, var(--bloxd-sky-bottom) 100%);
  filter: brightness(${Math.max(0.7, Math.min(1.25, lighting.brightness * 0.55 + 0.5)).toFixed(2)});
}

/* HUD Panels, Scoreboard & Chat Box */
.HudPanel,
.ChatContainer,
.LeaderboardPanel,
.bloxd-hud-panel {
  background: color-mix(in srgb, var(--bloxd-surface) 84%, transparent);
  color: var(--bloxd-text);
  border: 1px solid var(--bloxd-border);
  border-radius: var(--bloxd-radius);
  backdrop-filter: blur(8px);
}

/* Hotbar Slots & Action Buttons */
.HotBarSlot,
.bloxd-hotbar-slot {
  background: rgba(15, 23, 42, 0.72);
  border: 1.5px solid var(--bloxd-border);
  border-radius: 8px;
  color: var(--bloxd-text);
}

.HotBarSlot.Selected,
.bloxd-hotbar-slot.active {
  border-color: var(--bloxd-accent);
  box-shadow: 0 0 12px color-mix(in srgb, var(--bloxd-accent) 45%, transparent);
}

.bloxd-primary-btn,
.ActionButton {
  background: var(--bloxd-accent);
  color: #ffffff;
  border-radius: 8px;
  font-weight: 600;
  border: 1px solid rgba(255, 255, 255, 0.2);
}

/* Dominant Palette Extracted From Roblox Parts */
${lighting.dominantPalette.map((hex, i) => `/* Palette #${i + 1}: ${hex} */`).join('\n')}
${glowAnim}

/* Custom Non-Bloxd Texture & Mesh Entity Bindings */
${assetRules || '/* No custom non-Bloxd mesh assets detected in this build. */'}
`;
}

function buildLightingStyle(doc: Document | null, parts: ParsedRobloxPartData[], assets: DetectedCustomAsset[]): RobloxLightingStyle {
  let clockTime = 14;
  let brightness = 2;
  let ambient: [number, number, number] = [128, 128, 128];
  let outdoorAmbient: [number, number, number] = [148, 163, 184];
  let fog: [number, number, number] = [180, 210, 240];
  let fogEnd = 1000;
  let tint: [number, number, number] = [255, 255, 255];

  if (doc) {
    const lightingEl = doc.querySelector('Item[class="Lighting"]');
    if (lightingEl) {
      clockTime = getPropNumber(lightingEl, 'ClockTime', clockTime);
      brightness = getPropNumber(lightingEl, 'Brightness', brightness);
      ambient = parseColor3Element(lightingEl.querySelector(':scope > Properties > Color3[name="Ambient"]'), ambient);
      outdoorAmbient = parseColor3Element(
        lightingEl.querySelector(':scope > Properties > Color3[name="OutdoorAmbient"]'),
        outdoorAmbient
      );
      fog = parseColor3Element(lightingEl.querySelector(':scope > Properties > Color3[name="FogColor"]'), fog);
      fogEnd = getPropNumber(lightingEl, 'FogEnd', fogEnd);
    }
    const ccEl = doc.querySelector('Item[class="ColorCorrectionEffect"]');
    if (ccEl) {
      tint = parseColor3Element(ccEl.querySelector(':scope > Properties > Color3[name="TintColor"]'), tint);
    }
  }

  let skyPreset: SkyPreset = 'day';
  if (clockTime < 6 || clockTime >= 20) skyPreset = 'night';
  else if (clockTime < 8.5 || clockTime >= 17) skyPreset = 'sunset';

  const freq = new Map<string, number>();
  for (const p of parts) {
    const hex = rgbToHex(p.rgb);
    freq.set(hex, (freq.get(hex) || 0) + 1);
  }
  const dominantPalette = [...freq.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([hex]) => hex);

  const hasEmergencyVehicles = assets.some(
    (a) => a.category === 'firetruck' || a.category === 'police_car' || a.category === 'ambulance'
  );

  return {
    clockTime: Math.round(clockTime * 10) / 10,
    brightness: Math.round(brightness * 10) / 10,
    skyPreset,
    ambientHex: rgbToHex(ambient),
    outdoorAmbientHex: rgbToHex(outdoorAmbient),
    fogHex: rgbToHex(fog),
    fogEnd,
    tintHex: rgbToHex(tint),
    accentHex: hasEmergencyVehicles ? '#ef4444' : skyPreset === 'sunset' ? '#f97316' : '#0ea5e9',
    primarySurfaceHex: skyPreset === 'night' ? '#0f172a' : '#18181b',
    textHex: '#f8fafc',
    hasEmergencyVehicles,
    dominantPalette,
  };
}

function finalizeConversion(params: {
  gameName: string;
  sourceFormat: string;
  voxels: VoxelMap;
  spawnPoint: { x: number; y: number; z: number };
  lighting: RobloxLightingStyle;
  convertedScripts: ConvertedRobloxScript[];
  customAssets: DetectedCustomAsset[];
  totalParts: number;
  hasLighting: boolean;
}): RobloxToBloxdResult {
  const {
    gameName,
    sourceFormat,
    voxels,
    spawnPoint,
    lighting,
    convertedScripts,
    customAssets,
    totalParts,
    hasLighting,
  } = params;

  const folders: StudioFolder[] = [];
  const folderByName = new Map<string, string>();
  const ensureFolder = (name: string): string => {
    const clean = name.trim() || 'Scripts';
    if (folderByName.has(clean)) return folderByName.get(clean)!;
    const id = `folder_${slugify(clean)}_${folders.length + 1}`;
    folders.push({ id, name: clean, isOpen: true });
    folderByName.set(clean, id);
    return id;
  };

  const scripts: StudioScript[] = [];

  for (const cs of convertedScripts) {
    const folderId = cs.folderPath ? ensureFolder(cs.folderPath) : null;
    scripts.push({
      id: cs.id,
      name: cs.name,
      folderId,
      parentScriptId: null,
      language: 'javascript',
      enabled: true,
      kind: 'script',
      description: `Converted from Roblox ${cs.sourceClass}`,
      code: cs.convertedCode,
    });
  }

  /* Add generated mesh_entities.js script whenever non-Bloxd assets are detected */
  if (customAssets.length > 0) {
    const meshFolderId = ensureFolder('TexturePackEntities');
    const meshEntityCode = [
      '/**',
      ` * Auto-generated custom mesh entities for ${gameName}`,
      ' * Loads non-Bloxd objects from texture_pack/models/*.glb and texture_pack/textures/*.png',
      ' */',
      ...customAssets.map((a) => a.meshEntitySnippet),
      '',
    ].join('\n');

    scripts.push({
      id: 'script_mesh_entities',
      name: 'mesh_entities',
      folderId: meshFolderId,
      parentScriptId: null,
      language: 'javascript',
      enabled: true,
      kind: 'script',
      description: 'Spawns custom .glb/.png assets from the generated texture pack',
      code: meshEntityCode,
    });

    convertedScripts.push({
      id: 'script_mesh_entities',
      name: 'mesh_entities',
      folderPath: 'TexturePackEntities',
      outputPath: 'TexturePackEntities/mesh_entities.js',
      sourceClass: 'MeshEntitySpawner',
      originalCode: `/* Auto-generated from ${customAssets.length} non-Bloxd Roblox model(s) */`,
      convertedCode: meshEntityCode,
      lineCount: meshEntityCode.split('\n').length,
      warnings: [],
    });
  }

  /* Ensure index.js exists as the required Bloxd entry point */
  const hasIndex = scripts.some((s) => s.name.toLowerCase() === 'index');
  if (!hasIndex) {
    const importLines = convertedScripts
      .filter((s) => s.outputPath !== 'index.js')
      .map((s) => `import "./${s.outputPath}";`);
    const indexCode = [
      '/**',
      ` * ${gameName} — Bloxd.io Main Entry Point (index.js)`,
      ' * Converted from Roblox by Bloxd Studio (/robloxtobloxd)',
      ' * Style CSS: texture_pack/style.css',
      ' */',
      ...importLines,
      '',
      'onPlayerJoin = (playerId, fromGameReset) => {',
      `  api.sendMessage(playerId, "Welcome to ${gameName.replace(/"/g, '')}!", { color: "aqua" });`,
      '};',
      '',
      'tick = (ms) => {',
      '  /* 20 ticks per second */',
      '};',
      '',
    ].join('\n');

    scripts.unshift({
      id: 'script_index',
      name: 'index',
      folderId: null,
      parentScriptId: null,
      language: 'javascript',
      enabled: true,
      kind: 'index',
      description: 'Required Bloxd.io entry point',
      code: indexCode,
    });

    convertedScripts.unshift({
      id: 'script_index',
      name: 'index',
      folderPath: '',
      outputPath: 'index.js',
      sourceClass: 'EntryPoint',
      originalCode: '/* Generated Bloxd.io entry point */',
      convertedCode: indexCode,
      lineCount: indexCode.split('\n').length,
      warnings: [],
    });
  }

  const texturePackCss = generateTexturePackCss(gameName, lighting, customAssets);
  const packJson = JSON.stringify(
    {
      name: `${gameName} Texture Pack`,
      format: 'bloxd-texture-pack',
      version: '1.0.0',
      description: `Auto-generated texture pack & CSS style converted from Roblox game "${gameName}".`,
      icon: 'textures/pack_icon.png',
      css: 'style.css',
      lighting: {
        skyPreset: lighting.skyPreset,
        clockTime: lighting.clockTime,
        brightness: lighting.brightness,
        ambient: lighting.ambientHex,
        fog: lighting.fogHex,
      },
      models: customAssets.map((a) => ({
        id: a.slug,
        name: a.name,
        category: a.category,
        glb: `models/${a.glbFilename}`,
        texture: `textures/${a.textureFilename}`,
        position: a.position,
        scale: a.scale,
      })),
    },
    null,
    2
  );

  const ambientLight = Math.max(0.25, Math.min(1, lighting.brightness * 0.35));

  const bxExport = buildBxExport(voxels, {
    name: gameName,
    author: 'Bloxd Studio Converter',
    description: `Converted from Roblox (${sourceFormat})`,
    gameMode: 'Creative',
    spawnPoint,
    skyPreset: lighting.skyPreset,
    fogColor: lighting.fogHex,
    ambientLight,
    scripts,
    folders,
  });

  const schematic = buildSchematic(voxels, {
    name: gameName,
    author: 'Bloxd Studio Converter',
    description: `Converted from Roblox (${sourceFormat})`,
    gameMode: 'Creative',
    spawnPoint,
    skyPreset: lighting.skyPreset,
    fogColor: lighting.fogHex,
    ambientLight,
    scripts: [],
    folders: [],
  });

  const serializedBx = serializeBxExport(bxExport);
  const convertedBundle = convertBxToBloxdOutputs(serializedBx);

  /* Build one combined, runnable Bloxd .js file (strictly multiline /* *\/ comments) */
  const moduleSections = convertedScripts
    .filter((s) => s.outputPath !== 'index.js')
    .map((s) => {
      const safePath = s.outputPath.replace(/\*\//g, '* /');
      return `/* ===== ${safePath} ===== */\n${s.convertedCode.trim()}`;
    });
  const combinedScriptJs = [
    '/**',
    ` * ${gameName} — Combined Bloxd.io Script (${gameName}.js)`,
    ` * Converted from Roblox (${sourceFormat}) by Bloxd Studio (/robloxtobloxd)`,
    ` * Blocks: ${voxels.size.toLocaleString()} (import ${gameName}.bloxdschem or ${gameName}.bx)`,
    ...(customAssets.length > 0
      ? [` * Custom texture pack assets: ${customAssets.map((a) => `${a.glbFilename}/${a.textureFilename}`).join(', ')}`]
      : []),
    ' */',
    '',
    ...(moduleSections.length > 0
      ? moduleSections
      : [
          'onPlayerJoin = (playerId, fromGameReset) => {',
          `  api.sendMessage(playerId, "Welcome to ${gameName.replace(/"/g, '')}!", { color: "aqua" });`,
          '};',
          '',
          'tick = (ms) => {',
          '  /* 20 ticks per second */',
          '};',
        ]),
    '',
  ].join('\n\n');

  return {
    gameName,
    sourceFormat,
    voxels,
    spawnPoint,
    skyPreset: lighting.skyPreset,
    folders,
    scripts,
    convertedScripts,
    customAssets,
    lighting,
    texturePackCss,
    packJson,
    schematic: convertedBundle.schematicFile.schematic || schematic,
    bxExport,
    convertedBundle,
    combinedScriptJs,
    stats: {
      totalParts,
      voxelCount: voxels.size,
      scriptCount: convertedBundle.scriptFiles.length,
      customAssetCount: customAssets.length,
      hasLighting,
    },
  };
}

/**
 * Parses a Roblox XML file (.rbxlx / .rbxmx / XML .rblx) into a Bloxd game,
 * converted JS scripts, non-Bloxd custom .glb/.png assets, and texture pack CSS.
 */
export function convertRobloxXmlToBloxd(
  xmlText: string,
  fileName: string
): RobloxToBloxdResult {
  if (xmlText.startsWith('<roblox!')) {
    throw new Error(
      'Binary Roblox .rbxl/.rbxm files cannot be parsed directly in the browser. Re-save as XML (.rbxlx or .rbxmx) and drop it here.'
    );
  }

  const parser = new DOMParser();
  const doc = parser.parseFromString(xmlText, 'application/xml');
  if (doc.querySelector('parsererror')) {
    throw new Error('Invalid Roblox XML file. Please upload a valid .rbxlx, .rbxmx, or XML .rblx file.');
  }

  const baseName = fileName.replace(/\.(rbxlx|rbxmx|rblx|xml)$/i, '').trim() || 'Converted Roblox Game';
  const worldParts: ParsedRobloxPartData[] = [];
  const customAssets: DetectedCustomAsset[] = [];
  const convertedScripts: ConvertedRobloxScript[] = [];
  const seenAssetIds = new Set<string>();
  const usedScriptPaths = new Set<string>();

  const collectPartsInSubtree = (el: Element): ParsedRobloxPartData[] => {
    const out: ParsedRobloxPartData[] = [];
    for (const child of Array.from(el.querySelectorAll('Item'))) {
      const cls = child.getAttribute('class') || '';
      if (PART_CLASSES.has(cls)) {
        const parsed = parseSinglePart(child);
        if (parsed) out.push(parsed);
      }
    }
    return out;
  };

  const walk = (el: Element, folderChain: string[], insideCustomModel: boolean) => {
    const cls = el.getAttribute('class') || '';
    const name = getPropString(el, 'Name', cls);

    /* Scripts (converted wherever they live) */
    if (SCRIPT_CLASSES.has(cls)) {
      const source = getPropString(el, 'Source', '');
      const folderPath = folderChain.filter(Boolean).join('/');
      const safeScriptName = slugify(name, `script_${convertedScripts.length + 1}`);
      let outputPath = folderPath ? `${folderPath}/${safeScriptName}.js` : `${safeScriptName}.js`;
      let suffix = 2;
      while (usedScriptPaths.has(outputPath.toLowerCase())) {
        outputPath = folderPath
          ? `${folderPath}/${safeScriptName}_${suffix}.js`
          : `${safeScriptName}_${suffix}.js`;
        suffix += 1;
      }
      usedScriptPaths.add(outputPath.toLowerCase());

      const { code, warnings } = convertLuauToBloxdJs(source, name, cls);
      convertedScripts.push({
        id: `rbxl_script_${convertedScripts.length + 1}`,
        name: outputPath.split('/').pop()!.replace(/\.js$/i, ''),
        folderPath,
        outputPath,
        sourceClass: cls,
        originalCode: source,
        convertedCode: code,
        lineCount: code.split('\n').length,
        warnings,
      });
      return;
    }

    /* Check if this Model / Tool / MeshPart represents a non-Bloxd object */
    if (!insideCustomModel && (cls === 'Model' || cls === 'Tool' || cls === 'Accessory')) {
      const subtreeParts = collectPartsInSubtree(el);
      const hasVehicleSeat = Boolean(el.querySelector('Item[class="VehicleSeat"]'));
      const hasComplexMesh = Boolean(el.querySelector('Item[class="MeshPart"], Item[class="UnionOperation"]'));
      const detected = detectCustomAssetCategory(name, hasVehicleSeat, hasComplexMesh);

      if (detected) {
        const slugBase = slugify(name, detected.category);
        let slug = slugBase;
        let idx = 2;
        while (seenAssetIds.has(slug)) {
          slug = `${slugBase}_${idx}`;
          idx += 1;
        }
        seenAssetIds.add(slug);

        let avgX = 0;
        let avgY = 1;
        let avgZ = 0;
        if (subtreeParts.length > 0) {
          avgX = subtreeParts.reduce((s, p) => s + p.cx, 0) / subtreeParts.length;
          avgY = Math.min(...subtreeParts.map((p) => p.cy - p.sy / 2));
          avgZ = subtreeParts.reduce((s, p) => s + p.cz, 0) / subtreeParts.length;
        }
        const palette = getDefaultAssetPalette(detected.category, subtreeParts);
        const glbFilename = `${slug}.glb`;
        const textureFilename = `${slug}.png`;
        const assetPos: [number, number, number] = [avgX * 0.25, Math.max(1, avgY * 0.25 + 1), avgZ * 0.25];
        const assetScale: [number, number, number] = [1, 1, 1];

        customAssets.push({
          id: `asset_${slug}`,
          slug,
          name,
          category: detected.category,
          reason: detected.reason,
          position: assetPos,
          scale: assetScale,
          primaryColor: palette.primary,
          secondaryColor: palette.secondary,
          accentColor: palette.accent,
          parts: subtreeParts,
          glbFilename,
          textureFilename,
          meshEntitySnippet: buildMeshEntitySnippet({
            name,
            glbFilename,
            textureFilename,
            position: assetPos,
            scale: assetScale,
            category: detected.category,
          }),
        });

        /* Still walk children to extract any nested Scripts, without voxelizing the vehicle as flat blocks */
        for (const child of Array.from(el.children)) {
          if (child.tagName === 'Item') {
            walk(child, [...folderChain, name], true);
          }
        }
        return;
      }
    }

    if (!insideCustomModel && PART_CLASSES.has(cls)) {
      const part = parseSinglePart(el);
      if (part) {
        if (cls === 'MeshPart') {
          const detected = detectCustomAssetCategory(name, false, true);
          if (detected) {
            const slugBase = slugify(name, 'mesh');
            let slug = slugBase;
            let idx = 2;
            while (seenAssetIds.has(slug)) {
              slug = `${slugBase}_${idx}`;
              idx += 1;
            }
            seenAssetIds.add(slug);
            const palette = getDefaultAssetPalette(detected.category, [part]);
            const assetPos: [number, number, number] = [part.cx * 0.25, Math.max(1, part.cy * 0.25 + 1), part.cz * 0.25];
            const assetScale: [number, number, number] = [1, 1, 1];
            customAssets.push({
              id: `asset_${slug}`,
              slug,
              name,
              category: detected.category,
              reason: detected.reason,
              position: assetPos,
              scale: assetScale,
              primaryColor: palette.primary,
              secondaryColor: palette.secondary,
              accentColor: palette.accent,
              parts: [part],
              glbFilename: `${slug}.glb`,
              textureFilename: `${slug}.png`,
              meshEntitySnippet: buildMeshEntitySnippet({
                name,
                glbFilename: `${slug}.glb`,
                textureFilename: `${slug}.png`,
                position: assetPos,
                scale: assetScale,
                category: detected.category,
              }),
            });
          }
        } else {
          worldParts.push(part);
        }
      }
    }

    const isContainer =
      cls === 'Folder' ||
      cls === 'ServerScriptService' ||
      cls === 'StarterPlayer' ||
      cls === 'StarterPlayerScripts' ||
      cls === 'StarterCharacterScripts' ||
      cls === 'StarterGui' ||
      cls === 'ReplicatedStorage';
    const nextChain = isContainer ? [...folderChain, name || cls] : folderChain;

    for (const child of Array.from(el.children)) {
      if (child.tagName === 'Item') {
        walk(child, nextChain, insideCustomModel);
      }
    }
  };

  for (const topItem of Array.from(doc.documentElement.children)) {
    if (topItem.tagName === 'Item') {
      walk(topItem, [], false);
    }
  }

  /* Voxelize standard world parts */
  const voxels: VoxelMap = new Map();
  let spawnPoint = { x: 0, y: 1, z: 0 };

  if (worldParts.length > 0) {
    let minX = Infinity,
      minY = Infinity,
      minZ = Infinity;
    let maxX = -Infinity,
      maxY = -Infinity,
      maxZ = -Infinity;
    for (const p of worldParts) {
      minX = Math.min(minX, p.cx - p.sx / 2);
      minY = Math.min(minY, p.cy - p.sy / 2);
      minZ = Math.min(minZ, p.cz - p.sz / 2);
      maxX = Math.max(maxX, p.cx + p.sx / 2);
      maxY = Math.max(maxY, p.cy + p.sy / 2);
      maxZ = Math.max(maxZ, p.cz + p.sz / 2);
    }
    const maxSpan = Math.max(maxX - minX, maxY - minY, maxZ - minZ, 1);
    const scale = Math.min(1, 48 / maxSpan);
    const midX = (minX + maxX) / 2;
    const midZ = (minZ + maxZ) / 2;

    for (const p of worldParts) {
      if (voxels.size >= MAX_VOXEL_BUDGET) break;
      const blockId = p.isSpawn
        ? 'generator_spawn_red'
        : findClosestBlockId(p.rgb[0], p.rgb[1], p.rgb[2]);
      const lx = Math.round((p.cx - p.sx / 2 - midX) * scale);
      const hx = Math.round((p.cx + p.sx / 2 - midX) * scale);
      const ly = Math.round((p.cy - p.sy / 2 - minY) * scale) + 1;
      const hy = Math.round((p.cy + p.sy / 2 - minY) * scale) + 1;
      const lz = Math.round((p.cz - p.sz / 2 - midZ) * scale);
      const hz = Math.round((p.cz + p.sz / 2 - midZ) * scale);

      if (p.isSpawn) {
        spawnPoint = { x: Math.round((lx + hx) / 2), y: hy + 1, z: Math.round((lz + hz) / 2) };
      }

      for (let x = Math.min(lx, hx); x <= Math.max(lx, hx); x++) {
        for (let y = Math.min(ly, hy); y <= Math.max(ly, hy); y++) {
          for (let z = Math.min(lz, hz); z <= Math.max(lz, hz); z++) {
            if (voxels.size >= MAX_VOXEL_BUDGET) break;
            const isEdge = x === lx || x === hx || y === ly || y === hy || z === lz || z === hz;
            if ((hx - lx) * (hy - ly) * (hz - lz) > 250 && !isEdge) continue;
            voxels.set(makeCoordKey(x, y, z), { blockId });
          }
        }
      }
    }
  }

  const lighting = buildLightingStyle(doc, worldParts, customAssets);
  const hasLighting = Boolean(doc.querySelector('Item[class="Lighting"]'));

  return finalizeConversion({
    gameName: baseName,
    sourceFormat: fileName.split('.').pop()?.toUpperCase() || 'RBXLX',
    voxels,
    spawnPoint,
    lighting,
    convertedScripts,
    customAssets,
    totalParts: worldParts.length + customAssets.reduce((s, a) => s + a.parts.length, 0),
    hasLighting,
  });
}

/**
 * Converts a standalone pasted or uploaded Luau script into a Bloxd.io package.
 */
export function convertStandaloneLuauToBloxd(
  luaCode: string,
  scriptName = 'ConvertedScript'
): RobloxToBloxdResult {
  const safeName = scriptName.replace(/\.(luau|lua|txt)$/i, '').trim() || 'ConvertedScript';
  const slug = slugify(safeName, 'converted_script');
  const { code, warnings } = convertLuauToBloxdJs(luaCode, safeName, 'Script');

  /* Detect any referenced non-Bloxd objects inside the script comments/strings */
  const customAssets: DetectedCustomAsset[] = [];
  const checkMatches: Array<{ rx: RegExp; cat: CustomAssetCategory; label: string; pos: [number, number, number] }> = [
    { rx: /fire\s*truck|firetruck|fire\s*engine/i, cat: 'firetruck', label: 'Firetruck', pos: [-6, 1, 0] },
    { rx: /police\s*car|police|cop\s*car|cruiser/i, cat: 'police_car', label: 'Police Car', pos: [0, 1, 0] },
    { rx: /ambulance|ems\b/i, cat: 'ambulance', label: 'Ambulance', pos: [6, 1, 0] },
    { rx: /helicopter|chopper/i, cat: 'helicopter', label: 'Helicopter', pos: [0, 8, -8] },
  ];
  for (const m of checkMatches) {
    if (m.rx.test(luaCode)) {
      const palette = getDefaultAssetPalette(m.cat, []);
      const s = slugify(m.label, m.cat);
      customAssets.push({
        id: `asset_${s}`,
        slug: s,
        name: m.label,
        category: m.cat,
        reason: `Referenced in script — not native to Bloxd, exported as .glb + .png texture pack asset.`,
        position: m.pos,
        scale: [1, 1, 1],
        primaryColor: palette.primary,
        secondaryColor: palette.secondary,
        accentColor: palette.accent,
        parts: [],
        glbFilename: `${s}.glb`,
        textureFilename: `${s}.png`,
        meshEntitySnippet: buildMeshEntitySnippet({
          name: m.label,
          glbFilename: `${s}.glb`,
          textureFilename: `${s}.png`,
          position: m.pos,
          scale: [1, 1, 1],
          category: m.cat,
        }),
      });
    }
  }

  const lighting = buildLightingStyle(null, [], customAssets);
  return finalizeConversion({
    gameName: safeName,
    sourceFormat: 'LUAU',
    voxels: new Map(),
    spawnPoint: { x: 0, y: 1, z: 0 },
    lighting,
    convertedScripts: [
      {
        id: 'luau_script_1',
        name: slug,
        folderPath: 'ConvertedScripts',
        outputPath: `ConvertedScripts/${slug}.js`,
        sourceClass: 'Script',
        originalCode: luaCode,
        convertedCode: code,
        lineCount: code.split('\n').length,
        warnings,
      },
    ],
    customAssets,
    totalParts: 0,
    hasLighting: false,
  });
}

/* ============================================================================
 * Built-in Sample Roblox Games (.rbxlx XML) for instant one-click testing
 * ============================================================================ */

export const ROBLOX_SAMPLE_PRESETS: Array<{
  id: string;
  label: string;
  description: string;
  fileName: string;
  xml: string;
}> = [
  {
    id: 'emergency_city',
    label: 'Emergency City',
    description: 'Road, fire station, Firetruck, Police Car, Ambulance & patrol Luau script',
    fileName: 'EmergencyCity.rbxlx',
    xml: `<roblox version="4">
  <Item class="Lighting">
    <Properties>
      <string name="Name">Lighting</string>
      <float name="ClockTime">19</float>
      <float name="Brightness">2.1</float>
      <Color3 name="Ambient"><R>0.16</R><G>0.18</G><B>0.26</B></Color3>
      <Color3 name="OutdoorAmbient"><R>0.25</R><G>0.27</G><B>0.38</B></Color3>
      <Color3 name="FogColor"><R>0.22</R><G>0.18</G><B>0.30</B></Color3>
      <float name="FogEnd">600</float>
    </Properties>
  </Item>
  <Item class="Workspace">
    <Properties><string name="Name">Workspace</string></Properties>
    <Item class="Part">
      <Properties>
        <string name="Name">CityRoad</string>
        <CoordinateFrame name="CFrame"><X>0</X><Y>0</Y><Z>0</Z></CoordinateFrame>
        <Vector3 name="size"><X>36</X><Y>1</Y><Z>20</Z></Vector3>
        <Color3 name="Color"><R>0.20</R><G>0.22</G><B>0.26</B></Color3>
      </Properties>
    </Item>
    <Item class="Part">
      <Properties>
        <string name="Name">FireStationBase</string>
        <CoordinateFrame name="CFrame"><X>0</X><Y>3</Y><Z>-9</Z></CoordinateFrame>
        <Vector3 name="size"><X>18</X><Y>5</Y><Z>6</Z></Vector3>
        <Color3 name="Color"><R>0.72</R><G>0.16</G><B>0.16</B></Color3>
      </Properties>
    </Item>
    <Item class="SpawnLocation">
      <Properties>
        <string name="Name">CitySpawn</string>
        <CoordinateFrame name="CFrame"><X>0</X><Y>1</Y><Z>6</Z></CoordinateFrame>
        <Vector3 name="size"><X>4</X><Y>1</Y><Z>4</Z></Vector3>
        <Color3 name="Color"><R>0.2</R><G>0.65</G><B>0.95</B></Color3>
      </Properties>
    </Item>
    <Item class="Model">
      <Properties><string name="Name">Firetruck</string></Properties>
      <Item class="VehicleSeat"><Properties><string name="Name">DriveSeat</string></Properties></Item>
      <Item class="Part">
        <Properties>
          <string name="Name">Body</string>
          <CoordinateFrame name="CFrame"><X>-10</X><Y>2</Y><Z>0</Z></CoordinateFrame>
          <Vector3 name="size"><X>8</X><Y>4</Y><Z>14</Z></Vector3>
          <Color3 name="Color"><R>0.85</R><G>0.14</G><B>0.16</B></Color3>
        </Properties>
      </Item>
    </Item>
    <Item class="Model">
      <Properties><string name="Name">Police Car</string></Properties>
      <Item class="VehicleSeat"><Properties><string name="Name">DriveSeat</string></Properties></Item>
      <Item class="Part">
        <Properties>
          <string name="Name">Chassis</string>
          <CoordinateFrame name="CFrame"><X>0</X><Y>2</Y><Z>0</Z></CoordinateFrame>
          <Vector3 name="size"><X>6</X><Y>3</Y><Z>10</Z></Vector3>
          <Color3 name="Color"><R>0.09</R><G>0.11</G><B>0.16</B></Color3>
        </Properties>
      </Item>
    </Item>
    <Item class="Model">
      <Properties><string name="Name">Ambulance</string></Properties>
      <Item class="VehicleSeat"><Properties><string name="Name">DriveSeat</string></Properties></Item>
      <Item class="Part">
        <Properties>
          <string name="Name">Box</string>
          <CoordinateFrame name="CFrame"><X>10</X><Y>2</Y><Z>0</Z></CoordinateFrame>
          <Vector3 name="size"><X>7</X><Y>4</Y><Z>12</Z></Vector3>
          <Color3 name="Color"><R>0.96</R><G>0.97</G><B>0.98</B></Color3>
        </Properties>
      </Item>
    </Item>
  </Item>
  <Item class="ServerScriptService">
    <Properties><string name="Name">ServerScriptService</string></Properties>
    <Item class="Script">
      <Properties>
        <string name="Name">EmergencyDispatch</string>
        <ProtectedString name="Source"><![CDATA[-- Emergency City dispatch script
local Players = game:GetService("Players")
local RunService = game:GetService("RunService")

Players.PlayerAdded:Connect(function(player)
  print("Welcome responder to Emergency City!")
end)

local ticks = 0
RunService.Heartbeat:Connect(function(dt)
  ticks = ticks + 1
  if ticks >= 200 then
    ticks = 0
    print("Dispatch ping: Firetruck, Police Car, and Ambulance ready.")
  end
end)]]></ProtectedString>
      </Properties>
    </Item>
  </Item>
</roblox>`,
  },
  {
    id: 'neon_obby',
    label: 'Neon Obby',
    description: 'Nighttime parkour platforms, spawn point, and timer Luau script',
    fileName: 'NeonObby.rbxlx',
    xml: `<roblox version="4">
  <Item class="Lighting">
    <Properties>
      <string name="Name">Lighting</string>
      <float name="ClockTime">22</float>
      <float name="Brightness">1.4</float>
      <Color3 name="Ambient"><R>0.08</R><G>0.12</G><B>0.22</B></Color3>
      <Color3 name="FogColor"><R>0.05</R><G>0.07</G><B>0.15</B></Color3>
    </Properties>
  </Item>
  <Item class="Workspace">
    <Properties><string name="Name">Workspace</string></Properties>
    <Item class="SpawnLocation">
      <Properties>
        <string name="Name">StartPad</string>
        <CoordinateFrame name="CFrame"><X>0</X><Y>0</Y><Z>0</Z></CoordinateFrame>
        <Vector3 name="size"><X>6</X><Y>1</Y><Z>6</Z></Vector3>
        <Color3 name="Color"><R>0.15</R><G>0.85</G><B>0.95</B></Color3>
      </Properties>
    </Item>
    <Item class="Part">
      <Properties>
        <string name="Name">Jump1</string>
        <CoordinateFrame name="CFrame"><X>0</X><Y>2</Y><Z>-8</Z></CoordinateFrame>
        <Vector3 name="size"><X>4</X><Y>1</Y><Z>4</Z></Vector3>
        <Color3 name="Color"><R>0.95</R><G>0.30</R><B>0.75</B></Color3>
      </Properties>
    </Item>
    <Item class="Part">
      <Properties>
        <string name="Name">Jump2</string>
        <CoordinateFrame name="CFrame"><X>6</X><Y>4</Y><Z>-14</Z></CoordinateFrame>
        <Vector3 name="size"><X>4</X><Y>1</Y><Z>4</Z></Vector3>
        <Color3 name="Color"><R>0.20</R><G>0.95</G><B>0.55</B></Color3>
      </Properties>
    </Item>
    <Item class="Part">
      <Properties>
        <string name="Name">FinishPad</string>
        <CoordinateFrame name="CFrame"><X>0</X><Y>6</Y><Z>-20</Z></CoordinateFrame>
        <Vector3 name="size"><X>6</X><Y>1</Y><Z>6</Z></Vector3>
        <Color3 name="Color"><R>0.98</R><G>0.80</G><B>0.18</B></Color3>
      </Properties>
    </Item>
  </Item>
  <Item class="ServerScriptService">
    <Properties><string name="Name">ServerScriptService</string></Properties>
    <Item class="Script">
      <Properties>
        <string name="Name">ObbyManager</string>
        <ProtectedString name="Source"><![CDATA[-- Neon Obby checkpoint script
local Players = game:GetService("Players")
local stage = {}

Players.PlayerAdded:Connect(function(player)
  stage[player] = 1
  print("Started Neon Obby at stage 1")
end)]]></ProtectedString>
      </Properties>
    </Item>
  </Item>
</roblox>`,
  },
];
