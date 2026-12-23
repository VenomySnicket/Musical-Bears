import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Environment, Lightformer, RoundedBox, Sparkles, Stars } from '@react-three/drei';
import * as THREE from 'three';
import { CATALOG, useGameStore } from '../../lib/store';
import {
  BBF_FORMAT_COUNTS,
  BBF_ROLE_BELT_COLORS,
  BBF_TEAMS,
  type BbfRole,
  type BbfTeamId,
} from '../../types';
import { audioEngine } from '../../lib/audio';
import { BearCharacter } from './BearCharacter';
import { MountainRing, SkyDome } from './Atmosphere';
import { createChampionshipFieldSet, createShingleRoofTexture } from './ProceduralTextures';

// Fixed regulation 4-corner Puzzle Tundra square (scaled from official 100×100 yd box; 70 yds corner→center)
const FIELD_SIZE = 44;
const HALF = FIELD_SIZE / 2;
const HILL_MAX_H = 1.5;

/** Very short, gradual hill peaking at the central Union Zone Gazebo (0, 0). */
function getHillHeight(x: number, z: number) {
  const distSq = (x / 18) ** 2 + (z / 18) ** 2;
  return HILL_MAX_H * Math.exp(-distSq * 1.45);
}

/** Official elemental reset rules from Battle Bear Flag (Game) wiki. */
function canReset(attacker: BbfRole, target: BbfRole): boolean {
  if (attacker === 'flag') return false; // Flag Bear is defenseless
  if (target === 'flag') return true; // Any elemental bear can reset Flag Bear
  if (attacker === 'fire') return target === 'fire' || target === 'flora';
  if (attacker === 'water') return target === 'fire' || target === 'wind';
  if (attacker === 'wind') return target === 'fire' || target === 'flora';
  if (attacker === 'flora') return target === 'water';
  return false;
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

interface RosterEntry {
  key: string;
  teamId: BbfTeamId;
  role: BbfRole;
  bear: (typeof CATALOG.bears)[number];
  homeX: number;
  homeZ: number;
  phase: number;
  radius: number;
  wheelchair: boolean;
  koala: boolean;
}

export function BattleBearFlagScene() {
  const { camera } = useThree();
  const keys = useKeyboard();
  const playerGroup = useRef<THREE.Group>(null);
  const playerPos = useRef(new THREE.Vector3(-15, getHillHeight(-15, 10), 10));
  const playerVel = useRef(new THREE.Vector3(0, 0, 0));
  const playerYaw = useRef(Math.PI * 0.75);
  const speedRef = useRef(0);
  const botRefs = useRef<Array<THREE.Group | null>>([]);
  const botSpeedRefs = useRef([{ current: 3.1 }, { current: 3.4 }, { current: 2.8 }]);
  const tagCooldown = useRef(0);
  const unionCooldown = useRef(0);
  const burnTimer = useRef(0);
  const gazeboFlagRef = useRef<THREE.Mesh>(null);
  const surgeRef = useRef(false);

  const selectedBear = useGameStore((s) => s.selectedBear);
  const palette = useGameStore((s) => s.palette);
  const archetype = useGameStore((s) => s.archetype);
  const bodyMaterial = useGameStore((s) => s.bodyMaterial);
  const bearWidth = useGameStore((s) => s.bearWidth);
  const bearHeight = useGameStore((s) => s.bearHeight);
  const useWheelchair = useGameStore((s) => s.useWheelchair);
  const bbfRanked = useGameStore((s) => s.bbfRanked);
  const bbfObstacles = useGameStore((s) => s.bbfObstacles);
  const bbfFormat = useGameStore((s) => s.bbfFormat);
  const bbfPlayerRole = useGameStore((s) => s.bbfPlayerRole);
  const bbfAllianceUnion = useGameStore((s) => s.bbfAllianceUnion);
  const setBbfAllianceUnion = useGameStore((s) => s.setBbfAllianceUnion);
  const setBbfWinner = useGameStore((s) => s.setBbfWinner);
  const scoreBbf = useGameStore((s) => s.scoreBbf);
  const setWheelchairSurging = useGameStore((s) => s.setWheelchairSurging);
  const bbfTheme = useGameStore((s) => s.bbfTheme);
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

  // Build square 4-corner Puzzle Tundra geometry with gradual central hill
  const fieldGeo = useMemo(() => {
    const geo = new THREE.PlaneGeometry(FIELD_SIZE, FIELD_SIZE, 44, 44);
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

  // Build official 4-team rosters (The Paw: A+B vs The Claw: C+D)
  const squadBears = useMemo<RosterEntry[]>(() => {
    const counts = BBF_FORMAT_COUNTS[bbfFormat];
    const pool = CATALOG.bears;
    const entries: RosterEntry[] = [];
    let seed = 0;

    BBF_TEAMS.forEach((team) => {
      const roles: BbfRole[] = ['flag'];
      for (let i = 0; i < counts.fire; i++) roles.push('fire');
      for (let i = 0; i < counts.water; i++) roles.push('water');
      for (let i = 0; i < counts.wind; i++) roles.push('wind');
      for (let i = 0; i < counts.flora; i++) roles.push('flora');

      // Player fills Team A's chosen role slot (first match skipped)
      let skippedPlayerSlot = false;
      roles.forEach((role, idx) => {
        if (team.id === 0 && !skippedPlayerSlot && role === bbfPlayerRole) {
          skippedPlayerSlot = true;
          return;
        }
        const angle = (idx / roles.length) * Math.PI * 2;
        const spread = role === 'flag' ? 1.8 : 4.2 + (idx % 3) * 1.4;
        const toCenterX = -Math.sign(team.cornerX);
        const toCenterZ = -Math.sign(team.cornerZ);
        const forward = role === 'flag' ? 1.5 : role === 'flora' ? 4.5 : 8.5;
        entries.push({
          key: `${team.letter}-${role}-${idx}`,
          teamId: team.id,
          role,
          bear: pool[(seed++ * 3 + team.id * 5) % pool.length],
          homeX: team.cornerX + toCenterX * forward + Math.cos(angle) * spread * 0.65,
          homeZ: team.cornerZ + toCenterZ * forward + Math.sin(angle) * spread * 0.65,
          phase: seed * 1.13,
          radius: role === 'flag' ? 2.1 : role === 'wind' ? 4.2 : 3.0,
          wheelchair: role === 'flag' ? team.id % 2 === 1 : idx % 5 === 0,
          koala: seed % 11 === 0,
        });
      });
    });

    return entries;
  }, [bbfFormat, bbfPlayerRole]);

  // Reset player position when switching back to BBF or format
  useEffect(() => {
    playerPos.current.set(-15, getHillHeight(-15, 10), 10);
    burnTimer.current = 0;
  }, [bbfFormat]);

  useFrame((state, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const k = keys.current;
    const t = state.clock.elapsedTime;

    if (gazeboFlagRef.current) {
      gazeboFlagRef.current.rotation.y = Math.sin(t * 4.2) * 0.22;
    }

    if (burnTimer.current > 0) {
      burnTimer.current = Math.max(0, burnTimer.current - dt);
    }

    // Wheelchair Mode = slower top speed + tighter pivot + downhill surge
    const distFromCenter = Math.hypot(playerPos.current.x, playerPos.current.z);
    const movingOutward = playerPos.current.x * playerVel.current.x + playerPos.current.z * playerVel.current.z > 0;
    const downhillBonus = useWheelchair && movingOutward && distFromCenter < 13 ? 3.2 : 0;
    const surgingNow = downhillBonus > 0 && Math.hypot(playerVel.current.x, playerVel.current.z) > 5.0;
    if (surgingNow !== surgeRef.current) {
      surgeRef.current = surgingNow;
      setWheelchairSurging(surgingNow);
    }
    const baseSpeed = (useWheelchair ? 6.5 : 9.6) + downhillBonus;
    const turnLerp = useWheelchair ? 0.36 : 0.2;

    const fwd = new THREE.Vector3();
    camera.getWorldDirection(fwd);
    fwd.y = 0;
    if (fwd.lengthSq() > 0.0001) fwd.normalize();
    const right = new THREE.Vector3().crossVectors(fwd, new THREE.Vector3(0, 1, 0)).normalize();

    const move = new THREE.Vector3();
    if (burnTimer.current <= 0) {
      if (k['KeyW'] || k['ArrowUp']) move.add(fwd);
      if (k['KeyS'] || k['ArrowDown']) move.sub(fwd);
      if (k['KeyD'] || k['ArrowRight']) move.add(right);
      if (k['KeyA'] || k['ArrowLeft']) move.sub(right);
    }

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

    playerPos.current.x = Math.max(-HALF + 1.6, Math.min(HALF - 1.6, playerPos.current.x + playerVel.current.x * dt));
    playerPos.current.z = Math.max(-HALF + 1.6, Math.min(HALF - 1.6, playerPos.current.z + playerVel.current.z * dt));
    playerPos.current.y = getHillHeight(playerPos.current.x, playerPos.current.z);

    speedRef.current = Math.hypot(playerVel.current.x, playerVel.current.z);
    if (playerGroup.current) {
      playerGroup.current.position.copy(playerPos.current);
      playerGroup.current.rotation.y = playerYaw.current;
    }

    // Union Zone Gazebo: Flag Union (+250 pts each to allied teams, highest overall score wins!)
    if (unionCooldown.current > 0) unionCooldown.current -= dt;
    if (distFromCenter < 4.2 && unionCooldown.current <= 0 && !bbfAllianceUnion) {
      unionCooldown.current = 4.0;
      if (bbfPlayerRole === 'flag') {
        scoreBbf(0, 250);
        scoreBbf(1, 250);
        setBbfAllianceUnion('The Paw');
        const scores = useGameStore.getState().bbfScore;
        let winner: BbfTeamId = 0;
        let best = scores[0];
        ([1, 2, 3] as BbfTeamId[]).forEach((tid) => {
          if (scores[tid] > best) {
            best = scores[tid];
            winner = tid;
          }
        });
        setBbfWinner(winner);
        audioEngine.playNote('C6', '4n');
        addSplatter(0, 0, '#facc15', 5.0);
        setToast(
          scores[0] === scores[1]
            ? 'THE PAW UNITED FLAGS! +250 each — TIED! 49-yd Flag Bear Dash decides!'
            : `THE PAW UNITED FLAGS! +250 each — ${BBF_TEAMS[winner].name} leads & wins!`
        );
      } else {
        scoreBbf(0, 5);
        audioEngine.playNote('A5', '8n');
        addSplatter(playerPos.current.x, playerPos.current.z, '#38bdf8', 2.4);
        setToast('Union Zone control! Bring Team A & B Flag Bears here for +250 each!');
      }
    }

    // Animate all 4 teams & resolve official elemental belt pulls / resets
    if (tagCooldown.current > 0) tagCooldown.current -= dt;
    squadBears.forEach((sb, idx) => {
      const ref = botRefs.current[idx];
      if (!ref) return;
      const bx = Math.max(-HALF + 2, Math.min(HALF - 2, sb.homeX + Math.cos(t * 0.48 + sb.phase) * sb.radius));
      const bz = Math.max(-HALF + 2, Math.min(HALF - 2, sb.homeZ + Math.sin(t * 0.56 + sb.phase) * sb.radius));
      const by = getHillHeight(bx, bz);
      ref.position.set(bx, by, bz);
      ref.rotation.y = Math.atan2(-Math.sin(t * 0.48 + sb.phase), Math.cos(t * 0.56 + sb.phase));

      // Elemental Reset / Sacrifice interaction with opposing teams (C & D)
      if (sb.teamId >= 2 && tagCooldown.current <= 0) {
        const d = Math.hypot(playerPos.current.x - bx, playerPos.current.z - bz);
        if (d < 2.7) {
          if (canReset(bbfPlayerRole, sb.role)) {
            tagCooldown.current = 1.6;
            const pts = sb.role === 'flora' ? 2 : 5;
            scoreBbf(0, pts);
            audioEngine.playBounce();
            addSplatter(bx, bz, BBF_ROLE_BELT_COLORS[sb.role], 2.2);
            setToast(
              sb.role === 'flora'
                ? 'Flora Sacrifice! "Root, root, root!" Team A +2 pts!'
                : `BELT PULL RESET! ${bbfPlayerRole.toUpperCase()} reset ${BBF_TEAMS[sb.teamId].name} ${sb.role.toUpperCase()}! +5 pts`
            );
          } else if (canReset(sb.role, bbfPlayerRole)) {
            tagCooldown.current = 2.0;
            scoreBbf(sb.teamId, 5);
            audioEngine.playNote('C3', '8n');
            addSplatter(playerPos.current.x, playerPos.current.z, '#ef4444', 2.4);
            // Reset player back to Team A Genesis Zone corner
            playerPos.current.set(-16.5, getHillHeight(-16.5, 11.5), 11.5);
            if (bbfPlayerRole === 'flag' && sb.role === 'fire') {
              burnTimer.current = 4.0; // shortened arcade representation of 90s Burn Penalty
              setToast('BURNED by Fire Bear! Team A reset to Genesis Zone! (Official: 90s Burn)');
            } else {
              setToast(`Reset by ${BBF_TEAMS[sb.teamId].name} ${sb.role.toUpperCase()}! +5 to them — back to Genesis Zone!`);
            }
          }
        }
      }
    });

    const targetCam = new THREE.Vector3(playerPos.current.x * 0.25, 18.5, 31.0);
    camera.position.lerp(targetCam, 0.08);
    camera.lookAt(playerPos.current.x * 0.14, 1.5, -1.0);
  });

  const gazeboY = getHillHeight(0, 0);
  const floodlights: Array<[number, number]> = [
    [-HALF - 2, -HALF - 2],
    [HALF + 2, -HALF - 2],
    [-HALF - 2, HALF + 2],
    [HALF + 2, HALF + 2],
  ];

  return (
    <group>
      {/* Theme-Reactive Sky Dome & Horizon Mountains */}
      <SkyDome topColor={themeColors.top} midColor={themeColors.mid} horizonColor={themeColors.horizon} />
      <fog attach="fog" args={[themeColors.fog, 58, 138]} />
      <Stars radius={105} depth={30} count={900} factor={3.2} saturation={0.4} fade speed={0.5} />
      <MountainRing radius={86} count={24} baseColor={themeColors.mBase} snowColor={themeColors.mSnow} minH={16} maxH={32} />

      <Environment resolution={128} frames={1}>
        <Lightformer intensity={2.2} color="#fde68a" position={[15, 12, -20]} scale={[25, 10, 1]} />
        <Lightformer intensity={1.4} color="#7dd3fc" position={[-15, 16, 10]} scale={[25, 10, 1]} />
        <Lightformer intensity={1.1} color="#fb923c" position={[0, 5, -35]} scale={[40, 8, 1]} />
      </Environment>

      <hemisphereLight args={['#a5b4fc', '#14532d', 0.85]} />
      <directionalLight
        position={[18, 28, 20]}
        intensity={1.9}
        color="#ffedd5"
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-30}
        shadow-camera-right={30}
        shadow-camera-top={30}
        shadow-camera-bottom={-30}
      />
      <directionalLight position={[-18, 10, -24]} intensity={0.95} color="#38bdf8" />
      <pointLight position={[0, 5.2, 0]} intensity={3.2} distance={24} color="#fde68a" />

      <Sparkles count={90} scale={[48, 12, 48]} position={[0, 6, 0]} size={3.2} speed={0.35} color="#fde68a" opacity={0.62} />

      {/* Surrounding Outer Park Ground Apron */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.35, 0]} receiveShadow>
        <circleGeometry args={[102, 48]} />
        <meshStandardMaterial color={themeColors.park} roughness={0.95} />
      </mesh>

      {/* Stadium Perimeter Retaining Apron */}
      <RoundedBox args={[FIELD_SIZE + 6, 0.7, FIELD_SIZE + 6]} radius={0.3} position={[0, -0.34, 0]} receiveShadow>
        <meshStandardMaterial color="#334155" roughness={0.85} />
      </RoundedBox>

      {/* Fixed 4-Corner Puzzle Tundra Field with Subtle Gradual Hill */}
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

      {/* 4 Corner Genesis Zones (A+B = The Paw, C+D = The Claw) */}
      {BBF_TEAMS.map((team) => {
        const y = getHillHeight(team.cornerX, team.cornerZ);
        return (
          <group key={team.letter} position={[team.cornerX, y + 0.08, team.cornerZ]}>
            <mesh rotation={[-Math.PI / 2, 0, 0]}>
              <circleGeometry args={[4.4, 24]} />
              <meshBasicMaterial color={team.color} transparent opacity={0.28} depthWrite={false} />
            </mesh>
            <mesh rotation={[-Math.PI / 2, 0, 0]}>
              <ringGeometry args={[4.0, 4.5, 24]} />
              <meshBasicMaterial color={team.color} transparent opacity={0.9} side={THREE.DoubleSide} />
            </mesh>
            {/* Corner Flag Banner Pole */}
            <mesh position={[Math.sign(team.cornerX) * 2.8, 2.4, Math.sign(team.cornerZ) * 2.8]}>
              <cylinderGeometry args={[0.1, 0.12, 4.8, 8]} />
              <meshStandardMaterial color="#e2e8f0" metalness={0.7} roughness={0.3} />
            </mesh>
            <mesh position={[Math.sign(team.cornerX) * 2.1, 4.3, Math.sign(team.cornerZ) * 2.8]}>
              <boxGeometry args={[1.6, 0.9, 0.08]} />
              <meshStandardMaterial color={team.color} emissive={team.color} emissiveIntensity={0.4} />
            </mesh>
          </group>
        );
      })}

      {/* Center Dividing Line between Alliances: The Paw (West) vs The Claw (East) */}
      <mesh position={[0, getHillHeight(0, 0) * 0.35 + 0.06, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[0.25, FIELD_SIZE - 1]} />
        <meshBasicMaterial color="#ffffff" transparent opacity={0.42} />
      </mesh>

      {/* Low Sideline Perimeter Boards */}
      <mesh position={[0, 0.35, -HALF - 0.5]} castShadow receiveShadow>
        <boxGeometry args={[FIELD_SIZE + 1.4, 0.85, 0.45]} />
        <meshStandardMaterial color="#1e293b" roughness={0.65} />
      </mesh>
      <mesh position={[0, 0.35, HALF + 0.5]} castShadow receiveShadow>
        <boxGeometry args={[FIELD_SIZE + 1.4, 0.85, 0.45]} />
        <meshStandardMaterial color="#1e293b" roughness={0.65} />
      </mesh>
      <mesh position={[-HALF - 0.5, 0.35, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.45, 0.85, FIELD_SIZE + 1.4]} />
        <meshStandardMaterial color="#38bdf8" roughness={0.45} emissive="#0284c7" emissiveIntensity={0.22} />
      </mesh>
      <mesh position={[HALF + 0.5, 0.35, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.45, 0.85, FIELD_SIZE + 1.4]} />
        <meshStandardMaterial color="#f43f5e" roughness={0.45} emissive="#be123c" emissiveIntensity={0.22} />
      </mesh>

      {/* 4 Towering Stadium Floodlight Pylons */}
      {floodlights.map(([lx, lz], i) => (
        <group key={i} position={[lx, 0, lz]}>
          <mesh position={[0, 8.2, 0]} castShadow>
            <cylinderGeometry args={[0.24, 0.38, 16.4, 10]} />
            <meshStandardMaterial color="#cbd5e1" metalness={0.82} roughness={0.28} />
          </mesh>
          <group position={[0, 16.6, 0]} rotation={[0, Math.atan2(-lx, -lz), 0]}>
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
        <mesh key={sp.id} position={[sp.x, getHillHeight(sp.x, sp.z) + 0.05, sp.z]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[sp.radius, 18]} />
          <meshBasicMaterial color={sp.color} transparent opacity={0.34} depthWrite={false} />
        </mesh>
      ))}

      {/* Ornate Union Zone Gazebo crowning the center of the hill */}
      <group position={[0, gazeboY, 0]}>
        <mesh position={[0, 0.08, 0]} receiveShadow castShadow>
          <cylinderGeometry args={[4.6, 4.9, 0.28, 8]} />
          <meshStandardMaterial color="#cbd5e1" roughness={0.78} />
        </mesh>
        <mesh position={[0, 0.32, 0]} receiveShadow castShadow>
          <cylinderGeometry args={[3.95, 4.15, 0.28, 8]} />
          <meshStandardMaterial color="#f8fafc" roughness={0.55} />
        </mesh>
        <mesh position={[0, 0.48, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[3.38, 3.86, 32]} />
          <meshBasicMaterial color="#fde047" transparent opacity={0.92} side={THREE.DoubleSide} />
        </mesh>
        {Array.from({ length: 8 }).map((_, i) => {
          const ang = (i / 8) * Math.PI * 2;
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
            </group>
          );
        })}
        <mesh position={[0, 3.92, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow>
          <torusGeometry args={[3.65, 0.14, 10, 8]} />
          <meshStandardMaterial color="#f59e0b" metalness={0.85} roughness={0.22} />
        </mesh>
        <mesh position={[0, 4.95, 0]} castShadow>
          <coneGeometry args={[4.75, 2.1, 8]} />
          <meshStandardMaterial map={roofTex} roughness={0.48} metalness={0.18} />
        </mesh>
        <mesh position={[0, 6.2, 0]} castShadow>
          <coneGeometry args={[1.65, 1.1, 8]} />
          <meshStandardMaterial color="#facc15" metalness={0.88} roughness={0.2} />
        </mesh>
        <mesh position={[0, 3.25, 0]}>
          <octahedronGeometry args={[0.42, 0]} />
          <meshStandardMaterial color="#fef08a" emissive="#facc15" emissiveIntensity={1.6} />
        </mesh>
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

      {/* 4 Official Teams (Team A+B = The Paw, Team C+D = The Claw) */}
      {squadBears.map((sb, i) => {
        const team = BBF_TEAMS[sb.teamId];
        return (
          <group
            key={sb.key}
            position={[sb.homeX, getHillHeight(sb.homeX, sb.homeZ), sb.homeZ]}
            ref={(el) => {
              botRefs.current[i] = el;
            }}
          >
            <BearCharacter
              imageUrl={sb.bear.imageUrl}
              palette={{
                primary: team.primary,
                secondary: team.secondary,
                accent: team.color,
                glow: BBF_ROLE_BELT_COLORS[sb.role],
              }}
              archetype={sb.koala ? 'koala' : 'normal'}
              materialMode={sb.bear.isLegacy ? 'silver' : 'fur'}
              showFlagBelt
              flagColor={BBF_ROLE_BELT_COLORS[sb.role]}
              useWheelchair={sb.wheelchair}
              speedRef={botSpeedRefs.current[i % botSpeedRefs.current.length]}
            />
          </group>
        );
      })}

      {/* Player Bear (Team A — The Paw) */}
      <group ref={playerGroup} position={[-15, getHillHeight(-15, 10), 10]}>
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
          flagColor={BBF_ROLE_BELT_COLORS[bbfPlayerRole]}
          useWheelchair={useWheelchair}
          speedRef={speedRef}
        />
      </group>
    </group>
  );
}
