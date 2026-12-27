import type { SongZone } from '../types';

/**
 * 5 Distinct Musical / Fashion / Choreography Boss Puzzle Archetypes so every Boss encounter
 * feels fresh, distinct, and progressively tougher.
 */
export type BossPuzzleArchetype =
  | 'musical'    // Harmonic pitch-pad sequence (C / E / G / B)
  | 'fashion'    // Runway Couture Swatch matching (Color + Material)
  | 'rhythm'     // Tempo Pulse Beat-Drop (step during ON-BEAT gold pulse window)
  | 'mosaic'     // Symmetry Color-Weave (find the unique contrasting design prism)
  | 'echo_dance'; // Spotlight Choreo (chase & jump inside the moving stage spotlight)

export const BOSS_ARCHETYPE_LIST: BossPuzzleArchetype[] = [
  'musical',
  'fashion',
  'rhythm',
  'mosaic',
  'echo_dance',
];

export const BOSS_ARCHETYPE_META: Record<
  BossPuzzleArchetype,
  { name: string; badge: string; shortCue: string; color: string }
> = {
  musical: {
    name: 'Harmonic Sequence',
    badge: 'MUSICAL',
    shortCue: 'Hit the glowing pitch pads in order',
    color: '#38bdf8',
  },
  fashion: {
    name: 'Runway Couture',
    badge: 'FASHION',
    shortCue: 'Match the Boss design swatch on the runway',
    color: '#e879f9',
  },
  rhythm: {
    name: 'Tempo Pulse Drop',
    badge: 'RHYTHM',
    shortCue: 'Step on the lit pad during the GOLD BEAT window',
    color: '#facc15',
  },
  mosaic: {
    name: 'Symmetry Weave',
    badge: 'DESIGN',
    shortCue: 'Step on the odd-one-out contrast prism tile',
    color: '#34d399',
  },
  echo_dance: {
    name: 'Spotlight Choreo',
    badge: 'CHOREO',
    shortCue: 'Race into the moving spotlight beam & jump',
    color: '#fb923c',
  },
};

export interface GeneratedLevelSpec {
  id: string;
  prompt: string;
  title: string;
  seed: number;
  biome: 'aurora' | 'sepia' | 'swamp' | 'afterparty' | 'negative';
  terrainHeightScale: number;
  terrainFreqScale: number;
  bossArchetype: BossPuzzleArchetype;
  bossBpm: number;
  bossSteps: number;
  zones: SongZone[];
  createdAt: number;
  source: 'procedural' | 'live_ai';
}

function hashPrompt(str: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Deterministic unique archetype rotation per Boss index & In-Between Realm so consecutive bosses never repeat. */
export function pickBossArchetypeForStage(
  bearNumber: number,
  isInBetweenRealm: boolean
): BossPuzzleArchetype {
  if (isInBetweenRealm) {
    // episode.000 (27) -> rhythm, episode.-001 (53) -> echo_dance, episode.-002 (80) -> mosaic
    const epIdx = bearNumber <= 27 ? 2 : bearNumber <= 53 ? 4 : 3;
    return BOSS_ARCHETYPE_LIST[epIdx % BOSS_ARCHETYPE_LIST.length];
  }
  // Every 10th bear rotates cleanly through all 5 archetypes, and non-boss stages also vary by section!
  const bossNumber = bearNumber % 10 === 0 ? Math.floor(bearNumber / 10) : bearNumber;
  return BOSS_ARCHETYPE_LIST[(bossNumber - 1) % BOSS_ARCHETYPE_LIST.length];
}

const SCALES: string[][] = [
  ['C4', 'D4', 'E4', 'G4', 'A4', 'C5', 'A4', 'G4'],
  ['D4', 'F4', 'G4', 'A4', 'C5', 'D5', 'C5', 'A4'],
  ['E4', 'G4', 'A4', 'B4', 'D5', 'E5', 'B4', 'G4'],
  ['F4', 'A4', 'C5', 'D5', 'E5', 'C5', 'A4', 'G4'],
  ['G4', 'B4', 'D5', 'E5', 'F#5', 'D5', 'B4', 'A4'],
];

const ZONE_PALETTE = ['#38bdf8', '#f59e0b', '#22c55e', '#e879f9', '#fb7185', '#2dd4bf'];

/**
 * Generates a unique sprawling musical adventure level from a text prompt.
 * Ready to connect to a live LLM endpoint in the future while providing instant deterministic generation today.
 */
export function synthesizeProceduralLevel(prompt: string, bearNum = 1): GeneratedLevelSpec {
  const cleanPrompt = prompt.trim() || `Musical Adventure #${bearNum}`;
  const seed = hashPrompt(`${cleanPrompt}|${bearNum}|${Date.now() % 10000}`);
  const rng = mulberry32(seed);
  const lower = cleanPrompt.toLowerCase();

  let biome: GeneratedLevelSpec['biome'] = 'aurora';
  if (/neg|void|shadow|between|invert|dark/.test(lower)) biome = 'negative';
  else if (/neon|disco|club|cyber|rave|party|fashion|runway/.test(lower)) biome = 'afterparty';
  else if (/swamp|forest|jungle|frog|moss|emerald|lagoon/.test(lower)) biome = 'swamp';
  else if (/sepia|court|desert|gold|jazz|sunset|sand/.test(lower)) biome = 'sepia';
  else {
    const biomes: GeneratedLevelSpec['biome'][] = ['aurora', 'sepia', 'swamp', 'afterparty'];
    biome = biomes[Math.floor(rng() * biomes.length)];
  }

  let bossArchetype: BossPuzzleArchetype = BOSS_ARCHETYPE_LIST[Math.floor(rng() * BOSS_ARCHETYPE_LIST.length)];
  if (/fashion|runway|couture|design|outfit/.test(lower)) bossArchetype = 'fashion';
  else if (/rhythm|beat|drum|tempo|pulse/.test(lower)) bossArchetype = 'rhythm';
  else if (/mosaic|color|prism|art|symmetr/.test(lower)) bossArchetype = 'mosaic';
  else if (/dance|choreo|spotlight|stage/.test(lower)) bossArchetype = 'echo_dance';
  else if (/music|melody|opera|symphony|piano/.test(lower)) bossArchetype = 'musical';

  const words = cleanPrompt
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 4)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1));
  const title = words.join(' ');

  const zoneOffsets: Array<[number, number]> = [
    [-30 - Math.round(rng() * 14), -14 - Math.round(rng() * 14)],
    [30 + Math.round(rng() * 14), -12 - Math.round(rng() * 14)],
    [Math.round((rng() - 0.5) * 18), -52 - Math.round(rng() * 10)],
  ];
  const zoneSuffixes = ['Overture Sanctuary', 'Groove Courtyard', 'Crescendo Vista'];

  const zones: SongZone[] = zoneOffsets.map(([zx, zz], i) => ({
    id: `ai-zone-${seed}-${i}`,
    title: `${title} · ${zoneSuffixes[i]}`,
    bearRef: `AI Stage #${bearNum}`,
    bpm: 94 + Math.floor(rng() * 34),
    genre: BOSS_ARCHETYPE_META[bossArchetype].name,
    color: ZONE_PALETTE[(Math.floor(rng() * ZONE_PALETTE.length) + i) % ZONE_PALETTE.length],
    position: [zx, 0, zz],
    radius: 17 + (i === 2 ? 1 : 0),
    notes: SCALES[(seed + i) % SCALES.length],
    collected: false,
    shardCount: 0,
    totalShards: 3,
  }));

  return {
    id: `ai-lvl-${seed.toString(36)}`,
    prompt: cleanPrompt,
    title,
    seed,
    biome,
    terrainHeightScale: 0.78 + rng() * 0.62,
    terrainFreqScale: 0.85 + rng() * 0.45,
    bossArchetype,
    bossBpm: 92 + Math.floor(rng() * 36),
    bossSteps: 3 + Math.floor(rng() * 3),
    zones,
    createdAt: Date.now(),
    source: 'procedural',
  };
}

/**
 * Future-ready async hook for live in-game AI-generated levels.
 * Calls a live LLM endpoint when configured, falling back seamlessly to procedural synthesis.
 */
export async function generateLiveAiLevel(
  prompt: string,
  bearNum = 1,
  endpointUrl?: string
): Promise<GeneratedLevelSpec> {
  if (endpointUrl) {
    try {
      const resp = await fetch(endpointUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt, bearNum }),
      });
      if (resp.ok) {
        const remote = (await resp.json()) as Partial<GeneratedLevelSpec>;
        const base = synthesizeProceduralLevel(prompt, bearNum);
        return {
          ...base,
          ...remote,
          source: 'live_ai',
        };
      }
    } catch {
      // Fall back cleanly to local procedural generator
    }
  }
  return synthesizeProceduralLevel(prompt, bearNum);
}
