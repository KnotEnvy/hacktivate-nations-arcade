// Draws a fight: the lit stage above, the unrolled rune paper below.

import { getPlayerSettings } from '@/lib/playerSettings';
import { flashAlpha } from '@/games/shared/fx/juice';
import { inkLimit, intentDamage, intentOf, livingFoes, skillReady } from '../battle/engine';
import { adjacent, COLS, ROWS } from '../battle/path';
import type { BattleState, Foe, Tile } from '../battle/types';
import { ELEMENT_INFO, type Element } from '../content/elements';
import { ENEMIES, type IntentKind } from '../content/enemies';
import { HEROES } from '../content/heroes';
import { EYE_COLOR, EYES, foeSheet } from '../render/foes';
import { drawFigure, drawPortrait, paperLantern } from '../render/heroes';
import {
  alpha,
  blot,
  brush,
  circle,
  darkness,
  glow,
  grain,
  INK,
  paragraph,
  poly,
  sheet,
  tag,
  text,
  type Ctx,
  type Light,
  type Point,
} from '../render/paint';
import { glyph, runeSheet } from '../render/runes';
import { battleBackdrop } from '../render/scenery';
import type { BattleScreen } from './battle';
import type { Button, Host } from './common';
import { BOARD, cellCentre, foeSpot, heroSpot, slotBox, type Spot } from './layout';
import { snapshot, type Shown } from './playback';

const BOARD_W = COLS * BOARD.cell;
const BOARD_H = ROWS * BOARD.cell;

const boardMat = () =>
  sheet('board', BOARD_W + 20, BOARD_H + 16, g => {
    brush(g, [[2, 10], [BOARD_W * 0.5, 6], [BOARD_W + 18, 11]], 9, 'rgba(232,220,196,0.55)', 3, 1);
    brush(g, [[4, BOARD_H + 10], [BOARD_W * 0.55, BOARD_H + 12], [BOARD_W + 16, BOARD_H + 8]], 8, 'rgba(232,220,196,0.4)', 4, 1);
    g.fillStyle = 'rgba(6,5,11,0.6)';
    g.fillRect(8, 8, BOARD_W + 4, BOARD_H + 2);
    g.save();
    g.translate(8, 8);
    grain(g, BOARD_W, BOARD_H, 19, 0.8);
    g.restore();
  });

/** One brush segment of the traced path, painted once per direction and colour. */
function segment(dx: number, dy: number, color: string) {
  return sheet(`seg:${dx},${dy}:${color}`, 100, 100, g => {
    const a: Point = [50 - (dx * BOARD.cell) / 2, 50 - (dy * BOARD.cell) / 2];
    const b: Point = [50 + (dx * BOARD.cell) / 2, 50 + (dy * BOARD.cell) / 2];
    const over = 0.1;
    const from: Point = [a[0] - (b[0] - a[0]) * over, a[1] - (b[1] - a[1]) * over];
    const to: Point = [b[0] + (b[0] - a[0]) * over, b[1] + (b[1] - a[1]) * over];
    brush(g, [from, a, b, to], 17, alpha(color, 0.55), 5 + dx * 3 + dy, 0.9);
    brush(g, [from, a, b, to], 7, '#fff1d2', 9 + dx + dy * 3, 0);
  });
}

function drawTile(ctx: Ctx, tile: Tile, x: number, y: number, size: number, revealed: boolean): void {
  const contrast = getPlayerSettings().highContrast;
  const k = tile.k === 'dark' && revealed ? 'plain' : tile.k;
  ctx.drawImage(runeSheet({ e: tile.e, k }, contrast), x - size / 2, y - size / 2, size, size);
  if (tile.k === 'dark' && revealed) {
    circle(ctx, x, y, size * 0.4, 'rgba(8,6,14,0.35)');
  }
  if (tile.k === 'cinder') {
    text(ctx, String(tile.t), x + 20, y + 24, { size: 13, weight: 800, align: 'center', color: '#ffd27a' });
  }
}

function drawBoard(ctx: Ctx, screen: BattleScreen, host: Host, shown: Shown): void {
  const s = screen.state;
  const { path, reading } = screen;
  const clock = host.clock;
  ctx.drawImage(boardMat(), BOARD.x - 10, BOARD.y - 8, BOARD_W + 20, BOARD_H + 16);

  // What waits above each column, on its own slip of paper.
  ctx.fillStyle = 'rgba(6,5,11,0.82)';
  ctx.fillRect(BOARD.x, BOARD.y - 22, BOARD_W, 17);
  for (let x = 0; x < COLS; x++) {
    glyph(ctx, s.next[x], BOARD.x + (x + 0.5) * BOARD.cell, BOARD.y - 13.5, 6, alpha(ELEMENT_INFO[s.next[x]].color, 0.75));
  }

  if (s.gust && !screen.playback) {
    const y = BOARD.y + s.gust.row * BOARD.cell;
    ctx.fillStyle = 'rgba(150,240,215,0.1)';
    ctx.fillRect(BOARD.x, y + 3, BOARD_W, BOARD.cell - 6);
    const drift = (clock * 26) % 10;
    for (const [px, dir] of [[BOARD.x - 17 + drift * 0.6, 1], [BOARD.x + BOARD_W + 5 + drift * 0.6, 1]] as const) {
      const cy = y + BOARD.cell / 2;
      brush(ctx, [[px - 6 * dir, cy - 8], [px + 5 * dir, cy], [px - 6 * dir, cy + 8]], 4, '#a8f0dc', 3, 0);
    }
  }

  const ink = inkLimit(s);
  const used = new Set(path);
  const fallen = Math.min(1, screen.fall / 0.3);
  const ease = 1 - (1 - fallen) ** 3;
  const enclosed = new Set(reading?.ring ?? []);

  ctx.save();
  ctx.beginPath();
  ctx.rect(BOARD.x - 6, BOARD.y - 5, BOARD_W + 12, BOARD_H + 11);
  ctx.clip();
  shown.tiles.forEach((tile, cell) => {
    if (!tile) return;
    const c = cellCentre(cell);
    const drop = screen.playback ? 0 : (screen.drops[cell] ?? 0) * BOARD.cell * (1 - ease);
    const on = used.has(cell);
    const revealed = on || path.some(p => adjacent(p, cell));
    if (on || enclosed.has(cell)) {
      glow(ctx, c.x, c.y, 46, ELEMENT_INFO[tile.e].color, on ? 0.75 : 0.95);
    }
    const dim = path.length >= ink && !on && !enclosed.has(cell);
    if (dim) ctx.globalAlpha = 0.5;
    drawTile(ctx, tile, c.x, c.y - drop, on ? 62 : 56, revealed);
    ctx.globalAlpha = 1;
  });
  ctx.restore();
}

function drawPath(ctx: Ctx, screen: BattleScreen, host: Host): void {
  const { path } = screen;
  if (!path.length) return;
  const s = screen.state;
  for (let i = 1; i < path.length; i++) {
    const a = cellCentre(path[i - 1]);
    const b = cellCentre(path[i]);
    const dx = (b.x - a.x) / BOARD.cell;
    const dy = (b.y - a.y) / BOARD.cell;
    const color = ELEMENT_INFO[s.tiles[path[i]].e].color;
    ctx.drawImage(segment(dx, dy, color), (a.x + b.x) / 2 - 50, (a.y + b.y) / 2 - 50, 100, 100);
  }
  const start = cellCentre(path[0]);
  ctx.strokeStyle = INK.paper;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(start.x, start.y, 9, 0, Math.PI * 2);
  ctx.stroke();

  const end = cellCentre(path[path.length - 1]);
  const { input } = host;
  if (screen.mode === 'drag' && path.length < inkLimit(s)) {
    // The wet tail that follows the finger between runes.
    ctx.strokeStyle = 'rgba(255,236,200,0.45)';
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(end.x, end.y);
    const dx = input.x - end.x;
    const dy = input.y - end.y;
    const len = Math.hypot(dx, dy);
    const k = len > 66 ? 66 / len : 1;
    ctx.lineTo(end.x + dx * k, end.y + dy * k);
    ctx.stroke();
    ctx.lineCap = 'butt';
  }
  glow(ctx, end.x, end.y, 34, INK.lamp, 0.9);
  circle(ctx, end.x, end.y, 6, INK.lampHot);
  path.forEach((cell, i) => {
    const c = cellCentre(cell);
    text(ctx, String(i + 1), c.x - 21, c.y - 14, { size: 13, weight: 800, color: INK.lampHot });
  });
}

function drawGuide(ctx: Ctx, screen: BattleScreen, host: Host): void {
  const { ghost } = screen;
  if (ghost.length < 2 || screen.path.length || screen.playback) return;
  const points = ghost.map(cellCentre);
  ctx.save();
  ctx.setLineDash([4, 9]);
  ctx.lineDashOffset = -host.clock * 26;
  ctx.strokeStyle = 'rgba(255,231,184,0.8)';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  points.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
  ctx.stroke();
  ctx.restore();
  // A lantern mote walking the suggested stroke.
  const t = (host.clock * 3.2) % (points.length + 0.6);
  const i = Math.min(points.length - 2, Math.floor(t));
  const f = Math.min(1, t - i);
  const x = points[i].x + (points[i + 1].x - points[i].x) * f;
  const y = points[i].y + (points[i + 1].y - points[i].y) * f;
  glow(ctx, x, y, 30, INK.lamp, 1);
  circle(ctx, x, y, 7, INK.lampHot);
}

// --- intents ----------------------------------------------------------------

export function intentIcon(ctx: Ctx, kind: IntentKind, x: number, y: number, r: number, color: string): void {
  const p = (dx: number, dy: number): Point => [x + dx * r, y + dy * r];
  const line = (pts: Point[], w: number) => brush(ctx, pts, w * r, color, 5, 0);
  switch (kind) {
    case 'strike':
      line([p(-0.8, 0.8), p(0.8, -0.8)], 0.55);
      line([p(-0.55, 0.1), p(0.1, 0.55)], 0.3);
      break;
    case 'sweep':
      for (const k of [-0.6, 0, 0.6]) line([p(-0.7 + k * 0.4, 0.8), p(0.5 + k * 0.4, -0.8)], 0.34);
      break;
    case 'guard':
      poly(ctx, [p(-0.75, -0.75), p(0.75, -0.75), p(0.65, 0.2), p(0, 0.95), p(-0.65, 0.2)], color);
      break;
    case 'veil':
      for (const k of [-0.5, 0.1, 0.7]) line([p(-0.9, k), p(-0.3, k - 0.35), p(0.3, k), p(0.9, k - 0.3)], 0.24);
      break;
    case 'blot':
      blot(ctx, x, y, r * 0.72, r * 0.68, color, 3, 0.35);
      circle(ctx, x + r * 0.8, y + r * 0.6, r * 0.2, color);
      break;
    case 'cinder':
      glyph(ctx, 'ember', x, y, r, color);
      break;
    case 'chain':
      ctx.strokeStyle = color;
      ctx.lineWidth = r * 0.28;
      for (const k of [-0.38, 0.38]) {
        ctx.beginPath();
        ctx.arc(x + k * r, y - k * r, r * 0.45, 0, Math.PI * 2);
        ctx.stroke();
      }
      break;
    case 'gust':
      glyph(ctx, 'wind', x, y, r, color);
      break;
    case 'shroud':
      circle(ctx, x, y, r * 0.8, color);
      circle(ctx, x + r * 0.35, y - r * 0.3, r * 0.6, '#14111a');
      break;
    case 'mend':
      line([p(0, -0.85), p(0, 0.85)], 0.45);
      line([p(-0.85, 0), p(0.85, 0)], 0.45);
      break;
    case 'summon':
      ctx.strokeStyle = color;
      ctx.lineWidth = r * 0.2;
      ctx.beginPath();
      ctx.moveTo(x - r, y);
      ctx.quadraticCurveTo(x, y - r, x + r, y);
      ctx.quadraticCurveTo(x, y + r, x - r, y);
      ctx.stroke();
      circle(ctx, x, y, r * 0.3, color);
      break;
    case 'drain':
      poly(ctx, [p(0, -0.95), p(0.6, 0.2), p(0.4, 0.75), p(0, 0.9), p(-0.4, 0.75), p(-0.6, 0.2)], color);
      break;
  }
}

const INTENT_WORD: Record<IntentKind, string> = {
  strike: 'Strike', sweep: 'All', guard: 'Guard', veil: 'Veil', blot: 'Ink',
  cinder: 'Burn', chain: 'Chain', gust: 'Gust', shroud: 'Dark', mend: 'Mend',
  summon: 'Call', drain: 'Drain',
};

function drawIntentTag(ctx: Ctx, s: BattleState, foe: Foe, x: number): void {
  const intent = intentOf(foe);
  const soon = foe.wait <= 1;
  const harm = intentDamage(s, foe);
  const w = 100;
  tag(ctx, x - w / 2, 8, w, 40, soon ? 'lit' : 'dark');
  const tint = soon ? INK.danger : INK.paperDim;
  intentIcon(ctx, intent.kind, x - w / 2 + 18, 28, 10, tint);
  text(ctx, harm ? `${harm}` : INTENT_WORD[intent.kind], x - w / 2 + 34, 26, { size: harm ? 17 : 13, weight: 800, color: soon ? INK.paper : INK.paperDim });
  text(ctx, soon ? 'now' : `in ${foe.wait}`, x - w / 2 + 34, 42, { size: 13, weight: 500, color: tint });
  if (intent.kind === 'strike') {
    const hero = s.heroes[foe.aim];
    if (hero) glyph(ctx, hero.element, x + w / 2 - 15, 28, 9);
  }
}

// --- the stage ---------------------------------------------------------------

function shield(ctx: Ctx, x: number, y: number, n: number, color: string): number {
  poly(ctx, [[x, y - 6], [x + 10, y - 6], [x + 9, y + 1], [x + 5, y + 6], [x + 1, y + 1]], color);
  text(ctx, String(n), x + 13, y + 5, { size: 13, weight: 800, color });
  return 18 + String(n).length * 8;
}

function hpBar(ctx: Ctx, x: number, y: number, w: number, hp: number, max: number, color: string): void {
  ctx.fillStyle = 'rgba(0,0,0,0.7)';
  ctx.fillRect(x, y, w, 9);
  const fill = Math.max(0, Math.min(1, hp / max)) * (w - 2);
  ctx.fillStyle = color;
  ctx.fillRect(x + 1, y + 1, fill, 7);
  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  ctx.fillRect(x + 1, y + 1, fill, 2);
}

const foeScale = (foe: Foe): number => Math.min(1.5, ENEMIES[foe.id].size * 1.18);

function drawFoe(ctx: Ctx, screen: BattleScreen, host: Host, foe: Foe, at: Spot, fade = 0): void {
  const { fx } = screen;
  const s = foeScale(foe);
  const still = getPlayerSettings().reducedMotion;
  const bob = still ? 0 : Math.sin(host.clock * 1.7 + foe.uid * 2.1) * 2;
  const lunge = fx.lunge.get(foe.uid) ?? 0;
  const struck = fx.struck.get(foe.uid) ?? 0;
  const x = at.x - Math.sin((lunge / 0.32) * Math.PI) * 34 + (struck > 0 ? Math.sin(struck * 90) * 5 : 0);
  const y = at.y + bob - fade * 26;
  ctx.save();
  if (fade) ctx.globalAlpha = 1 - fade;
  blot(ctx, at.x, at.y + 3, 40 * s, 8 * s, 'rgba(0,0,0,0.45)', 3, 0.1);
  if (foe.id === 'keeper') glow(ctx, x, y - 70, 110, '#8d70d8', 0.55);
  ctx.drawImage(foeSheet(foe.id), x - 100 * s, y - 146 * s, 200 * s, 160 * s);
  if (foe.id === 'keeper') drawFigure(ctx, 'ysolde', x, y - 6, 1.15, 'fierce');
  const blink = !still && (host.clock + foe.uid * 1.37) % 4.3 < 0.11;
  const eye = EYE_COLOR[foe.id] ?? '#ffdf8a';
  for (const [dx, dy, r] of EYES[foe.id]) {
    const ex = x + dx * s;
    const ey = y + dy * s;
    glow(ctx, ex, ey, r * s * 3.4, eye, 0.7);
    if (blink) brush(ctx, [[ex - r * s, ey], [ex + r * s, ey]], 2, eye, 1, 0);
    else circle(ctx, ex, ey, r * s * 0.8, eye);
  }
  if (struck > 0) glow(ctx, x, y - 46 * s, 60 * s, '#fff1cf', struck * 4 * flashAlpha(0.8));
  ctx.restore();
}

function drawFoeHud(ctx: Ctx, screen: BattleScreen, foe: Foe, at: Spot, targeted: boolean, count: number): void {
  const def = ENEMIES[foe.id];
  const w = count === 1 ? 150 : 90;
  const x = at.x - w / 2;
  hpBar(ctx, x, 238, w, foe.hp, foe.maxHp, '#d9604f');
  text(ctx, String(Math.ceil(foe.hp)), at.x, 247, { size: 13, weight: 800, align: 'center', mono: true });
  const name = count > 3 ? def.name.split(' ').pop()! : def.name;
  const nameX = def.weak ? at.x - 9 : at.x;
  text(ctx, name, nameX, 262, {
    size: 13,
    weight: targeted ? 800 : 500,
    align: 'center',
    color: targeted ? INK.lampHot : INK.paperDim,
  });
  if (def.weak) {
    // The element it fears, with a rising chevron.
    ctx.font = '800 13px sans-serif';
    const gx = nameX + ctx.measureText(name).width / 2 + 11;
    glyph(ctx, def.weak, gx, 257, 6.5);
    brush(ctx, [[gx + 8, 259], [gx + 11.5, 254], [gx + 15, 259]], 2.4, INK.coin, 4, 0);
  }
  let cx = x;
  const y = 228;
  if (def.armor) cx += shield(ctx, cx, y, def.armor, '#c9c0ae');
  if (foe.shield > 0) cx += shield(ctx, cx, y, foe.shield, '#f0d9a0');
  if (foe.veil > 0) {
    intentIcon(ctx, 'veil', cx + 7, y, 7, '#cfe8ff');
    text(ctx, String(foe.veil), cx + 17, y + 5, { size: 13, weight: 800, color: '#cfe8ff' });
    cx += 28;
  }
  if (foe.burn > 0) {
    glyph(ctx, 'ember', cx + 7, y, 7);
    cx += 18;
  }
  if (foe.mark > 0) glyph(ctx, 'moon', cx + 7, y, 7);
  if (targeted && !screen.playback) {
    const top = Math.max(62, at.y - 112 * foeScale(foe));
    brush(ctx, [[at.x - 11, top - 8], [at.x, top + 4], [at.x + 11, top - 8]], 5, INK.lamp, 8, 0);
  }
}

function drawStage(ctx: Ctx, screen: BattleScreen, host: Host, shown: Shown): void {
  const s = screen.state;
  const { fx } = screen;
  const clock = host.clock;
  const lights: Light[] = [{ x: 402, y: 56, r: 170 }];
  s.heroes.forEach((h, i) => {
    const at = heroSpot(i);
    if (shown.heroes[i].hp <= 0) return;
    const flicker = 1 + Math.sin(clock * 7 + i * 3) * 0.03;
    lights.push({ x: at.x + 16, y: at.y - 44, r: (178 + fx.flare[i] * 110) * flicker });
  });
  shown.foes.forEach((_, i) => {
    const at = foeSpot(i, shown.foes.length);
    lights.push({ x: at.x, y: at.y - 46, r: 118 });
  });

  // Lantern light lies on the ground and soaks up into the mist.
  s.heroes.forEach((_, i) => {
    if (shown.heroes[i].hp <= 0) return;
    const at = heroSpot(i);
    ctx.save();
    ctx.translate(at.x + 14, at.y - 4);
    ctx.scale(1, 0.3);
    glow(ctx, 0, 0, 120 + fx.flare[i] * 60, '#ff9d45', 0.55);
    ctx.restore();
  });
  glow(ctx, heroSpot(0).x - 50, 170, 210, '#ff9d45', 0.16);
  // A cold breath behind each foe, so black ink reads against black night.
  shown.foes.forEach((foe, i) => {
    const at = foeSpot(i, shown.foes.length);
    glow(ctx, at.x, at.y - 46 * foeScale(foe), 70 * foeScale(foe), '#8fa8d8', 0.3);
  });

  for (let i = s.heroes.length - 1; i >= 0; i--) {
    const h = s.heroes[i];
    const at = heroSpot(i);
    const hp = shown.heroes[i].hp;
    const flare = fx.flare[i];
    const still = getPlayerSettings().reducedMotion;
    const bob = still ? 0 : Math.sin(clock * 2 + i * 1.6) * 1.4;
    const step = flare > 0.55 ? Math.sin(((1 - flare) / 0.45) * Math.PI) * 14 : 0;
    blot(ctx, at.x, at.y + 3, 30, 6, 'rgba(0,0,0,0.45)', i + 2, 0.1);
    drawFigure(ctx, h.id, at.x + step, at.y + bob, 1.04, flare > 0.2 ? 'fierce' : hp < h.maxHp * 0.3 ? 'hurt' : 'calm', hp <= 0);
  }
  shown.foes.forEach((foe, i) => drawFoe(ctx, screen, host, foe, foeSpot(i, shown.foes.length)));
  for (const f of fx.fading) drawFoe(ctx, screen, host, f.foe, f.spot, Math.min(1, f.age / 0.7));

  darkness(ctx, 0, 0, 800, 268, 0.66, lights);

  s.heroes.forEach((h, i) => {
    if (shown.heroes[i].hp <= 0) return;
    const at = heroSpot(i);
    const color = ELEMENT_INFO[h.element].color;
    glow(ctx, at.x + 16, at.y - 44, 34 + fx.flare[i] * 44, INK.lamp, 0.34 + fx.flare[i] * 0.6);
    if (fx.flare[i] > 0) glow(ctx, at.x, at.y - 44, 60, color, fx.flare[i] * 0.8);
    if (shown.heroes[i].shield > 0) {
      ctx.strokeStyle = alpha('#e8dcc4', 0.55);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(at.x, at.y - 40, 36, -1.1, 1.1);
      ctx.stroke();
    }
  });
  // Eyes stay bright in the dark.
  shown.foes.forEach((foe, i) => {
    const at = foeSpot(i, shown.foes.length);
    const k = foeScale(foe);
    for (const [dx, dy, r] of EYES[foe.id]) glow(ctx, at.x + dx * k, at.y + dy * k, r * k * 2.6, EYE_COLOR[foe.id] ?? '#ffdf8a', 0.5);
  });
}

function drawStreaks(ctx: Ctx, screen: BattleScreen): void {
  for (const s of screen.fx.streaks) {
    const t = Math.min(1, s.age / 0.14);
    const tail = Math.max(0, (s.age - 0.08) / 0.18);
    const at = (k: number): Point => [
      s.from.x + (s.to.x - s.from.x) * k,
      s.from.y + (s.to.y - s.from.y) * k - Math.sin(k * Math.PI) * 34,
    ];
    if (t <= tail) continue;
    const pts: Point[] = [];
    for (let i = 0; i <= 8; i++) pts.push(at(tail + ((t - tail) * i) / 8));
    brush(ctx, pts, 9, s.color, 3, 0.5);
    const head = at(t);
    glow(ctx, head[0], head[1], 26, s.color, 1);
  }
}

// --- party cards, ink and readout ------------------------------------------

/** A lantern still waiting for its bearer. */
function drawEmptySlot(ctx: Ctx, i: number): void {
  const at = slotBox(i);
  ctx.save();
  ctx.globalAlpha = 0.4;
  brush(ctx, [[at.x + 100, at.y + 10], [at.x + 100, at.y + 40]], 2, INK.paperDim, i, 0);
  paperLantern(ctx, at.x + 100, at.y + 66, 24, false);
  ctx.restore();
}

function drawSlot(ctx: Ctx, screen: BattleScreen, host: Host, shown: Shown, i: number, hot: boolean): void {
  const s = screen.state;
  const h = s.heroes[i];
  const def = HEROES[h.id];
  const info = ELEMENT_INFO[h.element];
  const at = slotBox(i);
  const now = shown.heroes[i];
  const line = screen.reading?.lines.find(l => l.hero === i);
  const flare = screen.fx.flare[i];
  tag(ctx, at.x, at.y, 200, 124, 'dark');
  if (line?.wakes) glow(ctx, at.x + 100, at.y + 50, 110, info.color, 0.45);
  if (flare > 0) glow(ctx, at.x + 36, at.y + 42, 56, info.color, flare);
  drawPortrait(ctx, h.id, at.x + 36, at.y + 42, 29, now.hp <= 0 ? 'hurt' : flare > 0.2 ? 'fierce' : now.hp < h.maxHp * 0.3 ? 'hurt' : 'calm', now.hp <= 0);
  glyph(ctx, h.element, at.x + 61, at.y + 68, 9);
  text(ctx, def.name, at.x + 74, at.y + 22, { size: 15, weight: 800, color: info.color });
  if (now.shield > 0) shield(ctx, at.x + 156, at.y + 17, now.shield, '#e8dcc4');
  hpBar(ctx, at.x + 74, at.y + 31, 116, now.hp, h.maxHp, now.hp < h.maxHp * 0.3 ? '#e0604e' : '#7fc88c');
  text(ctx, now.hp > 0 ? `${Math.ceil(now.hp)} / ${h.maxHp}` : 'dimmed', at.x + 74, at.y + 56, { size: 13, weight: 600, mono: true, color: now.hp > 0 ? INK.paper : INK.danger });

  // Charge, one bead per rune still wanted.
  const need = h.need;
  const step = Math.min(13, 116 / need);
  for (let k = 0; k < need; k++) {
    const x = at.x + 78 + k * step;
    const lit = k < now.charge;
    circle(ctx, x, at.y + 72, Math.min(4.4, step * 0.38), lit ? info.color : '#3a3348');
    if (lit) circle(ctx, x, at.y + 71, 1.4, '#fff4dd');
  }

  const ready = !screen.playback && skillReady(s, i);
  const aiming = screen.aiming === i;
  tag(ctx, at.x + 6, at.y + 88, 188, 30, aiming || hot ? 'lit' : ready ? 'light' : 'dark');
  if (ready && !aiming) glow(ctx, at.x + 100, at.y + 103, 100, info.color, 0.28 + 0.14 * Math.sin(host.clock * 5));
  const dark = ready && !aiming && !hot;
  const color = dark ? INK.black : ready || aiming ? INK.paper : INK.faint;
  text(ctx, `${i + 1}`, at.x + 18, at.y + 108, { size: 14, weight: 800, mono: true, color, shadow: !dark });
  text(ctx, def.skill.name, at.x + 34, at.y + 108, { size: 14, weight: 800, color, shadow: !dark });
  text(ctx, aiming ? 'pick' : ready ? 'ready' : `${now.charge}/${need}`, at.x + 186, at.y + 108, { size: 13, weight: 600, align: 'right', color, shadow: !dark });

  // What the stroke being drawn would ask of them.
  if (line && now.hp > 0) {
    const label = line.wakes ? `x${line.runes}${line.great ? ' great' : ''}` : `${line.runes} of 2`;
    const w = line.great ? 92 : 62;
    tag(ctx, at.x + 192 - w, at.y + 60, w, 22, line.wakes ? 'light' : 'dark');
    text(ctx, label, at.x + 192 - w / 2, at.y + 76, { size: 14, weight: 800, align: 'center', color: line.wakes ? INK.black : INK.faint, shadow: false });
  }
}

function drawInk(ctx: Ctx, screen: BattleScreen): void {
  const s = screen.state;
  const limit = inkLimit(s);
  const used = screen.path.length;
  text(ctx, used ? `Ink ${used} of ${limit}` : `Ink ${limit}`, 14, 562, { size: 14, weight: 800, color: used >= limit ? INK.coin : INK.paper });
  for (let i = 0; i < limit; i++) {
    const x = 18 + i * 15.5;
    const spent = i < used;
    blot(ctx, x, 578, 6, 7, spent ? '#3a3348' : INK.paper, i + 3, 0.16);
    if (!spent && i >= s.baseInk) blot(ctx, x, 578, 3, 3.6, '#7fe0c8', i, 0.1);
  }
}

function drawReadout(ctx: Ctx, screen: BattleScreen, host: Host): void {
  const { reading } = screen;
  if (reading && !screen.playback) {
    tag(ctx, 12, 10, 376, 66, 'dark');
    const title = reading.shapes.length ? reading.shapes.join(' + ') : 'Stroke';
    text(ctx, title, 24, 34, { size: 17, weight: 800, color: reading.shapes.length ? INK.lampHot : INK.paper });
    const bits: string[] = [];
    if (reading.damage) bits.push(`${reading.damage} damage`);
    if (reading.falls) bits.push(reading.falls === 1 ? '1 foe falls' : `${reading.falls} foes fall`);
    if (reading.heal) bits.push(`${reading.heal} healed`);
    if (reading.ward) bits.push(`${reading.ward} shield`);
    const woken = reading.lines.filter(l => l.wakes).length;
    if (!woken) bits.push('No one wakes: a lantern needs 2 of its runes');
    text(ctx, bits.join('  ·  ') || 'Hand-off and guard', 24, 56, { size: 14, weight: 600, color: woken ? INK.paper : INK.danger });
    const how = screen.mode === 'keys' ? 'Space strikes, Backspace steps back' : screen.mode === 'tap' ? 'Tap the last rune or Brush to strike' : 'Let go to strike, lift off the paper to cancel';
    text(ctx, how, 24, 72, { size: 13, weight: 500, color: INK.faint });
    return;
  }
  const tip = screen.tip;
  if (tip && !screen.playback) {
    tag(ctx, 12, 10, 376, 58, 'dark');
    paragraph(ctx, tip, 24, 34, 352, { size: 14, leading: 20 });
    return;
  }
  if (!screen.playback) {
    const place = screen.node === 'tower' ? `The Night Stair · floor ${host.save.tower.floor}` : `Turn ${screen.state.turn}`;
    text(ctx, place, 16, 28, { size: 14, weight: 800, color: INK.paperDim });
  }
}

export function drawBattle(
  ctx: Ctx,
  screen: BattleScreen,
  host: Host,
  buttons: Button[],
  isHot: (b: Button) => boolean
): void {
  const shown = screen.playback?.shown ?? snapshot(screen.state);
  const { fx } = screen;
  ctx.save();
  ctx.translate(fx.shake.x, fx.shake.y);
  ctx.drawImage(battleBackdrop(screen.region), 0, 0, 800, 600);
  drawStage(ctx, screen, host, shown);
  const living = shown.foes;
  living.forEach((foe, i) => {
    const at = foeSpot(i, living.length);
    drawFoeHud(ctx, screen, foe, at, foe.uid === screen.state.target, living.length);
    if (!screen.playback) drawIntentTag(ctx, screen.state, foe, at.x);
  });
  drawStreaks(ctx, screen);
  drawBoard(ctx, screen, host, shown);
  drawGuide(ctx, screen, host);
  drawPath(ctx, screen, host);
  if (host.input.keyboard && !screen.playback && !screen.outcome && screen.mode !== 'drag') {
    const c = cellCentre(screen.cursor);
    ctx.strokeStyle = INK.lampHot;
    ctx.lineWidth = 2.5;
    ctx.setLineDash([9, 6]);
    ctx.strokeRect(c.x - 29, c.y - 29, 58, 58);
    ctx.setLineDash([]);
  }
  screen.state.heroes.forEach((_, i) => {
    const b = buttons.find(x => x.id === `skill:${i}`);
    drawSlot(ctx, screen, host, shown, i, Boolean(b && !b.disabled && isHot(b)));
  });
  for (let i = screen.state.heroes.length; i < 4; i++) drawEmptySlot(ctx, i);
  drawInk(ctx, screen);
  drawReadout(ctx, screen, host);

  fx.particles.forEach((p, t) => {
    ctx.globalAlpha = Math.min(1, t * 1.6);
    circle(ctx, p.x, p.y, p.size, p.color);
  });
  ctx.globalAlpha = 1;
  for (const f of fx.floaters) {
    ctx.globalAlpha = Math.min(1, f.life * 2.4);
    text(ctx, f.value, f.x, f.y, { size: f.size, weight: 800, color: f.color, align: 'center' });
  }
  ctx.globalAlpha = 1;
  ctx.restore();

  for (const b of buttons) {
    if (b.bare) continue;
    const hot = isHot(b);
    tag(ctx, b.x, b.y, b.w, b.h, hot ? 'lit' : (b.tone ?? 'dark'));
  }
  for (const b of buttons) {
    if (b.bare || !b.label) continue;
    const light = b.tone === 'light' && !isHot(b);
    text(ctx, b.label, b.x + b.w / 2, b.y + b.h / 2 + 5, { size: 14, weight: 800, align: 'center', color: light ? INK.black : INK.paper, shadow: !light });
  }

  if (fx.banner) {
    ctx.globalAlpha = Math.min(1, fx.banner.life);
    tag(ctx, 120, 96, 560, 48, 'lit');
    text(ctx, fx.banner.text, 400, 126, { size: 17, weight: 800, align: 'center', color: INK.lampHot });
    ctx.globalAlpha = 1;
  }

  if (screen.outcome === 'loss') drawDefeat(ctx, screen, host, buttons, isHot);
}

function drawDefeat(ctx: Ctx, screen: BattleScreen, host: Host, buttons: Button[], isHot: (b: Button) => boolean): void {
  ctx.fillStyle = 'rgba(5,4,9,0.84)';
  ctx.fillRect(0, 0, 800, 600);
  glow(ctx, 400, 190, 110, INK.lamp, 0.35);
  drawFigure(ctx, 'wren', 400, 236, 1.1, 'hurt');
  text(ctx, screen.node === 'tower' ? 'The stair goes dark' : 'The lanterns gutter', 400, 282, { size: 26, weight: 800, align: 'center' });
  const s = screen.state;
  const foe = livingFoes(s)[0];
  const why = foe
    ? `${ENEMIES[foe.id].name} was left with ${foe.hp} health. ${ENEMIES[foe.id].weak ? `It fears ${ELEMENT_INFO[ENEMIES[foe.id].weak as Element].name}.` : 'Longer strokes hit far harder.'}`
    : 'The last blow landed too late.';
  text(ctx, why, 400, 312, { size: 15, weight: 500, align: 'center', color: INK.paperDim });
  for (const b of buttons) {
    const hot = isHot(b);
    tag(ctx, b.x, b.y, b.w, b.h, hot ? 'lit' : (b.tone ?? 'dark'));
    const light = b.tone === 'light' && !hot;
    text(ctx, b.label ?? '', b.x + b.w / 2, b.y + b.h / 2 + 5, { size: 15, weight: 800, align: 'center', color: light ? INK.black : INK.paper, shadow: !light });
  }
  if (host.save.difficulty !== 'story') {
    text(ctx, 'Story difficulty keeps the tale moving.', 400, 516, { size: 13, weight: 500, align: 'center', color: INK.faint });
  }
}
