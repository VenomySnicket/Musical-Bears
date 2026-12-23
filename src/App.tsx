import { useEffect } from 'react';
import { Canvas } from '@react-three/fiber';
import * as THREE from 'three';
import {
  Accessibility,
  Flag,
  Hammer,
  Mountain,
  Music,
  Plus,
  ShoppingBag,
  Trash2,
  UserCircle2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useGameStore } from './lib/store';
import { BBF_FORMAT_COUNTS, BBF_ROLE_BELT_COLORS, BBF_TEAMS, type BbfFormat, type BbfRole } from './types';
import { sampleBearPalette } from './lib/palette';
import { audioEngine } from './lib/audio';
import { PuzzleTundraScene } from './components/three/PuzzleTundraScene';
import { BattleBearFlagScene } from './components/three/BattleBearFlagScene';
import { BuilderModal, JukeboxModal, MerchModal, RosterModal } from './components/ui/Modals';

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
  const useWheelchair = useGameStore((s) => s.useWheelchair);
  const setUseWheelchair = useGameStore((s) => s.setUseWheelchair);
  const bbfRanked = useGameStore((s) => s.bbfRanked);
  const setBbfRanked = useGameStore((s) => s.setBbfRanked);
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
  const bbfFormat = useGameStore((s) => s.bbfFormat);
  const setBbfFormat = useGameStore((s) => s.setBbfFormat);
  const bbfPlayerRole = useGameStore((s) => s.bbfPlayerRole);
  const setBbfPlayerRole = useGameStore((s) => s.setBbfPlayerRole);
  const bbfAllianceUnion = useGameStore((s) => s.bbfAllianceUnion);
  const bbfWinner = useGameStore((s) => s.bbfWinner);
  const resetBbf = useGameStore((s) => s.resetBbf);
  const wheelchairSurging = useGameStore((s) => s.wheelchairSurging);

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
      {/* 3D World Canvas */}
      <Canvas
        shadows="percentage"
        camera={{ position: [0, 7.2, 24], fov: 48 }}
        dpr={[1, 2]}
        gl={{
          antialias: true,
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.12,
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
            <div className="font-display text-xs font-bold leading-tight text-white">Musical Bears</div>
            <div className="max-w-[160px] truncate text-[10px] text-sky-300">{selectedBear.name}</div>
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
            <UserCircle2 className="h-3.5 w-3.5 text-sky-300" /> Bear Locker
          </button>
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

      {/* Mode-Specific Bottom HUD */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 flex flex-wrap items-end justify-between gap-2 p-3">
        {mode === 'tundra' ? (
          <div className="pointer-events-auto hud-glass flex flex-wrap items-center gap-3 rounded-2xl px-4 py-2.5 text-xs shadow-xl">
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
            {wheelchairSurging && (
              <span className="rounded-full bg-amber-400 px-2 py-0.5 text-[10px] font-black text-slate-950">
                DOWNHILL SURGE!
              </span>
            )}
            <div className="h-5 w-px bg-white/15" />
            {/* Elemental Role / Belt Switcher */}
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
              onClick={() => setUseWheelchair(!useWheelchair)}
              className={`flex items-center gap-1 rounded-lg px-2.5 py-1 font-bold transition ${
                useWheelchair ? 'bg-amber-400 text-slate-950' : 'bg-white/10 text-slate-200 hover:bg-white/20'
              }`}
            >
              <Accessibility className="h-3.5 w-3.5" /> {useWheelchair ? 'Chair ON' : 'Chair OFF'}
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
                      x: Math.round((Math.random() - 0.5) * 28),
                      z: Math.round((Math.random() - 0.5) * 28),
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
          WASD / Arrows Move · Space Jump · Shift Dash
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
      <JukeboxModal />
      <MerchModal />
      <BuilderModal />
    </div>
  );
}
