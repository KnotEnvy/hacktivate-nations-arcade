// The map table: ten sheets to choose from, and the blueprint drawer where
// stars are spent. Both are lists of widgets like every other screen.

import { BLUEPRINTS, type BlueprintId } from '../content/blueprints';
import { ENEMIES } from '../content/enemies';
import { MAPS } from '../content/maps';
import type { BoardArt } from '../render/board';
import { crestMark } from '../render/blocks';
import { FLAT, type Grid } from '../render/grid';
import {
  C,
  CELL,
  box,
  cog,
  disc,
  frame,
  icon,
  star,
  text,
  wrap,
} from '../render/kit';
import { cellAt } from '../sim/board';
import type { Campaign } from '../sim/campaign';
import { bestStars, freeStars, totalStars } from '../sim/save';
import type { Difficulty } from '../sim/types';
import { DIFFICULTIES } from '../sim/world';
import { miniPiece, panel } from './common';
import { button, type Widget } from './widgets';

type Ctx = CanvasRenderingContext2D;

export interface TableState {
  sheet: number;
  difficulty: Difficulty;
  /** Set after the first press of a start that would scrap a saved layout. */
  confirmScrap: boolean;
  blueprint: BlueprintId;
}

export interface TableEnv {
  campaign: Campaign;
  state: TableState;
  art: BoardArt;
  time: number;
  choose(sheet: number): void;
  setDifficulty(difficulty: Difficulty): void;
  start(endless: boolean): void;
  resume(): void;
  openShop(): void;
  closeShop(): void;
  buy(id: BlueprintId): void;
  help(): void;
  /** An upright phone: bigger letters and buttons, fewer things. */
  touch: boolean;
}

const passive = (
  id: string,
  x: number,
  y: number,
  w: number,
  h: number,
  draw: Widget['draw']
): Widget => ({ id, x, y, w, h, draw });

const GROUND: Record<string, string> = {
  '#': '#8a5f37',
  m: '#f2e8d8',
  L: '#ffe27a',
  f: '#cfe6ff',
  i: '#5a4a9c',
  b: '#dcb052',
  h: '#dbe9ff',
  '>': '#e8c46a',
  '<': '#e8c46a',
  '^': '#e8c46a',
  v: '#e8c46a',
  x: '#e8cf7a',
  y: '#c9b160',
  '1': '#ff8b63',
  '2': '#ff8b63',
  '3': '#ff8b63',
  K: '#e5443a',
  p: '#d2a56b',
};

/** A thumbnail of a sheet's ground. */
export function miniMap(
  ctx: Ctx,
  sheet: number,
  x: number,
  y: number,
  square: number,
  /** Turned as an upright phone will play it. */
  grid: Grid = FLAT
): void {
  const map = MAPS[sheet];
  const wide = square * grid.cols;
  const high = square * grid.rows;
  ctx.fillStyle = C.paper;
  ctx.fillRect(x, y, wide, high);
  ctx.strokeStyle = C.line;
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let c = 1; c < grid.cols; c++) {
    ctx.moveTo(x + c * square, y);
    ctx.lineTo(x + c * square, y + high);
  }
  for (let r = 1; r < grid.rows; r++) {
    ctx.moveTo(x, y + r * square);
    ctx.lineTo(x + wide, y + r * square);
  }
  ctx.stroke();
  map.layout.forEach((line, r) => {
    for (let c = 0; c < 14; c++) {
      const color = GROUND[line[c]];
      if (!color) continue;
      const cell = cellAt(c, r);
      // The grid answers in sheet pixels; this thumbnail has its own.
      const left = x + ((grid.left(cell) - grid.board.x) / CELL) * square;
      const top = y + ((grid.top(cell) - grid.board.y) / CELL) * square;
      ctx.fillStyle = color;
      if (line[c] === 'h') {
        disc(ctx, left + square / 2, top + square / 2, square * 0.3, color);
      } else {
        ctx.fillRect(left + 0.5, top + 0.5, square - 1, square - 1);
      }
    }
  });
  frame(ctx, x, y, wide, high, 2, C.pencil, 1.5);
}

export function stars(
  ctx: Ctx,
  x: number,
  y: number,
  r: number,
  count: number,
  of = 3
): void {
  for (let i = 0; i < of; i++) {
    star(
      ctx,
      x + (i - (of - 1) / 2) * r * 2.3,
      y,
      r,
      i < count ? C.brass : '#6a4a33',
      C.ink
    );
  }
}

function card(env: TableEnv, sheet: number): Widget {
  const { campaign, state } = env;
  const map = MAPS[sheet];
  const x = 14 + (sheet % 5) * 156;
  const y = 70 + Math.floor(sheet / 5) * 126;
  const open = campaign.isOpen(sheet);
  return {
    id: `sheet${sheet}`,
    x,
    y,
    w: 148,
    h: 118,
    off: !open,
    press: () => env.choose(sheet),
    draw(ctx, hot) {
      const chosen = state.sheet === sheet;
      box(ctx, x + 3, y + 4, 148, 118, 9, 'rgba(0,0,0,0.35)');
      box(
        ctx,
        x,
        y,
        148,
        118,
        9,
        chosen ? '#7a5537' : hot ? '#5c4230' : C.panel
      );
      if (chosen) frame(ctx, x + 1.5, y + 1.5, 145, 115, 8, C.brass, 3);
      ctx.globalAlpha = open ? 1 : 0.35;
      miniMap(ctx, sheet, x + 32, y + 8, 6);
      ctx.globalAlpha = 1;
      text(ctx, `${sheet + 1}. ${map.name}`, x + 74, y + 87, {
        size: 16,
        align: 'center',
        color: open ? C.cream : C.creamDim,
        max: 138,
      });
      if (open) {
        stars(ctx, x + 74, y + 105, 8, bestStars(campaign.save, map.id));
      } else {
        icon(ctx, 'lock', x + 74, y + 41, 16);
      }
      if (campaign.savedSheet() === sheet) {
        box(ctx, x + 4, y + 4, 44, 20, 5, C.brass);
        text(ctx, 'Saved', x + 26, y + 15, {
          size: 13,
          weight: 800,
          color: C.ink,
          align: 'center',
        });
      }
    },
  };
}

function detail(env: TableEnv): Widget[] {
  const { campaign, state, art } = env;
  const sheet = state.sheet;
  const map = MAPS[sheet];
  const open = campaign.isOpen(sheet);
  const saved = campaign.savedSheet();
  const won = campaign.isWon(sheet);
  const row = campaign.save.stars[map.id] ?? [0, 0, 0];
  const widgets: Widget[] = [
    passive('detail', 14, 326, 772, 264, ctx => {
      panel(ctx, 14, 326, 772, 264);
      miniMap(ctx, sheet, 28, 342, 17);
      text(ctx, map.name, 282, 352, {
        size: 28,
        weight: 800,
        face: 'display',
        max: 310,
      });
      wrap(ctx, map.note, 312, 18, 600).forEach((line, i) =>
        text(ctx, line, 282, 384 + i * 23, { size: 18, weight: 600 })
      );
      text(ctx, `${map.waves.length} waves`, 282, 438, {
        size: 18,
        color: C.creamDim,
      });
      if (!open) {
        icon(ctx, 'lock', 296, 560, 12, C.creamDim);
        text(ctx, `Win sheet ${sheet} to open`, 316, 561, {
          size: 18,
          color: C.creamDim,
        });
      }
    }),
  ];
  map.newcomers.slice(0, 4).forEach((kind, i) => {
    const x = 282 + i * 78;
    widgets.push({
      id: `new-${kind}`,
      x,
      y: 456,
      w: 74,
      h: 84,
      press: () => undefined,
      info: {
        title: ENEMIES[kind].name,
        lines: [ENEMIES[kind].trait, `Beat with: ${ENEMIES[kind].counter}`],
      },
      draw(ctx, hot) {
        box(ctx, x, 456, 74, 84, 9, hot ? '#5c4230' : '#2f1e12');
        art.toys.portrait(ctx, kind, x + 37, 486, 19, env.time);
        text(ctx, 'new', x + 37, 525, {
          size: 14,
          align: 'center',
          color: C.brass,
        });
      },
    });
  });
  DIFFICULTIES.forEach((d, i) => {
    const y = 340 + i * 46;
    widgets.push({
      id: `diff${i}`,
      x: 608,
      y,
      w: 164,
      h: 42,
      press: () => env.setDifficulty(i as Difficulty),
      info: {
        title: d.name,
        lines: [
          [
            'Softer toys, a sturdier box, spare cogs.',
            'The game as drawn.',
            'Tougher toys, a fragile box, more points.',
          ][i],
        ],
      },
      draw(ctx, hot) {
        const chosen = state.difficulty === i;
        box(
          ctx,
          608,
          y,
          164,
          42,
          7,
          chosen ? '#7a5537' : hot ? '#5c4230' : '#2f1e12'
        );
        if (chosen) frame(ctx, 609, y + 1, 162, 40, 6, C.brass, 2.5);
        text(ctx, d.name, 618, y + 22, { size: 17, max: 96 });
        stars(ctx, 744, y + 21, 6, row[i]);
      },
    });
  });
  if (open) {
    if (saved === sheet) {
      widgets.push(
        button('resume', 608, 482, 164, 58, {
          icon: 'play',
          label: 'Carry on',
          size: 22,
          tone: 'go',
          press: env.resume,
        }),
        button('start', 608, 544, 164, 40, {
          label: state.confirmScrap ? 'Press again' : 'Start over',
          tone: state.confirmScrap ? 'danger' : 'quiet',
          press: () => env.start(false),
        })
      );
    } else {
      widgets.push(
        button('start', 608, 482, 164, 58, {
          icon: 'play',
          label: state.confirmScrap ? 'Scrap it?' : 'Start',
          size: 24,
          tone: state.confirmScrap ? 'danger' : 'go',
          sub: state.confirmScrap ? `Sheet ${saved + 1} is saved` : undefined,
          subColor: C.cream,
          press: () => env.start(false),
        })
      );
      if (won) {
        widgets.push(
          button('endless', 608, 544, 164, 40, {
            label: 'Endless',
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
    }
  }
  return widgets;
}

export function tableWidgets(env: TableEnv): Widget[] {
  const { campaign } = env;
  if (env.touch) return phoneTable(env);
  return [
    passive('title', 0, 0, 500, 64, ctx => {
      text(ctx, 'Block Defense', 16, 36, {
        size: 38,
        weight: 800,
        face: 'display',
        shadow: true,
      });
      star(ctx, 350, 34, 13, C.brass, C.ink);
      text(ctx, `${totalStars(campaign.save)} / 90`, 370, 36, {
        size: 22,
        weight: 800,
      });
    }),
    button('help', 508, 14, 46, 42, { icon: 'help', press: env.help }),
    shopButton(env, freeStars(campaign.save)),
    ...MAPS.map((_, i) => card(env, i)),
    ...detail(env),
  ];
}

export function blueprintArt(
  env: TableEnv,
  ctx: Ctx,
  index: number,
  x: number,
  y: number
) {
  const def = BLUEPRINTS[index];
  if (def.tower) {
    env.art.towers.portrait(ctx, def.tower, 3, 'b', x, y, 0.95);
  } else if (def.crest) {
    crestMark(ctx, def.crest, x, y, 17);
  } else if (def.id === 'dowel') {
    miniPiece(ctx, 'dowel', 0, 'pine', x, y, 30);
  } else if (def.id === 'drawer') {
    miniPiece(ctx, 'l4', 0, 'plum', x, y, 14);
  } else if (def.id === 'claw') {
    icon(ctx, 'hammer', x, y, 17);
  } else if (def.id === 'chest') {
    icon(ctx, 'heart', x, y, 17, C.bad);
  } else if (def.id === 'overtime') {
    miniPiece(ctx, 'd2', 0, 'moss', x, y, 20);
  } else {
    cog(ctx, x, y, 17);
  }
}

/** The door to the drawer, showing the stars there are to spend in it. */
function shopButton(env: TableEnv, stars: number): Widget {
  const widget = button('shop', 564, 14, 222, 42, {
    press: env.openShop,
    info: {
      title: 'Blueprint drawer',
      lines: ['Spend stars on new tower finishes, crests and tools.'],
    },
  });
  const base = widget.draw;
  widget.draw = (ctx, hot) => {
    base(ctx, hot);
    text(ctx, 'Blueprints', 650, 34, { size: 19, align: 'center' });
    star(ctx, 722, 33, 10, C.brass, C.ink);
    text(ctx, `${stars}`, 737, 34, { size: 19, weight: 800 });
  };
  return widget;
}

export function shopWidgets(env: TableEnv): Widget[] {
  const { campaign, state, touch } = env;
  const owned = campaign.save.blueprints;
  const free = freeStars(campaign.save);
  const step = 106;
  const nameSize = touch ? 20 : 16;
  const widgets: Widget[] = [
    passive('title', 0, 0, 500, 60, ctx => {
      text(ctx, 'Blueprints', 16, 34, {
        size: 36,
        weight: 800,
        face: 'display',
        shadow: true,
      });
      star(ctx, 262, 32, 13, C.brass, C.ink);
      text(ctx, `${free} to spend`, 282, 34, { size: 22, weight: 800 });
    }),
  ];
  BLUEPRINTS.forEach((def, i) => {
    const x = 14 + (i % 5) * 156;
    const y = 66 + Math.floor(i / 5) * step;
    const has = owned.includes(def.id);
    widgets.push({
      id: `bp-${def.id}`,
      x,
      y,
      w: 148,
      h: 98,
      press: () => env.buy(def.id),
      draw(ctx, hot) {
        const chosen = state.blueprint === def.id;
        box(ctx, x + 3, y + 4, 148, 98, 9, 'rgba(0,0,0,0.35)');
        box(ctx, x, y, 148, 98, 9, has ? '#2f5e86' : hot ? '#5c4230' : C.panel);
        if (chosen) frame(ctx, x + 1.5, y + 1.5, 145, 95, 8, C.brass, 3);
        blueprintArt(env, ctx, i, x + 74, y + 31);
        text(ctx, def.name, x + 74, y + 66, {
          size: nameSize,
          align: 'center',
          max: 142,
        });
        if (has) {
          icon(ctx, 'tick', x + 74, y + 85, 8, C.good);
        } else {
          star(ctx, x + 60, y + 85, 8, free >= def.cost ? C.brass : '#8a7055');
          text(ctx, String(def.cost), x + 74, y + 86, {
            size: 17,
            weight: 800,
            color: free >= def.cost ? C.brass : C.creamDim,
          });
        }
      },
    });
  });
  const chosen =
    BLUEPRINTS.find(b => b.id === state.blueprint) ?? BLUEPRINTS[0];
  const has = owned.includes(chosen.id);
  const top = touch ? 386 : 392;
  const tall = touch ? 112 : 130;
  widgets.push(
    passive('detail', 14, top, 772, tall, ctx => {
      panel(ctx, 14, top, 772, tall);
      text(ctx, chosen.name, 34, top + 30, {
        size: 28,
        weight: 800,
        face: 'display',
      });
      wrap(ctx, chosen.note, 520, 21, 600).forEach((line, i) =>
        text(ctx, line, 34, top + (touch ? 62 : 70) + i * 26, {
          size: 21,
          weight: 600,
        })
      );
    }),
    button('buy', 586, top + (touch ? 10 : 36), 180, touch ? 92 : 60, {
      icon: has ? 'tick' : undefined,
      label: has ? 'Yours' : `Buy for ${chosen.cost}`,
      size: 21,
      tone: has || free < chosen.cost ? 'quiet' : 'go',
      off: has || free < chosen.cost,
      press: () => env.buy(chosen.id),
    }),
    button('back', 14, touch ? 504 : 536, 200, touch ? 92 : 52, {
      icon: 'cross',
      label: 'Back',
      size: 21,
      press: env.closeShop,
    })
  );
  return widgets;
}

// ---- The same table for a finger on an upright phone -----------------------

/** A sheet's card: its number and name at a readable size, and its stars. */
function phoneCard(env: TableEnv, sheet: number): Widget {
  const { campaign, state } = env;
  const map = MAPS[sheet];
  const x = 14 + (sheet % 5) * 156;
  const y = 100 + Math.floor(sheet / 5) * 104;
  const open = campaign.isOpen(sheet);
  return {
    id: `sheet${sheet}`,
    x,
    y,
    w: 148,
    h: 98,
    off: !open,
    press: () => env.choose(sheet),
    draw(ctx, hot) {
      const chosen = state.sheet === sheet;
      box(ctx, x + 3, y + 4, 148, 98, 9, 'rgba(0,0,0,0.35)');
      box(
        ctx,
        x,
        y,
        148,
        98,
        9,
        chosen ? '#7a5537' : hot ? '#5c4230' : C.panel
      );
      if (chosen) frame(ctx, x + 1.5, y + 1.5, 145, 95, 8, C.brass, 3);
      const color = open ? C.cream : C.creamDim;
      ctx.font = 'bold 21px sans-serif';
      const lines = wrap(ctx, `${sheet + 1}. ${map.name}`, 136, 21, 700);
      lines.slice(0, 2).forEach((line, i) =>
        text(ctx, line, x + 74, y + (lines.length > 1 ? 21 : 32) + i * 24, {
          size: 21,
          align: 'center',
          color,
          max: 140,
        })
      );
      if (!open) icon(ctx, 'lock', x + 74, y + 76, 13, C.creamDim);
      else if (campaign.savedSheet() === sheet) {
        box(ctx, x + 30, y + 66, 88, 26, 6, C.brass);
        text(ctx, 'Saved', x + 74, y + 80, {
          size: 20,
          weight: 800,
          color: C.ink,
          align: 'center',
        });
      } else stars(ctx, x + 74, y + 78, 11, bestStars(campaign.save, map.id));
    },
  };
}

function phoneDetail(env: TableEnv): Widget[] {
  const { campaign, state, art } = env;
  const sheet = state.sheet;
  const map = MAPS[sheet];
  const open = campaign.isOpen(sheet);
  const saved = campaign.savedSheet();
  const row = campaign.save.stars[map.id] ?? [0, 0, 0];
  const widgets: Widget[] = [
    passive('detail', 8, 308, 784, 290, ctx => {
      panel(ctx, 8, 308, 784, 288);
      miniMap(ctx, sheet, 24, 322, 14);
      text(ctx, map.name, 24, 500, {
        size: 26,
        weight: 800,
        face: 'display',
        max: 196,
      });
      text(
        ctx,
        open ? `${map.waves.length} waves` : `Win sheet ${sheet} first`,
        24,
        532,
        { size: 21, color: C.creamDim, max: 200 }
      );
      wrap(ctx, map.note, 350, 21, 600).forEach((line, i) =>
        text(ctx, line, 236, 336 + i * 26, { size: 21, weight: 600 })
      );
    }),
  ];
  map.newcomers.slice(0, 4).forEach((kind, i) => {
    const x = 232 + i * 94;
    widgets.push({
      id: `new-${kind}`,
      x,
      y: 492,
      w: 92,
      h: 92,
      press: () => undefined,
      info: {
        title: ENEMIES[kind].name,
        lines: [ENEMIES[kind].trait, `Beat with: ${ENEMIES[kind].counter}`],
      },
      draw(ctx, hot) {
        box(ctx, x, 492, 92, 92, 9, hot ? '#5c4230' : '#2f1e12');
        art.toys.portrait(ctx, kind, x + 46, 534, 23, env.time);
      },
    });
  });
  // One difficulty button that steps through the three.
  const d = state.difficulty;
  widgets.push({
    id: 'diff',
    x: 600,
    y: 316,
    w: 182,
    h: 92,
    press: () => env.setDifficulty(((d + 1) % 3) as Difficulty),
    draw(ctx, hot) {
      box(ctx, 600, 316, 182, 92, 9, hot ? '#5c4230' : '#2f1e12');
      frame(ctx, 601, 317, 180, 90, 8, C.brass, 2);
      text(ctx, DIFFICULTIES[d].name, 691, 344, {
        size: 24,
        weight: 800,
        align: 'center',
      });
      stars(ctx, 691, 378, 12, row[d]);
    },
  });
  if (!open) return widgets;
  if (saved === sheet) {
    widgets.push(
      button('resume', 600, 412, 182, 92, {
        icon: 'play',
        label: 'Carry on',
        size: 24,
        tone: 'go',
        press: env.resume,
      }),
      button('start', 600, 506, 182, 92, {
        label: state.confirmScrap ? 'Press again' : 'Start over',
        size: 22,
        tone: state.confirmScrap ? 'danger' : 'quiet',
        press: () => env.start(false),
      })
    );
  } else {
    widgets.push(
      button('start', 600, 412, 182, 92, {
        icon: 'play',
        label: state.confirmScrap ? 'Scrap it?' : 'Start',
        size: 26,
        tone: state.confirmScrap ? 'danger' : 'go',
        sub: state.confirmScrap ? `Sheet ${saved + 1} saved` : undefined,
        subColor: C.cream,
        subSize: 20,
        press: () => env.start(false),
      })
    );
    if (campaign.isWon(sheet)) {
      widgets.push(
        button('endless', 600, 506, 182, 92, {
          label: 'Endless',
          size: 24,
          tone: 'quiet',
          press: () => env.start(true),
        })
      );
    }
  }
  return widgets;
}

function phoneTable(env: TableEnv): Widget[] {
  const { campaign } = env;
  const free = freeStars(campaign.save);
  const shop = button('shop', 516, 4, 276, 92, { press: env.openShop });
  const face = shop.draw;
  shop.draw = (ctx, hot) => {
    face(ctx, hot);
    text(ctx, 'Blueprints', 620, 46, { size: 26, align: 'center' });
    star(ctx, 726, 45, 14, C.brass, C.ink);
    text(ctx, `${free}`, 746, 46, { size: 26, weight: 800 });
  };
  return [
    passive('title', 0, 0, 400, 96, ctx => {
      text(ctx, 'Block Defense', 14, 34, {
        size: 40,
        weight: 800,
        face: 'display',
        shadow: true,
      });
      star(ctx, 30, 74, 12, C.brass, C.ink);
      text(ctx, `${totalStars(campaign.save)} / 90 stars`, 50, 75, {
        size: 22,
        weight: 800,
      });
    }),
    button('help', 418, 4, 92, 92, {
      icon: 'help',
      size: 36,
      press: env.help,
    }),
    shop,
    ...MAPS.map((_, i) => phoneCard(env, i)),
    ...phoneDetail(env),
  ];
}
