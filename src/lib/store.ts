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
  getPlayerQuarterRecord,
  recordBbfMatchResult,
  type BbfQuarterRecord,
} from './bbfRecords';
import {
  getAdventureStageInfo,
  isMilestoneBeforeInBetween,
  loadMusicalAdminConfig,
  saveMusicalAdminConfig,
  type MusicalAdminConfig,
} from './musicalAdventure';
import {
  BOSS_ARCHETYPE_META,
  generateLiveAiLevel,
  type GeneratedLevelSpec,
} from './aiLevelGenerator';
import {
  loadSiweSession,
  saveSiweSession,
  type SiweSession,
} from './web3Siwe';
import {
  canRemoveBlock,
  coordKey,
  getCubivoreGait,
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

// Sprawling multi-zone adventure layout across the expanded tundra
const INITIAL_ZONES: SongZone[] = [
  {
    id: 'puzzle-tundra-theme',
    title: 'Awakening on the Puzzle Tundra',
    bearRef: '#1 • Here First Bear',
    bpm: 96,
    genre: 'Pilot Musical Theme',
    color: '#38bdf8',
    position: [-32, 0, -18],
    radius: 17,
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
    position: [34, 0, -14],
    radius: 17,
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
    position: [0, 0, -56],
    radius: 18,
    notes: ['E4', 'G4', 'B4', 'D5', 'B4', 'A4', 'G4', 'E4'],
    collected: false,
    shardCount: 0,
    totalShards: 3,
  },
];

// Starter bear: prefer #25 / #18 or first regular bear
const defaultBear =
  CATALOG.bears.find((b) => b.num === 18) ||
  CATALOG.bears.find((b) => !b.isLegacy) ||
  CATALOG.bears[0];

const UNLOCKED_BEARS_STORAGE_KEY = 'musical_bears_unlocked_nums_v1';

function loadUnlockedBearNums(): number[] {
  try {
    const raw = window.localStorage.getItem(UNLOCKED_BEARS_STORAGE_KEY);
    if (!raw) return [defaultBear.num];
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) {
      return Array.from(new Set([defaultBear.num, ...parsed.map(Number).filter((n) => !Number.isNaN(n))]));
    }
  } catch {
    // Ignore storage issues
  }
  return [defaultBear.num];
}

function saveUnlockedBearNums(nums: number[]): void {
  try {
    window.localStorage.setItem(UNLOCKED_BEARS_STORAGE_KEY, JSON.stringify(nums));
  } catch {
    // Ignore storage issues
  }
}

export function getBearForAdventureNumber(bearNum: number): CatalogItem {
  const exact = CATALOG.bears.find((b) => b.num === bearNum);
  if (exact) return exact;
  return CATALOG.bears[(Math.max(1, bearNum) - 1) % CATALOG.bears.length];
}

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

  // Web3 SIWE Authentication & Ownership Gate
  siweSession: SiweSession | null;
  gateDismissed: boolean;
  setGateDismissed: (v: boolean) => void;
  applySiweSession: (session: SiweSession) => void;
  signOutSiwe: () => void;
  unlockedBearNums: number[];
  unlockBearNum: (num: number) => void;
  isBearUnlocked: (bear: CatalogItem) => boolean;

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

  // Musical Adventure Progression (Sections 1..N, Boss every 10th Bear, In-Between Realm after 27/53/80)
  adventureBearNum: number;
  inBetweenRealm: boolean;
  tundraLevel: number;
  levelCleared: boolean;
  showEvolution: boolean;
  setShowEvolution: (v: boolean) => void;
  advanceAdventureSection: () => void;
  jumpToAdventureStage: (bearNum: number, inBetween?: boolean) => void;
  advanceTundraLevel: () => void;

  // Holographic YouTube Player & Admin Config
  hologramOpen: boolean;
  setHologramOpen: (v: boolean) => void;
  hologramMinimized: boolean;
  setHologramMinimized: (v: boolean) => void;
  hologramLoop: boolean;
  setHologramLoop: (v: boolean) => void;
  adminConfig: MusicalAdminConfig;
  updateAdminConfig: (cfg: MusicalAdminConfig) => void;

  // Battle Bear Flag ranked/unranked, obstacles, camera & quarterly records
  bbfRanked: boolean;
  setBbfRanked: (v: boolean) => void;
  bbfCameraView: BbfCameraView;
  setBbfCameraView: (v: BbfCameraView) => void;
  bbfObstacles: BbfObstacle[];
  addBbfObstacle: (obs: Omit<BbfObstacle, 'id'>) => void;
  clearBbfObstacles: () => void;

  // Legacy ownership display fields synced from SIWE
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
  playerInBossZone: boolean;
  setPlayerInBossZone: (v: boolean) => void;
  activeAiLevel: GeneratedLevelSpec | null;
  generateAiTundraLevel: (prompt: string) => Promise<void>;
  clearAiTundraLevel: () => void;
  zones: SongZone[];
  collectShard: (zoneId: string) => void;
  unlockedSongs: string[];
  echoSequence: number[];
  echoProgress: number;
  gateUnlocked: boolean;
  pressEchoPillar: (index: number) => 'wrong' | 'hit' | 'unlocked';

  // Tundra gameplay & Shirley 5-hit body block loss
  lmoPickupsCollected: number;
  collectLmoPickup: (scaleDelta: number) => void;
  shirleysBonked: number;
  shirleyHitCount: number; // 0..4 -> 5th hit knocks a bear off your body!
  bonkShirley: (isLegacy?: boolean) => void;
  toast: string | null;
  setToast: (msg: string | null) => void;

  // Reactive paint splatters
  splatters: ColorSplatter[];
  addSplatter: (x: number, z: number, color: string, radius?: number) => void;

  // BBF 4-Team Official Rules (The Paw: T1+T2 vs The Claw: T3+T4) & Pre-Match Lobby
  bbfMatchPhase: BbfMatchPhase;
  setBbfMatchPhase: (p: BbfMatchPhase) => void;
  bbfMatchId: number;
  bbfPlayerTeam: BbfTeamId;
  setBbfPlayerTeam: (t: BbfTeamId) => void;
  bbfRoleLocked: boolean;
  setBbfRoleLocked: (v: boolean) => void;
  bbfCountdown: number;
  setBbfCountdown: (n: number) => void;
  bbfMatchElapsedSec: number;
  setBbfMatchElapsedSec: (sec: number) => void;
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
  bbfPlayerSacrifices: number;
  bbfPlayerBurnLeft: number;
  bbfPlayerStatusText: string;
  setBbfPlayerTelemetry: (
    scaleTier: number,
    tags: number,
    resets: number,
    sacrifices: number,
    burnLeft: number,
    statusText: string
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
  bbfQuarterRecord: BbfQuarterRecord;
  saveBbfMatchToQuarterRecord: (won: boolean, teamScore: number, flagUnion: boolean) => void;

  // Puzzle Tundra Biome, Boss Fight/Puzzle & Level Builder
  tundraBiome: 'aurora' | 'sepia' | 'swamp' | 'afterparty' | 'negative';
  setTundraBiome: (b: 'aurora' | 'sepia' | 'swamp' | 'afterparty' | 'negative') => void;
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
  showAdmin: boolean;
  setShowAdmin: (v: boolean) => void;
}

let splatterSeq = 1;
let killFeedSeq = 1;
let toastTimer: number | null = null;

const initialSiwe = loadSiweSession();
const initialUnlocked = loadUnlockedBearNums();
const initialAdmin = loadMusicalAdminConfig();

export const useGameStore = create<GameState>((set, get) => ({
  mode: 'tundra',
  setMode: (mode) => {
    if (mode === 'bbf' && get().bbfMatchPhase !== 'playing') {
      set({ mode, bbfMatchPhase: 'lobby', bbfRoleLocked: false });
    } else {
      set({ mode });
    }
  },

  // SIWE Web3 Authentication & Ownership Gate
  siweSession: initialSiwe,
  gateDismissed: Boolean(initialSiwe),
  setGateDismissed: (gateDismissed) => set({ gateDismissed }),
  applySiweSession: (session) => {
    const ownedBears =
      session.verifiedBearsCount > 0 ? CATALOG.bears.map((b) => b.id) : [];
    const ownedShirleys =
      session.verifiedShirleysCount > 0
        ? CATALOG.shirleys.slice(0, session.verifiedShirleysCount).map((s) => s.id)
        : [];
    const qRec = getPlayerQuarterRecord(session.address);
    set({
      siweSession: session,
      gateDismissed: true,
      connectedWallet: session.address,
      ownedBearIds: ownedBears,
      ownedShirleyIds: ownedShirleys,
      ownedLmoCount: session.verifiedLmoCount,
      bbfQuarterRecord: qRec,
    });
    get().setToast(
      `SIWE Verified · ${session.verifiedBearsCount} Bear(s), ${session.verifiedShirleysCount} Shirley(s), ${session.verifiedLmoCount} LMO`
    );
  },
  signOutSiwe: () => {
    saveSiweSession(null);
    set({
      siweSession: null,
      connectedWallet: '',
      ownedBearIds: [],
      ownedShirleyIds: [],
      ownedLmoCount: 0,
      bbfQuarterRecord: getPlayerQuarterRecord('guest'),
    });
    get().setToast('Signed out of Ethereum session.');
  },
  unlockedBearNums: initialUnlocked,
  unlockBearNum: (num) => {
    const prev = get().unlockedBearNums;
    if (prev.includes(num)) return;
    const next = [...prev, num];
    saveUnlockedBearNums(next);
    set({ unlockedBearNums: next });
  },
  isBearUnlocked: (bear) => {
    const s = get();
    if (bear.num === defaultBear.num) return true;
    if (s.unlockedBearNums.includes(bear.num)) return true;
    if (s.ownedBearIds.includes(bear.id)) return true;
    if (s.siweSession && s.siweSession.verifiedBearsCount > 0) return true;
    return false;
  },

  selectedBear: defaultBear,
  selectBear: (bear) => {
    if (!get().isBearUnlocked(bear)) {
      get().setToast(`Locked: Verify ownership via SIWE or defeat Level Boss #${bear.num} to unlock!`);
      return;
    }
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
    if (!get().isBearUnlocked(bear)) {
      get().setToast(`Locked: Defeat Boss #${bear.num} or verify via SIWE to attach this bear.`);
      return null;
    }
    if (prev.length >= MAX_BODY_BLOCKS) {
      get().setToast(`Body is full (${MAX_BODY_BLOCKS}/${MAX_BODY_BLOCKS} blocks). Detach a block first.`);
      return null;
    }
    if (!isWithinGridBounds(coord)) {
      get().setToast('Position is outside body attachment limits.');
      return null;
    }
    const key = coordKey(coord);
    if (prev.some((b) => coordKey(b.coord) === key)) {
      get().setToast('A Bear Block is already attached there.');
      return null;
    }
    const parent = prev.find((b) => b.id === parentId) ?? prev.find((b) => isAdjacentCoord(b.coord, coord));
    if (!parent || !isAdjacentCoord(parent.coord, coord)) {
      get().setToast('New Bear Blocks must attach to an existing block face.');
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
    get().setToast(`Attached ${bear.name} (${nextBlocks.length}/${MAX_BODY_BLOCKS}) → ${gait.name}`);
    return newId;
  },
  removeBodyBlock: (id) => {
    if (id === 'core') return false;
    const nextBlocks = removeBlockAndReparent(get().bodyBlocks, id);
    if (!nextBlocks) {
      get().setToast('Detach outer limb blocks first so your body stays connected.');
      return false;
    }
    const gait = getCubivoreGait(nextBlocks);
    set({ bodyBlocks: nextBlocks });
    get().setToast(`Detached block (${nextBlocks.length}/${MAX_BODY_BLOCKS}) → ${gait.name}`);
    return true;
  },
  setBodyBlockBear: (id, bear) => {
    if (!get().isBearUnlocked(bear)) {
      get().setToast(`Locked: Verify via SIWE or defeat Boss #${bear.num} to unlock.`);
      return;
    }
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
    get().setToast(`Assigned ${bear.name}`);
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
    const unlockedPool = CATALOG.bears.filter((b) => get().isBearUnlocked(b));
    const pool = unlockedPool.length > 0 ? unlockedPool : [coreBear];

    const nextBlocks: CubivoreBlock[] = bp.nodes.map((node, idx) => {
      if (node.id === 'core') {
        return { id: 'core', coord: node.coord, parentId: null, bear: coreBear, material: coreMat };
      }
      const bear = pool[idx % pool.length] ?? coreBear;
      const mat: CubeMaterial = bear.isLegacy
        ? legacyMats[idx % legacyMats.length]
        : regularMats[idx % regularMats.length];
      return { id: node.id, coord: node.coord, parentId: node.parentId, bear, material: mat };
    });

    const gait = getCubivoreGait(nextBlocks);
    set({ bodyBlocks: nextBlocks });
    get().setToast(`Morphed into ${bp.name} (${nextBlocks.length}/${MAX_BODY_BLOCKS}) → ${gait.name}`);
  },

  // Musical Adventure Progression
  adventureBearNum: 1,
  inBetweenRealm: false,
  tundraLevel: 1,
  levelCleared: false,
  showEvolution: false,
  setShowEvolution: (showEvolution) => set({ showEvolution }),
  advanceAdventureSection: () => {
    const s = get();
    const curBear = s.adventureBearNum;
    const wasInBetween = s.inBetweenRealm;

    let nextBear = curBear;
    let nextInBetween = false;

    // Exact 27 -> episode.000 -> 28, 53 -> episode.-001 -> 54, 80 -> episode.-002 -> 81 cadence!
    if (!wasInBetween && isMilestoneBeforeInBetween(curBear)) {
      nextBear = curBear;
      nextInBetween = true;
    } else {
      nextBear = curBear + 1;
      nextInBetween = false;
    }

    const stage = getAdventureStageInfo(nextBear, nextInBetween, s.adminConfig);
    const bossTargetHp = stage.isInBetweenRealm ? 4 + stage.levelNumber : Math.min(7, 2 + stage.levelNumber);
    const canGrow = s.bodyBlocks.length < MAX_BODY_BLOCKS;

    set({
      adventureBearNum: nextBear,
      inBetweenRealm: nextInBetween,
      tundraLevel: stage.levelNumber,
      tundraBiome: stage.biome,
      activeAiLevel: null,
      levelCleared: false,
      echoProgress: 0,
      gateUnlocked: false,
      bossHp: bossTargetHp,
      bossMaxHp: bossTargetHp,
      bossDefeated: false,
      zones: INITIAL_ZONES.map((z) => ({ ...z, shardCount: 0, collected: false })),
      hologramOpen: true,
      hologramMinimized: false,
      hologramLoop: stage.isBossStage || stage.isInBetweenRealm,
      showEvolution: canGrow && (curBear % 10 === 0 || wasInBetween),
    });

    if (stage.isInBetweenRealm && stage.episode) {
      get().setToast(`Entered THE IN-BETWEEN REALM — ${stage.episode.title}!`);
    } else if (stage.isBossStage) {
      get().setToast(`BOSS #${nextBear}: ${BOSS_ARCHETYPE_META[stage.bossKind].name}!`);
    } else {
      get().setToast(`Level ${stage.levelNumber} · Section ${stage.sectionInLevel} — Short #${nextBear} Unlocked!`);
    }
  },
  jumpToAdventureStage: (bearNum, inBetween = false) => {
    const s = get();
    const safeNum = Math.max(1, Math.min(100, Math.floor(bearNum)));
    const stage = getAdventureStageInfo(safeNum, inBetween, s.adminConfig);
    const bossTargetHp = stage.isInBetweenRealm ? 4 + stage.levelNumber : Math.min(7, 2 + stage.levelNumber);
    set({
      adventureBearNum: safeNum,
      inBetweenRealm: stage.isInBetweenRealm,
      tundraLevel: stage.levelNumber,
      tundraBiome: stage.biome,
      activeAiLevel: null,
      levelCleared: false,
      echoProgress: 0,
      gateUnlocked: false,
      bossHp: bossTargetHp,
      bossMaxHp: bossTargetHp,
      bossDefeated: false,
      zones: INITIAL_ZONES.map((z) => ({ ...z, shardCount: 0, collected: false })),
      hologramOpen: true,
      hologramMinimized: false,
      hologramLoop: stage.isBossStage || stage.isInBetweenRealm,
    });
  },
  advanceTundraLevel: () => get().advanceAdventureSection(),

  // Holographic YouTube Player & Admin Config
  hologramOpen: false,
  setHologramOpen: (hologramOpen) => set({ hologramOpen }),
  hologramMinimized: false,
  setHologramMinimized: (hologramMinimized) => set({ hologramMinimized }),
  hologramLoop: false,
  setHologramLoop: (hologramLoop) => set({ hologramLoop }),
  adminConfig: initialAdmin,
  updateAdminConfig: (adminConfig) => {
    saveMusicalAdminConfig(adminConfig);
    set({ adminConfig });
    get().setToast('Playlist & Admin configuration saved.');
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
    { id: 'obs-1', kind: 'pillar', x: -50, z: 40, color: '#38bdf8' },
    { id: 'obs-2', kind: 'bounce', x: 50, z: -40, color: '#22c55e' },
    { id: 'obs-3', kind: 'wall', x: -66, z: -48, color: '#f59e0b' },
    { id: 'obs-4', kind: 'bounce', x: -58, z: 64, color: '#38bdf8' },
    { id: 'obs-5', kind: 'pillar', x: 66, z: 48, color: '#e879f9' },
  ],
  addBbfObstacle: (obs) =>
    set((s) => ({
      bbfObstacles: [...s.bbfObstacles, { ...obs, id: `obs-${Date.now()}-${Math.random().toString(36).slice(2, 6)}` }],
    })),
  clearBbfObstacles: () => set({ bbfObstacles: [] }),

  connectedWallet: initialSiwe?.address || '',
  ownedBearIds: initialSiwe && initialSiwe.verifiedBearsCount > 0 ? CATALOG.bears.map((b) => b.id) : [],
  ownedShirleyIds:
    initialSiwe && initialSiwe.verifiedShirleysCount > 0
      ? CATALOG.shirleys.slice(0, initialSiwe.verifiedShirleysCount).map((s) => s.id)
      : [],
  ownedLmoCount: initialSiwe?.verifiedLmoCount || 0,
  setOwnershipResult: (connectedWallet, ownedBearIds, ownedShirleyIds, ownedLmoCount) =>
    set({
      connectedWallet,
      ownedBearIds,
      ownedShirleyIds,
      ownedLmoCount,
      bbfQuarterRecord: getPlayerQuarterRecord(connectedWallet || 'guest'),
    }),
  clearOwnership: () => get().signOutSiwe(),

  audioUnlocked: false,
  setAudioUnlocked: (audioUnlocked) => set({ audioUnlocked }),
  muted: false,
  setMuted: (muted) => set({ muted }),
  activeZoneId: null,
  setActiveZoneId: (activeZoneId) => set({ activeZoneId }),
  playerInBossZone: false,
  setPlayerInBossZone: (playerInBossZone) =>
    set((s) => (s.playerInBossZone === playerInBossZone ? s : { playerInBossZone })),
  activeAiLevel: null,
  generateAiTundraLevel: async (prompt) => {
    const s = get();
    const spec = await generateLiveAiLevel(prompt, s.adventureBearNum);
    set({
      mode: 'tundra',
      activeAiLevel: spec,
      tundraBiome: spec.biome,
      zones: spec.zones,
      levelCleared: false,
      echoProgress: 0,
      gateUnlocked: false,
      bossHp: spec.bossSteps,
      bossMaxHp: spec.bossSteps,
      bossDefeated: false,
    });
    get().setToast(`Generated Level: "${spec.title}" · Boss: ${BOSS_ARCHETYPE_META[spec.bossArchetype].name}`);
  },
  clearAiTundraLevel: () =>
    set({
      activeAiLevel: null,
      zones: INITIAL_ZONES.map((z) => ({ ...z, shardCount: 0, collected: false })),
    }),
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
        get().setToast(`Unlocked Song: ${updated.title}!`);
      }
      return { zones, unlockedSongs };
    }),
  unlockedSongs: [],
  echoSequence: [0, 2, 1],
  echoProgress: 0,
  gateUnlocked: false,
  pressEchoPillar: (index) => {
    const { echoSequence, echoProgress, gateUnlocked, adventureBearNum, inBetweenRealm } = get();
    if (gateUnlocked) return 'unlocked';
    if (echoSequence[echoProgress] === index) {
      const next = echoProgress + 1;
      if (next >= echoSequence.length) {
        set({ echoProgress: next, gateUnlocked: true, levelCleared: true });
        get().setToast(
          inBetweenRealm
            ? 'In-Between Puzzle solved! Enter the Portal to return to normal reality!'
            : `Section #${adventureBearNum} Echo Lock solved! Enter the Aurora Portal to unlock the next Short!`
        );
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
    s.setToast('LMO Ownership Find! Cube size shifted.');
  },
  shirleysBonked: 0,
  shirleyHitCount: 0,
  bonkShirley: (isLegacy = false) => {
    const s = get();
    const nextHits = s.shirleyHitCount + 1;
    const totalBonks = s.shirleysBonked + 1;

    if (nextHits >= 5) {
      // After 5 Shirley hits, player loses an outer bear block off their body!
      let lostBearName: string | null = null;
      let nextBody = s.bodyBlocks;
      if (s.bodyBlocks.length > 1) {
        const removable = [...s.bodyBlocks]
          .reverse()
          .find((blk) => blk.id !== 'core' && canRemoveBlock(s.bodyBlocks, blk.id));
        if (removable) {
          const trimmed = removeBlockAndReparent(s.bodyBlocks, removable.id);
          if (trimmed) {
            nextBody = trimmed;
            lostBearName = removable.bear.name;
          }
        }
      }
      set({
        shirleysBonked: totalBonks,
        shirleyHitCount: 0,
        bodyBlocks: nextBody,
      });
      get().setToast(
        lostBearName
          ? `5 SHIRLEY HITS! Lost ${lostBearName} off your body! (${nextBody.length}/${MAX_BODY_BLOCKS})`
          : '5 SHIRLEY HITS! Knocked back by Shirleys!'
      );
    } else {
      set({ shirleysBonked: totalBonks, shirleyHitCount: nextHits });
      get().setToast(
        isLegacy
          ? `LEGACY SHIRLEY STRIKE! (${nextHits}/5 — Hide inside a Musical Zone to vanish!)`
          : `Shirley hit! (${nextHits}/5 — Lose a bear at 5 hits!)`
      );
    }
  },

  toast: null,
  setToast: (msg) => {
    if (toastTimer !== null) window.clearTimeout(toastTimer);
    set({ toast: msg });
    if (msg) {
      toastTimer = window.setTimeout(() => set({ toast: null }), 3600);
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
  bbfMatchElapsedSec: 0,
  setBbfMatchElapsedSec: (bbfMatchElapsedSec) => set({ bbfMatchElapsedSec }),
  startBbfMatch: () =>
    set((s) => ({
      bbfMatchPhase: 'countdown',
      bbfMatchId: s.bbfMatchId + 1,
      bbfCountdown: 3,
      bbfMatchElapsedSec: 0,
      bbfScore: [0, 0, 0, 0],
      bbfAllianceUnion: null,
      bbfWinner: null,
      bbfPlayerScaleTier: BBF_DEFAULT_SCALE_TIER,
      bbfPlayerPeakTier: BBF_DEFAULT_SCALE_TIER,
      bbfPlayerTags: 0,
      bbfPlayerResets: 0,
      bbfPlayerSacrifices: 0,
      bbfPlayerBurnLeft: 0,
      bbfPlayerStatusText: '',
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
  bbfPlayerSacrifices: 0,
  bbfPlayerBurnLeft: 0,
  bbfPlayerStatusText: '',
  setBbfPlayerTelemetry: (scaleTier, tags, resets, sacrifices, burnLeft, statusText) =>
    set((s) => {
      const peak = Math.max(s.bbfPlayerPeakTier, scaleTier);
      if (
        s.bbfPlayerScaleTier === scaleTier &&
        s.bbfPlayerPeakTier === peak &&
        s.bbfPlayerTags === tags &&
        s.bbfPlayerResets === resets &&
        s.bbfPlayerSacrifices === sacrifices &&
        Math.abs(s.bbfPlayerBurnLeft - burnLeft) < 0.08 &&
        s.bbfPlayerStatusText === statusText
      ) {
        return s;
      }
      return {
        bbfPlayerScaleTier: scaleTier,
        bbfPlayerPeakTier: peak,
        bbfPlayerTags: tags,
        bbfPlayerResets: resets,
        bbfPlayerSacrifices: sacrifices,
        bbfPlayerBurnLeft: burnLeft,
        bbfPlayerStatusText: statusText,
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
  bbfQuarterRecord: getPlayerQuarterRecord(initialSiwe?.address || 'guest'),
  saveBbfMatchToQuarterRecord: (won, teamScore, flagUnion) => {
    const s = get();
    const rec = recordBbfMatchResult({
      playerKey: s.siweSession?.address || s.connectedWallet || 'guest',
      ranked: s.bbfRanked,
      won,
      teamScore,
      tags: s.bbfPlayerTags,
      resets: s.bbfPlayerResets,
      sacrifices: s.bbfPlayerSacrifices,
      flagUnion,
      peakScaleTier: s.bbfPlayerPeakTier,
    });
    set({ bbfQuarterRecord: rec });
  },

  tundraBiome: 'aurora',
  setTundraBiome: (tundraBiome) => set({ tundraBiome }),
  bossHp: 3,
  bossMaxHp: 3,
  bossDefeated: false,
  hitBoss: () => {
    const { bossHp, bossDefeated, adventureBearNum, inBetweenRealm } = get();
    if (bossDefeated) return;
    const next = Math.max(0, bossHp - 1);
    if (next === 0) {
      const bossBear = getBearForAdventureNumber(adventureBearNum);
      get().unlockBearNum(bossBear.num);
      set({ bossHp: 0, bossDefeated: true, levelCleared: true, gateUnlocked: true });
      get().setToast(
        inBetweenRealm
          ? `IN-BETWEEN BOSS DEFEATED! Unlocked ${bossBear.name} — enter the Portal!`
          : `BOSS DEFEATED! Unlocked ${bossBear.name} for your Bear Locker & Body!`
      );
    } else {
      set({ bossHp: next });
      get().setToast(`BOSS PHASE CLEARED! ${next} round(s) remaining!`);
    }
  },
  resetBoss: () => set((s) => ({ bossHp: s.bossMaxHp, bossDefeated: false })),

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
        tundraBiome: (['aurora', 'sepia', 'swamp', 'afterparty', 'negative'].includes(parsed.b) ? parsed.b : 'aurora'),
        bbfTheme: (['turf', 'ice', 'clay', 'neon'].includes(parsed.f) ? parsed.f : 'turf'),
        customProps: nextProps,
        bbfObstacles: nextObs,
      });
      get().setToast(`Loaded Level Code (${nextProps.length} props, ${nextObs.length} obstacles).`);
      return true;
    } catch {
      get().setToast('Invalid Level Code — must start with MB-.');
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
  showAdmin: false,
  setShowAdmin: (showAdmin) => set({ showAdmin }),
}));
