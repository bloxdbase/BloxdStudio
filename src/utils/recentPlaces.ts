import {
  SkyPreset,
  StudioFolder,
  StudioScript,
  VoxelMap,
  VoxelPosition,
} from '../types/bloxd';
import { buildBxExport, parseBxExport, serializeBxExport } from './bxFormat';

export interface RecentPlaceSummary {
  id: string;
  name: string;
  updatedAt: number;
  blockCount: number;
  scriptCount: number;
  skyPreset: SkyPreset;
  templateId?: string;
  spawnPoint: VoxelPosition;
}

const INDEX_KEY = 'bloxd_studio_recent_places_v1';
const DATA_PREFIX = 'bloxd_studio_place_data_';
const MAX_RECENT_PLACES = 8;

function isStorageAvailable(): boolean {
  try {
    return typeof window !== 'undefined' && Boolean(window.localStorage);
  } catch {
    return false;
  }
}

export function loadRecentPlaces(): RecentPlaceSummary[] {
  if (!isStorageAvailable()) return [];
  try {
    const raw = window.localStorage.getItem(INDEX_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item) => item && typeof item.id === 'string' && typeof item.name === 'string')
      .sort((a, b) => Number(b.updatedAt || 0) - Number(a.updatedAt || 0))
      .slice(0, MAX_RECENT_PLACES);
  } catch {
    return [];
  }
}

export function saveRecentPlace(params: {
  id: string;
  name: string;
  voxels: VoxelMap;
  spawnPoint: VoxelPosition;
  skyPreset: SkyPreset;
  folders: StudioFolder[];
  scripts: StudioScript[];
  templateId?: string;
}): RecentPlaceSummary[] {
  if (!isStorageAvailable()) return [];

  const existing = loadRecentPlaces();
  const bx = buildBxExport(params.voxels, {
    name: params.name,
    author: 'BloxdPlayer',
    description: '',
    gameMode: 'Creative',
    spawnPoint: params.spawnPoint,
    skyPreset: params.skyPreset,
    folders: params.folders,
    scripts: params.scripts,
  });

  const summary: RecentPlaceSummary = {
    id: params.id,
    name: params.name.trim() || 'Your Bloxd World',
    updatedAt: Date.now(),
    blockCount: params.voxels.size,
    scriptCount: params.scripts.length,
    skyPreset: params.skyPreset,
    templateId: params.templateId,
    spawnPoint: params.spawnPoint,
  };

  const nextList = [summary, ...existing.filter((p) => p.id !== params.id)].slice(
    0,
    MAX_RECENT_PLACES
  );

  // Clean up evicted payloads
  const keptIds = new Set(nextList.map((p) => p.id));
  for (const old of existing) {
    if (!keptIds.has(old.id)) {
      try {
        window.localStorage.removeItem(`${DATA_PREFIX}${old.id}`);
      } catch {
        // Ignore storage cleanup errors
      }
    }
  }

  // Persist snapshot payload and index, pruning oldest entries if quota is tight
  const serialized = serializeBxExport(bx);
  let workingList = [...nextList];
  while (workingList.length > 0) {
    try {
      window.localStorage.setItem(`${DATA_PREFIX}${params.id}`, serialized);
      window.localStorage.setItem(INDEX_KEY, JSON.stringify(workingList));
      return workingList;
    } catch {
      if (workingList.length <= 1) {
        return existing;
      }
      const dropped = workingList.pop();
      if (dropped && dropped.id !== params.id) {
        try {
          window.localStorage.removeItem(`${DATA_PREFIX}${dropped.id}`);
        } catch {
          // Ignore
        }
      }
    }
  }

  return existing;
}

export function loadRecentPlacePayload(placeId: string): ReturnType<typeof parseBxExport> | null {
  if (!isStorageAvailable()) return null;
  try {
    const raw = window.localStorage.getItem(`${DATA_PREFIX}${placeId}`);
    if (!raw) return null;
    return parseBxExport(raw);
  } catch {
    return null;
  }
}

export function deleteRecentPlace(placeId: string): RecentPlaceSummary[] {
  if (!isStorageAvailable()) return [];
  const next = loadRecentPlaces().filter((p) => p.id !== placeId);
  try {
    window.localStorage.removeItem(`${DATA_PREFIX}${placeId}`);
    window.localStorage.setItem(INDEX_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage errors
  }
  return next;
}

export function formatRelativeTime(timestamp: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));
  if (diffSec < 45) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  if (diffDays < 30) return `${diffDays}d ago`;
  return new Date(timestamp).toLocaleDateString();
}
