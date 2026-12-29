// What opens, what a result is worth and what tickets buy. Score and coins are
// paid for getting better, never for doing the same easy thing again.

import { ALL_DRILLS, BOOTHS, bossOf } from '../content/booths';
import { MEDAL_SCORES } from '../content/medals';
import {
  UPGRADES,
  rifleById,
  type RifleId,
  type UpgradeId,
} from '../content/rifles';
import { INPUT_ALLOWANCE } from '../content/rules';
import type { DrillDef } from '../content/streams';
import type { DrillSummary } from '../core/drill';
import type { ShowResult } from '../core/show';
import type { InputKind } from '../core/types';
import type { SaveData } from './save';

export const TICKETS_FOR_MEDAL: readonly number[] = [0, 5, 5, 8];
export const BOSS_TICKETS = 25;
export const DAILY_TICKETS = 15;
export const DAILY_UNLOCK_MEDALS = 2;
/** The Midnight Run banks this share of what it scores. */
export const ENDLESS_SHARE = 0.3;

export const medalOf = (save: SaveData, id: string): number =>
  save.drills[id]?.medal ?? 0;

export const medalCount = (save: SaveData): number =>
  ALL_DRILLS.reduce((n, d) => n + medalOf(save, d.id), 0);

export const goldCount = (save: SaveData): number =>
  ALL_DRILLS.filter(d => medalOf(save, d.id) === 3).length;

export const bossesBeaten = (save: SaveData): number =>
  BOOTHS.filter((_, i) => medalOf(save, bossOf(i).id) > 0).length;

export const boothOpen = (save: SaveData, booth: number): boolean =>
  booth === 0 || medalOf(save, bossOf(booth - 1).id) > 0;

export const bossOpen = (save: SaveData, booth: number): boolean =>
  boothOpen(save, booth) &&
  BOOTHS[booth].drills.every(d => d.boss || medalOf(save, d.id) > 0);

export const drillOpen = (save: SaveData, def: DrillDef): boolean =>
  def.boss ? bossOpen(save, def.booth) : boothOpen(save, def.booth);

export const dailyOpen = (save: SaveData): boolean =>
  medalCount(save) >= DAILY_UNLOCK_MEDALS;

export const endlessOpen = (save: SaveData): boolean => bossesBeaten(save) >= 1;

/** Score needed for silver and gold, for the way the player is aiming. */
export function medalScores(id: string, kind: InputKind): [number, number] {
  const [silver, gold] = MEDAL_SCORES[id] ?? [4000, 6000];
  const k = INPUT_ALLOWANCE[kind].score;
  const round = (n: number) => Math.round((n * k) / 100) * 100;
  return [round(silver), round(gold)];
}

export function medalFor(id: string, summary: DrillSummary): number {
  if (!summary.won) return 0;
  const [silver, gold] = medalScores(id, summary.kind);
  return summary.score >= gold ? 3 : summary.score >= silver ? 2 : 1;
}

export interface Award {
  /** Added to the run score the arcade shows and pays coins for. */
  banked: number;
  /** Medal steps gained: each is a coin pickup. */
  newMedals: number;
  medal: number;
  previousMedal: number;
  previousBest: number;
  newBest: boolean;
  tickets: number;
  /** A booth or show this result has just opened. */
  opened: string | null;
}

function lifetime(save: SaveData, summary: DrillSummary, won: boolean): void {
  save.life.bulls += summary.bulls;
  save.life.reloads += summary.perfectReloads;
  save.life.banks += summary.banks;
  save.life.combo = Math.max(save.life.combo, summary.bestCombo);
  if (won) {
    save.life.drills += 1;
    if (summary.accuracy >= 0.999 && summary.strikes === 0) {
      save.life.clean += 1;
    }
  }
}

function openedBy(before: SaveData, after: SaveData): string | null {
  for (let i = BOOTHS.length - 1; i >= 0; i--) {
    if (!boothOpen(before, i) && boothOpen(after, i)) {
      return `${BOOTHS[i].name} is open`;
    }
    if (!bossOpen(before, i) && bossOpen(after, i)) {
      return `${bossOf(i).name} awaits`;
    }
  }
  if (!endlessOpen(before) && endlessOpen(after)) {
    return 'Midnight Run is open';
  }
  if (!dailyOpen(before) && dailyOpen(after)) {
    return 'Daily Gauntlet is open';
  }
  return null;
}

/** Record a finished show in the save and say what it was worth. */
export function award(
  save: SaveData,
  result: ShowResult,
  today: string
): Award {
  const before: SaveData = {
    ...save,
    drills: { ...save.drills },
  };
  const { summary } = result;
  const out: Award = {
    banked: 0,
    newMedals: 0,
    medal: 0,
    previousMedal: 0,
    previousBest: 0,
    newBest: false,
    tickets: 0,
    opened: null,
  };

  if (result.mode === 'drill' && result.def) {
    const def = result.def;
    const record = save.drills[def.id] ?? {
      medal: 0,
      best: 0,
      time: 0,
      plays: 0,
    };
    out.previousMedal = record.medal;
    out.previousBest = record.best;
    out.medal = medalFor(def.id, summary);
    const next = { ...record, plays: record.plays + 1 };
    if (summary.won) {
      out.newBest = summary.score > record.best;
      out.banked = Math.max(0, summary.score - record.best);
      next.best = Math.max(record.best, summary.score);
      next.time =
        record.time > 0 ? Math.min(record.time, summary.time) : summary.time;
      next.medal = Math.max(record.medal, out.medal);
      for (let tier = record.medal + 1; tier <= out.medal; tier++) {
        out.tickets += TICKETS_FOR_MEDAL[tier];
        out.newMedals += 1;
      }
      if (def.boss && record.medal === 0) out.tickets += BOSS_TICKETS;
    }
    save.drills[def.id] = next;
    lifetime(save, summary, summary.won);
  } else if (result.mode === 'daily') {
    const same = save.daily.date === today;
    const best = same ? save.daily.best : 0;
    const cleared = same && save.daily.cleared;
    const won = result.cleared >= 3;
    out.previousBest = best;
    out.newBest = summary.score > best;
    out.banked = Math.max(0, summary.score - best);
    if (won && !cleared) {
      out.tickets += DAILY_TICKETS;
      save.life.dailies += 1;
    }
    save.daily = {
      date: today,
      best: Math.max(best, summary.score),
      cleared: cleared || won,
    };
    lifetime(save, summary, false);
  } else {
    out.previousBest = save.endless.score;
    out.newBest = summary.score > save.endless.score;
    out.banked = Math.round(summary.score * ENDLESS_SHARE);
    // A ticket for every wave deeper than ever before.
    out.tickets = Math.max(0, result.wave - save.endless.wave);
    save.endless = {
      wave: Math.max(save.endless.wave, result.wave),
      score: Math.max(save.endless.score, summary.score),
    };
    lifetime(save, summary, false);
  }

  save.tickets += out.tickets;
  out.opened = openedBy(before, save);
  return out;
}

export function buyRifle(save: SaveData, id: RifleId): boolean {
  const rifle = rifleById(id);
  if (save.rifles.includes(id) || save.tickets < rifle.cost) return false;
  save.tickets -= rifle.cost;
  save.rifles.push(id);
  save.equipped = id;
  return true;
}

export function equipRifle(save: SaveData, id: RifleId): boolean {
  if (!save.rifles.includes(id) || save.equipped === id) return false;
  save.equipped = id;
  return true;
}

/** The price of the next step, or null when the part is finished. */
export const upgradeCost = (save: SaveData, id: UpgradeId): number | null =>
  UPGRADES.find(u => u.id === id)?.costs[save.upgrades[id]] ?? null;

export function buyUpgrade(save: SaveData, id: UpgradeId): boolean {
  const cost = upgradeCost(save, id);
  if (cost === null || save.tickets < cost) return false;
  save.tickets -= cost;
  save.upgrades[id] += 1;
  return true;
}
