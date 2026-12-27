import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Environment, Lightformer, RoundedBox, Sparkles, Stars } from '@react-three/drei';
import * as THREE from 'three';
import { CATALOG, getBearForAdventureNumber, useGameStore } from '../../lib/store';
import { getCubivoreGait } from '../../lib/cubivore';
import { audioEngine } from '../../lib/audio';
import { useCameraOrbit } from '../../lib/useCameraOrbit';
import { getAdventureStageInfo } from '../../lib/musicalAdventure';
import { BOSS_ARCHETYPE_META } from '../../lib/aiLevelGenerator';
import { sampleShirleyVisualProfile, type ShirleyVisualProfile } from '../../lib/palette';
import { isLegacyShirleyItem } from '../../lib/web3Siwe';
import { BearCharacter } from './BearCharacter';
import { AuroraCurtains, CloudRibbons, MountainRing, SkyDome } from './Atmosphere';
import { createPaintedSnowSet } from './ProceduralTextures';

/** Exact Shirley speed ratios relative to main-player base movement speed. */
export const SHIRLEY_REGULAR_SPEED_RATIO = 1 / 75;
export const SHIRLEY_LEGACY_SPEED_RATIO = 0.44; // Reduced by half (44% of main-player movement speed)
export const TUNDRA_PLAYABLE_LIMIT = 114;

/** Deterministic sprawling painterly tundra heightmap (340x340 world). */
function getTundraHeight(x: number, z: number): number {
  const drifts =
    Math.sin(x * 0.048) * Math.cos(z * 0.045) * 1.9 +
    Math.sin(x * 0.095 + 1.1) * Math.sin(z * 0.088 - 0.6) * 0.78 +
    Math.cos((x + z) * 0.032) * 0.75;

  const northRidge = Math.max(0, (-z - 54) / 38);
  const overlook = Math.min(1, northRidge) ** 1.35 * 3.8;
  const bowl = Math.max(0, (Math.abs(x) - 52) / 48) ** 1.45 * 4.4;
  const dist = Math.hypot(x, z + 24);
  const perimeter = Math.max(0, (dist - 102) / 46) ** 1.5 * 7.2;
  const spawnFlat = Math.exp(-((x * x) / 64 + ((z - 12) * (z - 12)) / 64));
  const bossArenaFlat = Math.exp(-((x * x) / 140 + ((z + 84) * (z + 84)) / 140));
  return drifts * (1 - spawnFlat * 0.72) * (1 - bossArenaFlat * 0.82) + overlook + bowl + perimeter;
}

const BOSS_PALETTE = { primary: '#64748b', secondary: '#e2e8f0', accent: '#f59e0b', glow: '#fbbf24' };
const BOSS_HOP = { period: 3.2, phase: 0.8, height: 2.3, duration: 0.7 };

const BOSS_ARENA_CENTER = { x: 0, z: -84 };
const BOSS_ZONE_RADIUS = 22;
const PORTAL_Z = -104;
const ECHO_PILLAR_Z = -68;

const MUSICAL_BOSS_PADS = [
  { idx: 0, dx: -7.5, dz: 5.5, color: '#38bdf8', note: 'C5', label: 'C' },
  { idx: 1, dx: 7.5, dz: 5.5, color: '#f59e0b', note: 'E5', label: 'E' },
  { idx: 2, dx: -7.5, dz: -5.5, color: '#22c55e', note: 'G5', label: 'G' },
  { idx: 3, dx: 7.5, dz: -5.5, color: '#e879f9', note: 'B5', label: 'B' },
] as const;

const FASHION_SWATCH_PADS = [
  { idx: 0, dx: -7.5, dz: 5.5, color: '#facc15', accent: '#fef08a', title: 'GOLD · GEM' },
  { idx: 1, dx: 7.5, dz: 5.5, color: '#38bdf8', accent: '#bae6fd', title: 'CYAN · SILK' },
  { idx: 2, dx: -7.5, dz: -5.5, color: '#f43f5e', accent: '#fecdd3', title: 'ROSE · VELVET' },
  { idx: 3, dx: 7.5, dz: -5.5, color: '#34d399', accent: '#a7f3d0', title: 'JADE · CHROME' },
] as const;

/** Draws an almond-shaped oval nameplate in the 4 loudest contrast colors for a Regular Shirley, or a menacing spiked dark-gold plate for a Legacy Shirley. */
const shirleyBadgeCache = new Map<string, THREE.CanvasTexture>();
function getShirleyNameplateTexture(
  name: string,
  profile: ShirleyVisualProfile,
  isLegacy: boolean
): THREE.CanvasTexture {
  const key = `${name}|${profile.contrastColors.join(',')}|${profile.element}|${isLegacy ? 'L' : 'R'}`;
  const cached = shirleyBadgeCache.get(key);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 176;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const [fill, border, innerRing, textColor] = profile.contrastColors;
    const cx = 256;
    const cy = 88;
    const rx = 228;
    const ry = 62;

    if (isLegacy) {
      // Menacing dark-gold spiked crest nameplate for Legacy Shirleys
      ctx.beginPath();
      ctx.moveTo(cx - rx - 16, cy);
      ctx.lineTo(cx - rx + 26, cy - ry + 4);
      ctx.lineTo(cx, cy - ry - 14);
      ctx.lineTo(cx + rx - 26, cy - ry + 4);
      ctx.lineTo(cx + rx + 16, cy);
      ctx.lineTo(cx + rx - 26, cy + ry - 4);
      ctx.lineTo(cx, cy + ry + 14);
      ctx.lineTo(cx - rx + 26, cy + ry - 4);
      ctx.closePath();
      ctx.fillStyle = 'rgba(18, 10, 6, 0.94)';
      ctx.fill();
      ctx.lineWidth = 8;
      ctx.strokeStyle = '#facc15';
      ctx.stroke();

      ctx.lineWidth = 3;
      ctx.strokeStyle = '#ef4444';
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '900 22px system-ui, -apple-system, sans-serif';
      ctx.fillStyle = '#fde047';
      ctx.fillText('LEGACY SHIRLEY', cx, cy - 22);

      ctx.font = '800 32px system-ui, -apple-system, sans-serif';
      ctx.fillStyle = '#ffffff';
      const label = name.length > 22 ? `${name.slice(0, 21)}…` : name;
      ctx.fillText(label, cx, cy + 16);
    } else {
      // True pointed almond-shaped oval in the 4 loudest contrast colors!
      const drawAlmond = (w: number, h: number) => {
        ctx.beginPath();
        ctx.moveTo(cx - w, cy);
        ctx.bezierCurveTo(cx - w * 0.55, cy - h, cx + w * 0.55, cy - h, cx + w, cy);
        ctx.bezierCurveTo(cx + w * 0.55, cy + h, cx - w * 0.55, cy + h, cx - w, cy);
        ctx.closePath();
      };

      drawAlmond(rx, ry);
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.lineWidth = 10;
      ctx.strokeStyle = border;
      ctx.stroke();

      drawAlmond(rx - 14, ry - 11);
      ctx.lineWidth = 4;
      ctx.strokeStyle = innerRing;
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '800 30px system-ui, -apple-system, sans-serif';
      ctx.lineWidth = 5;
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.72)';
      const cleanName = name.length > 22 ? `${name.slice(0, 21)}…` : name;
      ctx.strokeText(cleanName, cx, cy - 8);
      ctx.fillStyle = textColor;
      ctx.fillText(cleanName, cx, cy - 8);

      ctx.font = '700 18px ui-monospace, SFMono-Regular, monospace';
      ctx.fillStyle = border;
      ctx.fillText(profile.element.toUpperCase(), cx, cy + 26);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  shirleyBadgeCache.set(key, tex);
  return tex;
}

const bossCueCache = new Map<string, THREE.CanvasTexture>();
function getBossCueTexture(top: string, bottom: string, color: string): THREE.CanvasTexture {
  const key = `${top}|${bottom}|${color}`;
  const cached = bossCueCache.get(key);
  if (cached) return cached;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 148;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, 512, 148);
    ctx.fillStyle = 'rgba(9, 13, 28, 0.88)';
    ctx.beginPath();
    ctx.roundRect(12, 12, 488, 124, 24);
    ctx.fill();
    ctx.lineWidth = 6;
    ctx.strokeStyle = color;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 28px ui-monospace, monospace';
    ctx.fillStyle = color;
    ctx.fillText(top, 256, 52);

    ctx.font = '800 32px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(bottom, 256, 98);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  bossCueCache.set(key, tex);
  return tex;
}

/** Isolated splatter layer so footprint paints never re-render PuzzleTundraScene. */
const TundraSplatterLayer = memo(function TundraSplatterLayer() {
  const splatters = useGameStore((s) => s.splatters);
  const geo = useMemo(() => new THREE.CircleGeometry(1, 14), []);
  return (
    <group>
      {splatters.map((sp) => (
        <mesh
          key={sp.id}
          geometry={geo}
          position={[sp.x, getTundraHeight(sp.x, sp.z) + 0.06, sp.z]}
          rotation={[-Math.PI / 2, 0, 0]}
          scale={[sp.radius, sp.radius, 1]}
        >
          <meshBasicMaterial color={sp.color} transparent opacity={0.36} depthWrite={false} />
        </mesh>
      ))}
    </group>
  );
});

interface ShardData {
  id: string;
  zoneId: string;
  x: number;
  z: number;
  color: string;
  noteIndex: number;
}

interface ShirleySpawn {
  id: string;
  name: string;
  imageUrl: string;
  originalImageUrl?: string;
  isLegacy: boolean;
  startX: number;
  startZ: number;
}

interface LmoFind {
  id: string;
  name: string;
  imageUrl: string;
  x: number;
  z: number;
  scaleDelta: number;
}

function useKeyboard() {
  const keys = useRef<Record<string, boolean>>({});
  const jumpQueued = useRef(0);
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      const tag = (document.activeElement as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
        e.preventDefault();
        if (e.code === 'Space' && !e.repeat) {
          jumpQueued.current = 0.14;
        }
      }
      keys.current[e.code] = true;
    };
    const up = (e: KeyboardEvent) => {
      keys.current[e.code] = false;
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, []);
  return { keys, jumpQueued };
}

/**
 * Dynamic Shirley Enemy:
 * - Regular Shirley: aggressively pursues player at 1/75th of main-player movement speed, wobbles slowly,
 *   elemental aura from artwork + level, almond-shaped oval nameplate in 4 loudest contrast colors.
 * - Legacy Shirley (0x wallet address in filename/metadata): golden spikes, 88% player speed,
 *   scarier jerky animated movement, distinct dark-gold title, AND player is INVISIBLE to her in any Musical Zone!
 */
const ShirleyEnemy = memo(function ShirleyEnemy({
  data,
  levelIndex,
  playerPos,
  playerBaseSpeedRef,
  playerInZoneRef,
  zonesRef,
  onBonk,
}: {
  data: ShirleySpawn;
  levelIndex: number;
  playerPos: React.MutableRefObject<THREE.Vector3>;
  playerBaseSpeedRef: React.MutableRefObject<number>;
  playerInZoneRef: React.MutableRefObject<boolean>;
  zonesRef: React.MutableRefObject<Array<{ x: number; z: number; r: number }>>;
  onBonk: (id: string, x: number, z: number, isLegacy: boolean) => void;
}) {
  const groupRef = useRef<THREE.Group>(null);
  const bodyRef = useRef<THREE.Group>(null);
  const posRef = useRef(new THREE.Vector3(data.startX, getTundraHeight(data.startX, data.startZ), data.startZ));
  const wanderDirRef = useRef(Math.random() * Math.PI * 2);
  const wanderTimerRef = useRef(1.2 + Math.random() * 2.0);
  const cdRef = useRef(0);
  const [tex, setTex] = useState<THREE.Texture | null>(null);
  const [profile, setProfile] = useState<ShirleyVisualProfile>({
    contrastColors: ['#1e1b4b', '#f43f5e', '#facc15', '#ffffff'],
    element: 'fire',
    elementColor: '#f43f5e',
  });

  useEffect(() => {
    const loader = new THREE.TextureLoader();
    loader.setCrossOrigin('anonymous');
    loader.load(data.imageUrl, (t) => {
      t.colorSpace = THREE.SRGBColorSpace;
      setTex(t);
    });
    let active = true;
    sampleShirleyVisualProfile(data.imageUrl, levelIndex).then((p) => {
      if (active) setProfile(p);
    });
    return () => {
      active = false;
    };
  }, [data.imageUrl, levelIndex]);

  const badgeTex = useMemo(
    () => getShirleyNameplateTexture(data.name, profile, data.isLegacy),
    [data.name, profile, data.isLegacy]
  );

  useFrame((state, rawDelta) => {
    if (!groupRef.current) return;
    const dt = Math.min(rawDelta, 0.05);
    const t = state.clock.elapsedTime;
    const p = posRef.current;

    const basePlayerSpeed = Math.max(8.5, playerBaseSpeedRef.current);
    const dx = playerPos.current.x - p.x;
    const dz = playerPos.current.z - p.z;
    const distToPlayer = Math.hypot(dx, dz);

    // Legacy Shirleys CANNOT detect the player while the player is inside ANY Musical Zone!
    const playerInvisibleToThis = data.isLegacy && playerInZoneRef.current;

    let moveX = 0;
    let moveZ = 0;

    if (playerInvisibleToThis) {
      // Bewildered patrol outside Musical Zones
      wanderTimerRef.current -= dt;
      if (wanderTimerRef.current <= 0) {
        wanderTimerRef.current = 1.6 + Math.random() * 2.2;
        wanderDirRef.current += (Math.random() - 0.5) * 2.4;
      }
      const wanderSpeed = basePlayerSpeed * 0.34;
      moveX = Math.cos(wanderDirRef.current) * wanderSpeed;
      moveZ = Math.sin(wanderDirRef.current) * wanderSpeed;
    } else if (distToPlayer > 0.1) {
      // Aggressive pursuit toward player!
      const speed = data.isLegacy
        ? basePlayerSpeed * SHIRLEY_LEGACY_SPEED_RATIO // 88% of main-player movement speed
        : basePlayerSpeed * SHIRLEY_REGULAR_SPEED_RATIO; // 1/75th of main-player movement speed

      // Scarier jerky burst lunge modulation for Legacy Shirleys
      const burstMult = data.isLegacy ? 0.72 + Math.pow(Math.max(0, Math.sin(t * 7.2)), 2) * 0.62 : 1.0;
      moveX = (dx / distToPlayer) * speed * burstMult;
      moveZ = (dz / distToPlayer) * speed * burstMult;
    }

    let nx = Math.max(-TUNDRA_PLAYABLE_LIMIT, Math.min(TUNDRA_PLAYABLE_LIMIT, p.x + moveX * dt));
    let nz = Math.max(-TUNDRA_PLAYABLE_LIMIT, Math.min(TUNDRA_PLAYABLE_LIMIT, p.z + moveZ * dt));

    // Legacy Shirleys are repelled from entering Musical Zones when player is hidden inside
    if (data.isLegacy) {
      for (const z of zonesRef.current) {
        const zdx = nx - z.x;
        const zdz = nz - z.z;
        const zd = Math.hypot(zdx, zdz);
        if (zd < z.r + 1.5 && zd > 0.01) {
          nx = z.x + (zdx / zd) * (z.r + 1.5);
          nz = z.z + (zdz / zd) * (z.r + 1.5);
        }
      }
    }

    p.x = nx;
    p.z = nz;
    const groundY = getTundraHeight(p.x, p.z);
    const hoverY = data.isLegacy
      ? groundY + 1.15 + Math.abs(Math.sin(t * 9.5)) * 0.38
      : groundY + 0.95 + Math.sin(t * 1.9 + data.startX) * 0.12;
    groupRef.current.position.set(p.x, hoverY, p.z);

    if (bodyRef.current) {
      if (data.isLegacy) {
        // Scarier jerky animated twitch & predatory lean
        const faceYaw = Math.atan2(dx, dz);
        const twitch = Math.sin(t * 19.0) * 0.24 + Math.cos(t * 13.0) * 0.14;
        bodyRef.current.rotation.set(
          0.22 + Math.sin(t * 14.0) * 0.16,
          faceYaw + twitch,
          Math.sin(t * 17.5) * 0.28
        );
      } else {
        // Slow hypnotic wobble the whole time
        const faceYaw = Math.atan2(dx, dz);
        bodyRef.current.rotation.set(
          Math.sin(t * 1.7 + data.startZ) * 0.16,
          faceYaw + Math.sin(t * 1.1) * 0.2,
          Math.sin(t * 2.1 + data.startX) * 0.24
        );
      }
    }

    if (cdRef.current > 0) cdRef.current -= dt;
    if (!playerInvisibleToThis && distToPlayer < 2.15 && cdRef.current <= 0) {
      cdRef.current = data.isLegacy ? 2.4 : 2.1;
      onBonk(data.id, p.x, p.z, data.isLegacy);
      // Knock Shirley slightly back after a hit so it never chain-hits in one burst
      if (distToPlayer > 0.01) {
        p.x -= (dx / distToPlayer) * 4.5;
        p.z -= (dz / distToPlayer) * 4.5;
      }
    }
  });

  const spikeDirs: Array<[number, number, number, number, number, number]> = [
    [0, 1.12, 0, 0, 0, 0],
    [-0.55, 1.02, 0.35, 0.2, 0, 0.45],
    [0.55, 1.02, 0.35, 0.2, 0, -0.45],
    [-0.55, 1.02, -0.35, -0.2, 0, 0.45],
    [0.55, 1.02, -0.35, -0.2, 0, -0.45],
    [1.05, 0.15, 0, 0, 0, -Math.PI / 2],
    [-1.05, 0.15, 0, 0, 0, Math.PI / 2],
    [0, 0.15, 1.05, Math.PI / 2, 0, 0],
    [0, 0.15, -1.05, -Math.PI / 2, 0, 0],
  ];

  return (
    <group ref={groupRef} position={[data.startX, getTundraHeight(data.startX, data.startZ) + 1.0, data.startZ]}>
      <group ref={bodyRef}>
        <mesh castShadow={false}>
          <boxGeometry args={[1.65, 1.65, 1.65]} />
          <meshStandardMaterial
            map={tex || undefined}
            color={tex ? '#ffffff' : profile.elementColor}
            roughness={data.isLegacy ? 0.18 : 0.35}
            metalness={data.isLegacy ? 0.35 : 0.08}
          />
        </mesh>

        {/* Elemental Aura Trim */}
        <RoundedBox args={[1.74, 0.08, 1.74]} radius={0.02} position={[0, 0.84, 0]}>
          <meshStandardMaterial
            color={data.isLegacy ? '#facc15' : profile.elementColor}
            emissive={data.isLegacy ? '#eab308' : profile.elementColor}
            emissiveIntensity={data.isLegacy ? 1.1 : 0.65}
            metalness={data.isLegacy ? 0.92 : 0.2}
            roughness={0.2}
          />
        </RoundedBox>

        {/* Legacy Shirley Golden Spikes vs Regular Shirley Elemental Horns */}
        {data.isLegacy ? (
          spikeDirs.map(([sx, sy, sz, rx, ry, rz], i) => (
            <mesh key={i} position={[sx, sy, sz]} rotation={[rx, ry, rz]}>
              <coneGeometry args={[0.17, 0.68, 5]} />
              <meshStandardMaterial
                color="#facc15"
                emissive="#ca8a04"
                emissiveIntensity={0.55}
                metalness={0.96}
                roughness={0.14}
              />
            </mesh>
          ))
        ) : (
          <>
            <mesh position={[-0.48, 1.08, 0]} rotation={[0, 0, 0.3]}>
              <coneGeometry args={[0.19, 0.5, 6]} />
              <meshStandardMaterial color={profile.elementColor} emissive={profile.elementColor} emissiveIntensity={0.7} />
            </mesh>
            <mesh position={[0.48, 1.08, 0]} rotation={[0, 0, -0.3]}>
              <coneGeometry args={[0.19, 0.5, 6]} />
              <meshStandardMaterial color={profile.elementColor} emissive={profile.elementColor} emissiveIntensity={0.7} />
            </mesh>
          </>
        )}
      </group>

      {/* Ground Elemental Ring */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.85, 0]}>
        <ringGeometry args={[1.15, 1.48, 20]} />
        <meshBasicMaterial
          color={data.isLegacy ? '#facc15' : profile.elementColor}
          transparent
          opacity={data.isLegacy ? 0.78 : 0.45}
          side={THREE.DoubleSide}
        />
      </mesh>

      {/* Overhead Almond-Shaped 4-Contrast-Color Nameplate (or Spiked Legacy Title) */}
      <sprite position={[0, data.isLegacy ? 2.65 : 2.35, 0]} scale={[3.6, 1.24, 1]}>
        <spriteMaterial map={badgeTex} transparent depthWrite={false} />
      </sprite>
    </group>
  );
});

export function PuzzleTundraScene() {
  const { camera } = useThree();
  const { keys, jumpQueued } = useKeyboard();
  const { stepOrbit, computeCameraPos } = useCameraOrbit({ initialYaw: 0, initialPitch: 0.44 });
  const playerGroup = useRef<THREE.Group>(null);
  const startY = getTundraHeight(0, 12);
  const playerPos = useRef(new THREE.Vector3(0, startY, 12));
  const playerVel = useRef(new THREE.Vector3(0, 0, 0));
  const playerBaseSpeedRef = useRef(10.5);
  const playerInZoneRef = useRef(false);
  const airHeightRef = useRef(0);
  const isDashingRef = useRef(false);
  const coyoteTimer = useRef(0);
  const airJumpsUsed = useRef(0);
  const wasAirborne = useRef(false);
  const portalCd = useRef(0);
  const splatterTimer = useRef(0);
  const bossArenaTriggeredRef = useRef(false);
  const portalOuterRef = useRef<THREE.Mesh>(null);
  const portalInnerRef = useRef<THREE.Mesh>(null);
  const jumpWaveRef = useRef<THREE.Mesh>(null);
  const jumpWaveProgress = useRef(1);

  const scratch = useMemo(
    () => ({
      fwd: new THREE.Vector3(),
      right: new THREE.Vector3(),
      up: new THREE.Vector3(0, 1, 0),
      move: new THREE.Vector3(),
      desiredCam: new THREE.Vector3(),
    }),
    []
  );

  const selectedBear = useGameStore((s) => s.selectedBear);
  const palette = useGameStore((s) => s.palette);
  const cubeMaterial = useGameStore((s) => s.cubeMaterial);
  const cubeScale = useGameStore((s) => s.cubeScale);
  const bodyBlocks = useGameStore((s) => s.bodyBlocks);
  const adventureBearNum = useGameStore((s) => s.adventureBearNum);
  const inBetweenRealm = useGameStore((s) => s.inBetweenRealm);
  const adminConfig = useGameStore((s) => s.adminConfig);
  const advanceAdventureSection = useGameStore((s) => s.advanceAdventureSection);
  const setHologramOpen = useGameStore((s) => s.setHologramOpen);
  const setHologramLoop = useGameStore((s) => s.setHologramLoop);
  const setToast = useGameStore((s) => s.setToast);
  const gait = useMemo(() => getCubivoreGait(bodyBlocks), [bodyBlocks]);
  const zones = useGameStore((s) => s.zones);
  const activeZoneId = useGameStore((s) => s.activeZoneId);
  const setActiveZoneId = useGameStore((s) => s.setActiveZoneId);
  const setPlayerInBossZone = useGameStore((s) => s.setPlayerInBossZone);
  const activeAiLevel = useGameStore((s) => s.activeAiLevel);
  const collectShard = useGameStore((s) => s.collectShard);
  const collectLmoPickup = useGameStore((s) => s.collectLmoPickup);
  const bonkShirley = useGameStore((s) => s.bonkShirley);
  const addSplatter = useGameStore((s) => s.addSplatter);
  const gateUnlocked = useGameStore((s) => s.gateUnlocked);
  const echoProgress = useGameStore((s) => s.echoProgress);
  const pressEchoPillar = useGameStore((s) => s.pressEchoPillar);
  const tundraBiome = useGameStore((s) => s.tundraBiome);
  const bossHp = useGameStore((s) => s.bossHp);
  const bossDefeated = useGameStore((s) => s.bossDefeated);
  const hitBoss = useGameStore((s) => s.hitBoss);
  const customProps = useGameStore((s) => s.customProps);

  const stage = useMemo(
    () => getAdventureStageInfo(adventureBearNum, inBetweenRealm, adminConfig),
    [adventureBearNum, inBetweenRealm, adminConfig]
  );

  const effectiveBossKind = activeAiLevel?.bossArchetype ?? stage.bossKind;
  const bossBpm = activeAiLevel?.bossBpm ?? (96 + ((adventureBearNum * 7) % 34));
  const rhythmRingRef = useRef<THREE.Mesh>(null);
  const rhythmOnBeatRef = useRef(false);

  // Safe zones where Legacy Shirleys ignore & cannot enter: ALL Musical Zones + the Boss Zone!
  const zonesRef = useRef<Array<{ x: number; z: number; r: number }>>([]);
  useEffect(() => {
    zonesRef.current = [
      ...zones.map((z) => ({ x: z.position[0], z: z.position[2], r: z.radius })),
      { x: BOSS_ARENA_CENTER.x, z: BOSS_ARENA_CENTER.z, r: BOSS_ZONE_RADIUS },
    ];
  }, [zones]);

  // Progressive unique Boss Puzzle state (5 distinct archetypes across bosses!)
  const bossSeqLen = activeAiLevel?.bossSteps ?? Math.min(6, 2 + stage.difficultyTier);
  const [bossPuzzleSeq, setBossPuzzleSeq] = useState<number[]>([0, 2, 1]);
  const [bossPuzzleStep, setBossPuzzleStep] = useState(0);
  const bossPadCd = useRef(0);

  useEffect(() => {
    const seq: number[] = [];
    const seedOffset = activeAiLevel?.seed ? activeAiLevel.seed % 17 : adventureBearNum * 3;
    for (let i = 0; i < bossSeqLen; i++) {
      seq.push((seedOffset + bossHp * 2 + i * 5) % 4);
    }
    setBossPuzzleSeq(seq);
    setBossPuzzleStep(0);
  }, [adventureBearNum, inBetweenRealm, bossHp, bossSeqLen, activeAiLevel?.seed]);

  const activeBossTargetPad = bossPuzzleSeq[bossPuzzleStep] ?? 0;

  const biomeColors = useMemo(() => {
    switch (tundraBiome) {
      case 'negative':
        // THE IN-BETWEEN REALM (Negative Zone)
        return {
          top: '#020108',
          mid: '#2e0249',
          horizon: '#ff006e',
          sun: '#00f5d4',
          fog: '#140224',
          mBase: '#0b0314',
          mSnow: '#ff4d94',
          aurA: '#ff006e',
          aurB: '#00f5d4',
          aurC: '#9b5de5',
          valley: '#1a0b2e',
          midGround: '#240f3d',
          crest: '#4a154b',
          cloud: '#ff4d94',
        };
      case 'sepia':
        return {
          top: '#24180f',
          mid: '#785233',
          horizon: '#fbd38d',
          sun: '#fef08a',
          fog: '#523b2a',
          mBase: '#453224',
          mSnow: '#fef3c7',
          aurA: '#f59e0b',
          aurB: '#fb923c',
          aurC: '#fde68a',
          valley: '#b48a64',
          midGround: '#f5ebe0',
          crest: '#fef3c7',
          cloud: '#fde68a',
        };
      case 'swamp':
        return {
          top: '#042414',
          mid: '#0f766e',
          horizon: '#6ee7b7',
          sun: '#a7f3d0',
          fog: '#0d4f43',
          mBase: '#134e4a',
          mSnow: '#d1fae5',
          aurA: '#34d399',
          aurB: '#2dd4bf',
          aurC: '#a7f3d0',
          valley: '#5eead4',
          midGround: '#ecfdf5',
          crest: '#d1fae5',
          cloud: '#a7f3d0',
        };
      case 'afterparty':
        return {
          top: '#180a2e',
          mid: '#6d28d9',
          horizon: '#f472b6',
          sun: '#f9a8d4',
          fog: '#3b1c63',
          mBase: '#2e1065',
          mSnow: '#f5d0fe',
          aurA: '#f472b6',
          aurB: '#38bdf8',
          aurC: '#c084fc',
          valley: '#a78bfa',
          midGround: '#f5f3ff',
          crest: '#fae8ff',
          cloud: '#f5d0fe',
        };
      default:
        return {
          top: '#070c22',
          mid: '#1d4ed8',
          horizon: '#67e8f9',
          sun: '#e0f2fe',
          fog: '#172d5e',
          mBase: '#1e293b',
          mSnow: '#e0f2fe',
          aurA: '#22d3ee',
          aurB: '#a855f7',
          aurC: '#34d399',
          valley: '#93c5fd',
          midGround: '#f1f5f9',
          crest: '#fae8ff',
          cloud: '#bae6fd',
        };
    }
  }, [tundraBiome]);

  const bossBear = useMemo(
    () => getBearForAdventureNumber(adventureBearNum),
    [adventureBearNum]
  );
  const bossGroupRef = useRef<THREE.Group>(null);
  const snowSet = useMemo(() => createPaintedSnowSet(), []);

  // Sprawling 340x340 displaced 3D tundra terrain
  const terrainGeo = useMemo(() => {
    const geo = new THREE.PlaneGeometry(340, 340, 112, 112);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const valleyCol = new THREE.Color(biomeColors.valley);
    const midCol = new THREE.Color(biomeColors.midGround);
    const crestCol = new THREE.Color(biomeColors.crest);
    const tmp = new THREE.Color();

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const y = getTundraHeight(x, z);
      pos.setY(i, y);

      if (y < 0.2) {
        const t = Math.max(0, Math.min(1, (y + 2.6) / 2.8));
        tmp.copy(valleyCol).lerp(midCol, t);
      } else {
        const t = Math.max(0, Math.min(1, y / 5.5));
        tmp.copy(midCol).lerp(crestCol, t);
      }
      colors[i * 3] = tmp.r;
      colors[i * 3 + 1] = tmp.g;
      colors[i * 3 + 2] = tmp.b;
    }

    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    return geo;
  }, [biomeColors.valley, biomeColors.midGround, biomeColors.crest]);

  const [collectedShardIds, setCollectedShardIds] = useState<string[]>([]);
  const shards = useMemo<ShardData[]>(() => {
    const out: ShardData[] = [];
    zones.forEach((z) => {
      for (let i = 0; i < z.totalShards; i++) {
        const ang = (i / z.totalShards) * Math.PI * 2 + 0.5;
        out.push({
          id: `${z.id}-shard-${i}`,
          zoneId: z.id,
          x: z.position[0] + Math.cos(ang) * 7.5,
          z: z.position[2] + Math.sin(ang) * 7.5,
          color: z.color,
          noteIndex: i,
        });
      }
    });
    return out;
  }, [zones]);

  // Dynamic bounded Shirley roster from all 166 Shirleys: 3 random Regular Shirleys + 1 real Legacy Shirley (wallet address in filename)
  const shirleys = useMemo<ShirleySpawn[]>(() => {
    const regularPool = CATALOG.shirleys.filter((s) => !isLegacyShirleyItem(s));
    const legacyPool = CATALOG.shirleys.filter((s) => isLegacyShirleyItem(s));

    const pickDistinct = (pool: typeof CATALOG.shirleys, count: number) => {
      const copy = [...pool];
      for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
      }
      return copy.slice(0, Math.min(count, copy.length));
    };

    const chosenRegular = pickDistinct(regularPool, 3);
    const chosenLegacy = pickDistinct(legacyPool, 1);

    const regSpawns: Array<[number, number]> = [
      [-16 + (Math.random() - 0.5) * 10, -8 + (Math.random() - 0.5) * 10],
      [18 + (Math.random() - 0.5) * 10, -26 + (Math.random() - 0.5) * 10],
      [-20 + (Math.random() - 0.5) * 12, -48 + (Math.random() - 0.5) * 10],
    ];
    const legSpawn: [number, number] = [
      28 + (Math.random() - 0.5) * 10,
      -42 + (Math.random() - 0.5) * 12,
    ];

    const out: ShirleySpawn[] = chosenRegular.map((s, idx) => ({
      id: `sh-reg-${s.num}-${adventureBearNum}-${idx}`,
      name: s.name,
      imageUrl: s.imageUrl,
      originalImageUrl: s.originalImageUrl,
      isLegacy: false,
      startX: regSpawns[idx][0],
      startZ: regSpawns[idx][1],
    }));

    if (chosenLegacy[0]) {
      const leg = chosenLegacy[0];
      out.push({
        id: `sh-legacy-${leg.num}-${adventureBearNum}`,
        name: leg.name,
        imageUrl: leg.imageUrl,
        originalImageUrl: leg.originalImageUrl,
        isLegacy: true,
        startX: legSpawn[0],
        startZ: legSpawn[1],
      });
    }
    return out;
  }, [adventureBearNum]);

  const [collectedLmoIds, setCollectedLmoIds] = useState<string[]>([]);
  const lmoFinds = useMemo<LmoFind[]>(() => {
    const pick = (i: number) => CATALOG.lmoTokens[i % CATALOG.lmoTokens.length];
    return [
      { id: 'lmo-1', name: pick(0).name, imageUrl: pick(0).imageUrl, x: -16, z: 4, scaleDelta: 0.14 },
      { id: 'lmo-2', name: pick(1).name, imageUrl: pick(1).imageUrl, x: 18, z: 2, scaleDelta: -0.12 },
      { id: 'lmo-3', name: pick(2).name, imageUrl: pick(2).imageUrl, x: -24, z: -42, scaleDelta: 0.16 },
    ];
  }, []);

  const echoPillars = useMemo(
    () => [
      { idx: 0, x: -8.5, z: ECHO_PILLAR_Z, color: '#38bdf8', label: 'C' },
      { idx: 1, x: 0, z: ECHO_PILLAR_Z, color: '#f59e0b', label: 'E' },
      { idx: 2, x: 8.5, z: ECHO_PILLAR_Z, color: '#22c55e', label: 'G' },
    ],
    []
  );
  const pillarCd = useRef(0);

  const trees = useMemo(() => {
    const pts: Array<[number, number, number, number]> = [];
    for (let i = 0; i < 64; i++) {
      const ang = (i / 64) * Math.PI * 2;
      const dist = 68 + (i % 5) * 12.5;
      const x = Math.cos(ang) * dist;
      const z = Math.sin(ang) * dist - 28;
      const scale = 1.05 + (i % 3) * 0.38;
      pts.push([x, getTundraHeight(x, z) - 0.2, z, scale]);
    }
    return pts;
  }, []);

  const crystals = useMemo<Array<[number, number, string, number]>>(
    () => [
      [-26, 6, '#38bdf8', 1.45],
      [26, 8, '#a855f7', 1.25],
      [-46, -24, '#22d3ee', 1.75],
      [48, -22, '#f59e0b', 1.55],
      [-26, -60, '#34d399', 1.35],
      [26, -60, '#38bdf8', 1.45],
      [-22, -88, '#f43f5e', 1.6],
      [22, -88, '#facc15', 1.6],
    ],
    []
  );

  // Trail lanterns guiding players across the vast musical adventure
  const trailLanterns = useMemo<Array<[number, number, string]>>(
    () => [
      [-5.5, 18, '#fde68a'],
      [5.5, 18, '#fde68a'],
      [-6.5, 0, '#38bdf8'],
      [6.5, 0, '#f59e0b'],
      [-7.5, -20, '#38bdf8'],
      [7.5, -20, '#f59e0b'],
      [-8.5, -42, '#22c55e'],
      [8.5, -42, '#22c55e'],
      [-9.0, -64, '#a855f7'],
      [9.0, -64, '#a855f7'],
    ],
    []
  );

  const shardRefs = useRef<Record<string, THREE.Group | null>>({});

  useEffect(() => {
    setCollectedShardIds([]);
    setCollectedLmoIds([]);
    bossArenaTriggeredRef.current = false;
    const sy = getTundraHeight(0, 12);
    playerPos.current.set(0, sy, 12);
    playerVel.current.set(0, 0, 0);
    airHeightRef.current = 0;

    // In-Between Realm plays its full episode continuously right on arrival
    if (stage.isInBetweenRealm) {
      setHologramLoop(true);
      setHologramOpen(true);
    }
  }, [adventureBearNum, inBetweenRealm, stage.isInBetweenRealm, setHologramLoop, setHologramOpen]);

  const triggerJumpWave = (x: number, y: number, z: number) => {
    if (jumpWaveRef.current) {
      jumpWaveRef.current.position.set(x, y + 0.14, z);
      jumpWaveProgress.current = 0;
    }
  };

  const bossCueTex = useMemo(() => {
    const meta = BOSS_ARCHETYPE_META[effectiveBossKind];
    const stepText = `${bossPuzzleStep + 1}/${bossPuzzleSeq.length}`;
    if (effectiveBossKind === 'fashion') {
      const sw = FASHION_SWATCH_PADS[activeBossTargetPad];
      return getBossCueTexture(`FASHION COUTURE · ${stepText}`, `MATCH: ${sw.title}`, sw.color);
    }
    if (effectiveBossKind === 'rhythm') {
      return getBossCueTexture(`TEMPO PULSE (${bossBpm} BPM) · ${stepText}`, 'STEP LIT PAD ON GOLD BEAT!', '#facc15');
    }
    if (effectiveBossKind === 'mosaic') {
      return getBossCueTexture(`SYMMETRY WEAVE · ${stepText}`, 'FIND THE CONTRAST PRISM TILE!', '#34d399');
    }
    if (effectiveBossKind === 'echo_dance') {
      return getBossCueTexture(`SPOTLIGHT CHOREO · ${stepText}`, 'JUMP INSIDE THE SPOTLIGHT BEAM!', '#fb923c');
    }
    const pad = MUSICAL_BOSS_PADS[activeBossTargetPad];
    return getBossCueTexture(`${meta.badge} BOSS · ${stepText}`, `HIT PAD: ${pad.label} (${bossBear.name})`, pad.color);
  }, [effectiveBossKind, bossBpm, activeBossTargetPad, bossPuzzleStep, bossPuzzleSeq.length, bossBear.name]);

  useFrame((state, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const t = state.clock.elapsedTime;
    const k = keys.current;
    const isDash = Boolean(k['ShiftLeft'] || k['ShiftRight']);
    const baseSpeed = (10.6 * gait.speedMult) / Math.max(0.85, cubeScale * 0.78);
    playerBaseSpeedRef.current = baseSpeed;
    const moveSpeed = baseSpeed * (isDash ? gait.dashMult : 1.0);

    if (portalOuterRef.current) {
      portalOuterRef.current.rotation.z = t * (gateUnlocked ? 1.85 : 0.35);
    }
    if (portalInnerRef.current) {
      portalInnerRef.current.rotation.z = -t * (gateUnlocked ? 2.4 : 0.5);
    }

    if (jumpWaveRef.current && jumpWaveProgress.current < 1) {
      jumpWaveProgress.current = Math.min(1, jumpWaveProgress.current + dt * 2.6);
      const u = jumpWaveProgress.current;
      const sc = 1.2 + u * 3.4 * gait.reachMult;
      jumpWaveRef.current.scale.set(sc, sc, 1);
      const mat = jumpWaveRef.current.material as THREE.MeshBasicMaterial;
      mat.opacity = (1 - u) * 0.65;
    }

    camera.getWorldDirection(scratch.fwd);
    scratch.fwd.y = 0;
    if (scratch.fwd.lengthSq() > 0.0001) scratch.fwd.normalize();
    scratch.right.crossVectors(scratch.fwd, scratch.up).normalize();

    scratch.move.set(0, 0, 0);
    if (k['KeyW'] || k['ArrowUp']) scratch.move.add(scratch.fwd);
    if (k['KeyS'] || k['ArrowDown']) scratch.move.sub(scratch.fwd);
    if (k['KeyD'] || k['ArrowRight']) scratch.move.add(scratch.right);
    if (k['KeyA'] || k['ArrowLeft']) scratch.move.sub(scratch.right);

    if (scratch.move.lengthSq() > 0.001) {
      scratch.move.normalize();
      playerVel.current.x = THREE.MathUtils.lerp(playerVel.current.x, scratch.move.x * moveSpeed, 0.22);
      playerVel.current.z = THREE.MathUtils.lerp(playerVel.current.z, scratch.move.z * moveSpeed, 0.22);
    } else {
      playerVel.current.x = THREE.MathUtils.lerp(playerVel.current.x, 0, 0.18);
      playerVel.current.z = THREE.MathUtils.lerp(playerVel.current.z, 0, 0.18);
    }

    const nextX = Math.max(-TUNDRA_PLAYABLE_LIMIT, Math.min(TUNDRA_PLAYABLE_LIMIT, playerPos.current.x + playerVel.current.x * dt));
    const nextZ = Math.max(-TUNDRA_PLAYABLE_LIMIT, Math.min(48, playerPos.current.z + playerVel.current.z * dt));
    const groundY = getTundraHeight(nextX, nextZ);

    const grounded = playerPos.current.y <= groundY + 0.08 && playerVel.current.y <= 0.1;
    if (grounded) {
      coyoteTimer.current = 0.11;
      airJumpsUsed.current = 0;
    } else {
      coyoteTimer.current = Math.max(0, coyoteTimer.current - dt);
    }

    if (jumpQueued.current > 0) jumpQueued.current = Math.max(0, jumpQueued.current - dt);
    const wantsJump = jumpQueued.current > 0 || (k['Space'] && grounded);
    if (wantsJump) {
      if (coyoteTimer.current > 0) {
        playerVel.current.y = 12.4 * gait.jumpMult;
        coyoteTimer.current = 0;
        jumpQueued.current = 0;
        triggerJumpWave(nextX, groundY, nextZ);
        audioEngine.playNote('E5', '16n');
      } else if (gait.canDoubleJump && airJumpsUsed.current < 1 && jumpQueued.current > 0) {
        playerVel.current.y = 11.6 * gait.jumpMult;
        airJumpsUsed.current += 1;
        jumpQueued.current = 0;
        triggerJumpWave(nextX, playerPos.current.y, nextZ);
        audioEngine.playNote('A5', '16n');
      }
    }
    playerVel.current.y -= 28 * dt;

    playerPos.current.x = nextX;
    playerPos.current.z = nextZ;
    playerPos.current.y += playerVel.current.y * dt;

    if (playerPos.current.y <= groundY) {
      if (wasAirborne.current) {
        triggerJumpWave(playerPos.current.x, groundY, playerPos.current.z);
        addSplatter(playerPos.current.x, playerPos.current.z, palette.accent, 1.3 * cubeScale * gait.reachMult);
      }
      playerPos.current.y = groundY;
      playerVel.current.y = 0;
      wasAirborne.current = false;
    } else if (playerPos.current.y > groundY + 0.25) {
      wasAirborne.current = true;
    }

    airHeightRef.current = Math.max(0, playerPos.current.y - groundY);
    const planarSpeed = Math.hypot(playerVel.current.x, playerVel.current.z);
    isDashingRef.current = isDash && planarSpeed > 2.2;

    if (playerGroup.current) {
      playerGroup.current.position.set(playerPos.current.x, groundY, playerPos.current.z);
    }

    splatterTimer.current -= dt;
    if (planarSpeed > 1.8 && splatterTimer.current <= 0 && playerPos.current.y < groundY + 0.2) {
      splatterTimer.current = 0.24;
      addSplatter(playerPos.current.x, playerPos.current.z, palette.accent, (0.65 + cubeScale * 0.25) * gait.reachMult);
    }

    // Orbit camera (Q/R rotate, Hold Y + Drag free-look, wheel zoom)
    stepOrbit(dt, k);
    const camPull = bodyBlocks.length >= 7 ? 4.8 : bodyBlocks.length >= 4 ? 3.0 : bodyBlocks.length > 1 ? 1.5 : 0;
    const lookY = playerPos.current.y + 1.8 + camPull * 0.15;
    computeCameraPos(playerPos.current.x, lookY, playerPos.current.z, 15.8 + camPull, scratch.desiredCam);
    camera.position.lerp(scratch.desiredCam, 0.14);
    camera.lookAt(playerPos.current.x, lookY, playerPos.current.z);

    // Musical Zones + Boss Zone Stealth (Legacy Shirleys ignore player in BOTH Musical Zones & the Boss Zone!)
    let foundZoneId: string | null = null;
    for (const z of zones) {
      const d = Math.hypot(playerPos.current.x - z.position[0], playerPos.current.z - z.position[2]);
      if (d < z.radius) {
        foundZoneId = z.id;
        audioEngine.setZoneGroove(z.id, z.bpm, z.notes, 1 + (z.collected ? 1 : 0));
        break;
      }
    }
    const distBossArena = Math.hypot(
      playerPos.current.x - BOSS_ARENA_CENTER.x,
      playerPos.current.z - BOSS_ARENA_CENTER.z
    );
    const inBossZone = distBossArena < BOSS_ZONE_RADIUS;
    playerInZoneRef.current = foundZoneId !== null || inBossZone;
    setPlayerInBossZone(inBossZone);

    if (foundZoneId !== activeZoneId) {
      setActiveZoneId(foundZoneId);
      if (!foundZoneId) audioEngine.stopAll();
    }

    // Collectible Shards
    const pickupReach = 2.05 * gait.reachMult;
    for (const sh of shards) {
      const grp = shardRefs.current[sh.id];
      if (grp) {
        grp.position.y = getTundraHeight(sh.x, sh.z) + 1.35 + Math.sin(t * 3.0 + sh.x) * 0.28;
        grp.rotation.y = t * 1.6;
      }
      if (!collectedShardIds.includes(sh.id)) {
        const d = Math.hypot(playerPos.current.x - sh.x, playerPos.current.z - sh.z);
        if (d < pickupReach) {
          setCollectedShardIds((prev) => (prev.includes(sh.id) ? prev : [...prev, sh.id]));
          collectShard(sh.zoneId);
          audioEngine.playShardPickup(sh.noteIndex + collectedShardIds.length);
          addSplatter(sh.x, sh.z, sh.color, 2.3);
        }
      }
    }

    // LMO Ownership Finds
    for (const lf of lmoFinds) {
      if (!collectedLmoIds.includes(lf.id)) {
        const d = Math.hypot(playerPos.current.x - lf.x, playerPos.current.z - lf.z);
        if (d < pickupReach) {
          setCollectedLmoIds((prev) => (prev.includes(lf.id) ? prev : [...prev, lf.id]));
          collectLmoPickup(lf.scaleDelta);
          audioEngine.playBounce();
          addSplatter(lf.x, lf.z, '#facc15', 2.4);
        }
      }
    }

    // Echo-Lock Pillars (unlocks portal on non-boss sections)
    if (pillarCd.current > 0) pillarCd.current -= dt;
    if (pillarCd.current <= 0 && !gateUnlocked && !stage.isBossStage) {
      for (const p of echoPillars) {
        const d = Math.hypot(playerPos.current.x - p.x, playerPos.current.z - p.z);
        if (d < 2.3 * gait.reachMult) {
          pillarCd.current = 0.85;
          const result = pressEchoPillar(p.idx);
          if (result === 'unlocked') audioEngine.playGateOpen();
          else if (result === 'hit') audioEngine.playNote(['C5', 'E5', 'G5'][p.idx], '4n');
          else audioEngine.playShirleyBonk();
          addSplatter(p.x, p.z, p.color, 2.2);
          break;
        }
      }
    }

    // Boss Arena auto-triggers Holographic YouTube Pop-Up on repeat!
    if (inBossZone && !bossDefeated && !bossArenaTriggeredRef.current) {
      bossArenaTriggeredRef.current = true;
      setHologramLoop(true);
      setHologramOpen(true);
    }

    // Rhythm Pulse Ring animation for Tempo Pulse Boss
    const beatsPerSec = bossBpm / 60;
    const beatPhase = (t * beatsPerSec * 0.5) % 1;
    const onBeat = beatPhase >= 0.72 || beatPhase <= 0.16;
    rhythmOnBeatRef.current = onBeat;
    if (rhythmRingRef.current) {
      const rScale = 0.25 + beatPhase * 0.92;
      rhythmRingRef.current.scale.set(rScale, rScale, 1);
      const rMat = rhythmRingRef.current.material as THREE.MeshBasicMaterial;
      rMat.color.set(onBeat ? '#facc15' : '#38bdf8');
      rMat.opacity = onBeat ? 0.92 : 0.42;
    }

    // Boss Bear Animation & 5 Distinct Boss Puzzle Mechanics
    if (bossPadCd.current > 0) bossPadCd.current -= dt;
    if (bossGroupRef.current && !bossDefeated) {
      const bx = BOSS_ARENA_CENTER.x + Math.sin(t * 0.75) * 4.2;
      const bz = BOSS_ARENA_CENTER.z + Math.cos(t * 0.55) * 1.8;
      const by = getTundraHeight(bx, bz);
      bossGroupRef.current.position.set(bx, by, bz);

      if (bossPadCd.current <= 0) {
        const pads = effectiveBossKind === 'fashion' ? FASHION_SWATCH_PADS : MUSICAL_BOSS_PADS;
        for (const pad of pads) {
          const px = BOSS_ARENA_CENTER.x + pad.dx;
          const pz = BOSS_ARENA_CENTER.z + pad.dz;
          const d = Math.hypot(playerPos.current.x - px, playerPos.current.z - pz);
          if (d < 2.55 * gait.reachMult) {
            // Spotlight Choreo requires jumping inside the spotlight!
            if (effectiveBossKind === 'echo_dance' && pad.idx === activeBossTargetPad && airHeightRef.current < 0.35) {
              continue;
            }
            bossPadCd.current = 0.85;

            if (pad.idx === activeBossTargetPad) {
              if (effectiveBossKind === 'rhythm' && !rhythmOnBeatRef.current) {
                audioEngine.playShirleyBonk();
                setToast('OFF-BEAT! Step when the pulsing ring flashes GOLD!');
                break;
              }
              audioEngine.playNote(MUSICAL_BOSS_PADS[pad.idx].note, '4n');
              addSplatter(px, pz, pad.color, 2.8);
              const nextStep = bossPuzzleStep + 1;
              if (nextStep >= bossPuzzleSeq.length) {
                setBossPuzzleStep(0);
                hitBoss();
                audioEngine.playGateOpen();
                addSplatter(bx, bz, '#facc15', 4.0);
              } else {
                setBossPuzzleStep(nextStep);
                const okMsg: Record<typeof effectiveBossKind, string> = {
                  musical: `Harmonic Note ${nextStep}/${bossPuzzleSeq.length}!`,
                  fashion: `Runway Match ${nextStep}/${bossPuzzleSeq.length}!`,
                  rhythm: `ON-BEAT DROP ${nextStep}/${bossPuzzleSeq.length}!`,
                  mosaic: `Contrast Prism ${nextStep}/${bossPuzzleSeq.length}!`,
                  echo_dance: `Spotlight Leap ${nextStep}/${bossPuzzleSeq.length}!`,
                };
                setToast(okMsg[effectiveBossKind]);
              }
            } else {
              setBossPuzzleStep(0);
              audioEngine.playShirleyBonk();
              const missMsg: Record<typeof effectiveBossKind, string> = {
                musical: 'Off-key! Follow the glowing harmonic pad.',
                fashion: 'Fashion Clash! Match the target swatch above the Boss.',
                rhythm: 'Wrong pad! Watch the glowing Beat Drop pad.',
                mosaic: 'Matching tile! Step on the ONE contrasting prism color.',
                echo_dance: 'Missed the spotlight! Chase the glowing stage beam & jump!',
              };
              setToast(missMsg[effectiveBossKind]);
            }
            break;
          }
        }
      }
    }

    // Aurora Portal advances to next YouTube Short / Boss / In-Between Realm!
    if (portalCd.current > 0) portalCd.current -= dt;
    if (gateUnlocked && portalCd.current <= 0) {
      const pd = Math.hypot(playerPos.current.x, playerPos.current.z - PORTAL_Z);
      if (pd < 4.2) {
        portalCd.current = 3.0;
        audioEngine.playGateOpen();
        advanceAdventureSection();
      }
    }
  });

  const cavernY = getTundraHeight(0, 34);
  const portalY = getTundraHeight(0, PORTAL_Z);

  return (
    <group>
      {/* Sky Dome, Fog, Aurora, Clouds & Massive Mountain Perimeter */}
      <SkyDome
        topColor={biomeColors.top}
        midColor={biomeColors.mid}
        horizonColor={biomeColors.horizon}
        sunColor={biomeColors.sun}
        sunDir={[0.38, 0.25, -0.89]}
      />
      <fog attach="fog" args={[biomeColors.fog, 68, 215]} />
      <Stars radius={165} depth={48} count={1400} factor={4.0} saturation={0.4} fade speed={0.45} />
      <AuroraCurtains colorA={biomeColors.aurA} colorB={biomeColors.aurB} colorC={biomeColors.aurC} />
      <CloudRibbons radius={155} altitude={46} color={biomeColors.cloud} opacity={0.18} />
      <MountainRing radius={146} count={30} baseColor={biomeColors.mBase} snowColor={biomeColors.mSnow} minH={26} maxH={54} />

      <Environment resolution={64} frames={1}>
        <Lightformer intensity={2.2} color={biomeColors.aurA} position={[0, 22, -60]} scale={[56, 14, 1]} />
        <Lightformer intensity={1.9} color={biomeColors.aurB} position={[-35, 18, -32]} scale={[32, 12, 1]} />
        <Lightformer intensity={1.5} color="#fff7ed" position={[26, 26, 22]} scale={[26, 14, 1]} />
      </Environment>

      <hemisphereLight args={[stage.isInBetweenRealm ? '#ff4d94' : '#bae6fd', '#1e293b', 0.96]} />
      <directionalLight
        position={[30, 44, 24]}
        intensity={stage.isInBetweenRealm ? 1.45 : 1.78}
        color={stage.isInBetweenRealm ? '#f0abfc' : '#fef3c7'}
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-bias={-0.0004}
        shadow-normalBias={0.04}
        shadow-camera-left={-60}
        shadow-camera-right={60}
        shadow-camera-top={60}
        shadow-camera-bottom={-60}
      />
      <pointLight position={[0, 14, -84]} intensity={3.8} distance={55} color={biomeColors.aurA} />
      <pointLight position={[34, 8, -14]} intensity={2.5} distance={38} color="#f59e0b" />
      <pointLight position={[-32, 8, -18]} intensity={2.5} distance={38} color="#22d3ee" />

      <Sparkles
        count={150}
        scale={[150, 26, 150]}
        position={[0, 11, -36]}
        size={3.4}
        speed={stage.isInBetweenRealm ? 0.95 : 0.45}
        color={stage.isInBetweenRealm ? '#ff006e' : '#f0f9ff'}
        opacity={0.78}
      />

      {/* Sprawling Rolling 3D Tundra Terrain */}
      <mesh geometry={terrainGeo} receiveShadow>
        <meshStandardMaterial
          map={snowSet.map}
          bumpMap={snowSet.bumpMap}
          bumpScale={0.22}
          vertexColors
          roughness={0.74}
          metalness={stage.isInBetweenRealm ? 0.25 : 0.06}
        />
      </mesh>

      {/* Jump Shockwave Ring */}
      <mesh ref={jumpWaveRef} rotation={[-Math.PI / 2, 0, 0]} position={[0, -50, 0]}>
        <ringGeometry args={[0.72, 1.0, 28]} />
        <meshBasicMaterial color={palette.accent} transparent opacity={0} depthWrite={false} side={THREE.DoubleSide} />
      </mesh>

      {/* Glowing Pathway Stones stretching north toward the Boss Plateau */}
      {Array.from({ length: 18 }).map((_, i) => {
        const sx = Math.sin(i * 0.5) * 1.8;
        const sz = 22 - i * 6.0;
        const sy = getTundraHeight(sx, sz) + 0.08;
        return (
          <mesh key={i} position={[sx, sy, sz]} rotation={[-Math.PI / 2, 0, i * 0.2]}>
            <circleGeometry args={[1.45 - (i % 2) * 0.2, 7]} />
            <meshStandardMaterial
              color={stage.isInBetweenRealm ? '#f472b6' : '#bae6fd'}
              emissive={stage.isInBetweenRealm ? '#ff006e' : '#38bdf8'}
              emissiveIntensity={0.42}
              roughness={0.5}
            />
          </mesh>
        );
      })}

      {/* Guiding Frost-Wood Pathway Lantern Posts */}
      {trailLanterns.map(([lx, lz, lcol], i) => {
        const ly = getTundraHeight(lx, lz);
        const lanternColor = stage.isInBetweenRealm ? '#00f5d4' : lcol;
        return (
          <group key={i} position={[lx, ly, lz]}>
            <mesh position={[0, 1.35, 0]}>
              <cylinderGeometry args={[0.1, 0.14, 2.7, 6]} />
              <meshStandardMaterial color="#475569" roughness={0.8} metalness={0.25} />
            </mesh>
            <mesh position={[0, 2.85, 0]}>
              <octahedronGeometry args={[0.38, 0]} />
              <meshStandardMaterial color={lanternColor} emissive={lanternColor} emissiveIntensity={1.6} roughness={0.15} />
            </mesh>
            <mesh position={[0, 3.2, 0]}>
              <coneGeometry args={[0.45, 0.36, 6]} />
              <meshStandardMaterial color="#1e293b" roughness={0.6} />
            </mesh>
          </group>
        );
      })}

      {/* Sculpted Vaulted Frost Cavern Awakening Arch */}
      <group position={[0, cavernY, 34]}>
        <mesh position={[-7.8, 3.8, 0]}>
          <dodecahedronGeometry args={[3.8, 0]} />
          <meshStandardMaterial color="#334155" roughness={0.86} flatShading />
        </mesh>
        <mesh position={[7.8, 3.8, 0]}>
          <dodecahedronGeometry args={[3.8, 0]} />
          <meshStandardMaterial color="#334155" roughness={0.86} flatShading />
        </mesh>
        <mesh position={[-4.5, 6.4, -0.3]}>
          <dodecahedronGeometry args={[2.8, 0]} />
          <meshStandardMaterial color="#475569" roughness={0.84} flatShading />
        </mesh>
        <mesh position={[4.5, 6.4, -0.3]}>
          <dodecahedronGeometry args={[2.8, 0]} />
          <meshStandardMaterial color="#475569" roughness={0.84} flatShading />
        </mesh>
        <mesh position={[0, 7.6, -0.5]}>
          <dodecahedronGeometry args={[3.6, 0]} />
          <meshStandardMaterial color="#64748b" roughness={0.8} flatShading />
        </mesh>
        {[-3.2, -1.3, 0.5, 2.4].map((ix, idx) => (
          <mesh key={idx} position={[ix, 5.1 - (idx % 2) * 0.35, -0.4]} rotation={[Math.PI, 0, 0]}>
            <coneGeometry args={[0.34, 1.95 + (idx % 2) * 0.45, 5]} />
            <meshPhysicalMaterial
              color="#bae6fd"
              emissive="#38bdf8"
              emissiveIntensity={0.45}
              roughness={0.08}
              clearcoat={1}
              transparent
              opacity={0.84}
            />
          </mesh>
        ))}
        <pointLight position={[0, 3.8, -2]} intensity={2.8} distance={22} color="#fde68a" />
      </group>

      {/* Isolated Reactive Color-Bleeding Footprints */}
      <TundraSplatterLayer />

      {/* Sprawling Musical Zone Shrines (also grant Stealth Sanctuary from Legacy Shirleys!) */}
      {zones.map((z) => {
        const zy = getTundraHeight(z.position[0], z.position[2]) + 0.14;
        const isActive = activeZoneId === z.id;
        return (
          <group key={z.id} position={[z.position[0], zy, z.position[2]]}>
            <mesh rotation={[-Math.PI / 2, 0, 0]}>
              <ringGeometry args={[z.radius - 0.55, z.radius, 56]} />
              <meshBasicMaterial color={z.color} transparent opacity={isActive ? 0.9 : 0.42} side={THREE.DoubleSide} />
            </mesh>
            <mesh rotation={[-Math.PI / 2, 0, 0]}>
              <ringGeometry args={[2.2, 2.6, 32]} />
              <meshBasicMaterial color={z.color} transparent opacity={isActive ? 0.85 : 0.4} side={THREE.DoubleSide} />
            </mesh>
            <mesh rotation={[-Math.PI / 2, 0, 0]}>
              <circleGeometry args={[z.radius, 48]} />
              <meshBasicMaterial color={z.color} transparent opacity={isActive ? 0.17 : 0.06} depthWrite={false} />
            </mesh>
            <mesh position={[0, 0.35, 0]}>
              <cylinderGeometry args={[1.2, 1.45, 0.7, 8]} />
              <meshStandardMaterial color="#1e293b" roughness={0.65} metalness={0.35} />
            </mesh>
            <mesh position={[0, 2.8, 0]}>
              <octahedronGeometry args={[0.64, 0]} />
              <meshStandardMaterial color={z.color} emissive={z.color} emissiveIntensity={isActive ? 1.7 : 0.75} roughness={0.14} />
            </mesh>
            {isActive && (
              <mesh position={[0, 16, 0]}>
                <cylinderGeometry args={[1.8, 2.8, 32, 16, 1, true]} />
                <meshBasicMaterial
                  color={z.color}
                  transparent
                  opacity={0.16}
                  blending={THREE.AdditiveBlending}
                  depthWrite={false}
                  side={THREE.DoubleSide}
                />
              </mesh>
            )}
          </group>
        );
      })}

      {/* Collectible Song Shards */}
      {shards.map((sh) => {
        if (collectedShardIds.includes(sh.id)) return null;
        return (
          <group
            key={sh.id}
            ref={(el) => {
              shardRefs.current[sh.id] = el;
            }}
            position={[sh.x, getTundraHeight(sh.x, sh.z) + 1.35, sh.z]}
          >
            <mesh castShadow={false}>
              <octahedronGeometry args={[0.72, 0]} />
              <meshStandardMaterial color={sh.color} emissive={sh.color} emissiveIntensity={0.95} roughness={0.12} metalness={0.45} />
            </mesh>
            <mesh rotation={[Math.PI / 2.4, 0, 0]}>
              <torusGeometry args={[0.96, 0.05, 8, 24]} />
              <meshBasicMaterial color="#ffffff" transparent opacity={0.72} />
            </mesh>
          </group>
        );
      })}

      {/* LMO Ownership Finds */}
      {lmoFinds.map((lf) => {
        if (collectedLmoIds.includes(lf.id)) return null;
        const ly = getTundraHeight(lf.x, lf.z);
        return (
          <group key={lf.id} position={[lf.x, ly + 1.25, lf.z]}>
            <mesh castShadow={false}>
              <dodecahedronGeometry args={[0.78, 0]} />
              <meshStandardMaterial color="#fbbf24" emissive="#d97706" emissiveIntensity={0.72} metalness={0.94} roughness={0.12} />
            </mesh>
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -1.08, 0]}>
              <ringGeometry args={[0.92, 1.28, 28]} />
              <meshBasicMaterial color="#fde047" transparent opacity={0.75} side={THREE.DoubleSide} />
            </mesh>
          </group>
        );
      })}

      {/* Dynamic Elemental Regular & Spiked Legacy Shirleys */}
      {shirleys.map((s) => (
        <ShirleyEnemy
          key={s.id}
          data={s}
          levelIndex={stage.levelNumber}
          playerPos={playerPos}
          playerBaseSpeedRef={playerBaseSpeedRef}
          playerInZoneRef={playerInZoneRef}
          zonesRef={zonesRef}
          onBonk={(_id, x, z, isLegacy) => {
            bonkShirley(isLegacy);
            audioEngine.playShirleyBonk();
            addSplatter(x, z, isLegacy ? '#facc15' : '#f43f5e', 2.4);
          }}
        />
      ))}

      {/* Echo-Lock Musical Puzzle Pillars */}
      {!stage.isBossStage &&
        echoPillars.map((p) => {
          const py = getTundraHeight(p.x, p.z);
          const orderIdx = [0, 2, 1].indexOf(p.idx);
          const lit = gateUnlocked || echoProgress > orderIdx;
          return (
            <group key={p.idx} position={[p.x, py, p.z]}>
              <mesh position={[0, 0.25, 0]}>
                <cylinderGeometry args={[1.35, 1.55, 0.5, 6]} />
                <meshStandardMaterial color="#334155" roughness={0.72} />
              </mesh>
              <RoundedBox args={[1.35, 3.8, 1.35]} radius={0.18} position={[0, 2.1, 0]}>
                <meshStandardMaterial
                  color={lit ? p.color : '#334155'}
                  emissive={p.color}
                  emissiveIntensity={lit ? 1.2 : 0.32}
                  roughness={0.28}
                />
              </RoundedBox>
              <mesh position={[0, 4.65, 0]}>
                <octahedronGeometry args={[0.62, 0]} />
                <meshStandardMaterial color={p.color} emissive={p.color} emissiveIntensity={lit ? 1.6 : 0.5} />
              </mesh>
            </group>
          );
        })}

      {/* Northern Boss Arena (5 Unique Boss Puzzle Archetypes + Legacy Shirley Stealth Sanctuary) */}
      {!bossDefeated && (
        <group>
          {/* Boss Arena Floor Ring */}
          <mesh
            position={[BOSS_ARENA_CENTER.x, getTundraHeight(BOSS_ARENA_CENTER.x, BOSS_ARENA_CENTER.z) + 0.14, BOSS_ARENA_CENTER.z]}
            rotation={[-Math.PI / 2, 0, 0]}
          >
            <ringGeometry args={[11.2, 12.1, 48]} />
            <meshBasicMaterial
              color={BOSS_ARCHETYPE_META[effectiveBossKind].color}
              transparent
              opacity={0.76}
              side={THREE.DoubleSide}
            />
          </mesh>

          {/* Expanding Tempo Pulse Beat Ring for Rhythm Boss */}
          {effectiveBossKind === 'rhythm' && (
            <mesh
              ref={rhythmRingRef}
              position={[BOSS_ARENA_CENTER.x, getTundraHeight(BOSS_ARENA_CENTER.x, BOSS_ARENA_CENTER.z) + 0.2, BOSS_ARENA_CENTER.z]}
              rotation={[-Math.PI / 2, 0, 0]}
            >
              <ringGeometry args={[10.2, 11.4, 48]} />
              <meshBasicMaterial color="#facc15" transparent opacity={0.75} side={THREE.DoubleSide} />
            </mesh>
          )}

          {/* 4 Interactive Boss Puzzle Pads tailored per Archetype */}
          {(effectiveBossKind === 'fashion' ? FASHION_SWATCH_PADS : MUSICAL_BOSS_PADS).map((pad) => {
            const px = BOSS_ARENA_CENTER.x + pad.dx;
            const pz = BOSS_ARENA_CENTER.z + pad.dz;
            const py = getTundraHeight(px, pz);
            const isTarget = pad.idx === activeBossTargetPad;
            // For Mosaic Symmetry Weave: 3 tiles share one base color, only the target tile has the loud contrasting accent color!
            const padColor =
              effectiveBossKind === 'mosaic'
                ? isTarget
                  ? '#facc15'
                  : '#6366f1'
                : effectiveBossKind === 'echo_dance'
                ? isTarget
                  ? '#fb923c'
                  : '#334155'
                : pad.color;
            const showBeacon =
              effectiveBossKind === 'mosaic'
                ? false
                : isTarget;
            return (
              <group key={pad.idx} position={[px, py, pz]}>
                <mesh position={[0, 0.25, 0]}>
                  <cylinderGeometry args={[2.0, 2.25, 0.5, effectiveBossKind === 'mosaic' ? 6 : 16]} />
                  <meshStandardMaterial
                    color={padColor}
                    emissive={padColor}
                    emissiveIntensity={isTarget ? 1.55 : effectiveBossKind === 'mosaic' ? 0.55 : 0.25}
                    roughness={0.22}
                    metalness={effectiveBossKind === 'fashion' ? 0.72 : 0.2}
                  />
                </mesh>
                {showBeacon && (
                  <mesh position={[0, 7.5, 0]}>
                    <cylinderGeometry
                      args={[
                        effectiveBossKind === 'echo_dance' ? 1.2 : 0.45,
                        effectiveBossKind === 'echo_dance' ? 2.4 : 1.5,
                        15,
                        14,
                        1,
                        true,
                      ]}
                    />
                    <meshBasicMaterial
                      color={padColor}
                      transparent
                      opacity={effectiveBossKind === 'echo_dance' ? 0.38 : 0.28}
                      blending={THREE.AdditiveBlending}
                      depthWrite={false}
                      side={THREE.DoubleSide}
                    />
                  </mesh>
                )}
              </group>
            );
          })}

          {/* Level Boss Bear Cube + Overhead Puzzle Prompt + Orbiting HP Crystals */}
          <group
            ref={bossGroupRef}
            position={[BOSS_ARENA_CENTER.x, getTundraHeight(BOSS_ARENA_CENTER.x, BOSS_ARENA_CENTER.z), BOSS_ARENA_CENTER.z]}
          >
            <BearCharacter
              imageUrl={bossBear.imageUrl}
              palette={BOSS_PALETTE}
              materialMode={bossBear.isLegacy ? 'gold' : 'metal'}
              scale={1.45}
              isLegacy={bossBear.isLegacy}
              autoHop={BOSS_HOP}
            />
            <sprite position={[0, 5.4, 0]} scale={[7.2, 2.1, 1]}>
              <spriteMaterial map={bossCueTex} transparent depthWrite={false} />
            </sprite>
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.14, 0]}>
              <ringGeometry args={[2.4, 3.0, 32]} />
              <meshBasicMaterial color="#fbbf24" transparent opacity={0.85} side={THREE.DoubleSide} />
            </mesh>
            {Array.from({ length: bossHp }).map((_, i) => {
              const ang = (i / Math.max(1, bossHp)) * Math.PI * 2;
              return (
                <mesh key={i} position={[Math.cos(ang) * 2.8, 4.0, Math.sin(ang) * 2.8]}>
                  <octahedronGeometry args={[0.46, 0]} />
                  <meshStandardMaterial color="#facc15" emissive="#f59e0b" emissiveIntensity={1.4} />
                </mesh>
              );
            })}
          </group>
        </group>
      )}

      {/* Next-Section Aurora Portal Arch */}
      <group position={[0, portalY, PORTAL_Z]}>
        <mesh position={[0, 0.22, 0]}>
          <cylinderGeometry args={[4.6, 5.1, 0.44, 8]} />
          <meshStandardMaterial color="#1e293b" roughness={0.65} metalness={0.35} />
        </mesh>
        <RoundedBox args={[1.5, 7.2, 1.5]} radius={0.2} position={[-3.7, 3.65, 0]}>
          <meshStandardMaterial color="#1e293b" roughness={0.4} metalness={0.45} />
        </RoundedBox>
        <RoundedBox args={[1.5, 7.2, 1.5]} radius={0.2} position={[3.7, 3.65, 0]}>
          <meshStandardMaterial color="#1e293b" roughness={0.4} metalness={0.45} />
        </RoundedBox>
        <RoundedBox args={[9.4, 1.45, 1.7]} radius={0.22} position={[0, 7.2, 0]}>
          <meshStandardMaterial color="#1e293b" roughness={0.4} metalness={0.48} />
        </RoundedBox>
        <mesh position={[0, 8.1, 0]}>
          <octahedronGeometry args={[0.78, 0]} />
          <meshStandardMaterial
            color={gateUnlocked ? '#22d3ee' : '#64748b'}
            emissive={gateUnlocked ? '#22d3ee' : '#334155'}
            emissiveIntensity={gateUnlocked ? 1.8 : 0.35}
          />
        </mesh>
        <mesh ref={portalOuterRef} position={[0, 3.6, 0]}>
          <ringGeometry args={[1.95, 2.85, 28]} />
          <meshBasicMaterial
            color={gateUnlocked ? (stage.isInBetweenRealm ? '#ff006e' : '#22d3ee') : '#64748b'}
            transparent
            opacity={gateUnlocked ? 0.85 : 0.28}
            side={THREE.DoubleSide}
          />
        </mesh>
        <mesh ref={portalInnerRef} position={[0, 3.6, 0.06]}>
          <ringGeometry args={[1.0, 1.7, 18]} />
          <meshBasicMaterial
            color={gateUnlocked ? '#f0abfc' : '#475569'}
            transparent
            opacity={gateUnlocked ? 0.78 : 0.2}
            side={THREE.DoubleSide}
          />
        </mesh>
        <mesh position={[0, 3.6, -0.04]}>
          <circleGeometry args={[2.7, 32]} />
          <meshBasicMaterial
            color={gateUnlocked ? '#a855f7' : '#334155'}
            transparent
            opacity={gateUnlocked ? 0.55 : 0.22}
            side={THREE.DoubleSide}
          />
        </mesh>
        {gateUnlocked && (
          <mesh position={[0, 22, 0]}>
            <cylinderGeometry args={[1.6, 2.8, 42, 16, 1, true]} />
            <meshBasicMaterial
              color={stage.isInBetweenRealm ? '#ff006e' : '#22d3ee'}
              transparent
              opacity={0.24}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
              side={THREE.DoubleSide}
            />
          </mesh>
        )}
      </group>

      {/* Crystal Clusters */}
      {crystals.map(([cx, cz, col, sc], i) => (
        <group key={i} position={[cx, getTundraHeight(cx, cz) - 0.1, cz]} scale={[sc, sc, sc]}>
          <mesh position={[0, 1.15, 0]} rotation={[0.1, 0.3, 0.14]}>
            <coneGeometry args={[0.66, 2.6, 6]} />
            <meshPhysicalMaterial
              color={stage.isInBetweenRealm ? '#00f5d4' : col}
              emissive={stage.isInBetweenRealm ? '#ff006e' : col}
              emissiveIntensity={0.68}
              roughness={0.1}
              metalness={0.2}
              clearcoat={1}
            />
          </mesh>
          <mesh position={[0.65, 0.72, 0.2]} rotation={[0, 0, -0.35]}>
            <coneGeometry args={[0.42, 1.65, 6]} />
            <meshPhysicalMaterial color={col} emissive={col} emissiveIntensity={0.55} roughness={0.12} clearcoat={1} />
          </mesh>
        </group>
      ))}

      {/* Snow-Laden Tundra Pines */}
      {trees.map(([x, y, z, s], i) => (
        <group key={i} position={[x, y, z]} scale={[s, s, s]}>
          <mesh position={[0, 1.2, 0]}>
            <cylinderGeometry args={[0.26, 0.38, 2.4, 7]} />
            <meshStandardMaterial color="#78350f" roughness={0.92} />
          </mesh>
          <mesh position={[0, 2.8, 0]}>
            <coneGeometry args={[2.2, 2.8, 7]} />
            <meshStandardMaterial
              color={stage.isInBetweenRealm ? '#4a044e' : i % 2 === 0 ? '#0f766e' : '#115e59'}
              roughness={0.85}
              flatShading
            />
          </mesh>
          <mesh position={[0, 4.3, 0]}>
            <coneGeometry args={[1.65, 2.5, 7]} />
            <meshStandardMaterial color={stage.isInBetweenRealm ? '#701a75' : '#0d9488'} roughness={0.82} flatShading />
          </mesh>
          <mesh position={[0, 5.55, 0]}>
            <coneGeometry args={[1.1, 2.0, 7]} />
            <meshStandardMaterial color={stage.isInBetweenRealm ? '#ff4d94' : '#e0f2fe'} roughness={0.76} flatShading />
          </mesh>
        </group>
      ))}

      {/* Custom Builder Props */}
      {customProps.map((cp) => {
        const y = getTundraHeight(cp.x, cp.z);
        if (cp.kind === 'crystal') {
          return (
            <mesh key={cp.id} position={[cp.x, y + 1.15, cp.z]}>
              <coneGeometry args={[0.72, 2.4, 6]} />
              <meshStandardMaterial color={cp.color} emissive={cp.color} emissiveIntensity={0.68} roughness={0.14} />
            </mesh>
          );
        }
        return (
          <group key={cp.id} position={[cp.x, y - 0.15, cp.z]}>
            <mesh position={[0, 1.1, 0]}>
              <cylinderGeometry args={[0.25, 0.36, 2.2, 8]} />
              <meshStandardMaterial color="#78350f" roughness={0.9} />
            </mesh>
            <mesh position={[0, 3.0, 0]}>
              <coneGeometry args={[1.9, 3.0, 8]} />
              <meshStandardMaterial color={cp.color} roughness={0.8} flatShading />
            </mesh>
          </group>
        );
      })}

      {/* Playable Freeform 1–9 Block Articulated Cubivore Bear Creature */}
      <group ref={playerGroup} position={[0, startY, 12]}>
        <BearCharacter
          imageUrl={selectedBear.imageUrl}
          palette={palette}
          materialMode={cubeMaterial}
          scale={cubeScale}
          isAnimated={selectedBear.isAnimated}
          isLegacy={selectedBear.isLegacy}
          bodyBlocks={bodyBlocks}
          airHeightRef={airHeightRef}
          isDashingRef={isDashingRef}
        />
      </group>
    </group>
  );
}
