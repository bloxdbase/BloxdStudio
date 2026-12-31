import * as THREE from 'three';
import { getBlockDef } from '../data/blockDefinitions';
import {
  loadBloxdyTexture,
  BLOXDY_FILE_MAP,
} from './bloxdyTextures';

const materialCache = new Map<string, THREE.Material[]>();

export function clearMaterialCache() {
  materialCache.clear();
}

export function getBlockMaterial(blockId: string): THREE.Material[] {
  if (materialCache.has(blockId)) {
    return materialCache.get(blockId)!;
  }

  const def = getBlockDef(blockId);
  const isTranslucent = !!def.transparent;
  const isCutout = blockId.includes('leaves') || blockId === 'glass' || blockId === 'black_glass';

  const createMat = (map: THREE.Texture | null) => {
    return new THREE.MeshStandardMaterial({
      map: map ?? undefined,
      color: map ? new THREE.Color(0xffffff) : new THREE.Color(def.color || '#888888'),
      roughness: isTranslucent ? 0.1 : 0.85,
      metalness: def.category === 'ores' ? 0.35 : 0.05,
      transparent: isTranslucent,
      opacity: def.opacity ?? 1.0,
      alphaTest: isCutout ? 0.05 : 0,
      emissive: def.emissive ? new THREE.Color(def.emissive) : new THREE.Color(0x000000),
      emissiveIntensity: def.emissiveIntensity ?? 0,
    });
  };

  let topTex: THREE.Texture | null = null;
  let sideTex: THREE.Texture | null = null;
  let bottomTex: THREE.Texture | null = null;

  const bloxdyMap = BLOXDY_FILE_MAP[blockId];
  if (bloxdyMap) {
    if (bloxdyMap.all) {
      const t = loadBloxdyTexture(bloxdyMap.all, blockId);
      topTex = t;
      sideTex = t;
      bottomTex = t;
    } else {
      topTex = bloxdyMap.top ? loadBloxdyTexture(bloxdyMap.top, blockId) : null;
      sideTex = bloxdyMap.side ? loadBloxdyTexture(bloxdyMap.side, blockId) : null;
      bottomTex = bloxdyMap.bottom ? loadBloxdyTexture(bloxdyMap.bottom, blockId) : null;
    }
  } else {
    const fallbackTex = loadBloxdyTexture(`${blockId}.png`, blockId);
    topTex = fallbackTex;
    sideTex = fallbackTex;
    bottomTex = fallbackTex;
  }

  // Order in Three.js BoxGeometry: [right(+X), left(-X), top(+Y), bottom(-Y), front(+Z), back(-Z)]
  const materials = [
    createMat(sideTex ?? topTex),
    createMat(sideTex ?? topTex),
    createMat(topTex ?? sideTex),
    createMat(bottomTex ?? sideTex ?? topTex),
    createMat(sideTex ?? topTex),
    createMat(sideTex ?? topTex),
  ];

  materialCache.set(blockId, materials);
  return materials;
}
