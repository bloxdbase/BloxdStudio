import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Box, Layers, RefreshCw, Replace, PlusSquare, X } from 'lucide-react';
import {
  ConvertedModelResult,
  LoadedExternalModel,
} from '../../utils/modelImporter';
import { getBlockDef } from '../../data/blockDefinitions';
import { getBloxdyTextureUrl } from '../../utils/bloxdyTextures';
import { parseCoordKey } from '../../utils/schematicUtils';

export type ModelPlaceMode = 'replace' | 'add';

interface ModelImportModalProps {
  model: LoadedExternalModel | null;
  onClose: () => void;
  onConfirm: (result: ConvertedModelResult, placeMode: ModelPlaceMode) => void;
}

const SIZE_PRESETS = [16, 24, 32, 48, 64];

/**
 * Lightweight isometric block preview canvas so users see the converted blocks immediately
 * as they adjust size, fill, and palette settings.
 */
const VoxelPreviewCanvas: React.FC<{ result: ConvertedModelResult; yaw: number }> = ({
  result,
  yaw,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    // Subtle dark gradient backdrop
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#18202c');
    bg.addColorStop(1, '#10141c');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    if (result.voxels.size === 0) return;

    const maxDim = Math.max(
      result.dimensions.width,
      result.dimensions.height,
      result.dimensions.depth,
      1
    );
    const tileScale = Math.max(2, Math.min(18, (Math.min(w, h) * 0.62) / maxDim));
    const cosY = Math.cos(yaw);
    const sinY = Math.sin(yaw);
    const pitch = 0.52;
    const cosP = Math.cos(pitch);
    const sinP = Math.sin(pitch);

    const cx = w * 0.5;
    const cy = h * 0.58 + (result.dimensions.height * tileScale * cosP) * 0.28;

    const colorCache = new Map<string, { top: string; left: string; right: string }>();
    const shadeHex = (hex: string, factor: number) => {
      const clean = hex.replace('#', '');
      const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
      const n = parseInt(full, 16);
      if (Number.isNaN(n)) return hex;
      const r = Math.max(0, Math.min(255, Math.round(((n >> 16) & 255) * factor)));
      const g = Math.max(0, Math.min(255, Math.round(((n >> 8) & 255) * factor)));
      const b = Math.max(0, Math.min(255, Math.round((n & 255) * factor)));
      return `rgb(${r},${g},${b})`;
    };

    const getShades = (blockId: string) => {
      let s = colorCache.get(blockId);
      if (!s) {
        const base = getBlockDef(blockId).color;
        s = {
          top: shadeHex(base, 1.12),
          left: shadeHex(base, 0.88),
          right: shadeHex(base, 0.68),
        };
        colorCache.set(blockId, s);
      }
      return s;
    };

    // Cull completely hidden interior voxels so rendering stays silky smooth even at 40k blocks
    const points: Array<{ sx: number; sy: number; depth: number; blockId: string }> = [];
    const stride = result.voxels.size > 14000 ? 2 : 1;
    let idx = 0;

    for (const [key, data] of result.voxels) {
      if (stride > 1 && idx++ % stride !== 0) continue;
      const { x, y, z } = parseCoordKey(key);
      if (
        stride === 1 &&
        result.voxels.has(`${x + 1},${y},${z}`) &&
        result.voxels.has(`${x - 1},${y},${z}`) &&
        result.voxels.has(`${x},${y + 1},${z}`) &&
        result.voxels.has(`${x},${y - 1},${z}`) &&
        result.voxels.has(`${x},${y},${z + 1}`) &&
        result.voxels.has(`${x},${y},${z - 1}`)
      ) {
        continue;
      }

      const rx = x * cosY - z * sinY;
      const rz = x * sinY + z * cosY;
      const sx = cx + rx * tileScale;
      const sy = cy - y * tileScale * cosP + rz * tileScale * sinP;
      const depth = rz * cosP + y * sinP * 0.1;
      points.push({ sx, sy, depth, blockId: data.blockId });
    }

    points.sort((a, b) => a.depth - b.depth);
    const sz = Math.max(2, tileScale * 1.05);
    const half = sz * 0.5;

    for (const pt of points) {
      const shades = getShades(pt.blockId);
      ctx.fillStyle = shades.left;
      ctx.fillRect(pt.sx - half, pt.sy - half, sz, sz);
      ctx.fillStyle = shades.top;
      ctx.fillRect(pt.sx - half, pt.sy - half, sz, Math.max(1.2, sz * 0.34));
      ctx.fillStyle = shades.right;
      ctx.fillRect(pt.sx + half * 0.3, pt.sy - half * 0.66, sz * 0.35, sz * 0.83);
    }
  }, [result, yaw]);

  return (
    <canvas
      ref={canvasRef}
      width={460}
      height={260}
      className="w-full h-[210px] rounded border border-[#27272a] bg-[#10141c]"
    />
  );
};

export const ModelImportModal: React.FC<ModelImportModalProps> = ({
  model,
  onClose,
  onConfirm,
}) => {
  const [maxDimension, setMaxDimension] = useState(32);
  const [fillInterior, setFillInterior] = useState(false);
  const [allowSpecialBlocks, setAllowSpecialBlocks] = useState(false);
  const [placeMode, setPlaceMode] = useState<ModelPlaceMode>('add');
  const [yaw, setYaw] = useState(0.68);

  // Reset controls when a new model is loaded
  useEffect(() => {
    if (model) {
      setMaxDimension(32);
      setFillInterior(false);
      setAllowSpecialBlocks(false);
      setYaw(0.68);
    }
  }, [model]);

  const result = useMemo<ConvertedModelResult | null>(() => {
    if (!model) return null;
    return model.convert({
      maxDimension,
      fillInterior,
      allowSpecialBlocks,
    });
  }, [model, maxDimension, fillInterior, allowSpecialBlocks]);

  if (!model || !result) return null;

  return (
    <div className="fixed inset-0 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4 z-50 select-none">
      <div className="w-full max-w-2xl bg-[#18181b] border border-[#27272a] rounded-lg shadow-2xl overflow-hidden text-zinc-200 flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="px-4 py-3 bg-[#121214] border-b border-[#27272a] flex items-center justify-between">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-7 h-7 rounded bg-sky-950 border border-sky-700/70 flex items-center justify-center text-[#38bdf8] shrink-0">
              <Box className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <div className="text-sm font-semibold text-white truncate flex items-center gap-2">
                <span className="truncate">{model.name}</span>
                <span className="px-1.5 py-0.5 rounded bg-[#27272a] text-[10px] font-mono text-sky-300 uppercase shrink-0">
                  {model.formatLabel}
                </span>
              </div>
              <div className="text-[11px] text-zinc-400">
                Convert 3D model to Bloxd.io blocks
                {model.hasTextures ? ' · Textures detected' : ''}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded hover:bg-[#27272a] text-zinc-400 hover:text-white transition-colors"
            title="Cancel import"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 space-y-4 overflow-y-auto">
          {/* Live Block Preview */}
          <div className="relative">
            <VoxelPreviewCanvas result={result} yaw={yaw} />
            <button
              type="button"
              onClick={() => setYaw((y) => y + Math.PI / 4)}
              className="absolute top-2 right-2 px-2 py-1 rounded bg-[#18181b]/90 hover:bg-[#27272a] border border-[#3f3f46] text-[11px] text-zinc-200 flex items-center gap-1"
              title="Rotate preview"
            >
              <RefreshCw className="w-3 h-3" />
              <span>Rotate</span>
            </button>
            <div className="absolute bottom-2 left-2 px-2 py-0.5 rounded bg-[#121214]/90 border border-[#27272a] text-[11px] font-mono text-zinc-200">
              {result.voxels.size.toLocaleString()} blocks · {result.dimensions.width}×
              {result.dimensions.height}×{result.dimensions.depth}
            </div>
          </div>

          {/* Controls Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {/* Size control */}
            <div className="bg-[#121214] border border-[#27272a] rounded-md p-3 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-zinc-200">Size (max blocks)</span>
                <span className="font-mono text-[#38bdf8]">{maxDimension}</span>
              </div>
              <input
                type="range"
                min={8}
                max={64}
                step={2}
                value={maxDimension}
                onChange={(e) => setMaxDimension(Number(e.target.value))}
                className="w-full accent-[#0284c7]"
              />
              <div className="flex items-center gap-1">
                {SIZE_PRESETS.map((sz) => (
                  <button
                    key={sz}
                    type="button"
                    onClick={() => setMaxDimension(sz)}
                    className={`flex-1 py-0.5 rounded text-[11px] font-mono border transition-colors ${
                      maxDimension === sz
                        ? 'bg-[#0284c7] border-[#38bdf8] text-white'
                        : 'bg-[#18181b] border-[#27272a] text-zinc-400 hover:text-white'
                    }`}
                  >
                    {sz}
                  </button>
                ))}
              </div>
            </div>

            {/* Placement & Options */}
            <div className="bg-[#121214] border border-[#27272a] rounded-md p-3 space-y-2.5">
              <div className="flex items-center gap-1.5 text-xs">
                <button
                  type="button"
                  onClick={() => setPlaceMode('add')}
                  className={`flex-1 py-1.5 px-2 rounded border text-[11px] font-medium flex items-center justify-center gap-1.5 transition-colors ${
                    placeMode === 'add'
                      ? 'bg-[#0284c7] border-[#38bdf8] text-white'
                      : 'bg-[#18181b] border-[#27272a] text-zinc-300 hover:bg-[#202024]'
                  }`}
                >
                  <PlusSquare className="w-3.5 h-3.5" />
                  <span>Add to World</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPlaceMode('replace')}
                  className={`flex-1 py-1.5 px-2 rounded border text-[11px] font-medium flex items-center justify-center gap-1.5 transition-colors ${
                    placeMode === 'replace'
                      ? 'bg-[#0284c7] border-[#38bdf8] text-white'
                      : 'bg-[#18181b] border-[#27272a] text-zinc-300 hover:bg-[#202024]'
                  }`}
                >
                  <Replace className="w-3.5 h-3.5" />
                  <span>Replace World</span>
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px]">
                <label className="flex items-center gap-1.5 cursor-pointer text-zinc-300">
                  <input
                    type="checkbox"
                    checked={fillInterior}
                    onChange={(e) => setFillInterior(e.target.checked)}
                    className="accent-[#0284c7]"
                  />
                  <span>Solid fill interior</span>
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer text-zinc-300">
                  <input
                    type="checkbox"
                    checked={allowSpecialBlocks}
                    onChange={(e) => setAllowSpecialBlocks(e.target.checked)}
                    className="accent-[#0284c7]"
                  />
                  <span>Use ore &amp; neon blocks</span>
                </label>
              </div>
            </div>
          </div>

          {/* Top Block Palette Breakdown */}
          {result.topBlocks.length > 0 && (
            <div className="space-y-1.5">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-zinc-400">
                <Layers className="w-3.5 h-3.5 text-[#38bdf8]" />
                <span>Matched Bloxd.io blocks</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {result.topBlocks.map(({ blockId, count }) => {
                  const def = getBlockDef(blockId);
                  return (
                    <div
                      key={blockId}
                      className="flex items-center gap-1.5 px-2 py-1 rounded bg-[#121214] border border-[#27272a] text-[11px]"
                    >
                      <img
                        src={getBloxdyTextureUrl(blockId)}
                        alt={def.name}
                        className="w-3.5 h-3.5 rounded-xs object-cover [image-rendering:pixelated]"
                        onError={(e) => {
                          (e.target as HTMLImageElement).style.backgroundColor = def.color;
                        }}
                      />
                      <span className="text-zinc-200">{def.name}</span>
                      <span className="font-mono text-zinc-500">{count}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-4 py-3 bg-[#121214] border-t border-[#27272a] flex items-center justify-between gap-2">
          <div className="text-[11px] text-zinc-500 font-mono">
            {model.triangleCount.toLocaleString()} tris → {result.voxels.size.toLocaleString()} blocks
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 rounded bg-[#27272a] hover:bg-[#3f3f46] text-xs font-medium text-zinc-200 transition-colors"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => onConfirm(result, placeMode)}
              disabled={result.voxels.size === 0}
              className="px-3.5 py-1.5 rounded bg-[#0284c7] hover:bg-[#0369a1] disabled:opacity-50 text-xs font-semibold text-white transition-colors"
            >
              Convert &amp; Place Blocks
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
