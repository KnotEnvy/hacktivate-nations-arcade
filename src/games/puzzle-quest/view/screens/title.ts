// The cover, the short rules and the choosing of a calling.

import { CHAPTERS } from '../../content/chapters';
import { CLASSES, CLASS_IDS, DIFFICULTIES, DIFFICULTY_IDS } from '../../content/classes';
import { SPELLS } from '../../content/spells';
import type { GemType, Special } from '../../logic/board';
import { makeLayer, stamp, type Layer } from '../../render/cache';
import { gemSprite, specialSprite } from '../../render/gems';
import { goldFill, icon, quatrefoil } from '../../render/ornaments';
import { figure, miniature } from '../../render/portraits';
import { heading } from '../../render/quill';
import { paragraph, text } from '../../render/text';
import { GOLD_LIGHT, INK, INK_SOFT, LEAD, VERMILION } from '../../render/theme';
import type { Widget } from '../../ui/widgets';
import { banner, button, card, centred, leaf, surround, title, type Actions, type Ctx, type Model, type Screen } from './common';

const PETALS = ['#2f6fd6', '#d9391f', '#2f9a50', '#8a4ec4', '#f0b429', '#d9391f'];

let rose: Layer | null = null;

/** A rose window: jewel petals held in lead, ringed in gold. */
function roseWindow(c: Ctx, cx: number, cy: number): void {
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
function beast(c: Ctx, id: string, x: number, y: number, w: number, h: number, flip: boolean, time: number): void {
  c.save();
  c.translate(x + w / 2, 0);
  if (flip) c.scale(-1, 1);
  figure(c, id, 'calm', -w / 2, y, w, h, { scaleY: 1 + Math.sin(time * 1.8 + x) * 0.01 });
  c.restore();
}

export function titleScreen(model: Model, actions: Actions): Screen {
  const run = model.run;
  const widgets: Widget[] = [];
  let y = run ? 370 : 392;
  const add = (id: string, label: string, press: () => void, detail?: string) => {
    const h = detail ? 56 : 48;
    widgets.push(button(id, 270, y, 260, h, label, press, { detail, size: 18 }));
    y += h + 10;
  };
  if (run) {
    const where = run.endless !== null ? `Endless Margin, ${run.endless} bound` : `Chapter ${CHAPTERS[run.chapter - 1].numeral}, ${DIFFICULTIES[run.difficulty].name}`;
    add('continue', 'Continue', () => actions.go('campaign'), `${CLASSES[run.classId].name}. ${where}`);
    add('new', model.confirmNew ? 'Abandon this quest?' : 'New quest', actions.newCampaign, model.confirmNew ? 'Press again to begin anew' : undefined);
  } else {
    add('new', 'Begin the quest', actions.newCampaign);
  }
  add('howto', 'How to play', () => actions.go('howto'));

  const wins = Object.values(model.meta.wins).reduce((a, b) => a + b, 0);
  return {
    widgets,
    initial: run ? 'continue' : 'new',
    draw(c, _focus, time) {
      surround(c);
      roseWindow(c, 400, 250);
      beast(c, 'snail', 24, 330, 210, 244, true, time);
      beast(c, 'ape', 566, 318, 210, 250, false, time);
      leaf(c, 250, 354, 300, 232, 41);
      heading(c, 'PUZZLE QUEST', 400, 92, 62, 'gold', 700);
      banner(c, 258, 134, 284, 32);
      heading(c, 'THE GILDED PSALTER', 400, 151, 17, 'red', 266);
      banner(c, 182, 192, 436, 50);
      text(c, 'The beasts have crawled out of the margins.', 400, 213, { size: 15, weight: 700, align: 'center' });
      text(c, 'Match the glass to bind them back into the book.', 400, 233, { size: 15, weight: 700, align: 'center' });
      if (wins > 0 || model.meta.bestScore > 0) {
        const parts = [`Books closed: ${wins}`, `Best score ${model.meta.bestScore.toLocaleString('en-US')}`];
        if (model.meta.bestEndless > 0) parts.push(`Endless ${model.meta.bestEndless}`);
        text(c, parts.join(',  '), 400, 578, { size: 13, weight: 700, color: INK_SOFT, align: 'center', maxWidth: 270 });
      }
    },
  };
}

const LEGEND: Array<[GemType, string, string]> = [
  ['ember', 'Ember, Tide, Leaf, Dusk', 'fill your inkpots for spells'],
  ['skull', 'Skulls', 'wound your foe'],
  ['florin', 'Florins', 'pay the merchants'],
  ['blot', 'Ink blots', 'clear them with a match beside'],
];

const RULES: Array<[Special, string, string]> = [
  ['row', 'Four in a line', 'Move again. Leaves a pane that clears its row or column.'],
  ['burst', 'An L or T of five', 'Move again. Leaves a pane that bursts its neighbours.'],
  ['rose', 'Five in a line', 'Move again. Leaves a rose that clears one colour.'],
];

export function howtoScreen(actions: Actions): Screen {
  const back = () => actions.go('title');
  return {
    widgets: [button('back', 320, 522, 160, 42, 'Back', back)],
    initial: 'back',
    back,
    draw(c) {
      surround(c);
      leaf(c, 30, 24, 740, 556, 47);
      title(c, 'HOW TO PLAY', 400, 62, 28);
      centred(c, 'Take turns on one window: swap two neighbours to line up three or more.', 400, 104, 690, 15, INK);
      LEGEND.forEach(([type, name, what], i) => {
        const y = 134 + i * 58;
        if (i === 0) {
          (['ember', 'tide', 'leaf', 'dusk'] as const).forEach((color, k) => c.drawImage(gemSprite(color).canvas, 56 + (k % 2) * 25, y - 2 + Math.floor(k / 2) * 25, 26, 26));
        } else {
          c.drawImage(gemSprite(type).canvas, 58, y, 46, 46);
        }
        text(c, name, 112, y + 20, { size: 14, weight: 800 });
        text(c, what, 112, y + 38, { size: 13, weight: 500, color: INK_SOFT });
      });
      RULES.forEach(([special, name, what], i) => {
        const y = 134 + i * 70;
        c.drawImage(gemSprite('tide').canvas, 396, y, 46, 46);
        c.drawImage(specialSprite(special).canvas, 396, y, 46, 46);
        text(c, name, 454, y + 16, { size: 14, weight: 800 });
        paragraph(c, what, 454, y + 34, 290, { size: 13, weight: 500, color: INK_SOFT }, 16);
      });
      c.fillStyle = 'rgba(120,80,30,0.35)';
      c.fillRect(70, 376, 660, 2);
      const notes: Array<[string, string]> = [
        ['Spells', 'One each turn. A quick spell keeps your swap; one marked with an hourglass ends it.'],
        ['Intent', 'The beast shows what it hunts and what it is brewing. Harm it enough to break a chant.'],
        ['Candles', 'Fall in battle and a candle goes out. Lose them all and the book closes.'],
        ['Controls', 'Drag, or tap two gems. Keys: arrows and Space, 1 to 4 cast, X puts a spell back.'],
      ];
      notes.forEach(([name, what], i) => {
        const y = 402 + i * 30;
        text(c, name, 70, y, { size: 14, weight: 800, color: VERMILION });
        text(c, what, 150, y, { size: 13, weight: 600, maxWidth: 590 });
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
      card(`class:${id}`, x, 70, 232, 364, () => actions.pickClass(id), c => {
        miniature(c, id, x + 40, 80, 152, 156, chosen ? 'attack' : 'calm');
        heading(c, klass.name, x + 116, 253, 19, chosen ? 'red' : 'ink', 210);
        text(c, `${klass.hp} health`, x + 104, 282, { size: 13, mono: true, align: 'right' });
        klass.colors.forEach((color, k) => c.drawImage(gemSprite(color).canvas, x + 118 + k * 28, 266, 24, 24));
        let y = paragraph(c, klass.plan, x + 116, 309, 208, { size: 14, weight: 800, align: 'center' }, 17);
        y = paragraph(c, klass.passive, x + 116, y + 3, 208, { size: 13, weight: 500, color: INK_SOFT, align: 'center' }, 16);
        const names = klass.starting.map(spell => SPELLS[spell].name).join(', ');
        paragraph(c, names, x + 116, Math.max(y + 6, 386), 210, { size: 13, weight: 600, align: 'center' }, 15);
        if (chosen) {
          c.strokeStyle = VERMILION;
          c.lineWidth = 3.5;
          c.strokeRect(x + 4, 74, 224, 356);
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
      card(`difficulty:${id}`, x, 448, 232, 62, () => actions.pickDifficulty(id), c => {
        text(c, def.name, x + 116, 474, { size: 17, weight: 800, align: 'center', color: chosen ? VERMILION : INK });
        text(c, def.text, x + 116, 496, { size: 13, weight: 500, align: 'center', color: INK_SOFT, maxWidth: 214 });
        if (chosen) {
          c.strokeStyle = VERMILION;
          c.lineWidth = 3.5;
          c.strokeRect(x + 4, 452, 224, 54);
          icon(c, 'crown', x + 20, 468, 18, '#b07a14');
        }
      })
    );
  });
  const back = () => actions.go('title');
  widgets.push(button('back', 34, 532, 130, 48, 'Back', back));
  widgets.push(button('begin', 270, 528, 260, 56, 'Open the book', actions.begin, { size: 20 }));
  return {
    widgets,
    initial: 'begin',
    back,
    draw(c) {
      surround(c);
      c.fillStyle = 'rgba(10,6,20,0.85)';
      c.fillRect(0, 8, 800, 52);
      heading(c, 'CHOOSE YOUR CALLING', 400, 34, 28, 'gold', 600);
      c.fillStyle = INK;
    },
  };
}
