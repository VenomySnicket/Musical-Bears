import { useState } from 'react';
import { Hammer, Lock, Music, Play, ShieldCheck, ShoppingBag, Sparkles, Trash2, X } from 'lucide-react';
import { CATALOG, useGameStore } from '../../lib/store';
import { audioEngine } from '../../lib/audio';
import { LEGACY_ONLY_MATERIALS, MERCH_ITEMS, type BodyArchetype, type BodyMaterial } from '../../types';

export function RosterModal() {
  const show = useGameStore((s) => s.showRoster);
  const setShow = useGameStore((s) => s.setShowRoster);
  const selectedBear = useGameStore((s) => s.selectedBear);
  const selectBear = useGameStore((s) => s.selectBear);
  const archetype = useGameStore((s) => s.archetype);
  const setArchetype = useGameStore((s) => s.setArchetype);
  const bodyMaterial = useGameStore((s) => s.bodyMaterial);
  const setBodyMaterial = useGameStore((s) => s.setBodyMaterial);
  const bearWidth = useGameStore((s) => s.bearWidth);
  const bearHeight = useGameStore((s) => s.bearHeight);
  const setBearScale = useGameStore((s) => s.setBearScale);
  const connectedWallet = useGameStore((s) => s.connectedWallet);
  const ownedShirleyIds = useGameStore((s) => s.ownedShirleyIds);
  const ownedLmoCount = useGameStore((s) => s.ownedLmoCount);
  const setOwnershipResult = useGameStore((s) => s.setOwnershipResult);
  const setToast = useGameStore((s) => s.setToast);

  const [walletInput, setWalletInput] = useState(connectedWallet || '');

  if (!show) return null;

  const verifyDemoWallet = (label: string, addr: string, bearFilter: (n: number) => boolean, shirleys: number, lmos: number) => {
    const matched = CATALOG.bears.filter((b) => bearFilter(b.num)).map((b) => b.id);
    const shIds = CATALOG.shirleys.slice(0, shirleys).map((s) => s.id);
    setOwnershipResult(addr, matched, shIds, lmos);
    setWalletInput(addr);
    const first = CATALOG.bears.find((b) => matched.includes(b.id));
    if (first) selectBear(first);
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

  const archetypes: Array<{ id: BodyArchetype; label: string }> = [
    { id: 'normal', label: 'Normal Bear' },
    { id: 'koala', label: 'Koala (Joke)' },
    { id: 'gummy', label: 'Gummy' },
    { id: 'teddy', label: 'Teddy' },
    { id: 'villain', label: 'Anime Villain' },
  ];

  const materials: Array<{ id: BodyMaterial; label: string; legacy?: boolean }> = [
    { id: 'auto', label: 'Auto (Art Match)' },
    { id: 'fur', label: 'Fur' },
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

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <div className="hud-glass flex max-h-[88vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
          <div>
            <h2 className="font-display text-xl font-bold text-white">Bear Locker &amp; Web3 Ownership</h2>
            <p className="text-xs text-slate-300">
              Live OpenSea catalog · Full bear image mapped on all 4 head sides · Legacy unlocks Gold, Silver &amp; Gemstone
            </p>
          </div>
          <button onClick={() => setShow(false)} className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10 hover:text-white">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="grid flex-1 gap-4 overflow-y-auto p-5 md:grid-cols-[1.2fr_1fr]">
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

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {CATALOG.bears.map((b) => {
                const active = selectedBear.id === b.id;
                return (
                  <button
                    key={b.id}
                    onClick={() => selectBear(b)}
                    className={`group overflow-hidden rounded-xl border text-left transition ${
                      active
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
                      </div>
                    </div>
                    <div className="p-2">
                      <div className="truncate text-[11px] font-bold text-white">{b.name}</div>
                      <div className="mt-0.5 flex flex-wrap gap-1 text-[10px] text-slate-400">
                        {b.hasHat && <span>Hat</span>}
                        {b.hasGlasses && <span>Glasses</span>}
                        {b.hasGoatee && <span>Goatee</span>}
                        {!b.hasHat && !b.hasGlasses && !b.hasGoatee && <span>{b.traits.length} traits</span>}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right: Body Archetype, Material Tier & Proportions */}
          <div className="space-y-4">
            <div className="rounded-xl border border-white/10 bg-slate-900/70 p-4">
              <div className="flex items-center gap-3">
                <img src={selectedBear.imageUrl} alt={selectedBear.name} className="h-14 w-14 rounded-lg object-cover ring-1 ring-white/20" />
                <div className="min-w-0">
                  <div className="truncate font-display text-sm font-bold text-white">{selectedBear.name}</div>
                  <div className="text-[11px] text-slate-300">
                    {selectedBear.isLegacy ? 'Legacy Bear — All special bodies unlocked!' : 'Regular Bear — Standard & Elemental bodies'}
                  </div>
                  <div className="mt-1 text-[10px] text-sky-300">
                    {selectedBear.isAnimated
                      ? 'Animated: Emits special glow (skips 3D pop-outs)'
                      : `3D Traits: ${[selectedBear.hasHat && 'Hat', selectedBear.hasGlasses && 'Glasses', selectedBear.hasGoatee && 'Goatee'].filter(Boolean).join(', ') || 'None'}`}
                  </div>
                </div>
              </div>
            </div>

            <div className="space-y-2 rounded-xl border border-white/10 bg-slate-900/70 p-4">
              <div className="text-xs font-bold uppercase tracking-wider text-slate-300">Bear Body Archetype</div>
              <div className="flex flex-wrap gap-1.5">
                {archetypes.map((a) => (
                  <button
                    key={a.id}
                    onClick={() => setArchetype(a.id)}
                    className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold ${
                      archetype === a.id ? 'bg-sky-500 text-slate-950' : 'bg-white/10 text-slate-200 hover:bg-white/20'
                    }`}
                  >
                    {a.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2 rounded-xl border border-white/10 bg-slate-900/70 p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-300">Body Material</span>
                <span className="flex items-center gap-1 text-[10px] font-semibold text-amber-300">
                  <Sparkles className="h-3 w-3" /> Legacy = Gold/Silver/Gemstone
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {materials.map((m) => {
                  const locked = Boolean(m.legacy && !selectedBear.isLegacy && LEGACY_ONLY_MATERIALS.includes(m.id));
                  return (
                    <button
                      key={m.id}
                      onClick={() => setBodyMaterial(m.id)}
                      className={`flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold ${
                        bodyMaterial === m.id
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

            <div className="space-y-3 rounded-xl border border-white/10 bg-slate-900/70 p-4">
              <div className="text-xs font-bold uppercase tracking-wider text-slate-300">Bear Proportions (Yogi &amp; Little One)</div>
              <label className="block text-xs text-slate-300">
                Width: <span className="font-mono text-sky-300">{bearWidth.toFixed(2)}x</span>
                <input
                  type="range"
                  min={0.7}
                  max={1.5}
                  step={0.05}
                  value={bearWidth}
                  onChange={(e) => setBearScale(Number(e.target.value), bearHeight)}
                  className="mt-1 w-full accent-sky-400"
                />
              </label>
              <label className="block text-xs text-slate-300">
                Height: <span className="font-mono text-sky-300">{bearHeight.toFixed(2)}x</span>
                <input
                  type="range"
                  min={0.7}
                  max={1.5}
                  step={0.05}
                  value={bearHeight}
                  onChange={(e) => setBearScale(bearWidth, Number(e.target.value))}
                  className="mt-1 w-full accent-amber-400"
                />
              </label>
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
  const useWheelchair = useGameStore((s) => s.useWheelchair);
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
                Parent-ready Wish-Crate · Featuring {selectedBear.name} {useWheelchair ? '(Wheelchair Wrap Ready)' : ''}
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
                Design custom Tundra worlds &amp; Battle Bear Flag maps (fixed 44×26 regulation size) and share MB- codes!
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
                  setToast('Judge Phillip Boss respawned on the North Ridge!');
                }}
                className="rounded-lg bg-amber-500/20 px-2.5 py-1.5 text-xs font-bold text-amber-300 hover:bg-amber-500/30"
              >
                Respawn Boss
              </button>
            </div>
          </div>

          {/* Battle Bear Flag Field Studio */}
          <div className="space-y-3 rounded-xl border border-white/10 bg-slate-900/70 p-4">
            <div className="text-xs font-bold uppercase tracking-wider text-amber-300">Battle Bear Flag Theme (44×26 Fixed)</div>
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
                      x: Math.round((Math.random() - 0.5) * 28),
                      z: Math.round((Math.random() - 0.5) * 16),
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
