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

function tally(c: Ctx, run: Run, y: number, step = 30): void {
  const rows: Array<[string, string]> = [
    ['Beasts bound', String(run.stats.fightsWon)],
    ['Gilded and masters', String(run.stats.elitesWon + run.stats.bossesWon)],
    ['Longest cascade', String(run.stats.bestCascade)],
    ['Chants broken', String(run.stats.interrupts)],
    ['Score', run.score.toLocaleString('en-US')],
  ];
  rows.forEach(([name, value], i) => {
    const at = y + i * step;
    text(c, name, 252, at, { size: 20, weight: 600 });
    text(c, value, 548, at, { size: 21, mono: true, align: 'right' });
    c.fillStyle = 'rgba(120,80,30,0.25)';
    c.fillRect(252, at + 8, 296, 1);
  });
}

export function defeatScreen(run: Run, actions: Actions): Screen {
  const node = run.at === null ? undefined : nodeById(run, run.at);
  const enemy = ENEMY_BY_ID[node?.enemyId ?? 'snail'];
  return {
    widgets: [
      button('retry', 260, 456, 280, 66, 'New candle', actions.retry, { detail: 'Fight again', size: 23 }),
      button('spellbook', 558, 462, 180, 54, 'Spellbook', () => actions.go('spellbook')),
      button('close', 62, 462, 180, 54, 'Close book', actions.closeBook),
    ],
    initial: 'retry',
    draw(c, _focus, time) {
      surround(c);
      leaf(c, 30, 24, 740, 548, 103);
      title(c, 'YOUR CANDLE GUTTERS OUT', 400, 72, 32);
      miniature(c, enemy.id, 62, 112, 214, 250, 'attack', { scaleY: 1 + Math.sin(time * 2) * 0.01 });
      heading(c, enemy.name, 514, 136, 28, 'ink', 430);
      paragraph(c, enemy.tip, 514, 192, 420, { size: 22, weight: 700, align: 'center' }, 29);
      for (let i = 0; i < run.candles; i++) icon(c, 'candle', 514 - (run.candles - 1) * 21 + i * 42, 312, 46, VERMILION);
      centred(c, `${run.candles} ${run.candles === 1 ? 'candle' : 'candles'} left.`, 514, 366, 400, 21);
      centred(c, 'You keep your spells and relics.', 400, 420, 600, 20);
    },
  };
}

export function chapterScreen(run: Run, actions: Actions): Screen {
  const done = chapterDef(run.chapter);
  const next = CHAPTERS[run.chapter];
  return {
    widgets: [
      button('next', 300, 458, 300, 70, `Chapter ${next.numeral}`, actions.nextChapter, { detail: next.title, size: 24 }),
      button('close', 70, 466, 190, 54, 'Close book', actions.closeBook),
    ],
    initial: 'next',
    draw(c, _focus, time) {
      surround(c);
      leaf(c, 30, 24, 740, 548, 107);
      title(c, `CHAPTER ${done.numeral} IS BOUND`, 400, 74, 34);
      centred(c, `${ENEMY_BY_ID[done.boss].name} is bound. You wake healed.`, 400, 122, 680, 21, INK);
      miniature(c, done.boss, 60, 176, 160, 190, 'hurt');
      miniature(c, next.boss, 580, 176, 160, 190, 'calm', { scaleY: 1 + Math.sin(time * 2) * 0.01 });
      text(c, 'Bound', 140, 394, { size: 20, weight: 700, align: 'center', color: INK_SOFT });
      text(c, 'Waiting', 660, 394, { size: 20, weight: 700, align: 'center', color: VERMILION });
      tally(c, run, 204);
      paragraph(c, next.blurb, 400, 378, 300, { size: 20, weight: 600, align: 'center', color: INK_SOFT }, 24);
      centred(c, 'Closing the book keeps your place.', 400, 556, 600, 20);
    },
  };
}

export function victoryScreen(run: Run, actions: Actions): Screen {
  return {
    widgets: [
      button('endless', 414, 458, 290, 72, 'Endless Margin', actions.endless, { detail: 'Keep going', size: 23 }),
      button('close', 96, 458, 290, 72, 'Close the book', actions.closeBook, { detail: 'Quest complete', size: 23 }),
    ],
    initial: 'close',
    draw(c, _focus, time) {
      surround(c);
      leaf(c, 30, 24, 740, 548, 109);
      heading(c, 'THE BOOK IS WHOLE', 400, 76, 42, 'gold', 660);
      centred(c, `${CLASSES[run.classId].name}, ${DIFFICULTIES[run.difficulty].name}.`, 400, 128, 600, 22, INK);
      miniature(c, run.classId, 60, 164, 164, 196, 'attack', { scaleY: 1 + Math.sin(time * 2) * 0.012 });
      miniature(c, 'blot', 576, 164, 164, 196, 'hurt');
      tally(c, run, 188, 32);
      for (let i = 0; i < 4; i++) icon(c, 'book', 340 + i * 40, 368, 32, VERMILION);
      centred(c, 'All four chapters bound.', 400, 416, 500, 21);
    },
  };
}

export function overScreen(run: Run, model: Model, actions: Actions): Screen {
  const endless = run.endless;
  return {
    widgets: [button('close', 260, 492, 280, 60, 'Close the book', actions.closeBook, { size: 23 })],
    initial: 'close',
    draw(c) {
      surround(c);
      leaf(c, 80, 20, 640, 560, 113);
      title(c, endless === null ? 'THE LAST CANDLE' : 'THE MARGIN CLAIMS YOU', 400, 68, 32, 560);
      centred(
        c,
        endless === null
          ? `The quest ends in Chapter ${chapterDef(run.chapter).numeral}.`
          : `${endless} bound past the last page. Best: ${Math.max(model.meta.bestEndless, endless)}.`,
        400,
        116,
        560,
        21,
        INK
      );
      miniature(c, run.classId, 334, 134, 132, 156, 'hurt');
      tally(c, run, 328);
      centred(c, 'Each new map is drawn afresh.', 400, 478, 560, 20);
    },
  };
}
