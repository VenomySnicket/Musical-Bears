/**
 * Quarterly Battle Bear Flag Record Storage (Ranked & Unranked) keyed by Player Wallet / Guest ID.
 */

export interface BbfDivisionStats {
  matches: number;
  wins: number;
  losses: number;
  totalPoints: number;
  bestScore: number;
  tags: number;
  resets: number;
  sacrifices: number;
  flagUnions: number;
  peakScaleTier: number;
}

export interface BbfQuarterRecord {
  quarter: string; // e.g. "2026-Q4"
  ranked: BbfDivisionStats;
  unranked: BbfDivisionStats;
  updatedAt: number;
}

export type BbfRecordLedger = Record<string, Record<string, BbfQuarterRecord>>; // playerKey -> quarter -> record

const STORAGE_KEY = 'musical_bears_bbf_quarterly_records_v1';

export function getCurrentQuarterKey(date = new Date()): string {
  const year = date.getUTCFullYear();
  const q = Math.floor(date.getUTCMonth() / 3) + 1;
  return `${year}-Q${q}`;
}

export function emptyDivisionStats(): BbfDivisionStats {
  return {
    matches: 0,
    wins: 0,
    losses: 0,
    totalPoints: 0,
    bestScore: 0,
    tags: 0,
    resets: 0,
    sacrifices: 0,
    flagUnions: 0,
    peakScaleTier: 8,
  };
}

export function loadBbfLedger(): BbfRecordLedger {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as BbfRecordLedger;
  } catch {
    return {};
  }
}

export function saveBbfLedger(ledger: BbfRecordLedger): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(ledger));
  } catch {
    // Ignore storage quota errors
  }
}

export function getPlayerQuarterRecord(playerKey: string, quarter = getCurrentQuarterKey()): BbfQuarterRecord {
  const ledger = loadBbfLedger();
  const key = (playerKey || 'guest').toLowerCase();
  const existing = ledger[key]?.[quarter];
  if (existing) return existing;
  return {
    quarter,
    ranked: emptyDivisionStats(),
    unranked: emptyDivisionStats(),
    updatedAt: Date.now(),
  };
}

export function getPlayerAllQuarters(playerKey: string): BbfQuarterRecord[] {
  const ledger = loadBbfLedger();
  const key = (playerKey || 'guest').toLowerCase();
  const curQ = getCurrentQuarterKey();
  const map = ledger[key] || {};
  const list = Object.values(map);
  if (!map[curQ]) {
    list.push(getPlayerQuarterRecord(key, curQ));
  }
  return list.sort((a, b) => b.quarter.localeCompare(a.quarter));
}

export function recordBbfMatchResult(params: {
  playerKey: string;
  ranked: boolean;
  won: boolean;
  teamScore: number;
  tags: number;
  resets: number;
  sacrifices: number;
  flagUnion: boolean;
  peakScaleTier: number;
}): BbfQuarterRecord {
  const ledger = loadBbfLedger();
  const key = (params.playerKey || 'guest').toLowerCase();
  const quarter = getCurrentQuarterKey();
  if (!ledger[key]) ledger[key] = {};
  const rec = ledger[key][quarter] ?? {
    quarter,
    ranked: emptyDivisionStats(),
    unranked: emptyDivisionStats(),
    updatedAt: Date.now(),
  };

  const div = params.ranked ? rec.ranked : rec.unranked;
  div.matches += 1;
  if (params.won) div.wins += 1;
  else div.losses += 1;
  div.totalPoints += params.teamScore;
  div.bestScore = Math.max(div.bestScore, params.teamScore);
  div.tags += params.tags;
  div.resets += params.resets;
  div.sacrifices += params.sacrifices;
  if (params.flagUnion) div.flagUnions += 1;
  div.peakScaleTier = Math.max(div.peakScaleTier, params.peakScaleTier);
  rec.updatedAt = Date.now();

  ledger[key][quarter] = rec;
  saveBbfLedger(ledger);
  return rec;
}
