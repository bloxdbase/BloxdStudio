import React, { useState } from 'react';
import { X, Sparkles, Box, Check, Compass, Layers, Shield, Download } from 'lucide-react';
import { BLOXD_PREFABS } from '../../data/prefabs';
import { PrefabItem, VoxelMap } from '../../types/bloxd';
import { makeCoordKey } from '../../utils/schematicUtils';

interface ToolboxModalProps {
  isOpen: boolean;
  onClose: () => void;
  onInsertPrefab: (prefab: PrefabItem) => void;
}

export const ToolboxModal: React.FC<ToolboxModalProps> = ({
  isOpen,
  onClose,
  onInsertPrefab,
}) => {
  const [selectedCat, setSelectedCat] = useState<string>('All');
  const [justInserted, setJustInserted] = useState<string | null>(null);

  if (!isOpen) return null;

  const categories = ['All', 'Architecture', 'Parkour', 'PVP & Arena', 'Nature'];

  const filtered = BLOXD_PREFABS.filter(
    (item) => selectedCat === 'All' || item.category === selectedCat
  );

  const handleInsert = (item: PrefabItem) => {
    onInsertPrefab(item);
    setJustInserted(item.id);
    setTimeout(() => {
      setJustInserted(null);
      onClose();
    }, 600);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-4 select-none">
      <div className="bg-slate-900 border border-slate-800 rounded-xl shadow-2xl w-full max-w-2xl flex flex-col max-h-[85vh] overflow-hidden text-slate-100 animate-in fade-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-slate-800 flex items-center justify-between bg-slate-950/80">
          <div className="flex items-center gap-2.5">
            <div className="w-7 h-7 rounded bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-400">
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-white">Bloxd Prefab Library & Models</h2>
              <p className="text-xs text-slate-400">
                Stamp instant architectural structures, obby challenges, and arenas
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-white rounded hover:bg-slate-800 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Categories Bar */}
        <div className="px-5 py-2.5 bg-slate-950/40 border-b border-slate-800 flex items-center gap-2 overflow-x-auto">
          {categories.map((cat) => (
            <button
              key={cat}
              onClick={() => setSelectedCat(cat)}
              className={`px-3 py-1 rounded text-xs font-medium transition-colors ${
                selectedCat === cat
                  ? 'bg-amber-600 text-white shadow-xs'
                  : 'bg-slate-800 text-slate-400 hover:text-slate-200 hover:bg-slate-700'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        {/* Prefabs List */}
        <div className="flex-1 overflow-y-auto p-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
          {filtered.map((prefab) => (
            <div
              key={prefab.id}
              className="bg-slate-950/60 border border-slate-800 rounded-lg p-3.5 flex flex-col justify-between hover:border-slate-700 transition-all hover:shadow-md"
            >
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <h3 className="font-semibold text-white text-sm">{prefab.name}</h3>
                  <span className="text-[10px] text-amber-400 bg-amber-950/50 border border-amber-800/40 px-2 py-0.5 rounded font-mono">
                    {prefab.category}
                  </span>
                </div>

                <p className="text-xs text-slate-400 mb-3 leading-relaxed">
                  {prefab.description}
                </p>

                <div className="flex items-center gap-3 text-[11px] text-slate-400 mb-3 font-mono">
                  <span>
                    Dim: {prefab.dimensions.width}×{prefab.dimensions.height}×
                    {prefab.dimensions.depth}
                  </span>
                  <span>·</span>
                  <span>{prefab.voxels.length} blocks</span>
                  <span>·</span>
                  <span className="text-slate-400">by {prefab.author}</span>
                </div>

                <div className="flex flex-wrap gap-1 mb-4">
                  {prefab.tags.map((tag) => (
                    <span
                      key={tag}
                      className="text-[10px] bg-slate-900 border border-slate-800 text-slate-400 px-1.5 py-0.5 rounded"
                    >
                      #{tag}
                    </span>
                  ))}
                </div>
              </div>

              <button
                onClick={() => handleInsert(prefab)}
                disabled={justInserted === prefab.id}
                className={`w-full py-2 rounded text-xs font-semibold flex items-center justify-center gap-2 transition-all ${
                  justInserted === prefab.id
                    ? 'bg-emerald-600 text-white'
                    : 'bg-slate-800 hover:bg-amber-600 hover:text-white text-slate-200'
                }`}
              >
                {justInserted === prefab.id ? (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    <span>Stamped into World!</span>
                  </>
                ) : (
                  <>
                    <Box className="w-3.5 h-3.5" />
                    <span>Stamp into Center</span>
                  </>
                )}
              </button>
            </div>
          ))}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-slate-800 bg-slate-950/80 flex items-center justify-between text-xs text-slate-400">
          <span>Stamping will place the prefab at center coordinates (0, 0, 0).</span>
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
