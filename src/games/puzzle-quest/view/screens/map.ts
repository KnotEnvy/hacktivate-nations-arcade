// The chapter page: an illuminated road from the first beast to the boss, with
// the traveller's own page beside it. Also the spellbook.

import { CHAPTERS, chapterDef } from '../../content/chapters';
import { CLASSES } from '../../content/classes';
import { ENEMY_BY_ID } from '../../content/enemies';
import { RELIC_BY_ID } from '../../content/relics';
import { SPELLS } from '../../content/spells';
import { COLORS } from '../../logic/board';
import { LOADOUT_SIZE, openNodes, type MapNode, type NodeKind, type Run } from '../../logic/campaign';
import { gemSprite } from '../../render/gems';
import { goldFill, icon, plaque, vine, type Icon } from '../../render/ornaments';
import { miniature } from '../../render/portraits';
import { heading } from '../../render/quill';
import { paragraph, text } from '../../render/text';
import { GOLD, GOLD_DARK, GOLD_LIGHT, INK, INK_SOFT, VERMILION } from '../../render/theme';
import type { Widget } from '../../ui/widgets';
import { healthBar, page, relicMedal } from '../panels';
import { button, card, centred, leaf, surround, title, type Actions, type Ctx, type Model, type Screen } from './common';

const KIND: Record<NodeKind, { icon: Icon; fill: string; label: string; what: string }> = {
  fight: { icon: 'sword', fill: '#f3e6c2', label: 'A beast', what: '' },
  elite: { icon: 'crown', fill: '#f0b429', label: 'A gilded beast', what: 'Harder, and it guards a relic.' },
  shrine: { icon: 'candle', fill: '#24438c', label: 'A wayside shrine', what: 'Rest, keep a vigil or study a new spell.' },
  merchant: { icon: 'purse', fill: '#2f7a4c', label: 'A pedlar', what: 'Spend florins on relics, spells and candles.' },
  event: { icon: 'quest', fill: '#6a3d9a', label: 'Something in the margin', what: 'A choice, with a price or a prize.' },
  boss: { icon: 'wyrm', fill: '#9c3b23', label: 'Master of the chapter', what: '' },
};

const nodeSpot = (node: MapNode): { x: number; y: number } => ({
  x: 72 + node.x * 470,
  y: node.kind === 'boss' ? 92 : 436 - node.layer * 68,
});

/** The right-hand page shared by the map and the Endless Margin. */
function travellerPage(run: Run, actions: Actions): { widgets: Widget[]; draw: (c: Ctx, time: number) => void; tip: (c: Ctx, focus: string) => void } {
  const x = 613;
  const relicSpot = (i: number) => ({ x: x + 27 + (i % 5) * 33, y: 388 + Math.floor(i / 5) * 33 });
  const widgets: Widget[] = run.relics.slice(0, 15).map((id, i) => {
    const at = relicSpot(i);
    return {
      id: `relic:${i}`,
      x: at.x - 15,
      y: at.y - 15,
      w: 30,
      h: 30,
      enabled: false,
      press: () => undefined,
      draw: (c: Ctx, focused: boolean) => {
        relicMedal(c, id, at.x, at.y, focused ? 16 : 14);
      },
    };
  });
  widgets.push(button('spellbook', x + 9, 494, 164, 42, 'Spellbook', () => actions.go('spellbook')));
  widgets.push(button('close', x + 9, 544, 164, 40, 'Close the book', actions.closeBook, { size: 14 }));
  return {
    widgets,
    draw(c, time) {
      const klass = CLASSES[run.classId];
      page(c, x, 5, 182, 590, 31);
      heading(c, klass.name, x + 91, 27, 17, 'red', 160);
      miniature(c, run.classId, x + 15, 42, 152, 156);
      healthBar(c, x + 17, 208, 148, { hp: run.hp, ghost: run.hp, maxHp: run.maxHp, ward: 0, mana: { ember: 0, tide: 0, leaf: 0, dusk: 0 }, status: { scorch: 0, venom: 0, gag: 0, daze: 0, fury: 0 } }, time);
      icon(c, 'coin', x + 24, 246, 17, '#c98a14');
      text(c, String(run.florins), x + 37, 252, { size: 16, mono: true });
      icon(c, 'candle', x + 106, 245, 20, VERMILION);
      text(c, `${run.candles} left`, x + 118, 252, { size: 13, mono: true });
      run.loadout.forEach((id, i) => {
        const y = 272 + i * 21;
        text(c, SPELLS[id].name, x + 14, y + 4, { size: 13, weight: 700, maxWidth: 122 });
        let at = x + 154;
        for (const color of [...COLORS].reverse()) {
          if (!SPELLS[id].cost[color]) continue;
          c.drawImage(gemSprite(color).canvas, at, y - 9, 17, 17);
          at -= 17;
        }
      });
      text(c, run.relics.length ? 'Relics' : 'No relics yet', x + 91, 368, { size: 13, weight: 700, color: INK_SOFT, align: 'center' });
    },
    tip(c, focus) {
      if (!focus.startsWith('relic:')) return;
      const i = Number(focus.slice(6));
      const relic = RELIC_BY_ID[run.relics[i]];
      if (!relic) return;
      plaque(c, 388, relicSpot(i).y - 40, 218, 80, false);
      text(c, relic.name, 399, relicSpot(i).y - 18, { size: 14, weight: 800 });
      paragraph(c, relic.text, 399, relicSpot(i).y + 1, 198, { size: 13, weight: 500 }, 16);
    },
  };
}

function preview(c: Ctx, run: Run, node: MapNode): void {
  const kind = KIND[node.kind];
  const enemy = node.enemyId ? ENEMY_BY_ID[node.enemyId] : null;
  plaque(c, 36, 482, 544, 96, false);
  if (enemy) {
    miniature(c, enemy.id, 46, 487, 80, 86);
    text(c, node.kind === 'elite' ? `Gilded ${enemy.name}` : enemy.name, 138, 506, { size: 17, weight: 800 });
    const hp = Math.round(enemy.hp * (node.kind === 'elite' ? 1.25 : 1) * (run.difficulty === 'novice' ? 0.8 : run.difficulty === 'master' ? 1.2 : 1));
    text(c, `${kind.label}, ${hp} health`, 138, 524, { size: 13, weight: 700, color: VERMILION });
    paragraph(c, enemy.tip, 138, 545, 428, { size: 13, weight: 500, color: INK_SOFT }, 16);
  } else {
    c.fillStyle = kind.fill;
    c.beginPath();
    c.arc(86, 530, 30, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = INK;
    c.lineWidth = 2;
    c.stroke();
    icon(c, kind.icon, 86, 530, 32, '#fff1c4');
    text(c, kind.label, 138, 522, { size: 17, weight: 800 });
    paragraph(c, kind.what, 138, 544, 428, { size: 13, weight: 500, color: INK_SOFT }, 16);
  }
}

export function mapScreen(run: Run, actions: Actions): Screen {
  const side = travellerPage(run, actions);
  const chapter = chapterDef(run.chapter);
  const open = openNodes(run);
  const visited = new Set(run.visited);

  const widgets: Widget[] = run.map.map(node => {
    const at = nodeSpot(node);
    const boss = node.kind === 'boss';
    const r = boss ? 42 : 23;
    const isOpen = open.includes(node.id);
    return {
      id: `node:${node.id}`,
      x: at.x - r,
      y: at.y - r,
      w: r * 2,
      h: r * 2,
      enabled: isOpen,
      press: () => actions.enter(node.id),
      draw: (c: Ctx, focused: boolean) => {
        const kind = KIND[node.kind];
        const done = visited.has(node.id);
        const lift = focused ? 3 : 0;
        c.save();
        c.globalAlpha = isOpen || done || boss ? 1 : 0.72;
        if (isOpen || focused) {
          c.strokeStyle = focused ? '#ffffff' : VERMILION;
          c.lineWidth = 3.5;
          c.beginPath();
          c.arc(at.x, at.y - lift, r + 5, 0, Math.PI * 2);
          c.stroke();
        }
        c.beginPath();
        c.arc(at.x, at.y - lift, r, 0, Math.PI * 2);
        c.fillStyle = goldFill(c, at.x - r, at.y - r, r * 2, r * 2);
        c.fill();
        c.strokeStyle = INK;
        c.lineWidth = 1.6;
        c.stroke();
        if (boss && node.enemyId) {
          miniature(c, node.enemyId, at.x - 30, at.y - 36 - lift, 60, 72);
        } else {
          c.beginPath();
          c.arc(at.x, at.y - lift, r - 5, 0, Math.PI * 2);
          c.fillStyle = done ? '#8d7c5c' : kind.fill;
          c.fill();
          c.stroke();
          const dark = done || (node.kind !== 'fight' && node.kind !== 'elite');
          icon(c, kind.icon, at.x, at.y - lift, 21, dark ? '#fff1c4' : INK);
        }
        c.restore();
        if (run.at === node.id) miniature(c, run.classId, at.x + r - 4, at.y - 34, 34, 42);
      },
    };
  });

  const first = open.length ? `node:${open[0]}` : 'spellbook';
  return {
    widgets: [...widgets, ...side.widgets],
    initial: first,
    draw(c, focus, time) {
      surround(c);
      leaf(c, 5, 5, 602, 590, 53 + run.chapter);
      c.fillStyle = chapter.ground;
      c.globalAlpha = 0.4;
      c.fillRect(24, 24, 564, 552);
      c.globalAlpha = 1;
      heading(c, `Chapter ${chapter.numeral}`, 132, 44, 17, 'ink', 200);
      heading(c, chapter.title, 132, 70, 20, 'red', 210);
      paragraph(c, chapter.blurb, 476, 46, 190, { size: 13, weight: 600, color: INK_SOFT, align: 'center' }, 16);
      vine(c, 40, 118, 40, 462, run.chapter * 13);
      vine(c, 572, 118, 572, 462, run.chapter * 17);

      // The road: walked stretches in red, open ones solid, the rest dotted.
      for (const node of run.map) {
        const a = nodeSpot(node);
        for (const id of node.next) {
          const target = run.map[id];
          const b = nodeSpot(target);
          const walked = visited.has(node.id) && visited.has(id);
          const ahead = run.at === node.id && open.includes(id);
          c.strokeStyle = walked ? VERMILION : ahead ? GOLD_DARK : 'rgba(80,50,20,0.55)';
          c.lineWidth = walked || ahead ? 4 : 2;
          c.setLineDash(walked || ahead ? [] : [5, 6]);
          c.beginPath();
          c.moveTo(a.x, a.y);
          c.bezierCurveTo(a.x, (a.y + b.y) / 2, b.x, (a.y + b.y) / 2, b.x, b.y);
          c.stroke();
        }
      }
      c.setLineDash([]);
      side.draw(c, time);

      const id = focus.startsWith('node:') ? Number(focus.slice(5)) : (open[0] ?? run.at ?? 0);
      const node = run.map[id];
      if (node) preview(c, run, node);
    },
    overlay(c, focus) {
      side.tip(c, focus);
    },
  };
}

export function endlessScreen(run: Run, model: Model, actions: Actions): Screen {
  const side = travellerPage(run, actions);
  const depth = run.endless ?? 0;
  const bossNext = depth % 5 === 4;
  return {
    widgets: [button('turn', 176, 448, 260, 58, 'Turn the page', actions.turnPage, { size: 20 }), ...side.widgets],
    initial: 'turn',
    draw(c, _focus, time) {
      surround(c);
      leaf(c, 5, 5, 602, 590, 71);
      title(c, 'THE ENDLESS MARGIN', 306, 66, 30, 540);
      centred(c, 'Past the last page the beasts keep coming, each stronger than the one before. One fall ends it.', 306, 108, 420, 15);
      miniature(c, bossNext ? CHAPTERS[1 + (depth % 3)].boss : 'grotesque', 221, 162, 170, 196, 'calm', { scaleY: 1 + Math.sin(time * 2) * 0.01 });
      heading(c, `${depth} bound`, 306, 388, 26, 'ink', 300);
      centred(c, bossNext ? 'A master waits on the next leaf.' : `A master in ${4 - (depth % 5)} more.`, 306, 424, 400, 15, VERMILION);
      centred(c, `Your deepest: ${Math.max(model.meta.bestEndless, depth)}`, 306, 536, 400, 14);
      side.draw(c, time);
    },
    overlay(c, focus) {
      side.tip(c, focus);
    },
  };
}

export function spellbookScreen(run: Run, actions: Actions): Screen {
  const back = () => actions.go('campaign');
  const widgets: Widget[] = run.spells.map((id, i) => {
    const spell = SPELLS[id];
    const x = 40 + (i % 4) * 182;
    const y = 140 + Math.floor(i / 4) * 178;
    const slot = run.loadout.indexOf(id);
    return card(`spell:${id}`, x, y, 174, 164, () => actions.toggleSpell(id), c => {
      let at = x + 10;
      for (const color of COLORS) {
        const cost = spell.cost[color];
        if (!cost) continue;
        c.drawImage(gemSprite(color).canvas, at, y + 8, 20, 20);
        text(c, String(cost), at + 22, y + 23, { size: 14, mono: true });
        at += 46;
      }
      if (!spell.quick) icon(c, 'hourglass', x + 158, y + 18, 15, VERMILION);
      text(c, spell.name, x + 87, y + 50, { size: 14, weight: 800, align: 'center', maxWidth: 160 });
      paragraph(c, spell.text, x + 87, y + 72, 154, { size: 13, weight: 500, color: INK_SOFT, align: 'center' }, 16);
      if (slot >= 0) {
        c.strokeStyle = VERMILION;
        c.lineWidth = 3;
        c.strokeRect(x + 4, y + 4, 166, 156);
        c.fillStyle = VERMILION;
        c.fillRect(x + 30, y + 136, 114, 22);
        text(c, `Readied, key ${slot + 1}`, x + 87, y + 152, { size: 13, weight: 800, color: '#fff6e0', align: 'center' });
      }
    });
  });
  widgets.push(button('done', 300, 516, 200, 48, 'Done', back, { size: 18 }));
  return {
    widgets,
    initial: 'done',
    back,
    draw(c) {
      surround(c);
      leaf(c, 20, 20, 760, 560, 61);
      title(c, 'SPELLBOOK', 400, 68, 30);
      centred(c, `Ready up to ${LOADOUT_SIZE} spells: ${run.loadout.length} readied. An hourglass marks a spell that ends your turn.`, 400, 108, 660, 14);
      c.fillStyle = GOLD;
      c.fillRect(200, 121, 400, 2);
      c.fillStyle = GOLD_LIGHT;
      c.fillRect(200, 123, 400, 1);
    },
  };
}
