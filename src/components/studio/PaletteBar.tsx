import React, { useState } from 'react';
import { Search, Sparkles, X } from 'lucide-react';
import { BLOXD_BLOCKS, getBlockDef } from '../../data/blockDefinitions';
import { getBloxdyTextureUrl, useBloxdyTextureVersion } from '../../utils/bloxdyTextures';

interface PaletteBarProps {
  activeBlockId: string;
  onSelectBlock: (blockId: string) => void;
  hotbar: string[];
  setHotbarSlot: (index: number, blockId: string) => void;
}

export const PaletteBar: React.FC<PaletteBarProps> = ({
  activeBlockId,
  onSelectBlock,
  hotbar,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [isExpanded, setIsExpanded] = useState(false);
  useBloxdyTextureVersion();

  const categories: Array<{ id: string; label: string }> = [
    { id: 'all', label: 'All' },
    { id: 'building', label: 'Building' },
    { id: 'nature', label: 'Nature' },
    { id: 'ores', label: 'Ores' },
    { id: 'interactive', label: 'Interactive' },
    { id: 'decorative', label: 'Decorative' },
    { id: 'colored', label: 'Colored' },
  ];

  const filteredBlocks = BLOXD_BLOCKS.filter((block) => {
    const matchesCategory =
      selectedCategory === 'all' || block.category === selectedCategory;
    const matchesSearch =
      searchQuery === '' ||
      block.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      block.id.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesCategory && matchesSearch;
  });

  const activeDef = getBlockDef(activeBlockId);

  return (
    <div className="bg-[#18181b] border-t border-[#27272a] text-[#e2e8f0] shrink-0 select-none z-20">
      {/* Expanded Catalog Drawer */}
      {isExpanded && (
        <div className="p-3 bg-[#121214] border-b border-[#27272a] max-h-56 overflow-y-auto">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-1 overflow-x-auto pb-1 text-xs no-scrollbar">
              {categories.map((cat) => (
                <button
                  key={cat.id}
                  onClick={() => setSelectedCategory(cat.id)}
                  className={`px-2.5 py-1 rounded transition-colors whitespace-nowrap text-xs border ${
                    selectedCategory === cat.id
                      ? 'bg-[#0284c7] border-[#0284c7] text-white font-medium'
                      : 'bg-[#202024] border-[#3f3f46] text-zinc-300 hover:bg-[#27272a]'
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>

            <div className="relative flex items-center">
              <Search className="w-3.5 h-3.5 absolute left-2.5 text-zinc-400" />
              <input
                type="text"
                placeholder="Search Bloxd blocks..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="bg-[#18181b] border border-[#3f3f46] rounded pl-8 pr-7 py-1 text-xs text-white placeholder-zinc-500 outline-none focus:border-[#0284c7] w-48"
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2 text-zinc-400 hover:text-white"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-6 sm:grid-cols-9 md:grid-cols-12 lg:grid-cols-16 gap-1.5">
            {filteredBlocks.map((block) => (
              <button
                key={block.id}
                onClick={() => onSelectBlock(block.id)}
                className={`group relative flex flex-col items-center justify-center p-1.5 rounded transition-all border ${
                  activeBlockId === block.id
                    ? 'border-[#0284c7] bg-[#0284c7]/20 ring-1 ring-[#0284c7]'
                    : 'border-[#27272a] bg-[#18181b] hover:border-[#3f3f46] hover:bg-[#202024]'
                }`}
                title={`${block.name} (${block.category})\n${block.description}`}
              >
                <div
                  className="w-7 h-7 rounded-xs shadow-xs relative overflow-hidden bg-zinc-800 border border-zinc-700"
                  style={{ backgroundColor: block.color }}
                >
                  <img
                    src={getBloxdyTextureUrl(block.id)}
                    alt={block.name}
                    className="w-full h-full object-cover [image-rendering:pixelated]"
                    onError={(e) => {
                      (e.target as HTMLImageElement).style.opacity = '0';
                    }}
                  />
                </div>
                <span className="text-[9px] text-zinc-400 group-hover:text-zinc-200 mt-1 truncate max-w-[50px] text-center font-mono">
                  {block.name.split(' ')[0]}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Bottom Main Hotbar Row */}
      <div className="px-3 py-1.5 flex items-center justify-between gap-3 bg-[#18181b]">
        {/* Active Block Info Display */}
        <div className="flex items-center gap-2 min-w-[150px]">
          <div
            className="w-7 h-7 rounded-xs shrink-0 shadow-xs flex items-center justify-center border border-zinc-700 overflow-hidden"
            style={{ backgroundColor: activeDef.color }}
          >
            <img
              src={getBloxdyTextureUrl(activeDef.id)}
              alt={activeDef.name}
              className="w-full h-full object-cover [image-rendering:pixelated]"
              onError={(e) => {
                (e.target as HTMLImageElement).style.opacity = '0';
              }}
            />
          </div>
          <div className="leading-tight truncate">
            <div className="font-semibold text-xs text-white truncate">{activeDef.name}</div>
            <div className="text-[10px] text-zinc-400 capitalize">{activeDef.category}</div>
          </div>
        </div>

        {/* Center: 9-Slot Quick Hotbar */}
        <div className="flex items-center gap-1">
          {hotbar.map((slotBlockId, idx) => {
            const def = getBlockDef(slotBlockId);
            const isSelected = activeBlockId === slotBlockId;
            return (
              <button
                key={idx}
                onClick={() => onSelectBlock(slotBlockId)}
                className={`relative w-8 h-8 rounded flex items-center justify-center transition-all border ${
                  isSelected
                    ? 'border-[#0284c7] bg-[#0284c7]/30 ring-1 ring-[#0284c7] scale-105'
                    : 'border-[#3f3f46] bg-[#202024] hover:border-zinc-400'
                }`}
                title={`[${idx + 1}] ${def.name}`}
              >
                <div
                  className="w-5.5 h-5.5 rounded-xs overflow-hidden"
                  style={{ backgroundColor: def.color }}
                >
                  <img
                    src={getBloxdyTextureUrl(def.id)}
                    alt={def.name}
                    className="w-full h-full object-cover [image-rendering:pixelated]"
                    onError={(e) => {
                      (e.target as HTMLImageElement).style.opacity = '0';
                    }}
                  />
                </div>
                <span className="absolute -top-1 -left-1 text-[8px] font-mono font-bold bg-[#121214] text-zinc-300 border border-zinc-700 px-1 rounded leading-none">
                  {idx + 1}
                </span>
              </button>
            );
          })}
        </div>

        {/* Right Toggle Catalog Button */}
        <button
          onClick={() => setIsExpanded(!isExpanded)}
          className={`flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-medium transition-colors border ${
            isExpanded
              ? 'bg-[#0284c7] text-white border-[#0284c7]'
              : 'bg-[#202024] hover:bg-[#27272a] text-zinc-200 border-[#3f3f46]'
          }`}
        >
          <Sparkles className="w-3.5 h-3.5 text-[#38bdf8]" />
          <span>{isExpanded ? 'Hide Blocks' : 'All Bloxd Blocks'}</span>
        </button>
      </div>
    </div>
  );
};
