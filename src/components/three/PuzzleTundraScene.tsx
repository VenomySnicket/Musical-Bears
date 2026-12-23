import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Environment, Lightformer, RoundedBox, Sparkles, Stars } from '@react-three/drei';
import * as THREE from 'three';
import { CATALOG, useGameStore } from '../../lib/store';
import { audioEngine } from '../../lib/audio';
import { BearCharacter } from './BearCharacter';
import { AuroraCurtains, MountainRing, SkyDome } from './Atmosphere';
import { createPaintedSnowSet } from './ProceduralTextures';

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
  x: number;
  z: number;
  cooldown: number;
}

interface LmoFind {
  id: string;
  name: string;
  imageUrl: string;
  x: number;
  z: number;
  wDelta: number;
  hDelta: number;
  collected: boolean;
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
    const bob = 1.05 + Math.abs(Math.sin(t * 4.5)) * 0.45;
    groupRef.current.position.set(px, bob, pz);
    groupRef.current.rotation.y = t * 0.9;

    if (cdRef.current > 0) cdRef.current -= dt;
    const dist = Math.hypot(playerPos.current.x - px, playerPos.current.z - pz);
    if (dist < 1.9 && cdRef.current <= 0) {
      cdRef.current = 2.0;
      onBonk(data.id, px, pz);
    }
  });

  return (
    <group ref={groupRef} position={[data.baseX, 1, data.baseZ]}>
      <mesh castShadow>
        <boxGeometry args={[1.55, 1.55, 1.55]} />
        <meshStandardMaterial map={tex || undefined} color={tex ? '#ffffff' : '#f43f5e'} roughness={0.35} />
      </mesh>
      <RoundedBox args={[1.64, 0.08, 1.64]} radius={0.02} position={[0, 0.78, 0]}>
        <meshStandardMaterial color="#fb7185" emissive="#e11d48" emissiveIntensity={0.55} />
      </RoundedBox>
      <mesh position={[-0.48, 1.0, 0]} rotation={[0, 0, 0.3]}>
        <coneGeometry args={[0.2, 0.52, 6]} />
        <meshStandardMaterial color="#fb7185" emissive="#e11d48" emissiveIntensity={0.6} />
      </mesh>
      <mesh position={[0.48, 1.0, 0]} rotation={[0, 0, -0.3]}>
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
  const playerPos = useRef(new THREE.Vector3(0, 0, 12.5));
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

  const snowSet = useMemo(() => createPaintedSnowSet(), []);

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
      { id: 'sh-1', name: s0.name, imageUrl: s0.imageUrl, baseX: -10, baseZ: 3, x: -10, z: 3, cooldown: 0 },
      { id: 'sh-2', name: s1.name, imageUrl: s1.imageUrl, baseX: 10, baseZ: -12, x: 10, z: -12, cooldown: 0 },
      { id: 'sh-3', name: s2.name, imageUrl: s2.imageUrl, baseX: 0, baseZ: -16, x: 0, z: -16, cooldown: 0 },
    ];
  }, []);

  const [collectedLmoIds, setCollectedLmoIds] = useState<string[]>([]);
  const lmoFinds = useMemo<LmoFind[]>(() => {
    const pick = (i: number) => CATALOG.lmoTokens[i % CATALOG.lmoTokens.length];
    return [
      { id: 'lmo-1', name: pick(0).name, imageUrl: pick(0).imageUrl, x: -6, z: 9, wDelta: 0.22, hDelta: -0.06, collected: false },
      { id: 'lmo-2', name: pick(1).name, imageUrl: pick(1).imageUrl, x: 7, z: 7, wDelta: -0.1, hDelta: 0.24, collected: false },
      { id: 'lmo-3', name: pick(2).name, imageUrl: pick(2).imageUrl, x: -14, z: -18, wDelta: 0.14, hDelta: 0.14, collected: false },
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
    for (let i = 0; i < 30; i++) {
      const ang = (i / 30) * Math.PI * 2;
      const dist = 34 + (i % 4) * 5.2;
      const scale = 0.85 + (i % 3) * 0.28;
      pts.push([Math.cos(ang) * dist, 0, Math.sin(ang) * dist - 6, scale]);
    }
    return pts;
  }, []);

  const crystals = useMemo<Array<[number, number, string, number]>>(
    () => [
      [-18, 2, '#38bdf8', 1.2],
      [18, 3, '#a855f7', 1.0],
      [-22, -16, '#22d3ee', 1.4],
      [22, -18, '#f59e0b', 1.1],
      [-10, -24, '#34d399', 0.9],
      [10, -24, '#38bdf8', 0.95],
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

    if (k['Space'] && playerPos.current.y <= 0.01) {
      playerVel.current.y = 9.5;
      audioEngine.playNote('C5', '16n');
    }
    playerVel.current.y -= 26 * dt;

    playerPos.current.x = Math.max(-34, Math.min(34, playerPos.current.x + playerVel.current.x * dt));
    playerPos.current.z = Math.max(-36, Math.min(20, playerPos.current.z + playerVel.current.z * dt));
    playerPos.current.y += playerVel.current.y * dt;

    if (playerPos.current.y < 0) {
      playerPos.current.y = 0;
      playerVel.current.y = 0;
    }

    const planarSpeed = Math.hypot(playerVel.current.x, playerVel.current.z);
    speedRef.current = planarSpeed;

    if (playerGroup.current) {
      playerGroup.current.position.copy(playerPos.current);
      playerGroup.current.rotation.y = playerYaw.current;
    }

    splatterTimer.current -= dt;
    if (planarSpeed > 1.8 && splatterTimer.current <= 0 && playerPos.current.y < 0.15) {
      splatterTimer.current = 0.2;
      addSplatter(playerPos.current.x, playerPos.current.z, palette.accent, 0.65 + bearWidth * 0.2);
    }

    // Heroic chase angle framing the 3x portrait head, aurora, mountains & bear!
    const desiredCam = new THREE.Vector3(playerPos.current.x, playerPos.current.y + 8.0, playerPos.current.z + 13.8);
    camera.position.lerp(desiredCam, 0.08);
    camera.lookAt(playerPos.current.x, playerPos.current.y + 2.5, playerPos.current.z - 4.0);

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
        grp.position.y = 1.35 + Math.sin(t * 3.0 + sh.x) * 0.28;
        grp.rotation.y = t * 1.6;
      }
      if (!collectedShardIds.includes(sh.id)) {
        const d = Math.hypot(playerPos.current.x - sh.x, playerPos.current.z - sh.z);
        if (d < 1.9) {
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
        if (d < 1.9) {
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
        if (d < 2.1) {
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
  });

  return (
    <group>
      {/* Arctic Twilight Sky Dome, Flowing Aurora Curtains & Mountains */}
      <SkyDome topColor="#080d22" midColor="#1e3a8a" horizonColor="#67e8f9" />
      <fog attach="fog" args={['#1a2e5c', 34, 96]} />
      <Stars radius={95} depth={32} count={1100} factor={3.4} saturation={0.3} fade speed={0.4} />
      <AuroraCurtains />
      <MountainRing radius={70} count={24} baseColor="#1e293b" snowColor="#e0f2fe" minH={16} maxH={34} />

      {/* Environment Lightformers for glistening ice & Legacy metallic bears */}
      <Environment resolution={128} frames={1}>
        <Lightformer intensity={2.0} color="#67e8f9" position={[0, 18, -28]} scale={[40, 10, 1]} />
        <Lightformer intensity={1.8} color="#c084fc" position={[-20, 15, -18]} scale={[24, 10, 1]} />
        <Lightformer intensity={1.3} color="#fff7ed" position={[18, 22, 16]} scale={[20, 12, 1]} />
      </Environment>

      {/* Atmospheric Three-Point Lighting */}
      <hemisphereLight args={['#bae6fd', '#334155', 0.9]} />
      <directionalLight
        position={[20, 28, 18]}
        intensity={1.65}
        color="#fef3c7"
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-36}
        shadow-camera-right={36}
        shadow-camera-top={36}
        shadow-camera-bottom={-36}
      />
      <pointLight position={[0, 8, -28]} intensity={3.0} distance={38} color="#38bdf8" />
      <pointLight position={[13, 4.5, -4]} intensity={2.2} distance={26} color="#f59e0b" />
      <pointLight position={[-14, 4.5, -6]} intensity={2.2} distance={26} color="#22d3ee" />

      {/* Gentle Snowfall & Magical Musical Sparkles */}
      <Sparkles count={150} scale={[76, 18, 72]} position={[0, 8, -8]} size={2.8} speed={0.45} color="#f0f9ff" opacity={0.8} />

      {/* Painted Tundra Snowfield with Bump Map */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[170, 170]} />
        <meshStandardMaterial
          map={snowSet.map}
          bumpMap={snowSet.bumpMap}
          bumpScale={0.14}
          roughness={0.78}
          metalness={0.06}
        />
      </mesh>

      {/* Glowing Hibernation Path Stones leading out from the cavern */}
      {Array.from({ length: 6 }).map((_, i) => (
        <mesh key={i} position={[Math.sin(i * 0.6) * 1.1, 0.04, 15 - i * 4.2]} rotation={[-Math.PI / 2, 0, i * 0.2]}>
          <circleGeometry args={[1.25 - (i % 2) * 0.2, 7]} />
          <meshStandardMaterial color="#bae6fd" emissive="#38bdf8" emissiveIntensity={0.22} roughness={0.6} />
        </mesh>
      ))}

      {/* Sculpted Frost Cavern Awakening Arch behind the player */}
      <group position={[0, 0, 24]}>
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
        {/* Warm welcoming cavern braziers */}
        <mesh position={[-2.9, 1.3, -2.1]}>
          <octahedronGeometry args={[0.45, 0]} />
          <meshStandardMaterial color="#fde68a" emissive="#f59e0b" emissiveIntensity={1.6} />
        </mesh>
        <mesh position={[2.9, 1.3, -2.1]}>
          <octahedronGeometry args={[0.45, 0]} />
          <meshStandardMaterial color="#fde68a" emissive="#f59e0b" emissiveIntensity={1.6} />
        </mesh>
        <pointLight position={[0, 3.2, -2]} intensity={2.4} distance={16} color="#fde68a" />
      </group>

      {/* Reactive Color-Bleeding Footprints / Splashes */}
      {splatters.map((sp) => (
        <mesh key={sp.id} position={[sp.x, 0.035, sp.z]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[sp.radius, 18]} />
          <meshBasicMaterial color={sp.color} transparent opacity={0.36} depthWrite={false} />
        </mesh>
      ))}

      {/* Spatial Multi-Song Zone Rings */}
      {zones.map((z) => (
        <group key={z.id} position={[z.position[0], 0.05, z.position[2]]}>
          <mesh rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[z.radius - 0.42, z.radius, 56]} />
            <meshBasicMaterial color={z.color} transparent opacity={activeZoneId === z.id ? 0.78 : 0.34} side={THREE.DoubleSide} />
          </mesh>
          <mesh rotation={[-Math.PI / 2, 0, 0]}>
            <circleGeometry args={[z.radius, 48]} />
            <meshBasicMaterial color={z.color} transparent opacity={activeZoneId === z.id ? 0.14 : 0.05} depthWrite={false} />
          </mesh>
        </group>
      ))}

      {/* Collectible Song Shards with orbiting rings */}
      {shards.map((sh) => {
        if (collectedShardIds.includes(sh.id)) return null;
        return (
          <group
            key={sh.id}
            ref={(el) => {
              shardRefs.current[sh.id] = el;
            }}
            position={[sh.x, 1.35, sh.z]}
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
        return (
          <group key={lf.id} position={[lf.x, 1.25, lf.z]}>
            <mesh castShadow>
              <dodecahedronGeometry args={[0.74, 0]} />
              <meshStandardMaterial color="#fbbf24" emissive="#d97706" emissiveIntensity={0.65} metalness={0.92} roughness={0.14} />
            </mesh>
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -1.16, 0]}>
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

      {/* Echo-Lock Musical Puzzle Pillars */}
      {echoPillars.map((p) => {
        const orderIdx = [0, 2, 1].indexOf(p.idx);
        const lit = gateUnlocked || echoProgress > orderIdx;
        return (
          <group key={p.idx} position={[p.x, 0, p.z]}>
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

      {/* Next-Level Aurora Portal Arch */}
      <group position={[0, 0, -35]}>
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

      {/* Glowing Tundra Crystal Clusters */}
      {crystals.map(([cx, cz, col, sc], i) => (
        <group key={i} position={[cx, 0, cz]} scale={[sc, sc, sc]}>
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

      {/* Multi-Tier Snow-Laden Tundra Pines */}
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

      {/* Playable Bear */}
      <group ref={playerGroup} position={[0, 0, 6]}>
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
