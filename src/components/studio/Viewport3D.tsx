import React, { useEffect, useMemo, useRef, useState, useCallback } from 'react';
import * as THREE from 'three';
import {
  VoxelMap,
  VoxelPosition,
  ToolType,
  CameraMode,
  SkyPreset,
  StudioScript,
} from '../../types/bloxd';
import { getBlockDef } from '../../data/blockDefinitions';
import { getBlockMaterial, clearMaterialCache } from '../../utils/textureGenerator';
import { addTextureLoadListener, loadBloxdyTexture } from '../../utils/bloxdyTextures';
import { makeCoordKey, parseCoordKey } from '../../utils/schematicUtils';
import { BloxdScriptRuntime, ScriptChatMessage } from '../../utils/bloxdScriptRuntime';
import { ShaderPackConfig } from '../../utils/packImporter';
import {
  formatBloxdKeycode,
  parseBloxdUiFromScripts,
  ParsedTextSpan,
} from '../../utils/uiScriptParser';
import {
  Play,
  Store,
  Settings,
  LogOut,
  Users,
  Video,
  Smile,
  UserPlus,
  Trophy,
  X,
  Shirt,
  Award,
  Ticket,
  List,
  ShoppingBag,
  ShoppingCart,
  Flag,
  Zap,
  Sparkles,
} from 'lucide-react';

interface Viewport3DProps {
  voxels: VoxelMap;
  scripts?: StudioScript[];
  worldName?: string;
  playerName?: string | null;
  onModifyVoxels: (
    toAdd: Map<string, { blockId: string }>,
    toRemove: Map<string, { blockId: string }>,
    description: string
  ) => void;
  activeBlockId: string;
  setActiveBlockId: (id: string) => void;
  activeTool: ToolType;
  cameraMode: CameraMode;
  skyPreset: SkyPreset;
  showGrid: boolean;
  spawnPoint: VoxelPosition;
  isPlaying: boolean;
  onStopPlay: () => void;
  sphereRadius: number;
  wallHeight: number;
  setHoverCoord: (pos: VoxelPosition | null) => void;
  setHoverBlockId: (id: string | null) => void;
  onRuntimeLog?: (msg: ScriptChatMessage) => void;
  shaderPack?: ShaderPackConfig | null;
}

// Simple Web Audio Sound Synthesizer for authentic block effects
class SoundFX {
  private ctx: AudioContext | null = null;

  private getCtx() {
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (AudioCtx) this.ctx = new AudioCtx();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
    return this.ctx;
  }

  playPop() {
    const ctx = this.getCtx();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(320, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(140, ctx.currentTime + 0.08);
    gain.gain.setValueAtTime(0.12, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.08);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.08);
  }

  playBreak() {
    const ctx = this.getCtx();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(180, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(60, ctx.currentTime + 0.1);
    gain.gain.setValueAtTime(0.1, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.1);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.1);
  }

  playBoing() {
    const ctx = this.getCtx();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(280, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(700, ctx.currentTime + 0.25);
    gain.gain.setValueAtTime(0.15, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.25);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.25);
  }

  playChime() {
    const ctx = this.getCtx();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(587, ctx.currentTime); // D5
    osc.frequency.setValueAtTime(880, ctx.currentTime + 0.1); // A5
    gain.gain.setValueAtTime(0.1, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.35);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.35);
  }
}

const sfx = new SoundFX();

const BLOXD_COLOR_MAP: Record<string, string> = {
  '0': '#000000',
  '1': '#0000aa',
  '2': '#00aa00',
  '3': '#00aaaa',
  '4': '#aa0000',
  '5': '#aa00aa',
  '6': '#ffaa00',
  '7': '#aaaaaa',
  '8': '#555555',
  '9': '#5555ff',
  a: '#55ff55',
  b: '#55ffff',
  c: '#ff5555',
  d: '#ff55ff',
  e: '#ffff55',
  f: '#ffffff',
};

function renderBloxdText(raw: string): React.ReactNode {
  const parts = raw.split(/(§[0-9a-f])/gi);
  let currentColor = '#f8fafc';
  return parts.map((part, idx) => {
    if (part.length === 2 && part[0] === '§') {
      const code = part[1].toLowerCase();
      if (BLOXD_COLOR_MAP[code]) currentColor = BLOXD_COLOR_MAP[code];
      return null;
    }
    if (!part) return null;
    return (
      <span key={idx} style={{ color: currentColor }}>
        {part}
      </span>
    );
  });
}

function renderUiSpans(spans: ParsedTextSpan[]): React.ReactNode {
  return spans.map((span, idx) => {
    const style: React.CSSProperties = {
      color: span.style?.color || '#f8fafc',
    };
    if (span.style?.fontWeight && /^(bold|normal|[1-9]00)$/i.test(span.style.fontWeight)) {
      style.fontWeight = span.style.fontWeight;
    }
    if (span.style?.fontSize && /^\d{1,3}(px|rem|em|%)$/.test(span.style.fontSize)) {
      style.fontSize = span.style.fontSize;
    }
    return (
      <span key={idx} style={style}>
        {span.str}
      </span>
    );
  });
}

function BloxdAvatarHead({
  size = 32,
  className = '',
}: {
  size?: number;
  className?: string;
}) {
  return (
    <img
      src="./bloxd-logo.svg"
      alt="Bloxd"
      width={size}
      height={size}
      style={{ width: size, height: size, imageRendering: 'pixelated' }}
      className={`shrink-0 object-contain select-none ${className}`}
      draggable={false}
    />
  );
}

function BloxdAvatarBody() {
  return (
    <svg
      width={116}
      height={168}
      viewBox="0 0 16 24"
      style={{ imageRendering: 'pixelated' }}
      aria-hidden="true"
      className="drop-shadow-[0_12px_20px_rgba(0,0,0,0.45)]"
    >
      {/* Head matching official /bloxd-logo.svg */}
      <rect x="4" y="0" width="8" height="2" fill="#2E2E2E" />
      <rect x="4" y="2" width="1" height="1" fill="#2E2E2E" />
      <rect x="11" y="2" width="1" height="1" fill="#2E2E2E" />
      <rect x="5" y="2" width="6" height="1" fill="#E3A275" />
      <rect x="4" y="3" width="8" height="5" fill="#E6A476" />
      {/* Brows */}
      <rect x="4.5" y="3" width="2.5" height="0.8" fill="#2F2E2E" />
      <rect x="9" y="3" width="2.5" height="0.8" fill="#2F2E2E" />
      {/* Eyes (white outer, navy upper pupil, black lower pupil) */}
      <rect x="4.5" y="4" width="1.2" height="2" fill="#F3F5F8" />
      <rect x="5.7" y="4" width="1.3" height="1" fill="#083565" />
      <rect x="5.7" y="5" width="1.3" height="1" fill="#040303" />
      <rect x="9" y="4" width="1.3" height="1" fill="#083565" />
      <rect x="9" y="5" width="1.3" height="1" fill="#040303" />
      <rect x="10.3" y="4" width="1.2" height="2" fill="#F3F5F8" />
      {/* Cheeks */}
      <rect x="4" y="6.5" width="1.8" height="1.5" fill="#ECB085" />
      <rect x="10.2" y="6.5" width="1.8" height="1.5" fill="#ECB085" />
      {/* Torso */}
      <rect x="4" y="8" width="8" height="8" fill="#2c6eb5" />
      <rect x="6" y="8" width="4" height="8" fill="#3b82d6" />
      <rect x="7" y="10" width="2" height="2" fill="#f4c842" />
      {/* Arms */}
      <rect x="1" y="8" width="3" height="6" fill="#2c6eb5" />
      <rect x="1" y="14" width="3" height="2" fill="#E6A476" />
      <rect x="12" y="8" width="3" height="6" fill="#2c6eb5" />
      <rect x="12" y="14" width="3" height="2" fill="#E6A476" />
      {/* Legs */}
      <rect x="4" y="16" width="4" height="6" fill="#2b3a55" />
      <rect x="8" y="16" width="4" height="6" fill="#24314a" />
      {/* Shoes */}
      <rect x="4" y="22" width="4" height="2" fill="#1a1f2e" />
      <rect x="8" y="22" width="4" height="2" fill="#1a1f2e" />
    </svg>
  );
}

export const Viewport3D: React.FC<Viewport3DProps> = ({
  voxels,
  scripts = [],
  worldName = 'Your Bloxd World',
  playerName = null,
  onModifyVoxels,
  activeBlockId,
  setActiveBlockId,
  activeTool,
  cameraMode,
  skyPreset,
  showGrid,
  spawnPoint,
  isPlaying,
  onStopPlay,
  sphereRadius,
  wallHeight,
  setHoverCoord,
  setHoverBlockId,
  onRuntimeLog,
  shaderPack = null,
}) => {
  const displayName = (playerName && playerName.trim()) || 'Guest';
  const displayNameRef = useRef(displayName);
  useEffect(() => {
    displayNameRef.current = displayName;
  }, [displayName]);
  const onRuntimeLogRef = useRef(onRuntimeLog);
  useEffect(() => {
    onRuntimeLogRef.current = onRuntimeLog;
  }, [onRuntimeLog]);
  const containerRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const [webglError, setWebglError] = useState<string | null>(null);

  // Mesh clusters for instancing
  const instancedMeshesRef = useRef<Map<string, THREE.InstancedMesh>>(new Map());
  const voxelGroupRef = useRef<THREE.Group | null>(null);

  // Tools & Preview state
  const [startPoint, setStartPoint] = useState<VoxelPosition | null>(null);
  const [currentHover, setCurrentHover] = useState<VoxelPosition | null>(null);
  const hoverBoxRef = useRef<THREE.LineSegments | null>(null);
  const selectionPreviewRef = useRef<THREE.LineSegments | null>(null);
  const spawnMarkerRef = useRef<THREE.Group | null>(null);
  const baseplateMeshRef = useRef<THREE.Mesh | null>(null);
  const gridHelperRef = useRef<THREE.GridHelper | null>(null);
  const skyDomeMatRef = useRef<THREE.ShaderMaterial | null>(null);
  const skyDomeMeshRef = useRef<THREE.Mesh | null>(null);
  const customSkyTexRef = useRef<THREE.Texture | THREE.CubeTexture | null>(null);
  const sunMeshRef = useRef<THREE.Mesh | null>(null);
  const cloudsGroupRef = useRef<THREE.Group | null>(null);
  const isChatOpenRef = useRef(false);
  const exitingForChatRef = useRef(false);
  const wasLockedDuringPlayRef = useRef(false);

  // Lighting references
  const dirLightRef = useRef<THREE.DirectionalLight | null>(null);
  const hemiLightRef = useRef<THREE.HemisphereLight | null>(null);

  // Auto-reload meshes when textures from Bloxdy GitHub finish loading
  const [textureTick, setTextureTick] = useState(0);
  useEffect(() => {
    const unsub = addTextureLoadListener(() => {
      clearMaterialCache();
      setTextureTick((t) => t + 1);
    });
    return unsub;
  }, []);

  // Orbit camera parameters
  const orbitRef = useRef({
    radius: 35,
    theta: Math.PI / 4,
    phi: Math.PI / 3.5,
    target: new THREE.Vector3(0, 5, 0),
    isDragging: false,
    dragButton: -1,
    startX: 0,
    startY: 0,
  });

  // Play Mode Player Physics state
  const playerRef = useRef({
    pos: new THREE.Vector3(spawnPoint.x, spawnPoint.y + 1.6, spawnPoint.z),
    vel: new THREE.Vector3(),
    onGround: false,
    pitch: 0,
    yaw: 0,
    keys: {
      w: false,
      a: false,
      s: false,
      d: false,
      space: false,
      shift: false,
      arrowLeft: false,
      arrowRight: false,
      arrowUp: false,
      arrowDown: false,
    },
    isPointerLocked: false,
    isDraggingLook: false,
    lastMouseX: 0,
    lastMouseY: 0,
    isFlying: false,
    health: 20,
    lastStepKey: '',
  });

  // Live Play-Mode Script Runtime & World Session state
  const runtimeRef = useRef<BloxdScriptRuntime | null>(null);
  const [playVoxels, setPlayVoxels] = useState<VoxelMap | null>(null);
  const playVoxelsRef = useRef<VoxelMap>(voxels);
  const playSpawnRef = useRef<VoxelPosition>(spawnPoint);
  const [playSkyOverride, setPlaySkyOverride] = useState<SkyPreset | null>(null);
  const [playHealth, setPlayHealth] = useState(20);
  const [isPlayFlying, setIsPlayFlying] = useState(false);
  const [chatLogs, setChatLogs] = useState<ScriptChatMessage[]>([]);
  const [scriptModifiedCount, setScriptModifiedCount] = useState(0);
  const [actionBanner, setActionBanner] = useState<string | null>(null);
  const actionQueueRef = useRef<Array<{ text: string; durationMs: number }>>([]);
  const isActionShowingRef = useRef(false);
  const actionTimeoutRef = useRef<number | null>(null);
  const [activeUiMiddleIdx, setActiveUiMiddleIdx] = useState(0);
  const [interactionPromptText, setInteractionPromptText] = useState<string | null>(null);
  const [targetedBlockInfo, setTargetedBlockInfo] = useState<{
    x: number;
    y: number;
    z: number;
    blockId: string;
    entityId: string;
  } | null>(null);
  const targetedBlockRef = useRef<{
    x: number;
    y: number;
    z: number;
    blockId: string;
    entityId: string;
  } | null>(null);
  const [isChatOpen, setIsChatOpen] = useState(false);
  const [chatInput, setChatInput] = useState('');
  const chatInputRef = useRef<HTMLInputElement>(null);
  const [activeOverlay, setActiveOverlay] = useState<'none' | 'lobby' | 'menu' | 'store'>('none');
  const activeOverlayRef = useRef<'none' | 'lobby' | 'menu' | 'store'>('none');
  const [isThirdPerson, setIsThirdPerson] = useState(false);
  const isThirdPersonRef = useRef(false);
  const avatarMeshRef = useRef<THREE.Group | null>(null);
  const shopItems = scripts.filter((s) => s.kind === 'shop_item');
  const parsedUi = useMemo(() => parseBloxdUiFromScripts(scripts), [scripts]);

  useEffect(() => {
    setActiveUiMiddleIdx(0);
  }, [parsedUi.middleTextQueue.length]);

  useEffect(() => {
    const queue = parsedUi.middleTextQueue;
    if (queue.length <= 1) return;
    const current = queue[activeUiMiddleIdx % queue.length];
    const timer = window.setTimeout(() => {
      setActiveUiMiddleIdx((prev) => (prev + 1) % queue.length);
    }, current?.durationMs || 2600);
    return () => window.clearTimeout(timer);
  }, [parsedUi.middleTextQueue, activeUiMiddleIdx]);

  useEffect(() => {
    activeOverlayRef.current = activeOverlay;
  }, [activeOverlay]);

  useEffect(() => {
    isThirdPersonRef.current = isThirdPerson;
  }, [isThirdPerson]);

  const activeSkyPreset = isPlaying && playSkyOverride ? playSkyOverride : skyPreset;
  const activeVoxels = isPlaying && playVoxels ? playVoxels : voxels;

  // Keep playVoxelsRef synced when not playing
  useEffect(() => {
    if (!isPlaying) {
      playVoxelsRef.current = voxels;
    }
  }, [isPlaying, voxels]);

  // Helper: check if a voxel is solid at integer coords
  const isVoxelAt = useCallback(
    (x: number, y: number, z: number): boolean => {
      const map = isPlaying ? playVoxelsRef.current : voxels;
      return map.has(makeCoordKey(x, y, z));
    },
    [isPlaying, voxels]
  );

  // 1. Initial Scene, Camera, Renderer Setup
  useEffect(() => {
    if (!containerRef.current) return;
    const container = containerRef.current;
    const width = Math.max(container.clientWidth, 1);
    const height = Math.max(container.clientHeight, 1);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    } catch {
      try {
        renderer = new THREE.WebGLRenderer({ antialias: false });
      } catch (err: any) {
        setWebglError(err?.message || 'WebGL 3D context could not be initialized.');
        return;
      }
    }

    const scene = new THREE.Scene();
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(60, width / height, 0.1, 1000);
    cameraRef.current = camera;

    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    rendererRef.current = renderer;
    container.appendChild(renderer.domElement);

    // Voxel root group
    const voxelGroup = new THREE.Group();
    voxelGroupRef.current = voxelGroup;
    scene.add(voxelGroup);

    // Bloxd Sky Gradient Dome
    const skyGeo = new THREE.SphereGeometry(260, 24, 16);
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        topColor: { value: new THREE.Color(0x4ea8ff) },
        bottomColor: { value: new THREE.Color(0xd2efff) },
      },
      vertexShader: `
        varying vec3 vWorldPos;
        void main() {
          vec4 worldPos = modelMatrix * vec4(position, 1.0);
          vWorldPos = worldPos.xyz;
          gl_Position = projectionMatrix * viewMatrix * worldPos;
        }
      `,
      fragmentShader: `
        uniform vec3 topColor;
        uniform vec3 bottomColor;
        varying vec3 vWorldPos;
        void main() {
          float h = normalize(vWorldPos).y;
          float t = clamp(pow(max(h, 0.0), 0.55), 0.0, 1.0);
          gl_FragColor = vec4(mix(bottomColor, topColor, t), 1.0);
        }
      `,
    });
    skyDomeMatRef.current = skyMat;
    const skyDomeMesh = new THREE.Mesh(skyGeo, skyMat);
    skyDomeMeshRef.current = skyDomeMesh;
    scene.add(skyDomeMesh);

    // Square Bloxd-style voxel Sun / Moon
    const sunMesh = new THREE.Mesh(
      new THREE.BoxGeometry(16, 16, 2),
      new THREE.MeshBasicMaterial({ color: 0xfff5b8, fog: false })
    );
    sunMesh.position.set(85, 110, -110);
    sunMesh.lookAt(0, 0, 0);
    sunMeshRef.current = sunMesh;
    scene.add(sunMesh);

    // Drifting blocky white Bloxd clouds
    const cloudsGroup = new THREE.Group();
    const cloudMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.88,
      fog: true,
    });
    const cloudDefs = [
      { x: -38, y: 34, z: -45, w: 18, d: 10 },
      { x: 18, y: 36, z: -55, w: 22, d: 12 },
      { x: 52, y: 33, z: -15, w: 16, d: 9 },
      { x: -58, y: 35, z: 12, w: 20, d: 11 },
      { x: 8, y: 37, z: 32, w: 24, d: 10 },
      { x: -24, y: 34, z: 54, w: 17, d: 9 },
      { x: 46, y: 35, z: 48, w: 15, d: 8 },
      { x: -75, y: 36, z: -30, w: 20, d: 12 },
    ];
    for (const c of cloudDefs) {
      const puff = new THREE.Mesh(new THREE.BoxGeometry(c.w, 2.2, c.d), cloudMat);
      puff.position.set(c.x, c.y, c.z);
      cloudsGroup.add(puff);
      const top = new THREE.Mesh(new THREE.BoxGeometry(c.w * 0.58, 1.8, c.d * 0.6), cloudMat);
      top.position.set(c.x + c.w * 0.08, c.y + 1.6, c.z - c.d * 0.05);
      cloudsGroup.add(top);
    }
    cloudsGroupRef.current = cloudsGroup;
    scene.add(cloudsGroup);

    // Grass-textured Bloxd horizon ground plane (uses Bloxdy grass_top.png with NearestFilter)
    const baseplateGeo = new THREE.PlaneGeometry(240, 240);
    const grassTex = loadBloxdyTexture('grass_top.png');
    const baseplateMat = new THREE.MeshStandardMaterial({
      color: 0x62b046,
      roughness: 0.95,
      metalness: 0.0,
    });
    if (grassTex && grassTex.image) {
      const tiledGrass = grassTex.clone();
      tiledGrass.wrapS = THREE.RepeatWrapping;
      tiledGrass.wrapT = THREE.RepeatWrapping;
      tiledGrass.repeat.set(240, 240);
      tiledGrass.magFilter = THREE.NearestFilter;
      tiledGrass.minFilter = THREE.NearestFilter;
      tiledGrass.colorSpace = THREE.SRGBColorSpace;
      tiledGrass.generateMipmaps = false;
      tiledGrass.needsUpdate = true;
      baseplateMat.map = tiledGrass;
      baseplateMat.color.setHex(0xffffff);
    }
    const baseplate = new THREE.Mesh(baseplateGeo, baseplateMat);
    baseplate.rotation.x = -Math.PI / 2;
    baseplate.position.y = -0.01;
    baseplate.receiveShadow = true;
    baseplateMeshRef.current = baseplate;
    scene.add(baseplate);

    // Subtle edit-mode build grid (automatically hidden during Play Solo)
    const grid = new THREE.GridHelper(64, 64, 0xffffff, 0xffffff);
    grid.position.y = 0.005;
    const gridMats = Array.isArray(grid.material) ? grid.material : [grid.material];
    for (const gm of gridMats) {
      gm.transparent = true;
      gm.opacity = 0.16;
    }
    gridHelperRef.current = grid;
    scene.add(grid);

    // Hover Outline Box (Green for placement, Red for delete)
    const boxGeo = new THREE.BoxGeometry(1.02, 1.02, 1.02);
    const edges = new THREE.EdgesGeometry(boxGeo);
    const lineMat = new THREE.LineBasicMaterial({
      color: 0x00ff88,
      linewidth: 2,
      depthTest: true,
      transparent: true,
      opacity: 0.85,
    });
    const hoverBox = new THREE.LineSegments(edges, lineMat);
    hoverBox.visible = false;
    hoverBoxRef.current = hoverBox;
    scene.add(hoverBox);

    // Selection Multi-Box Preview (for box fill, wall line, sphere)
    const selLineMat = new THREE.LineBasicMaterial({
      color: 0x38bdf8,
      linewidth: 2,
      transparent: true,
      opacity: 0.7,
    });
    const selBox = new THREE.LineSegments(new THREE.EdgesGeometry(boxGeo), selLineMat);
    selBox.visible = false;
    selectionPreviewRef.current = selBox;
    scene.add(selBox);

    // Spawn Point Marker — authentic Bloxd.io Generator Spawn Block (Red)
    const spawnGroup = new THREE.Group();
    const spawnBlockGeo = new THREE.BoxGeometry(1, 1, 1);
    const spawnBlockMats = getBlockMaterial('generator_spawn_red');
    const spawnBlockMesh = new THREE.Mesh(spawnBlockGeo, spawnBlockMats);
    spawnBlockMesh.position.y = 0.5;
    spawnBlockMesh.castShadow = true;
    spawnBlockMesh.receiveShadow = true;
    spawnGroup.add(spawnBlockMesh);

    const spawnOutline = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(1.04, 1.04, 1.04)),
      new THREE.LineBasicMaterial({ color: 0xf87171, transparent: true, opacity: 0.9 })
    );
    spawnOutline.position.y = 0.5;
    spawnGroup.add(spawnOutline);

    spawnMarkerRef.current = spawnGroup;
    scene.add(spawnGroup);

    // Simple blocky Bloxd-style player mesh visible only in 3rd-person camera mode (P)
    const avatarGroup = new THREE.Group();
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xe6a476 });
    const shirtMat = new THREE.MeshStandardMaterial({ color: 0x3b82d6 });
    const pantsMat = new THREE.MeshStandardMaterial({ color: 0x2b3a55 });
    const hairMat = new THREE.MeshStandardMaterial({ color: 0x2e2e2e });

    const head = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.55, 0.55), skinMat);
    head.position.y = 1.48;
    avatarGroup.add(head);
    const hair = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.16, 0.58), hairMat);
    hair.position.y = 1.72;
    avatarGroup.add(hair);
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.68, 0.3), shirtMat);
    torso.position.y = 0.88;
    avatarGroup.add(torso);
    const leftArm = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.62, 0.22), shirtMat);
    leftArm.position.set(-0.4, 0.9, 0);
    avatarGroup.add(leftArm);
    const rightArm = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.62, 0.22), shirtMat);
    rightArm.position.set(0.4, 0.9, 0);
    avatarGroup.add(rightArm);
    const leftLeg = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.54, 0.25), pantsMat);
    leftLeg.position.set(-0.14, 0.27, 0);
    avatarGroup.add(leftLeg);
    const rightLeg = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.54, 0.25), pantsMat);
    rightLeg.position.set(0.14, 0.27, 0);
    avatarGroup.add(rightLeg);
    avatarGroup.visible = false;
    avatarMeshRef.current = avatarGroup;
    scene.add(avatarGroup);

    // Lights
    const hemiLight = new THREE.HemisphereLight(0xffffff, 0x444455, 0.7);
    hemiLightRef.current = hemiLight;
    scene.add(hemiLight);

    const dirLight = new THREE.DirectionalLight(0xffffff, 1.2);
    dirLight.position.set(25, 45, 20);
    dirLight.castShadow = true;
    dirLight.shadow.mapSize.width = 2048;
    dirLight.shadow.mapSize.height = 2048;
    dirLight.shadow.camera.near = 0.5;
    dirLight.shadow.camera.far = 150;
    const d = 40;
    dirLight.shadow.camera.left = -d;
    dirLight.shadow.camera.right = d;
    dirLight.shadow.camera.top = d;
    dirLight.shadow.camera.bottom = -d;
    dirLight.shadow.bias = -0.0005;
    dirLightRef.current = dirLight;
    scene.add(dirLight);

    // Handle Resize
    const handleResize = () => {
      if (!container || !camera || !renderer) return;
      const w = container.clientWidth;
      const h = container.clientHeight;
      if (w <= 0 || h <= 0) return;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };

    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(container);

    // Cleanup
    return () => {
      resizeObserver.disconnect();
      renderer.dispose();
      if (container.contains(renderer.domElement)) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  // 2. Update Environment, Skybox & Shader Pack based on SkyPreset + active shaderPack
  useEffect(() => {
    if (!sceneRef.current || !dirLightRef.current || !hemiLightRef.current) return;
    const scene = sceneRef.current;
    const dir = dirLightRef.current;
    const hemi = hemiLightRef.current;
    const renderer = rendererRef.current;

    const disposeCustomSky = () => {
      if (customSkyTexRef.current) {
        customSkyTexRef.current.dispose();
        customSkyTexRef.current = null;
      }
    };

    const applyGroundTint = (hex: number) => {
      const bp = baseplateMeshRef.current;
      if (!bp) return;
      const mat = bp.material as THREE.MeshStandardMaterial;
      const grassTex = loadBloxdyTexture('grass_top.png', 'grass_block');
      if (grassTex && grassTex.image) {
        const tiled = grassTex.clone();
        tiled.wrapS = THREE.RepeatWrapping;
        tiled.wrapT = THREE.RepeatWrapping;
        tiled.repeat.set(240, 240);
        tiled.magFilter = THREE.NearestFilter;
        tiled.minFilter = THREE.NearestFilter;
        tiled.colorSpace = THREE.SRGBColorSpace;
        tiled.generateMipmaps = false;
        tiled.needsUpdate = true;
        if (mat.map && mat.map !== tiled) {
          mat.map.dispose();
        }
        mat.map = tiled;
        mat.needsUpdate = true;
      }
      mat.color.setHex(mat.map?.image ? hex : 0x62b046);
    };

    const setSkyColors = (top: number, bottom: number, sunColor: number) => {
      if (skyDomeMatRef.current) {
        skyDomeMatRef.current.uniforms.topColor.value.setHex(top);
        skyDomeMatRef.current.uniforms.bottomColor.value.setHex(bottom);
      }
      if (sunMeshRef.current) {
        (sunMeshRef.current.material as THREE.MeshBasicMaterial).color.setHex(sunColor);
      }
    };

    switch (activeSkyPreset) {
      case 'day':
        scene.background = new THREE.Color(0x6bb4f0);
        scene.fog = new THREE.Fog(0xb8ddf8, 45, 138);
        dir.color.setHex(0xfff9ea);
        dir.intensity = 1.5;
        hemi.color.setHex(0xc4e8ff);
        hemi.groundColor.setHex(0x6da651);
        hemi.intensity = 0.7;
        setSkyColors(0x4f9ee8, 0xb8ddf8, 0xfff5b8);
        applyGroundTint(0xf4fff0);
        break;
      case 'sunset':
        scene.background = new THREE.Color(0xff9a6c);
        scene.fog = new THREE.Fog(0xffc99e, 38, 120);
        dir.color.setHex(0xffb56b);
        dir.intensity = 1.4;
        hemi.color.setHex(0xffd2b5);
        hemi.groundColor.setHex(0x5c3b2e);
        hemi.intensity = 0.7;
        setSkyColors(0x4a4e8c, 0xffb380, 0xffe08a);
        applyGroundTint(0xffdfc4);
        break;
      case 'night':
        scene.background = new THREE.Color(0x0b1224);
        scene.fog = new THREE.Fog(0x131e38, 30, 105);
        dir.color.setHex(0x9bbcff);
        dir.intensity = 0.65;
        hemi.color.setHex(0x3a4d78);
        hemi.groundColor.setHex(0x16211c);
        hemi.intensity = 0.55;
        setSkyColors(0x050914, 0x1c2b4f, 0xe8f0ff);
        applyGroundTint(0x4b6352);
        break;
      case 'cyber_void':
        scene.background = new THREE.Color(0x060714);
        scene.fog = new THREE.Fog(0x120f30, 28, 100);
        dir.color.setHex(0x00ffff);
        dir.intensity = 0.95;
        hemi.color.setHex(0xd946ef);
        hemi.groundColor.setHex(0x0f172a);
        hemi.intensity = 0.65;
        setSkyColors(0x050614, 0x261447, 0x67e8f9);
        applyGroundTint(0x1e293b);
        break;
      case 'autumn':
        scene.background = new THREE.Color(0xe0b27c);
        scene.fog = new THREE.Fog(0xfae8c8, 38, 125);
        dir.color.setHex(0xffe7bf);
        dir.intensity = 1.3;
        hemi.color.setHex(0xfef3dc);
        hemi.groundColor.setHex(0x6e5435);
        hemi.intensity = 0.7;
        setSkyColors(0x6aa3c9, 0xfae6c3, 0xfff0b5);
        applyGroundTint(0xf7d89c);
        break;
      case 'dreamy':
        scene.background = new THREE.Color(0xc5ccff);
        scene.fog = new THREE.Fog(0xefd6ff, 38, 125);
        dir.color.setHex(0xffe2ff);
        dir.intensity = 1.25;
        hemi.color.setHex(0xcce0ff);
        hemi.groundColor.setHex(0x6f689e);
        hemi.intensity = 0.75;
        setSkyColors(0x8899ff, 0xf7dbff, 0xfff4ff);
        applyGroundTint(0xe3f2e8);
        break;
    }

    // Apply Shader Pack / Custom Skybox overrides if imported
    let cancelled = false;
    disposeCustomSky();
    if (skyDomeMeshRef.current) skyDomeMeshRef.current.visible = true;
    if (sunMeshRef.current) sunMeshRef.current.visible = shaderPack?.showSun ?? true;
    if (cloudsGroupRef.current) {
      cloudsGroupRef.current.visible =
        shaderPack?.showClouds !== undefined
          ? shaderPack.showClouds
          : activeSkyPreset !== 'cyber_void';
    }

    if (shaderPack) {
      if (shaderPack.skyTopColor && skyDomeMatRef.current) {
        skyDomeMatRef.current.uniforms.topColor.value.set(shaderPack.skyTopColor);
      }
      if (shaderPack.skyBottomColor && skyDomeMatRef.current) {
        skyDomeMatRef.current.uniforms.bottomColor.value.set(shaderPack.skyBottomColor);
      }
      if (shaderPack.sunColor && sunMeshRef.current) {
        (sunMeshRef.current.material as THREE.MeshBasicMaterial).color.set(shaderPack.sunColor);
      }
      if (shaderPack.fogEnabled === false) {
        scene.fog = null;
      } else if (
        shaderPack.fogColor ||
        shaderPack.fogNear !== undefined ||
        shaderPack.fogFar !== undefined
      ) {
        const curFog = scene.fog as THREE.Fog | null;
        const fColor = shaderPack.fogColor || (curFog ? `#${curFog.color.getHexString()}` : '#b8ddf8');
        const fNear = shaderPack.fogNear ?? (curFog ? curFog.near : 40);
        const fFar = shaderPack.fogFar ?? (curFog ? curFog.far : 138);
        scene.fog = new THREE.Fog(fColor, fNear, Math.max(fNear + 10, fFar));
      }
      if (shaderPack.dirLightColor) dir.color.set(shaderPack.dirLightColor);
      if (shaderPack.dirLightIntensity !== undefined) dir.intensity = shaderPack.dirLightIntensity;
      if (shaderPack.hemiSkyColor) hemi.color.set(shaderPack.hemiSkyColor);
      if (shaderPack.hemiGroundColor) hemi.groundColor.set(shaderPack.hemiGroundColor);
      if (shaderPack.hemiIntensity !== undefined) hemi.intensity = shaderPack.hemiIntensity;
      if (shaderPack.groundTint && baseplateMeshRef.current) {
        (baseplateMeshRef.current.material as THREE.MeshStandardMaterial).color.set(shaderPack.groundTint);
      }

      if (shaderPack.skybox?.mode === 'equirectangular' && shaderPack.skybox.equirectUrl) {
        const loader = new THREE.TextureLoader();
        loader.load(shaderPack.skybox.equirectUrl, (tex) => {
          if (cancelled) {
            tex.dispose();
            return;
          }
          tex.mapping = THREE.EquirectangularReflectionMapping;
          tex.colorSpace = THREE.SRGBColorSpace;
          customSkyTexRef.current = tex;
          scene.background = tex;
          if (skyDomeMeshRef.current) skyDomeMeshRef.current.visible = false;
        });
      } else if (shaderPack.skybox?.mode === 'cubemap' && shaderPack.skybox.cubeUrls) {
        const cubeLoader = new THREE.CubeTextureLoader();
        cubeLoader.load(shaderPack.skybox.cubeUrls, (cubeTex) => {
          if (cancelled) {
            cubeTex.dispose();
            return;
          }
          cubeTex.colorSpace = THREE.SRGBColorSpace;
          customSkyTexRef.current = cubeTex;
          scene.background = cubeTex;
          if (skyDomeMeshRef.current) skyDomeMeshRef.current.visible = false;
        });
      }
    }

    if (renderer) {
      renderer.toneMappingExposure = shaderPack?.exposure ?? 1.0;
      const b = shaderPack?.brightness ?? 1;
      const c = shaderPack?.contrast ?? 1;
      const s = shaderPack?.saturation ?? 1;
      renderer.domElement.style.filter =
        b === 1 && c === 1 && s === 1
          ? 'none'
          : `brightness(${b}) contrast(${c}) saturate(${s})`;
    }

    return () => {
      cancelled = true;
    };
  }, [activeSkyPreset, textureTick, shaderPack]);

  // 3. Update Grid & Baseplate visibility (always show Bloxd grass ground, hide grid in Play Solo)
  useEffect(() => {
    if (baseplateMeshRef.current) baseplateMeshRef.current.visible = true;
    if (gridHelperRef.current) gridHelperRef.current.visible = showGrid && !isPlaying;
  }, [showGrid, isPlaying]);

  // 4. Update Spawn Marker position
  useEffect(() => {
    if (spawnMarkerRef.current) {
      spawnMarkerRef.current.position.set(spawnPoint.x, spawnPoint.y, spawnPoint.z);
    }
  }, [spawnPoint]);

  // 5. Update Voxel Instanced Meshes on activeVoxels state changes
  useEffect(() => {
    if (!voxelGroupRef.current) return;
    const group = voxelGroupRef.current;

    // Group voxels by blockId
    const blockGroups = new Map<string, Array<{ x: number; y: number; z: number }>>();
    for (const [key, data] of activeVoxels.entries()) {
      const pos = parseCoordKey(key);
      if (!blockGroups.has(data.blockId)) {
        blockGroups.set(data.blockId, []);
      }
      blockGroups.get(data.blockId)!.push(pos);
    }

    // Clean old meshes
    while (group.children.length > 0) {
      const child = group.children[0] as THREE.InstancedMesh;
      group.remove(child);
      if (child.geometry) child.geometry.dispose();
    }
    instancedMeshesRef.current.clear();

    const boxGeo = new THREE.BoxGeometry(1, 1, 1);
    const dummy = new THREE.Object3D();

    for (const [blockId, positions] of blockGroups.entries()) {
      if (positions.length === 0) continue;
      const materials = getBlockMaterial(blockId);
      const instMesh = new THREE.InstancedMesh(boxGeo, materials, positions.length);
      instMesh.castShadow = true;
      instMesh.receiveShadow = true;
      instMesh.userData = { blockId };

      for (let i = 0; i < positions.length; i++) {
        const { x, y, z } = positions[i];
        dummy.position.set(x, y + 0.5, z); // Center voxel cube around (x, y+0.5, z)
        dummy.updateMatrix();
        instMesh.setMatrixAt(i, dummy.matrix);
      }
      instMesh.instanceMatrix.needsUpdate = true;

      group.add(instMesh);
      instancedMeshesRef.current.set(blockId, instMesh);
    }
  }, [activeVoxels, textureTick]);

  // 6. Raycast helper to get voxel under mouse or placement coordinate
  const getRaycastIntersection = useCallback(
    (e: React.MouseEvent<HTMLDivElement> | MouseEvent) => {
      if (!containerRef.current || !cameraRef.current || !sceneRef.current) return null;
      const rect = containerRef.current.getBoundingClientRect();
      const mouseX = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      const mouseY = -((e.clientY - rect.top) / rect.height) * 2 + 1;

      const raycaster = new THREE.Raycaster();
      raycaster.setFromCamera(new THREE.Vector2(mouseX, mouseY), cameraRef.current);

      // Check intersections against all instanced meshes
      const testObjects: THREE.Object3D[] = [];
      if (voxelGroupRef.current) {
        testObjects.push(...voxelGroupRef.current.children);
      }
      if (baseplateMeshRef.current && showGrid) {
        testObjects.push(baseplateMeshRef.current);
      }

      const intersects = raycaster.intersectObjects(testObjects, false);
      if (intersects.length === 0) return null;

      const hit = intersects[0];
      const normal = hit.face?.normal || new THREE.Vector3(0, 1, 0);

      if (hit.object === baseplateMeshRef.current) {
        // Hit baseplate at Y = 0
        const px = Math.round(hit.point.x);
        const pz = Math.round(hit.point.z);
        return {
          targetVoxel: null,
          placeCoord: { x: px, y: 0, z: pz },
          normal,
          hitObject: hit.object,
        };
      }

      // Hit an instanced voxel
      const instMesh = hit.object as THREE.InstancedMesh;
      const instanceId = hit.instanceId;
      if (instanceId === undefined) return null;

      // Extract matrix of hit instance
      const mat = new THREE.Matrix4();
      instMesh.getMatrixAt(instanceId, mat);
      const pos = new THREE.Vector3();
      pos.setFromMatrixPosition(mat);

      const vx = Math.round(pos.x);
      const vy = Math.round(pos.y - 0.5);
      const vz = Math.round(pos.z);

      // Calculate placement adjacent position
      const n = normal.clone().transformDirection(instMesh.matrixWorld).round();
      const placeCoord = {
        x: vx + n.x,
        y: vy + n.y,
        z: vz + n.z,
      };

      return {
        targetVoxel: { x: vx, y: vy, z: vz },
        placeCoord,
        normal: n,
        hitBlockId: instMesh.userData?.blockId || 'stone',
        hitObject: hit.object,
      };
    },
    [showGrid]
  );

  // 7. Mouse Hover / Pointer Move handler
  const handlePointerMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (isPlaying) {
      if (playerRef.current.isPointerLocked) {
        playerRef.current.yaw -= e.movementX * 0.0025;
        playerRef.current.pitch -= e.movementY * 0.0025;
        playerRef.current.pitch = Math.max(
          -Math.PI / 2.2,
          Math.min(Math.PI / 2.2, playerRef.current.pitch)
        );
      } else if (playerRef.current.isDraggingLook) {
        const dx = e.clientX - playerRef.current.lastMouseX;
        const dy = e.clientY - playerRef.current.lastMouseY;
        playerRef.current.lastMouseX = e.clientX;
        playerRef.current.lastMouseY = e.clientY;
        playerRef.current.yaw -= dx * 0.004;
        playerRef.current.pitch = Math.max(
          -Math.PI / 2.2,
          Math.min(Math.PI / 2.2, playerRef.current.pitch - dy * 0.004)
        );
      }
      return;
    }

    // Orbit Drag
    if (orbitRef.current.isDragging) {
      const dx = e.clientX - orbitRef.current.startX;
      const dy = e.clientY - orbitRef.current.startY;
      orbitRef.current.startX = e.clientX;
      orbitRef.current.startY = e.clientY;

      if (orbitRef.current.dragButton === 2 || orbitRef.current.dragButton === 1 || e.altKey) {
        // Rotate orbit
        orbitRef.current.theta -= dx * 0.008;
        orbitRef.current.phi = Math.max(
          0.05,
          Math.min(Math.PI / 2 - 0.02, orbitRef.current.phi - dy * 0.008)
        );
      } else if (e.shiftKey) {
        // Pan target
        const cam = cameraRef.current;
        if (cam) {
          const right = new THREE.Vector3(1, 0, 0).applyQuaternion(cam.quaternion);
          const up = new THREE.Vector3(0, 1, 0);
          orbitRef.current.target.addScaledVector(right, -dx * 0.05);
          orbitRef.current.target.addScaledVector(up, dy * 0.05);
        }
      }
      return;
    }

    // Hover Highlight raycast
    const result = getRaycastIntersection(e);
    if (!result) {
      if (hoverBoxRef.current) hoverBoxRef.current.visible = false;
      setHoverCoord(null);
      setHoverBlockId(null);
      setCurrentHover(null);
      return;
    }

    const { targetVoxel, placeCoord, hitBlockId } = result;
    const isEraser = activeTool === 'eraser';
    const isPicker = activeTool === 'eyedropper';

    const coordToShow = isEraser || isPicker ? targetVoxel || placeCoord : placeCoord;

    if (coordToShow && hoverBoxRef.current) {
      hoverBoxRef.current.visible = true;
      hoverBoxRef.current.position.set(coordToShow.x, coordToShow.y + 0.5, coordToShow.z);

      const mat = hoverBoxRef.current.material as THREE.LineBasicMaterial;
      if (isEraser) {
        mat.color.setHex(0xf43f5e); // Red
      } else if (isPicker) {
        mat.color.setHex(0x38bdf8); // Cyan
      } else {
        mat.color.setHex(0x10b981); // Emerald green
      }

      setHoverCoord(coordToShow);
      setHoverBlockId(hitBlockId || null);
      setCurrentHover(coordToShow);

      // Multi-block preview (Box / Wall)
      if (startPoint && selectionPreviewRef.current) {
        const preview = selectionPreviewRef.current;
        preview.visible = true;

        const minX = Math.min(startPoint.x, coordToShow.x);
        const maxX = Math.max(startPoint.x, coordToShow.x);
        const minY = Math.min(startPoint.y, coordToShow.y);
        const maxY = Math.max(startPoint.y, coordToShow.y);
        const minZ = Math.min(startPoint.z, coordToShow.z);
        const maxZ = Math.max(startPoint.z, coordToShow.z);

        const sx = maxX - minX + 1.05;
        const sy = maxY - minY + 1.05;
        const sz = maxZ - minZ + 1.05;

        preview.scale.set(sx, sy, sz);
        preview.position.set(
          (minX + maxX) / 2,
          (minY + maxY) / 2 + 0.5,
          (minZ + maxZ) / 2
        );
      }
    }
  };

  // 8. Mouse Down & Up (Orbit or Play Mode Click / Look)
  const handleMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (isPlaying) {
      if (!playerRef.current.isPointerLocked && e.button === 0) {
        playerRef.current.isDraggingLook = true;
        playerRef.current.lastMouseX = e.clientX;
        playerRef.current.lastMouseY = e.clientY;
      }
      return;
    }

    if (e.button === 2 || e.button === 1 || e.altKey || e.shiftKey) {
      orbitRef.current.isDragging = true;
      orbitRef.current.dragButton = e.button;
      orbitRef.current.startX = e.clientX;
      orbitRef.current.startY = e.clientY;
      return;
    }
  };

  const handleMouseUp = (e: React.MouseEvent<HTMLDivElement>) => {
    if (isPlaying) {
      playerRef.current.isDraggingLook = false;
      return;
    }
    if (orbitRef.current.isDragging) {
      orbitRef.current.isDragging = false;
    }
  };

  // 9. Primary Click Action (Placement / Tools / Play Mode onPlayerClick)
  const handleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (isPlaying) {
      if (isChatOpen || activeOverlayRef.current !== 'none') return;
      try {
        containerRef.current?.requestPointerLock();
      } catch {
        // Pointer lock may be blocked in some embedded frames
      }
      const target = targetedBlockRef.current;
      runtimeRef.current?.triggerClick(
        false,
        target?.x,
        target?.y,
        target?.z,
        target?.blockId,
        target?.entityId
      );
      return;
    }

    if (e.button !== 0 || orbitRef.current.isDragging) return;

    const result = getRaycastIntersection(e);
    if (!result) return;

    const { targetVoxel, placeCoord, hitBlockId } = result;

    // Eyedropper / Color Picker
    if (activeTool === 'eyedropper' && hitBlockId) {
      setActiveBlockId(hitBlockId);
      sfx.playPop();
      return;
    }

    // Eraser / Single Delete
    if (activeTool === 'eraser' && targetVoxel) {
      const key = makeCoordKey(targetVoxel.x, targetVoxel.y, targetVoxel.z);
      if (voxels.has(key)) {
        const removed = new Map([[key, voxels.get(key)!]]);
        onModifyVoxels(new Map(), removed, 'Erase Voxel');
        sfx.playBreak();
      }
      return;
    }

    // Pencil / Single Block Brush
    if (activeTool === 'pencil') {
      const key = makeCoordKey(placeCoord.x, placeCoord.y, placeCoord.z);
      const added = new Map([[key, { blockId: activeBlockId }]]);
      onModifyVoxels(added, new Map(), `Place ${activeBlockId}`);
      sfx.playPop();
      return;
    }

    // Paint Bucket / Flood Fill Replace
    if (activeTool === 'paint_bucket' && targetVoxel && hitBlockId) {
      if (hitBlockId === activeBlockId) return;

      const targetId = hitBlockId;
      const queue: VoxelPosition[] = [targetVoxel];
      const visited = new Set<string>();
      const toReplace = new Map<string, { blockId: string }>();

      while (queue.length > 0 && queue.length < 500) {
        const cur = queue.pop()!;
        const key = makeCoordKey(cur.x, cur.y, cur.z);
        if (visited.has(key)) continue;
        visited.add(key);

        const v = voxels.get(key);
        if (v && v.blockId === targetId) {
          toReplace.set(key, { blockId: activeBlockId });

          // 6 adjacent neighbors
          queue.push({ x: cur.x + 1, y: cur.y, z: cur.z });
          queue.push({ x: cur.x - 1, y: cur.y, z: cur.z });
          queue.push({ x: cur.x, y: cur.y + 1, z: cur.z });
          queue.push({ x: cur.x, y: cur.y - 1, z: cur.z });
          queue.push({ x: cur.x, y: cur.y, z: cur.z + 1 });
          queue.push({ x: cur.x, y: cur.y, z: cur.z - 1 });
        }
      }

      onModifyVoxels(toReplace, new Map(), `Paint Bucket Fill ${activeBlockId}`);
      sfx.playPop();
      return;
    }

    // Box Fill / Hollow Box / Wall Line (Two-click tools)
    if (activeTool === 'box' || activeTool === 'hollow_box' || activeTool === 'wall') {
      if (!startPoint) {
        setStartPoint(placeCoord);
        sfx.playPop();
      } else {
        const minX = Math.min(startPoint.x, placeCoord.x);
        const maxX = Math.max(startPoint.x, placeCoord.x);
        const minY = Math.min(startPoint.y, placeCoord.y);
        const maxY = Math.max(startPoint.y, placeCoord.y);
        const minZ = Math.min(startPoint.z, placeCoord.z);
        const maxZ = Math.max(startPoint.z, placeCoord.z);

        const toAdd = new Map<string, { blockId: string }>();

        if (activeTool === 'box') {
          for (let x = minX; x <= maxX; x++) {
            for (let y = minY; y <= maxY; y++) {
              for (let z = minZ; z <= maxZ; z++) {
                toAdd.set(makeCoordKey(x, y, z), { blockId: activeBlockId });
              }
            }
          }
        } else if (activeTool === 'hollow_box') {
          for (let x = minX; x <= maxX; x++) {
            for (let y = minY; y <= maxY; y++) {
              for (let z = minZ; z <= maxZ; z++) {
                const isBorder =
                  x === minX ||
                  x === maxX ||
                  y === minY ||
                  y === maxY ||
                  z === minZ ||
                  z === maxZ;
                if (isBorder) {
                  toAdd.set(makeCoordKey(x, y, z), { blockId: activeBlockId });
                }
              }
            }
          }
        } else if (activeTool === 'wall') {
          // Line between start and end
          const dist = Math.max(Math.abs(maxX - minX), Math.abs(maxZ - minZ));
          for (let i = 0; i <= dist; i++) {
            const t = dist === 0 ? 0 : i / dist;
            const lx = Math.round(startPoint.x + (placeCoord.x - startPoint.x) * t);
            const lz = Math.round(startPoint.z + (placeCoord.z - startPoint.z) * t);
            for (let h = 0; h < wallHeight; h++) {
              toAdd.set(makeCoordKey(lx, startPoint.y + h, lz), {
                blockId: activeBlockId,
              });
            }
          }
        }

        onModifyVoxels(toAdd, new Map(), `Box Fill ${toAdd.size} blocks`);
        sfx.playPop();
        setStartPoint(null);
        if (selectionPreviewRef.current) selectionPreviewRef.current.visible = false;
      }
      return;
    }

    // Sphere Generator Tool
    if (activeTool === 'sphere') {
      const toAdd = new Map<string, { blockId: string }>();
      const r = sphereRadius;
      const cx = placeCoord.x;
      const cy = placeCoord.y;
      const cz = placeCoord.z;

      for (let x = -r; x <= r; x++) {
        for (let y = -r; y <= r; y++) {
          for (let z = -r; z <= r; z++) {
            const dist = Math.sqrt(x * x + y * y + z * z);
            if (dist <= r) {
              toAdd.set(makeCoordKey(cx + x, cy + y, cz + z), {
                blockId: activeBlockId,
              });
            }
          }
        }
      }

      onModifyVoxels(toAdd, new Map(), `Sphere ${sphereRadius}r`);
      sfx.playPop();
      return;
    }

    // Cylinder Generator Tool
    if (activeTool === 'cylinder') {
      const toAdd = new Map<string, { blockId: string }>();
      const r = sphereRadius;
      const cx = placeCoord.x;
      const cy = placeCoord.y;
      const cz = placeCoord.z;

      for (let x = -r; x <= r; x++) {
        for (let z = -r; z <= r; z++) {
          const dist = Math.sqrt(x * x + z * z);
          if (dist <= r) {
            for (let h = 0; h < wallHeight; h++) {
              toAdd.set(makeCoordKey(cx + x, cy + h, cz + z), {
                blockId: activeBlockId,
              });
            }
          }
        }
      }

      onModifyVoxels(toAdd, new Map(), `Cylinder ${sphereRadius}r`);
      sfx.playPop();
      return;
    }

    // Staircase Tool
    if (activeTool === 'stair') {
      const toAdd = new Map<string, { blockId: string }>();
      const steps = 5;
      for (let i = 0; i < steps; i++) {
        for (let w = -1; w <= 1; w++) {
          for (let y = 0; y <= i; y++) {
            toAdd.set(makeCoordKey(placeCoord.x + w, placeCoord.y + y, placeCoord.z + i), {
              blockId: activeBlockId,
            });
          }
        }
      }
      onModifyVoxels(toAdd, new Map(), 'Staircase');
      sfx.playPop();
      return;
    }
  };

  // 10. Mouse Wheel Zoom handler
  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (isPlaying) return;
    orbitRef.current.radius = Math.max(
      5,
      Math.min(120, orbitRef.current.radius + e.deltaY * 0.05)
    );
  };

  // 11. Right Click Context Menu suppression (used for orbit rotate / instant delete / Play Mode alt-action)
  const handleContextMenu = (e: React.MouseEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (isPlaying) {
      const target = targetedBlockRef.current;
      runtimeRef.current?.triggerAltAction(
        target?.x,
        target?.y,
        target?.z,
        target?.blockId,
        target?.entityId
      );
      return;
    }

    // Instant delete on Right Click
    const result = getRaycastIntersection(e);
    if (result && result.targetVoxel) {
      const key = makeCoordKey(
        result.targetVoxel.x,
        result.targetVoxel.y,
        result.targetVoxel.z
      );
      if (voxels.has(key)) {
        const removed = new Map([[key, voxels.get(key)!]]);
        onModifyVoxels(new Map(), removed, 'Right-Click Delete');
        sfx.playBreak();
      }
    }
  };

  // 12. Keyboard Controls (ESC stops Play Solo, Space ONLY jumps, WASD / E / F / Chat)
  useEffect(() => {
    isChatOpenRef.current = isChatOpen;
  }, [isChatOpen]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (isPlaying && isChatOpen) {
        if (e.key === 'Escape' || e.code === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          setIsChatOpen(false);
        }
        return;
      }

      const key = e.key.toLowerCase();
      if (isPlaying) {
        // ESC always stops Play Solo (never Space)
        if (e.key === 'Escape' || e.code === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          onStopPlay();
          return;
        }
        // Space ONLY jumps — preventDefault stops it from activating any focused button
        if (e.key === ' ' || e.code === 'Space') {
          e.preventDefault();
          e.stopPropagation();
          playerRef.current.keys.space = true;
          return;
        }
        if (key === 't' || e.key === '/') {
          e.preventDefault();
          if (document.pointerLockElement === containerRef.current) {
            exitingForChatRef.current = true;
            document.exitPointerLock();
          }
          setActiveOverlay('none');
          setIsChatOpen(true);
          setChatInput(e.key === '/' ? '/' : '');
          requestAnimationFrame(() => chatInputRef.current?.focus());
          return;
        }
        if (e.key === 'Tab') {
          e.preventDefault();
          if (document.pointerLockElement === containerRef.current) {
            exitingForChatRef.current = true;
            document.exitPointerLock();
          }
          setActiveOverlay((prev) => (prev === 'lobby' ? 'none' : 'lobby'));
          return;
        }
        if (key === 'o') {
          e.preventDefault();
          if (document.pointerLockElement === containerRef.current) {
            exitingForChatRef.current = true;
            document.exitPointerLock();
          }
          setActiveOverlay((prev) => (prev === 'menu' ? 'none' : 'menu'));
          return;
        }
        if (key === 'b') {
          e.preventDefault();
          if (document.pointerLockElement === containerRef.current) {
            exitingForChatRef.current = true;
            document.exitPointerLock();
          }
          setActiveOverlay((prev) => (prev === 'store' ? 'none' : 'store'));
          return;
        }
        if (key === 'p') {
          e.preventDefault();
          setIsThirdPerson((prev) => !prev);
          return;
        }
        if (key === 'z') {
          e.preventDefault();
          setChatLogs((prev) => [
            ...prev.slice(-14),
            {
              id: `${Date.now()}_emote`,
              text: `${displayNameRef.current}: 👋`,
              type: 'chat',
              timestamp: Date.now(),
            },
          ]);
          return;
        }
        if (key === 'i') {
          e.preventDefault();
          setChatLogs((prev) => [
            ...prev.slice(-14),
            {
              id: `${Date.now()}_invite`,
              text: `Invite link copied for ${worldName}`,
              type: 'system',
              timestamp: Date.now(),
            },
          ]);
          return;
        }
        if (key === 'e' || key === 'f') {
          if (activeOverlayRef.current !== 'none') return;
          const target = targetedBlockRef.current;
          runtimeRef.current?.triggerAltAction(
            target?.x,
            target?.y,
            target?.z,
            target?.blockId,
            target?.entityId
          );
          return;
        }
        if (key === 'w') playerRef.current.keys.w = true;
        if (key === 'a') playerRef.current.keys.a = true;
        if (key === 's') playerRef.current.keys.s = true;
        if (key === 'd') playerRef.current.keys.d = true;
        if (key === 'shift') playerRef.current.keys.shift = true;
        if (e.key === 'ArrowLeft') {
          e.preventDefault();
          playerRef.current.keys.arrowLeft = true;
        }
        if (e.key === 'ArrowRight') {
          e.preventDefault();
          playerRef.current.keys.arrowRight = true;
        }
        if (e.key === 'ArrowUp') {
          e.preventDefault();
          playerRef.current.keys.arrowUp = true;
        }
        if (e.key === 'ArrowDown') {
          e.preventDefault();
          playerRef.current.keys.arrowDown = true;
        }
      } else {
        // Studio hotkeys
        if (e.key === 'Escape' || e.code === 'Escape') {
          setStartPoint(null);
          if (selectionPreviewRef.current) selectionPreviewRef.current.visible = false;
        }
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      if (isPlaying) {
        if (e.key === ' ' || e.code === 'Space') {
          e.preventDefault();
          playerRef.current.keys.space = false;
        }
        if (key === 'w') playerRef.current.keys.w = false;
        if (key === 'a') playerRef.current.keys.a = false;
        if (key === 's') playerRef.current.keys.s = false;
        if (key === 'd') playerRef.current.keys.d = false;
        if (key === 'shift') playerRef.current.keys.shift = false;
        if (e.key === 'ArrowLeft') playerRef.current.keys.arrowLeft = false;
        if (e.key === 'ArrowRight') playerRef.current.keys.arrowRight = false;
        if (e.key === 'ArrowUp') playerRef.current.keys.arrowUp = false;
        if (e.key === 'ArrowDown') playerRef.current.keys.arrowDown = false;
      }
    };

    const handlePointerLockChange = () => {
      const isNowLocked = document.pointerLockElement === containerRef.current;
      playerRef.current.isPointerLocked = isNowLocked;
      if (isNowLocked) {
        wasLockedDuringPlayRef.current = true;
        exitingForChatRef.current = false;
      } else if (
        isPlaying &&
        wasLockedDuringPlayRef.current &&
        !isChatOpenRef.current &&
        !exitingForChatRef.current &&
        activeOverlayRef.current === 'none'
      ) {
        // Browser consumed the ESC keypress to exit pointer lock — stop Play Solo immediately
        wasLockedDuringPlayRef.current = false;
        onStopPlay();
      }
    };

    window.addEventListener('keydown', handleKeyDown, true);
    window.addEventListener('keyup', handleKeyUp, true);
    document.addEventListener('pointerlockchange', handlePointerLockChange);

    return () => {
      window.removeEventListener('keydown', handleKeyDown, true);
      window.removeEventListener('keyup', handleKeyUp, true);
      document.removeEventListener('pointerlockchange', handlePointerLockChange);
    };
  }, [isPlaying, isChatOpen, onStopPlay]);

  // 13. Initialize / Teardown Live Bloxd Script Runtime when toggling Play Solo
  useEffect(() => {
    if (!isPlaying) {
      if (runtimeRef.current) {
        runtimeRef.current.stop();
        runtimeRef.current = null;
      }
      setPlayVoxels(null);
      setPlaySkyOverride(null);
      setInteractionPromptText(null);
      setActionBanner(null);
      setIsChatOpen(false);
      setActiveOverlay('none');
      setIsThirdPerson(false);
      setTargetedBlockInfo(null);
      targetedBlockRef.current = null;
      if (avatarMeshRef.current) avatarMeshRef.current.visible = false;
      if (document.pointerLockElement === containerRef.current) {
        document.exitPointerLock();
      }
      return;
    }

    // Blur any previously focused button so Space never triggers Stop, and focus viewport
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    containerRef.current?.focus();
    wasLockedDuringPlayRef.current = false;
    exitingForChatRef.current = false;

    // Clone world voxels for isolated Play Solo session
    const sessionCopy = new Map(voxels);
    playVoxelsRef.current = sessionCopy;
    setPlayVoxels(sessionCopy);
    playSpawnRef.current = { ...spawnPoint };

    playerRef.current.pos.set(spawnPoint.x, spawnPoint.y + 1.8, spawnPoint.z);
    playerRef.current.vel.set(0, 0, 0);
    playerRef.current.pitch = 0;
    playerRef.current.yaw = 0;
    playerRef.current.isFlying = false;
    playerRef.current.health = 20;
    playerRef.current.lastStepKey = '';
    setPlayHealth(20);
    setIsPlayFlying(false);
    setActiveOverlay('none');
    setIsThirdPerson(false);
    setChatLogs([
      {
        id: `${Date.now()}_join`,
        text: `${displayNameRef.current} joined`,
        type: 'system',
        timestamp: Date.now(),
      },
    ]);
    setScriptModifiedCount(0);

    const playSoundByName = (name: string) => {
      const lower = name.toLowerCase();
      if (lower.includes('chime') || lower.includes('checkpoint')) sfx.playChime();
      else if (lower.includes('boing') || lower.includes('jump')) sfx.playBoing();
      else if (lower.includes('break') || lower.includes('close')) sfx.playBreak();
      else sfx.playPop();
    };

    const runtime = new BloxdScriptRuntime(scripts, spawnPoint, {
      getPlayVoxels: () => playVoxelsRef.current,
      setPlayVoxel: (x, y, z, blockId) => {
        const key = makeCoordKey(x, y, z);
        const next = new Map(playVoxelsRef.current);
        if (!blockId || blockId === 'air') {
          next.delete(key);
        } else {
          next.set(key, { blockId });
        }
        playVoxelsRef.current = next;
        setPlayVoxels(next);
        setScriptModifiedCount(runtime.getModifiedBlockKeys().length);
      },
      getPlayerPos: () => ({
        x: Number(playerRef.current.pos.x.toFixed(2)),
        y: Number((playerRef.current.pos.y - 1.6).toFixed(2)),
        z: Number(playerRef.current.pos.z.toFixed(2)),
      }),
      getPlayerName: () => displayNameRef.current,
      getPlayerLook: () => {
        const yaw = playerRef.current.yaw;
        const pitch = playerRef.current.pitch;
        return {
          x: -Math.sin(yaw) * Math.cos(pitch),
          y: Math.sin(pitch),
          z: -Math.cos(yaw) * Math.cos(pitch),
        };
      },
      teleportPlayer: (x, y, z) => {
        playerRef.current.pos.set(x, y + 1.6, z);
        playerRef.current.vel.set(0, 0, 0);
      },
      applyImpulse: (x, y, z) => {
        playerRef.current.vel.x += x;
        playerRef.current.vel.y += y;
        playerRef.current.vel.z += z;
        playerRef.current.onGround = false;
      },
      setVelocity: (x, y, z) => {
        playerRef.current.vel.set(x, y, z);
        playerRef.current.onGround = false;
      },
      getVelocity: () => ({
        x: Number(playerRef.current.vel.x.toFixed(2)),
        y: Number(playerRef.current.vel.y.toFixed(2)),
        z: Number(playerRef.current.vel.z.toFixed(2)),
      }),
      setPlayerHealth: (hp) => {
        playerRef.current.health = hp;
        setPlayHealth(hp);
      },
      getPlayerHealth: () => playerRef.current.health,
      togglePlayerFly: (force) => {
        const next = force !== undefined ? force : !playerRef.current.isFlying;
        playerRef.current.isFlying = next;
        setIsPlayFlying(next);
        return next;
      },
      setSpawnPoint: (pos) => {
        playSpawnRef.current = { ...pos };
      },
      setPlaySky: (sky) => {
        setPlaySkyOverride(sky);
      },
      playSound: playSoundByName,
      onChatLog: (msg) => {
        setChatLogs((prev) => [...prev.slice(-14), msg]);
        onRuntimeLogRef.current?.(msg);
      },
      onActionMessage: (text, durationMs = 2400) => {
        const safeDuration = Number.isFinite(durationMs) && durationMs > 0 ? durationMs : 2400;
        const showNext = () => {
          const next = actionQueueRef.current.shift();
          if (!next) {
            isActionShowingRef.current = false;
            setActionBanner(null);
            return;
          }
          isActionShowingRef.current = true;
          setActionBanner(next.text);
          if (actionTimeoutRef.current) window.clearTimeout(actionTimeoutRef.current);
          actionTimeoutRef.current = window.setTimeout(showNext, next.durationMs);
        };

        actionQueueRef.current.push({ text, durationMs: safeDuration });
        if (!isActionShowingRef.current) {
          showNext();
        }
      },
      onInteractionPromptChanged: () => {
        const curTarget = targetedBlockRef.current;
        const nextPrompt = runtime.getInteractionPrompt(curTarget?.entityId || null);
        setInteractionPromptText(nextPrompt);
      },
    });

    runtimeRef.current = runtime;
    runtime.start();

    // Update initial interactionPrompt if set at top level
    setInteractionPromptText(runtime.getInteractionPrompt(null));

    try {
      containerRef.current?.requestPointerLock();
    } catch {
      // Ignore if iframe prevents automatic pointer lock
    }

    return () => {
      runtime.stop();
      runtimeRef.current = null;
      actionQueueRef.current = [];
      isActionShowingRef.current = false;
      setActionBanner(null);
      if (actionTimeoutRef.current) window.clearTimeout(actionTimeoutRef.current);
    };
  }, [isPlaying]);

  // 14. Animation, Crosshair Target Detection & Physics Render Loop
  useEffect(() => {
    let animationFrameId: number;
    let lastTime = performance.now();
    const centerRaycaster = new THREE.Raycaster();
    const centerNDC = new THREE.Vector2(0, 0);

    const animate = () => {
      animationFrameId = requestAnimationFrame(animate);
      const now = performance.now();
      const dt = Math.min((now - lastTime) / 1000, 0.1);
      lastTime = now;

      const camera = cameraRef.current;
      const renderer = rendererRef.current;
      const scene = sceneRef.current;

      if (!camera || !renderer || !scene) return;

      if (isPlaying) {
        // --- FIRST PERSON PLAY PHYSICS + SCRIPT RUNTIME ---
        const p = playerRef.current;
        const keys = p.keys;
        const speed = keys.shift && !p.isFlying ? 12 : 6.5;

        // Arrow keys look fallback
        if (keys.arrowLeft) p.yaw += 2.2 * dt;
        if (keys.arrowRight) p.yaw -= 2.2 * dt;
        if (keys.arrowUp) p.pitch = Math.min(Math.PI / 2.2, p.pitch + 1.8 * dt);
        if (keys.arrowDown) p.pitch = Math.max(-Math.PI / 2.2, p.pitch - 1.8 * dt);

        // Direction vector from camera yaw
        const forward = new THREE.Vector3(Math.sin(p.yaw), 0, Math.cos(p.yaw)).negate();
        const right = new THREE.Vector3(forward.z, 0, -forward.x).negate();

        const moveDir = new THREE.Vector3();
        if (keys.w) moveDir.add(forward);
        if (keys.s) moveDir.sub(forward);
        if (keys.d) moveDir.add(right);
        if (keys.a) moveDir.sub(right);

        if (moveDir.lengthSq() > 0.001) {
          moveDir.normalize();
        }

        // Apply friction & movement
        const friction = 10;
        p.vel.x += (moveDir.x * speed - p.vel.x) * Math.min(friction * dt, 1);
        p.vel.z += (moveDir.z * speed - p.vel.z) * Math.min(friction * dt, 1);

        if (p.isFlying) {
          let vy = 0;
          if (keys.space) vy += 8;
          if (keys.shift) vy -= 8;
          p.vel.y += (vy - p.vel.y) * Math.min(10 * dt, 1);
        } else {
          // Gravity
          p.vel.y -= 25 * dt;

          // Jump
          if (keys.space && p.onGround) {
            p.vel.y = 9.5;
            p.onGround = false;
            sfx.playBoing();
            runtimeRef.current?.triggerJump();
          }
        }

        const nextX = p.pos.x + p.vel.x * dt;
        const nextY = p.pos.y + p.vel.y * dt;
        const nextZ = p.pos.z + p.vel.z * dt;

        const bx = Math.round(nextX);
        const bz = Math.round(nextZ);
        const feetY = Math.floor(nextY - 1.5);

        // Ground collision
        const groundVoxel = isVoxelAt(bx, feetY, bz) || feetY < 0;
        if (groundVoxel && p.vel.y <= 0) {
          p.pos.y = feetY + 1 + 1.5;
          p.vel.y = 0;
          p.onGround = true;

          const voxelKey = makeCoordKey(bx, feetY, bz);
          const vData = playVoxelsRef.current.get(voxelKey);
          if (vData) {
            if (p.lastStepKey !== voxelKey) {
              p.lastStepKey = voxelKey;
              runtimeRef.current?.triggerStep(bx, feetY, bz, vData.blockId);
            }

            // Built-in default bouncy/chime if no script overrides velocity
            const def = getBlockDef(vData.blockId);
            if (def.bouncy && p.vel.y === 0) {
              p.vel.y = 16;
              p.onGround = false;
              sfx.playBoing();
            }
          } else {
            p.lastStepKey = '';
          }
        } else {
          p.pos.y = nextY;
          p.onGround = false;
          p.lastStepKey = '';
        }

        // Auto step-up
        const wallInFront = isVoxelAt(bx, Math.floor(p.pos.y - 1.2), bz);
        const headroomFree = !isVoxelAt(bx, Math.floor(p.pos.y), bz);
        if (wallInFront && headroomFree && p.onGround) {
          p.pos.y += 1.0;
        }

        // Horizontal collisions
        if (!isVoxelAt(bx, Math.floor(p.pos.y - 0.5), Math.round(p.pos.z))) {
          p.pos.x = nextX;
        }
        if (!isVoxelAt(Math.round(p.pos.x), Math.floor(p.pos.y - 0.5), bz)) {
          p.pos.z = nextZ;
        }

        // Tick enabled scripts (handles void recovery, timers, etc.)
        runtimeRef.current?.triggerTick(dt);

        // Fallback void recovery if no script teleported player
        if (p.pos.y < -15) {
          const sp = playSpawnRef.current;
          p.pos.set(sp.x, sp.y + 1.8, sp.z);
          p.vel.set(0, 0, 0);
        }

        // Camera positioning (supports P camera toggle between 1st and 3rd person)
        if (isThirdPersonRef.current) {
          const back = new THREE.Vector3(Math.sin(p.yaw), 0, Math.cos(p.yaw)).multiplyScalar(4.2);
          camera.position.set(p.pos.x + back.x, p.pos.y + 1.4 - Math.sin(p.pitch) * 1.5, p.pos.z + back.z);
          camera.lookAt(p.pos.x, p.pos.y - 0.15, p.pos.z);
          if (avatarMeshRef.current) {
            avatarMeshRef.current.visible = true;
            avatarMeshRef.current.position.set(p.pos.x, p.pos.y - 1.55, p.pos.z);
            avatarMeshRef.current.rotation.y = p.yaw + Math.PI;
          }
        } else {
          camera.position.copy(p.pos);
          camera.rotation.set(0, 0, 0);
          camera.rotation.order = 'YXZ';
          camera.rotation.y = p.yaw;
          camera.rotation.x = p.pitch;
          if (avatarMeshRef.current) {
            avatarMeshRef.current.visible = false;
          }
        }
        camera.updateMatrixWorld();

        // Crosshair raycast against block/mesh entities (for interactionPrompt, onPlayerClick, onPlayerAltAction)
        if (voxelGroupRef.current) {
          centerRaycaster.setFromCamera(centerNDC, camera);
          centerRaycaster.far = 7.5;
          const hits = centerRaycaster.intersectObjects(voxelGroupRef.current.children, false);
          if (hits.length > 0 && hits[0].instanceId !== undefined) {
            const hit = hits[0];
            const instMesh = hit.object as THREE.InstancedMesh;
            const mat = new THREE.Matrix4();
            instMesh.getMatrixAt(hit.instanceId!, mat);
            const pos = new THREE.Vector3().setFromMatrixPosition(mat);
            const tx = Math.round(pos.x);
            const ty = Math.round(pos.y - 0.5);
            const tz = Math.round(pos.z);
            const blockId = instMesh.userData?.blockId || 'stone';
            const entityId = `entity_${tx}_${ty}_${tz}`;

            const prev = targetedBlockRef.current;
            if (!prev || prev.entityId !== entityId || prev.blockId !== blockId) {
              const info = { x: tx, y: ty, z: tz, blockId, entityId };
              targetedBlockRef.current = info;
              setTargetedBlockInfo(info);
              const prompt = runtimeRef.current?.getInteractionPrompt(entityId) || null;
              setInteractionPromptText(prompt);
            }
          } else if (targetedBlockRef.current !== null) {
            targetedBlockRef.current = null;
            setTargetedBlockInfo(null);
            const prompt = runtimeRef.current?.getInteractionPrompt(null) || null;
            setInteractionPromptText(prompt);
          }
        }
      } else {
        // --- STUDIO ORBIT CAMERA ---
        const o = orbitRef.current;
        if (cameraMode === 'top_down') {
          camera.position.set(o.target.x, o.target.y + o.radius * 1.2, o.target.z);
          camera.lookAt(o.target);
        } else {
          const cx = o.target.x + o.radius * Math.sin(o.phi) * Math.sin(o.theta);
          const cy = o.target.y + o.radius * Math.cos(o.phi);
          const cz = o.target.z + o.radius * Math.sin(o.phi) * Math.cos(o.theta);
          camera.position.set(cx, cy, cz);
          camera.lookAt(o.target);
        }
        if (avatarMeshRef.current) avatarMeshRef.current.visible = false;
      }

      // Gently drift blocky Bloxd clouds across the sky
      if (cloudsGroupRef.current && cloudsGroupRef.current.visible) {
        cloudsGroupRef.current.position.x = ((now * 0.0012) % 140) - 70;
      }

      renderer.render(scene, camera);
    };

    animate();
    return () => {
      cancelAnimationFrame(animationFrameId);
    };
  }, [isPlaying, cameraMode, isVoxelAt]);

  const handleSendChat = (e: React.FormEvent) => {
    e.preventDefault();
    if (chatInput.trim()) {
      runtimeRef.current?.triggerChat(chatInput);
    }
    setChatInput('');
    setIsChatOpen(false);
  };

  const handleApplyPlayChangesToPlace1 = () => {
    const runtime = runtimeRef.current;
    if (!runtime) return;
    const keys = runtime.getModifiedBlockKeys();
    if (keys.length === 0) return;

    const toAdd = new Map<string, { blockId: string }>();
    const toRemove = new Map<string, { blockId: string }>();
    for (const key of keys) {
      const next = playVoxelsRef.current.get(key);
      const prev = voxels.get(key);
      if (next && (!prev || prev.blockId !== next.blockId)) {
        toAdd.set(key, next);
      } else if (!next && prev) {
        toRemove.set(key, prev);
      }
    }
    if (toAdd.size > 0 || toRemove.size > 0) {
      onModifyVoxels(toAdd, toRemove, 'Apply Play Solo script changes');
      setChatLogs((prev) => [
        ...prev.slice(-14),
        {
          id: `${Date.now()}_apply`,
          text: `Saved ${toAdd.size} placed, ${toRemove.size} removed block(s) to ${worldName}.`,
          type: 'system',
          timestamp: Date.now(),
        },
      ]);
      setScriptModifiedCount(0);
    }
  };

  return (
    <div
      ref={containerRef}
      tabIndex={-1}
      onMouseMove={handlePointerMove}
      onMouseDown={handleMouseDown}
      onMouseUp={handleMouseUp}
      onClick={handleClick}
      onWheel={handleWheel}
      onContextMenu={handleContextMenu}
      className={`relative w-full h-full overflow-hidden select-none outline-none ${
        isPlaying && activeOverlay === 'none' && !isChatOpen ? 'cursor-none' : 'cursor-crosshair'
      }`}
    >
      {webglError && (
        <div className="absolute inset-0 flex items-center justify-center bg-slate-900 text-slate-200 p-6 text-center z-20">
          <div className="max-w-sm space-y-2">
            <div className="text-sm font-bold text-white">3D Viewport Unavailable</div>
            <div className="text-xs text-slate-400">{webglError}</div>
          </div>
        </div>
      )}
      {/* Play Mode Authentic Bloxd.io HUD Overlay */}
      {isPlaying && (
        <div className="absolute inset-0 pointer-events-none flex flex-col justify-between p-2 z-30">
          {/* Top Row: Real Bloxd.io Unified Header Bar + P / Z / I Buttons + Right Controls */}
          <div className="flex items-start justify-between gap-2">
            {/* Left Bloxd.io HUD Stack (matches real in-game screenshot) */}
            <div className="flex flex-col gap-1.5 pointer-events-auto">
              {/* Top Horizontal Bar: [BloxdLogo+O | bloxd.io | World | 1 Flag] + [P] [Z] [I] [Tab] */}
              <div className="flex items-center gap-1.5 flex-wrap">
                <div className="flex items-stretch bg-[#2a3852]/85 border-2 border-[#161e2e] text-white text-xs font-extrabold tracking-wide shadow-md">
                  {/* Authentic Bloxd Face Logo Button with O keybind */}
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={(e) => {
                      e.currentTarget.blur();
                      if (document.pointerLockElement === containerRef.current) {
                        exitingForChatRef.current = true;
                        document.exitPointerLock();
                      }
                      setActiveOverlay((prev) => (prev === 'menu' ? 'none' : 'menu'));
                    }}
                    className="relative w-10 h-10 bg-[#1e293d] hover:bg-[#2a3852] border-r-2 border-[#161e2e] flex items-center justify-center cursor-pointer"
                    title="Open Menu (O)"
                  >
                    <BloxdAvatarHead size={28} />
                    <span className="absolute bottom-0 right-0 px-1 bg-[#1b2434] text-white text-[9px] font-black leading-tight border-t border-l border-[#101622]">
                      O
                    </span>
                  </button>

                  <div className="flex items-center px-2.5 gap-2">
                    <span className="font-black text-white">bloxd.io</span>
                    <span className="text-slate-400/70">|</span>
                    <span className="font-bold text-slate-100">{worldName}</span>
                    <span className="text-slate-400/70">|</span>
                    <span className="font-bold text-slate-100 flex items-center gap-1">
                      <span>1</span>
                      <Flag className="w-3 h-3 text-slate-300/80" />
                    </span>
                  </div>
                </div>

                {/* Camera Toggle (P) */}
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    setIsThirdPerson((prev) => !prev);
                  }}
                  className={`relative w-10 h-10 border-2 border-[#161e2e] flex items-center justify-center text-white shadow-md transition-colors cursor-pointer ${
                    isThirdPerson
                      ? 'bg-[#467ad6]/90'
                      : 'bg-[#2a3852]/85 hover:bg-[#3a4b6e]/90'
                  }`}
                  title="Toggle Camera View (P)"
                >
                  <Video className="w-5 h-5" />
                  <span className="absolute -bottom-0.5 -right-0.5 px-1 bg-[#1b2434] text-white text-[9px] font-black leading-tight border border-[#101622]">
                    P
                  </span>
                </button>

                {/* Emote (Z) */}
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    setChatLogs((prev) => [
                      ...prev.slice(-14),
                      {
                        id: `${Date.now()}_emote`,
                        text: `${displayName}: 👋`,
                        type: 'chat',
                        timestamp: Date.now(),
                      },
                    ]);
                  }}
                  className="relative w-10 h-10 bg-[#2a3852]/85 hover:bg-[#3a4b6e]/90 border-2 border-[#161e2e] flex items-center justify-center text-white shadow-md transition-colors cursor-pointer"
                  title="Emote (Z)"
                >
                  <Smile className="w-5 h-5" />
                  <span className="absolute -bottom-0.5 -right-0.5 px-1 bg-[#1b2434] text-white text-[9px] font-black leading-tight border border-[#101622]">
                    Z
                  </span>
                </button>

                {/* Invite (I) */}
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    setChatLogs((prev) => [
                      ...prev.slice(-14),
                      {
                        id: `${Date.now()}_invite`,
                        text: `Invite link copied for ${worldName}`,
                        type: 'system',
                        timestamp: Date.now(),
                      },
                    ]);
                  }}
                  className="relative w-10 h-10 bg-[#2a3852]/85 hover:bg-[#3a4b6e]/90 border-2 border-[#161e2e] flex items-center justify-center text-white shadow-md transition-colors cursor-pointer"
                  title="Invite (I)"
                >
                  <UserPlus className="w-5 h-5" />
                  <span className="absolute -bottom-0.5 -right-0.5 px-1 bg-[#1b2434] text-white text-[9px] font-black leading-tight border border-[#101622]">
                    I
                  </span>
                </button>

                {/* Lobby / Players (Tab) */}
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    if (document.pointerLockElement === containerRef.current) {
                      exitingForChatRef.current = true;
                      document.exitPointerLock();
                    }
                    setActiveOverlay((prev) => (prev === 'lobby' ? 'none' : 'lobby'));
                  }}
                  className="relative w-10 h-10 bg-[#2a3852]/85 hover:bg-[#3a4b6e]/90 border-2 border-[#161e2e] flex items-center justify-center text-white shadow-md transition-colors cursor-pointer"
                  title="Lobby / Players (Tab)"
                >
                  <Users className="w-5 h-5" />
                  <span className="absolute -bottom-0.5 -right-0.5 px-1 bg-[#1b2434] text-white text-[9px] font-black leading-tight border border-[#101622]">
                    Tab
                  </span>
                </button>
              </div>

              {/* Bloxd.io stacked semi-transparent dark chat lines underneath */}
              <div className="flex flex-col gap-0.5 max-w-md mt-0.5">
                {chatLogs.slice(-8).map((msg) => (
                  <div
                    key={msg.id}
                    className={`w-fit max-w-full px-2 py-0.5 text-[12px] font-bold leading-snug bg-[#232b29]/65 break-words ${
                      msg.type === 'error'
                        ? 'text-rose-300 font-mono text-[11px]'
                        : msg.type === 'log'
                        ? 'text-amber-200 font-mono text-[11px]'
                        : 'text-white'
                    }`}
                  >
                    {renderBloxdText(msg.text)}
                  </div>
                ))}

                {isChatOpen && (
                  <form onSubmit={handleSendChat} className="flex items-center gap-1 mt-1">
                    <input
                      ref={chatInputRef}
                      type="text"
                      value={chatInput}
                      onChange={(e) => setChatInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Escape') {
                          e.stopPropagation();
                          setIsChatOpen(false);
                        }
                      }}
                      placeholder="Chat or /command..."
                      className="flex-1 bg-[#1b2434]/95 border-2 border-[#467ad6] px-2.5 py-1 text-xs text-white placeholder-slate-400 outline-none"
                    />
                    <button
                      type="submit"
                      className="px-2.5 py-1 bg-[#467ad6] hover:bg-[#5589e4] border-2 border-[#161e2e] text-white text-xs font-bold cursor-pointer"
                    >
                      Send
                    </button>
                  </form>
                )}
              </div>
            </div>

            {/* Right Controls */}
            <div className="flex items-center gap-2 pointer-events-auto">
              {isPlayFlying && (
                <span className="px-2 py-1 bg-[#222f47]/90 border-2 border-[#161e2e] text-sky-300 text-[10px] font-extrabold">
                  FLY ON
                </span>
              )}
              {scriptModifiedCount > 0 && (
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    handleApplyPlayChangesToPlace1();
                  }}
                  className="px-3 py-1 bg-[#5cc96f] hover:bg-[#6bd67d] border-2 border-[#161e2e] text-[#0f1f14] text-xs font-extrabold shadow-md cursor-pointer"
                  title={`Save block changes made by scripts permanently into ${worldName}`}
                >
                  Apply to {worldName} ({scriptModifiedCount})
                </button>
              )}
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onStopPlay();
                }}
                className="px-3 py-1 bg-[#e0635d] hover:bg-[#eb736d] border-2 border-[#161e2e] text-[#111827] text-xs font-extrabold shadow-md cursor-pointer"
              >
                Stop (ESC)
              </button>
            </div>
          </div>

          {/* Center Bloxd Crosshair (4 hollow outlined ticks) + Live interactionPrompt */}
          {activeOverlay === 'none' && (
            <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 flex flex-col items-center">
              <div className="w-6 h-6 relative flex items-center justify-center">
                <div className="w-1 h-2 bg-white border border-black/75 absolute top-0" />
                <div className="w-1 h-2 bg-white border border-black/75 absolute bottom-0" />
                <div className="h-1 w-2 bg-white border border-black/75 absolute left-0" />
                <div className="h-1 w-2 bg-white border border-black/75 absolute right-0" />
              </div>

              {interactionPromptText && (
                <div className="mt-4 px-3 py-1 bg-[#222f47]/90 border-2 border-[#5cc96f] text-white text-xs font-bold shadow-xl flex items-center gap-2 whitespace-nowrap">
                  <span className="px-1.5 py-0.5 bg-[#5cc96f] text-[#0f1f14] font-black text-[10px]">
                    E / Click
                  </span>
                  <span>{renderBloxdText(interactionPromptText)}</span>
                </div>
              )}

              {targetedBlockInfo && !interactionPromptText && (
                <div className="mt-4 px-2 py-0.5 bg-[#1b2434]/65 border border-white/15 text-[10px] text-white font-bold">
                  {getBlockDef(targetedBlockInfo.blockId).name} ({targetedBlockInfo.x},{' '}
                  {targetedBlockInfo.y}, {targetedBlockInfo.z})
                </div>
              )}
            </div>
          )}

          {/* Bottom Row: Bloxd-style Left Coords + Center Health & Store/Lobby Shortcuts */}
          <div className="flex items-end justify-between gap-2">
            <div className="hidden sm:flex flex-col gap-0.5 text-[10px] font-bold text-white/95 pointer-events-none">
              <div className="w-fit px-1.5 py-0.5 bg-[#2a3852]/75 border border-[#161e2e]">
                {spawnPoint.x}.00 &nbsp; {(spawnPoint.y + 1).toFixed(2)} &nbsp; {spawnPoint.z}.00
              </div>
              <div className="w-fit px-1.5 py-0.5 bg-[#2a3852]/75 border border-[#161e2e]">
                [O] Menu · [T] Chat · [ESC] Stop
              </div>
            </div>

            <div className="flex flex-col items-center gap-1.5 mx-auto">
              {actionBanner && (
                <div className="px-4 py-1 bg-[#1b2434]/85 border-2 border-[#f4c842] text-sm font-extrabold shadow-lg">
                  {renderBloxdText(actionBanner)}
                </div>
              )}

              <div className="flex items-center gap-2 pointer-events-auto">
                <div className="flex items-center gap-1">
                  {Array.from({ length: 10 }).map((_, i) => {
                    const filled = playHealth >= (i + 1) * 2;
                    return (
                      <div
                        key={i}
                        className={`w-3.5 h-3.5 border-2 border-[#161e2e] shadow-xs ${
                          filled ? 'bg-[#5cc96f]' : 'bg-[#222f47]/80'
                        }`}
                      />
                    );
                  })}
                </div>

                {/* Store (B) quick button like real Bloxd.io HUD */}
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    if (document.pointerLockElement === containerRef.current) {
                      exitingForChatRef.current = true;
                      document.exitPointerLock();
                    }
                    setActiveOverlay((prev) => (prev === 'store' ? 'none' : 'store'));
                  }}
                  className="relative w-8 h-8 bg-[#2a3852]/85 hover:bg-[#3a4b6e]/90 border-2 border-[#161e2e] flex items-center justify-center text-white cursor-pointer"
                  title="Store (B)"
                >
                  <ShoppingCart className="w-4 h-4" />
                  <span className="absolute -bottom-0.5 -right-0.5 px-1 bg-[#1b2434] text-white text-[8px] font-black leading-tight border border-[#101622]">
                    B
                  </span>
                </button>
              </div>
            </div>

            <div className="hidden sm:block w-36" />
          </div>

          {/* Bloxd.io Pause / Menu Overlay (matches pause menu screenshot) */}
          {activeOverlay === 'menu' && (
            <div className="absolute inset-0 bg-[#1a2238]/75 backdrop-blur-xs pointer-events-auto flex items-center justify-center p-6 z-40">
              <div className="w-full max-w-3xl flex flex-col md:flex-row items-center justify-between gap-10">
                {/* Left Menu Stack */}
                <div className="w-full max-w-xs flex flex-col items-center gap-2.5">
                  <div className="flex items-center gap-2.5 mb-0.5">
                    <BloxdAvatarHead size={38} />
                    <span className="text-3xl font-black text-white tracking-tight drop-shadow-[0_2px_0_#0d121f]">
                      bloxd.io
                    </span>
                  </div>

                  <div className="flex items-center gap-2 mb-1">
                    <div className="bg-[#232f48] border-2 border-[#0d121f] px-3 py-1 text-white text-xs font-extrabold">
                      {worldName} <span className="text-slate-400 mx-1">|</span> 1
                    </div>
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={(e) => {
                        e.currentTarget.blur();
                        setChatLogs((prev) => [
                          ...prev.slice(-14),
                          {
                            id: `${Date.now()}_inv2`,
                            text: `Invite link copied for ${worldName}`,
                            type: 'system',
                            timestamp: Date.now(),
                          },
                        ]);
                      }}
                      className="bg-[#2d3b59] hover:bg-[#3a4b6e] border-2 border-white/80 px-2.5 py-1 text-white text-xs font-extrabold flex items-center gap-1 cursor-pointer"
                    >
                      <UserPlus className="w-3.5 h-3.5" />
                      <span>Invite</span>
                    </button>
                  </div>

                  {/* Resume (Yellow) */}
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={(e) => {
                      e.currentTarget.blur();
                      setActiveOverlay('none');
                    }}
                    className="w-full py-2.5 bg-[#f4c842] hover:bg-[#f7d360] border-2 border-[#0d121f] shadow-[0_4px_0_#9f7d1c] text-[#111827] font-black text-sm flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Play className="w-4 h-4 fill-[#111827]" />
                    <span>Resume</span>
                  </button>

                  {/* Store (Purple -> Orange Gradient) */}
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={(e) => {
                      e.currentTarget.blur();
                      setActiveOverlay('store');
                    }}
                    className="w-full py-2.5 border-2 border-[#0d121f] shadow-[0_4px_0_#6c5d87] text-white font-black text-sm flex items-center justify-center gap-2 cursor-pointer"
                    style={{
                      background: 'linear-gradient(90deg, #9aaaf8 0%, #c8a2f8 48%, #f6a678 100%)',
                    }}
                  >
                    <Store className="w-4 h-4" />
                    <span>Store</span>
                  </button>

                  {/* Settings (Blue) */}
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={(e) => {
                      e.currentTarget.blur();
                      setIsThirdPerson((prev) => !prev);
                    }}
                    className="w-full py-2.5 bg-[#467ad6] hover:bg-[#5589e4] border-2 border-[#0d121f] shadow-[0_4px_0_#24498a] text-white font-black text-sm flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Settings className="w-4 h-4" />
                    <span>Settings ({isThirdPerson ? '3rd' : '1st'} Cam)</span>
                  </button>

                  {/* Leave Lobby (Coral Red) */}
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={(e) => {
                      e.currentTarget.blur();
                      onStopPlay();
                    }}
                    className="w-full py-2.5 bg-[#e0635d] hover:bg-[#eb736d] border-2 border-[#0d121f] shadow-[0_4px_0_#913430] text-[#111827] font-black text-sm flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <LogOut className="w-4 h-4" />
                    <span>Leave Lobby</span>
                  </button>

                  {/* Bottom Strip */}
                  <div className="w-full grid grid-cols-4 gap-1.5 mt-1">
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={(e) => {
                        e.currentTarget.blur();
                        setActiveOverlay('lobby');
                      }}
                      className="py-1.5 bg-[#263450] hover:bg-[#324366] border border-white/60 text-white text-[10px] font-extrabold flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <Users className="w-3 h-3" />
                      <span>Social</span>
                    </button>
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={(e) => {
                        e.currentTarget.blur();
                        setActiveOverlay('store');
                      }}
                      className="py-1.5 bg-[#263450] hover:bg-[#324366] border border-white/60 text-white text-[10px] font-extrabold flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <Ticket className="w-3 h-3" />
                      <span>Pass</span>
                    </button>
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={(e) => {
                        e.currentTarget.blur();
                        setActiveOverlay('none');
                      }}
                      className="py-1.5 bg-[#263450] hover:bg-[#324366] border border-white/60 text-white text-[10px] font-extrabold flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <Award className="w-3 h-3" />
                      <span>Awards</span>
                    </button>
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={(e) => {
                        e.currentTarget.blur();
                        setActiveOverlay('lobby');
                      }}
                      className="py-1.5 bg-[#263450] hover:bg-[#324366] border border-white/60 text-white text-[10px] font-extrabold flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <List className="w-3 h-3" />
                      <span>Lobby</span>
                    </button>
                  </div>
                </div>

                {/* Right Avatar Preview */}
                <div className="hidden md:flex flex-col items-center gap-3">
                  <div className="bg-[#1b2438]/90 border-2 border-[#0d121f] px-4 py-1 text-white font-black text-base tracking-wide">
                    {displayName}
                  </div>
                  <BloxdAvatarBody />
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={(e) => {
                      e.currentTarget.blur();
                      setActiveOverlay('none');
                    }}
                    className="px-5 py-2 bg-[#467ad6] hover:bg-[#5589e4] border-2 border-[#0d121f] shadow-[0_3px_0_#24498a] text-white font-black text-xs flex items-center gap-2 cursor-pointer"
                  >
                    <Shirt className="w-4 h-4" />
                    <span>Customize</span>
                    <span className="px-1.5 py-0.5 bg-[#222f47] text-[10px]">N</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Bloxd.io Store Overlay (shows Shop Items from Explorer) */}
          {activeOverlay === 'store' && (
            <div className="absolute inset-0 bg-[#232f48]/95 pointer-events-auto flex flex-col z-40">
              <div className="h-14 bg-[#1b2438] border-b-2 border-[#0d121f] px-4 flex items-center justify-between">
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    setActiveOverlay('menu');
                  }}
                  className="px-3 py-1.5 bg-[#263450] hover:bg-[#324366] border border-white/60 text-white text-xs font-extrabold cursor-pointer"
                >
                  ← Back
                </button>
                <div className="h-full px-5 flex items-center gap-2 border-b-4 border-[#f4c842] text-white text-sm font-black">
                  <ShoppingBag className="w-4 h-4 text-[#f4c842]" />
                  <span>{worldName} Store</span>
                </div>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    setActiveOverlay('none');
                  }}
                  className="w-9 h-9 bg-[#d9625d] hover:bg-[#eb736d] border-2 border-[#0d121f] text-white flex items-center justify-center cursor-pointer"
                  title="Close Store"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto p-6">
                {shopItems.length === 0 ? (
                  <div className="max-w-md mx-auto mt-10 bg-[#1b2438] border-2 border-[#0d121f] p-6 text-center text-white">
                    <Store className="w-8 h-8 text-[#f4c842] mx-auto mb-2" />
                    <div className="font-black text-sm mb-1">No Shop Items yet</div>
                    <div className="text-xs text-slate-300">
                      Add a <span className="font-bold text-[#f4c842]">Shop Item</span> from the Explorer{' '}
                      <span className="font-bold">+</span> menu to populate this store and generate{' '}
                      <span className="font-mono text-emerald-300">shop.js</span>.
                    </div>
                  </div>
                ) : (
                  <div className="max-w-4xl mx-auto grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                    {shopItems.map((sc) => {
                      const item = sc.shopItem;
                      return (
                        <div
                          key={sc.id}
                          className="bg-[#2c3a57] border-2 border-[#141c2e] p-3.5 flex flex-col justify-between gap-2 text-white"
                        >
                          <div>
                            <div className="font-black text-sm">
                              {item?.customTitle || item?.itemKey || sc.name}
                            </div>
                            <div className="text-[11px] text-slate-300 mt-0.5">
                              {item?.description || 'Bloxd.io shop item'}
                            </div>
                          </div>
                          <div className="flex items-center justify-between pt-2 border-t border-[#1b2438] text-xs font-extrabold">
                            <span className="text-[#f4c842]">
                              {item?.cost ?? 10} {item?.currency || 'Gold Coin'}
                            </span>
                            <button
                              type="button"
                              onMouseDown={(e) => e.preventDefault()}
                              onClick={(e) => {
                                e.currentTarget.blur();
                                setChatLogs((prev) => [
                                  ...prev.slice(-14),
                                  {
                                    id: `${Date.now()}_buy`,
                                    text: `Purchased ${item?.customTitle || item?.itemKey || sc.name}`,
                                    type: 'system',
                                    timestamp: Date.now(),
                                  },
                                ]);
                                setActiveOverlay('none');
                              }}
                              className="px-2.5 py-1 bg-[#5cc96f] hover:bg-[#6bd67d] border border-[#0d121f] text-[#0f1f14] text-[11px] font-black cursor-pointer"
                            >
                              Buy
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Bloxd.io Lobby / Player List Overlay (matches lobby screenshot) */}
          {activeOverlay === 'lobby' && (
            <div className="absolute inset-0 bg-[#232f48]/95 pointer-events-auto flex flex-col z-40">
              <div className="h-14 bg-[#1b2438] border-b-2 border-[#0d121f] px-4 flex items-center justify-between">
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onStopPlay();
                  }}
                  className="px-3.5 py-1.5 bg-[#263450] hover:bg-[#e0635d] hover:text-[#111827] border border-white/70 text-white text-xs font-extrabold flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Leave Lobby</span>
                </button>

                <div className="h-full px-6 bg-[#2c3a57] border-x border-[#0d121f] border-b-4 border-b-[#f4c842] flex items-center gap-2 text-white text-sm font-black">
                  <Trophy className="w-4 h-4 text-[#f4c842]" />
                  <span>Lobby</span>
                </div>

                <div className="flex items-center gap-3">
                  <div className="text-xs font-extrabold text-pink-300 bg-[#2c3a57] border border-[#0d121f] px-2.5 py-1">
                    0
                  </div>
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={(e) => {
                      e.currentTarget.blur();
                      setActiveOverlay('none');
                    }}
                    className="w-9 h-9 bg-[#d9625d] hover:bg-[#eb736d] border-2 border-[#0d121f] text-white flex items-center justify-center cursor-pointer"
                    title="Close Lobby"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 border border-[#141c2e]">
                  {/* Current Player (gold border highlight like ChampionEagle in screenshot) */}
                  <div className="bg-[#364463] border border-[#141c2e] border-l-4 border-l-[#f4c842] px-3 py-2.5 flex items-center gap-2.5">
                    <BloxdAvatarHead size={28} />
                    <span className="text-[#f4c842] font-black text-sm truncate">{displayName}</span>
                  </div>
                </div>
                <div className="mt-4 px-2 text-xs text-slate-300 font-semibold">
                  {worldName} · 1 player in Play Solo · Press <span className="text-white font-black">Tab</span> to close or <span className="text-white font-black">ESC</span> to leave
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Live Bloxd.io UI Category Overlays (parsed from enabled scripts) */}
      {parsedUi.hasAnyUi && (!isPlaying || activeOverlay === 'none') && (
        <div
          className={`absolute inset-0 pointer-events-none ${
            isPlaying ? 'z-[31]' : 'z-20'
          }`}
        >
          {/* Single Middle Text Slot (queued items come after) */}
          {(!isPlaying || !actionBanner) && parsedUi.middleTextQueue.length > 0 && (() => {
            const activeItem =
              parsedUi.middleTextQueue[activeUiMiddleIdx % parsedUi.middleTextQueue.length];
            if (!activeItem || activeItem.spans.length === 0) return null;
            return (
              <div className="absolute top-[20%] left-1/2 -translate-x-1/2 px-4 py-1.5 bg-[#1b2434]/80 border border-white/15 rounded shadow-md text-center whitespace-pre-wrap max-w-[70%]">
                {renderUiSpans(activeItem.spans)}
              </div>
            );
          })()}

          {/* customButtons (Left GUI) */}
          {parsedUi.customButtons.length > 0 && (
            <div className="absolute left-3 top-1/2 -translate-y-1/2 flex flex-col gap-1.5">
              {parsedUi.customButtons.map((btn) => {
                const keyLabel = formatBloxdKeycode(btn.keycode);
                const iconKey = (btn.icon || '').toLowerCase();
                return (
                  <button
                    key={btn.id}
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={(e) => {
                      e.currentTarget.blur();
                      if (isPlaying) {
                        setChatLogs((prev) => [
                          ...prev.slice(-14),
                          {
                            id: `${Date.now()}_btn`,
                            text: `Pressed button: ${btn.description || btn.id}`,
                            type: 'system',
                            timestamp: Date.now(),
                          },
                        ]);
                      }
                    }}
                    className={`flex items-center gap-2 px-2.5 py-1.5 bg-[#2a3852]/90 border-2 border-[#161e2e] text-white shadow-md text-left ${
                      isPlaying ? 'pointer-events-auto hover:bg-[#3a4b6e]/95 cursor-pointer' : ''
                    }`}
                  >
                    <span className="w-6 h-6 bg-[#1e293d] border border-[#0f1623] flex items-center justify-center shrink-0 text-[#38bdf8]">
                      {iconKey.includes('store') || iconKey.includes('shop') ? (
                        <ShoppingBag className="w-3.5 h-3.5" />
                      ) : iconKey.includes('bolt') || iconKey.includes('dash') || iconKey.includes('zap') ? (
                        <Zap className="w-3.5 h-3.5 text-amber-300" />
                      ) : (
                        <Sparkles className="w-3.5 h-3.5" />
                      )}
                    </span>
                    <div className="flex flex-col leading-tight min-w-0">
                      <span className="text-[11px] font-extrabold text-white truncate">
                        {btn.description || btn.id}
                      </span>
                      {keyLabel && (
                        <span className="text-[9px] font-mono text-sky-300">
                          [{keyLabel}]
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {/* RightInfoText */}
          {parsedUi.rightInfoText.length > 0 && (
            <div className="absolute right-3 top-1/2 -translate-y-1/2 px-3 py-2 bg-[#1b2434]/85 border-2 border-[#161e2e] shadow-md text-xs leading-relaxed whitespace-pre-wrap max-w-[240px]">
              {renderUiSpans(parsedUi.rightInfoText)}
            </div>
          )}
        </div>
      )}

      {/* Studio Viewport Status HUD (Coordinates and Tool info) */}
      {!isPlaying && (
        <div className="absolute bottom-3 left-3 bg-slate-950/80 backdrop-blur-xs border border-slate-800 rounded px-2.5 py-1 text-[11px] text-slate-400 font-mono pointer-events-none flex items-center gap-3 z-10">
          <div>
            Tool:{' '}
            <span className="text-cyan-400 font-semibold capitalize">
              {activeTool}
            </span>
          </div>
          {currentHover && (
            <div>
              Target:{' '}
              <span className="text-white">
                {currentHover.x}, {currentHover.y}, {currentHover.z}
              </span>
            </div>
          )}
          {startPoint && (
            <div className="text-amber-400">
              Corner A: {startPoint.x}, {startPoint.y}, {startPoint.z}
            </div>
          )}
          <div className="text-slate-500 hidden sm:block">
            Right-click drag: Orbit · Scroll: Zoom · Right-click: Delete
          </div>
        </div>
      )}
    </div>
  );
};
