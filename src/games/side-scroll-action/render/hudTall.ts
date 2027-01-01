// The instrument panel for an upright phone: health, gun and score in letters a
// phone can read (the canvas shows at about half size), and a deck under the
// view with the boss's strength or how far down the line the runner has got.

import { displayFont, monoFont } from '@/games/shared/hud/canvasUi';
import { idleTime } from '@/games/shared/fx/comfort';
import { COMBO_WINDOW, VIEW_W } from '../core/constants';
import { STAGES } from '../content';
import { BOSSES } from '../sim/bosses';
import { comboMultiplier } from '../sim/combat';
import type { World } from '../sim/types';
import { WEAPONS } from '../sim/weapons';
import { chainSwell, EDGE, formatClock, gauge, hex, plate, shards, type HudState } from './hud';
import type { Layout } from './layout';
import { ALLY, AMBER, BONE, DANGER, FOE, INK } from './palette';
import { drawGun } from './runner';
import { gear } from './shots';

type Ctx = CanvasRenderingContext2D;

const LABEL = BONE;
/** Amber, lifted so the word reads on the dark plate. */
const CARRIED_INK = '#ffd266';

/** Room for the health row, left of the score ticket. */
const HEALTH_W = 380;

function health(ctx: Ctx, world: World, hud: HudState): void {
  const p = world.player;
  const low = p.hp <= 1;
  const step = Math.min(44, HEALTH_W / p.maxHp);
  const r = Math.min(20, step * 0.46);
  const y = 46;
  // One backing plate, so the plates read against any sky.
  plate(ctx, 12, 14, p.maxHp * step + (world.mode === 'campaign' ? 100 : 20), 64);
  for (let i = 0; i < p.maxHp; i++) {
    const x = 20 + step / 2 + i * step;
    hex(ctx, x, y, r);
    ctx.fillStyle = INK;
    ctx.fill();
    ctx.strokeStyle = i < p.hp ? (low ? DANGER : ALLY) : '#8a5a4c';
    ctx.lineWidth = 3;
    ctx.stroke();
    if (i < p.hp) {
      hex(ctx, x, y, r * 0.6 + (low ? Math.sin(idleTime(world.time) * 10) * 1.5 : 0));
      ctx.fillStyle = low ? DANGER : ALLY;
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.moveTo(x - 7, y - 10);
      ctx.lineTo(x + 3, y);
      ctx.lineTo(x - 3, y + 5);
      ctx.lineTo(x + 7, y + 11);
      ctx.stroke();
    }
  }
  if (hud.lost && hud.lost.index >= 0) shards(ctx, 20 + step / 2 + hud.lost.index * step, y, r, hud.lost.age);
  if (world.mode !== 'campaign') return;
  const x = 20 + p.maxHp * step + 14;
  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.arc(x + 12, y, 15, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = BONE;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = ALLY;
  ctx.fillRect(x + 12, y - 6, 14, 6);
  ctx.textAlign = 'left';
  ctx.font = monoFont(32, 800);
  ctx.fillStyle = BONE;
  ctx.fillText(world.lives > 90 ? '\u221e' : `x${world.lives}`, x + 32, y + 11);
}

function weapon(ctx: Ctx, world: World, keyHint: string): void {
  const p = world.player;
  const slot = p.slots[p.active] ?? p.slots[0];
  plate(ctx, 12, 88, 316, 116);
  ctx.save();
  ctx.translate(64, 134);
  ctx.scale(1.25, 1.25);
  gauge(ctx, world, 0, 0);
  ctx.restore();
  ctx.textAlign = 'center';
  ctx.font = monoFont(30, 800);
  ctx.fillStyle = slot.overheated ? DANGER : LABEL;
  ctx.fillText(slot.overheated ? 'VENT' : 'HEAT', 64, 192);

  ctx.textAlign = 'left';
  ctx.font = displayFont(32);
  ctx.fillStyle = BONE;
  ctx.fillText(WEAPONS[slot.id].short, 118, 130, 198);
  ctx.save();
  ctx.translate(160, 154);
  ctx.scale(1.8, 1.8);
  drawGun(ctx, slot.id, ALLY, ALLY, slot.heat);
  ctx.restore();

  const other = p.slots[p.active === 0 ? 1 : 0];
  if (other) {
    ctx.font = monoFont(30, 800);
    ctx.fillStyle = LABEL;
    ctx.fillText(keyHint, 118, 192);
    ctx.save();
    ctx.translate(256, 184);
    ctx.scale(1.3, 1.3);
    drawGun(ctx, other.id, LABEL, LABEL, other.heat);
    ctx.restore();
  }
}

function score(ctx: Ctx, world: World, hud: HudState): void {
  plate(ctx, 500, 14, 288, 64);
  ctx.fillStyle = EDGE;
  for (let y = 22; y < 74; y += 10) ctx.fillRect(732, y, 3, 6);
  ctx.textAlign = 'right';
  ctx.font = displayFont(40);
  ctx.fillStyle = BONE;
  ctx.fillText(String(Math.floor(hud.score)).padStart(6, '0'), 722, 60, 210);
  gear(ctx, 760, 46, 16, 0, AMBER);

  plate(ctx, 520, 88, 268, 88);
  ctx.font = monoFont(30, 800);
  const rows: Array<[string, number, string]> = [
    ['CARRIED', world.stats.scrap - world.scrapBanked, CARRIED_INK],
    ['BANKED', hud.banked, BONE],
  ];
  rows.forEach(([label, value, color], i) => {
    const y = 122 + i * 38;
    ctx.fillStyle = color;
    ctx.textAlign = 'left';
    ctx.fillText(label, 536, y);
    ctx.textAlign = 'right';
    ctx.fillText(String(value), 772, y);
  });

  if (world.combo < 2) return;
  const mult = comboMultiplier(world.combo);
  const text = mult > 1 ? `${world.combo} CHAIN  x${mult}` : `${world.combo} CHAIN`;
  ctx.save();
  ctx.translate(786, 220);
  ctx.scale(chainSwell(world), chainSwell(world));
  ctx.textAlign = 'right';
  ctx.font = displayFont(mult > 1 ? 34 : 30);
  ctx.lineJoin = 'round';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 7;
  ctx.strokeText(text, 0, 0);
  ctx.fillStyle = mult > 1 ? ALLY : BONE;
  ctx.fillText(text, 0, 0);
  ctx.restore();
  const left = world.comboT / COMBO_WINDOW;
  ctx.fillStyle = mult > 1 ? ALLY : BONE;
  ctx.fillRect(786 - 200 * left, 230, 200 * left, 7);
}

function bossDeck(ctx: Ctx, world: World, layout: Layout, shown: number): void {
  const b = world.boss!;
  const foot = layout.height - layout.deck;
  const mid = layout.deck + foot / 2;
  ctx.textAlign = 'left';
  ctx.font = displayFont(30);
  ctx.fillStyle = BONE;
  ctx.fillText(BOSSES[b.id].name.toUpperCase(), 24, mid - 8, 500);
  ctx.textAlign = 'right';
  ctx.font = monoFont(28, 800);
  ctx.fillStyle = LABEL;
  ctx.fillText(`PHASE ${b.phase}/${b.phases}`, 776, mid - 8);
  const x = 24;
  const w = 752;
  const y = mid + 6;
  ctx.fillStyle = '#4a2a20';
  ctx.fillRect(x, y, w, 26);
  ctx.fillStyle = BONE;
  ctx.fillRect(x, y + 3, w * Math.max(0, shown), 20);
  ctx.fillStyle = FOE;
  ctx.fillRect(x, y + 3, (w * Math.max(0, b.hp)) / b.maxHp, 20);
  ctx.fillStyle = INK;
  for (let i = 1; i < b.phases; i++) ctx.fillRect(x + (w * i) / b.phases - 3, y, 6, 26);
}

/** The stage as a strip of track: checkpoints, bosses and the runner. */
function lineDeck(ctx: Ctx, world: World, layout: Layout): void {
  const stage = STAGES[world.stage];
  const foot = layout.height - layout.deck;
  const mid = layout.deck + foot / 2;
  const x0 = 34;
  const span = VIEW_W - x0 * 2;
  const at = (x: number) => x0 + (span * Math.max(0, Math.min(stage.width, x))) / stage.width;
  const rail = mid + 22;

  ctx.textAlign = 'left';
  ctx.font = displayFont(28);
  ctx.fillStyle = BONE;
  ctx.fillText(stage.name.toUpperCase(), 24, mid - 10, 520);
  ctx.textAlign = 'right';
  ctx.font = monoFont(28, 800);
  ctx.fillStyle = LABEL;
  ctx.fillText(
    world.mode === 'campaign' ? `STAGE ${stage.index + 1}` : formatClock(world.time),
    776,
    mid - 10
  );

  ctx.fillStyle = '#4a2a20';
  for (let x = x0; x < x0 + span; x += 20) ctx.fillRect(x, rail - 7, 8, 18);
  ctx.fillStyle = '#8a4a2e';
  ctx.fillRect(x0, rail - 3, span, 3);
  ctx.fillRect(x0, rail + 4, span, 3);
  ctx.fillStyle = ALLY;
  ctx.fillRect(x0, rail - 3, at(world.player.x) - x0, 10);

  stage.checkpoints.forEach((cp, i) => {
    if (i === 0) return;
    ctx.fillStyle = INK;
    ctx.fillRect(at(cp.x) - 7, rail - 14, 14, 32);
    ctx.fillStyle = world.checkpoint >= i ? '#5ef2b0' : '#7a4a3c';
    ctx.fillRect(at(cp.x) - 4, rail - 11, 8, 14);
  });
  for (const arena of stage.arenas) {
    const x = at(arena.x0 + 70);
    const beaten = world.done.includes(`arena:${arena.key}`);
    ctx.beginPath();
    ctx.moveTo(x, rail - 16);
    ctx.lineTo(x + 14, rail + 2);
    ctx.lineTo(x, rail + 20);
    ctx.lineTo(x - 14, rail + 2);
    ctx.closePath();
    ctx.fillStyle = beaten ? '#4a2a20' : FOE;
    ctx.fill();
    ctx.strokeStyle = BONE;
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  const x = at(world.player.x);
  ctx.fillStyle = BONE;
  ctx.beginPath();
  ctx.moveTo(x - 10, rail - 20);
  ctx.lineTo(x + 10, rail - 20);
  ctx.lineTo(x, rail - 6);
  ctx.closePath();
  ctx.fill();
}

/** The deck under the view: solid iron, so the world visibly ends on it. */
function deck(ctx: Ctx, world: World, layout: Layout, shown: number): void {
  ctx.fillStyle = '#140a0a';
  ctx.fillRect(0, layout.deck, VIEW_W, layout.height - layout.deck);
  ctx.fillStyle = EDGE;
  ctx.fillRect(0, layout.deck, VIEW_W, 3);
  ctx.fillStyle = '#3a2018';
  ctx.fillRect(0, layout.deck + 7, VIEW_W, 2);
  for (let x = 10; x < VIEW_W; x += 40) ctx.fillRect(x, layout.deck + 12, 4, 4);
  if (world.boss) bossDeck(ctx, world, layout, shown);
  else lineDeck(ctx, world, layout);
}

export function drawTallHud(ctx: Ctx, world: World, hud: HudState, layout: Layout): void {
  health(ctx, world, hud);
  weapon(ctx, world, hud.swapHint);
  score(ctx, world, hud);
  // Score Attack and Boss Rush are on the clock, boss or no boss.
  if (world.mode !== 'campaign') {
    plate(ctx, 338, 88, 172, 52);
    ctx.textAlign = 'center';
    ctx.font = monoFont(30, 800);
    ctx.fillStyle = BONE;
    ctx.fillText(formatClock(world.time), 424, 125);
  }
  deck(ctx, world, layout, hud.bossGhost);
}
