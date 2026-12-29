// How hard each chamber is for human hands. Slow, so it runs on request:
// PROOF=1 npx jest --config jest.dev.config.js difficulty
// RUNS sets the runs per skill (default 20).
import { createRng } from '@/games/shared/fx/juice';
import { HANDS, HumanBot, type Hands } from '../testing/humanBot';

const proof = process.env.PROOF === '1' ? it : it.skip;
const RUNS = Number(process.env.RUNS ?? 20);
/** Perfect hands: whatever kills them is the chamber or the bot, not the player. */
const PERFECT: Hands = { name: 'perfect', reaction: 0.2, jitter: 0 };

interface Tally {
    deaths: number[];
    hits: number[];
    clock: number[];
    finished: number;
    runs: number;
    reached: number[];
    where: Map<string, number>;
    wounds: Map<string, number>;
}

function play(hands: Hands, runs: number): Tally {
    const tally: Tally = { deaths: [0, 0, 0, 0, 0], hits: [0, 0, 0, 0, 0], clock: [0, 0, 0, 0, 0], finished: 0, runs, reached: [0, 0, 0, 0, 0], where: new Map(), wounds: new Map() };
    const random = Math.random;
    try {
        for (let n = 0; n < runs; n++) {
            localStorage.clear();
            Math.random = createRng(9000 + n);
            const bot = new HumanBot(hands, 100 + n);
            bot.play(() => bot.game.isGameOver(), 2400);
            const won = bot.game.isGameOver() && bot.gaveUpIn === null;
            if (won) tally.finished++;
            bot.chamberSeconds.forEach((seconds, i) => {
                if (seconds === 0) return;
                tally.reached[i]++;
                tally.clock[i] += seconds;
            });
            for (const w of bot.wounds) {
                tally.hits[w.chamber - 1] += w.hearts;
                const key = `ch${w.chamber} ${w.cause} @${w.col},${w.row}`;
                tally.wounds.set(key, (tally.wounds.get(key) ?? 0) + w.hearts);
            }
            for (const d of bot.deaths) {
                tally.deaths[d.chamber - 1]++;
                const key = `ch${d.chamber} ${d.cause} @${d.col},${d.row}`;
                tally.where.set(key, (tally.where.get(key) ?? 0) + 1);
            }
        }
    } finally {
        Math.random = random;
    }
    return tally;
}

proof('each chamber, by perfect hands and three human ones', () => {
    const report: string[] = [];
    const results = [PERFECT, ...Object.values(HANDS)].map(hands => {
        const t = play(hands, hands === PERFECT ? 1 : RUNS);
        const row = t.reached.map((reached, i) =>
            `ch${i + 1}: ${(t.deaths[i] / Math.max(1, reached)).toFixed(2)} deaths, ${(t.hits[i] / Math.max(1, reached)).toFixed(1)} hearts lost, ${Math.round(t.clock[i] / Math.max(1, reached))} s, reached ${reached}/${t.runs}`);
        const spots = [...t.where].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k, v]) => `${k} x${v}`);
        const sore = [...t.wounds].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([k, v]) => `${k} x${v}`);
        report.push(`${hands.name}: finished ${t.finished}/${t.runs}\n  ${row.join('\n  ')}\n  deaths: ${spots.join('; ')}\n  hearts: ${sore.join('; ')}`);
        return t;
    });
    process.stdout.write(`${report.join('\n')}\n`);
    const [perfect, beginner, average, good] = results;
    expect(perfect.finished).toBe(1);
    expect(perfect.deaths).toEqual([0, 0, 0, 0, 0]);
    // The first chamber is kind, no chamber is a wall, and everyone gets to the end
    expect(beginner.deaths[0] / RUNS).toBeLessThanOrEqual(0.25);
    for (const t of [beginner, average, good]) {
        expect(Math.max(...t.deaths) / RUNS).toBeLessThanOrEqual(0.5);
        expect(t.finished).toBeGreaterThanOrEqual(Math.ceil(RUNS * 0.9));
    }
}, 3_000_000);
