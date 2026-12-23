import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Environment, Lightformer, RoundedBox, Sparkles, Stars } from '@react-three/drei';
import * as THREE from 'three';
import { CATALOG, useGameStore } from '../../lib/store';
import { audioEngine } from '../../lib/audio';
import { BearCharacter } from './BearCharacter';
import { AuroraCurtains, MountainRing, SkyDome } from './Atmosphere';
import { createPaintedSnowSet } from './ProceduralTextures';

/** Deterministic painterly tundra heightmap (shared by terrain mesh & all grounded entities). */
function getTundraHeight(x: number, z: number): number {
  // Smooth rolling snowdrifts across the main play area
  const drifts =
    Math.sin(x * 0.085) * Math.cos(z * 0.075) * 1.45 +
    Math.sin(x * 0.16 + 1.1) * Math.sin(z * 0.14 - 0.6) * 0.62 +
    Math.cos((x + z) * 0.055) * 0.55;

  // Elevated scenic overlook / amphitheater terrace behind the Echo Lock & Aurora Portal
  const northRidge = Math.max(0, (-z - 16) / 22);
  const overlook = Math.min(1, northRidge) ** 1.35 * 3.1;

  // Gentle side foothills framing the valley bowl
  const bowl = Math.max(0, (Math.abs(x) - 18) / 26) ** 1.4 * 3.6;

  // Subtle rise around the far outer horizon so terrain blends smoothly into MountainRing
  const dist = Math.hypot(x, z + 6);
  const perimeter = Math.max(0, (dist - 40) / 36) ** 1.5 * 5.8;

  // Keep player spawn area near (0, 6) comfortable & readable
  const spawnFlat = Math.exp(-((x * x) / 36 + ((z - 6) * (z - 6)) / 36));
  const raw = drifts * (1 - spawnFlat * 0.65) + overlook + bowl + perimeter;
  return raw;
}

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
  wDelta: number;
  hDelta: number;
}

function useKeyboard() {
  const keys = useRef<Record<string, boolean>>({});
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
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
  return keys;
}

function ShirleyEnemy({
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
        <meshStandardMaterial map={tex || undefined} color={tex ? '#ffffff' : '#f43f5e'} roughness={0.35} />
      </mesh>
      <RoundedBox args={[1.68, 0.08, 1.68]} radius={0.02} position={[0, 0.8, 0]}>
        <meshStandardMaterial color="#fb7185" emissive="#e11d48" emissiveIntensity={0.55} />
      </RoundedBox>
      <mesh position={[-0.48, 1.05, 0]} rotation={[0, 0, 0.3]}>
        <coneGeometry args={[0.2, 0.52, 6]} />
        <meshStandardMaterial color="#fb7185" emissive="#e11d48" emissiveIntensity={0.6} />
      </mesh>
      <mesh position={[0.48, 1.05, 0]} rotation={[0, 0, -0.3]}>
        <coneGeometry args={[0.2, 0.52, 6]} />
        <meshStandardMaterial color="#fb7185" emissive="#e11d48" emissiveIntensity={0.6} />
      </mesh>
    </group>
  );
}

export function PuzzleTundraScene() {
  const { camera } = useThree();
  const keys = useKeyboard();
  const playerGroup = useRef<THREE.Group>(null);
  const startY = getTundraHeight(0, 6);
  const playerPos = useRef(new THREE.Vector3(0, startY, 6));
  const playerVel = useRef(new THREE.Vector3(0, 0, 0));
  const playerYaw = useRef(Math.PI);
  const speedRef = useRef(0);
  const splatterTimer = useRef(0);
  const portalRef = useRef<THREE.Mesh>(null);

  const selectedBear = useGameStore((s) => s.selectedBear);
  const palette = useGameStore((s) => s.palette);
  const archetype = useGameStore((s) => s.archetype);
  const bodyMaterial = useGameStore((s) => s.bodyMaterial);
  const bearWidth = useGameStore((s) => s.bearWidth);
  const bearHeight = useGameStore((s) => s.bearHeight);
  const zones = useGameStore((s) => s.zones);
  const activeZoneId = useGameStore((s) => s.activeZoneId);
  const setActiveZoneId = useGameStore((s) => s.setActiveZoneId);
  const collectShard = useGameStore((s) => s.collectShard);
  const collectLmoPickup = useGameStore((s) => s.collectLmoPickup);
  const bonkShirley = useGameStore((s) => s.bonkShirley);
  const splatters = useGameStore((s) => s.splatters);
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
        return { top: '#271e16', mid: '#6b4c35', horizon: '#f6d39c', fog: '#523b2a', mBase: '#453224', mSnow: '#fef3c7' };
      case 'swamp':
        return { top: '#052e16', mid: '#0f766e', horizon: '#6ee7b7', fog: '#0d4f43', mBase: '#134e4a', mSnow: '#d1fae5' };
      case 'afterparty':
        return { top: '#1e1033', mid: '#6d28d9', horizon: '#f472b6', fog: '#3b1c63', mBase: '#2e1065', mSnow: '#f5d0fe' };
      default:
        return { top: '#080d22', mid: '#1e3a8a', horizon: '#67e8f9', fog: '#1a2e5c', mBase: '#1e293b', mSnow: '#e0f2fe' };
    }
  }, [tundraBiome]);

  const bossBear = useMemo(() => CATALOG.bears.find((b) => b.num === 18) || CATALOG.bears[0], []);
  const bossCd = useRef(0);
  const bossGroupRef = useRef<THREE.Group>(null);
  const bossSpeedRef = useRef(0.5);

  const snowSet = useMemo(() => createPaintedSnowSet(), []);

  // Build displaced rolling 3D tundra mesh with artistic elevation vertex coloring
  const terrainGeo = useMemo(() => {
    const geo = new THREE.PlaneGeometry(170, 170, 96, 96);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const valleyCol = new THREE.Color('#93c5fd'); // Cool glacial valley shadow
    const midCol = new THREE.Color('#eff6ff'); // Crisp painted snowfield
    const crestCol = new THREE.Color('#fae8ff'); // Soft sunlit lavender ridge crest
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
  }, []);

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
    const s0 = pick(0), s1 = pick(1), s2 = pick(2);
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
      { id: 'lmo-1', name: pick(0).name, imageUrl: pick(0).imageUrl, x: -6, z: 9, wDelta: 0.22, hDelta: -0.06 },
      { id: 'lmo-2', name: pick(1).name, imageUrl: pick(1).imageUrl, x: 7, z: 7, wDelta: -0.1, hDelta: 0.24 },
      { id: 'lmo-3', name: pick(2).name, imageUrl: pick(2).imageUrl, x: -14, z: -18, wDelta: 0.14, hDelta: 0.14 },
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

  const shardRefs = useRef<Record<string, THREE.Group | null>>({});

  useFrame((state, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const t = state.clock.elapsedTime;
    const k = keys.current;
    const isDash = k['ShiftLeft'] || k['ShiftRight'];
    const moveSpeed = (isDash ? 14 : 9.2) / Math.max(0.85, bearWidth * 0.72);

    if (portalRef.current) {
      portalRef.current.rotation.z = t * (gateUnlocked ? 1.8 : 0.35);
    }

    const fwd = new THREE.Vector3();
    camera.getWorldDirection(fwd);
    fwd.y = 0;
    if (fwd.lengthSq() > 0.0001) fwd.normalize();
    const right = new THREE.Vector3().crossVectors(fwd, new THREE.Vector3(0, 1, 0)).normalize();

    const move = new THREE.Vector3();
    if (k['KeyW'] || k['ArrowUp']) move.add(fwd);
    if (k['KeyS'] || k['ArrowDown']) move.sub(fwd);
    if (k['KeyD'] || k['ArrowRight']) move.add(right);
    if (k['KeyA'] || k['ArrowLeft']) move.sub(right);

    if (move.lengthSq() > 0.001) {
      move.normalize();
      playerVel.current.x = THREE.MathUtils.lerp(playerVel.current.x, move.x * moveSpeed, 0.22);
      playerVel.current.z = THREE.MathUtils.lerp(playerVel.current.z, move.z * moveSpeed, 0.22);
      const targetYaw = Math.atan2(move.x, move.z);
      let diff = targetYaw - playerYaw.current;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      playerYaw.current += diff * 0.22;
    } else {
      playerVel.current.x = THREE.MathUtils.lerp(playerVel.current.x, 0, 0.18);
      playerVel.current.z = THREE.MathUtils.lerp(playerVel.current.z, 0, 0.18);
    }

    const nextX = Math.max(-34, Math.min(34, playerPos.current.x + playerVel.current.x * dt));
    const nextZ = Math.max(-36, Math.min(20, playerPos.current.z + playerVel.current.z * dt));
    const groundY = getTundraHeight(nextX, nextZ);

    if (k['Space'] && playerPos.current.y <= groundY + 0.05) {
      playerVel.current.y = 9.5;
      audioEngine.playNote('C5', '16n');
    }
    playerVel.current.y -= 26 * dt;

    playerPos.current.x = nextX;
    playerPos.current.z = nextZ;
    playerPos.current.y += playerVel.current.y * dt;

    if (playerPos.current.y < groundY) {
      playerPos.current.y = groundY;
      playerVel.current.y = 0;
    }

    const planarSpeed = Math.hypot(playerVel.current.x, playerVel.current.z);
    speedRef.current = planarSpeed;

    if (playerGroup.current) {
      playerGroup.current.position.copy(playerPos.current);
      playerGroup.current.rotation.y = playerYaw.current;
    }

    splatterTimer.current -= dt;
    if (planarSpeed > 1.8 && splatterTimer.current <= 0 && playerPos.current.y < groundY + 0.2) {
      splatterTimer.current = 0.2;
      addSplatter(playerPos.current.x, playerPos.current.z, palette.accent, 0.65 + bearWidth * 0.2);
    }

    // Heroic chase camera following terrain elevation smoothly
    const desiredCam = new THREE.Vector3(playerPos.current.x, playerPos.current.y + 8.4, playerPos.current.z + 14.2);
    camera.position.lerp(desiredCam, 0.08);
    camera.lookAt(playerPos.current.x, playerPos.current.y + 2.4, playerPos.current.z - 4.0);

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

    for (const sh of shards) {
      const grp = shardRefs.current[sh.id];
      if (grp) {
        grp.position.y = getTundraHeight(sh.x, sh.z) + 1.35 + Math.sin(t * 3.0 + sh.x) * 0.28;
        grp.rotation.y = t * 1.6;
      }
      if (!collectedShardIds.includes(sh.id)) {
        const d = Math.hypot(playerPos.current.x - sh.x, playerPos.current.z - sh.z);
        if (d < 1.95) {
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
        if (d < 1.95) {
          setCollectedLmoIds((prev) => (prev.includes(lf.id) ? prev : [...prev, lf.id]));
          collectLmoPickup(lf.wDelta, lf.hDelta);
          audioEngine.playBounce();
          addSplatter(lf.x, lf.z, '#facc15', 2.4);
        }
      }
    }

    if (pillarCd.current > 0) pillarCd.current -= dt;
    if (pillarCd.current <= 0 && !gateUnlocked) {
      for (const p of echoPillars) {
        const d = Math.hypot(playerPos.current.x - p.x, playerPos.current.z - p.z);
        if (d < 2.2) {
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

    // Judge Phillip Stenogra-Mech Boss encounter atop the north ridge
    if (bossCd.current > 0) bossCd.current -= dt;
    if (bossGroupRef.current && !bossDefeated) {
      const bx = Math.sin(t * 0.7) * 5.2;
      const bz = -23.5 + Math.cos(t * 0.5) * 1.4;
      const by = getTundraHeight(bx, bz) + Math.abs(Math.sin(t * 2.2)) * 0.35;
      bossGroupRef.current.position.set(bx, by, bz);
      bossGroupRef.current.rotation.y = Math.sin(t * 0.7) * 0.45;
      const d = Math.hypot(playerPos.current.x - bx, playerPos.current.z - bz);
      if (d < 3.0 && bossCd.current <= 0) {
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
      {/* Biome-Reactive Sky Dome, Flowing Aurora Curtains & Mountains */}
      <SkyDome topColor={biomeColors.top} midColor={biomeColors.mid} horizonColor={biomeColors.horizon} />
      <fog attach="fog" args={[biomeColors.fog, 36, 98]} />
      <Stars radius={95} depth={32} count={1100} factor={3.4} saturation={0.3} fade speed={0.4} />
      <AuroraCurtains />
      <MountainRing radius={70} count={24} baseColor={biomeColors.mBase} snowColor={biomeColors.mSnow} minH={16} maxH={34} />

      <Environment resolution={128} frames={1}>
        <Lightformer intensity={2.0} color="#67e8f9" position={[0, 18, -28]} scale={[40, 10, 1]} />
        <Lightformer intensity={1.8} color="#c084fc" position={[-20, 15, -18]} scale={[24, 10, 1]} />
        <Lightformer intensity={1.3} color="#fff7ed" position={[18, 22, 16]} scale={[20, 12, 1]} />
      </Environment>

      <hemisphereLight args={['#bae6fd', '#334155', 0.92]} />
      <directionalLight
        position={[20, 30, 18]}
        intensity={1.7}
        color="#fef3c7"
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-38}
        shadow-camera-right={38}
        shadow-camera-top={38}
        shadow-camera-bottom={-38}
      />
      <pointLight position={[0, 10, -28]} intensity={3.2} distance={42} color="#38bdf8" />
      <pointLight position={[13, 6, -4]} intensity={2.2} distance={26} color="#f59e0b" />
      <pointLight position={[-14, 6, -6]} intensity={2.2} distance={26} color="#22d3ee" />

      <Sparkles count={150} scale={[76, 20, 72]} position={[0, 9, -8]} size={2.8} speed={0.45} color="#f0f9ff" opacity={0.8} />

      {/* Rolling Displaced 3D Tundra Terrain with Vertex-Colored Elevation */}
      <mesh geometry={terrainGeo} receiveShadow>
        <meshStandardMaterial
          map={snowSet.map}
          bumpMap={snowSet.bumpMap}
          bumpScale={0.18}
          vertexColors
          roughness={0.78}
          metalness={0.05}
        />
      </mesh>

      {/* Glowing Hibernation Path Stones following the rolling topography */}
      {Array.from({ length: 6 }).map((_, i) => {
        const sx = Math.sin(i * 0.6) * 1.1;
        const sz = 14 - i * 4.2;
        const sy = getTundraHeight(sx, sz) + 0.08;
        return (
          <mesh key={i} position={[sx, sy, sz]} rotation={[-Math.PI / 2, 0, i * 0.2]}>
            <circleGeometry args={[1.25 - (i % 2) * 0.2, 7]} />
            <meshStandardMaterial color="#bae6fd" emissive="#38bdf8" emissiveIntensity={0.28} roughness={0.6} />
          </mesh>
        );
      })}

      {/* Sculpted Frost Cavern Awakening Arch behind the player */}
      <group position={[0, cavernY, 24]}>
        <mesh position={[-7.2, 3.6, 0]} castShadow>
          <dodecahedronGeometry args={[3.4, 0]} />
          <meshStandardMaterial color="#334155" roughness={0.88} flatShading />
        </mesh>
        <mesh position={[7.2, 3.6, 0]} castShadow>
          <dodecahedronGeometry args={[3.4, 0]} />
          <meshStandardMaterial color="#334155" roughness={0.88} flatShading />
        </mesh>
        <mesh position={[0, 6.8, -0.5]} castShadow>
          <dodecahedronGeometry args={[3.6, 0]} />
          <meshStandardMaterial color="#475569" roughness={0.85} flatShading />
        </mesh>
        <pointLight position={[0, 3.2, -2]} intensity={2.4} distance={16} color="#fde68a" />
      </group>

      {/* Reactive Color-Bleeding Footprints seated on terrain height */}
      {splatters.map((sp) => (
        <mesh key={sp.id} position={[sp.x, getTundraHeight(sp.x, sp.z) + 0.06, sp.z]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[sp.radius, 18]} />
          <meshBasicMaterial color={sp.color} transparent opacity={0.36} depthWrite={false} />
        </mesh>
      ))}

      {/* Spatial Multi-Song Zone Rings lifted gently above local elevation */}
      {zones.map((z) => {
        const zy = getTundraHeight(z.position[0], z.position[2]) + 0.14;
        return (
          <group key={z.id} position={[z.position[0], zy, z.position[2]]}>
            <mesh rotation={[-Math.PI / 2, 0, 0]}>
              <ringGeometry args={[z.radius - 0.42, z.radius, 56]} />
              <meshBasicMaterial color={z.color} transparent opacity={activeZoneId === z.id ? 0.78 : 0.34} side={THREE.DoubleSide} />
            </mesh>
            <mesh rotation={[-Math.PI / 2, 0, 0]}>
              <circleGeometry args={[z.radius, 48]} />
              <meshBasicMaterial color={z.color} transparent opacity={activeZoneId === z.id ? 0.14 : 0.05} depthWrite={false} />
            </mesh>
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
              <meshStandardMaterial color={sh.color} emissive={sh.color} emissiveIntensity={0.85} roughness={0.14} metalness={0.4} />
            </mesh>
            <mesh rotation={[Math.PI / 2.4, 0, 0]}>
              <torusGeometry args={[0.92, 0.05, 8, 24]} />
              <meshBasicMaterial color="#ffffff" transparent opacity={0.65} />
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
              <meshStandardMaterial color="#fbbf24" emissive="#d97706" emissiveIntensity={0.65} metalness={0.92} roughness={0.14} />
            </mesh>
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -1.08, 0]}>
              <ringGeometry args={[0.88, 1.22, 28]} />
              <meshBasicMaterial color="#fde047" transparent opacity={0.7} side={THREE.DoubleSide} />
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
              <cylinderGeometry args={[1.25, 1.4, 0.5, 6]} />
              <meshStandardMaterial color="#334155" roughness={0.75} />
            </mesh>
            <RoundedBox args={[1.28, 3.6, 1.28]} radius={0.18} position={[0, 2.0, 0]} castShadow>
              <meshStandardMaterial
                color={lit ? p.color : '#334155'}
                emissive={p.color}
                emissiveIntensity={lit ? 1.1 : 0.28}
                roughness={0.3}
              />
            </RoundedBox>
            <mesh position={[0, 4.45, 0]}>
              <octahedronGeometry args={[0.56, 0]} />
              <meshStandardMaterial color={p.color} emissive={p.color} emissiveIntensity={lit ? 1.4 : 0.45} />
            </mesh>
            <mesh position={[0, 4.45, 0]} rotation={[Math.PI / 2, 0, 0]}>
              <torusGeometry args={[0.92, 0.06, 8, 24]} />
              <meshBasicMaterial color={p.color} transparent opacity={lit ? 0.9 : 0.4} />
            </mesh>
          </group>
        );
      })}

      {/* Next-Level Aurora Portal Arch seated atop the overlook */}
      <group position={[0, portalY, -35]}>
        <RoundedBox args={[1.4, 6.8, 1.4]} radius={0.2} position={[-3.5, 3.4, 0]} castShadow>
          <meshStandardMaterial color="#1e293b" roughness={0.45} metalness={0.35} />
        </RoundedBox>
        <RoundedBox args={[1.4, 6.8, 1.4]} radius={0.2} position={[3.5, 3.4, 0]} castShadow>
          <meshStandardMaterial color="#1e293b" roughness={0.45} metalness={0.35} />
        </RoundedBox>
        <RoundedBox args={[8.8, 1.35, 1.6]} radius={0.22} position={[0, 6.8, 0]} castShadow>
          <meshStandardMaterial color="#1e293b" roughness={0.45} metalness={0.4} />
        </RoundedBox>
        <mesh ref={portalRef} position={[0, 3.3, 0]}>
          <ringGeometry args={[1.2, 2.65, 24]} />
          <meshBasicMaterial
            color={gateUnlocked ? '#22d3ee' : '#64748b'}
            transparent
            opacity={gateUnlocked ? 0.72 : 0.28}
            side={THREE.DoubleSide}
          />
        </mesh>
        <mesh position={[0, 3.3, 0]}>
          <circleGeometry args={[2.5, 32]} />
          <meshBasicMaterial
            color={gateUnlocked ? '#a855f7' : '#334155'}
            transparent
            opacity={gateUnlocked ? 0.45 : 0.2}
            side={THREE.DoubleSide}
          />
        </mesh>
      </group>

      {/* Glowing Tundra Crystal Clusters grounded on terrain */}
      {crystals.map(([cx, cz, col, sc], i) => (
        <group key={i} position={[cx, getTundraHeight(cx, cz) - 0.1, cz]} scale={[sc, sc, sc]}>
          <mesh position={[0, 1.1, 0]} rotation={[0.1, 0.3, 0.14]} castShadow>
            <coneGeometry args={[0.65, 2.5, 6]} />
            <meshStandardMaterial color={col} emissive={col} emissiveIntensity={0.6} roughness={0.14} metalness={0.3} />
          </mesh>
          <mesh position={[0.65, 0.7, 0.2]} rotation={[0, 0, -0.35]} castShadow>
            <coneGeometry args={[0.42, 1.6, 6]} />
            <meshStandardMaterial color={col} emissive={col} emissiveIntensity={0.5} roughness={0.16} />
          </mesh>
        </group>
      ))}

      {/* Multi-Tier Snow-Laden Tundra Pines grounded on foothills */}
      {trees.map(([x, y, z, s], i) => (
        <group key={i} position={[x, y, z]} scale={[s, s, s]}>
          <mesh position={[0, 1.2, 0]} castShadow>
            <cylinderGeometry args={[0.26, 0.38, 2.4, 8]} />
            <meshStandardMaterial color="#78350f" roughness={0.92} />
          </mesh>
          <mesh position={[0, 2.8, 0]} castShadow>
            <coneGeometry args={[2.2, 2.8, 8]} />
            <meshStandardMaterial color={i % 2 === 0 ? '#0f766e' : '#115e59'} roughness={0.85} flatShading />
          </mesh>
          <mesh position={[0, 4.3, 0]} castShadow>
            <coneGeometry args={[1.65, 2.5, 8]} />
            <meshStandardMaterial color="#0d9488" roughness={0.82} flatShading />
          </mesh>
          <mesh position={[0, 5.55, 0]} castShadow>
            <coneGeometry args={[1.1, 2.0, 8]} />
            <meshStandardMaterial color="#e0f2fe" roughness={0.76} flatShading />
          </mesh>
        </group>
      ))}

      {/* Judge Phillip Stenogra-Mech Boss (North Ridge Showdown) — #18 is a regular bear (#118 is her Legacy bear) */}
      {!bossDefeated && (
        <group ref={bossGroupRef} position={[0, getTundraHeight(0, -23.5), -23.5]} scale={[1.28, 1.28, 1.28]}>
          <BearCharacter
            imageUrl={bossBear.imageUrl}
            palette={{ primary: '#64748b', secondary: '#e2e8f0', accent: '#f59e0b', glow: '#fbbf24' }}
            archetype="villain"
            materialMode="metal"
            isLegacy={false}
            speedRef={bossSpeedRef}
          />
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.14, 0]}>
            <ringGeometry args={[2.1, 2.65, 32]} />
            <meshBasicMaterial color="#fbbf24" transparent opacity={0.78} side={THREE.DoubleSide} />
          </mesh>
          {Array.from({ length: bossHp }).map((_, i) => {
            const ang = (i / Math.max(1, bossHp)) * Math.PI * 2;
            return (
              <mesh key={i} position={[Math.cos(ang) * 2.2, 4.2, Math.sin(ang) * 2.2]}>
                <octahedronGeometry args={[0.42, 0]} />
                <meshStandardMaterial color="#facc15" emissive="#f59e0b" emissiveIntensity={1.2} />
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
              <meshStandardMaterial color={cp.color} emissive={cp.color} emissiveIntensity={0.65} roughness={0.16} />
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

      {/* Playable Bear */}
      <group ref={playerGroup} position={[0, startY, 6]}>
        <BearCharacter
          imageUrl={selectedBear.imageUrl}
          palette={palette}
          archetype={archetype}
          materialMode={bodyMaterial}
          width={bearWidth}
          height={bearHeight}
          isAnimated={selectedBear.isAnimated}
          isLegacy={selectedBear.isLegacy}
          hasHat={selectedBear.hasHat}
          hasGlasses={selectedBear.hasGlasses}
          hasGoatee={selectedBear.hasGoatee}
          speedRef={speedRef}
        />
      </group>
    </group>
  );
}
