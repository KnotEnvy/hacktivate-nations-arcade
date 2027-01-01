import type { Mods } from './heroes';

export interface BrushDef {
  id: string;
  name: string;
  text: string;
  price: number;
  /** Sold once this many beacons are lit. */
  from: number;
  ink: number;
  /** Tiles in a straight run that count as a Line. */
  lineAt: number;
  /** Tiles needed to close a Ring. */
  ringAt: number;
  /** Multiplier for a run handed off from another element. */
  relay: number;
  power: number;
}

const brush = (
  id: string,
  name: string,
  text: string,
  price: number,
  extra: Partial<BrushDef> = {}
): BrushDef => ({
  id,
  name,
  text,
  price,
  ink: 0,
  from: 0,
  lineAt: 4,
  ringAt: 7,
  relay: 1.3,
  power: 1,
  ...extra,
});

export const BRUSHES: Record<string, BrushDef> = {
  reed: brush('reed', 'Reed Brush', 'Your first brush.', 0),
  horsehair: brush('horsehair', 'Horsehair', '+1 ink.', 260, {
    ink: 1,
  }),
  wolf: brush('wolf', 'Wolf-hair', '3 in a row is a Line.', 420, {
    from: 1,
    lineAt: 3,
  }),
  goat: brush('goat', 'Goat-hair', 'Rings need only 5.', 520, {
    from: 2,
    ringAt: 5,
  }),
  crane: brush('crane', 'Crane Quill', 'Hand-offs hit harder.', 700, {
    from: 3,
    relay: 1.6,
  }),
  otter: brush('otter', 'Otter Mop', '+2 ink, 8% weaker.', 900, {
    from: 4,
    ink: 2,
    power: 0.92,
  }),
};

export interface CharmDef {
  id: string;
  name: string;
  text: string;
  price: number;
  from: number;
  mods: Mods;
}

const charm = (
  id: string,
  name: string,
  text: string,
  price: number,
  mods: Mods,
  from = 0
): CharmDef => ({ id, name, text, price, mods, from });

export const CHARMS: Record<string, CharmDef> = {
  pear: charm('pear', 'Pear Seed', '+15% health.', 110, { hp: 0.15 }),
  cord: charm('cord', 'Red Cord', '+10% power.', 180, { power: 0.1 }),
  button: charm('button', 'Old Button', 'Start with a 14 shield.', 150, {
    ward: 14,
  }),
  bell: charm('bell', 'Tin Bell', 'Start half lit.', 320, { head: 0.5 }, 1),
  glass: charm('glass', 'River Glass', 'Heal 6% on waking.', 440, {
    mend: 0.06,
  }, 1),
  wing: charm('wing', 'Moth Wing', 'Great from 4 runes.', 650, {
    great: 4,
  }, 3),
  chart: charm('chart', 'Star Chart', 'Skill needs 2 fewer.', 540, {
    charge: 2,
  }, 2),
  seal: charm('seal', 'Ink Seal', '+1 ink, +15% power.', 1400, {
    ink: 1,
    power: 0.15,
  }, 3),
  kiln: charm('kiln', 'Kiln Chip', '+22% power.', 0, { power: 0.22 }),
  stag: charm('stag', 'Stag Tine', '+35% health.', 0, { hp: 0.35 }),
  clapper: charm('clapper', 'Bell Clapper', 'Start with a 40 shield.', 0, {
    ward: 40,
  }),
  thread: charm('thread', 'Red Thread', '+1 ink for all.', 0, {
    ink: 1,
  }),
  pim: charm('pim', "Pim's Whistle", '+15% power and health.', 0, {
    power: 0.15,
    hp: 0.15,
  }),
};

export const isCharmId = (v: unknown): v is string =>
  typeof v === 'string' && Object.prototype.hasOwnProperty.call(CHARMS, v);

export const isBrushId = (v: unknown): v is string =>
  typeof v === 'string' && Object.prototype.hasOwnProperty.call(BRUSHES, v);
