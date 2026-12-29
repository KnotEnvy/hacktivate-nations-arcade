// One plain line of real progress for a save, so a player can tell two copies
// apart. Reads the stored JSON directly: the hub must not load game code for it,
// and the payload may be any older shape.

type Bag = Record<string, unknown>;

const bag = (value: unknown): Bag =>
  value && typeof value === 'object' && !Array.isArray(value) ? (value as Bag) : {};
const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
const num = (value: unknown): number =>
  typeof value === 'number' && Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0;
const sum = (values: unknown[]): number => values.reduce<number>((total, v) => total + num(v), 0);
const top = (value: unknown): number => Math.max(0, ...list(value).map(num));

/** "3 wins", or nothing for zero. */
const some = (count: number, one: string, many = `${one}s`): string =>
  count > 0 ? `${count.toLocaleString('en')} ${count === 1 ? one : many}` : '';
const best = (label: string, value: unknown): string =>
  num(value) > 0 ? `${label} ${num(value).toLocaleString('en')}` : '';
const capital = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

const DESCRIBE: Record<string, (save: Bag) => string[]> = {
  'dungeon-crawl': save => {
    // Version 1 held a single hero.
    const heroes = save.character ? [save.character] : Object.values(bag(save.characters));
    return heroes
      .map(bag)
      .sort((a, b) => num(b.level) - num(a.level))
      .slice(0, 3)
      .map(hero => `${capital(String(hero.classId ?? 'hero'))} level ${num(hero.level)}`);
  },
  'platform-adventure': save => {
    const progress = bag(save.progress);
    return [
      num(progress.unlockedLevels) > 1 ? `Chamber ${num(progress.unlockedLevels)} open` : '',
      best('best score', top(progress.levelBestScores)),
      some(num(bag(save.stats).totalGemsEver), 'gem'),
    ];
  },
  'sim-farm': save => {
    const farms = bag(save.farms);
    const day = (mode: string, label: string) =>
      farms[mode] ? `${label} farm on day ${num(bag(farms[mode]).day) + 1}` : '';
    return [
      day('campaign', 'Story'),
      day('endless', 'Endless'),
      some(num(bag(save.life).harvests), 'harvest'),
    ];
  },
  'block-defense': save => {
    const stars = Object.values(bag(save.stars)).map(top);
    return [
      some(sum(stars), 'star'),
      some(stars.filter(count => count > 0).length, 'map won', 'maps won'),
      save.run ? `Wave ${num(bag(save.run).wave) + 1} in progress` : '',
    ];
  },
  'target-shooter': save => [
    some(
      Object.values(bag(save.drills)).filter(drill => num(bag(drill).medal) > 0).length,
      'drill with a medal',
      'drills with a medal'
    ),
    some(num(save.tickets), 'ticket'),
  ],
  'side-scroll-action': save => [
    some(list(save.cleared).length, 'stage cleared', 'stages cleared'),
    some(sum(Object.values(bag(save.upgrades))), 'upgrade'),
    some(num(save.scrap), 'scrap', 'scrap'),
  ],
  'battle-arena': save => [
    some(num(bag(save.totals).boutsWon), 'bout won', 'bouts won'),
    some(list(save.trials).length, 'trial passed', 'trials passed'),
    some(sum(Object.values(bag(save.xp))), 'XP', 'XP'),
  ],
  'puzzle-rpg': save => [
    some(list(save.cleared).length, 'place cleared', 'places cleared'),
    some(num(save.xp), 'XP', 'XP'),
    some(num(bag(save.stats).battles), 'battle'),
  ],
  'ice-hockey': save => {
    const career = bag(save.career);
    return [
      save.season ? `Season round ${num(bag(save.season).round) + 1}` : '',
      some(num(career.wins), 'win'),
      some(num(career.titles), 'title'),
    ];
  },
  'puzzle-quest': save => {
    const meta = bag(save.meta);
    return [
      save.run ? 'Campaign in progress' : '',
      some(sum(Object.values(bag(meta.wins))), 'campaign won', 'campaigns won'),
      best('best score', meta.bestScore),
    ];
  },
  'rhythm-challenge': save => [
    some(
      new Set(Object.keys(bag(save.records)).map(key => key.split(':')[0])).size,
      'song cleared',
      'songs cleared'
    ),
    some(sum(Object.values(bag(save.tour))), 'tour star'),
    some(num(save.fans), 'fan'),
  ],
  bowling: save => [
    some(num(save.beaten), 'rival beaten', 'rivals beaten'),
    best('best game', save.bestGame),
    some(num(save.games), 'game'),
  ],
  'mini-golf': save => [
    some(list(save.best).filter(strokes => num(strokes) > 0).length, 'hole finished', 'holes finished'),
    some(num(save.rounds), 'round'),
    num(save.bestRound) > 0 ? `best round ${num(save.bestRound)} strokes` : '',
  ],
  bubble: save => [
    num(save.unlocked) > 0 ? `Tank ${num(save.unlocked) + 1} open` : '',
    some(sum(list(save.stars)), 'star'),
    best('best score', save.best),
  ],
  'tower-builder': save => [
    some(num(save.xp), 'crew XP', 'crew XP'),
    some(num(save.best), 'floor at best', 'floors at best'),
  ],
  'color-drop': save => [best('Best level', save.bestLevel), best('best score', save.bestScore)],
  puzzle: save => [
    best('Best climb', save.bestClimb),
    best('best dash', save.bestDash),
    num(save.bestSprint) > 0 ? `sprint in ${num(save.bestSprint)} seconds` : '',
  ],
};

export const describeSave = (gameId: string, payload: unknown): string => {
  const parts = (DESCRIBE[gameId]?.(bag(payload)) ?? []).filter(Boolean);
  if (parts.length > 0) return capital(parts.join(' · '));
  return DESCRIBE[gameId] ? 'Just started' : 'Saved progress';
};
