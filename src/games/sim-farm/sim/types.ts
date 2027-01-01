// The whole farm as plain data: what the save holds and the rules act on.

import type { CropId, Family, Nutrients } from '../content/crops';
import type {
  AnimalId,
  HelperId,
  RecipeId,
  UpgradeId,
} from '../content/farm';
import type { GoodId } from '../content/goods';
import type { ChallengeId, ModeId } from '../content/modes';
import type { GoalId, VillagerId } from '../content/town';

export const SEASON_DAYS = 12;
export const YEAR_DAYS = SEASON_DAYS * 4;
export const CAMPAIGN_DAYS = YEAR_DAYS * 3;
export const SEASON_NAMES = ['Spring', 'Summer', 'Autumn', 'Winter'] as const;
export const PEST_NEWS = 'Pests in the beds! Tap them away';

export const WEATHERS = [
  'sun',
  'cloud',
  'rain',
  'storm',
  'heat',
  'frost',
  'snow',
] as const;
export type Weather = (typeof WEATHERS)[number];

export interface Sky {
  /** What will really happen. */
  w: Weather;
  /** Fixed luck of the forecast for this day, 0..1. */
  u: number;
  /** What the forecast says while it is wrong. */
  alt: Weather;
}

export interface Tile {
  tilled: boolean;
  crop: CropId | null;
  /** Growth days so far; winter days count half. */
  age: number;
  /** 0 (bone dry) .. 6 (soaked). */
  water: number;
  /** Days in a row without water. */
  dry: number;
  /** Days a ripe crop has been left standing. */
  over: number;
  soil: Nutrients;
  /** Family of the last crop that grew here. */
  last: Family | null;
  /** How many times in a row the family has been repeated. */
  repeat: number;
  /** Sown after beans or peas. */
  boost: boolean;
  pest: boolean;
  dead: boolean;
  covered: boolean;
  /** Share of the harvest lost to pests and weather, 0..1. */
  harm: number;
}

export interface Stack {
  qty: number;
  /** Average days in the barn. */
  age: number;
}

export interface Job {
  recipe: RecipeId;
  left: number;
}

export interface Order {
  id: number;
  from: VillagerId;
  good: GoodId;
  qty: number;
  pay: number;
  /** Absolute day it is due (offers: day the offer lapses). */
  due: number;
  /** Days allowed once accepted. */
  days: number;
}

export interface GoalProgress {
  given: Partial<Record<GoodId, number>>;
  paid: number;
  done: boolean;
}

export interface Ledger {
  income: number;
  spent: number;
  harvests: number;
  orders: number;
  goals: number;
  lost: number;
  points: number;
}

export interface Report extends Ledger {
  year: number;
  season: number;
  soil: number;
  /** Set at the end of a year: goals finished during it. */
  festival: number | null;
}

export interface Ending {
  won: boolean;
  /** Campaign: how many projects were finished. */
  goals: number;
}

export interface Totals {
  harvests: number;
  sales: number;
  orders: number;
  made: number;
  goals: number;
  rotated: number;
  bestSeason: number;
  seasons: number;
}

export interface Farm {
  mode: ModeId;
  challenge: ChallengeId | null;
  rng: number;
  /** Absolute day; 0 is the first morning of year 1 spring. */
  day: number;
  /** The day this farm began (challenges start mid-year). */
  start: number;
  money: number;
  energy: number;
  water: number;
  land: number;
  tiles: Tile[];
  upgrades: Record<UpgradeId, number>;
  animals: Record<AnimalId, number>;
  tended: Record<AnimalId, boolean>;
  hunger: number;
  woolDays: number;
  honeyDays: number;
  stock: Partial<Record<GoodId, Stack>>;
  feed: number;
  compost: number;
  fert: Nutrients;
  jobs: Job[];
  auto: RecipeId[];
  helpers: HelperId[];
  drift: Partial<Record<GoodId, number>>;
  glut: Partial<Record<GoodId, number>>;
  history: Partial<Record<GoodId, number[]>>;
  hot: { good: GoodId; days: number } | null;
  /** [0] is today, then the next three days. */
  sky: Sky[];
  offers: Order[];
  orders: Order[];
  nextId: number;
  goals: Partial<Record<GoalId, GoalProgress>>;
  rep: number;
  /** Orders delivered in a row without missing one. */
  streak: number;
  ledger: Ledger;
  yearGoals: number;
  totals: Totals;
  /** Score earned over the farm's life; only ever goes up. */
  score: number;
  report: Report | null;
  over: Ending | null;
  /** Season in which Hazel last lent seed money. */
  lentSeason: number;
}

export type Tone = 'good' | 'bad' | 'info';

export type FarmEvent =
  | {
      t:
        | 'till'
        | 'sow'
        | 'water'
        | 'clear'
        | 'soil'
        | 'cover'
        | 'sprout'
        | 'ripe'
        | 'die'
        | 'pest';
      tile: number;
    }
  | { t: 'harvest'; tile: number; good: GoodId; qty: number }
  | { t: 'sale'; good: GoodId; qty: number; money: number }
  | { t: 'spend'; money: number }
  | { t: 'collect'; animal: AnimalId; good: GoodId; qty: number }
  | { t: 'build'; id: string }
  | { t: 'order'; money: number }
  | { t: 'goal'; id: GoalId }
  | { t: 'news'; text: string; tone: Tone }
  | { t: 'day' }
  | { t: 'season' }
  | { t: 'over' };

export type Command =
  | { c: 'till' | 'water' | 'harvest' | 'clear' | 'cover'; tile: number }
  | { c: 'sow'; tile: number; crop: CropId }
  | { c: 'compost'; tile: number }
  | { c: 'fert'; tile: number; which: keyof Nutrients }
  | { c: 'sell'; good: GoodId; qty: number }
  | { c: 'buyFeed'; qty: number }
  | { c: 'buyFert'; which: keyof Nutrients; qty: number }
  | { c: 'buyAnimal' | 'sellAnimal' | 'tend'; animal: AnimalId }
  | { c: 'upgrade'; id: UpgradeId }
  | { c: 'land' }
  | { c: 'make' | 'auto'; recipe: RecipeId }
  | { c: 'hire' | 'fire'; helper: HelperId }
  | { c: 'accept' | 'decline' | 'deliver'; id: number }
  | { c: 'give'; goal: GoalId }
  | { c: 'pay'; goal: GoalId; money?: number }
  | { c: 'sleep' }
  | { c: 'closeReport' };

export interface Result {
  ok: boolean;
  /** Why not, in a few words. */
  why?: string;
  events: FarmEvent[];
}
