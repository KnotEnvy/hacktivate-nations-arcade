// The menus and endings for an upright phone. The canvas is 800 wide and 800 to
// 1200 tall and shows at about half size, so words start at 28 units and buttons
// at about 90. Same buttons and ids as the wide screens: only the places differ.

import { VIEW_W } from '../../core/constants';
import { displayFont, monoFont, sansFont } from '@/games/shared/hud/canvasUi';
import { getPlayerSettings } from '@/lib/playerSettings';
import { STAGE_ORDER, STAGES } from '../../content';
import { clock, PAR, rushOpen, stageOpen } from '../../meta/run';
import { DIFFICULTIES, RUNNERS } from '../../meta/runners';
import { MEDAL, UPGRADES } from '../../meta/save';
import { nextCost } from '../../meta/workshop';
import { backdropFor } from '../../render/backgrounds';
import { layoutFor } from '../../render/layout';
import { ALLY, AMBER, BONE, FOE, INK, SODIUM } from '../../render/palette';
import { drawGun } from '../../render/runner';
import { gear } from '../../render/shots';
import { BOSSES } from '../../sim/bosses';
import type { DifficultyId, RunnerId, StageId } from '../../sim/types';
import { WEAPON_IDS, WEAPONS } from '../../sim/weapons';
import type { Item, Screen } from '../menu';
import type { UiModel } from '../model';
import { portrait, stageView } from '../portraits';
import { button, frame, heading, lock, MUTED, panel, scrapCount, wrap } from '../widgets';
import { hasNext, whatNext } from './results';
import { medal, MEDALS } from './stages';
import { wordmark } from './title';
import { describe } from './workshop';

type Ctx = CanvasRenderingContext2D;

/** 0 on the shortest upright canvas, 1 on a full-height phone. */
const roomy = (h: number): number => Math.max(0, Math.min(1, (h - 800) / 360));
const mix = (a: number, b: number, k: number): number => Math.round(a + (b - a) * k);

/** A stage's sky filling the whole canvas, dimmed for menus to sit on. */
function sky(ctx: Ctx, stage: StageId, h: number, drift: number, dim: number): void {
  backdropFor(stage).draw(ctx, drift * 30, 0, drift, 0, layoutFor(h));
  if (dim <= 0) return;
  ctx.fillStyle = `rgba(10,5,6,${dim})`;
  ctx.fillRect(0, 0, VIEW_W, h);
}

/** Draws at a larger size, anchored on a point. */
function enlarged(ctx: Ctx, x: number, y: number, by: number, draw: () => void): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(by, by);
  draw();
  ctx.restore();
}

export function tallTitle(m: UiModel, h: number): Screen {
  const rush = rushOpen(m.save);
  const beaten = STAGE_ORDER.filter(id => m.save.cleared.includes(id)).length;
  const k = roomy(h);
  const bh = mix(104, 128, k);
  const gap = 14;
  const first = h - 20 - bh * 4 - gap * 3;
  const deck = first - 30;
  const row = (i: number) => first + i * (bh + gap);
  const opts = { tall: true } as const;
  return {
    first: 'mode:campaign',
    items: [
      button('mode:campaign', 40, row(0), 720, bh, 'RUN THE LINE', {
        ...opts,
        size: 38,
        sub: beaten === 0 ? '4 stages, 8 bosses' : `${beaten} of 4 cleared`,
      }),
      button('mode:score', 40, row(1), 720, bh, 'SCORE ATTACK', {
        ...opts,
        sub: beaten === 0 ? 'Clear a stage first' : 'One life, on the clock',
        disabled: beaten === 0,
        locked: beaten === 0,
      }),
      button('mode:rush', 40, row(2), 720, bh, 'BOSS RUSH', {
        ...opts,
        sub: rush ? 'All 8, back to back' : 'Clear all 4 first',
        disabled: !rush,
        locked: !rush,
      }),
      button('workshop', 40, row(3), 720, bh, 'WORKSHOP', { ...opts, sub: 'Plates and guns' }),
    ],
    paint(ctx) {
      sky(ctx, 'yard', h, m.time, 0);
      // The flatbed the pair are riding.
      ctx.fillStyle = INK;
      ctx.fillRect(0, deck, VIEW_W, h - deck);
      ctx.fillStyle = SODIUM;
      ctx.fillRect(0, deck, VIEW_W, 3);
      const size = Math.max(1.9, Math.min(4.2, (deck - mix(178, 250, k)) / 58));
      portrait(ctx, 'holt', 270, deck, size, m.time, { weapon: 'scatter' });
      portrait(ctx, 'juno', 510, deck, size, m.time + 0.4);

      enlarged(ctx, 400, mix(100, 158, k), mix(160, 185, k) / 100, () => {
        ctx.font = displayFont(68, 900);
        wordmark(ctx, -ctx.measureText('RUSTLINE').width / 2, 0);
      });
      const line = mix(122, 196, k);
      ctx.textAlign = 'center';
      ctx.font = sansFont(30, 700);
      ctx.fillStyle = INK;
      ctx.fillRect(140, line, 520, 46);
      ctx.fillStyle = BONE;
      ctx.fillText('Run down the last iron road.', 400, line + 33);

      if (m.save.scrap > 0) {
        enlarged(ctx, VIEW_W - 24, 38, 1.35, () => scrapCount(ctx, 0, 0, m.save.scrap));
      }
    },
  };
}

export function tallStages(m: UiModel, h: number): Screen {
  const score = m.mode === 'score';
  const back = h - 124;
  const top = 104;
  const cardH = Math.floor((back - 62 - top - 14) / 2);
  const items: Item[] = STAGE_ORDER.map((id, i) => {
    const stage = STAGES[id];
    const open = stageOpen(m.save, m.mode, id);
    const item: Item = {
      id: `stage:${id}`,
      x: 20 + (i % 2) * 387,
      y: top + Math.floor(i / 2) * (cardH + 14),
      w: 373,
      h: cardH,
      disabled: !open,
      draw(ctx, focused) {
        frame(ctx, item, focused);
        const { x, y, w } = item;
        const picture = cardH - 174;
        stageView(ctx, id, x + 8, y + 8, w - 16, picture, focused ? m.time : 0);
        const text = y + picture + 8;
        ctx.textAlign = 'left';
        ctx.font = monoFont(28, 800);
        ctx.fillStyle = MUTED;
        ctx.fillText(`STAGE ${i + 1}`, x + 14, text + 32);
        ctx.font = displayFont(30);
        ctx.fillStyle = BONE;
        wrap(ctx, stage.name.toUpperCase(), x + 14, text + 68, w - 24, 34);
        if (!open) {
          ctx.fillStyle = 'rgba(12,7,8,0.66)';
          ctx.fillRect(x + 8, y + 8, w - 16, picture);
          enlarged(ctx, x + w / 2, y + 8 + picture / 2, 2.4, () => lock(ctx, 0, 0, BONE));
          ctx.textAlign = 'left';
          ctx.font = sansFont(28, 700);
          ctx.fillStyle = MUTED;
          ctx.fillText(score ? 'Clear it first' : `Clear stage ${i} first`, x + 14, y + cardH - 18, w - 24);
          return;
        }
        // Who waits at the end of it, on the foot of the picture.
        ctx.fillStyle = 'rgba(12,7,8,0.74)';
        ctx.fillRect(x + 8, y + 8 + picture - 40, w - 16, 40);
        ctx.textAlign = 'center';
        ctx.font = sansFont(28, 700);
        ctx.fillStyle = BONE;
        ctx.fillText(BOSSES[stage.arenas[stage.arenas.length - 1].boss].name, x + w / 2, y + picture - 2, w - 24);
        const bits = m.save.medals[id] ?? 0;
        MEDALS.forEach(([bit, letter], n) =>
          enlarged(ctx, x + 36 + n * 52, y + cardH - 30, 1.25, () => medal(ctx, 0, 0, letter, (bits & bit) !== 0))
        );
        ctx.textAlign = 'right';
        ctx.font = monoFont(28, 700);
        ctx.fillStyle = MUTED;
        const best = m.save.bestScore[id];
        ctx.fillText(score && best ? `${best}` : clock(PAR[id]), x + w - 12, y + cardH - 20);
      },
    };
    return item;
  });
  items.push(button('back', 20, back, 760, 104, 'BACK', { tall: true, center: true }));
  const open = STAGE_ORDER.filter(id => stageOpen(m.save, m.mode, id));
  const fresh = open.find(id => !m.save.cleared.includes(id));
  return {
    items,
    first: `stage:${score ? (open[0] ?? 'yard') : (fresh ?? 'yard')}`,
    back: 'back',
    paint(ctx) {
      sky(ctx, 'yard', h, 0, 0.62);
      heading(ctx, score ? 'SCORE ATTACK' : 'CHOOSE A STAGE', 66, 46);
      ctx.textAlign = 'center';
      ctx.font = sansFont(28, 700);
      ctx.fillStyle = BONE;
      ctx.fillText('T fast    U no deaths    B all tags', VIEW_W / 2, back - 20);
    },
  };
}

function runnerCard(m: UiModel, id: RunnerId, x: number, y: number, h: number): Item {
  const def = RUNNERS[id];
  const chosen = m.save.runner === id;
  /** Room enough to stand the runner over the words; else side by side. */
  const stacked = h >= 290;
  const item: Item = {
    id: `runner:${id}`,
    x,
    y,
    w: 373,
    h,
    draw(ctx, focused) {
      frame(ctx, item, focused);
      const { w } = item;
      const lamp = stacked ? h - 196 : h - 16;
      const lampW = stacked ? w - 16 : 128;
      ctx.fillStyle = chosen ? '#5a2a18' : '#2b1614';
      ctx.fillRect(x + 8, y + 8, lampW, lamp);
      // The runner stays under its own lamp, never over the words.
      const tallest = stacked ? 3.6 : 1.7;
      const size = Math.max(1.4, Math.min(tallest, lamp / 70)) * (id === 'holt' ? 0.92 : 1);
      ctx.save();
      ctx.beginPath();
      ctx.rect(x + 8, y + 8, lampW, lamp);
      ctx.clip();
      portrait(ctx, id, x + 8 + lampW / 2 - 10, y + 6 + lamp, size, chosen ? m.time : 0, {
        weapon: m.save.secondary ?? 'rivet',
        running: chosen,
      });
      ctx.restore();
      ctx.fillStyle = SODIUM;
      ctx.fillRect(x + 8, y + 6 + lamp, lampW, 3);
      const tx = stacked ? x + 18 : x + 146;
      const tw = stacked ? w - 30 : w - 154;
      const ty = stacked ? y + lamp + 40 : y + 36;
      const gap = stacked ? 34 : 31;
      ctx.textAlign = 'left';
      ctx.font = displayFont(28);
      ctx.fillStyle = BONE;
      ctx.fillText(def.name.toUpperCase(), tx, ty, tw);
      ctx.font = sansFont(28, 600);
      def.perks.forEach((perk, n) => {
        const at = ty + gap + 4 + n * gap;
        ctx.fillRect(tx, at - 13, 8, 8);
        ctx.fillText(perk, tx + 18, at, tw - 18);
      });
      if (!chosen) return;
      ctx.fillStyle = ALLY;
      ctx.fillRect(stacked ? x + 8 : tx, y + h - 40, stacked ? w - 16 : tw, 32);
      ctx.textAlign = 'center';
      ctx.font = monoFont(28, 800);
      ctx.fillStyle = INK;
      ctx.fillText('RIDING', stacked ? x + w / 2 : tx + tw / 2, y + h - 14);
    },
  };
  return item;
}

export function tallBrief(m: UiModel, h: number): Screen {
  const rush = m.mode === 'rush';
  const k = roomy(h);
  const bh = mix(92, 108, k);
  const lastRow = h - bh - 12;
  const goRow = lastRow - (bh + 8) - 10;
  const words = goRow - 74;
  const assistRow = words - bh - 4;
  const blurb = assistRow - 14;
  const diffRow = assistRow - 44 - bh;
  const cardTop = 82;
  const cardH = diffRow - 14 - cardTop;
  const opts = { tall: true, size: 28 } as const;
  const items: Item[] = [runnerCard(m, 'juno', 20, cardTop, cardH), runnerCard(m, 'holt', 407, cardTop, cardH)];
  (Object.keys(DIFFICULTIES) as DifficultyId[]).forEach((id, i) => {
    items.push(
      button(`diff:${id}`, 20 + i * 257, diffRow, 246, bh, DIFFICULTIES[id].name.toUpperCase(), {
        ...opts,
        size: 26,
        checked: m.save.difficulty === id,
      })
    );
  });
  items.push(
    button('assist:auto', 20, assistRow, 373, bh, 'Auto-fire', { ...opts, checked: m.autoFire }),
    button('assist:plates', 407, assistRow, 373, bh, 'Extra plates', { ...opts, checked: m.save.extraHealth }),
    button('go', 20, goRow, 760, bh + 8, rush ? 'START' : 'ROLL OUT', { tall: true, center: true, size: 42 }),
    button('back', 20, lastRow, 373, bh, 'BACK', { ...opts, center: true }),
    button('workshop', 407, lastRow, 373, bh, 'WORKSHOP', { ...opts, center: true })
  );
  return {
    items,
    first: 'go',
    back: 'back',
    paint(ctx) {
      sky(ctx, m.stage, h, 0, 0.64);
      heading(ctx, rush ? 'BOSS RUSH' : STAGES[m.stage].name.toUpperCase(), 52, 40);
      ctx.textAlign = 'center';
      ctx.font = sansFont(28, 700);
      ctx.fillStyle = MUTED;
      ctx.fillText(DIFFICULTIES[m.save.difficulty].blurb, VIEW_W / 2, blurb, VIEW_W - 30);
      ctx.fillStyle = BONE;
      const carry = m.save.secondary ? ` + ${WEAPONS[m.save.secondary].name}` : '';
      ctx.fillText(`Weapons: Rivet Rifle${carry}`, VIEW_W / 2, words + 28, VIEW_W - 30);
      ctx.fillStyle = AMBER;
      ctx.fillText('Scrap banks at checkpoints.', VIEW_W / 2, words + 62);
    },
  };
}

function priceTag(ctx: Ctx, x: number, y: number, cost: number, affordable: boolean): void {
  const ink = affordable ? AMBER : '#b9a096';
  ctx.textAlign = 'right';
  ctx.font = monoFont(28, 800);
  ctx.fillStyle = ink;
  ctx.fillText(String(cost), x, y);
  gear(ctx, x - ctx.measureText(String(cost)).width - 18, y - 10, 11, 0, ink);
}

function upgradeCards(m: UiModel, top: number, h: number): Item[] {
  const cardH = Math.min(262, Math.floor((h - 24) / 3));
  return UPGRADES.map((u, i) => {
    const level = m.save.upgrades[u.id];
    const cost = nextCost(m.save, u.id);
    const item: Item = {
      id: `up:${u.id}`,
      x: 20 + (i % 2) * 387,
      y: top + Math.floor(i / 2) * (cardH + 12),
      w: 373,
      h: cardH,
      disabled: cost === null || cost > m.save.scrap,
      draw(ctx, focused) {
        frame(ctx, item, focused);
        const { x, y, w } = item;
        ctx.textAlign = 'left';
        ctx.font = displayFont(28);
        ctx.fillStyle = BONE;
        ctx.fillText(u.name.toUpperCase(), x + 18, y + 48, w - 30);
        if (cardH >= 180) {
          ctx.font = sansFont(28, 600);
          ctx.fillStyle = MUTED;
          wrap(ctx, u.blurb, x + 18, y + 90, w - 30, 34);
        }
        u.costs.forEach((_, n) => {
          const px = x + 18 + n * 36;
          ctx.fillStyle = n < level ? ALLY : INK;
          ctx.fillRect(px, y + cardH - 52, 28, 28);
          ctx.strokeStyle = n < level ? BONE : '#8a5a4c';
          ctx.lineWidth = 2;
          ctx.strokeRect(px, y + cardH - 52, 28, 28);
        });
        if (cost === null) {
          ctx.textAlign = 'right';
          ctx.font = monoFont(28, 800);
          ctx.fillStyle = ALLY;
          ctx.fillText('FITTED', x + w - 18, y + cardH - 28);
        } else {
          priceTag(ctx, x + w - 18, y + cardH - 28, cost, cost <= m.save.scrap);
        }
      },
    };
    return item;
  });
}

function weaponShelf(m: UiModel, top: number, h: number): { items: Item[]; paint: (ctx: Ctx) => void } {
  const rowH = Math.min(140, Math.floor((h - 32) / 5));
  const rowY = (i: number) => top + i * (rowH + 8);
  const items: Item[] = [];
  WEAPON_IDS.forEach((id, i) => {
    if (!m.save.weapons.includes(id)) return;
    const def = WEAPONS[id];
    def.mods.forEach((mod, n) => {
      const owned = m.save.mods.includes(mod.id);
      const fitted = m.save.equipped[id] === mod.id;
      const item: Item = {
        id: `mod:${id}:${mod.id}`,
        x: 204 + n * 196,
        y: rowY(i),
        w: 188,
        h: rowH,
        disabled: !owned && m.save.scrap < mod.cost,
        draw(ctx, focused) {
          frame(ctx, item, focused);
          const { x, y, w } = item;
          ctx.textAlign = 'center';
          ctx.font = sansFont(28, 700);
          ctx.fillStyle = owned ? BONE : MUTED;
          ctx.fillText(mod.name, x + w / 2, y + rowH / 2 - 6, w - 14);
          if (fitted) {
            ctx.fillStyle = ALLY;
            ctx.fillRect(x + w / 2 - 36, y + rowH / 2 + 5, 72, 34);
            ctx.font = monoFont(28, 800);
            ctx.fillStyle = INK;
            ctx.fillText('ON', x + w / 2, y + rowH / 2 + 32);
          } else if (!owned) {
            priceTag(ctx, x + w / 2 + 34, y + rowH / 2 + 32, mod.cost, m.save.scrap >= mod.cost);
          } else {
            ctx.font = monoFont(28, 800);
            ctx.fillStyle = MUTED;
            ctx.fillText('OWNED', x + w / 2, y + rowH / 2 + 32);
          }
        },
      };
      items.push(item);
    });
    if (id !== 'rivet') {
      items.push(
        button(`carry:${id}`, 596, rowY(i), 184, rowH, m.save.secondary === id ? 'CARRIED' : 'CARRY', {
          tall: true,
          size: 28,
          center: true,
        })
      );
    }
  });
  const paint = (ctx: Ctx) => {
    WEAPON_IDS.forEach((id, i) => {
      const found = m.save.weapons.includes(id);
      const y = rowY(i);
      panel(ctx, 20, y, found ? 176 : 760, rowH);
      ctx.textAlign = 'left';
      ctx.font = displayFont(28);
      ctx.fillStyle = found ? BONE : '#b9a096';
      ctx.fillText(WEAPONS[id].short, 34, y + rowH / 2 - 4, 150);
      enlarged(ctx, 44, y + rowH / 2 + 14, 1.7, () =>
        drawGun(ctx, id, found ? ALLY : '#8a5a4c', found ? ALLY : '#8a5a4c', 0)
      );
      if (found) return;
      enlarged(ctx, 260, y + rowH / 2, 1.8, () => lock(ctx, 0, 0));
      ctx.textAlign = 'left';
      ctx.font = sansFont(28, 600);
      ctx.fillStyle = MUTED;
      ctx.fillText('Find one on the line', 296, y + rowH / 2 + 10);
    });
  };
  return { items, paint };
}

export function tallWorkshop(m: UiModel, h: number): Screen {
  const tab = m.tab ?? 'plates';
  const top = 188;
  const captionH = 104;
  const room = h - captionH - 18 - top;
  const shelf = tab === 'guns' ? weaponShelf(m, top, room) : null;
  const tabButton = (id: 'plates' | 'guns', x: number, label: string): Item => {
    const item = button(`tab:${id}`, x, 80, 284, 96, label, { tall: true, center: true, size: 30 });
    const draw = item.draw;
    item.draw = (ctx, focused) => {
      draw(ctx, focused);
      if (tab !== id) return;
      ctx.fillStyle = ALLY;
      ctx.fillRect(item.x + 20, item.y + item.h - 14, item.w - 40, 6);
    };
    return item;
  };
  return {
    items: [
      button('back', 20, 80, 172, 96, 'BACK', { tall: true, center: true, size: 28 }),
      tabButton('plates', 204, 'PLATES'),
      tabButton('guns', 496, 'GUNS'),
      ...(shelf ? shelf.items : upgradeCards(m, top, room)),
    ],
    first: `tab:${tab}`,
    back: 'back',
    paint(ctx) {
      sky(ctx, 'foundry', h, 0, 0.66);
      heading(ctx, 'WORKSHOP', 50, 40);
      enlarged(ctx, VIEW_W - 20, 52, 1.25, () => scrapCount(ctx, 0, 0, m.save.scrap));
      shelf?.paint(ctx);
    },
  };
}

/** What the focused thing does, across the foot of the upright workshop. */
export function tallCaption(ctx: Ctx, focusId: string | undefined, h: number): void {
  const text = describe(focusId) || 'Tap a fitting to buy it or switch it on.';
  panel(ctx, 20, h - 112, 760, 100);
  ctx.textAlign = 'left';
  ctx.font = sansFont(28, 700);
  ctx.fillStyle = BONE;
  wrap(ctx, text, 40, h - 70, 720, 36);
}

const AWARDS: Array<[number, string, string]> = [
  [MEDAL.swift, 'T', 'Under par'],
  [MEDAL.unbroken, 'U', 'Unbroken'],
  [MEDAL.hoard, 'B', 'All tags'],
];

/** The stage's name slammed on to the top of the sheet, on two lines if long. */
function stamped(ctx: Ctx, title: string, won: boolean, y: number, age: number, size: number): number {
  ctx.textAlign = 'center';
  ctx.font = displayFont(size, 900);
  const words = title.split(' ');
  const lines: string[] = [''];
  for (const word of words) {
    const at = lines.length - 1;
    const next = lines[at] ? `${lines[at]} ${word}` : word;
    if (lines[at] && ctx.measureText(next).width > VIEW_W - 60) lines.push(word);
    else lines[at] = next;
  }
  const swell = getPlayerSettings().reducedMotion ? 1 : 1 + Math.max(0, 1 - age / 0.22) * 0.5;
  lines.forEach((line, i) => {
    ctx.save();
    ctx.translate(VIEW_W / 2, y + i * (size + 10));
    ctx.scale(swell, swell);
    ctx.lineJoin = 'round';
    ctx.lineWidth = 10;
    ctx.strokeStyle = INK;
    ctx.strokeText(line, 0, 0);
    ctx.fillStyle = won ? BONE : FOE;
    ctx.fillText(line, 0, 0);
    ctx.restore();
  });
  return y + lines.length * (size + 10);
}

const counted = (value: number, age: number): string => String(Math.round(value * Math.min(1, age / 0.9)));

export function tallResults(m: UiModel, h: number): Screen {
  const run = m.run!;
  const tally = m.tally!;
  const next = hasNext(m);
  const retry = !tally.cleared && run.mode === 'campaign';
  const bh = mix(96, 112, roomy(h));
  const lower = h - bh - 14;
  const upper = lower - bh - 12;
  const primary = next
    ? { id: 'next', label: run.mode === 'rush' ? 'NEXT BOSS' : 'NEXT STAGE' }
    : retry
      ? { id: 'retry', label: 'RETRY STAGE' }
      : null;
  const end = { id: 'end', label: primary ? 'END RUN' : 'FINISH' };
  const rest = [
    ...(run.mode !== 'rush' ? [{ id: 'shop', label: 'WORKSHOP' }] : []),
    ...(primary ? [end] : []),
  ];
  const items: Item[] = [];
  const opts = { tall: true, center: true } as const;
  if (primary) items.push(button(primary.id, 20, upper, 760, bh, primary.label, { ...opts, size: 40 }));
  else items.push(button(end.id, 20, upper, 760, bh, end.label, { ...opts, size: 40 }));
  const w = (760 - (rest.length - 1) * 14) / Math.max(1, rest.length);
  rest.forEach((b, i) => items.push(button(b.id, 20 + i * (w + 14), lower, w, bh, b.label, { ...opts, size: 30 })));

  return {
    items,
    first: items[0].id,
    paint(ctx) {
      sky(ctx, run.stage, h, 0, 0.66);
      const under = stamped(ctx, tally.title, tally.cleared, 72, m.age, 50);
      const medals = run.mode !== 'rush' && tally.cleared;
      const rows = tally.lines.length;
      const room = upper - 92 - (under - 24);
      const fixed = 128 + (medals ? 72 : 0);
      const step = Math.max(36, Math.min(64, (room - fixed) / (rows + 0.4)));
      // The sheet is only as long as what is on it, and sits in the room it has.
      const tallness = Math.min(room, rows * step + fixed + 24);
      const top = under - 24 + Math.max(0, (room - tallness) * 0.4);
      const foot = top + tallness;
      panel(ctx, 20, top, 760, tallness);
      let y = top + Math.min(step, 52);
      tally.lines.forEach((line, i) => {
        if (m.age < 0.15 + i * 0.12) return;
        ctx.textAlign = 'left';
        ctx.font = sansFont(32, 700);
        ctx.fillStyle = MUTED;
        ctx.fillText(line.label, 44, y + i * step);
        ctx.textAlign = 'right';
        ctx.font = monoFont(32, 800);
        ctx.fillStyle = BONE;
        ctx.fillText(line.value, 560, y + i * step);
        if (!line.points) return;
        ctx.fillStyle = ALLY;
        ctx.fillText(`+${line.points}`, 756, y + i * step);
      });
      y += tally.lines.length * step - step + 22;
      ctx.fillStyle = SODIUM;
      ctx.fillRect(44, y, 712, 2);
      y += Math.max(58, step + 16);
      ctx.textAlign = 'left';
      ctx.font = displayFont(30);
      ctx.fillStyle = tally.cleared ? BONE : FOE;
      ctx.fillText('RUN SCORE', 44, y - 18);
      ctx.font = monoFont(28, 800);
      ctx.fillStyle = AMBER;
      ctx.fillText(`SCRAP ${tally.scrap}`, 44, y + 16);
      ctx.textAlign = 'right';
      ctx.font = displayFont(64, 900);
      ctx.fillStyle = BONE;
      ctx.fillText(counted(run.score, m.age), 756, y + 12, 470);
      if (medals) {
        const at = Math.min(foot - 36, y + 78);
        AWARDS.forEach(([bit, letter, label], i) => {
          const x = 62 + i * 244;
          const won = (tally.medals & bit) !== 0;
          // Each medal lands in its turn.
          const landed = m.age - 0.9 - i * 0.18;
          if (landed < 0) return;
          const drop = getPlayerSettings().reducedMotion ? 0 : Math.max(0, 0.2 - landed) * 3;
          enlarged(ctx, x, at, 1.35 + drop, () => medal(ctx, 0, 0, letter, won));
          ctx.textAlign = 'left';
          ctx.font = sansFont(28, 700);
          ctx.fillStyle = won ? BONE : '#b9a096';
          ctx.fillText(label, x + 34, at + 10, 180);
        });
      }
      ctx.textAlign = 'left';
      ctx.font = sansFont(28, 600);
      ctx.fillStyle = BONE;
      wrap(ctx, whatNext(m), 34, upper - 54, 740, 36);
    },
  };
}

/**
 * What an upright phone shows once the run is over. The shell's summary shrinks
 * the picture to about a quarter, so only the big facts, and in big letters.
 */
export function tallFinal(ctx: Ctx, m: UiModel, h: number): void {
  const run = m.run!;
  const tally = m.tally!;
  sky(ctx, run.stage, h, 0, 0.7);
  const under = stamped(ctx, tally.title, tally.cleared, 100, 9, 58);
  let y = under + (h - under) * 0.2;
  ctx.textAlign = 'center';
  ctx.font = sansFont(44, 700);
  ctx.fillStyle = MUTED;
  ctx.fillText('RUN SCORE', 400, y);
  y += 120;
  ctx.font = displayFont(116, 900);
  ctx.fillStyle = BONE;
  ctx.fillText(String(run.score), 400, y, 740);
  y += 60;
  ctx.fillStyle = SODIUM;
  ctx.fillRect(100, y, 600, 4);
  const facts = tally.lines.filter(line => line.label === 'Time' || line.label === 'Foes downed' || line.label === 'Best chain');
  const step = Math.min(82, (h - y - 40) / Math.max(1, facts.length));
  facts.forEach((line, i) => {
    const at = y + (i + 1) * step;
    ctx.textAlign = 'left';
    ctx.font = sansFont(44, 700);
    ctx.fillStyle = MUTED;
    ctx.fillText(line.label, 100, at);
    ctx.textAlign = 'right';
    ctx.font = monoFont(44, 800);
    ctx.fillStyle = BONE;
    ctx.fillText(line.value, 700, at);
  });
}
