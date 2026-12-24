import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { BearPalette, CubeMaterial } from '../../types';
import { getCubivoreGait, type CubivoreBlock, type CubivoreSlot } from '../../lib/cubivore';
import {
  createHammeredMetalBump,
  createNebulaTexture,
  createWatercolorTexture,
  createWoodTexture,
} from './ProceduralTextures';

const CORNER_RADIUS_RATIO = 0.032; // Minimal rounded corner/edge border (3.2% of cube side) so bear art fills 100% of each flat face

// Shared singleton caches (high performance across 24–64 bears!)
const textureCache = new Map<string, Promise<THREE.Texture | null>>();
const resolvedTextureCache = new Map<string, THREE.Texture | null>();
const watercolorCache = new Map<string, THREE.CanvasTexture>();
const borderMaterialCache = new Map<string, THREE.MeshStandardMaterial>();
const portraitMaterialCache = new Map<string, THREE.MeshStandardMaterial>();

let sharedMetalBump: THREE.CanvasTexture | null = null;
let sharedWoodTex: THREE.CanvasTexture | null = null;
let sharedNebulaTex: THREE.CanvasTexture | null = null;
let sharedUnitFramedCubeGeo: THREE.BufferGeometry | null = null;

// Shared unit indicator geometries (allocated once globally)
let sharedShadowGeo: THREE.CircleGeometry | null = null;
let sharedTeamRingGeo: THREE.RingGeometry | null = null;
let sharedPlayerRingGeo: THREE.RingGeometry | null = null;
let sharedRoleGemGeo: THREE.OctahedronGeometry | null = null;
let sharedFlagPoleGeo: THREE.CylinderGeometry | null = null;
let sharedFlagClothGeo: THREE.BoxGeometry | null = null;
let sharedAuraGeo: THREE.SphereGeometry | null = null;
let sharedFlagPoleMat: THREE.MeshStandardMaterial | null = null;

function getSharedGeos() {
  if (!sharedShadowGeo) sharedShadowGeo = new THREE.CircleGeometry(0.62, 16);
  if (!sharedTeamRingGeo) sharedTeamRingGeo = new THREE.RingGeometry(0.62, 0.78, 20);
  if (!sharedPlayerRingGeo) sharedPlayerRingGeo = new THREE.RingGeometry(0.84, 0.98, 24);
  if (!sharedRoleGemGeo) sharedRoleGemGeo = new THREE.OctahedronGeometry(0.36, 0);
  if (!sharedFlagPoleGeo) sharedFlagPoleGeo = new THREE.CylinderGeometry(0.055, 0.055, 1.5, 6);
  if (!sharedFlagClothGeo) sharedFlagClothGeo = new THREE.BoxGeometry(0.95, 0.55, 0.06);
  if (!sharedAuraGeo) sharedAuraGeo = new THREE.SphereGeometry(0.95, 14, 14);
  if (!sharedFlagPoleMat) {
    sharedFlagPoleMat = new THREE.MeshStandardMaterial({ color: '#facc15', metalness: 0.85, roughness: 0.2 });
  }
  return {
    shadowGeo: sharedShadowGeo,
    teamRingGeo: sharedTeamRingGeo,
    playerRingGeo: sharedPlayerRingGeo,
    roleGemGeo: sharedRoleGemGeo,
    flagPoleGeo: sharedFlagPoleGeo,
    flagClothGeo: sharedFlagClothGeo,
    auraGeo: sharedAuraGeo,
    flagPoleMat: sharedFlagPoleMat,
  };
}

function getSharedMetalBump(): THREE.CanvasTexture {
  if (!sharedMetalBump) sharedMetalBump = createHammeredMetalBump();
  return sharedMetalBump;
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
 *   - Group 0: Rounded cube borders, corners & beveled edges (wood, gemstone, gold, silver, etc.)
 *   - Group 1: Six flush full-face bear portrait quads with exact [0..1] UVs (zero cropping, zero occlusion)
 */
function getUnitFramedRoundedCubeGeometry(): THREE.BufferGeometry {
  if (sharedUnitFramedCubeGeo) return sharedUnitFramedCubeGeo;

  const half = 0.5;
  const r = CORNER_RADIUS_RATIO; // 0.032
  const inner = half - r; // 0.468 -> portrait fills full 93.6%×93.6% flat face
  const edgeLimit = inner + r * Math.SQRT1_2;

  // 6 stops (5 quads per axis): 2 smooth bevel rings on each edge, center quad (ix===2, iy===2) = full flat face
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
    // 1) Pure rounded edge/corner material border (only the curved 3.2% edge ring)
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
        // Leave the entire flat face [-inner, +inner] open for the flush full-bleed portrait quad
        if (ix === 2 && iy === 2) continue;
        const v00 = gridIdx[iy][ix];
        const v10 = gridIdx[iy][ix + 1];
        const v11 = gridIdx[iy + 1][ix + 1];
        const v01 = gridIdx[iy + 1][ix];
        borderIndices.push(v00, v10, v11, v00, v11, v01);
      }
    }

    // 2) Flush full-face uncropped bear portrait quad (exact [0..1] UVs, zero cropping, zero recess shadow)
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
): THREE.MeshStandardMaterial {
  const effectiveColor = materialMode === 'auto' ? teamColor || accent : primary;
  const key = `${materialMode}|${effectiveColor}|${accent}|${glow}`;
  const existing = borderMaterialCache.get(key);
  if (existing) return existing;

  const metalBump = getSharedMetalBump();
  let mat: THREE.MeshStandardMaterial;

  switch (materialMode) {
    case 'gold':
      mat = new THREE.MeshStandardMaterial({
        color: '#fbbf24',
        metalness: 0.94,
        roughness: 0.16,
        bumpMap: metalBump,
        bumpScale: 0.025,
        emissive: new THREE.Color('#92400e'),
        emissiveIntensity: 0.18,
      });
      break;
    case 'silver':
      mat = new THREE.MeshStandardMaterial({
        color: '#f1f5f9',
        metalness: 0.96,
        roughness: 0.14,
        bumpMap: metalBump,
        bumpScale: 0.02,
        emissive: new THREE.Color('#475569'),
        emissiveIntensity: 0.12,
      });
      break;
    case 'gemstone':
      mat = new THREE.MeshStandardMaterial({
        color: accent,
        metalness: 0.34,
        roughness: 0.06,
        transparent: true,
        opacity: 0.88,
        emissive: new THREE.Color(glow),
        emissiveIntensity: 0.58,
      });
      break;
    case 'nebula':
      mat = new THREE.MeshStandardMaterial({
        map: getSharedNebulaTex(),
        color: '#ffffff',
        metalness: 0.28,
        roughness: 0.22,
        emissive: new THREE.Color('#7c3aed'),
        emissiveIntensity: 0.52,
      });
      break;
    case 'watercolor':
      mat = new THREE.MeshStandardMaterial({
        map: getSharedWatercolorTex(primary, accent),
        color: '#ffffff',
        metalness: 0.02,
        roughness: 0.9,
      });
      break;
    case 'wood':
      mat = new THREE.MeshStandardMaterial({
        map: getSharedWoodTex(),
        color: '#e5b176',
        metalness: 0.04,
        roughness: 0.82,
      });
      break;
    case 'water':
      mat = new THREE.MeshStandardMaterial({
        color: '#38bdf8',
        metalness: 0.12,
        roughness: 0.06,
        transparent: true,
        opacity: 0.84,
        emissive: new THREE.Color('#0284c7'),
        emissiveIntensity: 0.28,
      });
      break;
    case 'elemental':
      mat = new THREE.MeshStandardMaterial({
        color: accent,
        metalness: 0.22,
        roughness: 0.26,
        emissive: new THREE.Color(glow),
        emissiveIntensity: 0.68,
      });
      break;
    case 'metal':
      mat = new THREE.MeshStandardMaterial({
        color: '#94a3b8',
        metalness: 0.88,
        roughness: 0.22,
        bumpMap: metalBump,
        bumpScale: 0.022,
      });
      break;
    case 'gloss':
      mat = new THREE.MeshStandardMaterial({
        color: accent,
        metalness: 0.18,
        roughness: 0.08,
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
        metalness: 0.18,
        roughness: 0.38,
        emissive: new THREE.Color(teamColor || primary),
        emissiveIntensity: 0.1,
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
    roughness: 0.32,
    metalness: 0.04,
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

/** Single pooled rounded material-bordered 6-sided bear cube mesh used both solo and inside Cubivore bodies. */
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

export interface AutoHopConfig {
  period: number;
  phase: number;
  height: number;
  duration?: number;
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
  isFlagBear?: boolean;
  isPlayer?: boolean;
  castShadow?: boolean;
  /** Optional Cubivore body assembly (1–6 attached bear cubes); when >1 block, switches to distinct Cubivore gaits! */
  bodyBlocks?: CubivoreBlock[];
  /** Optional ref supplying the player's height above terrain for jump arc, drop shadow, and squash/stretch. */
  airHeightRef?: React.MutableRefObject<number>;
  /** Optional ref indicating active Shift Dash / Cubivore Pounce-Chomp. */
  isDashingRef?: React.MutableRefObject<boolean>;
  /** Optional periodic jump config for roaming NPC / Boss blocks. */
  autoHop?: AutoHopConfig;
}

/**
 * Cubivore-inspired Bear Cube Creature!
 * - 1 Bear Block: Pure 6-sided slightly-rounded tumbling roller cube with material borders.
 * - 2–6 Bear Blocks: Attached Cubivore creature whose gait & animation evolve by body shape:
 *     Loping Inchworm / Waddling Totem / Blocky Strider / Quadruped Beast / Apex Colossus!
 */
export const BearCharacter = memo(function BearCharacter({
  imageUrl,
  palette,
  materialMode = 'auto',
  scale = 1,
  isAnimated = false,
  teamColor,
  roleColor,
  isFlagBear = false,
  isPlayer = false,
  castShadow = true,
  bodyBlocks,
  airHeightRef,
  isDashingRef,
  autoHop,
}: BearCharacterProps) {
  const rootRef = useRef<THREE.Group>(null);
  const jumpLiftRef = useRef<THREE.Group>(null);
  const soloCubeRef = useRef<THREE.Group>(null);
  const creatureRootRef = useRef<THREE.Group>(null);
  const slotRefs = useRef<Partial<Record<CubivoreSlot, THREE.Group | null>>>({});
  const shadowRef = useRef<THREE.Mesh>(null);
  const badgeRef = useRef<THREE.Group>(null);
  const flagBannerRef = useRef<THREE.Mesh>(null);

  const isMulti = Boolean(bodyBlocks && bodyBlocks.length > 1);
  const gait = useMemo(() => (bodyBlocks ? getCubivoreGait(bodyBlocks) : null), [bodyBlocks]);
  const hasSideLimbs = Boolean(bodyBlocks?.some((b) => b.slot === 'left' || b.slot === 'right'));
  const hasTop = Boolean(bodyBlocks?.some((b) => b.slot === 'top'));

  // Slightly sleeker per-block size when multi-block so 4–6 bear beasts read cleanly
  const cubeSize = (isMulti ? 1.85 : 2.2) * scale;
  const footprintScale = isMulti ? cubeSize * (hasSideLimbs ? 1.55 : 1.28) : cubeSize;
  const badgeBaseY = cubeSize * (hasTop ? 2.55 : isMulti ? 1.9 : 1.48);

  const sharedGeos = useMemo(() => getSharedGeos(), []);

  // Rolling & Cubivore gait kinematics state (zero per-frame allocations)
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

    // Determine current jump altitude above ground
    let airHeight = airHeightRef ? Math.max(0, airHeightRef.current) : 0;
    if (!airHeightRef && autoHop) {
      const dur = autoHop.duration ?? 0.62;
      const cycle = ((t + autoHop.phase) % autoHop.period + autoHop.period) % autoHop.period;
      if (cycle < dur) {
        const u = cycle / dur;
        airHeight = 4 * autoHop.height * u * (1 - u);
      }
    }

    // Expressive stretch on takeoff and squash on landing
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
      jumpLiftRef.current.position.y = airHeight;
      jumpLiftRef.current.scale.set(sxz, sy, sxz);

      if (!isMulti && soloCubeRef.current) {
        // === 1-BEAR MODE: Pure Tumble Roller ===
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

        scratch.rotMat.makeRotationFromQuaternion(rollQuat.current);
        const e = scratch.rotMat.elements;
        const half = cubeSize * 0.5;
        const cornerR = cubeSize * CORNER_RADIUS_RATIO;
        const innerHalf = half - cornerR;
        const liftY = innerHalf * (Math.abs(e[1]) + Math.abs(e[5]) + Math.abs(e[9])) + cornerR;

        soloCubeRef.current.position.y = liftY;
        soloCubeRef.current.quaternion.copy(rollQuat.current);
      } else if (isMulti && creatureRootRef.current) {
        // === 2–6 BEAR MODE: Distinct Cubivore Creature Gaits! ===
        const moving = dist > 0.001 && dist < 16;
        if (moving) {
          const targetYaw = Math.atan2(dx, dz);
          let diff = targetYaw - yawRef.current;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          yawRef.current += diff * Math.min(1, delta * 14);
          stridePhaseRef.current += dist * (2.5 / cubeSize);
        }
        moveBlendRef.current = THREE.MathUtils.lerp(moveBlendRef.current, moving ? 1 : 0, Math.min(1, delta * 10));

        const mb = moveBlendRef.current;
        const phase = stridePhaseRef.current;
        const s = Math.sin(phase);
        const c = Math.cos(phase);
        const idleBreath = Math.sin(t * 2.8) * 0.04;
        const dashing = Boolean(isDashingRef?.current && moving);
        const gaitId = gait?.id ?? 'loper';
        const S = cubeSize;

        // Core center height: elevated on chunky Cubivore limb blocks when Left/Right limbs exist
        const baseCoreY = hasSideLimbs ? S * 0.8 : S * 0.5;
        const coreGrp = slotRefs.current.core;
        const hindGrp = slotRefs.current.hind;
        const leftGrp = slotRefs.current.left;
        const rightGrp = slotRefs.current.right;
        const topGrp = slotRefs.current.top;
        const frontGrp = slotRefs.current.front;

        creatureRootRef.current.rotation.y = yawRef.current;
        // Tilt nose up during climb / forward on pounce-dash
        const airPitch = airHeight > 0.12 ? -0.18 : dashing ? 0.16 : 0;

        if (gaitId === 'loper') {
          // 2-Bear Loping Inchworm: springy accordion bounding!
          const hop = Math.abs(s) * 0.42 * S * mb;
          creatureRootRef.current.position.y = baseCoreY + hop;
          creatureRootRef.current.rotation.x = airPitch + c * 0.24 * mb;
          creatureRootRef.current.rotation.z = s * 0.06 * mb;

          if (coreGrp) {
            coreGrp.position.set(0, idleBreath, 0);
            coreGrp.rotation.set(0, 0, 0);
          }
          if (hindGrp) {
            // Accordion pull-in and spring-out kick!
            hindGrp.position.set(0, Math.max(0, s) * 0.26 * S * mb, -S * (0.98 - Math.abs(s) * 0.24 * mb));
            hindGrp.rotation.set(-c * 0.36 * mb, 0, 0);
          }
          if (frontGrp) {
            frontGrp.position.set(0, Math.max(0, -s) * 0.2 * S * mb, S * (0.98 + (dashing ? 0.24 : Math.max(0, -s) * 0.16 * mb)));
            frontGrp.rotation.set(c * 0.26 * mb + (dashing ? 0.24 : 0), 0, 0);
          }
        } else if (gaitId === 'totem') {
          // 2-Bear Waddling Totem: dramatic side-to-side sway & high bouncy hops!
          const waddleHop = Math.abs(c) * 0.36 * S * mb;
          creatureRootRef.current.position.y = baseCoreY + waddleHop;
          creatureRootRef.current.rotation.x = airPitch;
          creatureRootRef.current.rotation.z = s * 0.26 * mb;

          if (coreGrp) {
            coreGrp.position.set(0, idleBreath, 0);
            coreGrp.rotation.set(0, 0, 0);
          }
          if (topGrp) {
            topGrp.position.set(0, S * 0.98 + idleBreath * 1.4, 0);
            topGrp.rotation.set(0, 0, Math.sin(phase - 0.7) * 0.3 * mb);
          }
        } else {
          // Blocky Strider / Quadruped Beast / Apex Colossus (Limb-driven Cubivore stride & gallop!)
          const gallopAmp = gaitId === 'quadruped' || gaitId === 'apex' ? 0.24 : 0.16;
          const strideBounce = Math.abs(s) * gallopAmp * S * mb;
          creatureRootRef.current.position.y = baseCoreY + strideBounce;
          creatureRootRef.current.rotation.x = airPitch + Math.cos(phase * 2) * (gaitId === 'strider' ? 0.05 : 0.11) * mb;
          creatureRootRef.current.rotation.z = s * (gaitId === 'strider' ? 0.16 : 0.1) * mb;

          if (coreGrp) {
            coreGrp.position.set(0, idleBreath, 0);
            coreGrp.rotation.set(0, 0, 0);
          }
          if (leftGrp) {
            const swing = airHeight > 0.15 ? -0.45 : s * 0.62 * mb;
            const lift = airHeight > 0.15 ? 0.15 * S : Math.max(0, c) * 0.24 * S * mb;
            leftGrp.position.set(-S * 0.96, -0.3 * S + lift, 0.08 * S + s * 0.32 * S * mb);
            leftGrp.rotation.set(swing, 0, 0);
          }
          if (rightGrp) {
            const swing = airHeight > 0.15 ? -0.45 : -s * 0.62 * mb;
            const lift = airHeight > 0.15 ? 0.15 * S : Math.max(0, -c) * 0.24 * S * mb;
            rightGrp.position.set(S * 0.96, -0.3 * S + lift, 0.08 * S - s * 0.32 * S * mb);
            rightGrp.rotation.set(swing, 0, 0);
          }
          if (hindGrp) {
            const kick = Math.sin(phase + 1.15);
            hindGrp.position.set(0, -0.08 * S + Math.max(0, kick) * 0.24 * S * mb, -S * 0.98);
            hindGrp.rotation.set(-kick * 0.38 * mb, 0, 0);
          }
          if (topGrp) {
            topGrp.position.set(0, S * 0.96 + Math.abs(s) * 0.09 * S * mb + idleBreath * 1.4, -0.06 * S);
            topGrp.rotation.set(-Math.abs(s) * 0.08 * mb, 0, -s * 0.18 * mb);
          }
          if (frontGrp) {
            // Cubivore Chomp-Lunge thrust when dashing!
            const chomp = dashing ? 0.34 : 0;
            frontGrp.position.set(0, 0.06 * S + Math.abs(c) * 0.07 * S * mb, S * (0.98 + chomp));
            frontGrp.rotation.set(c * 0.14 * mb + (dashing ? 0.28 : 0), 0, 0);
          }
        }
      }
    }

    if (shadowRef.current) {
      const shadowScale = Math.max(0.45, 1 - airHeight * 0.07) * footprintScale;
      shadowRef.current.scale.set(shadowScale, shadowScale, 1);
      const mat = shadowRef.current.material as THREE.MeshBasicMaterial;
      mat.opacity = Math.max(0.12, 0.34 - airHeight * 0.038);
    }
    if (badgeRef.current) {
      badgeRef.current.position.y = airHeight + badgeBaseY + Math.sin(t * 3.8) * 0.12;
      badgeRef.current.rotation.y = t * 1.8;
    }
    if (flagBannerRef.current) {
      flagBannerRef.current.rotation.y = Math.sin(t * 7.5) * 0.25;
    }
  });

  return (
    <group ref={rootRef}>
      {/* Soft Ground Contact Shadow (stays on terrain & scales to creature footprint) */}
      <mesh
        ref={shadowRef}
        geometry={sharedGeos.shadowGeo}
        position={[0, 0.06, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        scale={[footprintScale, footprintScale, 1]}
      >
        <meshBasicMaterial color="#020617" transparent opacity={0.34} depthWrite={false} />
      </mesh>

      {/* Jumping & Squashing Wrapper */}
      <group ref={jumpLiftRef}>
        {!isMulti ? (
          /* Single Rolling Bear Cube */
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
          /* Multi-Bear Cubivore Creature Assembly */
          <group ref={creatureRootRef} position={[0, hasSideLimbs ? cubeSize * 0.8 : cubeSize * 0.5, 0]}>
            {bodyBlocks!.map((blk) => (
              <group
                key={blk.slot}
                ref={(el) => {
                  slotRefs.current[blk.slot] = el;
                }}
              >
                <BearCubeMesh
                  imageUrl={blk.bear.imageUrl}
                  materialMode={blk.material}
                  palette={palette}
                  teamColor={blk.slot === 'core' ? teamColor : undefined}
                  isAnimated={blk.bear.isAnimated}
                  size={cubeSize}
                  castShadow={castShadow && blk.slot === 'core'}
                />
              </group>
            ))}
          </group>
        )}
      </group>

      {/* Team Ground Ring (stays pinned to turf in Battle Bear Flag) */}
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

      {/* Floating Elemental Role / Flag Marker (stays upright above rolling/jumping creature) */}
      {roleColor && (
        <group ref={badgeRef} position={[0, badgeBaseY, 0]}>
          {isFlagBear ? (
            <group>
              <mesh geometry={sharedGeos.flagPoleGeo} material={sharedGeos.flagPoleMat} position={[0, 0.55, 0]} />
              <mesh ref={flagBannerRef} geometry={sharedGeos.flagClothGeo} position={[0.45, 0.95, 0]}>
                <meshStandardMaterial color={roleColor} emissive={roleColor} emissiveIntensity={0.6} />
              </mesh>
            </group>
          ) : (
            <mesh geometry={sharedGeos.roleGemGeo}>
              <meshStandardMaterial color={roleColor} emissive={roleColor} emissiveIntensity={0.75} roughness={0.2} />
            </mesh>
          )}
        </group>
      )}
    </group>
  );
});
