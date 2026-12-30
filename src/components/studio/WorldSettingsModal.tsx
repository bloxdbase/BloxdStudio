import React from 'react';
import { X, Settings, KeyRound, ShieldCheck } from 'lucide-react';
import { VoxelPosition, SkyPreset } from '../../types/bloxd';

interface WorldSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  worldName: string;
  setWorldName: (name: string) => void;
  spawnPoint: VoxelPosition;
  setSpawnPoint: (pos: VoxelPosition) => void;
  skyPreset: SkyPreset;
  setSkyPreset: (preset: SkyPreset) => void;
  gridSize: number;
  setGridSize: (size: number) => void;
}

export const WorldSettingsModal: React.FC<WorldSettingsModalProps> = ({
  isOpen,
  onClose,
  worldName,
  setWorldName,
  spawnPoint,
  setSpawnPoint,
  skyPreset,
  setSkyPreset,
  gridSize,
  setGridSize,
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-4 select-none">
      <div className="bg-slate-900 border border-slate-800 rounded-xl shadow-2xl w-full max-w-lg flex flex-col max-h-[85vh] overflow-hidden text-slate-100 animate-in fade-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-slate-800 flex items-center justify-between bg-slate-950/80">
          <div className="flex items-center gap-2.5">
            <div className="w-7 h-7 rounded bg-cyan-500/10 border border-cyan-500/30 flex items-center justify-center text-cyan-400">
              <Settings className="w-4 h-4" />
            </div>
            <h2 className="text-sm font-bold text-white">World Settings & Atmosphere</h2>
          </div>
          <button
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-white rounded hover:bg-slate-800 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Form Body */}
        <div className="p-5 space-y-4 overflow-y-auto text-xs">
          <div>
            <label className="text-slate-400 block mb-1 font-medium">World Name</label>
            <input
              type="text"
              value={worldName}
              onChange={(e) => setWorldName(e.target.value)}
              className="w-full bg-slate-950 border border-slate-700 rounded px-3 py-1.5 text-white outline-none focus:border-cyan-500 font-medium"
            />
          </div>

          {/* Spawn Coordinates */}
          <div>
            <label className="text-slate-400 block mb-1 font-medium">
              World Spawn Location (X, Y, Z)
            </label>
            <div className="grid grid-cols-3 gap-2">
              <div>
                <span className="text-[10px] text-slate-500 block mb-0.5">X Axis</span>
                <input
                  type="number"
                  value={spawnPoint.x}
                  onChange={(e) =>
                    setSpawnPoint({ ...spawnPoint, x: Number(e.target.value) })
                  }
                  className="w-full bg-slate-950 border border-slate-700 rounded px-2.5 py-1 text-white outline-none focus:border-cyan-500 font-mono text-center"
                />
              </div>
              <div>
                <span className="text-[10px] text-slate-500 block mb-0.5">Y Axis (Height)</span>
                <input
                  type="number"
                  value={spawnPoint.y}
                  onChange={(e) =>
                    setSpawnPoint({ ...spawnPoint, y: Number(e.target.value) })
                  }
                  className="w-full bg-slate-950 border border-slate-700 rounded px-2.5 py-1 text-white outline-none focus:border-cyan-500 font-mono text-center"
                />
              </div>
              <div>
                <span className="text-[10px] text-slate-500 block mb-0.5">Z Axis</span>
                <input
                  type="number"
                  value={spawnPoint.z}
                  onChange={(e) =>
                    setSpawnPoint({ ...spawnPoint, z: Number(e.target.value) })
                  }
                  className="w-full bg-slate-950 border border-slate-700 rounded px-2.5 py-1 text-white outline-none focus:border-cyan-500 font-mono text-center"
                />
              </div>
            </div>
          </div>

          {/* Sky Atmosphere Preset */}
          <div>
            <label className="text-slate-400 block mb-1.5 font-medium">
              Atmosphere & Skybox
            </label>
            <div className="grid grid-cols-3 gap-2">
              {[
                { id: 'day', label: 'Clear Day', desc: 'Bright sunny daylight' },
                { id: 'sunset', label: 'Sunset Glow', desc: 'Warm amber horizon' },
                { id: 'night', label: 'Midnight Sky', desc: 'Deep starry night' },
                { id: 'cyber_void', label: 'Cyber Void', desc: 'Dark neon grid' },
                { id: 'autumn', label: 'Autumn Mist', desc: 'Golden overcast' },
                { id: 'dreamy', label: 'Dreamy Pastel', desc: 'Soft lilac haze' },
              ].map((sky) => (
                <button
                  key={sky.id}
                  onClick={() => setSkyPreset(sky.id as SkyPreset)}
                  className={`p-2 rounded text-left border transition-all ${
                    skyPreset === sky.id
                      ? 'border-cyan-500 bg-cyan-950/50 text-white'
                      : 'border-slate-800 bg-slate-950/60 text-slate-400 hover:border-slate-700'
                  }`}
                >
                  <div className="font-semibold text-xs text-white mb-0.5">
                    {sky.label}
                  </div>
                  <div className="text-[10px] text-slate-400">{sky.desc}</div>
                </button>
              ))}
            </div>
          </div>

          {/* Baseplate Size */}
          <div>
            <label className="text-slate-400 block mb-1.5 font-medium">
              Baseplate Grid Bounds
            </label>
            <div className="flex gap-2">
              {[
                { size: 16, label: '16 × 16 (Small Plot)' },
                { size: 32, label: '32 × 32 (Standard World)' },
                { size: 64, label: '64 × 64 (Grand Realm)' },
              ].map((b) => (
                <button
                  key={b.size}
                  onClick={() => setGridSize(b.size)}
                  className={`flex-1 py-1.5 px-2 rounded border text-xs font-medium transition-colors ${
                    gridSize === b.size
                      ? 'border-cyan-500 bg-cyan-950/50 text-white'
                      : 'border-slate-800 bg-slate-950/60 text-slate-400 hover:border-slate-700'
                  }`}
                >
                  {b.label}
                </button>
              ))}
            </div>
          </div>

          {/* Bloxd Studio AI Server Proxy */}
          <div className="pt-1 border-t border-slate-800">
            <div className="bg-slate-950/70 border border-slate-800 rounded-lg p-3 space-y-1.5">
              <div className="flex items-center gap-2 text-slate-200 font-semibold text-xs">
                <KeyRound className="w-3.5 h-3.5 text-cyan-400" />
                <span>Bloxd Studio AI Connection</span>
              </div>
              <p className="text-[11px] text-slate-400 leading-relaxed">
                For security, Bloxd Studio does not store API keys in the browser. Manage{' '}
                <code className="px-1 py-0.5 rounded bg-slate-900 border border-slate-700 text-cyan-300 font-mono text-[10px]">
                  GEMINI_API_KEY
                </code>{' '}
                under <strong className="text-slate-200">Settings &gt; Secrets</strong>. All Bloxd Studio AI requests run safely through the server.
              </p>
              <div className="flex items-center gap-1.5 text-[10px] text-emerald-400">
                <ShieldCheck className="w-3 h-3" />
                <span>Server-side proxy active (/api/assistant)</span>
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-slate-800 bg-slate-950/80 flex justify-end">
          <button
            onClick={onClose}
            className="px-4 py-1.5 bg-cyan-600 hover:bg-cyan-500 text-white rounded text-xs font-semibold transition-colors"
          >
            Apply Settings
          </button>
        </div>
      </div>
    </div>
  );
};
