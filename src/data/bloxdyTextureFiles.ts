// Shared official Bloxdy texture mapping (pure data with zero DOM/Three.js imports)
export const BLOXDY_FILE_MAP: Record<
  string,
  { top?: string; side?: string; bottom?: string; all?: string }
> = {
  grass_block: {
    top: 'grass_top.png',
    side: 'grass_block_side.png',
    bottom: 'dirt.png',
  },
  dirt: { all: 'dirt.png' },
  sand: { all: 'sand.png' },
  stone: { all: 'stone.png' },
  messy_stone: { all: 'messy_stone.png' },
  mossy_messy_stone: { all: 'cobblestone_mossy.png' },
  stone_brick: { all: 'stonebrick.png' },

  maple_log: { all: 'log_maple.png' },
  pine_log: { all: 'log_pine.png' },
  aspen_log: { all: 'log_aspen.png' },
  cedar_log: { all: 'log_cedar.png' },

  maple_planks: { all: 'planks_maple.png' },
  aspen_planks: { all: 'planks_aspen.png' },
  cedar_planks: { all: 'planks_cedar.png' },
  pine_planks: { all: 'planks_pine.png' },
  plum_planks: { all: 'planks_plum.png' },
  jungle_planks: { all: 'planks_jungle.png' },

  maple_leaves: { all: 'leaves_maple.png' },
  cherry_leaves: { all: 'leaves_cherry.png' },
  pine_leaves: { all: 'leaves_pine.png' },
  aspen_leaves: { all: 'leaves_aspen.png' },

  bricks: { all: 'brick.png' },
  glass: { all: 'glass.png' },
  black_glass: { all: 'glass_black.png' },
  bookshelf: { side: 'bookshelf.png', top: 'planks_maple.png', bottom: 'planks_maple.png' },
  sandstone: { top: 'sandstone_top.png', side: 'sandstone_normal.png', bottom: 'sandstone_normal.png' },
  bedrock: { all: 'bedrock.png' },

  iron_block: { all: 'iron_block.png' },
  gold_block: { all: 'gold_block.png' },
  diamond_block: { all: 'diamond_block.png' },
  emerald_block: { all: 'emerald_block.png' },
  moonstone_block: { all: 'moonstone_block.png' },
  obsidian: { all: 'obsidian.png' },

  dim_lamp_on: { all: 'redstone_lamp_on.png' },
  white_neon: { all: 'neon_white.png' },
  neon_cyan: { all: 'neon_cyan.png' },
  neon_magenta: { all: 'neon_magenta.png' },

  concrete_white: { all: 'white_concrete.png' },
  concrete_black: { all: 'black_concrete.png' },
  concrete_blue: { all: 'blue_concrete.png' },
  concrete_red: { all: 'red_concrete.png' },
  concrete_yellow: { all: 'yellow_concrete.png' },

  water: { all: 'water.png' },
  ice: { all: 'ice.png' },
  lava: { all: 'lava0.png' },
  bouncy_bomb_block: { all: 'bouncy_bomb_block.png' },
  moonstone_explosive: {
    top: 'moonstone_explosive_top.png',
    side: 'moonstone_explosive_side.png',
    bottom: 'moonstone_explosive_top.png',
  },
  checkpoint: { all: 'checkpoint_block.png' },
  generator_spawn_red: {
    top: 'generator_spawn_block_red_top.png',
    side: 'generator_spawn_block_red_side.png',
    bottom: 'generator_spawn_block_red_top.png',
  },
  jump_pad: { all: 'jump_pad.png' },
  strong_jump_pad: { all: 'jump_pad_strong.png' },
  landing_pad: { all: 'landing_pad.png' },
};

export function getAllBloxdyTextureFilenames(): string[] {
  const seen = new Set<string>();
  for (const spec of Object.values(BLOXDY_FILE_MAP)) {
    if (spec.all) seen.add(spec.all);
    if (spec.top) seen.add(spec.top);
    if (spec.side) seen.add(spec.side);
    if (spec.bottom) seen.add(spec.bottom);
  }
  return Array.from(seen);
}
