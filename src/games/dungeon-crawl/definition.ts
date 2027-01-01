import type { GameDefinition } from '@/games/shared/definition';

export const definition: GameDefinition = {
  id: 'dungeon-crawl',
  ownTitle: true,
  // A closer camera under a band of readouts on an upright phone.
  upright: true,
  runPhase: game => {
    const g = game as { state: string; inTownWorld(): boolean };
    return g.state === 'recap' ? 'decided' : g.inTownWorld() ? 'menu' : 'play';
  },
  controls: [
    { action: 'Move', keys: 'WASD / arrows · left stick', touch: 'Stick' },
    { action: 'Attack, confirm', keys: 'Space or J · pad A', touch: 'Hit, or tap a choice' },
    { action: 'Dash', keys: 'Shift or C · pad Y', touch: 'Dash' },
    { action: 'Dagger', keys: 'X or K · pad B', touch: 'Toss' },
    { action: 'Class skill', keys: 'Q or L · pad LB', touch: 'Skill' },
    { action: 'Spell, next spell', keys: 'V, G · pad X, RT', touch: 'Spell, tap the cycle mark' },
    { action: 'Scroll', keys: 'F or O · pad LT', touch: 'Tap the scroll' },
    { action: 'Use, talk, leave', keys: 'E · pad RB', touch: 'Use' },
    { action: 'Character sheet', keys: 'Tab · pad Select', touch: 'Tap the book' },
    { action: 'Pack', keys: 'I · press left stick', touch: 'Tap the satchel' },
    { action: 'Retire (hold)', keys: 'R · press right stick', touch: 'Hold the button' },
  ],
  touch: {
    stick: 'full',
    // Two to a row even in a landscape gutter, attack under the thumb. A label
    // longer than these widens its button and the stack climbs over the header.
    buttons: [
      { code: 'KeyV', label: 'Spell' },
      { code: 'KeyE', label: 'Use' },
      { code: 'KeyQ', label: 'Skill' },
      { code: 'KeyX', label: 'Toss' },
      { code: 'KeyC', label: 'Dash' },
      { code: 'Space', label: 'Hit' },
    ],
  },
  gamepad: { 2: 'KeyV', 6: 'KeyF', 7: 'KeyG', 10: 'KeyI', 11: 'KeyR' },
  payout: { scorePerCoin: 30, coinsPerPickup: 28, maxCoinsPerMinute: 550 },
  // Endless delves have no last floor, and a kill pays base x combo (5) x depth
  // (1 + 0.25 a floor). Killing everything on every floor adds up to about
  // 150,000 by floor 10, 61 million by floor 200 and passes the platform's own
  // 100 million ceiling near floor 260. At an impossible 15 seconds a floor that
  // is under 27,000 a second; the rate is about double and the grace covers the
  // first dozen floors outright. scoringLimits.test.ts keeps this true.
  scoring: {
    maxScore: 100_000_000,
    maxScorePerSecond: 50_000,
    scoreGrace: 250_000,
    maxPickups: 100_000,
  },
};
