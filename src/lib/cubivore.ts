import type { CatalogItem, CubeMaterial } from '../types';

export type CubivoreSlot = 'core' | 'hind' | 'left' | 'right' | 'top' | 'front';

export interface CubivoreBlock {
  slot: CubivoreSlot;
  bear: CatalogItem;
  material: CubeMaterial;
}

export type CubivoreGaitId = 'roller' | 'loper' | 'totem' | 'strider' | 'quadruped' | 'apex';

export interface CubivoreGaitProfile {
  id: CubivoreGaitId;
  name: string;
  description: string;
  speedMult: number;
  jumpMult: number;
  dashMult: number;
  reachMult: number;
  canDoubleJump: boolean;
}

export const CUBIVORE_SLOTS: Array<{
  slot: CubivoreSlot;
  label: string;
  roleHint: string;
  unlockLevel: number;
}> = [
  { slot: 'core', label: 'Core', roleHint: 'Heart cube — rolls freely solo', unlockLevel: 1 },
  { slot: 'hind', label: 'Hind / Tail', roleHint: 'Unlocks Loping Inchworm bounds', unlockLevel: 2 },
  { slot: 'left', label: 'Left Limb', roleHint: 'Adds blocky stride & agility', unlockLevel: 3 },
  { slot: 'right', label: 'Right Limb', roleHint: 'Completes Quadruped Gallop', unlockLevel: 4 },
  { slot: 'top', label: 'Crown / Top', roleHint: 'Unlocks Totem Vault / Double Jump', unlockLevel: 5 },
  { slot: 'front', label: 'Snout / Front', roleHint: 'Adds Apex Chomp-Lunge dash', unlockLevel: 6 },
];

export const NEXT_SLOT_ORDER: CubivoreSlot[] = ['hind', 'left', 'right', 'top', 'front'];

export interface TundraLevelConfig {
  level: number;
  name: string;
  biome: 'aurora' | 'sepia' | 'swamp' | 'afterparty';
  rewardHint: string;
}

export const TUNDRA_LEVELS: TundraLevelConfig[] = [
  { level: 1, name: 'Level 1 · Arctic Awakening', biome: 'aurora', rewardHint: 'Clear Echo Lock or Boss to graft Bear #2!' },
  { level: 2, name: 'Level 2 · Sepia Courthouse', biome: 'sepia', rewardHint: 'Clear Level 2 to graft Bear #3!' },
  { level: 3, name: 'Level 3 · Swamp Lagoon', biome: 'swamp', rewardHint: 'Clear Level 3 to graft Bear #4!' },
  { level: 4, name: 'Level 4 · Afterparty Neon', biome: 'afterparty', rewardHint: 'Clear Level 4 to graft Bear #5!' },
  { level: 5, name: 'Level 5 · Apex Aurora Encore', biome: 'aurora', rewardHint: 'Clear Level 5 to complete the 6-Bear Colossus!' },
];

export function getLevelConfig(level: number): TundraLevelConfig {
  return TUNDRA_LEVELS[(Math.max(1, level) - 1) % TUNDRA_LEVELS.length];
}

/**
 * Classifies the player's current Cubivore Bear Body into a distinct locomotion gait & feel!
 * Every time you attach a new bear cube to a socket, your movement style visibly & physically evolves.
 */
export function getCubivoreGait(blocks: CubivoreBlock[]): CubivoreGaitProfile {
  const count = blocks.length;
  const has = (slot: CubivoreSlot) => blocks.some((b) => b.slot === slot);

  if (count <= 1) {
    return {
      id: 'roller',
      name: '1-Bear Tumble Roller',
      description: 'Rolls face-over-face with crisp edge pivots & nimble hops.',
      speedMult: 1.0,
      jumpMult: 1.0,
      dashMult: 1.48,
      reachMult: 1.0,
      canDoubleJump: false,
    };
  }

  if (count >= 5) {
    return {
      id: 'apex',
      name: `${count}-Bear Apex Colossus`,
      description: 'Heavy Cubivore stomp-gallop, Chomp-Lunge dash, wide reach & Double Jump!',
      speedMult: 1.18,
      jumpMult: 1.14,
      dashMult: 1.85,
      reachMult: 1.35,
      canDoubleJump: true,
    };
  }

  if (has('left') && has('right') && has('hind')) {
    return {
      id: 'quadruped',
      name: '4-Bear Quadruped Beast',
      description: 'Full 4-beat Cubivore gallop with fastest top speed & Pounce Dash!',
      speedMult: 1.24,
      jumpMult: 1.12,
      dashMult: 1.76,
      reachMult: 1.22,
      canDoubleJump: false,
    };
  }

  if (has('left') || has('right')) {
    return {
      id: 'strider',
      name: `${count}-Bear Blocky Strider`,
      description: 'Waddle-strutting Cubivore limbs with snappy turns & quick pounces.',
      speedMult: 1.12,
      jumpMult: 1.08,
      dashMult: 1.62,
      reachMult: 1.14,
      canDoubleJump: has('top'),
    };
  }

  if (has('top') && !has('hind') && !has('front')) {
    return {
      id: 'totem',
      name: '2-Bear Waddling Totem',
      description: 'Sways dramatically side-to-side with extra-high Totem Vault jumps!',
      speedMult: 0.96,
      jumpMult: 1.32,
      dashMult: 1.5,
      reachMult: 1.08,
      canDoubleJump: true,
    };
  }

  return {
    id: 'loper',
    name: `${count}-Bear Loping Inchworm`,
    description: 'Springs forward in accordion Cubivore bounds with longer, higher leaps!',
    speedMult: 1.08,
    jumpMult: 1.24,
    dashMult: 1.6,
    reachMult: 1.12,
    canDoubleJump: has('top'),
  };
}
