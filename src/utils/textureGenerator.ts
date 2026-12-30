import * as THREE from 'three';
import { getBlockDef } from '../data/blockDefinitions';
import {
  getTexturePack,
  loadBloxdyTexture,
  BLOXDY_FILE_MAP,
} from './bloxdyTextures';

// Pixel resolution for each block face (standard voxel canvas resolution)
const TEX_SIZE = 32;

const materialCache = new Map<string, THREE.Material[]>();

export function clearMaterialCache() {
  materialCache.clear();
}

function createProceduralCanvas(
  drawFn: (ctx: CanvasRenderingContext2D, size: number) => void
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = TEX_SIZE;
  canvas.height = TEX_SIZE;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    drawFn(ctx, TEX_SIZE);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestFilter;
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

// Generate procedural fallback textures for different Bloxd block types
function getBlockTextures(blockId: string): {
  top: THREE.CanvasTexture;
  side: THREE.CanvasTexture;
  bottom: THREE.CanvasTexture;
} {
  const def = getBlockDef(blockId);

  switch (def.textureType) {
    case 'grass': {
      const top = createProceduralCanvas((ctx, size) => {
        ctx.fillStyle = '#559933';
        ctx.fillRect(0, 0, size, size);
        for (let x = 0; x < size; x += 2) {
          for (let y = 0; y < size; y += 2) {
            const rand = (Math.sin(x * 12.9898 + y * 78.233) * 43758.5453) % 1;
            if (rand > 0.6) {
              ctx.fillStyle = '#65aa3f';
              ctx.fillRect(x, y, 2, 2);
            } else if (rand < -0.3) {
              ctx.fillStyle = '#448325';
              ctx.fillRect(x, y, 2, 2);
            }
          }
        }
      });

      const side = createProceduralCanvas((ctx, size) => {
        ctx.fillStyle = '#734d26';
        ctx.fillRect(0, 0, size, size);
        ctx.fillStyle = '#593a1d';
        for (let i = 0; i < 30; i++) {
          const rx = Math.floor(Math.random() * (size - 2));
          const ry = Math.floor(Math.random() * (size - 8)) + 8;
          ctx.fillRect(rx, ry, 2, 2);
        }
        ctx.fillStyle = '#559933';
        ctx.fillRect(0, 0, size, 6);
        ctx.fillRect(2, 6, 3, 3);
        ctx.fillRect(8, 6, 2, 4);
        ctx.fillRect(15, 6, 4, 3);
        ctx.fillRect(22, 6, 3, 5);
        ctx.fillRect(28, 6, 2, 3);
      });

      const bottom = createProceduralCanvas((ctx, size) => {
        ctx.fillStyle = '#734d26';
        ctx.fillRect(0, 0, size, size);
        ctx.fillStyle = '#593a1d';
        for (let i = 0; i < 20; i++) {
          const rx = Math.floor(Math.random() * size);
          const ry = Math.floor(Math.random() * size);
          ctx.fillRect(rx, ry, 2, 2);
        }
      });

      return { top, side, bottom };
    }

    case 'log':
    case 'aspen_log': {
      const isAspen = def.textureType === 'aspen_log';
      const barkBase = isAspen ? '#d4d0c5' : def.color || '#6b472b';
      const barkStripe = isAspen ? '#42423d' : '#3e2716';
      const top = createProceduralCanvas((ctx, size) => {
        ctx.fillStyle = '#c8a66a';
        ctx.fillRect(0, 0, size, size);
        ctx.strokeStyle = '#8c6536';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(size / 2, size / 2, 10, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(size / 2, size / 2, 5, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = barkBase;
        ctx.lineWidth = 4;
        ctx.strokeRect(0, 0, size, size);
      });

      const side = createProceduralCanvas((ctx, size) => {
        ctx.fillStyle = barkBase;
        ctx.fillRect(0, 0, size, size);
        ctx.fillStyle = barkStripe;
        if (isAspen) {
          ctx.fillRect(4, 5, 8, 3);
          ctx.fillRect(18, 12, 10, 3);
          ctx.fillRect(2, 21, 9, 3);
          ctx.fillRect(16, 26, 7, 3);
        } else {
          for (let x = 0; x < size; x += 4) {
            ctx.fillRect(x, 0, 2, size);
          }
          ctx.fillStyle = 'rgba(255,255,255,0.08)';
          for (let y = 0; y < size; y += 6) {
            ctx.fillRect((y % 8) * 3, y, 4, 3);
          }
        }
      });

      return { top, side, bottom: top };
    }

    case 'planks': {
      const baseColor = def.color || '#b08850';
      const tex = createProceduralCanvas((ctx, size) => {
        ctx.fillStyle = baseColor;
        ctx.fillRect(0, 0, size, size);
        ctx.fillStyle = 'rgba(0,0,0,0.22)';
        for (let y = 0; y < size; y += 8) {
          ctx.fillRect(0, y, size, 1);
        }
        ctx.fillRect(12, 0, 1, 8);
        ctx.fillRect(24, 8, 1, 8);
        ctx.fillRect(6, 16, 1, 8);
        ctx.fillRect(18, 24, 1, 8);
      });
      return { top: tex, side: tex, bottom: tex };
    }

    case 'bookshelf': {
      const side = createProceduralCanvas((ctx, size) => {
        ctx.fillStyle = '#b08850';
        ctx.fillRect(0, 0, size, size);
        ctx.fillStyle = '#3a2515';
        ctx.fillRect(2, 3, size - 4, 11);
        ctx.fillRect(2, 18, size - 4, 11);
        const colors1 = ['#dc2626', '#2563eb', '#16a34a', '#ca8a04', '#9333ea'];
        for (let i = 0; i < 7; i++) {
          ctx.fillStyle = colors1[i % colors1.length];
          ctx.fillRect(3 + i * 3.5, 4, 3, 9);
        }
        const colors2 = ['#0891b2', '#ea580c', '#e11d48', '#4f46e5', '#059669'];
        for (let i = 0; i < 7; i++) {
          ctx.fillStyle = colors2[i % colors2.length];
          ctx.fillRect(4 + i * 3.5, 19, 3, 9);
        }
      });
      const topPlank = createProceduralCanvas((ctx, size) => {
        ctx.fillStyle = '#b08850';
        ctx.fillRect(0, 0, size, size);
        ctx.fillStyle = '#946f3a';
        for (let y = 0; y < size; y += 8) {
          ctx.fillRect(0, y, size, 1);
        }
      });
      return { top: topPlank, side, bottom: topPlank };
    }

    case 'stone_brick':
    case 'messy_stone':
    case 'mossy_messy_stone': {
      const isMessy = def.textureType !== 'stone_brick';
      const isMossy = def.textureType === 'mossy_messy_stone';
      const tex = createProceduralCanvas((ctx, size) => {
        ctx.fillStyle = def.color || '#7a7a7a';
        ctx.fillRect(0, 0, size, size);
        ctx.fillStyle = '#4a4a4a';
        ctx.fillRect(0, 15, size, 2);
        ctx.fillRect(15, 0, 2, 15);
        ctx.fillRect(7, 17, 2, 15);
        ctx.fillRect(23, 17, 2, 15);
        if (isMessy) {
          ctx.fillRect(3, 6, 9, 2);
          ctx.fillRect(19, 9, 9, 2);
        }
        if (isMossy) {
          ctx.fillStyle = '#4d7c3f';
          ctx.fillRect(4, 3, 6, 5);
          ctx.fillRect(18, 19, 8, 5);
        }
      });
      return { top: tex, side: tex, bottom: tex };
    }

    case 'bricks': {
      const tex = createProceduralCanvas((ctx, size) => {
        ctx.fillStyle = '#a84737';
        ctx.fillRect(0, 0, size, size);
        ctx.fillStyle = '#dedede';
        ctx.fillRect(0, 7, size, 1);
        ctx.fillRect(0, 15, size, 1);
        ctx.fillRect(0, 23, size, 1);
        ctx.fillRect(10, 0, 1, 7);
        ctx.fillRect(24, 0, 1, 7);
        ctx.fillRect(4, 8, 1, 7);
        ctx.fillRect(18, 8, 1, 7);
        ctx.fillRect(12, 16, 1, 7);
        ctx.fillRect(26, 16, 1, 7);
      });
      return { top: tex, side: tex, bottom: tex };
    }

    case 'bouncy_bomb_block':
    case 'moonstone_explosive': {
      const isMoonstone = def.textureType === 'moonstone_explosive';
      const primary = isMoonstone ? '#0284c7' : '#dc2626';
      const label = isMoonstone ? 'MOON' : 'BOMB';
      const side = createProceduralCanvas((ctx, size) => {
        ctx.fillStyle = primary;
        ctx.fillRect(0, 0, size, size);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 10, size, 12);
        ctx.fillStyle = '#0f172a';
        ctx.font = 'bold 8px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, size / 2, 16);
      });
      const top = createProceduralCanvas((ctx, size) => {
        ctx.fillStyle = primary;
        ctx.fillRect(0, 0, size, size);
        ctx.fillStyle = '#222222';
        ctx.fillRect(12, 12, 8, 8);
        ctx.fillStyle = isMoonstone ? '#7dd3fc' : '#f59e0b';
        ctx.fillRect(14, 14, 4, 4);
      });
      return { top, side, bottom: top };
    }

    case 'jump_pad':
    case 'strong_jump_pad': {
      const accent = def.textureType === 'strong_jump_pad' ? '#f97316' : '#f43f5e';
      const top = createProceduralCanvas((ctx, size) => {
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(0, 0, size, size);
        ctx.fillStyle = accent;
        ctx.beginPath();
        ctx.moveTo(16, 6);
        ctx.lineTo(8, 14);
        ctx.lineTo(13, 14);
        ctx.lineTo(13, 26);
        ctx.lineTo(19, 26);
        ctx.lineTo(19, 14);
        ctx.lineTo(24, 14);
        ctx.closePath();
        ctx.fill();
      });
      const side = createProceduralCanvas((ctx, size) => {
        ctx.fillStyle = '#334155';
        ctx.fillRect(0, 0, size, size);
        ctx.fillStyle = accent;
        ctx.fillRect(0, 2, size, 4);
      });
      return { top, side, bottom: side };
    }

    case 'landing_pad': {
      const top = createProceduralCanvas((ctx, size) => {
        ctx.fillStyle = '#14532d';
        ctx.fillRect(0, 0, size, size);
        ctx.strokeStyle = '#4ade80';
        ctx.lineWidth = 3;
        ctx.strokeRect(4, 4, size - 8, size - 8);
        ctx.fillStyle = '#22c55e';
        ctx.fillRect(11, 11, 10, 10);
      });
      const side = createProceduralCanvas((ctx, size) => {
        ctx.fillStyle = '#166534';
        ctx.fillRect(0, 0, size, size);
        ctx.fillStyle = '#4ade80';
        ctx.fillRect(0, 2, size, 4);
      });
      return { top, side, bottom: side };
    }

    case 'checkpoint': {
      const top = createProceduralCanvas((ctx, size) => {
        ctx.fillStyle = '#064e3b';
        ctx.fillRect(0, 0, size, size);
        ctx.fillStyle = '#10b981';
        ctx.fillRect(8, 6, 2, 20);
        ctx.fillStyle = '#34d399';
        ctx.beginPath();
        ctx.moveTo(10, 6);
        ctx.lineTo(24, 11);
        ctx.lineTo(10, 16);
        ctx.closePath();
        ctx.fill();
      });
      const side = createProceduralCanvas((ctx, size) => {
        ctx.fillStyle = '#064e3b';
        ctx.fillRect(0, 0, size, size);
        ctx.fillStyle = '#10b981';
        ctx.fillRect(0, 0, size, 4);
      });
      return { top, side, bottom: side };
    }

    default: {
      const baseColor = def.color || '#888888';
      const tex = createProceduralCanvas((ctx, size) => {
        ctx.fillStyle = baseColor;
        ctx.fillRect(0, 0, size, size);
        ctx.fillStyle = 'rgba(0,0,0,0.12)';
        ctx.strokeRect(0.5, 0.5, size - 1, size - 1);
        ctx.fillStyle = 'rgba(255,255,255,0.08)';
        ctx.fillRect(1, 1, size - 2, 2);
        for (let i = 0; i < 40; i++) {
          const rx = Math.floor(Math.random() * size);
          const ry = Math.floor(Math.random() * size);
          const dark = Math.random() > 0.5;
          ctx.fillStyle = dark ? 'rgba(0,0,0,0.08)' : 'rgba(255,255,255,0.08)';
          ctx.fillRect(rx, ry, 2, 2);
        }
      });
      return { top: tex, side: tex, bottom: tex };
    }
  }
}

export function getBlockMaterial(blockId: string): THREE.Material[] {
  if (materialCache.has(blockId)) {
    return materialCache.get(blockId)!;
  }

  const def = getBlockDef(blockId);
  const textures = getBlockTextures(blockId);

  const createMat = (map: THREE.Texture) => {
    const isTranslucent = !!def.transparent;
    const isCutout = blockId.includes('leaves') || blockId === 'glass' || blockId === 'black_glass';
    return new THREE.MeshStandardMaterial({
      map,
      roughness: isTranslucent ? 0.1 : 0.85,
      metalness: def.category === 'ores' ? 0.35 : 0.05,
      transparent: isTranslucent,
      opacity: def.opacity ?? 1.0,
      alphaTest: isCutout ? 0.05 : 0,
      emissive: def.emissive ? new THREE.Color(def.emissive) : new THREE.Color(0x000000),
      emissiveIntensity: def.emissiveIntensity ?? 0,
    });
  };

  let topTex: THREE.Texture = textures.top;
  let sideTex: THREE.Texture = textures.side;
  let bottomTex: THREE.Texture = textures.bottom;

  if (getTexturePack() === 'bloxdy_default') {
    const bloxdyMap = BLOXDY_FILE_MAP[blockId];
    if (bloxdyMap) {
      if (bloxdyMap.all) {
        const t = loadBloxdyTexture(bloxdyMap.all);
        if (t) {
          topTex = t;
          sideTex = t;
          bottomTex = t;
        }
      } else {
        if (bloxdyMap.top) {
          const t = loadBloxdyTexture(bloxdyMap.top);
          if (t) topTex = t;
        }
        if (bloxdyMap.side) {
          const t = loadBloxdyTexture(bloxdyMap.side);
          if (t) sideTex = t;
        }
        if (bloxdyMap.bottom) {
          const t = loadBloxdyTexture(bloxdyMap.bottom);
          if (t) bottomTex = t;
        }
      }
    }
  }

  // Order in Three.js BoxGeometry: [right(+X), left(-X), top(+Y), bottom(-Y), front(+Z), back(-Z)]
  const materials = [
    createMat(sideTex),
    createMat(sideTex),
    createMat(topTex),
    createMat(bottomTex),
    createMat(sideTex),
    createMat(sideTex),
  ];

  materialCache.set(blockId, materials);
  return materials;
}
