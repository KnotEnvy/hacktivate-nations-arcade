import type { KindId, PersonaId } from '../sim/types';

export const PERSONAS: Record<
  PersonaId,
  { name: string; line: string }
> = {
  opportunist: { name: 'Opportunist', line: 'strikes the distracted' },
  duelist: { name: 'Duelist', line: 'picks one foe and reads them' },
  bully: { name: 'Bully', line: 'hounds the weakest' },
  coward: { name: 'Coward', line: 'flees, then stabs backs' },
  showman: { name: 'Showman', line: 'plays to the stands' },
};

export const PERSONA_IDS = Object.keys(PERSONAS) as PersonaId[];

const NAMES = [
  'Dorran',
  'Ilka',
  'Mabry',
  'Teodric',
  'Noor',
  'Rusk',
  'Ysolde',
  'Quenby',
  'Lio',
  'Harrow',
  'Vesna',
  'Oda',
  'Falk',
  'Amaro',
  'Tamsin',
  'Cobb',
  'Iseult',
  'Zeno',
  'Marl',
  'Sunniva',
  'Jarek',
  'Petra',
];

export interface Entrant {
  name: string;
  kind: KindId;
  persona: PersonaId;
  /** Palette: 0 is reserved for the player. */
  variant: number;
}

const take = <T>(from: T[], rng: () => number): T =>
  from.splice(Math.floor(rng() * from.length), 1)[0];

/** Distinct names, and as much spread of kits and tempers as the count allows. */
export function makeEntrants(
  count: number,
  kinds: KindId[],
  rng: () => number
): Entrant[] {
  const names = [...NAMES];
  let kindBag: KindId[] = [];
  let personaBag: PersonaId[] = [];
  return Array.from({ length: count }, (_, i) => {
    if (!kindBag.length) kindBag = [...kinds];
    if (!personaBag.length) personaBag = [...PERSONA_IDS];
    return {
      name: take(names, rng) ?? `Rival ${i + 1}`,
      kind: take(kindBag, rng),
      persona: take(personaBag, rng),
      variant: 1 + (i % 4),
    };
  });
}
