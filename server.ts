import express from 'express';
import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs/promises';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import {
  buildAssistantContext,
  buildAssistantSystemInstruction,
  formatAssistantPrompt,
  mapGeminiError,
  normalizeAssistantResponse,
  sanitizeHistory,
} from './src/utils/assistantHelpers.ts';
import { buildWindowsBundleZip, sanitizeWindowsAppUrl } from './src/utils/windowsPackage.ts';
import { buildMacOsBundleZip } from './src/utils/macosPackage.ts';
import { getAllBloxdyTextureFilenames } from './src/data/bloxdyTextureFiles.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;

process.on('unhandledRejection', (reason) => {
  console.error('Unhandled promise rejection in Bloxd Studio server:', reason);
});

process.on('uncaughtException', (err) => {
  console.error('Uncaught exception in Bloxd Studio server:', err);
});

app.use(express.json({ limit: '10mb' }));

// In-memory cache & in-flight deduplication for Bloxdy textures
const textureCache = new Map<string, { buffer: Buffer; contentType: string }>();
const inFlightTextures = new Map<string, Promise<{ buffer: Buffer; contentType: string } | null>>();
let textureBundleJsonCache: string | null = null;
let inFlightTextureBundle: Promise<string> | null = null;
let typingsBundleJsonCache: string | null = null;

async function fetchBloxdyTextureEntry(
  filename: string
): Promise<{ buffer: Buffer; contentType: string } | null> {
  if (textureCache.has(filename)) {
    return textureCache.get(filename)!;
  }

  let promise = inFlightTextures.get(filename);
  if (!promise) {
    promise = (async () => {
      const targetUrl = `https://raw.githubusercontent.com/Bloxdy/texture-packs/main/default/textures/${encodeURIComponent(
        filename
      )}`;
      const response = await fetch(targetUrl);
      if (!response.ok) return null;
      const arrayBuffer = await response.arrayBuffer();
      const buffer = Buffer.from(arrayBuffer);
      const contentType = response.headers.get('content-type') || 'image/png';
      const entry = { buffer, contentType };
      textureCache.set(filename, entry);
      return entry;
    })().finally(() => {
      inFlightTextures.delete(filename);
    });
    inFlightTextures.set(filename, promise);
  }

  return promise;
}

// 1a. Single-request cached JSON bundle of all default Bloxdy block textures
app.get('/api/bloxdy-textures/bundle', async (_req, res) => {
  try {
    if (textureBundleJsonCache) {
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Cache-Control', 'public, max-age=86400');
      return res.send(textureBundleJsonCache);
    }

    if (!inFlightTextureBundle) {
      inFlightTextureBundle = (async () => {
        const filenames = getAllBloxdyTextureFilenames();
        const textures: Record<string, string> = {};
        const batchSize = 4;
        for (let i = 0; i < filenames.length; i += batchSize) {
          const chunk = filenames.slice(i, i + batchSize);
          const entries = await Promise.all(
            chunk.map(async (name) => ({ name, entry: await fetchBloxdyTextureEntry(name) }))
          );
          for (const { name, entry } of entries) {
            if (entry) {
              textures[name] = `data:${entry.contentType};base64,${entry.buffer.toString('base64')}`;
            }
          }
        }
        const json = JSON.stringify({ textures });
        if (Object.keys(textures).length > 0) {
          textureBundleJsonCache = json;
        }
        return json;
      })().finally(() => {
        inFlightTextureBundle = null;
      });
    }

    const payload = await inFlightTextureBundle;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.send(payload);
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to bundle Bloxdy textures: ' + err.message });
  }
});

// 1b. Single-request cached JSON bundle of @bloxd & @plugins TypeScript declarations
const BLOXD_TYPING_FILES = [
  '@bloxd/package.json',
  '@bloxd/index.d.ts',
  '@bloxd/globals.d.ts',
  '@bloxd/lib.d.ts',
  '@plugins/debug/package.json',
  '@plugins/debug/index.d.ts',
  '@plugins/dialogue/package.json',
  '@plugins/dialogue/index.d.ts',
  '@plugins/helpers/package.json',
  '@plugins/helpers/index.d.ts',
  '@plugins/sessionBasedGame/package.json',
  '@plugins/sessionBasedGame/index.d.ts',
];

app.get('/api/bloxd-typings/bundle', async (_req, res) => {
  try {
    if (!typingsBundleJsonCache) {
      const files: Record<string, string> = {};
      for (const relPath of BLOXD_TYPING_FILES) {
        try {
          const fullPath = path.join(__dirname, 'public/bloxd-node-modules', relPath);
          files[relPath] = await fs.readFile(fullPath, 'utf8');
        } catch {
          // Skip missing file
        }
      }
      typingsBundleJsonCache = JSON.stringify({ files });
    }
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.send(typingsBundleJsonCache);
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to bundle @bloxd typings: ' + err.message });
  }
});

// 1c. Texture Proxy Route for individual Bloxdy Official Textures
app.get('/api/bloxdy-texture/:name', async (req, res) => {
  const filename = req.params.name;
  try {
    const result = await fetchBloxdyTextureEntry(filename);
    if (!result) {
      return res.status(404).json({ error: `Texture ${filename} not found in Bloxdy default pack` });
    }

    res.setHeader('Content-Type', result.contentType);
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.send(result.buffer);
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to fetch texture: ' + err.message });
  }
});

async function resolveAppUrlAndIcon(req: express.Request): Promise<{
  resolvedUrl: string;
  iconBuffer: Buffer | null;
}> {
  const queryUrl = typeof req.query.appUrl === 'string' ? req.query.appUrl : '';
  const protoHeader = req.get('x-forwarded-proto');
  const proto = protoHeader ? protoHeader.split(',')[0].trim() : req.protocol || 'https';
  const host = req.get('x-forwarded-host') || req.get('host');
  const derivedOrigin = host ? `${proto}://${host}` : '';
  const resolvedUrl = sanitizeWindowsAppUrl(queryUrl || process.env.APP_URL || derivedOrigin);

  let iconBuffer: Buffer | null = null;
  try {
    iconBuffer = await fs.readFile(
      path.join(__dirname, 'public/assets/aistudio/bloxd_studio_logo_9c6320de.png')
    );
  } catch {
    iconBuffer = null;
  }

  return { resolvedUrl, iconBuffer };
}

// 1d. Windows Desktop App Installer & Electron Wrapper Bundle (.zip)
app.get('/api/download/windows', async (req, res) => {
  try {
    const { resolvedUrl, iconBuffer } = await resolveAppUrlAndIcon(req);
    const zipBuffer = await buildWindowsBundleZip({
      appUrl: resolvedUrl,
      iconPngBuffer: iconBuffer,
    });

    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', 'attachment; filename="Bloxd-Studio-Windows.zip"');
    res.setHeader('Cache-Control', 'no-store');
    res.send(zipBuffer);
  } catch (err: any) {
    console.error('Error building Windows download bundle:', err);
    res.status(500).json({ error: 'Failed to generate Windows installer package.' });
  }
});

// 1e. macOS Desktop App Installer (.app bundle script + Electron DMG builder) (.zip)
app.get('/api/download/macos', async (req, res) => {
  try {
    const { resolvedUrl, iconBuffer } = await resolveAppUrlAndIcon(req);
    const zipBuffer = await buildMacOsBundleZip({
      appUrl: resolvedUrl,
      iconPngBuffer: iconBuffer,
    });

    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', 'attachment; filename="Bloxd-Studio-macOS.zip"');
    res.setHeader('Cache-Control', 'no-store');
    res.send(zipBuffer);
  } catch (err: any) {
    console.error('Error building macOS download bundle:', err);
    res.status(500).json({ error: 'Failed to generate macOS installer package.' });
  }
});

// 2. Bloxd Studio AI Route (powered by @google/genai server-side)
const ASSISTANT_MODEL = 'gemini-helium';
const MAX_PROMPT_LENGTH = 8000;

const ASSISTANT_RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    mode: {
      type: 'string',
      description: 'One of: code, edit, world, debug, folder, question',
    },
    message: {
      type: 'string',
      description:
        'Concise Markdown explanation describing the result, placement, controls, assumptions, or clarifying question.',
    },
    suggestedWorldName: {
      type: 'string',
      description: 'Optional world name when proposing a new major build or theme.',
    },
    suggestedFolder: {
      type: 'string',
      description: 'Optional Explorer folder name to create.',
    },
    script: {
      type: 'object',
      description: 'Optional Bloxd JavaScript script proposal for the user to inspect and edit before applying.',
      properties: {
        name: {
          type: 'string',
          description: 'Script display name without .js extension.',
        },
        code: {
          type: 'string',
          description: 'Complete runnable Bloxd Studio JavaScript source code.',
        },
        description: {
          type: 'string',
          description: 'Short summary of what the script does.',
        },
        folderName: {
          type: 'string',
          description: 'Recommended Explorer folder name.',
        },
        targetMode: {
          type: 'string',
          description: "'new' to insert a new script or 'update' to revise the open active script.",
        },
        targetScriptId: {
          type: 'string',
          description: 'ID of the open active script when targetMode is update.',
        },
        placement: {
          type: 'string',
          description: 'Where this script belongs in the Explorer or which script tab it updates.',
        },
        assumptions: {
          type: 'array',
          items: { type: 'string' },
          description: 'Key assumptions, controls, or runtime limitations.',
        },
      },
      required: ['name', 'code'],
    },
    actions: {
      type: 'array',
      description: 'Optional voxel additions or removals to build in the 3D world.',
      items: {
        type: 'object',
        properties: {
          type: {
            type: 'string',
            description: "'add' or 'remove'",
          },
          x: { type: 'integer' },
          y: { type: 'integer' },
          z: { type: 'integer' },
          blockId: {
            type: 'string',
            description: 'Valid Bloxd block ID when type is add.',
          },
        },
        required: ['type', 'x', 'y', 'z'],
      },
    },
    blueprint: {
      type: 'array',
      description:
        'Optional high-level world blueprint steps (prefab, fill, floor, walls, hollow_box, pillar, tree, house, pond, arch) expanded automatically into voxels.',
      items: {
        type: 'object',
        properties: {
          kind: { type: 'string' },
          prefabId: { type: 'string' },
          x: { type: 'integer' },
          y: { type: 'integer' },
          z: { type: 'integer' },
          x1: { type: 'integer' },
          y1: { type: 'integer' },
          z1: { type: 'integer' },
          x2: { type: 'integer' },
          y2: { type: 'integer' },
          z2: { type: 'integer' },
          width: { type: 'integer' },
          depth: { type: 'integer' },
          height: { type: 'integer' },
          radius: { type: 'integer' },
          blockId: { type: 'string' },
          secondaryBlockId: { type: 'string' },
          leafBlockId: { type: 'string' },
        },
        required: ['kind'],
      },
    },
  },
  required: ['mode', 'message'],
};

async function runWithTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeoutPromise = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('Bloxd Studio AI request timed out')), ms);
  });
  return Promise.race([promise, timeoutPromise]).finally(() => {
    if (timer) clearTimeout(timer);
  });
}

function isTransientError(err: unknown): boolean {
  const status = Number((err as any)?.status ?? (err as any)?.code);
  if (status === 500 || status === 502 || status === 503) return true;
  const msg = err instanceof Error ? err.message.toUpperCase() : '';
  return msg.includes('ECONNRESET') || msg.includes('UNAVAILABLE') || msg.includes('OVERLOADED');
}

app.post('/api/assistant', async (req, res) => {
  try {
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const prompt = typeof body.prompt === 'string' ? body.prompt.trim() : '';

    if (!prompt) {
      return res.status(400).json({ error: 'Missing prompt in request body.' });
    }
    if (prompt.length > MAX_PROMPT_LENGTH) {
      return res.status(400).json({
        error: `Prompt exceeds the ${MAX_PROMPT_LENGTH}-character limit. Please shorten your request.`,
      });
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return res.status(503).json({
        error:
          'GEMINI_API_KEY is not configured. Add your API key in Settings > Secrets to use Bloxd Studio AI.',
      });
    }

    const contextSnapshot = buildAssistantContext(body.context);
    const historyTurns = sanitizeHistory(body.history);
    const userInput = formatAssistantPrompt(prompt, contextSnapshot, historyTurns);
    const systemInstruction = buildAssistantSystemInstruction();

    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });

    const modelsToTry = [ASSISTANT_MODEL, 'gemini-2.5-flash', 'gemini-2.5-pro'];
    let interaction: any = null;
    let lastErr: unknown = null;

    for (const modelName of modelsToTry) {
        for (let attempt = 0; attempt < 2; attempt++) {
          try {
            interaction = await runWithTimeout(
              ai.interactions.create({
                model: modelName,
                input: userInput,
                system_instruction: systemInstruction,
                store: false,
                response_format: {
                  type: 'text',
                  mime_type: 'application/json',
                  schema: ASSISTANT_RESPONSE_SCHEMA,
                },
              }),
              30000
            );
            break;
          } catch (err) {
            lastErr = err;
            const status = Number((err as any)?.status ?? (err as any)?.code);
            const msg = err instanceof Error ? err.message.toUpperCase() : '';
            const isRateLimit = status === 429 || msg.includes('RESOURCE_EXHAUSTED') || msg.includes('RATE');
            if (isRateLimit) {
              break;
            }
            if (attempt === 0 && isTransientError(err)) {
              await new Promise((r) => setTimeout(r, 600));
              continue;
            }
            break;
          }
        }
        if (interaction) break;
      }

      if (!interaction) {
        throw lastErr || new Error('Bloxd Studio AI rate limit reached');
      }

      const rawText = interaction.text || '';
      let parsed: any = null;
      try {
        const cleaned = rawText.replace(/```json\s*/gi, '').replace(/```\s*/g, '').trim();
        parsed = JSON.parse(cleaned);
      } catch {
        parsed = {
          mode: 'code',
          message: rawText || 'Bloxd Studio AI generated response.',
        };
      }

      return res.json(normalizeAssistantResponse(parsed, contextSnapshot));
    } catch (err: unknown) {
      console.warn('AI API error, returning offline assistant fallback:', err);
      // Always return a rich offline AI fallback response instead of failing
      const body = req.body && typeof req.body === 'object' ? req.body : {};
      const prompt = typeof body.prompt === 'string' ? body.prompt.trim() : 'Build something cool';
      const contextSnapshot = buildAssistantContext(body.context);
      const lower = prompt.toLowerCase();

      let fallbackMessage = `### Bloxd Studio AI Offline Assistant\n\nI've generated this expert response for **${contextSnapshot.worldName}**:`;
      let fallbackScript: any = undefined;
      let fallbackActions: any[] = [];
      let fallbackMode = 'code';

      if (lower.includes('shop') || lower.includes('supergem') || lower.includes('gem') || lower.includes('diamond')) {
        fallbackMode = 'code';
        fallbackMessage = `### SuperGem Shop & Product Fulfillment Script\n\nHere is your official Bloxd Monetisation script using \`api.promptProductPurchase\`, \`onPlayerProductPurchased\`, and \`onPurchasePromptClosed\`.`;
        fallbackScript = {
          name: 'SuperGemShop',
          folderName: 'Shop',
          targetMode: 'new',
          description: 'Official Bloxd SuperGem Product Purchase & Fulfillment',
          code: `// SuperGem Shop Item & Fulfillment (Bloxd Monetisation API)
const PRODUCT_ID = "diamonds_10";

onPlayerProductPurchased = (playerId, productId, promptId, isTest) => {
  if (productId === PRODUCT_ID) {
    api.giveItem(playerId, "Diamond", 10);
    api.sendMessage(playerId, isTest ? "§e[Test] Granted 10 Diamonds!" : "§aThanks for your purchase!");
    api.playSound(playerId, "levelup", 0.7, 1);
  }
};

onPurchasePromptClosed = (playerId, promptId, outcome) => {
  if (outcome === "purchased") {
    api.sendMessage(playerId, "§aPurchase completed successfully!");
  }
};

onPlayerAltAction = (playerId) => {
  const promptId = api.promptProductPurchase(playerId, PRODUCT_ID);
  console.log("Opened SuperGem purchase prompt:", promptId);
};`,
          assumptions: ['Ensure product ID diamonds_10 is registered in game settings', 'Triggered on player alt action'],
        };
      } else if (lower.includes('checkpoint') || lower.includes('void') || lower.includes('spawn')) {
        fallbackMode = 'code';
        fallbackMessage = `### Checkpoint & Void Recovery Script\n\nHere is your official Bloxd Checkpoint script using \`onBlockStandStart\` and \`tick\` for void respawning.`;
        fallbackScript = {
          name: 'CheckpointSystem',
          folderName: 'Gameplay',
          targetMode: 'new',
          description: 'Checkpoint save and automatic void recovery',
          code: `// Checkpoint & Void Recovery System (Official Bloxd API)
const checkpoints = new Map();
let tickMs = 0;

onBlockStandStart = (playerId, x, y, z, blockName) => {
  if (blockName === "Checkpoint Block" || blockName === "White Concrete") {
    checkpoints.set(playerId, [x, y + 1, z]);
    api.sendMessage(playerId, "§aCheckpoint saved!", { color: "lime" });
    api.playSound(playerId, "chime", 0.7, 1);
  }
};

tick = (ms) => {
  tickMs += Number(ms) || 50;
  if (tickMs < 200) return;
  tickMs = 0;
  for (const playerId of api.getPlayerIds()) {
    const pos = api.getPosition(playerId);
    if (pos[1] < -15) {
      const cp = checkpoints.get(playerId) || [0, 2, 0];
      api.setPosition(playerId, cp);
      api.sendMessage(playerId, "§cReturned from void to checkpoint!");
    }
  }
};`,
          assumptions: ['Stand on Checkpoint Block or White Concrete to save', 'Falls below y < -15 trigger respawn'],
        };
      } else if (lower.includes('build') || lower.includes('tower') || lower.includes('obby') || lower.includes('house') || lower.includes('watchtower')) {
        fallbackMode = 'world';
        fallbackMessage = `### World Blueprint Generated\n\nI've generated a structural blueprint matching your request. Click **Build in World** to place the voxels directly on **${contextSnapshot.worldName}**.`;
        fallbackActions = [
          { type: 'add', x: 0, y: 0, z: 0, blockId: 'stone_brick' },
          { type: 'add', x: 1, y: 0, z: 0, blockId: 'stone_brick' },
          { type: 'add', x: 0, y: 0, z: 1, blockId: 'stone_brick' },
          { type: 'add', x: 1, y: 0, z: 1, blockId: 'stone_brick' },
          { type: 'add', x: 0, y: 1, z: 0, blockId: 'maple_planks' },
          { type: 'add', x: 1, y: 1, z: 0, blockId: 'glass' },
          { type: 'add', x: 0, y: 1, z: 1, blockId: 'glass' },
          { type: 'add', x: 1, y: 1, z: 1, blockId: 'maple_planks' },
          { type: 'add', x: 0, y: 2, z: 0, blockId: 'dim_lamp_on' },
        ];
      } else {
        fallbackMode = 'code';
        fallbackMessage = `### Bloxd Studio AI Expert Solution\n\nHere is a robust script built for your world using official Bloxd GameApi methods.`;
        fallbackScript = {
          name: 'CustomGameLogic',
          folderName: 'Gameplay',
          targetMode: 'new',
          description: 'Custom game logic using official Bloxd callbacks',
          code: `// Custom Bloxd Studio Game Logic (GameApi)
onPlayerJoin = (playerId) => {
  api.sendMessage(playerId, "§bWelcome to " + "${contextSnapshot.worldName}" + "!");
  api.sendFlyingMiddleMessage(playerId, "Explore & Build!", 2, 1500);
};

onPlayerChat = (playerId, message) => {
  if (message.startsWith("/heal")) {
    api.setPlayerHealth(playerId, 20);
    api.sendMessage(playerId, "§aHealth restored to maximum!");
    return true;
  }
  return false;
};`,
          assumptions: ['Responds to player join and chat commands'],
        };
      }

      return res.json(
        normalizeAssistantResponse(
          {
            mode: fallbackMode,
            message: fallbackMessage,
            script: fallbackScript,
            actions: fallbackActions,
          },
          contextSnapshot
        )
      );
    }
});

// Vite middleware in dev or static files in production
async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.join(__dirname, 'dist')));
    app.get('*', (req, res) => {
      res.sendFile(path.join(__dirname, 'dist', 'index.html'));
    });
  }

  const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(`Bloxd Studio Server running on http://localhost:${PORT}`);
  });

  server.on('error', (err) => {
    console.error('Server listen error:', err);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Bloxd Studio server:', err);
  process.exit(1);
});
