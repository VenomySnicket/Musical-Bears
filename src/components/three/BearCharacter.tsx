import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { BbfRole, BearPalette, CubeMaterial } from '../../types';
import {
  analyzeSkeleton,
  getCubivoreGait,
  type CubivoreBlock,
  type SkeletonTreeNode,
} from '../../lib/cubivore';
import {
  createGemstoneBump,
  createHammeredMetalBump,
  createNebulaTexture,
  createWatercolorTexture,
  createWoodBump,
  createWoodTexture,
} from './ProceduralTextures';

const CORNER_RADIUS_RATIO = 0.032; // Minimal rounded corner/edge border (3.2% of cube side) so bear art fills 100% of each flat face

// Shared singleton caches (high performance across 24–104 bears!)
const textureCache = new Map<string, Promise<THREE.Texture | null>>();
const resolvedTextureCache = new Map<string, THREE.Texture | null>();
const watercolorCache = new Map<string, THREE.CanvasTexture>();
const borderMaterialCache = new Map<string, THREE.Material>();
const portraitMaterialCache = new Map<string, THREE.MeshStandardMaterial>();
const overheadLabelMatCache = new Map<string, THREE.SpriteMaterial>();

let sharedMetalBump: THREE.CanvasTexture | null = null;
let sharedGemBump: THREE.CanvasTexture | null = null;
let sharedWoodBump: THREE.CanvasTexture | null = null;
let sharedWoodTex: THREE.CanvasTexture | null = null;
let sharedNebulaTex: THREE.CanvasTexture | null = null;
let sharedUnitFramedCubeGeo: THREE.BufferGeometry | null = null;

// Shared unit indicator & elemental VFX geometries (allocated once globally)
let sharedShadowGeo: THREE.CircleGeometry | null = null;
let sharedTeamRingGeo: THREE.RingGeometry | null = null;
let sharedPlayerRingGeo: THREE.RingGeometry | null = null;
let sharedRoleGemGeo: THREE.OctahedronGeometry | null = null;
let sharedFlagPoleGeo: THREE.CylinderGeometry | null = null;
let sharedFlagClothGeo: THREE.BoxGeometry | null = null;
let sharedAuraGeo: THREE.SphereGeometry | null = null;
let sharedJointGeo: THREE.SphereGeometry | null = null;
let sharedFlameGeo: THREE.ConeGeometry | null = null;
let sharedWaveRingGeo: THREE.TorusGeometry | null = null;
let sharedFlowerPetalGeo: THREE.OctahedronGeometry | null = null;
let sharedFlagPoleMat: THREE.MeshStandardMaterial | null = null;
let sharedJointMat: THREE.MeshStandardMaterial | null = null;

function getSharedGeos() {
  if (!sharedShadowGeo) sharedShadowGeo = new THREE.CircleGeometry(0.64, 18);
  if (!sharedTeamRingGeo) sharedTeamRingGeo = new THREE.RingGeometry(0.62, 0.78, 22);
  if (!sharedPlayerRingGeo) sharedPlayerRingGeo = new THREE.RingGeometry(0.84, 0.98, 24);
  if (!sharedRoleGemGeo) sharedRoleGemGeo = new THREE.OctahedronGeometry(0.34, 0);
  if (!sharedFlagPoleGeo) sharedFlagPoleGeo = new THREE.CylinderGeometry(0.055, 0.055, 1.8, 6);
  if (!sharedFlagClothGeo) sharedFlagClothGeo = new THREE.BoxGeometry(1.05, 0.58, 0.06);
  if (!sharedAuraGeo) sharedAuraGeo = new THREE.SphereGeometry(0.95, 14, 14);
  if (!sharedJointGeo) sharedJointGeo = new THREE.SphereGeometry(0.24, 10, 8);
  if (!sharedFlameGeo) sharedFlameGeo = new THREE.ConeGeometry(0.22, 0.72, 5);
  if (!sharedWaveRingGeo) sharedWaveRingGeo = new THREE.TorusGeometry(1.05, 0.1, 6, 20);
  if (!sharedFlowerPetalGeo) sharedFlowerPetalGeo = new THREE.OctahedronGeometry(0.26, 0);
  if (!sharedFlagPoleMat) {
    sharedFlagPoleMat = new THREE.MeshStandardMaterial({ color: '#facc15', metalness: 0.88, roughness: 0.18 });
  }
  if (!sharedJointMat) {
    sharedJointMat = new THREE.MeshStandardMaterial({
      color: '#1e293b',
      metalness: 0.72,
      roughness: 0.25,
      emissive: new THREE.Color('#38bdf8'),
      emissiveIntensity: 0.35,
    });
  }
  return {
    shadowGeo: sharedShadowGeo,
    teamRingGeo: sharedTeamRingGeo,
    playerRingGeo: sharedPlayerRingGeo,
    roleGemGeo: sharedRoleGemGeo,
    flagPoleGeo: sharedFlagPoleGeo,
    flagClothGeo: sharedFlagClothGeo,
    auraGeo: sharedAuraGeo,
    jointGeo: sharedJointGeo,
    flameGeo: sharedFlameGeo,
    waveRingGeo: sharedWaveRingGeo,
    flowerPetalGeo: sharedFlowerPetalGeo,
    flagPoleMat: sharedFlagPoleMat,
    jointMat: sharedJointMat,
  };
}

/**
 * Pooled crisp 2-line team-colored overhead label sprite for Battle Bear Flag:
 *   Line 1: T# Role  (e.g. "T1 Flag", "T3 Fire")
 *   Line 2: #_ • Name of bear
 */
function getOverheadLabelMaterial(topLine: string, bottomLine: string, teamColor: string): THREE.SpriteMaterial {
  const key = `${topLine}|${bottomLine}|${teamColor}`;
  const existing = overheadLabelMatCache.get(key);
  if (existing) return existing;

  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 144;
  const ctx = canvas.getContext('2d')!;

  // Sleek dark translucent pill bordered in team color
  ctx.fillStyle = 'rgba(9, 13, 28, 0.82)';
  ctx.beginPath();
  ctx.roundRect(12, 10, 488, 124, 28);
  ctx.fill();

  ctx.strokeStyle = teamColor;
  ctx.lineWidth = 6;
  ctx.stroke();

  // Line 1: T# Role (bold, team color)
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '900 44px "Space Grotesk", sans-serif';
  ctx.fillStyle = teamColor;
  ctx.fillText(topLine, 256, 48);

  // Line 2: #_ • Name (crisp readable sub-label in team tint)
  const trimmedBottom = bottomLine.length > 34 ? bottomLine.slice(0, 33) + '…' : bottomLine;
  ctx.font = '700 28px "Plus Jakarta Sans", sans-serif';
  ctx.fillStyle = '#f8fafc';
  ctx.fillText(trimmedBottom, 256, 100);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;

  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  overheadLabelMatCache.set(key, mat);
  return mat;
}

function getSharedMetalBump(): THREE.CanvasTexture {
  if (!sharedMetalBump) sharedMetalBump = createHammeredMetalBump();
  return sharedMetalBump;
}

function getSharedGemBump(): THREE.CanvasTexture {
  if (!sharedGemBump) sharedGemBump = createGemstoneBump();
  return sharedGemBump;
}

function getSharedWoodBump(): THREE.CanvasTexture {
  if (!sharedWoodBump) sharedWoodBump = createWoodBump();
  return sharedWoodBump;
}

function getSharedWoodTex(): THREE.CanvasTexture {
  if (!sharedWoodTex) sharedWoodTex = createWoodTexture();
  return sharedWoodTex;
}

function getSharedNebulaTex(): THREE.CanvasTexture {
  if (!sharedNebulaTex) sharedNebulaTex = createNebulaTexture();
  return sharedNebulaTex;
}

function getSharedWatercolorTex(primary: string, accent: string): THREE.CanvasTexture {
  const key = `${primary}|${accent}`;
  let tex = watercolorCache.get(key);
  if (!tex) {
    tex = createWatercolorTexture(primary, accent);
    watercolorCache.set(key, tex);
  }
  return tex;
}

/**
 * Watertight unit cube (side = 1) with minimal slightly-rounded material corners/edges (3.2%)
 * and 100% uncropped full bear art filling the ENTIRE flat face flush on all 6 sides (300 tris total).
 */
export function getUnitFramedRoundedCubeGeometry(): THREE.BufferGeometry {
  if (sharedUnitFramedCubeGeo) return sharedUnitFramedCubeGeo;

  const half = 0.5;
  const r = CORNER_RADIUS_RATIO;
  const inner = half - r;
  const edgeLimit = inner + r * Math.SQRT1_2;

  const stops = [-half, -(inner + r * 0.5), -inner, inner, inner + r * 0.5, half];
  const n = stops.length - 1;

  type Vec3 = [number, number, number];
  const faces: Array<{ right: Vec3; up: Vec3; normal: Vec3 }> = [
    { right: [1, 0, 0], up: [0, 1, 0], normal: [0, 0, 1] },
    { right: [-1, 0, 0], up: [0, 1, 0], normal: [0, 0, -1] },
    { right: [0, 0, -1], up: [0, 1, 0], normal: [1, 0, 0] },
    { right: [0, 0, 1], up: [0, 1, 0], normal: [-1, 0, 0] },
    { right: [1, 0, 0], up: [0, 0, -1], normal: [0, 1, 0] },
    { right: [1, 0, 0], up: [0, 0, 1], normal: [0, -1, 0] },
  ];

  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const borderIndices: number[] = [];
  const portraitIndices: number[] = [];

  const pushVert = (px: number, py: number, pz: number, nx: number, ny: number, nz: number, u: number, v: number) => {
    const idx = positions.length / 3;
    positions.push(px, py, pz);
    normals.push(nx, ny, nz);
    uvs.push(u, v);
    return idx;
  };

  const toWorld = (face: { right: Vec3; up: Vec3; normal: Vec3 }, a: number, b: number, d: number): Vec3 => [
    face.right[0] * a + face.up[0] * b + face.normal[0] * d,
    face.right[1] * a + face.up[1] * b + face.normal[1] * d,
    face.right[2] * a + face.up[2] * b + face.normal[2] * d,
  ];

  const projectRounded = (w: Vec3): { pos: Vec3; norm: Vec3 } => {
    const cx = Math.max(-inner, Math.min(inner, w[0]));
    const cy = Math.max(-inner, Math.min(inner, w[1]));
    const cz = Math.max(-inner, Math.min(inner, w[2]));
    const dx = w[0] - cx;
    const dy = w[1] - cy;
    const dz = w[2] - cz;
    const len = Math.hypot(dx, dy, dz) || 1;
    const nx = dx / len;
    const ny = dy / len;
    const nz = dz / len;
    return {
      pos: [cx + nx * r, cy + ny * r, cz + nz * r],
      norm: [nx, ny, nz],
    };
  };

  const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

  for (const face of faces) {
    const gridIdx: number[][] = [];
    for (let iy = 0; iy <= n; iy++) {
      const row: number[] = [];
      for (let ix = 0; ix <= n; ix++) {
        const w = toWorld(face, stops[ix], stops[iy], half);
        const { pos, norm } = projectRounded(w);
        const projA = pos[0] * face.right[0] + pos[1] * face.right[1] + pos[2] * face.right[2];
        const projB = pos[0] * face.up[0] + pos[1] * face.up[1] + pos[2] * face.up[2];
        const u = clamp01(0.5 + projA / (2 * edgeLimit));
        const v = clamp01(0.5 + projB / (2 * edgeLimit));
        row.push(pushVert(pos[0], pos[1], pos[2], norm[0], norm[1], norm[2], u, v));
      }
      gridIdx.push(row);
    }

    for (let iy = 0; iy < n; iy++) {
      for (let ix = 0; ix < n; ix++) {
        if (ix === 2 && iy === 2) continue;
        const v00 = gridIdx[iy][ix];
        const v10 = gridIdx[iy][ix + 1];
        const v11 = gridIdx[iy + 1][ix + 1];
        const v01 = gridIdx[iy + 1][ix];
        borderIndices.push(v00, v10, v11, v00, v11, v01);
      }
    }

    const p00 = toWorld(face, -inner, -inner, half);
    const p10 = toWorld(face, inner, -inner, half);
    const p11 = toWorld(face, inner, inner, half);
    const p01 = toWorld(face, -inner, inner, half);
    const q0 = pushVert(p00[0], p00[1], p00[2], face.normal[0], face.normal[1], face.normal[2], 0, 0);
    const q1 = pushVert(p10[0], p10[1], p10[2], face.normal[0], face.normal[1], face.normal[2], 1, 0);
    const q2 = pushVert(p11[0], p11[1], p11[2], face.normal[0], face.normal[1], face.normal[2], 1, 1);
    const q3 = pushVert(p01[0], p01[1], p01[2], face.normal[0], face.normal[1], face.normal[2], 0, 1);
    portraitIndices.push(q0, q1, q2, q0, q2, q3);
  }

  const allIndices = [...borderIndices, ...portraitIndices];
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(allIndices);
  geo.clearGroups();
  geo.addGroup(0, borderIndices.length, 0);
  geo.addGroup(borderIndices.length, portraitIndices.length, 1);
  geo.computeBoundingSphere();

  sharedUnitFramedCubeGeo = geo;
  return geo;
}

function getPooledBorderMaterial(
  materialMode: CubeMaterial,
  primary: string,
  accent: string,
  glow: string,
  teamColor?: string
): THREE.Material {
  const effectiveColor = materialMode === 'auto' ? teamColor || accent : primary;
  const key = `${materialMode}|${effectiveColor}|${accent}|${glow}`;
  const existing = borderMaterialCache.get(key);
  if (existing) return existing;

  const metalBump = getSharedMetalBump();
  let mat: THREE.Material;

  switch (materialMode) {
    case 'gold':
      mat = new THREE.MeshPhysicalMaterial({
        color: '#fbbf24',
        metalness: 0.96,
        roughness: 0.14,
        clearcoat: 0.65,
        clearcoatRoughness: 0.12,
        envMapIntensity: 1.5,
        bumpMap: metalBump,
        bumpScale: 0.024,
        emissive: new THREE.Color('#92400e'),
        emissiveIntensity: 0.22,
      });
      break;
    case 'silver':
      mat = new THREE.MeshPhysicalMaterial({
        color: '#f8fafc',
        metalness: 0.98,
        roughness: 0.11,
        clearcoat: 0.72,
        clearcoatRoughness: 0.08,
        envMapIntensity: 1.6,
        bumpMap: metalBump,
        bumpScale: 0.018,
        emissive: new THREE.Color('#475569'),
        emissiveIntensity: 0.14,
      });
      break;
    case 'gemstone':
      mat = new THREE.MeshPhysicalMaterial({
        color: accent,
        metalness: 0.24,
        roughness: 0.04,
        clearcoat: 1.0,
        clearcoatRoughness: 0.04,
        iridescence: 0.85,
        iridescenceIOR: 1.45,
        envMapIntensity: 1.65,
        bumpMap: getSharedGemBump(),
        bumpScale: 0.03,
        transparent: true,
        opacity: 0.9,
        emissive: new THREE.Color(glow),
        emissiveIntensity: 0.65,
      });
      break;
    case 'nebula':
      mat = new THREE.MeshPhysicalMaterial({
        map: getSharedNebulaTex(),
        color: '#ffffff',
        metalness: 0.28,
        roughness: 0.18,
        clearcoat: 0.85,
        clearcoatRoughness: 0.1,
        iridescence: 0.68,
        envMapIntensity: 1.4,
        emissive: new THREE.Color('#7c3aed'),
        emissiveIntensity: 0.56,
      });
      break;
    case 'watercolor':
      mat = new THREE.MeshStandardMaterial({
        map: getSharedWatercolorTex(primary, accent),
        color: '#ffffff',
        metalness: 0.02,
        roughness: 0.88,
      });
      break;
    case 'wood':
      mat = new THREE.MeshStandardMaterial({
        map: getSharedWoodTex(),
        bumpMap: getSharedWoodBump(),
        bumpScale: 0.026,
        color: '#e5b176',
        metalness: 0.04,
        roughness: 0.78,
      });
      break;
    case 'water':
      mat = new THREE.MeshPhysicalMaterial({
        color: '#38bdf8',
        metalness: 0.08,
        roughness: 0.04,
        clearcoat: 1.0,
        clearcoatRoughness: 0.03,
        envMapIntensity: 1.65,
        transparent: true,
        opacity: 0.86,
        emissive: new THREE.Color('#0284c7'),
        emissiveIntensity: 0.34,
      });
      break;
    case 'elemental':
      mat = new THREE.MeshPhysicalMaterial({
        color: accent,
        metalness: 0.22,
        roughness: 0.2,
        clearcoat: 0.55,
        emissive: new THREE.Color(glow),
        emissiveIntensity: 0.75,
      });
      break;
    case 'metal':
      mat = new THREE.MeshStandardMaterial({
        color: '#cbd5e1',
        metalness: 0.9,
        roughness: 0.2,
        envMapIntensity: 1.35,
        bumpMap: metalBump,
        bumpScale: 0.024,
      });
      break;
    case 'gloss':
      mat = new THREE.MeshPhysicalMaterial({
        color: accent,
        metalness: 0.16,
        roughness: 0.06,
        clearcoat: 1.0,
        clearcoatRoughness: 0.05,
        envMapIntensity: 1.45,
      });
      break;
    case 'matte':
      mat = new THREE.MeshStandardMaterial({
        color: primary,
        metalness: 0.02,
        roughness: 0.92,
      });
      break;
    default:
      mat = new THREE.MeshStandardMaterial({
        color: teamColor || accent,
        metalness: 0.2,
        roughness: 0.34,
        envMapIntensity: 1.2,
        emissive: new THREE.Color(teamColor || primary),
        emissiveIntensity: 0.14,
      });
      break;
  }

  borderMaterialCache.set(key, mat);
  return mat;
}

function getPooledPortraitMaterial(
  imageUrl: string,
  faceTexture: THREE.Texture | null,
  fallbackPrimary: string,
  isAnimated: boolean,
  glow: string
): THREE.MeshStandardMaterial {
  const key = `${faceTexture ? imageUrl : `fallback:${fallbackPrimary}`}|${isAnimated ? glow : '0'}`;
  const existing = portraitMaterialCache.get(key);
  if (existing) return existing;

  const mat = new THREE.MeshStandardMaterial({
    map: faceTexture || undefined,
    color: faceTexture ? '#ffffff' : fallbackPrimary,
    roughness: 0.28,
    metalness: 0.04,
    envMapIntensity: 0.92,
    emissive: isAnimated ? new THREE.Color(glow) : new THREE.Color('#000000'),
    emissiveIntensity: isAnimated ? 0.22 : 0,
  });

  portraitMaterialCache.set(key, mat);
  return mat;
}

function loadBearTexture(imageUrl: string): Promise<THREE.Texture | null> {
  if (!imageUrl) return Promise.resolve(null);
  if (resolvedTextureCache.has(imageUrl)) {
    return Promise.resolve(resolvedTextureCache.get(imageUrl) ?? null);
  }
  const existing = textureCache.get(imageUrl);
  if (existing) return existing;

  const promise = new Promise<THREE.Texture | null>((resolve) => {
    const loader = new THREE.TextureLoader();
    loader.setCrossOrigin('anonymous');
    loader.load(
      imageUrl,
      (tex) => {
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = 4;
        resolvedTextureCache.set(imageUrl, tex);
        resolve(tex);
      },
      undefined,
      () => {
        resolvedTextureCache.set(imageUrl, null);
        resolve(null);
      }
    );
  });

  textureCache.set(imageUrl, promise);
  return promise;
}

const CARDINAL_AXES = [
  new THREE.Vector3(1, 0, 0),
  new THREE.Vector3(-1, 0, 0),
  new THREE.Vector3(0, 1, 0),
  new THREE.Vector3(0, -1, 0),
  new THREE.Vector3(0, 0, 1),
  new THREE.Vector3(0, 0, -1),
];

function nearestCardinal(v: THREE.Vector3, out: THREE.Vector3, exclude?: THREE.Vector3) {
  let bestDot = -Infinity;
  let bestIdx = 0;
  for (let i = 0; i < CARDINAL_AXES.length; i++) {
    const c = CARDINAL_AXES[i];
    if (exclude && Math.abs(c.dot(exclude)) > 0.5) continue;
    const d = v.dot(c);
    if (d > bestDot) {
      bestDot = d;
      bestIdx = i;
    }
  }
  out.copy(CARDINAL_AXES[bestIdx]);
}

const BearCubeMesh = memo(function BearCubeMesh({
  imageUrl,
  materialMode,
  palette,
  teamColor,
  isAnimated,
  size,
  castShadow,
}: {
  imageUrl: string;
  materialMode: CubeMaterial;
  palette: BearPalette;
  teamColor?: string;
  isAnimated: boolean;
  size: number;
  castShadow: boolean;
}) {
  const [faceTexture, setFaceTexture] = useState<THREE.Texture | null>(
    () => resolvedTextureCache.get(imageUrl) ?? null
  );
  const glowRef = useRef<THREE.Mesh>(null);
  const framedCubeGeo = useMemo(() => getUnitFramedRoundedCubeGeometry(), []);
  const sharedGeos = useMemo(() => getSharedGeos(), []);

  useEffect(() => {
    if (resolvedTextureCache.has(imageUrl)) {
      setFaceTexture(resolvedTextureCache.get(imageUrl) ?? null);
      return;
    }
    let active = true;
    loadBearTexture(imageUrl).then((tex) => {
      if (active) setFaceTexture(tex);
    });
    return () => {
      active = false;
    };
  }, [imageUrl]);

  const materials = useMemo(() => {
    const borderMat = getPooledBorderMaterial(materialMode, palette.primary, palette.accent, palette.glow, teamColor);
    const portraitMat = getPooledPortraitMaterial(imageUrl, faceTexture, palette.primary, isAnimated, palette.glow);
    return [borderMat, portraitMat];
  }, [imageUrl, faceTexture, materialMode, palette.primary, palette.accent, palette.glow, teamColor, isAnimated]);

  useFrame((state) => {
    if (glowRef.current) {
      const s = (1 + Math.sin(state.clock.elapsedTime * 4.5) * 0.08) * size;
      glowRef.current.scale.set(s, s, s);
    }
  });

  return (
    <>
      <mesh
        geometry={framedCubeGeo}
        material={materials}
        scale={[size, size, size]}
        castShadow={castShadow}
        receiveShadow={castShadow}
      />
      {isAnimated && (
        <mesh ref={glowRef} geometry={sharedGeos.auraGeo} scale={[size, size, size]}>
          <meshBasicMaterial color={palette.glow} transparent opacity={0.22} depthWrite={false} />
        </mesh>
      )}
    </>
  );
});

const SkeletonNodeRenderer = memo(function SkeletonNodeRenderer({
  node,
  cubeSize,
  palette,
  teamColor,
  castShadow,
  jointRefs,
}: {
  node: SkeletonTreeNode;
  cubeSize: number;
  palette: BearPalette;
  teamColor?: string;
  castShadow: boolean;
  jointRefs: React.MutableRefObject<Record<string, THREE.Group | null>>;
}) {
  const sharedGeos = useMemo(() => getSharedGeos(), []);
  const [dx, dy, dz] = node.dirFromParent;
  const isCore = node.depth === 0;
  const halfStep = cubeSize * 0.5;
  const pivotPos: [number, number, number] = isCore ? [0, 0, 0] : [dx * halfStep, dy * halfStep, dz * halfStep];
  const centerOffset: [number, number, number] = isCore ? [0, 0, 0] : [dx * halfStep, dy * halfStep, dz * halfStep];

  return (
    <group
      position={pivotPos}
      ref={(el) => {
        jointRefs.current[node.block.id] = el;
      }}
    >
      {!isCore && (
        <mesh
          geometry={sharedGeos.jointGeo}
          material={sharedGeos.jointMat}
          scale={[cubeSize * 0.52, cubeSize * 0.52, cubeSize * 0.52]}
        />
      )}

      <group position={centerOffset}>
        <BearCubeMesh
          imageUrl={node.block.bear.imageUrl}
          materialMode={node.block.material}
          palette={palette}
          teamColor={isCore ? teamColor : undefined}
          isAnimated={node.block.bear.isAnimated}
          size={cubeSize}
          castShadow={castShadow && (isCore || node.depth === 1)}
        />
        {node.children.map((child) => (
          <SkeletonNodeRenderer
            key={child.block.id}
            node={child}
            cubeSize={cubeSize}
            palette={palette}
            teamColor={teamColor}
            castShadow={castShadow}
            jointRefs={jointRefs}
          />
        ))}
      </group>
    </group>
  );
});

export interface AutoHopConfig {
  period: number;
  phase: number;
  height: number;
  duration?: number;
}

export interface RoleVfxState {
  active: boolean; // e.g. Fire sprinting, Flora rooted, Wind gust/pivot
  spin: number;    // Wind Cyclone Pivot spin intensity
}

interface BearCharacterProps {
  imageUrl: string;
  palette: BearPalette;
  materialMode?: CubeMaterial;
  scale?: number;
  isAnimated?: boolean;
  isLegacy?: boolean;
  teamColor?: string;
  roleColor?: string;
  /** Elemental role for BBF role animations (fire flames, water waves, flora flowers, wind cyclone). */
  bbfRole?: BbfRole;
  /** Overhead team-colored label: Line 1 = "T# Role", Line 2 = "#_ • Name". */
  overheadLabel?: { top: string; bottom: string; color: string };
  isFlagBear?: boolean;
  isPlayer?: boolean;
  castShadow?: boolean;
  bodyBlocks?: CubivoreBlock[];
  airHeightRef?: React.MutableRefObject<number>;
  isDashingRef?: React.MutableRefObject<boolean>;
  dynamicScaleRef?: React.MutableRefObject<number>;
  invulnRef?: React.MutableRefObject<boolean>;
  roleVfxRef?: React.MutableRefObject<RoleVfxState>;
  autoHop?: AutoHopConfig;
}

export const BearCharacter = memo(function BearCharacter({
  imageUrl,
  palette,
  materialMode = 'auto',
  scale = 1,
  isAnimated = false,
  teamColor,
  roleColor,
  bbfRole,
  overheadLabel,
  isFlagBear = false,
  isPlayer = false,
  castShadow = true,
  bodyBlocks,
  airHeightRef,
  isDashingRef,
  dynamicScaleRef,
  invulnRef,
  roleVfxRef,
  autoHop,
}: BearCharacterProps) {
  const rootRef = useRef<THREE.Group>(null);
  const jumpLiftRef = useRef<THREE.Group>(null);
  const soloCubeRef = useRef<THREE.Group>(null);
  const creatureRootRef = useRef<THREE.Group>(null);
  const jointRefs = useRef<Record<string, THREE.Group | null>>({});
  const shadowRef = useRef<THREE.Mesh>(null);
  const badgeRef = useRef<THREE.Group>(null);
  const flagBannerRef = useRef<THREE.Mesh>(null);
  const vfxGroupRef = useRef<THREE.Group>(null);
  const labelSpriteRef = useRef<THREE.Sprite>(null);

  const blockCount = bodyBlocks?.length ?? 1;
  const isMulti = blockCount > 1;
  const skel = useMemo(() => (bodyBlocks && bodyBlocks.length > 0 ? analyzeSkeleton(bodyBlocks) : null), [bodyBlocks]);
  const gait = useMemo(() => (bodyBlocks ? getCubivoreGait(bodyBlocks) : null), [bodyBlocks]);

  const baseCubeSize = !isMulti ? 2.2 : blockCount <= 4 ? 1.85 : blockCount <= 7 ? 1.65 : 1.5;
  const cubeSize = baseCubeSize * scale;

  const baseCoreY = skel && isMulti ? (-skel.minGy + 0.5) * cubeSize : cubeSize * 0.5;
  const maxSpanXZ = skel && isMulti ? Math.max(skel.spanX, skel.spanZ) : 1;
  const footprintScale = isMulti ? cubeSize * (0.95 + maxSpanXZ * 0.34) : cubeSize;
  const topBlocksAboveGround = skel && isMulti ? skel.maxGy - skel.minGy + 1 : 1;
  const badgeBaseY = cubeSize * (topBlocksAboveGround + 0.58);

  const sharedGeos = useMemo(() => getSharedGeos(), []);
  const labelMat = useMemo(
    () =>
      overheadLabel
        ? getOverheadLabelMaterial(overheadLabel.top, overheadLabel.bottom, overheadLabel.color)
        : null,
    [overheadLabel?.top, overheadLabel?.bottom, overheadLabel?.color]
  );

  const initializedRef = useRef(false);
  const prevXRef = useRef(0);
  const prevZRef = useRef(0);
  const rollQuat = useRef(new THREE.Quaternion());
  const yawRef = useRef(0);
  const stridePhaseRef = useRef(0);
  const moveBlendRef = useRef(0);
  const prevAirRef = useRef(0);
  const squashYRef = useRef(1);

  const scratch = useMemo(
    () => ({
      axis: new THREE.Vector3(),
      deltaQuat: new THREE.Quaternion(),
      rotMat: new THREE.Matrix4(),
      targetMat: new THREE.Matrix4(),
      targetQuat: new THREE.Quaternion(),
      bx: new THREE.Vector3(),
      by: new THREE.Vector3(),
      bz: new THREE.Vector3(),
      sx: new THREE.Vector3(),
      sy: new THREE.Vector3(),
      sz: new THREE.Vector3(),
    }),
    []
  );

  useFrame((state, rawDelta) => {
    const delta = Math.min(rawDelta, 0.05);
    const t = state.clock.elapsedTime;

    let airHeight = airHeightRef ? Math.max(0, airHeightRef.current) : 0;
    if (!airHeightRef && autoHop) {
      const dur = autoHop.duration ?? 0.62;
      const cycle = (((t + autoHop.phase) % autoHop.period) + autoHop.period) % autoHop.period;
      if (cycle < dur) {
        const u = cycle / dur;
        airHeight = 4 * autoHop.height * u * (1 - u);
      }
    }

    // Wind Bear theatrical Cyclone Pivot hop
    const windSpin = roleVfxRef?.current?.spin ?? 0;
    const pivotHop = bbfRole === 'wind' && windSpin > 0 ? Math.sin((windSpin / 0.55) * Math.PI) * 0.85 : 0;
    // Water Bear gentle ocean-wave bobbing crest
    const waveBob = bbfRole === 'water' ? Math.max(0, Math.sin(t * 3.1)) * 0.42 : 0;
    const totalLift = airHeight + pivotHop + waveBob;

    const prevAir = prevAirRef.current;
    if (prevAir <= 0.04 && airHeight > 0.04) {
      squashYRef.current = 1.18;
    } else if (prevAir > 0.08 && airHeight <= 0.04) {
      squashYRef.current = 0.82;
    }
    prevAirRef.current = airHeight;
    squashYRef.current = THREE.MathUtils.lerp(squashYRef.current, 1, Math.min(1, delta * 12));

    const parent = rootRef.current?.parent;
    if (parent && jumpLiftRef.current) {
      const currX = parent.position.x;
      const currZ = parent.position.z;

      if (!initializedRef.current) {
        prevXRef.current = currX;
        prevZRef.current = currZ;
        initializedRef.current = true;
      }

      const dx = currX - prevXRef.current;
      const dz = currZ - prevZRef.current;
      const dist = Math.hypot(dx, dz);
      prevXRef.current = currX;
      prevZRef.current = currZ;

      const sy = squashYRef.current;
      const sxz = 1 / Math.sqrt(sy);
      jumpLiftRef.current.position.y = totalLift;
      jumpLiftRef.current.scale.set(sxz, sy, sxz);

      if (!isMulti && soloCubeRef.current) {
        if (dist > 0.0005 && dist < 16) {
          scratch.axis.set(dz, 0, -dx).normalize();
          const airBoost = airHeight > 0.12 ? 1.38 : 1.0;
          const dAngle = (dist / cubeSize) * (Math.PI * 0.5) * airBoost;
          scratch.deltaQuat.setFromAxisAngle(scratch.axis, dAngle);
          rollQuat.current.premultiply(scratch.deltaQuat).normalize();
        } else if (dist <= 0.0005 && airHeight <= 0.04) {
          scratch.rotMat.makeRotationFromQuaternion(rollQuat.current);
          scratch.rotMat.extractBasis(scratch.bx, scratch.by, scratch.bz);
          nearestCardinal(scratch.bx, scratch.sx);
          nearestCardinal(scratch.by, scratch.sy, scratch.sx);
          scratch.sz.crossVectors(scratch.sx, scratch.sy);
          scratch.targetMat.makeBasis(scratch.sx, scratch.sy, scratch.sz);
          scratch.targetQuat.setFromRotationMatrix(scratch.targetMat);
          rollQuat.current.slerp(scratch.targetQuat, Math.min(1, delta * 8));
        }

        // Wind Cyclone Pivot theatrical Y spin
        if (bbfRole === 'wind' && windSpin > 0) {
          scratch.axis.set(0, 1, 0);
          scratch.deltaQuat.setFromAxisAngle(scratch.axis, delta * 15);
          rollQuat.current.premultiply(scratch.deltaQuat).normalize();
        }

        scratch.rotMat.makeRotationFromQuaternion(rollQuat.current);
        const e = scratch.rotMat.elements;
        const half = cubeSize * 0.5;
        const cornerR = cubeSize * CORNER_RADIUS_RATIO;
        const innerHalf = half - cornerR;
        const liftY = innerHalf * (Math.abs(e[1]) + Math.abs(e[5]) + Math.abs(e[9])) + cornerR;

        soloCubeRef.current.position.y = liftY;
        soloCubeRef.current.quaternion.copy(rollQuat.current);
      } else if (isMulti && skel && creatureRootRef.current) {
        const moving = dist > 0.001 && dist < 16;
        if (moving) {
          const targetYaw = Math.atan2(dx, dz);
          let diff = targetYaw - yawRef.current;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          yawRef.current += diff * Math.min(1, delta * 14);
          stridePhaseRef.current += dist * (2.6 / cubeSize);
        }
        moveBlendRef.current = THREE.MathUtils.lerp(moveBlendRef.current, moving ? 1 : 0, Math.min(1, delta * 10));

        const mb = moveBlendRef.current;
        const phase = stridePhaseRef.current;
        const s = Math.sin(phase);
        const c = Math.cos(phase);
        const airborne = airHeight > 0.14;
        const dashing = Boolean(isDashingRef?.current && moving);
        const gaitId = gait?.id ?? 'loper';
        const S = cubeSize;

        const bounceAmp =
          gaitId === 'serpent' ? 0.1 : gaitId === 'totem' ? 0.34 : gaitId === 'winged' ? 0.2 : 0.24;
        const strideBounce = Math.abs(s) * bounceAmp * S * mb;
        const airPitch = airborne ? (gaitId === 'winged' ? -0.14 : -0.2) : dashing ? 0.16 : 0;
        const serpentWeave = gaitId === 'serpent' ? s * 0.18 * mb : 0;
        const bodyRoll =
          gaitId === 'totem' ? s * 0.22 * mb : gaitId === 'walker' ? s * 0.08 * mb : s * 0.12 * mb;
        const bodyPitch =
          airPitch + (gaitId === 'loper' ? c * 0.2 * mb : Math.cos(phase * 2) * 0.08 * mb);

        creatureRootRef.current.position.y = baseCoreY + strideBounce + Math.sin(t * 2.8) * 0.035 * S;
        creatureRootRef.current.rotation.set(bodyPitch, yawRef.current + serpentWeave, bodyRoll);

        const nodes = skel.nodes;
        for (let i = 0; i < nodes.length; i++) {
          const node = nodes[i];
          const grp = jointRefs.current[node.block.id];
          if (!grp) continue;

          const [gx, , gz] = node.block.coord;
          const depth = node.depth;
          const sideSign = gx === 0 ? (i % 2 === 0 ? 1 : -1) : Math.sign(gx);

          if (node.role === 'core') {
            grp.rotation.set(Math.sin(t * 2.6) * 0.03, 0, Math.cos(t * 2.1) * 0.025);
          } else if (node.role === 'leg') {
            const legPhase = phase + (sideSign > 0 ? 0 : Math.PI) + gz * 1.15 + depth * 0.5;
            const swingX = airborne
              ? -0.42 - depth * 0.08
              : Math.sin(legPhase) * (0.48 + (depth > 1 ? 0.14 : 0)) * mb;
            const splayZ = sideSign * (airborne ? 0.18 : Math.max(0, Math.cos(legPhase)) * 0.14 * mb);
            const idleShift = Math.sin(t * 2.2 + gx + gz) * 0.035;
            grp.rotation.set(swingX + idleShift, 0, splayZ);
          } else if (node.role === 'wing') {
            const flapSpeed = airborne ? 9.5 : 4.2 + mb * 3.8;
            const flapWave = Math.sin(t * flapSpeed - depth * 0.72 + phase * 0.35);
            const flapAmp = airborne ? 0.52 : 0.2 + mb * 0.24;
            const rotZ = sideSign * (flapWave * flapAmp + (airborne ? 0.22 : 0.05));
            const sweepY = -sideSign * (Math.cos(t * flapSpeed - depth * 0.72) * 0.16 * (0.35 + mb));
            grp.rotation.set(airborne ? -0.1 : 0, sweepY, rotZ);
          } else if (node.role === 'tail') {
            const lag = depth * 0.78;
            const wagY =
              Math.sin(phase * 1.12 - lag) * (0.36 + depth * 0.06) * mb +
              Math.sin(t * 2.6 - lag) * 0.1;
            const kickX = Math.cos(phase - lag) * 0.18 * mb + (airborne ? 0.18 : 0);
            grp.rotation.set(kickX, wagY, 0);
          } else if (node.role === 'neck') {
            const lag = depth * 0.45;
            const chompX = dashing ? 0.36 : 0;
            const nodX = Math.cos(phase - lag) * 0.16 * mb + Math.sin(t * 2.4 - lag) * 0.05 + chompX;
            const lookY = Math.sin(t * 1.7 + depth) * 0.09 * (1 - mb * 0.6);
            grp.rotation.set(nodX, lookY, 0);
          } else {
            const lag = depth * 0.62;
            const swayZ =
              Math.sin(phase - lag) * (0.2 + depth * 0.04) * mb + Math.sin(t * 2.1 - lag) * 0.06;
            const bobX = -Math.abs(Math.sin(phase - lag)) * 0.1 * mb + (dashing ? 0.14 : 0);
            grp.rotation.set(bobX, 0, swayZ);
          }
        }
      }
    }

    // Animate elemental role VFX (Fire embers, Water wave crests, Flora blooming flowers, Wind cyclone)
    if (vfxGroupRef.current && bbfRole && bbfRole !== 'flag') {
      const active = Boolean(roleVfxRef?.current?.active);
      if (bbfRole === 'fire') {
        vfxGroupRef.current.rotation.y = t * (active ? 6.5 : 2.2);
        const fs = active ? 1.15 + Math.sin(t * 14) * 0.15 : 0.72;
        vfxGroupRef.current.scale.set(fs, fs, fs);
      } else if (bbfRole === 'water') {
        vfxGroupRef.current.rotation.y = -t * 2.4;
        const ws = 0.92 + Math.sin(t * 3.1) * 0.24;
        vfxGroupRef.current.position.y = 0.45 + Math.sin(t * 3.1) * 0.32;
        vfxGroupRef.current.scale.set(ws, 0.85, ws);
      } else if (bbfRole === 'flora') {
        vfxGroupRef.current.rotation.y = t * (active ? 2.6 : 1.1);
        const bloom = active ? 1.65 + Math.sin(t * 5) * 0.12 : 0.95 + Math.sin(t * 2.2) * 0.08;
        vfxGroupRef.current.scale.set(bloom, 1, bloom);
      } else if (bbfRole === 'wind') {
        const spinBoost = windSpin > 0 ? 14 : active ? 9 : 4.2;
        vfxGroupRef.current.rotation.y += delta * spinBoost;
        const gs = active || windSpin > 0 ? 1.32 : 0.95;
        vfxGroupRef.current.scale.set(gs, gs, gs);
      }
    }

    if (rootRef.current && dynamicScaleRef) {
      const targetS = Math.max(0.4, Math.min(2.2, dynamicScaleRef.current));
      const curS = THREE.MathUtils.lerp(rootRef.current.scale.x, targetS, Math.min(1, delta * 9));
      rootRef.current.scale.set(curS, curS, curS);
    }
    if (jumpLiftRef.current && invulnRef) {
      jumpLiftRef.current.visible = invulnRef.current ? Math.floor(t * 14) % 2 === 0 : true;
    }

    if (shadowRef.current) {
      const shadowScale = Math.max(0.45, 1 - totalLift * 0.06) * footprintScale;
      shadowRef.current.scale.set(shadowScale, shadowScale, 1);
      const mat = shadowRef.current.material as THREE.MeshBasicMaterial;
      mat.opacity = Math.max(0.12, 0.36 - totalLift * 0.036);
    }
    if (badgeRef.current) {
      badgeRef.current.position.y = totalLift + badgeBaseY + Math.sin(t * 3.8) * 0.1;
      badgeRef.current.rotation.y = t * 1.8;
    }
    if (labelSpriteRef.current) {
      labelSpriteRef.current.position.y = totalLift + badgeBaseY + (isFlagBear ? 2.2 : 1.35);
    }
    if (flagBannerRef.current) {
      flagBannerRef.current.rotation.y = Math.sin(t * 7.5) * 0.25;
    }
  });

  return (
    <group ref={rootRef}>
      {/* Soft Ground Contact Shadow */}
      <mesh
        ref={shadowRef}
        geometry={sharedGeos.shadowGeo}
        position={[0, 0.06, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        scale={[footprintScale, footprintScale, 1]}
      >
        <meshBasicMaterial color="#020617" transparent opacity={0.36} depthWrite={false} />
      </mesh>

      {/* Elemental Role Animations (Fire flames, Water waves, Flora spreading flowers, Wind gale/cyclone) */}
      {bbfRole && bbfRole !== 'flag' && (
        <group ref={vfxGroupRef} position={[0, 0.35, 0]}>
          {bbfRole === 'fire' && (
            <>
              {[0, 1, 2, 3].map((k) => {
                const a = (k / 4) * Math.PI * 2;
                return (
                  <mesh
                    key={k}
                    geometry={sharedGeos.flameGeo}
                    position={[Math.cos(a) * 1.35, 0.5 + (k % 2) * 0.35, Math.sin(a) * 1.35]}
                  >
                    <meshBasicMaterial color={k % 2 === 0 ? '#f97316' : '#facc15'} transparent opacity={0.78} />
                  </mesh>
                );
              })}
            </>
          )}
          {bbfRole === 'water' && (
            <>
              <mesh geometry={sharedGeos.waveRingGeo} rotation={[Math.PI / 2, 0, 0]} scale={[1.35, 1.35, 1]}>
                <meshBasicMaterial color="#38bdf8" transparent opacity={0.62} />
              </mesh>
              <mesh geometry={sharedGeos.waveRingGeo} position={[0, 0.55, 0]} rotation={[Math.PI / 2.2, 0.3, 0]} scale={[1.05, 1.05, 1]}>
                <meshBasicMaterial color="#bae6fd" transparent opacity={0.48} />
              </mesh>
            </>
          )}
          {bbfRole === 'flora' && (
            <>
              {[0, 1, 2, 3, 4, 5].map((k) => {
                const a = (k / 6) * Math.PI * 2;
                const flowerCols = ['#4ade80', '#f472b6', '#facc15', '#34d399', '#fb7185', '#a3e635'];
                return (
                  <mesh
                    key={k}
                    geometry={sharedGeos.flowerPetalGeo}
                    position={[Math.cos(a) * 1.55, 0.14, Math.sin(a) * 1.55]}
                  >
                    <meshBasicMaterial color={flowerCols[k]} transparent opacity={0.85} />
                  </mesh>
                );
              })}
            </>
          )}
          {bbfRole === 'wind' && (
            <>
              <mesh geometry={sharedGeos.waveRingGeo} position={[0, 0.35, 0]} rotation={[Math.PI / 2, 0.2, 0]} scale={[1.3, 1.3, 1]}>
                <meshBasicMaterial color="#e2e8f0" transparent opacity={0.65} />
              </mesh>
              <mesh geometry={sharedGeos.waveRingGeo} position={[0, 1.05, 0]} rotation={[Math.PI / 2, -0.25, 0]} scale={[1.55, 1.55, 1]}>
                <meshBasicMaterial color="#bae6fd" transparent opacity={0.45} />
              </mesh>
            </>
          )}
        </group>
      )}

      {/* Jumping & Squashing Wrapper */}
      <group ref={jumpLiftRef}>
        {!isMulti || !skel ? (
          <group ref={soloCubeRef} position={[0, cubeSize * 0.5, 0]}>
            <BearCubeMesh
              imageUrl={imageUrl}
              materialMode={materialMode}
              palette={palette}
              teamColor={teamColor}
              isAnimated={isAnimated}
              size={cubeSize}
              castShadow={castShadow}
            />
          </group>
        ) : (
          <group ref={creatureRootRef} position={[0, baseCoreY, 0]}>
            <SkeletonNodeRenderer
              node={skel.root}
              cubeSize={cubeSize}
              palette={palette}
              teamColor={teamColor}
              castShadow={castShadow}
              jointRefs={jointRefs}
            />
          </group>
        )}
      </group>

      {/* Team Ground Ring */}
      {teamColor && (
        <group position={[0, 0.1, 0]}>
          <mesh
            geometry={sharedGeos.teamRingGeo}
            rotation={[-Math.PI / 2, 0, 0]}
            scale={[footprintScale, footprintScale, 1]}
          >
            <meshBasicMaterial color={teamColor} transparent opacity={isPlayer ? 0.95 : 0.72} side={THREE.DoubleSide} />
          </mesh>
          {isPlayer && (
            <mesh
              geometry={sharedGeos.playerRingGeo}
              rotation={[-Math.PI / 2, 0, 0]}
              position={[0, 0.03, 0]}
              scale={[footprintScale, footprintScale, 1]}
            >
              <meshBasicMaterial color="#ffffff" transparent opacity={0.9} side={THREE.DoubleSide} />
            </mesh>
          )}
        </group>
      )}

      {/* Floating Elemental Role / Flag Pole Marker */}
      {roleColor && (
        <group ref={badgeRef} position={[0, badgeBaseY, 0]}>
          {isFlagBear ? (
            <group>
              <mesh geometry={sharedGeos.flagPoleGeo} material={sharedGeos.flagPoleMat} position={[0, 0.7, 0]} />
              <mesh ref={flagBannerRef} geometry={sharedGeos.flagClothGeo} position={[0.52, 1.25, 0]}>
                <meshStandardMaterial color={roleColor} emissive={roleColor} emissiveIntensity={0.65} />
              </mesh>
            </group>
          ) : (
            <mesh geometry={sharedGeos.roleGemGeo}>
              <meshStandardMaterial color={roleColor} emissive={roleColor} emissiveIntensity={0.8} roughness={0.18} />
            </mesh>
          )}
        </group>
      )}

      {/* Overhead Team-Colored 2-Line Label: "T# Role" + "#_ • Name" */}
      {labelMat && (
        <sprite
          ref={labelSpriteRef}
          material={labelMat}
          position={[0, badgeBaseY + (isFlagBear ? 2.2 : 1.35), 0]}
          scale={[5.6, 1.58, 1]}
        />
      )}
    </group>
  );
});
