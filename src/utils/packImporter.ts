import JSZip from 'jszip';
import { BLOXDY_FILE_MAP } from '../data/bloxdyTextureFiles';

export interface CustomTexturePackData {
  name: string;
  textures: Record<string, string>; // filename -> dataURL
  fileCount: number;
  skybox?: SkyboxAssets | null;
}

export interface SkyboxAssets {
  mode: 'equirectangular' | 'cubemap';
  equirectUrl?: string;
  cubeUrls?: [string, string, string, string, string, string]; // px, nx, py, ny, pz, nz
}

export interface ShaderPackConfig {
  name: string;
  skyMode: 'gradient' | 'equirectangular' | 'cubemap';
  skyTopColor?: string;
  skyBottomColor?: string;
  sunColor?: string;
  skybox?: SkyboxAssets | null;
  fogEnabled?: boolean;
  fogColor?: string;
  fogNear?: number;
  fogFar?: number;
  dirLightColor?: string;
  dirLightIntensity?: number;
  hemiSkyColor?: string;
  hemiGroundColor?: string;
  hemiIntensity?: number;
  groundTint?: string;
  exposure?: number;
  brightness?: number;
  contrast?: number;
  saturation?: number;
  showClouds?: boolean;
  showSun?: boolean;
  glslFiles?: string[];
  sourceFiles?: string[];
  customFragmentGlsl?: string;
}

interface RawEntry {
  path: string;
  baseName: string;
  ext: string;
  getBlob: () => Promise<Blob>;
  getText: () => Promise<string>;
}

const IMAGE_EXTS = new Set(['png', 'jpg', 'jpeg', 'webp']);

const MIME_BY_EXT: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
};

function normalizePath(p: string): string {
  return p.replace(/\\/g, '/').replace(/^\/+/, '');
}

function getBaseName(p: string): string {
  const parts = normalizePath(p).split('/');
  return (parts[parts.length - 1] || '').toLowerCase();
}

function getExt(name: string): string {
  const idx = name.lastIndexOf('.');
  return idx >= 0 ? name.slice(idx + 1).toLowerCase() : '';
}

function stemName(baseName: string): string {
  const idx = baseName.lastIndexOf('.');
  return idx >= 0 ? baseName.slice(0, idx) : baseName;
}

async function blobToDataUrl(blob: Blob, ext: string): Promise<string> {
  const mime = MIME_BY_EXT[ext] || blob.type || 'application/octet-stream';
  const typedBlob = blob.type ? blob : new Blob([blob], { type: mime });
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read image bytes.'));
    reader.readAsDataURL(typedBlob);
  });
}

async function collectEntriesFromInput(files: FileList | File[]): Promise<{
  packName: string;
  entries: RawEntry[];
  sourceKind: 'zip' | 'folder';
}> {
  const list = Array.from(files);
  if (list.length === 0) {
    throw new Error('No files selected.');
  }

  // Single ZIP archive
  if (list.length === 1 && list[0].name.toLowerCase().endsWith('.zip')) {
    const zipFile = list[0];
    const packName = zipFile.name.replace(/\.zip$/i, '') || 'ImportedPack';
    const zip = await JSZip.loadAsync(await zipFile.arrayBuffer());
    const entries: RawEntry[] = [];
    zip.forEach((relPath, zipObj) => {
      if (zipObj.dir) return;
      const clean = normalizePath(relPath);
      if (clean.includes('__MACOSX/') || getBaseName(clean).startsWith('.')) return;
      const baseName = getBaseName(clean);
      entries.push({
        path: clean,
        baseName,
        ext: getExt(baseName),
        getBlob: () => zipObj.async('blob'),
        getText: () => zipObj.async('string'),
      });
    });
    if (entries.length === 0) {
      throw new Error('The ZIP archive is empty.');
    }
    return { packName, entries, sourceKind: 'zip' };
  }

  // Folder upload (webkitRelativePath) or multi-file drop
  const firstRel = normalizePath((list[0] as any).webkitRelativePath || '');
  const packName = firstRel.includes('/')
    ? firstRel.split('/')[0]
    : list[0].name.replace(/\.[^.]+$/, '') || 'CustomFolderPack';

  const entries: RawEntry[] = list
    .filter((f) => {
      const rel = normalizePath((f as any).webkitRelativePath || f.name);
      return !rel.includes('__MACOSX/') && !getBaseName(rel).startsWith('.');
    })
    .map((f) => {
      const clean = normalizePath((f as any).webkitRelativePath || f.name);
      const baseName = getBaseName(clean);
      return {
        path: clean,
        baseName,
        ext: getExt(baseName),
        getBlob: async () => f,
        getText: () => f.text(),
      };
    });

  return { packName, entries, sourceKind: 'folder' };
}

// Common texture filename aliases (e.g., Minecraft / community packs -> Bloxdy map filenames)
const TEXTURE_ALIASES: Record<string, string[]> = {
  'grass_top.png': ['grass_block_top.png', 'grass_top.png', 'grass.png'],
  'grass_block_side.png': ['grass_block_side.png', 'grass_side.png'],
  'dirt.png': ['dirt.png', 'coarse_dirt.png'],
  'stone.png': ['stone.png', 'smooth_stone.png'],
  'stonebrick.png': ['stone_bricks.png', 'stonebrick.png', 'stone_brick.png'],
  'messy_stone.png': ['cobblestone.png', 'messy_stone.png'],
  'mossy_messy_stone.png': ['mossy_cobblestone.png', 'mossy_messy_stone.png'],
  'log_maple.png': ['oak_log.png', 'log_oak.png', 'log_maple.png', 'maple_log.png'],
  'log_maple_top.png': ['oak_log_top.png', 'log_oak_top.png', 'log_maple_top.png'],
  'planks_maple.png': ['oak_planks.png', 'planks_oak.png', 'planks_maple.png', 'maple_planks.png'],
  'log_pine.png': ['spruce_log.png', 'log_spruce.png', 'log_pine.png'],
  'planks_pine.png': ['spruce_planks.png', 'planks_spruce.png', 'planks_pine.png'],
  'log_aspen.png': ['birch_log.png', 'log_birch.png', 'log_aspen.png'],
  'planks_aspen.png': ['birch_planks.png', 'planks_birch.png', 'planks_aspen.png'],
  'brick.png': ['bricks.png', 'brick.png'],
  'glass.png': ['glass.png'],
  'sand.png': ['sand.png'],
  'snow.png': ['snow.png'],
  'ice.png': ['ice.png'],
  'water.png': ['water.png', 'water_still.png', 'water_flow.png'],
  'lava.png': ['lava.png', 'lava_still.png'],
  'bookshelf.png': ['bookshelf.png'],
  'diamond_block.png': ['diamond_block.png', 'block_of_diamond.png'],
  'gold_block.png': ['gold_block.png', 'block_of_gold.png'],
  'iron_block.png': ['iron_block.png', 'block_of_iron.png'],
  'emerald_block.png': ['emerald_block.png', 'block_of_emerald.png'],
  'redstone_lamp_on.png': ['redstone_lamp_on.png', 'glowstone.png', 'dim_lamp_on.png'],
  'leaves_maple.png': ['oak_leaves.png', 'leaves_oak.png', 'leaves_maple.png'],
  'leaves_pine.png': ['spruce_leaves.png', 'leaves_spruce.png', 'leaves_pine.png'],
  'leaves_cherry.png': ['cherry_leaves.png', 'leaves_cherry.png'],
  'generator_spawn_block_red_top.png': ['generator_spawn_block_red_top.png', 'generator_spawn_red_top.png'],
  'generator_spawn_block_red_side.png': ['generator_spawn_block_red_side.png', 'generator_spawn_red_side.png'],
};

const ALL_KNOWN_FILES = new Set<string>();
for (const entry of Object.values(BLOXDY_FILE_MAP)) {
  if (entry.all) ALL_KNOWN_FILES.add(entry.all.toLowerCase());
  if (entry.top) ALL_KNOWN_FILES.add(entry.top.toLowerCase());
  if (entry.side) ALL_KNOWN_FILES.add(entry.side.toLowerCase());
  if (entry.bottom) ALL_KNOWN_FILES.add(entry.bottom.toLowerCase());
}

const REVERSE_ALIAS = new Map<string, string[]>();
for (const [target, aliases] of Object.entries(TEXTURE_ALIASES)) {
  for (const alias of aliases) {
    const k = alias.toLowerCase();
    const list = REVERSE_ALIAS.get(k) || [];
    if (!list.includes(target)) list.push(target);
    REVERSE_ALIAS.set(k, list);
  }
}

async function detectSkyboxFromEntries(entries: RawEntry[]): Promise<SkyboxAssets | null> {
  const imageEntries = entries.filter((e) => IMAGE_EXTS.has(e.ext));
  if (imageEntries.length === 0) return null;

  // 1) Check 6-face cubemap naming conventions
  const faceMatchers: Array<[number, RegExp]> = [
    [0, /(^|[_/.-])(px|posx|right|east)([_/.-]|$)/i],
    [1, /(^|[_/.-])(nx|negx|left|west)([_/.-]|$)/i],
    [2, /(^|[_/.-])(py|posy|top|up)([_/.-]|$)/i],
    [3, /(^|[_/.-])(ny|negy|bottom|down)([_/.-]|$)/i],
    [4, /(^|[_/.-])(pz|posz|front|north)([_/.-]|$)/i],
    [5, /(^|[_/.-])(nz|negz|back|south)([_/.-]|$)/i],
  ];

  const cubeMatches: Partial<Record<number, RawEntry>> = {};
  for (const e of imageEntries) {
    const pathLower = e.path.toLowerCase();
    const stem = stemName(e.baseName);
    const inSkyDir = /sky|env|cube|panorama/.test(pathLower);
    if (!inSkyDir && !/^(px|nx|py|ny|pz|nz|posx|negx|posy|negy|posz|negz|sky_)/.test(stem)) {
      continue;
    }
    for (const [idx, rx] of faceMatchers) {
      if (!cubeMatches[idx] && rx.test(stem)) {
        cubeMatches[idx] = e;
      }
    }
  }

  if (
    cubeMatches[0] &&
    cubeMatches[1] &&
    cubeMatches[2] &&
    cubeMatches[3] &&
    cubeMatches[4] &&
    cubeMatches[5]
  ) {
    const urls = await Promise.all([
      blobToDataUrl(await cubeMatches[0].getBlob(), cubeMatches[0].ext),
      blobToDataUrl(await cubeMatches[1].getBlob(), cubeMatches[1].ext),
      blobToDataUrl(await cubeMatches[2].getBlob(), cubeMatches[2].ext),
      blobToDataUrl(await cubeMatches[3].getBlob(), cubeMatches[3].ext),
      blobToDataUrl(await cubeMatches[4].getBlob(), cubeMatches[4].ext),
      blobToDataUrl(await cubeMatches[5].getBlob(), cubeMatches[5].ext),
    ]);
    return {
      mode: 'cubemap',
      cubeUrls: urls as [string, string, string, string, string, string],
    };
  }

  // 2) Check equirectangular skybox image
  const equirect = imageEntries.find((e) =>
    /^(skybox|sky|sky_day|panorama|environment|env|hdr_sky|sky_texture)/.test(stemName(e.baseName)) ||
    /skybox\/.*\.(png|jpg|jpeg|webp)$/i.test(e.path)
  );
  if (equirect) {
    const url = await blobToDataUrl(await equirect.getBlob(), equirect.ext);
    return {
      mode: 'equirectangular',
      equirectUrl: url,
    };
  }

  return null;
}

function parseHexColor(val: unknown): string | undefined {
  if (typeof val !== 'string') return undefined;
  const trimmed = val.trim();
  if (/^#[0-9a-f]{6}$/i.test(trimmed)) return trimmed;
  if (/^#[0-9a-f]{3}$/i.test(trimmed)) {
    return `#${trimmed[1]}${trimmed[1]}${trimmed[2]}${trimmed[2]}${trimmed[3]}${trimmed[3]}`;
  }
  if (/^0x[0-9a-f]{6}$/i.test(trimmed)) return `#${trimmed.slice(2)}`;
  if (/^[0-9a-f]{6}$/i.test(trimmed)) return `#${trimmed}`;
  return undefined;
}

function parseNum(val: unknown): number | undefined {
  const n = Number(val);
  return Number.isFinite(n) ? n : undefined;
}

function parsePropertiesText(text: string): Record<string, string> {
  const map: Record<string, string> = {};
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#') || line.startsWith('//') || line.startsWith('!')) continue;
    const eq = line.indexOf('=');
    const col = line.indexOf(':');
    const sep = eq >= 0 && (col < 0 || eq < col) ? eq : col;
    if (sep <= 0) continue;
    const k = line.slice(0, sep).trim().toLowerCase();
    const v = line.slice(sep + 1).trim();
    map[k] = v;
  }
  return map;
}

export async function importTexturePackFromFiles(
  files: FileList | File[]
): Promise<CustomTexturePackData> {
  const { packName, entries } = await collectEntriesFromInput(files);
  const imageEntries = entries.filter((e) => IMAGE_EXTS.has(e.ext));
  if (imageEntries.length === 0) {
    throw new Error('No texture images (.png, .jpg, .webp) found in that folder or ZIP.');
  }

  const textures: Record<string, string> = {};
  let matchedCount = 0;

  for (const entry of imageEntries) {
    const dataUrl = await blobToDataUrl(await entry.getBlob(), entry.ext);
    const lowerName = entry.baseName;
    const pngName = `${stemName(lowerName)}.png`;

    // Store by exact filename
    textures[lowerName] = dataUrl;
    textures[pngName] = dataUrl;

    // Also map via known aliases (e.g. oak_planks.png -> planks_maple.png)
    const mappedTargets = REVERSE_ALIAS.get(lowerName) || REVERSE_ALIAS.get(pngName);
    if (mappedTargets) {
      for (const target of mappedTargets) {
        textures[target] = dataUrl;
        matchedCount++;
      }
    } else if (ALL_KNOWN_FILES.has(lowerName) || ALL_KNOWN_FILES.has(pngName)) {
      matchedCount++;
    }

    // Also check if filename directly matches a blockId (e.g. stone_brick.png)
    const stem = stemName(lowerName);
    const defMap = BLOXDY_FILE_MAP[stem];
    if (defMap) {
      if (defMap.all) textures[defMap.all.toLowerCase()] = dataUrl;
      if (defMap.top) textures[defMap.top.toLowerCase()] = dataUrl;
      if (defMap.side) textures[defMap.side.toLowerCase()] = dataUrl;
      if (defMap.bottom) textures[defMap.bottom.toLowerCase()] = dataUrl;
      matchedCount++;
    }
  }

  const skybox = await detectSkyboxFromEntries(entries);

  return {
    name: packName,
    textures,
    fileCount: Math.max(matchedCount, imageEntries.length),
    skybox,
  };
}

export async function importShaderPackFromFiles(
  files: FileList | File[]
): Promise<ShaderPackConfig> {
  const { packName, entries } = await collectEntriesFromInput(files);
  const config: ShaderPackConfig = {
    name: packName,
    skyMode: 'gradient',
    sourceFiles: entries.slice(0, 60).map((e) => e.path),
    glslFiles: [],
  };

  // Detect skybox images first
  const skybox = await detectSkyboxFromEntries(entries);
  if (skybox) {
    config.skybox = skybox;
    config.skyMode = skybox.mode;
  }

  // Parse JSON config if present
  const jsonEntries = entries.filter((e) => e.ext === 'json');
  for (const je of jsonEntries) {
    try {
      const parsed = JSON.parse(await je.getText());
      if (!parsed || typeof parsed !== 'object') continue;
      if (typeof parsed.name === 'string' && parsed.name.trim()) config.name = parsed.name.trim();

      const sky = parsed.sky || parsed.skybox || parsed;
      config.skyTopColor = parseHexColor(sky.topColor ?? sky.skyTopColor ?? sky.zenith) ?? config.skyTopColor;
      config.skyBottomColor = parseHexColor(sky.bottomColor ?? sky.skyBottomColor ?? sky.horizon) ?? config.skyBottomColor;
      config.sunColor = parseHexColor(sky.sunColor ?? parsed.sun?.color) ?? config.sunColor;

      const fog = parsed.fog || parsed;
      if (typeof fog.fogEnabled === 'boolean') config.fogEnabled = fog.fogEnabled;
      if (typeof fog.enabled === 'boolean' && parsed.fog) config.fogEnabled = fog.enabled;
      config.fogColor = parseHexColor(fog.fogColor ?? fog.color) ?? config.fogColor;
      config.fogNear = parseNum(fog.fogNear ?? fog.near) ?? config.fogNear;
      config.fogFar = parseNum(fog.fogFar ?? fog.far) ?? config.fogFar;

      const light = parsed.lighting || parsed.light || parsed;
      config.dirLightColor = parseHexColor(light.dirLightColor ?? light.sunLightColor ?? light.directionalColor) ?? config.dirLightColor;
      config.dirLightIntensity = parseNum(light.dirLightIntensity ?? light.sunIntensity ?? light.directionalIntensity) ?? config.dirLightIntensity;
      config.hemiSkyColor = parseHexColor(light.hemiSkyColor ?? light.ambientSkyColor ?? light.ambientColor) ?? config.hemiSkyColor;
      config.hemiGroundColor = parseHexColor(light.hemiGroundColor ?? light.groundBounceColor) ?? config.hemiGroundColor;
      config.hemiIntensity = parseNum(light.hemiIntensity ?? light.ambientIntensity) ?? config.hemiIntensity;
      config.groundTint = parseHexColor(parsed.groundTint ?? light.groundTint) ?? config.groundTint;

      const post = parsed.post || parsed.colorGrading || parsed;
      config.exposure = parseNum(post.exposure) ?? config.exposure;
      config.brightness = parseNum(post.brightness) ?? config.brightness;
      config.contrast = parseNum(post.contrast) ?? config.contrast;
      config.saturation = parseNum(post.saturation) ?? config.saturation;

      if (typeof parsed.showClouds === 'boolean') config.showClouds = parsed.showClouds;
      if (typeof parsed.showSun === 'boolean') config.showSun = parsed.showSun;
    } catch {
      // Skip unrelated JSON files (like pack.mcmeta or invalid JSON)
    }
  }

  // Parse .properties files (Minecraft / Bloxd shaders.properties, color.properties, etc.)
  const propEntries = entries.filter((e) => e.ext === 'properties' || e.ext === 'cfg' || e.ext === 'ini');
  for (const pe of propEntries) {
    try {
      const props = parsePropertiesText(await pe.getText());
      config.skyTopColor = parseHexColor(props['sky.top'] ?? props['sky.color'] ?? props['sky.overworld'] ?? props['skytopcolor']) ?? config.skyTopColor;
      config.skyBottomColor = parseHexColor(props['sky.bottom'] ?? props['sky.horizon'] ?? props['fog.overworld'] ?? props['skybottomcolor']) ?? config.skyBottomColor;
      config.fogColor = parseHexColor(props['fog.color'] ?? props['fog.overworld'] ?? props['fogcolor']) ?? config.fogColor;
      config.fogNear = parseNum(props['fog.near'] ?? props['fognear']) ?? config.fogNear;
      config.fogFar = parseNum(props['fog.far'] ?? props['fogfar']) ?? config.fogFar;
      config.sunColor = parseHexColor(props['sun.color'] ?? props['suncolor']) ?? config.sunColor;
      config.dirLightColor = parseHexColor(props['light.color'] ?? props['sun.light']) ?? config.dirLightColor;
      config.dirLightIntensity = parseNum(props['light.intensity'] ?? props['sun.intensity']) ?? config.dirLightIntensity;
      config.hemiIntensity = parseNum(props['ambient.intensity'] ?? props['ambient']) ?? config.hemiIntensity;
      config.exposure = parseNum(props['exposure']) ?? config.exposure;
      config.brightness = parseNum(props['brightness']) ?? config.brightness;
      config.contrast = parseNum(props['contrast']) ?? config.contrast;
      config.saturation = parseNum(props['saturation']) ?? config.saturation;
      if (props['clouds'] === 'false' || props['clouds'] === 'off') config.showClouds = false;
      if (props['clouds'] === 'true' || props['clouds'] === 'on') config.showClouds = true;
    } catch {
      // Ignore unreadable properties file
    }
  }

  // Detect GLSL files & extract subtle shader color/sky hints
  const glslEntries = entries.filter((e) =>
    ['fsh', 'vsh', 'glsl', 'frag', 'vert'].includes(e.ext)
  );
  config.glslFiles = glslEntries.map((e) => e.path);
  for (const ge of glslEntries.slice(0, 8)) {
    try {
      const text = await ge.getText();
      // Check if it looks like a standalone Three.js sky fragment shader
      if (
        !config.customFragmentGlsl &&
        (ge.baseName.includes('sky') || text.includes('vWorldPos')) &&
        text.includes('gl_FragColor') &&
        text.includes('void main')
      ) {
        config.customFragmentGlsl = text;
      }
      // Subtle heuristic if no JSON/properties set values
      if (config.brightness === undefined && /bloom|exposure|vibrant/i.test(text)) {
        config.brightness = 1.08;
      }
      if (config.saturation === undefined && /saturation|vibran|warm/i.test(text)) {
        config.saturation = 1.18;
      }
      if (config.contrast === undefined && /contrast|aces|filmic/i.test(text)) {
        config.contrast = 1.06;
      }
    } catch {
      // Ignore binary/unreadable
    }
  }

  const hasAnySetting =
    Boolean(config.skybox) ||
    Boolean(config.skyTopColor) ||
    Boolean(config.skyBottomColor) ||
    Boolean(config.fogColor) ||
    config.fogNear !== undefined ||
    config.fogFar !== undefined ||
    config.dirLightIntensity !== undefined ||
    config.hemiIntensity !== undefined ||
    config.exposure !== undefined ||
    config.brightness !== undefined ||
    config.contrast !== undefined ||
    config.saturation !== undefined ||
    (config.glslFiles && config.glslFiles.length > 0);

  if (!hasAnySetting) {
    throw new Error(
      'No shader config (.json / .properties), GLSL shader (.fsh / .vsh / .glsl), or skybox image found in that folder or ZIP.'
    );
  }

  return config;
}
