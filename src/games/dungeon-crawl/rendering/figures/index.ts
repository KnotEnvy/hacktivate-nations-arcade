// Every monster's figure, by id.

import type { EnemyTypeId } from '../../data/enemies';
import { BEASTS } from './beasts';
import { DEAD } from './dead';
import { FOES } from './foes';
import type { Figure } from './pen';

export const MOBS = { ...DEAD, ...BEASTS, ...FOES } as Readonly<Record<EnemyTypeId, Figure>>;
