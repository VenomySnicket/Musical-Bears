import { useEffect, useRef, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import * as THREE from 'three';
import {
  Camera,
  Eye,
  EyeOff,
  Flame,
  Flag,
  Hammer,
  Mountain,
  Music,
  Plus,
  Settings,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Trash2,
  Tv,
  UserCircle2,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useGameStore } from './lib/store';
import { getCubivoreGait, MAX_BODY_BLOCKS } from './lib/cubivore';
import {
  BBF_FLAG_START_DELAY_SECONDS,
  BBF_SCALE_COUNT,
  canRoleDashInBbf,
  canRoleJumpInBbf,
  getScaleForTier,
} from './lib/bbfEngine';
import { getAdventureStageInfo } from './lib/musicalAdventure';
import { BOSS_ARCHETYPE_META } from './lib/aiLevelGenerator';
import { bbfRadarState } from './lib/bbfRadar';
import { cameraOrbitInput } from './lib/useCameraOrbit';
import {
  BBF_FORMAT_COUNTS,
  BBF_ROLE_BELT_COLORS,
  BBF_ROLE_LABELS,
  BBF_TEAMS,
  type BbfCameraView,
} from './types';
import { sampleBearPalette } from './lib/palette';
import { audioEngine } from './lib/audio';
import { PuzzleTundraScene } from './components/three/PuzzleTundraScene';
import { BattleBearFlagScene } from './components/three/BattleBearFlagScene';
import { BuilderModal, EvolutionModal, JukeboxModal, MerchModal, RosterModal } from './components/ui/Modals';
import { BbfCountdownOverlay, BbfLobbyOverlay, BbfMatchSummaryOverlay } from './components/ui/BbfLobbyModal';
import { HologramYouTube } from './components/ui/HologramYouTube';
import { SiweGateModal } from './components/ui/SiweGateModal';
import { AdminModal } from './components/ui/AdminModal';

function formatClock(totalSec: number): string {
  const m = Math.floor(totalSec / 60);
  const s = Math.floor(totalSec % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

/** Field radar mini-map for Battle Bear Flag. */
function BbfMiniMap() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const id = window.setInterval(() => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const sz = canvas.width;
      const half = bbfRadarState.fieldHalf || 132;
      const toPx = (v: number) => ((v + half) / (half * 2)) * (sz - 14) + 7;

      ctx.clearRect(0, 0, sz, sz);
      ctx.fillStyle = 'rgba(16, 62, 39, 0.9)';
      ctx.fillRect(7, 7, sz - 14, sz - 14);
      ctx.strokeStyle = 'rgba(248, 250, 252, 0.55)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(7, 7, sz - 14, sz - 14);

      ctx.beginPath();
      ctx.moveTo(sz / 2, 7);
      ctx.lineTo(sz / 2, sz - 7);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
      ctx.lineWidth = 1;
      ctx.stroke();

      BBF_TEAMS.forEach((team) => {
        const cx = toPx(team.cornerX);
        const cy = toPx(team.cornerZ);
        ctx.beginPath();
        ctx.arc(cx, cy, 7.0, 0, Math.PI * 2);
        ctx.fillStyle = `${team.color}38`;
        ctx.fill();
        ctx.strokeStyle = team.color;
        ctx.lineWidth = 1.2;
        ctx.stroke();
      });

      ctx.beginPath();
      ctx.arc(sz / 2, sz / 2, 5.4, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(250, 204, 21, 0.35)';
      ctx.fill();
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      const bots = bbfRadarState.bots;
      for (let i = 0; i < bots.length; i++) {
        const b = bots[i];
        const bx = toPx(b.x);
        const by = toPx(b.z);
        ctx.beginPath();
        ctx.arc(bx, by, b.role === 'flag' ? 3.2 : 1.9, 0, Math.PI * 2);
        ctx.fillStyle = b.burned ? '#ef4444' : BBF_TEAMS[b.teamId].color;
        ctx.fill();
        if (b.role === 'flag') {
          ctx.strokeStyle = '#facc15';
          ctx.lineWidth = 1.1;
          ctx.stroke();
        }
      }

      const px = toPx(bbfRadarState.playerX);
      const py = toPx(bbfRadarState.playerZ);
      const pTeam = BBF_TEAMS[bbfRadarState.playerTeamId] ?? BBF_TEAMS[0];
      ctx.beginPath();
      ctx.arc(px, py, 4.4, 0, Math.PI * 2);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.strokeStyle = pTeam.color;
      ctx.lineWidth = 2.0;
      ctx.stroke();
    }, 66);

    return () => window.clearInterval(id);
  }, []);

  return (
    <div className="pointer-events-none absolute bottom-16 right-3 z-20 hidden sm:block">
      <div className="hud-glass rounded-2xl p-2 shadow-xl">
        <div className="mb-1 flex items-center justify-between px-1 text-[9px] font-bold uppercase tracking-wider text-slate-300">
          <span className="text-sky-300">Paw</span>
          <span className="text-amber-300">Gazebo</span>
          <span className="text-rose-300">Claw</span>
        </div>
        <canvas ref={canvasRef} width={132} height={132} className="block rounded-lg" />
      </div>
    </div>
  );
}

/** Clear, Broadcast-Style Top-Middle Scoreboard for Battle Bear Flag. */
function BbfTopMiddleScoreboard() {
  const bbfScore = useGameStore((s) => s.bbfScore);
  const bbfUnionStatus = useGameStore((s) => s.bbfUnionStatus);
  const bbfMatchElapsedSec = useGameStore((s) => s.bbfMatchElapsedSec);
  const bbfRanked = useGameStore((s) => s.bbfRanked);
  const bbfFormat = useGameStore((s) => s.bbfFormat);
  const bbfMatchPhase = useGameStore((s) => s.bbfMatchPhase);
  const bbfPlayerBurnLeft = useGameStore((s) => s.bbfPlayerBurnLeft);
  const bbfPlayerStatusText = useGameStore((s) => s.bbfPlayerStatusText);
  const flagReleaseLeft =
    bbfMatchPhase === 'playing' && bbfMatchElapsedSec < BBF_FLAG_START_DELAY_SECONDS
      ? Math.ceil(BBF_FLAG_START_DELAY_SECONDS - bbfMatchElapsedSec)
      : 0;

  return (
    <div className="pointer-events-none fixed left-1/2 top-3 z-40 flex -translate-x-1/2 flex-col items-center gap-1.5">
      <div className="hud-glass flex items-center overflow-hidden rounded-2xl border border-amber-400/40 bg-slate-950/90 shadow-2xl">
        {/* THE PAW (T1 & T2) */}
        <div className="flex items-center gap-2.5 border-r border-white/10 bg-sky-500/10 px-3.5 py-2">
          <div className="text-right">
            <div className="text-[9px] font-black uppercase tracking-widest text-sky-300">THE PAW</div>
            <div className="font-mono text-[10px] text-amber-200">
              Flags {bbfUnionStatus.pawFlagsIn}/2
            </div>
          </div>
          <div className="flex items-center gap-1.5 font-mono">
            <div className="rounded-lg bg-slate-900/90 px-2 py-1 text-center ring-1 ring-sky-400/40">
              <div className="text-[9px] font-bold" style={{ color: BBF_TEAMS[0].color }}>T1</div>
              <div className="text-sm font-black leading-none text-white">{bbfScore[0]}</div>
            </div>
            <div className="rounded-lg bg-slate-900/90 px-2 py-1 text-center ring-1 ring-emerald-400/40">
              <div className="text-[9px] font-bold" style={{ color: BBF_TEAMS[1].color }}>T2</div>
              <div className="text-sm font-black leading-none text-white">{bbfScore[1]}</div>
            </div>
          </div>
        </div>

        {/* CENTER CLOCK & DIVISION */}
        <div className="flex flex-col items-center justify-center px-3.5 py-1.5 text-center">
          <div className="font-mono text-base font-black leading-tight text-amber-300">
            {formatClock(bbfMatchElapsedSec)}
          </div>
          <div className="flex items-center gap-1 font-mono text-[9px] font-bold uppercase tracking-wider text-slate-300">
            <span className={bbfRanked ? 'text-sky-300' : 'text-purple-300'}>
              {bbfRanked ? 'RANKED' : 'UNRANKED'}
            </span>
            <span>·</span>
            <span>{BBF_FORMAT_COUNTS[bbfFormat].perTeam}v{BBF_FORMAT_COUNTS[bbfFormat].perTeam}</span>
          </div>
        </div>

        {/* THE CLAW (T3 & T4) */}
        <div className="flex items-center gap-2.5 border-l border-white/10 bg-rose-500/10 px-3.5 py-2">
          <div className="flex items-center gap-1.5 font-mono">
            <div className="rounded-lg bg-slate-900/90 px-2 py-1 text-center ring-1 ring-rose-400/40">
              <div className="text-[9px] font-bold" style={{ color: BBF_TEAMS[2].color }}>T3</div>
              <div className="text-sm font-black leading-none text-white">{bbfScore[2]}</div>
            </div>
            <div className="rounded-lg bg-slate-900/90 px-2 py-1 text-center ring-1 ring-amber-400/40">
              <div className="text-[9px] font-bold" style={{ color: BBF_TEAMS[3].color }}>T4</div>
              <div className="text-sm font-black leading-none text-white">{bbfScore[3]}</div>
            </div>
          </div>
          <div className="text-left">
            <div className="text-[9px] font-black uppercase tracking-widest text-rose-300">THE CLAW</div>
            <div className="font-mono text-[10px] text-amber-200">
              Flags {bbfUnionStatus.clawFlagsIn}/2
            </div>
          </div>
        </div>
      </div>

      {/* Live Burn / Flag Release / Movement State Pill */}
      {bbfPlayerBurnLeft > 0.05 ? (
        <div className="flex items-center gap-1.5 rounded-full border border-rose-400/60 bg-rose-600/95 px-3.5 py-1 font-mono text-xs font-black text-white shadow-xl">
          <Flame className="h-3.5 w-3.5" /> BURNED SIT-OUT · {Math.ceil(bbfPlayerBurnLeft)}s
        </div>
      ) : flagReleaseLeft > 0 ? (
        <div className="flex items-center gap-1.5 rounded-full border border-amber-400/60 bg-amber-500/90 px-3.5 py-1 font-mono text-xs font-black text-slate-950 shadow-xl">
          <Flag className="h-3.5 w-3.5" /> FLAG BEARS RELEASE IN {flagReleaseLeft}s
        </div>
      ) : bbfPlayerStatusText ? (
        <div className="hud-glass rounded-full border border-amber-400/40 px-3 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-amber-200 shadow-lg">
          {bbfPlayerStatusText}
        </div>
      ) : null}
    </div>
  );
}

export default function App() {
  const mode = useGameStore((s) => s.mode);
  const setMode = useGameStore((s) => s.setMode);
  const selectedBear = useGameStore((s) => s.selectedBear);
  const setPalette = useGameStore((s) => s.setPalette);
  const audioUnlocked = useGameStore((s) => s.audioUnlocked);
  const setAudioUnlocked = useGameStore((s) => s.setAudioUnlocked);
  const muted = useGameStore((s) => s.muted);
  const setMuted = useGameStore((s) => s.setMuted);
  const zones = useGameStore((s) => s.zones);
  const activeZoneId = useGameStore((s) => s.activeZoneId);
  const playerInBossZone = useGameStore((s) => s.playerInBossZone);
  const activeAiLevel = useGameStore((s) => s.activeAiLevel);
  const echoProgress = useGameStore((s) => s.echoProgress);
  const gateUnlocked = useGameStore((s) => s.gateUnlocked);
  const shirleyHitCount = useGameStore((s) => s.shirleyHitCount);
  const bbfRanked = useGameStore((s) => s.bbfRanked);
  const bbfCameraView = useGameStore((s) => s.bbfCameraView);
  const setBbfCameraView = useGameStore((s) => s.setBbfCameraView);
  const addBbfObstacle = useGameStore((s) => s.addBbfObstacle);
  const clearBbfObstacles = useGameStore((s) => s.clearBbfObstacles);
  const toast = useGameStore((s) => s.toast);
  const setShowRoster = useGameStore((s) => s.setShowRoster);
  const setShowMerch = useGameStore((s) => s.setShowMerch);
  const setShowJukebox = useGameStore((s) => s.setShowJukebox);
  const setShowBuilder = useGameStore((s) => s.setShowBuilder);
  const setShowAdmin = useGameStore((s) => s.setShowAdmin);
  const setGateDismissed = useGameStore((s) => s.setGateDismissed);
  const siweSession = useGameStore((s) => s.siweSession);
  const hologramOpen = useGameStore((s) => s.hologramOpen);
  const setHologramOpen = useGameStore((s) => s.setHologramOpen);
  const bossHp = useGameStore((s) => s.bossHp);
  const bossMaxHp = useGameStore((s) => s.bossMaxHp);
  const bossDefeated = useGameStore((s) => s.bossDefeated);
  const bodyBlocks = useGameStore((s) => s.bodyBlocks);
  const adventureBearNum = useGameStore((s) => s.adventureBearNum);
  const inBetweenRealm = useGameStore((s) => s.inBetweenRealm);
  const adminConfig = useGameStore((s) => s.adminConfig);
  const levelCleared = useGameStore((s) => s.levelCleared);
  const advanceAdventureSection = useGameStore((s) => s.advanceAdventureSection);
  const setShowEvolution = useGameStore((s) => s.setShowEvolution);

  // Battle Bear Flag live state
  const bbfMatchPhase = useGameStore((s) => s.bbfMatchPhase);
  const returnToBbfLobby = useGameStore((s) => s.returnToBbfLobby);
  const bbfUseSingleCube = useGameStore((s) => s.bbfUseSingleCube);
  const bbfPlayerTeam = useGameStore((s) => s.bbfPlayerTeam);
  const bbfPlayerRole = useGameStore((s) => s.bbfPlayerRole);
  const bbfPlayerScaleTier = useGameStore((s) => s.bbfPlayerScaleTier);
  const bbfPlayerTags = useGameStore((s) => s.bbfPlayerTags);
  const bbfPlayerResets = useGameStore((s) => s.bbfPlayerResets);
  const bbfPlayerSacrifices = useGameStore((s) => s.bbfPlayerSacrifices);
  const bbfKillFeed = useGameStore((s) => s.bbfKillFeed);

  const [freeCamUiActive, setFreeCamUiActive] = useState(false);

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.code === 'KeyY') setFreeCamUiActive(true);
    };
    const up = (e: KeyboardEvent) => {
      if (e.code === 'KeyY') setFreeCamUiActive(cameraOrbitInput.touchFreeCamEnabled);
    };
    const blur = () => setFreeCamUiActive(cameraOrbitInput.touchFreeCamEnabled);
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', blur);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', blur);
    };
  }, []);

  const toggleTouchFreeCam = () => {
    cameraOrbitInput.touchFreeCamEnabled = !cameraOrbitInput.touchFreeCamEnabled;
    setFreeCamUiActive(cameraOrbitInput.touchFreeCamEnabled || cameraOrbitInput.yKeyHeld);
  };

  const gait = getCubivoreGait(bodyBlocks);
  const stage = getAdventureStageInfo(adventureBearNum, inBetweenRealm, adminConfig);
  const playerTeamCfg = BBF_TEAMS[bbfPlayerTeam];
  const playerCanJumpInBbf = canRoleJumpInBbf(bbfPlayerRole);
  const playerCanDashInBbf = canRoleDashInBbf(bbfPlayerRole);

  useEffect(() => {
    let active = true;
    sampleBearPalette(selectedBear.imageUrl).then((p) => {
      if (active) setPalette(p);
    });
    return () => {
      active = false;
    };
  }, [selectedBear.imageUrl, setPalette]);

  const activeZone = zones.find((z) => z.id === activeZoneId);
  const totalShards = zones.reduce((a, z) => a + z.shardCount, 0);
  const maxShards = zones.reduce((a, z) => a + z.totalShards, 0);

  const handleToggleAudio = async () => {
    if (!audioUnlocked) {
      await audioEngine.unlock();
      setAudioUnlocked(true);
      setMuted(false);
    } else {
      const next = !muted;
      audioEngine.setMuted(next);
      setMuted(next);
    }
  };

  const showTopScoreboard = mode === 'bbf' && bbfMatchPhase !== 'lobby';

  return (
    <div
      className="relative h-full w-full overflow-hidden bg-[#0b1020]"
      onPointerDown={() => {
        if (!audioUnlocked) {
          audioEngine.unlock().then(() => setAudioUnlocked(true));
        }
      }}
    >
      <Canvas
        shadows
        camera={{ position: [0, 7.2, 24], fov: 50, far: 1200 }}
        dpr={[1, 1.5]}
        gl={{
          antialias: true,
          powerPreference: 'high-performance',
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.08,
        }}
      >
        {mode === 'tundra' ? <PuzzleTundraScene /> : <BattleBearFlagScene />}
      </Canvas>

      {/* Top Bar */}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-30 flex flex-wrap items-start justify-between gap-2 p-3">
        {/* Left: Bear Badge & Mode Switcher */}
        <div className="pointer-events-auto hud-glass flex items-center gap-2 rounded-2xl px-2.5 py-2 shadow-xl">
          <img
            src={selectedBear.imageUrl}
            alt={selectedBear.name}
            className="h-8 w-8 rounded-lg object-cover ring-1 ring-white/30"
          />
          {!showTopScoreboard && (
            <div className="hidden lg:block">
              <div className="font-display text-xs font-bold leading-tight text-white">
                {mode === 'bbf' && (bbfRanked || bbfUseSingleCube) ? '1-Bear Cube' : gait.name}
              </div>
              <div className="max-w-[155px] truncate text-[10px] text-sky-300">{selectedBear.name}</div>
            </div>
          )}
          <div className="mx-0.5 h-5 w-px bg-white/15" />
          <button
            onClick={() => setMode('tundra')}
            className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-bold transition ${
              mode === 'tundra' ? 'bg-sky-500 text-slate-950' : 'text-slate-200 hover:bg-white/10'
            }`}
          >
            <Mountain className="h-3.5 w-3.5" /> Tundra
          </button>
          <button
            onClick={() => setMode('bbf')}
            className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-bold transition ${
              mode === 'bbf' ? 'bg-amber-400 text-slate-950' : 'text-slate-200 hover:bg-white/10'
            }`}
          >
            <Flag className="h-3.5 w-3.5" /> BBF
          </button>
        </div>

        {/* Right Action Buttons */}
        <div className="pointer-events-auto hud-glass flex items-center gap-1 rounded-2xl px-2 py-2 shadow-xl">
          <button
            onClick={toggleTouchFreeCam}
            className={`flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-bold transition ${
              freeCamUiActive
                ? 'bg-emerald-400 text-slate-950'
                : 'bg-white/10 text-slate-200 hover:bg-white/20'
            }`}
            title="Hold Y + Drag Free Camera"
          >
            <Camera className="h-3.5 w-3.5" /> <span className="hidden md:inline">Cam</span>
          </button>
          <button
            onClick={() => setShowRoster(true)}
            className="flex items-center gap-1 rounded-lg bg-white/10 px-2 py-1.5 text-xs font-bold text-white hover:bg-white/20"
            title="Bear Locker & Body"
          >
            <UserCircle2 className="h-3.5 w-3.5 text-sky-300" /> {bodyBlocks.length}/{MAX_BODY_BLOCKS}
          </button>
          {mode === 'tundra' && bodyBlocks.length < MAX_BODY_BLOCKS && (
            <button
              onClick={() => setShowEvolution(true)}
              className="flex items-center gap-1 rounded-lg bg-fuchsia-500/25 px-2 py-1.5 text-xs font-bold text-fuchsia-200 hover:bg-fuchsia-500/35"
              title="Attach Bear"
            >
              <Sparkles className="h-3.5 w-3.5" />
            </button>
          )}
          {mode === 'tundra' && (
            <button
              onClick={() => setHologramOpen(!hologramOpen)}
              className={`flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-bold transition ${
                hologramOpen
                  ? 'bg-cyan-400 text-slate-950'
                  : 'bg-cyan-500/20 text-cyan-200 hover:bg-cyan-500/30'
              }`}
              title="YouTube Hologram"
            >
              <Tv className="h-3.5 w-3.5" />
            </button>
          )}
          <button
            onClick={() => setShowJukebox(true)}
            className="rounded-lg bg-white/10 p-1.5 text-amber-300 hover:bg-white/20"
            title="Jukebox"
          >
            <Music className="h-3.5 w-3.5" />
          </button>
          <button
            onClick={() => setShowBuilder(true)}
            className="rounded-lg bg-white/10 p-1.5 text-amber-200 hover:bg-white/20"
            title="Builder"
          >
            <Hammer className="h-3.5 w-3.5" />
          </button>
          <button
            onClick={() => setShowMerch(true)}
            className="rounded-lg bg-emerald-500 p-1.5 text-slate-950 hover:bg-emerald-400"
            title="Merch"
          >
            <ShoppingBag className="h-3.5 w-3.5" />
          </button>
          <button
            onClick={() => setGateDismissed(false)}
            className={`flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-bold ${
              siweSession
                ? 'bg-emerald-500/25 text-emerald-300 hover:bg-emerald-500/35'
                : 'bg-sky-500/25 text-sky-200 hover:bg-sky-500/35'
            }`}
            title="Sign-In With Ethereum (SIWE)"
          >
            <ShieldCheck className="h-3.5 w-3.5" />
            <span className="hidden xl:inline">
              {siweSession ? `${siweSession.address.slice(0, 5)}…` : 'SIWE'}
            </span>
          </button>
          <button
            onClick={() => setShowAdmin(true)}
            className="rounded-lg bg-white/10 p-1.5 text-slate-200 hover:bg-white/20"
            title="Admin"
          >
            <Settings className="h-3.5 w-3.5" />
          </button>
          <button
            onClick={handleToggleAudio}
            aria-label="Toggle audio"
            className="rounded-lg bg-white/10 p-1.5 text-white hover:bg-white/20"
          >
            {muted || !audioUnlocked ? <VolumeX className="h-3.5 w-3.5 text-slate-400" /> : <Volume2 className="h-3.5 w-3.5 text-sky-300" />}
          </button>
        </div>
      </div>

      {/* Top-Middle Scoreboard & Kill Feed during Battle Bear Flag */}
      {showTopScoreboard && <BbfTopMiddleScoreboard />}
      {mode === 'bbf' && bbfMatchPhase === 'playing' && bbfKillFeed.length > 0 && (
        <div className="pointer-events-none absolute left-3 top-20 z-20 hidden w-72 flex-col gap-1 md:flex">
          {bbfKillFeed.map((item) => (
            <div
              key={item.id}
              className="hud-glass flex items-center gap-2 rounded-lg px-2.5 py-1 text-[10px] font-semibold text-slate-100 shadow"
            >
              <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: item.color }} />
              <span className="truncate">{item.text}</span>
            </div>
          ))}
        </div>
      )}

      {/* Field Mini-Map in Battle Bear Flag */}
      {showTopScoreboard && <BbfMiniMap />}

      {/* Holographic YouTube Pop-Up in Puzzle Tundra */}
      <HologramYouTube />

      {/* Bottom HUD */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 flex flex-wrap items-end justify-between gap-2 p-3">
        {mode === 'tundra' ? (
          <div className="pointer-events-auto hud-glass flex flex-wrap items-center gap-2.5 rounded-2xl px-4 py-2.5 text-xs shadow-xl">
            <div
              className={`rounded-md px-2 py-0.5 font-mono font-bold ${
                activeAiLevel
                  ? 'bg-emerald-500/25 text-emerald-200 ring-1 ring-emerald-400/50'
                  : stage.isInBetweenRealm
                  ? 'bg-fuchsia-500/30 text-fuchsia-200 ring-1 ring-fuchsia-400/60'
                  : stage.isBossStage
                  ? 'bg-amber-400/25 text-amber-200 ring-1 ring-amber-400/50'
                  : 'bg-sky-500/20 text-sky-200'
              }`}
            >
              {activeAiLevel
                ? `AI · ${activeAiLevel.title} (${BOSS_ARCHETYPE_META[activeAiLevel.bossArchetype].badge})`
                : stage.isInBetweenRealm && stage.episode
                ? `IN-BETWEEN · ${stage.episode.id}`
                : stage.isBossStage
                ? `BOSS #${stage.bearNumber} · ${BOSS_ARCHETYPE_META[stage.bossKind].badge}`
                : `Lv ${stage.levelNumber} · Sec ${stage.sectionInLevel}/10 (#${stage.bearNumber})`}
            </div>
            <div>
              <span className="text-slate-400">Shards </span>
              <span className="font-mono font-bold text-sky-300">{totalShards}/{maxShards}</span>
            </div>
            {!stage.isBossStage && (
              <div>
                <span className="text-slate-400">Echo </span>
                <span className="font-mono font-bold text-amber-300">{gateUnlocked ? 'OPEN' : `${echoProgress}/3`}</span>
              </div>
            )}
            <div>
              <span className="text-slate-400">Shirley Hits </span>
              <span
                className={`font-mono font-bold ${
                  shirleyHitCount >= 4 ? 'text-rose-400' : shirleyHitCount >= 2 ? 'text-amber-300' : 'text-slate-200'
                }`}
              >
                {shirleyHitCount}/5
              </span>
            </div>
            <div>
              <span className="text-slate-400">Boss </span>
              <span className="font-mono font-bold text-amber-300">
                {bossDefeated ? 'CLEARED' : `${bossHp}/${bossMaxHp}`}
              </span>
            </div>
            {levelCleared && (
              <button
                onClick={advanceAdventureSection}
                className="flex items-center gap-1 rounded-full bg-amber-400 px-3 py-0.5 text-[11px] font-black text-slate-950 shadow hover:bg-amber-300"
              >
                <Sparkles className="h-3 w-3" /> Next Section
              </button>
            )}
            {(activeZone || playerInBossZone) && (
              <div className="flex items-center gap-1.5 rounded-full bg-emerald-500/20 px-2.5 py-0.5 font-semibold text-emerald-200 ring-1 ring-emerald-400/40">
                <EyeOff className="h-3 w-3" />{' '}
                {playerInBossZone ? 'Boss Zone · Hidden from Legacy Shirleys' : `♪ ${activeZone?.title} · Hidden from Legacy Shirleys`}
              </div>
            )}
          </div>
        ) : showTopScoreboard ? (
          <div className="pointer-events-auto hud-glass flex flex-wrap items-center gap-2 rounded-2xl px-3.5 py-2 text-xs shadow-xl">
            <div className="flex items-center gap-1.5 rounded-lg bg-white/10 px-2 py-1 text-[11px] font-bold">
              <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: playerTeamCfg.color }} />
              <span className="text-white">T{playerTeamCfg.teamNumber}</span>
              <span className="h-2 w-2 rounded-full" style={{ backgroundColor: BBF_ROLE_BELT_COLORS[bbfPlayerRole] }} />
              <span className="text-amber-200">{BBF_ROLE_LABELS[bbfPlayerRole]}</span>
            </div>

            <div className="flex items-center gap-2 font-mono text-[11px]">
              <span className="rounded bg-amber-400/20 px-2 py-0.5 font-bold text-amber-200">
                Size {bbfPlayerScaleTier + 1}/{BBF_SCALE_COUNT} ({getScaleForTier(bbfPlayerScaleTier).toFixed(2)}×)
              </span>
              <span className="text-emerald-300">Tags:{bbfPlayerTags}</span>
              <span className="text-rose-300">Resets:{bbfPlayerResets}</span>
              {bbfPlayerSacrifices > 0 && <span className="text-lime-300">Roots:{bbfPlayerSacrifices}</span>}
            </div>

            <div className="h-5 w-px bg-white/15" />

            <button
              onClick={() => {
                const order: BbfCameraView[] = ['wide', 'stadium', 'close'];
                const next = order[(order.indexOf(bbfCameraView) + 1) % order.length];
                setBbfCameraView(next);
              }}
              className="flex items-center gap-1 rounded-lg bg-white/10 px-2.5 py-1 font-bold capitalize text-sky-200 hover:bg-white/20"
            >
              <Eye className="h-3.5 w-3.5" /> {bbfCameraView}
            </button>

            {!bbfRanked && (
              <>
                <button
                  onClick={() =>
                    addBbfObstacle({
                      kind: (['pillar', 'bounce', 'wall'] as const)[Math.floor(Math.random() * 3)],
                      x: Math.round((Math.random() - 0.5) * 180),
                      z: Math.round((Math.random() - 0.5) * 180),
                      color: ['#38bdf8', '#22c55e', '#f59e0b', '#e879f9'][Math.floor(Math.random() * 4)],
                    })
                  }
                  className="flex items-center gap-1 rounded-lg bg-emerald-500/20 px-2 py-1 font-bold text-emerald-300 hover:bg-emerald-500/30"
                >
                  <Plus className="h-3.5 w-3.5" /> Obstacle
                </button>
                <button
                  onClick={clearBbfObstacles}
                  className="rounded-lg bg-white/10 p-1 text-slate-300 hover:bg-white/20"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </>
            )}

            <button
              onClick={returnToBbfLobby}
              className="flex items-center gap-1 rounded-lg bg-amber-400/20 px-2.5 py-1 font-bold text-amber-200 hover:bg-amber-400/35"
            >
              <Users className="h-3.5 w-3.5" /> Lobby
            </button>
          </div>
        ) : (
          <div />
        )}

        <div className="hud-glass hidden rounded-xl px-3 py-1.5 font-mono text-[11px] text-slate-300 sm:block">
          {mode === 'tundra'
            ? `WASD Move · Q/R Rotate · Hold Y+Drag Cam · Space Jump${gait.canDoubleJump ? ' ×2' : ''} · Shift Dash`
            : `WASD Move · Q/R Rotate · Hold Y+Drag Cam${
                playerCanJumpInBbf && playerCanDashInBbf ? ' · Space Jump · Shift Dash' : ''
              }`}
        </div>
      </div>

      {/* Toast Notification */}
      {toast && (
        <div className="pointer-events-none absolute left-1/2 top-24 z-50 -translate-x-1/2 rounded-full border border-sky-400/40 bg-slate-950/92 px-4 py-2 text-xs font-bold text-sky-200 shadow-2xl">
          {toast}
        </div>
      )}

      {/* Overlays & Modals */}
      <SiweGateModal />
      <BbfLobbyOverlay />
      <BbfCountdownOverlay />
      <BbfMatchSummaryOverlay />
      <RosterModal />
      <EvolutionModal />
      <JukeboxModal />
      <MerchModal />
      <BuilderModal />
      <AdminModal />
    </div>
  );
}
