import { useEffect, useState } from 'react';
import * as THREE from 'three';
import { BLOXDY_FILE_MAP } from '../data/bloxdyTextureFiles';

export { BLOXDY_FILE_MAP };

export type TexturePackType = 'bloxdy_default' | 'custom';

let currentTexturePack: TexturePackType = 'bloxdy_default';
let customPackName: string | null = null;
let customPackFileCount = 0;

const BUNDLE_STORAGE_KEY = 'bloxd_studio_texture_bundle_v1';
const TRANSPARENT_PIXEL_DATA_URI =
  'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';

const loadedTextureCache = new Map<string, THREE.Texture>();
const bundleDataUrlCache = new Map<string, string>();
const customTextureDataUrlCache = new Map<string, string>();
const onTextureLoadedCallbacks = new Set<() => void>();
let bundleVersion = 0;

function hydrateFromLocalStorage() {
  if (typeof window === 'undefined' || bundleDataUrlCache.size > 0) return;
  try {
    const raw = window.localStorage.getItem(BUNDLE_STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as Record<string, string>;
    if (parsed && typeof parsed === 'object') {
      for (const [k, v] of Object.entries(parsed)) {
        if (typeof v === 'string' && v.startsWith('data:')) {
          bundleDataUrlCache.set(k, v);
        }
      }
      if (bundleDataUrlCache.size > 0) {
        bundleVersion++;
      }
    }
  } catch {
    // Ignore corrupt cache
  }
}

hydrateFromLocalStorage();

export function getTexturePack(): TexturePackType {
  return currentTexturePack;
}

export function getCustomTexturePackInfo(): { name: string | null; fileCount: number } {
  return { name: customPackName, fileCount: customPackFileCount };
}

export function getActiveTexturePackLabel(): string {
  if (currentTexturePack === 'custom' && customPackName) {
    return customPackName;
  }
  return 'Bloxd Default';
}

export function setTexturePack(pack: TexturePackType) {
  currentTexturePack = pack;
  loadedTextureCache.clear();
  notifyTextureListeners();
}

export function setCustomTexturePack(
  name: string,
  textures: Record<string, string>,
  fileCount?: number
) {
  customTextureDataUrlCache.clear();
  for (const [k, v] of Object.entries(textures)) {
    customTextureDataUrlCache.set(k.toLowerCase(), v);
  }
  customPackName = name;
  customPackFileCount = fileCount ?? Object.keys(textures).length;
  currentTexturePack = 'custom';
  loadedTextureCache.clear();
  notifyTextureListeners();
}

export function clearCustomTexturePack() {
  customTextureDataUrlCache.clear();
  customPackName = null;
  customPackFileCount = 0;
  currentTexturePack = 'bloxdy_default';
  loadedTextureCache.clear();
  notifyTextureListeners();
}

export function addTextureLoadListener(cb: () => void) {
  onTextureLoadedCallbacks.add(cb);
  return () => {
    onTextureLoadedCallbacks.delete(cb);
  };
}

function notifyTextureListeners() {
  bundleVersion++;
  for (const cb of onTextureLoadedCallbacks) {
    try {
      cb();
    } catch {
      // Ignore
    }
  }
}

export function useBloxdyTextureVersion(): number {
  const [ver, setVer] = useState(() => bundleVersion);
  useEffect(() => {
    setVer(bundleVersion);
    return addTextureLoadListener(() => setVer((v) => v + 1));
  }, []);
  return ver;
}

function configureBloxdTexture(texture: THREE.Texture) {
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestFilter;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;
}

function generateDefaultBlockDataUrl(filename: string): string {
  if (typeof document === 'undefined') return TRANSPARENT_PIXEL_DATA_URI;
  const canvas = document.createElement('canvas');
  canvas.width = 16;
  canvas.height = 16;
  const ctx = canvas.getContext('2d');
  if (!ctx) return TRANSPARENT_PIXEL_DATA_URI;

  let bg = '#7a7a7a';
  let accent = '#5e5e5e';

  if (filename.includes('grass_top')) {
    bg = '#559933';
    accent = '#65aa3f';
  } else if (filename.includes('grass_block_side')) {
    bg = '#734d26';
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 16, 16);
    ctx.fillStyle = '#559933';
    ctx.fillRect(0, 0, 16, 4);
    ctx.fillRect(2, 4, 2, 2);
    ctx.fillRect(7, 4, 3, 2);
    ctx.fillRect(12, 4, 2, 2);
    return canvas.toDataURL('image/png');
  } else if (filename.includes('dirt')) {
    bg = '#734d26';
    accent = '#593a1d';
  } else if (filename.includes('sand')) {
    bg = '#d8cb90';
    accent = '#c2b378';
  } else if (filename.includes('brick')) {
    bg = '#a84737';
    accent = '#e5e7eb';
  } else if (filename.includes('plank')) {
    bg = '#b08850';
    accent = '#8a6536';
  } else if (filename.includes('log')) {
    bg = filename.includes('aspen') ? '#d4d0c5' : '#6b472b';
    accent = filename.includes('aspen') ? '#42423d' : '#3e2716';
  } else if (filename.includes('leaves')) {
    bg = filename.includes('cherry') ? '#f472b6' : '#2d7a22';
    accent = filename.includes('cherry') ? '#fbcfe8' : '#1e5416';
  } else if (filename.includes('diamond')) {
    bg = '#0284c7';
    accent = '#38bdf8';
  } else if (filename.includes('gold')) {
    bg = '#eab308';
    accent = '#fef08a';
  } else if (filename.includes('emerald')) {
    bg = '#059669';
    accent = '#34d399';
  } else if (filename.includes('glass')) {
    bg = '#38bdf844';
    accent = '#ffffff88';
  } else if (filename.includes('water')) {
    bg = '#2563ebcc';
    accent = '#60a5faaa';
  } else if (filename.includes('lava')) {
    bg = '#ea580c';
    accent = '#facc15';
  } else if (filename.includes('snow')) {
    bg = '#f8fafc';
    accent = '#e2e8f0';
  } else if (filename.includes('ice')) {
    bg = '#93c5fd';
    accent = '#dbeafe';
  } else if (filename.includes('generator_spawn_block_red')) {
    ctx.fillStyle = '#27272a';
    ctx.fillRect(0, 0, 16, 16);
    ctx.fillStyle = '#3f3f46';
    ctx.fillRect(1, 1, 14, 14);
    ctx.fillStyle = '#18181b';
    ctx.fillRect(3, 3, 10, 10);
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(3, 3, 10, 2);
    ctx.fillRect(3, 11, 10, 2);
    ctx.fillRect(3, 3, 2, 10);
    ctx.fillRect(11, 3, 2, 10);
    ctx.fillStyle = '#ef4444';
    ctx.fillRect(6, 6, 4, 4);
    ctx.fillStyle = '#fca5a5';
    ctx.fillRect(7, 7, 2, 2);
    ctx.fillStyle = '#71717a';
    ctx.fillRect(1, 1, 1, 1);
    ctx.fillRect(14, 1, 1, 1);
    ctx.fillRect(1, 14, 1, 1);
    ctx.fillRect(14, 14, 1, 1);
    return canvas.toDataURL('image/png');
  } else if (filename.includes('neon')) {
    bg = '#38bdf8';
    accent = '#ffffff';
  }

  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 16, 16);
  ctx.fillStyle = accent;
  ctx.fillRect(1, 1, 3, 3);
  ctx.fillRect(8, 2, 2, 2);
  ctx.fillRect(5, 7, 3, 3);
  ctx.fillRect(11, 9, 3, 2);
  ctx.fillRect(2, 12, 2, 2);
  ctx.fillRect(8, 12, 4, 3);

  return canvas.toDataURL('image/png');
}

export function loadBloxdyTextureBundle(): Promise<void> {
  return Promise.resolve();
}

/**
 * Returns a cached data URL for any texture filename (checking active custom pack first).
 */
export function getBloxdyTextureUrlByFilename(filename: string): string {
  const lower = filename.toLowerCase();
  if (currentTexturePack === 'custom') {
    const custom = customTextureDataUrlCache.get(lower);
    if (custom) return custom;
  }
  let cached = bundleDataUrlCache.get(filename);
  if (!cached) {
    cached = generateDefaultBlockDataUrl(filename);
    bundleDataUrlCache.set(filename, cached);
  }
  return cached;
}

/**
 * Returns a cached data URL for a block's primary texture (custom pack first, then default).
 */
export function getBloxdyTextureUrl(blockId: string): string {
  if (currentTexturePack === 'custom') {
    const byId = customTextureDataUrlCache.get(`${blockId.toLowerCase()}.png`);
    if (byId) return byId;
  }
  const map = BLOXDY_FILE_MAP[blockId];
  const filename = map ? map.all || map.top || map.side || 'stone.png' : 'stone.png';
  return getBloxdyTextureUrlByFilename(filename);
}

export function loadBloxdyTexture(filename: string, blockIdHint?: string): THREE.Texture | null {
  const cacheKey = `${currentTexturePack}:${blockIdHint || ''}:${filename.toLowerCase()}`;
  if (loadedTextureCache.has(cacheKey)) {
    return loadedTextureCache.get(cacheKey)!;
  }

  let dataUri: string | undefined;
  if (currentTexturePack === 'custom') {
    dataUri =
      customTextureDataUrlCache.get(filename.toLowerCase()) ||
      (blockIdHint ? customTextureDataUrlCache.get(`${blockIdHint.toLowerCase()}.png`) : undefined);
  }
  if (!dataUri) {
    dataUri = getBloxdyTextureUrlByFilename(filename);
  }

  const target = new THREE.Texture();
  configureBloxdTexture(target);
  if (typeof Image !== 'undefined') {
    const img = new Image();
    img.onload = () => {
      target.image = img;
      configureBloxdTexture(target);
      notifyTextureListeners();
    };
    img.src = dataUri;
  }
  loadedTextureCache.set(cacheKey, target);
  return target;
}

export function preloadAllBloxdyTextures() {
  // Offline in-memory textures: zero HTTP bursts
}
