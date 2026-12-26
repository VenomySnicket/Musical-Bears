import { memo, useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Environment, Lightformer, RoundedBox, Sparkles, Stars } from '@react-three/drei';
import * as THREE from 'three';
import { CATALOG, useGameStore } from '../../lib/store';
import { getCubivoreGait } from '../../lib/cubivore';
import { bbfRadarState } from '../../lib/bbfRadar';
import {
  BBF_FORMAT_COUNTS,
  BBF_ROLE_BELT_COLORS,
  BBF_TEAMS,
  type BbfRole,
  type BbfTeamId,
  type BearPalette,
  type CubeMaterial,
} from '../../types';
import { audioEngine } from '../../lib/audio';
import { BearCharacter, type AutoHopConfig } from './BearCharacter';
import { CloudRibbons, MountainRing, SkyDome } from './Atmosphere';
import { createChampionshipFieldSet, createShingleRoofTexture } from './ProceduralTextures';

// Huge official regulation 4-corner square field (100×100 yds @ 2.2 units/yd = 220×220 world units)
export const BBF_FIELD_SIZE = 220;
const HALF = BBF_FIELD_SIZE / 2;
const HILL_MAX_H = 6.5;

/** Subtle, sweeping gradual hill peaking at the central Union Zone Gazebo (0, 0) while keeping corners flat. */
function getHillHeight(x: number, z: number) {
  const distSq = (x / 64) ** 2 + (z / 64) ** 2;
  return HILL_MAX_H * Math.exp(-distSq * 1.45);
}

/** Official elemental reset rules from Battle Bear Flag (Game) wiki. */
function canReset(attacker: BbfRole, target: BbfRole): boolean {
  if (attacker === 'flag') return false;
  if (target === 'flag') return true;
  if (attacker === 'fire') return target === 'fire' || target === 'flora';
  if (attacker === 'water') return target === 'fire' || target === 'wind';
  if (attacker === 'wind') return target === 'fire' || target === 'flora';
  if (attacker === 'flora') return target === 'water';
  return false;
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

/** Isolated splatter layer so adding footprints NEVER re-renders BattleBearFlagScene or its 64 bears! */
const BbfSplatterLayer = memo(function BbfSplatterLayer() {
  const splatters = useGameStore((s) => s.splatters);
  const geo = useMemo(() => new THREE.CircleGeometry(1, 14), []);
  return (
    <group>
      {splatters.map((sp) => (
        <mesh
          key={sp.id}
          geometry={geo}
          position={[sp.x, getHillHeight(sp.x, sp.z) + 0.08, sp.z]}
          rotation={[-Math.PI / 2, 0, 0]}
          scale={[sp.radius, sp.radius, 1]}
        >
          <meshBasicMaterial color={sp.color} transparent opacity={0.34} depthWrite={false} />
        </mesh>
      ))}
    </group>
  );
});

/** Low-draw-call championship stadium bowl framing all 4 sidelines with alliance LED fascia & canopies. */
const StadiumBleachers = memo(function StadiumBleachers() {
  const standLen = BBF_FIELD_SIZE - 18;
  const dist = HALF + 14;
  const stands: Array<{ pos: [number, number, number]; rotY: number; fasciaColor: string; accentB: string }> = [
    { pos: [0, 0, -dist], rotY: 0, fasciaColor: '#facc15', accentB: '#38bdf8' }, // North
    { pos: [0, 0, dist], rotY: Math.PI, fasciaColor: '#facc15', accentB: '#a855f7' }, // South
    { pos: [-dist, 0, 0], rotY: Math.PI / 2, fasciaColor: '#38bdf8', accentB: '#facc15' }, // West (The Paw)
    { pos: [dist, 0, 0], rotY: -Math.PI / 2, fasciaColor: '#f43f5e', accentB: '#a855f7' }, // East (The Claw)
  ];

  return (
    <group>
      {stands.map((st, idx) => (
        <group key={idx} position={st.pos} rotation={[0, st.rotY, 0]}>
          {/* Tier 1 Lower Deck */}
          <mesh position={[0, 2.2, -3.5]}>
            <boxGeometry args={[standLen, 4.4, 7]} />
            <meshStandardMaterial color="#1e293b" roughness={0.78} />
          </mesh>
          {/* Tier 2 Mid Deck */}
          <mesh position={[0, 6.2, -10.0]}>
            <boxGeometry args={[standLen, 5.2, 8]} />
            <meshStandardMaterial color="#334155" roughness={0.76} />
          </mesh>
          {/* Tier 3 Upper Deck */}
          <mesh position={[0, 10.8, -17.0]}>
            <boxGeometry args={[standLen, 6.4, 8]} />
            <meshStandardMaterial color="#1e293b" roughness={0.75} />
          </mesh>
          {/* Glowing LED Perimeter Ribbon Fascia */}
          <mesh position={[0, 4.2, 0.15]}>
            <boxGeometry args={[standLen - 2, 1.05, 0.3]} />
            <meshStandardMaterial color={st.fasciaColor} emissive={st.fasciaColor} emissiveIntensity={0.85} />
          </mesh>
          {/* Upper Alliance Accent Ribbon */}
          <mesh position={[0, 9.2, -6.0]}>
            <boxGeometry args={[standLen - 10, 0.75, 0.3]} />
            <meshStandardMaterial color={st.accentB} emissive={st.accentB} emissiveIntensity={0.65} />
          </mesh>
          {/* Cantilevered Stadium Roof Canopy */}
          <mesh position={[0, 17.5, -13.5]} rotation={[0.14, 0, 0]}>
            <boxGeometry args={[standLen + 4, 0.9, 17]} />
            <meshStandardMaterial color="#0f172a" metalness={0.55} roughness={0.4} />
          </mesh>
        </group>
      ))}
    </group>
  );
});

interface RosterEntry {
  key: string;
  teamId: BbfTeamId;
  role: BbfRole;
  bear: (typeof CATALOG.bears)[number];
  homeX: number;
  homeZ: number;
  phase: number;
  radius: number;
  speed: number;
  palette: BearPalette;
  autoHop: AutoHopConfig;
  materialMode: CubeMaterial;
  teamColor: string;
  roleColor: string;
}

export function BattleBearFlagScene() {
  const { camera } = useThree();
  const { keys, jumpQueued } = useKeyboard();
  const playerGroup = useRef<THREE.Group>(null);
  const playerPos = useRef(new THREE.Vector3(-82, getHillHeight(-82, 82), 82));
  const playerVel = useRef(new THREE.Vector3(0, 0, 0));
  const airHeightRef = useRef(0);
  const isDashingRef = useRef(false);
  const coyoteTimer = useRef(0);
  const airJumpsUsed = useRef(0);
  const wasAirborne = useRef(false);
  const bounceCd = useRef(0);
  const botRefs = useRef<Array<THREE.Group | null>>([]);
  const tagCooldown = useRef(0);
  const unionCooldown = useRef(0);
  const burnTimer = useRef(0);
  const gazeboFlagRef = useRef<THREE.Mesh>(null);
  const splatterTimer = useRef(0);
  const jumpWaveRef = useRef<THREE.Mesh>(null);
  const jumpWaveProgress = useRef(1);

  // Pre-allocated scratch vectors (zero per-frame GC allocations)
  const scratch = useMemo(
    () => ({
      fwd: new THREE.Vector3(),
      right: new THREE.Vector3(),
      up: new THREE.Vector3(0, 1, 0),
      move: new THREE.Vector3(),
      targetCam: new THREE.Vector3(),
    }),
    []
  );

  const selectedBear = useGameStore((s) => s.selectedBear);
  const palette = useGameStore((s) => s.palette);
  const cubeMaterial = useGameStore((s) => s.cubeMaterial);
  const cubeScale = useGameStore((s) => s.cubeScale);
  const bodyBlocks = useGameStore((s) => s.bodyBlocks);
  const gait = useMemo(() => getCubivoreGait(bodyBlocks), [bodyBlocks]);
  const bbfRanked = useGameStore((s) => s.bbfRanked);
  const bbfObstacles = useGameStore((s) => s.bbfObstacles);
  const bbfFormat = useGameStore((s) => s.bbfFormat);
  const bbfPlayerRole = useGameStore((s) => s.bbfPlayerRole);
  const bbfCameraView = useGameStore((s) => s.bbfCameraView);
  const bbfAllianceUnion = useGameStore((s) => s.bbfAllianceUnion);
  const setBbfAllianceUnion = useGameStore((s) => s.setBbfAllianceUnion);
  const setBbfWinner = useGameStore((s) => s.setBbfWinner);
  const scoreBbf = useGameStore((s) => s.scoreBbf);
  const bbfTheme = useGameStore((s) => s.bbfTheme);
  const setToast = useGameStore((s) => s.setToast);
  const addSplatter = useGameStore((s) => s.addSplatter);

  const themeColors = useMemo(() => {
    switch (bbfTheme) {
      case 'ice':
        return {
          top: '#081229',
          mid: '#1d4ed8',
          horizon: '#67e8f9',
          sun: '#e0f2fe',
          fog: '#172554',
          fieldTint: '#bae6fd',
          mBase: '#1e293b',
          mSnow: '#e0f2fe',
          park: '#0f172a',
          beam: '#bae6fd',
          cloud: '#bae6fd',
        };
      case 'clay':
        return {
          top: '#2b130f',
          mid: '#7c2d12',
          horizon: '#fdba74',
          sun: '#fed7aa',
          fog: '#431407',
          fieldTint: '#fdba74',
          mBase: '#451a03',
          mSnow: '#fed7aa',
          park: '#451a03',
          beam: '#fed7aa',
          cloud: '#fed7aa',
        };
      case 'neon':
        return {
          top: '#13072e',
          mid: '#5b21b6',
          horizon: '#f472b6',
          sun: '#f9a8d4',
          fog: '#2e1065',
          fieldTint: '#c4b5fd',
          mBase: '#1e1b4b',
          mSnow: '#f0abfc',
          park: '#171133',
          beam: '#e879f9',
          cloud: '#f5d0fe',
        };
      default:
        return {
          top: '#141b41',
          mid: '#4a3a8a',
          horizon: '#fb923c',
          sun: '#fde68a',
          fog: '#3b2f66',
          fieldTint: '#ffffff',
          mBase: '#2e2a55',
          mSnow: '#fed7aa',
          park: '#183328',
          beam: '#fef08a',
          cloud: '#fed7aa',
        };
    }
  }, [bbfTheme]);

  const fieldSet = useMemo(() => createChampionshipFieldSet(), []);
  const roofTex = useMemo(() => createShingleRoofTexture('#0284c7', '#7dd3fc'), []);

  // Build huge 220×220 Battle Bear Flag field mesh with gradual central hill
  const fieldGeo = useMemo(() => {
    const geo = new THREE.PlaneGeometry(BBF_FIELD_SIZE, BBF_FIELD_SIZE, 64, 64);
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

  // Build official 4-team rosters (The Paw: A+B vs The Claw: C+D) generously spread across the 220×220 field
  const squadBears = useMemo<RosterEntry[]>(() => {
    const counts = BBF_FORMAT_COUNTS[bbfFormat];
    const pool = CATALOG.bears;
    const entries: RosterEntry[] = [];
    const legacyMats: CubeMaterial[] = ['gold', 'silver', 'gemstone', 'nebula'];
    let seed = 0;

    BBF_TEAMS.forEach((team) => {
      const roles: BbfRole[] = ['flag'];
      for (let i = 0; i < counts.fire; i++) roles.push('fire');
      for (let i = 0; i < counts.water; i++) roles.push('water');
      for (let i = 0; i < counts.wind; i++) roles.push('wind');
      for (let i = 0; i < counts.flora; i++) roles.push('flora');

      let skippedPlayerSlot = false;
      roles.forEach((role, idx) => {
        if (team.id === 0 && !skippedPlayerSlot && role === bbfPlayerRole) {
          skippedPlayerSlot = true;
          return;
        }
        const bear = pool[(seed * 3 + team.id * 5) % pool.length];
        const angle = (idx / roles.length) * Math.PI * 2;
        const spread = role === 'flag' ? 10.0 : 18.0 + (idx % 4) * 7.5;
        const toCenterX = -Math.sign(team.cornerX);
        const toCenterZ = -Math.sign(team.cornerZ);
        const forward = role === 'flag' ? 12.0 : role === 'flora' ? 28.0 : 48.0;
        const phase = seed * 1.13;
        const hopPeriod = 3.2 + (seed % 5) * 0.85;
        const hopHeight = role === 'wind' ? 3.2 : role === 'flag' ? 2.6 : 2.1;

        entries.push({
          key: `${team.letter}-${role}-${idx}`,
          teamId: team.id,
          role,
          bear,
          homeX: Math.max(-HALF + 12, Math.min(HALF - 12, team.cornerX + toCenterX * forward + Math.cos(angle) * spread * 0.78)),
          homeZ: Math.max(-HALF + 12, Math.min(HALF - 12, team.cornerZ + toCenterZ * forward + Math.sin(angle) * spread * 0.78)),
          phase,
          radius: role === 'flag' ? 11.0 : role === 'wind' ? 20.0 : 14.5,
          speed: role === 'wind' ? 0.54 : role === 'flag' ? 0.36 : 0.44,
          palette: {
            primary: team.primary,
            secondary: team.secondary,
            accent: team.color,
            glow: BBF_ROLE_BELT_COLORS[role],
          },
          autoHop: { period: hopPeriod, phase, height: hopHeight, duration: 0.64 },
          materialMode: bear.isLegacy ? legacyMats[seed % legacyMats.length] : 'auto',
          teamColor: team.color,
          roleColor: BBF_ROLE_BELT_COLORS[role],
        });
        seed++;
      });
    });

    return entries;
  }, [bbfFormat, bbfPlayerRole]);

  useEffect(() => {
    playerPos.current.set(-82, getHillHeight(-82, 82), 82);
    playerVel.current.set(0, 0, 0);
    airHeightRef.current = 0;
    burnTimer.current = 0;
    bbfRadarState.fieldHalf = HALF;
    bbfRadarState.playerX = -82;
    bbfRadarState.playerZ = 82;
    bbfRadarState.bots = squadBears.map((sb) => ({
      x: sb.homeX,
      z: sb.homeZ,
      teamId: sb.teamId,
      role: sb.role,
    }));
  }, [bbfFormat, squadBears]);

  const triggerJumpWave = (x: number, y: number, z: number) => {
    if (jumpWaveRef.current) {
      jumpWaveRef.current.position.set(x, y + 0.16, z);
      jumpWaveProgress.current = 0;
    }
  };

  useFrame((state, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const k = keys.current;
    const t = state.clock.elapsedTime;

    if (gazeboFlagRef.current) {
      gazeboFlagRef.current.rotation.y = Math.sin(t * 4.2) * 0.22;
    }

    if (jumpWaveRef.current && jumpWaveProgress.current < 1) {
      jumpWaveProgress.current = Math.min(1, jumpWaveProgress.current + dt * 2.5);
      const u = jumpWaveProgress.current;
      const sc = 1.6 + u * 4.2 * gait.reachMult;
      jumpWaveRef.current.scale.set(sc, sc, 1);
      const mat = jumpWaveRef.current.material as THREE.MeshBasicMaterial;
      mat.opacity = (1 - u) * 0.65;
    }

    if (burnTimer.current > 0) {
      burnTimer.current = Math.max(0, burnTimer.current - dt);
    }

    const isDash = k['ShiftLeft'] || k['ShiftRight'];
    const baseSpeed = 20.5 * gait.speedMult * (isDash ? gait.dashMult : 1.0);

    camera.getWorldDirection(scratch.fwd);
    scratch.fwd.y = 0;
    if (scratch.fwd.lengthSq() > 0.0001) scratch.fwd.normalize();
    scratch.right.crossVectors(scratch.fwd, scratch.up).normalize();

    scratch.move.set(0, 0, 0);
    if (burnTimer.current <= 0) {
      if (k['KeyW'] || k['ArrowUp']) scratch.move.add(scratch.fwd);
      if (k['KeyS'] || k['ArrowDown']) scratch.move.sub(scratch.fwd);
      if (k['KeyD'] || k['ArrowRight']) scratch.move.add(scratch.right);
      if (k['KeyA'] || k['ArrowLeft']) scratch.move.sub(scratch.right);
    }

    if (scratch.move.lengthSq() > 0.001) {
      scratch.move.normalize();
      playerVel.current.x = THREE.MathUtils.lerp(playerVel.current.x, scratch.move.x * baseSpeed, 0.22);
      playerVel.current.z = THREE.MathUtils.lerp(playerVel.current.z, scratch.move.z * baseSpeed, 0.22);
    } else {
      playerVel.current.x = THREE.MathUtils.lerp(playerVel.current.x, 0, 0.2);
      playerVel.current.z = THREE.MathUtils.lerp(playerVel.current.z, 0, 0.2);
    }

    const nextX = Math.max(-HALF + 2.6, Math.min(HALF - 2.6, playerPos.current.x + playerVel.current.x * dt));
    const nextZ = Math.max(-HALF + 2.6, Math.min(HALF - 2.6, playerPos.current.z + playerVel.current.z * dt));
    const groundY = getHillHeight(nextX, nextZ);

    const grounded = playerPos.current.y <= groundY + 0.08 && playerVel.current.y <= 0.1;
    if (grounded) {
      coyoteTimer.current = 0.11;
      airJumpsUsed.current = 0;
    } else {
      coyoteTimer.current = Math.max(0, coyoteTimer.current - dt);
    }

    if (jumpQueued.current > 0) jumpQueued.current = Math.max(0, jumpQueued.current - dt);
    const wantsJump = jumpQueued.current > 0 || (k['Space'] && grounded);
    if (wantsJump && burnTimer.current <= 0) {
      if (coyoteTimer.current > 0) {
        playerVel.current.y = 15.2 * gait.jumpMult;
        coyoteTimer.current = 0;
        jumpQueued.current = 0;
        triggerJumpWave(nextX, groundY, nextZ);
        audioEngine.playNote('E5', '16n');
      } else if (gait.canDoubleJump && airJumpsUsed.current < 1 && jumpQueued.current > 0) {
        playerVel.current.y = 13.8 * gait.jumpMult;
        airJumpsUsed.current += 1;
        jumpQueued.current = 0;
        triggerJumpWave(nextX, playerPos.current.y, nextZ);
        audioEngine.playNote('A5', '16n');
      }
    }

    if (bounceCd.current > 0) bounceCd.current -= dt;
    if (!bbfRanked && bounceCd.current <= 0) {
      for (let i = 0; i < bbfObstacles.length; i++) {
        const obs = bbfObstacles[i];
        if (obs.kind !== 'bounce') continue;
        if (Math.hypot(nextX - obs.x, nextZ - obs.z) < 3.4 && playerPos.current.y <= groundY + 1.4) {
          playerVel.current.y = 22.5;
          bounceCd.current = 0.45;
          triggerJumpWave(obs.x, groundY, obs.z);
          audioEngine.playBounce();
          addSplatter(obs.x, obs.z, obs.color, 3.4);
          break;
        }
      }
    }

    playerVel.current.y -= 30 * dt;
    playerPos.current.x = nextX;
    playerPos.current.z = nextZ;
    playerPos.current.y += playerVel.current.y * dt;

    if (playerPos.current.y <= groundY) {
      if (wasAirborne.current) {
        triggerJumpWave(playerPos.current.x, groundY, playerPos.current.z);
        addSplatter(playerPos.current.x, playerPos.current.z, BBF_TEAMS[0].color, 1.5 * cubeScale);
      }
      playerPos.current.y = groundY;
      playerVel.current.y = 0;
      wasAirborne.current = false;
    } else if (playerPos.current.y > groundY + 0.25) {
      wasAirborne.current = true;
    }

    airHeightRef.current = Math.max(0, playerPos.current.y - groundY);

    if (playerGroup.current) {
      playerGroup.current.position.set(playerPos.current.x, groundY, playerPos.current.z);
    }

    bbfRadarState.playerX = playerPos.current.x;
    bbfRadarState.playerZ = playerPos.current.z;

    const planarSpeed = Math.hypot(playerVel.current.x, playerVel.current.z);
    isDashingRef.current = Boolean(isDash) && planarSpeed > 3.5;
    splatterTimer.current -= dt;
    if (planarSpeed > 4.5 && splatterTimer.current <= 0 && playerPos.current.y <= groundY + 0.15) {
      splatterTimer.current = 0.28;
      addSplatter(playerPos.current.x, playerPos.current.z, BBF_TEAMS[0].color, 0.95 * cubeScale * gait.reachMult);
    }

    // Union Zone Gazebo: Flag Union (+250 pts each to allied teams, highest overall score wins!)
    const distFromCenter = Math.hypot(playerPos.current.x, playerPos.current.z);
    if (unionCooldown.current > 0) unionCooldown.current -= dt;
    if (distFromCenter < 10.5 && unionCooldown.current <= 0 && !bbfAllianceUnion) {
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
        addSplatter(0, 0, '#facc15', 9.0);
        setToast(
          scores[0] === scores[1]
            ? 'THE PAW UNITED FLAGS! +250 each — TIED! 49-yd Flag Bear Dash decides!'
            : `THE PAW UNITED FLAGS! +250 each — ${BBF_TEAMS[winner].name} leads & wins!`
        );
      } else {
        scoreBbf(0, 5);
        audioEngine.playNote('A5', '8n');
        addSplatter(playerPos.current.x, playerPos.current.z, '#38bdf8', 3.6);
        setToast('Union Zone control! Bring Team A & B Flag Bears here for +250 each!');
      }
    }

    // Animate all 4 teams rolling & hopping across the huge 220×220 field & update radar in-place
    if (tagCooldown.current > 0) tagCooldown.current -= dt;
    const radarBots = bbfRadarState.bots;
    for (let idx = 0; idx < squadBears.length; idx++) {
      const sb = squadBears[idx];
      const ref = botRefs.current[idx];
      if (!ref) continue;
      const bx = Math.max(-HALF + 4, Math.min(HALF - 4, sb.homeX + Math.cos(t * sb.speed + sb.phase) * sb.radius));
      const bz = Math.max(-HALF + 4, Math.min(HALF - 4, sb.homeZ + Math.sin(t * (sb.speed * 1.12) + sb.phase) * sb.radius));
      const by = getHillHeight(bx, bz);
      ref.position.set(bx, by, bz);

      if (radarBots[idx]) {
        radarBots[idx].x = bx;
        radarBots[idx].z = bz;
      }

      if (sb.teamId >= 2 && tagCooldown.current <= 0) {
        const d = Math.hypot(playerPos.current.x - bx, playerPos.current.z - bz);
        if (d < 3.4 * gait.reachMult) {
          if (canReset(bbfPlayerRole, sb.role)) {
            tagCooldown.current = 1.6;
            const pts = sb.role === 'flora' ? 2 : 5;
            scoreBbf(0, pts);
            audioEngine.playBounce();
            addSplatter(bx, bz, sb.roleColor, 3.2);
            setToast(
              sb.role === 'flora'
                ? 'Flora Sacrifice! "Root, root, root!" Team A +2 pts!'
                : `RESET! ${bbfPlayerRole.toUpperCase()} reset ${BBF_TEAMS[sb.teamId].name} ${sb.role.toUpperCase()}! +5 pts`
            );
          } else if (canReset(sb.role, bbfPlayerRole)) {
            tagCooldown.current = 2.0;
            scoreBbf(sb.teamId, 5);
            audioEngine.playNote('C3', '8n');
            addSplatter(playerPos.current.x, playerPos.current.z, '#ef4444', 3.4);
            playerPos.current.set(-84, getHillHeight(-84, 84), 84);
            playerVel.current.set(0, 0, 0);
            airHeightRef.current = 0;
            if (bbfPlayerRole === 'flag' && sb.role === 'fire') {
              burnTimer.current = 4.0;
              setToast('BURNED by Fire Bear! Team A reset to Genesis Zone! (Official: 90s Burn)');
            } else {
              setToast(`Reset by ${BBF_TEAMS[sb.teamId].name} ${sb.role.toUpperCase()}! +5 to them — back to Genesis Zone!`);
            }
          }
        }
      }
    }

    // Dynamic stadium camera supporting Close / Wide / Stadium Overview
    if (bbfCameraView === 'stadium') {
      scratch.targetCam.set(playerPos.current.x * 0.25, 118, 162);
      camera.position.lerp(scratch.targetCam, 0.08);
      camera.lookAt(playerPos.current.x * 0.15, 2.0, playerPos.current.z * 0.15);
    } else if (bbfCameraView === 'close') {
      const pull = bodyBlocks.length >= 6 ? 3.5 : 0;
      scratch.targetCam.set(playerPos.current.x, playerPos.current.y + 11.5 + pull * 0.5, playerPos.current.z + 18.5 + pull);
      camera.position.lerp(scratch.targetCam, 0.1);
      camera.lookAt(playerPos.current.x, playerPos.current.y + 1.8, playerPos.current.z - 6.0);
    } else {
      scratch.targetCam.set(
        playerPos.current.x * 0.86,
        playerPos.current.y + 26.0,
        playerPos.current.z + 40.0
      );
      camera.position.lerp(scratch.targetCam, 0.08);
      camera.lookAt(playerPos.current.x * 0.72, playerPos.current.y + 1.5, playerPos.current.z - 12.0);
    }
  });

  const gazeboY = getHillHeight(0, 0);
  const floodlights: Array<[number, number]> = [
    [-HALF - 8, -HALF - 8],
    [HALF + 8, -HALF - 8],
    [-HALF - 8, HALF + 8],
    [HALF + 8, HALF + 8],
  ];

  return (
    <group>
      {/* Theme-Reactive Sky Dome w/ Sunset Sun Halo, Cloud Ribbons & Distant Dual-Layer Alpine Mountains */}
      <SkyDome
        topColor={themeColors.top}
        midColor={themeColors.mid}
        horizonColor={themeColors.horizon}
        sunColor={themeColors.sun}
        sunDir={[0.45, 0.18, -0.87]}
        radius={620}
      />
      <fog attach="fog" args={[themeColors.fog, 240, 580]} />
      <Stars radius={440} depth={80} count={950} factor={4.5} saturation={0.4} fade speed={0.4} />
      <CloudRibbons radius={310} altitude={105} color={themeColors.cloud} opacity={0.16} />
      <MountainRing radius={350} count={28} baseColor={themeColors.mBase} snowColor={themeColors.mSnow} minH={58} maxH={120} />

      <Environment resolution={64} frames={1}>
        <Lightformer intensity={2.4} color="#fde68a" position={[45, 36, -60]} scale={[75, 22, 1]} />
        <Lightformer intensity={1.5} color="#7dd3fc" position={[-45, 42, 35]} scale={[75, 22, 1]} />
        <Lightformer intensity={1.2} color="#fb923c" position={[0, 18, -95]} scale={[105, 18, 1]} />
      </Environment>

      <hemisphereLight args={['#a5b4fc', '#14532d', 0.94]} />
      <directionalLight
        position={[65, 95, 70]}
        intensity={1.95}
        color="#ffedd5"
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-bias={-0.0004}
        shadow-normalBias={0.05}
        shadow-camera-left={-125}
        shadow-camera-right={125}
        shadow-camera-top={125}
        shadow-camera-bottom={-125}
        shadow-camera-far={340}
      />
      <directionalLight position={[-60, 35, -70]} intensity={0.95} color="#38bdf8" />
      <pointLight position={[0, 18, 0]} intensity={5.4} distance={92} color="#fde68a" />

      <Sparkles count={100} scale={[220, 28, 220]} position={[0, 14, 0]} size={4.6} speed={0.3} color="#fde68a" opacity={0.52} />

      {/* Surrounding Vast Outer Park Apron */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.7, 0]}>
        <circleGeometry args={[440, 48]} />
        <meshStandardMaterial color={themeColors.park} roughness={0.95} />
      </mesh>

      {/* Stadium Perimeter Retaining Apron */}
      <RoundedBox args={[BBF_FIELD_SIZE + 22, 1.4, BBF_FIELD_SIZE + 22]} radius={0.5} position={[0, -0.68, 0]}>
        <meshStandardMaterial color="#334155" roughness={0.82} />
      </RoundedBox>

      {/* Tiered Championship Stadium Bleacher Bowl with Alliance LED Fascia & Roof Canopies */}
      <StadiumBleachers />

      {/* Huge 100×100 yd (220×220 world unit) 4-Corner Field with Subtle Gradual Central Hill */}
      <mesh geometry={fieldGeo} receiveShadow>
        <meshStandardMaterial
          map={fieldSet.map}
          bumpMap={fieldSet.bumpMap}
          bumpScale={0.09}
          color={themeColors.fieldTint}
          roughness={0.82}
          metalness={0.04}
        />
      </mesh>

      {/* Dynamic Jump / Landing Shockwave Ring */}
      <mesh ref={jumpWaveRef} rotation={[-Math.PI / 2, 0, 0]} position={[0, -50, 0]}>
        <ringGeometry args={[0.72, 1.0, 28]} />
        <meshBasicMaterial color={BBF_TEAMS[0].color} transparent opacity={0} depthWrite={false} side={THREE.DoubleSide} />
      </mesh>

      {/* 4 Corner Genesis Zones (A+B = The Paw, C+D = The Claw) */}
      {BBF_TEAMS.map((team) => {
        const y = getHillHeight(team.cornerX, team.cornerZ);
        return (
          <group key={team.letter} position={[team.cornerX, y + 0.12, team.cornerZ]}>
            <mesh rotation={[-Math.PI / 2, 0, 0]}>
              <circleGeometry args={[16.5, 28]} />
              <meshBasicMaterial color={team.color} transparent opacity={0.26} depthWrite={false} />
            </mesh>
            <mesh rotation={[-Math.PI / 2, 0, 0]}>
              <ringGeometry args={[15.8, 17.2, 28]} />
              <meshBasicMaterial color={team.color} transparent opacity={0.95} side={THREE.DoubleSide} />
            </mesh>
            {/* Tall Corner Flag Banner Pole */}
            <mesh position={[Math.sign(team.cornerX) * 12.5, 7.5, Math.sign(team.cornerZ) * 12.5]}>
              <cylinderGeometry args={[0.28, 0.36, 15.0, 8]} />
              <meshStandardMaterial color="#e2e8f0" metalness={0.78} roughness={0.25} />
            </mesh>
            <mesh position={[Math.sign(team.cornerX) * 9.8, 13.0, Math.sign(team.cornerZ) * 12.5]}>
              <boxGeometry args={[5.4, 2.8, 0.18]} />
              <meshStandardMaterial color={team.color} emissive={team.color} emissiveIntensity={0.58} />
            </mesh>
          </group>
        );
      })}

      {/* Center Dividing Line between Alliances: The Paw (West) vs The Claw (East) */}
      <mesh position={[0, getHillHeight(0, 0) * 0.35 + 0.12, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[0.75, BBF_FIELD_SIZE - 4]} />
        <meshBasicMaterial color="#ffffff" transparent opacity={0.42} />
      </mesh>

      {/* Sideline Perimeter Boards */}
      <mesh position={[0, 1.0, -HALF - 1.0]}>
        <boxGeometry args={[BBF_FIELD_SIZE + 3.0, 2.0, 1.0]} />
        <meshStandardMaterial color="#1e293b" roughness={0.62} />
      </mesh>
      <mesh position={[0, 1.0, HALF + 1.0]}>
        <boxGeometry args={[BBF_FIELD_SIZE + 3.0, 2.0, 1.0]} />
        <meshStandardMaterial color="#1e293b" roughness={0.62} />
      </mesh>
      <mesh position={[-HALF - 1.0, 1.0, 0]}>
        <boxGeometry args={[1.0, 2.0, BBF_FIELD_SIZE + 3.0]} />
        <meshStandardMaterial color="#38bdf8" roughness={0.4} emissive="#0284c7" emissiveIntensity={0.28} />
      </mesh>
      <mesh position={[HALF + 1.0, 1.0, 0]}>
        <boxGeometry args={[1.0, 2.0, BBF_FIELD_SIZE + 3.0]} />
        <meshStandardMaterial color="#f43f5e" roughness={0.4} emissive="#be123c" emissiveIntensity={0.28} />
      </mesh>

      {/* 4 Towering Stadium Floodlight Pylons with Soft Volumetric Light Cones */}
      {floodlights.map(([lx, lz], i) => (
        <group key={i} position={[lx, 0, lz]}>
          <mesh position={[0, 22.5, 0]}>
            <cylinderGeometry args={[0.62, 1.0, 45.0, 8]} />
            <meshStandardMaterial color="#cbd5e1" metalness={0.84} roughness={0.26} />
          </mesh>
          <group position={[0, 45.0, 0]} rotation={[0, Math.atan2(-lx, -lz), 0]}>
            <RoundedBox args={[10.2, 4.0, 1.3]} radius={0.2}>
              <meshStandardMaterial color="#1e293b" metalness={0.72} roughness={0.28} />
            </RoundedBox>
            <mesh position={[0, 0, 0.72]}>
              <planeGeometry args={[9.0, 3.1]} />
              <meshBasicMaterial color="#fef08a" />
            </mesh>
            {/* Volumetric Additive Floodlight Shaft angling toward center turf */}
            <mesh position={[0, -21, 24]} rotation={[-0.78, 0, 0]}>
              <coneGeometry args={[18, 56, 16, 1, true]} />
              <meshBasicMaterial
                color={themeColors.beam}
                transparent
                opacity={0.055}
                blending={THREE.AdditiveBlending}
                depthWrite={false}
                side={THREE.DoubleSide}
              />
            </mesh>
          </group>
        </group>
      ))}

      {/* Isolated Reactive Color Splashes (zero re-renders of scene!) */}
      <BbfSplatterLayer />

      {/* Grand Ornate Union Zone Gazebo crowning the center of the hill w/ Golden Beacon */}
      <group position={[0, gazeboY, 0]} scale={[2.1, 2.1, 2.1]}>
        <mesh position={[0, 0.08, 0]} receiveShadow>
          <cylinderGeometry args={[4.6, 4.9, 0.28, 8]} />
          <meshStandardMaterial color="#cbd5e1" roughness={0.75} />
        </mesh>
        <mesh position={[0, 0.32, 0]} receiveShadow>
          <cylinderGeometry args={[3.95, 4.15, 0.28, 8]} />
          <meshStandardMaterial color="#f8fafc" roughness={0.5} />
        </mesh>
        <mesh position={[0, 0.48, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[3.38, 3.86, 28]} />
          <meshBasicMaterial color="#fde047" transparent opacity={0.95} side={THREE.DoubleSide} />
        </mesh>
        {Array.from({ length: 8 }).map((_, i) => {
          const ang = (i / 8) * Math.PI * 2;
          return (
            <group key={i}>
              <mesh position={[Math.cos(ang) * 3.35, 0.65, Math.sin(ang) * 3.35]}>
                <boxGeometry args={[0.38, 0.42, 0.38]} />
                <meshStandardMaterial color="#e2e8f0" roughness={0.5} />
              </mesh>
              <mesh position={[Math.cos(ang) * 3.35, 2.35, Math.sin(ang) * 3.35]}>
                <cylinderGeometry args={[0.14, 0.17, 3.1, 8]} />
                <meshStandardMaterial color="#f8fafc" roughness={0.38} />
              </mesh>
            </group>
          );
        })}
        <mesh position={[0, 3.92, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[3.65, 0.14, 8, 8]} />
          <meshStandardMaterial color="#f59e0b" metalness={0.88} roughness={0.18} />
        </mesh>
        <mesh position={[0, 4.95, 0]} castShadow>
          <coneGeometry args={[4.75, 2.1, 8]} />
          <meshStandardMaterial map={roofTex} roughness={0.44} metalness={0.22} />
        </mesh>
        <mesh position={[0, 6.2, 0]}>
          <coneGeometry args={[1.65, 1.1, 8]} />
          <meshStandardMaterial color="#facc15" metalness={0.9} roughness={0.18} />
        </mesh>
        <mesh position={[0, 3.25, 0]}>
          <octahedronGeometry args={[0.48, 0]} />
          <meshStandardMaterial color="#fef08a" emissive="#facc15" emissiveIntensity={1.8} />
        </mesh>
        <mesh position={[0, 7.15, 0]}>
          <cylinderGeometry args={[0.06, 0.08, 1.8, 6]} />
          <meshStandardMaterial color="#fbbf24" metalness={0.94} roughness={0.16} />
        </mesh>
        <mesh ref={gazeboFlagRef} position={[0.55, 7.65, 0]}>
          <boxGeometry args={[1.1, 0.56, 0.06]} />
          <meshStandardMaterial color="#facc15" emissive="#ca8a04" emissiveIntensity={0.55} />
        </mesh>
        {/* Subtle Golden Vertical Union Zone Landmark Beacon */}
        <mesh position={[0, 14.5, 0]}>
          <cylinderGeometry args={[0.4, 2.4, 22, 14, 1, true]} />
          <meshBasicMaterial
            color="#facc15"
            transparent
            opacity={0.09}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
            side={THREE.DoubleSide}
          />
        </mesh>
      </group>

      {/* Upgraded Custom Map Obstacles (Hidden in Ranked Matches!) */}
      {!bbfRanked &&
        bbfObstacles.map((obs) => {
          const y = getHillHeight(obs.x, obs.z);
          if (obs.kind === 'bounce') {
            return (
              <group key={obs.id} position={[obs.x, y, obs.z]}>
                <mesh position={[0, 0.45, 0]}>
                  <cylinderGeometry args={[2.5, 2.9, 0.9, 16]} />
                  <meshStandardMaterial color="#1e293b" roughness={0.6} metalness={0.4} />
                </mesh>
                <mesh position={[0, 0.98, 0]}>
                  <cylinderGeometry args={[2.1, 2.1, 0.22, 16]} />
                  <meshStandardMaterial color={obs.color} emissive={obs.color} emissiveIntensity={0.85} roughness={0.2} />
                </mesh>
                <mesh position={[0, 1.75, 0]} rotation={[Math.PI / 2, 0, 0]}>
                  <torusGeometry args={[2.0, 0.1, 8, 24]} />
                  <meshBasicMaterial color={obs.color} transparent opacity={0.75} />
                </mesh>
              </group>
            );
          }
          if (obs.kind === 'wall') {
            return (
              <group key={obs.id} position={[obs.x, y, obs.z]}>
                <RoundedBox args={[10.2, 3.4, 1.9]} radius={0.22} position={[0, 1.7, 0]}>
                  <meshStandardMaterial color="#1e293b" roughness={0.52} metalness={0.3} />
                </RoundedBox>
                <mesh position={[0, 2.4, 0]}>
                  <boxGeometry args={[10.35, 0.48, 2.02]} />
                  <meshStandardMaterial color={obs.color} emissive={obs.color} emissiveIntensity={0.65} />
                </mesh>
              </group>
            );
          }
          return (
            <group key={obs.id} position={[obs.x, y, obs.z]}>
              <mesh position={[0, 0.4, 0]}>
                <cylinderGeometry args={[2.1, 2.35, 0.8, 8]} />
                <meshStandardMaterial color="#1e293b" roughness={0.6} metalness={0.4} />
              </mesh>
              <mesh position={[0, 3.2, 0]}>
                <cylinderGeometry args={[1.55, 1.85, 5.4, 8]} />
                <meshPhysicalMaterial color={obs.color} roughness={0.24} metalness={0.25} clearcoat={0.8} />
              </mesh>
              <mesh position={[0, 6.2, 0]}>
                <octahedronGeometry args={[1.0, 0]} />
                <meshStandardMaterial color={obs.color} emissive={obs.color} emissiveIntensity={0.85} />
              </mesh>
            </group>
          );
        })}

      {/* 4 Official Teams of Rolling & Jumping Bear Cubes (Team A+B = The Paw, Team C+D = The Claw) */}
      {squadBears.map((sb, i) => (
        <group
          key={sb.key}
          position={[sb.homeX, getHillHeight(sb.homeX, sb.homeZ), sb.homeZ]}
          ref={(el) => {
            botRefs.current[i] = el;
          }}
        >
          <BearCharacter
            imageUrl={sb.bear.imageUrl}
            palette={sb.palette}
            materialMode={sb.materialMode}
            isAnimated={sb.bear.isAnimated}
            isLegacy={sb.bear.isLegacy}
            teamColor={sb.teamColor}
            roleColor={sb.roleColor}
            isFlagBear={sb.role === 'flag'}
            castShadow={false}
            autoHop={sb.autoHop}
          />
        </group>
      ))}

      {/* Player Freeform 1–9 Block Articulated Cubivore Bear Creature (Team A — The Paw) */}
      <group ref={playerGroup} position={[-82, getHillHeight(-82, 82), 82]}>
        <BearCharacter
          imageUrl={selectedBear.imageUrl}
          palette={palette}
          materialMode={cubeMaterial}
          scale={cubeScale}
          isAnimated={selectedBear.isAnimated}
          isLegacy={selectedBear.isLegacy}
          teamColor={BBF_TEAMS[0].color}
          roleColor={BBF_ROLE_BELT_COLORS[bbfPlayerRole]}
          isFlagBear={bbfPlayerRole === 'flag'}
          isPlayer
          castShadow
          bodyBlocks={bodyBlocks}
          airHeightRef={airHeightRef}
          isDashingRef={isDashingRef}
        />
      </group>
    </group>
  );
}
