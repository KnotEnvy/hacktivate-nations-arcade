// The cover, the short rules and the choosing of a calling.

import { CHAPTERS } from '../../content/chapters';
import { CLASSES, CLASS_IDS, DIFFICULTIES, DIFFICULTY_IDS } from '../../content/classes';
import type { GemType, Special } from '../../logic/board';
import { makeLayer, stamp, type Layer } from '../../render/cache';
import { gemSprite, specialSprite } from '../../render/gems';
import { diaper, goldBorder, goldFill, icon, quatrefoil } from '../../render/ornaments';
import { figure, miniature } from '../../render/portraits';
import { heading, quillWidth } from '../../render/quill';
import { paragraph, text } from '../../render/text';
import { GOLD, GOLD_LIGHT, INK, INK_SOFT, LAPIS, LEAD, VERMILION } from '../../render/theme';
import type { Widget } from '../../ui/widgets';
import { banner, button, card, centred, leaf, surround, title, type Actions, type Ctx, type Model, type Screen } from './common';

const PETALS = ['#2f6fd6', '#d9391f', '#2f9a50', '#8a4ec4', '#f0b429', '#d9391f'];

let rose: Layer | null = null;

/** A rose window: jewel petals held in lead, ringed in gold. */
export function roseWindow(c: Ctx, cx: number, cy: number): void {
  const R = 232;
  rose ??= makeLayer(R * 2, R * 2, p => {
    p.translate(R, R);
    const lead = (width: number) => {
      p.strokeStyle = LEAD;
      p.lineWidth = width;
      p.stroke();
    };
    p.beginPath();
    p.arc(0, 0, R - 2, 0, Math.PI * 2);
    p.fillStyle = goldFill(p, -R, -R, R * 2, R * 2);
    p.fill();
    lead(3);
    p.beginPath();
    p.arc(0, 0, R - 14, 0, Math.PI * 2);
    p.fillStyle = '#10142e';
    p.fill();
    lead(5);
    const ring = (count: number, inner: number, outer: number, turn: number, shift: number) => {
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2 + turn;
        const half = (Math.PI / count) * 0.86;
        p.beginPath();
        p.moveTo(Math.cos(a) * inner, Math.sin(a) * inner);
        p.quadraticCurveTo(Math.cos(a - half * 1.5) * outer * 0.86, Math.sin(a - half * 1.5) * outer * 0.86, Math.cos(a) * outer, Math.sin(a) * outer);
        p.quadraticCurveTo(Math.cos(a + half * 1.5) * outer * 0.86, Math.sin(a + half * 1.5) * outer * 0.86, Math.cos(a) * inner, Math.sin(a) * inner);
        p.fillStyle = PETALS[(i + shift) % PETALS.length];
        p.fill();
        lead(5);
        p.beginPath();
        p.arc(Math.cos(a) * outer * 0.72, Math.sin(a) * outer * 0.72, (outer - inner) * 0.1, 0, Math.PI * 2);
        p.fillStyle = 'rgba(255,244,205,0.45)';
        p.fill();
        lead(2.5);
      }
    };
    ring(16, 130, R - 22, 0, 0);
    ring(12, 58, 138, Math.PI / 12, 2);
    ring(8, 16, 68, 0, 1);
    quatrefoil(p, 0, 0, 24, GOLD_LIGHT);
    // Dim it so the lettering and buttons in front stay readable.
    p.fillStyle = 'rgba(12,8,20,0.34)';
    p.beginPath();
    p.arc(0, 0, R, 0, Math.PI * 2);
    p.fill();
  });
  stamp(c, rose, cx - R, cy - R);
}

/** A marginal beast standing free of its frame; `flip` turns it to face right. */
export function beast(c: Ctx, id: string, x: number, y: number, w: number, h: number, flip: boolean, time: number): void {
  c.save();
  c.translate(x + w / 2, 0);
  if (flip) c.scale(-1, 1);
  figure(c, id, 'calm', -w / 2, y, w, h, { scaleY: 1 + Math.sin(time * 1.8 + x) * 0.01 });
  c.restore();
}

let versal: Layer | null = null;

/** The painted tile the title's first P stands on. */
function versalTile(c: Ctx, x: number, y: number, side: number): void {
  if (versal && versal.w !== side) versal = null;
  versal ??= makeLayer(side, side, p => {
    diaper(p, 0, 0, side, side, LAPIS, GOLD);
    goldBorder(p, 0, 0, side, side, side * 0.08);
    for (const [cx, cy] of [[0.06, 0.06], [0.94, 0.06], [0.06, 0.94], [0.94, 0.94]]) {
      quatrefoil(p, cx * side, cy * side, side * 0.07, GOLD_LIGHT);
    }
    heading(p, 'P', side / 2, side / 2, side * 0.68, 'gold');
  });
  stamp(c, versal, x, y);
}

/**
 * The book's title page lettering, centred on cx: "THE GILDED" over "PSALTER",
 * whose P is an illuminated initial. 166 * s tall from `top`.
 */
export function psalterTitle(c: Ctx, cx: number, top: number, s = 1): void {
  const small = 40 * s;
  heading(c, 'THE GILDED', cx, top + 22 * s, small, 'gold');
  const reach = quillWidth('THE GILDED', small) / 2 + 30 * s;
  quatrefoil(c, cx - reach, top + 20 * s, 10 * s, GOLD_LIGHT);
  quatrefoil(c, cx + reach, top + 20 * s, 10 * s, GOLD_LIGHT);

  const side = Math.round(108 * s);
  const big = 86 * s;
  const gap = 12 * s;
  const rest = quillWidth('SALTER', big);
  const left = cx - (side + gap + rest) / 2;
  const tileTop = top + 58 * s;
  versalTile(c, left, tileTop, side);
  // The other letters stand on the tile's inner foot, as a line of script would.
  heading(c, 'SALTER', left + side + gap + rest / 2, tileTop + side - 12 * s - big * 0.45, big, 'gold');
}

export function titleScreen(model: Model, actions: Actions): Screen {
  const run = model.run;
  const widgets: Widget[] = [];
  let y = run ? 362 : 384;
  const add = (id: string, label: string, press: () => void, detail?: string) => {
    const h = detail ? 62 : 54;
    widgets.push(button(id, 252, y, 296, h, label, press, { detail, size: 22 }));
    y += h + 9;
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
      surround(c);
      roseWindow(c, 400, 250);
      beast(c, 'snail', 20, 330, 212, 244, true, time);
      beast(c, 'ape', 568, 318, 212, 250, false, time);
      leaf(c, 236, 346, 328, 244, 41);
      psalterTitle(c, 400, 20, 0.95);
      banner(c, 172, 194, 456, 62);
      text(c, 'Beasts have escaped the margins.', 400, 219, { size: 21, weight: 700, align: 'center' });
      text(c, 'Match the glass to bind them.', 400, 245, { size: 21, weight: 700, align: 'center' });
    },
  };
}

export const LEGEND: Array<[GemType, string]> = [
  ['ember', 'Colours feed spells'],
  ['skull', 'Skulls hurt'],
  ['florin', 'Florins pay'],
  ['blot', 'Ink: match beside'],
];

export const RULES: Array<[Special, string, string]> = [
  ['row', 'Four in a line', 'Clears a line later.'],
  ['burst', 'An L or a T', 'Bursts later.'],
  ['rose', 'Five in a line', 'Clears a colour.'],
];

export const howtoNotes = (touch: boolean): Array<[string, string]> => [
  ['Spells', 'One a turn. An hourglass ends your turn.'],
  ['Chants', 'Hit hard enough to break them.'],
  ['Candles', 'Each fall costs one. Lose all: the end.'],
  ['Controls', touch ? 'Tap two gems, or drag. Tap spell cards.' : 'Click or drag. Arrows, Space, 1 to 4.'],
];

export function howtoScreen(actions: Actions, touch: boolean): Screen {
  const back = () => actions.go('title');
  return {
    widgets: [button('back', 310, 514, 180, 50, 'Back', back)],
    initial: 'back',
    back,
    draw(c) {
      surround(c);
      leaf(c, 30, 20, 740, 562, 47);
      title(c, 'HOW TO PLAY', 400, 60, 32);
      centred(c, 'Swap neighbours to line up three.', 400, 104, 690, 22, INK);
      LEGEND.forEach(([type, name], i) => {
        const y = 132 + i * 58;
        if (i === 0) {
          (['ember', 'tide', 'leaf', 'dusk'] as const).forEach((color, k) => c.drawImage(gemSprite(color).canvas, 66 + (k % 2) * 24, y - 2 + Math.floor(k / 2) * 24, 26, 26));
        } else {
          c.drawImage(gemSprite(type).canvas, 68, y, 48, 48);
        }
        text(c, name, 126, y + 32, { size: 21, weight: 800 });
      });
      RULES.forEach(([special, name, what], i) => {
        const y = 132 + i * 74;
        c.drawImage(gemSprite('tide').canvas, 412, y, 50, 50);
        c.drawImage(specialSprite(special).canvas, 412, y, 50, 50);
        text(c, name, 474, y + 20, { size: 21, weight: 800 });
        text(c, what, 474, y + 46, { size: 20, weight: 500, color: INK_SOFT });
      });
      text(c, 'All three also move again.', 412, 368, { size: 20, weight: 700, color: VERMILION });
      c.fillStyle = 'rgba(120,80,30,0.35)';
      c.fillRect(70, 384, 660, 2);
      const notes = howtoNotes(touch);
      notes.forEach(([name, what], i) => {
        const y = 414 + i * 28;
        text(c, name, 70, y, { size: 20, weight: 800, color: VERMILION });
        text(c, what, 178, y, { size: 20, weight: 600, maxWidth: 560 });
      });
    },
  };
}

export function setupScreen(model: Model, actions: Actions): Screen {
  const widgets: Widget[] = [];
  CLASS_IDS.forEach((id, i) => {
    const klass = CLASSES[id];
    const x = 34 + i * 250;
    const chosen = model.classId === id;
    widgets.push(
      card(`class:${id}`, x, 68, 232, 366, () => actions.pickClass(id), c => {
        miniature(c, id, x + 40, 78, 152, 156, chosen ? 'attack' : 'calm');
        heading(c, klass.name, x + 116, 254, 24, chosen ? 'red' : 'ink', 212);
        text(c, `${klass.hp} HP`, x + 112, 291, { size: 21, mono: true, align: 'right' });
        klass.colors.forEach((color, k) => c.drawImage(gemSprite(color).canvas, x + 126 + k * 32, 271, 28, 28));
        const y = paragraph(c, klass.plan, x + 116, 326, 214, { size: 21, weight: 800, align: 'center' }, 24);
        paragraph(c, klass.passive, x + 116, y + 10, 214, { size: 20, weight: 500, color: INK_SOFT, align: 'center' }, 23);
        if (chosen) {
          c.strokeStyle = VERMILION;
          c.lineWidth = 3.5;
          c.strokeRect(x + 4, 72, 224, 358);
          icon(c, 'crown', x + 22, 92, 24, '#b07a14');
        }
      })
    );
  });
  DIFFICULTY_IDS.forEach((id, i) => {
    const def = DIFFICULTIES[id];
    const x = 34 + i * 250;
    const chosen = model.difficulty === id;
    widgets.push(
      card(`difficulty:${id}`, x, 444, 232, 70, () => actions.pickDifficulty(id), c => {
        text(c, def.name, x + 116, 474, { size: 22, weight: 800, align: 'center', color: chosen ? VERMILION : INK });
        text(c, def.text, x + 116, 501, { size: 20, weight: 500, align: 'center', color: INK_SOFT });
        if (chosen) {
          c.strokeStyle = VERMILION;
          c.lineWidth = 3.5;
          c.strokeRect(x + 4, 448, 224, 62);
          icon(c, 'crown', x + 24, 466, 20, '#b07a14');
        }
      })
    );
  });
  const back = () => actions.go('title');
  widgets.push(button('back', 34, 528, 140, 54, 'Back', back));
  widgets.push(button('begin', 258, 524, 284, 62, 'Open the book', actions.begin, { size: 23 }));
  return {
    widgets,
    initial: 'begin',
    back,
    draw(c) {
      surround(c);
      c.fillStyle = 'rgba(10,6,20,0.85)';
      c.fillRect(0, 8, 800, 52);
      heading(c, 'CHOOSE YOUR CALLING', 400, 34, 30, 'gold', 620);
      // Said before the first fight: the coin count stays at nothing until then.
      c.fillStyle = 'rgba(10,6,20,0.85)';
      c.fillRect(556, 524, 224, 62);
      const coins = { weight: 700, align: 'center', color: '#ffe9a8', maxWidth: 214 } as const;
      text(c, 'Coins are paid', 668, 550, coins);
      text(c, 'on victory.', 668, 576, coins);
    },
  };
}
