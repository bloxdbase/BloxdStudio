export type BlockCategory =
  | 'building'
  | 'nature'
  | 'ores'
  | 'decorative'
  | 'interactive'
  | 'colored';

export interface BlockDefinition {
  id: string;
  name: string;
  category: BlockCategory;
  color: string; // Fallback or base tint
  textureType: string;
  transparent?: boolean;
  opacity?: number;
  emissive?: string;
  emissiveIntensity?: number;
  bouncy?: boolean;
  slippery?: boolean;
  climbable?: boolean;
  description: string;
}

export type ToolType =
  | 'select'
  | 'pencil'
  | 'box'
  | 'hollow_box'
  | 'wall'
  | 'sphere'
  | 'cylinder'
  | 'stair'
  | 'paint_bucket'
  | 'eyedropper'
  | 'eraser';

export type CameraMode = 'orbit' | 'first_person' | 'fly' | 'top_down';

export type SkyPreset = 'day' | 'sunset' | 'night' | 'cyber_void' | 'autumn' | 'dreamy';

export interface VoxelPosition {
  x: number;
  y: number;
  z: number;
}

export interface VoxelData {
  blockId: string;
  color?: string;
}

export type VoxelMap = Map<string, VoxelData>;

export interface HistoryStep {
  description: string;
  added: Map<string, VoxelData>; // coords added in this step
  removed: Map<string, VoxelData>; // coords replaced or removed
}

export interface BloxdSchematic {
  format: 'bloxd-schematic';
  version: '1.2.0';
  name: string;
  author: string;
  description: string;
  createdAt: string;
  dimensions: {
    width: number;
    height: number;
    depth: number;
  };
  bounds: {
    minX: number;
    minY: number;
    minZ: number;
    maxX: number;
    maxY: number;
    maxZ: number;
  };
  origin: VoxelPosition;
  spawnPoint: VoxelPosition;
  gameMode: 'Peaceful' | 'Creative' | 'Parkour' | 'Survival' | 'Bedwars';
  environment: {
    skyPreset: SkyPreset;
    fogColor: string;
    ambientLight: number;
    shadows: boolean;
  };
  palette: string[]; // List of block IDs
  blocks: Array<{
    x: number;
    y: number;
    z: number;
    id: number; // Index into palette
  }>;
  folders?: StudioFolder[];
  scripts?: StudioScript[];
  metadata: {
    totalBlocks: number;
    generator: string;
    tags: string[];
  };
}

export interface PrefabItem {
  id: string;
  name: string;
  category: string;
  author: string;
  blockCount: number;
  description: string;
  tags: string[];
  dimensions: { width: number; height: number; depth: number };
  voxels: Array<{ x: number; y: number; z: number; blockId: string }>;
}

export interface StudioFolder {
  id: string;
  name: string;
  isOpen?: boolean;
}

export type ScriptLanguage = 'javascript' | 'typescript';

export type ScriptKind =
  | 'script'
  | 'index'
  | 'product'
  | 'membership'
  | 'refund'
  | 'product_info'
  | 'purchased'
  | 'changed'
  | 'member_info'
  | 'active_list'
  | 'prompt_closed'
  | 'shop_item'
  | 'ui_custom_buttons'
  | 'ui_middle_text_upper'
  | 'ui_middle_text_top'
  | 'ui_middle_text_lower'
  | 'ui_right_info_text'
  | 'entity_name_tag_info'
  | 'entity_interact_bool'
  | 'entity_interact_prompt'
  | 'alt_on_player_click'
  | 'alt_on_player_alt_action'
  | 'alt_on_player_attempt_alt_action'
  | 'mesh_entity'
  | 'mesh_entity_box'
  | 'mesh_entity_block'
  | 'mesh_entity_person'
  | 'mesh_entity_leaderboard'
  | 'mesh_entity_particles';

export interface ShopItemParams {
  itemKey: string;
  image: string;
  cost: number;
  currency: string;
  amount?: number;
  customTitle?: string;
  description?: string;
  canBuy?: boolean;
  sell?: boolean;
  sortPriority?: number;
  onBoughtMessage?: string;
}

export interface StudioScript {
  id: string;
  name: string;
  code: string;
  enabled: boolean;
  folderId?: string | null;
  parentScriptId?: string | null;
  description?: string;
  language?: ScriptLanguage;
  kind?: ScriptKind;
  shopItem?: ShopItemParams;
}

export interface BloxdStudioExport {
  format: 'bloxd-studio-export';
  extension: '.bx';
  version: '1.0.0';
  name: string;
  author: string;
  description: string;
  createdAt: string;
  gameMode: 'Peaceful' | 'Creative' | 'Parkour' | 'Survival' | 'Bedwars';
  spawnPoint: VoxelPosition;
  environment: {
    skyPreset: SkyPreset;
    fogColor: string;
    ambientLight: number;
    shadows: boolean;
  };
  schematic: BloxdSchematic;
  folders: StudioFolder[];
  scripts: StudioScript[];
  metadata: {
    totalBlocks: number;
    totalScripts: number;
    totalFolders: number;
    generator: string;
    tags: string[];
  };
}
