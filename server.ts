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
import { buildLinuxBundleZip } from './src/utils/linuxPackage.ts';
import {
  buildWindowsExe,
  buildMacOsDmg,
  buildLinuxAppImage,
  buildLinuxDeb,
  buildAllDesktopBundleZip,
} from './src/utils/executableGenerators.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const APP_ROOT = process.env.BLOXD_APP_ROOT
  ? path.resolve(process.env.BLOXD_APP_ROOT)
  : path.basename(__dirname) === 'dist-server'
  ? path.resolve(__dirname, '..')
  : __dirname;

const app = express();
const PORT = Number(process.env.PORT) || 3000;

process.on('unhandledRejection', (reason) => {
  console.error('Unhandled promise rejection in Bloxd Studio server:', reason);
});

process.on('uncaughtException', (err) => {
  console.error('Uncaught exception in Bloxd Studio server:', err);
});

app.use(express.json({ limit: '10mb' }));

// In-memory cache for Bloxdy typings and offline textures
const TRANSPARENT_1X1_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
  'base64'
);
let typingsBundleJsonCache: string | null = null;

// 1a. Health endpoint for GitHub Actions & desktop wrapper readiness checks
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'bloxd-studio' });
});

// 1a-2. Single-request cached JSON bundle for textures (offline, 0 external requests)
app.get('/api/bloxdy-textures/bundle', async (_req, res) => {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=86400');
  res.json({ textures: {} });
});

// 1b. Single-request cached JSON bundle of @bloxd & @plugins TypeScript declarations
const BLOXD_TYPING_FILES = [
  'tsconfig.json',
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
          const fullPath = path.join(APP_ROOT, 'public/bloxd-node-modules', relPath);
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

// 1c. Fast local fallback for individual texture requests
app.get('/api/bloxdy-texture/:name', (_req, res) => {
  res.setHeader('Content-Type', 'image/png');
  res.setHeader('Cache-Control', 'public, max-age=86400');
  res.send(TRANSPARENT_1X1_PNG);
});

// 1c-2. Bloxd.io player existence & canonical profile lookup (strict username validation, SSRF-safe)
const BLOXD_USERNAME_RE = /^[a-zA-Z0-9_.\-]{3,24}$/;
const PROFILE_CACHE_TTL_MS = 5 * 60 * 1000;
const PROFILE_CACHE_MAX = 500;
const bloxdProfileCache = new Map<
  string,
  { expiresAt: number; status: number; payload: Record<string, unknown> }
>();

function parseBloxdPlayerPath(rawLocation: string): { playerId: string; username: string } | null {
  try {
    const parsed = rawLocation.startsWith('http')
      ? new URL(rawLocation)
      : new URL(rawLocation, 'https://bloxd.io');
    if (parsed.origin !== 'https://bloxd.io') return null;
    const match = parsed.pathname.match(/^\/player\/([a-zA-Z0-9_\-]+)\/([^/?#]+)$/);
    if (!match) return null;
    const playerId = match[1];
    const username = decodeURIComponent(match[2]).trim();
    if (!username || username.length > 48) return null;
    return { playerId, username };
  } catch {
    return null;
  }
}

app.get('/api/bloxd/profile', async (req, res) => {
  const rawUsername = typeof req.query.username === 'string' ? req.query.username.trim() : '';
  if (!BLOXD_USERNAME_RE.test(rawUsername)) {
    return res.status(400).json({
      exists: false,
      error: 'Enter a valid Bloxd.io username (3–24 letters, numbers, _, ., or -).',
    });
  }

  const cacheKey = rawUsername.toLowerCase();
  const cached = bloxdProfileCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return res.status(cached.status).json(cached.payload);
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const targetUrl = `https://bloxd.io/player/${encodeURIComponent(rawUsername)}`;
    const upstream = await fetch(targetUrl, {
      method: 'GET',
      redirect: 'manual',
      signal: controller.signal,
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; BloxdStudio/1.0)',
        Accept: 'text/html',
      },
    });

    let found: { playerId: string; username: string } | null = null;

    if (upstream.status >= 300 && upstream.status < 400) {
      const loc = upstream.headers.get('location') || '';
      found = parseBloxdPlayerPath(loc);
    } else if (upstream.status === 200) {
      const html = (await upstream.text()).slice(0, 65536);
      const canonicalMatch = html.match(
        /<link[^>]*rel=["']canonical["'][^>]*href=["'](https:\/\/bloxd\.io\/player\/[^"']+)["']/i
      );
      if (canonicalMatch?.[1]) {
        found = parseBloxdPlayerPath(canonicalMatch[1]);
      }
      if (!found) {
        const ogUrlMatch = html.match(
          /<meta[^>]*property=["']og:url["'][^>]*content=["'](https:\/\/bloxd\.io\/player\/[^"']+)["']/i
        );
        if (ogUrlMatch?.[1]) {
          found = parseBloxdPlayerPath(ogUrlMatch[1]);
        }
      }
    }

    if (found) {
      const profileUrl = `https://bloxd.io/player/${encodeURIComponent(found.playerId)}/${encodeURIComponent(found.username)}`;
      const payload = {
        exists: true,
        playerId: found.playerId,
        username: found.username,
        profileUrl,
        title: `${found.username} on Bloxd.io`,
        description: `View ${found.username}'s public profile on Bloxd.io.`,
      };
      if (bloxdProfileCache.size >= PROFILE_CACHE_MAX) {
        const oldestKey = bloxdProfileCache.keys().next().value;
        if (oldestKey) bloxdProfileCache.delete(oldestKey);
      }
      bloxdProfileCache.set(cacheKey, {
        expiresAt: Date.now() + PROFILE_CACHE_TTL_MS,
        status: 200,
        payload,
      });
      return res.json(payload);
    }

    const notFoundPayload = {
      exists: false,
      error: `No Bloxd.io player named "${rawUsername}" was found.`,
    };
    if (bloxdProfileCache.size >= PROFILE_CACHE_MAX) {
      const oldestKey = bloxdProfileCache.keys().next().value;
      if (oldestKey) bloxdProfileCache.delete(oldestKey);
    }
    bloxdProfileCache.set(cacheKey, {
      expiresAt: Date.now() + 60 * 1000,
      status: 404,
      payload: notFoundPayload,
    });
    return res.status(404).json(notFoundPayload);
  } catch (err: any) {
    const isAbort = err?.name === 'AbortError';
    return res.status(isAbort ? 504 : 502).json({
      exists: false,
      error: isAbort
        ? 'Timed out while checking Bloxd.io. Please try again.'
        : 'Could not reach Bloxd.io right now. Please try again.',
    });
  } finally {
    clearTimeout(timer);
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
      path.join(APP_ROOT, 'public/assets/aistudio/bloxd_studio_logo_9c6320de.png')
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

// 1d-2. Direct Windows .EXE App Installer / Standalone Executable
app.get('/api/download/windows/exe', async (req, res) => {
  try {
    const { resolvedUrl, iconBuffer } = await resolveAppUrlAndIcon(req);
    const exeBuffer = await buildWindowsExe({
      appUrl: resolvedUrl,
      iconPngBuffer: iconBuffer,
    });

    res.setHeader('Content-Type', 'application/vnd.microsoft.portable-executable');
    res.setHeader('Content-Disposition', 'attachment; filename="Bloxd-Studio-1.0.0-Setup.exe"');
    res.setHeader('Cache-Control', 'no-store');
    res.send(exeBuffer);
  } catch (err: any) {
    console.error('Error building Windows .exe:', err);
    res.status(500).json({ error: 'Failed to generate Windows .exe binary.' });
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

// 1e-2. Direct macOS .DMG Disk Image App
app.get('/api/download/macos/dmg', async (req, res) => {
  try {
    const { resolvedUrl, iconBuffer } = await resolveAppUrlAndIcon(req);
    const dmgBuffer = await buildMacOsDmg({
      appUrl: resolvedUrl,
      iconPngBuffer: iconBuffer,
    });

    res.setHeader('Content-Type', 'application/x-apple-diskimage');
    res.setHeader('Content-Disposition', 'attachment; filename="Bloxd-Studio-1.0.0.dmg"');
    res.setHeader('Cache-Control', 'no-store');
    res.send(dmgBuffer);
  } catch (err: any) {
    console.error('Error building macOS .dmg:', err);
    res.status(500).json({ error: 'Failed to generate macOS .dmg package.' });
  }
});

// 1f. Linux Universal Executable AppImage ("whatever Linux uses")
app.get('/api/download/linux/appimage', async (req, res) => {
  try {
    const { resolvedUrl, iconBuffer } = await resolveAppUrlAndIcon(req);
    const appImageBuffer = await buildLinuxAppImage({
      appUrl: resolvedUrl,
      iconPngBuffer: iconBuffer,
    });

    res.setHeader('Content-Type', 'application/x-iso9660-image');
    res.setHeader('Content-Disposition', 'attachment; filename="Bloxd-Studio-1.0.0-x86_64.AppImage"');
    res.setHeader('Cache-Control', 'no-store');
    res.send(appImageBuffer);
  } catch (err: any) {
    console.error('Error building Linux AppImage:', err);
    res.status(500).json({ error: 'Failed to generate Linux AppImage binary.' });
  }
});

// 1g. Linux Debian/Ubuntu .deb Installer Package
app.get('/api/download/linux/deb', async (req, res) => {
  try {
    const { resolvedUrl, iconBuffer } = await resolveAppUrlAndIcon(req);
    const debBuffer = await buildLinuxDeb({
      appUrl: resolvedUrl,
      iconPngBuffer: iconBuffer,
    });

    res.setHeader('Content-Type', 'application/vnd.debian.binary-package');
    res.setHeader('Content-Disposition', 'attachment; filename="bloxd-studio_1.0.0_amd64.deb"');
    res.setHeader('Cache-Control', 'no-store');
    res.send(debBuffer);
  } catch (err: any) {
    console.error('Error building Linux .deb:', err);
    res.status(500).json({ error: 'Failed to generate Linux .deb package.' });
  }
});

// 1h. Complete Linux Bundle (.zip containing AppImage, .deb, and scripts)
app.get('/api/download/linux', async (req, res) => {
  try {
    const { resolvedUrl, iconBuffer } = await resolveAppUrlAndIcon(req);
    const zipBuffer = await buildLinuxBundleZip({
      appUrl: resolvedUrl,
      iconPngBuffer: iconBuffer,
    });

    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', 'attachment; filename="Bloxd-Studio-Linux.zip"');
    res.setHeader('Cache-Control', 'no-store');
    res.send(zipBuffer);
  } catch (err: any) {
    console.error('Error building Linux download bundle:', err);
    res.status(500).json({ error: 'Failed to generate Linux installer package.' });
  }
});

// 1i. All-in-One Desktop Bundle (.zip containing .exe, .dmg, .deb, .AppImage, and logo)
app.get('/api/download/all', async (req, res) => {
  try {
    const { resolvedUrl, iconBuffer } = await resolveAppUrlAndIcon(req);
    const zipBuffer = await buildAllDesktopBundleZip({
      appUrl: resolvedUrl,
      iconPngBuffer: iconBuffer,
    });

    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', 'attachment; filename="Bloxd-Studio-Desktop-All.zip"');
    res.setHeader('Cache-Control', 'no-store');
    res.send(zipBuffer);
  } catch (err: any) {
    console.error('Error building all-in-one desktop bundle:', err);
    res.status(500).json({ error: 'Failed to generate all-in-one desktop package.' });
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
    buildCommands: {
      type: 'array',
      description:
        'Optional list of build_block_<blockId>(x, y, z) or build_block_<blockId>(x1, y1, z1, x2, y2, z2) commands to execute directly in the world.',
      items: { type: 'string' },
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

    const modelsToTry = [ASSISTANT_MODEL, 'gemini-3.5-flash-lite'];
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
            45000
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
      throw lastErr || new Error('Bloxd Studio AI request failed');
    }

    const rawText = (typeof interaction.output_text === 'string' ? interaction.output_text : '').trim();
    const thoughtSteps: string[] = [];
    if (Array.isArray(interaction.steps)) {
      for (const step of interaction.steps) {
        if (step?.type === 'thought' && Array.isArray(step.summary)) {
          const textPart = step.summary
            .filter((c: any) => c?.type === 'text' && typeof c.text === 'string')
            .map((c: any) => c.text.trim())
            .filter(Boolean)
            .join(' ');
          if (textPart) {
            thoughtSteps.push(textPart.slice(0, 240));
          }
        }
      }
    }

    let parsed: any = null;
    try {
      const cleaned = rawText.replace(/^```json\s*/i, '').replace(/```\s*$/i, '').trim();
      parsed = JSON.parse(cleaned);
    } catch {
      parsed = {
        mode: 'question',
        message: rawText || 'Bloxd Studio AI returned an empty response. Please try rephrasing your request.',
      };
    }

    if (thoughtSteps.length > 0 && parsed && typeof parsed === 'object') {
      parsed.thinkingSteps = thoughtSteps.slice(0, 4);
    }

    return res.json(normalizeAssistantResponse(parsed, contextSnapshot));
  } catch (err: unknown) {
    console.warn('AI API error:', err);
    const mapped = mapGeminiError(err);
    return res.status(mapped.status).json({ error: mapped.message });
  }
});

// Vite middleware in dev or static files in production
async function startServer() {
  const isDesktopRequest = (req: express.Request) => {
    if (process.env.ELECTRON_RUN_AS_NODE === '1') return true;
    const ua = String(req.get('user-agent') || '').toLowerCase();
    return (
      ua.includes('electron') ||
      ua.includes('bloxdstudio-desktop') ||
      ua.includes('bloxd-studio-app')
    );
  };

  if (process.env.NODE_ENV !== 'production') {
    app.get(['/download', '/download/*'], (req, res, next) => {
      if (isDesktopRequest(req)) {
        return res.redirect('/');
      }
      next();
    });
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.join(APP_ROOT, 'dist');
    app.use(express.static(distDir));
    app.get(['/download', '/download/*'], (req, res) => {
      if (isDesktopRequest(req)) {
        return res.redirect('/');
      }
      res.sendFile(path.join(distDir, 'index.html'));
    });
    app.get('/', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
    app.get('/api/*', (_req, res) => {
      res.status(404).json({ error: 'API route not found.' });
    });
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const host = process.env.HOST || '0.0.0.0';
  const server = app.listen(PORT, host, () => {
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
