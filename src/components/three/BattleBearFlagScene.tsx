import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Environment, Lightformer, RoundedBox, Sparkles, Stars } from '@react-three/drei';
import * as THREE from 'three';
import { CATALOG, useGameStore } from '../../lib/store';
import { audioEngine } from '../../lib/audio';
import { BearCharacter } from './BearCharacter';
import { MountainRing, SkyDome } from './Atmosphere';
import { createChampionshipFieldSet, createShingleRoofTexture } from './ProceduralTextures';

// Fixed regulation field size (ALWAYS identical for Ranked & Custom maps)
const FIELD_W = 44;
const FIELD_L = 26;
const HILL_MAX_H = 1.45;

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
  const playerPos = useRef(new THREE.Vector3(-12, getHillHeight(-12, 0), 2));
  const playerVel = useRef(new THREE.Vector3(0, 0, 0));
  const playerYaw = useRef(Math.PI / 2);
  const speedRef = useRef(0);
  const botRefs = useRef<Array<THREE.Group | null>>([]);
  const botSpeedRefs = useRef([{ current: 3.4 }, { current: 3.6 }]);
  const captureCooldown = useRef(0);
  const gazeboFlagRef = useRef<THREE.Mesh>(null);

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
  const carryingRivalFlag = useGameStore((s) => s.carryingRivalFlag);
  const setCarryingRivalFlag = useGameStore((s) => s.setCarryingRivalFlag);
  const incrementFlagsSnatched = useGameStore((s) => s.incrementFlagsSnatched);
  const setWheelchairSurging = useGameStore((s) => s.setWheelchairSurging);
  const bbfTheme = useGameStore((s) => s.bbfTheme);
  const bbfTeamSize = useGameStore((s) => s.bbfTeamSize);
  const setToast = useGameStore((s) => s.setToast);
  const addSplatter = useGameStore((s) => s.addSplatter);
  const splatters = useGameStore((s) => s.splatters);

  const themeColors = useMemo(() => {
    switch (bbfTheme) {
      case 'ice':
        return { top: '#081229', mid: '#1d4ed8', horizon: '#67e8f9', fog: '#172554', fieldTint: '#bae6fd', mBase: '#1e293b', mSnow: '#e0f2fe', park: '#0f172a' };
      case 'clay':
        return { top: '#2b130f', mid: '#7c2d12', horizon: '#fdba74', fog: '#431407', fieldTint: '#fdba74', mBase: '#451a03', mSnow: '#fed7aa', park: '#451a03' };
      case 'neon':
        return { top: '#13072e', mid: '#5b21b6', horizon: '#f472b6', fog: '#2e1065', fieldTint: '#c4b5fd', mBase: '#1e1b4b', mSnow: '#f0abfc', park: '#171133' };
      default:
        return { top: '#171e46', mid: '#4c3d8a', horizon: '#fb923c', fog: '#3b2f66', fieldTint: '#ffffff', mBase: '#2e2a55', mSnow: '#fed7aa', park: '#1e3a2f' };
    }
  }, [bbfTheme]);

  const fieldSet = useMemo(() => createChampionshipFieldSet(), []);
  const roofTex = useMemo(() => createShingleRoofTexture('#0284c7', '#7dd3fc'), []);
  const surgeRef = useRef(false);
  const snatchCd = useRef(0);

  // Build gradual-hill regulation field geometry
  const fieldGeo = useMemo(() => {
    const geo = new THREE.PlaneGeometry(FIELD_W, FIELD_L, 44, 28);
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

  // Build massive multi-squad Blue & Red teams using real OpenSea portraits
  const squadBears = useMemo(() => {
    const all: Array<{
      key: string;
      team: 'blue' | 'red';
      bear: (typeof CATALOG.bears)[number];
      baseX: number;
      baseZ: number;
      ampX: number;
      ampZ: number;
      phase: number;
      wheelchair: boolean;
      koala: boolean;
    }> = [];
    const pool = CATALOG.bears;
    // Blue allies (player fills slot 0)
    for (let i = 1; i < bbfTeamSize; i++) {
      const lane = (i % 5) - 2;
      const depth = Math.floor(i / 5);
      all.push({
        key: `blue-${i}`,
        team: 'blue',
        bear: pool[(i * 3) % pool.length],
        baseX: -16 + depth * 4.5,
        baseZ: lane * 4.4,
        ampX: 2.2 + (i % 3) * 0.8,
        ampZ: 1.6 + (i % 2) * 0.9,
        phase: i * 1.15,
        wheelchair: i % 4 === 0,
        koala: i % 7 === 0,
      });
    }
    // Red opponents
    for (let i = 0; i < bbfTeamSize; i++) {
      const lane = (i % 5) - 2;
      const depth = Math.floor(i / 5);
      all.push({
        key: `red-${i}`,
        team: 'red',
        bear: pool[(i * 5 + 2) % pool.length],
        baseX: 16 - depth * 4.5,
        baseZ: lane * 4.4,
        ampX: 2.4 + (i % 3) * 0.8,
        ampZ: 1.8 + (i % 2) * 0.8,
        phase: i * 1.37 + 0.8,
        wheelchair: i % 4 === 1,
        koala: i % 6 === 0,
      });
    }
    return all;
  }, [bbfTeamSize]);

  useFrame((state, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const k = keys.current;
    const t = state.clock.elapsedTime;

    if (gazeboFlagRef.current) {
      gazeboFlagRef.current.rotation.y = Math.sin(t * 4.2) * 0.22;
    }

    // Wheelchair Mode = slower top speed + steady hill climb + downhill surge + tighter pivot!
    const distFromCenter = Math.hypot(playerPos.current.x, playerPos.current.z);
    const movingOutward = playerPos.current.x * playerVel.current.x + playerPos.current.z * playerVel.current.z > 0;
    const downhillBonus = useWheelchair && movingOutward && distFromCenter < 11 ? 3.2 : 0;
    const surgingNow = downhillBonus > 0 && Math.hypot(playerVel.current.x, playerVel.current.z) > 5.0;
    if (surgingNow !== surgeRef.current) {
      surgeRef.current = surgingNow;
      setWheelchairSurging(surgingNow);
    }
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

    playerPos.current.x = Math.max(-FIELD_W / 2 + 1.5, Math.min(FIELD_W / 2 - 1.5, playerPos.current.x + playerVel.current.x * dt));
    playerPos.current.z = Math.max(-FIELD_L / 2 + 1.5, Math.min(FIELD_L / 2 - 1.5, playerPos.current.z + playerVel.current.z * dt));
    playerPos.current.y = getHillHeight(playerPos.current.x, playerPos.current.z);

    speedRef.current = Math.hypot(playerVel.current.x, playerVel.current.z);
    if (playerGroup.current) {
      playerGroup.current.position.copy(playerPos.current);
      playerGroup.current.rotation.y = playerYaw.current;
    }

    if (captureCooldown.current > 0) captureCooldown.current -= dt;
    if (distFromCenter < 3.9 && captureCooldown.current <= 0) {
      captureCooldown.current = 3.0;
      const pts = carryingRivalFlag ? 2 : 1;
      scoreBbf(0, pts);
      if (carryingRivalFlag) setCarryingRivalFlag(false);
      audioEngine.playNote(pts === 2 ? 'C6' : 'A5', '8n');
      addSplatter(playerPos.current.x, playerPos.current.z, pts === 2 ? '#facc15' : '#38bdf8', pts === 2 ? 3.2 : 2.4);
      setToast(
        pts === 2
          ? 'FLAG RETURNED to Union Zone Gazebo! +2 BONUS Team Blue!'
          : useWheelchair
          ? 'Union Zone Held (Wheelchair Pivot Defense!) +1 Team Blue!'
          : 'Union Zone Captured! +1 Team Blue!'
      );
    }

    if (snatchCd.current > 0) snatchCd.current -= dt;
    squadBears.forEach((sb, idx) => {
      const ref = botRefs.current[idx];
      if (!ref) return;
      const bx = Math.max(-FIELD_W / 2 + 2, Math.min(FIELD_W / 2 - 2, sb.baseX + Math.cos(t * 0.52 + sb.phase) * sb.ampX));
      const bz = Math.max(-FIELD_L / 2 + 2, Math.min(FIELD_L / 2 - 2, sb.baseZ + Math.sin(t * 0.62 + sb.phase) * sb.ampZ));
      const by = getHillHeight(bx, bz);
      ref.position.set(bx, by, bz);
      ref.rotation.y = Math.atan2(-Math.sin(t * 0.52 + sb.phase), Math.cos(t * 0.62 + sb.phase));
      if (
        sb.team === 'red' &&
        !carryingRivalFlag &&
        snatchCd.current <= 0 &&
        Math.hypot(playerPos.current.x - bx, playerPos.current.z - bz) < 2.6
      ) {
        snatchCd.current = 2.0;
        setCarryingRivalFlag(true);
        incrementFlagsSnatched();
        audioEngine.playBounce();
        addSplatter(bx, bz, '#f43f5e', 2.2);
        setToast('FLAG SNATCHED! Race up to the Union Zone Gazebo for +2!');
      }
    });

    const targetCam = new THREE.Vector3(playerPos.current.x * 0.25, 11.5, 22.5);
    camera.position.lerp(targetCam, 0.08);
    camera.lookAt(playerPos.current.x * 0.15, 2.1, -1.5);
  });

  const gazeboY = getHillHeight(0, 0);
  const floodlights: Array<[number, number]> = [
    [-23, -14],
    [23, -14],
    [-23, 14],
    [23, 14],
  ];

  return (
    <group>
      {/* Theme-Reactive Sky Dome & Horizon Mountains */}
      <SkyDome topColor={themeColors.top} midColor={themeColors.mid} horizonColor={themeColors.horizon} />
      <fog attach="fog" args={[themeColors.fog, 44, 118]} />
      <Stars radius={95} depth={30} count={900} factor={3.2} saturation={0.4} fade speed={0.5} />
      <MountainRing radius={74} count={22} baseColor={themeColors.mBase} snowColor={themeColors.mSnow} minH={16} maxH={32} />

      {/* Studio/Sunset Reflections so Gold, Silver & Wheelchairs gleam */}
      <Environment resolution={128} frames={1}>
        <Lightformer intensity={2.2} color="#fde68a" position={[15, 12, -20]} scale={[25, 10, 1]} />
        <Lightformer intensity={1.4} color="#7dd3fc" position={[-15, 16, 10]} scale={[25, 10, 1]} />
        <Lightformer intensity={1.1} color="#fb923c" position={[0, 5, -35]} scale={[40, 8, 1]} />
      </Environment>

      {/* Rich Three-Point Lighting */}
      <hemisphereLight args={['#a5b4fc', '#14532d', 0.85]} />
      <directionalLight
        position={[18, 26, 20]}
        intensity={1.9}
        color="#ffedd5"
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-28}
        shadow-camera-right={28}
        shadow-camera-top={22}
        shadow-camera-bottom={-22}
      />
      <directionalLight position={[-18, 10, -24]} intensity={0.95} color="#38bdf8" />
      <pointLight position={[0, 5.2, 0]} intensity={3.2} distance={22} color="#fde68a" />

      {/* Golden Floating Motes */}
      <Sparkles count={85} scale={[48, 12, 32]} position={[0, 6, 0]} size={3.2} speed={0.35} color="#fde68a" opacity={0.65} />

      {/* Surrounding Outer Park Ground Apron */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.35, 0]} receiveShadow>
        <circleGeometry args={[92, 48]} />
        <meshStandardMaterial color={themeColors.park} roughness={0.95} />
      </mesh>

      {/* Stadium Perimeter Retaining Apron (Concrete/Timber Track) */}
      <RoundedBox args={[FIELD_W + 6, 0.7, FIELD_L + 6]} radius={0.3} position={[0, -0.34, 0]} receiveShadow>
        <meshStandardMaterial color="#334155" roughness={0.85} />
      </RoundedBox>

      {/* Fixed Regulation Field with Subtle Gradual Hill */}
      <mesh geometry={fieldGeo} receiveShadow>
        <meshStandardMaterial
          map={fieldSet.map}
          bumpMap={fieldSet.bumpMap}
          bumpScale={0.08}
          color={themeColors.fieldTint}
          roughness={0.84}
          metalness={0.04}
        />
      </mesh>

      {/* Low Stadium Sideline Boards & Team Colors */}
      <mesh position={[0, 0.35, -FIELD_L / 2 - 0.5]} castShadow receiveShadow>
        <boxGeometry args={[FIELD_W + 1.4, 0.85, 0.45]} />
        <meshStandardMaterial color="#1e293b" roughness={0.65} />
      </mesh>
      <mesh position={[-FIELD_W / 2 - 0.5, 0.35, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.45, 0.85, FIELD_L + 1.4]} />
        <meshStandardMaterial color="#0284c7" roughness={0.45} emissive="#0369a1" emissiveIntensity={0.25} />
      </mesh>
      <mesh position={[FIELD_W / 2 + 0.5, 0.35, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.45, 0.85, FIELD_L + 1.4]} />
        <meshStandardMaterial color="#e11d48" roughness={0.45} emissive="#be123c" emissiveIntensity={0.25} />
      </mesh>

      {/* Spectator Bleacher Terraces (Back & Sides) */}
      <group position={[0, 0, -FIELD_L / 2 - 3.6]}>
        {[0, 1, 2].map((tier) => (
          <RoundedBox
            key={tier}
            args={[FIELD_W + 2, 0.8, 1.5]}
            radius={0.1}
            position={[0, 0.5 + tier * 0.95, -tier * 1.45]}
            castShadow
            receiveShadow
          >
            <meshStandardMaterial color={tier % 2 === 0 ? '#475569' : '#334155'} roughness={0.78} />
          </RoundedBox>
        ))}
        {/* Pennant banner rail */}
        {Array.from({ length: 11 }).map((_, i) => (
          <mesh key={i} position={[-20 + i * 4, 3.6, -4.1]}>
            <coneGeometry args={[0.38, 0.85, 3]} />
            <meshStandardMaterial
              color={i % 3 === 0 ? '#38bdf8' : i % 3 === 1 ? '#facc15' : '#fb7185'}
              emissive={i % 3 === 0 ? '#0284c7' : i % 3 === 1 ? '#ca8a04' : '#e11d48'}
              emissiveIntensity={0.25}
            />
          </mesh>
        ))}
      </group>

      {/* 4 Towering Stadium Floodlight Pylons */}
      {floodlights.map(([lx, lz], i) => (
        <group key={i} position={[lx, 0, lz]}>
          <mesh position={[0, 7.5, 0]} castShadow>
            <cylinderGeometry args={[0.22, 0.36, 15, 10]} />
            <meshStandardMaterial color="#cbd5e1" metalness={0.82} roughness={0.28} />
          </mesh>
          <group position={[0, 15.2, 0]} lookAt-ignore rotation={[0, Math.atan2(-lx, -lz), 0]}>
            <RoundedBox args={[3.4, 1.5, 0.5]} radius={0.1}>
              <meshStandardMaterial color="#1e293b" metalness={0.7} roughness={0.3} />
            </RoundedBox>
            <mesh position={[0, 0, 0.28]}>
              <planeGeometry args={[3.0, 1.1]} />
              <meshBasicMaterial color="#fef08a" />
            </mesh>
          </group>
        </group>
      ))}

      {/* Reactive Color Splashes */}
      {splatters.map((sp) => (
        <mesh key={sp.id} position={[sp.x, getHillHeight(sp.x, sp.z) + 0.04, sp.z]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[sp.radius, 18]} />
          <meshBasicMaterial color={sp.color} transparent opacity={0.34} depthWrite={false} />
        </mesh>
      ))}

      {/* Ornate Union Zone Gazebo crowning the top of the hill */}
      <group position={[0, gazeboY, 0]}>
        {/* Lower stone plinth */}
        <mesh position={[0, 0.08, 0]} receiveShadow castShadow>
          <cylinderGeometry args={[4.6, 4.9, 0.28, 8]} />
          <meshStandardMaterial color="#cbd5e1" roughness={0.78} />
        </mesh>
        {/* Upper marble deck */}
        <mesh position={[0, 0.32, 0]} receiveShadow castShadow>
          <cylinderGeometry args={[3.95, 4.15, 0.28, 8]} />
          <meshStandardMaterial color="#f8fafc" roughness={0.55} />
        </mesh>
        {/* Glowing Union Zone Gold Ring */}
        <mesh position={[0, 0.48, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[3.38, 3.86, 32]} />
          <meshBasicMaterial color="#fde047" transparent opacity={0.92} side={THREE.DoubleSide} />
        </mesh>
        {/* 8 Fluted Columns + Base Pedestals + Decorative Railings */}
        {Array.from({ length: 8 }).map((_, i) => {
          const ang = (i / 8) * Math.PI * 2;
          const nextAng = ((i + 1) / 8) * Math.PI * 2;
          const mx = ((Math.cos(ang) + Math.cos(nextAng)) / 2) * 3.32;
          const mz = ((Math.sin(ang) + Math.sin(nextAng)) / 2) * 3.32;
          const railRot = -Math.atan2(Math.sin(nextAng) - Math.sin(ang), Math.cos(nextAng) - Math.cos(ang));
          return (
            <group key={i}>
              <mesh position={[Math.cos(ang) * 3.35, 0.65, Math.sin(ang) * 3.35]} castShadow>
                <boxGeometry args={[0.38, 0.42, 0.38]} />
                <meshStandardMaterial color="#e2e8f0" roughness={0.55} />
              </mesh>
              <mesh position={[Math.cos(ang) * 3.35, 2.35, Math.sin(ang) * 3.35]} castShadow>
                <cylinderGeometry args={[0.14, 0.17, 3.1, 10]} />
                <meshStandardMaterial color="#f8fafc" roughness={0.42} />
              </mesh>
              {/* Leave front & back entry arches open, railings on sides */}
              {i !== 1 && i !== 2 && i !== 5 && i !== 6 && (
                <mesh position={[mx, 1.15, mz]} rotation={[0, railRot, 0]} castShadow>
                  <boxGeometry args={[2.35, 0.12, 0.12]} />
                  <meshStandardMaterial color="#f59e0b" metalness={0.65} roughness={0.3} />
                </mesh>
              )}
            </group>
          );
        })}
        {/* Brass Cornice Ring */}
        <mesh position={[0, 3.92, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow>
          <torusGeometry args={[3.65, 0.14, 10, 8]} />
          <meshStandardMaterial color="#f59e0b" metalness={0.85} roughness={0.22} />
        </mesh>
        {/* Layered Scalloped Shingle Cupola Roof */}
        <mesh position={[0, 4.95, 0]} castShadow>
          <coneGeometry args={[4.75, 2.1, 8]} />
          <meshStandardMaterial map={roofTex} roughness={0.48} metalness={0.18} />
        </mesh>
        {/* Upper Cupola Tier */}
        <mesh position={[0, 6.2, 0]} castShadow>
          <coneGeometry args={[1.65, 1.1, 8]} />
          <meshStandardMaterial color="#facc15" metalness={0.88} roughness={0.2} />
        </mesh>
        {/* Warm Interior Hanging Lantern */}
        <mesh position={[0, 3.25, 0]}>
          <octahedronGeometry args={[0.42, 0]} />
          <meshStandardMaterial color="#fef08a" emissive="#facc15" emissiveIntensity={1.6} />
        </mesh>
        {/* Finial Pole & Banner Flag */}
        <mesh position={[0, 7.15, 0]}>
          <cylinderGeometry args={[0.06, 0.08, 1.8, 8]} />
          <meshStandardMaterial color="#fbbf24" metalness={0.92} roughness={0.18} />
        </mesh>
        <mesh ref={gazeboFlagRef} position={[0.55, 7.65, 0]}>
          <boxGeometry args={[1.1, 0.56, 0.06]} />
          <meshStandardMaterial color="#facc15" emissive="#ca8a04" emissiveIntensity={0.45} />
        </mesh>
      </group>

      {/* Custom Map Obstacles (Hidden in Ranked Matches!) */}
      {!bbfRanked &&
        bbfObstacles.map((obs) => {
          const y = getHillHeight(obs.x, obs.z);
          if (obs.kind === 'bounce') {
            return (
              <mesh key={obs.id} position={[obs.x, y + 0.28, obs.z]} castShadow>
                <cylinderGeometry args={[1.35, 1.55, 0.56, 16]} />
                <meshStandardMaterial color={obs.color} emissive={obs.color} emissiveIntensity={0.42} roughness={0.25} />
              </mesh>
            );
          }
          if (obs.kind === 'wall') {
            return (
              <RoundedBox key={obs.id} args={[4.2, 2.0, 0.85]} radius={0.14} position={[obs.x, y + 1.0, obs.z]} castShadow>
                <meshStandardMaterial color={obs.color} roughness={0.45} />
              </RoundedBox>
            );
          }
          return (
            <mesh key={obs.id} position={[obs.x, y + 1.6, obs.z]} castShadow>
              <cylinderGeometry args={[0.85, 1.05, 3.2, 8]} />
              <meshStandardMaterial color={obs.color} roughness={0.4} metalness={0.2} />
            </mesh>
          );
        })}

      {/* Full Multi-Squad Blue & Red Flag Bear Teams */}
      {squadBears.map((sb, i) => (
        <group
          key={sb.key}
          position={[sb.baseX, getHillHeight(sb.baseX, sb.baseZ), sb.baseZ]}
          ref={(el) => {
            botRefs.current[i] = el;
          }}
        >
          <BearCharacter
            imageUrl={sb.bear.imageUrl}
            palette={
              sb.team === 'blue'
                ? { primary: '#0284c7', secondary: '#bae6fd', accent: '#38bdf8', glow: '#7dd3fc' }
                : { primary: '#dc2626', secondary: '#fecaca', accent: '#f43f5e', glow: '#fb7185' }
            }
            archetype={sb.koala ? 'koala' : 'normal'}
            materialMode={sb.bear.isLegacy ? 'silver' : 'fur'}
            showFlagBelt
            flagColor={sb.team === 'blue' ? '#38bdf8' : '#f43f5e'}
            useWheelchair={sb.wheelchair}
            speedRef={botSpeedRefs.current[i % botSpeedRefs.current.length]}
          />
        </group>
      ))}

      {/* Player Flag Bear */}
      <group ref={playerGroup} position={[-12, getHillHeight(-12, 2), 2]}>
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
