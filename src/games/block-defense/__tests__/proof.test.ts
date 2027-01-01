/**
 * The long proofs, run with PROOF=1: every sheet on every difficulty won with
 * mouse and keys through the real game loop, and the balance behind it.
 */
import { MAPS } from '../content/maps';
import { BOTS, simulate, type Bot } from '../testing/bots';
import { pilot } from '../testing/pilot';
import { rig } from '../testing/rig';

const proof = process.env.PROOF === '1' ? describe : describe.skip;
const KEY = 'hna-save:block-defense:guest';
const NAMES = ['Apprentice', 'Joiner', 'Master'];
/** Fixed draws to try in turn; the first win counts. */
const SEEDS = [11, 1, 2, 3, 4, 5];
const BALANCE_SEEDS = 6;

/** Play one sheet with hands, from the map table to the end of the run. */
function play(sheet: number, difficulty: 0 | 1 | 2, seed: number) {
  localStorage.clear();
  let s = seed;
  jest.spyOn(Math, 'random').mockImplementation(() => {
    s = (s * 48271) % 2147483647;
    return s / 2147483647;
  });
  const stars: Record<string, number[]> = {};
  for (let i = 0; i < sheet; i++) stars[MAPS[i].id] = [0, 3, 0];
  localStorage.setItem(
    KEY,
    JSON.stringify({ version: 1, stars, taught: true })
  );
  const r = rig();
  const script = pilot(r.eyes, r.hands, { sheet, difficulty, seed });
  let frames = 0;
  let waves = 0;
  while (!r.game.isGameOver() && frames < 60 * 60 * 30) {
    script.next();
    r.game.update(1 / 60);
    if (frames % 600 === 0) r.game.render(r.ctx);
    waves = r.eyes().battle?.world.wave ?? waves;
    frames++;
  }
  const saved = JSON.parse(localStorage.getItem(KEY) ?? '{}');
  const earned: number = saved.stars?.[MAPS[sheet].id]?.[difficulty] ?? 0;
  jest.restoreAllMocks();
  return { over: r.game.isGameOver(), earned, waves, minutes: frames / 3600 };
}

proof('every sheet can be won with hands', () => {
  it.each([0, 1, 2] as const)(
    'on difficulty %i',
    difficulty => {
      const lines: string[] = [];
      const lost: string[] = [];
      MAPS.forEach((map, sheet) => {
        let tries = 0;
        for (const seed of SEEDS) {
          tries++;
          const run = play(sheet, difficulty, seed);
          expect(run.over).toBe(true);
          if (run.earned > 0) {
            lines.push(
              `${sheet + 1} ${map.id}: ${run.earned} stars, seed ${seed} (try ${tries}), ${run.minutes.toFixed(1)} min`
            );
            return;
          }
        }
        lost.push(map.id);
      });
      process.stdout.write(`\n${NAMES[difficulty]}\n  ${lines.join('\n  ')}\n`);
      expect(lost).toEqual([]);
    },
    1_200_000
  );
});

interface Tally {
  wins: number;
  early: number;
  games: number;
}

function tally(bot: Bot, difficulty: 0 | 1 | 2): Tally {
  const out: Tally = { wins: 0, early: 0, games: 0 };
  MAPS.forEach((_, map) => {
    for (let seed = 1; seed <= BALANCE_SEEDS; seed++) {
      const result = simulate(bot, { map, difficulty, seed });
      out.games++;
      if (result.won) out.wins++;
      else if (result.waves <= 2) out.early++;
    }
  });
  return out;
}

proof('balance', () => {
  it('rewards skill and support, and good play is never out in three waves', () => {
    const players: Array<[string, Bot]> = [
      ['careless', BOTS.careless],
      ['no maze', BOTS.nomaze],
      ['sensible', BOTS.sensible],
      ['expert', BOTS.expert],
      ['no glue or chalk', { ...BOTS.expert, without: ['glue', 'chalk'] }],
      ['no bow or mallet', { ...BOTS.expert, without: ['longbow', 'mallet'] }],
    ];
    const table = new Map<string, Tally[]>();
    for (const [name, bot] of players) {
      table.set(
        name,
        ([0, 1, 2] as const).map(d => tally(bot, d))
      );
    }
    const percent = (t: Tally) => Math.round((100 * t.wins) / t.games);
    process.stdout.write(
      '\nwin % (lost by wave 3) on Apprentice / Joiner / Master\n' +
        [...table]
          .map(
            ([name, row]) =>
              `  ${name.padEnd(18)} ${row.map(t => `${percent(t)}% (${t.early})`).join('  ')}`
          )
          .join('\n') +
        '\n'
    );
    const of = (name: string, d: number) => percent(table.get(name)![d]);
    expect(table.get('expert')!.map(t => t.early)).toEqual([0, 0, 0]);
    expect(of('expert', 2)).toBeGreaterThanOrEqual(80);
    expect(of('expert', 2) - of('sensible', 2)).toBeGreaterThanOrEqual(15);
    expect(of('careless', 2)).toBeLessThanOrEqual(20);
    // Glue and Chalk earn their place; the heavy towers are not compulsory.
    expect(of('expert', 2) - of('no glue or chalk', 2)).toBeGreaterThanOrEqual(
      8
    );
    expect(of('no bow or mallet', 1)).toBeGreaterThanOrEqual(80);
  }, 3_600_000);
});
