import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { CATALOG, useGameStore } from '../../lib/store';
import { audioEngine } from '../../lib/audio';
import { BearCharacter } from './BearCharacter';
import { createFieldTurfTexture } from './ProceduralTextures';

// Fixed regulation field size (ALWAYS identical for Ranked & Custom maps)
const FIELD_W = 44;
const FIELD_L = 26;
const HILL_MAX_H = 1.35;

/** Very short, gradual hill peaking at the Union Zone Gazebo (0, 0). */
function getHillHeight(x: number, z: number) {
  const distSq = (x / 18) ** 2 + (z / 12) ** 2;
  return HILL_MAX_H * Math.exp(-distSq * 1.45);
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

export function BattleBearFlagScene() {
  const { camera } = useThree();
  const keys = useKeyboard();
  const playerGroup = useRef<THREE.Group>(null);
  const playerPos = useRef(new THREE.Vector3(-14, getHillHeight(-14, 0), 0));
  const playerVel = useRef(new THREE.Vector3(0, 0, 0));
  const playerYaw = useRef(Math.PI / 2);
  const speedRef = useRef(0);
  const botRefs = useRef<Array<THREE.Group | null>>([]);
  const botSpeedRefs = useRef([
    { current: 3.2 },
    { current: 3.5 },
  ]);
  const captureCooldown = useRef(0);

  const selectedBear = useGameStore((s) => s.selectedBear);
  const palette = useGameStore((s) => s.palette);
  const archetype = useGameStore((s) => s.archetype);
  const bodyMaterial = useGameStore((s) => s.bodyMaterial);
  const bearWidth = useGameStore((s) => s.bearWidth);
  const bearHeight = useGameStore((s) => s.bearHeight);
  const useWheelchair = useGameStore((s) => s.useWheelchair);
  const bbfRanked = useGameStore((s) => s.bbfRanked);
  const bbfObstacles = useGameStore((s) => s.bbfObstacles);
  const scoreBbf = useGameStore((s) => s.scoreBbf);
  const setToast = useGameStore((s) => s.setToast);
  const addSplatter = useGameStore((s) => s.addSplatter);
  const splatters = useGameStore((s) => s.splatters);

  const turfTex = useMemo(() => createFieldTurfTexture(), []);

  // Build gradual-hill regulation field geometry
  const fieldGeo = useMemo(() => {
    const geo = new THREE.PlaneGeometry(FIELD_W, FIELD_L, 36, 24);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      pos.setY(i, getHillHeight(x, z));
    }
    geo.computeVertexNormals();
    return geo;
  }, []);

  const rivalBears = useMemo(() => {
    const b1 = CATALOG.bears.find((b) => b.num === 7) || CATALOG.bears[1];
    const b2 = CATALOG.bears.find((b) => b.num === 23) || CATALOG.bears[2];
    return [b1, b2];
  }, []);

  useFrame((state, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const k = keys.current;

    // Wheelchair Mode = deliberate slower speed + downhill surge + tighter pivot!
    const distFromCenter = Math.hypot(playerPos.current.x, playerPos.current.z);
    const movingOutward = playerPos.current.x * playerVel.current.x + playerPos.current.z * playerVel.current.z > 0;
    const downhillBonus = useWheelchair && movingOutward && distFromCenter < 11 ? 3.2 : 0;
    const baseSpeed = (useWheelchair ? 6.4 : 9.4) + downhillBonus;
    const turnLerp = useWheelchair ? 0.36 : 0.2;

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
      playerVel.current.x = THREE.MathUtils.lerp(playerVel.current.x, move.x * baseSpeed, 0.2);
      playerVel.current.z = THREE.MathUtils.lerp(playerVel.current.z, move.z * baseSpeed, 0.2);
      const targetYaw = Math.atan2(move.x, move.z);
      let diff = targetYaw - playerYaw.current;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      playerYaw.current += diff * turnLerp;
    } else {
      playerVel.current.x = THREE.MathUtils.lerp(playerVel.current.x, 0, 0.22);
      playerVel.current.z = THREE.MathUtils.lerp(playerVel.current.z, 0, 0.22);
    }

    playerPos.current.x = Math.max(-FIELD_W / 2 + 1.4, Math.min(FIELD_W / 2 - 1.4, playerPos.current.x + playerVel.current.x * dt));
    playerPos.current.z = Math.max(-FIELD_L / 2 + 1.4, Math.min(FIELD_L / 2 - 1.4, playerPos.current.z + playerVel.current.z * dt));
    playerPos.current.y = getHillHeight(playerPos.current.x, playerPos.current.z);

    speedRef.current = Math.hypot(playerVel.current.x, playerVel.current.z);
    if (playerGroup.current) {
      playerGroup.current.position.copy(playerPos.current);
      playerGroup.current.rotation.y = playerYaw.current;
    }

    // Union Zone Gazebo control scoring pulse
    if (captureCooldown.current > 0) captureCooldown.current -= dt;
    if (distFromCenter < 3.6 && captureCooldown.current <= 0) {
      captureCooldown.current = 3.2;
      scoreBbf(0);
      audioEngine.playNote('A5', '8n');
      addSplatter(playerPos.current.x, playerPos.current.z, '#38bdf8', 2.4);
      setToast(
        useWheelchair
          ? 'Union Zone Held (Wheelchair Pivot Defense!) +1 Team Blue!'
          : 'Union Zone Captured! +1 Team Blue!'
      );
    }

    // Animate 2 Rival Flag Bears patrolling the hill
    const t = state.clock.elapsedTime;
    rivalBears.forEach((_b, idx) => {
      const ref = botRefs.current[idx];
      if (!ref) return;
      const bx = Math.cos(t * (0.45 + idx * 0.14) + idx * 2.4) * (9 + idx * 3);
      const bz = Math.sin(t * (0.55 + idx * 0.1) + idx * 1.9) * (5 + idx * 2);
      const by = getHillHeight(bx, bz);
      ref.position.set(bx, by, bz);
      ref.rotation.y = Math.atan2(-Math.sin(t * 0.45), Math.cos(t * 0.55));
    });

    // Camera framed over the gradual hill & Union Zone Gazebo
    const targetCam = new THREE.Vector3(playerPos.current.x * 0.35, 13.5, 22.5);
    camera.position.lerp(targetCam, 0.08);
    camera.lookAt(playerPos.current.x * 0.25, 1.4, -1);
  });

  const gazeboY = getHillHeight(0, 0);

  return (
    <group>
      <color attach="background" args={['#0b1528']} />
      <fog attach="fog" args={['#0b1528', 36, 90]} />

      <ambientLight intensity={0.7} />
      <directionalLight position={[14, 26, 18]} intensity={1.4} castShadow shadow-mapSize={[1024, 1024]} />
      <pointLight position={[0, 6.5, 0]} intensity={2.2} distance={24} color="#facc15" />

      {/* Fixed Regulation Field with Subtle Gradual Hill */}
      <mesh geometry={fieldGeo} receiveShadow>
        <meshStandardMaterial map={turfTex} roughness={0.86} metalness={0.04} />
      </mesh>

      {/* Field Regulation Border Lines */}
      <mesh position={[0, 0.06, -FIELD_L / 2]}>
        <boxGeometry args={[FIELD_W, 0.12, 0.28]} />
        <meshBasicMaterial color="#f8fafc" />
      </mesh>
      <mesh position={[0, 0.06, FIELD_L / 2]}>
        <boxGeometry args={[FIELD_W, 0.12, 0.28]} />
        <meshBasicMaterial color="#f8fafc" />
      </mesh>
      <mesh position={[-FIELD_W / 2, 0.06, 0]}>
        <boxGeometry args={[0.28, 0.12, FIELD_L]} />
        <meshBasicMaterial color="#38bdf8" />
      </mesh>
      <mesh position={[FIELD_W / 2, 0.06, 0]}>
        <boxGeometry args={[0.28, 0.12, FIELD_L]} />
        <meshBasicMaterial color="#f43f5e" />
      </mesh>

      {/* Reactive Color Splashes */}
      {splatters.map((sp) => (
        <mesh key={sp.id} position={[sp.x, getHillHeight(sp.x, sp.z) + 0.04, sp.z]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[sp.radius, 14]} />
          <meshBasicMaterial color={sp.color} transparent opacity={0.32} depthWrite={false} />
        </mesh>
      ))}

      {/* Union Zone Gazebo crowning the top of the hill */}
      <group position={[0, gazeboY, 0]}>
        {/* Raised octagonal deck */}
        <mesh position={[0, 0.18, 0]} receiveShadow castShadow>
          <cylinderGeometry args={[3.9, 4.2, 0.36, 8]} />
          <meshStandardMaterial color="#f8fafc" roughness={0.7} />
        </mesh>
        {/* Glowing Union Zone capture ring */}
        <mesh position={[0, 0.38, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[3.35, 3.8, 32]} />
          <meshBasicMaterial color="#facc15" transparent opacity={0.85} side={THREE.DoubleSide} />
        </mesh>
        {/* 6 Gazebo Posts */}
        {Array.from({ length: 6 }).map((_, i) => {
          const ang = (i / 6) * Math.PI * 2;
          return (
            <mesh key={i} position={[Math.cos(ang) * 3.1, 2.1, Math.sin(ang) * 3.1]} castShadow>
              <cylinderGeometry args={[0.14, 0.16, 3.6, 8]} />
              <meshStandardMaterial color="#e2e8f0" roughness={0.5} />
            </mesh>
          );
        })}
        {/* Gazebo Roof */}
        <mesh position={[0, 4.5, 0]} castShadow>
          <coneGeometry args={[4.4, 2.0, 8]} />
          <meshStandardMaterial color="#0284c7" roughness={0.45} metalness={0.18} />
        </mesh>
        {/* Finial Flag */}
        <mesh position={[0, 5.9, 0]}>
          <cylinderGeometry args={[0.06, 0.06, 1.4, 6]} />
          <meshStandardMaterial color="#facc15" metalness={0.85} roughness={0.2} />
        </mesh>
        <mesh position={[0.45, 6.25, 0]}>
          <boxGeometry args={[0.9, 0.5, 0.06]} />
          <meshStandardMaterial color="#facc15" emissive="#ca8a04" emissiveIntensity={0.4} />
        </mesh>
      </group>

      {/* Custom Map Obstacles (Hidden in Ranked Matches!) */}
      {!bbfRanked &&
        bbfObstacles.map((obs) => {
          const y = getHillHeight(obs.x, obs.z);
          if (obs.kind === 'bounce') {
            return (
              <mesh key={obs.id} position={[obs.x, y + 0.25, obs.z]} castShadow>
                <cylinderGeometry args={[1.35, 1.5, 0.5, 16]} />
                <meshStandardMaterial color={obs.color} emissive={obs.color} emissiveIntensity={0.35} />
              </mesh>
            );
          }
          if (obs.kind === 'wall') {
            return (
              <mesh key={obs.id} position={[obs.x, y + 1.0, obs.z]} castShadow>
                <boxGeometry args={[4.2, 2.0, 0.85]} />
                <meshStandardMaterial color={obs.color} roughness={0.55} />
              </mesh>
            );
          }
          return (
            <mesh key={obs.id} position={[obs.x, y + 1.6, obs.z]} castShadow>
              <cylinderGeometry args={[0.85, 1.05, 3.2, 8]} />
              <meshStandardMaterial color={obs.color} roughness={0.45} />
            </mesh>
          );
        })}

      {/* Rival Flag Bears */}
      {rivalBears.map((b, i) => (
        <group
          key={b.id}
          ref={(el) => {
            botRefs.current[i] = el;
          }}
        >
          <BearCharacter
            imageUrl={b.imageUrl}
            palette={{ primary: i === 0 ? '#ef4444' : '#f97316', secondary: '#fecaca', accent: '#f43f5e', glow: '#fb7185' }}
            archetype={i === 0 ? 'koala' : 'normal'}
            materialMode={b.isLegacy ? 'silver' : 'fur'}
            showFlagBelt
            flagColor="#f43f5e"
            useWheelchair={i === 1}
            speedRef={botSpeedRefs.current[i]}
          />
        </group>
      ))}

      {/* Player Flag Bear */}
      <group ref={playerGroup} position={[-14, getHillHeight(-14, 0), 0]}>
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
          showFlagBelt
          flagColor="#38bdf8"
          useWheelchair={useWheelchair}
          speedRef={speedRef}
        />
      </group>
    </group>
  );
}
