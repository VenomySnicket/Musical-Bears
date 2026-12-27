#!/usr/bin/env node
/**
 * Fishes individual video IDs and titles out of a YouTube playlist HTML page
 * (ytInitialData -> lockupViewModel / playlistVideoRenderer) into src/data/playlistVideos.json.
 * Avoids lazy-loading YouTube's videoseries iframe so every Bear & Episode plays its exact videoId.
 */
import fs from 'node:fs';
import path from 'node:path';

const PLAYLIST_ID = process.argv[2] || 'PL5OooRaOCv0YR3BvDksBvh7ryg4avQXV9';
const OUT_PATH = path.resolve(process.cwd(), 'src/data/playlistVideos.json');

function parsePlaylistHtml(html, playlistId) {
  const match =
    html.match(/var ytInitialData = (\{[\s\S]*?\});<\/script>/) ||
    html.match(/ytInitialData\s*=\s*(\{[\s\S]*?\});/);
  if (!match) {
    throw new Error('Could not locate ytInitialData in playlist HTML');
  }
  const data = JSON.parse(match[1]);
  const rawItems = [];

  const walk = (obj) => {
    if (!obj || typeof obj !== 'object') return;
    if (Array.isArray(obj)) {
      for (const x of obj) walk(x);
      return;
    }
    if (obj.lockupViewModel) {
      const lvm = obj.lockupViewModel;
      const vid = lvm.contentId || '';
      const title = lvm.metadata?.lockupMetadataViewModel?.title?.content || '';
      if (vid && vid.length === 11) rawItems.push({ videoId: vid, title });
    } else if (obj.playlistVideoRenderer) {
      const r = obj.playlistVideoRenderer;
      const vid = r.videoId || '';
      const title =
        (r.title?.runs || []).map((x) => x.text || '').join('') ||
        r.title?.simpleText ||
        '';
      if (vid && vid.length === 11) rawItems.push({ videoId: vid, title });
    }
    for (const v of Object.values(obj)) walk(v);
  };
  walk(data);

  const seen = new Set();
  const videos = [];
  const byBearNumber = {};
  const episodes = {};
  const bearRe = /#(\d+)\s*[•—–-]\s*(.+?)(?:\s*#shorts)?$/i;
  const epRe = /Ep\.?\s*(-?\d{3})\b/i;

  for (const it of rawItems) {
    if (seen.has(it.videoId)) continue;
    seen.add(it.videoId);
    const title = (it.title || '').trim();
    const bm = title.match(bearRe);
    if (bm) {
      const bearNumber = Number(bm[1]);
      const shortTitle = bm[2].trim();
      const entry = {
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
      const entry = {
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

async function main() {
  const url = `https://www.youtube.com/playlist?list=${encodeURIComponent(PLAYLIST_ID)}`;
  const resp = await fetch(url, {
    headers: {
      'User-Agent':
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36',
      'Accept-Language': 'en-US,en;q=0.9',
    },
  });
  if (!resp.ok) {
    throw new Error(`HTTP ${resp.status} fetching playlist`);
  }
  const html = await resp.text();
  const manifest = parsePlaylistHtml(html, PLAYLIST_ID);
  if (manifest.totalVideos === 0) {
    throw new Error('Parsed 0 videos from playlist HTML; keeping existing manifest');
  }
  fs.writeFileSync(OUT_PATH, JSON.stringify(manifest, null, 2) + '\n', 'utf8');
  console.log(
    `Fished ${manifest.totalVideos} individual videos (${Object.keys(manifest.byBearNumber).length} shorts, ${Object.keys(manifest.episodes).length} episodes) -> ${OUT_PATH}`
  );
}

main().catch((err) => {
  console.warn('[fish-playlist] Skipping update:', err.message);
  process.exit(0);
});
