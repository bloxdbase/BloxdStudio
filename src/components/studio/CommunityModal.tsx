import React, { useState } from 'react';
import {
  X,
  Globe2,
  Download,
  Star,
  Users,
  Compass,
  Sparkles,
  Layers,
  ArrowRight,
  Check,
} from 'lucide-react';
import { BLOXD_PREFABS } from '../../data/prefabs';
import { VoxelMap, PrefabItem } from '../../types/bloxd';
import { makeCoordKey } from '../../utils/schematicUtils';

interface CommunityModalProps {
  isOpen: boolean;
  onClose: () => void;
  onLoadCommunityWorld: (worldName: string, voxels: VoxelMap) => void;
}

export const CommunityModal: React.FC<CommunityModalProps> = ({
  isOpen,
  onClose,
  onLoadCommunityWorld,
}) => {
  const [selectedTag, setSelectedTag] = useState<string>('All');
  const [loadingId, setLoadingId] = useState<string | null>(null);

  if (!isOpen) return null;

  const communityWorlds = [
    {
      id: 'sky_castle',
      name: 'Highland Sky Citadel',
      author: 'AetherVoxel',
      rating: 4.9,
      downloads: 1420,
      tags: ['Castle', 'Sky', 'Adventure'],
      description:
        'A fortified stone citadel perched atop a floating sky island with bridges and lookout towers.',
      prefabKey: 'medieval_watchtower',
      voxelsCount: 284,
    },
    {
      id: 'neon_city_arena',
      name: 'Neo-Tokyo Bedwars Arena',
      author: 'CyberKidd',
      rating: 4.8,
      downloads: 2150,
      tags: ['Arena', 'PVP', 'Cyberpunk'],
      description:
        'Symmetrical competitive arena with neon boundary lights, jump launchpads, and team bases.',
      prefabKey: 'cyber_arena',
      voxelsCount: 340,
    },
    {
      id: 'spiral_obby',
      name: '100% Impossible Obby',
      author: 'SpeedyBloxd',
      rating: 4.7,
      downloads: 3890,
      tags: ['Parkour', 'Obby', 'Challenge'],
      description:
        'Intense vertical parkour tower featuring landing pads, checkpoint blocks, and ice speed lanes.',
      prefabKey: 'bloxd_obby_spiral',
      voxelsCount: 195,
    },
    {
      id: 'forest_haven',
      name: 'Whispering Timber Cottage',
      author: 'NordicCrafter',
      rating: 4.9,
      downloads: 980,
      tags: ['Nature', 'Rustic', 'Cozy'],
      description:
        'Cozy wood cabin with a brick fireplace, library bookshelf, and surrounded by cherry blossoms.',
      prefabKey: 'cozy_cottage',
      voxelsCount: 310,
    },
    {
      id: 'floating_paradise',
      name: 'Floating Eden Island',
      author: 'ZenGardener',
      rating: 4.8,
      downloads: 1670,
      tags: ['Nature', 'Island', 'Fantasy'],
      description:
        'Serene celestial island with weeping cherry tree, crystalline water spring, and bedrock foundation.',
      prefabKey: 'floating_sky_island',
      voxelsCount: 260,
    },
  ];

  const handleLoad = (world: (typeof communityWorlds)[0]) => {
    setLoadingId(world.id);
    const prefab = BLOXD_PREFABS.find((p) => p.id === world.prefabKey);

    const map: VoxelMap = new Map();
    if (prefab) {
      for (const v of prefab.voxels) {
        map.set(makeCoordKey(v.x, v.y, v.z), { blockId: v.blockId });
      }
    }

    setTimeout(() => {
      onLoadCommunityWorld(world.name, map);
      setLoadingId(null);
      onClose();
    }, 400);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-4 select-none">
      <div className="bg-slate-900 border border-slate-800 rounded-xl shadow-2xl w-full max-w-3xl flex flex-col max-h-[85vh] overflow-hidden text-slate-100 animate-in fade-in zoom-in-95 duration-150">
        {/* Banner with generated hero image */}
        <div className="relative h-32 sm:h-40 overflow-hidden bg-slate-950 shrink-0">
          <img
            src="/src/assets/images/bloxd_studio_hero_1791309890774.jpg"
            alt="Bloxd Community Worlds"
            className="w-full h-full object-cover opacity-60"
            referrerPolicy="no-referrer"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-slate-900 via-slate-900/50 to-transparent" />

          <div className="absolute bottom-3 left-5 right-5 flex items-end justify-between">
            <div>
              <div className="flex items-center gap-1.5 text-xs text-cyan-400 font-semibold mb-1">
                <Globe2 className="w-3.5 h-3.5" />
                <span>Bloxd.io Community Hub</span>
              </div>
              <h2 className="text-lg font-bold text-white tracking-tight">
                Featured Community Schematics
              </h2>
            </div>
            <button
              onClick={onClose}
              className="p-1 bg-slate-900/80 hover:bg-slate-800 text-slate-400 hover:text-white rounded-lg transition-colors border border-slate-700/50"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Content list */}
        <div className="flex-1 overflow-y-auto p-5 space-y-3">
          {communityWorlds.map((world) => (
            <div
              key={world.id}
              className="bg-slate-950/60 border border-slate-800 rounded-lg p-3.5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 hover:border-slate-700 transition-all hover:bg-slate-950/90"
            >
              <div className="flex-1">
                <div className="flex items-center gap-2 mb-1">
                  <h3 className="font-semibold text-white text-sm">{world.name}</h3>
                  <div className="flex items-center gap-1 text-[11px] text-amber-400">
                    <Star className="w-3 h-3 fill-amber-400" />
                    <span>{world.rating}</span>
                  </div>
                </div>

                <p className="text-xs text-slate-400 mb-2 leading-relaxed">
                  {world.description}
                </p>

                <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500 font-mono">
                  <span>Author: {world.author}</span>
                  <span>·</span>
                  <span>{world.voxelsCount} blocks</span>
                  <span>·</span>
                  <span>{world.downloads.toLocaleString()} loads</span>
                  <span>·</span>
                  <div className="flex gap-1 font-sans">
                    {world.tags.map((t) => (
                      <span
                        key={t}
                        className="px-1.5 py-0.2 bg-slate-900 border border-slate-800 rounded text-[10px] text-slate-400"
                      >
                        {t}
                      </span>
                    ))}
                  </div>
                </div>
              </div>

              <button
                onClick={() => handleLoad(world)}
                disabled={loadingId === world.id}
                className="px-4 py-2 bg-cyan-600 hover:bg-cyan-500 disabled:bg-emerald-600 text-white rounded-lg text-xs font-semibold flex items-center gap-2 transition-colors shrink-0 shadow-sm"
              >
                {loadingId === world.id ? (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    <span>Loaded!</span>
                  </>
                ) : (
                  <>
                    <Download className="w-3.5 h-3.5" />
                    <span>Open in Studio</span>
                  </>
                )}
              </button>
            </div>
          ))}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-slate-800 bg-slate-950/80 flex items-center justify-between text-xs text-slate-400">
          <span>Loading a community world will open its voxels in your 3D Studio editor.</span>
          <button
            onClick={onClose}
            className="px-3 py-1 bg-slate-800 hover:bg-slate-700 text-white rounded transition-colors"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
