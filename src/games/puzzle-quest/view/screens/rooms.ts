// What waits between battles: spoils, shrines, the pedlar and marginal events.

import { RELIC_BY_ID } from '../../content/relics';
import { EVENT_BY_ID } from '../../content/events';
import { SPELLS } from '../../content/spells';
import type { Cost } from '../../content/types';
import { COLORS } from '../../logic/board';
import { unlearned, type Card, type Run, type Ware } from '../../logic/campaign';
import { gemSprite } from '../../render/gems';
import { icon, type Icon } from '../../render/ornaments';
import { figure, miniature } from '../../render/portraits';
import { heading } from '../../render/quill';
import { paragraph, text } from '../../render/text';
import { ALARM_INK, INK, INK_SOFT, VERMILION } from '../../render/theme';
import type { Widget } from '../../ui/widgets';
import { relicMedal } from '../panels';
import { button, card, centred, leaf, surround, title, type Actions, type Ctx, type Screen } from './common';

export function costGems(c: Ctx, cost: Cost, cx: number, y: number): void {
  const used = COLORS.filter(color => cost[color]);
  let x = cx - used.length * 32;
  for (const color of used) {
    c.drawImage(gemSprite(color).canvas, x, y - 20, 28, 28);
    text(c, String(cost[color]), x + 32, y + 2, { size: 21, mono: true });
    x += 64;
  }
}

export function roundel(c: Ctx, name: Icon, color: string, x: number, y: number, r: number): void {
  c.fillStyle = color;
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
  c.fill();
  c.strokeStyle = INK;
  c.lineWidth = 2;
  c.stroke();
  icon(c, name, x, y, r * 1.2, '#fff1c4');
}

function cardFace(c: Ctx, found: Card, x: number, y: number): void {
  const cx = x + 112;
  const kind = (value: string) => text(c, value, cx, y + 32, { size: 20, weight: 700, color: INK_SOFT, align: 'center' });
  const words = (value: string, at: number) => paragraph(c, value, cx, at, 204, { size: 20, weight: 500, color: INK, align: 'center' }, 24);
  if (found.k === 'relic') {
    const relic = RELIC_BY_ID[found.id];
    kind('Relic');
    relicMedal(c, found.id, cx, y + 92, 40);
    const after = paragraph(c, relic.name, cx, y + 170, 204, { size: 22, weight: 800, align: 'center' }, 25);
    words(relic.text, after + 10);
  } else if (found.k === 'spell') {
    const spell = SPELLS[found.id];
    kind(spell.quick ? 'Spell' : 'Spell, ends turn');
    roundel(c, 'book', '#24438c', cx, y + 80, 30);
    costGems(c, spell.cost, cx, y + 140);
    const after = paragraph(c, spell.name, cx, y + 180, 204, { size: 22, weight: 800, align: 'center' }, 25);
    words(spell.text, after + 6);
  } else {
    kind('Vigour');
    roundel(c, 'heart', '#a3261a', cx, y + 92, 40);
    text(c, `+${found.amount} HP`, cx, y + 170, { size: 22, weight: 800, align: 'center' });
    words('Raises your maximum for good.', y + 206);
  }
}

export function rewardScreen(run: Run, cards: Card[], florins: number, healed: number, actions: Actions): Screen {
  const widgets: Widget[] = cards.map((found, i) => {
    const x = 400 - cards.length * 118 + i * 236 + 6;
    return card(`card:${i}`, x, 160, 224, 306, () => actions.take(i), c => cardFace(c, found, x, 160));
  });
  widgets.push(button('skip', 280, 488, 240, 54, cards.length ? 'Take nothing' : 'Onward', () => actions.take(null)));
  const spoils = [florins > 0 ? `${florins} florins` : '', healed > 0 ? `${healed} HP` : ''].filter(Boolean).join(' and ');
  return {
    widgets,
    initial: cards.length ? 'card:0' : 'skip',
    draw(c) {
      surround(c);
      leaf(c, 30, 24, 740, 548, 83);
      title(c, spoils ? 'BOUND!' : 'A NEW SPELL', 400, 72, 36);
      if (spoils) centred(c, `You win ${spoils}.`, 400, 116, 600, 21, INK);
      if (cards.length) centred(c, run.endless === null ? 'Keep one.' : 'A rare find. Keep one.', 400, 144, 600);
      else centred(c, 'The page is clear.', 400, 300, 600, 22);
    },
  };
}

export const shrineChoices = (run: Run) => [
  { id: 'rest' as const, name: 'Rest', detail: `Heal ${Math.min(run.maxHp - run.hp, Math.round(run.maxHp * 0.6))}`, icon: 'candle' as Icon, color: '#c98a2b', ok: true },
  { id: 'vigil' as const, name: 'Keep vigil', detail: 'Maximum HP +8', icon: 'heart' as Icon, color: '#a3261a', ok: true },
  { id: 'study' as const, name: 'Study', detail: unlearned(run).length ? 'Learn a spell' : 'All learned', icon: 'book' as Icon, color: '#24438c', ok: unlearned(run).length > 0 },
];

export function shrineScreen(run: Run, actions: Actions): Screen {
  const choices = shrineChoices(run);
  const widgets = choices.map((choice, i) => {
    const x = 60 + i * 240;
    return card(
      `shrine:${choice.id}`,
      x,
      206,
      200,
      240,
      () => actions.shrine(choice.id),
      c => {
        roundel(c, choice.icon, choice.color, x + 100, 286, 46);
        text(c, choice.name, x + 100, 378, { size: 24, weight: 800, align: 'center' });
        text(c, choice.detail, x + 100, 414, { size: 20, weight: 500, color: INK, align: 'center', maxWidth: 186 });
      },
      choice.ok
    );
  });
  return {
    widgets,
    initial: run.hp < run.maxHp * 0.7 ? 'shrine:rest' : 'shrine:vigil',
    draw(c) {
      surround(c);
      leaf(c, 30, 30, 740, 540, 89);
      title(c, 'A WAYSIDE SHRINE', 400, 90, 34);
      centred(c, 'There is time for one thing.', 400, 142, 600, 22, INK);
      text(c, `HP ${run.hp}/${run.maxHp}`, 400, 180, { size: 21, mono: true, align: 'center', color: INK_SOFT });
      // The traveller, with a few candles lit along the step.
      c.fillStyle = 'rgba(120,80,30,0.3)';
      c.fillRect(150, 546, 500, 3);
      figure(c, run.classId, 'calm', 356, 460, 88, 88);
      for (let i = 0; i < 4; i++) {
        icon(c, 'candle', 240 + i * 34, 528 - (i % 2) * 6, 34 + (i % 2) * 8, '#b8341f');
        icon(c, 'candle', 458 + i * 34, 522 + (i % 2) * 6, 42 - (i % 2) * 8, '#b8341f');
      }
    },
  };
}

export function wareInfo(ware: Ware): { name: string; detail: string } {
  if (ware.k === 'relic') return { name: RELIC_BY_ID[ware.id].name, detail: RELIC_BY_ID[ware.id].text };
  if (ware.k === 'spell') return { name: SPELLS[ware.id].name, detail: SPELLS[ware.id].text };
  if (ware.k === 'poultice') return { name: 'Honey poultice', detail: 'Heal half your HP.' };
  return { name: 'Beeswax candle', detail: 'One extra life.' };
}

export function merchantScreen(run: Run, stock: Ware[], actions: Actions): Screen {
  const widgets: Widget[] = stock.map((ware, i) => {
    const x = 36 + (i % 3) * 244;
    const y = 132 + Math.floor(i / 3) * 188;
    const info = wareInfo(ware);
    const affordable = !ware.sold && run.florins >= ware.price && !(ware.k === 'poultice' && run.hp >= run.maxHp);
    return card(
      `ware:${i}`,
      x,
      y,
      236,
      180,
      () => actions.buy(i),
      c => {
        if (ware.k === 'relic') relicMedal(c, ware.id, x + 28, y + 30, 19);
        else roundel(c, ware.k === 'spell' ? 'book' : ware.k === 'candle' ? 'candle' : 'heart', ware.k === 'spell' ? '#24438c' : '#a3261a', x + 28, y + 30, 19);
        paragraph(c, info.name, x + 56, y + 28, 172, { size: 20, weight: 800 }, 21);
        paragraph(c, info.detail, x + 12, y + 84, 214, { size: 20, weight: 500, color: INK }, 22);
        if (ware.sold) {
          text(c, 'Sold', x + 118, y + 164, { size: 22, weight: 800, align: 'center', color: INK });
        } else {
          icon(c, 'coin', x + 96, y + 157, 22, '#c98a14');
          text(c, String(ware.price), x + 112, y + 165, { size: 22, mono: true, color: run.florins >= ware.price ? INK : ALARM_INK });
        }
      },
      affordable
    );
  });
  widgets.push(button('leave', 280, 514, 240, 56, 'Move on', actions.leaveShop));
  return {
    widgets,
    initial: 'leave',
    back: actions.leaveShop,
    draw(c) {
      surround(c);
      leaf(c, 20, 16, 760, 570, 97);
      title(c, "THE PEDLAR'S STALL", 400, 58, 32);
      icon(c, 'coin', 58, 103, 24, '#c98a14');
      text(c, `${run.florins} florins`, 76, 110, { size: 22, mono: true });
      text(c, `HP ${run.hp}/${run.maxHp}, x${run.candles} candles`, 742, 110, { size: 20, mono: true, align: 'right', color: INK_SOFT });
    },
  };
}

export const EVENT_ART: Record<string, string> = {
  inkwell: 'rubricator',
  joust: 'snail',
  torn: 'wraith',
  choir: 'seabishop',
  dice: 'ape',
  reliquary: 'grotesque',
  hive: 'apiarist',
  hares: 'hare',
};

export function eventScreen(run: Run, eventId: string, result: string | null, actions: Actions): Screen {
  const event = EVENT_BY_ID[eventId];
  const afford = (i: number) => run.florins >= (event.choices[i].needsFlorins ?? 0);
  const widgets: Widget[] =
    result === null
      ? event.choices.map((choice, i) =>
          button(`choice:${i}`, 60 + i * 346, 444, 334, 84, choice.label, () => actions.choose(i), {
            detail: afford(i) ? choice.hint : `Needs ${choice.needsFlorins} florins`,
            enabled: afford(i),
            size: 23,
          })
        )
      : [button('go', 280, 456, 240, 60, 'Go on', actions.leaveEvent, { size: 23 })];
  return {
    widgets,
    initial: result === null ? `choice:${event.choices.findIndex((_, i) => afford(i))}` : 'go',
    draw(c, _focus, time) {
      surround(c);
      leaf(c, 30, 30, 740, 540, 101);
      heading(c, event.title, 400, 82, 32, 'red', 660);
      miniature(c, EVENT_ART[eventId] ?? 'ape', 64, 128, 200, 250, result === null ? 'calm' : 'attack', { scaleY: 1 + Math.sin(time * 2) * 0.01 });
      let y = paragraph(c, event.lines[0], 292, 156, 450, { size: 22, weight: 700 }, 27);
      y = paragraph(c, event.lines[1], 292, y + 8, 450, { size: 21, weight: 500, color: INK_SOFT }, 26);
      if (result !== null) {
        c.fillStyle = 'rgba(184,52,31,0.5)';
        c.fillRect(292, y - 6, 450, 2);
        paragraph(c, result, 292, y + 34, 450, { size: 22, weight: 800, color: VERMILION }, 28);
      }
      text(c, `HP ${run.hp}/${run.maxHp}, ${run.florins} florins`, 400, 420, { size: 20, mono: true, align: 'center', color: INK_SOFT });
    },
  };
}
