import {
  Award,
  CheckCircle2,
  Cpu,
  Flag,
  Lock,
  Play,
  RotateCcw,
  Shield,
  Trophy,
  Unlock,
  Users,
} from 'lucide-react';
import { useGameStore } from '../../lib/store';
import {
  BBF_ROLE_MATCHUP_SUMMARY,
  BBF_SCALE_COUNT,
  canRoleDashInBbf,
  canRoleJumpInBbf,
  getScaleForTier,
} from '../../lib/bbfEngine';
import {
  BBF_FORMAT_COUNTS,
  BBF_ROLE_BELT_COLORS,
  BBF_ROLE_LABELS,
  BBF_TEAMS,
  type BbfFormat,
  type BbfRole,
} from '../../types';

const ROLES_ORDER: BbfRole[] = ['flag', 'fire', 'water', 'wind', 'flora'];
const FORMATS_ORDER: BbfFormat[] = ['traditional', 'double', 'triple', 'professional'];

function buildTeamRoleSlots(format: BbfFormat): BbfRole[] {
  const counts = BBF_FORMAT_COUNTS[format];
  const roles: BbfRole[] = ['flag'];
  for (let i = 0; i < counts.fire; i++) roles.push('fire');
  for (let i = 0; i < counts.water; i++) roles.push('water');
  for (let i = 0; i < counts.wind; i++) roles.push('wind');
  for (let i = 0; i < counts.flora; i++) roles.push('flora');
  return roles;
}

export function BbfLobbyOverlay() {
  const mode = useGameStore((s) => s.mode);
  const bbfMatchPhase = useGameStore((s) => s.bbfMatchPhase);
  const bbfPlayerTeam = useGameStore((s) => s.bbfPlayerTeam);
  const setBbfPlayerTeam = useGameStore((s) => s.setBbfPlayerTeam);
  const bbfPlayerRole = useGameStore((s) => s.bbfPlayerRole);
  const setBbfPlayerRole = useGameStore((s) => s.setBbfPlayerRole);
  const bbfRoleLocked = useGameStore((s) => s.bbfRoleLocked);
  const setBbfRoleLocked = useGameStore((s) => s.setBbfRoleLocked);
  const bbfFormat = useGameStore((s) => s.bbfFormat);
  const setBbfFormat = useGameStore((s) => s.setBbfFormat);
  const bbfRanked = useGameStore((s) => s.bbfRanked);
  const setBbfRanked = useGameStore((s) => s.setBbfRanked);
  const bbfUseSingleCube = useGameStore((s) => s.bbfUseSingleCube);
  const setBbfUseSingleCube = useGameStore((s) => s.setBbfUseSingleCube);
  const bbfTheme = useGameStore((s) => s.bbfTheme);
  const setBbfTheme = useGameStore((s) => s.setBbfTheme);
  const bbfQuarterRecord = useGameStore((s) => s.bbfQuarterRecord);
  const startBbfMatch = useGameStore((s) => s.startBbfMatch);
  const selectedBear = useGameStore((s) => s.selectedBear);
  const bodyBlocks = useGameStore((s) => s.bodyBlocks);

  if (mode !== 'bbf' || bbfMatchPhase !== 'lobby') return null;

  const effectiveSingleCube = bbfRanked || bbfUseSingleCube;
  const teamSlots = buildTeamRoleSlots(bbfFormat);
  const roleInfo = BBF_ROLE_MATCHUP_SUMMARY[bbfPlayerRole];
  const myTeam = BBF_TEAMS[bbfPlayerTeam];
  const fmtCfg = BBF_FORMAT_COUNTS[bbfFormat];
  const totalPlayers = fmtCfg.perTeam * 4;
  const canJump = canRoleJumpInBbf(bbfPlayerRole);
  const canDash = canRoleDashInBbf(bbfPlayerRole);

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/75 p-3 pt-16 backdrop-blur-sm">
      <div className="hud-glass flex max-h-[86vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border-amber-400/35 shadow-2xl">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-amber-500/10 px-5 py-3">
          <div className="flex items-center gap-2.5">
            <Flag className="h-5 w-5 text-amber-300" />
            <div>
              <h2 className="font-display text-lg font-bold text-white">Battle Bear Flag</h2>
              <p className="text-[11px] text-slate-300">
                Lock in your Team &amp; Role · {fmtCfg.coachesPerTeam} Shirley Coaches / sideline
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 text-xs">
            <span className="flex items-center gap-1 rounded-full bg-emerald-500/20 px-2.5 py-1 font-mono font-bold text-emerald-300">
              <Users className="h-3.5 w-3.5" /> 1 Player + {totalPlayers - 1} CPU
            </span>
          </div>
        </div>

        {/* Body */}
        <div className="grid flex-1 gap-4 overflow-y-auto p-5 lg:grid-cols-[1.12fr_1.15fr]">
          {/* Left: Team, Role, Match Settings & Quarterly Record */}
          <div className="space-y-3">
            {/* 1. Team Selection */}
            <div className="space-y-2 rounded-xl border border-white/10 bg-slate-900/75 p-3.5">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-300">
                1. Team (The Paw vs The Claw)
              </div>
              <div className="grid grid-cols-2 gap-2">
                {BBF_TEAMS.map((t) => {
                  const selected = bbfPlayerTeam === t.id;
                  return (
                    <button
                      key={t.id}
                      disabled={bbfRoleLocked}
                      onClick={() => setBbfPlayerTeam(t.id)}
                      className={`flex items-center justify-between rounded-xl border px-3 py-2 text-left transition ${
                        selected
                          ? 'border-white bg-white/15 ring-1 ring-white/60'
                          : 'border-white/10 bg-slate-950/60 hover:border-white/30'
                      } ${bbfRoleLocked ? 'opacity-70' : ''}`}
                    >
                      <div className="flex items-center gap-2">
                        <span className="h-3 w-3 rounded-full" style={{ backgroundColor: t.color }} />
                        <div>
                          <div className="text-xs font-bold text-white">
                            T{t.teamNumber} · {t.name}
                          </div>
                          <div className="text-[10px] text-slate-400">{t.alliance}</div>
                        </div>
                      </div>
                      {selected && (
                        <span className="rounded bg-white px-1.5 py-0.5 text-[9px] font-black text-slate-950">
                          YOU
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 2. Role Selection & Official Movement Rules */}
            <div className="space-y-2 rounded-xl border border-white/10 bg-slate-900/75 p-3.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-300">
                  2. Role
                </span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                    canJump && canDash
                      ? 'bg-emerald-500/25 text-emerald-300'
                      : 'bg-slate-800 text-slate-400'
                  }`}
                >
                  {canJump && canDash ? 'JUMP & DASH' : 'ELEMENTAL MOVEMENT'}
                </span>
              </div>

              <div className="grid grid-cols-5 gap-1.5">
                {ROLES_ORDER.map((r) => {
                  const selected = bbfPlayerRole === r;
                  return (
                    <button
                      key={r}
                      disabled={bbfRoleLocked}
                      onClick={() => setBbfPlayerRole(r)}
                      className={`flex flex-col items-center gap-1 rounded-xl border py-2 text-[11px] font-bold uppercase transition ${
                        selected
                          ? 'border-amber-400 bg-amber-400/20 text-white ring-1 ring-amber-400'
                          : 'border-white/10 bg-slate-950/60 text-slate-300 hover:border-white/30'
                      } ${bbfRoleLocked ? 'opacity-70' : ''}`}
                    >
                      <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{ backgroundColor: BBF_ROLE_BELT_COLORS[r] }}
                      />
                      <span>{r}</span>
                    </button>
                  );
                })}
              </div>

              <div className="space-y-1 rounded-lg border border-white/10 bg-slate-950/80 p-2.5 text-[11px] leading-snug text-slate-200">
                <div className="flex flex-wrap items-center justify-between gap-1 font-bold text-white">
                  <span>{BBF_ROLE_LABELS[bbfPlayerRole]}</span>
                  <span className="font-mono text-[10px] text-amber-300">17 Scale Tiers</span>
                </div>
                <div className="text-sky-200">{roleInfo.movement}</div>
                <div className="text-slate-300">
                  <strong className="text-emerald-300">Tags:</strong> {roleInfo.beats} ·{' '}
                  <strong className="text-rose-300">Weak:</strong> {roleInfo.weakTo}
                </div>
                <div className="text-[10px] text-amber-200/90">{roleInfo.special}</div>
              </div>
            </div>

            {/* 3. Format, Division & Surface */}
            <div className="space-y-2 rounded-xl border border-white/10 bg-slate-900/75 p-3.5">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-300">
                3. Format &amp; Division
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {FORMATS_ORDER.map((f) => (
                  <button
                    key={f}
                    disabled={bbfRoleLocked}
                    onClick={() => setBbfFormat(f)}
                    className={`rounded-lg px-2.5 py-1.5 text-left text-[11px] font-bold transition ${
                      bbfFormat === f
                        ? 'bg-emerald-400 text-slate-950'
                        : 'bg-white/10 text-slate-200 hover:bg-white/20'
                    } ${bbfRoleLocked ? 'opacity-65' : ''}`}
                  >
                    {BBF_FORMAT_COUNTS[f].label}
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                <button
                  disabled={bbfRoleLocked}
                  onClick={() => setBbfRanked(true)}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-bold ${
                    bbfRanked ? 'bg-sky-500 text-slate-950' : 'bg-white/10 text-slate-300'
                  }`}
                >
                  Ranked
                </button>
                <button
                  disabled={bbfRoleLocked}
                  onClick={() => setBbfRanked(false)}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-bold ${
                    !bbfRanked ? 'bg-purple-500 text-white' : 'bg-white/10 text-slate-300'
                  }`}
                >
                  Unranked
                </button>
                <div className="mx-1 h-4 w-px bg-white/15" />
                {(['turf', 'ice', 'clay', 'neon'] as const).map((th) => (
                  <button
                    key={th}
                    disabled={bbfRoleLocked}
                    onClick={() => setBbfTheme(th)}
                    className={`rounded-lg px-2 py-1 text-[10px] font-bold uppercase ${
                      bbfTheme === th ? 'bg-amber-400 text-slate-950' : 'bg-white/10 text-slate-300'
                    }`}
                  >
                    {th}
                  </button>
                ))}
              </div>
              {!bbfRanked && bodyBlocks.length > 1 && (
                <div className="flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-slate-950/70 px-2.5 py-1.5 text-[10px]">
                  <span className="text-slate-300">
                    <strong className="text-white">Body:</strong>{' '}
                    {effectiveSingleCube ? '1 Bear Cube' : `${bodyBlocks.length}-Block Body`}
                  </span>
                  <button
                    disabled={bbfRoleLocked}
                    onClick={() => setBbfUseSingleCube(!bbfUseSingleCube)}
                    className="rounded bg-white/10 px-2 py-0.5 font-bold text-amber-200 hover:bg-white/20 disabled:opacity-50"
                  >
                    {effectiveSingleCube ? `Use ${bodyBlocks.length}-Block` : 'Use 1 Cube'}
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Right: 4-Team Seats + Quarterly Record + Lock In */}
          <div className="flex flex-col justify-between gap-3">
            {/* Quarterly Record Card */}
            <div className="rounded-xl border border-sky-400/25 bg-sky-500/10 p-3">
              <div className="mb-1.5 flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-sky-200">
                  <Award className="h-3.5 w-3.5 text-amber-300" /> Season Record · {bbfQuarterRecord.quarter}
                </span>
                <span className="font-mono text-[10px] text-slate-300">
                  Ranked &amp; Unranked
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2 font-mono text-[10px]">
                <div className="rounded-lg border border-white/10 bg-slate-950/70 px-2.5 py-1.5">
                  <div className="font-bold text-sky-300">RANKED</div>
                  <div className="mt-0.5 text-white">
                    {bbfQuarterRecord.ranked.wins}W - {bbfQuarterRecord.ranked.losses}L · Best{' '}
                    {bbfQuarterRecord.ranked.bestScore}
                  </div>
                  <div className="text-slate-400">
                    Tags {bbfQuarterRecord.ranked.tags} · Roots {bbfQuarterRecord.ranked.sacrifices} · Unions{' '}
                    {bbfQuarterRecord.ranked.flagUnions}
                  </div>
                </div>
                <div className="rounded-lg border border-white/10 bg-slate-950/70 px-2.5 py-1.5">
                  <div className="font-bold text-purple-300">UNRANKED</div>
                  <div className="mt-0.5 text-white">
                    {bbfQuarterRecord.unranked.wins}W - {bbfQuarterRecord.unranked.losses}L · Best{' '}
                    {bbfQuarterRecord.unranked.bestScore}
                  </div>
                  <div className="text-slate-400">
                    Tags {bbfQuarterRecord.unranked.tags} · Roots {bbfQuarterRecord.unranked.sacrifices} · Unions{' '}
                    {bbfQuarterRecord.unranked.flagUnions}
                  </div>
                </div>
              </div>
            </div>

            {/* 4-Team Seats */}
            <div className="space-y-2 rounded-xl border border-white/10 bg-slate-900/75 p-3">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-300">
                  Roster Seats
                </span>
                <span className="font-mono text-[10px] text-slate-400">
                  {fmtCfg.perTeam}/team · {fmtCfg.coachesPerTeam} Shirley Coaches
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2">
                {BBF_TEAMS.map((team) => {
                  let placedYou = false;
                  return (
                    <div
                      key={team.id}
                      className="rounded-xl border border-white/10 bg-slate-950/75 p-2"
                    >
                      <div className="mb-1 flex items-center justify-between">
                        <div className="flex items-center gap-1.5">
                          <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: team.color }} />
                          <span className="text-[11px] font-bold text-white">
                            T{team.teamNumber} · {team.name}
                          </span>
                        </div>
                        <span className="text-[9px] font-bold uppercase tracking-wider text-slate-400">
                          {team.alliance}
                        </span>
                      </div>

                      <div className="max-h-28 space-y-1 overflow-y-auto pr-0.5">
                        {teamSlots.map((role, idx) => {
                          const isPlayerSeat =
                            team.id === bbfPlayerTeam && !placedYou && role === bbfPlayerRole;
                          if (isPlayerSeat) placedYou = true;

                          return (
                            <div
                              key={`${team.letter}-${role}-${idx}`}
                              className={`flex items-center justify-between rounded-md px-2 py-0.5 text-[10px] ${
                                isPlayerSeat
                                  ? bbfRoleLocked
                                    ? 'bg-emerald-500/25 font-bold text-emerald-100 ring-1 ring-emerald-400/70'
                                    : 'bg-amber-400/20 font-bold text-amber-100 ring-1 ring-amber-400/70'
                                  : 'bg-white/5 text-slate-300'
                              }`}
                            >
                              <div className="flex items-center gap-1.5">
                                <span
                                  className="h-2 w-2 rounded-full"
                                  style={{ backgroundColor: BBF_ROLE_BELT_COLORS[role] }}
                                />
                                <span className="uppercase">{role}</span>
                              </div>
                              {isPlayerSeat ? (
                                <span className="flex items-center gap-1 font-mono text-[9px]">
                                  {bbfRoleLocked ? (
                                    <>
                                      <CheckCircle2 className="h-3 w-3 text-emerald-300" /> LOCKED
                                    </>
                                  ) : (
                                    'YOU'
                                  )}
                                </span>
                              ) : (
                                <span className="flex items-center gap-1 font-mono text-[9px] text-slate-400">
                                  <Cpu className="h-2.5 w-2.5 text-sky-400" /> CPU
                                </span>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Lock-In & Start Footer */}
            <div className="rounded-xl border border-amber-400/30 bg-slate-900/90 p-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <img
                    src={selectedBear.imageUrl}
                    alt={selectedBear.name}
                    className="h-9 w-9 rounded-lg object-cover ring-2 ring-white/30"
                  />
                  <div>
                    <div className="text-xs font-bold text-white">
                      T{myTeam.teamNumber} {BBF_ROLE_LABELS[bbfPlayerRole]}
                    </div>
                    <div className="font-mono text-[10px] text-slate-400">
                      #{selectedBear.num} · {selectedBear.name}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setBbfRoleLocked(!bbfRoleLocked)}
                    className={`flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-black transition ${
                      bbfRoleLocked
                        ? 'bg-emerald-500/25 text-emerald-200 ring-1 ring-emerald-400 hover:bg-emerald-500/35'
                        : 'bg-sky-500 text-slate-950 hover:bg-sky-400'
                    }`}
                  >
                    {bbfRoleLocked ? (
                      <>
                        <Unlock className="h-3.5 w-3.5" /> Locked
                      </>
                    ) : (
                      <>
                        <Lock className="h-3.5 w-3.5" /> Lock In
                      </>
                    )}
                  </button>

                  <button
                    disabled={!bbfRoleLocked}
                    onClick={startBbfMatch}
                    className={`flex items-center gap-1.5 rounded-xl px-5 py-2 text-xs font-black shadow-lg transition ${
                      bbfRoleLocked
                        ? 'bg-amber-400 text-slate-950 hover:bg-amber-300'
                        : 'cursor-not-allowed bg-white/10 text-slate-500'
                    }`}
                  >
                    <Play className="h-3.5 w-3.5 fill-current" /> Start
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function BbfCountdownOverlay() {
  const mode = useGameStore((s) => s.mode);
  const bbfMatchPhase = useGameStore((s) => s.bbfMatchPhase);
  const bbfCountdown = useGameStore((s) => s.bbfCountdown);
  const bbfPlayerTeam = useGameStore((s) => s.bbfPlayerTeam);
  const bbfPlayerRole = useGameStore((s) => s.bbfPlayerRole);

  if (mode !== 'bbf' || bbfMatchPhase !== 'countdown') return null;
  const team = BBF_TEAMS[bbfPlayerTeam];

  return (
    <div className="pointer-events-none fixed inset-0 z-30 flex flex-col items-center justify-center bg-slate-950/35">
      <div className="hud-glass rounded-3xl border-amber-400/50 px-10 py-6 text-center shadow-2xl">
        <div className="font-mono text-xs font-bold uppercase tracking-widest text-amber-300">
          T{team.teamNumber} {team.name} ({team.alliance}) · {BBF_ROLE_LABELS[bbfPlayerRole]}
        </div>
        <div className="mt-1 font-display text-7xl font-black text-white drop-shadow">
          {bbfCountdown > 0 ? bbfCountdown : 'GO!'}
        </div>
        <div className="mt-2 text-xs text-slate-200">
          {bbfPlayerRole === 'flag'
            ? 'Unite with your allied Flag Bear inside the Gazebo!'
            : BBF_ROLE_MATCHUP_SUMMARY[bbfPlayerRole].movement}
        </div>
      </div>
    </div>
  );
}

export function BbfMatchSummaryOverlay() {
  const mode = useGameStore((s) => s.mode);
  const bbfMatchPhase = useGameStore((s) => s.bbfMatchPhase);
  const bbfAllianceUnion = useGameStore((s) => s.bbfAllianceUnion);
  const bbfWinner = useGameStore((s) => s.bbfWinner);
  const bbfScore = useGameStore((s) => s.bbfScore);
  const bbfRanked = useGameStore((s) => s.bbfRanked);
  const bbfPlayerTags = useGameStore((s) => s.bbfPlayerTags);
  const bbfPlayerResets = useGameStore((s) => s.bbfPlayerResets);
  const bbfPlayerSacrifices = useGameStore((s) => s.bbfPlayerSacrifices);
  const bbfPlayerPeakTier = useGameStore((s) => s.bbfPlayerPeakTier);
  const bbfQuarterRecord = useGameStore((s) => s.bbfQuarterRecord);
  const startBbfMatch = useGameStore((s) => s.startBbfMatch);
  const returnToBbfLobby = useGameStore((s) => s.returnToBbfLobby);

  if (mode !== 'bbf' || bbfMatchPhase !== 'finished') return null;

  const winTeam = bbfWinner !== null ? BBF_TEAMS[bbfWinner] : BBF_TEAMS[0];
  const divStats = bbfRanked ? bbfQuarterRecord.ranked : bbfQuarterRecord.unranked;

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-sm">
      <div className="hud-glass w-full max-w-lg rounded-2xl border-amber-400/45 p-6 text-center shadow-2xl">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-400/20 text-amber-300">
          <Trophy className="h-6 w-6" />
        </div>
        <div className="mt-3 font-mono text-xs font-bold uppercase tracking-widest text-amber-300">
          {bbfAllianceUnion ? `${bbfAllianceUnion} Flag Union (+250 Each)` : 'Match Complete'}
        </div>
        <h2 className="mt-1 font-display text-2xl font-black text-white">
          T{winTeam.teamNumber} · {winTeam.name} Wins!
        </h2>

        <div className="mt-4 grid grid-cols-4 gap-2">
          {BBF_TEAMS.map((t) => (
            <div
              key={t.id}
              className={`rounded-xl border p-2 ${
                t.id === bbfWinner
                  ? 'border-amber-400 bg-amber-400/15'
                  : 'border-white/10 bg-slate-900/80'
              }`}
            >
              <div className="text-[10px] font-bold" style={{ color: t.color }}>
                T{t.teamNumber} {t.name}
              </div>
              <div className="font-mono text-lg font-black text-white">{bbfScore[t.id]}</div>
              <div className="text-[9px] text-slate-400">{t.alliance}</div>
            </div>
          ))}
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-center gap-4 rounded-xl border border-white/10 bg-slate-900/70 px-4 py-2.5 font-mono text-xs">
          <div>
            <span className="text-slate-400">Tags </span>
            <strong className="text-emerald-300">{bbfPlayerTags}</strong>
          </div>
          <div>
            <span className="text-slate-400">Resets </span>
            <strong className="text-rose-300">{bbfPlayerResets}</strong>
          </div>
          <div>
            <span className="text-slate-400">Roots </span>
            <strong className="text-lime-300">{bbfPlayerSacrifices}</strong>
          </div>
          <div>
            <span className="text-slate-400">Peak </span>
            <strong className="text-amber-300">
              {bbfPlayerPeakTier + 1}/{BBF_SCALE_COUNT} ({getScaleForTier(bbfPlayerPeakTier).toFixed(2)}×)
            </strong>
          </div>
        </div>

        <div className="mt-3 rounded-xl border border-sky-400/25 bg-sky-500/10 px-3 py-2 font-mono text-[11px] text-sky-200">
          {bbfQuarterRecord.quarter} {bbfRanked ? 'Ranked' : 'Unranked'} Record: {divStats.wins}W-{divStats.losses}L ·{' '}
          {divStats.tags} Tags · {divStats.flagUnions} Unions
        </div>

        <div className="mt-5 flex items-center justify-center gap-2.5">
          <button
            onClick={startBbfMatch}
            className="flex items-center gap-1.5 rounded-xl bg-amber-400 px-5 py-2.5 text-xs font-black text-slate-950 hover:bg-amber-300"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Play Again
          </button>
          <button
            onClick={returnToBbfLobby}
            className="flex items-center gap-1.5 rounded-xl bg-white/15 px-4 py-2.5 text-xs font-bold text-white hover:bg-white/25"
          >
            <Shield className="h-3.5 w-3.5" /> Lobby
          </button>
        </div>
      </div>
    </div>
  );
}
