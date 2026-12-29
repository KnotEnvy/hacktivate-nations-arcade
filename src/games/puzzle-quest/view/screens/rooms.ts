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

function costGems(c: Ctx, cost: Cost, cx: number, y: number): void {
  const used = COLORS.filter(color => cost[color]);
  let x = cx - used.length * 27;
  for (const color of used) {
    c.drawImage(gemSprite(color).canvas, x, y - 17, 26, 26);
    text(c, String(cost[color]), x + 30, y + 3, { size: 16, mono: true });
    x += 54;
  }
}

function roundel(c: Ctx, name: Icon, color: string, x: number, y: number, r: number): void {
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
  const cx = x + 110;
  if (found.k === 'relic') {
    const relic = RELIC_BY_ID[found.id];
    text(c, 'Relic', cx, y + 28, { size: 13, weight: 700, color: INK_SOFT, align: 'center' });
    relicMedal(c, found.id, cx, y + 82, 38);
    paragraph(c, relic.name, cx, y + 148, 196, { size: 17, weight: 800, align: 'center' }, 20);
    paragraph(c, relic.text, cx, y + 190, 190, { size: 14, weight: 500, color: INK_SOFT, align: 'center' }, 18);
  } else if (found.k === 'spell') {
    const spell = SPELLS[found.id];
    text(c, spell.quick ? 'Spell, quick' : 'Spell, ends your turn', cx, y + 28, { size: 13, weight: 700, color: INK_SOFT, align: 'center' });
    roundel(c, 'book', '#24438c', cx, y + 74, 30);
    costGems(c, spell.cost, cx, y + 130);
    paragraph(c, spell.name, cx, y + 166, 196, { size: 17, weight: 800, align: 'center' }, 20);
    paragraph(c, spell.text, cx, y + 196, 190, { size: 14, weight: 500, color: INK_SOFT, align: 'center' }, 18);
  } else {
    text(c, 'Vigour', cx, y + 28, { size: 13, weight: 700, color: INK_SOFT, align: 'center' });
    roundel(c, 'heart', '#a3261a', cx, y + 82, 38);
    text(c, `+${found.amount} health`, cx, y + 156, { size: 17, weight: 800, align: 'center' });
    paragraph(c, 'Your greatest health rises for the rest of the quest.', cx, y + 190, 190, { size: 14, weight: 500, color: INK_SOFT, align: 'center' }, 18);
  }
}

export function rewardScreen(run: Run, cards: Card[], florins: number, healed: number, actions: Actions): Screen {
  const widgets: Widget[] = cards.map((found, i) => {
    const x = 400 - cards.length * 120 + i * 240 + 10;
    return card(`card:${i}`, x, 156, 220, 280, () => actions.take(i), c => cardFace(c, found, x, 156));
  });
  widgets.push(button('skip', 290, 480, 220, 46, cards.length ? 'Take nothing' : 'Onward', () => actions.take(null)));
  const spoils = [florins > 0 ? `${florins} florins` : '', healed > 0 ? `${healed} health restored` : ''].filter(Boolean).join(' and ');
  return {
    widgets,
    initial: cards.length ? 'card:0' : 'skip',
    draw(c) {
      surround(c);
      leaf(c, 30, 30, 740, 540, 83);
      title(c, spoils ? 'BOUND!' : 'A NEW SPELL', 400, 80, 34);
      if (spoils) centred(c, `You win ${spoils}.`, 400, 120, 600, 16, INK);
      if (cards.length) centred(c, run.endless === null ? 'Choose one to keep.' : 'A rare find. Choose one.', 400, 143, 600, 14);
      else centred(c, 'The page is clear.', 400, 300, 600, 16);
    },
  };
}

export function shrineScreen(run: Run, actions: Actions): Screen {
  const choices = [
    { id: 'rest' as const, name: 'Rest', detail: `Restore ${Math.min(run.maxHp - run.hp, Math.round(run.maxHp * 0.6))} health`, icon: 'candle' as Icon, color: '#c98a2b', ok: true },
    { id: 'vigil' as const, name: 'Keep a vigil', detail: 'Greatest health +8', icon: 'heart' as Icon, color: '#a3261a', ok: true },
    { id: 'study' as const, name: 'Study', detail: unlearned(run).length ? 'Choose a new spell' : 'Nothing left to learn', icon: 'book' as Icon, color: '#24438c', ok: unlearned(run).length > 0 },
  ];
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
        roundel(c, choice.icon, choice.color, x + 100, 286, 44);
        text(c, choice.name, x + 100, 372, { size: 19, weight: 800, align: 'center' });
        paragraph(c, choice.detail, x + 100, 402, 176, { size: 14, weight: 500, color: INK_SOFT, align: 'center' }, 18);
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
      title(c, 'A WAYSIDE SHRINE', 400, 92, 32);
      centred(c, 'A candle burns before a painted saint. There is time for one thing.', 400, 140, 600, 16, INK);
      text(c, `Health ${run.hp} of ${run.maxHp}`, 400, 176, { size: 14, mono: true, align: 'center', color: INK_SOFT });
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

function wareInfo(ware: Ware): { name: string; detail: string } {
  if (ware.k === 'relic') return { name: RELIC_BY_ID[ware.id].name, detail: RELIC_BY_ID[ware.id].text };
  if (ware.k === 'spell') return { name: SPELLS[ware.id].name, detail: SPELLS[ware.id].text };
  if (ware.k === 'poultice') return { name: 'Honey poultice', detail: 'Restore half your health.' };
  return { name: 'Beeswax candle', detail: 'One more chance if you fall.' };
}

export function merchantScreen(run: Run, stock: Ware[], actions: Actions): Screen {
  const widgets: Widget[] = stock.map((ware, i) => {
    const x = 50 + (i % 3) * 236;
    const y = 146 + Math.floor(i / 3) * 164;
    const info = wareInfo(ware);
    const affordable = !ware.sold && run.florins >= ware.price && !(ware.k === 'poultice' && run.hp >= run.maxHp);
    return card(
      `ware:${i}`,
      x,
      y,
      228,
      154,
      () => actions.buy(i),
      c => {
        if (ware.k === 'relic') relicMedal(c, ware.id, x + 26, y + 28, 17);
        else roundel(c, ware.k === 'spell' ? 'book' : ware.k === 'candle' ? 'candle' : 'heart', ware.k === 'spell' ? '#24438c' : '#a3261a', x + 26, y + 28, 17);
        paragraph(c, info.name, x + 50, y + 24, 168, { size: 14, weight: 800 }, 16);
        paragraph(c, info.detail, x + 12, y + 66, 206, { size: 13, weight: 500, color: INK_SOFT }, 16);
        if (ware.sold) {
          text(c, 'Sold', x + 114, y + 140, { size: 16, weight: 800, align: 'center', color: INK });
        } else {
          icon(c, 'coin', x + 92, y + 135, 17, '#c98a14');
          text(c, String(ware.price), x + 106, y + 141, { size: 17, mono: true, color: run.florins >= ware.price ? INK : ALARM_INK });
        }
      },
      affordable
    );
  });
  widgets.push(button('leave', 290, 494, 220, 48, 'Move on', actions.leaveShop));
  return {
    widgets,
    initial: 'leave',
    back: actions.leaveShop,
    draw(c) {
      surround(c);
      leaf(c, 24, 24, 752, 552, 97);
      title(c, "THE PEDLAR'S STALL", 400, 70, 30);
      icon(c, 'coin', 344, 112, 22, '#c98a14');
      text(c, `${run.florins} florins`, 360, 118, { size: 18, mono: true });
      text(c, `Health ${run.hp}/${run.maxHp}, candles ${run.candles}`, 740, 118, { size: 13, mono: true, align: 'right', color: INK_SOFT });
    },
  };
}

const EVENT_ART: Record<string, string> = {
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
  const widgets: Widget[] =
    result === null
      ? event.choices.map((choice, i) =>
          button(`choice:${i}`, 320, 318 + i * 76, 390, 64, choice.label, () => actions.choose(i), {
            detail: choice.hint,
            enabled: run.florins >= (choice.needsFlorins ?? 0),
            size: 18,
          })
        )
      : [button('go', 400, 420, 220, 52, 'Go on', actions.leaveEvent, { size: 18 })];
  return {
    widgets,
    initial: result === null ? 'choice:0' : 'go',
    draw(c, _focus, time) {
      surround(c);
      leaf(c, 40, 40, 720, 520, 101);
      heading(c, event.title, 400, 96, 28, 'red', 620);
      miniature(c, EVENT_ART[eventId] ?? 'ape', 78, 150, 204, 244, result === null ? 'calm' : 'attack', { scaleY: 1 + Math.sin(time * 2) * 0.01 });
      let y = paragraph(c, event.lines[0], 320, 172, 390, { size: 17, weight: 700 }, 22);
      paragraph(c, event.lines[1], 320, y + 6, 390, { size: 17, weight: 500, color: INK_SOFT }, 22);
      if (result !== null) {
        c.fillStyle = 'rgba(184,52,31,0.5)';
        c.fillRect(320, 272, 390, 2);
        y = paragraph(c, result, 320, 310, 390, { size: 17, weight: 800, color: VERMILION }, 23);
      }
      text(c, `Health ${run.hp}/${run.maxHp}, florins ${run.florins}`, 180, 424, { size: 13, mono: true, align: 'center', color: INK_SOFT });
      c.save();
      c.translate(180, 0);
      c.scale(-1, 1);
      figure(c, run.classId, 'calm', -44, 436, 88, 104);
      c.restore();
    },
  };
}
