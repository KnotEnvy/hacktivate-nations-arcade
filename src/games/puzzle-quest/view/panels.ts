// The two vellum leaves either side of the window, the spell cards under it
// and the ribbon above.

import { roundRectPath } from '@/games/shared/hud/canvasUi';
import { getPlayerSettings } from '@/lib/playerSettings';
import { CLASSES } from '../content/classes';
import { ENEMY_BY_ID } from '../content/enemies';
import { SPELLS } from '../content/spells';
import type { ClassId, Cost } from '../content/types';
import { COLORS, type Color } from '../logic/board';
import type { Charge, StatusKind } from '../logic/state';
import type { Mood } from '../render/art/kit';
import { gemSprite } from '../render/gems';
import { icon, plaque, vellum, vine, type Icon } from '../render/ornaments';
import { miniature, type Pose } from '../render/portraits';
import { heading } from '../render/quill';
import { paragraph, text } from '../render/text';
import { ALARM_INK, BONE, GOLD, GOLD_DARK, INK, INK_SOFT, LAPIS_DEEP, VERMILION } from '../render/theme';
import { LayerCache, stamp } from '../render/cache';

type Ctx = CanvasRenderingContext2D;

export const LEFT = { x: 5, y: 5, w: 168, h: 590 };
export const RIGHT = { x: 627, y: 5, w: 168, h: 590 };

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

export function healthBar(c: Ctx, x: number, y: number, w: number, shown: Shown, time: number): void {
  const h = 18;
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
  c.fillStyle = low ? '#d9301c' : '#a3261a';
  c.fillRect(x, y, w * frac, h);
  c.fillStyle = 'rgba(255,255,255,0.22)';
  c.fillRect(x, y + 2, w * frac, 4);
  if (low && !getPlayerSettings().reducedMotion) {
    c.fillStyle = `rgba(255,210,120,${0.18 + Math.sin(time * 6) * 0.14})`;
    c.fillRect(x, y, w * frac, h);
  }
  icon(c, 'heart', x + 11, y + h / 2, 13, BONE);
  text(c, `${Math.ceil(shown.hp)}/${shown.maxHp}`, x + w / 2 + 6, y + 14, { size: 14, mono: true, color: '#fff6e0', align: 'center' });
}

/** Ward and statuses as small labelled seals, wrapping onto a second row. */
function seals(c: Ctx, x: number, y: number, width: number, shown: Shown): void {
  const items: Array<{ icon: Icon; color: string; value: number }> = [];
  if (shown.ward > 0) items.push({ icon: 'shield', color: '#24438c', value: shown.ward });
  for (const key of Object.keys(STATUS) as StatusKind[]) {
    if (shown.status[key] > 0) items.push({ ...STATUS[key], value: shown.status[key] });
  }
  const step = items.length > 3 ? width / items.length : 50;
  items.forEach((item, i) => {
    const px = x + i * step;
    c.fillStyle = item.color;
    roundRectPath(c, px, y, Math.min(46, step - 3), 22, 6);
    c.fill();
    c.strokeStyle = INK;
    c.lineWidth = 1.2;
    c.stroke();
    if (step >= 36) icon(c, item.icon, px + 11, y + 11, 13, BONE);
    text(c, String(item.value), px + (step >= 36 ? 32 : Math.min(23, step / 2)), y + 16, { size: 13, mono: true, color: '#fff6e0', align: 'center' });
  });
  if (items.length === 0) {
    text(c, 'No ward, no ills', x + width / 2, y + 15, { size: 13, weight: 500, color: INK_SOFT, align: 'center' });
  }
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

export function manaCell(c: Ctx, color: Color, value: number, x: number, y: number, mine: boolean, capFraction: number): void {
  c.save();
  c.globalAlpha = mine ? 1 : 0.62;
  c.fillStyle = mine ? '#fff7e2' : 'rgba(120,90,50,0.14)';
  roundRectPath(c, x, y, 74, 34, 7);
  c.fill();
  c.strokeStyle = mine ? GOLD_DARK : 'rgba(90,60,30,0.45)';
  c.lineWidth = mine ? 2 : 1;
  c.stroke();
  c.fillStyle = 'rgba(215,167,60,0.45)';
  c.fillRect(x + 4, y + 29, 66 * Math.min(1, capFraction), 3);
  c.drawImage(gemSprite(color).canvas, x + 4, y + 3, 26, 26);
  text(c, String(value), x + 54, y + 23, { size: 18, mono: true, align: 'center' });
  c.restore();
}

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

export const manaSpot = (color: Color): { x: number; y: number } => {
  const i = COLORS.indexOf(color);
  return { x: LEFT.x + 10 + (i % 2) * 75 + 17, y: 268 + Math.floor(i / 2) * 38 + 17 };
};

export function heroPanel(c: Ctx, p: HeroPanel): void {
  const klass = CLASSES[p.classId];
  page(c, LEFT.x, LEFT.y, LEFT.w, LEFT.h, 11);
  const x = LEFT.x + 8;
  heading(c, klass.name, LEFT.x + LEFT.w / 2, 27, 17, 'red', 150);
  miniature(c, p.classId, x, 44, 152, 156, p.mood, p.pose);
  healthBar(c, x + 2, 208, 148, p.shown, p.time);
  seals(c, x + 1, 233, 150, p.shown);
  for (const color of COLORS) {
    const i = COLORS.indexOf(color);
    manaCell(c, color, p.shown.mana[color], LEFT.x + 10 + (i % 2) * 75, 268 + Math.floor(i / 2) * 38, klass.colors.includes(color), p.shown.mana[color] / p.cap);
  }
  text(c, p.relics.length ? 'Relics' : 'No relics yet', LEFT.x + LEFT.w / 2, 362, { size: 13, weight: 700, color: INK_SOFT, align: 'center' });
  p.relics.slice(0, 20).forEach((id, i) => relicMedal(c, id, x + 17 + (i % 4) * 39, 386 + Math.floor(i / 4) * 36, 15));
  if (p.relics.length <= 8) paragraph(c, klass.passive, LEFT.x + LEFT.w / 2, 478, 146, { size: 13, weight: 600, color: INK_SOFT, align: 'center' }, 16);
  icon(c, 'coin', x + 14, 566, 18, '#c98a14');
  text(c, String(p.florins), x + 28, 572, { size: 17, mono: true });
  if (p.candles !== null) {
    icon(c, 'candle', x + 106, 564, 22, VERMILION);
    text(c, `x${p.candles}`, x + 120, 572, { size: 17, mono: true });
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

function costRow(c: Ctx, cost: Cost, have: Record<Color, number>, x: number, y: number): void {
  let at = x;
  for (const color of COLORS) {
    const need = cost[color];
    if (!need) continue;
    c.drawImage(gemSprite(color).canvas, at, y - 13, 17, 17);
    const ready = have[color] >= need;
    text(c, `${Math.min(have[color], need)}/${need}`, at + 19, y, { size: 13, mono: true, color: ready ? ALARM_INK : INK });
    at += 66;
  }
}

/** What the beast is about: its appetite, its spells and anything it is chanting. */
function intent(c: Ctx, p: EnemyPanel, y: number): void {
  const def = ENEMY_BY_ID[p.enemyId];
  const x = RIGHT.x + 12;
  heading(c, 'Intent', RIGHT.x + RIGHT.w / 2, y + 8, 13, 'ink');
  let at = y + 34;
  const style = def.style;
  const hunts =
    style.deny >= 1.5 ? 'Denies your colours' : style.skull >= 5 ? 'Hungry for skulls' : style.own >= 2 ? 'Hoards for spells' : style.extra >= 7 ? 'Sets up big matches' : 'Takes the best it sees';
  icon(c, style.deny >= 1.5 ? 'eye' : style.skull >= 5 ? 'skull' : style.own >= 2 ? 'purse' : style.extra >= 7 ? 'bolt' : 'sword', x + 9, at - 5, 16, INK);
  at = paragraph(c, hunts, x + 23, at, 122, { size: 13, weight: 600 }, 16) + 6;
  for (const id of def.spells) {
    const spell = SPELLS[id];
    const charging = p.charge?.spellId === id;
    const ready = !charging && COLORS.every(k => p.shown.mana[k] >= (spell.cost[k] ?? 0));
    const height = charging ? 96 : 78;
    if (at + height > 494) break;
    c.fillStyle = charging ? '#f4cfa8' : ready ? '#fbe2b0' : 'rgba(255,250,232,0.6)';
    roundRectPath(c, x - 5, at - 4, 154, height - 5, 6);
    c.fill();
    c.strokeStyle = charging || ready ? VERMILION : 'rgba(90,60,30,0.4)';
    c.lineWidth = charging ? 2.5 : 1.2;
    c.stroke();
    if (spell.charge) icon(c, 'hourglass', x + 139, at + 8, 12, ALARM_INK);
    text(c, spell.name, x, at + 12, { size: 13, weight: 800, maxWidth: spell.charge ? 128 : 144 });
    paragraph(c, spell.text, x, at + 28, 144, { size: 13, weight: 500, color: INK_SOFT }, 15);
    if (charging && p.charge) {
      const k = Math.min(1, p.charge.broken / p.charge.need);
      text(c, `Break it: ${p.charge.broken}/${p.charge.need} harm`, x, at + 68, { size: 13, weight: 800, color: ALARM_INK, maxWidth: 144 });
      c.fillStyle = INK;
      c.fillRect(x, at + 75, 144, 9);
      c.fillStyle = '#f6c65a';
      c.fillRect(x + 1, at + 76, 142 * k, 7);
    } else {
      costRow(c, spell.cost, p.shown.mana, x, at + 67);
    }
    at += height;
  }
}

export function enemyPanel(c: Ctx, p: EnemyPanel): void {
  const def = ENEMY_BY_ID[p.enemyId];
  page(c, RIGHT.x, RIGHT.y, RIGHT.w, RIGHT.h, 23);
  const x = RIGHT.x + 4;
  const name = p.elite ? `Gilded ${def.name}` : def.name;
  const words = name.split(' ');
  if (name.length > 13 && words.length > 1) {
    const half = Math.ceil(words.length / 2);
    heading(c, words.slice(0, half).join(' '), RIGHT.x + RIGHT.w / 2, 22, 13, def.boss ? 'red' : 'ink', 152);
    heading(c, words.slice(half).join(' '), RIGHT.x + RIGHT.w / 2, 42, 13, def.boss ? 'red' : 'ink', 152);
  } else {
    heading(c, name, RIGHT.x + RIGHT.w / 2, 30, 15, def.boss ? 'red' : 'ink', 152);
  }
  miniature(c, p.enemyId, x, 54, 160, 204, p.mood, { ...p.pose, alpha: 1 - p.fade });
  if (p.elite) {
    c.strokeStyle = '#ffe389';
    c.lineWidth = 3;
    c.strokeRect(x + 2, 56, 156, 200);
  }
  if (p.fade > 0) {
    c.fillStyle = LAPIS_DEEP;
    for (let i = 0; i < 16; i++) {
      const a = i * 2.399;
      c.beginPath();
      c.arc(x + 80 + Math.cos(a) * (10 + i * 4), 160 + Math.sin(a) * (10 + i * 5), Math.max(0, p.fade * 22 - i * 0.6), 0, Math.PI * 2);
      c.fill();
    }
  }
  healthBar(c, x + 6, 266, 148, p.shown, p.time);
  seals(c, x + 5, 291, 150, p.shown);
  if (p.speech) {
    plaque(c, RIGHT.x + 7, 326, 154, 108, false);
    paragraph(c, p.speech, RIGHT.x + 17, 350, 134, { size: 14, weight: 600 }, 19);
    return;
  }
  intent(c, p, 322);
  text(c, 'Its inkpots', RIGHT.x + RIGHT.w / 2, 506, { size: 13, weight: 700, color: INK_SOFT, align: 'center' });
  const wanted = new Set(def.spells.flatMap(id => Object.keys(SPELLS[id].cost)));
  for (const color of COLORS) {
    const i = COLORS.indexOf(color);
    manaCell(c, color, p.shown.mana[color], RIGHT.x + 10 + (i % 2) * 75, 514 + Math.floor(i / 2) * 37, wanted.has(color), p.shown.mana[color] / 20);
  }
}

export interface SpellCard {
  spellId: string;
  key: number;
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
    c.lineWidth = 3;
    roundRectPath(c, x + 1.5, y + 1.5, w - 3, h - 3, 7);
    c.stroke();
  }
  c.fillStyle = card.usable ? VERMILION : INK_SOFT;
  c.beginPath();
  c.arc(x + 12, y + 13, 9, 0, Math.PI * 2);
  c.fill();
  text(c, String(card.key), x + 12, y + 18, { size: 13, mono: true, color: '#fff6e0', align: 'center' });
  if (!spell.quick) icon(c, 'hourglass', x + w - 12, y + 13, 13, ALARM_INK);

  // Cost first, so a glance says how close each card is.
  let at = x + 26;
  for (const color of COLORS) {
    const need = card.cost[color];
    if (need === undefined) continue;
    c.drawImage(gemSprite(color).canvas, at, y + 5, 16, 16);
    text(c, String(need), at + 17, y + 18, { size: 13, mono: true, color: card.mana[color] >= need ? INK : ALARM_INK });
    at += 33;
  }
  text(c, spell.name, x + w / 2, y + 37, { size: 13, weight: 800, align: 'center', maxWidth: w - 12 });
  if (card.note) text(c, card.note, x + w / 2, y + 70, { size: 15, weight: 800, color: ALARM_INK, align: 'center' });
  else paragraph(c, spell.text, x + w / 2, y + 54, w - 11, { size: 13, weight: 500, color: INK, align: 'center' }, 14);
}

export function ribbon(c: Ctx, title: string, detail: string, warn: boolean): void {
  const x = 179;
  const w = 442;
  c.fillStyle = warn ? '#7a1f12' : LAPIS_DEEP;
  roundRectPath(c, x, 2, w, 37, 8);
  c.fill();
  c.strokeStyle = GOLD;
  c.lineWidth = 2;
  c.stroke();
  if (detail) {
    text(c, title, x + w / 2, 18, { size: 15, weight: 800, color: '#ffe9a8', align: 'center', maxWidth: w - 16 });
    text(c, detail, x + w / 2, 34, { size: 13, weight: 500, color: '#f6eed5', align: 'center', maxWidth: w - 16 });
  } else {
    text(c, title, x + w / 2, 26, { size: 16, weight: 800, color: '#ffe9a8', align: 'center', maxWidth: w - 16 });
  }
}
