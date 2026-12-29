import type { Mods } from './heroes';

export interface BrushDef {
  id: string;
  name: string;
  text: string;
  price: number;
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
  lineAt: 4,
  ringAt: 7,
  relay: 1.3,
  power: 1,
  ...extra,
});

export const BRUSHES: Record<string, BrushDef> = {
  reed: brush('reed', 'Reed Brush', 'The one you started with.', 0),
  horsehair: brush('horsehair', 'Horsehair', '+1 ink per stroke.', 140, {
    ink: 1,
  }),
  wolf: brush('wolf', 'Wolf-hair', 'Three in a row is already a Line.', 200, {
    lineAt: 3,
  }),
  goat: brush('goat', 'Goat-hair', 'Rings close with just five runes.', 220, {
    ringAt: 5,
  }),
  crane: brush('crane', 'Crane Quill', 'Hand-offs hit 60% harder.', 260, {
    relay: 1.6,
  }),
  otter: brush('otter', 'Otter Mop', '+2 ink, but 8% less power.', 320, {
    ink: 2,
    power: 0.92,
  }),
};

export interface CharmDef {
  id: string;
  name: string;
  text: string;
  price: number;
  mods: Mods;
}

const charm = (
  id: string,
  name: string,
  text: string,
  price: number,
  mods: Mods
): CharmDef => ({ id, name, text, price, mods });

export const CHARMS: Record<string, CharmDef> = {
  pear: charm('pear', 'Pear Seed', '+15% health.', 60, { hp: 0.15 }),
  cord: charm('cord', 'Red Cord', '+10% power.', 80, { power: 0.1 }),
  button: charm('button', 'Old Button', 'Start with a 14 shield.', 70, {
    ward: 14,
  }),
  bell: charm('bell', 'Tin Bell', 'Start half lit.', 110, { head: 0.5 }),
  glass: charm('glass', 'River Glass', 'Waking mends 6% health.', 130, {
    mend: 0.06,
  }),
  wing: charm('wing', 'Moth Wing', 'Great strokes from 4 runes.', 160, {
    great: 4,
  }),
  chart: charm('chart', 'Star Chart', 'Skill needs 2 fewer runes.', 150, {
    charge: 2,
  }),
  kiln: charm('kiln', 'Kiln Chip', '+22% power.', 0, { power: 0.22 }),
  stag: charm('stag', 'Stag Tine', '+35% health.', 0, { hp: 0.35 }),
  clapper: charm('clapper', 'Bell Clapper', 'Start with a 40 shield.', 0, {
    ward: 40,
  }),
  thread: charm('thread', 'Red Thread', '+1 ink for the whole party.', 0, {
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
