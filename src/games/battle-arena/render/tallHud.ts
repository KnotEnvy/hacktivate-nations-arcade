// The upright phone's readouts: you and the rival you are facing as two large
// panels with their portraits, the crowd and the bout under them, and whatever
// is being asked of you at the foot, where nobody is fighting.

import { blink } from '@/games/shared/fx/comfort';
import { roundRectPath } from '@/games/shared/hud/canvasUi';
import { getPlayerSettings } from '@/lib/playerSettings';
import { ALTERNATES } from '../content/alternates';
import { boonById, SCHOOLS } from '../content/boons';
import { BOSSES } from '../content/bosses';
import { KITS } from '../content/fighters';
import { GOAL_WORDS } from '../content/trials';
import { portrait } from '../screens/portrait';
import { DEMANDS, type Director } from '../sim/director';
import { favourLevel, favourMultiplier } from '../sim/favour';
import { alive, sigCost } from '../sim/fighter';
import { TAU } from '../sim/math';
import type { Fighter, World } from '../sim/types';
import type { HudInfo } from './hud';
import { HUD } from './hudMetrics';
import { playerPalette, rivalPalette } from './palettes';
import {
  fit,
  headline,
  meter,
  paragraph,
  READY_TEAL,
  readyGlow,
  RED,
  ROSE,
  schoolIcon,
  slab,
  TEAL,
  text,
} from './ui';
import { CREAM, INK, view } from './view';

/** A new rival takes the panel only when clearly the nearer one. */
const STICK = 40;

/** The named move under way, if it has a name worth reading. */
export function moveName(f: Fighter): string {
  if (f.state === 'script' && f.script) return f.script.name;
  if (f.state !== 'attack' || !f.move) return '';
  const id = f.move.id;
  const other = ALTERNATES[f.kind].heavy;
  if (id === other.move.id) return other.name;
  if (id !== KITS[f.kind].heavy.id) return '';
  return id.charAt(0).toUpperCase() + id.slice(1);
}

/** Who the second panel shows: the locked rival, a champion, or the nearest. */
export function facing(w: World, me: Fighter, before: number): Fighter | null {
  const rivals = w.fighters.filter(f => !f.isPlayer && alive(f) && !f.image);
  const locked = rivals.find(f => f.id === w.lockedId);
  if (locked) return locked;
  const boss = rivals.find(f => f.boss);
  if (boss) return boss;
  const far = (f: Fighter) => Math.hypot(f.x - me.x, f.y - me.y);
  let best: Fighter | null = null;
  for (const f of rivals) if (!best || far(f) < far(best)) best = f;
  const held = rivals.find(f => f.id === before);
  return held && best && far(held) - far(best) < STICK ? held : best;
}

export function face(
  ctx: CanvasRenderingContext2D,
  f: Fighter,
  colour: number,
  x: number,
  y: number,
  w: number,
  h: number,
  turn: number,
  time: number
): void {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.fillStyle = f.isPlayer ? '#1f5f5a' : '#5c1f33';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = 'rgba(255, 244, 216, 0.16)';
  ctx.beginPath();
  ctx.arc(x + w / 2, y + h * 0.42, w * 0.4, 0, TAU);
  ctx.fill();
  portrait(
    ctx,
    f.kind,
    f.isPlayer
      ? playerPalette(f.kind, colour)
      : rivalPalette(f.kind, f.variant, f.boss),
    x + w / 2,
    y + h * 1.04,
    (h / 110) * (f.boss ? 0.9 : 1),
    turn,
    time,
    false,
    f.boss ? BOSSES[f.boss].crest : null
  );
  ctx.restore();
}

function panels(
  ctx: CanvasRenderingContext2D,
  w: World,
  me: Fighter,
  rival: Fighter | null,
  info: HudInfo
): void {
  const m = HUD();
  const { y, h } = m.panel;
  const art = m.short ? 92 : 124;
  const wide = 386 - art - 28;
  // The short panel packs its bars high to leave the words their own line.
  const row = m.short ? [34, 42, 24, 72, 18] : [46, 64, 36, 114, 26];
  const [nameY, barY, barH, lineY, lineH] = row;

  // You, on the left.
  slab(ctx, 10, y, 386, h);
  face(ctx, me, info.colour, 16, y + 6, art, h - 12, Math.PI * 0.28, 0);
  let x = 16 + art + 10;
  const own = KITS[me.kind].name;
  text(ctx, own, x, y + nameY, fit(own, wide, 34), CREAM, 'left', 900);
  const low = me.hp < me.maxHp * 0.3;
  const throb = low && blink(Math.floor(info.time * 5) % 2, 0);
  meter(
    ctx,
    x,
    y + barY,
    wide,
    barH,
    me.hp / me.maxHp,
    low ? (throb ? '#ff9aa2' : RED) : '#f2e6c6'
  );
  const cost = sigCost(me);
  const ready = me.sig >= cost;
  // The signature's own bar, short of the dodge pips.
  const sigWide = wide - me.stats.charges * 26 - 8;
  if (ready) readyGlow(ctx, x, y + lineY, sigWide, lineH, info.time);
  const fill = ready ? READY_TEAL : TEAL;
  meter(ctx, x, y + lineY, sigWide, lineH, me.sig / cost, fill);
  for (let i = 0; i < me.stats.charges; i++) {
    const cx = x + wide - 11 - i * 26;
    const cy = y + lineY + lineH / 2;
    const r = lineH / 2 + 2;
    ctx.beginPath();
    ctx.moveTo(cx, cy - r);
    ctx.lineTo(cx + 10, cy);
    ctx.lineTo(cx, cy + r);
    ctx.lineTo(cx - 10, cy);
    ctx.closePath();
    ctx.fillStyle = i < me.charges ? CREAM : '#6b4c70';
    ctx.fill();
  }
  // The last line says the move: the one under way, or the one that is ready.
  const signature = me.script?.name ?? KITS[me.kind].signature.name;
  const now = moveName(me);
  const line = now || (ready ? 'SIG: READY' : signature);
  const tone = now ? '#ffe9a8' : ready ? READY_TEAL : '#d9c4d6';
  // A ready meter wears a halo, so its words drop clear of it.
  const foot = ready && !now ? 8 : 14;
  text(ctx, line, x, y + h - foot, fit(line, wide, 30), tone, 'left', 900);

  // The rival, on the right.
  slab(ctx, 404, y, 386, h);
  if (!rival) {
    text(ctx, 'The sand is yours', 597, y + h / 2 + 10, 30, CREAM);
    return;
  }
  face(ctx, rival, 0, 784 - art, y + 6, art, h - 12, Math.PI * 0.72, 0);
  x = 414;
  const name = rival.boss ? BOSSES[rival.boss].name : rival.name;
  text(ctx, name, x, y + nameY, fit(name, wide, 34), CREAM, 'left', 900);
  meter(ctx, x, y + barY, wide, barH, rival.hp / rival.maxHp, '#ff8a80');
  const move = moveName(rival);
  if (move) {
    const unblockable = rival.state === 'attack' && !!rival.move?.unblockable;
    const says = unblockable ? `${move}: dodge!` : move;
    const tone = unblockable ? '#ff9aa2' : '#ffe9a8';
    text(ctx, says, x, y + h - 14, fit(says, wide, 30), tone, 'left', 900);
  } else {
    const style = KITS[rival.kind].style;
    const size = fit(style, wide, 28);
    text(ctx, style, x, y + h - 14, size, '#d9c4d6', 'left', 700);
  }
}

function strip(ctx: CanvasRenderingContext2D, w: World, info: HudInfo): void {
  const { y, h } = HUD().strip;
  const level = favourLevel(w.favour);
  slab(ctx, 10, y, 386, h);
  const name = `CROWD x${favourMultiplier(w)}`;
  const tone = level ? '#ffc2e0' : CREAM;
  text(ctx, name, 22, y + h / 2 + 10, 30, tone, 'left', 900);
  meter(ctx, 228, y + h / 2 - 10, 154, 20, w.favour / 100, ROSE);
  ctx.fillStyle = INK;
  for (const at of [0.34, 0.67]) {
    ctx.fillRect(228 + 154 * at - 1, y + h / 2 - 11, 2, 22);
  }

  slab(ctx, 404, y, 386, h);
  const score = info.score.toLocaleString('en-US');
  text(ctx, score, 776, y + h / 2 + 11, 32, CREAM, 'right', 900);
  const standing =
    w.fighters.filter(f => !f.isPlayer && !f.image && alive(f)).length +
    info.waiting;
  const shown = Math.min(8, standing);
  for (let i = 0; i < shown; i++) {
    ctx.beginPath();
    ctx.arc(428 + i * 28, y + h / 2, 11, 0, TAU);
    const here = i < standing - info.waiting;
    ctx.fillStyle = here ? '#ff8a80' : '#8a5a86';
    const hollow = !here && getPlayerSettings().highContrast;
    if (!hollow) ctx.fill();
    ctx.strokeStyle = hollow ? CREAM : INK;
    ctx.lineWidth = 2.5;
    ctx.stroke();
  }
  // Which bout this is, where the pips and the score leave room for it.
  const left = 428 + shown * 28;
  const free = 776 - score.length * 20 - 16 - left;
  if (info.title.length * 16 <= free) {
    const mid = left + free / 2;
    text(ctx, info.title, mid, y + h / 2 + 10, 28, '#d9c4d6', 'center', 800);
  }
}

function objective(ctx: CanvasRenderingContext2D, w: World, d: Director): void {
  let line = '';
  let tone = CREAM;
  if (d.trial) {
    const { spec, have } = d.trial;
    line = `${GOAL_WORDS[spec.goal]} ${Math.floor(have)}/${spec.need}`;
    tone = '#8fe3d8';
  } else if (w.demand) {
    const want = DEMANDS[w.demand.id];
    const count = want.need > 1 ? ` ${w.demand.have}/${want.need}` : '';
    line = `${want.text}${count}  ${Math.ceil(w.demand.left)}s`;
    tone = '#ffc2e0';
  } else if (w.relic) {
    line = 'HOLD THE RELIC';
    tone = '#8fe3d8';
  }
  if (!line) return;
  const y = view.top + 4;
  slab(ctx, 120, y, 560, 52);
  text(ctx, line, 400, y + 37, fit(line, 540, 32), tone, 'center', 900);
}

function boons(ctx: CanvasRenderingContext2D, owned: string[]): void {
  const counts = new Map<string, number>();
  for (const id of owned) counts.set(id, (counts.get(id) ?? 0) + 1);
  const size = 56;
  const y = view.bottom + (view.height - view.bottom - size) / 2;
  let x = 400 - (counts.size * (size + 10) - 10) / 2;
  for (const [id, n] of counts) {
    const boon = boonById(id);
    if (!boon) continue;
    roundRectPath(ctx, x, y, size, size, 12);
    ctx.fillStyle = INK;
    ctx.fill();
    const color = SCHOOLS[boon.school].color;
    schoolIcon(ctx, boon.school, x + size / 2, y + size / 2, 18, color);
    if (n > 1) headline(ctx, `${n}`, x + size - 4, y + size, 28);
    x += size + 10;
  }
}

/** Remembered between pictures so the rival panel does not flicker. */
let shownRival = 0;

export function drawTallHud(
  ctx: CanvasRenderingContext2D,
  w: World,
  info: HudInfo
): void {
  const me = w.fighters.find(f => f.isPlayer);
  if (!me) return;
  const rival = facing(w, me, shownRival);
  shownRival = rival?.id ?? 0;
  panels(ctx, w, me, rival, info);
  strip(ctx, w, info);
  objective(ctx, w, info.director);

  if (info.director.trial) {
    const tip = info.director.trial.spec.tip[info.touch ? 1 : 0];
    const y = view.bottom + 8;
    const high = view.height - y - 10;
    slab(ctx, 20, y, 760, high);
    // One line or two, centred in the card.
    const lines = tip.length > 44 ? 2 : 1;
    const first = y + high / 2 + 11 - (lines - 1) * 19;
    paragraph(ctx, tip, 400, first, 720, 32, CREAM);
    return;
  }
  if (!info.coaching) boons(ctx, info.boons);
}
