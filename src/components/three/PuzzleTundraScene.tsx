import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { CATALOG, useGameStore } from '../../lib/store';
import { audioEngine } from '../../lib/audio';
import { BearCharacter } from './BearCharacter';
import { createPaintedSnowTexture } from './ProceduralTextures';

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
    const bob = 1.0 + Math.abs(Math.sin(t * 4.5)) * 0.45;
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
        <boxGeometry args={[1.45, 1.45, 1.45]} />
        <meshStandardMaterial map={tex || undefined} color={tex ? '#ffffff' : '#f43f5e'} roughness={0.45} />
      </mesh>
      {/* Silly bouncy horns/halo */}
      <mesh position={[-0.45, 0.92, 0]} rotation={[0, 0, 0.3]}>
        <coneGeometry args={[0.18, 0.45, 6]} />
        <meshStandardMaterial color="#fb7185" emissive="#e11d48" emissiveIntensity={0.4} />
      </mesh>
      <mesh position={[0.45, 0.92, 0]} rotation={[0, 0, -0.3]}>
        <coneGeometry args={[0.18, 0.45, 6]} />
        <meshStandardMaterial color="#fb7185" emissive="#e11d48" emissiveIntensity={0.4} />
      </mesh>
    </group>
  );
}

export function PuzzleTundraScene() {
  const { camera } = useThree();
  const keys = useKeyboard();
  const playerGroup = useRef<THREE.Group>(null);
  const playerPos = useRef(new THREE.Vector3(0, 0, 14));
  const playerVel = useRef(new THREE.Vector3(0, 0, 0));
  const playerYaw = useRef(Math.PI);
  const speedRef = useRef(0);
  const splatterTimer = useRef(0);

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

  const snowTex = useMemo(() => createPaintedSnowTexture(), []);

  // Build Song Shards across the 3 zones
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

  // 3 Roaming Shirley Enemies with real OpenSea portraits
  const shirleys = useMemo<ShirleyState[]>(() => {
    const pick = (i: number) => CATALOG.shirleys[i % CATALOG.shirleys.length];
    const s0 = pick(0), s1 = pick(1), s2 = pick(2);
    return [
      { id: 'sh-1', name: s0.name, imageUrl: s0.imageUrl, baseX: -10, baseZ: 3, x: -10, z: 3, cooldown: 0 },
      { id: 'sh-2', name: s1.name, imageUrl: s1.imageUrl, baseX: 10, baseZ: -12, x: 10, z: -12, cooldown: 0 },
      { id: 'sh-3', name: s2.name, imageUrl: s2.imageUrl, baseX: 0, baseZ: -16, x: 0, z: -16, cooldown: 0 },
    ];
  }, []);

  // 3 LMO Ownership Tokens scattered on the tundra (morph width/height!)
  const [collectedLmoIds, setCollectedLmoIds] = useState<string[]>([]);
  const lmoFinds = useMemo<LmoFind[]>(() => {
    const pick = (i: number) => CATALOG.lmoTokens[i % CATALOG.lmoTokens.length];
    return [
      { id: 'lmo-1', name: pick(0).name, imageUrl: pick(0).imageUrl, x: -6, z: 9, wDelta: 0.22, hDelta: -0.06, collected: false },
      { id: 'lmo-2', name: pick(1).name, imageUrl: pick(1).imageUrl, x: 7, z: 7, wDelta: -0.1, hDelta: 0.24, collected: false },
      { id: 'lmo-3', name: pick(2).name, imageUrl: pick(2).imageUrl, x: -14, z: -18, wDelta: 0.14, hDelta: 0.14, collected: false },
    ];
  }, []);

  // Echo Lock Pillars (sequence: 0 -> 2 -> 1)
  const echoPillars = useMemo(
    () => [
      { idx: 0, x: -5.5, z: -31, color: '#38bdf8', label: 'C' },
      { idx: 1, x: 0, z: -31, color: '#f59e0b', label: 'E' },
      { idx: 2, x: 5.5, z: -31, color: '#22c55e', label: 'G' },
    ],
    []
  );
  const pillarCd = useRef(0);

  // Decorative Tundra Pine Trees & Crystals
  const trees = useMemo(() => {
    const pts: Array<[number, number, number]> = [];
    for (let i = 0; i < 24; i++) {
      const ang = (i / 24) * Math.PI * 2;
      const dist = 34 + (i % 3) * 5;
      pts.push([Math.cos(ang) * dist, 0, Math.sin(ang) * dist - 6]);
    }
    return pts;
  }, []);

  const shardRefs = useRef<Record<string, THREE.Mesh | null>>({});

  useFrame((state, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const k = keys.current;
    const isDash = k['ShiftLeft'] || k['ShiftRight'];
    const moveSpeed = (isDash ? 14 : 9.2) / Math.max(0.85, bearWidth * 0.72);

    // Camera-aligned XZ movement so A is always screen-left, D is screen-right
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

    // Simple jump physics
    if (k['Space'] && playerPos.current.y <= 0.01) {
      playerVel.current.y = 9.5;
      audioEngine.playNote('C5', '16n');
    }
    playerVel.current.y -= 26 * dt;

    playerPos.current.x += playerVel.current.x * dt;
    playerPos.current.z += playerVel.current.z * dt;
    playerPos.current.y += playerVel.current.y * dt;

    if (playerPos.current.y < 0) {
      playerPos.current.y = 0;
      playerVel.current.y = 0;
    }

    // Soft world bounds
    playerPos.current.x = Math.max(-34, Math.min(34, playerPos.current.x));
    playerPos.current.z = Math.max(-38, Math.min(24, playerPos.current.z));

    const planarSpeed = Math.hypot(playerVel.current.x, playerVel.current.z);
    speedRef.current = planarSpeed;

    if (playerGroup.current) {
      playerGroup.current.position.copy(playerPos.current);
      playerGroup.current.rotation.y = playerYaw.current;
    }

    // Paint responsive color-bleeding footprints on the tundra snow!
    splatterTimer.current -= dt;
    if (planarSpeed > 1.8 && splatterTimer.current <= 0 && playerPos.current.y < 0.15) {
      splatterTimer.current = 0.2;
      addSplatter(playerPos.current.x, playerPos.current.z, palette.accent, 0.65 + bearWidth * 0.2);
    }

    // Smooth chase camera
    const desiredCam = new THREE.Vector3(playerPos.current.x, playerPos.current.y + 8.5, playerPos.current.z + 13.5);
    camera.position.lerp(desiredCam, 0.08);
    camera.lookAt(playerPos.current.x, playerPos.current.y + 1.6, playerPos.current.z - 2.0);

    // Check spatial multi-song zones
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

    // Check Song Shard pickups
    const t = state.clock.elapsedTime;
    for (const sh of shards) {
      const mesh = shardRefs.current[sh.id];
      if (mesh) {
        mesh.position.y = 1.25 + Math.sin(t * 3.2 + sh.x) * 0.28;
        mesh.rotation.y = t * 1.8;
      }
      if (!collectedShardIds.includes(sh.id)) {
        const d = Math.hypot(playerPos.current.x - sh.x, playerPos.current.z - sh.z);
        if (d < 1.85) {
          setCollectedShardIds((prev) => (prev.includes(sh.id) ? prev : [...prev, sh.id]));
          collectShard(sh.zoneId);
          audioEngine.playShardPickup(sh.noteIndex + collectedShardIds.length);
          addSplatter(sh.x, sh.z, sh.color, 2.2);
        }
      }
    }

    // Check LMO Size-Morph pickups
    for (const lf of lmoFinds) {
      if (!collectedLmoIds.includes(lf.id)) {
        const d = Math.hypot(playerPos.current.x - lf.x, playerPos.current.z - lf.z);
        if (d < 1.8) {
          setCollectedLmoIds((prev) => (prev.includes(lf.id) ? prev : [...prev, lf.id]));
          collectLmoPickup(lf.wDelta, lf.hDelta);
          audioEngine.playBounce();
          addSplatter(lf.x, lf.z, '#facc15', 2.4);
        }
      }
    }

    // Check Echo Lock pillars
    if (pillarCd.current > 0) pillarCd.current -= dt;
    if (pillarCd.current <= 0 && !gateUnlocked) {
      for (const p of echoPillars) {
        const d = Math.hypot(playerPos.current.x - p.x, playerPos.current.z - p.z);
        if (d < 2.0) {
          pillarCd.current = 0.85;
          const result = pressEchoPillar(p.idx);
          if (result === 'unlocked') audioEngine.playGateOpen();
          else if (result === 'hit') audioEngine.playNote(['C5', 'E5', 'G5'][p.idx], '4n');
          else audioEngine.playShirleyBonk();
          addSplatter(p.x, p.z, p.color, 2.1);
          break;
        }
      }
    }
  });

  return (
    <group>
      {/* Painterly Arctic Twilight Sky & Fog */}
      <color attach="background" args={['#0d1936']} />
      <fog attach="fog" args={['#0d1936', 28, 76]} />

      {/* Lighting */}
      <ambientLight intensity={0.62} color="#dbeafe" />
      <directionalLight position={[18, 28, 16]} intensity={1.35} color="#fff7ed" castShadow shadow-mapSize={[1024, 1024]} />
      <pointLight position={[0, 8, -28]} intensity={2.2} distance={36} color="#38bdf8" />
      <pointLight position={[13, 5, -4]} intensity={1.4} distance={24} color="#f59e0b" />
      <pointLight position={[-14, 5, -6]} intensity={1.4} distance={24} color="#38bdf8" />

      {/* Aurora Borealis Ribbons */}
      <mesh position={[0, 22, -48]} rotation={[0.15, 0, 0.08]}>
        <planeGeometry args={[95, 10]} />
        <meshBasicMaterial color="#38bdf8" transparent opacity={0.22} side={THREE.DoubleSide} />
      </mesh>
      <mesh position={[12, 26, -52]} rotation={[0.12, -0.1, -0.06]}>
        <planeGeometry args={[85, 8]} />
        <meshBasicMaterial color="#a855f7" transparent opacity={0.18} side={THREE.DoubleSide} />
      </mesh>

      {/* Painted Tundra Ground */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[120, 120]} />
        <meshStandardMaterial map={snowTex} roughness={0.82} metalness={0.04} />
      </mesh>

      {/* Hibernation Wake-Up Cavern Arch (Start Point) */}
      <group position={[0, 0, 18]}>
        <mesh position={[-4.5, 3.2, 0]} castShadow>
          <dodecahedronGeometry args={[3.4, 0]} />
          <meshStandardMaterial color="#334155" roughness={0.9} />
        </mesh>
        <mesh position={[4.5, 3.2, 0]} castShadow>
          <dodecahedronGeometry args={[3.4, 0]} />
          <meshStandardMaterial color="#334155" roughness={0.9} />
        </mesh>
        <mesh position={[0, 5.8, -0.6]} castShadow>
          <boxGeometry args={[11, 2.2, 4.2]} />
          <meshStandardMaterial color="#1e293b" roughness={0.92} />
        </mesh>
        <pointLight position={[0, 3, -1]} intensity={1.8} distance={14} color="#fde68a" />
      </group>

      {/* Reactive Color-Bleeding Footprints / Splashes */}
      {splatters.map((sp) => (
        <mesh key={sp.id} position={[sp.x, 0.03, sp.z]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[sp.radius, 14]} />
          <meshBasicMaterial color={sp.color} transparent opacity={0.34} depthWrite={false} />
        </mesh>
      ))}

      {/* Spatial Multi-Song Zone Rings */}
      {zones.map((z) => (
        <group key={z.id} position={[z.position[0], 0.04, z.position[2]]}>
          <mesh rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[z.radius - 0.35, z.radius, 48]} />
            <meshBasicMaterial color={z.color} transparent opacity={activeZoneId === z.id ? 0.65 : 0.25} side={THREE.DoubleSide} />
          </mesh>
          <mesh rotation={[-Math.PI / 2, 0, 0]}>
            <circleGeometry args={[z.radius, 40]} />
            <meshBasicMaterial color={z.color} transparent opacity={activeZoneId === z.id ? 0.1 : 0.04} depthWrite={false} />
          </mesh>
        </group>
      ))}

      {/* Floating Collectible Song Shards */}
      {shards.map((sh) => {
        if (collectedShardIds.includes(sh.id)) return null;
        return (
          <mesh
            key={sh.id}
            ref={(el) => {
              shardRefs.current[sh.id] = el;
            }}
            position={[sh.x, 1.3, sh.z]}
            castShadow
          >
            <octahedronGeometry args={[0.68, 0]} />
            <meshStandardMaterial color={sh.color} emissive={sh.color} emissiveIntensity={0.65} roughness={0.18} metalness={0.35} />
          </mesh>
        );
      })}

      {/* LMO Company Ownership Finds (Size-Morph Pickups) */}
      {lmoFinds.map((lf) => {
        if (collectedLmoIds.includes(lf.id)) return null;
        return (
          <group key={lf.id} position={[lf.x, 1.2, lf.z]}>
            <mesh castShadow>
              <dodecahedronGeometry args={[0.72, 0]} />
              <meshStandardMaterial color="#facc15" emissive="#ca8a04" emissiveIntensity={0.55} metalness={0.85} roughness={0.18} />
            </mesh>
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -1.12, 0]}>
              <ringGeometry args={[0.85, 1.15, 24]} />
              <meshBasicMaterial color="#facc15" transparent opacity={0.55} side={THREE.DoubleSide} />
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
            <mesh position={[0, 1.8, 0]} castShadow>
              <boxGeometry args={[1.3, 3.6, 1.3]} />
              <meshStandardMaterial
                color={lit ? p.color : '#334155'}
                emissive={p.color}
                emissiveIntensity={lit ? 0.85 : 0.22}
                roughness={0.35}
              />
            </mesh>
            <mesh position={[0, 4.1, 0]}>
              <octahedronGeometry args={[0.5, 0]} />
              <meshStandardMaterial color={p.color} emissive={p.color} emissiveIntensity={lit ? 1.1 : 0.35} />
            </mesh>
          </group>
        );
      })}

      {/* Next-Level Aurora Portal Gate */}
      <group position={[0, 0, -36]}>
        <mesh position={[-3.2, 3.2, 0]} castShadow>
          <boxGeometry args={[1.2, 6.4, 1.2]} />
          <meshStandardMaterial color="#1e293b" roughness={0.5} />
        </mesh>
        <mesh position={[3.2, 3.2, 0]} castShadow>
          <boxGeometry args={[1.2, 6.4, 1.2]} />
          <meshStandardMaterial color="#1e293b" roughness={0.5} />
        </mesh>
        <mesh position={[0, 6.4, 0]} castShadow>
          <boxGeometry args={[7.8, 1.2, 1.4]} />
          <meshStandardMaterial color="#1e293b" roughness={0.5} />
        </mesh>
        <mesh position={[0, 3.0, 0]}>
          <planeGeometry args={[5.2, 5.6]} />
          <meshBasicMaterial
            color={gateUnlocked ? '#38bdf8' : '#475569'}
            transparent
            opacity={gateUnlocked ? 0.52 : 0.22}
            side={THREE.DoubleSide}
          />
        </mesh>
      </group>

      {/* Painted Tundra Perimeter Trees */}
      {trees.map(([x, y, z], i) => (
        <group key={i} position={[x, y, z]}>
          <mesh position={[0, 1.1, 0]} castShadow>
            <cylinderGeometry args={[0.25, 0.35, 2.2, 7]} />
            <meshStandardMaterial color="#78350f" roughness={0.9} />
          </mesh>
          <mesh position={[0, 3.2, 0]} castShadow>
            <coneGeometry args={[1.9, 3.4, 7]} />
            <meshStandardMaterial color={i % 2 === 0 ? '#0f766e' : '#115e59'} roughness={0.85} />
          </mesh>
          <mesh position={[0, 4.9, 0]} castShadow>
            <coneGeometry args={[1.25, 2.4, 7]} />
            <meshStandardMaterial color="#e0f2fe" roughness={0.8} />
          </mesh>
        </group>
      ))}

      {/* Playable Bear */}
      <group ref={playerGroup} position={[0, 0, 14]}>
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
