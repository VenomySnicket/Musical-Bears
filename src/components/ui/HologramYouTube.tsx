import { useEffect, useState } from 'react';
import { ExternalLink, Maximize2, Minimize2, RefreshCw, Repeat, Tv, Volume2, VolumeX, X } from 'lucide-react';
import { useGameStore } from '../../lib/store';
import { buildYouTubeEmbedUrl, getAdventureStageInfo } from '../../lib/musicalAdventure';
import { fishLiveYouTubePlaylist } from '../../lib/youtubePlaylistFetcher';

export function HologramYouTube() {
  const mode = useGameStore((s) => s.mode);
  const hologramOpen = useGameStore((s) => s.hologramOpen);
  const setHologramOpen = useGameStore((s) => s.setHologramOpen);
  const hologramMinimized = useGameStore((s) => s.hologramMinimized);
  const setHologramMinimized = useGameStore((s) => s.setHologramMinimized);
  const hologramLoop = useGameStore((s) => s.hologramLoop);
  const setHologramLoop = useGameStore((s) => s.setHologramLoop);
  const muted = useGameStore((s) => s.muted);
  const setMuted = useGameStore((s) => s.setMuted);
  const adventureBearNum = useGameStore((s) => s.adventureBearNum);
  const inBetweenRealm = useGameStore((s) => s.inBetweenRealm);
  const adminConfig = useGameStore((s) => s.adminConfig);
  const updateAdminConfig = useGameStore((s) => s.updateAdminConfig);
  const setShowAdmin = useGameStore((s) => s.setShowAdmin);

  const [syncRev, setSyncRev] = useState(0);
  const [syncing, setSyncing] = useState(false);

  // Quietly fish newly added videos from the playlist in the background once per playlistId
  useEffect(() => {
    let active = true;
    fishLiveYouTubePlaylist(adminConfig.playlistId).then(() => {
      if (active) setSyncRev((r) => r + 1);
    });
    return () => {
      active = false;
    };
  }, [adminConfig.playlistId]);

  if (mode !== 'tundra' || !hologramOpen) return null;

  void syncRev;
  const stage = getAdventureStageInfo(adventureBearNum, inBetweenRealm, adminConfig);
  const effectiveLoop = hologramLoop || stage.isBossStage || stage.isInBetweenRealm;
  const track = buildYouTubeEmbedUrl(adminConfig, {
    bearNumber: stage.bearNumber,
    episode: stage.episode,
    loop: effectiveLoop,
    muted,
  });

  const handleSelectVersion = (idx: number) => {
    if (stage.episode) {
      const nextEps = adminConfig.episodes.map((ep) =>
        ep.id === stage.episode!.id ? { ...ep, activeVersionIndex: idx } : ep
      );
      updateAdminConfig({ ...adminConfig, episodes: nextEps });
    } else {
      const existing = adminConfig.bearOverrides[stage.bearNumber];
      if (!existing) return;
      updateAdminConfig({
        ...adminConfig,
        bearOverrides: {
          ...adminConfig.bearOverrides,
          [stage.bearNumber]: { ...existing, activeVersionIndex: idx },
        },
      });
    }
  };

  const handleManualSync = async () => {
    setSyncing(true);
    try {
      await fishLiveYouTubePlaylist(adminConfig.playlistId);
      setSyncRev((r) => r + 1);
    } finally {
      setSyncing(false);
    }
  };

  if (hologramMinimized) {
    return (
      <div className="pointer-events-auto fixed right-3 top-20 z-30">
        <button
          onClick={() => setHologramMinimized(false)}
          className={`flex items-center gap-2 rounded-2xl border px-3.5 py-2 text-xs font-bold shadow-2xl backdrop-blur-md transition ${
            stage.isInBetweenRealm
              ? 'border-fuchsia-400/60 bg-fuchsia-950/80 text-fuchsia-200 hover:bg-fuchsia-900/90'
              : 'border-cyan-400/60 bg-slate-950/80 text-cyan-200 hover:bg-slate-900/90'
          }`}
        >
          <Tv className="h-4 w-4 animate-pulse" />
          <span className="max-w-[160px] truncate">{track.title}</span>
          {effectiveLoop && (
            <span className="rounded bg-amber-400/25 px-1.5 py-0.5 font-mono text-[9px] text-amber-200">
              LOOP
            </span>
          )}
          <Maximize2 className="h-3.5 w-3.5 opacity-80" />
        </button>
      </div>
    );
  }

  return (
    <div className="pointer-events-auto fixed right-3 top-20 z-30 w-[330px] max-w-[92vw] sm:w-[370px]">
      <div
        className={`relative overflow-hidden rounded-2xl border shadow-[0_0_32px_rgba(34,211,238,0.28)] backdrop-blur-md ${
          stage.isInBetweenRealm
            ? 'border-fuchsia-400/70 bg-slate-950/82 shadow-[0_0_38px_rgba(232,121,249,0.42)]'
            : stage.isBossStage
            ? 'border-amber-400/70 bg-slate-950/82 shadow-[0_0_36px_rgba(251,191,36,0.34)]'
            : 'border-cyan-400/60 bg-slate-950/78'
        }`}
      >
        <div
          className="pointer-events-none absolute inset-0 opacity-20"
          style={{
            backgroundImage:
              'repeating-linear-gradient(0deg, rgba(34,211,238,0.18) 0px, rgba(34,211,238,0.18) 1px, transparent 1px, transparent 4px)',
          }}
        />

        {/* Header */}
        <div
          className={`relative flex items-center justify-between gap-2 border-b px-3 py-2 ${
            stage.isInBetweenRealm
              ? 'border-fuchsia-400/35 bg-fuchsia-500/15'
              : stage.isBossStage
              ? 'border-amber-400/35 bg-amber-500/15'
              : 'border-cyan-400/30 bg-cyan-500/10'
          }`}
        >
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-wider">
              <span
                className={
                  stage.isInBetweenRealm
                    ? 'text-fuchsia-300'
                    : stage.isBossStage
                    ? 'text-amber-300'
                    : 'text-cyan-300'
                }
              >
                {stage.isInBetweenRealm
                  ? 'IN-BETWEEN REALM'
                  : stage.isBossStage
                  ? `BOSS · LV ${stage.levelNumber}`
                  : `LV ${stage.levelNumber} · SEC ${stage.sectionInLevel}/10`}
              </span>
              {effectiveLoop && (
                <span className="flex items-center gap-0.5 rounded bg-amber-400/20 px-1 text-[9px] text-amber-200">
                  <Repeat className="h-2.5 w-2.5" /> REPEAT
                </span>
              )}
            </div>
            <div className="truncate text-xs font-bold text-white">{track.title}</div>
          </div>

          <div className="flex shrink-0 items-center gap-1">
            <button
              onClick={() => setMuted(!muted)}
              className="rounded-lg bg-white/10 p-1 text-slate-200 hover:bg-white/20"
              title={muted ? 'Unmute hologram audio' : 'Mute hologram audio'}
            >
              {muted ? <VolumeX className="h-3.5 w-3.5 text-rose-300" /> : <Volume2 className="h-3.5 w-3.5 text-cyan-300" />}
            </button>
            <button
              onClick={() => setHologramLoop(!hologramLoop)}
              className={`rounded-lg p-1 ${
                effectiveLoop ? 'bg-amber-400/25 text-amber-200' : 'bg-white/10 text-slate-300 hover:bg-white/20'
              }`}
              title="Toggle loop"
            >
              <Repeat className="h-3.5 w-3.5" />
            </button>
            <button
              onClick={() => setHologramMinimized(true)}
              className="rounded-lg bg-white/10 p-1 text-slate-200 hover:bg-white/20"
              title="Dock hologram"
            >
              <Minimize2 className="h-3.5 w-3.5" />
            </button>
            <button
              onClick={() => setHologramOpen(false)}
              className="rounded-lg bg-white/10 p-1 text-slate-200 hover:bg-rose-500/30 hover:text-rose-200"
              title="Close hologram"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Direct Individual Video Autoplay Iframe (never lazy-loads videoseries) */}
        <div className="relative aspect-video w-full bg-black/90">
          {track.embedUrl ? (
            <iframe
              key={track.embedUrl}
              src={track.embedUrl}
              title={track.title}
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
              allowFullScreen
              className="h-full w-full border-0"
            />
          ) : (
            <div className="flex h-full flex-col items-center justify-center gap-2 p-4 text-center">
              <div className="font-mono text-xs font-bold text-amber-300">{track.title}</div>
              <p className="text-[11px] text-slate-300">
                Not yet uploaded to the playlist. Sync to check for new releases or assign a Video ID in Admin.
              </p>
              <div className="flex gap-2">
                <button
                  disabled={syncing}
                  onClick={handleManualSync}
                  className="flex items-center gap-1 rounded-lg bg-cyan-400 px-3 py-1 text-[11px] font-black text-slate-950 hover:bg-cyan-300 disabled:opacity-60"
                >
                  <RefreshCw className={`h-3 w-3 ${syncing ? 'animate-spin' : ''}`} /> Sync
                </button>
                <button
                  onClick={() => setShowAdmin(true)}
                  className="rounded-lg bg-white/15 px-3 py-1 text-[11px] font-bold text-white hover:bg-white/25"
                >
                  Admin
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Footer: Multi-Version Selector + Watch Link */}
        <div className="relative flex flex-wrap items-center justify-between gap-2 border-t border-white/10 px-3 py-1.5 text-[10px]">
          <div className="flex items-center gap-1.5">
            {track.versions.length > 1 ? (
              <select
                value={track.activeIndex}
                onChange={(e) => handleSelectVersion(Number(e.target.value))}
                className="rounded bg-slate-900 px-1.5 py-0.5 font-mono text-[10px] text-cyan-200 ring-1 ring-cyan-400/40"
              >
                {track.versions.map((v, i) => (
                  <option key={`${v.label}-${i}`} value={i}>
                    {v.label}
                  </option>
                ))}
              </select>
            ) : (
              <span className="font-mono text-slate-300">
                {track.videoId ? `${track.versionLabel} · ${track.videoId}` : track.versionLabel}
              </span>
            )}
          </div>
          <a
            href={track.watchUrl}
            target="_blank"
            rel="noreferrer"
            className="flex items-center gap-1 font-semibold text-cyan-300 hover:text-cyan-200"
          >
            YouTube <ExternalLink className="h-3 w-3" />
          </a>
        </div>
      </div>
    </div>
  );
}
