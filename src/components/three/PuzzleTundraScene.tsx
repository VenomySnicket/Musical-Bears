import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Environment, Lightformer, RoundedBox, Sparkles, Stars } from '@react-three/drei';
import * as THREE from 'three';
import { CATALOG, useGameStore } from '../../lib/store';
import { getCubivoreGait } from '../../lib/cubivore';
import { audioEngine } from '../../lib/audio';
import { useCameraOrbit } from '../../lib/useCameraOrbit';
import { BearCharacter } from './BearCharacter';
import { AuroraCurtains, CloudRibbons, MountainRing, SkyDome } from './Atmosphere';
import { createPaintedSnowSet } from './ProceduralTextures';

/** Deterministic painterly tundra heightmap (shared by terrain mesh & all grounded entities). */
function getTundraHeight(x: number, z: number): number {
  const drifts =
    Math.sin(x * 0.085) * Math.cos(z * 0.075) * 1.45 +
    Math.sin(x * 0.16 + 1.1) * Math.sin(z * 0.14 - 0.6) * 0.62 +
    Math.cos((x + z) * 0.055) * 0.55;

  const northRidge = Math.max(0, (-z - 16) / 22);
  const overlook = Math.min(1, northRidge) ** 1.35 * 3.1;
  const bowl = Math.max(0, (Math.abs(x) - 18) / 26) ** 1.4 * 3.6;
  const dist = Math.hypot(x, z + 6);
  const perimeter = Math.max(0, (dist - 40) / 36) ** 1.5 * 5.8;
  const spawnFlat = Math.exp(-((x * x) / 36 + ((z - 6) * (z - 6)) / 36));
  return drifts * (1 - spawnFlat * 0.65) + overlook + bowl + perimeter;
}

const BOSS_PALETTE = { primary: '#64748b', secondary: '#e2e8f0', accent: '#f59e0b', glow: '#fbbf24' };
const BOSS_HOP = { period: 3.4, phase: 0.8, height: 2.3, duration: 0.7 };

/** Isolated splatter layer so footprint paints NEVER re-render PuzzleTundraScene! */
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

interface ShirleyState {
  id: string;
  name: string;
  imageUrl: string;
  baseX: number;
  baseZ: number;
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
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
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

const ShirleyEnemy = memo(function ShirleyEnemy({
  data,
  playerPos,
  onBonk,
}: {
  data: ShirleyState;
  playerPos: React.MutableRefObject<THREE.Vector3>;
  onBonk: (id: string, x: number, z: number) => void;
}) {
  const groupRef = useRef<THREE.Group>(null);
  const [tex, setTex] = useState<THREE.Texture | null>(null);
  const cdRef = useRef(0);

  useEffect(() => {
    const loader = new THREE.TextureLoader();
    loader.setCrossOrigin('anonymous');
    loader.load(data.imageUrl, (t) => {
      t.colorSpace = THREE.SRGBColorSpace;
      setTex(t);
    });
  }, [data.imageUrl]);

  useFrame((state, dt) => {
    if (!groupRef.current) return;
    const t = state.clock.elapsedTime;
    const px = data.baseX + Math.sin(t * 0.9 + data.baseZ) * 3.5;
    const pz = data.baseZ + Math.cos(t * 0.7 + data.baseX) * 2.5;
    const groundY = getTundraHeight(px, pz);
    const bob = groundY + 1.05 + Math.abs(Math.sin(t * 4.5)) * 0.45;
    groupRef.current.position.set(px, bob, pz);
    groupRef.current.rotation.y = t * 0.9;

    if (cdRef.current > 0) cdRef.current -= dt;
    const dist = Math.hypot(playerPos.current.x - px, playerPos.current.z - pz);
    if (dist < 2.0 && cdRef.current <= 0) {
      cdRef.current = 2.0;
      onBonk(data.id, px, pz);
    }
  });

  return (
    <group ref={groupRef} position={[data.baseX, getTundraHeight(data.baseX, data.baseZ) + 1.05, data.baseZ]}>
      <mesh castShadow>
        <boxGeometry args={[1.6, 1.6, 1.6]} />
        <meshStandardMaterial map={tex || undefined} color={tex ? '#ffffff' : '#f43f5e'} roughness={0.32} />
      </mesh>
      <RoundedBox args={[1.68, 0.08, 1.68]} radius={0.02} position={[0, 0.8, 0]}>
        <meshStandardMaterial color="#fb7185" emissive="#e11d48" emissiveIntensity={0.65} />
      </RoundedBox>
      <mesh position={[-0.48, 1.05, 0]} rotation={[0, 0, 0.3]}>
        <coneGeometry args={[0.2, 0.52, 6]} />
        <meshStandardMaterial color="#fb7185" emissive="#e11d48" emissiveIntensity={0.68} />
      </mesh>
      <mesh position={[0.48, 1.05, 0]} rotation={[0, 0, -0.3]}>
        <coneGeometry args={[0.2, 0.52, 6]} />
        <meshStandardMaterial color="#fb7185" emissive="#e11d48" emissiveIntensity={0.68} />
      </mesh>
    </group>
  );
});

export function PuzzleTundraScene() {
  const { camera } = useThree();
  const { keys, jumpQueued } = useKeyboard();
  const { stepOrbit, computeCameraPos } = useCameraOrbit({ initialYaw: 0, initialPitch: 0.44 });
  const playerGroup = useRef<THREE.Group>(null);
  const startY = getTundraHeight(0, 6);
  const playerPos = useRef(new THREE.Vector3(0, startY, 6));
  const playerVel = useRef(new THREE.Vector3(0, 0, 0));
  const airHeightRef = useRef(0);
  const isDashingRef = useRef(false);
  const coyoteTimer = useRef(0);
  const airJumpsUsed = useRef(0);
  const wasAirborne = useRef(false);
  const portalCd = useRef(0);
  const splatterTimer = useRef(0);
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
  const tundraLevel = useGameStore((s) => s.tundraLevel);
  const advanceTundraLevel = useGameStore((s) => s.advanceTundraLevel);
  const gait = useMemo(() => getCubivoreGait(bodyBlocks), [bodyBlocks]);
  const zones = useGameStore((s) => s.zones);
  const activeZoneId = useGameStore((s) => s.activeZoneId);
  const setActiveZoneId = useGameStore((s) => s.setActiveZoneId);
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

  const biomeColors = useMemo(() => {
    switch (tundraBiome) {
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

  const bossBear = useMemo(() => CATALOG.bears.find((b) => b.num === 18) || CATALOG.bears[0], []);
  const bossCd = useRef(0);
  const bossGroupRef = useRef<THREE.Group>(null);

  const snowSet = useMemo(() => createPaintedSnowSet(), []);

  // Build displaced rolling 3D tundra mesh with biome-reactive elevation vertex coloring
  const terrainGeo = useMemo(() => {
    const geo = new THREE.PlaneGeometry(170, 170, 96, 96);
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
        const t = Math.max(0, Math.min(1, (y + 2.0) / 2.2));
        tmp.copy(valleyCol).lerp(midCol, t);
      } else {
        const t = Math.max(0, Math.min(1, y / 4.5));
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
          x: z.position[0] + Math.cos(ang) * 4.5,
          z: z.position[2] + Math.sin(ang) * 4.5,
          color: z.color,
          noteIndex: i,
        });
      }
    });
    return out;
  }, [zones]);

  const shirleys = useMemo<ShirleyState[]>(() => {
    const pick = (i: number) => CATALOG.shirleys[i % CATALOG.shirleys.length];
    const s0 = pick(0),
      s1 = pick(1),
      s2 = pick(2);
    return [
      { id: 'sh-1', name: s0.name, imageUrl: s0.imageUrl, baseX: -10, baseZ: 3 },
      { id: 'sh-2', name: s1.name, imageUrl: s1.imageUrl, baseX: 10, baseZ: -12 },
      { id: 'sh-3', name: s2.name, imageUrl: s2.imageUrl, baseX: 0, baseZ: -16 },
    ];
  }, []);

  const [collectedLmoIds, setCollectedLmoIds] = useState<string[]>([]);
  const lmoFinds = useMemo<LmoFind[]>(() => {
    const pick = (i: number) => CATALOG.lmoTokens[i % CATALOG.lmoTokens.length];
    return [
      { id: 'lmo-1', name: pick(0).name, imageUrl: pick(0).imageUrl, x: -6, z: 9, scaleDelta: 0.16 },
      { id: 'lmo-2', name: pick(1).name, imageUrl: pick(1).imageUrl, x: 7, z: 7, scaleDelta: -0.14 },
      { id: 'lmo-3', name: pick(2).name, imageUrl: pick(2).imageUrl, x: -14, z: -18, scaleDelta: 0.18 },
    ];
  }, []);

  const echoPillars = useMemo(
    () => [
      { idx: 0, x: -5.5, z: -29, color: '#38bdf8', label: 'C' },
      { idx: 1, x: 0, z: -29, color: '#f59e0b', label: 'E' },
      { idx: 2, x: 5.5, z: -29, color: '#22c55e', label: 'G' },
    ],
    []
  );
  const pillarCd = useRef(0);

  const trees = useMemo(() => {
    const pts: Array<[number, number, number, number]> = [];
    for (let i = 0; i < 34; i++) {
      const ang = (i / 34) * Math.PI * 2;
      const dist = 32 + (i % 4) * 5.8;
      const x = Math.cos(ang) * dist;
      const z = Math.sin(ang) * dist - 6;
      const scale = 0.9 + (i % 3) * 0.28;
      pts.push([x, getTundraHeight(x, z) - 0.18, z, scale]);
    }
    return pts;
  }, []);

  const crystals = useMemo<Array<[number, number, string, number]>>(
    () => [
      [-18, 2, '#38bdf8', 1.25],
      [18, 3, '#a855f7', 1.05],
      [-22, -16, '#22d3ee', 1.45],
      [22, -18, '#f59e0b', 1.15],
      [-10, -24, '#34d399', 0.95],
      [10, -24, '#38bdf8', 1.0],
    ],
    []
  );

  // Trail lanterns guiding players from the Awakening Cavern toward the North Ridge shrines
  const trailLanterns = useMemo<Array<[number, number, string]>>(
    () => [
      [-4.2, 15, '#fde68a'],
      [4.2, 15, '#fde68a'],
      [-5.2, 3, '#38bdf8'],
      [5.2, 3, '#f59e0b'],
      [-5.8, -11, '#22c55e'],
      [5.8, -11, '#38bdf8'],
    ],
    []
  );

  const shardRefs = useRef<Record<string, THREE.Group | null>>({});

  useEffect(() => {
    setCollectedShardIds([]);
    setCollectedLmoIds([]);
    const sy = getTundraHeight(0, 6);
    playerPos.current.set(0, sy, 6);
    playerVel.current.set(0, 0, 0);
    airHeightRef.current = 0;
  }, [tundraLevel]);

  const triggerJumpWave = (x: number, y: number, z: number) => {
    if (jumpWaveRef.current) {
      jumpWaveRef.current.position.set(x, y + 0.14, z);
      jumpWaveProgress.current = 0;
    }
  };

  useFrame((state, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const t = state.clock.elapsedTime;
    const k = keys.current;
    const isDash = Boolean(k['ShiftLeft'] || k['ShiftRight']);
    const moveSpeed = (9.6 * gait.speedMult * (isDash ? gait.dashMult : 1.0)) / Math.max(0.85, cubeScale * 0.78);

    if (portalOuterRef.current) {
      portalOuterRef.current.rotation.z = t * (gateUnlocked ? 1.85 : 0.35);
    }
    if (portalInnerRef.current) {
      portalInnerRef.current.rotation.z = -t * (gateUnlocked ? 2.4 : 0.5);
    }

    // Animate jump / landing shockwave ring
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

    const nextX = Math.max(-34, Math.min(34, playerPos.current.x + playerVel.current.x * dt));
    const nextZ = Math.max(-36, Math.min(20, playerPos.current.z + playerVel.current.z * dt));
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
        playerVel.current.y = 12.2 * gait.jumpMult;
        coyoteTimer.current = 0;
        jumpQueued.current = 0;
        triggerJumpWave(nextX, groundY, nextZ);
        audioEngine.playNote('E5', '16n');
      } else if (gait.canDoubleJump && airJumpsUsed.current < 1 && jumpQueued.current > 0) {
        playerVel.current.y = 11.4 * gait.jumpMult;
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

    // Heroic orbit camera (Q/R rotate, Hold Y + drag free-look, wheel zoom) scaling as skeleton grows!
    stepOrbit(dt, k);
    const camPull = bodyBlocks.length >= 7 ? 4.8 : bodyBlocks.length >= 4 ? 3.0 : bodyBlocks.length > 1 ? 1.5 : 0;
    const lookY = playerPos.current.y + 1.8 + camPull * 0.15;
    computeCameraPos(playerPos.current.x, lookY, playerPos.current.z, 15.2 + camPull, scratch.desiredCam);
    camera.position.lerp(scratch.desiredCam, 0.14);
    camera.lookAt(playerPos.current.x, lookY, playerPos.current.z);

    let foundZoneId: string | null = null;
    for (const z of zones) {
      const d = Math.hypot(playerPos.current.x - z.position[0], playerPos.current.z - z.position[2]);
      if (d < z.radius) {
        foundZoneId = z.id;
        audioEngine.setZoneGroove(z.id, z.bpm, z.notes, 1 + (z.collected ? 1 : 0));
        break;
      }
    }
    if (foundZoneId !== activeZoneId) {
      setActiveZoneId(foundZoneId);
      if (!foundZoneId) audioEngine.stopAll();
    }

    const pickupReach = 1.95 * gait.reachMult;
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

    if (pillarCd.current > 0) pillarCd.current -= dt;
    if (pillarCd.current <= 0 && !gateUnlocked) {
      for (const p of echoPillars) {
        const d = Math.hypot(playerPos.current.x - p.x, playerPos.current.z - p.z);
        if (d < 2.2 * gait.reachMult) {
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

    // Step through the open Aurora Portal to Level Up & attach a new Bear Cube!
    if (portalCd.current > 0) portalCd.current -= dt;
    if (gateUnlocked && portalCd.current <= 0) {
      const pd = Math.hypot(playerPos.current.x, playerPos.current.z + 35);
      if (pd < 3.6) {
        portalCd.current = 3.0;
        audioEngine.playGateOpen();
        advanceTundraLevel();
      }
    }

    // Phillip, the Bear (Stenogra-Mech) Boss encounter atop the north ridge
    if (bossCd.current > 0) bossCd.current -= dt;
    if (bossGroupRef.current && !bossDefeated) {
      const bx = Math.sin(t * 0.7) * 5.2;
      const bz = -23.5 + Math.cos(t * 0.5) * 1.4;
      const by = getTundraHeight(bx, bz);
      bossGroupRef.current.position.set(bx, by, bz);
      const d = Math.hypot(playerPos.current.x - bx, playerPos.current.z - bz);
      if (d < 3.0 * gait.reachMult && bossCd.current <= 0) {
        bossCd.current = 1.6;
        hitBoss();
        audioEngine.playGateOpen();
        addSplatter(bx, bz, '#f59e0b', 3.4);
      }
    }
  });

  const cavernY = getTundraHeight(0, 24);
  const portalY = getTundraHeight(0, -35);

  return (
    <group>
      {/* Biome-Reactive Sky Dome w/ Sun/Moon Halo, Shimmering Aurora & Dual-Layer Alpine Peaks */}
      <SkyDome
        topColor={biomeColors.top}
        midColor={biomeColors.mid}
        horizonColor={biomeColors.horizon}
        sunColor={biomeColors.sun}
        sunDir={[0.38, 0.25, -0.89]}
      />
      <fog attach="fog" args={[biomeColors.fog, 40, 106]} />
      <Stars radius={95} depth={32} count={1200} factor={3.6} saturation={0.35} fade speed={0.4} />
      <AuroraCurtains colorA={biomeColors.aurA} colorB={biomeColors.aurB} colorC={biomeColors.aurC} />
      <CloudRibbons radius={86} altitude={34} color={biomeColors.cloud} opacity={0.18} />
      <MountainRing radius={68} count={24} baseColor={biomeColors.mBase} snowColor={biomeColors.mSnow} minH={16} maxH={35} />

      <Environment resolution={64} frames={1}>
        <Lightformer intensity={2.2} color={biomeColors.aurA} position={[0, 18, -28]} scale={[42, 12, 1]} />
        <Lightformer intensity={1.9} color={biomeColors.aurB} position={[-20, 15, -18]} scale={[26, 10, 1]} />
        <Lightformer intensity={1.5} color="#fff7ed" position={[18, 22, 16]} scale={[22, 12, 1]} />
      </Environment>

      <hemisphereLight args={['#bae6fd', '#334155', 0.96]} />
      <directionalLight
        position={[22, 32, 18]}
        intensity={1.78}
        color="#fef3c7"
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-bias={-0.0004}
        shadow-normalBias={0.04}
        shadow-camera-left={-38}
        shadow-camera-right={38}
        shadow-camera-top={38}
        shadow-camera-bottom={-38}
      />
      <pointLight position={[0, 11, -28]} intensity={3.4} distance={45} color={biomeColors.aurA} />
      <pointLight position={[13, 6, -4]} intensity={2.3} distance={28} color="#f59e0b" />
      <pointLight position={[-14, 6, -6]} intensity={2.3} distance={28} color="#22d3ee" />

      <Sparkles count={120} scale={[76, 20, 72]} position={[0, 9, -8]} size={3.0} speed={0.45} color="#f0f9ff" opacity={0.78} />

      {/* Rolling Displaced 3D Tundra Terrain with Biome Vertex Colors & Sastrugi Snow */}
      <mesh geometry={terrainGeo} receiveShadow>
        <meshStandardMaterial
          map={snowSet.map}
          bumpMap={snowSet.bumpMap}
          bumpScale={0.22}
          vertexColors
          roughness={0.74}
          metalness={0.06}
        />
      </mesh>

      {/* Dynamic Jump / Landing Shockwave Ring */}
      <mesh ref={jumpWaveRef} rotation={[-Math.PI / 2, 0, 0]} position={[0, -50, 0]}>
        <ringGeometry args={[0.72, 1.0, 28]} />
        <meshBasicMaterial color={palette.accent} transparent opacity={0} depthWrite={false} side={THREE.DoubleSide} />
      </mesh>

      {/* Glowing Hibernation Path Stones following the rolling topography */}
      {Array.from({ length: 7 }).map((_, i) => {
        const sx = Math.sin(i * 0.55) * 1.2;
        const sz = 16 - i * 4.2;
        const sy = getTundraHeight(sx, sz) + 0.08;
        return (
          <mesh key={i} position={[sx, sy, sz]} rotation={[-Math.PI / 2, 0, i * 0.2]}>
            <circleGeometry args={[1.3 - (i % 2) * 0.18, 7]} />
            <meshStandardMaterial color="#bae6fd" emissive="#38bdf8" emissiveIntensity={0.34} roughness={0.55} />
          </mesh>
        );
      })}

      {/* Guiding Frost-Wood Pathway Lantern Posts */}
      {trailLanterns.map(([lx, lz, lcol], i) => {
        const ly = getTundraHeight(lx, lz);
        return (
          <group key={i} position={[lx, ly, lz]}>
            <mesh position={[0, 1.25, 0]}>
              <cylinderGeometry args={[0.1, 0.14, 2.5, 6]} />
              <meshStandardMaterial color="#475569" roughness={0.8} metalness={0.25} />
            </mesh>
            <mesh position={[0, 2.65, 0]}>
              <octahedronGeometry args={[0.34, 0]} />
              <meshStandardMaterial color={lcol} emissive={lcol} emissiveIntensity={1.5} roughness={0.15} />
            </mesh>
            <mesh position={[0, 2.98, 0]}>
              <coneGeometry args={[0.42, 0.35, 6]} />
              <meshStandardMaterial color="#1e293b" roughness={0.6} />
            </mesh>
          </group>
        );
      })}

      {/* Sculpted Vaulted Frost Cavern Awakening Arch behind the player */}
      <group position={[0, cavernY, 24]}>
        <mesh position={[-7.2, 3.6, 0]}>
          <dodecahedronGeometry args={[3.5, 0]} />
          <meshStandardMaterial color="#334155" roughness={0.86} flatShading />
        </mesh>
        <mesh position={[7.2, 3.6, 0]}>
          <dodecahedronGeometry args={[3.5, 0]} />
          <meshStandardMaterial color="#334155" roughness={0.86} flatShading />
        </mesh>
        <mesh position={[-4.2, 6.0, -0.3]}>
          <dodecahedronGeometry args={[2.6, 0]} />
          <meshStandardMaterial color="#475569" roughness={0.84} flatShading />
        </mesh>
        <mesh position={[4.2, 6.0, -0.3]}>
          <dodecahedronGeometry args={[2.6, 0]} />
          <meshStandardMaterial color="#475569" roughness={0.84} flatShading />
        </mesh>
        <mesh position={[0, 7.2, -0.5]}>
          <dodecahedronGeometry args={[3.4, 0]} />
          <meshStandardMaterial color="#64748b" roughness={0.8} flatShading />
        </mesh>
        {/* Glowing Translucent Hanging Frost Icicles */}
        {[-3.2, -1.3, 0.5, 2.4].map((ix, idx) => (
          <mesh key={idx} position={[ix, 4.9 - (idx % 2) * 0.35, -0.4]} rotation={[Math.PI, 0, 0]}>
            <coneGeometry args={[0.32, 1.85 + (idx % 2) * 0.45, 5]} />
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
        <pointLight position={[0, 3.5, -2]} intensity={2.8} distance={18} color="#fde68a" />
      </group>

      {/* Isolated Reactive Color-Bleeding Footprints (zero scene re-renders!) */}
      <TundraSplatterLayer />

      {/* Ornate Spatial Multi-Song Zone Shrines w/ Floating Crystal Note & Active Sky Beam */}
      {zones.map((z) => {
        const zy = getTundraHeight(z.position[0], z.position[2]) + 0.14;
        const isActive = activeZoneId === z.id;
        return (
          <group key={z.id} position={[z.position[0], zy, z.position[2]]}>
            <mesh rotation={[-Math.PI / 2, 0, 0]}>
              <ringGeometry args={[z.radius - 0.48, z.radius, 56]} />
              <meshBasicMaterial color={z.color} transparent opacity={isActive ? 0.85 : 0.38} side={THREE.DoubleSide} />
            </mesh>
            <mesh rotation={[-Math.PI / 2, 0, 0]}>
              <ringGeometry args={[2.1, 2.45, 32]} />
              <meshBasicMaterial color={z.color} transparent opacity={isActive ? 0.85 : 0.4} side={THREE.DoubleSide} />
            </mesh>
            <mesh rotation={[-Math.PI / 2, 0, 0]}>
              <circleGeometry args={[z.radius, 48]} />
              <meshBasicMaterial color={z.color} transparent opacity={isActive ? 0.16 : 0.05} depthWrite={false} />
            </mesh>
            {/* Central Shrine Pedestal & Floating Musical Crystal */}
            <mesh position={[0, 0.32, 0]}>
              <cylinderGeometry args={[1.1, 1.35, 0.64, 8]} />
              <meshStandardMaterial color="#1e293b" roughness={0.65} metalness={0.35} />
            </mesh>
            <mesh position={[0, 2.6, 0]}>
              <octahedronGeometry args={[0.58, 0]} />
              <meshStandardMaterial color={z.color} emissive={z.color} emissiveIntensity={isActive ? 1.6 : 0.7} roughness={0.14} />
            </mesh>
            {isActive && (
              <mesh position={[0, 14, 0]}>
                <cylinderGeometry args={[1.6, 2.4, 28, 16, 1, true]} />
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
            <mesh castShadow>
              <octahedronGeometry args={[0.68, 0]} />
              <meshStandardMaterial color={sh.color} emissive={sh.color} emissiveIntensity={0.95} roughness={0.12} metalness={0.45} />
            </mesh>
            <mesh rotation={[Math.PI / 2.4, 0, 0]}>
              <torusGeometry args={[0.92, 0.05, 8, 24]} />
              <meshBasicMaterial color="#ffffff" transparent opacity={0.72} />
            </mesh>
          </group>
        );
      })}

      {/* LMO Company Ownership Finds */}
      {lmoFinds.map((lf) => {
        if (collectedLmoIds.includes(lf.id)) return null;
        const ly = getTundraHeight(lf.x, lf.z);
        return (
          <group key={lf.id} position={[lf.x, ly + 1.25, lf.z]}>
            <mesh castShadow>
              <dodecahedronGeometry args={[0.74, 0]} />
              <meshStandardMaterial color="#fbbf24" emissive="#d97706" emissiveIntensity={0.72} metalness={0.94} roughness={0.12} />
            </mesh>
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -1.08, 0]}>
              <ringGeometry args={[0.88, 1.22, 28]} />
              <meshBasicMaterial color="#fde047" transparent opacity={0.75} side={THREE.DoubleSide} />
            </mesh>
          </group>
        );
      })}

      {/* Roaming Shirley Enemies */}
      {shirleys.map((s) => (
        <ShirleyEnemy
          key={s.id}
          data={s}
          playerPos={playerPos}
          onBonk={(_id, x, z) => {
            bonkShirley();
            audioEngine.playShirleyBonk();
            addSplatter(x, z, '#f43f5e', 2.0);
          }}
        />
      ))}

      {/* Echo-Lock Musical Puzzle Pillars seated on the north ridge overlook */}
      {echoPillars.map((p) => {
        const py = getTundraHeight(p.x, p.z);
        const orderIdx = [0, 2, 1].indexOf(p.idx);
        const lit = gateUnlocked || echoProgress > orderIdx;
        return (
          <group key={p.idx} position={[p.x, py, p.z]}>
            <mesh position={[0, 0.25, 0]} receiveShadow>
              <cylinderGeometry args={[1.25, 1.45, 0.5, 6]} />
              <meshStandardMaterial color="#334155" roughness={0.72} />
            </mesh>
            <RoundedBox args={[1.28, 3.6, 1.28]} radius={0.18} position={[0, 2.0, 0]} castShadow>
              <meshStandardMaterial
                color={lit ? p.color : '#334155'}
                emissive={p.color}
                emissiveIntensity={lit ? 1.2 : 0.32}
                roughness={0.28}
              />
            </RoundedBox>
            <mesh position={[0, 4.45, 0]}>
              <octahedronGeometry args={[0.58, 0]} />
              <meshStandardMaterial color={p.color} emissive={p.color} emissiveIntensity={lit ? 1.6 : 0.5} />
            </mesh>
            <mesh position={[0, 4.45, 0]} rotation={[Math.PI / 2, 0, 0]}>
              <torusGeometry args={[0.92, 0.06, 8, 24]} />
              <meshBasicMaterial color={p.color} transparent opacity={lit ? 0.92 : 0.45} />
            </mesh>
          </group>
        );
      })}

      {/* Upgraded Next-Level Aurora Portal Arch w/ Twin Counter-Rotating Energy Rings & Sky Beacon */}
      <group position={[0, portalY, -35]}>
        <mesh position={[0, 0.22, 0]} receiveShadow>
          <cylinderGeometry args={[4.4, 4.8, 0.44, 8]} />
          <meshStandardMaterial color="#1e293b" roughness={0.65} metalness={0.35} />
        </mesh>
        <RoundedBox args={[1.45, 6.9, 1.45]} radius={0.2} position={[-3.5, 3.55, 0]} castShadow>
          <meshStandardMaterial color="#1e293b" roughness={0.4} metalness={0.45} />
        </RoundedBox>
        <RoundedBox args={[1.45, 6.9, 1.45]} radius={0.2} position={[3.5, 3.55, 0]} castShadow>
          <meshStandardMaterial color="#1e293b" roughness={0.4} metalness={0.45} />
        </RoundedBox>
        <RoundedBox args={[9.0, 1.4, 1.65]} radius={0.22} position={[0, 6.95, 0]} castShadow>
          <meshStandardMaterial color="#1e293b" roughness={0.4} metalness={0.48} />
        </RoundedBox>
        {/* Glowing Trim Capstone */}
        <mesh position={[0, 7.75, 0]}>
          <octahedronGeometry args={[0.72, 0]} />
          <meshStandardMaterial
            color={gateUnlocked ? '#22d3ee' : '#64748b'}
            emissive={gateUnlocked ? '#22d3ee' : '#334155'}
            emissiveIntensity={gateUnlocked ? 1.8 : 0.35}
          />
        </mesh>
        <mesh ref={portalOuterRef} position={[0, 3.45, 0]}>
          <ringGeometry args={[1.85, 2.7, 28]} />
          <meshBasicMaterial
            color={gateUnlocked ? '#22d3ee' : '#64748b'}
            transparent
            opacity={gateUnlocked ? 0.8 : 0.28}
            side={THREE.DoubleSide}
          />
        </mesh>
        <mesh ref={portalInnerRef} position={[0, 3.45, 0.06]}>
          <ringGeometry args={[0.95, 1.6, 18]} />
          <meshBasicMaterial
            color={gateUnlocked ? '#f0abfc' : '#475569'}
            transparent
            opacity={gateUnlocked ? 0.72 : 0.2}
            side={THREE.DoubleSide}
          />
        </mesh>
        <mesh position={[0, 3.45, -0.04]}>
          <circleGeometry args={[2.55, 32]} />
          <meshBasicMaterial
            color={gateUnlocked ? '#a855f7' : '#334155'}
            transparent
            opacity={gateUnlocked ? 0.5 : 0.22}
            side={THREE.DoubleSide}
          />
        </mesh>
        {gateUnlocked && (
          <mesh position={[0, 20, 0]}>
            <cylinderGeometry args={[1.4, 2.6, 36, 16, 1, true]} />
            <meshBasicMaterial
              color="#22d3ee"
              transparent
              opacity={0.22}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
              side={THREE.DoubleSide}
            />
          </mesh>
        )}
      </group>

      {/* Glowing Tundra Crystal Clusters grounded on terrain */}
      {crystals.map(([cx, cz, col, sc], i) => (
        <group key={i} position={[cx, getTundraHeight(cx, cz) - 0.1, cz]} scale={[sc, sc, sc]}>
          <mesh position={[0, 1.15, 0]} rotation={[0.1, 0.3, 0.14]} castShadow>
            <coneGeometry args={[0.66, 2.6, 6]} />
            <meshPhysicalMaterial
              color={col}
              emissive={col}
              emissiveIntensity={0.68}
              roughness={0.1}
              metalness={0.2}
              clearcoat={1}
            />
          </mesh>
          <mesh position={[0.65, 0.72, 0.2]} rotation={[0, 0, -0.35]} castShadow>
            <coneGeometry args={[0.42, 1.65, 6]} />
            <meshPhysicalMaterial color={col} emissive={col} emissiveIntensity={0.55} roughness={0.12} clearcoat={1} />
          </mesh>
          <mesh position={[-0.5, 0.55, -0.25]} rotation={[0.2, 0, 0.42]}>
            <coneGeometry args={[0.32, 1.2, 6]} />
            <meshPhysicalMaterial color={col} emissive={col} emissiveIntensity={0.5} roughness={0.14} clearcoat={1} />
          </mesh>
        </group>
      ))}

      {/* Multi-Tier Snow-Laden Tundra Pines grounded on foothills */}
      {trees.map(([x, y, z, s], i) => (
        <group key={i} position={[x, y, z]} scale={[s, s, s]}>
          <mesh position={[0, 1.2, 0]}>
            <cylinderGeometry args={[0.26, 0.38, 2.4, 7]} />
            <meshStandardMaterial color="#78350f" roughness={0.92} />
          </mesh>
          <mesh position={[0, 2.8, 0]}>
            <coneGeometry args={[2.2, 2.8, 7]} />
            <meshStandardMaterial color={i % 2 === 0 ? '#0f766e' : '#115e59'} roughness={0.85} flatShading />
          </mesh>
          <mesh position={[0, 4.3, 0]}>
            <coneGeometry args={[1.65, 2.5, 7]} />
            <meshStandardMaterial color="#0d9488" roughness={0.82} flatShading />
          </mesh>
          <mesh position={[0, 5.55, 0]}>
            <coneGeometry args={[1.1, 2.0, 7]} />
            <meshStandardMaterial color="#e0f2fe" roughness={0.76} flatShading />
          </mesh>
        </group>
      ))}

      {/* Phillip, the Bear (Stenogra-Mech) Boss (North Ridge Showdown) — #18 is a regular bear (#118 is her Legacy bear) */}
      {!bossDefeated && (
        <group ref={bossGroupRef} position={[0, getTundraHeight(0, -23.5), -23.5]}>
          <BearCharacter
            imageUrl={bossBear.imageUrl}
            palette={BOSS_PALETTE}
            materialMode="metal"
            scale={1.35}
            isLegacy={false}
            autoHop={BOSS_HOP}
          />
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.14, 0]}>
            <ringGeometry args={[2.1, 2.65, 32]} />
            <meshBasicMaterial color="#fbbf24" transparent opacity={0.82} side={THREE.DoubleSide} />
          </mesh>
          {Array.from({ length: bossHp }).map((_, i) => {
            const ang = (i / Math.max(1, bossHp)) * Math.PI * 2;
            return (
              <mesh key={i} position={[Math.cos(ang) * 2.4, 4.2, Math.sin(ang) * 2.4]}>
                <octahedronGeometry args={[0.42, 0]} />
                <meshStandardMaterial color="#facc15" emissive="#f59e0b" emissiveIntensity={1.3} />
              </mesh>
            );
          })}
        </group>
      )}

      {/* User-Generated Level Builder Props */}
      {customProps.map((cp) => {
        const y = getTundraHeight(cp.x, cp.z);
        if (cp.kind === 'crystal') {
          return (
            <mesh key={cp.id} position={[cp.x, y + 1.15, cp.z]} castShadow>
              <coneGeometry args={[0.72, 2.4, 6]} />
              <meshStandardMaterial color={cp.color} emissive={cp.color} emissiveIntensity={0.68} roughness={0.14} />
            </mesh>
          );
        }
        return (
          <group key={cp.id} position={[cp.x, y - 0.15, cp.z]}>
            <mesh position={[0, 1.1, 0]} castShadow>
              <cylinderGeometry args={[0.25, 0.36, 2.2, 8]} />
              <meshStandardMaterial color="#78350f" roughness={0.9} />
            </mesh>
            <mesh position={[0, 3.0, 0]} castShadow>
              <coneGeometry args={[1.9, 3.0, 8]} />
              <meshStandardMaterial color={cp.color} roughness={0.8} flatShading />
            </mesh>
          </group>
        );
      })}

      {/* Playable Freeform 1–9 Block Articulated Cubivore Bear Creature */}
      <group ref={playerGroup} position={[0, startY, 6]}>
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
