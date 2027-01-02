// The map table, the blueprint drawer and the rules on an upright phone: laid
// out for the tall canvas, with what is pressed most at the foot.

import { BLUEPRINTS } from '../content/blueprints';
import { ENEMIES } from '../content/enemies';
import { MAPS } from '../content/maps';
import { TURNED } from '../render/grid';
import { C, box, frame, icon, star, text, wrap } from '../render/kit';
import { bestStars, freeStars, totalStars } from '../sim/save';
import type { Difficulty } from '../sim/types';
import { DIFFICULTIES } from '../sim/world';
import { panel } from './common';
import { blueprintArt, miniMap, stars, type TableEnv } from './table';
import { button, type Widget } from './widgets';

const GAP = 8;

const clamp = (v: number, low: number, high: number) =>
  Math.max(low, Math.min(high, v));

const passive = (
  id: string,
  x: number,
  y: number,
  w: number,
  h: number,
  draw: Widget['draw']
): Widget => ({ id, x, y, w, h, draw });

/** The header's two buttons: the rules and the blueprint drawer. */
function header(env: TableEnv): Widget[] {
  const { campaign } = env;
  const free = freeStars(campaign.save);
  const shop = button('shop', 424, 8, 258, 110, {
    press: env.openShop,
    info: {
      title: 'Blueprint drawer',
      lines: ['Spend stars on new tower finishes, crests and tools.'],
    },
  });
  const face = shop.draw;
  shop.draw = (ctx, hot) => {
    face(ctx, hot);
    text(ctx, 'Blueprints', 553, 45, { size: 36, align: 'center' });
    star(ctx, 530, 87, 16, C.brass, C.ink);
    text(ctx, `${free}`, 555, 88, { size: 34, weight: 800 });
  };
  return [
    passive('title', 0, 0, 420, 122, ctx => {
      text(ctx, 'Block Defense', 14, 46, {
        size: 56,
        weight: 800,
        face: 'display',
        shadow: true,
        max: 400,
      });
      star(ctx, 34, 96, 15, C.brass, C.ink);
      text(ctx, `${totalStars(campaign.save)} / 90 stars`, 58, 97, {
        size: 30,
        weight: 800,
      });
    }),
    shop,
    button('help', 690, 8, 102, 110, {
      icon: 'help',
      size: 48,
      press: env.help,
    }),
  ];
}

/** Ten sheets in two columns, each with the ground as it will be played. */
function cards(env: TableEnv, top: number, h: number): Widget[] {
  const { campaign, state } = env;
  return MAPS.map((map, sheet) => {
    const x = 8 + (sheet % 2) * 396;
    const y = top + Math.floor(sheet / 2) * (h + GAP);
    const w = 388;
    const open = campaign.isOpen(sheet);
    const square = Math.floor((h - 12) / 14);
    return {
      id: `sheet${sheet}`,
      x,
      y,
      w,
      h,
      off: !open,
      press: () => env.choose(sheet),
      draw(ctx, hot) {
        const chosen = state.sheet === sheet;
        box(ctx, x + 3, y + 4, w, h, 11, 'rgba(0,0,0,0.35)');
        box(ctx, x, y, w, h, 11, chosen ? '#7a5537' : hot ? '#5c4230' : C.panel);
        if (chosen) frame(ctx, x + 2, y + 2, w - 4, h - 4, 10, C.brass, 4);
        ctx.globalAlpha = open ? 1 : 0.35;
        miniMap(
          ctx,
          sheet,
          x + 10,
          y + (h - square * 14) / 2,
          square,
          TURNED
        );
        ctx.globalAlpha = 1;
        const left = x + 22 + square * 11;
        const room = x + w - left - 8;
        const lines = wrap(ctx, `${sheet + 1}. ${map.name}`, room, 32, 700);
        lines.slice(0, 2).forEach((line, i) =>
          text(ctx, line, left, y + (lines.length > 1 ? 24 : 38) + i * 34, {
            size: 32,
            color: open ? C.cream : C.creamDim,
            max: room,
          })
        );
        const foot = y + h - 28;
        if (!open) {
          icon(ctx, 'lock', left + 18, foot - 4, 20, C.creamDim);
          return;
        }
        stars(ctx, left + 52, foot, 16, bestStars(campaign.save, map.id));
        if (campaign.savedSheet() === sheet) {
          box(ctx, x + w - 108, y + h - 44, 100, 36, 8, C.brass);
          text(ctx, 'Saved', x + w - 58, y + h - 25, {
            size: 28,
            weight: 800,
            color: C.ink,
            align: 'center',
          });
        }
      },
    };
  });
}

/** The chosen sheet: what it does, who is new on it, how hard, and go. */
function detail(env: TableEnv, top: number, height: number): Widget[] {
  const { campaign, state, art } = env;
  const sheet = state.sheet;
  const map = MAPS[sheet];
  const open = campaign.isOpen(sheet);
  const saved = campaign.savedSheet();
  const row = campaign.save.stars[map.id] ?? [0, 0, 0];
  const foot = height - 8;
  const startY = foot - 126;
  const diffY = startY - 104 - GAP;
  const newY = diffY - 100 - GAP;
  const widgets: Widget[] = [
    passive('detail', 8, top, 784, foot - top, ctx => {
      panel(ctx, 4, top, 792, foot - top + 4, 14);
      text(ctx, map.name, 22, top + 36, {
        size: 46,
        weight: 800,
        face: 'display',
        max: 480,
      });
      text(
        ctx,
        open ? `${map.waves.length} waves` : 'Locked',
        778,
        top + 36,
        { size: 30, color: C.creamDim, align: 'right' }
      );
      const lines = wrap(ctx, map.note, 750, 32, 600).slice(
        0,
        Math.max(1, Math.floor((newY - top - 70) / 38))
      );
      lines.forEach((line, i) =>
        text(ctx, line, 22, top + 86 + i * 38, { size: 32, weight: 600 })
      );
      // Whatever room is left shows the ground itself, turned as it is played.
      const from = top + 70 + lines.length * 38;
      const square = Math.min(22, Math.floor((newY - from - 12) / 14));
      if (square >= 8) {
        miniMap(
          ctx,
          sheet,
          400 - (square * 11) / 2,
          from + (newY - from - square * 14) / 2,
          square,
          TURNED
        );
      }
      text(ctx, 'New here', 22, newY + 50, {
        size: 32,
        weight: 800,
        color: C.brass,
      });
    }),
  ];
  map.newcomers.slice(0, 4).forEach((kind, i) => {
    const x = 196 + i * 116;
    widgets.push({
      id: `new-${kind}`,
      x,
      y: newY,
      w: 108,
      h: 100,
      press: () => undefined,
      info: {
        title: ENEMIES[kind].name,
        lines: [ENEMIES[kind].trait, `Beat with: ${ENEMIES[kind].counter}`],
      },
      draw(ctx, hot) {
        box(ctx, x, newY, 108, 100, 11, hot ? '#5c4230' : '#2f1e12');
        art.toys.portrait(ctx, kind, x + 54, newY + 46, 29, env.time);
      },
    });
  });
  DIFFICULTIES.forEach((d, i) => {
    const x = 14 + i * 260;
    widgets.push({
      id: `diff${i}`,
      x,
      y: diffY,
      w: 252,
      h: 104,
      press: () => env.setDifficulty(i as Difficulty),
      draw(ctx, hot) {
        const chosen = state.difficulty === i;
        box(
          ctx,
          x,
          diffY,
          252,
          104,
          11,
          chosen ? '#7a5537' : hot ? '#5c4230' : '#2f1e12'
        );
        if (chosen) frame(ctx, x + 2, diffY + 2, 248, 100, 10, C.brass, 4);
        text(ctx, d.name, x + 126, diffY + 34, {
          size: 34,
          weight: 800,
          align: 'center',
          max: 240,
        });
        stars(ctx, x + 126, diffY + 76, 15, row[i]);
      },
    });
  });
  if (!open) {
    widgets.push(
      passive('locked', 14, startY, 772, 118, ctx => {
        box(ctx, 14, startY, 772, 118, 11, '#2f1e12');
        icon(ctx, 'lock', 190, startY + 58, 22, C.creamDim);
        text(ctx, `Win sheet ${sheet} to open`, 430, startY + 60, {
          size: 36,
          weight: 800,
          color: C.creamDim,
          align: 'center',
        });
      })
    );
    return widgets;
  }
  const carry = saved === sheet;
  const endless = !carry && campaign.isWon(sheet);
  const main = carry || endless ? 504 : 772;
  const side = { x: 14 + main + GAP, w: 772 - main - GAP };
  if (carry) {
    widgets.push(
      button('resume', 14, startY, main, 118, {
        icon: 'play',
        label: 'Carry on',
        size: 48,
        tone: 'go',
        press: env.resume,
      }),
      button('start', side.x, startY, side.w, 118, {
        label: state.confirmScrap ? 'Press again' : 'Start over',
        size: 32,
        tone: state.confirmScrap ? 'danger' : 'quiet',
        press: () => env.start(false),
      })
    );
    return widgets;
  }
  widgets.push(
    button('start', 14, startY, main, 118, {
      icon: 'play',
      label: state.confirmScrap ? 'Scrap it?' : 'Start',
      size: 48,
      tone: state.confirmScrap ? 'danger' : 'go',
      sub: state.confirmScrap ? `Sheet ${saved + 1} is saved` : undefined,
      subColor: C.cream,
      subSize: 28,
      press: () => env.start(false),
    })
  );
  if (endless) {
    widgets.push(
      button('endless', side.x, startY, side.w, 118, {
        label: 'Endless',
        size: 34,
        tone: 'quiet',
        press: () => env.start(true),
        info: {
          title: 'Endless',
          lines: [
            'The waves never stop.',
            `Best: ${Math.max(...(campaign.save.endless[map.id] ?? [0]))} past the last.`,
          ],
        },
      })
    );
  }
  return widgets;
}

export function tallTable(env: TableEnv, height: number): Widget[] {
  const top = 128;
  const below = 536;
  const h = clamp(Math.floor((height - top - below - GAP * 5) / 5), 104, 158);
  const panelTop = top + (h + GAP) * 5;
  return [
    ...header(env),
    ...cards(env, top, h),
    ...detail(env, panelTop, height),
  ];
}

export function tallShop(env: TableEnv, height: number): Widget[] {
  const { campaign, state } = env;
  const owned = campaign.save.blueprints;
  const free = freeStars(campaign.save);
  const top = 104;
  const h = clamp(Math.floor((height - top - 390 - GAP * 5) / 5), 116, 162);
  const widgets: Widget[] = [
    passive('title', 0, 0, 800, 96, ctx => {
      text(ctx, 'Blueprints', 14, 52, {
        size: 56,
        weight: 800,
        face: 'display',
        shadow: true,
      });
      star(ctx, 520, 50, 20, C.brass, C.ink);
      text(ctx, `${free} to spend`, 548, 52, { size: 34, weight: 800 });
    }),
  ];
  BLUEPRINTS.forEach((def, i) => {
    const x = 8 + (i % 3) * 264;
    const y = top + Math.floor(i / 3) * (h + GAP);
    const w = 256;
    const has = owned.includes(def.id);
    widgets.push({
      id: `bp-${def.id}`,
      x,
      y,
      w,
      h,
      press: () => env.buy(def.id),
      draw(ctx, hot) {
        const chosen = state.blueprint === def.id;
        box(ctx, x + 3, y + 4, w, h, 11, 'rgba(0,0,0,0.35)');
        box(ctx, x, y, w, h, 11, has ? '#2f5e86' : hot ? '#5c4230' : C.panel);
        if (chosen) frame(ctx, x + 2, y + 2, w - 4, h - 4, 10, C.brass, 4);
        ctx.save();
        ctx.translate(x + 48, y + h * 0.36);
        ctx.scale(1.25, 1.25);
        blueprintArt(env, ctx, i, 0, 0);
        ctx.restore();
        if (has) {
          icon(ctx, 'tick', x + w - 58, y + h * 0.34, 20, C.good);
        } else {
          star(
            ctx,
            x + w - 90,
            y + h * 0.34,
            17,
            free >= def.cost ? C.brass : '#8a7055'
          );
          text(ctx, String(def.cost), x + w - 64, y + h * 0.34 + 1, {
            size: 36,
            weight: 800,
            color: free >= def.cost ? C.brass : C.creamDim,
          });
        }
        text(ctx, def.name, x + w / 2, y + h - 28, {
          size: 30,
          align: 'center',
          max: w - 12,
        });
      },
    });
  });
  const chosen =
    BLUEPRINTS.find(b => b.id === state.blueprint) ?? BLUEPRINTS[0];
  const has = owned.includes(chosen.id);
  const panelTop = top + (h + GAP) * 5 + 4;
  const buttons = height - 130;
  widgets.push(
    passive('detail', 8, panelTop, 784, buttons - panelTop - GAP, ctx => {
      panel(ctx, 8, panelTop, 784, buttons - panelTop - GAP - 4, 14);
      text(ctx, chosen.name, 28, panelTop + 40, {
        size: 44,
        weight: 800,
        face: 'display',
        max: 740,
      });
      const lines = wrap(ctx, chosen.note, 740, 32, 600);
      lines.forEach((line, i) =>
        text(ctx, line, 28, panelTop + 92 + i * 40, { size: 32, weight: 600 })
      );
      // The thing itself, large, where there is room for it.
      const from = panelTop + 80 + lines.length * 40;
      const room = buttons - GAP - from;
      if (room > 110) {
        ctx.save();
        ctx.translate(400, from + room / 2 - 6);
        const k = Math.min(3.2, room / 60);
        ctx.scale(k, k);
        blueprintArt(env, ctx, BLUEPRINTS.indexOf(chosen), 0, 0);
        ctx.restore();
      }
    }),
    button('back', 8, buttons, 256, 120, {
      icon: 'cross',
      label: 'Back',
      size: 40,
      press: env.closeShop,
    }),
    button('buy', 272, buttons, 520, 120, {
      icon: has ? 'tick' : undefined,
      label: has ? 'Yours' : `Buy for ${chosen.cost} stars`,
      size: 40,
      tone: has || free < chosen.cost ? 'quiet' : 'go',
      off: has || free < chosen.cost,
      press: () => env.buy(chosen.id),
    })
  );
  return widgets;
}

/** The rules, over whatever is behind, with one big way out. */
export function tallHelp(height: number, close: () => void): Widget[] {
  const rules = [
    'Toys walk the shortest open way. Make it long.',
    'You may never seal the way completely.',
    'Six blocks in a line fuse into a bastion.',
  ];
  const rows: Array<[string, string]> = [
    ['Lay', 'Drag a block onto the sheet, then tap Lay it'],
    ['Turn', 'Tap Turn, or tap the block again'],
    ['Aside', 'Hold a block, then tap the dashed slot'],
    ['Towers', 'Tap a block you laid'],
    ['Study', 'Hold anything to read about it'],
  ];
  const top = Math.max(16, (height - 1180) / 2);
  return [
    {
      id: 'help-panel',
      x: 0,
      y: 0,
      w: 800,
      h: height,
      draw: ctx => {
        ctx.fillStyle = 'rgba(8,14,30,0.86)';
        ctx.fillRect(0, 0, 800, height);
        panel(ctx, 16, top, 768, 1130, 18);
        text(ctx, 'How to hold the box', 400, top + 60, {
          size: 52,
          weight: 800,
          face: 'display',
          align: 'center',
          max: 720,
        });
        let y = top + 130;
        for (const rule of rules) {
          for (const line of wrap(ctx, rule, 700, 34, 700)) {
            text(ctx, line, 400, y, {
              size: 34,
              align: 'center',
              color: C.brass,
            });
            y += 42;
          }
          y += 14;
        }
        y += 24;
        for (const [name, value] of rows) {
          text(ctx, name, 44, y, { size: 34, weight: 800 });
          const lines = wrap(ctx, value, 540, 32, 600);
          lines.forEach((line, i) =>
            text(ctx, line, 216, y + i * 40, { size: 32, weight: 600 })
          );
          y += lines.length * 40 + 36;
        }
      },
    },
    button('help-close', 140, top + 980, 520, 126, {
      label: 'Got it',
      size: 48,
      tone: 'go',
      press: close,
    }),
  ];
}
