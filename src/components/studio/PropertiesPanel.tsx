import React, { useState } from 'react';
import { Search, X } from 'lucide-react';
import { getBlockDef } from '../../data/blockDefinitions';
import { ToolType, SkyPreset, StudioScript, StudioFolder, ShopItemParams } from '../../types/bloxd';
import { getBloxdyTextureUrl, useBloxdyTextureVersion } from '../../utils/bloxdyTextures';
import { buildShopItemCode, DEFAULT_SHOP_ITEM_PARAMS, folderNameToCategoryKey } from '../../utils/shopHelper';

interface PropertiesPanelProps {
  activeBlockId: string;
  activeTool: ToolType;
  sphereRadius: number;
  setSphereRadius: (r: number) => void;
  wallHeight: number;
  setWallHeight: (h: number) => void;
  skyPreset: SkyPreset;
  setSkyPreset: (preset: SkyPreset) => void;
  hoverCoord: { x: number; y: number; z: number } | null;
  hoverBlockId: string | null;
  activeScript?: StudioScript | null;
  folders?: StudioFolder[];
  onUpdateScript?: (updated: StudioScript) => void;
}

export const PropertiesPanel: React.FC<PropertiesPanelProps> = ({
  activeBlockId,
  activeTool,
  sphereRadius,
  setSphereRadius,
  wallHeight,
  setWallHeight,
  hoverCoord,
  hoverBlockId,
  activeScript,
  folders = [],
  onUpdateScript,
}) => {
  useBloxdyTextureVersion();
  const [filterProps, setFilterProps] = useState('');
  const activeDef = getBlockDef(activeBlockId);
  const hoverDef = hoverBlockId ? getBlockDef(hoverBlockId) : null;

  const normalizedFilter = filterProps.trim().toLowerCase();
  const matchesFilter = (label: string) =>
    !normalizedFilter || label.toLowerCase().includes(normalizedFilter);

  const headerTitle = activeScript
    ? `Properties - Script "${activeScript.name.replace(/\.js$/i, '')}"`
    : `Properties - Part "${activeDef.name}"`;

  return (
    <div className="flex flex-col flex-1 min-h-0 bg-white text-[#1f2328] text-xs select-none overflow-hidden border-t border-[#d4d4d8]">
      {/* Roblox Studio Properties Title Bar */}
      <div className="px-2.5 py-1.5 border-b border-[#d4d4d8] flex items-center justify-between bg-[#f3f4f6] font-semibold text-[#1f2328] shrink-0">
        <span className="truncate text-[12px] tracking-tight" title={headerTitle}>
          {headerTitle}
        </span>
      </div>

      {/* Filter Properties Bar */}
      <div className="px-2 py-1.5 border-b border-[#e5e7eb] bg-[#fafafa] shrink-0">
        <div className="relative flex items-center">
          <Search className="w-3 h-3 absolute left-2 text-[#6b7280]" />
          <input
            type="text"
            value={filterProps}
            onChange={(e) => setFilterProps(e.target.value)}
            placeholder="Filter Properties"
            className="w-full bg-white border border-[#d4d4d8] rounded pl-6 pr-6 py-0.5 text-[11px] text-[#1f2328] placeholder-[#9ca3af] outline-none focus:border-[#0078d4]"
          />
          {filterProps && (
            <button
              onClick={() => setFilterProps('')}
              className="absolute right-1.5 text-[#6b7280] hover:text-[#111827]"
            >
              <X className="w-3 h-3" />
            </button>
          )}
        </div>
      </div>

      {/* Properties Table Body */}
      <div className="flex-1 overflow-y-auto bg-white text-[11px]">
        {activeScript && onUpdateScript ? (
          <div>
            {/* Data Category */}
            <div className="px-2 py-1 bg-[#f3f4f6] border-b border-[#e5e7eb] font-semibold text-[#374151]">
              ▼ Data
            </div>

            {matchesFilter('ClassName') && (
              <div className="grid grid-cols-2 border-b border-[#f1f5f9] px-2.5 py-1 items-center">
                <span className="text-[#4b5563]">ClassName</span>
                <span className="font-mono text-[#6b7280]">Script</span>
              </div>
            )}

            {matchesFilter('Name') && (
              <div className="grid grid-cols-2 border-b border-[#f1f5f9] px-2.5 py-1 items-center">
                <span className="text-[#4b5563]">Name</span>
                <input
                  type="text"
                  value={activeScript.name.replace(/\.js$/i, '')}
                  onChange={(e) =>
                    onUpdateScript({
                      ...activeScript,
                      name: e.target.value.replace(/\.js$/i, ''),
                    })
                  }
                  className="bg-[#f8fafc] border border-[#cbd5e1] rounded px-1.5 py-0.5 text-[11px] text-[#111827] outline-none focus:border-[#0078d4] w-full"
                />
              </div>
            )}

            {matchesFilter('Language') && (
              <div className="grid grid-cols-2 border-b border-[#f1f5f9] px-2.5 py-1 items-center">
                <span className="text-[#4b5563]">Language</span>
                <select
                  value={activeScript.language || 'javascript'}
                  onChange={(e) =>
                    onUpdateScript({
                      ...activeScript,
                      language: e.target.value === 'typescript' ? 'typescript' : 'javascript',
                    })
                  }
                  className="bg-[#f8fafc] border border-[#cbd5e1] rounded px-1 py-0.5 text-[11px] text-[#111827] outline-none focus:border-[#0078d4] w-full"
                >
                  <option value="javascript">JavaScript (.js)</option>
                  <option value="typescript">TypeScript (.ts)</option>
                </select>
              </div>
            )}

            {matchesFilter('Parent') && (
              <div className="grid grid-cols-2 border-b border-[#f1f5f9] px-2.5 py-1 items-center">
                <span className="text-[#4b5563]">Parent</span>
                <select
                  value={activeScript.folderId || ''}
                  onChange={(e) => {
                    const nextFolderId = e.target.value || null;
                    if (activeScript.kind === 'shop_item') {
                      const folderName = folders.find((f) => f.id === nextFolderId)?.name;
                      const catKey = folderNameToCategoryKey(folderName);
                      const params = activeScript.shopItem || DEFAULT_SHOP_ITEM_PARAMS;
                      onUpdateScript({
                        ...activeScript,
                        folderId: nextFolderId,
                        shopItem: params,
                        code: buildShopItemCode(catKey, params),
                      });
                    } else {
                      onUpdateScript({
                        ...activeScript,
                        folderId: nextFolderId,
                      });
                    }
                  }}
                  className="bg-[#f8fafc] border border-[#cbd5e1] rounded px-1 py-0.5 text-[11px] text-[#111827] outline-none focus:border-[#0078d4] w-full"
                >
                  <option value="">Workspace</option>
                  {folders.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {activeScript.kind === 'shop_item' && (() => {
              const folderName = activeScript.folderId
                ? folders.find((f) => f.id === activeScript.folderId)?.name
                : null;
              const categoryKey = folderNameToCategoryKey(folderName);
              const params: ShopItemParams = activeScript.shopItem || {
                ...DEFAULT_SHOP_ITEM_PARAMS,
              };
              const updateShop = (patch: Partial<ShopItemParams>) => {
                const nextParams = { ...params, ...patch };
                onUpdateScript({
                  ...activeScript,
                  shopItem: nextParams,
                  code: buildShopItemCode(categoryKey, nextParams),
                });
              };
              return (
                <div>
                  <div className="px-2 py-1 bg-teal-50 border-b border-teal-200 font-semibold text-teal-900">
                    ▼ Shop Item (→ shop.js)
                  </div>
                  <div className="grid grid-cols-2 border-b border-[#f1f5f9] px-2.5 py-1 items-center">
                    <span className="text-[#4b5563]">categoryKey</span>
                    <span className="font-mono text-teal-700 truncate" title="Derived from parent folder">
                      {categoryKey}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 border-b border-[#f1f5f9] px-2.5 py-1 items-center">
                    <span className="text-[#4b5563]">itemKey</span>
                    <input
                      type="text"
                      value={params.itemKey}
                      onChange={(e) => updateShop({ itemKey: e.target.value })}
                      className="bg-[#f8fafc] border border-[#cbd5e1] rounded px-1.5 py-0.5 text-[11px] outline-none focus:border-[#0078d4] w-full font-mono"
                    />
                  </div>
                  <div className="grid grid-cols-2 border-b border-[#f1f5f9] px-2.5 py-1 items-center">
                    <span className="text-[#4b5563]">item.image</span>
                    <input
                      type="text"
                      value={params.image}
                      onChange={(e) => updateShop({ image: e.target.value })}
                      className="bg-[#f8fafc] border border-[#cbd5e1] rounded px-1.5 py-0.5 text-[11px] outline-none focus:border-[#0078d4] w-full"
                    />
                  </div>
                  <div className="grid grid-cols-2 border-b border-[#f1f5f9] px-2.5 py-1 items-center">
                    <span className="text-[#4b5563]">item.cost</span>
                    <input
                      type="number"
                      value={params.cost}
                      onChange={(e) => updateShop({ cost: Number(e.target.value) || 0 })}
                      className="bg-[#f8fafc] border border-[#cbd5e1] rounded px-1.5 py-0.5 text-[11px] outline-none focus:border-[#0078d4] w-full font-mono"
                    />
                  </div>
                  <div className="grid grid-cols-2 border-b border-[#f1f5f9] px-2.5 py-1 items-center">
                    <span className="text-[#4b5563]">item.currency</span>
                    <input
                      type="text"
                      value={params.currency}
                      onChange={(e) => updateShop({ currency: e.target.value })}
                      className="bg-[#f8fafc] border border-[#cbd5e1] rounded px-1.5 py-0.5 text-[11px] outline-none focus:border-[#0078d4] w-full"
                    />
                  </div>
                  <div className="grid grid-cols-2 border-b border-[#f1f5f9] px-2.5 py-1 items-center">
                    <span className="text-[#4b5563]">item.customTitle</span>
                    <input
                      type="text"
                      value={params.customTitle || ''}
                      onChange={(e) => updateShop({ customTitle: e.target.value })}
                      className="bg-[#f8fafc] border border-[#cbd5e1] rounded px-1.5 py-0.5 text-[11px] outline-none focus:border-[#0078d4] w-full"
                    />
                  </div>
                  <div className="grid grid-cols-2 border-b border-[#f1f5f9] px-2.5 py-1 items-center">
                    <span className="text-[#4b5563]">item.description</span>
                    <input
                      type="text"
                      value={params.description || ''}
                      onChange={(e) => updateShop({ description: e.target.value })}
                      className="bg-[#f8fafc] border border-[#cbd5e1] rounded px-1.5 py-0.5 text-[11px] outline-none focus:border-[#0078d4] w-full"
                    />
                  </div>
                  <div className="grid grid-cols-2 border-b border-[#f1f5f9] px-2.5 py-1 items-center">
                    <span className="text-[#4b5563]">item.canBuy</span>
                    <input
                      type="checkbox"
                      checked={params.canBuy !== false}
                      onChange={(e) => updateShop({ canBuy: e.target.checked })}
                      className="accent-[#0078d4] w-3.5 h-3.5"
                    />
                  </div>
                </div>
              );
            })()}

            {/* Behavior Category */}
            <div className="px-2 py-1 bg-[#f3f4f6] border-b border-[#e5e7eb] font-semibold text-[#374151]">
              ▼ Behavior
            </div>

            {matchesFilter('Enabled') && (
              <div className="grid grid-cols-2 border-b border-[#f1f5f9] px-2.5 py-1 items-center">
                <span className="text-[#4b5563]">Enabled</span>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={activeScript.enabled}
                    onChange={(e) =>
                      onUpdateScript({
                        ...activeScript,
                        enabled: e.target.checked,
                      })
                    }
                    className="accent-[#0078d4] w-3.5 h-3.5"
                  />
                  <span className="text-[#374151]">
                    {activeScript.enabled ? 'true' : 'false'}
                  </span>
                </label>
              </div>
            )}

            {matchesFilter('Lines') && (
              <div className="grid grid-cols-2 border-b border-[#f1f5f9] px-2.5 py-1 items-center">
                <span className="text-[#4b5563]">Lines</span>
                <span className="font-mono text-[#111827]">
                  {activeScript.code.split('\n').length}
                </span>
              </div>
            )}

            {matchesFilter('Characters') && (
              <div className="grid grid-cols-2 border-b border-[#f1f5f9] px-2.5 py-1 items-center">
                <span className="text-[#4b5563]">Characters</span>
                <span className="font-mono text-[#111827]">
                  {activeScript.code.length}
                </span>
              </div>
            )}
          </div>
        ) : (
          <div>
            {/* Appearance Category */}
            <div className="px-2 py-1 bg-[#f3f4f6] border-b border-[#e5e7eb] font-semibold text-[#374151]">
              ▼ Appearance
            </div>

            {matchesFilter('Texture') && (
              <div className="grid grid-cols-2 border-b border-[#f1f5f9] px-2.5 py-1.5 items-center">
                <span className="text-[#4b5563]">Texture</span>
                <div className="flex items-center gap-2">
                  <div
                    className="w-6 h-6 rounded-xs border border-[#cbd5e1] overflow-hidden shrink-0"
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
                  <span className="text-[#111827] truncate font-medium">{activeDef.name}</span>
                </div>
              </div>
            )}

            {matchesFilter('Color') && (
              <div className="grid grid-cols-2 border-b border-[#f1f5f9] px-2.5 py-1 items-center">
                <span className="text-[#4b5563]">Color</span>
                <div className="flex items-center gap-1.5">
                  <div
                    className="w-3.5 h-3.5 rounded-xs border border-[#9ca3af]"
                    style={{ backgroundColor: activeDef.color }}
                  />
                  <span className="font-mono text-[#111827]">{activeDef.color}</span>
                </div>
              </div>
            )}

            {matchesFilter('Material') && (
              <div className="grid grid-cols-2 border-b border-[#f1f5f9] px-2.5 py-1 items-center">
                <span className="text-[#4b5563]">Material</span>
                <span className="capitalize text-[#111827]">{activeDef.category}</span>
              </div>
            )}

            {matchesFilter('Transparency') && (
              <div className="grid grid-cols-2 border-b border-[#f1f5f9] px-2.5 py-1 items-center">
                <span className="text-[#4b5563]">Transparency</span>
                <span className="font-mono text-[#111827]">
                  {activeDef.transparent ? (1 - (activeDef.opacity ?? 1)).toFixed(2) : '0'}
                </span>
              </div>
            )}

            {matchesFilter('Luminance') && (
              <div className="grid grid-cols-2 border-b border-[#f1f5f9] px-2.5 py-1 items-center">
                <span className="text-[#4b5563]">Luminance</span>
                <span className="font-mono text-[#111827]">
                  {activeDef.emissive ? `${Math.round((activeDef.emissiveIntensity ?? 0) * 100)}%` : '0%'}
                </span>
              </div>
            )}

            {/* Data Category */}
            <div className="px-2 py-1 bg-[#f3f4f6] border-b border-[#e5e7eb] font-semibold text-[#374151]">
              ▼ Data
            </div>

            {matchesFilter('ClassName') && (
              <div className="grid grid-cols-2 border-b border-[#f1f5f9] px-2.5 py-1 items-center">
                <span className="text-[#4b5563]">ClassName</span>
                <span className="font-mono text-[#6b7280]">VoxelPart</span>
              </div>
            )}

            {matchesFilter('Name') && (
              <div className="grid grid-cols-2 border-b border-[#f1f5f9] px-2.5 py-1 items-center">
                <span className="text-[#4b5563]">Name</span>
                <span className="text-[#111827] truncate">{activeDef.id}</span>
              </div>
            )}

            {matchesFilter('Parent') && (
              <div className="grid grid-cols-2 border-b border-[#f1f5f9] px-2.5 py-1 items-center">
                <span className="text-[#4b5563]">Parent</span>
                <span className="text-[#111827]">Workspace</span>
              </div>
            )}

            {/* Transform / Tool Category */}
            <div className="px-2 py-1 bg-[#f3f4f6] border-b border-[#e5e7eb] font-semibold text-[#374151]">
              ▼ Transform & Tool
            </div>

            {matchesFilter('ActiveTool') && (
              <div className="grid grid-cols-2 border-b border-[#f1f5f9] px-2.5 py-1 items-center">
                <span className="text-[#4b5563]">ActiveTool</span>
                <span className="capitalize text-[#0078d4] font-medium">{activeTool.replace('_', ' ')}</span>
              </div>
            )}

            {(activeTool === 'sphere' || activeTool === 'cylinder') && (
              <div className="px-2.5 py-1.5 border-b border-[#f1f5f9] space-y-1">
                <div className="flex items-center justify-between text-[#4b5563]">
                  <span>Radius</span>
                  <span className="font-mono text-[#111827]">{sphereRadius}</span>
                </div>
                <input
                  type="range"
                  min="2"
                  max="12"
                  value={sphereRadius}
                  onChange={(e) => setSphereRadius(Number(e.target.value))}
                  className="w-full accent-[#0078d4] cursor-pointer"
                />
              </div>
            )}

            {(activeTool === 'wall' || activeTool === 'hollow_box') && (
              <div className="px-2.5 py-1.5 border-b border-[#f1f5f9] space-y-1">
                <div className="flex items-center justify-between text-[#4b5563]">
                  <span>Height</span>
                  <span className="font-mono text-[#111827]">{wallHeight}</span>
                </div>
                <input
                  type="range"
                  min="1"
                  max="10"
                  value={wallHeight}
                  onChange={(e) => setWallHeight(Number(e.target.value))}
                  className="w-full accent-[#0078d4] cursor-pointer"
                />
              </div>
            )}

            {hoverCoord && (
              <div className="grid grid-cols-2 border-b border-[#f1f5f9] px-2.5 py-1 items-center">
                <span className="text-[#4b5563]">Position</span>
                <span className="font-mono text-[#0078d4]">
                  {hoverCoord.x}, {hoverCoord.y}, {hoverCoord.z}
                </span>
              </div>
            )}

            {hoverDef && (
              <div className="grid grid-cols-2 border-b border-[#f1f5f9] px-2.5 py-1 items-center">
                <span className="text-[#4b5563]">Target</span>
                <span className="text-[#111827] truncate">{hoverDef.name}</span>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
