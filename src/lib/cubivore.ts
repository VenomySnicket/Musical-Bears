import type { CatalogItem, CubeMaterial } from '../types';

export const MAX_BODY_BLOCKS = 9;

export type GridCoord = [number, number, number];

export type SkeletonRole = 'core' | 'leg' | 'tail' | 'neck' | 'wing' | 'crest';

export interface CubivoreBlock {
  id: string;
  coord: GridCoord;
  parentId: string | null;
  bear: CatalogItem;
  material: CubeMaterial;
}

export interface SkeletonTreeNode {
  block: CubivoreBlock;
  depth: number;
  dirFromParent: GridCoord;
  role: SkeletonRole;
  children: SkeletonTreeNode[];
}

export interface SkeletonAnalysis {
  root: SkeletonTreeNode;
  nodes: SkeletonTreeNode[];
  minGx: number;
  maxGx: number;
  minGy: number;
  maxGy: number;
  minGz: number;
  maxGz: number;
  spanX: number;
  spanY: number;
  spanZ: number;
  roleCounts: Record<SkeletonRole, number>;
}

export type CubivoreGaitId =
  | 'roller'
  | 'loper'
  | 'totem'
  | 'serpent'
  | 'quadruped'
  | 'walker'
  | 'winged'
  | 'apex';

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

export interface CardinalDirection {
  key: 'front' | 'back' | 'left' | 'right' | 'top' | 'bottom';
  label: string;
  shortLabel: string;
  delta: GridCoord;
}

export const CARDINAL_DIRECTIONS: CardinalDirection[] = [
  { key: 'front', label: 'Front', shortLabel: '+F', delta: [0, 0, 1] },
  { key: 'back', label: 'Back', shortLabel: '+B', delta: [0, 0, -1] },
  { key: 'left', label: 'Left', shortLabel: '+L', delta: [-1, 0, 0] },
  { key: 'right', label: 'Right', shortLabel: '+R', delta: [1, 0, 0] },
  { key: 'top', label: 'Top', shortLabel: '+U', delta: [0, 1, 0] },
  { key: 'bottom', label: 'Bottom', shortLabel: '+D', delta: [0, -1, 0] },
];

export const ROLE_META: Record<SkeletonRole, { label: string; badgeClass: string; motionHint: string }> = {
  core: { label: 'Core', badgeClass: 'bg-amber-400/25 text-amber-200', motionHint: 'Central torso pivot' },
  leg: { label: 'Leg', badgeClass: 'bg-emerald-400/25 text-emerald-200', motionHint: 'Alternating stride & jump tuck' },
  tail: { label: 'Tail', badgeClass: 'bg-sky-400/25 text-sky-200', motionHint: 'Phase-lagged sinusoidal wave' },
  neck: { label: 'Neck', badgeClass: 'bg-rose-400/25 text-rose-200', motionHint: 'Rhythmic bob & Chomp-Lunge' },
  wing: { label: 'Wing', badgeClass: 'bg-fuchsia-400/25 text-fuchsia-200', motionHint: 'Flapping sweep & aerial flare' },
  crest: { label: 'Crest', badgeClass: 'bg-indigo-400/25 text-indigo-200', motionHint: 'Delayed pendulum sway' },
};

export interface ShapeBlueprint {
  id: string;
  name: string;
  tagline: string;
  nodes: Array<{ id: string; coord: GridCoord; parentId: string | null }>;
}

export const SHAPE_BLUEPRINTS: ShapeBlueprint[] = [
  {
    id: 'roller',
    name: 'Solo Roller',
    tagline: '1 block · Crisp edge-rolling cube',
    nodes: [{ id: 'core', coord: [0, 0, 0], parentId: null }],
  },
  {
    id: 'serpent',
    name: 'Slither Serpent',
    tagline: '5 blocks · Undulating spine wave',
    nodes: [
      { id: 'core', coord: [0, 0, 0], parentId: null },
      { id: 'b-1', coord: [0, 0, 1], parentId: 'core' },
      { id: 'b-2', coord: [0, 0, -1], parentId: 'core' },
      { id: 'b-3', coord: [0, 0, -2], parentId: 'b-2' },
      { id: 'b-4', coord: [0, 0, -3], parentId: 'b-3' },
    ],
  },
  {
    id: 'totem',
    name: 'Spire Totem',
    tagline: '5 blocks · Swaying tower & high vaults',
    nodes: [
      { id: 'core', coord: [0, 0, 0], parentId: null },
      { id: 'b-1', coord: [0, 1, 0], parentId: 'core' },
      { id: 'b-2', coord: [0, 2, 0], parentId: 'b-1' },
      { id: 'b-3', coord: [0, 3, 0], parentId: 'b-2' },
      { id: 'b-4', coord: [0, 1, 1], parentId: 'b-1' },
    ],
  },
  {
    id: 'quadruped',
    name: 'Strider Beast',
    tagline: '7 blocks · 4-legged Cubivore gallop',
    nodes: [
      { id: 'core', coord: [0, 0, 0], parentId: null },
      { id: 'b-1', coord: [0, 0, 1], parentId: 'core' },
      { id: 'b-2', coord: [0, 0, -1], parentId: 'core' },
      { id: 'b-3', coord: [-1, 0, 1], parentId: 'b-1' },
      { id: 'b-4', coord: [1, 0, 1], parentId: 'b-1' },
      { id: 'b-5', coord: [-1, 0, -1], parentId: 'b-2' },
      { id: 'b-6', coord: [1, 0, -1], parentId: 'b-2' },
    ],
  },
  {
    id: 'dragon',
    name: 'Winged Dragon',
    tagline: '9 blocks · 2-joint flapping wings & tail',
    nodes: [
      { id: 'core', coord: [0, 0, 0], parentId: null },
      { id: 'b-1', coord: [0, -1, 0], parentId: 'core' },
      { id: 'b-2', coord: [0, 0, 1], parentId: 'core' },
      { id: 'b-3', coord: [0, 0, -1], parentId: 'core' },
      { id: 'b-4', coord: [0, 0, -2], parentId: 'b-3' },
      { id: 'b-5', coord: [-1, 0, 0], parentId: 'core' },
      { id: 'b-6', coord: [-2, 0, 0], parentId: 'b-5' },
      { id: 'b-7', coord: [1, 0, 0], parentId: 'core' },
      { id: 'b-8', coord: [2, 0, 0], parentId: 'b-7' },
    ],
  },
  {
    id: 'spider',
    name: '6-Leg Spider',
    tagline: '9 blocks · Articulated arachnid scurry',
    nodes: [
      { id: 'core', coord: [0, 0, 0], parentId: null },
      { id: 'b-1', coord: [0, 0, 1], parentId: 'core' },
      { id: 'b-2', coord: [0, 0, -1], parentId: 'core' },
      { id: 'b-3', coord: [-1, 0, 1], parentId: 'b-1' },
      { id: 'b-4', coord: [1, 0, 1], parentId: 'b-1' },
      { id: 'b-5', coord: [-1, 0, 0], parentId: 'core' },
      { id: 'b-6', coord: [1, 0, 0], parentId: 'core' },
      { id: 'b-7', coord: [-1, 0, -1], parentId: 'b-2' },
      { id: 'b-8', coord: [1, 0, -1], parentId: 'b-2' },
    ],
  },
  {
    id: 'titan',
    name: 'Apex Titan',
    tagline: '9 blocks · Bipedal colossus w/ crown & jaw',
    nodes: [
      { id: 'core', coord: [0, 0, 0], parentId: null },
      { id: 'b-1', coord: [-1, 0, 0], parentId: 'core' },
      { id: 'b-2', coord: [-1, -1, 0], parentId: 'b-1' },
      { id: 'b-3', coord: [1, 0, 0], parentId: 'core' },
      { id: 'b-4', coord: [1, -1, 0], parentId: 'b-3' },
      { id: 'b-5', coord: [0, 1, 0], parentId: 'core' },
      { id: 'b-6', coord: [0, 2, 0], parentId: 'b-5' },
      { id: 'b-7', coord: [0, 1, 1], parentId: 'b-5' },
      { id: 'b-8', coord: [0, 0, -1], parentId: 'core' },
    ],
  },
];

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
  { level: 5, name: 'Level 5 · Glacial Spire', biome: 'aurora', rewardHint: 'Clear Level 5 to graft Bear #6!' },
  { level: 6, name: 'Level 6 · Stenogra-Court Encore', biome: 'sepia', rewardHint: 'Clear Level 6 to graft Bear #7!' },
  { level: 7, name: 'Level 7 · Bayou Bassline', biome: 'swamp', rewardHint: 'Clear Level 7 to graft Bear #8!' },
  { level: 8, name: 'Level 8 · Apex Aurora Finale', biome: 'afterparty', rewardHint: 'Clear Level 8 to complete your 9-Block Colossus!' },
];

export function getLevelConfig(level: number): TundraLevelConfig {
  return TUNDRA_LEVELS[(Math.max(1, level) - 1) % TUNDRA_LEVELS.length];
}

export function coordKey(c: GridCoord): string {
  return `${c[0]},${c[1]},${c[2]}`;
}

export function isWithinGridBounds(c: GridCoord): boolean {
  return Math.abs(c[0]) <= 3 && c[1] >= -2 && c[1] <= 4 && Math.abs(c[2]) <= 3;
}

export function isAdjacentCoord(a: GridCoord, b: GridCoord): boolean {
  return Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]) === 1;
}

export interface OpenAttachmentPoint {
  coord: GridCoord;
  parentId: string;
  direction: CardinalDirection;
}

/** Returns all valid unoccupied 6-neighbor attachment points across the entire connected body. */
export function getOpenAttachmentPoints(blocks: CubivoreBlock[]): OpenAttachmentPoint[] {
  if (blocks.length >= MAX_BODY_BLOCKS) return [];
  const occupied = new Set(blocks.map((b) => coordKey(b.coord)));
  const seen = new Set<string>();
  const out: OpenAttachmentPoint[] = [];

  for (const blk of blocks) {
    for (const dir of CARDINAL_DIRECTIONS) {
      const next: GridCoord = [
        blk.coord[0] + dir.delta[0],
        blk.coord[1] + dir.delta[1],
        blk.coord[2] + dir.delta[2],
      ];
      if (!isWithinGridBounds(next)) continue;
      const key = coordKey(next);
      if (occupied.has(key) || seen.has(key)) continue;
      seen.add(key);
      out.push({ coord: next, parentId: blk.id, direction: dir });
    }
  }
  return out;
}

/** Returns status of all 6 cardinal faces around a specific block for interactive freeform grafting. */
export function getBlockFaceNeighbors(blocks: CubivoreBlock[], blockId: string) {
  const target = blocks.find((b) => b.id === blockId);
  if (!target) return [];
  const byKey = new Map(blocks.map((b) => [coordKey(b.coord), b]));
  return CARDINAL_DIRECTIONS.map((dir) => {
    const coord: GridCoord = [
      target.coord[0] + dir.delta[0],
      target.coord[1] + dir.delta[1],
      target.coord[2] + dir.delta[2],
    ];
    const inBounds = isWithinGridBounds(coord);
    const neighbor = byKey.get(coordKey(coord)) ?? null;
    return {
      direction: dir,
      coord,
      inBounds,
      neighbor,
      canAttach: inBounds && !neighbor && blocks.length < MAX_BODY_BLOCKS,
    };
  });
}

/** Verifies via BFS from core that removing `id` keeps every remaining block connected. */
export function canRemoveBlock(blocks: CubivoreBlock[], id: string): boolean {
  if (id === 'core') return false;
  const remaining = blocks.filter((b) => b.id !== id);
  if (remaining.length === blocks.length) return false;
  const core = remaining.find((b) => b.id === 'core');
  if (!core) return false;

  const byKey = new Map(remaining.map((b) => [coordKey(b.coord), b]));
  const visited = new Set<string>([core.id]);
  const queue: CubivoreBlock[] = [core];

  while (queue.length > 0) {
    const cur = queue.shift()!;
    for (const dir of CARDINAL_DIRECTIONS) {
      const nk = coordKey([
        cur.coord[0] + dir.delta[0],
        cur.coord[1] + dir.delta[1],
        cur.coord[2] + dir.delta[2],
      ]);
      const nb = byKey.get(nk);
      if (nb && !visited.has(nb.id)) {
        visited.add(nb.id);
        queue.push(nb);
      }
    }
  }

  return visited.size === remaining.length;
}

/** Removes `id` if connectivity is preserved, cleanly re-parenting any affected nodes via BFS from core. */
export function removeBlockAndReparent(blocks: CubivoreBlock[], id: string): CubivoreBlock[] | null {
  if (!canRemoveBlock(blocks, id)) return null;
  const remaining = blocks.filter((b) => b.id !== id);
  const core = remaining.find((b) => b.id === 'core')!;
  const byKey = new Map(remaining.map((b) => [coordKey(b.coord), b]));
  const visited = new Set<string>([core.id]);
  const parentMap = new Map<string, string | null>([[core.id, null]]);
  const queue: CubivoreBlock[] = [core];

  while (queue.length > 0) {
    const cur = queue.shift()!;
    for (const dir of CARDINAL_DIRECTIONS) {
      const nk = coordKey([
        cur.coord[0] + dir.delta[0],
        cur.coord[1] + dir.delta[1],
        cur.coord[2] + dir.delta[2],
      ]);
      const nb = byKey.get(nk);
      if (nb && !visited.has(nb.id)) {
        visited.add(nb.id);
        parentMap.set(nb.id, cur.id);
        queue.push(nb);
      }
    }
  }

  return remaining.map((b) => ({
    ...b,
    parentId: parentMap.get(b.id) ?? null,
  }));
}

/**
 * Builds the hierarchical 3D skeleton tree rooted at `core` and classifies every block's
 * independent skeletal joint role (`core`, `leg`, `tail`, `neck`, `wing`, `crest`).
 */
export function analyzeSkeleton(blocks: CubivoreBlock[]): SkeletonAnalysis {
  const safeBlocks = blocks.length > 0 ? blocks : [];
  const core = safeBlocks.find((b) => b.id === 'core') ?? safeBlocks[0];

  let minGx = 0;
  let maxGx = 0;
  let minGy = 0;
  let maxGy = 0;
  let minGz = 0;
  let maxGz = 0;
  for (const b of safeBlocks) {
    if (b.coord[0] < minGx) minGx = b.coord[0];
    if (b.coord[0] > maxGx) maxGx = b.coord[0];
    if (b.coord[1] < minGy) minGy = b.coord[1];
    if (b.coord[1] > maxGy) maxGy = b.coord[1];
    if (b.coord[2] < minGz) minGz = b.coord[2];
    if (b.coord[2] > maxGz) maxGz = b.coord[2];
  }

  // Build adjacency-guaranteed parent->children map rooted at core
  const byId = new Map(safeBlocks.map((b) => [b.id, b]));
  const childrenMap = new Map<string, CubivoreBlock[]>();
  const placed = new Set<string>(core ? [core.id] : []);

  for (const b of safeBlocks) {
    if (!core || b.id === core.id) continue;
    const parent = b.parentId ? byId.get(b.parentId) : undefined;
    if (parent && isAdjacentCoord(parent.coord, b.coord)) {
      const list = childrenMap.get(parent.id) ?? [];
      list.push(b);
      childrenMap.set(parent.id, list);
      placed.add(b.id);
    }
  }

  // Safety fallback: connect any unplaced adjacent blocks via BFS so tree never drops a node
  if (core && placed.size < safeBlocks.length) {
    const queue = Array.from(placed).map((id) => byId.get(id)!);
    while (queue.length > 0) {
      const cur = queue.shift()!;
      for (const b of safeBlocks) {
        if (!placed.has(b.id) && isAdjacentCoord(cur.coord, b.coord)) {
          placed.add(b.id);
          const list = childrenMap.get(cur.id) ?? [];
          list.push(b);
          childrenMap.set(cur.id, list);
          queue.push(b);
        }
      }
    }
  }

  const hasDownwardChild = (blockId: string): boolean => {
    const kids = childrenMap.get(blockId) ?? [];
    const cur = byId.get(blockId);
    if (!cur) return false;
    return kids.some((k) => k.coord[1] < cur.coord[1]);
  };

  const classifyRole = (block: CubivoreBlock, dir: GridCoord): SkeletonRole => {
    if (!core || block.id === core.id) return 'core';
    const [gx, gy, gz] = block.coord;
    const [, dy, dz] = dir;

    if (dy < 0) return 'leg';
    if (gy === minGy && Math.abs(gx) >= 1) return 'leg';
    if (Math.abs(gx) >= 1 && gy > minGy) {
      return hasDownwardChild(block.id) ? 'leg' : 'wing';
    }
    if (dz > 0 || (gz > 0 && dy === 0)) return 'neck';
    if (dz < 0 || (gz < 0 && dy === 0)) return 'tail';
    return 'crest';
  };

  const roleCounts: Record<SkeletonRole, number> = {
    core: 0,
    leg: 0,
    tail: 0,
    neck: 0,
    wing: 0,
    crest: 0,
  };
  const nodes: SkeletonTreeNode[] = [];

  const buildNode = (blk: CubivoreBlock, depth: number, parentCoord: GridCoord | null): SkeletonTreeNode => {
    const dir: GridCoord = parentCoord
      ? [blk.coord[0] - parentCoord[0], blk.coord[1] - parentCoord[1], blk.coord[2] - parentCoord[2]]
      : [0, 0, 0];
    const role = classifyRole(blk, dir);
    roleCounts[role] += 1;
    const kids = (childrenMap.get(blk.id) ?? []).map((child) => buildNode(child, depth + 1, blk.coord));
    const node: SkeletonTreeNode = {
      block: blk,
      depth,
      dirFromParent: dir,
      role,
      children: kids,
    };
    nodes.push(node);
    return node;
  };

  const root = core
    ? buildNode(core, 0, null)
    : ({
        block: { id: 'core', coord: [0, 0, 0], parentId: null, bear: {} as CatalogItem, material: 'auto' },
        depth: 0,
        dirFromParent: [0, 0, 0],
        role: 'core',
        children: [],
      } as SkeletonTreeNode);

  return {
    root,
    nodes,
    minGx,
    maxGx,
    minGy,
    maxGy,
    minGz,
    maxGz,
    spanX: maxGx - minGx + 1,
    spanY: maxGy - minGy + 1,
    spanZ: maxGz - minGz + 1,
    roleCounts,
  };
}

/**
 * Classifies any connected 1–9 block shape into a dynamic Cubivore locomotion gait & physics profile!
 */
export function getCubivoreGait(blocks: CubivoreBlock[]): CubivoreGaitProfile {
  const count = blocks.length;
  if (count <= 1) {
    return {
      id: 'roller',
      name: '1-Block Tumble Roller',
      description: 'Rolls face-over-face with crisp edge pivots & nimble hops.',
      speedMult: 1.0,
      jumpMult: 1.0,
      dashMult: 1.48,
      reachMult: 1.0,
      canDoubleJump: false,
    };
  }

  const skel = analyzeSkeleton(blocks);
  const { leg, wing, tail, neck, crest } = skel.roleCounts;
  const reachMult = Number((1 + (count - 1) * 0.055 + (skel.spanX - 1) * 0.03).toFixed(2));
  const canDoubleJump = wing >= 2 || skel.spanY >= 2 || count >= 5;

  if (wing >= 2) {
    return {
      id: 'winged',
      name: `${count}-Block Winged Dragon`,
      description: 'Articulated flapping wings flare mid-air with gliding vaults & Double Jump!',
      speedMult: Number((1.12 + Math.min(0.14, wing * 0.03)).toFixed(2)),
      jumpMult: Number((1.22 + Math.min(0.14, wing * 0.035)).toFixed(2)),
      dashMult: Number((1.72 + neck * 0.05).toFixed(2)),
      reachMult,
      canDoubleJump: true,
    };
  }

  if (leg >= 5) {
    return {
      id: 'walker',
      name: `${count}-Block Arachnid Walker`,
      description: 'Multi-legged articulated scurry with blazing ground speed & snappy pivots!',
      speedMult: Number((1.22 + Math.min(0.14, (leg - 4) * 0.035)).toFixed(2)),
      jumpMult: 1.12,
      dashMult: 1.82,
      reachMult,
      canDoubleJump,
    };
  }

  if (skel.spanY >= 3 && leg <= 1) {
    return {
      id: 'totem',
      name: `${count}-Block Spire Totem`,
      description: 'Towering pendulum sway with sky-high Totem Vault jumps & Double Jump!',
      speedMult: 1.02,
      jumpMult: Number((1.28 + Math.min(0.12, crest * 0.04)).toFixed(2)),
      dashMult: 1.56,
      reachMult,
      canDoubleJump: true,
    };
  }

  if (tail >= 2 && leg === 0) {
    return {
      id: 'serpent',
      name: `${count}-Block Serpentine Stalker`,
      description: 'Phase-lagged slithering wave spine with explosive forward Chomp-Lunge!',
      speedMult: 1.18,
      jumpMult: 1.14,
      dashMult: Number((1.84 + tail * 0.04).toFixed(2)),
      reachMult,
      canDoubleJump,
    };
  }

  if (count >= 7 && (crest >= 2 || leg < 4)) {
    return {
      id: 'apex',
      name: `${count}-Block Apex Colossus`,
      description: 'Massive articulated Cubivore titan with thundering strides, Chomp-Lunge & Double Jump!',
      speedMult: 1.18,
      jumpMult: 1.16,
      dashMult: 1.88,
      reachMult,
      canDoubleJump: true,
    };
  }

  if (leg >= 2) {
    return {
      id: 'quadruped',
      name: `${count}-Block Quadruped Beast`,
      description: 'Full alternating limb gallop with strong top speed & Pounce Dash!',
      speedMult: 1.22,
      jumpMult: 1.12,
      dashMult: 1.76,
      reachMult,
      canDoubleJump,
    };
  }

  return {
    id: 'loper',
    name: `${count}-Block Loping Chimera`,
    description: 'Springy articulated Cubivore bounds with independently animated joints!',
    speedMult: Number((1.08 + Math.min(0.12, (count - 1) * 0.025)).toFixed(2)),
    jumpMult: Number((1.16 + Math.min(0.12, crest * 0.04)).toFixed(2)),
    dashMult: Number((1.62 + neck * 0.06).toFixed(2)),
    reachMult,
    canDoubleJump,
  };
}
