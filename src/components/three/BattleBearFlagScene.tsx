import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Environment, Lightformer, RoundedBox, Sparkles, Stars } from '@react-three/drei';
import * as THREE from 'three';
import { CATALOG, useGameStore } from '../../lib/store';
import { bbfRadarState } from '../../lib/bbfRadar';
import { useCameraOrbit } from '../../lib/useCameraOrbit';
import {
  applyRoleMovementPhysics,
  BBF_DEFAULT_SCALE_TIER,
  BBF_FLAG_START_DELAY_SECONDS,
  BBF_FLORA_ROOT_SECONDS,
  BBF_OFFICIAL_BURN_SECONDS,
  canRoleDashInBbf,
  canRoleJumpInBbf,
  clampPositionToGenesisZone,
  clampScaleTier,
  computeAiSteer,
  createInitialRoleMovementState,
  findAutomaticFloraSacrifice,
  getBodyBlockLiability,
  getScaleAgilityFactor,
  getScaleForTier,
  getTagPoints,
  getTeamSpawnPos,
  resolveBbfInteraction,
  type AiSteerOutput,
  type BbfActor,
} from '../../lib/bbfEngine';
import {
  BBF_FORMAT_COUNTS,
  BBF_ROLE_BELT_COLORS,
  BBF_TEAMS,
  type BbfFormat,
  type BbfRole,
  type BbfTeamId,
  type BearPalette,
  type CubeMaterial,
} from '../../types';
import { audioEngine } from '../../lib/audio';
import { BearCharacter, type RoleVfxState } from './BearCharacter';
import { CloudRibbons, MountainRing, SkyDome } from './Atmosphere';
import { createChampionshipFieldSet, createShingleRoofTexture } from './ProceduralTextures';

// 20% larger regulation 4-corner square field (264×264 world units) while keeping the Central Union Zone Gazebo the exact same size
export const BBF_FIELD_SIZE = 264;
const HALF = BBF_FIELD_SIZE / 2;
const HILL_MAX_H = 6.5;
/** Winning Union Zone is strictly INSIDE the Gazebo's 8 columns (column ring is at 3.35 * 2.1 = 7.04). */
const UNION_ZONE_RADIUS = 6.8;

function getHillHeight(x: number, z: number) {
  const distSq = (x / 77) ** 2 + (z / 77) ** 2;
  return HILL_MAX_H * Math.exp(-distSq * 1.45);
}

function getWalkableHeight(x: number, z: number) {
  const base = getHillHeight(x, z);
  const r = Math.hypot(x, z);
  if (r >= 9.8) return base;
  if (r <= 8.2) return base + 0.44;
  const u = (9.8 - r) / 1.6;
  const smooth = u * u * (3 - 2 * u);
  return base + smooth * 0.44;
}

function formatRoleTitle(role: BbfRole): string {
  return role.charAt(0).toUpperCase() + role.slice(1);
}

function formatBearSubtitle(num: number, name: string): string {
  if (name.includes('•')) return name.replace(/^Let Me Out!\s*CryptoBear\s*/i, '');
  return `#${num} • ${name}`;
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

/** Isolated splatter layer so adding footprints never re-renders BattleBearFlagScene! */
const BbfSplatterLayer = memo(function BbfSplatterLayer() {
  const splatters = useGameStore((s) => s.splatters);
  const geo = useMemo(() => new THREE.CircleGeometry(1, 14), []);
  return (
    <group>
      {splatters.map((sp) => (
        <mesh
          key={sp.id}
          geometry={geo}
          position={[sp.x, getWalkableHeight(sp.x, sp.z) + 0.08, sp.z]}
          rotation={[-Math.PI / 2, 0, 0]}
          scale={[sp.radius, sp.radius, 1]}
        >
          <meshBasicMaterial color={sp.color} transparent opacity={0.34} depthWrite={false} />
        </mesh>
      ))}
    </group>
  );
});

const StadiumBleachers = memo(function StadiumBleachers() {
  const standLen = BBF_FIELD_SIZE - 18;
  const dist = HALF + 14;
  const stands: Array<{ pos: [number, number, number]; rotY: number; fasciaColor: string; accentB: string }> = [
    { pos: [0, 0, -dist], rotY: 0, fasciaColor: '#facc15', accentB: '#38bdf8' },
    { pos: [0, 0, dist], rotY: Math.PI, fasciaColor: '#facc15', accentB: '#a855f7' },
    { pos: [-dist, 0, 0], rotY: Math.PI / 2, fasciaColor: '#38bdf8', accentB: '#facc15' },
    { pos: [dist, 0, 0], rotY: -Math.PI / 2, fasciaColor: '#f43f5e', accentB: '#a855f7' },
  ];

  return (
    <group>
      {stands.map((st, idx) => (
        <group key={idx} position={st.pos} rotation={[0, st.rotY, 0]}>
          <mesh position={[0, 2.2, -3.5]}>
            <boxGeometry args={[standLen, 4.4, 7]} />
            <meshStandardMaterial color="#1e293b" roughness={0.78} />
          </mesh>
          <mesh position={[0, 6.2, -10.0]}>
            <boxGeometry args={[standLen, 5.2, 8]} />
            <meshStandardMaterial color="#334155" roughness={0.76} />
          </mesh>
          <mesh position={[0, 10.8, -17.0]}>
            <boxGeometry args={[standLen, 6.4, 8]} />
            <meshStandardMaterial color="#1e293b" roughness={0.75} />
          </mesh>
          <mesh position={[0, 4.2, 0.15]}>
            <boxGeometry args={[standLen - 2, 1.05, 0.3]} />
            <meshStandardMaterial color={st.fasciaColor} emissive={st.fasciaColor} emissiveIntensity={0.85} />
          </mesh>
          <mesh position={[0, 9.2, -6.0]}>
            <boxGeometry args={[standLen - 10, 0.75, 0.3]} />
            <meshStandardMaterial color={st.accentB} emissive={st.accentB} emissiveIntensity={0.65} />
          </mesh>
          <mesh position={[0, 17.5, -13.5]} rotation={[0.14, 0, 0]}>
            <boxGeometry args={[standLen + 4, 0.9, 17]} />
            <meshStandardMaterial color="#0f172a" metalness={0.55} roughness={0.4} />
          </mesh>
        </group>
      ))}
    </group>
  );
});

const COACH_TITLES = [
  'Yin Coach',
  'Yang Coach',
  'First Mate',
  'Flag Coach',
  'Fire Coach',
  'Water Coach',
  'Flora Coach',
];

const coachTexCache = new Map<string, THREE.Texture>();

/** Official Shirley Sideline Coaches stationed along all 4 team benches! */
const SidelineShirleyCoach = memo(function SidelineShirleyCoach({
  x,
  z,
  teamColor,
  imageUrl,
  phase,
}: {
  x: number;
  z: number;
  teamColor: string;
  imageUrl: string;
  phase: number;
}) {
  const grpRef = useRef<THREE.Group>(null);
  const [tex, setTex] = useState<THREE.Texture | null>(() => coachTexCache.get(imageUrl) ?? null);

  useEffect(() => {
    if (coachTexCache.has(imageUrl)) {
      setTex(coachTexCache.get(imageUrl)!);
      return;
    }
    const loader = new THREE.TextureLoader();
    loader.setCrossOrigin('anonymous');
    loader.load(imageUrl, (t) => {
      t.colorSpace = THREE.SRGBColorSpace;
      coachTexCache.set(imageUrl, t);
      setTex(t);
    });
  }, [imageUrl]);

  useFrame((state) => {
    if (!grpRef.current) return;
    const t = state.clock.elapsedTime;
    grpRef.current.position.y = 1.15 + Math.abs(Math.sin(t * 3.6 + phase)) * 0.36;
    grpRef.current.rotation.y = Math.atan2(-x, -z) + Math.sin(t * 2.1 + phase) * 0.25;
  });

  return (
    <group position={[x, 0.2, z]}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.08, 0]}>
        <ringGeometry args={[1.0, 1.35, 16]} />
        <meshBasicMaterial color={teamColor} transparent opacity={0.85} side={THREE.DoubleSide} />
      </mesh>
      <group ref={grpRef} position={[0, 1.15, 0]}>
        <mesh>
          <boxGeometry args={[1.65, 1.65, 1.65]} />
          <meshStandardMaterial map={tex || undefined} color={tex ? '#ffffff' : teamColor} roughness={0.35} />
        </mesh>
        {/* Coach Whistle / Visor Cap */}
        <mesh position={[0, 0.96, 0]}>
          <cylinderGeometry args={[0.75, 0.85, 0.26, 8]} />
          <meshStandardMaterial color={teamColor} emissive={teamColor} emissiveIntensity={0.45} />
        </mesh>
      </group>
    </group>
  );
});

const SidelineShirleyCoaches = memo(function SidelineShirleyCoaches({ format }: { format: BbfFormat }) {
  const coachesPerTeam = BBF_FORMAT_COUNTS[format].coachesPerTeam;
  const coaches = useMemo(() => {
    const out: Array<{ key: string; x: number; z: number; teamColor: string; imageUrl: string; phase: number; title: string }> = [];
    const shPool = CATALOG.shirleys;
    let idx = 0;

    BBF_TEAMS.forEach((team) => {
      const isWest = team.cornerX < 0;
      const sideX = isWest ? -HALF - 5.5 : HALF + 5.5;
      const baseZ = team.cornerZ > 0 ? 46 : -46;
      for (let c = 0; c < coachesPerTeam; c++) {
        const offsetZ = (c - (coachesPerTeam - 1) / 2) * 8.5;
        const sh = shPool[(idx * 7) % shPool.length];
        out.push({
          key: `coach-${team.letter}-${c}`,
          x: sideX,
          z: baseZ + offsetZ,
          teamColor: team.color,
          imageUrl: sh.imageUrl,
          phase: idx * 0.85,
          title: COACH_TITLES[c % COACH_TITLES.length],
        });
        idx++;
      }
    });
    return out;
  }, [coachesPerTeam]);

  return (
    <group>
      {coaches.map((c) => (
        <SidelineShirleyCoach
          key={c.key}
          x={c.x}
          z={c.z}
          teamColor={c.teamColor}
          imageUrl={c.imageUrl}
          phase={c.phase}
        />
      ))}
    </group>
  );
});

interface RosterEntry {
  key: string;
  teamId: BbfTeamId;
  role: BbfRole;
  bear: (typeof CATALOG.bears)[number];
  spawnX: number;
  spawnZ: number;
  seed: number;
  palette: BearPalette;
  materialMode: CubeMaterial;
  teamColor: string;
  roleColor: string;
  overheadLabel: { top: string; bottom: string; color: string };
  airHeightRef: { current: number };
  scaleRef: { current: number };
  invulnRef: { current: boolean };
  vfxRef: { current: RoleVfxState };
}

export function BattleBearFlagScene() {
  const { camera } = useThree();
  const { keys, jumpQueued } = useKeyboard();
  const { stepOrbit, computeCameraPos } = useCameraOrbit({ initialYaw: 0, initialPitch: 0.56 });

  const playerGroup = useRef<THREE.Group>(null);
  const playerAirHeightRef = useRef(0);
  const playerScaleRef = useRef(1);
  const playerInvulnRef = useRef(false);
  const playerVfxRef = useRef<RoleVfxState>({ active: false, spin: 0 });
  const isDashingRef = useRef(false);
  const coyoteTimer = useRef(0);
  const wasAirborne = useRef(false);
  const bounceCd = useRef(0);
  const botRefs = useRef<Array<THREE.Group | null>>([]);
  const gazeboFlagRef = useRef<THREE.Mesh>(null);
  const splatterTimer = useRef(0);
  const jumpWaveRef = useRef<THREE.Mesh>(null);
  const jumpWaveProgress = useRef(1);
  const countdownTimerRef = useRef(0);
  const hudSyncTimerRef = useRef(0);
  const matchElapsedRef = useRef(0);
  const flagsReleasedRef = useRef(false);

  const actorsRef = useRef<BbfActor[]>([]);

  const scratch = useMemo(
    () => ({
      fwd: new THREE.Vector3(),
      right: new THREE.Vector3(),
      up: new THREE.Vector3(0, 1, 0),
      move: new THREE.Vector3(),
      targetCam: new THREE.Vector3(),
      aiSteer: { moveX: 0, moveZ: 0, wantsDash: false, wantsJump: false } as AiSteerOutput,
    }),
    []
  );

  const selectedBear = useGameStore((s) => s.selectedBear);
  const palette = useGameStore((s) => s.palette);
  const cubeMaterial = useGameStore((s) => s.cubeMaterial);
  const bodyBlocks = useGameStore((s) => s.bodyBlocks);

  const bbfMatchPhase = useGameStore((s) => s.bbfMatchPhase);
  const setBbfMatchPhase = useGameStore((s) => s.setBbfMatchPhase);
  const setBbfCountdown = useGameStore((s) => s.setBbfCountdown);
  const setBbfMatchElapsedSec = useGameStore((s) => s.setBbfMatchElapsedSec);
  const bbfMatchId = useGameStore((s) => s.bbfMatchId);
  const bbfPlayerTeam = useGameStore((s) => s.bbfPlayerTeam);
  const bbfPlayerRole = useGameStore((s) => s.bbfPlayerRole);
  const bbfFormat = useGameStore((s) => s.bbfFormat);
  const bbfRanked = useGameStore((s) => s.bbfRanked);
  const bbfUseSingleCube = useGameStore((s) => s.bbfUseSingleCube);
  const bbfObstacles = useGameStore((s) => s.bbfObstacles);
  const bbfCameraView = useGameStore((s) => s.bbfCameraView);
  const bbfTheme = useGameStore((s) => s.bbfTheme);
  const setBbfAllianceUnion = useGameStore((s) => s.setBbfAllianceUnion);
  const setBbfWinner = useGameStore((s) => s.setBbfWinner);
  const scoreBbf = useGameStore((s) => s.scoreBbf);
  const setBbfPlayerTelemetry = useGameStore((s) => s.setBbfPlayerTelemetry);
  const setBbfUnionStatus = useGameStore((s) => s.setBbfUnionStatus);
  const pushBbfKillFeed = useGameStore((s) => s.pushBbfKillFeed);
  const saveBbfMatchToQuarterRecord = useGameStore((s) => s.saveBbfMatchToQuarterRecord);
  const setToast = useGameStore((s) => s.setToast);
  const addSplatter = useGameStore((s) => s.addSplatter);

  const effectiveSingleCube = bbfRanked || bbfUseSingleCube;
  const activePlayerBlocks = effectiveSingleCube ? undefined : bodyBlocks;
  const playerBlockCount = effectiveSingleCube ? 1 : bodyBlocks.length;
  const playerLiability = useMemo(() => getBodyBlockLiability(playerBlockCount), [playerBlockCount]);
  const playerTeamCfg = BBF_TEAMS[bbfPlayerTeam];

  const playerOverheadLabel = useMemo(
    () => ({
      top: `T${playerTeamCfg.teamNumber} ${formatRoleTitle(bbfPlayerRole)}`,
      bottom: formatBearSubtitle(selectedBear.num, selectedBear.name),
      color: playerTeamCfg.color,
    }),
    [playerTeamCfg.teamNumber, playerTeamCfg.color, bbfPlayerRole, selectedBear.num, selectedBear.name]
  );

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

  const squadBears = useMemo<RosterEntry[]>(() => {
    const counts = BBF_FORMAT_COUNTS[bbfFormat];
    const pool = CATALOG.bears;
    const entries: RosterEntry[] = [];
    const legacyMats: CubeMaterial[] = ['gold', 'silver', 'gemstone', 'nebula'];
    let seed = 1;

    BBF_TEAMS.forEach((team) => {
      const roles: BbfRole[] = ['flag'];
      for (let i = 0; i < counts.fire; i++) roles.push('fire');
      for (let i = 0; i < counts.water; i++) roles.push('water');
      for (let i = 0; i < counts.wind; i++) roles.push('wind');
      for (let i = 0; i < counts.flora; i++) roles.push('flora');

      let skippedPlayerSlot = false;
      roles.forEach((role, idx) => {
        if (team.id === bbfPlayerTeam && !skippedPlayerSlot && role === bbfPlayerRole) {
          skippedPlayerSlot = true;
          return;
        }
        const bear = pool[(seed * 3 + team.id * 5) % pool.length];
        const spawn = getTeamSpawnPos(team.id, idx + 1);

        entries.push({
          key: `T${team.teamNumber}-${role}-${idx}`,
          teamId: team.id,
          role,
          bear,
          spawnX: spawn.x,
          spawnZ: spawn.z,
          seed,
          palette: {
            primary: team.primary,
            secondary: team.secondary,
            accent: team.color,
            glow: BBF_ROLE_BELT_COLORS[role],
          },
          materialMode: bear.isLegacy ? legacyMats[seed % legacyMats.length] : 'auto',
          teamColor: team.color,
          roleColor: BBF_ROLE_BELT_COLORS[role],
          overheadLabel: {
            top: `T${team.teamNumber} ${formatRoleTitle(role)}`,
            bottom: formatBearSubtitle(bear.num, bear.name),
            color: team.color,
          },
          airHeightRef: { current: 0 },
          scaleRef: { current: 1 },
          invulnRef: { current: false },
          vfxRef: { current: { active: false, spin: 0 } },
        });
        seed++;
      });
    });

    return entries;
  }, [bbfFormat, bbfPlayerRole, bbfPlayerTeam]);

  useEffect(() => {
    const pSpawn = getTeamSpawnPos(bbfPlayerTeam, 0);
    const pY = getWalkableHeight(pSpawn.x, pSpawn.z);
    const playerActor: BbfActor = {
      id: 'player',
      isPlayer: true,
      label: `T${BBF_TEAMS[bbfPlayerTeam].teamNumber} ${formatRoleTitle(bbfPlayerRole)}`,
      bearNum: selectedBear.num,
      bearName: selectedBear.name,
      teamId: bbfPlayerTeam,
      role: bbfPlayerRole,
      x: pSpawn.x,
      y: pY,
      z: pSpawn.z,
      vx: 0,
      vz: 0,
      vy: 0,
      airHeight: 0,
      yaw: Math.atan2(-pSpawn.x, -pSpawn.z),
      scaleTier: BBF_DEFAULT_SCALE_TIER,
      invulnTimer: 1.5,
      burnTimer: 0,
      tagCooldown: 0,
      tags: 0,
      resets: 0,
      sacrifices: 0,
      seed: 0,
      ...createInitialRoleMovementState(0),
      startDelayTimer: bbfPlayerRole === 'flag' ? BBF_FLAG_START_DELAY_SECONDS : 0,
    };

    const cpuActors: BbfActor[] = squadBears.map((sb) => {
      sb.airHeightRef.current = 0;
      sb.scaleRef.current = getScaleForTier(BBF_DEFAULT_SCALE_TIER);
      sb.invulnRef.current = false;
      sb.vfxRef.current.active = false;
      sb.vfxRef.current.spin = 0;
      const by = getWalkableHeight(sb.spawnX, sb.spawnZ);
      return {
        id: sb.key,
        isPlayer: false,
        label: `T${BBF_TEAMS[sb.teamId].teamNumber} ${formatRoleTitle(sb.role)}`,
        bearNum: sb.bear.num,
        bearName: sb.bear.name,
        teamId: sb.teamId,
        role: sb.role,
        x: sb.spawnX,
        y: by,
        z: sb.spawnZ,
        vx: 0,
        vz: 0,
        vy: 0,
        airHeight: 0,
        yaw: Math.atan2(-sb.spawnX, -sb.spawnZ),
        scaleTier: BBF_DEFAULT_SCALE_TIER,
        invulnTimer: 1.5,
        burnTimer: 0,
        tagCooldown: 0,
        tags: 0,
        resets: 0,
        sacrifices: 0,
        seed: sb.seed,
        ...createInitialRoleMovementState(sb.seed),
        startDelayTimer: sb.role === 'flag' ? BBF_FLAG_START_DELAY_SECONDS : 0,
      };
    });

    actorsRef.current = [playerActor, ...cpuActors];
    playerAirHeightRef.current = 0;
    playerScaleRef.current = getScaleForTier(BBF_DEFAULT_SCALE_TIER);
    playerInvulnRef.current = false;
    coyoteTimer.current = 0;
    wasAirborne.current = false;
    countdownTimerRef.current = 2.4;
    matchElapsedRef.current = 0;
    flagsReleasedRef.current = false;

    if (playerGroup.current) {
      playerGroup.current.position.set(pSpawn.x, pY, pSpawn.z);
    }
    cpuActors.forEach((act, idx) => {
      const ref = botRefs.current[idx];
      if (ref) ref.position.set(act.x, act.y, act.z);
    });

    bbfRadarState.fieldHalf = HALF;
    bbfRadarState.playerX = pSpawn.x;
    bbfRadarState.playerZ = pSpawn.z;
    bbfRadarState.playerTeamId = bbfPlayerTeam;
    bbfRadarState.playerRole = bbfPlayerRole;
    bbfRadarState.bots = cpuActors.map((a) => ({
      x: a.x,
      z: a.z,
      teamId: a.teamId,
      role: a.role,
      burned: false,
      scaleTier: a.scaleTier,
    }));
  }, [bbfMatchId, squadBears, bbfPlayerTeam, bbfPlayerRole, selectedBear.num, selectedBear.name]);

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
      const sc = 1.6 + u * 4.2;
      jumpWaveRef.current.scale.set(sc, sc, 1);
      const mat = jumpWaveRef.current.material as THREE.MeshBasicMaterial;
      mat.opacity = (1 - u) * 0.65;
    }

    const actors = actorsRef.current;
    const player = actors[0];
    if (!player) return;

    if (bbfMatchPhase === 'lobby') {
      const ang = t * 0.14;
      scratch.targetCam.set(Math.sin(ang) * 175, 82, Math.cos(ang) * 175);
      camera.position.lerp(scratch.targetCam, 0.05);
      camera.lookAt(0, 6, 0);
      return;
    }

    if (bbfMatchPhase === 'countdown') {
      stepOrbit(dt, k);
      countdownTimerRef.current -= dt;
      const sec = Math.max(1, Math.ceil(countdownTimerRef.current / 0.8));
      if (countdownTimerRef.current <= 0) {
        setBbfCountdown(0);
        setBbfMatchPhase('playing');
        audioEngine.playNote('C6', '8n');
        setToast('KICKOFF! Elementals engage — Flag Bears release in 10s!');
      } else {
        const cur = useGameStore.getState().bbfCountdown;
        if (cur !== sec) {
          setBbfCountdown(sec);
          audioEngine.playNote('E5', '16n');
        }
      }
      const dist = bbfCameraView === 'stadium' ? 232 : bbfCameraView === 'close' ? 22 : 46;
      computeCameraPos(player.x, player.y + 3.2, player.z, dist, scratch.targetCam);
      camera.position.lerp(scratch.targetCam, 0.12);
      camera.lookAt(player.x, player.y + 2.2, player.z);
      return;
    }

    stepOrbit(dt, k);

    if (bbfMatchPhase === 'playing') {
      matchElapsedRef.current += dt;
      const playerScale = getScaleForTier(player.scaleTier);
      const playerCanJump = canRoleJumpInBbf(player.role);
      const playerWantsDash = canRoleDashInBbf(player.role) && Boolean(k['ShiftLeft'] || k['ShiftRight']);

      for (let i = 0; i < actors.length; i++) {
        const a = actors[i];
        if (a.invulnTimer > 0) a.invulnTimer = Math.max(0, a.invulnTimer - dt);
        if (a.burnTimer > 0) a.burnTimer = Math.max(0, a.burnTimer - dt);
        if (a.startDelayTimer > 0) a.startDelayTimer = Math.max(0, a.startDelayTimer - dt);
        if (a.tagCooldown > 0) a.tagCooldown = Math.max(0, a.tagCooldown - dt);
      }

      if (!flagsReleasedRef.current && matchElapsedRef.current >= BBF_FLAG_START_DELAY_SECONDS) {
        flagsReleasedRef.current = true;
        audioEngine.playGateOpen();
        pushBbfKillFeed('FLAG BEARS RELEASED! Race to the Center Gazebo!', '#facc15');
        setToast('FLAG BEARS RELEASED! Unite allied Flags INSIDE the Center Gazebo!');
      }

      // === 1) PLAYER STRICT ROLE MOVEMENT PHYSICS ===
      camera.getWorldDirection(scratch.fwd);
      scratch.fwd.y = 0;
      if (scratch.fwd.lengthSq() > 0.0001) scratch.fwd.normalize();
      scratch.right.crossVectors(scratch.fwd, scratch.up).normalize();

      scratch.move.set(0, 0, 0);
      if (k['KeyW'] || k['ArrowUp']) scratch.move.add(scratch.fwd);
      if (k['KeyS'] || k['ArrowDown']) scratch.move.sub(scratch.fwd);
      if (k['KeyD'] || k['ArrowRight']) scratch.move.add(scratch.right);
      if (k['KeyA'] || k['ArrowLeft']) scratch.move.sub(scratch.right);

      const playerAgility = getScaleAgilityFactor(player.scaleTier) * playerLiability.speedMult;
      const playerStatusText = applyRoleMovementPhysics(
        player,
        scratch.move.x,
        scratch.move.z,
        playerWantsDash,
        playerAgility,
        HALF,
        dt
      );

      let nextPX = Math.max(-HALF + 2.6, Math.min(HALF - 2.6, player.x + player.vx * dt));
      let nextPZ = Math.max(-HALF + 2.6, Math.min(HALF - 2.6, player.z + player.vz * dt));
      if (player.burnTimer > 0 || player.startDelayTimer > 0) {
        const clamped = clampPositionToGenesisZone(player.teamId, nextPX, nextPZ);
        nextPX = clamped.x;
        nextPZ = clamped.z;
      }
      const pGroundY = getWalkableHeight(nextPX, nextPZ);

      const pGrounded = player.y <= pGroundY + 0.08 && player.vy <= 0.1;
      if (pGrounded) coyoteTimer.current = 0.11;
      else coyoteTimer.current = Math.max(0, coyoteTimer.current - dt);

      if (jumpQueued.current > 0) jumpQueued.current = Math.max(0, jumpQueued.current - dt);

      // STRICT RULE: Only Flag Bears can jump (and can still hop/roam inside spawn when burned or held)!
      if (playerCanJump) {
        const wantsJump = jumpQueued.current > 0 || (k['Space'] && pGrounded);
        if (wantsJump && coyoteTimer.current > 0) {
          player.vy = 15.8 * playerAgility;
          coyoteTimer.current = 0;
          jumpQueued.current = 0;
          triggerJumpWave(nextPX, pGroundY, nextPZ);
          audioEngine.playNote('E5', '16n');
        }
      } else {
        jumpQueued.current = 0;
      }

      if (bounceCd.current > 0) bounceCd.current -= dt;
      if (!bbfRanked && playerCanJump && bounceCd.current <= 0) {
        for (let i = 0; i < bbfObstacles.length; i++) {
          const obs = bbfObstacles[i];
          if (obs.kind !== 'bounce') continue;
          if (Math.hypot(nextPX - obs.x, nextPZ - obs.z) < 3.4 && player.y <= pGroundY + 1.4) {
            player.vy = 22.5;
            bounceCd.current = 0.45;
            triggerJumpWave(obs.x, pGroundY, obs.z);
            audioEngine.playBounce();
            addSplatter(obs.x, obs.z, obs.color, 3.4);
            break;
          }
        }
      }

      player.vy -= 30 * dt;
      player.x = nextPX;
      player.z = nextPZ;
      player.y += player.vy * dt;
      if (player.y <= pGroundY) {
        if (wasAirborne.current) {
          triggerJumpWave(player.x, pGroundY, player.z);
          addSplatter(player.x, player.z, playerTeamCfg.color, 1.5 * playerScale);
        }
        player.y = pGroundY;
        player.vy = 0;
        wasAirborne.current = false;
      } else if (player.y > pGroundY + 0.25) {
        wasAirborne.current = true;
      }
      player.airHeight = Math.max(0, player.y - pGroundY);
      playerAirHeightRef.current = player.airHeight;
      playerScaleRef.current = playerScale;
      playerInvulnRef.current = player.invulnTimer > 0 || player.burnTimer > 0 || player.startDelayTimer > 0;
      playerVfxRef.current.active =
        (player.role === 'fire' && player.fireLocked) ||
        (player.role === 'flora' && player.floraRootTimer > 0) ||
        (player.role === 'wind' && player.windMode === 'gust') ||
        (player.role === 'water' && Math.sin(player.wavePhase) > 0.2);
      playerVfxRef.current.spin = player.windPivotSpin;

      const pPlanarSpeed = Math.hypot(player.vx, player.vz);
      isDashingRef.current = playerWantsDash && pPlanarSpeed > 3.5;
      splatterTimer.current -= dt;
      if (pPlanarSpeed > 4.5 && splatterTimer.current <= 0 && player.airHeight <= 0.15) {
        splatterTimer.current = 0.3;
        addSplatter(player.x, player.z, playerTeamCfg.color, 0.9 * playerScale);
      }

      // === 2) AUTONOMOUS CPU AI USING STRICT OFFICIAL ROLE MOVEMENT RULES ===
      for (let i = 1; i < actors.length; i++) {
        const bot = actors[i];
        const entry = squadBears[i - 1];
        if (!entry) continue;

        const steer = computeAiSteer(bot, actors, HALF, bbfObstacles, bbfRanked, t, scratch.aiSteer);
        const botAgility = getScaleAgilityFactor(bot.scaleTier);
        applyRoleMovementPhysics(
          bot,
          steer.moveX,
          steer.moveZ,
          canRoleDashInBbf(bot.role) && steer.wantsDash,
          botAgility,
          HALF,
          dt
        );

        bot.x = Math.max(-HALF + 3, Math.min(HALF - 3, bot.x + bot.vx * dt));
        bot.z = Math.max(-HALF + 3, Math.min(HALF - 3, bot.z + bot.vz * dt));
        if (bot.burnTimer > 0 || bot.startDelayTimer > 0) {
          const clampedBot = clampPositionToGenesisZone(bot.teamId, bot.x, bot.z);
          bot.x = clampedBot.x;
          bot.z = clampedBot.z;
        }
        const gY = getWalkableHeight(bot.x, bot.z);

        if (canRoleJumpInBbf(bot.role) && steer.wantsJump && bot.airHeight <= 0.08 && bot.burnTimer <= 0 && bot.startDelayTimer <= 0) {
          bot.vy = 14.8 * botAgility;
        }
        bot.vy -= 30 * dt;
        bot.y += bot.vy * dt;
        if (bot.y <= gY) {
          bot.y = gY;
          bot.vy = 0;
        }
        bot.airHeight = Math.max(0, bot.y - gY);

        entry.airHeightRef.current = bot.airHeight;
        entry.scaleRef.current = getScaleForTier(bot.scaleTier);
        entry.invulnRef.current = bot.invulnTimer > 0 || bot.burnTimer > 0 || bot.startDelayTimer > 0;
        entry.vfxRef.current.active =
          (bot.role === 'fire' && bot.fireLocked) ||
          (bot.role === 'flora' && bot.floraRootTimer > 0) ||
          (bot.role === 'wind' && bot.windMode === 'gust') ||
          (bot.role === 'water' && Math.sin(bot.wavePhase) > 0.2);
        entry.vfxRef.current.spin = bot.windPivotSpin;
      }

      // === 3) AUTOMATIC "ROOT, ROOT, ROOT!" FLORA SACRIFICE PLAY ===
      const respawnActor = (loser: BbfActor, burnedByFire: boolean) => {
        loser.scaleTier = clampScaleTier(loser.scaleTier - 1);
        loser.resets += 1;
        const sp = getTeamSpawnPos(loser.teamId, loser.seed + loser.resets);
        loser.x = sp.x;
        loser.z = sp.z;
        loser.y = getWalkableHeight(sp.x, sp.z);
        loser.vx = 0;
        loser.vz = 0;
        loser.vy = 0;
        loser.airHeight = 0;
        loser.fireLocked = false;
        loser.fireCooldown = 0;
        loser.invulnTimer = burnedByFire ? 0 : 2.4;
        loser.burnTimer = burnedByFire ? BBF_OFFICIAL_BURN_SECONDS : 0;
        loser.tagCooldown = 1.0;
      };

      const sac = findAutomaticFloraSacrifice(actors);
      if (sac) {
        sac.flora.floraRootTimer = BBF_FLORA_ROOT_SECONDS;
        sac.flora.sacrifices += 1;
        sac.flora.vx = 0;
        sac.flora.vz = 0;
        scoreBbf(sac.flora.teamId, 2);

        const tx = sac.tagger.x;
        const tz = sac.tagger.z;
        respawnActor(sac.tagger, false);
        addSplatter(tx, tz, '#22c55e', 4.5);
        pushBbfKillFeed(
          `ROOT, ROOT, ROOT! ${sac.flora.label} sacrificed for ${sac.flag.label} — reset ${sac.tagger.label} (+2)`,
          '#22c55e'
        );
        if (sac.flora.isPlayer || sac.flag.isPlayer) {
          audioEngine.playBounce();
          setToast(
            sac.flora.isPlayer
              ? 'ROOT, ROOT, ROOT! Saved your Flag Bear (+2 pts) · Rooted 10s!'
              : `Your Flora Bear yelled "ROOT, ROOT, ROOT!" and reset ${sac.tagger.label}! (+2)`
          );
        } else if (sac.tagger.isPlayer) {
          audioEngine.playNote('C3', '8n');
          setToast(`Intercepted by ${sac.flora.label} Flora Sacrifice! Reset to Genesis Zone!`);
        }
      }

      // === 4) BEAR-VS-BEAR TAG & DIRECTIONAL FIRE INTERACTION RESOLUTION ===
      const awardTag = (winner: BbfActor, loser: BbfActor, reasonNote?: string) => {
        const pts = getTagPoints(loser.role);
        winner.scaleTier = clampScaleTier(winner.scaleTier + 1);
        winner.tags += 1;
        winner.tagCooldown = 0.28;
        scoreBbf(winner.teamId, pts);

        const burned = winner.role === 'fire' && loser.role === 'flag';
        const hitX = loser.x;
        const hitZ = loser.z;
        respawnActor(loser, burned);

        addSplatter(hitX, hitZ, BBF_TEAMS[winner.teamId].color, 3.0);

        const actionVerb = reasonNote
          ? reasonNote
          : burned
          ? 'BURNED (27s)'
          : loser.role === 'flora'
          ? 'tagged'
          : 'tagged';
        pushBbfKillFeed(
          `${winner.label} ${actionVerb} ${loser.label} (+${pts})`,
          BBF_TEAMS[winner.teamId].color
        );

        if (winner.isPlayer) {
          audioEngine.playBounce();
          setToast(
            `${reasonNote ? reasonNote.toUpperCase() + '! ' : ''}+${pts} pts · Size ${winner.scaleTier + 1}/17`
          );
        } else if (loser.isPlayer) {
          audioEngine.playNote('C3', '8n');
          setToast(
            burned
              ? `BURNED by ${winner.label}! Sit-out in Genesis Zone for 27s · Size ${loser.scaleTier + 1}/17`
              : `Reset by ${winner.label}! Size ${loser.scaleTier + 1}/17`
          );
        }
      };

      for (let i = 0; i < actors.length; i++) {
        const a = actors[i];
        if (a.burnTimer > 0 || a.startDelayTimer > 0) continue;
        const scaleA = getScaleForTier(a.scaleTier);
        const hurtboxA = a.isPlayer ? playerLiability.hurtboxBonus : 0;

        for (let j = i + 1; j < actors.length; j++) {
          const b = actors[j];
          if (b.burnTimer > 0 || b.startDelayTimer > 0) continue;

          const dx = b.x - a.x;
          const dz = b.z - a.z;
          const scaleB = getScaleForTier(b.scaleTier);
          const hurtboxB = b.isPlayer ? playerLiability.hurtboxBonus : 0;
          const baseContactR = 2.15 * (scaleA + scaleB);
          const maxCheckR = baseContactR + Math.max(hurtboxA, hurtboxB);
          const distSq = dx * dx + dz * dz;
          if (distSq > maxCheckR * maxCheckR) continue;

          const vertGap = Math.abs(a.y - b.y);
          if (vertGap > 2.35) continue;

          if (a.tagCooldown <= 0 && b.tagCooldown <= 0) {
            const outcome = resolveBbfInteraction(a, b);
            const effectiveR =
              outcome === 'a_wins'
                ? baseContactR + hurtboxB
                : outcome === 'b_wins'
                ? baseContactR + hurtboxA
                : baseContactR + hurtboxA + hurtboxB;

            if (distSq <= effectiveR * effectiveR) {
              if (outcome === 'mutual_ko') {
                const mx = (a.x + b.x) * 0.5;
                const mz = (a.z + b.z) * 0.5;
                respawnActor(a, false);
                respawnActor(b, false);
                addSplatter(mx, mz, '#ef4444', 4.2);
                pushBbfKillFeed(`HEAD-ON FIRE KO: ${a.label} & ${b.label} both reset!`, '#ef4444');
                if (a.isPlayer || b.isPlayer) {
                  audioEngine.playNote('C3', '8n');
                  setToast(`HEAD-ON FIRE CLASH! Both reset · Size ${(a.isPlayer ? a.scaleTier : b.scaleTier) + 1}/17`);
                }
                continue;
              } else if (outcome === 'a_wins') {
                const flank = a.role === 'fire' && b.role === 'fire' ? 'flanked' : undefined;
                awardTag(a, b, flank);
                continue;
              } else if (outcome === 'b_wins') {
                const flank = a.role === 'fire' && b.role === 'fire' ? 'flanked' : undefined;
                awardTag(b, a, flank);
                continue;
              }
            }
          }

          if (distSq <= baseContactR * baseContactR) {
            const dist = Math.sqrt(distSq) || 0.01;
            const overlap = (baseContactR - dist) * 0.42;
            const nx = dx / dist;
            const nz = dz / dist;
            if (a.floraRootTimer <= 0) {
              a.x = Math.max(-HALF + 2.6, Math.min(HALF - 2.6, a.x - nx * overlap));
              a.z = Math.max(-HALF + 2.6, Math.min(HALF - 2.6, a.z - nz * overlap));
            }
            if (b.floraRootTimer <= 0) {
              b.x = Math.max(-HALF + 2.6, Math.min(HALF - 2.6, b.x + nx * overlap));
              b.z = Math.max(-HALF + 2.6, Math.min(HALF - 2.6, b.z + nz * overlap));
            }
          }
        }
      }

      // === 5) IN-GAZEBO ALLIED FLAG UNION CHECK ===
      let pawFlagA = false;
      let pawFlagB = false;
      let clawFlagC = false;
      let clawFlagD = false;

      for (let i = 0; i < actors.length; i++) {
        const a = actors[i];
        if (a.role !== 'flag' || a.burnTimer > 0) continue;
        if (Math.hypot(a.x, a.z) <= UNION_ZONE_RADIUS) {
          if (a.teamId === 0) pawFlagA = true;
          else if (a.teamId === 1) pawFlagB = true;
          else if (a.teamId === 2) clawFlagC = true;
          else if (a.teamId === 3) clawFlagD = true;
        }
      }

      const pawCount = (pawFlagA ? 1 : 0) + (pawFlagB ? 1 : 0);
      const clawCount = (clawFlagC ? 1 : 0) + (clawFlagD ? 1 : 0);
      setBbfUnionStatus(pawCount, clawCount);

      if (pawCount === 2 || clawCount === 2) {
        const alliance: 'The Paw' | 'The Claw' = pawCount === 2 ? 'The Paw' : 'The Claw';
        const allyIds: [BbfTeamId, BbfTeamId] = alliance === 'The Paw' ? [0, 1] : [2, 3];
        scoreBbf(allyIds[0], 250);
        scoreBbf(allyIds[1], 250);
        setBbfAllianceUnion(alliance);

        const scores = [...useGameStore.getState().bbfScore] as [number, number, number, number];
        let tiebreakerNote = '';
        if (scores[allyIds[0]] === scores[allyIds[1]]) {
          // Official 49-Yard Flag Bear Dash tiebreaker (+1 pt to faster Flag Bear!)
          const dashWinner = Math.random() < 0.5 ? allyIds[0] : allyIds[1];
          scoreBbf(dashWinner, 1);
          scores[dashWinner] += 1;
          tiebreakerNote = ` (49-Yd Flag Dash Tiebreaker → ${BBF_TEAMS[dashWinner].name} +1)`;
        }

        let winner: BbfTeamId = 0;
        let best = scores[0];
        ([1, 2, 3] as BbfTeamId[]).forEach((tid) => {
          if (scores[tid] > best) {
            best = scores[tid];
            winner = tid;
          }
        });
        setBbfWinner(winner);
        setBbfMatchPhase('finished');
        setBbfPlayerTelemetry(player.scaleTier, player.tags, player.resets, player.sacrifices, player.burnTimer, playerStatusText);
        saveBbfMatchToQuarterRecord(
          winner === bbfPlayerTeam,
          scores[bbfPlayerTeam],
          (alliance === 'The Paw' && bbfPlayerTeam <= 1) || (alliance === 'The Claw' && bbfPlayerTeam >= 2)
        );
        audioEngine.playNote('C6', '4n');
        addSplatter(0, 0, '#facc15', 10.0);
        pushBbfKillFeed(`${alliance.toUpperCase()} UNITED FLAGS IN GAZEBO! +250 each${tiebreakerNote}`, '#facc15');
        setToast(`${alliance.toUpperCase()} UNITED FLAGS! ${BBF_TEAMS[winner].name} wins (${scores[winner]} pts)${tiebreakerNote}`);
      }

      hudSyncTimerRef.current -= dt;
      if (hudSyncTimerRef.current <= 0) {
        hudSyncTimerRef.current = 0.14;
        setBbfMatchElapsedSec(Math.floor(matchElapsedRef.current));
        setBbfPlayerTelemetry(
          player.scaleTier,
          player.tags,
          player.resets,
          player.sacrifices,
          player.burnTimer,
          playerStatusText
        );
      }
    }

    // === 6) SYNC 3D TRANSFORMS & RADAR ===
    if (playerGroup.current) {
      playerGroup.current.position.set(player.x, getWalkableHeight(player.x, player.z), player.z);
    }
    bbfRadarState.playerX = player.x;
    bbfRadarState.playerZ = player.z;
    bbfRadarState.playerTeamId = player.teamId;
    bbfRadarState.playerRole = player.role;
    bbfRadarState.playerYaw = player.yaw;

    const radarBots = bbfRadarState.bots;
    for (let i = 1; i < actors.length; i++) {
      const bot = actors[i];
      const ref = botRefs.current[i - 1];
      if (ref) {
        ref.position.set(bot.x, getWalkableHeight(bot.x, bot.z), bot.z);
      }
      const dot = radarBots[i - 1];
      if (dot) {
        dot.x = bot.x;
        dot.z = bot.z;
        dot.burned = bot.burnTimer > 0;
        dot.scaleTier = bot.scaleTier;
      }
    }

    // === 7) ORBITAL CAMERA ===
    if (bbfCameraView === 'stadium') {
      computeCameraPos(player.x * 0.22, 4.0, player.z * 0.22, 232, scratch.targetCam);
      camera.position.lerp(scratch.targetCam, 0.1);
      camera.lookAt(player.x * 0.15, 2.5, player.z * 0.15);
    } else if (bbfCameraView === 'close') {
      const pull = !effectiveSingleCube && bodyBlocks.length >= 6 ? 4.5 : 0;
      computeCameraPos(player.x, player.y + 2.2, player.z, 22 + pull, scratch.targetCam);
      camera.position.lerp(scratch.targetCam, 0.14);
      camera.lookAt(player.x, player.y + 2.0, player.z);
    } else {
      computeCameraPos(player.x, player.y + 2.4, player.z, 46, scratch.targetCam);
      camera.position.lerp(scratch.targetCam, 0.12);
      camera.lookAt(player.x, player.y + 2.0, player.z);
    }
  });

  const gazeboY = getHillHeight(0, 0);
  const floodlights: Array<[number, number]> = [
    [-HALF - 8, -HALF - 8],
    [HALF + 8, -HALF - 8],
    [-HALF - 8, HALF + 8],
    [HALF + 8, HALF + 8],
  ];
  const initialPlayerSpawn = getTeamSpawnPos(bbfPlayerTeam, 0);

  return (
    <group>
      <SkyDome
        topColor={themeColors.top}
        midColor={themeColors.mid}
        horizonColor={themeColors.horizon}
        sunColor={themeColors.sun}
        sunDir={[0.45, 0.18, -0.87]}
        radius={720}
      />
      <fog attach="fog" args={[themeColors.fog, 290, 680]} />
      <Stars radius={520} depth={90} count={950} factor={4.5} saturation={0.4} fade speed={0.4} />
      <CloudRibbons radius={370} altitude={118} color={themeColors.cloud} opacity={0.16} />
      <MountainRing radius={410} count={28} baseColor={themeColors.mBase} snowColor={themeColors.mSnow} minH={64} maxH={132} />

      <Environment resolution={64} frames={1}>
        <Lightformer intensity={2.4} color="#fde68a" position={[45, 36, -60]} scale={[75, 22, 1]} />
        <Lightformer intensity={1.5} color="#7dd3fc" position={[-45, 42, 35]} scale={[75, 22, 1]} />
        <Lightformer intensity={1.2} color="#fb923c" position={[0, 18, -95]} scale={[105, 18, 1]} />
      </Environment>

      <hemisphereLight args={['#a5b4fc', '#14532d', 0.94]} />
      <directionalLight
        position={[78, 108, 84]}
        intensity={1.95}
        color="#ffedd5"
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-bias={-0.0004}
        shadow-normalBias={0.05}
        shadow-camera-left={-150}
        shadow-camera-right={150}
        shadow-camera-top={150}
        shadow-camera-bottom={-150}
        shadow-camera-far={390}
      />
      <directionalLight position={[-70, 38, -80]} intensity={0.95} color="#38bdf8" />
      <pointLight position={[0, 18, 0]} intensity={5.4} distance={92} color="#fde68a" />

      <Sparkles count={110} scale={[264, 28, 264]} position={[0, 14, 0]} size={4.6} speed={0.3} color="#fde68a" opacity={0.52} />

      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.7, 0]}>
        <circleGeometry args={[520, 48]} />
        <meshStandardMaterial color={themeColors.park} roughness={0.95} />
      </mesh>

      <RoundedBox args={[BBF_FIELD_SIZE + 22, 1.4, BBF_FIELD_SIZE + 22]} radius={0.5} position={[0, -0.68, 0]}>
        <meshStandardMaterial color="#334155" roughness={0.82} />
      </RoundedBox>

      <StadiumBleachers />

      {/* Shirley Sideline Coaches for all 4 Teams */}
      <SidelineShirleyCoaches format={bbfFormat} />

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

      <mesh ref={jumpWaveRef} rotation={[-Math.PI / 2, 0, 0]} position={[0, -50, 0]}>
        <ringGeometry args={[0.72, 1.0, 28]} />
        <meshBasicMaterial color={playerTeamCfg.color} transparent opacity={0} depthWrite={false} side={THREE.DoubleSide} />
      </mesh>

      {/* 4 Corner Genesis Zones */}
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

      {/* Center Dividing Line */}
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

      {/* 4 Towering Stadium Floodlight Pylons */}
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

      <BbfSplatterLayer />

      {/* Central Union Zone Gazebo (Winning Union Zone strictly INSIDE the 8 columns) */}
      <group position={[0, gazeboY, 0]} scale={[2.1, 2.1, 2.1]}>
        <mesh position={[0, 0.05, 0]} receiveShadow>
          <cylinderGeometry args={[4.6, 4.9, 0.12, 8]} />
          <meshStandardMaterial color="#cbd5e1" roughness={0.75} />
        </mesh>
        <mesh position={[0, 0.15, 0]} receiveShadow>
          <cylinderGeometry args={[3.95, 4.15, 0.12, 8]} />
          <meshStandardMaterial color="#f8fafc" roughness={0.5} />
        </mesh>
        <mesh position={[0, 0.22, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[3.24, 24]} />
          <meshBasicMaterial color="#facc15" transparent opacity={0.28} depthWrite={false} />
        </mesh>
        <mesh position={[0, 0.23, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[3.02, 3.3, 28]} />
          <meshBasicMaterial color="#fde047" transparent opacity={0.96} side={THREE.DoubleSide} />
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

      {/* Unranked Custom Map Obstacles */}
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

      {/* 4 Official Teams of Autonomous AI Bear Cubes (with Elemental VFX & T# Role / #_ • Name Labels!) */}
      {squadBears.map((sb, i) => (
        <group
          key={sb.key}
          position={[sb.spawnX, getWalkableHeight(sb.spawnX, sb.spawnZ), sb.spawnZ]}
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
            bbfRole={sb.role}
            overheadLabel={sb.overheadLabel}
            isFlagBear={sb.role === 'flag'}
            castShadow={false}
            airHeightRef={sb.airHeightRef}
            dynamicScaleRef={sb.scaleRef}
            invulnRef={sb.invulnRef}
            roleVfxRef={sb.vfxRef}
          />
        </group>
      ))}

      {/* Player Bear Cube */}
      <group
        ref={playerGroup}
        position={[initialPlayerSpawn.x, getWalkableHeight(initialPlayerSpawn.x, initialPlayerSpawn.z), initialPlayerSpawn.z]}
      >
        <BearCharacter
          imageUrl={selectedBear.imageUrl}
          palette={palette}
          materialMode={cubeMaterial}
          scale={1}
          isAnimated={selectedBear.isAnimated}
          isLegacy={selectedBear.isLegacy}
          teamColor={playerTeamCfg.color}
          roleColor={BBF_ROLE_BELT_COLORS[bbfPlayerRole]}
          bbfRole={bbfPlayerRole}
          overheadLabel={playerOverheadLabel}
          isFlagBear={bbfPlayerRole === 'flag'}
          isPlayer
          castShadow
          bodyBlocks={activePlayerBlocks}
          airHeightRef={playerAirHeightRef}
          isDashingRef={isDashingRef}
          dynamicScaleRef={playerScaleRef}
          invulnRef={playerInvulnRef}
          roleVfxRef={playerVfxRef}
        />
      </group>
    </group>
  );
}
