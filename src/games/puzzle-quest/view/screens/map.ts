// The chapter page: an illuminated road from the first beast to the boss, with
// the traveller's own page beside it. Also the spellbook.

import { CHAPTERS, chapterDef } from '../../content/chapters';
import { CLASSES, DIFFICULTIES } from '../../content/classes';
import { ENEMY_BY_ID } from '../../content/enemies';
import { RELIC_BY_ID } from '../../content/relics';
import { SPELLS } from '../../content/spells';
import { COLORS } from '../../logic/board';
import { LOADOUT_SIZE, nodeScale, openNodes, type MapNode, type NodeKind, type Run } from '../../logic/campaign';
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

const RELICS_SHOWN = 12;

/** The right-hand page shared by the map and the Endless Margin. */
function travellerPage(run: Run, actions: Actions): { widgets: Widget[]; draw: (c: Ctx, time: number) => void; tip: (c: Ctx, focus: string) => void } {
  const x = 613;
  const relicSpot = (i: number) => ({ x: x + 31 + (i % 4) * 40, y: 296 + Math.floor(i / 4) * 42 });
  const widgets: Widget[] = run.relics.slice(0, RELICS_SHOWN).map((id, i) => {
    const at = relicSpot(i);
    return {
      id: `relic:${i}`,
      x: at.x - 18,
      y: at.y - 18,
      w: 36,
      h: 36,
      enabled: false,
      press: () => undefined,
      draw: (c: Ctx, focused: boolean) => {
        relicMedal(c, id, at.x, at.y, focused ? 19 : 17);
      },
    };
  });
  widgets.push(button('spellbook', x + 9, 464, 164, 54, 'Spellbook', () => actions.go('spellbook')));
  widgets.push(button('close', x + 9, 528, 164, 54, 'Close book', actions.closeBook));
  return {
    widgets,
    draw(c, time) {
      const klass = CLASSES[run.classId];
      page(c, x, 5, 182, 590, 31);
      heading(c, klass.name, x + 91, 28, 23, 'red', 166);
      miniature(c, run.classId, x + 15, 46, 152, 150);
      healthBar(c, x + 17, 208, 148, { hp: run.hp, ghost: run.hp, maxHp: run.maxHp, ward: 0, mana: { ember: 0, tide: 0, leaf: 0, dusk: 0 }, status: { scorch: 0, venom: 0, gag: 0, daze: 0, fury: 0 } }, time);
      icon(c, 'coin', x + 28, 252, 22, '#c98a14');
      text(c, String(run.florins), x + 44, 259, { size: 21, mono: true });
      icon(c, 'candle', x + 118, 250, 26, VERMILION);
      text(c, `x${run.candles}`, x + 133, 259, { size: 21, mono: true });
    },
    tip(c, focus) {
      if (!focus.startsWith('relic:')) return;
      const i = Number(focus.slice(6));
      const relic = RELIC_BY_ID[run.relics[i]];
      if (!relic) return;
      plaque(c, 320, relicSpot(i).y - 50, 286, 102, false);
      text(c, relic.name, 332, relicSpot(i).y - 22, { size: 20, weight: 800, maxWidth: 264 });
      paragraph(c, relic.text, 332, relicSpot(i).y + 6, 264, { size: 20, weight: 500 }, 23);
    },
  };
}

function preview(c: Ctx, run: Run, node: MapNode, again: boolean): void {
  const kind = KIND[node.kind];
  const enemy = node.enemyId ? ENEMY_BY_ID[node.enemyId] : null;
  plaque(c, 36, 472, 544, 112, false);
  if (enemy) {
    miniature(c, enemy.id, 44, 480, 82, 96);
    const hp = Math.round(enemy.hp * DIFFICULTIES[run.difficulty].enemyHp * nodeScale(node));
    text(c, node.kind === 'elite' ? `Gilded ${enemy.name}` : enemy.name, 136, 500, { size: 21, weight: 800, maxWidth: again ? 270 : 434 });
    text(c, `${kind.label}, ${hp} HP`, 136, 525, { size: 20, weight: 700, color: VERMILION });
    paragraph(c, enemy.tip, 136, 551, 436, { size: 20, weight: 500, color: INK }, 23);
  } else {
    c.fillStyle = kind.fill;
    c.beginPath();
    c.arc(86, 528, 34, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = INK;
    c.lineWidth = 2;
    c.stroke();
    icon(c, kind.icon, 86, 528, 36, '#fff1c4');
    text(c, kind.label, 136, 508, { size: 22, weight: 800, maxWidth: again ? 270 : 434 });
    paragraph(c, kind.what, 136, 538, 436, { size: 20, weight: 500, color: INK }, 24);
  }
  if (again) text(c, 'Tap again to go', 570, 500, { size: 20, weight: 800, color: VERMILION, align: 'right' });
}

export function mapScreen(run: Run, actions: Actions, touch: boolean): Screen {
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
      heading(c, `Chapter ${chapter.numeral}`, 132, 46, 22, 'ink', 210);
      heading(c, chapter.title, 132, 78, 25, 'red', 220);
      paragraph(c, chapter.blurb, 476, 44, 214, { size: 20, weight: 600, color: INK_SOFT, align: 'center' }, 23);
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
      if (node) preview(c, run, node, touch && open.includes(node.id) && focus === `node:${node.id}`);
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
    widgets: [button('turn', 176, 456, 260, 60, 'Turn the page', actions.turnPage, { size: 23 }), ...side.widgets],
    initial: 'turn',
    draw(c, _focus, time) {
      surround(c);
      leaf(c, 5, 5, 602, 590, 71);
      title(c, 'THE ENDLESS MARGIN', 306, 62, 32, 540);
      centred(c, 'Each beast is stronger than the last. One fall ends it.', 306, 104, 440, 21);
      miniature(c, bossNext ? CHAPTERS[1 + (depth % 3)].boss : 'grotesque', 221, 162, 170, 196, 'calm', { scaleY: 1 + Math.sin(time * 2) * 0.01 });
      heading(c, `${depth} bound`, 306, 388, 30, 'ink', 300);
      centred(c, bossNext ? 'A master is next.' : `A master in ${4 - (depth % 5)} more.`, 306, 428, 400, 21, VERMILION);
      centred(c, `Your deepest: ${Math.max(model.meta.bestEndless, depth)}`, 306, 548, 400, 20);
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
    const x = 38 + (i % 4) * 182;
    const y = 132 + Math.floor(i / 4) * 190;
    const slot = run.loadout.indexOf(id);
    return card(`spell:${id}`, x, y, 178, 184, () => actions.toggleSpell(id), c => {
      let at = x + 10;
      for (const color of COLORS) {
        const cost = spell.cost[color];
        if (!cost) continue;
        c.drawImage(gemSprite(color).canvas, at, y + 8, 24, 24);
        text(c, String(cost), at + 26, y + 28, { size: 20, mono: true });
        at += 62;
      }
      if (!spell.quick) icon(c, 'hourglass', x + 160, y + 20, 18, VERMILION);
      const after = paragraph(c, spell.name, x + 89, y + 56, 168, { size: 20, weight: 800, align: 'center' }, 21);
      paragraph(c, spell.text, x + 89, after + 3, 170, { size: 20, weight: 500, color: INK_SOFT, align: 'center' }, 21);
      if (slot >= 0) {
        c.strokeStyle = VERMILION;
        c.lineWidth = 3;
        c.strokeRect(x + 4, y + 4, 170, 176);
        c.fillStyle = VERMILION;
        c.fillRect(x + 24, y + 153, 130, 27);
        text(c, `Readied ${slot + 1}`, x + 89, y + 174, { size: 20, weight: 800, color: '#fff6e0', align: 'center' });
      }
    });
  });
  widgets.push(button('done', 300, 518, 200, 56, 'Done', back));
  return {
    widgets,
    initial: 'done',
    back,
    draw(c) {
      surround(c);
      leaf(c, 20, 16, 760, 572, 61);
      title(c, 'SPELLBOOK', 400, 58, 32);
      centred(c, `Ready ${LOADOUT_SIZE} spells. An hourglass ends your turn.`, 400, 108, 700, 21);
      c.fillStyle = GOLD;
      c.fillRect(200, 120, 400, 2);
      c.fillStyle = GOLD_LIGHT;
      c.fillRect(200, 122, 400, 1);
    },
  };
}
