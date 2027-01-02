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
  /** Full export path (e.g., "foldername/filename.js" or "foldername/Parent/Child.js") */
  filename: string;
  /** Leaf filename used for single-file browser downloads (e.g., "filename.js") */
  downloadFilename: string;
  folderName: string | null;
  parentScriptId?: string | null;
  parentScriptName?: string | null;
  isNested?: boolean;
  importStatement?: string | null;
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

/**
 * Sanitizes a folder name (or slash-separated folder path) into a clean
 * forward-slash relative path without leading/trailing slashes.
 */
export function sanitizeFolderPath(folderName: string | undefined | null): string {
  const parts = String(folderName ?? '')
    .split(/[\\/]+/)
    .map((seg) => seg.trim().replace(/[<>:"|?*\x00-\x1f]/g, '_').trim())
    .filter((seg) => seg && seg !== '.' && seg !== '..');
  return parts.join('/');
}

/**
 * Computes a relative ES module import path from one output file path to another.
 */
function computeRelativeImportPath(fromFilePath: string, toFilePath: string): string {
  const fromParts = fromFilePath.split('/').slice(0, -1);
  const toParts = toFilePath.split('/');
  let common = 0;
  while (
    common < fromParts.length &&
    common < toParts.length - 1 &&
    fromParts[common] === toParts[common]
  ) {
    common += 1;
  }
  const ups = fromParts.length - common;
  const relParts = [...Array(ups).fill('..'), ...toParts.slice(common)];
  const rel = relParts.join('/');
  return rel.startsWith('.') ? rel : `./${rel}`;
}

/**
 * Lightweight TS -> JS cleanup for nested TypeScript scripts converted to `.js`.
 */
function convertNestedTsToJs(code: string): string {
  const stripBalancedBlock = (input: string, headerRegex: RegExp): string => {
    let result = input;
    let match: RegExpExecArray | null;
    while ((match = headerRegex.exec(result)) !== null) {
      const braceIdx = result.indexOf('{', match.index);
      if (braceIdx === -1) break;
      let depth = 0;
      let endIdx = -1;
      for (let i = braceIdx; i < result.length; i++) {
        if (result[i] === '{') depth += 1;
        else if (result[i] === '}') {
          depth -= 1;
          if (depth === 0) {
            endIdx = i + 1;
            break;
          }
        }
      }
      if (endIdx === -1) break;
      while (endIdx < result.length && (result[endIdx] === ';' || result[endIdx] === '\r' || result[endIdx] === '\n')) {
        const ch = result[endIdx];
        endIdx += 1;
        if (ch === '\n') break;
      }
      result = result.slice(0, match.index) + result.slice(endIdx);
      headerRegex.lastIndex = match.index;
    }
    return result;
  };

  let out = code;
  // Remove type-only imports and type aliases
  out = out.replace(/^[ \t]*import\s+type\s+\{[^}]*\}\s+from\s+['"][^'"]+['"];?[ \t]*\n?/gm, '');
  out = out.replace(/^[ \t]*(?:export\s+)?type\s+\w+(?:<[^>]+>)?\s*=[^;]+;[ \t]*\n?/gm, '');
  // Remove interface declarations (including nested object types)
  out = stripBalancedBlock(out, /^[ \t]*(?:export\s+)?interface\s+\w+(?:<[^>]+>)?(?:\s+extends\s+[^{]+)?\s*\{/gm);
  // Remove generic type parameters on functions/arrow calls (simple single-line form)
  out = out.replace(/\b(function\s+\w+)\s*<[^>()]+>\s*\(/g, '$1(');
  // Strip parameter type annotations in function/arrow signatures
  const stripParams = (params: string): string =>
    params
      .split(',')
      .map((part) => {
        const eqIdx = part.indexOf('=');
        const head = eqIdx >= 0 ? part.slice(0, eqIdx) : part;
        const tail = eqIdx >= 0 ? part.slice(eqIdx) : '';
        const cleaned = head.replace(
          /^(\s*(?:\.\.\.)?[A-Za-z_$][\w$]*)\??\s*:\s*[^,=]+$/,
          '$1'
        );
        return cleaned + tail;
      })
      .join(',');
  out = out.replace(
    /((?:function\s*\w*|=>|\bconst\s+\w+\s*=\s*(?:async\s*)?|\blet\s+\w+\s*=\s*(?:async\s*)?))\s*\(([^()]*)\)\s*(?::\s*[^=>{;\n]+)?(?=\s*(?:=>|\{))/g,
    (_m, prefix: string, params: string) => `${prefix}(${stripParams(params)})`
  );
  // Also handle standalone `export const fn = (a: T): R =>`
  out = out.replace(
    /(\(\s*[^()]*\s*\))\s*:\s*[^=>{;\n]+(?=\s*=>)/g,
    (_m, parenGroup: string) => `(${stripParams(parenGroup.slice(1, -1))})`
  );
  // Remove variable type annotations: const x: Type = ...
  out = out.replace(
    /\b(const|let|var)\s+([A-Za-z_$][\w$]*)\s*:\s*[^=;\n]+(?=\s*=)/g,
    '$1 $2'
  );
  // Remove `as Type` assertions
  out = out.replace(/\s+as\s+[A-Za-z0-9_<>\[\]|&\s.]+(?=[,);\n])/g, '');
  return out;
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
    parentScriptId: s.parentScriptId ?? null,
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

  const exportName = sanitizeExportBaseName(options.name || schematic.name, 'Your Bloxd World');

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
        parentScriptId: typeof s.parentScriptId === 'string' && s.parentScriptId ? s.parentScriptId : null,
        description: typeof s.description === 'string' ? s.description : undefined,
        language: s.language === 'typescript' ? 'typescript' : 'javascript',
        kind: typeof s.kind === 'string' ? s.kind : 'script',
        shopItem: s.shopItem && typeof s.shopItem === 'object' ? s.shopItem : undefined,
      }));

    const name = sanitizeExportBaseName(data.name || rawSchem.name, 'Your Bloxd World');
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

  // Split out shop_item scripts so they compile cleanly into one Shop/shop.js file
  const shopItemScripts = scripts.filter((sc) => sc.kind === 'shop_item');
  const regularScripts = scripts.filter((sc) => sc.kind !== 'shop_item');
  const scriptById = new Map(regularScripts.map((sc) => [sc.id, sc]));

  // Resolves ancestor chain [rootParent, ..., immediateParent] for nested scripts
  const getParentChain = (sc: StudioScript): StudioScript[] => {
    const chain: StudioScript[] = [];
    const visited = new Set<string>([sc.id]);
    let currentParentId = sc.parentScriptId ?? null;
    while (currentParentId && !visited.has(currentParentId)) {
      const parent = scriptById.get(currentParentId);
      if (!parent) break;
      visited.add(parent.id);
      chain.unshift(parent);
      currentParentId = parent.parentScriptId ?? null;
    }
    return chain;
  };

  // Resolves folder path from the script itself, or inherits from its nearest parent with a folder
  const resolveFolderName = (sc: StudioScript, parentChain: StudioScript[]): string | null => {
    if (sc.folderId && folderById.has(sc.folderId)) {
      return folderById.get(sc.folderId) ?? null;
    }
    for (let i = parentChain.length - 1; i >= 0; i--) {
      const pf = parentChain[i].folderId;
      if (pf && folderById.has(pf)) {
        return folderById.get(pf) ?? null;
      }
    }
    return null;
  };

  const usedPaths = new Set<string>();
  const scriptFiles: ConvertedScriptFile[] = [];
  const fileById = new Map<string, ConvertedScriptFile>();

  for (let idx = 0; idx < regularScripts.length; idx++) {
    const sc = regularScripts[idx];
    const parentChain = getParentChain(sc);
    const isNested = parentChain.length > 0;
    const immediateParent = isNested ? parentChain[parentChain.length - 1] : null;
    const folderName = resolveFolderName(sc, parentChain);
    const safeFolderPath = sanitizeFolderPath(folderName);

    // Nested scripts are always converted to `.js` so they can be directly imported/run in Bloxd
    const ext = isNested ? 'js' : sc.language === 'typescript' ? 'ts' : 'js';
    const rawBase = sanitizeExportBaseName(sc.name, `Script_${idx + 1}`);
    const parentSegments = parentChain.map((p) => sanitizeExportBaseName(p.name, 'Parent'));
    const pathSegments = [
      ...(safeFolderPath ? [safeFolderPath] : []),
      ...parentSegments,
    ];
    const dirPrefix = pathSegments.join('/');

    let leafFilename = `${rawBase}.${ext}`;
    let fullPath = dirPrefix ? `${dirPrefix}/${leafFilename}` : leafFilename;
    let suffix = 2;
    while (usedPaths.has(fullPath.toLowerCase())) {
      leafFilename = `${rawBase}_${suffix}.${ext}`;
      fullPath = dirPrefix ? `${dirPrefix}/${leafFilename}` : leafFilename;
      suffix += 1;
    }
    usedPaths.add(fullPath.toLowerCase());

    const rawCode = typeof sc.code === 'string' ? sc.code : '';
    const code =
      isNested && sc.language === 'typescript'
        ? `// Converted from nested TypeScript script "${rawBase}.ts" to .js\n${convertNestedTsToJs(rawCode)}`
        : rawCode;

    const entry: ConvertedScriptFile = {
      id: sc.id,
      baseName: rawBase,
      filename: fullPath,
      downloadFilename: leafFilename,
      folderName,
      parentScriptId: immediateParent?.id ?? null,
      parentScriptName: immediateParent ? sanitizeExportBaseName(immediateParent.name, 'Parent') : null,
      isNested,
      importStatement: null,
      enabled: sc.enabled !== false,
      description: sc.description,
      content: code,
      lineCount: code.length === 0 ? 0 : code.split('\n').length,
      sizeBytes: utf8ByteLength(code),
    };

    scriptFiles.push(entry);
    fileById.set(sc.id, entry);
  }

  // Wire nested `.js` scripts into their parent script via relative `import "./..."` statements
  const importsByParentId = new Map<string, string[]>();
  for (const sf of scriptFiles) {
    if (!sf.isNested || !sf.parentScriptId || !sf.enabled) continue;
    const parentFile = fileById.get(sf.parentScriptId);
    if (!parentFile) continue;
    const relPath = computeRelativeImportPath(parentFile.filename, sf.filename);
    const importLine = `import "${relPath}";`;
    sf.importStatement = importLine;

    const alreadyReferenced =
      parentFile.content.includes(relPath) || parentFile.content.includes(sf.downloadFilename);
    if (!alreadyReferenced) {
      const existing = importsByParentId.get(parentFile.id) || [];
      existing.push(importLine);
      importsByParentId.set(parentFile.id, existing);
    }
  }

  for (const [parentId, importLines] of importsByParentId.entries()) {
    const parentFile = fileById.get(parentId);
    if (!parentFile || importLines.length === 0) continue;
    const header = `// Auto-linked nested scripts (converted to .js)\n${importLines.join('\n')}\n\n`;
    parentFile.content = header + parentFile.content;
    parentFile.lineCount = parentFile.content.split('\n').length;
    parentFile.sizeBytes = utf8ByteLength(parentFile.content);
  }

  // Emit aggregated Shop/shop.js when any Shop Item scripts exist
  let hasShopJs = false;
  let shopPath = 'Shop/shop.js';
  if (shopItemScripts.length > 0) {
    const shopCode = buildAggregatedShopFile(scripts, folders);
    let shopLeaf = 'shop.js';
    shopPath = `Shop/${shopLeaf}`;
    if (usedPaths.has(shopPath.toLowerCase())) {
      shopLeaf = 'shop_items.js';
      shopPath = `Shop/${shopLeaf}`;
    }
    usedPaths.add(shopPath.toLowerCase());
    hasShopJs = true;
    scriptFiles.push({
      id: 'generated_shop',
      baseName: shopLeaf.replace(/\.js$/i, ''),
      filename: shopPath,
      downloadFilename: shopLeaf,
      folderName: 'Shop',
      parentScriptId: null,
      parentScriptName: null,
      isNested: false,
      importStatement: `import "./${shopPath}";`,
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
      .filter((f) => f.enabled && !f.isNested && f.id !== 'generated_shop')
      .map((f) => `// import "./${f.filename}";`);
    const generatedLines = [
      '/**',
      ' * Bloxd.io Main Entry Point (index.js)',
      ' * Auto-generated by Bloxd Studio Converter because Bloxd.io requires index.js or index.ts to run.',
      ' */',
      ...(hasShopJs ? [`import "./${shopPath}";`] : []),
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
      downloadFilename: 'index.js',
      folderName: null,
      parentScriptId: null,
      parentScriptName: null,
      isNested: false,
      importStatement: null,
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
  const target = filename || `${sanitizeExportBaseName(bx.name, 'Your Bloxd World')}.bx`;
  triggerBlobDownload(blob, target);
}

export function downloadConvertedSchematic(schematicFile: ConvertedSchematicFile) {
  const blob = new Blob([schematicFile.content], { type: 'application/json' });
  triggerBlobDownload(blob, schematicFile.filename);
}

export function downloadConvertedScript(scriptFile: ConvertedScriptFile) {
  const targetName = scriptFile.downloadFilename || scriptFile.filename.split('/').pop() || 'script.js';
  const mime = targetName.toLowerCase().endsWith('.ts')
    ? 'text/typescript;charset=utf-8'
    : 'text/javascript;charset=utf-8';
  const blob = new Blob([scriptFile.content], { type: mime });
  triggerBlobDownload(blob, targetName);
}

export async function downloadConvertedBundleZip(bundle: ConvertedBxBundle) {
  const { default: JSZip } = await import('jszip');
  const zip = new JSZip();
  zip.file(bundle.schematicFile.filename, bundle.schematicFile.content);
  for (const scriptFile of bundle.scriptFiles) {
    zip.file(scriptFile.filename, scriptFile.content);
  }
  const blob = await zip.generateAsync({ type: 'blob' });
  triggerBlobDownload(blob, `${sanitizeExportBaseName(bundle.sourceName, 'Your Bloxd World')}_converted.zip`);
}
