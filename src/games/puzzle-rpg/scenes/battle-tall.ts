// The fight on an upright phone: the scene, what the stroke will do, a board the
// width of the page, and the party under the thumb. The 4:3 page is drawn by
// battle-view.ts, whose pieces this borrows.

import { blink } from '@/games/shared/fx/comfort';
import { bossRule, inkLimit, livingFoes, skillReady } from '../battle/engine';
import { ELEMENT_INFO } from '../content/elements';
import { ENEMIES } from '../content/enemies';
import { BRUSHES } from '../content/gear';
import { HEROES } from '../content/heroes';
import { canShop } from '../progress/campaign';
import { drawFigure, drawPortrait, paperLantern } from '../render/heroes';
import { alpha, blot, brush, glow, INK, paper, paragraph, stampScale, still, tag, text, wrap, type Ctx } from '../render/paint';
import { glyph } from '../render/runes';
import { battleBackdrop, SCHEMES } from '../render/scenery';
import type { BattleScreen } from './battle';
import {
  drawBoard,
  drawBoardGround,
  drawCursor,
  drawFoeHud,
  drawImpacts,
  drawWin,
  drawGuide,
  drawIntentTag,
  drawPath,
  drawStage,
  drawStageLight,
  drawStreaks,
  hpBar,
  shield,
  turnCost,
} from './battle-view';
import type { Button, Host } from './common';
import { foeSpots, STAGE_H, type BattleFrame, type Rect, type Spot } from './layout';
import { snapshot, type Shown } from './playback';
import { melt } from './tall';

/** Draw in the 4:3 page's coordinates, where the upright page puts the scene. */
function onStage(ctx: Ctx, frame: BattleFrame, draw: () => void): void {
  ctx.save();
  ctx.translate(400, frame.stage.y);
  ctx.scale(frame.stage.s, frame.stage.s);
  ctx.translate(-frame.stage.cx, 0);
  draw();
  ctx.restore();
}

/** Everything that does not move, painted once. */
function drawPage(g: Ctx, screen: BattleScreen, shown: Shown, spots: readonly Spot[], frame: BattleFrame): void {
  const region = screen.region;
  const sky = SCHEMES[region].sky;
  g.drawImage(paper(`battle-tall${region}`, sky, 7 + region, frame.height), 0, 0, 800, frame.height);
  const { y: top, s, cx } = frame.stage;
  const backdrop = battleBackdrop(region);
  const rows = (backdrop.height * STAGE_H) / 600;
  // Where the page has room above the fight, the painting is hung larger behind
  // it, from the top of the page down to the board: tall mountains and a wide
  // moon over the same ground, not a strip of scene under bare paper.
  const grand = top > 24;
  const k = (top + STAGE_H * s) / STAGE_H;
  if (grand) {
    const w = backdrop.width / k;
    g.drawImage(backdrop, (backdrop.width - w) / 2, 0, w, rows, 0, 0, 800, top + STAGE_H * s);
  }
  onStage(g, frame, () => {
    if (!grand) {
      g.drawImage(backdrop, 0, 0, backdrop.width, rows, 0, 0, 800, STAGE_H);
      // The scene's top edge melts into the page above it.
      melt(g, sky, 0, 40);
    }
    // Night covers the whole painting, and the moon's light is where the moon now hangs.
    const above = grand ? { band: top / s, moon: { x: cx + (2 * k) / s, y: (52 * k - top) / s, r: (170 * k) / s } } : undefined;
    drawStageLight(g, screen, shown, spots, above);
  });
  drawBoardGround(g, frame.grid);
  const { heroes } = screen.state;
  frame.party.forEach((card, i) => {
    if (i < heroes.length) {
      // A breath of night between the board and the party under it.
      tag(g, card.x, card.y + 6, card.w, card.h - 6, 'dark');
      // The skill's button at rest, rimmed in its bearer's colour.
      const top = card.y + card.h - 50;
      tag(g, card.x + 4, top, card.w - 8, 46, 'dark');
      g.strokeStyle = alpha(ELEMENT_INFO[heroes[i].element].color, 0.5);
      g.lineWidth = 2;
      g.strokeRect(card.x + 8, top + 3, card.w - 16, 41);
      return;
    }
    // A lantern still waiting for its bearer.
    g.save();
    g.globalAlpha = 0.4;
    brush(g, [[card.x + card.w / 2, card.y + 12], [card.x + card.w / 2, card.y + card.h / 2 - 20]], 2, INK.paperDim, i, 0);
    paperLantern(g, card.x + card.w / 2, card.y + card.h / 2 + 8, 26, false);
    g.restore();
  });
}

function drawCard(ctx: Ctx, screen: BattleScreen, host: Host, shown: Shown, i: number, r: Rect, hot: boolean): void {
  const s = screen.state;
  const h = s.heroes[i];
  const def = HEROES[h.id];
  const info = ELEMENT_INFO[h.element];
  const now = shown.heroes[i];
  const line = screen.reading?.lines.find(l => l.hero === i);
  const flare = screen.fx.flare[i];
  if (line?.wakes) {
    ctx.strokeStyle = info.color;
    ctx.lineWidth = 4;
    ctx.strokeRect(r.x + 2, r.y + 8, r.w - 4, r.h - 10);
  }
  const low = now.hp < h.maxHp * 0.3;
  const face = now.hp <= 0 ? 'hurt' : flare > 0.2 ? 'fierce' : screen.fx.recoil[i] > 0 || low ? 'hurt' : 'calm';
  drawPortrait(ctx, h.id, r.x + 34, r.y + 40, 29, face, now.hp <= 0);
  glyph(ctx, h.element, r.x + 58, r.y + 61, 11);
  text(ctx, now.hp > 0 ? `${Math.ceil(now.hp)}` : 'Down', r.x + 74, r.y + 38, { size: 32, weight: 800, mono: now.hp > 0, color: low ? INK.danger : INK.paper });
  hpBar(ctx, r.x + 10, r.y + 76, r.w - 20, now.hp, h.maxHp, low ? '#e0604e' : '#7fc88c');

  // What the stroke being drawn would ask of them. A tall card has a line of its
  // own for it; a short one writes it beside the portrait, over the shield.
  // A name needs a clear line between the health bar and the skill's button.
  const roomy = r.h >= 172;
  const at = roomy ? { x: r.x + r.w / 2, y: r.y + Math.round((r.h + 56) / 2) } : { x: r.x + 128, y: r.y + 64 };
  if (line && now.hp > 0) {
    const label = line.wakes ? `x${line.runes}${line.great ? ' great' : ''}` : `${line.runes} of 2`;
    tag(ctx, at.x - 54, at.y - 25, 108, 32, line.wakes ? 'light' : 'dark');
    text(ctx, label, at.x, at.y + 1, { size: 28, weight: 800, align: 'center', color: line.wakes ? INK.black : INK.paperDim, shadow: false, maxWidth: 104 });
  } else {
    if (roomy) text(ctx, def.name, at.x, at.y, { size: 30, weight: 800, align: 'center', color: info.color });
    if (now.shield > 0) shield(ctx, r.x + 76, r.y + 58, now.shield, '#f0e6cc', true);
    else if (!roomy) text(ctx, def.name, r.x + 74, r.y + 64, { size: 28, weight: 800, color: info.color, maxWidth: r.w - 80 });
  }

  const ready = !screen.playback && skillReady(s, i);
  const aiming = screen.aiming === i;
  const top = r.y + r.h - 50;
  // At rest the button is part of the page; only a change of tone is painted.
  if (aiming || hot || ready) tag(ctx, r.x + 4, top, r.w - 8, 46, aiming || hot ? 'lit' : 'light');
  if (ready && !aiming) {
    ctx.strokeStyle = alpha(info.color, blink(0.55 + 0.45 * Math.sin(host.clock * 5)));
    ctx.lineWidth = 4;
    ctx.strokeRect(r.x + 3, top - 1, r.w - 6, 48);
  }
  const dark = ready && !aiming && !hot;
  const color = dark ? INK.black : ready || aiming ? INK.paper : INK.paperDim;
  text(ctx, aiming ? 'Pick a rune' : def.skill.name, r.x + r.w / 2, top + 31, { size: 28, weight: 800, align: 'center', color, shadow: !dark, maxWidth: r.w - 16 });
  if (!ready && !aiming) {
    // The lantern filling: its colour rises across the button, over a wick.
    const full = Math.min(1, now.charge / h.need);
    ctx.fillStyle = alpha(info.color, 0.2);
    ctx.fillRect(r.x + 8, top + 4, (r.w - 16) * full, 36);
    ctx.fillStyle = '#3a3348';
    ctx.fillRect(r.x + 12, top + 39, r.w - 24, 5);
    ctx.fillStyle = info.color;
    ctx.fillRect(r.x + 12, top + 39, (r.w - 24) * full, 5);
  }
}

/** The ink left for this stroke, beside what the stroke will do. */
function drawInk(ctx: Ctx, screen: BattleScreen, r: Rect): void {
  const s = screen.state;
  const limit = inkLimit(s);
  const used = screen.path.length;
  text(ctx, `Ink ${limit - used}`, r.x + 716, r.y + 40, { size: 32, weight: 800, align: 'center', color: used >= limit ? INK.coin : INK.paper });
  for (let i = 0; i < limit; i++) {
    const x = r.x + 660 + (i % 6) * 22;
    const y = r.y + 70 + Math.floor(i / 6) * 28;
    const spent = i < used;
    blot(ctx, x, y, 8, 10, spent ? '#3a3348' : INK.paper, i + 3, 0.16);
    if (!spent && i >= s.baseInk) blot(ctx, x, y, 4, 4.5, '#7fe0c8', i, 0.1);
  }
}

/**
 * The stroke's result, or what to do next, in the band between the scene and
 * the board: a finger on the board never covers it.
 */
function drawReadout(ctx: Ctx, screen: BattleScreen, host: Host, r: Rect, brushShown: boolean): void {
  if (screen.playback) {
    // The stroke just brushed, stamped where its promise stood.
    const { told } = screen;
    tag(ctx, r.x, r.y, r.w, r.h, 'dark');
    if (!told) return;
    const mid = r.y + r.h / 2;
    text(ctx, told.title, r.x + r.w / 2, mid - 6, { size: Math.round(40 * stampScale(told.age)), weight: 800, align: 'center', color: INK.lampHot, maxWidth: r.w - 40 });
    text(ctx, told.effects, r.x + r.w / 2, mid + 36, { size: 30, weight: 600, align: 'center', maxWidth: r.w - 40 });
    return;
  }
  tag(ctx, r.x, r.y, r.w, r.h, 'dark');
  const { reading } = screen;
  const x = r.x + 16;
  const wide = brushShown ? 448 : 616;
  if (!brushShown) drawInk(ctx, screen, r);
  if (reading) {
    const woken = reading.lines.filter(l => l.wakes).length;
    const shaped = reading.shapes.length ? reading.shapes.join(' + ') : 'Stroke';
    const title = reading.idle ? 'Nothing happens' : !woken ? 'No one wakes' : reading.glances ? `${shaped}: glances off` : reading.blunted ? `${shaped}: warded` : shaped;
    const bad = !woken || reading.glances || reading.blunted;
    text(ctx, title, x, r.y + 40, { size: 32, weight: 800, color: bad ? INK.danger : reading.shapes.length ? INK.lampHot : INK.paper, maxWidth: wide });
    const effects = reading.idle ? 'No one standing has that colour.' : reading.effects || 'No effect on the foes.';
    text(ctx, effects, x, r.y + 74, { size: 28, weight: 600, maxWidth: wide });
    const note = screen.inkNote ? 'Out of ink: it returns next turn.' : null;
    const cost = brushShown ? 'Uses your turn' : turnCost(screen);
    // A short band has room for one of the two: the ink lesson is said once.
    const roomy = r.h >= 148;
    text(ctx, note && !roomy ? note : cost, x, r.y + 108, { size: 28, weight: 600, color: note && !roomy ? INK.coin : reading.idle ? INK.good : INK.lamp, maxWidth: wide });
    if (note && roomy) text(ctx, note, x, r.y + 140, { size: 28, weight: 600, color: INK.coin, maxWidth: wide });
    return;
  }
  const tip = screen.tip;
  if (tip) {
    paragraph(ctx, tip, x, r.y + 40, 600, { size: 30, leading: 35 });
    return;
  }
  const place = screen.node === 'tower' ? `Floor ${host.save.tower.floor}` : `Turn ${screen.state.turn}`;
  text(ctx, place, x, r.y + 42, { size: 32, weight: 800, color: INK.paper });
  const foe = livingFoes(screen.state).find(f => f.uid === screen.state.target);
  if (!foe) return;
  const def = ENEMIES[foe.id];
  text(ctx, def.name, x, r.y + 80, { size: 30, weight: 700, color: INK.lampHot });
  let after = x;
  for (const [word, element] of [['fears', def.weak], ['wards', def.resist]] as const) {
    if (!element) continue;
    text(ctx, word, after, r.y + 112, { size: 28, weight: 500, color: INK.paperDim });
    const rune = after + ctx.measureText(word).width + 20;
    glyph(ctx, element, rune, r.y + 103, 13);
    after = rune + 34;
  }
}

/** The stroke a turned great foe still feels, on screen until it falls. */
function drawRule(ctx: Ctx, shown: Shown, brushId: string, clock: number, x: number): void {
  const foe = shown.foes.find(f => bossRule(f));
  if (!foe) return;
  const chip = bossRule(foe) === 'line' ? `Line of ${BRUSHES[brushId].lineAt} bites` : ENEMIES[foe.id].turning!.chip;
  // Wholly on the page, however far the scene has closed in.
  tag(ctx, x, 236, 340, 46, 'lit');
  ctx.strokeStyle = alpha(INK.lampHot, blink(0.6 + 0.4 * Math.sin(clock * 4)));
  ctx.lineWidth = 3;
  ctx.strokeRect(x + 2, 238, 336, 42);
  text(ctx, chip, x + 170, 269, { size: 28, weight: 800, align: 'center', color: INK.lampHot, maxWidth: 320 });
}

function drawDefeat(ctx: Ctx, screen: BattleScreen, host: Host, frame: BattleFrame, buttons: Button[], isHot: (b: Button) => boolean): void {
  const H = frame.height;
  ctx.fillStyle = 'rgba(5,4,9,0.9)';
  ctx.fillRect(0, 0, 800, H);
  glow(ctx, 400, H * 0.2, 190, INK.lamp, 0.35);
  drawFigure(ctx, 'wren', 394, Math.round(H * 0.26), 1.8, 'hurt', { pose: 'down' });
  text(ctx, screen.node === 'tower' ? 'The stair goes dark' : 'The lanterns gutter', 400, H * 0.34, { size: 44, weight: 800, align: 'center' });
  const foe = livingFoes(screen.state)[0];
  let why = 'The last blow came too late.';
  if (foe) {
    const def = ENEMIES[foe.id];
    const lesson = bossRule(foe) ? `${def.turning!.chip}.` : def.weak ? `It fears ${ELEMENT_INFO[def.weak].name}.` : 'Ring it.';
    why = `${def.name}: ${foe.hp} left. ${lesson}`;
  }
  paragraph(ctx, why, 400, H * 0.4, 720, { size: 32, weight: 500, align: 'center', color: INK.paper });
  buttonFaces(ctx, buttons, isHot);
  const help = canShop(host.save)
    ? 'The Paper Stall has something you can afford.'
    : host.save.difficulty !== 'story'
      ? 'Story difficulty keeps the tale moving.'
      : '';
  wrap(ctx, help, 720, 28, 500).forEach((line, i) =>
    text(ctx, line, 400, H - 90 + i * 36, { size: 28, weight: 500, align: 'center', color: INK.paperDim })
  );
}

function buttonFaces(ctx: Ctx, buttons: Button[], isHot: (b: Button) => boolean): void {
  for (const b of buttons) {
    if (b.bare) continue;
    const hot = isHot(b);
    tag(ctx, b.x, b.y, b.w, b.h, hot ? 'lit' : (b.tone ?? 'dark'));
    const light = b.tone === 'light' && !hot;
    text(ctx, b.label ?? '', b.x + b.w / 2, b.y + b.h / 2 + 11, { size: 32, weight: 800, align: 'center', color: light ? INK.black : INK.paper, shadow: !light, maxWidth: b.w - 16 });
  }
}

export function drawBattleTall(
  ctx: Ctx,
  screen: BattleScreen,
  host: Host,
  frame: BattleFrame,
  buttons: Button[],
  isHot: (b: Button) => boolean
): void {
  const shown = screen.playback?.shown ?? snapshot(screen.state);
  const { fx } = screen;
  const spots = foeSpots(shown.foes.map(f => f.id));
  const alive = screen.state.heroes.map((_, i) => (shown.heroes[i].hp > 0 ? 1 : 0)).join('');
  const { s: zoom, cx } = frame.stage;
  const key = `battle-tall:${screen.region}:${alive}:${shown.foes.map(f => f.id).join()}:${zoom.toFixed(3)}:${Math.round(cx)}`;
  // What of the scene's own width this page shows.
  const span = [cx - 400 / zoom + 4, cx + 400 / zoom - 4] as const;
  ctx.save();
  ctx.translate(Math.round(fx.shake.x), Math.round(fx.shake.y));
  still(ctx, key, g => drawPage(g, screen, shown, spots, frame), frame.height);
  onStage(ctx, frame, () => {
    drawStage(ctx, screen, host, shown, spots);
    shown.foes.forEach((foe, i) => {
      const at = spots[i];
      drawFoeHud(ctx, screen, foe, at, foe.uid === screen.state.target, shown.foes.length, true, span);
      if (screen.playback) return;
      // Four in a row stand too close for their signs to share one line.
      if (ENEMIES[foe.id].boss) drawIntentTag(ctx, screen.state, foe, at.x - 166, 92, true, span);
      else drawIntentTag(ctx, screen.state, foe, at.x, shown.foes.length > 3 && i % 2 ? 66 : 6, true, span);
    });
    drawRule(ctx, shown, screen.state.brush, host.clock, span[0] + 4);
  });
  drawStreaks(ctx, screen);
  drawBoard(ctx, screen, host, shown);
  drawGuide(ctx, screen, host);
  drawPath(ctx, screen, host);
  drawCursor(ctx, screen, host);
  screen.state.heroes.forEach((_, i) => {
    const b = buttons.find(x => x.id === `skill:${i}`);
    drawCard(ctx, screen, host, shown, i, frame.party[i], Boolean(b && !b.disabled && isHot(b)));
  });
  drawReadout(ctx, screen, host, frame.readout, buttons.some(b => b.id === 'brush'));
  drawWin(ctx, screen);
  drawImpacts(ctx, screen, 1.35);
  ctx.restore();

  if (screen.outcome === 'loss') {
    drawDefeat(ctx, screen, host, frame, buttons, isHot);
    return;
  }
  buttonFaces(ctx, buttons, isHot);

  if (fx.banner) {
    const y = frame.stage.y + 96 * frame.stage.s;
    ctx.globalAlpha = Math.min(1, fx.banner.life * 3);
    ctx.fillStyle = 'rgba(10,8,16,0.92)';
    ctx.fillRect(12, y, 776, 72);
    tag(ctx, 12, y, 776, 72, 'lit');
    text(ctx, fx.banner.text, 400, y + 46, { size: 30, weight: 800, align: 'center', color: INK.lampHot, maxWidth: 750 });
    ctx.globalAlpha = 1;
  }
}
