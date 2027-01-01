// The battle screen around the sheet: the title strip, the bench on the right,
// the drawer of blocks below, and the crest choice.

import { CRESTS } from '../content/crests';
import { ENEMIES } from '../content/enemies';
import { BRANCH_B, BLUEPRINTS } from '../content/blueprints';
import { PAINT_INFO } from '../content/pieces';
import { TOWERS, TOWER_KINDS, towerName } from '../content/towers';
import type { BoardArt } from '../render/board';
import { crestMark } from '../render/blocks';
import {
  BOARD,
  C,
  FOOT,
  SIDE,
  box,
  cog,
  frame,
  icon,
  star,
  text,
  wrap,
} from '../render/kit';
import { effectiveStats, type Effective } from '../sim/effective';
import { schedule, waveGroups } from '../sim/waves';
import type { Branch, Enemy, EnemyKind, Piece, Tower } from '../sim/types';
import {
  HAMMER_COST,
  REROLL_COST,
  branchUnlocked,
  handSize,
  mapOf,
  towerCost,
  towerUnlocked,
  upgradeCost,
  type World,
} from '../sim/world';
import type { Battle } from './battle';
import { miniPiece, panel, seenCells } from './common';
import { screenX, screenY, type Layout } from './layout';
import { button, type Info, type Widget } from './widgets';

export interface HudEnv {
  battle: Battle;
  art: BoardArt;
  time: number;
  touch: boolean;
  layout: Layout;
  /** Seconds left of the toy box flinching. */
  hurt?: number;
  toTable(): void;
  help(): void;
}

export const passive = (
  id: string,
  x: number,
  y: number,
  w: number,
  h: number,
  draw: Widget['draw'],
  info?: Info
): Widget => ({ id, x, y, w, h, draw, info });

export function enemyInfo(kind: EnemyKind, live?: Enemy): Info {
  const def = ENEMIES[kind];
  const health = live
    ? `Health ${Math.max(1, Math.ceil(live.hp))}/${live.maxHp}` +
      (live.shield > 0 ? ` and ${live.shield} on the lid` : '')
    : `Takes ${def.bite} from the box`;
  return {
    title: def.name,
    lines: [def.trait, `Beat with: ${def.counter}`, health],
  };
}

export const rate = (s: { rate: number }) => s.rate.toFixed(s.rate < 1 ? 2 : 1);

export function statLine(s: Effective): string {
  return `Hits ${Math.round(s.damage)}, ${rate(s)} a second, reach ${s.range.toFixed(1)}`;
}

// ---- The strip along the top ---------------------------------------------

function topBar(env: HudEnv): Widget[] {
  const { battle } = env;
  const world = battle.world;
  const map = mapOf(world);
  return [
    passive('top', 0, 0, 620, 50, ctx => {
      text(ctx, `${world.mapIndex + 1}. ${map.name}`, 12, 27, {
        size: 23,
        weight: 800,
        face: 'display',
        max: 230,
      });
      const last = map.waves.length;
      const boss = world.enemies.find(e => e.alive && ENEMIES[e.kind].boss);
      if (boss) {
        text(ctx, ENEMIES[boss.kind].name, 312, 16, {
          size: 17,
          align: 'center',
          max: 150,
        });
        box(ctx, 236, 29, 152, 13, 4, 'rgba(10,6,4,0.85)');
        const share = Math.max(0, boss.hp / boss.maxHp);
        box(ctx, 238, 31, 148 * share, 9, 3, C.bad);
      } else {
        const wave =
          world.wave < last
            ? `Wave ${world.wave + 1}/${last}`
            : `Endless +${world.wave - last + 1}`;
        text(ctx, wave, 256, 27, { size: 21 });
      }
      icon(ctx, 'heart', 408, 26, 13, C.bad);
      text(ctx, `${world.keepHp}`, 427, 27, {
        size: 24,
        weight: 800,
        color: world.keepHp <= world.keepMax * 0.3 ? C.bad : C.cream,
      });
      cog(ctx, 500, 26, 13, env.time * 0.6);
      text(ctx, `${world.cogs}`, 520, 27, {
        size: 24,
        weight: 800,
        color: C.brass,
      });
    }),
    button('help', 630, 6, 46, 40, { icon: 'help', press: env.help }),
    button('table', 682, 6, 108, 40, {
      label: 'Maps',
      size: 19,
      press: env.toTable,
      info: {
        title: 'Back to the map table',
        lines: ['Your layout is kept, as it stands between waves.'],
      },
    }),
  ];
}

// ---- The drawer along the bottom -----------------------------------------

/** One block waiting in the drawer or on the shelf. */
export function slot(
  env: HudEnv,
  id: string,
  piece: Piece | null,
  x: number,
  y: number,
  w: number,
  h: number
): Widget {
  const { battle } = env;
  const world = battle.world;
  const shelf = id === 'shelf';
  const chosen =
    !!piece &&
    battle.selection.kind === 'piece' &&
    battle.selection.uid === piece.uid;
  const paint = piece && PAINT_INFO[piece.paint];
  return {
    id,
    x,
    y,
    w,
    h,
    off: world.lays <= 0,
    press: () =>
      shelf ? battle.pressShelf() : battle.pick(Number(id.slice(4))),
    info: {
      title: shelf
        ? paint
          ? `Set aside: ${paint.name} block`
          : 'Set a block aside'
        : `${paint!.name} block`,
      lines: paint
        ? [`${paint.bonus}.`, 'Six in a straight line make a bastion.']
        : ['Hold a block and press here to keep it for later.'],
    },
    draw(ctx, hot) {
      box(ctx, x, y, w, h, 7, chosen ? '#7a5537' : hot ? '#5c4230' : C.panel);
      if (chosen) frame(ctx, x + 1, y + 1, w - 2, h - 2, 6, C.brass, 2.5);
      else if (shelf) {
        ctx.setLineDash([5, 4]);
        frame(ctx, x + 2, y + 2, w - 4, h - 4, 6, C.panelEdge, 1.5);
        ctx.setLineDash([]);
      }
      const big = env.touch;
      // An upright phone's drawer is deeper, and its blocks turn with the sheet.
      const upright = !!env.layout.tall;
      const most = upright ? 34 : big ? 26 : 17;
      if (piece) {
        ctx.globalAlpha = world.lays > 0 ? 1 : 0.35;
        const cells = seenCells(piece.shape, piece.rot, env.layout.grid);
        const wide = Math.max(...cells.map(c => c[0])) + 1;
        const tall = Math.max(...cells.map(c => c[1])) + 1;
        // As large as the slot allows, so it can be told apart on a phone.
        const square = Math.floor(
          Math.min(most, (w - 10) / wide, (h - (big ? 14 : 7)) / tall)
        );
        miniPiece(
          ctx,
          piece.shape,
          piece.rot,
          piece.paint,
          x + w / 2,
          y + h / 2 + 2,
          square,
          env.layout.grid
        );
        ctx.globalAlpha = 1;
      } else {
        text(ctx, 'Aside', x + w / 2, y + h / 2, {
          size: upright ? 30 : big ? 20 : 16,
          color: C.creamDim,
          align: 'center',
        });
      }
      if (!env.touch) {
        text(ctx, shelf ? 'T' : String(Number(id.slice(4)) + 1), x + 5, y + 9, {
          size: 13,
          color: C.creamDim,
        });
      }
    },
  };
}

export function undoInfo(): Info {
  return {
    title: 'Undo',
    lines: ['Take back a block or a tower before the wave starts.'],
  };
}

function drawer(env: HudEnv): Widget[] {
  const { battle } = env;
  const world = battle.world;
  const y = FOOT.y + 2;
  const widgets: Widget[] = [
    passive('foot', 0, FOOT.y - 2, 800, FOOT.h + 2, ctx => {
      box(ctx, 0, FOOT.y - 2, 800, FOOT.h + 2, 0, C.deskDark);
      box(ctx, 0, FOOT.y - 2, 800, 2, 0, C.panelEdge);
    }),
  ];
  for (let i = 0; i < handSize(world); i++) {
    const piece = world.hand[i];
    if (!piece) continue;
    widgets.push(slot(env, `hand${i}`, piece, 6 + i * 66, y, 62, 47));
  }
  widgets.push(
    // Just past the drawer, so a fourth slot pushes it along.
    slot(env, 'shelf', world.shelf, 12 + handSize(world) * 66, y, 62, 47),
    passive('lays', 342, y, 46, 47, ctx => {
      text(ctx, String(world.lays), 365, y + 17, {
        size: 26,
        weight: 800,
        align: 'center',
        color: world.lays > 0 ? C.cream : C.creamDim,
      });
      text(ctx, 'to lay', 365, y + 37, {
        size: 15,
        color: C.creamDim,
        align: 'center',
      });
    })
  );
  const building = world.phase === 'build';
  widgets.push(
    button('undo', 390, y, 52, 47, {
      icon: 'undo',
      tone: 'quiet',
      off: !building || !world.history.length,
      press: () => battle.undo(),
      info: undoInfo(),
    })
  );
  ([1, 2, 3] as const).forEach((speed, i) =>
    widgets.push(
      button(`speed${speed}`, 448 + i * 42, y, 40, 47, {
        label: `${speed}x`,
        size: 19,
        tone: 'quiet',
        active: !battle.held && battle.speed === speed,
        press: () => battle.setSpeed(speed),
      })
    )
  );
  widgets.push(
    button('hold', 576, y, 48, 47, {
      icon: 'hold',
      tone: 'quiet',
      active: battle.held,
      press: () => battle.hold(),
      info: holdInfo(),
    })
  );
  const left = world.queue.length + world.enemies.length;
  widgets.push(
    building
      ? button('march', 632, y, 162, 47, {
          icon: 'march',
          label: 'March',
          size: 22,
          tone: 'go',
          press: () => battle.march(),
          info: marchInfo(),
        })
      : passive('marching', 632, y, 162, 47, ctx => {
          box(ctx, 632, y, 162, 47, 7, C.panel);
          text(ctx, battle.held ? 'Held' : `${left} left`, 713, y + 24, {
            size: 21,
            align: 'center',
            color: C.creamDim,
          });
        })
  );
  return widgets;
}

export const holdInfo = (): Info => ({
  title: 'Hold the clock',
  lines: ['Freeze the march and keep building.'],
});

export const marchInfo = (): Info => ({
  title: 'Start the wave',
  lines: ['Once they march, blocks can no longer be undone.'],
});

// ---- The bench on the right ----------------------------------------------

const X = SIDE.x + 7;
const W = SIDE.w - 14;
const MID = SIDE.x + SIDE.w / 2;

const heading = (value: string, sub?: string): Widget =>
  passive('heading', X, SIDE.y + 6, W, 40, ctx => {
    text(ctx, value, MID, SIDE.y + (sub ? 18 : 23), {
      size: 21,
      weight: 800,
      face: 'display',
      align: 'center',
      max: W,
    });
    if (sub) {
      text(ctx, sub, MID, SIDE.y + 40, {
        size: 16,
        color: C.creamDim,
        align: 'center',
        max: W,
      });
    }
  });

function placing(env: HudEnv): Widget[] {
  const { battle } = env;
  const piece = battle.heldPiece();
  if (!piece) return [];
  const ghost = battle.ghost();
  const check = ghost?.check;
  const paint = PAINT_INFO[piece.paint];
  return [
    heading(paint.name, paint.short),
    passive('preview', X, 108, W, 110, ctx => {
      miniPiece(ctx, piece.shape, piece.rot, piece.paint, MID, 162, 22);
    }),
    passive('way', X, 224, W, 130, ctx => {
      if (!check) {
        const hint = env.touch ? 'Tap the sheet' : 'Point at the sheet';
        text(ctx, hint, MID, 250, { size: 17, align: 'center', max: W });
      } else if (check.ok) {
        const doors = check.after.length;
        text(ctx, 'Way to box', MID, 236, {
          size: 18,
          color: C.creamDim,
          align: 'center',
        });
        check.after.forEach((after, i) => {
          const gain = after - check.before[i];
          const at = 262 + i * 30;
          const label = `${doors > 1 ? `${i + 1}:  ` : ''}${after}`;
          // No change is no news: the length stands alone, in the middle.
          text(ctx, label, gain ? MID - 12 : MID, at, {
            size: 26,
            weight: 800,
            align: 'center',
          });
          const change = !gain ? '' : gain > 0 ? `+${gain}` : `${gain}`;
          text(ctx, change, MID + 40, at, {
            size: 20,
            weight: 800,
            align: 'center',
            color: gain > 0 ? C.good : C.bad,
          });
        });
      } else {
        icon(ctx, 'cross', MID, 242, 14, C.bad);
        wrap(ctx, check.why, W - 6, 18, 700).forEach((line, i) =>
          text(ctx, line, MID, 274 + i * 22, {
            size: 18,
            color: C.bad,
            align: 'center',
          })
        );
      }
    }),
    button('rotate', X, 380, W, 46, {
      icon: 'turn',
      label: env.touch ? 'Turn' : 'Turn (R)',
      press: () => battle.rotate(),
    }),
    button('place', X, 432, W, 56, {
      icon: 'tick',
      label: 'Lay it',
      size: 22,
      tone: 'go',
      off: !check?.ok,
      press: () => {
        if (!battle.place() && !check) battle.say('Aim at the sheet first');
      },
    }),
    button('cancel', X, 494, W, 44, {
      icon: 'cross',
      label: 'Put back',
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
  const widgets: Widget[] = [
    heading('Add a tower', `${paint.name} ${paint.short}`),
  ];
  TOWER_KINDS.forEach((kind, i) => {
    const def = TOWERS[kind];
    const x = X + (i % 2) * 75;
    const y = 106 + Math.floor(i / 2) * 108;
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
      w: 71,
      h: 102,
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
        box(ctx, x, y + 3, 71, 99, 8, '#2a1b10');
        box(ctx, x, y, 71, 99, 8, hot ? '#6e4c31' : '#56392a');
        ctx.globalAlpha = unlocked && world.cogs >= cost ? 1 : 0.4;
        // Small enough that the mallet's swung head stays inside the card.
        art.towers.portrait(ctx, kind, 1, null, x + 36, y + 38, 0.85);
        text(ctx, def.name, x + 35, y + 68, {
          size: 16,
          align: 'center',
          max: 66,
        });
        ctx.globalAlpha = 1;
        if (unlocked) {
          cog(ctx, x + 18, y + 87, 7);
          text(ctx, String(cost), x + 29, y + 88, {
            size: 17,
            weight: 800,
            color: world.cogs >= cost ? C.brass : C.short,
          });
        } else {
          icon(ctx, 'lock', x + 36, y + 38, 14);
          text(ctx, `Sheet ${def.from}`, x + 35, y + 88, {
            size: 14,
            align: 'center',
            color: C.creamDim,
          });
        }
        if (!env.touch) {
          text(ctx, String(i + 1), x + 6, y + 10, {
            size: 13,
            color: C.creamDim,
          });
        }
      },
    });
  });
  widgets.push(
    button('close', X, 494, W, 44, {
      icon: 'cross',
      label: 'Close',
      tone: 'quiet',
      press: () => battle.clear(),
    })
  );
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
      100,
      W,
      120,
      ctx => {
        art.towers.portrait(
          ctx,
          tower.kind,
          tower.level,
          tower.branch,
          MID - 40,
          129,
          0.95
        );
        for (let i = 0; i < 3; i++) {
          star(
            ctx,
            MID + 6 + i * 22,
            127,
            9,
            i < tower.level ? C.brass : '#6a4a33',
            C.ink
          );
        }
        const rows: Array<[string, string]> = [
          ['Hits', String(Math.round(stats.damage))],
          ['A second', rate(stats)],
          ['Reach', stats.range.toFixed(1)],
        ];
        rows.forEach(([label, value], i) => {
          text(ctx, label, X + 8, 164 + i * 23, {
            size: 16,
            color: C.creamDim,
          });
          text(ctx, value, X + W - 8, 164 + i * 23, {
            size: 20,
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
      button('up', X, 238, W, 62, {
        icon: 'up',
        label: env.touch ? 'Upgrade' : 'Upgrade (U)',
        sub: `${cost} cogs`,
        subColor: world.cogs < cost ? C.short : C.brass,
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
        button(`up-${branch}`, X, 238 + i * 68, W, 62, {
          icon: open ? 'up' : 'lock',
          label: b.name,
          sub: open ? `${b.cost} cogs` : 'Blueprint',
          subColor: open && world.cogs < b.cost ? C.short : C.brass,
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
      passive('finished', X, 238, W, 130, ctx => {
        wrap(ctx, b.note, W - 8, 17, 700).forEach((line, i) =>
          text(ctx, line, MID, 260 + i * 22, { size: 17, align: 'center' })
        );
      })
    );
  }
  widgets.push(
    button('aim', X, 390, W, 46, {
      label: `Aim: ${tower.mode}`,
      press: () => battle.cycleAim(),
      info: {
        title: 'Which toy it picks',
        lines: ['First in line, strongest, closest or weakest.'],
      },
    }),
    button('sell', X, 442, W, 46, {
      icon: 'sell',
      label: `Sell +${Math.round(tower.spent * 0.7)}`,
      tone: 'danger',
      press: () => battle.sell(),
    }),
    button('close', X, 494, W, 44, {
      icon: 'cross',
      label: 'Close',
      tone: 'quiet',
      press: () => battle.clear(),
    })
  );
  return widgets;
}

/** What is coming in this wave, or still to be stopped. */
export function waveCounts(world: World): Array<[EnemyKind, number]> {
  const counts = new Map<EnemyKind, number>();
  const add = (kind: EnemyKind) =>
    counts.set(kind, (counts.get(kind) ?? 0) + 1);
  if (world.phase === 'build') {
    const groups = waveGroups(world.mapIndex, world.wave);
    for (const s of schedule(groups, world.layout.entries.length)) add(s.kind);
  } else {
    for (const s of world.queue) add(s.kind);
    for (const e of world.enemies) if (e.alive) add(e.kind);
  }
  return [...counts];
}

function outlook(env: HudEnv): Widget[] {
  const { battle, art } = env;
  const world = battle.world;
  const building = world.phase === 'build';
  const widgets: Widget[] = [
    heading(
      building ? 'Coming next' : 'Marching',
      env.touch ? 'Hold one to study it' : 'Point at one to study it'
    ),
  ];
  const counts = waveCounts(world);
  const boss = counts.find(([kind]) => ENEMIES[kind].boss);
  // Bosses first, so they are never pushed off the list.
  const rows = boss ? [boss, ...counts.filter(c => c !== boss)] : counts;
  rows.slice(0, 6).forEach(([kind, n], i) => {
    const y = 106 + i * 48;
    widgets.push({
      id: `foe-${kind}`,
      x: X,
      y,
      w: W,
      h: 45,
      info: enemyInfo(kind),
      press: () => undefined,
      draw(ctx, hot) {
        box(ctx, X, y, W, 45, 8, hot ? '#5c4230' : '#2f1e12');
        if (ENEMIES[kind].boss)
          frame(ctx, X + 1, y + 1, W - 2, 43, 7, C.bad, 2);
        const radius = ENEMIES[kind].boss ? 17 : 13;
        art.toys.portrait(ctx, kind, X + 24, y + 24, radius, env.time);
        text(ctx, `x${n}`, X + 46, y + 23, { size: 22, weight: 800 });
        const def = ENEMIES[kind];
        const tag = def.flying
          ? 'flies'
          : def.armour
            ? 'tin'
            : def.shield
              ? 'lid'
              : '';
        if (tag) {
          text(ctx, tag, X + W - 7, y + 23, {
            size: 15,
            align: 'right',
            color: def.flying ? C.pencil : C.creamDim,
          });
        }
      },
    });
  });
  if (building && rows.length <= 4) {
    const later = [
      ...new Set(waveGroups(world.mapIndex, world.wave + 1).map(g => g.kind)),
    ];
    const last = !world.endless && world.wave + 1 >= mapOf(world).waves.length;
    if (!last) {
      const top = 112 + rows.length * 48;
      widgets.push(
        passive('later', X, top, W, 22, ctx => {
          text(ctx, 'Then', MID, top + 10, {
            size: 17,
            color: C.creamDim,
            align: 'center',
          });
        })
      );
      later.slice(0, 4).forEach((kind, i) => {
        const x = X + (i % 2) * 75;
        const y = top + 24 + Math.floor(i / 2) * 46;
        widgets.push({
          id: `later-${kind}`,
          x,
          y,
          w: 71,
          h: 43,
          info: enemyInfo(kind),
          press: () => undefined,
          draw(ctx, hot) {
            box(ctx, x, y, 71, 43, 8, hot ? '#5c4230' : 'rgba(47,30,18,0.6)');
            const radius = ENEMIES[kind].boss ? 17 : 13;
            art.toys.portrait(ctx, kind, x + 35, y + 23, radius, env.time);
          },
        });
      });
    }
  }
  if (building) {
    widgets.push(
      button('reroll', X, 440, W, 46, {
        icon: 'dice',
        label: `New blocks ${REROLL_COST}`,
        size: 16,
        tone: 'quiet',
        off: world.cogs < REROLL_COST || world.lays <= 0,
        press: () => battle.reroll(),
        info: {
          title: 'Draw fresh blocks',
          lines: [`Swap the whole drawer for ${REROLL_COST} cogs.`],
        },
      })
    );
    if (world.blueprints.has('claw')) {
      widgets.push(
        button('hammer', X, 492, W, 46, {
          icon: 'hammer',
          label: `Pull up ${HAMMER_COST}`,
          size: 16,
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
  }
  return widgets;
}

// ---- The crest of a new bastion -------------------------------------------

export function crestChoice(env: HudEnv): Widget[] {
  const { battle, layout } = env;
  const pending = battle.world.pending;
  if (!pending) return [];
  // Centred over the sheet, wherever this layout puts it.
  const vx = screenX(layout, BOARD.x);
  const vy = screenY(layout, BOARD.y);
  const vw = BOARD.w * layout.scale;
  const vh = BOARD.h * layout.scale;
  const mid = vx + vw / 2;
  const note = layout.touch ? 20 : 18;
  const widgets: Widget[] = [
    passive('veil', vx, vy, vw, vh, ctx => {
      ctx.fillStyle = 'rgba(8,14,30,0.6)';
      ctx.fillRect(vx, vy, vw, vh);
      panel(ctx, mid - 238, 160, 476, 270, 14);
      text(ctx, 'A bastion! Choose its crest', mid, 190, {
        size: 24,
        weight: 800,
        face: 'display',
        align: 'center',
        max: 446,
      });
    }),
  ];
  pending.offers.forEach((crest, i) => {
    const x = mid - 216 + i * 220;
    const y = 220;
    const def = CRESTS[crest];
    widgets.push({
      id: `crest${i}`,
      x,
      y,
      w: 212,
      h: 196,
      press: () => battle.crest(crest),
      draw(ctx, hot) {
        box(ctx, x, y + 4, 212, 192, 10, '#2a1b10');
        box(ctx, x, y, 212, 192, 10, hot ? '#7a5537' : '#5c3f2b');
        frame(ctx, x + 2, y + 2, 208, 188, 9, def.color, 3);
        crestMark(ctx, crest, x + 106, y + 42, 26);
        text(ctx, def.name, x + 106, y + 92, {
          size: 22,
          weight: 800,
          align: 'center',
          max: 196,
        });
        wrap(ctx, def.note, 196, note, 600).forEach((line, n) =>
          text(ctx, line, x + 106, y + 122 + n * (note + 4), {
            size: note,
            weight: 600,
            align: 'center',
          })
        );
      },
    });
  });
  return widgets;
}

export function deskWidgets(env: HudEnv): Widget[] {
  const { battle } = env;
  const world = battle.world;
  const selection = battle.selection;
  const tower = battle.tower();
  const bench = passive('bench', SIDE.x, SIDE.y, SIDE.w, SIDE.h, ctx => {
    panel(ctx, SIDE.x, SIDE.y, SIDE.w, SIDE.h);
  });
  const side =
    selection.kind === 'piece'
      ? placing(env)
      : selection.kind === 'cell'
        ? tower
          ? workbench(env, tower)
          : shop(env, selection.cell)
        : outlook(env);
  return [
    ...topBar(env),
    bench,
    ...side,
    ...drawer(env),
    ...(world.pending ? crestChoice(env) : []),
  ];
}
