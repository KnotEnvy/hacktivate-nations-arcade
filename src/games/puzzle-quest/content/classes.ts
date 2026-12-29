import type { ClassDef, ClassId, Difficulty, DifficultyDef } from './types';

export const CLASSES: Record<ClassId, ClassDef> = {
  rubricator: {
    id: 'rubricator',
    name: 'Rubricator',
    motto: 'Strike while the ink is wet',
    hp: 80,
    colors: ['ember', 'dusk'],
    passive: 'Red Ink: your skull matches deal +2.',
    plan: 'Skulls, burns and finishing blows',
    starting: ['red-stroke', 'skull-ink', 'scorching-rubric', 'fevered-hand'],
    learnable: ['strikethrough', 'final-flourish', 'oak-gall', 'cinder-script'],
  },
  glazier: {
    id: 'glazier',
    name: 'Glazier',
    motto: 'Cut the window to suit you',
    hp: 56,
    colors: ['tide', 'ember'],
    passive: 'Cut Glass: big matches raise ward; bursting panes deal 2.',
    plan: 'Reshape the board, shelter behind ward',
    starting: ['came-ward', 'glass-cutter', 'kiln-kiss', 'falling-pane'],
    learnable: ['stain', 'rose-shatter', 'mend-lead', 'lancet-light'],
  },
  apiarist: {
    id: 'apiarist',
    name: 'Apiarist',
    motto: 'Slow sting, sweet mend',
    hp: 74,
    colors: ['leaf', 'dusk'],
    passive: 'Sweet Work: each Leaf match restores 1.',
    plan: 'Venom through ward, honey and smoke',
    starting: ['sting', 'honey-salve', 'swarm', 'smoke-hive'],
    learnable: ['pollinate', 'drowsy-nectar', 'wax-seal', 'queens-wrath'],
  },
};

export const CLASS_IDS: ClassId[] = ['rubricator', 'glazier', 'apiarist'];

export const DIFFICULTIES: Record<Difficulty, DifficultyDef> = {
  novice: {
    id: 'novice',
    name: 'Novice',
    text: 'Gentle beasts. 5 candles.',
    candles: 5,
    enemyHp: 0.8,
    enemyDamage: 0.7,
    noise: 7,
    caution: 0,
    deny: 0,
    scoreMultiplier: 1,
  },
  journeyman: {
    id: 'journeyman',
    name: 'Journeyman',
    text: 'They watch the board. 3 candles.',
    candles: 3,
    enemyHp: 1,
    enemyDamage: 1,
    noise: 2.5,
    caution: 0.45,
    deny: 1,
    scoreMultiplier: 1.5,
  },
  master: {
    id: 'master',
    name: 'Master',
    text: 'They deny you. 2 candles.',
    candles: 2,
    enemyHp: 1.2,
    enemyDamage: 1.15,
    noise: 0.4,
    caution: 0.9,
    deny: 1.6,
    scoreMultiplier: 2,
  },
};

export const DIFFICULTY_IDS: Difficulty[] = ['novice', 'journeyman', 'master'];
