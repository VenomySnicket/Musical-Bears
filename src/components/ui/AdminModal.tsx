import { useState } from 'react';
import { Compass, Plus, RefreshCw, Save, Settings, Sparkles, Trash2, Tv, X } from 'lucide-react';
import { useGameStore } from '../../lib/store';
import { OFFICIAL_YOUTUBE_PLAYLIST_ID, type YouTubeTrackVersion } from '../../lib/musicalAdventure';
import { fishLiveYouTubePlaylist, getActivePlaylistManifest } from '../../lib/youtubePlaylistFetcher';
import type { ContentEdition } from '../../types';

export function AdminModal() {
  const show = useGameStore((s) => s.showAdmin);
  const setShow = useGameStore((s) => s.setShowAdmin);
  const adminConfig = useGameStore((s) => s.adminConfig);
  const updateAdminConfig = useGameStore((s) => s.updateAdminConfig);
  const adventureBearNum = useGameStore((s) => s.adventureBearNum);
  const inBetweenRealm = useGameStore((s) => s.inBetweenRealm);
  const jumpToAdventureStage = useGameStore((s) => s.jumpToAdventureStage);
  const setToast = useGameStore((s) => s.setToast);

  const [playlistId, setPlaylistId] = useState(adminConfig.playlistId);
  const [editionMode, setEditionMode] = useState<ContentEdition>(adminConfig.editionMode);
  const [targetBear, setTargetBear] = useState<number>(adventureBearNum);
  const [versionLabel, setVersionLabel] = useState('Remix / Alt Cut');
  const [versionVideoId, setVersionVideoId] = useState('');
  const [selectedEpisodeId, setSelectedEpisodeId] = useState<'episode.000' | 'episode.-001' | 'episode.-002'>('episode.000');
  const [epVersionLabel, setEpVersionLabel] = useState('Director Cut');
  const [epVideoId, setEpVideoId] = useState('');
  const [syncing, setSyncing] = useState(false);
  const [, setSyncTick] = useState(0);

  if (!show) return null;

  const manifest = getActivePlaylistManifest(adminConfig.playlistId);
  const fishedBear = manifest.byBearNumber[String(targetBear)];
  const existingOverride = adminConfig.bearOverrides[targetBear];
  const currentBearVersions: YouTubeTrackVersion[] = existingOverride?.versions ?? [
    { label: fishedBear ? `Fished Short #${targetBear}` : `Upcoming #${targetBear}`, videoId: fishedBear?.videoId || '' },
  ];

  const handleSaveGlobal = () => {
    updateAdminConfig({
      ...adminConfig,
      playlistId: playlistId.trim() || OFFICIAL_YOUTUBE_PLAYLIST_ID,
      editionMode,
    });
  };

  const handleSyncPlaylist = async () => {
    setSyncing(true);
    try {
      const targetId = playlistId.trim() || OFFICIAL_YOUTUBE_PLAYLIST_ID;
      const updated = await fishLiveYouTubePlaylist(targetId);
      setSyncTick((n) => n + 1);
      setToast(`Fished ${updated.totalVideos} individual videos from playlist!`);
    } finally {
      setSyncing(false);
    }
  };

  const handleAddBearVersion = () => {
    const cleanId = versionVideoId.trim();
    const nextVersions: YouTubeTrackVersion[] = [
      ...currentBearVersions,
      { label: versionLabel.trim() || `Version ${currentBearVersions.length + 1}`, videoId: cleanId },
    ];
    updateAdminConfig({
      ...adminConfig,
      bearOverrides: {
        ...adminConfig.bearOverrides,
        [targetBear]: {
          title: existingOverride?.title || fishedBear?.title || `Musical Bear #${targetBear}`,
          versions: nextVersions,
          activeVersionIndex: nextVersions.length - 1,
        },
      },
    });
    setVersionVideoId('');
  };

  const handleSelectBearVersion = (idx: number) => {
    updateAdminConfig({
      ...adminConfig,
      bearOverrides: {
        ...adminConfig.bearOverrides,
        [targetBear]: {
          title: existingOverride?.title || fishedBear?.title || `Musical Bear #${targetBear}`,
          versions: currentBearVersions,
          activeVersionIndex: idx,
        },
      },
    });
  };

  const handleDeleteBearVersion = (idx: number) => {
    if (currentBearVersions.length <= 1) return;
    const next = currentBearVersions.filter((_, i) => i !== idx);
    updateAdminConfig({
      ...adminConfig,
      bearOverrides: {
        ...adminConfig.bearOverrides,
        [targetBear]: {
          title: existingOverride?.title || fishedBear?.title || `Musical Bear #${targetBear}`,
          versions: next,
          activeVersionIndex: Math.min(existingOverride?.activeVersionIndex ?? 0, next.length - 1),
        },
      },
    });
  };

  const handleAddEpisodeVersion = () => {
    const nextEps = adminConfig.episodes.map((ep) => {
      if (ep.id !== selectedEpisodeId) return ep;
      const nextVersions = [
        ...ep.versions,
        { label: epVersionLabel.trim() || `Cut ${ep.versions.length + 1}`, videoId: epVideoId.trim() },
      ];
      return { ...ep, versions: nextVersions, activeVersionIndex: nextVersions.length - 1 };
    });
    updateAdminConfig({ ...adminConfig, episodes: nextEps });
    setEpVideoId('');
  };

  const activeEpisode = adminConfig.episodes.find((e) => e.id === selectedEpisodeId) ?? adminConfig.episodes[0];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="hud-glass flex max-h-[88vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border-cyan-400/35 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
          <div className="flex items-center gap-2">
            <Settings className="h-5 w-5 text-cyan-300" />
            <div>
              <h2 className="font-display text-lg font-bold text-white">Musical Adventure Admin</h2>
              <p className="text-[11px] text-slate-300">
                {manifest.totalVideos} individual videos fished ({Object.keys(manifest.byBearNumber).length} shorts ·{' '}
                {Object.keys(manifest.episodes).length} long episodes)
              </p>
            </div>
          </div>
          <button onClick={() => setShow(false)} className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="grid gap-4 overflow-y-auto p-5 md:grid-cols-2">
          {/* 1. Playlist & Stage Jump */}
          <div className="space-y-3 rounded-xl border border-white/10 bg-slate-900/75 p-4">
            <div className="flex items-center justify-between gap-1.5 text-xs font-bold uppercase tracking-wider text-cyan-300">
              <span className="flex items-center gap-1.5">
                <Tv className="h-3.5 w-3.5" /> YouTube Playlist &amp; Edition
              </span>
              <button
                disabled={syncing}
                onClick={handleSyncPlaylist}
                className="flex items-center gap-1 rounded-md bg-cyan-500/20 px-2 py-0.5 font-mono text-[10px] font-bold text-cyan-200 hover:bg-cyan-500/35 disabled:opacity-50"
              >
                <RefreshCw className={`h-3 w-3 ${syncing ? 'animate-spin' : ''}`} /> Sync Videos
              </button>
            </div>
            <div className="space-y-2">
              <input
                value={playlistId}
                onChange={(e) => setPlaylistId(e.target.value)}
                placeholder="YouTube Playlist ID"
                className="w-full rounded-lg bg-slate-950 px-3 py-1.5 font-mono text-xs text-white ring-1 ring-white/15 focus:ring-cyan-400"
              />
              <div className="flex items-center justify-between gap-2">
                <div className="flex gap-1.5">
                  <button
                    onClick={() => setEditionMode('kids_11plus')}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-bold ${
                      editionMode === 'kids_11plus' ? 'bg-emerald-400 text-slate-950' : 'bg-white/10 text-slate-300'
                    }`}
                  >
                    Kids (11+)
                  </button>
                  <button
                    onClick={() => setEditionMode('adult')}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-bold ${
                      editionMode === 'adult' ? 'bg-fuchsia-500 text-white' : 'bg-white/10 text-slate-300'
                    }`}
                  >
                    Adult Edition
                  </button>
                </div>
                <button
                  onClick={handleSaveGlobal}
                  className="flex items-center gap-1 rounded-lg bg-cyan-400 px-3 py-1 text-xs font-black text-slate-950 hover:bg-cyan-300"
                >
                  <Save className="h-3.5 w-3.5" /> Save
                </button>
              </div>
            </div>

            <div className="border-t border-white/10 pt-3">
              <div className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-amber-300">
                <Compass className="h-3.5 w-3.5" /> Jump to Adventure Stage (Current: #{adventureBearNum}
                {inBetweenRealm ? ' · In-Between' : ''})
              </div>
              <div className="flex flex-wrap gap-1.5">
                <button
                  onClick={() => {
                    jumpToAdventureStage(1, false);
                    setShow(false);
                  }}
                  className="rounded-lg bg-white/10 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-white/20"
                >
                  Bear #1 (Start)
                </button>
                <button
                  onClick={() => {
                    jumpToAdventureStage(10, false);
                    setShow(false);
                  }}
                  className="rounded-lg bg-amber-400/20 px-2.5 py-1 text-[11px] font-bold text-amber-200 hover:bg-amber-400/35"
                >
                  Bear #10 (Musical Boss)
                </button>
                <button
                  onClick={() => {
                    jumpToAdventureStage(20, false);
                    setShow(false);
                  }}
                  className="rounded-lg bg-fuchsia-500/20 px-2.5 py-1 text-[11px] font-bold text-fuchsia-200 hover:bg-fuchsia-500/35"
                >
                  Bear #20 (Fashion Boss)
                </button>
                <button
                  onClick={() => {
                    jumpToAdventureStage(27, true);
                    setShow(false);
                  }}
                  className="rounded-lg bg-rose-500/25 px-2.5 py-1 text-[11px] font-bold text-rose-200 hover:bg-rose-500/40"
                >
                  episode.000 (In-Between)
                </button>
                <button
                  onClick={() => {
                    jumpToAdventureStage(28, false);
                    setShow(false);
                  }}
                  className="rounded-lg bg-white/10 px-2.5 py-1 text-[11px] font-bold text-slate-200 hover:bg-white/20"
                >
                  Bear #28 (Normal)
                </button>
                <button
                  onClick={() => {
                    jumpToAdventureStage(53, true);
                    setShow(false);
                  }}
                  className="rounded-lg bg-rose-500/25 px-2.5 py-1 text-[11px] font-bold text-rose-200 hover:bg-rose-500/40"
                >
                  episode.-001
                </button>
              </div>
            </div>
          </div>

          {/* 2. Multi-Version Short Manager */}
          <div className="space-y-3 rounded-xl border border-white/10 bg-slate-900/75 p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-sky-300">
                Bear Short Multi-Version Override
              </span>
              <div className="flex items-center gap-1.5 text-xs">
                <span className="text-slate-400">Bear #</span>
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={targetBear}
                  onChange={(e) => setTargetBear(Math.max(1, Math.min(100, Number(e.target.value) || 1)))}
                  className="w-16 rounded bg-slate-950 px-2 py-0.5 font-mono text-white ring-1 ring-white/15"
                />
              </div>
            </div>

            <div className="max-h-28 space-y-1 overflow-y-auto">
              {currentBearVersions.map((v, idx) => (
                <div
                  key={`${v.label}-${idx}`}
                  className={`flex items-center justify-between rounded-lg px-2.5 py-1.5 text-[11px] ${
                    (existingOverride?.activeVersionIndex ?? 0) === idx
                      ? 'bg-sky-500/25 text-white ring-1 ring-sky-400/60'
                      : 'bg-slate-950/70 text-slate-300'
                  }`}
                >
                  <button onClick={() => handleSelectBearVersion(idx)} className="flex-1 text-left">
                    <strong>{v.label}</strong>{' '}
                    <span className="font-mono text-[10px] text-slate-400">
                      {v.videoId ? `(${v.videoId})` : '(Playlist Index)'}
                    </span>
                  </button>
                  {currentBearVersions.length > 1 && (
                    <button
                      onClick={() => handleDeleteBearVersion(idx)}
                      className="rounded p-1 text-slate-400 hover:text-rose-300"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  )}
                </div>
              ))}
            </div>

            <div className="flex flex-wrap gap-1.5">
              <input
                value={versionLabel}
                onChange={(e) => setVersionLabel(e.target.value)}
                placeholder="Version label"
                className="w-32 rounded-lg bg-slate-950 px-2.5 py-1 text-xs text-white ring-1 ring-white/15"
              />
              <input
                value={versionVideoId}
                onChange={(e) => setVersionVideoId(e.target.value)}
                placeholder="YouTube Video ID (11 chars)"
                className="min-w-[140px] flex-1 rounded-lg bg-slate-950 px-2.5 py-1 font-mono text-xs text-white ring-1 ring-white/15"
              />
              <button
                onClick={handleAddBearVersion}
                className="flex items-center gap-1 rounded-lg bg-emerald-400 px-2.5 py-1 text-xs font-black text-slate-950 hover:bg-emerald-300"
              >
                <Plus className="h-3.5 w-3.5" /> Add
              </button>
            </div>
          </div>

          {/* 3. In-Between Realm Long Episodes (27 / 53 / 80) */}
          <div className="space-y-3 rounded-xl border border-fuchsia-400/25 bg-fuchsia-950/20 p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-fuchsia-300">
                In-Between Realm Episodes (27 / +26 / +27)
              </span>
              <select
                value={selectedEpisodeId}
                onChange={(e) => setSelectedEpisodeId(e.target.value as 'episode.000' | 'episode.-001' | 'episode.-002')}
                className="rounded bg-slate-950 px-2 py-0.5 font-mono text-xs text-fuchsia-200 ring-1 ring-fuchsia-400/40"
              >
                {adminConfig.episodes.map((ep) => (
                  <option key={ep.id} value={ep.id}>
                    {ep.id} (after #{ep.afterBear})
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1 text-[11px] text-slate-300">
              {activeEpisode.versions.map((v, idx) => (
                <div
                  key={`${v.label}-${idx}`}
                  className={`rounded-lg px-2.5 py-1 ${
                    activeEpisode.activeVersionIndex === idx ? 'bg-fuchsia-500/25 text-white' : 'bg-slate-950/70'
                  }`}
                >
                  {v.label} <span className="font-mono text-[10px] text-slate-400">{v.videoId || '(Playlist)'}</span>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap gap-1.5">
              <input
                value={epVersionLabel}
                onChange={(e) => setEpVersionLabel(e.target.value)}
                placeholder="Cut label"
                className="w-28 rounded-lg bg-slate-950 px-2.5 py-1 text-xs text-white ring-1 ring-white/15"
              />
              <input
                value={epVideoId}
                onChange={(e) => setEpVideoId(e.target.value)}
                placeholder="YouTube Video ID"
                className="min-w-[130px] flex-1 rounded-lg bg-slate-950 px-2.5 py-1 font-mono text-xs text-white ring-1 ring-white/15"
              />
              <button
                onClick={handleAddEpisodeVersion}
                className="flex items-center gap-1 rounded-lg bg-fuchsia-400 px-2.5 py-1 text-xs font-black text-slate-950 hover:bg-fuchsia-300"
              >
                <Plus className="h-3.5 w-3.5" /> Add
              </button>
            </div>
          </div>

          {/* 4. Future Licensing Chip Music Zones */}
          <div className="space-y-2.5 rounded-xl border border-amber-400/25 bg-amber-500/10 p-4">
            <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-amber-300">
              <Sparkles className="h-3.5 w-3.5" /> Licensing Chip Music Zones (Planned)
            </div>
            <p className="text-[11px] text-slate-300">
              Reserved slots for artist-licensed music zones across Kids (11+) and Adult editions.
            </p>
            <div className="space-y-1.5">
              {adminConfig.licensingChips.map((chip) => (
                <div
                  key={chip.zoneId}
                  className="flex items-center justify-between rounded-lg border border-white/10 bg-slate-950/75 px-3 py-2 text-[11px]"
                >
                  <div>
                    <div className="font-bold text-white">{chip.label}</div>
                    <div className="text-[10px] text-slate-400">{chip.artistName}</div>
                  </div>
                  <span className="rounded bg-white/10 px-2 py-0.5 font-mono text-[10px] text-amber-200">
                    {chip.edition === 'kids_11plus' ? '11+ Kids' : 'Adult'}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
