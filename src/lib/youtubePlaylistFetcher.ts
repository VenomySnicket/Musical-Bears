import bundledManifest from '../data/playlistVideos.json';

export interface FishedPlaylistVideo {
  playlistPosition: number;
  videoId: string;
  bearNumber?: number;
  episodeId?: string | null;
  title: string;
  fullTitle: string;
  kind: 'short' | 'episode';
}

export interface FishedPlaylistManifest {
  playlistId: string;
  fetchedAt: string;
  totalVideos: number;
  byBearNumber: Record<string, FishedPlaylistVideo>;
  episodes: Record<string, FishedPlaylistVideo>;
  videos: FishedPlaylistVideo[];
}

const CACHE_KEY = 'musical_bears_fished_playlist_v1';

/** Parses individual YouTube video entries out of raw YouTube playlist HTML (ytInitialData). */
export function parseYouTubePlaylistHtml(html: string, playlistId: string): FishedPlaylistManifest | null {
  const match =
    html.match(/var ytInitialData = (\{[\s\S]*?\});<\/script>/) ||
    html.match(/ytInitialData\s*=\s*(\{[\s\S]*?\});/);
  if (!match) return null;

  let data: unknown;
  try {
    data = JSON.parse(match[1]);
  } catch {
    return null;
  }

  const rawItems: Array<{ videoId: string; title: string }> = [];
  const walk = (obj: unknown) => {
    if (!obj || typeof obj !== 'object') return;
    if (Array.isArray(obj)) {
      for (const x of obj) walk(x);
      return;
    }
    const rec = obj as Record<string, unknown>;
    if (rec.lockupViewModel && typeof rec.lockupViewModel === 'object') {
      const lvm = rec.lockupViewModel as {
        contentId?: string;
        metadata?: { lockupMetadataViewModel?: { title?: { content?: string } } };
      };
      const vid = lvm.contentId || '';
      const title = lvm.metadata?.lockupMetadataViewModel?.title?.content || '';
      if (vid.length === 11) rawItems.push({ videoId: vid, title });
    } else if (rec.playlistVideoRenderer && typeof rec.playlistVideoRenderer === 'object') {
      const r = rec.playlistVideoRenderer as {
        videoId?: string;
        title?: { runs?: Array<{ text?: string }>; simpleText?: string };
      };
      const vid = r.videoId || '';
      const title =
        (r.title?.runs || []).map((x) => x.text || '').join('') ||
        r.title?.simpleText ||
        '';
      if (vid.length === 11) rawItems.push({ videoId: vid, title });
    }
    for (const v of Object.values(rec)) walk(v);
  };
  walk(data);

  if (rawItems.length === 0) return null;

  const seen = new Set<string>();
  const videos: FishedPlaylistVideo[] = [];
  const byBearNumber: Record<string, FishedPlaylistVideo> = {};
  const episodes: Record<string, FishedPlaylistVideo> = {};
  const bearRe = /#(\d+)\s*[•—–-]\s*(.+?)(?:\s*#shorts)?$/i;
  const epRe = /Ep\.?\s*(-?\d{3})\b/i;

  for (const it of rawItems) {
    if (seen.has(it.videoId)) continue;
    seen.add(it.videoId);
    const title = it.title.trim();
    const bm = title.match(bearRe);
    if (bm) {
      const bearNumber = Number(bm[1]);
      const shortTitle = bm[2].trim();
      const entry: FishedPlaylistVideo = {
        playlistPosition: videos.length,
        videoId: it.videoId,
        bearNumber,
        title: `#${bearNumber} • ${shortTitle}`,
        fullTitle: title,
        kind: 'short',
      };
      videos.push(entry);
      byBearNumber[String(bearNumber)] = entry;
    } else {
      const em = title.match(epRe);
      const episodeId = em ? `episode.${em[1]}` : null;
      const entry: FishedPlaylistVideo = {
        playlistPosition: videos.length,
        videoId: it.videoId,
        episodeId,
        title,
        fullTitle: title,
        kind: 'episode',
      };
      videos.push(entry);
      if (episodeId) episodes[episodeId] = entry;
    }
  }

  return {
    playlistId,
    fetchedAt: new Date().toISOString(),
    totalVideos: videos.length,
    byBearNumber,
    episodes,
    videos,
  };
}

/** Parses YouTube Atom RSS XML (`feeds/videos.xml?playlist_id=...`) into individual videos. */
export function parseYouTubePlaylistXml(xml: string, playlistId: string): FishedPlaylistManifest | null {
  const entryMatches = Array.from(xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g));
  if (entryMatches.length === 0) return null;

  const videos: FishedPlaylistVideo[] = [];
  const byBearNumber: Record<string, FishedPlaylistVideo> = {};
  const episodes: Record<string, FishedPlaylistVideo> = {};
  const bearRe = /#(\d+)\s*[•—–-]\s*(.+?)(?:\s*#shorts)?$/i;
  const epRe = /Ep\.?\s*(-?\d{3})\b/i;

  for (const em of entryMatches) {
    const body = em[1];
    const vidMatch = body.match(/<yt:videoId>([^<]+)<\/yt:videoId>/);
    const titleMatch = body.match(/<title>([^<]+)<\/title>/);
    const videoId = vidMatch?.[1]?.trim() || '';
    const title = (titleMatch?.[1] || '')
      .replace(/&amp;/g, '&')
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .trim();
    if (videoId.length !== 11) continue;

    const bm = title.match(bearRe);
    if (bm) {
      const bearNumber = Number(bm[1]);
      const entry: FishedPlaylistVideo = {
        playlistPosition: videos.length,
        videoId,
        bearNumber,
        title: `#${bearNumber} • ${bm[2].trim()}`,
        fullTitle: title,
        kind: 'short',
      };
      videos.push(entry);
      byBearNumber[String(bearNumber)] = entry;
    } else {
      const epMatch = title.match(epRe);
      const episodeId = epMatch ? `episode.${epMatch[1]}` : null;
      const entry: FishedPlaylistVideo = {
        playlistPosition: videos.length,
        videoId,
        episodeId,
        title,
        fullTitle: title,
        kind: 'episode',
      };
      videos.push(entry);
      if (episodeId) episodes[episodeId] = entry;
    }
  }

  if (videos.length === 0) return null;
  return {
    playlistId,
    fetchedAt: new Date().toISOString(),
    totalVideos: videos.length,
    byBearNumber,
    episodes,
    videos,
  };
}

export function getBundledPlaylistManifest(): FishedPlaylistManifest {
  return bundledManifest as unknown as FishedPlaylistManifest;
}

/** Returns the active fished manifest (merging cached live-fished videos over the bundled fished catalog). */
export function getActivePlaylistManifest(playlistId: string): FishedPlaylistManifest {
  const bundled = getBundledPlaylistManifest();
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = window.localStorage.getItem(CACHE_KEY);
      if (raw) {
        const cached = JSON.parse(raw) as FishedPlaylistManifest;
        if (cached && cached.playlistId === playlistId && cached.totalVideos > 0) {
          return cached;
        }
      }
    }
  } catch {
    // Ignore storage issues
  }
  return bundled;
}

export function saveCachedPlaylistManifest(manifest: FishedPlaylistManifest): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(CACHE_KEY, JSON.stringify(manifest));
    }
  } catch {
    // Ignore storage quota issues
  }
}

/**
 * Live-fishes individual video IDs from the YouTube playlist in the browser using CORS-accessible
 * proxy endpoints + HTML/RSS parsers, merging any newly uploaded videos with our bundled catalog.
 */
export async function fishLiveYouTubePlaylist(playlistId: string): Promise<FishedPlaylistManifest> {
  const plUrl = `https://www.youtube.com/playlist?list=${encodeURIComponent(playlistId)}`;
  const rssUrl = `https://www.youtube.com/feeds/videos.xml?playlist_id=${encodeURIComponent(playlistId)}`;

  const endpoints = [
    { url: `https://api.allorigins.win/raw?url=${encodeURIComponent(plUrl)}`, kind: 'html' as const },
    { url: `https://corsproxy.io/?${encodeURIComponent(plUrl)}`, kind: 'html' as const },
    { url: `https://api.allorigins.win/raw?url=${encodeURIComponent(rssUrl)}`, kind: 'xml' as const },
  ];

  for (const ep of endpoints) {
    try {
      const resp = await fetch(ep.url);
      if (!resp.ok) continue;
      const text = await resp.text();
      const parsed =
        ep.kind === 'html'
          ? parseYouTubePlaylistHtml(text, playlistId)
          : parseYouTubePlaylistXml(text, playlistId);
      if (parsed && parsed.totalVideos > 0) {
        // Merge over bundled manifest if same playlist so RSS (15-item limit) never drops older videos
        const base = getBundledPlaylistManifest();
        if (parsed.playlistId === base.playlistId && parsed.totalVideos < base.totalVideos) {
          const mergedByBear = { ...base.byBearNumber, ...parsed.byBearNumber };
          const mergedEpisodes = { ...base.episodes, ...parsed.episodes };
          const byId = new Map<string, FishedPlaylistVideo>();
          for (const v of base.videos) byId.set(v.videoId, v);
          for (const v of parsed.videos) byId.set(v.videoId, v);
          const merged: FishedPlaylistManifest = {
            playlistId,
            fetchedAt: new Date().toISOString(),
            totalVideos: byId.size,
            byBearNumber: mergedByBear,
            episodes: mergedEpisodes,
            videos: Array.from(byId.values()),
          };
          saveCachedPlaylistManifest(merged);
          return merged;
        }
        saveCachedPlaylistManifest(parsed);
        return parsed;
      }
    } catch {
      // Try next endpoint
    }
  }

  return getActivePlaylistManifest(playlistId);
}
