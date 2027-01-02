// The two vellum leaves either side of the window, the spell cards under it
// and the ribbon above. Nothing here that must be read is under 20 px: an
// upright phone shows this picture at half size.

import { blink, markBox } from '@/games/shared/fx/comfort';
import { roundRectPath } from '@/games/shared/hud/canvasUi';
import { getPlayerSettings } from '@/lib/playerSettings';
import { CLASSES } from '../content/classes';
import { ENEMY_BY_ID } from '../content/enemies';
import { RELIC_BY_ID } from '../content/relics';
import { SPELLS } from '../content/spells';
import type { AiStyle, ClassId, Cost } from '../content/types';
import { COLORS, type Color } from '../logic/board';
import type { Charge, StatusKind } from '../logic/state';
import type { Mood } from '../render/art/kit';
import { gemSprite } from '../render/gems';
import { icon, plaque, vellum, vine, type Icon } from '../render/ornaments';
import { miniature, type Pose } from '../render/portraits';
import { heading, quillWidth } from '../render/quill';
import { lines, paragraph, text } from '../render/text';
import { ALARM_INK, BONE, GOLD, GOLD_DARK, INK, INK_SOFT, LAPIS_DEEP, VERMILION } from '../render/theme';
import { LayerCache, stamp } from '../render/cache';

type Ctx = CanvasRenderingContext2D;

export const LEFT = { x: 4, y: 4, w: 172, h: 480 };
export const RIGHT = { x: 624, y: 4, w: 172, h: 480 };
export const CARD = { y: 488, w: 195, h: 108 };
export const cardX = (i: number): number => 4 + i * 199;

/** The turn ribbon's own band at the head of each leaf, kept free all fight. */
export const TURN_BAND = { y: 6, h: 24 };
const PIC_Y = 82;
const PIC_W = 152;
/** One picture height for both sides: shorter when the beast has two spells to tell. */
const picHeight = (enemyId: string): number =>
  ENEMY_BY_ID[enemyId].spells.length > 1 ? 90 : 138;

export interface Shown {
  hp: number;
  maxHp: number;
  ward: number;
  /** Trails behind hp so a wound can be seen draining. */
  ghost: number;
  mana: Record<Color, number>;
  status: Record<StatusKind, number>;
}

const pages = new LayerCache(4);

export function page(c: Ctx, x: number, y: number, w: number, h: number, seed: number): void {
  const layer = pages.get(`${w}x${h}:${seed}`, w + 6, h + 6, p => {
    vellum(p, 3, 3, w, h, seed);
    p.strokeStyle = GOLD_DARK;
    p.lineWidth = 1.5;
    p.strokeRect(8, 8, w - 10, h - 10);
    p.strokeStyle = 'rgba(184,52,31,0.55)';
    p.lineWidth = 1;
    p.strokeRect(10.5, 10.5, w - 15, h - 15);
    vine(p, 12, h - 4, w - 12, h - 4, seed);
  });
  stamp(c, layer, x - 3, y - 3);
}

const STATUS: Record<StatusKind, { icon: Icon; color: string; label: string }> = {
  scorch: { icon: 'flame', color: '#b8341f', label: 'Scorch' },
  venom: { icon: 'venom', color: '#2f7a4c', label: 'Venom' },
  gag: { icon: 'gag', color: '#6a3d9a', label: 'Gag' },
  daze: { icon: 'daze', color: '#8a5f18', label: 'Daze' },
  fury: { icon: 'fury', color: '#9e1b12', label: 'Fury' },
};

export function healthBar(c: Ctx, x: number, y: number, w: number, shown: Shown, time: number, h = 24): void {
  const frac = Math.max(0, shown.hp / shown.maxHp);
  const ghost = Math.max(0, shown.ghost / shown.maxHp);
  c.fillStyle = INK;
  roundRectPath(c, x - 2, y - 2, w + 4, h + 4, 6);
  c.fill();
  c.fillStyle = '#4a2a22';
  c.fillRect(x, y, w, h);
  c.fillStyle = '#f6c65a';
  c.fillRect(x, y, w * ghost, h);
  const low = frac <= 0.3;
  c.fillStyle = low ? '#d9301c' : '#8f2016';
  c.fillRect(x, y, w * frac, h);
  c.fillStyle = 'rgba(255,255,255,0.18)';
  c.fillRect(x, y + 2, w * frac, 4);
  if (low && !getPlayerSettings().reducedMotion) {
    // Flashes off: the warning light holds instead of pulsing.
    c.fillStyle = `rgba(255,210,120,${blink(0.18 + Math.sin(time * 6) * 0.14, 0.18)})`;
    c.fillRect(x, y, w * frac, h);
  }
  icon(c, 'heart', x + 14, y + h / 2, 17, BONE);
  text(c, `${Math.ceil(shown.hp)}/${shown.maxHp}`, x + w / 2 + 8, y + h / 2 + 8 + (h - 24) / 4, { size: 23, mono: true, color: '#fff6e0', align: 'center' });
}

/** Ward and statuses as numbered seals, each with its own shape. */
export function seals(c: Ctx, x: number, y: number, width: number, shown: Shown, h = 28, widest = 56, perRow = Infinity): void {
  const items: Array<{ icon: Icon; color: string; value: number }> = [];
  if (shown.ward > 0) items.push({ icon: 'shield', color: '#24438c', value: shown.ward });
  for (const key of Object.keys(STATUS) as StatusKind[]) {
    if (shown.status[key] > 0) items.push({ ...STATUS[key], value: shown.status[key] });
  }
  const step = Math.min(widest, width / Math.max(1, Math.min(perRow, items.length)));
  items.forEach((item, i) => {
    // Past `perRow`, the next row goes above.
    const px = x + (i % perRow) * step;
    const py = y - Math.floor(i / perRow) * (h + 2);
    c.fillStyle = item.color;
    roundRectPath(c, px, py, step - 3, h, 7);
    c.fill();
    c.strokeStyle = INK;
    c.lineWidth = 1.2;
    c.stroke();
    icon(c, item.icon, px + 11, py + h / 2, 15, BONE);
    text(c, String(item.value), px + step / 2 + 8, py + h / 2 + 7 + (h - 28) / 4, { size: 20, mono: true, color: '#fff6e0', align: 'center', maxWidth: step - 22 });
  });
}

const RELIC_LOOK: Record<string, [Icon, string]> = {
  bookmark: ['book', '#9e1b12'],
  'bone-quill': ['skull', '#3b2a1c'],
  scales: ['coin', '#8a5f18'],
  'rose-shard': ['daze', '#a3264a'],
  'hollow-candle': ['candle', '#3c2154'],
  'hair-shirt': ['fury', '#6b4a2a'],
  'vellum-aegis': ['shield', '#24438c'],
  hourglass: ['hourglass', '#1d5560'],
  'black-letter': ['sword', '#17151a'],
  capital: ['crown', '#8e2a1c'],
  weathercock: ['bolt', '#2f6fd6'],
  'pilgrim-shell': ['heart', '#c4602b'],
  'phoenix-gall': ['flame', '#c4361f'],
  'salamander-skin': ['wyrm', '#c96a1f'],
  quicksilver: ['venom', '#6b7480'],
  'thorn-binding': ['shield', '#2f7a4c'],
  'gall-flask': ['venom', '#2f5a24'],
  lapis: ['eye', '#24438c'],
  inkwell: ['book', '#141c46'],
  'guild-seal': ['purse', '#7a4d12'],
};

export function relicMedal(c: Ctx, id: string, x: number, y: number, r: number): void {
  const [name, color] = RELIC_LOOK[id] ?? ['quest', INK];
  c.fillStyle = GOLD;
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
  c.fill();
  c.strokeStyle = INK;
  c.lineWidth = 1.4;
  c.stroke();
  c.fillStyle = color;
  c.beginPath();
  c.arc(x, y, r * 0.76, 0, Math.PI * 2);
  c.fill();
  icon(c, name, x, y, r * 1.05, '#fff1c4');
}

function manaCell(c: Ctx, color: Color, value: number, x: number, y: number, mine: boolean, capFraction: number): void {
  c.save();
  // High contrast keeps every count solid; the fill and rim say which are yours.
  c.globalAlpha = mine || getPlayerSettings().highContrast ? 1 : 0.62;
  c.fillStyle = mine ? '#fff7e2' : 'rgba(120,90,50,0.14)';
  roundRectPath(c, x, y, 80, 40, 8);
  c.fill();
  c.strokeStyle = mine ? GOLD_DARK : 'rgba(90,60,30,0.45)';
  c.lineWidth = mine ? 2 : 1;
  c.stroke();
  c.fillStyle = 'rgba(215,167,60,0.45)';
  c.fillRect(x + 4, y + 35, 72 * Math.min(1, capFraction), 3);
  c.drawImage(gemSprite(color).canvas, x + 4, y + 4, 31, 31);
  text(c, String(value), x + 57, y + 28, { size: 22, mono: true, align: 'center' });
  c.restore();
}

/** Candles are lives, and say so wherever they are counted. */
export const livesText = (n: number): string => `${n} ${n === 1 ? 'life' : 'lives'}`;

export interface HeroPanel {
  classId: ClassId;
  shown: Shown;
  cap: number;
  florins: number;
  candles: number | null;
  relics: string[];
  mood: Mood;
  pose: Pose;
  time: number;
}

const MANA_Y = 284;
const manaCorner = (i: number) => ({ x: LEFT.x + 4 + (i % 2) * 84, y: MANA_Y + Math.floor(i / 2) * 44 });

export const manaSpot = (color: Color): { x: number; y: number } => {
  const at = manaCorner(COLORS.indexOf(color));
  return { x: at.x + 20, y: at.y + 20 };
};

export const RELICS_SHOWN = 8;
export const relicSpot = (i: number): { x: number; y: number } => ({
  x: LEFT.x + 26 + (i % 4) * 40,
  y: 394 + Math.floor(i / 4) * 34,
});

/** Where a fighter's picture hangs on its leaf. */
export const portraitRect = (side: 'hero' | 'enemy', enemyId: string): { x: number; y: number; w: number; h: number } => ({
  x: (side === 'hero' ? LEFT.x : RIGHT.x) + 10,
  y: PIC_Y,
  w: PIC_W,
  h: picHeight(enemyId),
});

export function heroPanel(c: Ctx, p: HeroPanel, enemyId: string): void {
  const klass = CLASSES[p.classId];
  page(c, LEFT.x, LEFT.y, LEFT.w, LEFT.h, 11);
  heading(c, klass.name, LEFT.x + LEFT.w / 2, 60, 23, 'red', 148);
  const pic = portraitRect('hero', enemyId);
  miniature(c, p.classId, pic.x, pic.y, pic.w, pic.h, p.mood, p.pose);
  healthBar(c, LEFT.x + 12, pic.y + pic.h + 4, 148, p.shown, p.time);
  seals(c, LEFT.x + 6, pic.y + pic.h + 30, 162, p.shown);
  COLORS.forEach((color, i) => {
    const at = manaCorner(i);
    manaCell(c, color, p.shown.mana[color], at.x, at.y, klass.colors.includes(color), p.shown.mana[color] / p.cap);
  });
  const shownRelics = p.relics.length > RELICS_SHOWN ? RELICS_SHOWN - 1 : p.relics.length;
  p.relics.slice(0, shownRelics).forEach((id, i) => relicMedal(c, id, relicSpot(i).x, relicSpot(i).y, 16));
  if (p.relics.length > shownRelics) {
    const at = relicSpot(shownRelics);
    text(c, `+${p.relics.length - shownRelics}`, at.x, at.y + 7, { size: 20, weight: 800, align: 'center' });
  }
  icon(c, 'coin', LEFT.x + 20, 460, 22, '#c98a14');
  text(c, String(p.florins), LEFT.x + 33, 467, { size: 21, mono: true, maxWidth: 32 });
  if (p.candles !== null) {
    icon(c, 'candle', LEFT.x + 74, 458, 26, VERMILION);
    text(c, livesText(p.candles), LEFT.x + 84, 467, { size: 21, weight: 800, maxWidth: 76 });
  }
}

export interface EnemyPanel {
  enemyId: string;
  shown: Shown;
  elite: boolean;
  mood: Mood;
  pose: Pose;
  time: number;
  charge: Charge | null;
  /** 0..1 as the beast dissolves into ink. */
  fade: number;
  /** A line spoken as the fight opens. */
  speech: string | null;
}

export function costRow(c: Ctx, cost: Cost, have: Record<Color, number>, x: number, y: number): void {
  let at = x;
  for (const color of COLORS) {
    const need = cost[color];
    if (!need) continue;
    c.drawImage(gemSprite(color).canvas, at, y - 18, 22, 22);
    const ready = have[color] >= need;
    text(c, `${Math.min(have[color], need)}/${need}`, at + 24, y, { size: 20, mono: true, color: ready ? ALARM_INK : INK, maxWidth: 50 });
    at += 76;
  }
}

export function appetite(style: AiStyle): { icon: Icon; words: string } {
  if (style.deny >= 1.5) return { icon: 'eye', words: 'Denies you' };
  if (style.skull >= 5) return { icon: 'skull', words: 'Wants skulls' };
  if (style.own >= 2) return { icon: 'purse', words: 'Hoards mana' };
  if (style.extra >= 7) return { icon: 'bolt', words: 'Plans combos' };
  return { icon: 'sword', words: 'Takes the best' };
}

/** How near a spell is to landing: 0 to 1, and 2 once it is announced. */
export function closeness(p: Pick<EnemyPanel, 'shown' | 'charge'>, id: string): number {
  if (p.charge?.spellId === id) return 2;
  let have = 0;
  let need = 0;
  for (const color of COLORS) {
    const cost = SPELLS[id].cost[color] ?? 0;
    have += Math.min(cost, p.shown.mana[color]);
    need += cost;
  }
  return need ? have / need : 1;
}

/** The beast's spells, nearest to landing first. */
export const nearestSpells = (p: Pick<EnemyPanel, 'enemyId' | 'shown' | 'charge'>): string[] =>
  [...ENEMY_BY_ID[p.enemyId].spells].sort((a, b) => closeness(p, b) - closeness(p, a));

/** What the beast is about: its appetite and the two spells nearest to landing. */
function intent(c: Ctx, p: EnemyPanel, top: number): void {
  const def = ENEMY_BY_ID[p.enemyId];
  const x = RIGHT.x + 10;
  const hunts = appetite(def.style);
  icon(c, hunts.icon, x + 6, top + 287, 19, INK);
  text(c, hunts.words, x + 19, top + 295, { weight: 800, maxWidth: 132 });

  const [first, second] = nearestSpells(p);
  let at = top + 304;
  [first, second].forEach((id, slot) => {
    if (!id) return;
    const spell = SPELLS[id];
    const charging = p.charge?.spellId === id;
    const ready = !charging && closeness(p, id) >= 1;
    const words = lines(c, spell.text, 154, { weight: 500 });
    // Below its words: how to break it, or how near its price is. The second
    // spell drops the price while the first is being written.
    const foot = charging ? 40 : slot === 0 || !p.charge ? 26 : 0;
    const height = 32 + words.length * 24 + foot;
    c.fillStyle = charging ? '#f4cfa8' : ready ? '#fbe2b0' : 'rgba(255,250,232,0.6)';
    roundRectPath(c, x - 4, at, 160, height, 7);
    c.fill();
    c.strokeStyle = charging || ready ? VERMILION : 'rgba(90,60,30,0.4)';
    c.lineWidth = charging ? 3 : 1.2;
    c.stroke();
    if (charging) markBox(c, 'danger', x - 4, at, 160, height, 1);
    text(c, spell.name, x, at + 23, { weight: 800, maxWidth: 152 });
    words.forEach((line, i) => text(c, line, x, at + 48 + i * 24, { weight: 500 }));
    const below = at + 32 + words.length * 24;
    if (charging && p.charge) {
      const k = Math.min(1, p.charge.broken / p.charge.need);
      icon(c, 'hourglass', x + 143, below + 9, 17, ALARM_INK);
      text(c, `Hit ${p.charge.need - p.charge.broken} more`, x, below + 17, { weight: 800, color: ALARM_INK });
      c.fillStyle = INK;
      c.fillRect(x, below + 24, 152, 11);
      c.fillStyle = '#f6c65a';
      c.fillRect(x + 1, below + 25, 150 * k, 9);
    } else if (foot) {
      costRow(c, spell.cost, p.shown.mana, x, below + 18);
      if (spell.charge) icon(c, 'hourglass', x + 145, below + 10, 15, ALARM_INK);
    }
    at += height + 5;
  });
}

/** A beast's name, broken so that no line has to be squeezed to fit its page. */
function nameplate(c: Ctx, name: string, style: 'red' | 'ink'): void {
  const cx = RIGHT.x + RIGHT.w / 2;
  const room = 148;
  if (quillWidth(name, 23) <= room) {
    heading(c, name, cx, 60, 23, style, room);
    return;
  }
  const words = name.split(' ');
  const widest = (parts: string[]) => Math.max(...parts.map(part => quillWidth(part, 18)));
  // The evenest way to break it in two, keeping the word order.
  const two = words
    .slice(1)
    .map((_, i) => [words.slice(0, i + 1).join(' '), words.slice(i + 1).join(' ')])
    .sort((a, b) => widest(a) - widest(b))[0];
  if (!two) {
    heading(c, name, cx, 60, 23, style, room);
    return;
  }
  // Capitals stand as tall as their size: 23 apart keeps two lines clear of each other.
  two.forEach((part, i) => heading(c, part, cx, 45 + i * 23, 18, style, room));
}

export function enemyPanel(c: Ctx, p: EnemyPanel): void {
  const def = ENEMY_BY_ID[p.enemyId];
  page(c, RIGHT.x, RIGHT.y, RIGHT.w, RIGHT.h, 23);
  const x = RIGHT.x + 6;
  nameplate(c, p.elite ? `Gilded ${def.name}` : def.name, def.boss ? 'red' : 'ink');
  const pic = portraitRect('enemy', p.enemyId);
  const foot = pic.y + pic.h;
  miniature(c, p.enemyId, pic.x, pic.y, pic.w, pic.h, p.mood, { ...p.pose, alpha: 1 - p.fade });
  if (p.elite) {
    c.strokeStyle = '#ffe389';
    c.lineWidth = 3;
    c.strokeRect(pic.x + 2, pic.y + 2, pic.w - 4, pic.h - 4);
  }
  if (p.fade > 0) {
    c.fillStyle = LAPIS_DEEP;
    for (let i = 0; i < 16; i++) {
      const a = i * 2.399;
      c.beginPath();
      c.arc(pic.x + pic.w / 2 + Math.cos(a) * (10 + i * 3), pic.y + pic.h / 2 + Math.sin(a) * (8 + i * 4), Math.max(0, p.fade * 22 - i * 0.6), 0, Math.PI * 2);
      c.fill();
    }
  }
  healthBar(c, x + 6, foot + 4, 148, p.shown, p.time);
  seals(c, x - 1, foot + 30, 162, p.shown);
  if (p.speech) {
    plaque(c, RIGHT.x + 6, foot + 66, 160, 412 - foot, false);
    paragraph(c, p.speech, RIGHT.x + 15, foot + 94, 146, { weight: 600 }, 26);
    return;
  }
  // Its lines are set 295 and 304 below this: the appetite, then the spells.
  intent(c, p, foot - 215);
}

export interface SpellCard {
  spellId: string;
  /** The number key that casts it; null on a touch screen. */
  key: number | null;
  cost: Cost;
  mana: Record<Color, number>;
  usable: boolean;
  /** Why it cannot be cast, when it cannot. */
  note: string | null;
  aiming: boolean;
}

export function spellCard(c: Ctx, x: number, y: number, w: number, h: number, card: SpellCard, focused: boolean): void {
  const spell = SPELLS[card.spellId];
  plaque(c, x, y, w, h, focused || card.aiming, card.usable);
  if (!card.usable && !card.note) {
    // The card fills with ink as the pots do.
    let have = 0;
    let need = 0;
    for (const color of COLORS) {
      const cost = card.cost[color] ?? 0;
      have += Math.min(cost, card.mana[color]);
      need += cost;
    }
    const rise = (h - 10) * (need ? have / need : 0);
    c.fillStyle = 'rgba(246,224,160,0.85)';
    c.fillRect(x + 5, y + h - 5 - rise, w - 10, rise);
  }
  if (card.usable || card.aiming) {
    c.strokeStyle = card.aiming ? VERMILION : GOLD;
    c.lineWidth = 3.5;
    roundRectPath(c, x + 1.5, y + 1.5, w - 3, h - 3, 7);
    c.stroke();
  }
  let at = x + 9;
  if (card.key !== null) {
    c.fillStyle = card.usable ? VERMILION : INK_SOFT;
    c.beginPath();
    c.arc(x + 18, y + 18, 13, 0, Math.PI * 2);
    c.fill();
    text(c, String(card.key), x + 18, y + 25, { size: 20, mono: true, color: '#fff6e0', align: 'center' });
    at += 30;
  }
  if (!spell.quick) icon(c, 'hourglass', x + w - 17, y + 18, 18, ALARM_INK);

  // Cost first, so a glance says how close each card is. A gag takes its place,
  // never the words saying what the spell does.
  if (card.note) text(c, card.note, x + w / 2, y + 26, { weight: 800, color: ALARM_INK, align: 'center' });
  else {
    for (const color of COLORS) {
      const need = card.cost[color];
      if (need === undefined) continue;
      c.drawImage(gemSprite(color).canvas, at, y + 6, 24, 24);
      text(c, String(need), at + 26, y + 27, { mono: true, color: card.mana[color] >= need ? INK : ALARM_INK });
      at += 60;
    }
  }
  text(c, spell.name, x + w / 2, y + 52, { weight: 800, align: 'center', maxWidth: w - 12 });
  paragraph(c, spell.text, x + w / 2, y + 77, w - 8, { weight: 500, color: INK, align: 'center' }, 24);
}

export function ribbon(c: Ctx, title: string, detail: string, warn: boolean): void {
  const x = 179;
  const w = 442;
  c.fillStyle = warn ? '#7a1f12' : LAPIS_DEEP;
  roundRectPath(c, x, 1, w, 47, 8);
  c.fill();
  c.strokeStyle = GOLD;
  c.lineWidth = 2;
  c.stroke();
  if (detail) {
    text(c, title, x + w / 2, 20, { size: 20, weight: 800, color: '#ffe9a8', align: 'center', maxWidth: w - 12 });
    text(c, detail, x + w / 2, 43, { size: 23, weight: 500, color: '#f6eed5', align: 'center', maxWidth: w - 12 });
  } else {
    text(c, title, x + w / 2, 31, { size: 22, weight: 800, color: '#ffe9a8', align: 'center', maxWidth: w - 12 });
  }
}

/**
 * What each relic does, in full, in a plaque sized to the words. `edge` is its
 * top, or with `above` its bottom. A long list runs to a second column.
 */
export function relicNote(c: Ctx, ids: string[], x: number, edge: number, width: number, above = false, bottom = 600): void {
  const columns = ids.length > 6 ? 2 : 1;
  const inner = width - 24;
  const blocks = ids.map(id => ({
    name: RELIC_BY_ID[id].name,
    words: lines(c, RELIC_BY_ID[id].text, inner, { weight: 500 }),
  }));
  const rows = Math.ceil(blocks.length / columns);
  const tall = (block: { words: string[] }) => 30 + block.words.length * 25;
  const stacks = Array.from({ length: columns }, (_, i) => blocks.slice(i * rows, (i + 1) * rows));
  const height = 16 + Math.max(...stacks.map(stack => stack.reduce((sum, block) => sum + tall(block), 0)));
  const left = Math.min(x, 796 - width * columns);
  const top = Math.max(4, above ? edge - height : Math.min(edge, bottom - 4 - height));
  plaque(c, left, top, width * columns, height, false);
  stacks.forEach((stack, i) => {
    let at = top + 30;
    for (const block of stack) {
      const px = left + i * width + 12;
      text(c, block.name, px, at, { weight: 800, maxWidth: inner });
      block.words.forEach((line, n) => text(c, line, px, at + 27 + n * 25, { weight: 500 }));
      at += tall(block);
    }
  });
}
