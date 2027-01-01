// The battle screen on an upright phone. A canvas 800 wide is shown under half
// size, so nothing to read is under about 26 units and nothing to press under
// about 110. What is coming sits above the sheet; everything pressed often sits
// below it, under the thumbs. Widget ids match the other two screens'.

import { getPlayerSettings } from '@/lib/playerSettings';
import { BLUEPRINTS, BRANCH_B } from '../content/blueprints';
import { CRESTS } from '../content/crests';
import { ENEMIES } from '../content/enemies';
import { PAINT_INFO } from '../content/pieces';
import { TOWERS, TOWER_KINDS, towerName } from '../content/towers';
import { crestMark } from '../render/blocks';
import { C, box, cog, frame, icon, star, text, wrap } from '../render/kit';
import { effectiveStats } from '../sim/effective';
import type { Branch, Tower } from '../sim/types';
import {
  HAMMER_COST,
  REROLL_COST,
  branchUnlocked,
  handSize,
  mapOf,
  towerCost,
  towerUnlocked,
  upgradeCost,
} from '../sim/world';
import { panel } from './common';
import {
  enemyInfo,
  holdInfo,
  marchInfo,
  passive,
  rate,
  slot,
  statLine,
  undoInfo,
  waveCounts,
  type HudEnv,
} from './hud';
import type { Rect, Tall } from './layout';
import { button, type Widget } from './widgets';

const GAP = 8;

/** Two-line buttons: a word, and the price or state under it. */
const BIG = { size: 34, subSize: 28 };

function topBar(env: HudEnv, tall: Tall): Widget[] {
  const { battle } = env;
  const world = battle.world;
  const map = mapOf(world);
  const { bar } = tall;
  const mid = bar.y + bar.h / 2;
  return [
    passive('top', bar.x, bar.y, bar.w, bar.h, ctx => {
      box(ctx, bar.x, bar.y, bar.w, bar.h, 0, C.deskDark);
      text(ctx, `${world.mapIndex + 1}. ${map.name}`, 12, mid, {
        size: 32,
        weight: 800,
        face: 'display',
        max: 262,
      });
      const last = map.waves.length;
      const boss = world.enemies.find(e => e.alive && ENEMIES[e.kind].boss);
      if (boss) {
        box(ctx, 286, mid - 11, 150, 22, 5, 'rgba(10,6,4,0.85)');
        const share = Math.max(0, boss.hp / boss.maxHp);
        box(ctx, 289, mid - 8, 144 * share, 16, 4, C.bad);
      } else {
        const wave =
          world.wave < last
            ? `Wave ${world.wave + 1}/${last}`
            : `Endless +${world.wave - last + 1}`;
        text(ctx, wave, 290, mid, { size: 28, max: 148 });
      }
      // The heart jumps when the box is bitten.
      const hurt = getPlayerSettings().reducedMotion ? 0 : (env.hurt ?? 0);
      icon(ctx, 'heart', 466, mid, 17 * (1 + hurt * 0.8), C.bad);
      text(ctx, `${world.keepHp}`, 490, mid + 1, {
        size: 36,
        weight: 800,
        color:
          hurt > 0 || world.keepHp <= world.keepMax * 0.3 ? C.bad : C.cream,
      });
      cog(ctx, 558, mid, 16, env.time * 0.6);
      text(ctx, `${world.cogs}`, 580, mid + 1, {
        size: 36,
        weight: 800,
        color: C.brass,
        max: 92,
      });
      text(ctx, `${world.lays} to lay`, bar.w - 12, mid, {
        size: 29,
        weight: 800,
        align: 'right',
        color: world.lays > 0 ? C.cream : C.creamDim,
      });
    }),
  ];
}

const CARD = { x: 116, w: 94, step: 97 };
/** Cards that fit; an endless wave with more folds the rest into the last. */
const CARDS = 4;

/** What is on its way, over the sheet's head: where it will come from. */
function strip(env: HudEnv, tall: Tall): Widget[] {
  const { battle, art } = env;
  const world = battle.world;
  const building = world.phase === 'build';
  const { y, h } = tall.strip;
  const left = world.queue.length + world.enemies.length;
  const counts = waveCounts(world);
  const boss = counts.find(([kind]) => ENEMIES[kind].boss);
  // Bosses first, so they are never pushed off the list.
  const rows = boss ? [boss, ...counts.filter(c => c !== boss)] : counts;
  const widgets: Widget[] = [
    passive('strip', 0, y, 800, h, ctx => {
      box(ctx, 0, y, 800, h, 0, C.desk);
      box(ctx, 0, y + h - 2, 800, 2, 0, C.deskDark);
      const words = building
        ? ['Coming', 'next']
        : [battle.held ? 'Held' : 'Marching', `${left} left`];
      words.forEach((word, i) =>
        text(ctx, word, 12, y + h / 2 - 17 + i * 34, {
          size: 28,
          weight: 800,
          color: i ? C.creamDim : C.cream,
          max: 106,
        })
      );
    }),
  ];
  const shown = rows.length > CARDS ? rows.slice(0, CARDS - 1) : rows;
  const rest = rows.slice(shown.length);
  if (rest.length) {
    const x = CARD.x + (CARDS - 1) * CARD.step;
    const top = y + 3;
    widgets.push({
      id: 'foe-more',
      x,
      y: top,
      w: CARD.w,
      h: h - 8,
      info: {
        title: 'Also on the way',
        lines: rest.map(([kind, n]) => `${ENEMIES[kind].name} x${n}`),
      },
      press: () => undefined,
      draw(ctx, hot) {
        box(ctx, x, top, CARD.w, h - 8, 10, hot ? '#5c4230' : '#2f1e12');
        text(ctx, `+${rest.length}`, x + CARD.w / 2, top + (h - 8) / 2 - 16, {
          size: 40,
          weight: 800,
          align: 'center',
        });
        text(ctx, 'more', x + CARD.w / 2, top + (h - 8) / 2 + 22, {
          size: 28,
          align: 'center',
          color: C.creamDim,
        });
      },
    });
  }
  shown.forEach(([kind, n], i) => {
    const x = CARD.x + i * CARD.step;
    const top = y + 3;
    widgets.push({
      id: `foe-${kind}`,
      x,
      y: top,
      w: CARD.w,
      h: h - 8,
      info: enemyInfo(kind),
      press: () => undefined,
      draw(ctx, hot) {
        const def = ENEMIES[kind];
        box(ctx, x, top, CARD.w, h - 8, 10, hot ? '#5c4230' : '#2f1e12');
        if (def.boss) {
          frame(ctx, x + 2, top + 2, CARD.w - 4, h - 12, 8, C.bad, 3);
        }
        art.toys.portrait(ctx, kind, x + 36, top + 44, def.boss ? 25 : 23);
        text(ctx, `${n}`, x + CARD.w - 8, top + 24, {
          size: 32,
          weight: 800,
          align: 'right',
        });
        const tag = def.boss
          ? 'boss'
          : def.flying
            ? 'flies'
            : def.armour
              ? 'tin'
              : def.shield
                ? 'lid'
                : '';
        if (tag) {
          text(ctx, tag, x + CARD.w / 2, top + h - 26, {
            size: 27,
            align: 'center',
            color: def.flying ? C.pencil : C.cream,
          });
        }
      },
    });
  });
  widgets.push(
    button('help', 510, y + 2, 134, h - 6, {
      icon: 'help',
      size: 46,
      press: env.help,
    }),
    button('table', 652, y + 2, 142, h - 6, {
      label: 'Maps',
      size: 34,
      press: env.toTable,
    })
  );
  return widgets;
}

function drawer(env: HudEnv, tall: Tall): Widget[] {
  const { battle } = env;
  const world = battle.world;
  const { x, y, w, h } = tall.drawer;
  const hands = handSize(world);
  // Drawer blocks, the shelf and undo share the width evenly.
  const count = hands + 2;
  const each = Math.floor((w - 6 * (count - 1)) / count);
  const at = (i: number) => x + i * (each + 6);
  const widgets: Widget[] = [];
  for (let i = 0; i < hands; i++) {
    const piece = world.hand[i];
    if (piece) {
      widgets.push(slot(env, `hand${i}`, piece, at(i), y, each, h));
    }
  }
  widgets.push(
    slot(env, 'shelf', world.shelf, at(hands), y, each, h),
    button('undo', at(hands + 1), y, each, h, {
      icon: 'undo',
      size: 52,
      tone: 'quiet',
      off: world.phase !== 'build' || !world.history.length,
      press: () => battle.undo(),
      info: undoInfo(),
    })
  );
  return widgets;
}

/** March between waves; the clock while they walk. */
function actions(env: HudEnv, tall: Tall): Widget[] {
  const { battle } = env;
  const world = battle.world;
  const { x, y, w, h } = tall.row;
  if (world.phase !== 'build') {
    const half = (w - GAP) / 2;
    return [
      button('speed', x, y, half, h, {
        label: `Speed ${battle.speed}x`,
        size: 36,
        tone: 'quiet',
        press: () => battle.setSpeed(),
      }),
      button('hold', x + half + GAP, y, half, h, {
        icon: battle.held ? 'play' : 'hold',
        label: battle.held ? 'Carry on' : 'Pause toys',
        beside: true,
        size: 36,
        tone: 'quiet',
        active: battle.held,
        press: () => battle.hold(),
        info: holdInfo(),
      }),
    ];
  }
  const claw = world.blueprints.has('claw');
  const reroll = 250;
  const hammer = claw ? 170 : 0;
  const widgets: Widget[] = [
    button('reroll', x, y, reroll, h, {
      label: 'New blocks',
      sub: `${REROLL_COST} cogs`,
      ...BIG,
      size: 32,
      tone: 'quiet',
      off: world.cogs < REROLL_COST || world.lays <= 0,
      press: () => battle.reroll(),
      info: {
        title: 'Draw fresh blocks',
        lines: [`Swap the whole drawer for ${REROLL_COST} cogs.`],
      },
    }),
  ];
  if (claw) {
    widgets.push(
      button('hammer', x + reroll + GAP, y, hammer, h, {
        icon: 'hammer',
        sub: `${HAMMER_COST} cogs`,
        size: 44,
        subSize: 28,
        tone: 'quiet',
        active: battle.hammering,
        off: world.hammers <= 0 || world.cogs < HAMMER_COST,
        press: () => battle.toggleHammer(),
        info: {
          title: 'Claw hammer',
          lines: ['Once between waves, pull up one square of a block.'],
        },
      })
    );
  }
  const from = x + reroll + GAP + (claw ? hammer + GAP : 0);
  widgets.push(
    button('march', from, y, x + w - from, h, {
      icon: 'march',
      label: 'March',
      beside: true,
      size: 46,
      tone: 'go',
      press: () => battle.march(),
      info: marchInfo(),
    })
  );
  return widgets;
}

/** A block is in hand: turn it, read what it does to the way, lay it. */
function placing(env: HudEnv, tall: Tall): Widget[] {
  const { battle } = env;
  const piece = battle.heldPiece();
  if (!piece) return [];
  const check = battle.ghost()?.check;
  const { x, y, h } = tall.row;
  const way: Rect = { x: x + 170 + GAP, y, w: 270, h };
  const mid = way.x + way.w / 2;
  return [
    button('rotate', x, y, 170, h, {
      icon: 'turn',
      label: 'Turn',
      beside: true,
      size: 32,
      press: () => battle.rotate(),
    }),
    passive('way', way.x, way.y, way.w, way.h, ctx => {
      box(ctx, way.x, way.y, way.w, way.h, 10, '#2f1e12');
      if (!check) {
        const paint = PAINT_INFO[piece.paint];
        text(ctx, 'Tap the sheet', mid, y + h * 0.34, {
          size: 32,
          weight: 800,
          align: 'center',
          max: way.w - 12,
        });
        text(ctx, paint.short, mid, y + h * 0.7, {
          size: 28,
          color: C.creamDim,
          align: 'center',
          max: way.w - 12,
        });
      } else if (check.ok) {
        text(ctx, 'Way to the box', mid, y + h * 0.26, {
          size: 28,
          color: C.creamDim,
          align: 'center',
          max: way.w - 12,
        });
        const doors = check.after.length;
        check.after.forEach((after, i) => {
          const gain = after - check.before[i];
          const at = mid + (i - (doors - 1) / 2) * (way.w / doors);
          const size = doors > 2 ? 30 : 40;
          const change = gain ? ` (${gain > 0 ? '+' : ''}${gain})` : '';
          const steps = doors > 1 ? '' : ' steps';
          text(ctx, `${after}${steps}${change}`, at, y + h * 0.68, {
            size: change && doors > 1 ? size - 10 : size,
            weight: 800,
            align: 'center',
            color: gain > 0 ? C.good : gain < 0 ? C.bad : C.cream,
            max: way.w / doors - 6,
          });
        });
      } else {
        const lines = wrap(ctx, check.why, way.w - 16, 28, 700).slice(0, 3);
        lines.forEach((line, i) =>
          text(ctx, line, mid, y + h / 2 + (i - (lines.length - 1) / 2) * 32, {
            size: 28,
            color: C.bad,
            align: 'center',
          })
        );
      }
    }),
    button('place', way.x + way.w + GAP, y, 220, h, {
      icon: 'tick',
      label: 'Lay it',
      beside: true,
      size: 40,
      tone: 'go',
      off: !check?.ok,
      press: () => {
        if (!battle.place() && !check) battle.say('Aim at the sheet first');
      },
    }),
    button('cancel', way.x + way.w + GAP + 220 + GAP, y, 100, h, {
      icon: 'cross',
      size: 52,
      tone: 'quiet',
      press: () => battle.clear(),
    }),
  ];
}

/** The two rows together, for the shop and the workbench. */
const both = (tall: Tall): Rect => ({
  x: tall.row.x,
  y: tall.row.y,
  w: tall.row.w,
  h: tall.drawer.y + tall.drawer.h - tall.row.y,
});

function shop(env: HudEnv, tall: Tall, cell: number): Widget[] {
  const { battle, art } = env;
  const world = battle.world;
  const block = world.blocks[cell];
  if (!block) return [];
  const paint = PAINT_INFO[block.paint];
  const area = both(tall);
  const side = 122;
  const w = Math.floor((area.w - side - GAP * 3) / 3);
  const h = Math.floor((area.h - GAP) / 2);
  const widgets: Widget[] = [];
  TOWER_KINDS.forEach((kind, i) => {
    const def = TOWERS[kind];
    const x = area.x + (i % 3) * (w + GAP);
    const y = area.y + Math.floor(i / 3) * (h + GAP);
    const unlocked = towerUnlocked(world, kind);
    const cost = towerCost(world, kind, cell);
    const stats = effectiveStats(world, {
      kind,
      level: 1,
      branch: null,
      cell,
    });
    widgets.push({
      id: `buy-${kind}`,
      x,
      y,
      w,
      h,
      off: !unlocked || world.cogs < cost,
      press: () => battle.build(kind),
      info: unlocked
        ? {
            title: `${def.name}: ${def.role}`,
            lines: [`Good against: ${def.good}`, statLine(stats)],
            range: stats.range,
          }
        : {
            title: def.name,
            lines: [`Reach sheet ${def.from} to put it on the bench.`],
          },
      draw(ctx, hot) {
        box(ctx, x, y + 3, w, h - 3, 11, '#2a1b10');
        box(ctx, x, y, w, h - 3, 11, hot ? '#6e4c31' : '#56392a');
        const afford = unlocked && world.cogs >= cost;
        ctx.globalAlpha = afford ? 1 : 0.45;
        if (unlocked) {
          art.towers.portrait(ctx, kind, 1, null, x + 44, y + h / 2 - 2, 1.4);
        } else {
          icon(ctx, 'lock', x + 44, y + h / 2, 22);
        }
        ctx.globalAlpha = 1;
        text(ctx, def.name, x + 86, y + h / 2 - 22, {
          size: 30,
          color: afford ? C.cream : C.creamDim,
          max: w - 92,
        });
        if (unlocked) {
          cog(ctx, x + 100, y + h / 2 + 22, 14);
          text(ctx, String(cost), x + 120, y + h / 2 + 23, {
            size: 34,
            weight: 800,
            color: world.cogs >= cost ? C.brass : C.short,
          });
        } else {
          text(ctx, `Sheet ${def.from}`, x + 86, y + h / 2 + 22, {
            size: 28,
            color: C.creamDim,
            max: w - 92,
          });
        }
      },
    });
  });
  const x = area.x + area.w - side;
  const half = Math.floor((area.h - GAP) / 2);
  widgets.push(
    passive('paint', x, area.y, side, half, ctx => {
      // What this block's paint adds to whatever stands on it.
      [paint.name, ...paint.short.split(' ')].forEach((word, i) =>
        text(ctx, word, x + side / 2, area.y + half / 2 + (i - 1) * 32, {
          size: 28,
          weight: 800,
          align: 'center',
          color: i ? C.brass : C.cream,
          max: side - 6,
        })
      );
    }),
    button('close', x, area.y + half + GAP, side, area.h - half - GAP, {
      icon: 'cross',
      size: 54,
      tone: 'quiet',
      press: () => battle.clear(),
    })
  );
  return widgets;
}

function workbench(env: HudEnv, tall: Tall, tower: Tower): Widget[] {
  const { battle, art } = env;
  const world = battle.world;
  const def = TOWERS[tower.kind];
  const stats = effectiveStats(world, tower);
  const area = both(tall);
  const card = 252;
  const h = Math.floor((area.h - GAP) / 2);
  const right = area.x + card + GAP;
  const wide = area.x + area.w - right;
  const name = towerName(tower.kind, tower.level, tower.branch);
  const widgets: Widget[] = [
    passive(
      'stats',
      area.x,
      area.y,
      card,
      area.h,
      ctx => {
        box(ctx, area.x, area.y, card, area.h, 11, '#2f1e12');
        text(ctx, name, area.x + card / 2, area.y + 24, {
          size: 32,
          weight: 800,
          face: 'display',
          align: 'center',
          max: card - 12,
        });
        art.towers.portrait(
          ctx,
          tower.kind,
          tower.level,
          tower.branch,
          area.x + 46,
          area.y + area.h * 0.5,
          1.45
        );
        for (let i = 0; i < 3; i++) {
          star(
            ctx,
            area.x + 22 + i * 27,
            area.y + area.h - 26,
            13,
            i < tower.level ? C.brass : '#6a4a33',
            C.ink
          );
        }
        const rows: Array<[string, string]> = [
          ['Hits', String(Math.round(stats.damage))],
          ['Speed', rate(stats)],
          ['Reach', stats.range.toFixed(1)],
        ];
        const step = Math.min(48, (area.h - 70) / 3);
        rows.forEach(([label, value], i) => {
          const y = area.y + 66 + i * step;
          text(ctx, label, area.x + 92, y, { size: 27, color: C.creamDim });
          text(ctx, value, area.x + card - 12, y, {
            size: 32,
            weight: 800,
            align: 'right',
          });
        });
      },
      {
        title: name,
        lines: [
          `Good against: ${def.good}`,
          statLine(stats),
          `${tower.kills} toys stopped`,
        ],
      }
    ),
  ];
  if (tower.level === 1) {
    const cost = upgradeCost(world, tower) as number;
    const next = effectiveStats(world, { ...tower, level: 2 });
    widgets.push(
      button('up', right, area.y, wide, h, {
        icon: 'up',
        label: 'Upgrade',
        beside: true,
        sub: `${cost} cogs`,
        subColor: world.cogs < cost ? C.short : C.brass,
        ...BIG,
        size: 38,
        tone: 'go',
        off: world.cogs < cost,
        press: () => battle.upgrade(),
        info: {
          title: `${def.name}, second mark`,
          lines: [statLine(next)],
          range: next.range,
        },
      })
    );
  } else if (tower.level === 2) {
    const half = (wide - GAP) / 2;
    (['a', 'b'] as Branch[]).forEach((branch, i) => {
      const b = def.branches[branch];
      const open = branchUnlocked(world, tower.kind, branch);
      const next = effectiveStats(world, { ...tower, level: 3, branch });
      const sheet = BLUEPRINTS.find(p => p.id === BRANCH_B[tower.kind]);
      widgets.push(
        button(`up-${branch}`, right + i * (half + GAP), area.y, half, h, {
          label: b.name,
          sub: open ? `${b.cost} cogs` : 'Blueprint',
          subColor: open && world.cogs < b.cost ? C.short : C.brass,
          ...BIG,
          size: 30,
          tone: open ? 'go' : 'quiet',
          off: !open || world.cogs < b.cost,
          press: () => battle.upgrade(branch),
          info: {
            title: `${b.name}: ${b.note}`,
            lines: open
              ? [statLine(next)]
              : [
                  statLine(next),
                  `Buy its blueprint for ${sheet?.cost ?? 0} stars at the map table.`,
                ],
            range: next.range,
          },
        })
      );
    });
  } else {
    const b = def.branches[tower.branch as Branch];
    widgets.push(
      passive('finished', right, area.y, wide, h, ctx => {
        const lines = wrap(ctx, b.note, wide - 12, 30, 700);
        lines.forEach((line, i) =>
          text(
            ctx,
            line,
            right + wide / 2,
            area.y + h / 2 + (i - (lines.length - 1) / 2) * 36,
            { size: 30, align: 'center' }
          )
        );
      })
    );
  }
  const y = area.y + h + GAP;
  const third = Math.floor((wide - GAP * 2 - 118) / 2);
  widgets.push(
    button('aim', right, y, third, area.h - h - GAP, {
      label: 'Aim',
      sub: tower.mode,
      ...BIG,
      press: () => battle.cycleAim(),
    }),
    button('sell', right + third + GAP, y, third, area.h - h - GAP, {
      label: 'Sell',
      sub: `+${Math.round(tower.spent * 0.7)}`,
      ...BIG,
      tone: 'danger',
      press: () => battle.sell(),
    }),
    button(
      'close',
      right + (third + GAP) * 2,
      y,
      wide - (third + GAP) * 2,
      area.h - h - GAP,
      {
        icon: 'cross',
        size: 54,
        tone: 'quiet',
        press: () => battle.clear(),
      }
    )
  );
  return widgets;
}

/** Two crests to choose between, across the middle of the sheet. */
function crests(env: HudEnv, tall: Tall): Widget[] {
  const { battle } = env;
  const pending = battle.world.pending;
  if (!pending) return [];
  const { x, y, w, h } = tall.map;
  const top = y + h / 2 - 230;
  const widgets: Widget[] = [
    passive('veil', x, y, w, h, ctx => {
      ctx.fillStyle = 'rgba(8,14,30,0.65)';
      ctx.fillRect(x, y, w, h);
      panel(ctx, 16, top, 768, 460, 18);
      text(ctx, 'A bastion!', 400, top + 44, {
        size: 52,
        weight: 800,
        face: 'display',
        align: 'center',
        color: C.brass,
      });
      text(ctx, 'Choose its crest', 400, top + 92, {
        size: 34,
        weight: 800,
        align: 'center',
      });
    }),
  ];
  pending.offers.forEach((crest, i) => {
    const cx = 32 + i * 372;
    const cy = top + 122;
    const def = CRESTS[crest];
    widgets.push({
      id: `crest${i}`,
      x: cx,
      y: cy,
      w: 364,
      h: 322,
      press: () => battle.crest(crest),
      draw(ctx, hot) {
        box(ctx, cx, cy + 5, 364, 317, 14, '#2a1b10');
        box(ctx, cx, cy, 364, 317, 14, hot ? '#7a5537' : '#5c3f2b');
        frame(ctx, cx + 3, cy + 3, 358, 311, 12, def.color, 4);
        crestMark(ctx, crest, cx + 182, cy + 66, 44);
        text(ctx, def.name, cx + 182, cy + 142, {
          size: 40,
          weight: 800,
          align: 'center',
          max: 340,
        });
        wrap(ctx, def.note, 330, 32, 600).forEach((line, n) =>
          text(ctx, line, cx + 182, cy + 194 + n * 40, {
            size: 32,
            weight: 600,
            align: 'center',
          })
        );
      },
    });
  });
  return widgets;
}

export function tallWidgets(env: HudEnv): Widget[] {
  const { battle } = env;
  const tall = env.layout.tall as Tall;
  const selection = battle.selection;
  const tower = battle.tower();
  const foot = passive(
    'foot',
    0,
    tall.row.y - GAP,
    800,
    tall.height - tall.row.y + GAP,
    ctx => {
      box(ctx, 0, tall.row.y - GAP, 800, tall.height, 0, C.deskDark);
      box(ctx, 0, tall.row.y - GAP, 800, 3, 0, C.panelEdge);
    }
  );
  const below =
    selection.kind === 'cell'
      ? tower
        ? workbench(env, tall, tower)
        : shop(env, tall, selection.cell)
      : [
          ...(selection.kind === 'piece'
            ? placing(env, tall)
            : actions(env, tall)),
          ...drawer(env, tall),
        ];
  return [
    ...topBar(env, tall),
    ...strip(env, tall),
    foot,
    ...below,
    ...crests(env, tall),
  ];
}
