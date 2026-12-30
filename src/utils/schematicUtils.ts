import { BloxdSchematic, VoxelMap, VoxelPosition, SkyPreset, StudioFolder, StudioScript } from '../types/bloxd';

export function parseCoordKey(key: string): VoxelPosition {
  const [x, y, z] = key.split(',').map(Number);
  return { x, y, z };
}

export function makeCoordKey(x: number, y: number, z: number): string {
  return `${x},${y},${z}`;
}

export interface SchematicExportOptions {
  name: string;
  author: string;
  description: string;
  spawnPoint: VoxelPosition;
  gameMode: 'Peaceful' | 'Creative' | 'Parkour' | 'Survival' | 'Bedwars';
  skyPreset: SkyPreset;
  fogColor?: string;
  ambientLight?: number;
  tags?: string[];
  folders?: StudioFolder[];
  scripts?: StudioScript[];
}

export function buildSchematic(
  voxels: VoxelMap,
  options: SchematicExportOptions
): BloxdSchematic {
  if (voxels.size === 0) {
    return {
      format: 'bloxd-schematic',
      version: '1.2.0',
      name: options.name || 'Untitled World',
      author: options.author || 'Player',
      description: options.description || '',
      createdAt: new Date().toISOString(),
      dimensions: { width: 0, height: 0, depth: 0 },
      bounds: { minX: 0, minY: 0, minZ: 0, maxX: 0, maxY: 0, maxZ: 0 },
      origin: { x: 0, y: 0, z: 0 },
      spawnPoint: options.spawnPoint || { x: 0, y: 1, z: 0 },
      gameMode: options.gameMode || 'Creative',
      environment: {
        skyPreset: options.skyPreset || 'day',
        fogColor: options.fogColor || '#a0c8f0',
        ambientLight: options.ambientLight ?? 0.6,
        shadows: true,
      },
      palette: [],
      blocks: [],
      folders: options.folders || [],
      scripts: options.scripts || [],
      metadata: {
        totalBlocks: 0,
        generator: 'Bloxd Studio Web 2026',
        tags: options.tags || ['custom', 'builder'],
      },
    };
  }

  let minX = Infinity;
  let minY = Infinity;
  let minZ = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let maxZ = -Infinity;

  const paletteMap = new Map<string, number>();
  const palette: string[] = [];

  for (const [key, data] of voxels.entries()) {
    const { x, y, z } = parseCoordKey(key);
    minX = Math.min(minX, x);
    minY = Math.min(minY, y);
    minZ = Math.min(minZ, z);
    maxX = Math.max(maxX, x);
    maxY = Math.max(maxY, y);
    maxZ = Math.max(maxZ, z);

    if (!paletteMap.has(data.blockId)) {
      paletteMap.set(data.blockId, palette.length);
      palette.push(data.blockId);
    }
  }

  const blocks: Array<{ x: number; y: number; z: number; id: number }> = [];

  for (const [key, data] of voxels.entries()) {
    const { x, y, z } = parseCoordKey(key);
    const palId = paletteMap.get(data.blockId) ?? 0;
    blocks.push({
      x,
      y,
      z,
      id: palId,
    });
  }

  // Sort blocks for deterministic file structure
  blocks.sort((a, b) => a.y - b.y || a.z - b.z || a.x - b.x);

  return {
    format: 'bloxd-schematic',
    version: '1.2.0',
    name: options.name || 'My Bloxd World',
    author: options.author || 'BloxdBuilder',
    description: options.description || 'Built in Bloxd Studio',
    createdAt: new Date().toISOString(),
    dimensions: {
      width: maxX - minX + 1,
      height: maxY - minY + 1,
      depth: maxZ - minZ + 1,
    },
    bounds: { minX, minY, minZ, maxX, maxY, maxZ },
    origin: { x: minX, y: minY, z: minZ },
    spawnPoint: options.spawnPoint || { x: 0, y: 1, z: 0 },
    gameMode: options.gameMode || 'Creative',
    environment: {
      skyPreset: options.skyPreset || 'day',
      fogColor: options.fogColor || '#a0c8f0',
      ambientLight: options.ambientLight ?? 0.6,
      shadows: true,
    },
    palette,
    blocks,
    folders: options.folders || [],
    scripts: options.scripts || [],
    metadata: {
      totalBlocks: blocks.length,
      generator: 'Bloxd Studio Web 2026',
      tags: options.tags || ['bloxd', 'world', 'builder'],
    },
  };
}

export function downloadBloxdSchemFile(schematic: BloxdSchematic, filename?: string) {
  const jsonStr = JSON.stringify(schematic, null, 2);
  const blob = new Blob([jsonStr], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const sanitizedName = (schematic.name || 'world').replace(/[^a-zA-Z0-9_-]/g, '_');
  a.href = url;
  a.download = filename || `${sanitizedName}.bloxdschem`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function parseBloxdSchematic(content: string): {
  voxels: VoxelMap;
  schematic: BloxdSchematic;
} {
  const data = JSON.parse(content);
  const voxels: VoxelMap = new Map();

  if (!data || !Array.isArray(data.palette) || !Array.isArray(data.blocks)) {
    throw new Error('Invalid .bloxdschem format: Missing palette or blocks array.');
  }

  const palette = data.palette;

  for (const b of data.blocks) {
    const blockId = palette[b.id] || 'stone';
    voxels.set(makeCoordKey(b.x, b.y, b.z), { blockId });
  }

  const schematic: BloxdSchematic = {
    format: 'bloxd-schematic',
    version: data.version || '1.2.0',
    name: data.name || 'Imported World',
    author: data.author || 'Unknown',
    description: data.description || '',
    createdAt: data.createdAt || new Date().toISOString(),
    dimensions: data.dimensions || { width: 0, height: 0, depth: 0 },
    bounds: data.bounds || { minX: 0, minY: 0, minZ: 0, maxX: 0, maxY: 0, maxZ: 0 },
    origin: data.origin || { x: 0, y: 0, z: 0 },
    spawnPoint: data.spawnPoint || { x: 0, y: 1, z: 0 },
    gameMode: data.gameMode || 'Creative',
    environment: data.environment || {
      skyPreset: 'day',
      fogColor: '#a0c8f0',
      ambientLight: 0.6,
      shadows: true,
    },
    palette,
    blocks: data.blocks,
    folders: data.folders || [],
    scripts: data.scripts || [],
    metadata: data.metadata || {
      totalBlocks: data.blocks.length,
      generator: 'Bloxd Studio',
      tags: [],
    },
  };

  return { voxels, schematic };
}

/**
 * Generate in-game Bloxd console command representation or compact code string
 */
export function generateBloxdGameCode(schematic: BloxdSchematic): string {
  // Generate a compressed single-line command or paste payload
  const compactPayload = {
    fmt: 'bx',
    v: 1,
    name: schematic.name,
    pal: schematic.palette,
    blk: schematic.blocks.map((b) => [b.x, b.y, b.z, b.id]),
    sp: [schematic.spawnPoint.x, schematic.spawnPoint.y, schematic.spawnPoint.z],
  };

  const raw = JSON.stringify(compactPayload);
  // Base64 encoding for compact world sharing in game chat or settings
  try {
    const b64 = btoa(unescape(encodeURIComponent(raw)));
    return `/schematic load ${schematic.name.replace(/\s+/g, '_')} base64:${b64.slice(0, 40)}... [${schematic.blocks.length} blocks]`;
  } catch {
    return `/schematic load ${schematic.name.replace(/\s+/g, '_')}`;
  }
}
