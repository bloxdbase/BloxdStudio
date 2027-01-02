import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import JSZip from 'jszip';
import { INITIAL_SCRIPTS } from '../src/data/starterScripts.ts';
import { BLOXD_BLOCKS } from '../src/data/blockDefinitions.ts';
import { BLOXD_PREFABS } from '../src/data/prefabs.ts';
import { BloxdScriptRuntime, runScriptOnPlace1 } from '../src/utils/bloxdScriptRuntime.ts';
import { expandBlueprintSteps } from '../src/utils/blueprints.ts';
import { buildWindowsBundleZip, sanitizeWindowsAppUrl } from '../src/utils/windowsPackage.ts';
import { buildMacOsBundleZip } from '../src/utils/macosPackage.ts';
import { getAllBloxdyTextureFilenames } from '../src/data/bloxdyTextureFiles.ts';
import {
  buildAssistantContext,
  buildAssistantSystemInstruction,
  formatAssistantPrompt,
  mapGeminiError,
  normalizeAssistantResponse,
  parseInlineMarkdown,
  parseMarkdownBlocks,
  sanitizeHistory,
  sanitizeScriptName,
  summarizeVoxelActions,
  tokenizeJsLine,
} from '../src/utils/assistantHelpers.ts';
import {
  BLOXD_GLOBALS,
  BLOXD_GLOBAL_CALLBACKS,
  BLOXD_GAME_API_PROPERTIES,
  BLOXD_GAME_API_METHODS,
  BLOXD_MOB_SETTINGS,
  BLOXD_OTHER_ENTITY_SETTINGS,
} from '../src/data/bloxdApiCatalog.ts';

test('sanitizeScriptName strips .js suffix, trims, and falls back safely', () => {
  assert.equal(sanitizeScriptName('CheckpointSystem.js'), 'CheckpointSystem');
  assert.equal(sanitizeScriptName('  DoorTrigger.JS  '), 'DoorTrigger');
  assert.equal(sanitizeScriptName('folder/MyScript.js'), 'folder MyScript');
  assert.equal(sanitizeScriptName(''), 'Script');
  assert.equal(sanitizeScriptName(undefined), 'Script');
  assert.equal(sanitizeScriptName('.js'), 'Script');
});

test('buildAssistantContext captures world, scripts, active script, and errors safely', () => {
  const longCode = 'const x = 1;\n'.repeat(1200);
  const errors = Array.from({ length: 12 }, (_, i) => ({
    text: `Runtime error #${i + 1}`,
    timestamp: 1000 + i,
  }));

  const ctx = buildAssistantContext({
    worldName: 'Castle Arena',
    voxelsCount: 240,
    worldDimensions: { width: 12, height: 8, depth: 10 },
    skyPreset: 'sunset',
    spawnPoint: { x: 1.2, y: 2.8, z: -3.4 },
    activeBlockId: 'stone_brick',
    activeTool: 'box',
    hoverCoord: { x: 4, y: 2, z: -1 },
    hoverBlockId: 'glass',
    folders: [{ id: 'f1', name: 'Gameplay' }],
    scripts: [
      { id: 's1', name: 'InteractPrompt.js', code: 'line1\nline2', enabled: true, folderId: 'f1' },
    ],
    activeScript: {
      id: 's1',
      name: 'InteractPrompt.js',
      code: longCode,
      enabled: true,
      folderId: 'f1',
    },
    recentErrors: errors,
  });

  assert.equal(ctx.worldName, 'Castle Arena');
  assert.equal(ctx.voxelsCount, 240);
  assert.deepEqual(ctx.worldDimensions, { width: 12, height: 8, depth: 10 });
  assert.equal(ctx.skyPreset, 'sunset');
  assert.deepEqual(ctx.spawnPoint, { x: 1, y: 3, z: -3 });
  assert.equal(ctx.scripts[0].name, 'InteractPrompt');
  assert.equal(ctx.scripts[0].folderName, 'Gameplay');
  assert.equal(ctx.scripts[0].lineCount, 2);
  assert.equal(ctx.activeScript?.codeTruncated, true);
  assert.ok((ctx.activeScript?.code.length ?? 0) <= 12000);
  assert.equal(ctx.recentErrors.length, 8);
  assert.equal(ctx.recentErrors[0].text, 'Runtime error #5');
});

test('buildAssistantContext handles empty input with safe defaults', () => {
  const ctx = buildAssistantContext({});
  assert.equal(ctx.worldName, 'Place1');
  assert.equal(ctx.voxelsCount, 0);
  assert.equal(ctx.activeBlockId, 'stone_brick');
  assert.equal(ctx.activeScript, null);
  assert.deepEqual(ctx.scripts, []);
  assert.deepEqual(ctx.recentErrors, []);
});

test('normalizeAssistantResponse strips .js, validates actions, and enforces active script for updates', () => {
  const context = buildAssistantContext({
    activeBlockId: 'maple_planks',
    activeScript: { id: 'script_1', name: 'DoorSystem', code: '// old', enabled: true },
  });

  const normalized = normalizeAssistantResponse(
    {
      mode: 'edit',
      message: '### Updated DoorSystem',
      script: {
        name: 'DoorSystem.js',
        code: 'api.sendMessage(myId, "hi");',
        targetMode: 'update',
        targetScriptId: 'script_1',
        folderName: 'Gameplay',
        assumptions: ['Door sits at (0, 1, -3)', ''],
      },
      actions: [
        { type: 'add', x: 1.4, y: 2.6, z: 3, blockId: 'stone_brick' },
        { type: 'add', x: 0, y: 0, z: 0, blockId: 'not_a_real_block' },
        { type: 'remove', x: -1, y: 0, z: 2 },
        { type: 'invalid', x: 0, y: 0, z: 0 },
        { type: 'add', x: Number.NaN, y: 0, z: 0 },
      ],
    },
    context
  );

  assert.equal(normalized.mode, 'edit');
  assert.equal(normalized.script?.name, 'DoorSystem');
  assert.equal(normalized.script?.targetMode, 'update');
  assert.equal(normalized.script?.targetScriptId, 'script_1');
  assert.deepEqual(normalized.script?.assumptions, ['Door sits at (0, 1, -3)']);
  assert.equal(normalized.actions.length, 3);
  assert.deepEqual(normalized.actions[0], { type: 'add', x: 1, y: 3, z: 3, blockId: 'stone_brick' });
  assert.deepEqual(normalized.actions[1], { type: 'add', x: 0, y: 0, z: 0, blockId: 'maple_planks' });
  assert.deepEqual(normalized.actions[2], { type: 'remove', x: -1, y: 0, z: 2 });

  // Without an open active script, update requests safely downgrade to 'new'
  const withoutActive = normalizeAssistantResponse(
    {
      mode: 'code',
      message: 'New script',
      script: { name: 'Helper.js', code: 'console.log(1);', targetMode: 'update' },
    },
    buildAssistantContext({})
  );
  assert.equal(withoutActive.script?.targetMode, 'new');
  assert.equal(withoutActive.script?.targetScriptId, undefined);
  assert.equal(withoutActive.script?.name, 'Helper');
});

test('summarizeVoxelActions aggregates block counts cleanly', () => {
  const summary = summarizeVoxelActions([
    { type: 'add', x: 0, y: 0, z: 0, blockId: 'stone_brick' },
    { type: 'add', x: 1, y: 0, z: 0, blockId: 'stone_brick' },
    { type: 'add', x: 0, y: 1, z: 0, blockId: 'glass' },
    { type: 'remove', x: 2, y: 0, z: 0 },
  ]);
  assert.deepEqual(summary, [
    { blockId: 'stone_brick', count: 2, type: 'add' },
    { blockId: 'glass', count: 1, type: 'add' },
    { blockId: 'air', count: 1, type: 'remove' },
  ]);
});

test('sanitizeHistory keeps only valid user/assistant turns within bounds', () => {
  const turns = sanitizeHistory([
    { role: 'system', text: 'ignore me' },
    { role: 'user', text: 'Hello' },
    { role: 'assistant', text: 'Hi there' },
    { role: 'user', text: '   ' },
  ]);
  assert.deepEqual(turns, [
    { role: 'user', text: 'Hello' },
    { role: 'assistant', text: 'Hi there' },
  ]);
});

test('formatAssistantPrompt and system instruction include key project & API context', () => {
  const ctx = buildAssistantContext({
    worldName: 'ObbyRealm',
    activeScript: { id: 's1', name: 'Checkpoint', code: 'const cp = 1;', enabled: true },
    recentErrors: [{ text: '[Checkpoint] Error: foo is not defined', timestamp: 1 }],
  });
  const prompt = formatAssistantPrompt('Fix this bug', ctx, [
    { role: 'user', text: 'Previous question' },
  ]);
  assert.ok(prompt.includes('World Name: ObbyRealm'));
  assert.ok(prompt.includes('const cp = 1;'));
  assert.ok(prompt.includes('[Checkpoint] Error: foo is not defined'));
  assert.ok(prompt.includes('Previous question'));
  assert.ok(prompt.includes('Fix this bug'));

  const sys = buildAssistantSystemInstruction();
  assert.ok(sys.includes('setTargetedPlayerSettingForEveryone'));
  assert.ok(sys.includes('interactionPrompt'));
  assert.ok(sys.includes('Never append ".js"'));
});

test('parseMarkdownBlocks and parseInlineMarkdown parse safely without HTML injection', () => {
  const md = [
    '### Fix Summary',
    '',
    'Updated **DoorSystem** using `api.setBlock`.',
    '',
    '- Preserved *existing* logic',
    '- Removed <script>alert(1)</script>',
    '',
    '```js',
    'const entityId = targetEId;',
    'api.setTargetedPlayerSettingForEveryone(entityId, "interactionPrompt", "Interact");',
    '```',
  ].join('\n');

  const blocks = parseMarkdownBlocks(md);
  assert.equal(blocks[0].type, 'heading');
  assert.equal(blocks[1].type, 'paragraph');
  assert.equal(blocks[2].type, 'unordered_list');
  assert.equal(blocks[3].type, 'code_block');
  if (blocks[3].type === 'code_block') {
    assert.equal(blocks[3].language, 'js');
    assert.ok(blocks[3].code.includes('interactionPrompt'));
  }

  const inline = parseInlineMarkdown('Use **bold**, *italic*, `code`, and <img src=x>');
  assert.deepEqual(inline, [
    { type: 'text', value: 'Use ' },
    { type: 'bold', value: 'bold' },
    { type: 'text', value: ', ' },
    { type: 'italic', value: 'italic' },
    { type: 'text', value: ', ' },
    { type: 'code', value: 'code' },
    { type: 'text', value: ', and <img src=x>' },
  ]);
});

test('tokenizeJsLine identifies keywords, strings, comments, numbers, and Bloxd APIs', () => {
  const tokens = tokenizeJsLine(
    'const count = 42; api.sendMessage(myId, "hi"); // note'
  );
  assert.ok(tokens.some((t) => t.kind === 'keyword' && t.value === 'const'));
  assert.ok(tokens.some((t) => t.kind === 'number' && t.value === '42'));
  assert.ok(tokens.some((t) => t.kind === 'api' && t.value === 'api'));
  assert.ok(tokens.some((t) => t.kind === 'string' && t.value === '"hi"'));
  assert.ok(tokens.some((t) => t.kind === 'comment' && t.value === '// note'));
});

test('mapGeminiError classifies status codes and references Settings > Secrets', () => {
  const invalidKey = mapGeminiError(Object.assign(new Error('API_KEY_INVALID'), { status: 400 }));
  assert.equal(invalidKey.status, 400);
  assert.ok(invalidKey.message.includes('Settings > Secrets'));

  const denied = mapGeminiError(Object.assign(new Error('PERMISSION_DENIED'), { status: 403 }));
  assert.equal(denied.status, 403);
  assert.ok(denied.message.includes('Settings > Secrets'));

  const quota = mapGeminiError(Object.assign(new Error('RESOURCE_EXHAUSTED'), { status: 429 }));
  assert.equal(quota.status, 429);
  assert.ok(quota.message.includes('Settings > Secrets'));

  const timeout = mapGeminiError(new Error('Bloxd Studio AI request timed out'));
  assert.equal(timeout.status, 504);

  const notFound = mapGeminiError(Object.assign(new Error('Model missing'), { status: 404 }));
  assert.equal(notFound.status, 404);
});

test('assistant system instruction and tokenizer include all Bloxd globals.d.ts callbacks and GameApi methods', () => {
  assert.equal(BLOXD_GLOBALS.length, 6);
  assert.equal(BLOXD_GLOBAL_CALLBACKS.length, 89);
  assert.equal(BLOXD_GAME_API_PROPERTIES.length, 3);
  assert.equal(BLOXD_GAME_API_METHODS.length, 258);
  assert.equal(BLOXD_MOB_SETTINGS.length, 66);
  assert.equal(BLOXD_OTHER_ENTITY_SETTINGS.length, 19);

  const sys = buildAssistantSystemInstruction();
  for (const g of BLOXD_GLOBALS) {
    assert.ok(sys.includes(g), `Missing global ${g} in system instruction`);
  }
  for (const cb of BLOXD_GLOBAL_CALLBACKS) {
    assert.ok(sys.includes(cb), `Missing callback ${cb} in system instruction`);
  }
  for (const prop of BLOXD_GAME_API_PROPERTIES) {
    assert.ok(sys.includes(prop), `Missing GameApi property ${prop} in system instruction`);
  }
  for (const method of BLOXD_GAME_API_METHODS) {
    assert.ok(sys.includes(method), `Missing GameApi method ${method} in system instruction`);
  }
  for (const setting of BLOXD_MOB_SETTINGS) {
    assert.ok(sys.includes(setting), `Missing MobSetting ${setting} in system instruction`);
  }
  for (const setting of BLOXD_OTHER_ENTITY_SETTINGS) {
    assert.ok(sys.includes(setting), `Missing OtherEntitySetting ${setting} in system instruction`);
  }

  for (const monMethod of [
    'getProductInfo',
    'getMembershipInfo',
    'getPlayerMemberships',
    'promptProductPurchase',
    'promptMembershipPurchase',
  ]) {
    assert.ok(sys.includes(monMethod), `Missing Monetisation method ${monMethod}`);
  }
  for (const monCb of [
    'onPlayerProductPurchased',
    'onPlayerJoinProductRefund',
    'onPlayerMembershipChanged',
    'onPurchasePromptClosed',
  ]) {
    assert.ok(sys.includes(monCb), `Missing Monetisation callback ${monCb}`);
  }

  const tokens = tokenizeJsLine(
    'function onPlayerAttemptAltAction(playerId) { onPlayerProductPurchased(); onPurchasePromptClosed(); return doPeriodicSave(); }'
  );
  assert.ok(tokens.some((t) => t.kind === 'api' && t.value === 'onPlayerAttemptAltAction'));
  assert.ok(tokens.some((t) => t.kind === 'api' && t.value === 'onPlayerProductPurchased'));
  assert.ok(tokens.some((t) => t.kind === 'api' && t.value === 'onPurchasePromptClosed'));
  assert.ok(tokens.some((t) => t.kind === 'api' && t.value === 'doPeriodicSave'));
});

test('api.setInterval is absent from GameApi, starter scripts, and runtime; tick and monetisation events work', () => {
  const indexDts = readFileSync('public/bloxd-node-modules/@bloxd/index.d.ts', 'utf8');
  assert.equal(/^\s*(setInterval|clearInterval|setTimeout|clearTimeout)\s*\(/m.test(indexDts), false);

  for (const script of INITIAL_SCRIPTS) {
    assert.equal(script.code.includes('api.setInterval'), false, `${script.name} must not call api.setInterval`);
    assert.equal(script.code.includes('api.setTimeout'), false, `${script.name} must not call api.setTimeout`);
  }
  const doorScript = INITIAL_SCRIPTS.find((s) => s.name === 'AutomaticDoorTrigger');
  assert.ok(doorScript && doorScript.code.includes('tick = (ms) =>'));

  const sys = buildAssistantSystemInstruction();
  assert.ok(sys.includes('DO NOT exist'));
  assert.ok(sys.includes('tick = (ms) =>'));

  const logs: string[] = [];
  const runtime = new BloxdScriptRuntime(
    [
      {
        id: 'test_mon',
        name: 'MonTest',
        enabled: true,
        code: `
          let hasSetInterval = typeof api.setInterval;
          let ticks = 0;
          let bought = "";
          let memChanged = "";
          let closed = [];
          onPlayerProductPurchased = (pid, prodId, promptId, isTest) => {
            bought = prodId + ":" + isTest;
          };
          onPlayerMembershipChanged = (pid, memId, active, isTest) => {
            memChanged = memId + ":" + active + ":" + isTest;
          };
          onPurchasePromptClosed = (pid, promptId, outcome) => {
            closed.push(outcome);
          };
          tick = (ms) => {
            ticks += 1;
            if (ticks === 1) {
              const prod = api.getProductInfo("diamonds_10");
              const mem = api.getMembershipInfo("vip");
              api.promptProductPurchase("local_player", prod.id);
              api.promptMembershipPurchase("local_player", mem.id);
              const list = api.getPlayerMemberships("local_player");
              console.log(hasSetInterval, bought, memChanged, closed.join(","), list.join(","));
            }
          };
        `,
      },
    ],
    { x: 0, y: 1, z: 0 },
    {
      getPlayVoxels: () => new Map(),
      setPlayVoxel: () => {},
      getPlayerPos: () => ({ x: 0, y: 1, z: 0 }),
      getPlayerLook: () => ({ x: 0, y: 0, z: 1 }),
      teleportPlayer: () => {},
      applyImpulse: () => {},
      setPlayerHealth: () => {},
      getPlayerHealth: () => 20,
      togglePlayerFly: () => false,
      setSpawnPoint: () => {},
      setPlaySky: () => {},
      playSound: () => {},
      onChatLog: (msg) => logs.push(msg.text),
      onActionMessage: () => {},
      onInteractionPromptChanged: () => {},
    }
  );

  runtime.start();
  runtime.triggerTick(0.05);
  runtime.stop();

  const summaryLog = logs.find((line) => line.startsWith('undefined '));
  assert.equal(summaryLog, 'undefined diamonds_10:true vip:true:true purchased,purchased vip');
});

test('starter scripts and TopRibbon use only real Bloxd.io APIs and runScriptOnPlace1 edits Place1 voxels', () => {
  const fakeApiPattern =
    /api\.(onPlayerStep|onPlayerTick|onChatCommand|sendChat|broadcastChat|sendActionMessage|teleport|setWorldTime|getPlayers)\b/;

  for (const script of INITIAL_SCRIPTS) {
    assert.equal(
      fakeApiPattern.test(script.code),
      false,
      `${script.name} contains a fake API call`
    );
  }
  const topRibbon = readFileSync('src/components/studio/TopRibbon.tsx', 'utf8');
  assert.equal(fakeApiPattern.test(topRibbon), false, 'TopRibbon.tsx contains a fake API call');

  const appSrc = readFileSync('src/App.tsx', 'utf8');
  assert.equal(fakeApiPattern.test(appSrc), false, 'App.tsx contains a fake API call');

  // Verify official Bloxd.io callbacks & GameApi methods execute properly in BloxdScriptRuntime
  const chat: string[] = [];
  const messages: string[] = [];
  let lastImpulse = [0, 0, 0];
  let lastPos = [0, 1, 0];
  const world = new Map<string, { blockId: string }>();

  const rt = new BloxdScriptRuntime(
    [
      {
        id: 'real_api',
        name: 'RealApiTest',
        enabled: true,
        code: `
          onBlockStandStart = (playerId, x, y, z, blockName) => {
            if (blockName === "Jump Pad") {
              api.applyImpulse(playerId, 0, 16, 0);
              api.sendFlyingMiddleMessage(playerId, "Boing!", 2, 1000);
            }
          };
          playerCommand = (playerId, command) => {
            if (command === "go") {
              api.setPosition(playerId, 5, 4, 3);
              api.sendMessage(playerId, "Moved!");
              return true;
            }
            return false;
          };
          api.setBlock(2, 1, 2, "Stone Bricks");
        `,
      },
    ],
    { x: 0, y: 1, z: 0 },
    {
      getPlayVoxels: () => world,
      setPlayVoxel: (x, y, z, blockId) => {
        const key = `${x},${y},${z}`;
        if (blockId === 'air') world.delete(key);
        else world.set(key, { blockId });
      },
      getPlayerPos: () => ({ x: lastPos[0], y: lastPos[1], z: lastPos[2] }),
      getPlayerLook: () => ({ x: 0, y: 0, z: -1 }),
      teleportPlayer: (x, y, z) => {
        lastPos = [x, y, z];
      },
      applyImpulse: (x, y, z) => {
        lastImpulse = [x, y, z];
      },
      setPlayerHealth: () => {},
      getPlayerHealth: () => 20,
      togglePlayerFly: () => false,
      setSpawnPoint: () => {},
      setPlaySky: () => {},
      playSound: () => {},
      onChatLog: (m) => chat.push(m.text),
      onActionMessage: (t) => messages.push(t),
      onInteractionPromptChanged: () => {},
    }
  );

  rt.start();
  assert.equal(world.get('2,1,2')?.blockId, 'stone_brick');
  rt.triggerStep(0, 0, 0, 'jump_pad');
  assert.deepEqual(lastImpulse, [0, 16, 0]);
  assert.deepEqual(messages, ['Boing!']);
  rt.triggerChat('/go');
  assert.deepEqual(lastPos, [5, 4, 3]);
  assert.ok(chat.includes('Moved!'));
  rt.stop();

  // Verify runScriptOnPlace1 directly edits Place1 voxels
  const place1 = new Map<string, { blockId: string }>();
  const placeResult = runScriptOnPlace1(
    {
      id: 'place_builder',
      name: 'BuildPad',
      enabled: true,
      code: `
        api.setBlockRect([0, 0, 0], [1, 0, 1], "Gold Block");
        api.setBlock([0, 0, 0], "Air");
      `,
    },
    place1,
    { x: 0, y: 1, z: 0 }
  );
  assert.equal(placeResult.error, undefined);
  assert.equal(placeResult.added.size, 3);
  assert.equal(placeResult.added.get('1,0,1')?.blockId, 'gold_block');
  assert.equal(placeResult.added.has('0,0,0'), false);
});

test('INITIAL_SCRIPTS contains main index entry script and expandBlueprintSteps builds prefabs and primitives', () => {
  const indexScript = INITIAL_SCRIPTS.find((s) => s.name === 'index' && s.kind === 'index');
  assert.ok(indexScript, 'Expected main index script in INITIAL_SCRIPTS');
  assert.ok(indexScript!.code.includes('onPlayerJoin'));

  const actions = expandBlueprintSteps([
    { kind: 'floor', x1: -2, y1: 0, z1: -2, x2: 2, y2: 0, z2: 2, blockId: 'grass_block' },
    { kind: 'tree', x: 0, y: 1, z: 0, height: 4 },
    { kind: 'prefab', prefabId: 'cozy_cottage', x: 10, y: 0, z: 0 },
  ]);
  assert.ok(actions.length > 50, `Expected >50 blueprint voxels, got ${actions.length}`);
  assert.ok(actions.some((a) => a.type === 'add' && a.x === 0 && a.y === 0 && a.z === 0 && a.blockId === 'grass_block'));
  assert.ok(actions.some((a) => a.type === 'add' && a.x === 0 && a.y === 1 && a.z === 0 && a.blockId === 'maple_log'));
});

test('BLOXD_BLOCKS, prefabs, and starter scripts contain only authentic Bloxd.io blocks (no Oak or Birch)', () => {
  const forbiddenPattern = /\b(oak|birch|cobblestone|glowstone|sea lantern|slime block|checkpoint flag)\b/i;
  for (const b of BLOXD_BLOCKS) {
    assert.equal(forbiddenPattern.test(b.id), false, `Block ID ${b.id} is not a Bloxd block`);
    assert.equal(forbiddenPattern.test(b.name), false, `Block name "${b.name}" is not an official Bloxd block name`);
  }
  const validIds = new Set(BLOXD_BLOCKS.map((b) => b.id));
  for (const prefab of BLOXD_PREFABS) {
    assert.equal(forbiddenPattern.test(prefab.description), false, `Prefab ${prefab.id} description uses non-Bloxd block`);
    for (const v of prefab.voxels) {
      assert.ok(validIds.has(v.blockId), `Prefab ${prefab.id} uses unknown blockId "${v.blockId}"`);
    }
  }
  for (const s of INITIAL_SCRIPTS) {
    assert.equal(forbiddenPattern.test(s.code), false, `Starter script ${s.name} references non-Bloxd block`);
  }
});

test('Bloxd Studio AI branding and Windows desktop download bundle are intact', async () => {
  const sys = buildAssistantSystemInstruction();
  assert.ok(sys.includes('Bloxd Studio AI'));
  assert.ok(sys.includes('Never refer to yourself as Gemini'));

  const uiFiles = [
    'src/App.tsx',
    'src/components/studio/TopRibbon.tsx',
    'src/components/studio/AIAssistantPanel.tsx',
    'src/components/studio/ExportModal.tsx',
    'src/components/studio/WorldSettingsModal.tsx',
    'src/components/studio/DesktopDownloadModal.tsx',
  ];
  for (const path of uiFiles) {
    const content = readFileSync(path, 'utf8');
    assert.equal(/gemini ai|ask gemini/i.test(content), false, `Legacy Gemini UI label found in ${path}`);
  }

  assert.equal(sanitizeWindowsAppUrl('https://studio.example.com/'), 'https://studio.example.com');
  assert.equal(sanitizeWindowsAppUrl('https://bad\n"url'), 'http://localhost:3000');

  const zipBuf = await buildWindowsBundleZip({
    appUrl: 'https://studio.example.com',
    iconPngBuffer: Buffer.from([137, 80, 78, 71]),
  });
  const parsed = await JSZip.loadAsync(zipBuf);
  const expectedFiles = [
    'Install Bloxd Studio (Windows).bat',
    'Launch Bloxd Studio.bat',
    'Uninstall Bloxd Studio (Windows).bat',
    'scripts/Install-BloxdStudio.ps1',
    'electron/main.cjs',
    'electron/package.json',
    'electron/Build-Windows-EXE.bat',
    'README-WINDOWS.txt',
    'assets/bloxd_studio_logo.png',
    'electron/bloxd_studio_logo.png',
  ];
  for (const entry of expectedFiles) {
    assert.ok(parsed.file(entry), `Missing ${entry} in Windows ZIP`);
  }
  const batText = await parsed.file('Install Bloxd Studio (Windows).bat')!.async('string');
  assert.ok(batText.includes('https://studio.example.com'));

  // macOS bundle check
  const macZipBuf = await buildMacOsBundleZip({
    appUrl: 'https://studio.example.com',
    iconPngBuffer: Buffer.from([137, 80, 78, 71]),
  });
  const macParsed = await JSZip.loadAsync(macZipBuf);
  for (const entry of [
    'Install Bloxd Studio (macOS).command',
    'Launch Bloxd Studio.command',
    'Uninstall Bloxd Studio (macOS).command',
    'electron/main.cjs',
    'electron/package.json',
    'electron/Build-macOS-DMG.command',
    'README-MACOS.txt',
    'assets/bloxd_studio_logo.png',
    'electron/bloxd_studio_logo.png',
  ]) {
    assert.ok(macParsed.file(entry), `Missing ${entry} in macOS ZIP`);
  }
  const macInstall = await macParsed.file('Install Bloxd Studio (macOS).command')!.async('string');
  assert.ok(macInstall.includes('https://studio.example.com'));
  assert.ok(macInstall.includes('AppIcon.icns'));

  // TopRibbon has dedicated DOWNLOAD tab
  const ribbonSrc = readFileSync('src/components/studio/TopRibbon.tsx', 'utf8');
  assert.ok(ribbonSrc.includes("{ id: 'download', label: 'DOWNLOAD' }"));

  // Texture filenames list is non-empty for single-request bundling
  assert.ok(getAllBloxdyTextureFilenames().length >= 40);
});



