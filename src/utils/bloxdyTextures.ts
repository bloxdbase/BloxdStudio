import { useEffect, useState } from 'react';
import * as THREE from 'three';
import { BLOXDY_FILE_MAP } from '../data/bloxdyTextureFiles';

export { BLOXDY_FILE_MAP };

export type TexturePackType = 'bloxdy_default' | 'procedural';

let currentTexturePack: TexturePackType = 'bloxdy_default';

const BUNDLE_STORAGE_KEY = 'bloxd_studio_texture_bundle_v1';
const TRANSPARENT_PIXEL_DATA_URI =
  'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';

const textureLoader = new THREE.TextureLoader();
const loadedTextureCache = new Map<string, THREE.Texture>();
const bundleDataUrlCache = new Map<string, string>();
const onTextureLoadedCallbacks = new Set<() => void>();
let bundlePromise: Promise<void> | null = null;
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

export function setTexturePack(pack: TexturePackType) {
  currentTexturePack = pack;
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

function loadTextureFromDataUri(filename: string, dataUri: string, existing?: THREE.Texture): THREE.Texture {
  const target = existing || new THREE.Texture();
  configureBloxdTexture(target);
  const img = new Image();
  img.onload = () => {
    target.image = img;
    configureBloxdTexture(target);
    notifyTextureListeners();
  };
  img.src = dataUri;
  return target;
}

export function loadBloxdyTextureBundle(): Promise<void> {
  hydrateFromLocalStorage();
  if (bundleDataUrlCache.size >= 20) {
    return Promise.resolve();
  }
  if (bundlePromise) return bundlePromise;

  bundlePromise = (async () => {
    try {
      const res = await fetch('/api/bloxdy-textures/bundle');
      if (!res.ok) return;
      const data = (await res.json()) as { textures?: Record<string, string> };
      const textures = data?.textures;
      if (!textures || typeof textures !== 'object') return;

      for (const [name, dataUri] of Object.entries(textures)) {
        if (typeof dataUri === 'string' && dataUri.startsWith('data:')) {
          bundleDataUrlCache.set(name, dataUri);
          const pendingTex = loadedTextureCache.get(name);
          if (pendingTex && !pendingTex.image) {
            loadTextureFromDataUri(name, dataUri, pendingTex);
          }
        }
      }

      try {
        if (typeof window !== 'undefined' && bundleDataUrlCache.size > 0) {
          window.localStorage.setItem(
            BUNDLE_STORAGE_KEY,
            JSON.stringify(Object.fromEntries(bundleDataUrlCache.entries()))
          );
        }
      } catch {
        // Ignore quota errors
      }

      notifyTextureListeners();
    } catch {
      // Ignore network errors
    } finally {
      bundlePromise = null;
    }
  })();

  return bundlePromise;
}

/**
 * Returns a cached data URL for any Bloxdy texture filename without firing per-file HTTP requests.
 */
export function getBloxdyTextureUrlByFilename(filename: string): string {
  hydrateFromLocalStorage();
  const cached = bundleDataUrlCache.get(filename);
  if (cached) return cached;
  void loadBloxdyTextureBundle();
  return TRANSPARENT_PIXEL_DATA_URI;
}

/**
 * Returns a cached data URL for a block's primary Bloxdy texture (zero per-tile HTTP bursts).
 */
export function getBloxdyTextureUrl(blockId: string): string {
  const map = BLOXDY_FILE_MAP[blockId];
  const filename = map ? map.all || map.top || map.side || 'stone.png' : 'stone.png';
  return getBloxdyTextureUrlByFilename(filename);
}

export function loadBloxdyTexture(filename: string): THREE.Texture | null {
  if (currentTexturePack !== 'bloxdy_default') return null;

  if (loadedTextureCache.has(filename)) {
    return loadedTextureCache.get(filename)!;
  }

  hydrateFromLocalStorage();
  const cachedDataUrl = bundleDataUrlCache.get(filename);
  if (cachedDataUrl) {
    const tex = loadTextureFromDataUri(filename, cachedDataUrl);
    loadedTextureCache.set(filename, tex);
    return tex;
  }

  const placeholderTex = new THREE.Texture();
  configureBloxdTexture(placeholderTex);
  loadedTextureCache.set(filename, placeholderTex);

  void loadBloxdyTextureBundle().then(() => {
    const bundledUrl = bundleDataUrlCache.get(filename);
    if (bundledUrl) {
      loadTextureFromDataUri(filename, bundledUrl, placeholderTex);
      return;
    }

    // Rare fallback only if a custom filename is missing from the main bundle
    const primaryUrl = `/api/bloxdy-texture/${encodeURIComponent(filename)}`;
    textureLoader.load(primaryUrl, (loaded) => {
      placeholderTex.image = loaded.image;
      configureBloxdTexture(placeholderTex);
      notifyTextureListeners();
    });
  });

  return placeholderTex;
}

/**
 * Loads all Bloxdy textures in a single cached bundle request so scrolling/opening the palette or building never bursts the server.
 */
export function preloadAllBloxdyTextures() {
  void loadBloxdyTextureBundle();
}
