// What a gallery regular has earned. The parser accepts anything, so an old or
// damaged save only loses what is unreadable.

import {
  noUpgrades,
  RIFLES,
  UPGRADES,
  type RifleId,
  type UpgradeLevels,
} from '../content/rifles';
import { ALL_DRILLS } from '../content/booths';
import type { DifficultyId } from '../content/rules';

export type TouchAim = 'offset' | 'drag';

export interface DrillRecord {
  /** 0 none, 1 bronze, 2 silver, 3 gold. */
  medal: number;
  best: number;
  /** Fastest clear in mouse-equivalent seconds; 0 before the first. */
  time: number;
  plays: number;
}

export interface Lifetime {
  drills: number;
  bulls: number;
  reloads: number;
  /** Drills finished without a single wasted round. */
  clean: number;
  combo: number;
  dailies: number;
  banks: number;
}

export interface SaveData {
  version: 1;
  drills: Record<string, DrillRecord>;
  tickets: number;
  rifles: RifleId[];
  equipped: RifleId;
  upgrades: UpgradeLevels;
  difficulty: DifficultyId;
  assist: boolean;
  touchAim: TouchAim;
  endless: { wave: number; score: number };
  daily: { date: string; best: number; cleared: boolean };
  life: Lifetime;
}

export const freshSave = (): SaveData => ({
  version: 1,
  drills: {},
  tickets: 0,
  rifles: ['penny'],
  equipped: 'penny',
  upgrades: noUpgrades(),
  difficulty: 'standard',
  assist: true,
  touchAim: 'offset',
  endless: { wave: 0, score: 0 },
  daily: { date: '', best: 0, cleared: false },
  life: {
    drills: 0,
    bulls: 0,
    reloads: 0,
    clean: 0,
    combo: 0,
    dailies: 0,
    banks: 0,
  },
});

const obj = (v: unknown): Record<string, unknown> =>
  v && typeof v === 'object' && !Array.isArray(v)
    ? (v as Record<string, unknown>)
    : {};

const num = (v: unknown, max = 1e9): number =>
  typeof v === 'number' && Number.isFinite(v)
    ? Math.max(0, Math.min(max, v))
    : 0;

const whole = (v: unknown, max = 1e9): number => Math.floor(num(v, max));

export function parseSave(raw: unknown): SaveData {
  const save = freshSave();
  const data = obj(raw);

  const drills = obj(data.drills);
  for (const def of ALL_DRILLS) {
    if (!Object.prototype.hasOwnProperty.call(drills, def.id)) continue;
    const r = obj(drills[def.id]);
    save.drills[def.id] = {
      medal: whole(r.medal, 3),
      best: whole(r.best),
      time: num(r.time, 1e5),
      plays: whole(r.plays),
    };
  }

  save.tickets = whole(data.tickets, 1e6);

  const owned = Array.isArray(data.rifles) ? data.rifles : [];
  save.rifles = RIFLES.map(r => r.id).filter(
    id => id === 'penny' || owned.includes(id)
  );
  const equipped = save.rifles.find(id => id === data.equipped);
  if (equipped) save.equipped = equipped;

  const levels = obj(data.upgrades);
  for (const up of UPGRADES) {
    save.upgrades[up.id] = whole(levels[up.id], up.costs.length);
  }

  if (data.difficulty === 'relaxed' || data.difficulty === 'sharp') {
    save.difficulty = data.difficulty;
  }
  if (typeof data.assist === 'boolean') save.assist = data.assist;
  if (data.touchAim === 'drag') save.touchAim = 'drag';

  const endless = obj(data.endless);
  save.endless = {
    wave: whole(endless.wave, 999),
    score: whole(endless.score),
  };

  const daily = obj(data.daily);
  save.daily = {
    date: typeof daily.date === 'string' ? daily.date.slice(0, 10) : '',
    best: whole(daily.best),
    cleared: daily.cleared === true,
  };

  const life = obj(data.life);
  for (const key of Object.keys(save.life) as Array<keyof Lifetime>) {
    save.life[key] = whole(life[key]);
  }
  return save;
}
