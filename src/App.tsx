import { useEffect, useRef } from 'react';
import { Canvas } from '@react-three/fiber';
import * as THREE from 'three';
import {
  Eye,
  Flag,
  Hammer,
  Mountain,
  Music,
  Plus,
  ShoppingBag,
  Sparkles,
  Trash2,
  UserCircle2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useGameStore } from './lib/store';
import { getCubivoreGait, MAX_BODY_BLOCKS } from './lib/cubivore';
import { bbfRadarState } from './lib/bbfRadar';
import {
  BBF_FORMAT_COUNTS,
  BBF_ROLE_BELT_COLORS,
  BBF_TEAMS,
  type BbfCameraView,
  type BbfFormat,
  type BbfRole,
} from './types';
import { sampleBearPalette } from './lib/palette';
import { audioEngine } from './lib/audio';
import { PuzzleTundraScene } from './components/three/PuzzleTundraScene';
import { BattleBearFlagScene } from './components/three/BattleBearFlagScene';
import { BuilderModal, EvolutionModal, JukeboxModal, MerchModal, RosterModal } from './components/ui/Modals';

/** Lightweight ~15 FPS canvas mini-map showing the huge 100×100 yd Battle Bear Flag field. */
function BbfMiniMap() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const id = window.setInterval(() => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const sz = canvas.width;
      const half = bbfRadarState.fieldHalf || 110;
      const toPx = (v: number) => ((v + half) / (half * 2)) * (sz - 14) + 7;

      ctx.clearRect(0, 0, sz, sz);

      // Pitch backdrop
      ctx.fillStyle = 'rgba(16, 62, 39, 0.9)';
      ctx.fillRect(7, 7, sz - 14, sz - 14);
      ctx.strokeStyle = 'rgba(248, 250, 252, 0.55)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(7, 7, sz - 14, sz - 14);

      // Alliance midline (The Paw West vs The Claw East)
      ctx.beginPath();
      ctx.moveTo(sz / 2, 7);
      ctx.lineTo(sz / 2, sz - 7);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
      ctx.lineWidth = 1;
      ctx.stroke();

      // 4 Corner Genesis Zones
      BBF_TEAMS.forEach((team) => {
        const cx = toPx(team.cornerX);
        const cy = toPx(team.cornerZ);
        ctx.beginPath();
        ctx.arc(cx, cy, 8, 0, Math.PI * 2);
        ctx.fillStyle = `${team.color}38`;
        ctx.fill();
        ctx.strokeStyle = team.color;
        ctx.lineWidth = 1.2;
        ctx.stroke();
      });

      // Central Union Zone Gazebo
      ctx.beginPath();
      ctx.arc(sz / 2, sz / 2, 7, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(250, 204, 21, 0.35)';
      ctx.fill();
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // All 4-team rolling bear cubes
      const bots = bbfRadarState.bots;
      for (let i = 0; i < bots.length; i++) {
        const b = bots[i];
        const bx = toPx(b.x);
        const by = toPx(b.z);
        ctx.beginPath();
        ctx.arc(bx, by, b.role === 'flag' ? 3.2 : 2.1, 0, Math.PI * 2);
        ctx.fillStyle = BBF_TEAMS[b.teamId].color;
        ctx.fill();
        if (b.role === 'flag') {
          ctx.strokeStyle = '#facc15';
          ctx.lineWidth = 1;
          ctx.stroke();
        }
      }

      // Player cube dot
      const px = toPx(bbfRadarState.playerX);
      const py = toPx(bbfRadarState.playerZ);
      ctx.beginPath();
      ctx.arc(px, py, 4.2, 0, Math.PI * 2);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 1.8;
      ctx.stroke();
    }, 66);

    return () => window.clearInterval(id);
  }, []);

  return (
    <div className="pointer-events-none absolute bottom-16 right-3 z-20 hidden sm:block">
      <div className="hud-glass rounded-2xl p-2 shadow-xl">
        <div className="mb-1 flex items-center justify-between px-1 text-[9px] font-bold uppercase tracking-wider text-slate-300">
          <span className="text-sky-300">Paw</span>
          <span className="text-amber-300">100×100 yd</span>
          <span className="text-rose-300">Claw</span>
        </div>
        <canvas ref={canvasRef} width={132} height={132} className="block rounded-lg" />
      </div>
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
  const echoProgress = useGameStore((s) => s.echoProgress);
  const gateUnlocked = useGameStore((s) => s.gateUnlocked);
  const shirleysBonked = useGameStore((s) => s.shirleysBonked);
  const lmoPickupsCollected = useGameStore((s) => s.lmoPickupsCollected);
  const bbfRanked = useGameStore((s) => s.bbfRanked);
  const setBbfRanked = useGameStore((s) => s.setBbfRanked);
  const bbfCameraView = useGameStore((s) => s.bbfCameraView);
  const setBbfCameraView = useGameStore((s) => s.setBbfCameraView);
  const bbfScore = useGameStore((s) => s.bbfScore);
  const addBbfObstacle = useGameStore((s) => s.addBbfObstacle);
  const clearBbfObstacles = useGameStore((s) => s.clearBbfObstacles);
  const toast = useGameStore((s) => s.toast);
  const setShowRoster = useGameStore((s) => s.setShowRoster);
  const setShowMerch = useGameStore((s) => s.setShowMerch);
  const setShowJukebox = useGameStore((s) => s.setShowJukebox);
  const setShowBuilder = useGameStore((s) => s.setShowBuilder);
  const bossHp = useGameStore((s) => s.bossHp);
  const bossMaxHp = useGameStore((s) => s.bossMaxHp);
  const bossDefeated = useGameStore((s) => s.bossDefeated);
  const bodyBlocks = useGameStore((s) => s.bodyBlocks);
  const tundraLevel = useGameStore((s) => s.tundraLevel);
  const levelCleared = useGameStore((s) => s.levelCleared);
  const advanceTundraLevel = useGameStore((s) => s.advanceTundraLevel);
  const setShowEvolution = useGameStore((s) => s.setShowEvolution);
  const bbfFormat = useGameStore((s) => s.bbfFormat);
  const setBbfFormat = useGameStore((s) => s.setBbfFormat);
  const bbfPlayerRole = useGameStore((s) => s.bbfPlayerRole);
  const setBbfPlayerRole = useGameStore((s) => s.setBbfPlayerRole);
  const bbfAllianceUnion = useGameStore((s) => s.bbfAllianceUnion);
  const bbfWinner = useGameStore((s) => s.bbfWinner);
  const resetBbf = useGameStore((s) => s.resetBbf);

  const gait = getCubivoreGait(bodyBlocks);

  // Sample exact dominant colors from the active bear's OpenSea portrait!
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

  return (
    <div
      className="relative h-full w-full overflow-hidden bg-[#0b1020]"
      onPointerDown={() => {
        if (!audioUnlocked) {
          audioEngine.unlock().then(() => setAudioUnlocked(true));
        }
      }}
    >
      {/* 3D World Canvas (fast PCF shadows + capped HiDPI DPR for smooth 60 FPS) */}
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
      <div className="pointer-events-none absolute inset-x-0 top-0 z-20 flex flex-wrap items-center justify-between gap-2 p-3">
        <div className="pointer-events-auto hud-glass flex items-center gap-2 rounded-2xl px-3 py-2 shadow-xl">
          <img
            src={selectedBear.imageUrl}
            alt={selectedBear.name}
            className="h-9 w-9 rounded-lg object-cover ring-1 ring-white/30"
          />
          <div className="hidden sm:block">
            <div className="font-display text-xs font-bold leading-tight text-white">{gait.name}</div>
            <div className="max-w-[175px] truncate text-[10px] text-sky-300">{selectedBear.name}</div>
          </div>
          <div className="mx-1 h-6 w-px bg-white/15" />
          <button
            onClick={() => setMode('tundra')}
            className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-bold transition ${
              mode === 'tundra' ? 'bg-sky-500 text-slate-950' : 'text-slate-200 hover:bg-white/10'
            }`}
          >
            <Mountain className="h-3.5 w-3.5" /> Puzzle Tundra
          </button>
          <button
            onClick={() => setMode('bbf')}
            className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-bold transition ${
              mode === 'bbf' ? 'bg-amber-400 text-slate-950' : 'text-slate-200 hover:bg-white/10'
            }`}
          >
            <Flag className="h-3.5 w-3.5" /> Battle Bear Flag
          </button>
        </div>

        {/* Right Action Buttons */}
        <div className="pointer-events-auto hud-glass flex items-center gap-1.5 rounded-2xl px-2.5 py-2 shadow-xl">
          <button
            onClick={() => setShowRoster(true)}
            className="flex items-center gap-1.5 rounded-lg bg-white/10 px-2.5 py-1.5 text-xs font-bold text-white hover:bg-white/20"
          >
            <UserCircle2 className="h-3.5 w-3.5 text-sky-300" /> Body ({bodyBlocks.length}/{MAX_BODY_BLOCKS})
          </button>
          {bodyBlocks.length < MAX_BODY_BLOCKS && (
            <button
              onClick={() => setShowEvolution(true)}
              className="flex items-center gap-1 rounded-lg bg-fuchsia-500/25 px-2.5 py-1.5 text-xs font-bold text-fuchsia-200 hover:bg-fuchsia-500/35"
              title="Attach a new Bear Cube anywhere on your 9-block skeleton"
            >
              <Sparkles className="h-3.5 w-3.5" /> + Bear
            </button>
          )}
          <button
            onClick={() => setShowJukebox(true)}
            className="flex items-center gap-1.5 rounded-lg bg-white/10 px-2.5 py-1.5 text-xs font-bold text-white hover:bg-white/20"
          >
            <Music className="h-3.5 w-3.5 text-amber-300" /> Jukebox
          </button>
          <button
            onClick={() => setShowBuilder(true)}
            className="flex items-center gap-1.5 rounded-lg bg-amber-400/20 px-2.5 py-1.5 text-xs font-bold text-amber-200 hover:bg-amber-400/30"
          >
            <Hammer className="h-3.5 w-3.5" /> Builder
          </button>
          <button
            onClick={() => setShowMerch(true)}
            className="flex items-center gap-1.5 rounded-lg bg-emerald-500 px-2.5 py-1.5 text-xs font-bold text-slate-950 hover:bg-emerald-400"
          >
            <ShoppingBag className="h-3.5 w-3.5" /> Merch
          </button>
          <button
            onClick={handleToggleAudio}
            aria-label="Toggle audio"
            className="rounded-lg bg-white/10 p-1.5 text-white hover:bg-white/20"
          >
            {muted || !audioUnlocked ? <VolumeX className="h-4 w-4 text-slate-400" /> : <Volume2 className="h-4 w-4 text-sky-300" />}
          </button>
        </div>
      </div>

      {/* Live Field Radar Mini-Map in Battle Bear Flag */}
      {mode === 'bbf' && <BbfMiniMap />}

      {/* Mode-Specific Bottom HUD */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 flex flex-wrap items-end justify-between gap-2 p-3">
        {mode === 'tundra' ? (
          <div className="pointer-events-auto hud-glass flex flex-wrap items-center gap-3 rounded-2xl px-4 py-2.5 text-xs shadow-xl">
            <div className="rounded-md bg-sky-500/20 px-2 py-0.5 font-mono font-bold text-sky-200">
              Lv {tundraLevel}
            </div>
            <div>
              <span className="text-slate-400">Shards </span>
              <span className="font-mono font-bold text-sky-300">{totalShards}/{maxShards}</span>
            </div>
            <div>
              <span className="text-slate-400">Echo Lock </span>
              <span className="font-mono font-bold text-amber-300">{gateUnlocked ? 'OPEN' : `${echoProgress}/3 (C→G→E)`}</span>
            </div>
            <div>
              <span className="text-slate-400">Shirleys </span>
              <span className="font-mono font-bold text-rose-300">{shirleysBonked}</span>
            </div>
            <div>
              <span className="text-slate-400">LMO Finds </span>
              <span className="font-mono font-bold text-yellow-300">{lmoPickupsCollected}/3</span>
            </div>
            <div>
              <span className="text-slate-400">Boss </span>
              <span className="font-mono font-bold text-amber-300">
                {bossDefeated ? 'CLEARED' : `${bossHp}/${bossMaxHp}`}
              </span>
            </div>
            {levelCleared && (
              <button
                onClick={advanceTundraLevel}
                className="flex items-center gap-1 rounded-full bg-amber-400 px-3 py-0.5 text-[11px] font-black text-slate-950 shadow hover:bg-amber-300"
              >
                <Sparkles className="h-3 w-3" /> Next Level (+1 Bear!)
              </button>
            )}
            {activeZone && (
              <div className="rounded-full bg-white/10 px-2.5 py-0.5 font-semibold text-white">
                ♪ {activeZone.title} ({activeZone.bpm} BPM)
              </div>
            )}
          </div>
        ) : (
          <div className="pointer-events-auto hud-glass flex flex-wrap items-center gap-2 rounded-2xl px-3.5 py-2.5 text-xs shadow-xl">
            {/* Official 4-Team Scoreboard: The Paw (A+B) vs The Claw (C+D) */}
            <div className="flex items-center gap-1.5 font-mono font-bold">
              <span className="text-[10px] uppercase tracking-wider text-slate-400">Paw</span>
              <span style={{ color: BBF_TEAMS[0].color }}>A:{bbfScore[0]}</span>
              <span style={{ color: BBF_TEAMS[1].color }}>B:{bbfScore[1]}</span>
              <span className="mx-1 text-slate-600">vs</span>
              <span className="text-[10px] uppercase tracking-wider text-slate-400">Claw</span>
              <span style={{ color: BBF_TEAMS[2].color }}>C:{bbfScore[2]}</span>
              <span style={{ color: BBF_TEAMS[3].color }}>D:{bbfScore[3]}</span>
            </div>
            {bbfAllianceUnion && (
              <button
                onClick={resetBbf}
                className="rounded-full bg-amber-400 px-2.5 py-0.5 text-[10px] font-black text-slate-950 hover:bg-amber-300"
              >
                {bbfAllianceUnion} UNION! {bbfWinner !== null ? `${BBF_TEAMS[bbfWinner].name} Wins` : ''} · Reset
              </button>
            )}
            <div className="h-5 w-px bg-white/15" />
            {/* Elemental Role Switcher */}
            <div className="flex items-center gap-1">
              {(['flag', 'fire', 'water', 'wind', 'flora'] as BbfRole[]).map((role) => (
                <button
                  key={role}
                  onClick={() => setBbfPlayerRole(role)}
                  className={`flex items-center gap-1 rounded-md px-2 py-1 text-[10px] font-bold uppercase transition ${
                    bbfPlayerRole === role ? 'bg-white text-slate-950' : 'bg-white/10 text-slate-200 hover:bg-white/20'
                  }`}
                  title={`Play as ${role} bear`}
                >
                  <span className="inline-block h-2 w-2 rounded-full" style={{ backgroundColor: BBF_ROLE_BELT_COLORS[role] }} />
                  {role}
                </button>
              ))}
            </div>
            <div className="h-5 w-px bg-white/15" />
            <button
              onClick={() => {
                const order: BbfCameraView[] = ['wide', 'stadium', 'close'];
                const next = order[(order.indexOf(bbfCameraView) + 1) % order.length];
                setBbfCameraView(next);
              }}
              className="flex items-center gap-1 rounded-lg bg-white/10 px-2.5 py-1 font-bold capitalize text-sky-200 hover:bg-white/20"
              title="Cycle camera zoom (Wide / Stadium Overview / Close)"
            >
              <Eye className="h-3.5 w-3.5" /> {bbfCameraView}
            </button>
            <button
              onClick={() => setBbfRanked(!bbfRanked)}
              className={`rounded-lg px-2.5 py-1 font-bold transition ${
                bbfRanked ? 'bg-sky-500 text-slate-950' : 'bg-purple-500 text-white'
              }`}
            >
              {bbfRanked ? 'Ranked' : 'Custom'}
            </button>
            <button
              onClick={() => {
                const order: BbfFormat[] = ['traditional', 'double', 'triple'];
                const next = order[(order.indexOf(bbfFormat) + 1) % order.length];
                setBbfFormat(next);
              }}
              className="rounded-lg bg-white/10 px-2.5 py-1 font-mono font-bold text-emerald-300 hover:bg-white/20"
              title="Cycle official 4-team match size"
            >
              {BBF_FORMAT_COUNTS[bbfFormat].label}
            </button>
            {!bbfRanked && (
              <>
                <button
                  onClick={() =>
                    addBbfObstacle({
                      kind: (['pillar', 'bounce', 'wall'] as const)[Math.floor(Math.random() * 3)],
                      x: Math.round((Math.random() - 0.5) * 164),
                      z: Math.round((Math.random() - 0.5) * 164),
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
                  title="Clear custom obstacles"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </>
            )}
          </div>
        )}

        <div className="hud-glass hidden rounded-xl px-3 py-1.5 font-mono text-[11px] text-slate-300 sm:block">
          WASD / Arrows Move · Space Jump{gait.canDoubleJump ? ' ×2' : ''} · Shift Dash
        </div>
      </div>

      {/* Toast Notification */}
      {toast && (
        <div className="pointer-events-none absolute left-1/2 top-20 z-30 -translate-x-1/2 rounded-full border border-sky-400/40 bg-slate-950/90 px-4 py-2 text-xs font-bold text-sky-200 shadow-2xl">
          {toast}
        </div>
      )}

      {/* Modals */}
      <RosterModal />
      <EvolutionModal />
      <JukeboxModal />
      <MerchModal />
      <BuilderModal />
    </div>
  );
}
