import React from 'react';
import { X, Check, Image as ImageIcon, ExternalLink, RefreshCw, Sparkles, Layers } from 'lucide-react';
import {
  getTexturePack,
  setTexturePack,
  TexturePackType,
  getBloxdyTextureUrlByFilename,
  useBloxdyTextureVersion,
} from '../../utils/bloxdyTextures';
import { clearMaterialCache } from '../../utils/textureGenerator';

interface TexturePackModalProps {
  isOpen: boolean;
  onClose: () => void;
  onTexturePackChanged: () => void;
}

export const TexturePackModal: React.FC<TexturePackModalProps> = ({
  isOpen,
  onClose,
  onTexturePackChanged,
}) => {
  useBloxdyTextureVersion();
  if (!isOpen) return null;

  const currentPack = getTexturePack();

  const handleSelectPack = (pack: TexturePackType) => {
    setTexturePack(pack);
    clearMaterialCache();
    onTexturePackChanged();
  };

  const sampleTextures = [
    { name: 'Grass Block', file: 'grass_top.png' },
    { name: 'Grass Side', file: 'grass_block_side.png' },
    { name: 'Dirt', file: 'dirt.png' },
    { name: 'Stone', file: 'stone.png' },
    { name: 'Stone Bricks', file: 'stonebrick.png' },
    { name: 'Messy Stone', file: 'messy_stone.png' },
    { name: 'Maple Log', file: 'log_maple.png' },
    { name: 'Maple Planks', file: 'planks_maple.png' },
    { name: 'Brick', file: 'brick.png' },
    { name: 'Glass', file: 'glass.png' },
    { name: 'Bookshelf', file: 'bookshelf.png' },
    { name: 'Block of Diamond', file: 'diamond_block.png' },
    { name: 'Block of Gold', file: 'gold_block.png' },
    { name: 'Block of Moonstone', file: 'moonstone_block.png' },
    { name: 'Dim Lamp On', file: 'redstone_lamp_on.png' },
    { name: 'Water', file: 'water.png' },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-4 select-none">
      <div className="bg-slate-900 border border-slate-800 rounded-xl shadow-2xl w-full max-w-2xl flex flex-col max-h-[85vh] overflow-hidden text-slate-100 animate-in fade-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-slate-800 flex items-center justify-between bg-slate-950/80">
          <div className="flex items-center gap-2.5">
            <div className="w-7 h-7 rounded bg-cyan-500/10 border border-cyan-500/30 flex items-center justify-center text-cyan-400">
              <ImageIcon className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-white">Bloxd Texture Packs</h2>
              <p className="text-xs text-slate-400">
                Official textures sourced from Bloxdy/texture-packs on GitHub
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

        {/* Texture Pack Options */}
        <div className="p-5 overflow-y-auto space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {/* Bloxdy Default Pack */}
            <div
              onClick={() => handleSelectPack('bloxdy_default')}
              className={`p-3.5 rounded-xl border cursor-pointer transition-all ${
                currentPack === 'bloxdy_default'
                  ? 'border-cyan-500 bg-cyan-950/40 ring-2 ring-cyan-500/30'
                  : 'border-slate-800 bg-slate-950/60 hover:border-slate-700'
              }`}
            >
              <div className="flex items-center justify-between mb-1.5">
                <div className="flex items-center gap-2">
                  <span className="font-bold text-white text-sm">Bloxdy Default Pack</span>
                  <span className="text-[9px] bg-cyan-900/60 text-cyan-300 border border-cyan-700 px-1.5 py-0.2 rounded font-mono">
                    GitHub
                  </span>
                </div>
                {currentPack === 'bloxdy_default' && (
                  <Check className="w-4 h-4 text-cyan-400" />
                )}
              </div>
              <p className="text-slate-400 text-xs leading-relaxed mb-2">
                Official Bloxd.io textures from the <code className="text-cyan-300">Bloxdy/texture-packs/default</code> repository.
              </p>
              <div className="flex items-center gap-2 text-[11px] text-cyan-400">
                <span>Repository: Bloxdy/texture-packs</span>
              </div>
            </div>

            {/* Procedural Pixel Art */}
            <div
              onClick={() => handleSelectPack('procedural')}
              className={`p-3.5 rounded-xl border cursor-pointer transition-all ${
                currentPack === 'procedural'
                  ? 'border-cyan-500 bg-cyan-950/40 ring-2 ring-cyan-500/30'
                  : 'border-slate-800 bg-slate-950/60 hover:border-slate-700'
              }`}
            >
              <div className="flex items-center justify-between mb-1.5">
                <div className="flex items-center gap-2">
                  <span className="font-bold text-white text-sm">Procedural Canvas</span>
                  <span className="text-[9px] bg-slate-800 text-slate-300 border border-slate-700 px-1.5 py-0.2 rounded font-mono">
                    Built-in
                  </span>
                </div>
                {currentPack === 'procedural' && (
                  <Check className="w-4 h-4 text-cyan-400" />
                )}
              </div>
              <p className="text-slate-400 text-xs leading-relaxed mb-2">
                Procedurally synthesized pixel art textures generated in HTML5 Canvas.
              </p>
              <div className="flex items-center gap-2 text-[11px] text-slate-400">
                <span>Offline · Zero network latency</span>
              </div>
            </div>
          </div>

          {/* Texture Gallery Preview */}
          <div className="bg-slate-950/60 border border-slate-800 rounded-lg p-3 space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-white">Bloxdy Textures Gallery</span>
              <a
                href="https://github.com/Bloxdy/texture-packs/tree/main/default"
                target="_blank"
                rel="noreferrer"
                className="text-cyan-400 hover:underline flex items-center gap-1 text-[11px]"
              >
                <span>View on GitHub</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>

            <div className="grid grid-cols-4 sm:grid-cols-8 gap-2 pt-1">
              {sampleTextures.map((tex) => (
                <div
                  key={tex.file}
                  className="bg-slate-900 border border-slate-800/80 rounded p-1.5 flex flex-col items-center text-center"
                  title={tex.file}
                >
                  <div className="w-8 h-8 rounded bg-slate-950 border border-slate-700 flex items-center justify-center overflow-hidden mb-1">
                    <img
                      src={getBloxdyTextureUrlByFilename(tex.file)}
                      alt={tex.name}
                      className="w-full h-full object-cover [image-rendering:pixelated]"
                    />
                  </div>
                  <span className="text-[10px] text-slate-300 truncate w-full">
                    {tex.name}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-slate-800 bg-slate-950/80 flex items-center justify-between text-xs text-slate-400">
          <span>Active Pack: <strong className="text-white capitalize">{currentPack.replace('_', ' ')}</strong></span>
          <button
            onClick={onClose}
            className="px-4 py-1.5 bg-cyan-600 hover:bg-cyan-500 text-white rounded text-xs font-semibold transition-colors"
          >
            Apply & Close
          </button>
        </div>
      </div>
    </div>
  );
};
