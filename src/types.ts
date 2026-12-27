export type GameMode = 'tundra' | 'bbf';

export type CubeMaterial =
  | 'auto'
  | 'matte'
  | 'gloss'
  | 'wood'
  | 'water'
  | 'elemental'
  | 'metal'
  | 'gold'
  | 'silver'
  | 'gemstone'
  | 'nebula'
  | 'watercolor';

export interface NftTrait {
  type: string;
  value: string;
}

export interface CatalogItem {
  id: string;
  contract: string;
  identifier: string;
  collection: string;
  name: string;
  fullName: string;
  num: number;
  kind: 'bear' | 'shirley' | 'lmo';
  imageUrl: string;
  originalImageUrl: string;
  traits: NftTrait[];
  isLegacy: boolean;
  isAnimated: boolean;
  hasHat: boolean;
  hasGlasses: boolean;
  hasGoatee: boolean;
  openseaUrl: string;
}

export interface BearPalette {
  primary: string;
  secondary: string;
  accent: string;
  glow: string;
}

export interface SongZone {
  id: string;
  title: string;
  bearRef: string;
  bpm: number;
  genre: string;
  color: string;
  position: [number, number, number];
  radius: number;
  notes: string[];
  collected: boolean;
  shardCount: number;
  totalShards: number;
}

export interface BbfObstacle {
  id: string;
  kind: 'pillar' | 'bounce' | 'wall';
  x: number;
  z: number;
  color: string;
}

export type BbfRole = 'flag' | 'fire' | 'water' | 'wind' | 'flora';
export type BbfTeamId = 0 | 1 | 2 | 3;
export type BbfFormat = 'traditional' | 'double' | 'triple' | 'professional';
export type BbfCameraView = 'close' | 'wide' | 'stadium';
export type BbfMatchPhase = 'lobby' | 'countdown' | 'playing' | 'finished';
export type ContentEdition = 'kids_11plus' | 'adult';

export interface BbfKillFeedItem {
  id: number;
  text: string;
  color: string;
  createdAt: number;
}

export interface BbfTeamConfig {
  id: BbfTeamId;
  teamNumber: 1 | 2 | 3 | 4;
  letter: 'A' | 'B' | 'C' | 'D';
  name: string;
  alliance: 'The Paw' | 'The Claw';
  color: string;
  primary: string;
  secondary: string;
  cornerX: number;
  cornerZ: number;
}

export const BBF_TEAMS: BbfTeamConfig[] = [
  { id: 0, teamNumber: 1, letter: 'A', name: 'Team 1', alliance: 'The Paw', color: '#38bdf8', primary: '#0284c7', secondary: '#bae6fd', cornerX: -106, cornerZ: 106 },
  { id: 1, teamNumber: 2, letter: 'B', name: 'Team 2', alliance: 'The Paw', color: '#facc15', primary: '#ca8a04', secondary: '#fef08a', cornerX: -106, cornerZ: -106 },
  { id: 2, teamNumber: 3, letter: 'C', name: 'Team 3', alliance: 'The Claw', color: '#f43f5e', primary: '#be123c', secondary: '#fecdd3', cornerX: 106, cornerZ: -106 },
  { id: 3, teamNumber: 4, letter: 'D', name: 'Team 4', alliance: 'The Claw', color: '#a855f7', primary: '#7e22ce', secondary: '#e9d5ff', cornerX: 106, cornerZ: 106 },
];

export const BBF_ROLE_BELT_COLORS: Record<BbfRole, string> = {
  flag: '#facc15',  // Yellow
  fire: '#ef4444',  // Red
  water: '#3b82f6', // Blue
  wind: '#e2e8f0',  // Silver
  flora: '#22c55e', // Green
};

export const BBF_ROLE_LABELS: Record<BbfRole, string> = {
  flag: 'Flag Bear',
  fire: 'Fire Bear',
  water: 'Water Bear',
  wind: 'Wind Bear',
  flora: 'Flora Bear',
};

/** Official counts on field per team (Traditional, Double, Triple, and Professional Set). */
export const BBF_FORMAT_COUNTS: Record<
  BbfFormat,
  { label: string; fire: number; water: number; wind: number; flora: number; perTeam: number; coachesPerTeam: number }
> = {
  traditional: { label: 'Traditional · 6v6v6v6 (24)', fire: 1, water: 1, wind: 1, flora: 2, perTeam: 6, coachesPerTeam: 3 },
  double: { label: 'Double · 11v11v11v11 (44)', fire: 2, water: 2, wind: 2, flora: 4, perTeam: 11, coachesPerTeam: 3 },
  triple: { label: 'Triple · 16v16v16v16 (64)', fire: 3, water: 3, wind: 3, flora: 6, perTeam: 16, coachesPerTeam: 4 },
  professional: { label: 'Pro Set · 26v26v26v26 (104)', fire: 5, water: 5, wind: 5, flora: 10, perTeam: 26, coachesPerTeam: 7 },
};

export interface MerchItem {
  id: string;
  name: string;
  category: 'Adventure' | 'Battle Bear Flag';
  price: number;
  supply: number;
  remaining: number;
  emoji: string;
}

export const LEGACY_ONLY_MATERIALS: CubeMaterial[] = [
  'gold',
  'silver',
  'gemstone',
  'nebula',
  'watercolor',
];

export const MERCH_ITEMS: MerchItem[] = [
  { id: 'hibernation-wear', name: 'Hibernation Wear Hoodie', category: 'Adventure', price: 42, supply: 1000, remaining: 998, emoji: '🧥' },
  { id: 'bear-in-lair', name: 'Bear-in-Lair Shortsleeve', category: 'Adventure', price: 27, supply: 1000, remaining: 997, emoji: '👕' },
  { id: 'kubeba-tote', name: 'Kubeba Tote', category: 'Adventure', price: 26, supply: 1000, remaining: 1000, emoji: '👜' },
  { id: 'melody-pendant', name: 'Melody Pendant', category: 'Adventure', price: 21, supply: 1000, remaining: 999, emoji: '🎵' },
  { id: 'chameleon-mug', name: 'Chameleon Mug', category: 'Adventure', price: 24, supply: 1000, remaining: 997, emoji: '☕' },
  { id: 'battle-bear-flag', name: 'Official Battle Bear Flag', category: 'Battle Bear Flag', price: 28, supply: 1000, remaining: 1000, emoji: '🚩' },
  { id: 'syndicate-jersey', name: 'Syndicate Practice Jersey', category: 'Battle Bear Flag', price: 35, supply: 1000, remaining: 1000, emoji: '🏀' },
  { id: 'bear-dome-snapback', name: 'Bear Dome Snapback', category: 'Battle Bear Flag', price: 30, supply: 1000, remaining: 998, emoji: '🧢' },
  { id: 'wilderness-beanie', name: 'Cuffed Wilderness Beanie', category: 'Battle Bear Flag', price: 33, supply: 1000, remaining: 997, emoji: '🧶' },
];
