import {
  BloxdSchematic,
  BloxdStudioExport,
  StudioFolder,
  StudioScript,
  VoxelMap,
} from '../types/bloxd';
import {
  buildSchematic,
  makeCoordKey,
  parseBloxdSchematic,
  SchematicExportOptions,
} from './schematicUtils';
import { buildAggregatedShopFile } from './shopHelper';

export interface ConvertedSchematicFile {
  filename: string;
  baseName: string;
  content: string;
  schematic: BloxdSchematic;
  sizeBytes: number;
}

export interface ConvertedScriptFile {
  id: string;
  baseName: string;
  filename: string;
  folderName: string | null;
  enabled: boolean;
  description?: string;
  content: string;
  lineCount: number;
  sizeBytes: number;
}

export interface ConvertedBxBundle {
  sourceName: string;
  sourceAuthor: string;
  sourceFormat: 'bx' | 'bloxdschem';
  schematicFile: ConvertedSchematicFile;
  scriptFiles: ConvertedScriptFile[];
}

/**
 * Sanitizes a Studio world or script name for download filenames while
 * preserving the Studio's exact casing and characters wherever filesystem-safe.
 */
export function sanitizeExportBaseName(name: string | undefined | null, fallback: string): string {
  const cleaned = String(name ?? '')
    .trim()
    .replace(/\.(bx|bloxdschem|js|ts|json)$/i, '')
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, '_')
    .trim();
  return cleaned || fallback;
}

function utf8ByteLength(text: string): number {
  return new TextEncoder().encode(text).length;
}

/**
 * Builds a complete .bx (BloxdStudio Export) package containing the voxel
 * build schematic, Explorer folders, and Studio scripts.
 */
export function buildBxExport(
  voxels: VoxelMap,
  options: SchematicExportOptions
): BloxdStudioExport {
  const cleanFolders: StudioFolder[] = (options.folders || []).map((f) => ({
    id: f.id,
    name: f.name,
    isOpen: f.isOpen,
  }));

  const cleanScripts: StudioScript[] = (options.scripts || []).map((s) => ({
    id: s.id,
    name: sanitizeExportBaseName(s.name, 'Script'),
    code: s.code,
    enabled: s.enabled,
    folderId: s.folderId ?? null,
    description: s.description,
    language: s.language,
    kind: s.kind,
    shopItem: s.shopItem,
  }));

  const schematic = buildSchematic(voxels, {
    ...options,
    folders: cleanFolders,
    scripts: cleanScripts,
  });

  const exportName = sanitizeExportBaseName(options.name || schematic.name, 'Place1');

  return {
    format: 'bloxd-studio-export',
    extension: '.bx',
    version: '1.0.0',
    name: exportName,
    author: schematic.author,
    description: schematic.description,
    createdAt: schematic.createdAt,
    gameMode: schematic.gameMode,
    spawnPoint: schematic.spawnPoint,
    environment: schematic.environment,
    schematic: {
      ...schematic,
      name: exportName,
      folders: cleanFolders,
      scripts: cleanScripts,
    },
    folders: cleanFolders,
    scripts: cleanScripts,
    metadata: {
      totalBlocks: schematic.blocks.length,
      totalScripts: cleanScripts.length,
      totalFolders: cleanFolders.length,
      generator: 'Bloxd Studio Web',
      tags: schematic.metadata.tags,
    },
  };
}

export function serializeBxExport(bx: BloxdStudioExport): string {
  return JSON.stringify(bx, null, 2);
}

/**
 * Parses a .bx (BloxdStudio Export) JSON file (also accepts legacy .bloxdschem JSON
 * gracefully so existing exports remain importable).
 */
export function parseBxExport(content: string): {
  bx: BloxdStudioExport;
  voxels: VoxelMap;
  schematic: BloxdSchematic;
  folders: StudioFolder[];
  scripts: StudioScript[];
  sourceFormat: 'bx' | 'bloxdschem';
} {
  let data: any;
  try {
    data = JSON.parse(content);
  } catch {
    throw new Error('Invalid file: contents are not valid JSON.');
  }

  if (!data || typeof data !== 'object') {
    throw new Error('Invalid .bx file: expected a JSON object.');
  }

  // Native .bx BloxdStudio Export format
  if (data.format === 'bloxd-studio-export' || (data.schematic && typeof data.schematic === 'object')) {
    const rawSchem = data.schematic;
    if (!rawSchem || !Array.isArray(rawSchem.palette) || !Array.isArray(rawSchem.blocks)) {
      throw new Error('Invalid .bx file: missing schematic palette or blocks array.');
    }

    const voxels: VoxelMap = new Map();
    for (const b of rawSchem.blocks) {
      if (!b || typeof b !== 'object') continue;
      const x = Number(b.x);
      const y = Number(b.y);
      const z = Number(b.z);
      if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) continue;
      const blockId = rawSchem.palette[b.id] || 'stone';
      voxels.set(makeCoordKey(Math.round(x), Math.round(y), Math.round(z)), { blockId });
    }

    const folders: StudioFolder[] = Array.isArray(data.folders)
      ? data.folders.filter((f: any) => f && typeof f.id === 'string' && typeof f.name === 'string')
      : Array.isArray(rawSchem.folders)
      ? rawSchem.folders
      : [];

    const scripts: StudioScript[] = (
      Array.isArray(data.scripts)
        ? data.scripts
        : Array.isArray(rawSchem.scripts)
        ? rawSchem.scripts
        : []
    )
      .filter((s: any) => s && typeof s.name === 'string' && typeof s.code === 'string')
      .map((s: any, idx: number) => ({
        id: typeof s.id === 'string' && s.id ? s.id : `script_${idx + 1}`,
        name: sanitizeExportBaseName(s.name, `Script_${idx + 1}`),
        code: s.code,
        enabled: s.enabled !== false,
        folderId: s.folderId ?? null,
        description: typeof s.description === 'string' ? s.description : undefined,
        language: s.language === 'typescript' ? 'typescript' : 'javascript',
        kind: typeof s.kind === 'string' ? s.kind : 'script',
        shopItem: s.shopItem && typeof s.shopItem === 'object' ? s.shopItem : undefined,
      }));

    const name = sanitizeExportBaseName(data.name || rawSchem.name, 'Place1');
    const environment = data.environment || rawSchem.environment || {
      skyPreset: 'day' as const,
      fogColor: '#a0c8f0',
      ambientLight: 0.6,
      shadows: true,
    };
    const spawnPoint = data.spawnPoint || rawSchem.spawnPoint || { x: 0, y: 1, z: 0 };
    const gameMode = data.gameMode || rawSchem.gameMode || 'Creative';

    const schematic: BloxdSchematic = {
      format: 'bloxd-schematic',
      version: rawSchem.version || '1.2.0',
      name,
      author: data.author || rawSchem.author || 'BloxdPlayer',
      description: data.description || rawSchem.description || '',
      createdAt: data.createdAt || rawSchem.createdAt || new Date().toISOString(),
      dimensions: rawSchem.dimensions || { width: 0, height: 0, depth: 0 },
      bounds: rawSchem.bounds || { minX: 0, minY: 0, minZ: 0, maxX: 0, maxY: 0, maxZ: 0 },
      origin: rawSchem.origin || { x: 0, y: 0, z: 0 },
      spawnPoint,
      gameMode,
      environment,
      palette: rawSchem.palette,
      blocks: rawSchem.blocks,
      folders,
      scripts,
      metadata: rawSchem.metadata || {
        totalBlocks: rawSchem.blocks.length,
        generator: 'Bloxd Studio',
        tags: [],
      },
    };

    const bx: BloxdStudioExport = {
      format: 'bloxd-studio-export',
      extension: '.bx',
      version: data.version || '1.0.0',
      name,
      author: schematic.author,
      description: schematic.description,
      createdAt: schematic.createdAt,
      gameMode,
      spawnPoint,
      environment,
      schematic,
      folders,
      scripts,
      metadata: {
        totalBlocks: schematic.blocks.length,
        totalScripts: scripts.length,
        totalFolders: folders.length,
        generator: data.metadata?.generator || 'Bloxd Studio Web',
        tags: Array.isArray(data.metadata?.tags) ? data.metadata.tags : schematic.metadata.tags,
      },
    };

    return { bx, voxels, schematic, folders, scripts, sourceFormat: 'bx' };
  }

  // Fallback for legacy .bloxdschem files
  const { voxels, schematic } = parseBloxdSchematic(content);
  const folders = schematic.folders || [];
  const scripts = (schematic.scripts || []).map((s, idx) => ({
    ...s,
    id: s.id || `script_${idx + 1}`,
    name: sanitizeExportBaseName(s.name, `Script_${idx + 1}`),
  }));
  const name = sanitizeExportBaseName(schematic.name, 'ImportedWorld');
  const bx: BloxdStudioExport = {
    format: 'bloxd-studio-export',
    extension: '.bx',
    version: '1.0.0',
    name,
    author: schematic.author,
    description: schematic.description,
    createdAt: schematic.createdAt,
    gameMode: schematic.gameMode,
    spawnPoint: schematic.spawnPoint,
    environment: schematic.environment,
    schematic: { ...schematic, name, folders, scripts },
    folders,
    scripts,
    metadata: {
      totalBlocks: schematic.blocks.length,
      totalScripts: scripts.length,
      totalFolders: folders.length,
      generator: schematic.metadata.generator,
      tags: schematic.metadata.tags,
    },
  };

  return { bx, voxels, schematic: bx.schematic, folders, scripts, sourceFormat: 'bloxdschem' };
}

/**
 * Converts a .bx (or legacy .bloxdschem) export into:
 * 1. A clean .bloxdschem build file (without Studio-only scripts/folders)
 * 2. One .js file per Studio script, keeping the exact Studio script name
 */
export function convertBxToBloxdOutputs(content: string): ConvertedBxBundle {
  const { bx, schematic, folders, scripts, sourceFormat } = parseBxExport(content);
  const folderById = new Map(folders.map((f) => [f.id, f.name]));

  // Clean .bloxdschem output strictly containing the voxel build & environment metadata
  const cleanSchematic: BloxdSchematic = {
    format: 'bloxd-schematic',
    version: schematic.version || '1.2.0',
    name: bx.name,
    author: bx.author,
    description: bx.description,
    createdAt: bx.createdAt,
    dimensions: schematic.dimensions,
    bounds: schematic.bounds,
    origin: schematic.origin,
    spawnPoint: bx.spawnPoint,
    gameMode: bx.gameMode,
    environment: bx.environment,
    palette: schematic.palette,
    blocks: schematic.blocks,
    metadata: {
      totalBlocks: schematic.blocks.length,
      generator: bx.metadata.generator || 'Bloxd Studio Converter',
      tags: bx.metadata.tags || [],
    },
  };

  const schemContent = JSON.stringify(cleanSchematic, null, 2);
  const schematicFile: ConvertedSchematicFile = {
    baseName: bx.name,
    filename: `${bx.name}.bloxdschem`,
    content: schemContent,
    schematic: cleanSchematic,
    sizeBytes: utf8ByteLength(schemContent),
  };

  // Split out shop_item scripts so they compile cleanly into one shop.js file
  const shopItemScripts = scripts.filter((sc) => sc.kind === 'shop_item');
  const regularScripts = scripts.filter((sc) => sc.kind !== 'shop_item');

  const usedFilenames = new Set<string>();
  const scriptFiles: ConvertedScriptFile[] = [];

  for (let idx = 0; idx < regularScripts.length; idx++) {
    const sc = regularScripts[idx];
    const ext = sc.language === 'typescript' ? 'ts' : 'js';
    const rawBase = sanitizeExportBaseName(sc.name, `Script_${idx + 1}`);
    let candidate = `${rawBase}.${ext}`;
    let suffix = 2;
    while (usedFilenames.has(candidate.toLowerCase())) {
      candidate = `${rawBase}_${suffix}.${ext}`;
      suffix += 1;
    }
    usedFilenames.add(candidate.toLowerCase());

    const code = typeof sc.code === 'string' ? sc.code : '';
    scriptFiles.push({
      id: sc.id,
      baseName: rawBase,
      filename: candidate,
      folderName: sc.folderId ? folderById.get(sc.folderId) ?? null : null,
      enabled: sc.enabled !== false,
      description: sc.description,
      content: code,
      lineCount: code.length === 0 ? 0 : code.split('\n').length,
      sizeBytes: utf8ByteLength(code),
    });
  }

  // Emit aggregated shop.js when any Shop Item scripts exist
  let hasShopJs = false;
  if (shopItemScripts.length > 0) {
    const shopCode = buildAggregatedShopFile(scripts, folders);
    let shopFilename = 'shop.js';
    if (usedFilenames.has('shop.js')) {
      shopFilename = 'shop_items.js';
    }
    usedFilenames.add(shopFilename.toLowerCase());
    hasShopJs = true;
    scriptFiles.push({
      id: 'generated_shop',
      baseName: shopFilename.replace(/\.js$/i, ''),
      filename: shopFilename,
      folderName: 'Shop',
      enabled: true,
      description: `Generated from ${shopItemScripts.length} Shop Item(s) using api.createShopItem`,
      content: shopCode,
      lineCount: shopCode.split('\n').length,
      sizeBytes: utf8ByteLength(shopCode),
    });
  }

  // Bloxd.io game code cannot run without index.js or index.ts — always ensure one exists first!
  const existingIndexIdx = scriptFiles.findIndex(
    (f) => f.filename.toLowerCase() === 'index.js' || f.filename.toLowerCase() === 'index.ts'
  );
  if (existingIndexIdx > 0) {
    const [indexFile] = scriptFiles.splice(existingIndexIdx, 1);
    scriptFiles.unshift(indexFile);
  } else if (existingIndexIdx === -1) {
    const requires = scriptFiles
      .filter((f) => f.enabled)
      .map((f) => `// require("./${f.filename}");`);
    const generatedLines = [
      '/**',
      ' * Bloxd.io Main Entry Point (index.js)',
      ' * Auto-generated by Bloxd Studio Converter because Bloxd.io requires index.js or index.ts to run.',
      ' */',
      ...(hasShopJs ? ['import "./shop.js";'] : []),
      ...requires,
      '',
      'onPlayerJoin = (playerId, fromGameReset) => {',
      '  // Entry point ready',
      '};',
      '',
      'tick = (ms) => {',
      '  // 20 ticks per second',
      '};',
      '',
    ];
    const indexCode = generatedLines.join('\n');
    scriptFiles.unshift({
      id: 'generated_index',
      baseName: 'index',
      filename: 'index.js',
      folderName: null,
      enabled: true,
      description: 'Required Bloxd.io main entry point (auto-generated)',
      content: indexCode,
      lineCount: indexCode.split('\n').length,
      sizeBytes: utf8ByteLength(indexCode),
    });
  }

  return {
    sourceName: bx.name,
    sourceAuthor: bx.author,
    sourceFormat,
    schematicFile,
    scriptFiles,
  };
}

// ============================================================================
// Browser Download Helpers
// ============================================================================

function triggerBlobDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function downloadBxFile(bx: BloxdStudioExport, filename?: string) {
  const jsonStr = serializeBxExport(bx);
  const blob = new Blob([jsonStr], { type: 'application/json' });
  const target = filename || `${sanitizeExportBaseName(bx.name, 'Place1')}.bx`;
  triggerBlobDownload(blob, target);
}

export function downloadConvertedSchematic(schematicFile: ConvertedSchematicFile) {
  const blob = new Blob([schematicFile.content], { type: 'application/json' });
  triggerBlobDownload(blob, schematicFile.filename);
}

export function downloadConvertedScript(scriptFile: ConvertedScriptFile) {
  const mime = scriptFile.filename.toLowerCase().endsWith('.ts')
    ? 'text/typescript;charset=utf-8'
    : 'text/javascript;charset=utf-8';
  const blob = new Blob([scriptFile.content], { type: mime });
  triggerBlobDownload(blob, scriptFile.filename);
}

export async function downloadConvertedBundleZip(bundle: ConvertedBxBundle) {
  const { default: JSZip } = await import('jszip');
  const zip = new JSZip();
  zip.file(bundle.schematicFile.filename, bundle.schematicFile.content);
  for (const scriptFile of bundle.scriptFiles) {
    zip.file(scriptFile.filename, scriptFile.content);
  }
  const blob = await zip.generateAsync({ type: 'blob' });
  triggerBlobDownload(blob, `${sanitizeExportBaseName(bundle.sourceName, 'Place1')}_converted.zip`);
}
