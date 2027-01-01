// Mastered alternates: one other heavy and one other signature per fighter.
// Each plays differently rather than simply harder.

import type { KindId, Loadout, Move, Script, Strike } from '../sim/types';
import { KITS, move } from './fighters';

export interface AltChoice {
  heavy?: boolean;
  special?: boolean;
}

export interface Alternate {
  heavy: { name: string; text: string; move: Move };
  special: { text: string; script: Script };
}

const burst = (
  at: number,
  r: number,
  dmg: number,
  poise: number,
  push: number,
  extra: Partial<Strike> = {}
): Strike => ({
  at,
  dur: 0.12,
  shape: { t: 'circle', r, off: 0 },
  anchor: 'self',
  hit: { dmg, poise, push, down: push > 300, unblockable: true },
  ...extra,
});

export const ALTERNATES: Record<KindId, Alternate> = {
  vela: {
    heavy: {
      name: 'Sun Thrust',
      text: 'A long stabbing lunge.',
      move: move({
        id: 'sunthrust',
        as: 'lunge',
        startup: 0.3,
        active: 0.12,
        recovery: 0.38,
        cancel: 0.18,
        dmg: 20,
        poise: 44,
        push: 380,
        lunge: 96,
        shape: { t: 'line', len: 104, width: 24 },
        sound: 'thrust',
      }),
    },
    special: {
      text: 'One wide flash that staggers.',
      script: {
        id: 'noonflash',
        as: 'sunwheel',
        name: 'Noon Flash',
        duration: 1.0,
        invuln: [0, 0.8],
        motion: 'stand',
        strikes: [burst(0.42, 138, 24, 120, 260, { warn: 0.42 })],
      },
    },
  },
  brugg: {
    heavy: {
      name: 'Shoulder',
      text: 'A charging ram.',
      move: move({
        id: 'shoulder',
        as: 'shove',
        startup: 0.3,
        active: 0.2,
        recovery: 0.4,
        cancel: 0.18,
        dmg: 19,
        poise: 72,
        push: 560,
        lunge: 140,
        down: true,
        shape: { t: 'circle', r: 34, off: 18 },
        sound: 'heavy',
      }),
    },
    special: {
      text: 'Stone rains around the target.',
      script: {
        id: 'rockfall',
        as: 'quake',
        name: 'Rockfall',
        duration: 1.5,
        invuln: [0, 0.7],
        motion: 'stand',
        strikes: [
          burst(0.6, 66, 24, 70, 340, { anchor: 'target', warn: 0.6 }),
          burst(0.78, 62, 18, 50, 320, { anchor: 'spread', warn: 0.7 }),
          burst(0.9, 62, 18, 50, 320, { anchor: 'spread', warn: 0.7 }),
          burst(1.02, 62, 18, 50, 320, { anchor: 'spread', warn: 0.7 }),
          burst(1.14, 90, 16, 50, 320, { anchor: 'target', warn: 0.6 }),
        ],
      },
    },
  },
  sable: {
    heavy: {
      name: 'Blade Fan',
      text: 'A wide, long sweep.',
      move: move({
        id: 'fan',
        as: 'crosscut',
        startup: 0.25,
        active: 0.1,
        recovery: 0.32,
        cancel: 0.14,
        dmg: 15,
        poise: 34,
        push: 270,
        lunge: 12,
        shape: { t: 'arc', reach: 96, half: 1.35 },
      }),
    },
    special: {
      text: 'Vanish, then one great cut.',
      script: {
        id: 'dustveil',
        as: 'scatterwind',
        name: 'Dust Veil',
        duration: 1.5,
        invuln: [0, 1.42],
        motion: 'blink',
        strikes: [burst(1.2, 58, 40, 110, 320)],
      },
    },
  },
  oryx: {
    heavy: {
      name: 'Crescent',
      text: 'A broad tripping sweep.',
      move: move({
        id: 'crescent',
        as: 'trip',
        startup: 0.4,
        active: 0.12,
        recovery: 0.42,
        cancel: 0.18,
        dmg: 15,
        poise: 40,
        push: 300,
        lunge: 6,
        down: true,
        shape: { t: 'arc', reach: 100, half: 1.9 },
      }),
    },
    special: {
      text: 'Leap spear-first onto a rival.',
      script: {
        id: 'skyspear',
        as: 'quake',
        name: 'Sky Spear',
        duration: 1.2,
        invuln: [0, 0.8],
        motion: 'leap',
        travel: [0.14, 0.55],
        strikes: [
          burst(0.58, 44, 30, 90, 360, { anchor: 'target', warn: 0.56 }),
          burst(0.74, 104, 12, 40, 340, { anchor: 'target', warn: 0.6 }),
        ],
      },
    },
  },
  juno: {
    heavy: {
      name: 'Anchor Drop',
      text: 'The weight falls far out.',
      move: move({
        id: 'anchordrop',
        as: 'drop',
        startup: 0.4,
        active: 0.12,
        recovery: 0.4,
        cancel: 0.16,
        dmg: 22,
        poise: 64,
        push: 320,
        lunge: 0,
        down: true,
        shape: { t: 'circle', r: 42, off: 108 },
        sound: 'chain',
      }),
    },
    special: {
      text: 'Drag a whole lane in, then crush.',
      script: {
        id: 'tideline',
        as: 'maelstrom',
        name: 'Tide Line',
        duration: 1.25,
        invuln: [0, 0.6],
        motion: 'stand',
        strikes: [
          {
            at: 0.3,
            dur: 0.14,
            warn: 0.3,
            shape: { t: 'line', len: 240, width: 60 },
            anchor: 'self',
            hit: {
              dmg: 9,
              poise: 40,
              push: 0,
              pull: true,
              unblockable: true,
            },
          },
          burst(0.8, 92, 22, 60, 470),
        ],
      },
    },
  },
  pell: {
    heavy: {
      name: 'Drum Dash',
      text: 'Punch straight through a rival.',
      move: move({
        id: 'drumdash',
        as: 'palm',
        startup: 0.17,
        active: 0.16,
        recovery: 0.26,
        cancel: 0.1,
        dmg: 16,
        poise: 34,
        push: 200,
        lunge: 132,
        through: true,
        shape: { t: 'circle', r: 30, off: 16 },
        sound: 'punch',
      }),
    },
    special: {
      text: 'A shout: stagger all, full tempo.',
      script: {
        id: 'warcry',
        name: 'War Cry',
        duration: 0.9,
        invuln: [0, 0.7],
        motion: 'stand',
        tempo: 9,
        strikes: [burst(0.35, 128, 10, 130, 240, { warn: 0.35 })],
      },
    },
  },
};

export function loadoutFor(kind: KindId, alt: AltChoice = {}): Loadout {
  const kit = KITS[kind];
  const other = ALTERNATES[kind];
  return {
    heavy: alt.heavy ? other.heavy.move : kit.heavy,
    charge: alt.heavy ? 0 : kit.charge,
    special: alt.special ? other.special.script : kit.script,
  };
}
