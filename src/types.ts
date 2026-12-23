export type GameMode = 'tundra' | 'bbf';

export type BodyArchetype = 'normal' | 'koala' | 'gummy' | 'teddy' | 'villain';

export type BodyMaterial =
  | 'auto'
  | 'fur'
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

export interface MerchItem {
  id: string;
  name: string;
  category: 'Adventure' | 'Battle Bear Flag';
  price: number;
  supply: number;
  remaining: number;
  emoji: string;
}

export const LEGACY_ONLY_MATERIALS: BodyMaterial[] = [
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
