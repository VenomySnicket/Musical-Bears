import { create } from 'zustand';
import catalogData from '../data/liveCatalog.json';
import type {
  BbfCameraView,
  BbfFormat,
  BbfKillFeedItem,
  BbfMatchPhase,
  BbfObstacle,
  BbfRole,
  BbfTeamId,
  BearPalette,
  CatalogItem,
  CubeMaterial,
  GameMode,
  SongZone,
} from '../types';
import { LEGACY_ONLY_MATERIALS } from '../types';
import { BBF_DEFAULT_SCALE_TIER } from './bbfEngine';
import {
  coordKey,
  getCubivoreGait,
  getLevelConfig,
  isAdjacentCoord,
  isWithinGridBounds,
  MAX_BODY_BLOCKS,
  removeBlockAndReparent,
  SHAPE_BLUEPRINTS,
  type CubivoreBlock,
  type GridCoord,
} from './cubivore';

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

  // Selected core bear, Cubivore multi-bear body & cube customization
  selectedBear: CatalogItem;
  selectBear: (bear: CatalogItem) => void;
  palette: BearPalette;
  setPalette: (palette: BearPalette) => void;

  cubeMaterial: CubeMaterial;
  setCubeMaterial: (m: CubeMaterial) => void;
  cubeScale: number;
  setCubeScale: (s: number) => void;

  bodyBlocks: CubivoreBlock[];
  attachBlockAt: (coord: GridCoord, parentId: string, bear: CatalogItem, material?: CubeMaterial) => string | null;
  removeBodyBlock: (id: string) => boolean;
  setBodyBlockBear: (id: string, bear: CatalogItem) => void;
  setBodyBlockMaterial: (id: string, material: CubeMaterial) => void;
  applyBodyBlueprint: (blueprintId: string) => void;
  tundraLevel: number;
  levelCleared: boolean;
  showEvolution: boolean;
  setShowEvolution: (v: boolean) => void;
  advanceTundraLevel: () => void;

  // Battle Bear Flag ranked/custom obstacles & camera zoom
  bbfRanked: boolean;
  setBbfRanked: (v: boolean) => void;
  bbfCameraView: BbfCameraView;
  setBbfCameraView: (v: BbfCameraView) => void;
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
  collectLmoPickup: (scaleDelta: number) => void;
  shirleysBonked: number;
  bonkShirley: () => void;
  toast: string | null;
  setToast: (msg: string | null) => void;

  // Reactive paint splatters
  splatters: ColorSplatter[];
  addSplatter: (x: number, z: number, color: string, radius?: number) => void;

  // BBF 4-Team Official Rules (The Paw: A+B vs The Claw: C+D) & Pre-Match Lobby
  bbfMatchPhase: BbfMatchPhase;
  setBbfMatchPhase: (p: BbfMatchPhase) => void;
  bbfMatchId: number;
  bbfPlayerTeam: BbfTeamId;
  setBbfPlayerTeam: (t: BbfTeamId) => void;
  bbfRoleLocked: boolean;
  setBbfRoleLocked: (v: boolean) => void;
  bbfCountdown: number;
  setBbfCountdown: (n: number) => void;
  startBbfMatch: () => void;
  returnToBbfLobby: () => void;
  bbfScore: [number, number, number, number];
  scoreBbf: (team: BbfTeamId, pts: number) => void;
  resetBbf: () => void;
  bbfFormat: BbfFormat;
  setBbfFormat: (f: BbfFormat) => void;
  bbfUseSingleCube: boolean;
  setBbfUseSingleCube: (v: boolean) => void;
  bbfPlayerRole: BbfRole;
  setBbfPlayerRole: (r: BbfRole) => void;
  bbfPlayerScaleTier: number;
  bbfPlayerPeakTier: number;
  bbfPlayerTags: number;
  bbfPlayerResets: number;
  bbfPlayerBurnLeft: number;
  setBbfPlayerTelemetry: (
    scaleTier: number,
    tags: number,
    resets: number,
    burnLeft: number
  ) => void;
  bbfUnionStatus: { pawFlagsIn: number; clawFlagsIn: number };
  setBbfUnionStatus: (pawFlagsIn: number, clawFlagsIn: number) => void;
  bbfKillFeed: BbfKillFeedItem[];
  pushBbfKillFeed: (text: string, color: string) => void;
  bbfAllianceUnion: null | 'The Paw' | 'The Claw';
  setBbfAllianceUnion: (a: null | 'The Paw' | 'The Claw') => void;
  bbfWinner: null | BbfTeamId;
  setBbfWinner: (t: null | BbfTeamId) => void;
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
let killFeedSeq = 1;
let toastTimer: number | null = null;

export const useGameStore = create<GameState>((set, get) => ({
  mode: 'tundra',
  setMode: (mode) => {
    if (mode === 'bbf' && get().bbfMatchPhase !== 'playing') {
      set({ mode, bbfMatchPhase: 'lobby', bbfRoleLocked: false });
    } else {
      set({ mode });
    }
  },

  selectedBear: defaultBear,
  selectBear: (bear) => {
    const currentMat = get().cubeMaterial;
    const resetMat = !bear.isLegacy && LEGACY_ONLY_MATERIALS.includes(currentMat) ? 'auto' : currentMat;
    const nextBlocks = get().bodyBlocks.map((b) =>
      b.id === 'core' ? { ...b, bear, material: resetMat } : b
    );
    set({ selectedBear: bear, cubeMaterial: resetMat, bodyBlocks: nextBlocks });
  },
  palette: { primary: '#64748b', secondary: '#cbd5e1', accent: '#38bdf8', glow: '#f59e0b' },
  setPalette: (palette) => set({ palette }),

  cubeMaterial: 'auto',
  setCubeMaterial: (cubeMaterial) => {
    const bear = get().selectedBear;
    if (!bear.isLegacy && LEGACY_ONLY_MATERIALS.includes(cubeMaterial)) {
      get().setToast('Gold, Silver, Gemstone, Nebula & Watercolor borders are reserved for Legacy bears!');
      return;
    }
    const nextBlocks = get().bodyBlocks.map((b) =>
      b.id === 'core' ? { ...b, material: cubeMaterial } : b
    );
    set({ cubeMaterial, bodyBlocks: nextBlocks });
  },
  cubeScale: 1.0,
  setCubeScale: (cubeScale) =>
    set({
      cubeScale: Math.max(0.7, Math.min(1.55, cubeScale)),
    }),

  bodyBlocks: [{ id: 'core', coord: [0, 0, 0], parentId: null, bear: defaultBear, material: 'auto' }],
  attachBlockAt: (coord, parentId, bear, material) => {
    const prev = get().bodyBlocks;
    if (prev.length >= MAX_BODY_BLOCKS) {
      get().setToast(`Body is full (${MAX_BODY_BLOCKS}/${MAX_BODY_BLOCKS} blocks)! Detach a block first.`);
      return null;
    }
    if (!isWithinGridBounds(coord)) {
      get().setToast('That position is outside the 3D skeleton bounds.');
      return null;
    }
    const key = coordKey(coord);
    if (prev.some((b) => coordKey(b.coord) === key)) {
      get().setToast('A Bear Block is already attached at that grid coordinate.');
      return null;
    }
    const parent = prev.find((b) => b.id === parentId) ?? prev.find((b) => isAdjacentCoord(b.coord, coord));
    if (!parent || !isAdjacentCoord(parent.coord, coord)) {
      get().setToast('New Bear Blocks must attach directly to an existing block face.');
      return null;
    }
    let chosenMat: CubeMaterial = material ?? (bear.isLegacy ? 'gold' : 'wood');
    if (!bear.isLegacy && LEGACY_ONLY_MATERIALS.includes(chosenMat)) {
      chosenMat = 'auto';
    }
    const newId = `blk-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`;
    const nextBlocks: CubivoreBlock[] = [
      ...prev,
      { id: newId, coord, parentId: parent.id, bear, material: chosenMat },
    ];
    const gait = getCubivoreGait(nextBlocks);
    set({ bodyBlocks: nextBlocks });
    get().setToast(`Attached ${bear.name} (${nextBlocks.length}/${MAX_BODY_BLOCKS}) → ${gait.name}!`);
    return newId;
  },
  removeBodyBlock: (id) => {
    if (id === 'core') return false;
    const nextBlocks = removeBlockAndReparent(get().bodyBlocks, id);
    if (!nextBlocks) {
      get().setToast('Cannot detach that block — it bridges other attached bears! Detach outer limbs first.');
      return false;
    }
    const gait = getCubivoreGait(nextBlocks);
    set({ bodyBlocks: nextBlocks });
    get().setToast(`Detached block (${nextBlocks.length}/${MAX_BODY_BLOCKS}) → ${gait.name}`);
    return true;
  },
  setBodyBlockBear: (id, bear) => {
    const prev = get().bodyBlocks;
    const target = prev.find((b) => b.id === id);
    if (!target) return;
    let nextMat = target.material;
    if (!bear.isLegacy && LEGACY_ONLY_MATERIALS.includes(nextMat)) {
      nextMat = 'auto';
    }
    const nextBlocks = prev.map((b) => (b.id === id ? { ...b, bear, material: nextMat } : b));
    if (id === 'core') {
      set({ bodyBlocks: nextBlocks, selectedBear: bear, cubeMaterial: nextMat });
    } else {
      set({ bodyBlocks: nextBlocks });
    }
    get().setToast(`Swapped block to ${bear.name}`);
  },
  setBodyBlockMaterial: (id, material) => {
    const target = get().bodyBlocks.find((b) => b.id === id);
    if (!target) return;
    if (!target.bear.isLegacy && LEGACY_ONLY_MATERIALS.includes(material)) {
      get().setToast('Gold, Silver, Gemstone, Nebula & Watercolor borders are reserved for Legacy bears!');
      return;
    }
    const nextBlocks = get().bodyBlocks.map((b) => (b.id === id ? { ...b, material } : b));
    if (id === 'core') {
      set({ bodyBlocks: nextBlocks, cubeMaterial: material });
    } else {
      set({ bodyBlocks: nextBlocks });
    }
  },
  applyBodyBlueprint: (blueprintId) => {
    const bp = SHAPE_BLUEPRINTS.find((p) => p.id === blueprintId);
    if (!bp) return;
    const coreBear = get().selectedBear;
    const coreMat = get().cubeMaterial;
    const regularMats: CubeMaterial[] = ['wood', 'metal', 'elemental', 'water', 'gloss', 'auto'];
    const legacyMats: CubeMaterial[] = ['gold', 'silver', 'gemstone', 'nebula', 'watercolor'];
    const otherBears = CATALOG.bears.filter((b) => b.id !== coreBear.id);

    const nextBlocks: CubivoreBlock[] = bp.nodes.map((node, idx) => {
      if (node.id === 'core') {
        return { id: 'core', coord: node.coord, parentId: null, bear: coreBear, material: coreMat };
      }
      const bear = otherBears[(idx * 3) % otherBears.length] ?? coreBear;
      const mat: CubeMaterial = bear.isLegacy
        ? legacyMats[idx % legacyMats.length]
        : regularMats[idx % regularMats.length];
      return { id: node.id, coord: node.coord, parentId: node.parentId, bear, material: mat };
    });

    const gait = getCubivoreGait(nextBlocks);
    set({ bodyBlocks: nextBlocks });
    get().setToast(`Morphed into ${bp.name} (${nextBlocks.length}/${MAX_BODY_BLOCKS}) → ${gait.name}!`);
  },
  tundraLevel: 1,
  levelCleared: false,
  showEvolution: false,
  setShowEvolution: (showEvolution) => set({ showEvolution }),
  advanceTundraLevel: () => {
    const nextLevel = get().tundraLevel + 1;
    const cfg = getLevelConfig(nextLevel);
    const canGrow = get().bodyBlocks.length < MAX_BODY_BLOCKS;
    set({
      tundraLevel: nextLevel,
      tundraBiome: cfg.biome,
      levelCleared: false,
      echoProgress: 0,
      gateUnlocked: false,
      bossHp: 3,
      bossDefeated: false,
      zones: INITIAL_ZONES.map((z) => ({ ...z, shardCount: 0, collected: false })),
      showEvolution: canGrow,
    });
    get().setToast(
      canGrow
        ? `Entered ${cfg.name}! Attach Bear #${get().bodyBlocks.length + 1} anywhere on your skeleton!`
        : `Entered ${cfg.name}! Full ${MAX_BODY_BLOCKS}-Block Apex Colossus ready!`
    );
  },

  bbfRanked: true,
  setBbfRanked: (bbfRanked) =>
    set((s) => ({
      bbfRanked,
      bbfUseSingleCube: bbfRanked ? true : s.bbfUseSingleCube,
    })),
  bbfCameraView: 'wide',
  setBbfCameraView: (bbfCameraView) => set({ bbfCameraView }),
  bbfObstacles: [
    { id: 'obs-1', kind: 'pillar', x: -42, z: 34, color: '#38bdf8' },
    { id: 'obs-2', kind: 'bounce', x: 42, z: -34, color: '#22c55e' },
    { id: 'obs-3', kind: 'wall', x: -56, z: -40, color: '#f59e0b' },
    { id: 'obs-4', kind: 'bounce', x: -48, z: 54, color: '#38bdf8' },
    { id: 'obs-5', kind: 'pillar', x: 56, z: 40, color: '#e879f9' },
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
        set({ echoProgress: next, gateUnlocked: true, levelCleared: true });
        get().setToast('Echo Lock solved! Enter the Aurora Portal to Level Up & attach a new Bear!');
        return 'unlocked';
      }
      set({ echoProgress: next });
      return 'hit';
    }
    set({ echoProgress: 0 });
    return 'wrong';
  },

  lmoPickupsCollected: 0,
  collectLmoPickup: (scaleDelta) => {
    const s = get();
    s.setCubeScale(s.cubeScale + scaleDelta);
    set({ lmoPickupsCollected: s.lmoPickupsCollected + 1 });
    s.setToast('LMO Ownership Find! Bear cube size morphed!');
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

  bbfMatchPhase: 'lobby',
  setBbfMatchPhase: (bbfMatchPhase) => set({ bbfMatchPhase }),
  bbfMatchId: 1,
  bbfPlayerTeam: 0,
  setBbfPlayerTeam: (bbfPlayerTeam) => set({ bbfPlayerTeam, bbfRoleLocked: false }),
  bbfRoleLocked: false,
  setBbfRoleLocked: (bbfRoleLocked) => set({ bbfRoleLocked }),
  bbfCountdown: 0,
  setBbfCountdown: (bbfCountdown) => set({ bbfCountdown }),
  startBbfMatch: () =>
    set((s) => ({
      bbfMatchPhase: 'countdown',
      bbfMatchId: s.bbfMatchId + 1,
      bbfCountdown: 3,
      bbfScore: [0, 0, 0, 0],
      bbfAllianceUnion: null,
      bbfWinner: null,
      bbfPlayerScaleTier: BBF_DEFAULT_SCALE_TIER,
      bbfPlayerPeakTier: BBF_DEFAULT_SCALE_TIER,
      bbfPlayerTags: 0,
      bbfPlayerResets: 0,
      bbfPlayerBurnLeft: 0,
      bbfUnionStatus: { pawFlagsIn: 0, clawFlagsIn: 0 },
      bbfKillFeed: [],
      splatters: [],
    })),
  returnToBbfLobby: () =>
    set({
      bbfMatchPhase: 'lobby',
      bbfRoleLocked: false,
      bbfCountdown: 0,
      bbfAllianceUnion: null,
      bbfWinner: null,
      bbfUnionStatus: { pawFlagsIn: 0, clawFlagsIn: 0 },
    }),
  bbfScore: [0, 0, 0, 0],
  scoreBbf: (team, pts) =>
    set((s) => {
      const next: [number, number, number, number] = [...s.bbfScore] as [number, number, number, number];
      next[team] += pts;
      return { bbfScore: next };
    }),
  resetBbf: () => get().startBbfMatch(),
  bbfFormat: 'traditional',
  setBbfFormat: (bbfFormat) => set({ bbfFormat, bbfRoleLocked: false }),
  bbfUseSingleCube: true,
  setBbfUseSingleCube: (bbfUseSingleCube) => set({ bbfUseSingleCube, bbfRoleLocked: false }),
  bbfPlayerRole: 'flag',
  setBbfPlayerRole: (bbfPlayerRole) => set({ bbfPlayerRole, bbfRoleLocked: false }),
  bbfPlayerScaleTier: BBF_DEFAULT_SCALE_TIER,
  bbfPlayerPeakTier: BBF_DEFAULT_SCALE_TIER,
  bbfPlayerTags: 0,
  bbfPlayerResets: 0,
  bbfPlayerBurnLeft: 0,
  setBbfPlayerTelemetry: (scaleTier, tags, resets, burnLeft) =>
    set((s) => {
      const peak = Math.max(s.bbfPlayerPeakTier, scaleTier);
      if (
        s.bbfPlayerScaleTier === scaleTier &&
        s.bbfPlayerPeakTier === peak &&
        s.bbfPlayerTags === tags &&
        s.bbfPlayerResets === resets &&
        Math.abs(s.bbfPlayerBurnLeft - burnLeft) < 0.08
      ) {
        return s;
      }
      return {
        bbfPlayerScaleTier: scaleTier,
        bbfPlayerPeakTier: peak,
        bbfPlayerTags: tags,
        bbfPlayerResets: resets,
        bbfPlayerBurnLeft: burnLeft,
      };
    }),
  bbfUnionStatus: { pawFlagsIn: 0, clawFlagsIn: 0 },
  setBbfUnionStatus: (pawFlagsIn, clawFlagsIn) =>
    set((s) =>
      s.bbfUnionStatus.pawFlagsIn === pawFlagsIn && s.bbfUnionStatus.clawFlagsIn === clawFlagsIn
        ? s
        : { bbfUnionStatus: { pawFlagsIn, clawFlagsIn } }
    ),
  bbfKillFeed: [],
  pushBbfKillFeed: (text, color) =>
    set((s) => ({
      bbfKillFeed: [
        { id: killFeedSeq++, text, color, createdAt: performance.now() },
        ...s.bbfKillFeed,
      ].slice(0, 4),
    })),
  bbfAllianceUnion: null,
  setBbfAllianceUnion: (bbfAllianceUnion) => set({ bbfAllianceUnion }),
  bbfWinner: null,
  setBbfWinner: (bbfWinner) => set({ bbfWinner }),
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
      set({ bossHp: 0, bossDefeated: true, levelCleared: true, gateUnlocked: true });
      get().setToast('Phillip, the Bear defeated! Aurora Portal open — Level Up & attach a new Bear!');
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
