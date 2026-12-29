// Where a chapter, a candle or a whole quest ends.

import { CHAPTERS, chapterDef } from '../../content/chapters';
import { CLASSES, DIFFICULTIES } from '../../content/classes';
import { ENEMY_BY_ID } from '../../content/enemies';
import { nodeById, type Run } from '../../logic/campaign';
import { icon } from '../../render/ornaments';
import { miniature } from '../../render/portraits';
import { heading } from '../../render/quill';
import { paragraph, text } from '../../render/text';
import { INK, INK_SOFT, VERMILION } from '../../render/theme';
import { button, centred, leaf, surround, title, type Actions, type Ctx, type Model, type Screen } from './common';

function tally(c: Ctx, run: Run, y: number): void {
  const rows: Array<[string, string]> = [
    ['Beasts bound', String(run.stats.fightsWon)],
    ['Gilded beasts and masters', String(run.stats.elitesWon + run.stats.bossesWon)],
    ['Longest cascade', String(run.stats.bestCascade)],
    ['Chants broken', String(run.stats.interrupts)],
    ['Score', run.score.toLocaleString('en-US')],
  ];
  rows.forEach(([name, value], i) => {
    const at = y + i * 26;
    text(c, name, 250, at, { size: 15, weight: 600 });
    text(c, value, 550, at, { size: 16, mono: true, align: 'right' });
    c.fillStyle = 'rgba(120,80,30,0.25)';
    c.fillRect(250, at + 7, 300, 1);
  });
}

export function defeatScreen(run: Run, actions: Actions): Screen {
  const node = run.at === null ? undefined : nodeById(run, run.at);
  const enemy = ENEMY_BY_ID[node?.enemyId ?? 'snail'];
  return {
    widgets: [
      button('retry', 300, 438, 260, 58, 'Light a new candle', actions.retry, { detail: 'Face it again at full health', size: 18 }),
      button('spellbook', 570, 444, 150, 46, 'Spellbook', () => actions.go('spellbook')),
      button('close', 80, 444, 180, 46, 'Close the book', actions.closeBook, { size: 14 }),
    ],
    initial: 'retry',
    draw(c, _focus, time) {
      surround(c);
      leaf(c, 40, 30, 720, 540, 103);
      title(c, 'YOUR CANDLE GUTTERS OUT', 400, 80, 30);
      miniature(c, enemy.id, 80, 128, 210, 250, 'attack', { scaleY: 1 + Math.sin(time * 2) * 0.01 });
      heading(c, enemy.name, 520, 152, 22, 'ink', 400);
      text(c, 'Still standing. Here is its weakness:', 520, 194, { size: 14, weight: 700, color: INK_SOFT, align: 'center' });
      paragraph(c, enemy.tip, 520, 224, 380, { size: 18, weight: 700, align: 'center' }, 24);
      for (let i = 0; i < run.candles; i++) icon(c, 'candle', 520 - (run.candles - 1) * 19 + i * 38, 340, 40, VERMILION);
      centred(c, `${run.candles} ${run.candles === 1 ? 'candle' : 'candles'} left. Relics, spells and florins stay with you.`, 520, 386, 400, 14);
      centred(c, 'The board is cut afresh each time.', 400, 534, 500, 13);
    },
  };
}

export function chapterScreen(run: Run, actions: Actions): Screen {
  const done = chapterDef(run.chapter);
  const next = CHAPTERS[run.chapter];
  return {
    widgets: [
      button('next', 270, 452, 260, 60, `On to Chapter ${next.numeral}`, actions.nextChapter, { detail: next.title, size: 19 }),
      button('close', 70, 462, 170, 44, 'Close the book', actions.closeBook, { detail: undefined, size: 14 }),
    ],
    initial: 'next',
    draw(c, _focus, time) {
      surround(c);
      leaf(c, 40, 30, 720, 540, 107);
      title(c, `CHAPTER ${done.numeral} IS BOUND`, 400, 82, 32);
      centred(c, `${ENEMY_BY_ID[done.boss].name} is back between the lines. You rest, and wake with full health.`, 400, 126, 660, 15, INK);
      miniature(c, done.boss, 70, 180, 150, 180, 'hurt');
      miniature(c, next.boss, 580, 180, 150, 180, 'calm', { scaleY: 1 + Math.sin(time * 2) * 0.01 });
      text(c, 'Bound', 145, 380, { size: 13, weight: 700, align: 'center', color: INK_SOFT });
      text(c, 'Waiting', 655, 380, { size: 13, weight: 700, align: 'center', color: VERMILION });
      tally(c, run, 210);
      paragraph(c, next.blurb, 400, 384, 320, { size: 15, weight: 600, align: 'center', color: INK_SOFT }, 20);
      centred(c, 'Closing the book keeps your place: the quest is here when you return.', 400, 546, 600, 13);
    },
  };
}

export function victoryScreen(run: Run, actions: Actions): Screen {
  return {
    widgets: [
      button('endless', 420, 458, 260, 60, 'Walk the Endless Margin', actions.endless, { detail: 'How far can you go?', size: 18 }),
      button('close', 120, 458, 260, 60, 'Close the book', actions.closeBook, { detail: 'The quest is complete', size: 18 }),
    ],
    initial: 'close',
    draw(c, _focus, time) {
      surround(c);
      leaf(c, 40, 30, 720, 540, 109);
      heading(c, 'THE BOOK IS WHOLE', 400, 84, 40, 'gold', 640);
      centred(c, `The ${CLASSES[run.classId].name} closes the last page on ${DIFFICULTIES[run.difficulty].name}.`, 400, 134, 600, 16, INK);
      miniature(c, run.classId, 70, 170, 160, 190, 'attack', { scaleY: 1 + Math.sin(time * 2) * 0.012 });
      miniature(c, 'blot', 570, 170, 160, 190, 'hurt');
      tally(c, run, 200);
      for (let i = 0; i < 4; i++) icon(c, 'book', 340 + i * 40, 392, 30, VERMILION);
      centred(c, 'All four chapters bound.', 400, 430, 500, 14);
    },
  };
}

export function overScreen(run: Run, model: Model, actions: Actions): Screen {
  const endless = run.endless;
  return {
    widgets: [button('close', 270, 470, 260, 54, 'Close the book', actions.closeBook, { size: 19 })],
    initial: 'close',
    draw(c) {
      surround(c);
      leaf(c, 80, 30, 640, 540, 113);
      title(c, endless === null ? 'THE LAST CANDLE' : 'THE MARGIN CLAIMS YOU', 400, 84, 30, 560);
      centred(
        c,
        endless === null
          ? `The quest ends in Chapter ${chapterDef(run.chapter).numeral}, ${chapterDef(run.chapter).title}.`
          : `${endless} beasts bound past the last page. Your deepest is ${Math.max(model.meta.bestEndless, endless)}.`,
        400,
        130,
        520,
        16,
        INK
      );
      miniature(c, run.classId, 334, 152, 132, 156, 'hurt');
      tally(c, run, 336);
      centred(c, 'Another calling, another road: the maps are never drawn the same way twice.', 400, 546, 560, 13);
    },
  };
}
