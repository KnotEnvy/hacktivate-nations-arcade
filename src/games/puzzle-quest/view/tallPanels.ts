// The upright duel's panels: the same facts as the 4:3 leaves, set larger and
// laid across the top, with the spell cards two by two under the window.

import { markBox } from '@/games/shared/fx/comfort';
import { roundRectPath } from '@/games/shared/hud/canvasUi';
import { getPlayerSettings } from '@/lib/playerSettings';
import { CLASSES } from '../content/classes';
import { ENEMY_BY_ID } from '../content/enemies';
import { SPELLS } from '../content/spells';
import type { Cost } from '../content/types';
import { COLORS, type Color } from '../logic/board';
import { gemSprite } from '../render/gems';
import { icon, plaque } from '../render/ornaments';
import { miniature } from '../render/portraits';
import { heading } from '../render/quill';
import { lines, paragraph, text } from '../render/text';
import { ALARM_INK, GOLD, GOLD_DARK, INK, INK_SOFT, LAPIS_DEEP, VELLUM_LIGHT, VERMILION } from '../render/theme';
import type { Point, Rect } from './layout';
import { appetite, costRow, healthBar, livesText, nearestSpells, closeness, page, relicMedal, seals, type EnemyPanel, type HeroPanel, type SpellCard } from './panels';

type Ctx = CanvasRenderingContext2D;

/** Where the pieces of a fighter's panel sit. */
interface Slots {
  portrait: Rect;
  /** The column beside the portrait. */
  side: Rect;
  roomy: boolean;
  bar: Rect;
}

function slots(r: Rect, mirrored: boolean): Slots {
  const roomy = r.h >= 210;
  const w = roomy ? Math.min(176, Math.round(r.h * 0.5)) : 96;
  const top = roomy ? r.y + 50 : r.y + 8;
  const h = roomy ? Math.min(Math.round(w * 1.45), r.y + r.h - 56 - top) : r.h - 16;
  const portrait = { x: mirrored ? r.x + r.w - 8 - w : r.x + 8, y: top, w, h };
  const side = { x: mirrored ? r.x + 10 : r.x + w + 16, y: top, w: r.w - w - 26, h };
  return { portrait, side, roomy, bar: { x: side.x, y: mirrored && !roomy ? r.y + 44 : side.y + 2, w: side.w, h: 32 } };
}

/** The pot of one colour in the hero's panel. */
function pot(r: Rect, i: number): Rect {
  const { side, roomy, bar } = slots(r, false);
  const top = bar.y + bar.h + 8;
  if (roomy) {
    const w = (side.w - 6) / 2;
    return { x: side.x + (i % 2) * (w + 6), y: top + Math.floor(i / 2) * 46, w, h: 40 };
  }
  const w = (side.w - 12) / 4;
  return { x: side.x + i * (w + 4), y: top, w, h: 36 };
}

/** Where the coins are counted, and where won ones fly. */
export function tallPurse(r: Rect): Point {
  const { side, roomy, bar } = slots(r, false);
  return roomy ? { x: r.x + 206, y: r.y + r.h - 27 } : { x: side.x + side.w - 72, y: bar.y + bar.h + 57 };
}

/** Where a colour's mana flies to. */
export function tallManaSpot(r: Rect, color: Color): Point {
  const at = pot(r, COLORS.indexOf(color));
  return { x: at.x + 16, y: at.y + at.h / 2 };
}

/** Where the face of a fighter is, for wounds and sparks. */
export function tallFace(r: Rect, mirrored: boolean): Point {
  const { portrait } = slots(r, mirrored);
  return { x: portrait.x + portrait.w / 2, y: portrait.y + portrait.h * 0.45 };
}

/** The picture of a fighter on the upright page. */
export const tallPortrait = (r: Rect, mirrored: boolean): Rect => slots(r, mirrored).portrait;

/** The upright page draws its figures larger in their frames. */
const FIGURE = 1.2;

/** Where a finger opens the relic notes. */
export function tallRelicTap(r: Rect): Rect {
  const { portrait, roomy } = slots(r, false);
  return roomy ? { x: r.x, y: r.y + r.h - 56, w: r.w * 0.66, h: 56 } : portrait;
}

export function tallHero(c: Ctx, r: Rect, p: HeroPanel): void {
  const klass = CLASSES[p.classId];
  const { portrait, side, roomy, bar } = slots(r, false);
  page(c, r.x, r.y, r.w, r.h, 11);
  if (roomy) heading(c, klass.name, r.x + r.w / 2, r.y + 28, 32, 'red', r.w - 30);
  miniature(c, p.classId, portrait.x, portrait.y, portrait.w, portrait.h, p.mood, p.pose, FIGURE);
  // A short page counts the lives beside the health; there is no room below.
  const barW = roomy || p.candles === null ? bar.w : bar.w - 128;
  healthBar(c, bar.x, bar.y, barW, p.shown, p.time, bar.h);
  COLORS.forEach((color, i) => {
    const at = pot(r, i);
    const mine = klass.colors.includes(color);
    c.save();
    c.globalAlpha = mine || getPlayerSettings().highContrast ? 1 : 0.62;
    c.fillStyle = mine ? '#fff7e2' : 'rgba(120,90,50,0.14)';
    roundRectPath(c, at.x, at.y, at.w, at.h, 8);
    c.fill();
    c.strokeStyle = mine ? GOLD_DARK : 'rgba(90,60,30,0.45)';
    c.lineWidth = mine ? 2 : 1;
    c.stroke();
    c.fillStyle = 'rgba(215,167,60,0.6)';
    c.fillRect(at.x + 3, at.y + at.h - 4, (at.w - 6) * Math.min(1, p.shown.mana[color] / p.cap), 3);
    c.drawImage(gemSprite(color).canvas, at.x + 2, at.y + (at.h - 30) / 2, 30, 30);
    text(c, String(p.shown.mana[color]), (at.x + 30 + at.x + at.w) / 2, at.y + at.h / 2 + 10, { mono: true, align: 'center', maxWidth: at.w - 32 });
    c.restore();
  });
  const purse = (x: number, y: number) => {
    icon(c, 'coin', x + 12, y - 9, 24, '#c98a14');
    text(c, String(p.florins), x + 28, y, { mono: true, maxWidth: 44 });
  };
  const lives = (x: number, y: number) => {
    if (p.candles === null) return;
    icon(c, 'candle', x + 9, y - 11, 28, VERMILION);
    text(c, livesText(p.candles), x + 22, y, { weight: 800, maxWidth: r.x + r.w - x - 34 });
  };
  if (roomy) {
    seals(c, side.x, pot(r, 2).y + 50, side.w, p.shown, 34, 70);
    const y = r.y + r.h - 18;
    const fits = 5;
    const shownRelics = p.relics.length > fits ? fits - 1 : p.relics.length;
    p.relics.slice(0, shownRelics).forEach((id, i) => relicMedal(c, id, r.x + 26 + i * 36, y - 10, 17));
    if (p.relics.length > shownRelics) text(c, `+${p.relics.length - shownRelics}`, r.x + 8 + shownRelics * 36, y, { weight: 800 });
    const coins = tallPurse(r);
    purse(coins.x - 12, y);
    lives(r.x + 266, y);
    return;
  }
  const y = pot(r, 0).y + 44;
  seals(c, side.x - 2, y, side.w - 92, p.shown, 34, 52);
  purse(tallPurse(r).x - 12, y + 22);
  lives(bar.x + barW + 8, bar.y + 27);
  if (p.relics.length) {
    // One medal stands for them all: tap the portrait to read them.
    relicMedal(c, p.relics[0], portrait.x + 18, portrait.y + portrait.h - 18, 17);
    text(c, String(p.relics.length), portrait.x + portrait.w - 8, portrait.y + portrait.h - 8, { weight: 800, color: '#fff6e0', align: 'right' });
  }
}

/** The beast's price for a spell, "have/need" by gem, set against `right`. */
function price(c: Ctx, id: string, mana: Record<Color, number>, right: number, y: number, draw: boolean): number {
  let at = right;
  for (const color of COLORS) {
    const need = SPELLS[id].cost[color];
    if (!need) continue;
    const words = `${Math.min(mana[color], need)}/${need}`;
    at -= 30 + words.length * 17;
    if (draw) {
      c.drawImage(gemSprite(color).canvas, at, y - 23, 28, 28);
      text(c, words, at + 30, y, { mono: true, color: mana[color] >= need ? ALARM_INK : INK });
    }
    at -= 6;
  }
  return right - at;
}

/** One row of type on the beast's card: closer set on a short one. */
const ROW_SHORT = 28;
const ROW = 31;

/**
 * One coming spell on the beast's card: its name, what is gathered of its price
 * and what it does, or once announced what stops it. It takes at most `rows`
 * rows, each `row` high. `draw` takes the top of its box.
 */
function threat(c: Ctx, p: EnemyPanel, id: string, x: number, w: number, rows: number, row = ROW) {
  const spell = SPELLS[id];
  const charge = p.charge?.spellId === id ? p.charge : null;
  const inner = w - 12;
  const priceW = charge ? 0 : price(c, id, p.shown.mana, 0, 0, false);
  const hours = spell.charge ? 28 : 0;
  const beside = charge !== null || lines(c, spell.name, inner - priceW - hours - 6, { weight: 800 }).length === 1;
  const priceRow = !beside && rows >= 3 ? 1 : 0;
  const left = rows - 1 - priceRow - (charge ? 1 : 0);
  let body = lines(c, spell.text, inner, { weight: 700 });
  // Short of rows, the last one takes the rest and is set narrower.
  if (body.length > left) body = left > 0 ? [...body.slice(0, left - 1), body.slice(left - 1).join(' ')] : [];
  const height = (1 + priceRow + body.length + (charge ? 1 : 0)) * row + 4;
  const draw = (y: number) => {
    const ready = !charge && closeness(p, id) >= 1;
    c.fillStyle = charge ? '#f4cfa8' : ready ? '#fbe2b0' : 'rgba(255,250,232,0.75)';
    roundRectPath(c, x, y, w, height, 8);
    c.fill();
    c.strokeStyle = charge || ready ? VERMILION : 'rgba(90,60,30,0.4)';
    c.lineWidth = charge ? 3 : 1.5;
    c.stroke();
    if (charge) markBox(c, 'danger', x, y, w, height, 1);
    let at = y + row - (row === ROW ? 5 : 4);
    if (hours) icon(c, 'hourglass', x + 18, at - 9, 22, ALARM_INK);
    // The price sits on the name's row unless it has a row of its own.
    const nameW = priceRow || charge ? inner - hours : inner - priceW - hours - 6;
    text(c, spell.name, x + 6 + hours, at, { weight: 800, color: charge || ready ? ALARM_INK : INK, maxWidth: nameW });
    if (!charge) {
      if (priceRow) at += row;
      price(c, id, p.shown.mana, x + w - 4, at, true);
    }
    for (const line of body) text(c, line, x + 6, (at += row), { weight: 700, maxWidth: inner });
    if (!charge) return;
    at += row;
    const words = `Hit ${charge.need - charge.broken} more`;
    const barX = x + 6 + Math.min(inner * 0.62, 150);
    text(c, words, x + 6, at, { weight: 800, color: ALARM_INK, maxWidth: barX - x - 12 });
    const barW = x + w - 8 - barX;
    c.fillStyle = INK;
    c.fillRect(barX, at - 17, barW, 16);
    c.fillStyle = '#f6c65a';
    c.fillRect(barX + 2, at - 15, (barW - 4) * Math.min(1, charge.broken / charge.need), 12);
  };
  return { height, draw, whole: body.length > 0 };
}

/**
 * The beast's card. Its next spell, or the one it has announced, stays on it all
 * fight. Answers whether everything it has to tell is there.
 */
export function tallEnemy(c: Ctx, r: Rect, p: EnemyPanel): boolean {
  const def = ENEMY_BY_ID[p.enemyId];
  const { portrait, side, roomy, bar } = slots(r, true);
  page(c, r.x, r.y, r.w, r.h, 23);
  const name = p.elite ? `Gilded ${def.name}` : def.name;
  if (roomy) heading(c, name, r.x + r.w / 2, r.y + 28, 32, def.boss ? 'red' : 'ink', r.w - 30);
  else text(c, name, side.x, r.y + 27, { weight: 800, color: def.boss ? ALARM_INK : INK, maxWidth: side.w });
  miniature(c, p.enemyId, portrait.x, portrait.y, portrait.w, portrait.h, p.mood, { ...p.pose, alpha: 1 - p.fade }, FIGURE);
  if (p.elite) {
    c.strokeStyle = '#ffe389';
    c.lineWidth = 3;
    c.strokeRect(portrait.x + 2, portrait.y + 2, portrait.w - 4, portrait.h - 4);
  }
  if (p.fade > 0) {
    c.save();
    c.beginPath();
    c.rect(portrait.x, portrait.y, portrait.w, portrait.h);
    c.clip();
    c.fillStyle = LAPIS_DEEP;
    for (let i = 0; i < 16; i++) {
      const a = i * 2.399;
      c.beginPath();
      c.arc(portrait.x + portrait.w / 2 + Math.cos(a) * (10 + i * 3), portrait.y + portrait.h / 2 + Math.sin(a) * (8 + i * 4), Math.max(0, p.fade * 24 - i * 0.6), 0, Math.PI * 2);
      c.fill();
    }
    c.restore();
  }
  const marked = p.shown.ward > 0 || Object.values(p.shown.status).some(n => n > 0);
  const marksOnPicture = () => {
    if (marked) seals(c, portrait.x + 2, portrait.y + portrait.h - 36, portrait.w - 4, p.shown, 34, 52, 2);
  };
  const ids = nearestSpells(p);
  const end = r.y + r.h - (roomy ? 8 : 2);
  const fitting = (room: number, row = ROW) => Math.floor((room - 4) / row);

  if (!roomy) {
    // A short card: name, health, the spell. Its marks sit on its picture.
    healthBar(c, side.x, r.y + 33, side.w, p.shown, p.time, 26);
    marksOnPicture();
    const top = r.y + 60;
    const next = threat(c, p, ids[0], side.x - 4, side.w + 4, fitting(end - top, ROW_SHORT), ROW_SHORT);
    next.draw(end - next.height);
    return next.whole && ids.length === 1;
  }

  healthBar(c, bar.x, bar.y, bar.w, p.shown, p.time, bar.h);
  // The next spell takes the card's whole width under the picture when it can.
  const under = fitting(end - (portrait.y + portrait.h + 6));
  const wide = under >= 2;
  const first = wide ? threat(c, p, ids[0], r.x + 8, r.w - 16, under) : null;
  // The column ends above it, or runs to the foot of the card.
  const foot = first ? end - first.height - 6 : end;
  // Under the health: its seals, what it hunts, and room for a spell.
  let floor = bar.y + bar.h + (marked ? 84 : 44);
  const crowded = !first && foot - floor < ROW * 3 + 4;
  if (crowded) {
    marksOnPicture();
    floor = bar.y + bar.h + 6;
  } else {
    seals(c, side.x - 2, bar.y + bar.h + 8, side.w, p.shown, 34, 62);
    const hunts = appetite(def.style);
    const y = bar.y + bar.h + (marked ? 76 : 36);
    icon(c, hunts.icon, side.x + 12, y - 9, 24, INK);
    text(c, hunts.words, side.x + 30, y, { weight: 800, maxWidth: side.w - 30 });
  }
  let shown = 0;
  let whole = true;
  let at = foot;
  const column = (id: string, rows: number) => {
    const spell = threat(c, p, id, side.x - 4, side.w + 4, rows);
    if (rows < 2 || spell.height > at - floor) return;
    spell.draw((at -= spell.height));
    at -= 6;
    shown++;
    whole &&= spell.whole;
  };
  if (first) {
    first.draw(end - first.height);
    shown++;
    whole = first.whole;
    if (ids[1]) column(ids[1], fitting(foot - floor));
  } else {
    // The nearer spell is read first, so the further one goes underneath.
    const rows = fitting(foot - floor);
    const both = ids[1] && threat(c, p, ids[0], 0, side.w + 4, rows).height + threat(c, p, ids[1], 0, side.w + 4, rows).height + 6 <= foot - floor;
    if (both) column(ids[1], rows);
    column(ids[0], rows);
  }
  return whole && shown === ids.length;
}

/** A line or two the duel has to say, across the page. */
export function tallWords(c: Ctx, r: Rect, title: string, detail: string, warn: boolean): void {
  c.fillStyle = warn ? '#7a1f12' : LAPIS_DEEP;
  roundRectPath(c, r.x, r.y, r.w, r.h, 8);
  c.fill();
  c.strokeStyle = GOLD;
  c.lineWidth = 2;
  c.stroke();
  const mid = r.x + r.w / 2;
  if (!detail) {
    text(c, title, mid, r.y + r.h / 2 + 11, { size: 32, weight: 800, color: '#ffe9a8', align: 'center', maxWidth: r.w - 16 });
    return;
  }
  const gap = (r.h - 66) / 2;
  text(c, title, mid, r.y + gap + 28, { weight: 800, color: '#ffe9a8', align: 'center', maxWidth: r.w - 16 });
  text(c, detail, mid, r.y + gap + 59, { weight: 500, color: '#f6eed5', align: 'center', maxWidth: r.w - 16 });
}

/** What the beast said as the fight opened. */
export function tallSpeech(c: Ctx, r: Rect, speech: string): void {
  plaque(c, r.x, r.y, r.w, r.h, false);
  paragraph(c, speech, r.x + r.w / 2, r.y + (r.h - 66) / 2 + 28, r.w - 24, { weight: 600, align: 'center' }, 31);
}

/** The beast's next spells, or the one it has announced. */
export function tallIntent(c: Ctx, r: Rect, p: Pick<EnemyPanel, 'enemyId' | 'shown' | 'charge'>): void {
  const gap = (r.h - 66) / 2;
  const first = r.y + gap + 29;
  const second = r.y + gap + 60;
  if (p.charge) {
    const spell = SPELLS[p.charge.spellId];
    plaque(c, r.x, r.y, r.w, r.h, false, true, '#f4cfa8');
    markBox(c, 'danger', r.x, r.y, r.w, r.h, -1, 3);
    icon(c, 'hourglass', r.x + 24, first - 9, 26, ALARM_INK);
    text(c, `${spell.name}: ${spell.text}`, r.x + 46, first, { weight: 800, color: ALARM_INK, maxWidth: r.w - 60 });
    text(c, `Hit ${p.charge.need - p.charge.broken} more to stop it`, r.x + 14, second, { weight: 800, maxWidth: r.w * 0.55 });
    c.fillStyle = INK;
    c.fillRect(r.x + r.w * 0.6, second - 18, r.w * 0.38, 18);
    c.fillStyle = '#f6c65a';
    c.fillRect(r.x + r.w * 0.6 + 2, second - 16, (r.w * 0.38 - 4) * Math.min(1, p.charge.broken / p.charge.need), 14);
    return;
  }
  const spells = nearestSpells(p).slice(0, 2);
  const w = (r.w - (spells.length - 1) * 6) / spells.length;
  spells.forEach((id, i) => {
    const spell = SPELLS[id];
    const x = r.x + i * (w + 6);
    const ready = closeness(p, id) >= 1;
    plaque(c, x, r.y, w, r.h, false, true, ready ? '#fbe2b0' : undefined);
    const cost = COLORS.filter(color => spell.cost[color]).length * 76;
    text(c, spell.name, x + 12, first, { weight: 800, color: ready ? ALARM_INK : INK, maxWidth: w - cost - 24 });
    costRow(c, spell.cost, p.shown.mana, x + w - cost - 6, first + 1);
    const lone = spells.length === 1 ? appetite(ENEMY_BY_ID[p.enemyId].style).words : '';
    text(c, spell.text, x + 12, second, { weight: 500, maxWidth: lone ? w * 0.6 : w - 22 });
    if (lone) text(c, lone, x + w - 12, second, { weight: 600, color: INK_SOFT, align: 'right', maxWidth: w * 0.36 });
  });
}

function costs(c: Ctx, cost: Cost, mana: Record<Color, number>, x: number, y: number): void {
  let at = x;
  for (const color of COLORS) {
    const need = cost[color];
    if (need === undefined) continue;
    c.drawImage(gemSprite(color).canvas, at, y - 28, 34, 34);
    text(c, String(need), at + 37, y, { size: 32, mono: true, color: mana[color] >= need ? INK : ALARM_INK });
    at += 80;
  }
}

export function tallSpellCard(c: Ctx, r: Rect, card: SpellCard, focused: boolean): void {
  const spell = SPELLS[card.spellId];
  const { x, y, w, h } = r;
  plaque(c, x, y, w, h, focused || card.aiming, card.usable, VELLUM_LIGHT, '#dccb9f');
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
    c.lineWidth = 4;
    roundRectPath(c, x + 2, y + 2, w - 4, h - 4, 7);
    c.stroke();
  }
  const spent = COLORS.filter(color => card.cost[color] !== undefined).length * 80;
  const tail = spell.quick ? 0 : 24;
  if (h < 140) {
    const first = y + Math.round(h * 0.4);
    const head = card.note ? 110 : spent;
    text(c, spell.name, x + 12, first, { weight: 800, maxWidth: w - head - tail - 22 });
    if (!spell.quick) icon(c, 'hourglass', x + w - head - 20, first - 10, 22, ALARM_INK);
    if (card.note) text(c, card.note, x + w - 12, first, { weight: 800, color: ALARM_INK, align: 'right' });
    else costs(c, card.cost, card.mana, x + w - spent - 6, first);
    text(c, spell.text, x + w / 2, y + h - Math.round(h * 0.17), { size: 30, weight: 700, align: 'center', maxWidth: w - 16 });
    return;
  }
  text(c, spell.name, x + w / 2, y + 40, { size: 35, weight: 800, align: 'center', maxWidth: w - 60 });
  if (!spell.quick) icon(c, 'hourglass', x + w - 24, y + 28, 24, ALARM_INK);
  if (card.note) text(c, card.note, x + w / 2, y + 79, { weight: 800, color: ALARM_INK, align: 'center' });
  else costs(c, card.cost, card.mana, x + (w - spent + 8) / 2, y + 79);
  paragraph(c, spell.text, x + w / 2, y + 113, w - 20, { size: 30, weight: 700, align: 'center' }, 31);
}
