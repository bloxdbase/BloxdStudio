import { PrefabItem } from '../types/bloxd';

export const BLOXD_PREFABS: PrefabItem[] = [
  {
    id: 'bloxd_meadow_spawn',
    name: 'Bloxd Meadow Spawn',
    category: 'Nature',
    author: 'BloxdStudio',
    description: 'A sunlit Bloxd.io starter world with grassy hills, maple & cherry trees, a sparkling pond, messy stone path, cozy cottage, and mini obby.',
    tags: ['bloxd', 'starter', 'meadow', 'nature', 'spawn'],
    dimensions: { width: 31, height: 11, depth: 31 },
    blockCount: 1150,
    voxels: generateBloxdStarterWorld(),
  },
  {
    id: 'medieval_watchtower',
    name: 'Medieval Watchtower',
    category: 'Architecture',
    author: 'BloxdArchitect',
    description: 'A 4-tier fortified stone brick tower with crenelated battlements, glass arrow slits, and a lookout beacon.',
    tags: ['castle', 'medieval', 'defense', 'tower'],
    dimensions: { width: 7, height: 16, depth: 7 },
    blockCount: 284,
    voxels: generateTower(),
  },
  {
    id: 'cozy_cottage',
    name: 'Cozy Timber Cottage',
    category: 'Architecture',
    author: 'BuilderSam',
    description: 'A charming rustic house featuring maple log beams, brick chimney, large glass windows, and a warm interior.',
    tags: ['house', 'rustic', 'cozy', 'cottage'],
    dimensions: { width: 9, height: 8, depth: 9 },
    blockCount: 310,
    voxels: generateCottage(),
  },
  {
    id: 'bloxd_obby_spiral',
    name: 'Bloxd Obby Parkour Spiral',
    category: 'Parkour',
    author: 'ParkourKing',
    description: 'Spiral parkour obstacle course with jump pads, slippery ice leaps, landing bounce pads, and checkpoint blocks.',
    tags: ['parkour', 'obby', 'challenge', 'jump'],
    dimensions: { width: 15, height: 18, depth: 15 },
    blockCount: 195,
    voxels: generateObby(),
  },
  {
    id: 'cyber_arena',
    name: 'Cyberpunk PVP Arena',
    category: 'PVP & Arena',
    author: 'NeonVolt',
    description: 'Futuristic battle arena lined with black concrete, cyan neon tracks, white neon beacons, and dual spawn bases.',
    tags: ['arena', 'cyberpunk', 'pvp', 'neon'],
    dimensions: { width: 17, height: 6, depth: 17 },
    blockCount: 340,
    voxels: generateArena(),
  },
  {
    id: 'floating_sky_island',
    name: 'Floating Sky Island',
    category: 'Nature',
    author: 'VoxelCrafter',
    description: 'Majestic fantasy floating island with grassy plateau, stylized maple tree, and cascading crystal water fountain.',
    tags: ['nature', 'island', 'tree', 'floating'],
    dimensions: { width: 13, height: 12, depth: 13 },
    blockCount: 260,
    voxels: generateSkyIsland(),
  },
];

// Helper generators
function generateTower(): Array<{ x: number; y: number; z: number; blockId: string }> {
  const blocks: Array<{ x: number; y: number; z: number; blockId: string }> = [];
  const r = 3;

  for (let y = 0; y <= 14; y++) {
    for (let x = -r; x <= r; x++) {
      for (let z = -r; z <= r; z++) {
        const isWall = Math.abs(x) === r || Math.abs(z) === r;
        const isCorner = Math.abs(x) === r && Math.abs(z) === r;

        if (y === 0 || y === 6 || y === 12) {
          blocks.push({ x, y, z, blockId: y === 0 ? 'messy_stone' : 'maple_planks' });
          continue;
        }

        if (isWall) {
          if ((y === 3 || y === 9) && (x === 0 || z === 0)) {
            blocks.push({ x, y, z, blockId: 'glass' });
          } else if (y === 14) {
            if ((Math.abs(x) + Math.abs(z)) % 2 === 0) {
              blocks.push({ x, y, z, blockId: 'stone_brick' });
            }
          } else if (y === 13) {
            blocks.push({ x, y, z, blockId: 'stone_brick' });
          } else {
            blocks.push({
              x,
              y,
              z,
              blockId: isCorner ? 'messy_stone' : 'stone_brick',
            });
          }
        }
      }
    }
  }

  blocks.push({ x: 0, y: 13, z: 0, blockId: 'dim_lamp_on' });
  return blocks;
}

function generateCottage(): Array<{ x: number; y: number; z: number; blockId: string }> {
  const blocks: Array<{ x: number; y: number; z: number; blockId: string }> = [];
  const w = 4;
  const d = 4;

  for (let x = -w; x <= w; x++) {
    for (let z = -d; z <= d; z++) {
      blocks.push({ x, y: 0, z, blockId: 'messy_stone' });
    }
  }

  for (let y = 1; y <= 4; y++) {
    for (let x = -w; x <= w; x++) {
      for (let z = -d; z <= d; z++) {
        const isWall = Math.abs(x) === w || Math.abs(z) === d;
        const isCorner = Math.abs(x) === w && Math.abs(z) === d;
        if (!isWall) continue;

        if (isCorner) {
          blocks.push({ x, y, z, blockId: 'maple_log' });
        } else if (z === -d && x === 0 && (y === 1 || y === 2)) {
          // Door gap (leave empty)
        } else if ((x === 0 && Math.abs(z) === d && y === 2) || (z === 0 && Math.abs(x) === w && y === 2)) {
          blocks.push({ x, y, z, blockId: 'glass' });
        } else {
          blocks.push({ x, y, z, blockId: 'maple_planks' });
        }
      }
    }
  }

  blocks.push({ x: 2, y: 1, z: 2, blockId: 'bookshelf' });
  blocks.push({ x: 2, y: 2, z: 2, blockId: 'bookshelf' });
  blocks.push({ x: -2, y: 1, z: 2, blockId: 'maple_planks' });
  blocks.push({ x: 0, y: 4, z: 0, blockId: 'dim_lamp_on' });

  for (let yOffset = 0; yOffset <= 3; yOffset++) {
    const rx = w - yOffset;
    const y = 5 + yOffset;
    for (let x = -rx; x <= rx; x++) {
      for (let z = -d - 1; z <= d + 1; z++) {
        if (Math.abs(x) === rx) {
          blocks.push({ x, y, z, blockId: 'cedar_planks' });
        } else if (yOffset === 3) {
          blocks.push({ x, y, z, blockId: 'cedar_planks' });
        }
      }
    }
  }

  for (let y = 1; y <= 8; y++) {
    blocks.push({ x: 3, y, z: -2, blockId: 'bricks' });
  }

  return blocks;
}

function generateObby(): Array<{ x: number; y: number; z: number; blockId: string }> {
  const blocks: Array<{ x: number; y: number; z: number; blockId: string }> = [];

  for (let x = -2; x <= 2; x++) {
    for (let z = -2; z <= 2; z++) {
      blocks.push({ x, y: 0, z, blockId: 'concrete_white' });
    }
  }
  blocks.push({ x: 0, y: 1, z: 0, blockId: 'checkpoint' });

  const steps = 18;
  const radius = 6;
  for (let i = 0; i < steps; i++) {
    const angle = (i / steps) * Math.PI * 3.5;
    const px = Math.round(Math.cos(angle) * radius);
    const pz = Math.round(Math.sin(angle) * radius);
    const py = i + 1;

    let bType = 'concrete_blue';
    if (i === 4) bType = 'landing_pad';
    if (i === 8) bType = 'ice';
    if (i === 11) bType = 'jump_pad';
    if (i === 12) bType = 'checkpoint';
    if (i === 15) bType = 'strong_jump_pad';

    blocks.push({ x: px, y: py, z: pz, blockId: bType });
    blocks.push({ x: px + 1, y: py, z: pz, blockId: bType });
  }

  const topY = steps + 2;
  for (let x = -2; x <= 2; x++) {
    for (let z = -2; z <= 2; z++) {
      blocks.push({ x, y: topY, z, blockId: 'gold_block' });
    }
  }
  blocks.push({ x: 0, y: topY + 1, z: 0, blockId: 'diamond_block' });
  blocks.push({ x: 0, y: topY + 2, z: 0, blockId: 'white_neon' });

  return blocks;
}

function generateArena(): Array<{ x: number; y: number; z: number; blockId: string }> {
  const blocks: Array<{ x: number; y: number; z: number; blockId: string }> = [];
  const r = 7;

  for (let x = -r; x <= r; x++) {
    for (let z = -r; z <= r; z++) {
      const isBorder = Math.abs(x) === r || Math.abs(z) === r;
      const isCross = x === 0 || z === 0;

      if (isBorder) {
        blocks.push({ x, y: 0, z, blockId: 'concrete_black' });
        blocks.push({ x, y: 1, z, blockId: 'neon_cyan' });
      } else if (isCross) {
        blocks.push({ x, y: 0, z, blockId: 'neon_magenta' });
      } else {
        blocks.push({
          x,
          y: 0,
          z,
          blockId: (x + z) % 2 === 0 ? 'concrete_black' : 'concrete_white',
        });
      }
    }
  }

  blocks.push({ x: 0, y: 1, z: -5, blockId: 'concrete_red' });
  blocks.push({ x: 0, y: 2, z: -5, blockId: 'jump_pad' });

  blocks.push({ x: 0, y: 1, z: 5, blockId: 'concrete_blue' });
  blocks.push({ x: 0, y: 2, z: 5, blockId: 'jump_pad' });

  blocks.push({ x: 0, y: 1, z: 0, blockId: 'obsidian' });
  blocks.push({ x: 0, y: 2, z: 0, blockId: 'moonstone_block' });
  blocks.push({ x: 0, y: 3, z: 0, blockId: 'white_neon' });

  return blocks;
}

function generateSkyIsland(): Array<{ x: number; y: number; z: number; blockId: string }> {
  const blocks: Array<{ x: number; y: number; z: number; blockId: string }> = [];
  const radius = 5;

  for (let x = -radius; x <= radius; x++) {
    for (let z = -radius; z <= radius; z++) {
      const dist = Math.sqrt(x * x + z * z);
      if (dist <= radius) {
        blocks.push({ x, y: 0, z, blockId: 'grass_block' });
        blocks.push({ x, y: -1, z, blockId: 'dirt' });

        const maxDepth = Math.round((radius - dist) * 1.5) + 2;
        for (let dy = 2; dy <= maxDepth; dy++) {
          blocks.push({
            x,
            y: -dy,
            z,
            blockId: dy === maxDepth ? 'bedrock' : 'stone',
          });
        }
      }
    }
  }

  // Maple Tree on island
  const treeX = -1;
  const treeZ = -1;
  for (let ty = 1; ty <= 4; ty++) {
    blocks.push({ x: treeX, y: ty, z: treeZ, blockId: 'maple_log' });
  }

  for (let lx = -2; lx <= 2; lx++) {
    for (let lz = -2; lz <= 2; lz++) {
      for (let ly = 4; ly <= 6; ly++) {
        if (Math.abs(lx) === 2 && Math.abs(lz) === 2 && ly === 6) continue;
        if (lx === 0 && lz === 0 && ly === 4) continue;
        blocks.push({
          x: treeX + lx,
          y: ly,
          z: treeZ + lz,
          blockId: 'cherry_leaves',
        });
      }
    }
  }

  blocks.push({ x: 2, y: 0, z: 2, blockId: 'water' });
  blocks.push({ x: 2, y: 1, z: 2, blockId: 'dim_lamp_on' });

  return blocks;
}

function generateBloxdStarterWorld(): Array<{ x: number; y: number; z: number; blockId: string }> {
  const map = new Map<string, string>();
  const set = (x: number, y: number, z: number, blockId: string) => {
    map.set(`${x},${y},${z}`, blockId);
  };
  const del = (x: number, y: number, z: number) => {
    map.delete(`${x},${y},${z}`);
  };

  for (let x = -14; x <= 14; x++) {
    for (let z = -14; z <= 14; z++) {
      const dist = Math.hypot(x, z);
      if (dist > 14.5) continue;

      const pondDist = Math.hypot(x + 7, z - 6);
      if (pondDist < 3.4) {
        set(x, -1, z, 'sand');
        set(x, 0, z, 'water');
        continue;
      }

      if (pondDist < 4.5 && dist < 13) {
        set(x, 0, z, 'sand');
        continue;
      }

      const hillBackRight = Math.hypot(x - 9, z + 9);
      const hillBackLeft = Math.hypot(x + 10, z + 8);
      if (hillBackRight < 5.5) {
        set(x, 0, z, 'dirt');
        set(x, 1, z, 'grass_block');
        if (hillBackRight < 3.2) {
          set(x, 1, z, 'dirt');
          set(x, 2, z, 'grass_block');
        }
      } else if (hillBackLeft < 4.6) {
        set(x, 0, z, 'dirt');
        set(x, 1, z, 'grass_block');
      } else {
        set(x, 0, z, 'grass_block');
      }
    }
  }

  for (let x = -2; x <= 2; x++) {
    for (let z = -2; z <= 2; z++) {
      const isCorner = Math.abs(x) === 2 && Math.abs(z) === 2;
      set(x, 0, z, isCorner ? 'stone_brick' : 'messy_stone');
    }
  }
  for (let z = -7; z <= -3; z++) {
    set(0, 0, z, z % 2 === 0 ? 'messy_stone' : 'stone_brick');
    set(1, 0, z, 'messy_stone');
  }
  for (let x = -3; x <= -1; x++) {
    set(x, 0, 1, 'messy_stone');
    set(x, 0, 2, x % 2 === 0 ? 'stone_brick' : 'messy_stone');
  }
  for (let x = 3; x <= 7; x++) {
    set(x, 0, 0, 'messy_stone');
  }

  const lamps: Array<[number, number]> = [
    [-2, -2],
    [2, -2],
  ];
  for (const [lx, lz] of lamps) {
    set(lx, 1, lz, 'maple_log');
    set(lx, 2, lz, 'maple_log');
    set(lx, 3, lz, 'dim_lamp_on');
  }

  const cxMin = -3;
  const cxMax = 4;
  const czMin = -12;
  const czMax = -7;
  for (let x = cxMin; x <= cxMax; x++) {
    for (let z = czMin; z <= czMax; z++) {
      set(x, 0, z, 'messy_stone');
      set(x, 1, z, 'maple_planks');
    }
  }
  for (let y = 2; y <= 4; y++) {
    for (let x = cxMin; x <= cxMax; x++) {
      for (let z = czMin; z <= czMax; z++) {
        const isWall = x === cxMin || x === cxMax || z === czMin || z === czMax;
        if (!isWall) {
          del(x, y, z);
          continue;
        }
        const isCorner = (x === cxMin || x === cxMax) && (z === czMin || z === czMax);
        const isDoor = z === czMax && (x === 0 || x === 1) && (y === 2 || y === 3);
        const isWindow =
          y === 3 &&
          ((z === czMax && (x === -1 || x === 2)) ||
            (z === czMin && (x === 0 || x === 1)) ||
            ((x === cxMin || x === cxMax) && z === -9));

        if (isDoor) {
          del(x, y, z);
        } else if (isCorner) {
          set(x, y, z, 'maple_log');
        } else if (isWindow) {
          set(x, y, z, 'glass');
        } else {
          set(x, y, z, 'aspen_planks');
        }
      }
    }
  }
  // Pitched warm cedar roof with overhang
  for (let step = 0; step <= 3; step++) {
    const z1 = czMin - 1 + step;
    const z2 = czMax + 1 - step;
    const y = 4 + step;
    for (let x = cxMin - 1; x <= cxMax + 1; x++) {
      set(x, y, z1, 'cedar_planks');
      set(x, y, z2, 'cedar_planks');
    }
    if (z1 + 1 === z2 || z1 >= z2) break;
  }
  set(0, 4, -10, 'dim_lamp_on');
  set(-2, 2, -11, 'bookshelf');
  set(3, 2, -11, 'bookshelf');

  const placeTree = (tx: number, baseY: number, tz: number, height: number, leafId: string) => {
    for (let y = 1; y <= height; y++) {
      set(tx, baseY + y, tz, 'maple_log');
    }
    const top = baseY + height;
    for (let dx = -2; dx <= 2; dx++) {
      for (let dz = -2; dz <= 2; dz++) {
        for (let dy = -1; dy <= 1; dy++) {
          const edge = Math.abs(dx) === 2 && Math.abs(dz) === 2;
          if (edge && dy >= 0) continue;
          if (dx === 0 && dz === 0 && dy <= 0) continue;
          if (dy === 1 && (Math.abs(dx) === 2 || Math.abs(dz) === 2)) continue;
          set(tx + dx, top + dy, tz + dz, leafId);
        }
      }
    }
  };

  placeTree(-9, 1, -8, 4, 'maple_leaves');
  placeTree(9, 2, -9, 4, 'maple_leaves');
  placeTree(-10, 0, 1, 3, 'maple_leaves');
  placeTree(8, 0, 7, 4, 'cherry_leaves');
  placeTree(-2, 0, 10, 3, 'maple_leaves');

  set(8, 0, 0, 'checkpoint');
  set(10, 0, 0, 'jump_pad');
  set(10, 2, 3, 'stone_brick');
  set(10, 3, 5, 'stone_brick');
  set(10, 4, 7, 'gold_block');

  const result: Array<{ x: number; y: number; z: number; blockId: string }> = [];
  for (const [key, blockId] of map.entries()) {
    const [x, y, z] = key.split(',').map(Number);
    result.push({ x, y, z, blockId });
  }
  return result;
}
