// Plays the story start to finish with a stand-in player, growing the save the
// way a person would, so balance can be measured. Used by tests only.

import { playBattle, type Blind, type Policy } from '../battle/bot';
import { HEROES } from '../content/heroes';
import { NODE_BY_ID, REGIONS } from '../content/regions';
import { BRUSHES, CHARMS } from '../content/gear';
import {
  buy,
  claim,
  equipCharm,
  finishScene,
  learn,
  levelFor,
  nodeBattle,
  oilForBattle,
  puzzleXp,
  regionOpen,
} from '../progress/campaign';
import { freshSave, type SaveData } from '../progress/save';
import type { Difficulty } from '../battle/types';

/** Spend oil the way a sensible shopper would: the cheapest new thing first. */
const shop = (save: SaveData) => {
  const wares = [
    ...Object.values(CHARMS).map(w => ({ kind: 'charm' as const, ...w, owned: save.charms })),
    ...Object.values(BRUSHES).map(w => ({ kind: 'brush' as const, ...w, owned: save.brushes })),
  ]
    .filter(w => w.price && !w.owned.includes(w.id) && regionOpen(save, w.from))
    .sort((a, b) => a.price - b.price);
  for (const w of wares) {
    if (buy(save, w.kind, w.id) && w.kind === 'brush') save.brush = w.id;
  }
};

const prepare = (save: SaveData) => {
  shop(save);
  for (const id of save.party) {
    // Spend points as they arrive, cheapest first.
    const tree = [...HEROES[id].tree].sort((a, b) => a.tier - b.tier);
    for (const node of tree) learn(save, id, node);
    const spare = save.charms.find(
      c => !Object.values(save.heroes).some(h => h.charm === c)
    );
    if (spare && !save.heroes[id].charm) equipCharm(save, id, spare);
  }
};

export interface RegionReport {
  region: string;
  level: number;
  battles: number;
  turns: number;
  bossTurns: number;
  /** Mean share of party health left after a win. */
  health: number;
  losses: number;
  /** Fights the stand-in never won, in five tries. */
  walls: string[];
  /** The node of every lost try, to find where a road is too steep. */
  fell: string[];
}

export function simulateCampaign(
  difficulty: Difficulty,
  policy: Policy,
  seed = 1,
  sides = true,
  blind: Blind = {}
): RegionReport[] {
  const save = freshSave();
  save.difficulty = difficulty;
  const reports: RegionReport[] = [];
  for (const region of REGIONS) {
    const report = {
      region: region.name,
      level: 0,
      battles: 0,
      turns: 0,
      bossTurns: 0,
      health: 0,
      losses: 0,
      walls: [] as string[],
      fell: [] as string[],
    };
    // Road first, taking each side path as soon as it opens.
    const order = [...region.nodes].sort((a, b) => {
      const rank = (n: typeof a) =>
        n.side ? Number(n.from!.split('-')[1]) + 0.5 : Number(n.id.split('-')[1]);
      return rank(a) - rank(b);
    });
    for (const node of order) {
      if (node.side && !sides) continue;
      if (node.scene) {
        finishScene(save, node.scene);
        claim(save, node, 0, 0);
        continue;
      }
      if (node.puzzle) {
        claim(save, node, puzzleXp(node.puzzle), 0);
        continue;
      }
      if (!node.foes) {
        claim(save, node, 0, 0);
        continue;
      }
      prepare(save);
      let tries = 0;
      for (;;) {
        const state = nodeBattle(
          save,
          NODE_BY_ID.get(node.id)!,
          region.index,
          seed * 1009 + report.battles * 31 + tries
        );
        const bout = playBattle(state, policy, seed + tries, 24, 60, blind);
        if (bout.result === 'win' || tries >= 4) {
          report.battles++;
          report.turns += bout.turns;
          if (node.kind === 'boss') report.bossTurns = bout.turns;
          report.health += bout.health;
          if (bout.result !== 'win') {
            report.losses++;
            report.walls.push(`${node.id} ${node.foes.join('+')}`);
          }
          claim(save, node, bout.xp, oilForBattle(region.index, node.foes.length));
          break;
        }
        report.losses++;
        report.fell.push(node.id);
        tries++;
      }
    }
    finishScene(save, region.after);
    report.level = levelFor(save.xp);
    report.turns /= report.battles;
    report.health /= report.battles;
    reports.push(report);
  }
  return reports;
}
