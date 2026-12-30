import { BLOXD_PREFABS } from '../data/prefabs';
import { BLOCK_MAP } from '../data/blockDefinitions';
import type { AssistantVoxelAction } from './assistantHelpers';

export interface BlueprintStep {
  kind:
    | 'prefab'
    | 'fill'
    | 'walls'
    | 'hollow_box'
    | 'floor'
    | 'pillar'
    | 'tree'
    | 'house'
    | 'pond'
    | 'arch';
  prefabId?: string;
  x1?: number;
  y1?: number;
  z1?: number;
  x2?: number;
  y2?: number;
  z2?: number;
  x?: number;
  y?: number;
  z?: number;
  height?: number;
  radius?: number;
  width?: number;
  depth?: number;
  blockId?: string;
  secondaryBlockId?: string;
  leafBlockId?: string;
}

export const AVAILABLE_BLUEPRINT_PREFABS = BLOXD_PREFABS.map((p) => ({
  id: p.id,
  name: p.name,
  description: p.description,
}));

const MAX_BLUEPRINT_ACTIONS = 2000;

function validBlock(id: string | undefined, fallback: string): string {
  return id && BLOCK_MAP.has(id) ? id : fallback;
}

/**
 * Expands high-level AI world blueprints (prefabs + architectural primitives)
 * into clean deduplicated voxel actions ready to apply to Place1.
 */
export function expandBlueprintSteps(steps: BlueprintStep[]): AssistantVoxelAction[] {
  const map = new Map<string, AssistantVoxelAction>();

  const put = (x: number, y: number, z: number, blockId: string) => {
    if (map.size >= MAX_BLUEPRINT_ACTIONS) return;
    const rx = Math.round(x);
    const ry = Math.round(y);
    const rz = Math.round(z);
    const key = `${rx},${ry},${rz}`;
    if (blockId === 'air') {
      map.set(key, { type: 'remove', x: rx, y: ry, z: rz });
    } else {
      map.set(key, { type: 'add', x: rx, y: ry, z: rz, blockId });
    }
  };

  for (const step of steps) {
    if (!step || typeof step !== 'object') continue;
    const ox = Number(step.x ?? 0);
    const oy = Number(step.y ?? 0);
    const oz = Number(step.z ?? 0);

    if (step.kind === 'prefab' && step.prefabId) {
      const prefab = BLOXD_PREFABS.find(
        (p) => p.id === step.prefabId || p.name.toLowerCase() === step.prefabId!.toLowerCase()
      );
      if (prefab) {
        for (const v of prefab.voxels) {
          put(v.x + ox, v.y + oy, v.z + oz, validBlock(v.blockId, 'stone_brick'));
        }
      }
      continue;
    }

    if (step.kind === 'fill' || step.kind === 'floor') {
      const x1 = Math.round(Number(step.x1 ?? ox));
      const z1 = Math.round(Number(step.z1 ?? oz));
      const x2 = Math.round(Number(step.x2 ?? x1 + (step.width ?? 4) - 1));
      const z2 = Math.round(Number(step.z2 ?? z1 + (step.depth ?? 4) - 1));
      const y1 = Math.round(Number(step.y1 ?? oy));
      const y2 = step.kind === 'floor' ? y1 : Math.round(Number(step.y2 ?? y1));
      const block = validBlock(step.blockId, 'grass_block');
      for (let x = Math.min(x1, x2); x <= Math.max(x1, x2); x++) {
        for (let y = Math.min(y1, y2); y <= Math.max(y1, y2); y++) {
          for (let z = Math.min(z1, z2); z <= Math.max(z1, z2); z++) {
            put(x, y, z, block);
          }
        }
      }
      continue;
    }

    if (step.kind === 'walls' || step.kind === 'hollow_box') {
      const x1 = Math.round(Number(step.x1 ?? ox));
      const y1 = Math.round(Number(step.y1 ?? oy));
      const z1 = Math.round(Number(step.z1 ?? oz));
      const x2 = Math.round(Number(step.x2 ?? x1 + (step.width ?? 5) - 1));
      const y2 = Math.round(Number(step.y2 ?? y1 + (step.height ?? 4) - 1));
      const z2 = Math.round(Number(step.z2 ?? z1 + (step.depth ?? 5) - 1));
      const block = validBlock(step.blockId, 'stone_brick');
      const minX = Math.min(x1, x2);
      const maxX = Math.max(x1, x2);
      const minY = Math.min(y1, y2);
      const maxY = Math.max(y1, y2);
      const minZ = Math.min(z1, z2);
      const maxZ = Math.max(z1, z2);
      for (let x = minX; x <= maxX; x++) {
        for (let y = minY; y <= maxY; y++) {
          for (let z = minZ; z <= maxZ; z++) {
            const onWall = x === minX || x === maxX || z === minZ || z === maxZ;
            const onCap = step.kind === 'hollow_box' && (y === minY || y === maxY);
            if (onWall || onCap) put(x, y, z, block);
          }
        }
      }
      continue;
    }

    if (step.kind === 'pillar') {
      const h = Math.max(1, Math.min(32, Math.round(Number(step.height ?? 5))));
      const block = validBlock(step.blockId, 'maple_log');
      for (let i = 0; i < h; i++) put(ox, oy + i, oz, block);
      continue;
    }

    if (step.kind === 'tree') {
      const h = Math.max(3, Math.min(10, Math.round(Number(step.height ?? 5))));
      const trunk = validBlock(step.blockId, 'maple_log');
      const leaf = validBlock(step.leafBlockId || step.secondaryBlockId, 'maple_leaves');
      for (let y = 0; y < h; y++) put(ox, oy + y, oz, trunk);
      for (let dx = -2; dx <= 2; dx++) {
        for (let dz = -2; dz <= 2; dz++) {
          for (let dy = -1; dy <= 1; dy++) {
            const dist = Math.abs(dx) + Math.abs(dz) + Math.abs(dy);
            if (dist <= 3) put(ox + dx, oy + h - 1 + dy, oz + dz, leaf);
          }
        }
      }
      put(ox, oy + h + 1, oz, leaf);
      continue;
    }

    if (step.kind === 'house') {
      const w = Math.max(5, Math.min(11, Math.round(Number(step.width ?? 7))));
      const d = Math.max(5, Math.min(11, Math.round(Number(step.depth ?? 6))));
      const h = Math.max(3, Math.min(7, Math.round(Number(step.height ?? 4))));
      const wall = validBlock(step.blockId, 'maple_planks');
      const roof = validBlock(step.secondaryBlockId, 'cedar_planks');
      const hw = Math.floor(w / 2);
      const hd = Math.floor(d / 2);
      for (let x = ox - hw; x <= ox + hw; x++) {
        for (let z = oz - hd; z <= oz + hd; z++) {
          put(x, oy, z, 'messy_stone');
          const isEdge = x === ox - hw || x === ox + hw || z === oz - hd || z === oz + hd;
          for (let y = 1; y <= h; y++) {
            if (isEdge) {
              const isCorner = (x === ox - hw || x === ox + hw) && (z === oz - hd || z === oz + hd);
              if (isCorner) put(x, oy + y, z, 'maple_log');
              else if (y === 2 && (Math.abs(x - ox) === 0 || Math.abs(z - oz) === 0) && z !== oz + hd) {
                put(x, oy + y, z, 'glass');
              } else {
                put(x, oy + y, z, wall);
              }
            }
          }
          put(x, oy + h + 1, z, roof);
        }
      }
      // Front door opening
      put(ox, oy + 1, oz + hd, 'air');
      put(ox, oy + 2, oz + hd, 'air');
      put(ox, oy + h, oz + hd - 1, 'dim_lamp_on');
      continue;
    }

    if (step.kind === 'pond') {
      const r = Math.max(2, Math.min(6, Math.round(Number(step.radius ?? 3))));
      for (let dx = -r; dx <= r; dx++) {
        for (let dz = -r; dz <= r; dz++) {
          const dist = Math.hypot(dx, dz);
          if (dist <= r - 0.5) put(ox + dx, oy, oz + dz, 'water');
          else if (dist <= r + 0.6) put(ox + dx, oy, oz + dz, 'sand');
        }
      }
      continue;
    }

    if (step.kind === 'arch') {
      const w = Math.max(3, Math.min(11, Math.round(Number(step.width ?? 5))));
      const h = Math.max(3, Math.min(10, Math.round(Number(step.height ?? 5))));
      const block = validBlock(step.blockId, 'stone_brick');
      const hw = Math.floor(w / 2);
      for (let y = 0; y < h; y++) {
        put(ox - hw, oy + y, oz, block);
        put(ox + hw, oy + y, oz, block);
      }
      for (let x = ox - hw; x <= ox + hw; x++) {
        put(x, oy + h, oz, block);
      }
    }
  }

  return Array.from(map.values());
}
