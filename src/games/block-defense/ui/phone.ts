// The battle screen for a finger on an upright phone, where the 800x600 canvas
// is shown about half size: nothing to read is under 20 px here and nothing to
// press under about 90. Widget ids match the desktop screen's.

import { ENEMIES } from '../content/enemies';
import { BLUEPRINTS, BRANCH_B } from '../content/blueprints';
import { PAINT_INFO } from '../content/pieces';
import { TOWERS, TOWER_KINDS, towerName } from '../content/towers';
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
import { miniPiece, panel } from './common';
import {
  crestChoice,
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
import { PHONE } from './layout';
import { button, type Widget } from './widgets';

const SIDE = PHONE.side;
const X = SIDE.x + 6;
const W = SIDE.w - 12;
const HALF = (W - 4) / 2;
const MID = SIDE.x + SIDE.w / 2;
/** The big button at the foot of the bench. */
const LOW = { y: PHONE.footY + 2, h: 92 };
const BENCH_TOP = 98;

/** A second-line size for button prices. */
const BIG = { size: 24, subSize: 20 };

function topBar(env: HudEnv): Widget[] {
  const { battle } = env;
  const world = battle.world;
  const map = mapOf(world);
  return [
    passive('top', 0, 0, SIDE.x, 36, ctx => {
      box(ctx, 0, 0, SIDE.x, 36, 0, C.deskDark);
      text(ctx, `${world.mapIndex + 1}. ${map.name}`, 8, 19, {
        size: 22,
        weight: 800,
        face: 'display',
        max: 178,
      });
      const last = map.waves.length;
      const boss = world.enemies.find(e => e.alive && ENEMIES[e.kind].boss);
      if (boss) {
        box(ctx, 196, 10, 140, 16, 4, 'rgba(10,6,4,0.85)');
        const share = Math.max(0, boss.hp / boss.maxHp);
        box(ctx, 198, 12, 136 * share, 12, 3, C.bad);
      } else {
        const wave =
          world.wave < last
            ? `Wave ${world.wave + 1}/${last}`
            : `Endless +${world.wave - last + 1}`;
        text(ctx, wave, 196, 19, { size: 22 });
      }
      icon(ctx, 'heart', 356, 18, 11, C.bad);
      text(ctx, `${world.keepHp}`, 372, 19, {
        size: 24,
        weight: 800,
        color: world.keepHp <= world.keepMax * 0.3 ? C.bad : C.cream,
      });
      cog(ctx, 428, 18, 11, env.time * 0.6);
      text(ctx, `${world.cogs}`, 444, 19, {
        size: 24,
        weight: 800,
        color: C.brass,
      });
      text(ctx, `${world.lays} to lay`, SIDE.x - 8, 19, {
        size: 22,
        align: 'right',
        color: world.lays > 0 ? C.cream : C.creamDim,
      });
    }),
    button('help', X, 4, HALF, 92, {
      icon: 'help',
      size: 34,
      press: env.help,
    }),
    button('table', X + HALF + 4, 4, HALF, 92, {
      label: 'Maps',
      size: 24,
      press: env.toTable,
    }),
  ];
}

function drawer(env: HudEnv): Widget[] {
  const { battle } = env;
  const world = battle.world;
  const top = PHONE.footY + 2;
  const h = 92;
  const hands = handSize(world);
  // Drawer blocks, the shelf and undo share the width evenly.
  const count = hands + 2;
  const w = Math.floor((SIDE.x - 8 - 4 * (count - 1)) / count);
  const at = (i: number) => 4 + i * (w + 4);
  const widgets: Widget[] = [
    passive('foot', 0, PHONE.footY - 1, SIDE.x, 600 - PHONE.footY + 1, ctx => {
      box(ctx, 0, PHONE.footY - 1, SIDE.x, 97, 0, C.deskDark);
      box(ctx, 0, PHONE.footY - 1, SIDE.x, 2, 0, C.panelEdge);
    }),
  ];
  for (let i = 0; i < hands; i++) {
    const piece = world.hand[i];
    if (piece) widgets.push(slot(env, `hand${i}`, piece, at(i), top, w, h));
  }
  widgets.push(
    slot(env, 'shelf', world.shelf, at(hands), top, w, h),
    button('undo', at(hands + 1), top, w, h, {
      icon: 'undo',
      label: undefined,
      size: 36,
      tone: 'quiet',
      off: world.phase !== 'build' || !world.history.length,
      press: () => battle.undo(),
      info: undoInfo(),
    })
  );
  return widgets;
}

/** March between waves; the clock while they walk. */
function foot(env: HudEnv): Widget[] {
  const { battle } = env;
  const world = battle.world;
  if (world.phase === 'build') {
    return [
      button('reroll', X, LOW.y, HALF, LOW.h, {
        icon: 'dice',
        sub: `${REROLL_COST} cogs`,
        size: 34,
        subSize: 20,
        tone: 'quiet',
        off: world.cogs < REROLL_COST || world.lays <= 0,
        press: () => battle.reroll(),
        info: {
          title: 'Draw fresh blocks',
          lines: [`Swap the whole drawer for ${REROLL_COST} cogs.`],
        },
      }),
      button('march', X + HALF + 4, LOW.y, HALF, LOW.h, {
        icon: 'march',
        sub: 'March',
        subColor: C.cream,
        size: 34,
        subSize: 22,
        tone: 'go',
        press: () => battle.march(),
        info: marchInfo(),
      }),
    ];
  }
  return [
    button('speed', X, LOW.y, HALF, LOW.h, {
      label: `${battle.speed}x`,
      size: 30,
      tone: 'quiet',
      press: () => battle.setSpeed(),
    }),
    button('hold', X + HALF + 4, LOW.y, HALF, LOW.h, {
      icon: 'hold',
      size: 34,
      tone: 'quiet',
      active: battle.held,
      press: () => battle.hold(),
      info: holdInfo(),
    }),
  ];
}

const heading = (value: string, sub?: string): Widget =>
  passive('heading', X, BENCH_TOP, W, 52, ctx => {
    text(ctx, value, MID, BENCH_TOP + (sub ? 14 : 24), {
      size: 24,
      weight: 800,
      face: 'display',
      align: 'center',
      max: W,
    });
    if (sub) {
      text(ctx, sub, MID, BENCH_TOP + 40, {
        size: 20,
        color: C.creamDim,
        align: 'center',
        max: W,
      });
    }
  });

const lowClose = (env: HudEnv, label: string): Widget =>
  button('close', X, LOW.y, W, LOW.h, {
    icon: 'cross',
    label,
    size: 24,
    tone: 'quiet',
    press: () => env.battle.clear(),
  });

function placing(env: HudEnv): Widget[] {
  const { battle } = env;
  const piece = battle.heldPiece();
  if (!piece) return [];
  const check = battle.ghost()?.check;
  const paint = PAINT_INFO[piece.paint];
  return [
    heading(paint.name, paint.short),
    passive('preview', X, 154, W, 82, ctx => {
      miniPiece(ctx, piece.shape, piece.rot, piece.paint, MID, 196, 28);
    }),
    passive('way', X, 240, W, 64, ctx => {
      if (!check) {
        text(ctx, 'Tap the sheet', MID, 262, { size: 22, align: 'center' });
      } else if (check.ok) {
        text(ctx, 'Way to box', MID, 254, {
          size: 20,
          color: C.creamDim,
          align: 'center',
        });
        const doors = check.after.length;
        check.after.forEach((after, i) => {
          const gain = after - check.before[i];
          const x = MID + (i - (doors - 1) / 2) * (W / doors);
          const size = doors > 2 ? 22 : 28;
          const aside = !gain ? 0 : doors > 2 ? 8 : 16;
          text(ctx, `${after}`, x - aside, 284, {
            size,
            weight: 800,
            align: 'center',
          });
          const change = !gain ? '' : gain > 0 ? `+${gain}` : `${gain}`;
          text(ctx, change, x + 18, 284, {
            size: 20,
            weight: 800,
            align: 'center',
            color: gain > 0 ? C.good : C.bad,
          });
        });
      } else {
        wrap(ctx, check.why, W, 20, 700)
          .slice(0, 3)
          .forEach((line, i) =>
            text(ctx, line, MID, 252 + i * 23, {
              size: 20,
              color: C.bad,
              align: 'center',
            })
          );
      }
    }),
    button('rotate', X, 312, W, 92, {
      icon: 'turn',
      label: 'Turn',
      size: 24,
      press: () => battle.rotate(),
    }),
    button('place', X, 408, W, 92, {
      icon: 'tick',
      label: 'Lay it',
      size: 28,
      tone: 'go',
      off: !check?.ok,
      press: () => {
        if (!battle.place() && !check) battle.say('Aim at the sheet first');
      },
    }),
    button('cancel', X, LOW.y, W, LOW.h, {
      icon: 'cross',
      label: 'Put back',
      size: 24,
      tone: 'quiet',
      press: () => battle.clear(),
    }),
  ];
}

function shop(env: HudEnv, cell: number): Widget[] {
  const { battle, art } = env;
  const world = battle.world;
  const block = world.blocks[cell];
  if (!block) return [];
  const paint = PAINT_INFO[block.paint];
  const widgets: Widget[] = [heading('Add a tower', paint.short)];
  TOWER_KINDS.forEach((kind, i) => {
    const def = TOWERS[kind];
    const x = X + (i % 2) * (HALF + 4);
    const y = 152 + Math.floor(i / 2) * 117;
    const h = 114;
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
      w: HALF,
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
        box(ctx, x, y + 3, HALF, h - 3, 9, '#2a1b10');
        box(ctx, x, y, HALF, h - 3, 9, hot ? '#6e4c31' : '#56392a');
        const afford = unlocked && world.cogs >= cost;
        ctx.globalAlpha = afford ? 1 : 0.45;
        art.towers.portrait(ctx, kind, 1, null, x + HALF / 2, y + 42, 0.95);
        ctx.globalAlpha = 1;
        text(ctx, def.name, x + HALF / 2, y + 71, {
          size: 20,
          align: 'center',
          color: afford ? C.cream : C.creamDim,
          max: HALF - 4,
        });
        if (unlocked) {
          cog(ctx, x + HALF / 2 - 18, y + 95, 9);
          text(ctx, String(cost), x + HALF / 2 - 4, y + 96, {
            size: 22,
            weight: 800,
            color: world.cogs >= cost ? C.brass : C.short,
          });
        } else {
          icon(ctx, 'lock', x + HALF / 2, y + 42, 16);
          text(ctx, `Sheet ${def.from}`, x + HALF / 2, y + 96, {
            size: 20,
            align: 'center',
            color: C.creamDim,
          });
        }
      },
    });
  });
  widgets.push(lowClose(env, 'Close'));
  return widgets;
}

function workbench(env: HudEnv, tower: Tower): Widget[] {
  const { battle, art } = env;
  const world = battle.world;
  const def = TOWERS[tower.kind];
  const stats = effectiveStats(world, tower);
  const widgets: Widget[] = [
    heading(towerName(tower.kind, tower.level, tower.branch)),
    passive(
      'stats',
      X,
      138,
      W,
      84,
      ctx => {
        art.towers.portrait(
          ctx,
          tower.kind,
          tower.level,
          tower.branch,
          X + 28,
          186,
          1.15
        );
        for (let i = 0; i < 3; i++) {
          star(
            ctx,
            X + 74 + i * 26,
            144,
            11,
            i < tower.level ? C.brass : '#6a4a33',
            C.ink
          );
        }
        const rows: Array<[string, string]> = [
          ['Hits', String(Math.round(stats.damage))],
          ['Speed', rate(stats)],
          ['Reach', stats.range.toFixed(1)],
        ];
        rows.forEach(([label, value], i) => {
          const y = 168 + i * 22;
          text(ctx, label, X + 60, y, { size: 20, color: C.creamDim });
          text(ctx, value, X + W - 2, y, {
            size: 22,
            weight: 800,
            align: 'right',
          });
        });
      },
      {
        title: towerName(tower.kind, tower.level, tower.branch),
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
      button('up', X, 226, W, 92, {
        icon: 'up',
        label: 'Upgrade',
        sub: `${cost} cogs`,
        subColor: world.cogs < cost ? C.short : C.brass,
        ...BIG,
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
    (['a', 'b'] as Branch[]).forEach((branch, i) => {
      const b = def.branches[branch];
      const open = branchUnlocked(world, tower.kind, branch);
      const next = effectiveStats(world, { ...tower, level: 3, branch });
      const sheet = BLUEPRINTS.find(p => p.id === BRANCH_B[tower.kind]);
      widgets.push(
        button(`up-${branch}`, X, 225 + i * 93, W, 92, {
          icon: open ? 'up' : 'lock',
          label: b.name,
          sub: open ? `${b.cost} cogs` : 'Blueprint',
          subColor: open && world.cogs < b.cost ? C.short : C.brass,
          size: 22,
          subSize: 20,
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
      passive('finished', X, 228, W, 176, ctx => {
        wrap(ctx, b.note, W, 22, 700).forEach((line, i) =>
          text(ctx, line, MID, 250 + i * 28, { size: 22, align: 'center' })
        );
      })
    );
  }
  widgets.push(
    button('aim', X, 412, HALF, 92, {
      label: 'Aim',
      sub: tower.mode,
      ...BIG,
      press: () => battle.cycleAim(),
    }),
    button('sell', X + HALF + 4, 412, HALF, 92, {
      label: 'Sell',
      sub: `+${Math.round(tower.spent * 0.7)}`,
      ...BIG,
      tone: 'danger',
      press: () => battle.sell(),
    }),
    lowClose(env, 'Close')
  );
  return widgets;
}

function outlook(env: HudEnv): Widget[] {
  const { battle, art } = env;
  const world = battle.world;
  const building = world.phase === 'build';
  const left = world.queue.length + world.enemies.length;
  const widgets: Widget[] = [
    building
      ? heading('Coming next', 'Hold to study')
      : heading(battle.held ? 'Held' : 'Marching', `${left} left`),
  ];
  const counts = waveCounts(world);
  const boss = counts.find(([kind]) => ENEMIES[kind].boss);
  // Bosses first, so they are never pushed off the list.
  const rows = boss ? [boss, ...counts.filter(c => c !== boss)] : counts;
  const claw = building && world.blueprints.has('claw');
  rows.slice(0, claw ? 4 : 6).forEach(([kind, n], i) => {
    const x = X + (i % 2) * (HALF + 4);
    const y = 152 + Math.floor(i / 2) * 94;
    widgets.push({
      id: `foe-${kind}`,
      x,
      y,
      w: HALF,
      h: 91,
      info: enemyInfo(kind),
      press: () => undefined,
      draw(ctx, hot) {
        box(ctx, x, y, HALF, 91, 9, hot ? '#5c4230' : '#2f1e12');
        const def = ENEMIES[kind];
        if (def.boss) frame(ctx, x + 1, y + 1, HALF - 2, 89, 8, C.bad, 2);
        art.toys.portrait(ctx, kind, x + 30, y + 40, def.boss ? 20 : 18);
        text(ctx, `${n}`, x + HALF - 8, y + 30, {
          size: 24,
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
          text(ctx, tag, x + HALF / 2, y + 73, {
            size: 20,
            align: 'center',
            color: def.flying ? C.pencil : C.creamDim,
          });
        }
      },
    });
  });
  // Where the speed buttons will be has to be said, not found out.
  if (building) {
    widgets.push(
      passive('speed-later', X, 440, W, 60, ctx => {
        box(ctx, X, 440, W, 60, 9, '#2f1e12');
        text(ctx, 'Speed and pause', MID, 459, {
          size: 20,
          align: 'center',
          max: W - 6,
        });
        text(ctx, 'once they march', MID, 483, {
          size: 20,
          color: C.creamDim,
          align: 'center',
          max: W - 6,
        });
      })
    );
  }
  if (claw) {
    widgets.push(
      button('hammer', X, 340, W, 92, {
        icon: 'hammer',
        sub: `Pull up ${HAMMER_COST}`,
        size: 34,
        subSize: 20,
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
  return widgets;
}

export function phoneWidgets(env: HudEnv): Widget[] {
  const { battle } = env;
  const selection = battle.selection;
  const tower = battle.tower();
  const bench = passive('bench', SIDE.x, SIDE.y, SIDE.w, SIDE.h, ctx => {
    panel(ctx, SIDE.x, SIDE.y - 4, SIDE.w + 4, SIDE.h + 8, 4);
  });
  const side =
    selection.kind === 'piece'
      ? placing(env)
      : selection.kind === 'cell'
        ? tower
          ? workbench(env, tower)
          : shop(env, selection.cell)
        : [...outlook(env), ...foot(env)];
  return [
    // The bench runs the full height, so it goes down before the top buttons.
    bench,
    ...topBar(env),
    ...side,
    ...drawer(env),
    ...(battle.world.pending ? crestChoice(env) : []),
  ];
}
