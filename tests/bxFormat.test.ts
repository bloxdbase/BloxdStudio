import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildBxExport,
  convertBxToBloxdOutputs,
  parseBxExport,
  sanitizeExportBaseName,
  serializeBxExport,
} from '../src/utils/bxFormat.ts';
import { VoxelMap } from '../src/types/bloxd.ts';

function makeSampleVoxels(): VoxelMap {
  return new Map([
    ['0,0,0', { blockId: 'grass_block' }],
    ['1,0,0', { blockId: 'stone_brick' }],
    ['1,1,0', { blockId: 'gold_block' }],
  ]);
}

test('sanitizeExportBaseName preserves Studio casing and strips unsafe chars/extensions', () => {
  assert.equal(sanitizeExportBaseName('CheckpointSystem', 'Script'), 'CheckpointSystem');
  assert.equal(sanitizeExportBaseName('DoorTrigger.js', 'Script'), 'DoorTrigger');
  assert.equal(sanitizeExportBaseName('MyPlace.bx', 'Place1'), 'MyPlace');
  assert.equal(sanitizeExportBaseName('Arena:V2/Test', 'Place1'), 'Arena_V2_Test');
  assert.equal(sanitizeExportBaseName('   ', 'Fallback'), 'Fallback');
});

test('buildBxExport, serializeBxExport, and parseBxExport round-trip voxels, folders, and scripts', () => {
  const voxels = makeSampleVoxels();
  const bx = buildBxExport(voxels, {
    name: 'SkyObby',
    author: 'BuilderOne',
    description: 'Obby test map',
    spawnPoint: { x: 0, y: 2, z: 0 },
    gameMode: 'Parkour',
    skyPreset: 'sunset',
    folders: [{ id: 'f1', name: 'Gameplay', isOpen: true }],
    scripts: [
      {
        id: 's1',
        name: 'CheckpointSystem.js',
        code: 'onPlayerClick = (id) => { api.sendMessage(id, "hi"); };',
        enabled: true,
        folderId: 'f1',
        description: 'Saves checkpoints',
      },
    ],
  });

  assert.equal(bx.format, 'bloxd-studio-export');
  assert.equal(bx.extension, '.bx');
  assert.equal(bx.name, 'SkyObby');
  assert.equal(bx.scripts[0].name, 'CheckpointSystem');
  assert.equal(bx.metadata.totalBlocks, 3);
  assert.equal(bx.metadata.totalFolders, 1);
  assert.equal(bx.metadata.totalScripts, 1);

  const json = serializeBxExport(bx);
  const parsed = parseBxExport(json);
  assert.equal(parsed.sourceFormat, 'bx');
  assert.equal(parsed.bx.name, 'SkyObby');
  assert.equal(parsed.voxels.size, 3);
  assert.deepEqual(parsed.voxels.get('1,1,0'), { blockId: 'gold_block' });
  assert.equal(parsed.folders.length, 1);
  assert.equal(parsed.folders[0].name, 'Gameplay');
  assert.equal(parsed.scripts.length, 1);
  assert.equal(parsed.scripts[0].name, 'CheckpointSystem');
  assert.equal(parsed.scripts[0].code, 'onPlayerClick = (id) => { api.sendMessage(id, "hi"); };');
});

test('convertBxToBloxdOutputs emits clean .bloxdschem and exact-named .js files with duplicate disambiguation', () => {
  const bx = buildBxExport(makeSampleVoxels(), {
    name: 'ParkourPlace',
    author: 'Tester',
    description: 'Conversion test',
    spawnPoint: { x: 0, y: 1, z: 0 },
    gameMode: 'Creative',
    skyPreset: 'day',
    folders: [{ id: 'f_ui', name: 'UI', isOpen: true }],
    scripts: [
      {
        id: 'sc_1',
        name: 'InteractPrompt',
        code: 'const x = 1;',
        enabled: true,
        folderId: 'f_ui',
      },
      {
        id: 'sc_2',
        name: 'InteractPrompt',
        code: 'const x = 2;',
        enabled: false,
        folderId: null,
      },
      {
        id: 'sc_3',
        name: 'WinTrigger.js',
        code: 'console.log("win");',
        enabled: true,
        folderId: null,
      },
    ],
  });

  const bundle = convertBxToBloxdOutputs(serializeBxExport(bx));
  assert.equal(bundle.sourceFormat, 'bx');
  assert.equal(bundle.schematicFile.filename, 'ParkourPlace.bloxdschem');

  const cleanSchem = JSON.parse(bundle.schematicFile.content);
  assert.equal(cleanSchem.format, 'bloxd-schematic');
  assert.equal(cleanSchem.blocks.length, 3);
  assert.equal('scripts' in cleanSchem, false);
  assert.equal('folders' in cleanSchem, false);

  assert.equal(bundle.scriptFiles.length, 4);
  assert.equal(bundle.scriptFiles[0].filename, 'index.js');
  assert.equal(bundle.scriptFiles[0].id, 'generated_index');

  assert.equal(bundle.scriptFiles[1].filename, 'InteractPrompt.js');
  assert.equal(bundle.scriptFiles[1].folderName, 'UI');
  assert.equal(bundle.scriptFiles[1].enabled, true);
  assert.equal(bundle.scriptFiles[1].content, 'const x = 1;');

  assert.equal(bundle.scriptFiles[2].filename, 'InteractPrompt_2.js');
  assert.equal(bundle.scriptFiles[2].folderName, null);
  assert.equal(bundle.scriptFiles[2].enabled, false);
  assert.equal(bundle.scriptFiles[2].content, 'const x = 2;');

  assert.equal(bundle.scriptFiles[3].filename, 'WinTrigger.js');
  assert.equal(bundle.scriptFiles[3].content, 'console.log("win");');
});

test('convertBxToBloxdOutputs keeps custom index.ts first, preserves .ts extension, and builds shop.js using folder as categoryKey', () => {
  const bx = buildBxExport(makeSampleVoxels(), {
    name: 'ShopWorld',
    author: 'Tester',
    description: 'Shop & TS conversion test',
    spawnPoint: { x: 0, y: 1, z: 0 },
    gameMode: 'Creative',
    skyPreset: 'day',
    folders: [{ id: 'f_weapons', name: 'Weapons', isOpen: true }],
    scripts: [
      {
        id: 'sc_ts',
        name: 'TypedHelper.ts',
        code: 'export const bonus: number = 5;',
        enabled: true,
        folderId: null,
        language: 'typescript',
        kind: 'script',
      },
      {
        id: 'sc_shop',
        name: 'SwordItem',
        code: '// generated',
        enabled: true,
        folderId: 'f_weapons',
        language: 'javascript',
        kind: 'shop_item',
        shopItem: {
          itemKey: 'iron_sword',
          image: 'Iron Sword',
          cost: 25,
          currency: 'Gold Coin',
          customTitle: 'Iron Sword',
          description: 'Reliable blade',
          canBuy: true,
        },
      },
      {
        id: 'sc_index',
        name: 'index',
        code: 'onPlayerJoin = (id: PlayerId) => {};',
        enabled: true,
        folderId: null,
        language: 'typescript',
        kind: 'index',
      },
    ],
  });

  const bundle = convertBxToBloxdOutputs(serializeBxExport(bx));
  assert.equal(bundle.schematicFile.filename, 'ShopWorld.bloxdschem');
  assert.equal(bundle.scriptFiles[0].filename, 'index.ts');
  assert.equal(bundle.scriptFiles[1].filename, 'TypedHelper.ts');
  const shopFile = bundle.scriptFiles.find((f) => f.filename === 'shop.js');
  assert.ok(shopFile, 'Expected generated shop.js file');
  assert.ok(shopFile!.content.includes('api.createShopItem("Weapons", "iron_sword"'));
  assert.ok(shopFile!.content.includes('"image": "Iron Sword"'));
  assert.ok(shopFile!.content.includes('"cost": 25'));
});

test('parseBxExport accepts legacy .bloxdschem files and rejects invalid inputs', () => {
  const legacyJson = JSON.stringify({
    format: 'bloxd-schematic',
    version: '1.2.0',
    name: 'LegacyBuild',
    author: 'OldUser',
    description: 'Old format',
    createdAt: '2026-01-01T00:00:00.000Z',
    dimensions: { width: 1, height: 1, depth: 1 },
    bounds: { minX: 0, minY: 0, minZ: 0, maxX: 0, maxY: 0, maxZ: 0 },
    origin: { x: 0, y: 0, z: 0 },
    spawnPoint: { x: 0, y: 1, z: 0 },
    gameMode: 'Creative',
    environment: { skyPreset: 'day', fogColor: '#a0c8f0', ambientLight: 0.6, shadows: true },
    palette: ['stone'],
    blocks: [{ x: 0, y: 0, z: 0, id: 0 }],
    scripts: [{ id: 's1', name: 'OldScript', code: 'const a = 1;', enabled: true }],
    metadata: { totalBlocks: 1, generator: 'Test', tags: [] },
  });

  const parsed = parseBxExport(legacyJson);
  assert.equal(parsed.sourceFormat, 'bloxdschem');
  assert.equal(parsed.bx.name, 'LegacyBuild');
  assert.equal(parsed.voxels.size, 1);
  assert.equal(parsed.scripts[0].name, 'OldScript');

  const bundle = convertBxToBloxdOutputs(legacyJson);
  assert.equal(bundle.sourceFormat, 'bloxdschem');
  assert.equal(bundle.schematicFile.filename, 'LegacyBuild.bloxdschem');
  assert.equal(bundle.scriptFiles[0].filename, 'index.js');
  assert.equal(bundle.scriptFiles[1].filename, 'OldScript.js');

  assert.throws(() => parseBxExport('not json'), /not valid JSON/i);
  assert.throws(() => parseBxExport('{}'), /Invalid/i);
  assert.throws(
    () => parseBxExport(JSON.stringify({ format: 'bloxd-studio-export', schematic: {} })),
    /missing schematic palette/i
  );
});
