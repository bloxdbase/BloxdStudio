import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  SkyPreset,
  StudioFolder,
  StudioScript,
  VoxelMap,
  VoxelPosition,
} from '../types/bloxd';
import { makeCoordKey } from './schematicUtils';
import { RecentPlaceSummary } from './recentPlaces';
import { auth, db, handleFirestoreError, OperationType } from './firebase';

// Validation constants synchronized verbatim with firebase-blueprint.json & firestore.rules
export const BLOXD_USERNAME_MIN = 3;
export const BLOXD_USERNAME_MAX = 24;
export const BLOXD_USERNAME_REGEX = /^[a-zA-Z0-9_.\-]+$/;
export const DISPLAY_NAME_MAX = 80;
export const PLACE_NAME_MAX = 80;
export const CLOUD_MAX_PALETTE = 512;
export const CLOUD_MAX_BLOCKS = 3000;
export const CLOUD_MAX_FOLDERS = 50;
export const CLOUD_MAX_SCRIPTS = 50;

const VALID_SKY_PRESETS: SkyPreset[] = [
  'day',
  'sunset',
  'night',
  'cyber_void',
  'autumn',
  'dreamy',
];

export interface BloxdUserProfile {
  uid: string;
  email: string;
  displayName: string;
  bloxdUsername: string;
  bloxdProfileUrl: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface LoadedCloudPlace {
  id: string;
  name: string;
  templateId?: string;
  skyPreset: SkyPreset;
  spawnPoint: VoxelPosition;
  voxels: VoxelMap;
  folders: StudioFolder[];
  scripts: StudioScript[];
}

export function sanitizeBloxdUsername(raw: string): string {
  return raw.trim();
}

export function validateBloxdUsername(raw: string): string | null {
  const cleaned = sanitizeBloxdUsername(raw);
  if (cleaned.length < BLOXD_USERNAME_MIN) {
    return `Bloxd.io username must be at least ${BLOXD_USERNAME_MIN} characters.`;
  }
  if (cleaned.length > BLOXD_USERNAME_MAX) {
    return `Bloxd.io username must be at most ${BLOXD_USERNAME_MAX} characters.`;
  }
  if (!BLOXD_USERNAME_REGEX.test(cleaned)) {
    return 'Use only letters, numbers, underscores, periods, or hyphens.';
  }
  return null;
}

export function buildBloxdProfileUrl(username: string): string {
  return `https://bloxd.io/player/${sanitizeBloxdUsername(username)}`;
}

function sanitizeDocId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_\-]/g, '_').slice(0, 128);
  return cleaned || `place_${Date.now()}`;
}

function toEpochMs(value: unknown): number {
  if (value instanceof Timestamp) return value.toMillis();
  if (value && typeof (value as { toMillis?: () => number }).toMillis === 'function') {
    return (value as { toMillis: () => number }).toMillis();
  }
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  return Date.now();
}

export async function fetchUserProfile(uid: string): Promise<BloxdUserProfile | null> {
  const safeUid = sanitizeDocId(uid);
  const path = `users/${safeUid}`;
  try {
    const snap = await getDoc(doc(db, 'users', safeUid));
    if (!snap.exists()) return null;
    const data = snap.data();
    return {
      uid: String(data.uid || safeUid),
      email: String(data.email || ''),
      displayName: String(data.displayName || data.bloxdUsername || 'Player'),
      bloxdUsername: String(data.bloxdUsername || ''),
      bloxdProfileUrl: String(data.bloxdProfileUrl || buildBloxdProfileUrl(String(data.bloxdUsername || ''))),
      createdAt: data.createdAt,
      updatedAt: data.updatedAt,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveUserProfile(params: {
  bloxdUsername: string;
  displayName?: string;
}): Promise<BloxdUserProfile> {
  const user = auth.currentUser;
  if (!user || !user.email) {
    throw new Error('Sign in with Google first before linking a Bloxd.io account.');
  }
  if (!user.emailVerified) {
    throw new Error('Your Google email must be verified before linking an account.');
  }

  const validationError = validateBloxdUsername(params.bloxdUsername);
  if (validationError) {
    throw new Error(validationError);
  }

  const bloxdUsername = sanitizeBloxdUsername(params.bloxdUsername);
  const bloxdProfileUrl = buildBloxdProfileUrl(bloxdUsername);
  const displayName = (params.displayName?.trim() || user.displayName?.trim() || bloxdUsername).slice(
    0,
    DISPLAY_NAME_MAX
  );

  const safeUid = sanitizeDocId(user.uid);
  const ref = doc(db, 'users', safeUid);
  const path = `users/${safeUid}`;

  let exists = false;
  try {
    const snap = await getDoc(ref);
    exists = snap.exists();
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }

  try {
    if (exists) {
      await updateDoc(ref, {
        bloxdUsername,
        bloxdProfileUrl,
        displayName,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        uid: safeUid,
        email: user.email,
        displayName,
        bloxdUsername,
        bloxdProfileUrl,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, exists ? OperationType.UPDATE : OperationType.CREATE, path);
  }

  return {
    uid: safeUid,
    email: user.email,
    displayName,
    bloxdUsername,
    bloxdProfileUrl,
  };
}

export async function saveCloudPlace(params: {
  id: string;
  name: string;
  templateId?: string;
  skyPreset: SkyPreset;
  spawnPoint: VoxelPosition;
  voxels: VoxelMap;
  folders: StudioFolder[];
  scripts: StudioScript[];
}): Promise<RecentPlaceSummary> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    throw new Error('Sign in with a verified account to save to the cloud.');
  }

  if (params.voxels.size > CLOUD_MAX_BLOCKS) {
    throw new Error(
      `This world has ${params.voxels.size.toLocaleString()} blocks (cloud limit is ${CLOUD_MAX_BLOCKS.toLocaleString()}). It is saved locally — export .bx for larger worlds.`
    );
  }

  const safeUid = sanitizeDocId(user.uid);
  const safePlaceId = sanitizeDocId(params.id);
  const cleanName = (params.name.trim() || 'Your Bloxd World').slice(0, PLACE_NAME_MAX);
  const cleanTemplateId = (params.templateId || '').slice(0, 64);
  const cleanSky: SkyPreset = VALID_SKY_PRESETS.includes(params.skyPreset)
    ? params.skyPreset
    : 'day';

  const palette: string[] = [];
  const paletteIndex = new Map<string, number>();
  const blocks: Array<{ x: number; y: number; z: number; id: number }> = [];

  for (const [key, data] of params.voxels.entries()) {
    const [xs, ys, zs] = key.split(',');
    const x = Math.round(Number(xs));
    const y = Math.round(Number(ys));
    const z = Math.round(Number(zs));
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) continue;

    const blockId = String(data.blockId || 'stone').slice(0, 64);
    let idx = paletteIndex.get(blockId);
    if (idx === undefined) {
      if (palette.length >= CLOUD_MAX_PALETTE) {
        throw new Error('World uses too many unique block types for cloud sync.');
      }
      idx = palette.length;
      palette.push(blockId);
      paletteIndex.set(blockId, idx);
    }
    blocks.push({ x, y, z, id: idx });
  }

  const folders = params.folders.slice(0, CLOUD_MAX_FOLDERS).map((f) => ({
    id: String(f.id || '').slice(0, 80),
    name: String(f.name || 'Folder').slice(0, 80),
    isOpen: Boolean(f.isOpen),
  }));

  const scripts = params.scripts.slice(0, CLOUD_MAX_SCRIPTS).map((s) => ({
    id: String(s.id || '').slice(0, 80),
    name: String(s.name || 'Script').replace(/\.(js|ts)$/i, '').slice(0, 80),
    code: String(s.code || '').slice(0, 20000),
    enabled: s.enabled !== false,
    folderId: s.folderId ? String(s.folderId).slice(0, 80) : '',
    language: s.language === 'typescript' ? 'typescript' : 'javascript',
    kind: String(s.kind || 'script').slice(0, 64),
  }));

  const spawnPoint = {
    x: Math.max(-10000, Math.min(10000, Number(params.spawnPoint.x) || 0)),
    y: Math.max(-1000, Math.min(10000, Number(params.spawnPoint.y) || 1)),
    z: Math.max(-10000, Math.min(10000, Number(params.spawnPoint.z) || 0)),
  };

  const ref = doc(db, 'users', safeUid, 'places', safePlaceId);
  const path = `users/${safeUid}/places/${safePlaceId}`;

  let exists = false;
  try {
    const snap = await getDoc(ref);
    exists = snap.exists();
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }

  try {
    if (exists) {
      await updateDoc(ref, {
        name: cleanName,
        templateId: cleanTemplateId,
        skyPreset: cleanSky,
        blockCount: blocks.length,
        scriptCount: scripts.length,
        spawnPoint,
        palette,
        blocks,
        folders,
        scripts,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ownerId: safeUid,
        name: cleanName,
        templateId: cleanTemplateId,
        skyPreset: cleanSky,
        blockCount: blocks.length,
        scriptCount: scripts.length,
        spawnPoint,
        palette,
        blocks,
        folders,
        scripts,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, exists ? OperationType.UPDATE : OperationType.CREATE, path);
  }

  return {
    id: safePlaceId,
    name: cleanName,
    updatedAt: Date.now(),
    blockCount: blocks.length,
    scriptCount: scripts.length,
    skyPreset: cleanSky,
    templateId: cleanTemplateId || undefined,
    spawnPoint,
  };
}

export async function listCloudPlaces(uid: string): Promise<RecentPlaceSummary[]> {
  const safeUid = sanitizeDocId(uid);
  const path = `users/${safeUid}/places`;
  try {
    const q = query(
      collection(db, 'users', safeUid, 'places'),
      where('ownerId', '==', safeUid),
      limit(24)
    );
    const snap = await getDocs(q);
    const items: RecentPlaceSummary[] = snap.docs.map((docSnap) => {
      const data = docSnap.data();
      const sky = VALID_SKY_PRESETS.includes(data.skyPreset) ? (data.skyPreset as SkyPreset) : 'day';
      const sp = data.spawnPoint || { x: 0, y: 1, z: 0 };
      return {
        id: docSnap.id,
        name: String(data.name || 'Your Bloxd World'),
        updatedAt: toEpochMs(data.updatedAt || data.createdAt),
        blockCount: Number(data.blockCount || 0),
        scriptCount: Number(data.scriptCount || 0),
        skyPreset: sky,
        templateId: data.templateId ? String(data.templateId) : undefined,
        spawnPoint: {
          x: Number(sp.x) || 0,
          y: Number(sp.y) || 1,
          z: Number(sp.z) || 0,
        },
      };
    });
    return items.sort((a, b) => b.updatedAt - a.updatedAt);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function loadCloudPlace(uid: string, placeId: string): Promise<LoadedCloudPlace | null> {
  const safeUid = sanitizeDocId(uid);
  const safePlaceId = sanitizeDocId(placeId);
  const path = `users/${safeUid}/places/${safePlaceId}`;
  try {
    const snap = await getDoc(doc(db, 'users', safeUid, 'places', safePlaceId));
    if (!snap.exists()) return null;
    const data = snap.data();

    const palette: string[] = Array.isArray(data.palette)
      ? data.palette.map((p: unknown) => String(p))
      : [];
    const voxels: VoxelMap = new Map();
    if (Array.isArray(data.blocks)) {
      for (const b of data.blocks) {
        if (!b || typeof b !== 'object') continue;
        const x = Math.round(Number(b.x));
        const y = Math.round(Number(b.y));
        const z = Math.round(Number(b.z));
        const id = Number(b.id);
        if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) continue;
        voxels.set(makeCoordKey(x, y, z), { blockId: palette[id] || 'stone' });
      }
    }

    const folders: StudioFolder[] = Array.isArray(data.folders)
      ? data.folders.map((f: any, idx: number) => ({
          id: String(f?.id || `folder_${idx}`),
          name: String(f?.name || 'Folder'),
          isOpen: f?.isOpen !== false,
        }))
      : [];

    const scripts: StudioScript[] = Array.isArray(data.scripts)
      ? data.scripts.map((s: any, idx: number) => ({
          id: String(s?.id || `script_${idx}`),
          name: String(s?.name || `Script_${idx + 1}`).replace(/\.(js|ts)$/i, ''),
          code: String(s?.code || ''),
          enabled: s?.enabled !== false,
          folderId: s?.folderId ? String(s.folderId) : null,
          language: s?.language === 'typescript' ? 'typescript' : 'javascript',
          kind: (s?.kind as StudioScript['kind']) || 'script',
        }))
      : [];

    const sky = VALID_SKY_PRESETS.includes(data.skyPreset) ? (data.skyPreset as SkyPreset) : 'day';
    const sp = data.spawnPoint || { x: 0, y: 1, z: 0 };

    return {
      id: snap.id,
      name: String(data.name || 'Your Bloxd World'),
      templateId: data.templateId ? String(data.templateId) : undefined,
      skyPreset: sky,
      spawnPoint: {
        x: Number(sp.x) || 0,
        y: Number(sp.y) || 1,
        z: Number(sp.z) || 0,
      },
      voxels,
      folders,
      scripts,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function deleteCloudPlace(uid: string, placeId: string): Promise<void> {
  const safeUid = sanitizeDocId(uid);
  const safePlaceId = sanitizeDocId(placeId);
  const path = `users/${safeUid}/places/${safePlaceId}`;
  try {
    await deleteDoc(doc(db, 'users', safeUid, 'places', safePlaceId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
