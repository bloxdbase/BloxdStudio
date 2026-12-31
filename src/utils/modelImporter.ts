import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js';
import { STLLoader } from 'three/examples/jsm/loaders/STLLoader.js';
import { PLYLoader } from 'three/examples/jsm/loaders/PLYLoader.js';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';
import { BLOXD_BLOCKS } from '../data/blockDefinitions';
import { VoxelMap } from '../types/bloxd';
import { makeCoordKey, parseCoordKey } from './schematicUtils';

export const SUPPORTED_MODEL_EXTENSIONS = [
  'glb',
  'gltf',
  'obj',
  'stl',
  'ply',
  'fbx',
  'rblx',
  'rbxlx',
  'rbxl',
] as const;

export const MAX_VOXEL_BUDGET = 40000;

export interface ModelConvertOptions {
  /** Largest bounding axis in Bloxd.io blocks (8–64). */
  maxDimension: number;
  /** Fill strictly enclosed interior space with solid blocks. */
  fillInterior: boolean;
  /** Allow glowing/precious ore blocks when matching colors. */
  allowSpecialBlocks?: boolean;
}

export interface ConvertedModelResult {
  name: string;
  formatLabel: string;
  voxels: VoxelMap;
  dimensions: { width: number; height: number; depth: number };
  topBlocks: Array<{ blockId: string; count: number }>;
  triangleCount: number;
  hasTextures: boolean;
}

export interface LoadedExternalModel {
  name: string;
  formatLabel: string;
  triangleCount: number;
  hasTextures: boolean;
  convert: (options: ModelConvertOptions) => ConvertedModelResult;
  dispose: () => void;
}

interface PaletteRgb {
  id: string;
  r: number; // sRGB 0..255
  g: number;
  b: number;
  isSpecial: boolean;
}

function hexToSrgbBytes(hex: string): [number, number, number] {
  const clean = hex.replace('#', '').trim();
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return [140, 140, 140];
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

const EXCLUDED_BLOCK_IDS = new Set([
  'water',
  'lava',
  'bookshelf',
  'grass_block',
  'aspen_log',
]);

const BLOCK_PALETTE_SRGB: PaletteRgb[] = BLOXD_BLOCKS.filter(
  (b) => !b.transparent && b.category !== 'interactive' && !EXCLUDED_BLOCK_IDS.has(b.id)
).map((b) => {
  const [r, g, bVal] = hexToSrgbBytes(b.color);
  const isSpecial = b.category === 'ores' || Boolean(b.emissive);
  return { id: b.id, r, g, b: bVal, isSpecial };
});

function findClosestBlockId(r: number, g: number, b: number, allowSpecialBlocks: boolean): string {
  let bestId = 'stone';
  let bestDist = Infinity;

  for (const entry of BLOCK_PALETTE_SRGB) {
    if (!allowSpecialBlocks && entry.isSpecial && entry.id !== 'obsidian') continue;
    // Redmean perceptual color distance (great for sRGB block matching)
    const rMean = (r + entry.r) * 0.5;
    const dr = r - entry.r;
    const dg = g - entry.g;
    const db = b - entry.b;
    const dist =
      (2 + rMean / 256) * dr * dr +
      4 * dg * dg +
      (2 + (255 - rMean) / 256) * db * db;
    if (dist < bestDist) {
      bestDist = dist;
      bestId = entry.id;
    }
  }
  return bestId;
}

function linearToSrgbByte(c: number): number {
  const clamped = Math.max(0, Math.min(1, c));
  const srgb =
    clamped <= 0.0031308
      ? clamped * 12.92
      : 1.055 * Math.pow(clamped, 1 / 2.4) - 0.055;
  return Math.round(Math.max(0, Math.min(1, srgb)) * 255);
}

interface CachedTextureData {
  data: Uint8ClampedArray;
  width: number;
  height: number;
  flipY: boolean;
  wrapRepeat: boolean;
}

function extractTexturePixels(
  texture: THREE.Texture | null | undefined,
  cache: Map<string, CachedTextureData | null>
): CachedTextureData | null {
  if (!texture || !texture.image) return null;
  if (cache.has(texture.uuid)) return cache.get(texture.uuid) || null;

  const img = texture.image as any;
  const srcW = Number(img.width || img.naturalWidth || 0);
  const srcH = Number(img.height || img.naturalHeight || 0);
  if (srcW <= 0 || srcH <= 0) {
    cache.set(texture.uuid, null);
    return null;
  }

  const maxSide = 256;
  const scale = Math.min(1, maxSide / Math.max(srcW, srcH));
  const width = Math.max(1, Math.round(srcW * scale));
  const height = Math.max(1, Math.round(srcH * scale));

  try {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) {
      cache.set(texture.uuid, null);
      return null;
    }
    ctx.drawImage(img, 0, 0, width, height);
    const imgData = ctx.getImageData(0, 0, width, height);
    const entry: CachedTextureData = {
      data: imgData.data,
      width,
      height,
      flipY: texture.flipY !== false,
      wrapRepeat:
        texture.wrapS === THREE.RepeatWrapping || texture.wrapT === THREE.RepeatWrapping,
    };
    cache.set(texture.uuid, entry);
    return entry;
  } catch {
    cache.set(texture.uuid, null);
    return null;
  }
}

function sampleTextureSrgb(
  tex: CachedTextureData,
  u: number,
  v: number
): [number, number, number] {
  const wrapCoord = (val: number) => {
    if (tex.wrapRepeat) {
      const m = val % 1;
      return m < 0 ? m + 1 : m;
    }
    return Math.max(0, Math.min(1, val));
  };
  const uu = wrapCoord(u);
  const vv = wrapCoord(tex.flipY ? 1 - v : v);
  const px = Math.min(tex.width - 1, Math.floor(uu * tex.width));
  const py = Math.min(tex.height - 1, Math.floor(vv * tex.height));
  const offset = (py * tex.width + px) * 4;
  return [tex.data[offset], tex.data[offset + 1], tex.data[offset + 2]];
}

interface MaterialSampleInfo {
  tintR: number; // 0..1 multiplier in sRGB space
  tintG: number;
  tintB: number;
  baseSrgbR: number;
  baseSrgbG: number;
  baseSrgbB: number;
  texture: CachedTextureData | null;
}

function readMaterialInfo(
  mat: THREE.Material | undefined,
  texCache: Map<string, CachedTextureData | null>,
  fallbackRgb: [number, number, number]
): MaterialSampleInfo {
  let baseR = fallbackRgb[0];
  let baseG = fallbackRgb[1];
  let baseB = fallbackRgb[2];
  let tintR = 1;
  let tintG = 1;
  let tintB = 1;
  let texture: CachedTextureData | null = null;

  if (mat && 'map' in mat && (mat as any).map instanceof THREE.Texture) {
    texture = extractTexturePixels((mat as any).map, texCache);
  }

  if (mat && 'color' in mat && (mat as any).color instanceof THREE.Color) {
    const col = (mat as any).color as THREE.Color;
    baseR = linearToSrgbByte(col.r);
    baseG = linearToSrgbByte(col.g);
    baseB = linearToSrgbByte(col.b);
    tintR = baseR / 255;
    tintG = baseG / 255;
    tintB = baseB / 255;
  }

  return { tintR, tintG, tintB, baseSrgbR: baseR, baseSrgbG: baseG, baseSrgbB: baseB, texture };
}

function computeModelMeta(root: THREE.Object3D): { triangleCount: number; hasTextures: boolean } {
  let triangleCount = 0;
  let hasTextures = false;

  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh) || !obj.geometry) return;
    const geom = obj.geometry as THREE.BufferGeometry;
    const pos = geom.getAttribute('position');
    if (pos) {
      const idx = geom.getIndex();
      triangleCount += idx ? Math.floor(idx.count / 3) : Math.floor(pos.count / 3);
    }
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (const m of mats) {
      if (m && 'map' in m && (m as any).map?.image) {
        hasTextures = true;
      }
    }
  });

  return { triangleCount, hasTextures };
}

function computeVoxelStats(voxels: VoxelMap): {
  dimensions: { width: number; height: number; depth: number };
  topBlocks: Array<{ blockId: string; count: number }>;
} {
  if (voxels.size === 0) {
    return {
      dimensions: { width: 0, height: 0, depth: 0 },
      topBlocks: [],
    };
  }
  let minX = Infinity,
    minY = Infinity,
    minZ = Infinity;
  let maxX = -Infinity,
    maxY = -Infinity,
    maxZ = -Infinity;
  const counts = new Map<string, number>();

  for (const [key, data] of voxels) {
    const { x, y, z } = parseCoordKey(key);
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (z < minZ) minZ = z;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
    if (z > maxZ) maxZ = z;
    counts.set(data.blockId, (counts.get(data.blockId) || 0) + 1);
  }

  const topBlocks = Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
    .map(([blockId, count]) => ({ blockId, count }));

  return {
    dimensions: {
      width: maxX - minX + 1,
      height: maxY - minY + 1,
      depth: maxZ - minZ + 1,
    },
    topBlocks,
  };
}

/**
 * Fills strictly enclosed interior cells inside the voxel shell using exterior 3D BFS flood-fill.
 */
function fillEnclosedInterior(voxels: VoxelMap) {
  if (voxels.size < 6) return;
  let minX = Infinity,
    minY = Infinity,
    minZ = Infinity;
  let maxX = -Infinity,
    maxY = -Infinity,
    maxZ = -Infinity;

  for (const key of voxels.keys()) {
    const { x, y, z } = parseCoordKey(key);
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (z < minZ) minZ = z;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
    if (z > maxZ) maxZ = z;
  }

  // Pad bounding box by 1 voxel on every side so exterior always connects
  const loX = minX - 1;
  const hiX = maxX + 1;
  const loY = minY - 1;
  const hiY = maxY + 1;
  const loZ = minZ - 1;
  const hiZ = maxZ + 1;

  const w = hiX - loX + 1;
  const h = hiY - loY + 1;
  const d = hiZ - loZ + 1;
  const total = w * h * d;
  if (total > 350_000) return; // safety guard for huge sparse worlds

  const idxOf = (x: number, y: number, z: number) =>
    (x - loX) + w * ((y - loY) + h * (z - loZ));

  // 0 = unknown empty, 1 = solid shell, 2 = outside air
  const grid = new Uint8Array(total);
  for (const key of voxels.keys()) {
    const { x, y, z } = parseCoordKey(key);
    grid[idxOf(x, y, z)] = 1;
  }

  const queue = new Int32Array(total);
  let head = 0;
  let tail = 0;
  const push = (x: number, y: number, z: number) => {
    const id = idxOf(x, y, z);
    if (grid[id] !== 0) return;
    grid[id] = 2;
    queue[tail++] = id;
  };

  push(loX, loY, loZ);
  while (head < tail) {
    const cur = queue[head++];
    const x = (cur % w) + loX;
    const rem = Math.floor(cur / w);
    const y = (rem % h) + loY;
    const z = Math.floor(rem / h) + loZ;

    if (x > loX) push(x - 1, y, z);
    if (x < hiX) push(x + 1, y, z);
    if (y > loY) push(x, y - 1, z);
    if (y < hiY) push(x, y + 1, z);
    if (z > loZ) push(x, y, z - 1);
    if (z < hiZ) push(x, y, z + 1);
  }

  // Pick most common surface block as fill fallback
  const counts = new Map<string, number>();
  for (const v of voxels.values()) {
    counts.set(v.blockId, (counts.get(v.blockId) || 0) + 1);
  }
  let fillBlock = 'stone';
  let maxCount = 0;
  for (const [id, c] of counts) {
    if (c > maxCount) {
      maxCount = c;
      fillBlock = id;
    }
  }

  for (let z = minZ; z <= maxZ; z++) {
    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        if (voxels.size >= MAX_VOXEL_BUDGET) return;
        const id = idxOf(x, y, z);
        if (grid[id] === 0) {
          voxels.set(makeCoordKey(x, y, z), { blockId: fillBlock });
        }
      }
    }
  }
}

function voxelizeObjectTree(
  root: THREE.Object3D,
  name: string,
  formatLabel: string,
  options: ModelConvertOptions,
  texCache: Map<string, CachedTextureData | null>,
  defaultRgb: [number, number, number] = [156, 163, 175]
): ConvertedModelResult {
  const maxDim = Math.max(8, Math.min(64, Math.round(options.maxDimension || 32)));
  const allowSpecial = Boolean(options.allowSpecialBlocks);

  root.updateMatrixWorld(true);
  const bbox = new THREE.Box3().setFromObject(root);
  const meta = computeModelMeta(root);
  if (bbox.isEmpty()) {
    return {
      name,
      formatLabel,
      voxels: new Map(),
      dimensions: { width: 0, height: 0, depth: 0 },
      topBlocks: [],
      triangleCount: 0,
      hasTextures: false,
    };
  }

  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  bbox.getSize(size);
  bbox.getCenter(center);

  const maxAxis = Math.max(size.x, size.y, size.z, 0.0001);
  const scale = maxDim / maxAxis;

  // Accumulate sRGB sums per voxel so textured models average smoothly to crisp block colors
  const accum = new Map<string, [number, number, number, number]>();

  const vA = new THREE.Vector3();
  const vB = new THREE.Vector3();
  const vC = new THREE.Vector3();
  const uvA = new THREE.Vector2();
  const uvB = new THREE.Vector2();
  const uvC = new THREE.Vector2();
  const cA = new THREE.Color();
  const cB = new THREE.Color();
  const cC = new THREE.Color();
  const p = new THREE.Vector3();

  const addSample = (worldPoint: THREE.Vector3, r: number, g: number, b: number) => {
    const x = Math.round((worldPoint.x - center.x) * scale);
    const y = Math.round((worldPoint.y - bbox.min.y) * scale) + 1;
    const z = Math.round((worldPoint.z - center.z) * scale);
    const key = makeCoordKey(x, y, z);
    const existing = accum.get(key);
    if (existing) {
      existing[0] += r;
      existing[1] += g;
      existing[2] += b;
      existing[3] += 1;
    } else if (accum.size < MAX_VOXEL_BUDGET) {
      accum.set(key, [r, g, b, 1]);
    }
  };

  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh) || !obj.geometry) return;
    const geom = obj.geometry as THREE.BufferGeometry;
    const posAttr = geom.getAttribute('position');
    if (!posAttr) return;

    const uvAttr = geom.getAttribute('uv');
    const colorAttr = geom.getAttribute('color');
    const index = geom.getIndex();
    const matWorld = obj.matrixWorld;

    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    const matInfos = mats.map((m) => readMaterialInfo(m, texCache, defaultRgb));
    const triCount = index ? Math.floor(index.count / 3) : Math.floor(posAttr.count / 3);
    const groups = geom.groups && geom.groups.length > 0 && matInfos.length > 1 ? geom.groups : null;

    const stride = triCount > 60_000 ? Math.ceil(triCount / 60_000) : 1;

    const rasterizeTriangle = (triIdx: number, info: MaterialSampleInfo) => {
      const i0 = index ? index.getX(triIdx * 3) : triIdx * 3;
      const i1 = index ? index.getX(triIdx * 3 + 1) : triIdx * 3 + 1;
      const i2 = index ? index.getX(triIdx * 3 + 2) : triIdx * 3 + 2;

      vA.fromBufferAttribute(posAttr, i0).applyMatrix4(matWorld);
      vB.fromBufferAttribute(posAttr, i1).applyMatrix4(matWorld);
      vC.fromBufferAttribute(posAttr, i2).applyMatrix4(matWorld);

      const hasUv = Boolean(uvAttr && info.texture);
      if (hasUv && uvAttr) {
        uvA.set(uvAttr.getX(i0), uvAttr.getY(i0));
        uvB.set(uvAttr.getX(i1), uvAttr.getY(i1));
        uvC.set(uvAttr.getX(i2), uvAttr.getY(i2));
      }

      if (colorAttr) {
        cA.setRGB(colorAttr.getX(i0), colorAttr.getY(i0), colorAttr.getZ(i0));
        cB.setRGB(colorAttr.getX(i1), colorAttr.getY(i1), colorAttr.getZ(i1));
        cC.setRGB(colorAttr.getX(i2), colorAttr.getY(i2), colorAttr.getZ(i2));
      }

      const eAB = vA.distanceTo(vB) * scale;
      const eBC = vB.distanceTo(vC) * scale;
      const eCA = vC.distanceTo(vA) * scale;
      const maxEdge = Math.max(eAB, eBC, eCA);
      const steps = Math.max(1, Math.min(24, Math.ceil(maxEdge / 0.55)));

      for (let u = 0; u <= steps; u++) {
        for (let v = 0; v <= steps - u; v++) {
          const fu = u / steps;
          const fv = v / steps;
          const fw = 1 - fu - fv;
          p.set(
            vA.x * fw + vB.x * fu + vC.x * fv,
            vA.y * fw + vB.y * fu + vC.y * fv,
            vA.z * fw + vB.z * fu + vC.z * fv
          );

          let r = info.baseSrgbR;
          let g = info.baseSrgbG;
          let b = info.baseSrgbB;

          if (hasUv && info.texture) {
            const tu = uvA.x * fw + uvB.x * fu + uvC.x * fv;
            const tv = uvA.y * fw + uvB.y * fu + uvC.y * fv;
            const [tr, tg, tb] = sampleTextureSrgb(info.texture, tu, tv);
            r = tr * info.tintR;
            g = tg * info.tintG;
            b = tb * info.tintB;
          } else if (colorAttr) {
            const lr = cA.r * fw + cB.r * fu + cC.r * fv;
            const lg = cA.g * fw + cB.g * fu + cC.g * fv;
            const lb = cA.b * fw + cB.b * fu + cC.b * fv;
            r = linearToSrgbByte(lr);
            g = linearToSrgbByte(lg);
            b = linearToSrgbByte(lb);
          }

          addSample(p, r, g, b);
        }
      }
    };

    if (groups) {
      for (const grp of groups) {
        const startTri = Math.floor(grp.start / 3);
        const endTri = Math.min(triCount, Math.floor((grp.start + grp.count) / 3));
        const info = matInfos[grp.materialIndex ?? 0] || matInfos[0];
        for (let t = startTri; t < endTri; t += stride) {
          rasterizeTriangle(t, info);
        }
      }
    } else {
      const info = matInfos[0] || readMaterialInfo(undefined, texCache, defaultRgb);
      for (let t = 0; t < triCount; t += stride) {
        rasterizeTriangle(t, info);
      }
    }
  });

  const voxels: VoxelMap = new Map();
  for (const [key, [sr, sg, sb, count]] of accum) {
    const r = sr / count;
    const g = sg / count;
    const b = sb / count;
    voxels.set(key, { blockId: findClosestBlockId(r, g, b, allowSpecial) });
  }

  if (options.fillInterior) {
    fillEnclosedInterior(voxels);
  }

  const stats = computeVoxelStats(voxels);
  return {
    name,
    formatLabel,
    voxels,
    dimensions: stats.dimensions,
    topBlocks: stats.topBlocks,
    triangleCount: meta.triangleCount,
    hasTextures: meta.hasTextures,
  };
}

function disposeObjectTree(root: THREE.Object3D) {
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.geometry?.dispose();
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) {
        if (m && 'map' in m && (m as any).map?.dispose) {
          (m as any).map.dispose();
        }
        m?.dispose?.();
      }
    }
  });
}

function parseRobloxColorSrgb(itemEl: Element): [number, number, number] {
  const uintEl = itemEl.querySelector(':scope > Properties > Color3uint8[name="Color3uint8"]');
  if (uintEl && uintEl.textContent) {
    const val = Number(uintEl.textContent.trim()) >>> 0;
    return [(val >> 16) & 0xff, (val >> 8) & 0xff, val & 0xff];
  }
  const colorEl = itemEl.querySelector(':scope > Properties > Color3[name="Color"]');
  if (colorEl) {
    const r = Math.round(Number(colorEl.querySelector('R')?.textContent ?? 0.6) * 255);
    const g = Math.round(Number(colorEl.querySelector('G')?.textContent ?? 0.6) * 255);
    const b = Math.round(Number(colorEl.querySelector('B')?.textContent ?? 0.6) * 255);
    return [r, g, b];
  }
  return [156, 163, 175];
}

interface ParsedRobloxPart {
  cx: number;
  cy: number;
  cz: number;
  sx: number;
  sy: number;
  sz: number;
  rgb: [number, number, number];
  isSpawn: boolean;
}

function parseRobloxXmlPartList(xmlText: string): ParsedRobloxPart[] {
  const parser = new DOMParser();
  const doc = parser.parseFromString(xmlText, 'application/xml');
  if (doc.querySelector('parsererror')) {
    throw new Error('Could not parse Roblox XML file. Ensure it is a valid .rbxlx / XML .rblx file.');
  }

  const parts = Array.from(
    doc.querySelectorAll(
      'Item[class="Part"], Item[class="WedgePart"], Item[class="SpawnLocation"], Item[class="MeshPart"], Item[class="CornerWedgePart"]'
    )
  );
  if (parts.length === 0) {
    throw new Error('No Part elements found inside the Roblox file.');
  }

  const list: ParsedRobloxPart[] = [];
  for (const item of parts) {
    const props = item.querySelector(':scope > Properties');
    if (!props) continue;

    const cframeEl = props.querySelector('CoordinateFrame[name="CFrame"]');
    const sizeEl = props.querySelector('Vector3[name="size"], Vector3[name="Size"]');

    const cx = Number(cframeEl?.querySelector('X')?.textContent ?? 0);
    const cy = Number(cframeEl?.querySelector('Y')?.textContent ?? 0);
    const cz = Number(cframeEl?.querySelector('Z')?.textContent ?? 0);

    const sx = Math.max(0.5, Number(sizeEl?.querySelector('X')?.textContent ?? 4));
    const sy = Math.max(0.5, Number(sizeEl?.querySelector('Y')?.textContent ?? 1));
    const sz = Math.max(0.5, Number(sizeEl?.querySelector('Z')?.textContent ?? 4));

    list.push({
      cx,
      cy,
      cz,
      sx,
      sy,
      sz,
      rgb: parseRobloxColorSrgb(item),
      isSpawn: item.getAttribute('class') === 'SpawnLocation',
    });
  }
  return list;
}

function voxelizeRobloxParts(
  parts: ParsedRobloxPart[],
  name: string,
  formatLabel: string,
  options: ModelConvertOptions
): ConvertedModelResult {
  let minX = Infinity,
    minY = Infinity,
    minZ = Infinity;
  let maxX = -Infinity,
    maxY = -Infinity,
    maxZ = -Infinity;

  for (const part of parts) {
    minX = Math.min(minX, part.cx - part.sx / 2);
    minY = Math.min(minY, part.cy - part.sy / 2);
    minZ = Math.min(minZ, part.cz - part.sz / 2);
    maxX = Math.max(maxX, part.cx + part.sx / 2);
    maxY = Math.max(maxY, part.cy + part.sy / 2);
    maxZ = Math.max(maxZ, part.cz + part.sz / 2);
  }

  const maxSpan = Math.max(maxX - minX, maxY - minY, maxZ - minZ, 1);
  const scale = Math.max(8, Math.min(64, options.maxDimension || 32)) / maxSpan;
  const midX = (minX + maxX) / 2;
  const midZ = (minZ + maxZ) / 2;
  const allowSpecial = Boolean(options.allowSpecialBlocks);

  const voxels: VoxelMap = new Map();
  for (const part of parts) {
    if (voxels.size >= MAX_VOXEL_BUDGET) break;
    const blockId = part.isSpawn
      ? 'generator_spawn_red'
      : findClosestBlockId(part.rgb[0], part.rgb[1], part.rgb[2], allowSpecial);
    const lx = Math.round((part.cx - part.sx / 2 - midX) * scale);
    const hx = Math.round((part.cx + part.sx / 2 - midX) * scale);
    const ly = Math.round((part.cy - part.sy / 2 - minY) * scale) + 1;
    const hy = Math.round((part.cy + part.sy / 2 - minY) * scale) + 1;
    const lz = Math.round((part.cz - part.sz / 2 - midZ) * scale);
    const hz = Math.round((part.cz + part.sz / 2 - midZ) * scale);

    for (let x = Math.min(lx, hx); x <= Math.max(lx, hx); x++) {
      for (let y = Math.min(ly, hy); y <= Math.max(ly, hy); y++) {
        for (let z = Math.min(lz, hz); z <= Math.max(lz, hz); z++) {
          if (voxels.size >= MAX_VOXEL_BUDGET) break;
          const isEdge =
            x === lx || x === hx || y === ly || y === hy || z === lz || z === hz;
          if (!options.fillInterior && (hx - lx) * (hy - ly) * (hz - lz) > 250 && !isEdge) {
            continue;
          }
          voxels.set(makeCoordKey(x, y, z), { blockId });
        }
      }
    }
  }

  const stats = computeVoxelStats(voxels);
  return {
    name,
    formatLabel,
    voxels,
    dimensions: stats.dimensions,
    topBlocks: stats.topBlocks,
    triangleCount: parts.length * 12,
    hasTextures: false,
  };
}

/**
 * Loads a 3D model file (.glb, .gltf, .obj, .stl, .ply, .fbx, .rblx/.rbxlx) into a
 * reusable handle so it can be re-converted to Bloxd.io blocks at any size/fill mode.
 */
export async function loadExternalModelFile(file: File): Promise<LoadedExternalModel> {
  const ext = file.name.split('.').pop()?.toLowerCase() || '';
  const baseName = file.name.replace(/\.[^.]+$/, '') || 'ImportedModel';
  const texCache = new Map<string, CachedTextureData | null>();

  const wrapScene = (
    root: THREE.Object3D,
    formatLabel: string,
    defaultRgb: [number, number, number] = [156, 163, 175]
  ): LoadedExternalModel => {
    const meta = computeModelMeta(root);
    if (meta.triangleCount === 0) {
      disposeObjectTree(root);
      throw new Error(`No 3D mesh geometry found in ${formatLabel} file.`);
    }
    return {
      name: baseName,
      formatLabel,
      triangleCount: meta.triangleCount,
      hasTextures: meta.hasTextures,
      convert: (opts) => voxelizeObjectTree(root, baseName, formatLabel, opts, texCache, defaultRgb),
      dispose: () => {
        texCache.clear();
        disposeObjectTree(root);
      },
    };
  };

  if (ext === 'glb' || ext === 'gltf') {
    const buffer = await file.arrayBuffer();
    const loader = new GLTFLoader();
    const gltf = await new Promise<any>((resolve, reject) => {
      loader.parse(buffer, '', resolve, reject);
    });
    return wrapScene(gltf.scene, `.${ext}`);
  }

  if (ext === 'obj') {
    const text = await file.text();
    const loader = new OBJLoader();
    const group = loader.parse(text);
    return wrapScene(group, '.obj');
  }

  if (ext === 'stl') {
    const buffer = await file.arrayBuffer();
    const loader = new STLLoader();
    const geometry = loader.parse(buffer);
    const hasColors = Boolean(geometry.getAttribute('color'));
    const mat = new THREE.MeshStandardMaterial({
      color: hasColors ? 0xffffff : 0xb0b8c4,
      vertexColors: hasColors,
    });
    const mesh = new THREE.Mesh(geometry, mat);
    return wrapScene(mesh, '.stl');
  }

  if (ext === 'ply') {
    const buffer = await file.arrayBuffer();
    const loader = new PLYLoader();
    const geometry = loader.parse(buffer);
    const hasColors = Boolean(geometry.getAttribute('color'));
    const mat = new THREE.MeshStandardMaterial({
      color: hasColors ? 0xffffff : 0xb0b8c4,
      vertexColors: hasColors,
    });
    const mesh = new THREE.Mesh(geometry, mat);
    return wrapScene(mesh, '.ply');
  }

  if (ext === 'fbx') {
    const buffer = await file.arrayBuffer();
    const loader = new FBXLoader();
    const group = loader.parse(buffer, '');
    return wrapScene(group, '.fbx');
  }

  if (ext === 'rblx' || ext === 'rbxlx' || ext === 'rbxl') {
    const buffer = await file.arrayBuffer();
    const header = new TextDecoder('utf-8').decode(buffer.slice(0, 16));
    if (header.startsWith('<roblox!')) {
      throw new Error(
        'Binary Roblox .rbxl/.rblx detected. Re-save as XML (.rbxlx) in Roblox Studio or export as .obj / .glb.'
      );
    }
    const text = new TextDecoder('utf-8').decode(buffer);
    const trimmed = text.trim();

    if (trimmed.startsWith('{')) {
      const parsed = JSON.parse(trimmed);
      const rawParts = Array.isArray(parsed.parts)
        ? parsed.parts
        : Array.isArray(parsed.blocks)
        ? parsed.blocks
        : [];
      if (rawParts.length === 0) {
        throw new Error('No parts or blocks found inside JSON .rblx file.');
      }
      const convert = (opts: ModelConvertOptions): ConvertedModelResult => {
        const voxels: VoxelMap = new Map();
        const allowSpecial = Boolean(opts.allowSpecialBlocks);
        for (const p of rawParts) {
          if (voxels.size >= MAX_VOXEL_BUDGET) break;
          const x = Math.round(Number(p.x ?? p.pos?.[0] ?? 0));
          const y = Math.round(Number(p.y ?? p.pos?.[1] ?? 1));
          const z = Math.round(Number(p.z ?? p.pos?.[2] ?? 0));
          let blockId = typeof p.blockId === 'string' ? p.blockId : '';
          if (!blockId) {
            const [r, g, b] = typeof p.color === 'string' ? hexToSrgbBytes(p.color) : [156, 163, 175];
            blockId = findClosestBlockId(r, g, b, allowSpecial);
          }
          voxels.set(makeCoordKey(x, y, z), { blockId });
        }
        const stats = computeVoxelStats(voxels);
        return {
          name: baseName,
          formatLabel: `.${ext}`,
          voxels,
          dimensions: stats.dimensions,
          topBlocks: stats.topBlocks,
          triangleCount: rawParts.length * 12,
          hasTextures: false,
        };
      };
      return {
        name: baseName,
        formatLabel: `.${ext}`,
        triangleCount: rawParts.length * 12,
        hasTextures: false,
        convert,
        dispose: () => {},
      };
    }

    const parts = parseRobloxXmlPartList(text);
    return {
      name: baseName,
      formatLabel: `.${ext}`,
      triangleCount: parts.length * 12,
      hasTextures: false,
      convert: (opts) => voxelizeRobloxParts(parts, baseName, `.${ext}`, opts),
      dispose: () => {},
    };
  }

  throw new Error(
    `Unsupported model format ".${ext}". Supported: .glb, .gltf, .obj, .stl, .ply, .fbx, .rblx.`
  );
}

/**
 * Convenience one-shot helper that loads, converts to blocks, and disposes immediately.
 */
export async function importExternalModelFile(
  file: File,
  options: ModelConvertOptions = { maxDimension: 32, fillInterior: false }
): Promise<ConvertedModelResult> {
  const handle = await loadExternalModelFile(file);
  try {
    return handle.convert(options);
  } finally {
    handle.dispose();
  }
}

export function isExternalModelFileName(fileName: string): boolean {
  const ext = fileName.split('.').pop()?.toLowerCase() || '';
  return (SUPPORTED_MODEL_EXTENSIONS as readonly string[]).includes(ext);
}
