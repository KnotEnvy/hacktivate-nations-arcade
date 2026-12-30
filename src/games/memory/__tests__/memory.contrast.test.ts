// High contrast rings the card the player turned. A peek, a hint and the
// time-out turn cards too, and a ring round every one of them says nothing.

import {
  resetPlayerSettingsCache,
  updatePlayerSettings,
} from '@/lib/playerSettings';
import { markBox } from '@/games/shared/fx/comfort';
import { initGame, step } from '@/games/shared/gameTestHarness';
import { MemoryMatchGame } from '../MemoryMatchGame';
import type { Card } from '../entities/Card';
import { quietCanvas } from '../testing/quietCanvas';

jest.mock('@/games/shared/fx/comfort', () => ({
  ...jest.requireActual('@/games/shared/fx/comfort'),
  markBox: jest.fn(),
}));

interface Internals {
  cards: Card[];
  startTable(index: number): void;
  beginRun(mode: 'classic' | 'timed', keyboard: boolean): void;
}

const marks = jest.mocked(markBox);

afterEach(() => {
  localStorage.clear();
  resetPlayerSettingsCache();
});

it('rings the turned card, not the ones the table turns over', () => {
  resetPlayerSettingsCache();
  updatePlayerSettings({ highContrast: true });
  const h = initGame(new MemoryMatchGame());
  quietCanvas(h);
  const g = h.game as unknown as Internals;
  g.beginRun('classic', true);
  step(h, 240); // dealt
  const kinds = () => {
    marks.mockClear();
    step(h, 1);
    return marks.mock.calls.map(call => call[1]);
  };

  g.cards.forEach(card => Object.assign(card, { peeked: true, shown: 1 }));
  expect(kinds()).toEqual([]);

  g.cards[0].faceUp = true;
  expect(kinds()).toEqual(['player']);
});
