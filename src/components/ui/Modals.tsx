import { useState } from 'react';
import { Hammer, Lock, Music, Play, Plus, ShieldCheck, ShoppingBag, Sparkles, Trash2, X } from 'lucide-react';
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
  { id: 'auto', label: 'Auto (Art Match)' },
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
  const connectedWallet = useGameStore((s) => s.connectedWallet);
  const ownedShirleyIds = useGameStore((s) => s.ownedShirleyIds);
  const ownedLmoCount = useGameStore((s) => s.ownedLmoCount);
  const setOwnershipResult = useGameStore((s) => s.setOwnershipResult);
  const setToast = useGameStore((s) => s.setToast);

  const [walletInput, setWalletInput] = useState(connectedWallet || '');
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

  const pickNextUnusedBear = () => {
    const usedIds = new Set(bodyBlocks.map((b) => b.bear.id));
    return CATALOG.bears.find((b) => !usedIds.has(b.id)) ?? CATALOG.bears[bodyBlocks.length % CATALOG.bears.length];
  };

  const verifyDemoWallet = (label: string, addr: string, bearFilter: (n: number) => boolean, shirleys: number, lmos: number) => {
    const matched = CATALOG.bears.filter((b) => bearFilter(b.num)).map((b) => b.id);
    const shIds = CATALOG.shirleys.slice(0, shirleys).map((s) => s.id);
    setOwnershipResult(addr, matched, shIds, lmos);
    setWalletInput(addr);
    const first = CATALOG.bears.find((b) => matched.includes(b.id));
    if (first) setBodyBlockBear('core', first);
    setToast(`${label} verified: ${matched.length} Bears, ${shIds.length} Shirleys, ${lmos} LMO tokens!`);
  };

  const handleCheckAddress = () => {
    const addr = walletInput.trim().toLowerCase();
    if (!addr.startsWith('0x') || addr.length < 10) {
      setToast('Enter a valid Ethereum address (0x...) or click a Keeper preset.');
      return;
    }
    if (addr.includes('2eac')) {
      verifyDemoWallet('Widowpain', addr, (n) => [13, 17, 18, 105, 111, 117, 118].includes(n), 3, 2);
    } else if (addr.includes('6d54')) {
      verifyDemoWallet('Dread Frostbite', addr, (n) => [1, 29, 34, 74, 95, 96].includes(n), 2, 5);
    } else {
      setOwnershipResult(addr, [CATALOG.bears[0].id], [], 0);
      setToast('Read-only wallet linked! Live OpenSea balance sync connects via backend proxy on deploy.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="hud-glass flex max-h-[90vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
          <div>
            <h2 className="font-display text-xl font-bold text-white">
              Bear Locker &amp; Freeform 9-Block Skeleton Builder
            </h2>
            <p className="text-xs text-slate-300">
              Build ANY connected 3D shape up to {MAX_BODY_BLOCKS} Bear Blocks · Each block animates independently in the skeleton!
            </p>
          </div>
          <button onClick={() => setShow(false)} className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10 hover:text-white">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="grid flex-1 gap-4 overflow-y-auto p-5 lg:grid-cols-[1.1fr_1.05fr]">
          {/* Left: Real OpenSea Bears Grid */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2 rounded-xl border border-white/10 bg-slate-900/70 p-3">
              <ShieldCheck className="h-4 w-4 text-sky-400" />
              <input
                value={walletInput}
                onChange={(e) => setWalletInput(e.target.value)}
                placeholder="Check Ethereum wallet (0x...)"
                className="min-w-[180px] flex-1 rounded-lg bg-slate-950 px-3 py-1.5 text-xs text-white outline-none ring-1 ring-white/15 focus:ring-sky-400"
              />
              <button
                onClick={handleCheckAddress}
                className="rounded-lg bg-sky-500 px-3 py-1.5 text-xs font-bold text-slate-950 hover:bg-sky-400"
              >
                Verify
              </button>
              <div className="flex w-full flex-wrap gap-1.5 pt-1 text-[11px]">
                <span className="text-slate-400">Try Keeper:</span>
                <button
                  onClick={() => verifyDemoWallet('Widowpain', '0x2eac...a50c', (n) => [13, 17, 18, 105, 111, 117, 118].includes(n), 3, 2)}
                  className="rounded-md bg-amber-500/20 px-2 py-0.5 font-semibold text-amber-300 hover:bg-amber-500/30"
                >
                  Widowpain (Legacy #118)
                </button>
                <button
                  onClick={() => verifyDemoWallet('Dread Frostbite', '0x6d54...7234', (n) => [1, 29, 34, 74, 95, 96].includes(n), 2, 5)}
                  className="rounded-md bg-emerald-500/20 px-2 py-0.5 font-semibold text-emerald-300 hover:bg-emerald-500/30"
                >
                  Dread Frostbite (#1 &amp; #29)
                </button>
              </div>
              {connectedWallet && (
                <div className="w-full text-[11px] text-sky-300">
                  Verified perks: {ownedShirleyIds.length} Shirley(s) · {ownedLmoCount} LMO Ownership token(s)
                </div>
              )}
            </div>

            <div className="flex items-center justify-between px-1 text-[11px] text-slate-300">
              <span>
                Click any bear to assign to selected block:{' '}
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
                const isAssignedHere = activeBlock?.bear.id === b.id;
                const usedCount = bodyBlocks.filter((blk) => blk.bear.id === b.id).length;
                return (
                  <button
                    key={b.id}
                    onClick={() => setBodyBlockBear(activeBlockId, b)}
                    className={`group overflow-hidden rounded-xl border text-left transition ${
                      isAssignedHere
                        ? 'border-sky-400 bg-sky-500/15 ring-1 ring-sky-400'
                        : 'border-white/10 bg-slate-900/60 hover:border-white/30'
                    }`}
                  >
                    <div className="relative aspect-square w-full overflow-hidden bg-slate-950">
                      <img src={b.imageUrl} alt={b.name} className="h-full w-full object-cover transition group-hover:scale-105" />
                      <div className="absolute left-1.5 top-1.5 flex flex-wrap gap-1">
                        {b.isLegacy && (
                          <span className="rounded bg-amber-400 px-1.5 py-0.5 text-[10px] font-black text-slate-950">LEGACY</span>
                        )}
                        {b.isAnimated && (
                          <span className="rounded bg-fuchsia-500 px-1.5 py-0.5 text-[10px] font-black text-white">ANIM</span>
                        )}
                        {usedCount > 0 && (
                          <span className="rounded bg-sky-400 px-1.5 py-0.5 text-[10px] font-black uppercase text-slate-950">
                            IN BODY{usedCount > 1 ? ` ×${usedCount}` : ''}
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="p-2">
                      <div className="truncate text-[11px] font-bold text-white">{b.name}</div>
                      <div className="mt-0.5 flex flex-wrap gap-1 text-[10px] text-slate-400">
                        <span>{b.traits.length} traits</span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right: Freeform 9-Block Skeleton Controls, Blueprints, Face Grafting & PBR Material */}
          <div className="space-y-3">
            {/* Active Cubivore Gait & Skeleton Stats */}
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

            {/* One-Click Freeform Shape Blueprints */}
            <div className="space-y-2 rounded-xl border border-white/10 bg-slate-900/70 p-3">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-300">
                Instant Articulated Shape Blueprints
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

            {/* 6-Direction Freeform Face Grafting for Selected Block */}
            <div className="space-y-2 rounded-xl border border-sky-400/25 bg-sky-500/10 p-3">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-sky-200">
                  Attach Next Block to Selected Face ({activeBlock?.coord.join(', ')})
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
                        title={`Select neighbor at (${fn.coord.join(',')})`}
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

            {/* Attached Skeleton Blocks List (up to 9) */}
            <div className="space-y-2 rounded-xl border border-white/10 bg-slate-900/70 p-3">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-300">
                Skeleton Tree ({bodyBlocks.length}/{MAX_BODY_BLOCKS} Attached)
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
                      title={`${roleInfo.label}: ${roleInfo.motionHint}`}
                      className={`flex items-center justify-between gap-1.5 rounded-lg border p-1.5 transition ${
                        selected
                          ? 'border-amber-400 bg-amber-400/15'
                          : 'border-white/15 bg-slate-950/60 hover:border-white/30'
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-1.5">
                        <img src={blk.bear.imageUrl} alt={blk.bear.name} className="h-7 w-7 rounded object-cover ring-1 ring-white/25" />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1">
                            <span className={`rounded px-1 text-[9px] font-bold ${roleInfo.badgeClass}`}>
                              {roleInfo.label}
                            </span>
                          </div>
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
                          title={removable ? 'Detach block' : 'Bridges outer limbs — detach outer blocks first'}
                        >
                          <X className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Per-Block Cube Border Material */}
            <div className="space-y-2 rounded-xl border border-white/10 bg-slate-900/70 p-3">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-300">
                  Selected Block Border Material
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

  if (!show) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <div className="hud-glass w-full max-w-2xl overflow-hidden rounded-2xl shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
          <div className="flex items-center gap-2">
            <Music className="h-5 w-5 text-sky-400" />
            <h2 className="font-display text-lg font-bold text-white">Musical Bears Jukebox &amp; Pilot Musical</h2>
          </div>
          <button onClick={() => setShow(false)} className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="space-y-4 p-5">
          <a
            href="https://www.youtube.com/watch?v=C3a5XBw_uLM"
            target="_blank"
            rel="noreferrer"
            className="flex items-center justify-between rounded-xl border border-amber-400/30 bg-amber-500/15 px-4 py-3 text-sm font-bold text-amber-200 hover:bg-amber-500/25"
          >
            <span>Watch the Official Musical Bears Pilot Musical on YouTube</span>
            <Play className="h-4 w-4 fill-current" />
          </a>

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
                  {z.collected ? 'Replay Full' : 'Preview Motif'}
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
              <h2 className="font-display text-lg font-bold text-white">Bear Market — Press Your Bear to Merch</h2>
              <p className="text-[11px] text-slate-300">
                Parent-ready Wish-Crate · Featuring {selectedBear.name}
              </p>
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

  const [codeInput, setCodeInput] = useState('');

  if (!show) return null;

  const biomes = [
    { id: 'aurora' as const, label: 'Arctic Aurora' },
    { id: 'sepia' as const, label: 'Sepia Courthouse' },
    { id: 'swamp' as const, label: 'Swamp Lagoon' },
    { id: 'afterparty' as const, label: 'Afterparty Neon' },
  ];

  const themes = [
    { id: 'turf' as const, label: 'Championship Turf' },
    { id: 'ice' as const, label: 'Tundra Ice' },
    { id: 'clay' as const, label: 'Sunset Clay' },
    { id: 'neon' as const, label: 'Neon Club' },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <div className="hud-glass flex max-h-[88vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
          <div className="flex items-center gap-2">
            <Hammer className="h-5 w-5 text-amber-300" />
            <div>
              <h2 className="font-display text-lg font-bold text-white">Cave &amp; Field Builder Studio</h2>
              <p className="text-[11px] text-slate-300">
                Design custom Tundra worlds &amp; Battle Bear Flag maps (official 100×100 yd field) and share MB- codes!
              </p>
            </div>
          </div>
          <button onClick={() => setShow(false)} className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="grid gap-4 overflow-y-auto p-5 md:grid-cols-2">
          {/* Puzzle Tundra Builder */}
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
                    x: Math.round((Math.random() - 0.5) * 34),
                    z: Math.round((Math.random() - 0.5) * 32 - 4),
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
                    x: Math.round((Math.random() - 0.5) * 38),
                    z: Math.round((Math.random() - 0.5) * 32 - 4),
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
                  setToast('Phillip, the Bear Boss respawned on the North Ridge!');
                }}
                className="rounded-lg bg-amber-500/20 px-2.5 py-1.5 text-xs font-bold text-amber-300 hover:bg-amber-500/30"
              >
                Respawn Boss
              </button>
            </div>
          </div>

          {/* Battle Bear Flag Field Studio */}
          <div className="space-y-3 rounded-xl border border-white/10 bg-slate-900/70 p-4">
            <div className="text-xs font-bold uppercase tracking-wider text-amber-300">Battle Bear Flag Theme (100×100 yd)</div>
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
                      x: Math.round((Math.random() - 0.5) * 164),
                      z: Math.round((Math.random() - 0.5) * 164),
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

          {/* Shareable Level Code */}
          <div className="space-y-2 rounded-xl border border-white/10 bg-slate-900/70 p-4 md:col-span-2">
            <div className="text-xs font-bold uppercase tracking-wider text-emerald-300">Shareable Level Code (MB-...)</div>
            <div className="flex flex-wrap gap-2">
              <input
                value={codeInput}
                onChange={(e) => setCodeInput(e.target.value)}
                placeholder="Paste MB-... code to load, or click Generate"
                className="min-w-[200px] flex-1 rounded-lg bg-slate-950 px-3 py-2 font-mono text-xs text-white outline-none ring-1 ring-white/15 focus:ring-emerald-400"
              />
              <button
                onClick={() => {
                  const code = exportLevelCode();
                  setCodeInput(code);
                  navigator.clipboard?.writeText(code).catch(() => {});
                  setToast('Level Code generated & copied!');
                }}
                className="rounded-lg bg-emerald-500 px-3 py-2 text-xs font-bold text-slate-950 hover:bg-emerald-400"
              >
                Generate &amp; Copy
              </button>
              <button
                onClick={() => importLevelCode(codeInput)}
                className="rounded-lg bg-sky-500 px-3 py-2 text-xs font-bold text-slate-950 hover:bg-sky-400"
              >
                Load Code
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

  const openPoints = getOpenAttachmentPoints(bodyBlocks);
  const [selectedParentId, setSelectedParentId] = useState<string>('core');
  const [selectedDirKey, setSelectedDirKey] = useState<string>('back');
  const [chosenMat, setChosenMat] = useState<CubeMaterial>('wood');
  const [chosenBearId, setChosenBearId] = useState<string>(() => {
    const unused = CATALOG.bears.find((b) => !bodyBlocks.some((blk) => blk.bear.id === b.id));
    return (unused ?? CATALOG.bears[0]).id;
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
  const chosenBear = CATALOG.bears.find((b) => b.id === chosenBearId) ?? CATALOG.bears[0];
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
                Cubivore Evolution · {lvlCfg.name} ({bodyBlocks.length}/{MAX_BODY_BLOCKS})
              </h2>
              <p className="text-xs text-amber-200/90">
                Attach Bear #{Math.min(MAX_BODY_BLOCKS, bodyBlocks.length + 1)} to any open face on your 3D skeleton!
              </p>
            </div>
          </div>
          <button onClick={() => setShow(false)} className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-4 overflow-y-auto p-5">
          {/* 1. Anchor Block + Open Face Picker */}
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <div className="text-xs font-bold uppercase tracking-wider text-slate-300">1. Grow From Block</div>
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
                    <span className="font-mono text-[9px] text-slate-400">({blk.coord.join(',')})</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="text-xs font-bold uppercase tracking-wider text-slate-300">2. Choose Open Face</div>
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
                        + {fn.direction.label} ({fn.coord.join(',')})
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="text-xs text-slate-400">All 6 faces on this block are occupied — pick another block.</div>
              )}
            </div>
          </div>

          {/* 3. Bear Picker */}
          <div className="space-y-2">
            <div className="text-xs font-bold uppercase tracking-wider text-slate-300">3. Pick a New Bear Cube</div>
            <div className="grid max-h-44 grid-cols-3 gap-2 overflow-y-auto pr-1 sm:grid-cols-6">
              {CATALOG.bears.map((b) => {
                const selected = chosenBear.id === b.id;
                return (
                  <button
                    key={b.id}
                    onClick={() => setChosenBearId(b.id)}
                    className={`overflow-hidden rounded-lg border text-left transition ${
                      selected ? 'border-amber-400 ring-2 ring-amber-400' : 'border-white/10 hover:border-white/30'
                    }`}
                  >
                    <div className="relative aspect-square bg-slate-950">
                      <img src={b.imageUrl} alt={b.name} className="h-full w-full object-cover" />
                      {b.isLegacy && (
                        <span className="absolute left-1 top-1 rounded bg-amber-400 px-1 text-[8px] font-black text-slate-950">
                          LEG
                        </span>
                      )}
                    </div>
                    <div className="truncate bg-slate-900/90 px-1.5 py-1 text-[9px] font-bold text-white">#{b.num}</div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 4. Border Material Picker */}
          <div className="space-y-2">
            <div className="text-xs font-bold uppercase tracking-wider text-slate-300">4. Choose Border Material</div>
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

          {/* Evolution Preview */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-400/30 bg-emerald-500/10 p-3.5">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-300">New Articulated Gait</span>
                <span className={`rounded px-1.5 py-0.5 text-[9px] font-bold ${ROLE_META[previewRole].badgeClass}`}>
                  New Joint: {ROLE_META[previewRole].label}
                </span>
              </div>
              <div className="font-display text-sm font-bold text-white">{nextGait.name}</div>
              <div className="text-xs text-slate-300">{nextGait.description}</div>
            </div>
            <button
              disabled={!chosenFace || bodyBlocks.length >= MAX_BODY_BLOCKS}
              onClick={() => {
                if (!chosenFace) return;
                attachBlockAt(chosenFace.coord, effectiveParentId, chosenBear, effectiveMat);
                setShow(false);
              }}
              className="rounded-xl bg-amber-400 px-5 py-2.5 text-xs font-black text-slate-950 shadow-lg hover:bg-amber-300 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Attach Bear &amp; Evolve!
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
