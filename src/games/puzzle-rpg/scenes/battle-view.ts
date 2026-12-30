// Draws a fight: the lit stage above, the unrolled rune paper below.

import { getPlayerSettings } from '@/lib/playerSettings';
import { flashAlpha } from '@/games/shared/fx/juice';
import { blink, mark, markBox } from '@/games/shared/fx/comfort';
import { bossRule, inkLimit, intentDamage, intentOf, livingFoes, skillReady } from '../battle/engine';
import { adjacent, COLS, ROWS } from '../battle/path';
import type { BattleState, Foe, Tile } from '../battle/types';
import { ELEMENT_INFO, type Element } from '../content/elements';
import { ENEMIES, type IntentKind } from '../content/enemies';
import { BRUSHES } from '../content/gear';
import { HEROES } from '../content/heroes';
import { EYE_COLOR, EYES, foeArt, stageScale } from '../render/foes';
import { drawFigure, drawPortrait, paperLantern, type Pose } from '../render/heroes';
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
  settle,
  sheet,
  still,
  tag,
  tagSheet,
  text,
  type Ctx,
  type Job,
  type Light,
  type Point,
  type TagTone,
} from '../render/paint';
import { glyph, runeSheet } from '../render/runes';
import { battleBackdrop } from '../render/scenery';
import { canShop } from '../progress/campaign';
import type { BattleScreen } from './battle';
import type { Button, Host } from './common';
import { BOARD, cellCentre, foeSpots, heroSpot, slotBox, type Grid, type Spot } from './layout';
import { snapshot, type Shown } from './playback';

const boardMat = (cell: number = BOARD.cell) => {
  const w = COLS * cell;
  const h = ROWS * cell;
  return sheet(cell === BOARD.cell ? 'board' : `board:${cell}`, w + 20, h + 16, g => {
    brush(g, [[2, 10], [w * 0.5, 6], [w + 18, 11]], 9, 'rgba(232,220,196,0.55)', 3, 1);
    brush(g, [[4, h + 10], [w * 0.55, h + 12], [w + 16, h + 8]], 8, 'rgba(232,220,196,0.4)', 4, 1);
    g.fillStyle = 'rgba(6,5,11,0.6)';
    g.fillRect(8, 8, w + 4, h + 2);
    g.save();
    g.translate(8, 8);
    grain(g, w, h, 19, 0.8);
    g.restore();
  });
};

/** The slips over the columns are a little larger on a phone's page. */
const slip = (grid: Grid): number => (grid.cell === BOARD.cell ? 1 : 1.4);

/** The board's paper and, above it, the slips that show what falls next. */
export function drawBoardGround(g: Ctx, grid: Grid): void {
  g.drawImage(boardMat(grid.cell), grid.x - 10, grid.y - 8, COLS * grid.cell + 20, ROWS * grid.cell + 16);
  const m = slip(grid);
  g.fillStyle = 'rgba(6,5,11,0.82)';
  g.fillRect(grid.x, grid.y - 22 * m, COLS * grid.cell, 17 * m);
}

/** The board and its papers, painted ahead of the first look at them. */
export function boardJobs(elements: readonly Element[]): Job[] {
  const contrast = getPlayerSettings().highContrast;
  const strips: ReadonlyArray<[number, number, TagTone]> = [
    [200, 124, 'dark'], [192, 34, 'dark'], [384, 68, 'dark'], [384, 96, 'dark'], [88, 44, 'dark'],
  ];
  return [
    () => settle(boardMat()),
    ...strips.map(([w, h, tone]) => () => settle(tagSheet(w, h, tone))),
    ...elements.flatMap(e => [56, 62].map(size => () => settle(runeSheet({ e, k: 'plain' }, contrast, size)))),
  ];
}

/** One brush segment of the traced path, painted once per direction and colour. */
function segment(dx: number, dy: number, color: string, cell: number) {
  const k = cell / BOARD.cell;
  const size = Math.ceil(100 * k);
  const key = `seg:${dx},${dy}:${color}${k === 1 ? '' : `:${cell}`}`;
  return sheet(key, size, size, g => {
    const mid = size / 2;
    const a: Point = [mid - (dx * cell) / 2, mid - (dy * cell) / 2];
    const b: Point = [mid + (dx * cell) / 2, mid + (dy * cell) / 2];
    const over = 0.1;
    const from: Point = [a[0] - (b[0] - a[0]) * over, a[1] - (b[1] - a[1]) * over];
    const to: Point = [b[0] + (b[0] - a[0]) * over, b[1] + (b[1] - a[1]) * over];
    brush(g, [from, a, b, to], 17 * k, alpha(color, 0.55), 5 + dx * 3 + dy, 0.9);
    brush(g, [from, a, b, to], 7 * k, '#fff1d2', 9 + dx + dy * 3, 0);
  });
}

function drawTile(ctx: Ctx, tile: Tile, x: number, y: number, size: number, revealed: boolean, zoom: number): void {
  const contrast = getPlayerSettings().highContrast;
  const k = tile.k === 'dark' && revealed ? 'plain' : tile.k;
  ctx.drawImage(runeSheet({ e: tile.e, k }, contrast, size), x - size / 2, y - size / 2, size, size);
  if (tile.k === 'dark' && revealed) {
    circle(ctx, x, y, size * 0.4, 'rgba(8,6,14,0.35)');
  }
  if (tile.k === 'cinder') {
    text(ctx, String(tile.t), x + 18 * zoom, y + 24 * zoom, { size: Math.round(20 * zoom), weight: 800, align: 'center', color: '#ffd27a' });
  }
}

export function drawBoard(ctx: Ctx, screen: BattleScreen, host: Host, shown: Shown): void {
  const s = screen.state;
  const { path, reading, grid } = screen;
  const zoom = grid.cell / BOARD.cell;
  const width = COLS * grid.cell;
  const clock = host.clock;
  const m = slip(grid);
  for (let x = 0; x < COLS; x++) {
    glyph(ctx, s.next[x], grid.x + (x + 0.5) * grid.cell, grid.y - 13.5 * m, 6 * m, alpha(ELEMENT_INFO[s.next[x]].color, 0.75));
  }

  if (s.gust && !screen.playback) {
    const y = grid.y + s.gust.row * grid.cell;
    ctx.fillStyle = 'rgba(150,240,215,0.1)';
    ctx.fillRect(grid.x, y + 3, width, grid.cell - 6);
    const drift = (clock * 26) % 10;
    // Beside the board, or just inside it where the board fills the page.
    const edge = zoom === 1 ? [-17, 5] : [10, -22];
    for (const [px, dir] of [[grid.x + edge[0] + drift * 0.6, 1], [grid.x + width + edge[1] + drift * 0.6, 1]] as const) {
      const cy = y + grid.cell / 2;
      brush(ctx, [[px - 6 * dir, cy - 8 * zoom], [px + 5 * dir, cy], [px - 6 * dir, cy + 8 * zoom]], 4 * zoom, '#a8f0dc', 3, 0);
    }
  }

  const ink = inkLimit(s);
  const used = new Set(path);
  const fallen = Math.min(1, screen.fall / 0.3);
  const ease = 1 - (1 - fallen) ** 3;
  const enclosed = new Set(reading?.ring ?? []);

  ctx.save();
  ctx.beginPath();
  ctx.rect(grid.x - 6, grid.y - 5, width + 12, ROWS * grid.cell + 11);
  ctx.clip();
  shown.tiles.forEach((tile, cell) => {
    if (!tile) return;
    const c = cellCentre(cell, grid);
    const drop = screen.playback ? 0 : (screen.drops[cell] ?? 0) * grid.cell * (1 - ease);
    const on = used.has(cell);
    const revealed = on || path.some(p => adjacent(p, cell));
    if (on || enclosed.has(cell)) {
      glow(ctx, c.x, c.y, 46 * zoom, ELEMENT_INFO[tile.e].color, on ? 0.75 : 0.95);
    }
    const dim = path.length >= ink && !on && !enclosed.has(cell);
    if (dim) ctx.globalAlpha = 0.5;
    drawTile(ctx, tile, c.x, c.y - drop, Math.round((on ? 62 : 56) * zoom), revealed, zoom);
    ctx.globalAlpha = 1;
  });
  ctx.restore();
}

export function drawPath(ctx: Ctx, screen: BattleScreen, host: Host): void {
  const { path, grid } = screen;
  if (!path.length) return;
  const s = screen.state;
  const zoom = grid.cell / BOARD.cell;
  const box = Math.ceil(100 * zoom);
  for (let i = 1; i < path.length; i++) {
    const a = cellCentre(path[i - 1], grid);
    const b = cellCentre(path[i], grid);
    const dx = Math.round((b.x - a.x) / grid.cell);
    const dy = Math.round((b.y - a.y) / grid.cell);
    const color = ELEMENT_INFO[s.tiles[path[i]].e].color;
    ctx.drawImage(segment(dx, dy, color, grid.cell), (a.x + b.x) / 2 - box / 2, (a.y + b.y) / 2 - box / 2, box, box);
  }
  const start = cellCentre(path[0], grid);
  ctx.strokeStyle = INK.paper;
  ctx.lineWidth = 2.5 * zoom;
  ctx.beginPath();
  ctx.arc(start.x, start.y, 9 * zoom, 0, Math.PI * 2);
  ctx.stroke();

  const end = cellCentre(path[path.length - 1], grid);
  const { input } = host;
  if (screen.mode === 'drag' && path.length < inkLimit(s)) {
    // The wet tail that follows the finger between runes.
    ctx.strokeStyle = 'rgba(255,236,200,0.45)';
    ctx.lineWidth = 6 * zoom;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(end.x, end.y);
    const dx = input.x - end.x;
    const dy = input.y - end.y;
    const len = Math.hypot(dx, dy);
    const k = len > 66 * zoom ? (66 * zoom) / len : 1;
    ctx.lineTo(end.x + dx * k, end.y + dy * k);
    ctx.stroke();
    ctx.lineCap = 'butt';
  }
  glow(ctx, end.x, end.y, 34 * zoom, INK.lamp, 0.9);
  circle(ctx, end.x, end.y, 6 * zoom, INK.lampHot);
}

export function drawGuide(ctx: Ctx, screen: BattleScreen, host: Host): void {
  const { ghost, grid } = screen;
  if (ghost.length < 2 || screen.path.length || screen.playback) return;
  const zoom = grid.cell / BOARD.cell;
  const points = ghost.map(cell => cellCentre(cell, grid));
  ctx.save();
  ctx.setLineDash([4 * zoom, 9 * zoom]);
  ctx.lineDashOffset = -host.clock * 26;
  ctx.strokeStyle = 'rgba(255,231,184,0.8)';
  ctx.lineWidth = 4 * zoom;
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
  glow(ctx, x, y, 30 * zoom, INK.lamp, 1);
  circle(ctx, x, y, 7 * zoom, INK.lampHot);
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

/** What a foe is about to do: its mark, how hard, whom, and dots for how long. */
export function drawIntentTag(ctx: Ctx, s: BattleState, foe: Foe, x: number, y: number, big = false): void {
  const intent = intentOf(foe);
  const soon = foe.wait <= 1;
  const harm = intentDamage(s, foe);
  const aim = intent.kind === 'strike' ? s.heroes[foe.aim] : undefined;
  const word = harm ? '' : INTENT_WORD[intent.kind];
  const f = big ? 1.3 : 1;
  const w = Math.round((harm ? (aim ? 104 : 84) : 52 + word.length * 11) * f);
  // A foe at the very edge keeps its whole sign on the page.
  const left = big ? Math.max(4, Math.min(796 - w, x - w / 2)) : x - w / 2;
  const h = Math.round(38 * f);
  tag(ctx, left, y, w, h, soon ? 'lit' : 'dark');
  if (soon) markBox(ctx, 'danger', left, y, w, h, 2);
  intentIcon(ctx, intent.kind, left + 20 * f, y + h / 2, 12 * f, soon ? INK.danger : INK.paper);
  if (harm) text(ctx, `${harm}`, left + 38 * f, y + 27 * f, { size: big ? 30 : 24, weight: 800, color: soon ? INK.paper : INK.paperDim });
  else text(ctx, word, left + 40 * f, y + 26 * f, { size: big ? 28 : 20, weight: 800, color: soon ? INK.paper : INK.paperDim });
  if (aim) glyph(ctx, aim.element, left + w - 15 * f, y + h / 2, 11 * f);
  if (!soon) {
    for (let i = 0; i < foe.wait; i++) circle(ctx, x - (foe.wait - 1) * 6 * f + i * 12 * f, y + h + 3, 3.4 * f, INK.paper);
  }
}

// --- the stage ---------------------------------------------------------------

const foeScale = (foe: Foe): number => stageScale(foe.id);

/** Height of a creature's head above its feet, for markers over it. */
const foeTall = (foe: Foe): number => (ENEMIES[foe.id].boss ? 190 : 92 * foeScale(foe));

/** The lamplit stage over its backdrop, in the 4:3 page's coordinates. */
export function drawStageLight(g: Ctx, screen: BattleScreen, shown: Shown, spots: readonly Spot[]): void {
  const s = screen.state;
  const lights: Light[] = [{ x: 402, y: 56, r: 170 }];
  s.heroes.forEach((_, i) => {
    const at = heroSpot(i);
    if (shown.heroes[i].hp <= 0) return;
    lights.push({ x: at.x + 20, y: at.y - 58, r: 200 });
    g.save();
    g.translate(at.x + 14, at.y - 4);
    g.scale(1, 0.3);
    glow(g, 0, 0, 120, '#ff9d45', 0.6);
    g.restore();
  });
  glow(g, heroSpot(0).x - 50, 160, 220, '#ff9d45', 0.2);
  shown.foes.forEach((foe, i) => {
    const at = spots[i];
    const tall = foeTall(foe);
    lights.push({ x: at.x, y: at.y - tall * 0.5, r: tall * 0.9 + 46 });
  });
  darkness(g, 0, 0, 800, 268, 0.62, lights);
  // A cold breath behind each foe, so black ink reads against black night.
  shown.foes.forEach((foe, i) => {
    const at = spots[i];
    const tall = foeTall(foe);
    glow(g, at.x, at.y - tall * 0.55, tall * 0.85, '#8fa8d8', 0.34);
    blot(g, at.x, at.y + 3, tall * 0.42, 8, 'rgba(0,0,0,0.45)', 3, 0.1);
  });
  s.heroes.forEach((_, i) => blot(g, heroSpot(i).x, heroSpot(i).y + 3, 34, 7, 'rgba(0,0,0,0.45)', i + 2, 0.1));
}

/** Night, lamplight and paper: nothing here moves, so it is painted once. */
function drawScenery(g: Ctx, screen: BattleScreen, shown: Shown, spots: readonly Spot[]): void {
  const s = screen.state;
  g.drawImage(battleBackdrop(screen.region), 0, 0, 800, 600);
  drawStageLight(g, screen, shown, spots);
  drawBoardGround(g, BOARD);
  for (let i = 0; i < 4; i++) {
    const at = slotBox(i);
    if (i < s.heroes.length) tag(g, at.x, at.y, 200, 124, 'dark');
    else drawEmptySlot(g, i);
  }
}

function drawFoe(ctx: Ctx, screen: BattleScreen, host: Host, foe: Foe, at: Spot, fade = 0): void {
  const { fx } = screen;
  const s = foeScale(foe);
  const { reducedMotion: still, screenShake, flashes } = getPlayerSettings();
  const bob = still ? 0 : Math.sin(host.clock * 1.7 + foe.uid * 2.1) * 2;
  const lunge = fx.lunge.get(foe.uid) ?? 0;
  const struck = fx.struck.get(foe.uid) ?? 0;
  const jitter = struck > 0 ? Math.sin(struck * 90) * 6 * screenShake : 0;
  const x = at.x - Math.sin((lunge / 0.32) * Math.PI) * 40 + jitter;
  const y = at.y + bob - fade * 26;
  const art = foeArt(foe.id, s);
  // A blow squashes; a lunge stretches.
  const tall = 1 - struck * 0.35 + (lunge > 0 ? 0.04 : 0);
  ctx.save();
  if (fade) ctx.globalAlpha = 1 - fade;
  ctx.drawImage(art.image, x - art.x * s, y - art.y * s * tall, art.w * s, art.h * s * tall);
  const blink = !still && (host.clock + foe.uid * 1.37) % 4.3 < 0.11;
  const eye = EYE_COLOR[foe.id] ?? '#ffdf8a';
  for (const [dx, dy, r] of EYES[foe.id]) {
    const ex = x + dx * s;
    const ey = y + dy * s * tall;
    glow(ctx, ex, ey, r * s * 3, eye, 0.6);
    if (blink) brush(ctx, [[ex - r * s, ey], [ex + r * s, ey]], 2, eye, 1, 0);
    else circle(ctx, ex, ey, r * s * 0.8, eye);
  }
  if (struck > 0 && flashes) glow(ctx, x, y - foeTall(foe) * 0.5, 60 * s, '#fff1cf', struck * 4 * flashAlpha(0.8));
  else if (struck > 0) {
    // Flashes off: a struck foe is ringed instead of lit.
    const half = foeTall(foe) * 0.5;
    ctx.strokeStyle = INK.lampHot;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(x, y - half, half * 0.85, half * 1.1, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  if (!fade) markBox(ctx, 'danger', x - foeTall(foe) * 0.42, y - foeTall(foe), foeTall(foe) * 0.84, foeTall(foe), 3);
  ctx.restore();
}

export function shield(ctx: Ctx, x: number, y: number, n: number, color: string, big = false): number {
  poly(ctx, [[x, y - 8], [x + 13, y - 8], [x + 12, y + 1], [x + 6.5, y + 8], [x + 1, y + 1]], color);
  text(ctx, String(n), x + 17, y + (big ? 10 : 7), { size: big ? 28 : 20, weight: 800, color });
  return 25 + String(n).length * (big ? 16 : 11);
}

export function hpBar(ctx: Ctx, x: number, y: number, w: number, hp: number, max: number, color: string): void {
  ctx.fillStyle = 'rgba(0,0,0,0.75)';
  ctx.fillRect(x, y, w, 10);
  const fill = Math.max(0, Math.min(1, hp / max)) * (w - 2);
  ctx.fillStyle = color;
  ctx.fillRect(x + 1, y + 1, fill, 8);
  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  ctx.fillRect(x + 1, y + 1, fill, 2);
}

export function drawFoeHud(ctx: Ctx, screen: BattleScreen, foe: Foe, at: Spot, targeted: boolean, count: number, big = false): void {
  const def = ENEMIES[foe.id];
  const w = def.boss ? 200 : count === 1 ? 150 : big ? 96 : 84;
  const x = at.x - w / 2;
  if (targeted) {
    ctx.fillStyle = INK.lampHot;
    ctx.fillRect(x - 2, 238, w + 4, 14);
  }
  hpBar(ctx, x, 240, w, foe.hp, foe.maxHp, '#e0665a');
  // The number sits under the bar, never on it.
  const value = String(Math.ceil(foe.hp));
  const half = value.length * (big ? 8.5 : 6.6);
  const wide = def.weak ? (big ? 34 : 30) : 0;
  ctx.fillStyle = 'rgba(8,6,14,0.82)';
  ctx.fillRect(at.x - half - wide / 2 - 5, 253, half * 2 + wide + 10, big ? 30 : 21);
  text(ctx, value, at.x - wide / 2, big ? 278 : 271, { size: big ? 28 : 22, weight: 800, align: 'center', mono: true, color: targeted ? INK.lampHot : INK.paper });
  if (def.weak) glyph(ctx, def.weak, at.x + half + (big ? 2 : 3), big ? 268 : 263, big ? 11.5 : 9.5);

  let cx = x;
  const y = big ? 224 : 227;
  if (def.armor && foe.armor > 0) cx += shield(ctx, cx, y, foe.armor, '#d8d0be', big);
  if (foe.shield > 0) cx += shield(ctx, cx, y, foe.shield, '#f0d9a0', big);
  if (foe.veil > 0) {
    intentIcon(ctx, 'veil', cx + 9, y, big ? 11 : 9, '#cfe8ff');
    text(ctx, String(foe.veil), cx + 21, y + (big ? 10 : 7), { size: big ? 28 : 20, weight: 800, color: '#cfe8ff' });
    cx += big ? 42 : 36;
  }
  if (foe.burn > 0) {
    glyph(ctx, 'ember', cx + 9, y, 9);
    cx += 22;
  }
  if (foe.mark > 0) glyph(ctx, 'moon', cx + 9, y, 9);
  if (targeted && !screen.playback && !def.boss) {
    const top = Math.max(64, at.y - foeTall(foe) - 14);
    brush(ctx, [[at.x - 13, top - 10], [at.x, top + 4], [at.x + 13, top - 10]], 6, INK.lamp, 8, 0);
  }
}

function heroPose(screen: BattleScreen, shown: Shown, i: number): Pose {
  const { fx } = screen;
  if (shown.heroes[i].hp <= 0) return 'down';
  if (fx.recoil[i] > 0) return 'hurt';
  if (fx.flare[i] > 0.25) return 'attack';
  return shown.foes.length ? 'idle' : 'win';
}

export function drawStage(ctx: Ctx, screen: BattleScreen, host: Host, shown: Shown, spots: readonly Spot[]): void {
  const s = screen.state;
  const { fx } = screen;
  const clock = host.clock;
  const calm = getPlayerSettings().reducedMotion;
  for (let i = s.heroes.length - 1; i >= 0; i--) {
    const h = s.heroes[i];
    const at = heroSpot(i);
    const hp = shown.heroes[i].hp;
    const pose = heroPose(screen, shown, i);
    const flare = fx.flare[i];
    const step = pose === 'attack' ? Math.sin(Math.min(1, (1 - flare) / 0.75) * Math.PI) * 18 : 0;
    const back = pose === 'hurt' ? Math.sin((fx.recoil[i] / 0.45) * Math.PI) * -10 : 0;
    const mood = pose === 'attack' ? 'fierce' : pose === 'win' ? 'glad' : pose === 'idle' && hp >= h.maxHp * 0.3 ? 'calm' : 'hurt';
    if (flare > 0 && getPlayerSettings().flashes) glow(ctx, at.x, at.y - 60, 70, ELEMENT_INFO[h.element].color, flare * 0.8);
    if (hp > 0) mark(ctx, 'player', at.x, at.y - 2, 34, 10);
    drawFigure(ctx, h.id, at.x + step + back, at.y, 1, mood, { pose, breath: calm || pose !== 'idle' ? 0 : Math.sin(clock * 2.1 + i * 1.6) * 1.3 });
    if (hp > 0 && shown.heroes[i].shield > 0) {
      ctx.strokeStyle = alpha('#f0e6cc', 0.75);
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(at.x + 6, at.y - 62, 52, -0.9, 0.9);
      ctx.stroke();
    }
  }
  shown.foes.forEach((foe, i) => drawFoe(ctx, screen, host, foe, spots[i]));
  for (const f of fx.fading) drawFoe(ctx, screen, host, f.foe, f.spot, Math.min(1, f.age / 0.7));
}

export function drawStreaks(ctx: Ctx, screen: BattleScreen): void {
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
  if (line?.wakes) {
    ctx.strokeStyle = info.color;
    ctx.lineWidth = 3;
    ctx.strokeRect(at.x + 2, at.y + 2, 196, 120);
  }
  drawPortrait(ctx, h.id, at.x + 37, at.y + 41, 33, now.hp <= 0 ? 'hurt' : flare > 0.2 ? 'fierce' : screen.fx.recoil[i] > 0 || now.hp < h.maxHp * 0.3 ? 'hurt' : 'calm', now.hp <= 0);
  glyph(ctx, h.element, at.x + 62, at.y + 70, 11);

  const low = now.hp < h.maxHp * 0.3;
  text(ctx, now.hp > 0 ? `${Math.ceil(now.hp)}` : 'Down', at.x + 78, at.y + 28, { size: 26, weight: 800, mono: now.hp > 0, color: low ? INK.danger : INK.paper });
  if (now.shield > 0) shield(ctx, at.x + 138, at.y + 19, now.shield, '#f0e6cc');
  hpBar(ctx, at.x + 78, at.y + 37, 112, now.hp, h.maxHp, low ? '#e0604e' : '#7fc88c');

  // What the stroke being drawn would ask of them.
  if (line && now.hp > 0) {
    const label = line.wakes ? `x${line.runes}${line.great ? ' great' : ''}` : `${line.runes} of 2`;
    tag(ctx, at.x + 78, at.y + 54, 116, 28, line.wakes ? 'light' : 'dark');
    text(ctx, label, at.x + 136, at.y + 75, { size: 22, weight: 800, align: 'center', color: line.wakes ? INK.black : INK.paperDim, shadow: false });
  } else {
    text(ctx, def.name, at.x + 80, at.y + 75, { size: 22, weight: 800, color: info.color });
  }

  const ready = !screen.playback && skillReady(s, i);
  const aiming = screen.aiming === i;
  tag(ctx, at.x + 4, at.y + 86, 192, 34, aiming || hot ? 'lit' : ready ? 'light' : 'dark');
  if (ready && !aiming) {
    ctx.strokeStyle = alpha(info.color, blink(0.55 + 0.45 * Math.sin(host.clock * 5)));
    ctx.lineWidth = 3;
    ctx.strokeRect(at.x + 3, at.y + 85, 194, 36);
  }
  const dark = ready && !aiming && !hot;
  const color = dark ? INK.black : ready || aiming ? INK.paper : INK.paperDim;
  if (!host.input.touch) text(ctx, `${i + 1}`, at.x + 16, at.y + 110, { size: 20, weight: 800, mono: true, color, shadow: !dark });
  text(ctx, aiming ? 'Pick a rune' : def.skill.name, at.x + (host.input.touch ? 16 : 36), at.y + 110, { size: 20, weight: 800, color, shadow: !dark });
  if (!ready && !aiming) {
    // The lantern filling, as a wick along the foot of the button.
    ctx.fillStyle = '#3a3348';
    ctx.fillRect(at.x + 12, at.y + 115, 176, 4);
    ctx.fillStyle = info.color;
    ctx.fillRect(at.x + 12, at.y + 115, 176 * Math.min(1, now.charge / h.need), 4);
  }
}

function drawInk(ctx: Ctx, screen: BattleScreen): void {
  const s = screen.state;
  const limit = inkLimit(s);
  const used = screen.path.length;
  text(ctx, `Ink ${limit - used}`, 14, 564, { size: 22, weight: 800, color: used >= limit ? INK.coin : INK.paper });
  for (let i = 0; i < limit; i++) {
    const x = 20 + i * 15.5;
    const spent = i < used;
    blot(ctx, x, 583, 6.4, 8, spent ? '#3a3348' : INK.paper, i + 3, 0.16);
    if (!spent && i >= s.baseInk) blot(ctx, x, 583, 3, 3.6, '#7fe0c8', i, 0.1);
  }
}

/** What letting go of this stroke costs, and the way out of it. */
export function turnCost(screen: BattleScreen): string {
  if (screen.reading?.idle) return 'Let go: your turn is kept.';
  if (screen.mode === 'keys') return 'Uses your turn · Backspace undoes';
  if (screen.mode === 'tap') return 'Uses your turn · tap away to cancel';
  return 'Uses your turn · slide off to cancel';
}

function drawReadout(ctx: Ctx, screen: BattleScreen, host: Host): void {
  const { reading } = screen;
  if (screen.playback) return;
  if (reading) {
    const woken = reading.lines.filter(l => l.wakes).length;
    tag(ctx, 10, 8, 384, screen.inkNote ? 122 : 96, 'dark');
    const shaped = reading.shapes.length ? reading.shapes.join(' + ') : 'Stroke';
    const title = reading.idle ? 'Nothing happens' : !woken ? 'No one wakes' : reading.glances ? `${shaped}: glances off` : reading.blunted ? `${shaped}: warded` : shaped;
    const bad = !woken || reading.glances || reading.blunted;
    text(ctx, title, 22, 36, { size: 23, weight: 800, color: bad ? INK.danger : reading.shapes.length ? INK.lampHot : INK.paper });
    const effects = reading.idle ? 'No one standing has that colour.' : reading.effects || 'No effect on the foes.';
    text(ctx, effects, 22, 63, { size: 20, weight: 600 });
    text(ctx, turnCost(screen), 22, 91, { size: 19, weight: 600, color: reading.idle ? INK.good : INK.lamp });
    if (screen.inkNote) text(ctx, 'Out of ink: it returns next turn.', 22, 117, { size: 19, weight: 600, color: INK.coin });
    return;
  }
  const tip = screen.tip;
  if (tip) {
    tag(ctx, 10, 8, 384, 68, 'dark');
    paragraph(ctx, tip, 22, 36, 362, { size: 21, leading: 27 });
    return;
  }
  const place = screen.node === 'tower' ? `Floor ${host.save.tower.floor}` : `Turn ${screen.state.turn}`;
  text(ctx, place, 16, 32, { size: 22, weight: 800, color: INK.paper });
  const foe = livingFoes(screen.state).find(f => f.uid === screen.state.target);
  if (foe) {
    const def = ENEMIES[foe.id];
    text(ctx, def.name, 16, 60, { size: 21, weight: 700, color: INK.lampHot });
    let after = 16 + ctx.measureText(def.name).width + 14;
    for (const [word, element] of [['fears', def.weak], ['wards', def.resist]] as const) {
      if (!element) continue;
      text(ctx, word, after, 60, { size: 20, weight: 500, color: INK.paperDim });
      const rune = after + ctx.measureText(word).width + 15;
      glyph(ctx, element, rune, 53, 10);
      after = rune + 26;
    }
  }
}

/** The stroke a turned great foe still feels, on screen until it falls. */
function drawRule(ctx: Ctx, shown: Shown, brushId: string, clock: number): void {
  const foe = shown.foes.find(f => bossRule(f));
  if (!foe) return;
  // How long a Line must be depends on the brush in hand.
  const chip = bossRule(foe) === 'line' ? `Line of ${BRUSHES[brushId].lineAt} bites` : ENEMIES[foe.id].turning!.chip;
  // On the bare ground under the party, where it hides nobody's head.
  tag(ctx, 8, 232, 286, 36, 'lit');
  ctx.strokeStyle = alpha(INK.lampHot, blink(0.6 + 0.4 * Math.sin(clock * 4)));
  ctx.lineWidth = 2.5;
  ctx.strokeRect(10, 234, 282, 32);
  text(ctx, chip, 151, 258, { size: 22, weight: 800, align: 'center', color: INK.lampHot });
}

/** The keyboard's place on the board. */
export function drawCursor(ctx: Ctx, screen: BattleScreen, host: Host): void {
  if (!host.input.keyboard || screen.playback || screen.outcome || screen.mode === 'drag') return;
  const { grid } = screen;
  const c = cellCentre(screen.cursor, grid);
  const reach = (29 * grid.cell) / BOARD.cell;
  ctx.strokeStyle = INK.lampHot;
  ctx.lineWidth = 2.5;
  ctx.setLineDash([9, 6]);
  ctx.strokeRect(c.x - reach, c.y - reach, reach * 2, reach * 2);
  ctx.setLineDash([]);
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
  const spots = foeSpots(shown.foes.map(f => f.id));
  const key = `battle:${screen.region}:${screen.state.heroes.map((_, i) => (shown.heroes[i].hp > 0 ? 1 : 0)).join('')}:${shown.foes.map(f => f.id).join()}`;
  ctx.save();
  ctx.translate(Math.round(fx.shake.x), Math.round(fx.shake.y));
  still(ctx, key, g => drawScenery(g, screen, shown, spots));
  drawStage(ctx, screen, host, shown, spots);
  shown.foes.forEach((foe, i) => {
    const at = spots[i];
    drawFoeHud(ctx, screen, foe, at, foe.uid === screen.state.target, shown.foes.length);
    if (screen.playback) return;
    // A great foe fills the sky, so its sign hangs beside its head.
    if (ENEMIES[foe.id].boss) drawIntentTag(ctx, screen.state, foe, at.x - 166, 92);
    else drawIntentTag(ctx, screen.state, foe, at.x, 8);
  });
  drawStreaks(ctx, screen);
  drawBoard(ctx, screen, host, shown);
  drawGuide(ctx, screen, host);
  drawPath(ctx, screen, host);
  drawCursor(ctx, screen, host);
  screen.state.heroes.forEach((_, i) => {
    const b = buttons.find(x => x.id === `skill:${i}`);
    drawSlot(ctx, screen, host, shown, i, Boolean(b && !b.disabled && isHot(b)));
  });
  drawInk(ctx, screen);
  drawReadout(ctx, screen, host);
  drawRule(ctx, shown, screen.state.brush, host.clock);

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
    text(ctx, b.label, b.x + b.w / 2, b.y + b.h / 2 + 7, { size: 20, weight: 800, align: 'center', color: light ? INK.black : INK.paper, shadow: !light });
  }

  if (fx.banner) {
    // Hold solid, then clear quickly: a half-faded sentence is hard to read.
    ctx.globalAlpha = Math.min(1, fx.banner.life * 3);
    // Solid ink behind the words: they arrive over a busy stage.
    ctx.fillStyle = 'rgba(10,8,16,0.88)';
    ctx.fillRect(68, 100, 664, 44);
    tag(ctx, 60, 96, 680, 52, 'lit');
    text(ctx, fx.banner.text, 400, 130, { size: 23, weight: 800, align: 'center', color: INK.lampHot });
    ctx.globalAlpha = 1;
  }

  if (screen.outcome === 'loss') drawDefeat(ctx, screen, host, buttons, isHot);
}

function drawDefeat(ctx: Ctx, screen: BattleScreen, host: Host, buttons: Button[], isHot: (b: Button) => boolean): void {
  ctx.fillStyle = 'rgba(5,4,9,0.86)';
  ctx.fillRect(0, 0, 800, 600);
  glow(ctx, 400, 170, 130, INK.lamp, 0.35);
  drawFigure(ctx, 'wren', 396, 222, 1.2, 'hurt', { pose: 'down' });
  text(ctx, screen.node === 'tower' ? 'The stair goes dark' : 'The lanterns gutter', 400, 270, { size: 30, weight: 800, align: 'center' });
  const s = screen.state;
  const foe = livingFoes(s)[0];
  let why = 'The last blow came too late.';
  if (foe) {
    const def = ENEMIES[foe.id];
    // The rule that beat them matters more than the weakness that might have helped.
    const lesson = bossRule(foe) ? `${def.turning!.chip}.` : def.weak ? `It fears ${ELEMENT_INFO[def.weak].name}.` : 'Ring it.';
    why = `${def.name}: ${foe.hp} left. ${lesson}`;
  }
  text(ctx, why, 400, 308, { size: 21, weight: 500, align: 'center', color: INK.paper });
  for (const b of buttons) {
    const hot = isHot(b);
    tag(ctx, b.x, b.y, b.w, b.h, hot ? 'lit' : (b.tone ?? 'dark'));
    const light = b.tone === 'light' && !hot;
    text(ctx, b.label ?? '', b.x + b.w / 2, b.y + b.h / 2 + 7, { size: 20, weight: 800, align: 'center', color: light ? INK.black : INK.paper, shadow: !light });
  }
  const help = canShop(host.save)
    ? 'The Paper Stall has something you can afford.'
    : host.save.difficulty !== 'story'
      ? 'Story difficulty keeps the tale moving.'
      : '';
  if (help) text(ctx, help, 400, 540, { size: 20, weight: 500, align: 'center', color: INK.paperDim });
}
