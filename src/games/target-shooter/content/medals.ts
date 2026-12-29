// Score needed for silver and gold on each drill, for each way of aiming, set
// from the simulated shooters in testing/bots.ts so that no way of aiming earns
// a medal more easily than a mouse does. Bronze is finishing the drill.

import type { InputKind } from '../core/types';

export const MEDAL_SCORES: Record<
  string,
  Record<InputKind, readonly [number, number]>
> = {
  'warm-up': {
    mouse: [8800, 10100],
    touch: [9400, 10400],
    keys: [8300, 9500],
  },
  'duck-parade': {
    mouse: [10500, 14200],
    touch: [11300, 14900],
    keys: [10200, 12100],
  },
  china: {
    mouse: [9300, 12700],
    touch: [10200, 13700],
    keys: [9200, 11300],
  },
  'three-decks': {
    mouse: [11400, 17500],
    touch: [14200, 18200],
    keys: [11300, 15600],
  },
  'rush-hour': {
    mouse: [12300, 19200],
    touch: [13100, 20100],
    keys: [11700, 17400],
  },
  'mill-wheel': {
    mouse: [12600, 14600],
    touch: [13800, 15300],
    keys: [13300, 15200],
  },
  'shutter-row': {
    mouse: [9600, 13200],
    touch: [10900, 13900],
    keys: [8500, 11100],
  },
  'barrel-bobbers': {
    mouse: [8600, 12200],
    touch: [10400, 14300],
    keys: [8600, 11000],
  },
  'mind-the-lamps': {
    mouse: [8200, 12200],
    touch: [9800, 13300],
    keys: [7500, 10400],
  },
  'double-take': {
    mouse: [11600, 16500],
    touch: [13200, 17500],
    keys: [11400, 14100],
  },
  'lights-out': {
    mouse: [9600, 14100],
    touch: [10400, 14900],
    keys: [7300, 10700],
  },
  cuckoo: {
    mouse: [10000, 15400],
    touch: [10600, 15500],
    keys: [9100, 13000],
  },
  'long-swing': {
    mouse: [9600, 14500],
    touch: [11600, 14700],
    keys: [10000, 11800],
  },
  chimes: {
    mouse: [13300, 16100],
    touch: [14000, 16700],
    keys: [9900, 14000],
  },
  chandelier: {
    mouse: [9300, 14200],
    touch: [11600, 16100],
    keys: [8900, 13800],
  },
  'crossed-chains': {
    mouse: [5700, 9200],
    touch: [5900, 8900],
    keys: [5700, 8500],
  },
  'cut-the-rope': {
    mouse: [18300, 23900],
    touch: [22200, 26800],
    keys: [17700, 22300],
  },
  orrery: {
    mouse: [10700, 16600],
    touch: [11600, 17000],
    keys: [10800, 15500],
  },
  'clay-launch': {
    mouse: [8900, 13300],
    touch: [10000, 13900],
    keys: [8300, 10700],
  },
  breeze: {
    mouse: [5600, 11700],
    touch: [7300, 13300],
    keys: [5900, 9500],
  },
  'far-shelf': {
    mouse: [5100, 9000],
    touch: [6500, 11100],
    keys: [5200, 8100],
  },
  squall: {
    mouse: [5600, 11100],
    touch: [6400, 12000],
    keys: [5600, 8500],
  },
  'kite-line': {
    mouse: [5800, 10400],
    touch: [6500, 11300],
    keys: [5600, 8700],
  },
  windmill: {
    mouse: [10000, 17000],
    touch: [11000, 17400],
    keys: [9100, 14900],
  },
  'angle-irons': {
    mouse: [17000, 18700],
    touch: [17900, 18800],
    keys: [18000, 18700],
  },
  'bell-banks': {
    mouse: [11100, 14100],
    touch: [11600, 14200],
    keys: [10600, 13300],
  },
  'chain-reaction': {
    mouse: [17000, 21500],
    touch: [21100, 25100],
    keys: [16800, 21000],
  },
  'needle-work': {
    mouse: [6000, 7700],
    touch: [6600, 8500],
    keys: [5900, 7300],
  },
  'grand-trick': {
    mouse: [17300, 23100],
    touch: [21100, 24900],
    keys: [16200, 21200],
  },
  'steam-organ': {
    mouse: [15500, 19000],
    touch: [16200, 18700],
    keys: [13000, 17900],
  },
};
