import type { ContentEdition } from '../types';
import { pickBossArchetypeForStage, type BossPuzzleArchetype } from './aiLevelGenerator';

/** Official Musical Bears YouTube Shorts & Episodes Playlist */
export const OFFICIAL_YOUTUBE_PLAYLIST_ID = 'PL5OooRaOCv0YR3BvDksBvh7ryg4avQXV9';
export const PILOT_MUSICAL_VIDEO_ID = 'C3a5XBw_uLM';

export interface YouTubeTrackVersion {
  label: string;
  /** Either a direct 11-char YouTube videoId, or '' to play by playlist index. */
  videoId: string;
}

export interface BearTrackEntry {
  bearNumber: number;
  title: string;
  playlistIndex: number; // 0-based index in playlist
  versions: YouTubeTrackVersion[];
  activeVersionIndex: number;
  edition: ContentEdition;
}

export interface InBetweenEpisode {
  id: 'episode.000' | 'episode.-001' | 'episode.-002';
  afterBear: number; // 27, 53 (+26), 80 (+27)
  title: string;
  subtitle: string;
  versions: YouTubeTrackVersion[];
  activeVersionIndex: number;
}

export interface LicensingChipSlot {
  zoneId: string;
  label: string;
  artistName: string;
  youtubeVideoId: string;
  edition: ContentEdition;
  active: boolean;
}

export interface MusicalAdminConfig {
  playlistId: string;
  editionMode: ContentEdition;
  /** Custom overrides per Bear # (e.g. multiple versions of a short song). */
  bearOverrides: Record<number, { title?: string; versions: YouTubeTrackVersion[]; activeVersionIndex: number }>;
  /** Custom overrides for long-form In-Between Realm episodes. */
  episodes: InBetweenEpisode[];
  /** Future Licensing Chip music zone slots. */
  licensingChips: LicensingChipSlot[];
}

const ADMIN_STORAGE_KEY = 'musical_bears_admin_config_v1';

export const DEFAULT_IN_BETWEEN_EPISODES: InBetweenEpisode[] = [
  {
    id: 'episode.000',
    afterBear: 27,
    title: 'episode.000 — The In-Between Realm',
    subtitle: 'Negative Zone · Plays continuously until you conquer the Boss & Puzzle!',
    versions: [{ label: 'Original Cut (Pilot / Playlist)', videoId: PILOT_MUSICAL_VIDEO_ID }],
    activeVersionIndex: 0,
  },
  {
    id: 'episode.-001',
    afterBear: 53,
    title: 'episode.-001 — The In-Between Realm II',
    subtitle: 'Negative Zone · 26 Bears past episode.000',
    versions: [{ label: 'Playlist / Upcoming Upload', videoId: '' }],
    activeVersionIndex: 0,
  },
  {
    id: 'episode.-002',
    afterBear: 80,
    title: 'episode.-002 — The In-Between Realm III',
    subtitle: 'Negative Zone · 27 Bears past episode.-001 (In Production)',
    versions: [{ label: 'Unassigned Slot', videoId: '' }],
    activeVersionIndex: 0,
  },
];

export const DEFAULT_ADMIN_CONFIG: MusicalAdminConfig = {
  playlistId: OFFICIAL_YOUTUBE_PLAYLIST_ID,
  editionMode: 'kids_11plus',
  bearOverrides: {},
  episodes: DEFAULT_IN_BETWEEN_EPISODES,
  licensingChips: [
    { zoneId: 'chip-slot-1', label: 'Licensing Chip Slot #1', artistName: 'Open Zone Slot', youtubeVideoId: '', edition: 'kids_11plus', active: false },
    { zoneId: 'chip-slot-2', label: 'Licensing Chip Slot #2', artistName: 'Open Zone Slot', youtubeVideoId: '', edition: 'adult', active: false },
  ],
};

export function loadMusicalAdminConfig(): MusicalAdminConfig {
  try {
    const raw = window.localStorage.getItem(ADMIN_STORAGE_KEY);
    if (!raw) return DEFAULT_ADMIN_CONFIG;
    const parsed = JSON.parse(raw) as Partial<MusicalAdminConfig>;
    return {
      playlistId: parsed.playlistId || OFFICIAL_YOUTUBE_PLAYLIST_ID,
      editionMode: parsed.editionMode === 'adult' ? 'adult' : 'kids_11plus',
      bearOverrides: parsed.bearOverrides || {},
      episodes: Array.isArray(parsed.episodes) && parsed.episodes.length > 0 ? parsed.episodes : DEFAULT_IN_BETWEEN_EPISODES,
      licensingChips: Array.isArray(parsed.licensingChips) ? parsed.licensingChips : DEFAULT_ADMIN_CONFIG.licensingChips,
    };
  } catch {
    return DEFAULT_ADMIN_CONFIG;
  }
}

export function saveMusicalAdminConfig(cfg: MusicalAdminConfig): void {
  try {
    window.localStorage.setItem(ADMIN_STORAGE_KEY, JSON.stringify(cfg));
  } catch {
    // Ignore storage quota errors
  }
}

/**
 * Adventure Progression Math:
 * - Each Level has 10 Bears (Sections 1..10). Every 10th Bear is a Boss Fight!
 * - After Bear 27 -> In-Between Realm (episode.000).
 * - After Bear 53 (27 + 26) -> In-Between Realm (episode.-001).
 * - After Bear 80 (53 + 27) -> In-Between Realm (episode.-002).
 */
export interface AdventureStageInfo {
  bearNumber: number; // 1..100+
  levelNumber: number; // Math.ceil(bearNumber / 10)
  sectionInLevel: number; // 1..10
  isBossStage: boolean; // every 10th bear OR In-Between Realm
  bossKind: BossPuzzleArchetype;
  isInBetweenRealm: boolean;
  episode: InBetweenEpisode | null;
  biome: 'aurora' | 'sepia' | 'swamp' | 'afterparty' | 'negative';
  difficultyTier: number;
}

export function getInBetweenEpisodeForBear(
  bearNumber: number,
  inBetweenPending: boolean,
  config: MusicalAdminConfig
): InBetweenEpisode | null {
  if (!inBetweenPending) return null;
  // Exact 27, 53 (+26), 80 (+27) cadence!
  const ep = config.episodes.find((e) => e.afterBear === bearNumber);
  return ep ?? null;
}

export function isMilestoneBeforeInBetween(bearNumber: number): boolean {
  // 27, 53 (+26), 80 (+27), 106 (+26)...
  if (bearNumber < 27) return false;
  let cur = 27;
  let nextStep = 26;
  while (cur < bearNumber) {
    cur += nextStep;
    nextStep = nextStep === 26 ? 27 : 26;
  }
  return cur === bearNumber;
}

export function getAdventureStageInfo(
  bearNumber: number,
  inBetweenRealm: boolean,
  config: MusicalAdminConfig
): AdventureStageInfo {
  const safeBear = Math.max(1, Math.floor(bearNumber));
  const levelNumber = Math.floor((safeBear - 1) / 10) + 1;
  const sectionInLevel = ((safeBear - 1) % 10) + 1;
  const episode = inBetweenRealm ? getInBetweenEpisodeForBear(safeBear, true, config) : null;
  const isInBetweenRealm = Boolean(inBetweenRealm && episode);
  const isBossStage = isInBetweenRealm || safeBear % 10 === 0;
  // Unique rotating Boss Puzzle archetype per boss & In-Between Realm so no two boss encounters feel the same
  const bossKind: BossPuzzleArchetype = pickBossArchetypeForStage(safeBear, isInBetweenRealm);

  const normalBiomes: Array<'aurora' | 'sepia' | 'swamp' | 'afterparty'> = [
    'aurora',
    'sepia',
    'swamp',
    'afterparty',
  ];
  const biome = isInBetweenRealm ? 'negative' : normalBiomes[(levelNumber - 1) % normalBiomes.length];

  return {
    bearNumber: safeBear,
    levelNumber,
    sectionInLevel,
    isBossStage,
    bossKind,
    isInBetweenRealm,
    episode,
    biome,
    difficultyTier: isInBetweenRealm ? levelNumber + 2 : levelNumber,
  };
}

/** Builds an autoplaying YouTube embed URL (with loop support for boss fights & In-Between Realm). */
export function buildYouTubeEmbedUrl(
  config: MusicalAdminConfig,
  opts: { bearNumber: number; episode?: InBetweenEpisode | null; loop?: boolean; muted?: boolean }
): { embedUrl: string; watchUrl: string; title: string; versionLabel: string; versions: YouTubeTrackVersion[]; activeIndex: number } {
  const loop = opts.loop ?? false;
  const muteParam = opts.muted ? '1' : '0';

  if (opts.episode) {
    const versions = opts.episode.versions.length > 0 ? opts.episode.versions : [{ label: 'Playlist', videoId: '' }];
    const activeIndex = Math.min(versions.length - 1, Math.max(0, opts.episode.activeVersionIndex));
    const chosen = versions[activeIndex];
    if (chosen.videoId) {
      const vid = chosen.videoId.trim();
      return {
        embedUrl: `https://www.youtube.com/embed/${vid}?autoplay=1&mute=${muteParam}&rel=0&modestbranding=1${loop ? `&loop=1&playlist=${vid}` : ''}`,
        watchUrl: `https://www.youtube.com/watch?v=${vid}`,
        title: opts.episode.title,
        versionLabel: chosen.label,
        versions,
        activeIndex,
      };
    }
    const idx = Math.max(0, opts.episode.afterBear);
    return {
      embedUrl: `https://www.youtube.com/embed/videoseries?list=${config.playlistId}&index=${idx}&autoplay=1&mute=${muteParam}&rel=0&modestbranding=1${loop ? '&loop=1' : ''}`,
      watchUrl: `https://www.youtube.com/playlist?list=${config.playlistId}`,
      title: opts.episode.title,
      versionLabel: chosen.label,
      versions,
      activeIndex,
    };
  }

  const override = config.bearOverrides[opts.bearNumber];
  const versions: YouTubeTrackVersion[] =
    override && override.versions.length > 0
      ? override.versions
      : [{ label: `Short #${opts.bearNumber}`, videoId: '' }];
  const activeIndex = override
    ? Math.min(versions.length - 1, Math.max(0, override.activeVersionIndex))
    : 0;
  const chosen = versions[activeIndex];
  const title = override?.title || `Musical Bear #${opts.bearNumber}`;

  if (chosen.videoId) {
    const vid = chosen.videoId.trim();
    return {
      embedUrl: `https://www.youtube.com/embed/${vid}?autoplay=1&mute=${muteParam}&rel=0&modestbranding=1${loop ? `&loop=1&playlist=${vid}` : ''}`,
      watchUrl: `https://www.youtube.com/watch?v=${vid}`,
      title,
      versionLabel: chosen.label,
      versions,
      activeIndex,
    };
  }

  // Direct ordered playlist short playback (0-based index = bearNumber - 1)
  const playlistIdx = Math.max(0, opts.bearNumber - 1);
  return {
    embedUrl: `https://www.youtube.com/embed/videoseries?list=${config.playlistId}&index=${playlistIdx}&autoplay=1&mute=${muteParam}&rel=0&modestbranding=1${loop ? '&loop=1' : ''}`,
    watchUrl: `https://www.youtube.com/playlist?list=${config.playlistId}`,
    title,
    versionLabel: chosen.label,
    versions,
    activeIndex,
  };
}
