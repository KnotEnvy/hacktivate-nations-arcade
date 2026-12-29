// The same pages of the book, set for a phone held upright: stacked, larger,
// and with every button where a thumb can find it. Buttons keep their ids and
// call the same actions as on the 4:3 pages.

import { CHAPTERS, chapterDef } from '../../content/chapters';
import { CLASSES, CLASS_IDS, DIFFICULTIES, DIFFICULTY_IDS } from '../../content/classes';
import { ENEMY_BY_ID } from '../../content/enemies';
import { EVENT_BY_ID } from '../../content/events';
import { RELIC_BY_ID } from '../../content/relics';
import { SPELLS } from '../../content/spells';
import { COLORS } from '../../logic/board';
import { LOADOUT_SIZE, nodeById, nodeScale, openNodes, type Card, type MapNode, type Run, type Ware } from '../../logic/campaign';
import { gemSprite, specialSprite } from '../../render/gems';
import { goldFill, icon, plaque } from '../../render/ornaments';
import { figure, miniature } from '../../render/portraits';
import { heading } from '../../render/quill';
import { paragraph, text } from '../../render/text';
import { ALARM_INK, GOLD, INK, INK_SOFT, VERMILION } from '../../render/theme';
import type { Widget } from '../../ui/widgets';
import { healthBar, page, relicMedal, relicNote } from '../panels';
import { banner, button, card, leaf, surround, title, type Actions, type Ctx, type Model, type Screen } from './common';
import { KIND } from './map';
import { EVENT_ART, costGems, roundel, shrineChoices, wareInfo } from './rooms';
import { LEGEND, RULES, beast, howtoNotes, roseWindow } from './title';

const big = (id: string, x: number, y: number, w: number, h: number, label: string, press: () => void, look: { detail?: string; enabled?: boolean } = {}): Widget =>
  button(id, x, y, w, h, label, press, { ...look, size: 32 });

/** A centred paragraph; returns the baseline after it. */
const centred = (c: Ctx, value: string, y: number, width = 700, size = 30, color: string = INK): number =>
  paragraph(c, value, 400, y, width, { size, weight: 600, align: 'center', color }, size * 1.25);

export function titleTall(model: Model, actions: Actions, H: number): Screen {
  const run = model.run;
  const widgets: Widget[] = [];
  let y = H - (run ? 444 : 302);
  const top = y;
  const add = (id: string, label: string, press: () => void, detail?: string) => {
    widgets.push(big(id, 100, y, 600, 126, label, press, { detail }));
    y += 142;
  };
  if (run) {
    const where = run.endless !== null ? `Endless, ${run.endless} bound` : `Chapter ${CHAPTERS[run.chapter - 1].numeral}`;
    add('continue', 'Continue', () => actions.go('campaign'), `${CLASSES[run.classId].name}. ${where}`);
    add('new', model.confirmNew ? 'Abandon this quest?' : 'New quest', actions.newCampaign, model.confirmNew ? 'Press again' : undefined);
  } else {
    add('new', 'Begin the quest', actions.newCampaign);
  }
  add('howto', 'How to play', () => actions.go('howto'));

  return {
    widgets,
    initial: run ? 'continue' : 'new',
    draw(c, _focus, time) {
      surround(c, H);
      const head = Math.round(H * 0.075);
      // The window fills whatever height lies between the banner and buttons.
      roseWindow(c, 400, (head + 254 + top - 40) / 2);
      heading(c, 'PUZZLE QUEST', 400, head, 92, 'gold', 760);
      banner(c, 190, head + 66, 420, 56);
      heading(c, 'THE GILDED PSALTER', 400, head + 95, 32, 'red', 400);
      banner(c, 90, head + 158, 620, 96);
      text(c, 'Beasts have escaped the margins.', 400, head + 196, { size: 32, weight: 700, align: 'center' });
      text(c, 'Match the glass to bind them.', 400, head + 236, { size: 32, weight: 700, align: 'center' });
      const feet = top - 40;
      beast(c, 'snail', 40, feet - 300, 270, 300, true, time);
      beast(c, 'ape', 490, feet - 310, 270, 310, false, time);
      leaf(c, 76, top - 22, 648, H - top, 41);
    },
  };
}

export function howtoTall(actions: Actions, touch: boolean, H: number): Screen {
  const back = () => actions.go('title');
  return {
    widgets: [big('back', 240, H - 138, 320, 112, 'Back', back)],
    initial: 'back',
    back,
    draw(c) {
      surround(c, H);
      leaf(c, 12, 14, 776, H - 28, 47);
      title(c, 'HOW TO PLAY', 400, 70, 46, 700);
      centred(c, 'Swap neighbours to line up three.', 130);
      LEGEND.forEach(([type, name], i) => {
        const x = 50 + (i % 2) * 370;
        const y = 160 + Math.floor(i / 2) * 76;
        if (i === 0) {
          COLORS.forEach((color, k) => c.drawImage(gemSprite(color).canvas, x + (k % 2) * 28, y + Math.floor(k / 2) * 28, 32, 32));
        } else {
          c.drawImage(gemSprite(type).canvas, x, y, 60, 60);
        }
        text(c, name, x + 74, y + 40, { size: 29, weight: 800, maxWidth: 290 });
      });
      RULES.forEach(([special, name, what], i) => {
        const y = 330 + i * 80;
        c.drawImage(gemSprite('tide').canvas, 90, y, 66, 66);
        c.drawImage(specialSprite(special).canvas, 90, y, 66, 66);
        text(c, name, 180, y + 28, { size: 31, weight: 800 });
        text(c, what, 180, y + 62, { weight: 500, color: INK_SOFT });
      });
      text(c, 'All three also move again.', 400, 598, { size: 30, weight: 700, color: VERMILION, align: 'center' });
      c.fillStyle = 'rgba(120,80,30,0.35)';
      c.fillRect(70, 624, 660, 2);
      // The notes take whatever room a longer phone leaves.
      const step = Math.min(132, (H - 160 - 652) / 4);
      howtoNotes(touch).forEach(([name, what], i) => {
        const y = 668 + i * step;
        text(c, name, 50, y, { size: 30, weight: 800, color: VERMILION });
        paragraph(c, what, 50, y + 36, 700, { weight: 600 }, 34);
      });
    },
  };
}

export function setupTall(model: Model, actions: Actions, H: number): Screen {
  const widgets: Widget[] = [];
  const top = 92;
  const h = Math.min(330, Math.floor((H - top - 350) / 3));
  CLASS_IDS.forEach((id, i) => {
    const klass = CLASSES[id];
    const y = top + i * (h + 10);
    const chosen = model.classId === id;
    widgets.push(
      card(`class:${id}`, 20, y, 760, h, () => actions.pickClass(id), c => {
        miniature(c, id, 36, y + 16, 180, h - 32, chosen ? 'attack' : 'calm');
        heading(c, klass.name, 494, y + 40, 40, chosen ? 'red' : 'ink', 500);
        text(c, `${klass.hp} HP`, 480, y + 92, { size: 30, mono: true, align: 'right' });
        klass.colors.forEach((color, k) => c.drawImage(gemSprite(color).canvas, 500 + k * 48, y + 64, 40, 40));
        const after = paragraph(c, klass.plan, 494, y + 140, 530, { size: 31, weight: 800, align: 'center' }, 36);
        paragraph(c, klass.passive, 494, after + 4, 530, { weight: 500, color: INK_SOFT, align: 'center' }, 34);
        if (chosen) {
          c.strokeStyle = VERMILION;
          c.lineWidth = 4;
          c.strokeRect(25, y + 5, 750, h - 10);
          icon(c, 'crown', 752, y + 28, 30, '#b07a14');
        }
      })
    );
  });
  const rank = top + 3 * (h + 10) + 6;
  DIFFICULTY_IDS.forEach((id, i) => {
    const def = DIFFICULTIES[id];
    const x = 20 + i * 256;
    const chosen = model.difficulty === id;
    widgets.push(
      card(`difficulty:${id}`, x, rank, 248, 112, () => actions.pickDifficulty(id), c => {
        text(c, def.name, x + 124, rank + 48, { size: 34, weight: 800, align: 'center', color: chosen ? VERMILION : INK });
        text(c, def.text, x + 124, rank + 88, { weight: 500, align: 'center', color: INK_SOFT });
        if (chosen) {
          c.strokeStyle = VERMILION;
          c.lineWidth = 4;
          c.strokeRect(x + 5, rank + 5, 238, 102);
        }
      })
    );
  });
  const back = () => actions.go('title');
  widgets.push(big('back', 20, H - 132, 230, 116, 'Back', back));
  widgets.push(big('begin', 270, H - 132, 510, 116, 'Open the book', actions.begin));
  return {
    widgets,
    initial: 'begin',
    back,
    draw(c) {
      surround(c, H);
      c.fillStyle = 'rgba(10,6,20,0.85)';
      c.fillRect(0, 12, 800, 70);
      heading(c, 'CHOOSE YOUR CALLING', 400, 48, 44, 'gold', 720);
      c.fillStyle = 'rgba(10,6,20,0.85)';
      c.fillRect(120, H - 188, 560, 46);
      text(c, 'Coins are paid on victory.', 400, H - 156, { weight: 700, align: 'center', color: '#ffe9a8' });
    },
  };
}

/** The traveller: face, health, purse and relics, across the foot of a page. */
function travellerTall(run: Run, actions: Actions, H: number): { widgets: Widget[]; draw: (c: Ctx, time: number) => void; tip: (c: Ctx, focus: string) => void } {
  const y = H - 260;
  const widgets: Widget[] = [];
  if (run.relics.length) {
    // One button for all of them: medals are too small to tell apart by touch.
    widgets.push({
      id: 'relic:0',
      x: 420,
      y: y + 6,
      w: 368,
      h: 122,
      enabled: false,
      press: () => undefined,
      draw: (c: Ctx, focused: boolean) => {
        const shown = run.relics.length > 12 ? 11 : run.relics.length;
        run.relics.slice(0, shown).forEach((id, i) => relicMedal(c, id, 450 + (i % 6) * 58, y + 46 + Math.floor(i / 6) * 56, focused ? 27 : 25));
        if (run.relics.length > shown) text(c, `+${run.relics.length - shown}`, 450 + 5 * 58, y + 112, { weight: 800, align: 'center' });
      },
    });
  }
  widgets.push(big('spellbook', 12, H - 118, 382, 112, 'Spellbook', () => actions.go('spellbook')));
  widgets.push(big('close', 406, H - 118, 382, 112, 'Close book', actions.closeBook));
  return {
    widgets,
    draw(c, time) {
      page(c, 8, y, 784, 134, 31);
      miniature(c, run.classId, 20, y + 10, 100, 114);
      text(c, CLASSES[run.classId].name, 136, y + 42, { size: 32, weight: 800, maxWidth: 270 });
      healthBar(c, 138, y + 56, 260, { hp: run.hp, ghost: run.hp, maxHp: run.maxHp, ward: 0, mana: { ember: 0, tide: 0, leaf: 0, dusk: 0 }, status: { scorch: 0, venom: 0, gag: 0, daze: 0, fury: 0 } }, time, 32);
      icon(c, 'coin', 152, y + 112, 28, '#c98a14');
      text(c, String(run.florins), 172, y + 122, { size: 30, mono: true });
      icon(c, 'candle', 290, y + 110, 32, VERMILION);
      text(c, `x${run.candles}`, 306, y + 122, { size: 30, mono: true });
    },
    tip(c, focus) {
      if (focus.startsWith('relic:') && run.relics.length) relicNote(c, run.relics, run.relics.length > 6 ? 20 : 210, y - 8, 380, true, H);
    },
  };
}

export function mapTall(run: Run, actions: Actions, touch: boolean, H: number): Screen {
  const side = travellerTall(run, actions, H);
  const chapter = chapterDef(run.chapter);
  const open = openNodes(run);
  const visited = new Set(run.visited);
  const foot = H - 442;
  const layers = Math.max(...run.map.map(n => n.layer));
  const step = (foot - 66 - 168) / layers;
  const spot = (node: MapNode) => ({ x: 400 + (node.x - 0.5) * 640, y: node.kind === 'boss' ? 168 : foot - 66 - node.layer * step });

  const widgets: Widget[] = run.map.map(node => {
    const at = spot(node);
    const boss = node.kind === 'boss';
    const r = boss ? 52 : 38;
    const isOpen = open.includes(node.id);
    // Larger than the medal drawn: a finger needs the room.
    const hit = Math.min(116, Math.floor(step) - 2);
    return {
      id: `node:${node.id}`,
      x: at.x - 62,
      y: at.y - hit / 2,
      w: 124,
      h: hit,
      enabled: isOpen,
      press: () => actions.enter(node.id),
      draw: (c: Ctx, focused: boolean) => {
        const kind = KIND[node.kind];
        const done = visited.has(node.id);
        const lift = focused ? 4 : 0;
        c.save();
        c.globalAlpha = isOpen || done || boss ? 1 : 0.72;
        if (isOpen || focused) {
          c.strokeStyle = focused ? '#ffffff' : VERMILION;
          c.lineWidth = 5;
          c.beginPath();
          c.arc(at.x, at.y - lift, r + 7, 0, Math.PI * 2);
          c.stroke();
        }
        c.beginPath();
        c.arc(at.x, at.y - lift, r, 0, Math.PI * 2);
        c.fillStyle = goldFill(c, at.x - r, at.y - r, r * 2, r * 2);
        c.fill();
        c.strokeStyle = INK;
        c.lineWidth = 2;
        c.stroke();
        if (boss && node.enemyId) {
          miniature(c, node.enemyId, at.x - 40, at.y - 48 - lift, 80, 96);
        } else {
          c.beginPath();
          c.arc(at.x, at.y - lift, r - 7, 0, Math.PI * 2);
          c.fillStyle = done ? '#8d7c5c' : kind.fill;
          c.fill();
          c.stroke();
          const dark = done || (node.kind !== 'fight' && node.kind !== 'elite');
          icon(c, kind.icon, at.x, at.y - lift, 34, dark ? '#fff1c4' : INK);
        }
        c.restore();
        if (run.at === node.id) miniature(c, run.classId, at.x + r - 4, at.y - 50, 48, 60);
      },
    };
  });

  const first = open.length ? `node:${open[0]}` : 'spellbook';
  return {
    widgets: [...widgets, ...side.widgets],
    initial: first,
    draw(c, focus, time) {
      surround(c, H);
      leaf(c, 8, 8, 784, foot - 8, 53 + run.chapter);
      c.fillStyle = chapter.ground;
      c.globalAlpha = 0.4;
      c.fillRect(28, 28, 744, foot - 48);
      c.globalAlpha = 1;
      heading(c, `Chapter ${chapter.numeral}: ${chapter.title}`, 400, 54, 38, 'red', 700);
      paragraph(c, chapter.blurb, 400, 100, 720, { weight: 600, color: INK_SOFT, align: 'center' }, 32);

      for (const node of run.map) {
        const a = spot(node);
        for (const id of node.next) {
          const b = spot(run.map[id]);
          const walked = visited.has(node.id) && visited.has(id);
          const ahead = run.at === node.id && open.includes(id);
          c.strokeStyle = walked ? VERMILION : ahead ? '#8a5f18' : 'rgba(80,50,20,0.55)';
          c.lineWidth = walked || ahead ? 6 : 3;
          c.setLineDash(walked || ahead ? [] : [7, 9]);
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
      if (node) previewTall(c, run, node, foot + 8, touch && open.includes(node.id) && focus === `node:${node.id}`);
    },
    overlay(c, focus) {
      side.tip(c, focus);
    },
  };
}

function previewTall(c: Ctx, run: Run, node: MapNode, y: number, again: boolean): void {
  const kind = KIND[node.kind];
  const enemy = node.enemyId ? ENEMY_BY_ID[node.enemyId] : null;
  plaque(c, 8, y, 784, 166, false);
  if (enemy) {
    miniature(c, enemy.id, 20, y + 12, 120, 142);
    const hp = Math.round(enemy.hp * DIFFICULTIES[run.difficulty].enemyHp * nodeScale(node));
    text(c, node.kind === 'elite' ? `Gilded ${enemy.name}` : enemy.name, 156, y + 36, { size: 32, weight: 800, maxWidth: again ? 370 : 620 });
    text(c, `${kind.label}, ${hp} HP`, 156, y + 70, { weight: 700, color: VERMILION, maxWidth: 300 });
    if (run.stats.fightsWon === 0) text(c, 'Coins are paid on victory.', 778, y + 70, { weight: 800, align: 'right', maxWidth: 320 });
    paragraph(c, enemy.tip, 156, y + 106, 618, { weight: 500 }, 32);
  } else {
    c.fillStyle = kind.fill;
    c.beginPath();
    c.arc(82, y + 83, 52, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = INK;
    c.lineWidth = 2;
    c.stroke();
    icon(c, kind.icon, 82, y + 83, 56, '#fff1c4');
    text(c, kind.label, 156, y + 52, { size: 32, weight: 800, maxWidth: again ? 370 : 620 });
    paragraph(c, kind.what, 156, y + 96, 618, { weight: 500 }, 34);
  }
  if (again) text(c, 'Tap again to go', 776, y + 36, { weight: 800, color: VERMILION, align: 'right' });
}

export function endlessTall(run: Run, model: Model, actions: Actions, H: number): Screen {
  const side = travellerTall(run, actions, H);
  const depth = run.endless ?? 0;
  const bossNext = depth % 5 === 4;
  const foot = H - 270;
  return {
    widgets: [big('turn', 180, foot - 190, 440, 128, 'Turn the page', actions.turnPage), ...side.widgets],
    initial: 'turn',
    draw(c, _focus, time) {
      surround(c, H);
      leaf(c, 8, 8, 784, foot - 8, 71);
      title(c, 'THE ENDLESS MARGIN', 400, 76, 46, 720);
      centred(c, 'Each beast is stronger than the last. One fall ends it.', 138, 660);
      miniature(c, bossNext ? CHAPTERS[1 + (depth % 3)].boss : 'grotesque', 270, 220, 260, foot - 600, 'calm', { scaleY: 1 + Math.sin(time * 2) * 0.01 });
      heading(c, `${depth} bound`, 400, foot - 336, 46, 'ink', 500);
      centred(c, bossNext ? 'A master is next.' : `A master in ${4 - (depth % 5)} more.`, foot - 280, 700, 30, VERMILION);
      centred(c, `Your deepest: ${Math.max(model.meta.bestEndless, depth)}`, foot - 232);
      side.draw(c, time);
    },
    overlay(c, focus) {
      side.tip(c, focus);
    },
  };
}

export function spellbookTall(run: Run, actions: Actions, H: number): Screen {
  const back = () => actions.go('campaign');
  const rows = Math.max(1, Math.ceil(run.spells.length / 2));
  const h = Math.min(276, Math.floor((H - 160 - 160) / rows) - 8);
  const widgets: Widget[] = run.spells.map((id, i) => {
    const spell = SPELLS[id];
    const x = 26 + (i % 2) * 378;
    const y = 160 + Math.floor(i / 2) * (h + 8);
    const slot = run.loadout.indexOf(id);
    return card(`spell:${id}`, x, y, 370, h, () => actions.toggleSpell(id), c => {
      let at = x + 14;
      for (const color of COLORS) {
        const cost = spell.cost[color];
        if (!cost) continue;
        c.drawImage(gemSprite(color).canvas, at, y + 12, 32, 32);
        text(c, String(cost), at + 36, y + 39, { size: 30, mono: true });
        at += 90;
      }
      if (!spell.quick) icon(c, 'hourglass', x + 342, y + 28, 26, VERMILION);
      const after = paragraph(c, spell.name, x + 185, y + 82, 346, { size: 31, weight: 800, align: 'center' }, 34);
      paragraph(c, spell.text, x + 185, after + 2, 346, { weight: 500, color: INK_SOFT, align: 'center' }, 32);
      if (slot >= 0) {
        c.strokeStyle = VERMILION;
        c.lineWidth = 4;
        c.strokeRect(x + 5, y + 5, 360, h - 10);
        c.fillStyle = VERMILION;
        c.fillRect(x + 70, y + h - 44, 230, 36);
        text(c, `Readied ${slot + 1}`, x + 185, y + h - 16, { weight: 800, color: '#fff6e0', align: 'center' });
      }
    });
  });
  widgets.push(big('done', 240, H - 140, 320, 116, 'Done', back));
  return {
    widgets,
    initial: 'done',
    back,
    draw(c) {
      surround(c, H);
      leaf(c, 8, 8, 784, H - 16, 61);
      title(c, 'SPELLBOOK', 400, 64, 46);
      centred(c, `Ready ${LOADOUT_SIZE} spells. An hourglass ends your turn.`, 122, 740);
      c.fillStyle = GOLD;
      c.fillRect(200, 140, 400, 3);
    },
  };
}

export function rewardTall(run: Run, cards: Card[], florins: number, healed: number, actions: Actions, H: number): Screen {
  const h = Math.min(300, Math.floor((H - 222 - 164) / 3) - 10);
  const first = 222 + Math.max(0, Math.floor((H - 386 - cards.length * (h + 10)) / 2));
  const widgets: Widget[] = cards.map((found, i) => {
    const y = first + i * (h + 10);
    return card(`card:${i}`, 30, y, 740, h, () => actions.take(i), c => {
      const mid = y + h / 2;
      const words = (name: string, kind: string, what: string) => {
        text(c, kind, 220, y + 46, { weight: 700, color: INK_SOFT });
        const after = paragraph(c, name, 220, y + 92, 520, { size: 36, weight: 800 }, 40);
        paragraph(c, what, 220, after + 4, 520, { weight: 500 }, 35);
      };
      if (found.k === 'relic') {
        relicMedal(c, found.id, 124, mid, 62);
        words(RELIC_BY_ID[found.id].name, 'Relic', RELIC_BY_ID[found.id].text);
      } else if (found.k === 'spell') {
        const spell = SPELLS[found.id];
        roundel(c, 'book', '#24438c', 124, mid - 24, 50);
        costGems(c, spell.cost, 124, mid + 72);
        words(spell.name, spell.quick ? 'Spell' : 'Spell, ends turn', spell.text);
      } else {
        roundel(c, 'heart', '#a3261a', 124, mid, 62);
        words(`+${found.amount} HP`, 'Vigour', 'Raises your maximum for good.');
      }
    });
  });
  widgets.push(big('skip', 200, H - 144, 400, 116, cards.length ? 'Take nothing' : 'Onward', () => actions.take(null)));
  const spoils = [florins > 0 ? `${florins} florins` : '', healed > 0 ? `${healed} HP` : ''].filter(Boolean).join(' and ');
  return {
    widgets,
    initial: cards.length ? 'card:0' : 'skip',
    draw(c) {
      surround(c, H);
      leaf(c, 12, 14, 776, H - 28, 83);
      title(c, spoils ? 'BOUND!' : 'A NEW SPELL', 400, 78, 52);
      if (spoils) centred(c, `You win ${spoils}.`, 140, 700, 32);
      if (cards.length) centred(c, run.endless === null ? 'Keep one.' : 'A rare find. Keep one.', 184, 700, 30, INK_SOFT);
      else centred(c, 'The page is clear.', H / 2, 700, 32, INK_SOFT);
    },
  };
}

export function shrineTall(run: Run, actions: Actions, H: number): Screen {
  const h = Math.min(250, Math.floor((H - 480) / 3));
  const widgets = shrineChoices(run).map((choice, i) => {
    const y = 250 + i * (h + 14);
    return card(
      `shrine:${choice.id}`,
      50,
      y,
      700,
      h,
      () => actions.shrine(choice.id),
      c => {
        roundel(c, choice.icon, choice.color, 160, y + h / 2, 62);
        text(c, choice.name, 270, y + h / 2 - 6, { size: 42, weight: 800 });
        text(c, choice.detail, 270, y + h / 2 + 40, { size: 32, weight: 500, maxWidth: 460 });
      },
      choice.ok
    );
  });
  return {
    widgets,
    initial: run.hp < run.maxHp * 0.7 ? 'shrine:rest' : 'shrine:vigil',
    draw(c) {
      surround(c, H);
      leaf(c, 12, 14, 776, H - 28, 89);
      title(c, 'A WAYSIDE SHRINE', 400, 90, 48, 700);
      centred(c, 'There is time for one thing.', 156, 700, 32);
      text(c, `HP ${run.hp}/${run.maxHp}`, 400, 208, { size: 32, mono: true, align: 'center', color: INK_SOFT });
      c.fillStyle = 'rgba(120,80,30,0.3)';
      c.fillRect(100, H - 60, 600, 4);
      figure(c, run.classId, 'calm', 330, H - 180, 140, 120);
      for (let i = 0; i < 4; i++) {
        icon(c, 'candle', 150 + i * 46, H - 82 - (i % 2) * 8, 48 + (i % 2) * 10, '#b8341f');
        icon(c, 'candle', 510 + i * 46, H - 90 + (i % 2) * 8, 58 - (i % 2) * 10, '#b8341f');
      }
    },
  };
}

export function merchantTall(run: Run, stock: Ware[], actions: Actions, H: number): Screen {
  const rows = Math.max(1, Math.ceil(stock.length / 2));
  const h = Math.min(320, Math.floor((H - 170 - 160) / rows) - 8);
  const widgets: Widget[] = stock.map((ware, i) => {
    const x = 26 + (i % 2) * 378;
    const y = 170 + Math.floor(i / 2) * (h + 8);
    const info = wareInfo(ware);
    const affordable = !ware.sold && run.florins >= ware.price && !(ware.k === 'poultice' && run.hp >= run.maxHp);
    return card(
      `ware:${i}`,
      x,
      y,
      370,
      h,
      () => actions.buy(i),
      c => {
        if (ware.k === 'relic') relicMedal(c, ware.id, x + 40, y + 44, 28);
        else roundel(c, ware.k === 'spell' ? 'book' : ware.k === 'candle' ? 'candle' : 'heart', ware.k === 'spell' ? '#24438c' : '#a3261a', x + 40, y + 44, 28);
        paragraph(c, info.name, x + 82, y + 40, 276, { size: 30, weight: 800 }, 32);
        paragraph(c, info.detail, x + 16, y + 122, 340, { weight: 500 }, 34);
        if (ware.sold) text(c, 'Sold', x + 185, y + h - 22, { size: 32, weight: 800, align: 'center' });
        else {
          icon(c, 'coin', x + 150, y + h - 33, 32, '#c98a14');
          text(c, String(ware.price), x + 174, y + h - 22, { size: 32, mono: true, color: run.florins >= ware.price ? INK : ALARM_INK });
        }
      },
      affordable
    );
  });
  widgets.push(big('leave', 200, H - 140, 400, 116, 'Move on', actions.leaveShop));
  return {
    widgets,
    initial: 'leave',
    back: actions.leaveShop,
    draw(c) {
      surround(c, H);
      leaf(c, 8, 8, 784, H - 16, 97);
      title(c, "THE PEDLAR'S STALL", 400, 64, 44, 720);
      icon(c, 'coin', 56, 128, 32, '#c98a14');
      text(c, `${run.florins} florins`, 82, 138, { size: 30, mono: true });
      text(c, `HP ${run.hp}/${run.maxHp}, x${run.candles} candles`, 752, 138, { mono: true, align: 'right', color: INK_SOFT, maxWidth: 420 });
    },
  };
}

export function eventTall(run: Run, eventId: string, result: string | null, actions: Actions, H: number): Screen {
  const event = EVENT_BY_ID[eventId];
  const afford = (i: number) => run.florins >= (event.choices[i].needsFlorins ?? 0);
  const foot = H - 40 - event.choices.length * 144;
  const widgets: Widget[] =
    result === null
      ? event.choices.map((choice, i) =>
          big(`choice:${i}`, 30, foot + i * 144, 740, 130, choice.label, () => actions.choose(i), {
            detail: afford(i) ? choice.hint : `Needs ${choice.needsFlorins} florins`,
            enabled: afford(i),
          })
        )
      : [big('go', 200, H - 160, 400, 126, 'Go on', actions.leaveEvent)];
  return {
    widgets,
    initial: result === null ? `choice:${event.choices.findIndex((_, i) => afford(i))}` : 'go',
    draw(c, _focus, time) {
      surround(c, H);
      leaf(c, 12, 14, 776, H - 28, 101);
      heading(c, event.title, 400, 74, 46, 'red', 700);
      // The beast shrinks on a short phone so the words keep their room.
      const art = Math.min(340, H - 940);
      miniature(c, EVENT_ART[eventId] ?? 'ape', 400 - art * 0.4, 124, art * 0.8, art, result === null ? 'calm' : 'attack', { scaleY: 1 + Math.sin(time * 2) * 0.01 });
      let y = paragraph(c, event.lines[0], 400, art + 182, 710, { size: 33, weight: 700, align: 'center' }, 40);
      y = paragraph(c, event.lines[1], 400, y + 8, 710, { size: 30, weight: 500, color: INK_SOFT, align: 'center' }, 37);
      if (result !== null) {
        c.fillStyle = 'rgba(184,52,31,0.5)';
        c.fillRect(100, y - 10, 600, 2);
        y = paragraph(c, result, 400, y + 34, 710, { size: 32, weight: 800, color: VERMILION, align: 'center' }, 40);
      }
      text(c, `HP ${run.hp}/${run.maxHp}, ${run.florins} florins`, 400, result === null ? foot - 22 : H - 190, { mono: true, align: 'center', color: INK_SOFT });
    },
  };
}

function tallyTall(c: Ctx, run: Run, y: number, step: number): void {
  const rows: Array<[string, string]> = [
    ['Beasts bound', String(run.stats.fightsWon)],
    ['Gilded and masters', String(run.stats.elitesWon + run.stats.bossesWon)],
    ['Longest cascade', String(run.stats.bestCascade)],
    ['Chants broken', String(run.stats.interrupts)],
    ['Score', run.score.toLocaleString('en-US')],
  ];
  rows.forEach(([name, value], i) => {
    const at = y + i * step;
    text(c, name, 120, at, { size: 31, weight: 600 });
    text(c, value, 680, at, { size: 32, mono: true, align: 'right' });
    c.fillStyle = 'rgba(120,80,30,0.25)';
    c.fillRect(120, at + 12, 560, 2);
  });
}

export function defeatTall(run: Run, actions: Actions, H: number): Screen {
  const node = run.at === null ? undefined : nodeById(run, run.at);
  const enemy = ENEMY_BY_ID[node?.enemyId ?? 'snail'];
  return {
    widgets: [
      big('retry', 60, H - 310, 680, 140, 'New candle', actions.retry, { detail: 'Fight again' }),
      big('spellbook', 410, H - 152, 364, 116, 'Spellbook', () => actions.go('spellbook')),
      big('close', 26, H - 152, 364, 116, 'Close book', actions.closeBook),
    ],
    initial: 'retry',
    draw(c, _focus, time) {
      surround(c, H);
      leaf(c, 12, 14, 776, H - 28, 103);
      heading(c, 'YOUR CANDLE GUTTERS OUT', 400, 76, 46, 'red', 720);
      const art = Math.min(400, H - 870);
      miniature(c, enemy.id, 400 - art * 0.43, 130, art * 0.86, art, 'attack', { scaleY: 1 + Math.sin(time * 2) * 0.01 });
      heading(c, enemy.name, 400, art + 190, 40, 'ink', 700);
      paragraph(c, enemy.tip, 400, art + 250, 660, { size: 32, weight: 700, align: 'center' }, 40);
      for (let i = 0; i < run.candles; i++) icon(c, 'candle', 400 - (run.candles - 1) * 30 + i * 60, H - 438, 66, VERMILION);
      centred(c, `${run.candles} ${run.candles === 1 ? 'candle' : 'candles'} left.`, H - 374);
      centred(c, 'You keep your spells and relics.', H - 334, 700, 28, INK_SOFT);
    },
  };
}

export function chapterTall(run: Run, actions: Actions, H: number): Screen {
  const done = chapterDef(run.chapter);
  const next = CHAPTERS[run.chapter];
  return {
    widgets: [
      big('next', 60, H - 310, 680, 140, `Chapter ${next.numeral}`, actions.nextChapter, { detail: next.title }),
      big('close', 210, H - 152, 380, 116, 'Close book', actions.closeBook),
    ],
    initial: 'next',
    draw(c, _focus, time) {
      surround(c, H);
      leaf(c, 12, 14, 776, H - 28, 107);
      title(c, `CHAPTER ${done.numeral} IS BOUND`, 400, 74, 46, 720);
      centred(c, `${ENEMY_BY_ID[done.boss].name} is bound. You wake healed.`, 134, 700);
      miniature(c, done.boss, 100, 210, 210, 250, 'hurt');
      miniature(c, next.boss, 490, 210, 210, 250, 'calm', { scaleY: 1 + Math.sin(time * 2) * 0.01 });
      text(c, 'Bound', 205, 500, { weight: 700, align: 'center', color: INK_SOFT });
      text(c, 'Waiting', 595, 500, { weight: 700, align: 'center', color: VERMILION });
      tallyTall(c, run, 564, 52);
      centred(c, next.blurb, Math.min(H - 420, 880), 660, 30, INK_SOFT);
      centred(c, 'Closing the book keeps your place.', H - 340, 700, 28);
    },
  };
}

export function victoryTall(run: Run, actions: Actions, H: number): Screen {
  return {
    widgets: [
      big('endless', 60, H - 310, 680, 136, 'Endless Margin', actions.endless, { detail: 'Keep going' }),
      big('close', 60, H - 158, 680, 126, 'Close the book', actions.closeBook, { detail: 'Quest complete' }),
    ],
    initial: 'close',
    draw(c, _focus, time) {
      surround(c, H);
      leaf(c, 12, 14, 776, H - 28, 109);
      heading(c, 'THE BOOK IS WHOLE', 400, 80, 58, 'gold', 720);
      centred(c, `${CLASSES[run.classId].name}, ${DIFFICULTIES[run.difficulty].name}.`, 146, 700, 32);
      miniature(c, run.classId, 110, 190, 220, 264, 'attack', { scaleY: 1 + Math.sin(time * 2) * 0.012 });
      miniature(c, 'blot', 470, 190, 220, 264, 'hurt');
      tallyTall(c, run, 528, 54);
      for (let i = 0; i < 4; i++) icon(c, 'book', 310 + i * 60, H - 390, 48, VERMILION);
      centred(c, 'All four chapters bound.', H - 340);
    },
  };
}

export function overTall(run: Run, model: Model, actions: Actions, H: number): Screen {
  const endless = run.endless;
  return {
    widgets: [big('close', 100, H - 168, 600, 128, 'Close the book', actions.closeBook)],
    initial: 'close',
    draw(c) {
      surround(c, H);
      leaf(c, 12, 14, 776, H - 28, 113);
      title(c, endless === null ? 'THE LAST CANDLE' : 'THE MARGIN CLAIMS YOU', 400, 76, 48, 720);
      centred(
        c,
        endless === null ? `The quest ends in Chapter ${chapterDef(run.chapter).numeral}.` : `${endless} bound past the last page. Best: ${Math.max(model.meta.bestEndless, endless)}.`,
        140,
        700,
        31
      );
      const art = Math.min(420, H - 780);
      miniature(c, run.classId, 400 - art * 0.42, 190, art * 0.84, art, 'hurt');
      tallyTall(c, run, art + 270, 56);
      centred(c, 'Each new map is drawn afresh.', H - 210);
    },
  };
}
