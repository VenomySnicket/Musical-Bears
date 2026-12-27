import { useState } from 'react';
import { Hammer, Lock, Music, Play, Plus, ShieldCheck, ShoppingBag, Sparkles, Trash2, Wallet, X } from 'lucide-react';
import { CATALOG, useGameStore } from '../../lib/store';
import {
  analyzeSkeleton,
  canRemoveBlock,
  getBlockFaceNeighbors,
  getCubivoreGait,
  getLevelConfig,
  getOpenAttachmentPoints,
  MAX_BODY_BLOCKS,
  ROLE_META,
  SHAPE_BLUEPRINTS,
} from '../../lib/cubivore';
import { audioEngine } from '../../lib/audio';
import { LEGACY_ONLY_MATERIALS, MERCH_ITEMS, type CubeMaterial } from '../../types';

const MATERIALS_LIST: Array<{ id: CubeMaterial; label: string; legacy?: boolean }> = [
  { id: 'auto', label: 'Auto' },
  { id: 'matte', label: 'Matte' },
  { id: 'gloss', label: 'Gloss' },
  { id: 'wood', label: 'Wood' },
  { id: 'water', label: 'Water' },
  { id: 'elemental', label: 'Elemental' },
  { id: 'metal', label: 'Metal' },
  { id: 'gold', label: 'Gold', legacy: true },
  { id: 'silver', label: 'Silver', legacy: true },
  { id: 'gemstone', label: 'Gemstone', legacy: true },
  { id: 'nebula', label: 'Nebula', legacy: true },
  { id: 'watercolor', label: 'Watercolor', legacy: true },
];

export function RosterModal() {
  const show = useGameStore((s) => s.showRoster);
  const setShow = useGameStore((s) => s.setShowRoster);
  const selectedBear = useGameStore((s) => s.selectedBear);
  const bodyBlocks = useGameStore((s) => s.bodyBlocks);
  const attachBlockAt = useGameStore((s) => s.attachBlockAt);
  const removeBodyBlock = useGameStore((s) => s.removeBodyBlock);
  const setBodyBlockBear = useGameStore((s) => s.setBodyBlockBear);
  const setBodyBlockMaterial = useGameStore((s) => s.setBodyBlockMaterial);
  const applyBodyBlueprint = useGameStore((s) => s.applyBodyBlueprint);
  const cubeScale = useGameStore((s) => s.cubeScale);
  const setCubeScale = useGameStore((s) => s.setCubeScale);
  const siweSession = useGameStore((s) => s.siweSession);
  const setGateDismissed = useGameStore((s) => s.setGateDismissed);
  const isBearUnlocked = useGameStore((s) => s.isBearUnlocked);
  const unlockedBearNums = useGameStore((s) => s.unlockedBearNums);

  const [selectedBlockId, setSelectedBlockId] = useState<string>('core');

  if (!show) return null;

  const gait = getCubivoreGait(bodyBlocks);
  const skel = analyzeSkeleton(bodyBlocks);
  const nodeById = new Map(skel.nodes.map((n) => [n.block.id, n]));
  const activeBlock = bodyBlocks.find((b) => b.id === selectedBlockId) ?? bodyBlocks[0];
  const activeBlockId = activeBlock?.id ?? 'core';
  const activeNode = nodeById.get(activeBlockId);
  const activeBear = activeBlock?.bear ?? selectedBear;
  const activeMat = activeBlock?.material ?? 'auto';
  const faceNeighbors = getBlockFaceNeighbors(bodyBlocks, activeBlockId);

  const unlockedPool = CATALOG.bears.filter((b) => isBearUnlocked(b));
  const pickNextUnusedBear = () => {
    const usedIds = new Set(bodyBlocks.map((b) => b.bear.id));
    return (
      unlockedPool.find((b) => !usedIds.has(b.id)) ??
      unlockedPool[bodyBlocks.length % Math.max(1, unlockedPool.length)] ??
      selectedBear
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="hud-glass flex max-h-[90vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
          <div>
            <h2 className="font-display text-xl font-bold text-white">
              Bear Locker &amp; Body Builder
            </h2>
            <p className="text-xs text-slate-300">
              Combine up to {MAX_BODY_BLOCKS} unlocked Bear Blocks into any connected shape.
            </p>
          </div>
          <button onClick={() => setShow(false)} className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10 hover:text-white">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="grid flex-1 gap-4 overflow-y-auto p-5 lg:grid-cols-[1.1fr_1.05fr]">
          {/* Left: Bears Collection w/ SIWE & Boss Unlock Gate */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-slate-900/75 p-3">
              <div className="flex items-center gap-2 text-xs">
                <ShieldCheck className="h-4 w-4 text-sky-400" />
                {siweSession ? (
                  <span className="text-emerald-300">
                    SIWE: {siweSession.address.slice(0, 6)}…{siweSession.address.slice(-4)} ·{' '}
                    {siweSession.verifiedBearsCount} Bear(s) · {siweSession.verifiedShirleysCount} Shirley(s) ·{' '}
                    {siweSession.verifiedLmoCount} LMO
                  </span>
                ) : (
                  <span className="text-slate-300">
                    Unlocked: <strong className="text-amber-300">{unlockedBearNums.length}</strong> · Beat Level Bosses or Verify SIWE
                  </span>
                )}
              </div>
              <button
                onClick={() => {
                  setShow(false);
                  setGateDismissed(false);
                }}
                className="flex items-center gap-1.5 rounded-lg bg-sky-500 px-3 py-1.5 text-xs font-bold text-slate-950 hover:bg-sky-400"
              >
                <Wallet className="h-3.5 w-3.5" /> {siweSession ? 'Account' : 'Sign-In (SIWE)'}
              </button>
            </div>

            <div className="flex items-center justify-between px-1 text-[11px] text-slate-300">
              <span>
                Active Block:{' '}
                <strong className="text-amber-300">
                  {activeNode ? ROLE_META[activeNode.role].label : 'Core'} ({activeBlock?.coord.join(',')})
                </strong>
              </span>
              <span className="font-mono text-slate-400">
                {bodyBlocks.length}/{MAX_BODY_BLOCKS} blocks
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {CATALOG.bears.map((b) => {
                const unlocked = isBearUnlocked(b);
                const isAssignedHere = activeBlock?.bear.id === b.id;
                const usedCount = bodyBlocks.filter((blk) => blk.bear.id === b.id).length;
                return (
                  <button
                    key={b.id}
                    onClick={() => setBodyBlockBear(activeBlockId, b)}
                    className={`group overflow-hidden rounded-xl border text-left transition ${
                      isAssignedHere
                        ? 'border-sky-400 bg-sky-500/15 ring-1 ring-sky-400'
                        : unlocked
                        ? 'border-white/10 bg-slate-900/60 hover:border-white/30'
                        : 'border-white/5 bg-slate-950/60 opacity-60 hover:opacity-80'
                    }`}
                  >
                    <div className="relative aspect-square w-full overflow-hidden bg-slate-950">
                      <img
                        src={b.imageUrl}
                        alt={b.name}
                        className={`h-full w-full object-cover transition ${
                          unlocked ? 'group-hover:scale-105' : 'grayscale'
                        }`}
                      />
                      <div className="absolute left-1.5 top-1.5 flex flex-wrap gap-1">
                        {b.isLegacy && (
                          <span className="rounded bg-amber-400 px-1.5 py-0.5 text-[10px] font-black text-slate-950">LEGACY</span>
                        )}
                        {usedCount > 0 && (
                          <span className="rounded bg-sky-400 px-1.5 py-0.5 text-[10px] font-black uppercase text-slate-950">
                            IN BODY{usedCount > 1 ? ` ×${usedCount}` : ''}
                          </span>
                        )}
                      </div>
                      {!unlocked && (
                        <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-950/55 text-center">
                          <Lock className="h-5 w-5 text-amber-300" />
                          <span className="mt-1 rounded bg-black/75 px-1.5 py-0.5 font-mono text-[9px] font-bold text-amber-200">
                            Boss #{b.num} / SIWE
                          </span>
                        </div>
                      )}
                    </div>
                    <div className="p-2">
                      <div className="truncate text-[11px] font-bold text-white">{b.name}</div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right: Body Blueprints, Face Grafting & Material */}
          <div className="space-y-3">
            <div className="rounded-xl border border-amber-400/30 bg-amber-500/10 p-3.5">
              <div className="flex items-center justify-between">
                <div className="font-display text-sm font-bold text-amber-200">{gait.name}</div>
                <span className="rounded-full bg-amber-400/20 px-2 py-0.5 font-mono text-[10px] font-bold text-amber-300">
                  {bodyBlocks.length}/{MAX_BODY_BLOCKS} BLOCKS
                </span>
              </div>
              <p className="mt-1 text-[11px] text-slate-200">{gait.description}</p>
              <div className="mt-2 flex flex-wrap gap-1.5 font-mono text-[10px]">
                <span className="rounded bg-slate-950/70 px-2 py-0.5 text-sky-300">Speed {gait.speedMult.toFixed(2)}x</span>
                <span className="rounded bg-slate-950/70 px-2 py-0.5 text-emerald-300">Jump {gait.jumpMult.toFixed(2)}x</span>
                <span className="rounded bg-slate-950/70 px-2 py-0.5 text-amber-300">Dash {gait.dashMult.toFixed(2)}x</span>
                {gait.canDoubleJump && (
                  <span className="rounded bg-fuchsia-500/30 px-2 py-0.5 font-bold text-fuchsia-200">DOUBLE JUMP</span>
                )}
              </div>
            </div>

            <div className="space-y-2 rounded-xl border border-white/10 bg-slate-900/70 p-3">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-300">
                Shape Blueprints
              </div>
              <div className="flex flex-wrap gap-1.5">
                {SHAPE_BLUEPRINTS.map((bp) => (
                  <button
                    key={bp.id}
                    onClick={() => {
                      applyBodyBlueprint(bp.id);
                      setSelectedBlockId('core');
                    }}
                    title={bp.tagline}
                    className="rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 text-[11px] font-semibold text-slate-200 transition hover:border-amber-400/60 hover:bg-amber-400/15 hover:text-amber-200"
                  >
                    {bp.name} <span className="font-mono text-[9px] text-slate-400">({bp.nodes.length})</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2 rounded-xl border border-sky-400/25 bg-sky-500/10 p-3">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-sky-200">
                  Attach Block ({activeBlock?.coord.join(', ')})
                </span>
                <span className="font-mono text-[10px] text-sky-300">
                  {MAX_BODY_BLOCKS - bodyBlocks.length} left
                </span>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {faceNeighbors.map((fn) => {
                  if (fn.neighbor) {
                    const nbNode = nodeById.get(fn.neighbor.id);
                    return (
                      <button
                        key={fn.direction.key}
                        onClick={() => setSelectedBlockId(fn.neighbor!.id)}
                        className="flex items-center justify-between rounded-lg border border-white/15 bg-slate-950/75 px-2 py-1.5 text-[11px] text-slate-200 hover:border-amber-400/60"
                      >
                        <span className="font-bold">{fn.direction.label}</span>
                        <span className="rounded bg-white/10 px-1 font-mono text-[9px] text-sky-300">
                          {nbNode ? ROLE_META[nbNode.role].label : 'Used'}
                        </span>
                      </button>
                    );
                  }
                  return (
                    <button
                      key={fn.direction.key}
                      disabled={!fn.canAttach}
                      onClick={() => {
                        const nextBear = pickNextUnusedBear();
                        const newId = attachBlockAt(fn.coord, activeBlockId, nextBear);
                        if (newId) setSelectedBlockId(newId);
                      }}
                      className={`flex items-center justify-center gap-1 rounded-lg border px-2 py-1.5 text-[11px] font-bold transition ${
                        fn.canAttach
                          ? 'border-emerald-400/40 bg-emerald-500/20 text-emerald-200 hover:bg-emerald-500/35'
                          : 'cursor-not-allowed border-white/5 bg-white/5 text-slate-500'
                      }`}
                    >
                      <Plus className="h-3.5 w-3.5" /> {fn.direction.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2 rounded-xl border border-white/10 bg-slate-900/70 p-3">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-300">
                Body Blocks ({bodyBlocks.length}/{MAX_BODY_BLOCKS})
              </div>
              <div className="grid max-h-44 grid-cols-2 gap-1.5 overflow-y-auto pr-1 sm:grid-cols-3">
                {bodyBlocks.map((blk) => {
                  const node = nodeById.get(blk.id);
                  const role = node?.role ?? 'core';
                  const roleInfo = ROLE_META[role];
                  const selected = activeBlockId === blk.id;
                  const removable = canRemoveBlock(bodyBlocks, blk.id);
                  return (
                    <div
                      key={blk.id}
                      onClick={() => setSelectedBlockId(blk.id)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') setSelectedBlockId(blk.id);
                      }}
                      className={`flex items-center justify-between gap-1.5 rounded-lg border p-1.5 transition ${
                        selected
                          ? 'border-amber-400 bg-amber-400/15'
                          : 'border-white/15 bg-slate-950/60 hover:border-white/30'
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-1.5">
                        <img src={blk.bear.imageUrl} alt={blk.bear.name} className="h-7 w-7 rounded object-cover ring-1 ring-white/25" />
                        <div className="min-w-0">
                          <span className={`rounded px-1 text-[9px] font-bold ${roleInfo.badgeClass}`}>
                            {roleInfo.label}
                          </span>
                          <div className="truncate font-mono text-[9px] text-slate-400">
                            ({blk.coord.join(',')}) · {blk.material}
                          </div>
                        </div>
                      </div>
                      {blk.id !== 'core' && (
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            if (removeBodyBlock(blk.id) && selected) {
                              setSelectedBlockId('core');
                            }
                          }}
                          disabled={!removable}
                          className={`rounded p-0.5 ${
                            removable
                              ? 'text-slate-400 hover:bg-rose-500/20 hover:text-rose-300'
                              : 'cursor-not-allowed text-slate-600'
                          }`}
                        >
                          <X className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2 rounded-xl border border-white/10 bg-slate-900/70 p-3">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-300">
                  Border Material
                </span>
                <span className="flex items-center gap-1 text-[10px] font-semibold text-amber-300">
                  <Sparkles className="h-3 w-3" /> Legacy = Gold/Silver/Gem
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {MATERIALS_LIST.map((m) => {
                  const locked = Boolean(m.legacy && !activeBear.isLegacy && LEGACY_ONLY_MATERIALS.includes(m.id));
                  return (
                    <button
                      key={m.id}
                      onClick={() => setBodyBlockMaterial(activeBlockId, m.id)}
                      className={`flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold ${
                        activeMat === m.id
                          ? 'bg-amber-400 text-slate-950'
                          : locked
                          ? 'bg-white/5 text-slate-500'
                          : 'bg-white/10 text-slate-200 hover:bg-white/20'
                      }`}
                    >
                      {locked && <Lock className="h-3 w-3" />}
                      {m.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1.5 rounded-xl border border-white/10 bg-slate-900/70 p-3">
              <div className="flex items-center justify-between text-xs text-slate-300">
                <span className="font-bold uppercase tracking-wider">Cube Scale</span>
                <span className="font-mono text-sky-300">{cubeScale.toFixed(2)}x</span>
              </div>
              <input
                type="range"
                min={0.7}
                max={1.5}
                step={0.05}
                value={cubeScale}
                onChange={(e) => setCubeScale(Number(e.target.value))}
                className="w-full accent-sky-400"
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function JukeboxModal() {
  const show = useGameStore((s) => s.showJukebox);
  const setShow = useGameStore((s) => s.setShowJukebox);
  const zones = useGameStore((s) => s.zones);
  const adminConfig = useGameStore((s) => s.adminConfig);
  const setHologramOpen = useGameStore((s) => s.setHologramOpen);

  if (!show) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <div className="hud-glass w-full max-w-2xl overflow-hidden rounded-2xl shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
          <div className="flex items-center gap-2">
            <Music className="h-5 w-5 text-sky-400" />
            <h2 className="font-display text-lg font-bold text-white">Musical Bears Jukebox</h2>
          </div>
          <button onClick={() => setShow(false)} className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="space-y-4 p-5">
          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => {
                setHologramOpen(true);
                setShow(false);
              }}
              className="flex flex-1 items-center justify-between rounded-xl border border-cyan-400/40 bg-cyan-500/15 px-4 py-3 text-xs font-bold text-cyan-200 hover:bg-cyan-500/25"
            >
              <span>Open In-Game YouTube Hologram</span>
              <Play className="h-4 w-4 fill-current" />
            </button>
            <a
              href={`https://www.youtube.com/playlist?list=${adminConfig.playlistId}`}
              target="_blank"
              rel="noreferrer"
              className="flex items-center gap-2 rounded-xl border border-amber-400/30 bg-amber-500/15 px-4 py-3 text-xs font-bold text-amber-200 hover:bg-amber-500/25"
            >
              <span>Official Playlist</span>
              <Play className="h-3.5 w-3.5 fill-current" />
            </a>
          </div>

          <div className="space-y-2">
            {zones.map((z) => (
              <div
                key={z.id}
                className="flex items-center justify-between rounded-xl border border-white/10 bg-slate-900/70 px-4 py-3"
              >
                <div>
                  <div className="text-sm font-bold text-white">{z.title}</div>
                  <div className="text-[11px] text-slate-400">
                    {z.bearRef} · {z.genre} · {z.bpm} BPM · Shards {z.shardCount}/{z.totalShards}
                  </div>
                </div>
                <button
                  onClick={async () => {
                    await audioEngine.unlock();
                    audioEngine.playSongPreview(z.notes, z.bpm);
                  }}
                  className="flex items-center gap-1.5 rounded-lg bg-sky-500 px-3 py-1.5 text-xs font-bold text-slate-950 hover:bg-sky-400"
                >
                  <Play className="h-3.5 w-3.5 fill-current" />
                  {z.collected ? 'Replay' : 'Preview'}
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export function MerchModal() {
  const show = useGameStore((s) => s.showMerch);
  const setShow = useGameStore((s) => s.setShowMerch);
  const selectedBear = useGameStore((s) => s.selectedBear);
  const setToast = useGameStore((s) => s.setToast);

  if (!show) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <div className="hud-glass flex max-h-[88vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
          <div className="flex items-center gap-2">
            <ShoppingBag className="h-5 w-5 text-emerald-400" />
            <div>
              <h2 className="font-display text-lg font-bold text-white">Bear Market</h2>
              <p className="text-[11px] text-slate-300">Featuring {selectedBear.name}</p>
            </div>
          </div>
          <button onClick={() => setShow(false)} className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="grid gap-3 overflow-y-auto p-5 sm:grid-cols-2 lg:grid-cols-3">
          {MERCH_ITEMS.map((item) => (
            <div key={item.id} className="flex flex-col rounded-xl border border-white/10 bg-slate-900/75 p-3">
              <div className="relative flex aspect-[4/3] items-center justify-center overflow-hidden rounded-lg bg-slate-950">
                <img src={selectedBear.imageUrl} alt={selectedBear.name} className="h-24 w-24 rounded-xl object-cover shadow-lg ring-2 ring-white/25" />
                <span className="absolute left-2 top-2 rounded bg-black/70 px-1.5 py-0.5 text-[10px] font-bold text-sky-300">
                  {item.category}
                </span>
                <span className="absolute right-2 top-2 text-lg">{item.emoji}</span>
              </div>
              <div className="mt-2.5 flex-1">
                <div className="text-sm font-bold text-white">{item.name}</div>
                <div className="mt-0.5 flex items-center justify-between text-xs text-slate-300">
                  <span className="font-mono font-bold text-emerald-300">${item.price.toFixed(2)}</span>
                  <span className="font-mono text-[10px] text-amber-300">
                    {item.remaining} / {item.supply} left
                  </span>
                </div>
              </div>
              <button
                onClick={() => setToast(`Saved "${selectedBear.name} — ${item.name}" to your Wish-Crate!`)}
                className="mt-3 w-full rounded-lg bg-emerald-500 py-1.5 text-xs font-bold text-slate-950 hover:bg-emerald-400"
              >
                Add to Wish-Crate
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function BuilderModal() {
  const show = useGameStore((s) => s.showBuilder);
  const setShow = useGameStore((s) => s.setShowBuilder);
  const tundraBiome = useGameStore((s) => s.tundraBiome);
  const setTundraBiome = useGameStore((s) => s.setTundraBiome);
  const bbfTheme = useGameStore((s) => s.bbfTheme);
  const setBbfTheme = useGameStore((s) => s.setBbfTheme);
  const customProps = useGameStore((s) => s.customProps);
  const addCustomProp = useGameStore((s) => s.addCustomProp);
  const clearCustomProps = useGameStore((s) => s.clearCustomProps);
  const bbfObstacles = useGameStore((s) => s.bbfObstacles);
  const addBbfObstacle = useGameStore((s) => s.addBbfObstacle);
  const clearBbfObstacles = useGameStore((s) => s.clearBbfObstacles);
  const exportLevelCode = useGameStore((s) => s.exportLevelCode);
  const importLevelCode = useGameStore((s) => s.importLevelCode);
  const setToast = useGameStore((s) => s.setToast);
  const resetBoss = useGameStore((s) => s.resetBoss);
  const generateAiTundraLevel = useGameStore((s) => s.generateAiTundraLevel);
  const activeAiLevel = useGameStore((s) => s.activeAiLevel);
  const clearAiTundraLevel = useGameStore((s) => s.clearAiTundraLevel);

  const [codeInput, setCodeInput] = useState('');
  const [aiPrompt, setAiPrompt] = useState('');

  if (!show) return null;

  const biomes = [
    { id: 'aurora' as const, label: 'Arctic Aurora' },
    { id: 'sepia' as const, label: 'Sepia' },
    { id: 'swamp' as const, label: 'Swamp Lagoon' },
    { id: 'afterparty' as const, label: 'Afterparty' },
    { id: 'negative' as const, label: 'In-Between' },
  ];

  const themes = [
    { id: 'turf' as const, label: 'Turf' },
    { id: 'ice' as const, label: 'Ice' },
    { id: 'clay' as const, label: 'Clay' },
    { id: 'neon' as const, label: 'Neon' },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <div className="hud-glass flex max-h-[88vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
          <div className="flex items-center gap-2">
            <Hammer className="h-5 w-5 text-amber-300" />
            <h2 className="font-display text-lg font-bold text-white">World &amp; Field Builder</h2>
          </div>
          <button onClick={() => setShow(false)} className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="grid gap-4 overflow-y-auto p-5 md:grid-cols-2">
          {/* Live AI Level Generator */}
          <div className="space-y-2 rounded-xl border border-emerald-400/30 bg-emerald-500/10 p-4 md:col-span-2">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-emerald-300">
                <Sparkles className="h-3.5 w-3.5" /> Live AI Level Generator
              </span>
              {activeAiLevel && (
                <button
                  onClick={clearAiTundraLevel}
                  className="rounded bg-white/10 px-2 py-0.5 text-[10px] font-bold text-slate-200 hover:bg-white/20"
                >
                  Reset to Story Level
                </button>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              <input
                value={aiPrompt}
                onChange={(e) => setAiPrompt(e.target.value)}
                placeholder="Describe a musical world (e.g. Neon Runway Jazz, Crystal Rhythm Temple...)"
                className="min-w-[200px] flex-1 rounded-lg bg-slate-950 px-3 py-2 text-xs text-white outline-none ring-1 ring-white/15 focus:ring-emerald-400"
              />
              <button
                onClick={async () => {
                  await generateAiTundraLevel(aiPrompt || 'Neon Runway Jazz');
                  setShow(false);
                }}
                className="rounded-lg bg-emerald-400 px-4 py-2 text-xs font-black text-slate-950 hover:bg-emerald-300"
              >
                Generate Level
              </button>
            </div>
          </div>

          <div className="space-y-3 rounded-xl border border-white/10 bg-slate-900/70 p-4">
            <div className="text-xs font-bold uppercase tracking-wider text-sky-300">Puzzle Tundra Biome</div>
            <div className="flex flex-wrap gap-1.5">
              {biomes.map((b) => (
                <button
                  key={b.id}
                  onClick={() => setTundraBiome(b.id)}
                  className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold ${
                    tundraBiome === b.id ? 'bg-sky-500 text-slate-950' : 'bg-white/10 text-slate-200 hover:bg-white/20'
                  }`}
                >
                  {b.label}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap gap-1.5 pt-1">
              <button
                onClick={() =>
                  addCustomProp({
                    kind: 'crystal',
                    x: Math.round((Math.random() - 0.5) * 60),
                    z: Math.round((Math.random() - 0.5) * 60 - 15),
                    color: ['#38bdf8', '#a855f7', '#34d399', '#f59e0b'][Math.floor(Math.random() * 4)],
                  })
                }
                className="rounded-lg bg-sky-500/20 px-2.5 py-1.5 text-xs font-bold text-sky-300 hover:bg-sky-500/30"
              >
                + Crystal
              </button>
              <button
                onClick={() =>
                  addCustomProp({
                    kind: 'tree',
                    x: Math.round((Math.random() - 0.5) * 60),
                    z: Math.round((Math.random() - 0.5) * 60 - 15),
                    color: ['#0d9488', '#15803d', '#0284c7'][Math.floor(Math.random() * 3)],
                  })
                }
                className="rounded-lg bg-emerald-500/20 px-2.5 py-1.5 text-xs font-bold text-emerald-300 hover:bg-emerald-500/30"
              >
                + Tree
              </button>
              <button
                onClick={clearCustomProps}
                className="flex items-center gap-1 rounded-lg bg-white/10 px-2 py-1.5 text-xs text-slate-300 hover:bg-white/20"
              >
                <Trash2 className="h-3.5 w-3.5" /> Clear ({customProps.length})
              </button>
              <button
                onClick={() => {
                  resetBoss();
                  setToast('Level Boss respawned on the North Plateau!');
                }}
                className="rounded-lg bg-amber-500/20 px-2.5 py-1.5 text-xs font-bold text-amber-300 hover:bg-amber-500/30"
              >
                Respawn Boss
              </button>
            </div>
          </div>

          <div className="space-y-3 rounded-xl border border-white/10 bg-slate-900/70 p-4">
            <div className="text-xs font-bold uppercase tracking-wider text-amber-300">Battle Bear Flag Surface</div>
            <div className="flex flex-wrap gap-1.5">
              {themes.map((t) => (
                <button
                  key={t.id}
                  onClick={() => setBbfTheme(t.id)}
                  className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold ${
                    bbfTheme === t.id ? 'bg-amber-400 text-slate-950' : 'bg-white/10 text-slate-200 hover:bg-white/20'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap gap-1.5 pt-1">
              {(['pillar', 'bounce', 'wall'] as const).map((k) => (
                <button
                  key={k}
                  onClick={() =>
                    addBbfObstacle({
                      kind: k,
                      x: Math.round((Math.random() - 0.5) * 180),
                      z: Math.round((Math.random() - 0.5) * 180),
                      color: ['#38bdf8', '#22c55e', '#f59e0b', '#e879f9'][Math.floor(Math.random() * 4)],
                    })
                  }
                  className="rounded-lg bg-purple-500/20 px-2.5 py-1.5 text-xs font-bold text-purple-200 hover:bg-purple-500/30"
                >
                  + {k}
                </button>
              ))}
              <button
                onClick={clearBbfObstacles}
                className="flex items-center gap-1 rounded-lg bg-white/10 px-2 py-1.5 text-xs text-slate-300 hover:bg-white/20"
              >
                <Trash2 className="h-3.5 w-3.5" /> Clear ({bbfObstacles.length})
              </button>
            </div>
          </div>

          <div className="space-y-2 rounded-xl border border-white/10 bg-slate-900/70 p-4 md:col-span-2">
            <div className="text-xs font-bold uppercase tracking-wider text-emerald-300">Level Code</div>
            <div className="flex flex-wrap gap-2">
              <input
                value={codeInput}
                onChange={(e) => setCodeInput(e.target.value)}
                placeholder="MB-..."
                className="min-w-[200px] flex-1 rounded-lg bg-slate-950 px-3 py-2 font-mono text-xs text-white outline-none ring-1 ring-white/15 focus:ring-emerald-400"
              />
              <button
                onClick={() => {
                  const code = exportLevelCode();
                  setCodeInput(code);
                  navigator.clipboard?.writeText(code).catch(() => {});
                  setToast('Level Code copied!');
                }}
                className="rounded-lg bg-emerald-500 px-3 py-2 text-xs font-bold text-slate-950 hover:bg-emerald-400"
              >
                Generate &amp; Copy
              </button>
              <button
                onClick={() => importLevelCode(codeInput)}
                className="rounded-lg bg-sky-500 px-3 py-2 text-xs font-bold text-slate-950 hover:bg-sky-400"
              >
                Load
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function EvolutionModal() {
  const show = useGameStore((s) => s.showEvolution);
  const setShow = useGameStore((s) => s.setShowEvolution);
  const tundraLevel = useGameStore((s) => s.tundraLevel);
  const bodyBlocks = useGameStore((s) => s.bodyBlocks);
  const attachBlockAt = useGameStore((s) => s.attachBlockAt);
  const isBearUnlocked = useGameStore((s) => s.isBearUnlocked);
  const selectedBear = useGameStore((s) => s.selectedBear);

  const openPoints = getOpenAttachmentPoints(bodyBlocks);
  const [selectedParentId, setSelectedParentId] = useState<string>('core');
  const [selectedDirKey, setSelectedDirKey] = useState<string>('back');
  const [chosenMat, setChosenMat] = useState<CubeMaterial>('wood');
  const [chosenBearId, setChosenBearId] = useState<string>(() => {
    const unlocked = CATALOG.bears.filter((b) => isBearUnlocked(b));
    const unused = unlocked.find((b) => !bodyBlocks.some((blk) => blk.bear.id === b.id));
    return (unused ?? unlocked[0] ?? selectedBear).id;
  });

  if (!show) return null;

  const activeParent = bodyBlocks.find((b) => b.id === selectedParentId) ?? bodyBlocks[0];
  const parentOpenDirs = getBlockFaceNeighbors(bodyBlocks, activeParent.id).filter((fn) => fn.canAttach);
  const chosenFace =
    parentOpenDirs.find((fn) => fn.direction.key === selectedDirKey) ??
    parentOpenDirs[0] ??
    (openPoints[0]
      ? {
          direction: openPoints[0].direction,
          coord: openPoints[0].coord,
          parentId: openPoints[0].parentId,
        }
      : null);

  const effectiveParentId: string =
    chosenFace && 'parentId' in chosenFace && typeof chosenFace.parentId === 'string'
      ? chosenFace.parentId
      : activeParent.id;
  const chosenBear = CATALOG.bears.find((b) => b.id === chosenBearId) ?? selectedBear;
  const effectiveMat: CubeMaterial =
    !chosenBear.isLegacy && LEGACY_ONLY_MATERIALS.includes(chosenMat) ? 'wood' : chosenMat;

  const previewBlocks = chosenFace
    ? [
        ...bodyBlocks,
        {
          id: 'preview-new',
          coord: chosenFace.coord,
          parentId: effectiveParentId,
          bear: chosenBear,
          material: effectiveMat,
        },
      ]
    : bodyBlocks;
  const nextSkel = analyzeSkeleton(previewBlocks);
  const previewRole = nextSkel.nodes.find((n) => n.block.id === 'preview-new')?.role ?? 'crest';
  const nextGait = getCubivoreGait(previewBlocks);
  const lvlCfg = getLevelConfig(tundraLevel);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="hud-glass flex max-h-[88vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border-amber-400/40 shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/10 bg-amber-500/10 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <Sparkles className="h-5 w-5 text-amber-300" />
            <div>
              <h2 className="font-display text-lg font-bold text-white">
                Body Evolution · {lvlCfg.name} ({bodyBlocks.length}/{MAX_BODY_BLOCKS})
              </h2>
            </div>
          </div>
          <button onClick={() => setShow(false)} className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-4 overflow-y-auto p-5">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <div className="text-xs font-bold uppercase tracking-wider text-slate-300">1. Anchor Block</div>
              <div className="flex flex-wrap gap-1.5">
                {bodyBlocks.map((blk, idx) => (
                  <button
                    key={blk.id}
                    onClick={() => setSelectedParentId(blk.id)}
                    className={`flex items-center gap-1.5 rounded-lg border px-2 py-1 text-xs transition ${
                      activeParent.id === blk.id
                        ? 'border-amber-400 bg-amber-400/20 font-bold text-amber-200'
                        : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
                    }`}
                  >
                    <img src={blk.bear.imageUrl} alt={blk.bear.name} className="h-4 w-4 rounded object-cover" />
                    <span>{blk.id === 'core' ? 'Core' : `#${idx + 1}`}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="text-xs font-bold uppercase tracking-wider text-slate-300">2. Open Face</div>
              {parentOpenDirs.length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {parentOpenDirs.map((fn) => {
                    const selected = chosenFace?.direction.key === fn.direction.key;
                    return (
                      <button
                        key={fn.direction.key}
                        onClick={() => setSelectedDirKey(fn.direction.key)}
                        className={`rounded-lg border px-2.5 py-1 text-xs font-bold transition ${
                          selected
                            ? 'border-emerald-400 bg-emerald-400 text-slate-950'
                            : 'border-sky-400/40 bg-sky-500/15 text-sky-200 hover:bg-sky-500/25'
                        }`}
                      >
                        + {fn.direction.label}
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="text-xs text-slate-400">Pick another anchor block.</div>
              )}
            </div>
          </div>

          <div className="space-y-2">
            <div className="text-xs font-bold uppercase tracking-wider text-slate-300">3. Unlocked Bear</div>
            <div className="grid max-h-44 grid-cols-3 gap-2 overflow-y-auto pr-1 sm:grid-cols-6">
              {CATALOG.bears.map((b) => {
                const unlocked = isBearUnlocked(b);
                const selected = chosenBear.id === b.id;
                return (
                  <button
                    key={b.id}
                    disabled={!unlocked}
                    onClick={() => setChosenBearId(b.id)}
                    className={`overflow-hidden rounded-lg border text-left transition ${
                      selected
                        ? 'border-amber-400 ring-2 ring-amber-400'
                        : unlocked
                        ? 'border-white/10 hover:border-white/30'
                        : 'cursor-not-allowed border-white/5 opacity-45'
                    }`}
                  >
                    <div className="relative aspect-square bg-slate-950">
                      <img src={b.imageUrl} alt={b.name} className={`h-full w-full object-cover ${unlocked ? '' : 'grayscale'}`} />
                      {!unlocked && (
                        <div className="absolute inset-0 flex items-center justify-center bg-slate-950/60">
                          <Lock className="h-4 w-4 text-amber-300" />
                        </div>
                      )}
                    </div>
                    <div className="truncate bg-slate-900/90 px-1.5 py-1 text-[9px] font-bold text-white">#{b.num}</div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2">
            <div className="text-xs font-bold uppercase tracking-wider text-slate-300">4. Border Material</div>
            <div className="flex flex-wrap gap-1.5">
              {MATERIALS_LIST.map((m) => {
                const locked = Boolean(m.legacy && !chosenBear.isLegacy && LEGACY_ONLY_MATERIALS.includes(m.id));
                return (
                  <button
                    key={m.id}
                    disabled={locked}
                    onClick={() => setChosenMat(m.id)}
                    className={`flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold ${
                      effectiveMat === m.id
                        ? 'bg-amber-400 text-slate-950'
                        : locked
                        ? 'cursor-not-allowed bg-white/5 text-slate-500'
                        : 'bg-white/10 text-slate-200 hover:bg-white/20'
                    }`}
                  >
                    {locked && <Lock className="h-3 w-3" />}
                    {m.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-400/30 bg-emerald-500/10 p-3.5">
            <div>
              <div className="flex items-center gap-2">
                <span className={`rounded px-1.5 py-0.5 text-[9px] font-bold ${ROLE_META[previewRole].badgeClass}`}>
                  {ROLE_META[previewRole].label}
                </span>
                <span className="font-display text-sm font-bold text-white">{nextGait.name}</span>
              </div>
              <div className="text-xs text-slate-300">{nextGait.description}</div>
            </div>
            <button
              disabled={!chosenFace || !isBearUnlocked(chosenBear) || bodyBlocks.length >= MAX_BODY_BLOCKS}
              onClick={() => {
                if (!chosenFace) return;
                attachBlockAt(chosenFace.coord, effectiveParentId, chosenBear, effectiveMat);
                setShow(false);
              }}
              className="rounded-xl bg-amber-400 px-5 py-2.5 text-xs font-black text-slate-950 shadow-lg hover:bg-amber-300 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Attach Bear
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
