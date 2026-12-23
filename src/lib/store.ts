import { create } from 'zustand';
import catalogData from '../data/liveCatalog.json';
import type {
  BbfFormat,
  BbfObstacle,
  BbfRole,
  BbfTeamId,
  BearPalette,
  BodyArchetype,
  BodyMaterial,
  CatalogItem,
  GameMode,
  SongZone,
} from '../types';
import { LEGACY_ONLY_MATERIALS } from '../types';

export const CATALOG = {
  bears: catalogData.bears as CatalogItem[],
  shirleys: catalogData.shirleys as CatalogItem[],
  lmoTokens: catalogData.lmoTokens as CatalogItem[],
  contracts: catalogData.contracts,
  slugs: catalogData.slugs,
};

const INITIAL_ZONES: SongZone[] = [
  {
    id: 'puzzle-tundra-theme',
    title: 'Awakening on the Puzzle Tundra',
    bearRef: '#1 • Here First Bear',
    bpm: 96,
    genre: 'Pilot Musical Theme',
    color: '#38bdf8',
    position: [-14, 0, -6],
    radius: 13,
    notes: ['C4', 'E4', 'G4', 'A4', 'G4', 'E4', 'D4', 'E4'],
    collected: false,
    shardCount: 0,
    totalShards: 3,
  },
  {
    id: 'phillip-courtroom',
    title: 'Phillip, the Bear (Courtroom Wiz)',
    bearRef: '#18 • Phillip, the Bear',
    bpm: 112,
    genre: 'Sepia Groove / Musical',
    color: '#f59e0b',
    position: [13, 0, -4],
    radius: 13,
    notes: ['D4', 'F4', 'A4', 'C5', 'A4', 'F4', 'G4', 'A4'],
    collected: false,
    shardCount: 0,
    totalShards: 3,
  },
  {
    id: 'froggy-swamp',
    title: 'Froggy Bear Bounce',
    bearRef: '#7 • Froggy Bear',
    bpm: 108,
    genre: 'Hip-Hop / Swamp Groove',
    color: '#22c55e',
    position: [0, 0, -24],
    radius: 14,
    notes: ['E4', 'G4', 'B4', 'D5', 'B4', 'A4', 'G4', 'E4'],
    collected: false,
    shardCount: 0,
    totalShards: 3,
  },
];

// Pick default bear: prefer #18 Phillip or #1 Here First or first legacy bear
const defaultBear =
  CATALOG.bears.find((b) => b.num === 18) ||
  CATALOG.bears.find((b) => b.isLegacy) ||
  CATALOG.bears[0];

export interface ColorSplatter {
  id: number;
  x: number;
  z: number;
  color: string;
  radius: number;
  createdAt: number;
}

interface GameState {
  mode: GameMode;
  setMode: (mode: GameMode) => void;

  // Selected bear & customization
  selectedBear: CatalogItem;
  selectBear: (bear: CatalogItem) => void;
  palette: BearPalette;
  setPalette: (palette: BearPalette) => void;

  archetype: BodyArchetype;
  setArchetype: (a: BodyArchetype) => void;
  bodyMaterial: BodyMaterial;
  setBodyMaterial: (m: BodyMaterial) => void;
  bearWidth: number;
  bearHeight: number;
  setBearScale: (w: number, h: number) => void;

  // Battle Bear Flag wheelchair tactical option
  useWheelchair: boolean;
  setUseWheelchair: (v: boolean) => void;
  bbfRanked: boolean;
  setBbfRanked: (v: boolean) => void;
  bbfObstacles: BbfObstacle[];
  addBbfObstacle: (obs: Omit<BbfObstacle, 'id'>) => void;
  clearBbfObstacles: () => void;

  // Ownership / wallet status (read-only Ethereum address check)
  connectedWallet: string;
  ownedBearIds: string[];
  ownedShirleyIds: string[];
  ownedLmoCount: number;
  setOwnershipResult: (wallet: string, bearIds: string[], shirleyIds: string[], lmoCount: number) => void;
  clearOwnership: () => void;

  // Audio & Music Shards
  audioUnlocked: boolean;
  setAudioUnlocked: (v: boolean) => void;
  muted: boolean;
  setMuted: (v: boolean) => void;
  activeZoneId: string | null;
  setActiveZoneId: (id: string | null) => void;
  zones: SongZone[];
  collectShard: (zoneId: string) => void;
  unlockedSongs: string[];
  echoSequence: number[];
  echoProgress: number;
  gateUnlocked: boolean;
  pressEchoPillar: (index: number) => 'wrong' | 'hit' | 'unlocked';

  // Tundra gameplay
  lmoPickupsCollected: number;
  collectLmoPickup: (widthDelta: number, heightDelta: number) => void;
  shirleysBonked: number;
  bonkShirley: () => void;
  toast: string | null;
  setToast: (msg: string | null) => void;

  // Reactive paint splatters
  splatters: ColorSplatter[];
  addSplatter: (x: number, z: number, color: string, radius?: number) => void;

  // BBF 4-Team Official Rules (The Paw: A+B vs The Claw: C+D)
  bbfScore: [number, number, number, number];
  scoreBbf: (team: BbfTeamId, pts: number) => void;
  resetBbf: () => void;
  bbfFormat: BbfFormat;
  setBbfFormat: (f: BbfFormat) => void;
  bbfPlayerRole: BbfRole;
  setBbfPlayerRole: (r: BbfRole) => void;
  bbfAllianceUnion: null | 'The Paw' | 'The Claw';
  setBbfAllianceUnion: (a: null | 'The Paw' | 'The Claw') => void;
  bbfWinner: null | BbfTeamId;
  setBbfWinner: (t: null | BbfTeamId) => void;
  wheelchairSurging: boolean;
  setWheelchairSurging: (v: boolean) => void;
  bbfTheme: 'turf' | 'ice' | 'clay' | 'neon';
  setBbfTheme: (t: 'turf' | 'ice' | 'clay' | 'neon') => void;

  // Puzzle Tundra Biome, Boss Battle & Level Builder
  tundraBiome: 'aurora' | 'sepia' | 'swamp' | 'afterparty';
  setTundraBiome: (b: 'aurora' | 'sepia' | 'swamp' | 'afterparty') => void;
  bossHp: number;
  bossMaxHp: number;
  bossDefeated: boolean;
  hitBoss: () => void;
  resetBoss: () => void;
  customProps: Array<{ id: string; kind: 'crystal' | 'tree'; x: number; z: number; color: string }>;
  addCustomProp: (prop: { kind: 'crystal' | 'tree'; x: number; z: number; color: string }) => void;
  clearCustomProps: () => void;
  exportLevelCode: () => string;
  importLevelCode: (code: string) => boolean;

  // Modals
  showRoster: boolean;
  setShowRoster: (v: boolean) => void;
  showMerch: boolean;
  setShowMerch: (v: boolean) => void;
  showJukebox: boolean;
  setShowJukebox: (v: boolean) => void;
  showBuilder: boolean;
  setShowBuilder: (v: boolean) => void;
}

let splatterSeq = 1;
let toastTimer: number | null = null;

export const useGameStore = create<GameState>((set, get) => ({
  mode: 'tundra',
  setMode: (mode) => set({ mode }),

  selectedBear: defaultBear,
  selectBear: (bear) => {
    const currentMat = get().bodyMaterial;
    const resetMat = !bear.isLegacy && LEGACY_ONLY_MATERIALS.includes(currentMat) ? 'auto' : currentMat;
    set({ selectedBear: bear, bodyMaterial: resetMat });
  },
  palette: { primary: '#64748b', secondary: '#cbd5e1', accent: '#38bdf8', glow: '#f59e0b' },
  setPalette: (palette) => set({ palette }),

  archetype: 'normal',
  setArchetype: (archetype) => set({ archetype }),
  bodyMaterial: 'auto',
  setBodyMaterial: (bodyMaterial) => {
    const bear = get().selectedBear;
    if (!bear.isLegacy && LEGACY_ONLY_MATERIALS.includes(bodyMaterial)) {
      get().setToast('Gold, Silver, Gemstone, Nebula & Watercolor are reserved for Legacy bears!');
      return;
    }
    set({ bodyMaterial });
  },
  bearWidth: 1.0,
  bearHeight: 1.0,
  setBearScale: (bearWidth, bearHeight) =>
    set({
      bearWidth: Math.max(0.68, Math.min(1.55, bearWidth)),
      bearHeight: Math.max(0.68, Math.min(1.55, bearHeight)),
    }),

  useWheelchair: false,
  setUseWheelchair: (useWheelchair) => set({ useWheelchair }),
  bbfRanked: true,
  setBbfRanked: (bbfRanked) => set({ bbfRanked }),
  bbfObstacles: [
    { id: 'obs-1', kind: 'pillar', x: -8, z: 5, color: '#38bdf8' },
    { id: 'obs-2', kind: 'bounce', x: 8, z: -5, color: '#22c55e' },
    { id: 'obs-3', kind: 'wall', x: -11, z: -8, color: '#f59e0b' },
  ],
  addBbfObstacle: (obs) =>
    set((s) => ({
      bbfObstacles: [...s.bbfObstacles, { ...obs, id: `obs-${Date.now()}-${Math.random().toString(36).slice(2, 6)}` }],
    })),
  clearBbfObstacles: () => set({ bbfObstacles: [] }),

  connectedWallet: '',
  ownedBearIds: [],
  ownedShirleyIds: [],
  ownedLmoCount: 0,
  setOwnershipResult: (connectedWallet, ownedBearIds, ownedShirleyIds, ownedLmoCount) =>
    set({ connectedWallet, ownedBearIds, ownedShirleyIds, ownedLmoCount }),
  clearOwnership: () =>
    set({ connectedWallet: '', ownedBearIds: [], ownedShirleyIds: [], ownedLmoCount: 0 }),

  audioUnlocked: false,
  setAudioUnlocked: (audioUnlocked) => set({ audioUnlocked }),
  muted: false,
  setMuted: (muted) => set({ muted }),
  activeZoneId: null,
  setActiveZoneId: (activeZoneId) => set({ activeZoneId }),
  zones: INITIAL_ZONES,
  collectShard: (zoneId) =>
    set((s) => {
      const zones = s.zones.map((z) => {
        if (z.id !== zoneId) return z;
        const nextCount = Math.min(z.totalShards, z.shardCount + 1);
        const collected = nextCount >= z.totalShards;
        return { ...z, shardCount: nextCount, collected };
      });
      const updated = zones.find((z) => z.id === zoneId);
      const unlockedSongs =
        updated?.collected && !s.unlockedSongs.includes(zoneId)
          ? [...s.unlockedSongs, zoneId]
          : s.unlockedSongs;
      if (updated?.collected && !s.unlockedSongs.includes(zoneId)) {
        get().setToast(`Unlocked Song: ${updated.title}! Open Jukebox to replay.`);
      }
      return { zones, unlockedSongs };
    }),
  unlockedSongs: [],
  echoSequence: [0, 2, 1],
  echoProgress: 0,
  gateUnlocked: false,
  pressEchoPillar: (index) => {
    const { echoSequence, echoProgress, gateUnlocked } = get();
    if (gateUnlocked) return 'unlocked';
    if (echoSequence[echoProgress] === index) {
      const next = echoProgress + 1;
      if (next >= echoSequence.length) {
        set({ echoProgress: next, gateUnlocked: true });
        get().setToast('Echo Lock solved! Aurora Gate is open!');
        return 'unlocked';
      }
      set({ echoProgress: next });
      return 'hit';
    }
    set({ echoProgress: 0 });
    return 'wrong';
  },

  lmoPickupsCollected: 0,
  collectLmoPickup: (widthDelta, heightDelta) => {
    const s = get();
    s.setBearScale(s.bearWidth + widthDelta, s.bearHeight + heightDelta);
    set({ lmoPickupsCollected: s.lmoPickupsCollected + 1 });
    s.setToast('LMO Ownership Find! Bear proportions morphed!');
  },
  shirleysBonked: 0,
  bonkShirley: () => {
    const owned = get().ownedShirleyIds.length > 0;
    set((s) => ({ shirleysBonked: s.shirleysBonked + 1 }));
    get().setToast(
      owned
        ? 'Bonked a Shirley! (Wait... you OWN Shirleys—she laughed and tossed confetti!)'
        : 'Bonked a Shirley! She yelled "SHIRLEY, THOUGH?!" and bounced away!'
    );
  },

  toast: null,
  setToast: (msg) => {
    if (toastTimer !== null) window.clearTimeout(toastTimer);
    set({ toast: msg });
    if (msg) {
      toastTimer = window.setTimeout(() => set({ toast: null }), 3400);
    }
  },

  splatters: [],
  addSplatter: (x, z, color, radius = 0.85) =>
    set((s) => {
      const now = performance.now();
      const next = [...s.splatters.filter((p) => now - p.createdAt < 7500), { id: splatterSeq++, x, z, color, radius, createdAt: now }];
      return { splatters: next.slice(-54) };
    }),

  bbfScore: [0, 0, 0, 0],
  scoreBbf: (team, pts) =>
    set((s) => {
      const next: [number, number, number, number] = [...s.bbfScore] as [number, number, number, number];
      next[team] += pts;
      return { bbfScore: next };
    }),
  resetBbf: () =>
    set({
      bbfScore: [0, 0, 0, 0],
      bbfAllianceUnion: null,
      bbfWinner: null,
    }),
  bbfFormat: 'traditional',
  setBbfFormat: (bbfFormat) => set({ bbfFormat }),
  bbfPlayerRole: 'flag',
  setBbfPlayerRole: (bbfPlayerRole) => set({ bbfPlayerRole }),
  bbfAllianceUnion: null,
  setBbfAllianceUnion: (bbfAllianceUnion) => set({ bbfAllianceUnion }),
  bbfWinner: null,
  setBbfWinner: (bbfWinner) => set({ bbfWinner }),
  wheelchairSurging: false,
  setWheelchairSurging: (wheelchairSurging) => set({ wheelchairSurging }),
  bbfTheme: 'turf',
  setBbfTheme: (bbfTheme) => set({ bbfTheme }),

  tundraBiome: 'aurora',
  setTundraBiome: (tundraBiome) => set({ tundraBiome }),
  bossHp: 3,
  bossMaxHp: 3,
  bossDefeated: false,
  hitBoss: () => {
    const { bossHp, bossDefeated } = get();
    if (bossDefeated) return;
    const next = Math.max(0, bossHp - 1);
    if (next === 0) {
      set({ bossHp: 0, bossDefeated: true });
      get().setToast('Judge Phillip Stenogra-Mech defeated! Boss Patch unlocked in Merch!');
    } else {
      set({ bossHp: next });
      get().setToast(`BOSS HIT! ${next} core(s) left!`);
    }
  },
  resetBoss: () => set({ bossHp: 3, bossDefeated: false }),

  customProps: [],
  addCustomProp: (prop) =>
    set((s) => ({
      customProps: [...s.customProps, { ...prop, id: `cp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}` }],
    })),
  clearCustomProps: () => set({ customProps: [] }),
  exportLevelCode: () => {
    const s = get();
    const payload = {
      b: s.tundraBiome,
      f: s.bbfTheme,
      p: s.customProps.map((x) => [x.kind === 'crystal' ? 0 : 1, Math.round(x.x), Math.round(x.z), x.color]),
      o: s.bbfObstacles.map((x) => [x.kind[0], Math.round(x.x), Math.round(x.z), x.color]),
    };
    return 'MB-' + btoa(JSON.stringify(payload)).replace(/=+$/, '');
  },
  importLevelCode: (code) => {
    try {
      const clean = code.trim().replace(/^MB-/, '');
      const parsed = JSON.parse(atob(clean));
      const nextProps = Array.isArray(parsed.p)
        ? parsed.p.map((x: [number, number, number, string], idx: number) => ({
            id: `imp-${idx}-${Date.now()}`,
            kind: (x[0] === 0 ? 'crystal' : 'tree') as 'crystal' | 'tree',
            x: Number(x[1]) || 0,
            z: Number(x[2]) || 0,
            color: String(x[3] || '#38bdf8'),
          }))
        : [];
      const kindMap: Record<string, 'pillar' | 'bounce' | 'wall'> = { p: 'pillar', b: 'bounce', w: 'wall' };
      const nextObs = Array.isArray(parsed.o)
        ? parsed.o.map((x: [string, number, number, string], idx: number) => ({
            id: `impo-${idx}-${Date.now()}`,
            kind: kindMap[x[0]] || 'pillar',
            x: Number(x[1]) || 0,
            z: Number(x[2]) || 0,
            color: String(x[3] || '#38bdf8'),
          }))
        : [];
      set({
        tundraBiome: (['aurora', 'sepia', 'swamp', 'afterparty'].includes(parsed.b) ? parsed.b : 'aurora'),
        bbfTheme: (['turf', 'ice', 'clay', 'neon'].includes(parsed.f) ? parsed.f : 'turf'),
        customProps: nextProps,
        bbfObstacles: nextObs,
      });
      get().setToast(`Loaded Level Code! ${nextProps.length} Tundra props & ${nextObs.length} Field obstacles.`);
      return true;
    } catch {
      get().setToast('Invalid Level Code — check that it starts with MB-.');
      return false;
    }
  },

  showRoster: false,
  setShowRoster: (showRoster) => set({ showRoster }),
  showMerch: false,
  setShowMerch: (showMerch) => set({ showMerch }),
  showJukebox: false,
  setShowJukebox: (showJukebox) => set({ showJukebox }),
  showBuilder: false,
  setShowBuilder: (showBuilder) => set({ showBuilder }),
}));
