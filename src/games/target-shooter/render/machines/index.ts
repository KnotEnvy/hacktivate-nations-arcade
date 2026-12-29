// The five contraptions, by the drill that fights them.

import { CUCKOO } from './cuckoo';
import { MILL } from './mill';
import { ORGAN } from './organ';
import { ORRERY } from './orrery';
import type { Machine } from './types';
import { WINDMILL } from './windmill';

export type { Machine, MachineState, Part } from './types';

export const MACHINES: Readonly<Record<string, Machine>> = {
  'mill-wheel': MILL,
  cuckoo: CUCKOO,
  orrery: ORRERY,
  windmill: WINDMILL,
  'steam-organ': ORGAN,
};
