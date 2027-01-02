import * as THREE from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import JSZip from 'jszip';
import { DetectedCustomAsset, RobloxToBloxdResult } from './robloxToBloxd';

export interface GeneratedAssetFiles {
  assetId: string;
  glbFilename: string;
  glbBuffer: ArrayBuffer;
  glbSizeBytes: number;
  textureFilename: string;
  textureBlob: Blob;
  textureDataUrl: string;
}

function rgbToHex(rgb: [number, number, number]): string {
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return (
    '#' +
    [clamp(rgb[0]), clamp(rgb[1]), clamp(rgb[2])]
      .map((c) => c.toString(16).padStart(2, '0'))
      .join('')
  );
}

function rgbToThreeColor(rgb: [number, number, number]): THREE.Color {
  return new THREE.Color(rgb[0] / 255, rgb[1] / 255, rgb[2] / 255);
}

function addBox(
  group: THREE.Group,
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  color: THREE.Color | number,
  roughness = 0.55,
  metalness = 0.15
) {
  const geo = new THREE.BoxGeometry(w, h, d);
  const mat = new THREE.MeshStandardMaterial({ color, roughness, metalness });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(x, y, z);
  group.add(mesh);
  return mesh;
}

function addWheelSet(group: THREE.Group, halfWidth: number, zPositions: number[], radius = 0.48) {
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.9, metalness: 0.05 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xd4d4d8, roughness: 0.3, metalness: 0.7 });
  for (const z of zPositions) {
    for (const side of [-1, 1]) {
      const tireGeo = new THREE.CylinderGeometry(radius, radius, 0.34, 16);
      tireGeo.rotateZ(Math.PI / 2);
      const tire = new THREE.Mesh(tireGeo, tireMat);
      tire.position.set(side * halfWidth, radius, z);
      group.add(tire);

      const rimGeo = new THREE.CylinderGeometry(radius * 0.54, radius * 0.54, 0.36, 12);
      rimGeo.rotateZ(Math.PI / 2);
      const rim = new THREE.Mesh(rimGeo, rimMat);
      rim.position.set(side * halfWidth, radius, z);
      group.add(rim);
    }
  }
}

function buildEmergencyLightbar(group: THREE.Group, y: number, z: number) {
  addBox(group, 1.35, 0.14, 0.32, 0, y, z, 0x27272a, 0.4, 0.6);
  addBox(group, 0.54, 0.22, 0.34, -0.38, y + 0.12, z, 0xef4444, 0.2, 0.1);
  addBox(group, 0.54, 0.22, 0.34, 0.38, y + 0.12, z, 0x3b82f6, 0.2, 0.1);
}

function buildThreeModelForAsset(asset: DetectedCustomAsset): THREE.Group {
  const group = new THREE.Group();
  group.name = asset.slug || asset.category;

  const primary = rgbToThreeColor(asset.primaryColor);
  const secondary = rgbToThreeColor(asset.secondaryColor);
  const accent = rgbToThreeColor(asset.accentColor);
  const glass = new THREE.Color(0x1e293b);
  const chrome = new THREE.Color(0xcbd5e1);

  if (asset.category === 'firetruck') {
    /* Main chassis & red body */
    addBox(group, 2.5, 0.6, 6.2, 0, 0.72, 0, 0x27272a, 0.7, 0.3);
    addBox(group, 2.4, 1.55, 2.1, 0, 1.75, 1.9, primary, 0.4, 0.2);
    addBox(group, 2.42, 0.22, 2.14, 0, 1.48, 1.9, secondary, 0.5, 0.1);
    /* Rear equipment box */
    addBox(group, 2.46, 1.65, 3.85, 0, 1.8, -1.05, primary, 0.4, 0.2);
    addBox(group, 2.5, 0.24, 3.89, 0, 1.48, -1.05, secondary, 0.45, 0.1);
    /* Roll-up shutter doors */
    addBox(group, 2.52, 0.92, 1.2, 0, 1.92, -0.3, chrome, 0.3, 0.7);
    addBox(group, 2.52, 0.92, 1.2, 0, 1.92, -1.85, chrome, 0.3, 0.7);
    /* Roof ladder */
    addBox(group, 0.14, 0.16, 4.4, -0.45, 2.75, -0.95, 0xfbbf24, 0.45, 0.5);
    addBox(group, 0.14, 0.16, 4.4, 0.45, 2.75, -0.95, 0xfbbf24, 0.45, 0.5);
    for (let z = -2.8; z <= 0.9; z += 0.55) {
      addBox(group, 0.85, 0.08, 0.09, 0, 2.76, z, 0xe5e7eb, 0.4, 0.5);
    }
    /* Windshield & bumper */
    addBox(group, 2.1, 0.65, 0.12, 0, 2.02, 2.94, glass, 0.15, 0.6);
    addBox(group, 2.52, 0.32, 0.45, 0, 0.76, 3.16, chrome, 0.3, 0.8);
    buildEmergencyLightbar(group, 2.6, 2.15);
    addWheelSet(group, 1.24, [-1.95, 1.85], 0.52);
  } else if (asset.category === 'police_car') {
    /* Lower chassis (black/dark) */
    addBox(group, 2.05, 0.62, 4.6, 0, 0.68, 0, primary, 0.35, 0.3);
    /* White center doors */
    addBox(group, 2.08, 0.58, 1.95, 0, 0.7, 0.05, secondary, 0.4, 0.2);
    /* Cabin */
    addBox(group, 1.78, 0.64, 2.15, 0, 1.28, -0.1, secondary, 0.35, 0.2);
    addBox(group, 1.62, 0.46, 0.1, 0, 1.26, 0.96, glass, 0.1, 0.7);
    addBox(group, 1.62, 0.46, 0.1, 0, 1.26, -1.16, glass, 0.1, 0.7);
    addBox(group, 1.81, 0.4, 1.55, 0, 1.28, -0.1, glass, 0.15, 0.6);
    /* Push bar & spoiler */
    addBox(group, 1.45, 0.42, 0.2, 0, 0.68, 2.38, 0x111827, 0.5, 0.6);
    addBox(group, 1.85, 0.12, 0.32, 0, 1.08, -2.05, primary, 0.3, 0.4);
    /* Headlights & taillights */
    addBox(group, 0.45, 0.18, 0.08, -0.65, 0.72, 2.32, 0xfef08a, 0.2, 0.1);
    addBox(group, 0.45, 0.18, 0.08, 0.65, 0.72, 2.32, 0xfef08a, 0.2, 0.1);
    addBox(group, 0.45, 0.18, 0.08, -0.65, 0.72, -2.32, 0xef4444, 0.2, 0.1);
    addBox(group, 0.45, 0.18, 0.08, 0.65, 0.72, -2.32, 0xef4444, 0.2, 0.1);
    buildEmergencyLightbar(group, 1.66, 0.05);
    addWheelSet(group, 1.02, [-1.42, 1.4], 0.42);
  } else if (asset.category === 'ambulance') {
    /* White cab + patient box */
    addBox(group, 2.28, 0.52, 5.1, 0, 0.66, 0, 0x27272a, 0.7, 0.2);
    addBox(group, 2.18, 1.38, 1.65, 0, 1.56, 1.68, primary, 0.4, 0.15);
    addBox(group, 2.36, 1.85, 3.25, 0, 1.82, -0.82, primary, 0.4, 0.15);
    /* Red emergency stripe */
    addBox(group, 2.4, 0.24, 3.29, 0, 1.42, -0.82, secondary, 0.4, 0.1);
    addBox(group, 2.22, 0.24, 1.68, 0, 1.32, 1.68, secondary, 0.4, 0.1);
    /* Red Cross emblems on sides */
    addBox(group, 2.42, 0.78, 0.24, 0, 2.02, -0.82, secondary, 0.4, 0.1);
    addBox(group, 2.42, 0.24, 0.78, 0, 2.02, -0.82, secondary, 0.4, 0.1);
    /* Windshield & rear doors */
    addBox(group, 1.9, 0.62, 0.12, 0, 1.86, 2.5, glass, 0.12, 0.65);
    addBox(group, 1.9, 1.45, 0.08, 0, 1.72, -2.45, 0xe2e8f0, 0.4, 0.2);
    buildEmergencyLightbar(group, 2.8, -0.65);
    addWheelSet(group, 1.12, [-1.55, 1.55], 0.46);
  } else if (asset.category === 'helicopter') {
    addBox(group, 1.8, 1.35, 3.2, 0, 1.6, 0.2, primary, 0.35, 0.3);
    addBox(group, 1.55, 0.75, 0.9, 0, 1.75, 1.65, glass, 0.1, 0.7);
    addBox(group, 0.52, 0.52, 3.6, 0, 1.65, -3.1, secondary, 0.4, 0.3);
    addBox(group, 0.18, 0.95, 0.55, 0, 2.1, -4.65, accent, 0.4, 0.2);
    /* Rotor mast & blades */
    addBox(group, 0.28, 0.55, 0.28, 0, 2.52, 0.2, 0x334155, 0.4, 0.6);
    addBox(group, 6.2, 0.08, 0.28, 0, 2.82, 0.2, 0x0f172a, 0.4, 0.5);
    addBox(group, 0.28, 0.08, 6.2, 0, 2.86, 0.2, 0x0f172a, 0.4, 0.5);
    /* Landing skids */
    addBox(group, 0.14, 0.14, 3.6, -0.95, 0.25, 0.1, 0x475569, 0.5, 0.7);
    addBox(group, 0.14, 0.14, 3.6, 0.95, 0.25, 0.1, 0x475569, 0.5, 0.7);
    addBox(group, 0.12, 0.75, 0.12, -0.95, 0.62, 1.0, 0x475569, 0.5, 0.7);
    addBox(group, 0.12, 0.75, 0.12, 0.95, 0.62, 1.0, 0x475569, 0.5, 0.7);
    addBox(group, 0.12, 0.75, 0.12, -0.95, 0.62, -0.8, 0x475569, 0.5, 0.7);
    addBox(group, 0.12, 0.75, 0.12, 0.95, 0.62, -0.8, 0x475569, 0.5, 0.7);
  } else if (asset.category === 'boat') {
    addBox(group, 2.6, 0.85, 5.4, 0, 0.5, 0, primary, 0.35, 0.2);
    addBox(group, 2.1, 0.3, 1.4, 0, 0.6, 3.1, primary, 0.35, 0.2);
    addBox(group, 1.8, 1.05, 2.2, 0, 1.42, -0.35, secondary, 0.35, 0.2);
    addBox(group, 1.65, 0.45, 0.12, 0, 1.55, 0.76, glass, 0.12, 0.7);
    addBox(group, 0.5, 0.6, 0.5, 0, 0.45, -2.9, accent, 0.4, 0.5);
  } else if (asset.parts.length > 0) {
    /* Rebuild exact parsed Roblox XML multi-part model into GLB */
    let minY = Infinity;
    const avgX = asset.parts.reduce((s, p) => s + p.cx, 0) / asset.parts.length;
    const avgZ = asset.parts.reduce((s, p) => s + p.cz, 0) / asset.parts.length;
    for (const p of asset.parts) minY = Math.min(minY, p.cy - p.sy / 2);
    const s = 0.25;
    for (const p of asset.parts.slice(0, 64)) {
      addBox(
        group,
        Math.max(0.2, p.sx * s),
        Math.max(0.2, p.sy * s),
        Math.max(0.2, p.sz * s),
        (p.cx - avgX) * s,
        (p.cy - minY) * s,
        (p.cz - avgZ) * s,
        rgbToThreeColor(p.rgb)
      );
    }
  } else {
    /* Generic vehicle / prop fallback */
    addBox(group, 2.1, 0.75, 4.4, 0, 0.78, 0, primary, 0.4, 0.25);
    addBox(group, 1.82, 0.68, 2.2, 0, 1.45, -0.2, secondary, 0.35, 0.2);
    addBox(group, 1.66, 0.48, 0.12, 0, 1.46, 0.9, glass, 0.15, 0.65);
    addBox(group, 0.6, 0.16, 0.2, 0, 1.86, 0.1, accent, 0.3, 0.3);
    addWheelSet(group, 1.05, [-1.35, 1.35], 0.44);
  }

  return group;
}

function exportGroupToGlb(group: THREE.Group): Promise<ArrayBuffer> {
  const exporter = new GLTFExporter();
  return new Promise<ArrayBuffer>((resolve, reject) => {
    exporter.parse(
      group,
      (result) => {
        if (result instanceof ArrayBuffer) {
          resolve(result);
        } else {
          const json = JSON.stringify(result);
          const buf = new TextEncoder().encode(json).buffer;
          resolve(buf);
        }
      },
      (err) => reject(err),
      { binary: true }
    );
  });
}

function disposeGroup(group: THREE.Group) {
  group.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.geometry.dispose();
      if (Array.isArray(obj.material)) {
        obj.material.forEach((m) => m.dispose());
      } else {
        obj.material.dispose();
      }
    }
  });
}

async function drawTextureAtlasPng(asset: DetectedCustomAsset): Promise<{ blob: Blob; dataUrl: string }> {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const primary = rgbToHex(asset.primaryColor);
  const secondary = rgbToHex(asset.secondaryColor);
  const accent = rgbToHex(asset.accentColor);

  /* Base coat */
  ctx.fillStyle = primary;
  ctx.fillRect(0, 0, size, size);

  /* Subtle metallic panel shading */
  const grad = ctx.createLinearGradient(0, 0, 0, size);
  grad.addColorStop(0, 'rgba(255,255,255,0.16)');
  grad.addColorStop(0.5, 'rgba(0,0,0,0)');
  grad.addColorStop(1, 'rgba(0,0,0,0.28)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  /* Category-specific livery details */
  if (asset.category === 'firetruck') {
    ctx.fillStyle = secondary;
    ctx.fillRect(0, 118, size, 28);
    ctx.fillStyle = '#fbbf24';
    ctx.fillRect(0, 148, size, 12);
    /* Roll-up shutter slats */
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(20, 32, 92, 72);
    ctx.fillRect(144, 32, 92, 72);
    ctx.fillStyle = '#64748b';
    for (let y = 40; y < 102; y += 10) {
      ctx.fillRect(20, y, 92, 3);
      ctx.fillRect(144, y, 92, 3);
    }
    /* Hazard chevron strip */
    ctx.fillStyle = '#facc15';
    ctx.fillRect(0, 210, size, 46);
    ctx.fillStyle = '#b91c1c';
    for (let x = -40; x < size + 40; x += 36) {
      ctx.beginPath();
      ctx.moveTo(x, 256);
      ctx.lineTo(x + 18, 256);
      ctx.lineTo(x + 42, 210);
      ctx.lineTo(x + 24, 210);
      ctx.closePath();
      ctx.fill();
    }
  } else if (asset.category === 'police_car') {
    /* White center doors */
    ctx.fillStyle = secondary;
    ctx.fillRect(72, 16, 112, 152);
    /* Blue/red lightbar swatch */
    ctx.fillStyle = '#ef4444';
    ctx.fillRect(16, 192, 108, 36);
    ctx.fillStyle = '#3b82f6';
    ctx.fillRect(132, 192, 108, 36);
    /* Star badge */
    ctx.fillStyle = '#f59e0b';
    ctx.beginPath();
    ctx.arc(128, 92, 26, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.arc(128, 92, 16, 0, Math.PI * 2);
    ctx.fill();
  } else if (asset.category === 'ambulance') {
    /* Red side stripe */
    ctx.fillStyle = secondary;
    ctx.fillRect(0, 148, size, 32);
    /* Red Cross emblem */
    ctx.fillStyle = secondary;
    ctx.fillRect(108, 32, 40, 100);
    ctx.fillRect(78, 62, 100, 40);
    /* Rear glass tint */
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(24, 196, 88, 42);
    ctx.fillRect(144, 196, 88, 42);
  } else {
    ctx.fillStyle = secondary;
    ctx.fillRect(0, 104, size, 34);
    ctx.fillStyle = accent;
    ctx.fillRect(0, 144, size, 16);
    /* Windshield reflection panel */
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(24, 24, size - 48, 60);
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.beginPath();
    ctx.moveTo(42, 84);
    ctx.lineTo(86, 24);
    ctx.lineTo(116, 24);
    ctx.lineTo(72, 84);
    ctx.closePath();
    ctx.fill();
  }

  /* Tire / rim swatch corner */
  ctx.strokeStyle = 'rgba(255,255,255,0.2)';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, size - 4, size - 4);

  /* Crisp label footer */
  ctx.fillStyle = 'rgba(15,23,42,0.72)';
  ctx.fillRect(0, size - 26, size, 26);
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 13px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(asset.name.slice(0, 24).toUpperCase(), size / 2, size - 13);

  const dataUrl = canvas.toDataURL('image/png');
  const blob = await new Promise<Blob>((resolve) =>
    canvas.toBlob((b) => resolve(b || new Blob()), 'image/png')
  );
  return { blob, dataUrl };
}

async function drawPackIconPng(result: RobloxToBloxdResult): Promise<Blob> {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, size, size);
  grad.addColorStop(0, result.lighting.accentHex);
  grad.addColorStop(1, result.lighting.primarySurfaceHex);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  /* Stylized voxel block emblem */
  ctx.fillStyle = '#f8fafc';
  ctx.beginPath();
  ctx.moveTo(128, 44);
  ctx.lineTo(204, 88);
  ctx.lineTo(128, 132);
  ctx.lineTo(52, 88);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = 'rgba(255,255,255,0.68)';
  ctx.beginPath();
  ctx.moveTo(52, 88);
  ctx.lineTo(128, 132);
  ctx.lineTo(128, 212);
  ctx.lineTo(52, 168);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = 'rgba(15,23,42,0.45)';
  ctx.beginPath();
  ctx.moveTo(204, 88);
  ctx.lineTo(128, 132);
  ctx.lineTo(128, 212);
  ctx.lineTo(204, 168);
  ctx.closePath();
  ctx.fill();

  return new Promise<Blob>((resolve) =>
    canvas.toBlob((b) => resolve(b || new Blob()), 'image/png')
  );
}

export async function generateAssetFilesForCustomAsset(
  asset: DetectedCustomAsset
): Promise<GeneratedAssetFiles> {
  const group = buildThreeModelForAsset(asset);
  const [glbBuffer, tex] = await Promise.all([
    exportGroupToGlb(group),
    drawTextureAtlasPng(asset),
  ]);
  disposeGroup(group);

  return {
    assetId: asset.id,
    glbFilename: asset.glbFilename,
    glbBuffer,
    glbSizeBytes: glbBuffer.byteLength,
    textureFilename: asset.textureFilename,
    textureBlob: tex.blob,
    textureDataUrl: tex.dataUrl,
  };
}

export async function generateAllAssetFiles(
  assets: DetectedCustomAsset[]
): Promise<Record<string, GeneratedAssetFiles>> {
  const entries = await Promise.all(
    assets.map(async (a) => [a.id, await generateAssetFilesForCustomAsset(a)] as const)
  );
  return Object.fromEntries(entries);
}

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function downloadArrayBuffer(buf: ArrayBuffer, filename: string, mime = 'model/gltf-binary') {
  triggerDownload(new Blob([buf], { type: mime }), filename);
}

export function downloadTextFile(text: string, filename: string, mime = 'text/plain;charset=utf-8') {
  triggerDownload(new Blob([text], { type: mime }), filename);
}

export function downloadBlob(blob: Blob, filename: string) {
  triggerDownload(blob, filename);
}

export async function downloadRobloxToBloxdBundleZip(
  result: RobloxToBloxdResult,
  assetFiles: Record<string, GeneratedAssetFiles>
): Promise<void> {
  const zip = new JSZip();
  const safeBase = result.gameName.replace(/[^a-zA-Z0-9_-]+/g, '_') || 'Converted_Bloxd_Game';

  /* 1. World schematic (.bloxdschem) & Bloxd Studio project (.bx) */
  zip.file(
    result.convertedBundle.schematicFile.filename,
    result.convertedBundle.schematicFile.content
  );
  zip.file(`${safeBase}.bx`, JSON.stringify(result.bxExport, null, 2));

  /* 2. Converted JS scripts (official folder paths + combined single .js) */
  zip.file(`${safeBase}.js`, result.combinedScriptJs);
  for (const sf of result.convertedBundle.scriptFiles) {
    zip.file(`scripts/${sf.filename}`, sf.content);
  }

  /* 3. Texture pack manifest, CSS style, icon, .glb models & .png textures */
  zip.file('texture_pack/pack.json', result.packJson);
  zip.file('texture_pack/style.css', result.texturePackCss);
  const packIcon = await drawPackIconPng(result);
  zip.file('texture_pack/textures/pack_icon.png', packIcon);

  for (const asset of result.customAssets) {
    const generated = assetFiles[asset.id] || (await generateAssetFilesForCustomAsset(asset));
    zip.file(`texture_pack/models/${generated.glbFilename}`, generated.glbBuffer);
    zip.file(`texture_pack/textures/${generated.textureFilename}`, generated.textureBlob);
  }

  /* 4. README */
  const readme = [
    `${result.gameName} — Converted from Roblox to Bloxd.io`,
    '================================================',
    '',
    'Contents:',
    `- ${safeBase}.bloxdschem              Voxel world schematic`,
    `- ${safeBase}.bx                      Bloxd Studio project (world + scripts)`,
    '- scripts/index.js                    Required Bloxd.io entry point',
    '- scripts/<folder>/<script>.js        Converted JavaScript scripts (/* */ comments only)',
    '- texture_pack/style.css              Game style CSS extracted from Roblox Lighting & palette',
    '- texture_pack/pack.json              Texture pack manifest',
    '- texture_pack/textures/pack_icon.png Pack icon',
    '- texture_pack/models/*.glb           Non-Bloxd 3D models (e.g. firetruck, police car, ambulance)',
    '- texture_pack/textures/*.png         Matching PNG textures for each .glb model',
    '',
    'Custom non-Bloxd assets:',
    ...(result.customAssets.length > 0
      ? result.customAssets.map((a) => `  - ${a.name} (${a.glbFilename} + ${a.textureFilename})`)
      : ['  (none detected)']),
    '',
  ].join('\n');
  zip.file('README.txt', readme);

  const blob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE' });
  triggerDownload(blob, `Bloxd-${safeBase}.zip`);
}
