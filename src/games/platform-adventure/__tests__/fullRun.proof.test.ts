// The whole story played through the real loop by the bot, and every
// achievement earned from what the game sends at the end of a run.
// Slow, so it runs on request: PROOF=1 npx jest --config jest.dev.config.js fullRun
import { ACHIEVEMENTS } from '@/data/Achievements';
import { definition } from '../definition';
import { Bot } from '../testing/bot';

const proof = process.env.PROOF === '1' ? it : it.skip;
const best: Record<string, number> = {};

function record(bot: Bot): Record<string, unknown> {
    const sent = bot.game.getScore() as unknown as Record<string, unknown>;
    for (const [key, value] of Object.entries(sent)) {
        if (typeof value === 'number') best[key] = Math.max(best[key] ?? 0, value);
    }
    const { maxScore = 0, maxScorePerSecond = 0, scoreGrace = 0 } = definition.scoring ?? {};
    const seconds = Number(sent.timePlayedMs) / 1000;
    expect(Number(sent.score)).toBeLessThanOrEqual(maxScore);
    expect(Number(sent.score)).toBeLessThanOrEqual(scoreGrace + maxScorePerSecond * seconds);
    return sent;
}

function finishStory(bot: Bot): Record<string, unknown> {
    bot.play(() => bot.game.isGameOver(), 1500);
    expect(bot.log).toEqual([]);
    expect(bot.game.isGameOver()).toBe(true);
    const sent = record(bot);
    console.log(JSON.stringify(sent), `frames ${bot.frames}`);
    return sent;
}

proof('New Game plays to the ending and every achievement can be earned', () => {
    // A clean, quick run that never draws the blade in the first chamber
    const first = finishStory(new Bot({ pacifist: true, gemsIn: [0] }));
    expect(first).toMatchObject({ levels_completed: 5, found_owl: true, deaths: 0 });

    // Two thorough runs take the lifetime gems past a hundred
    for (let run = 0; run < 2 && (best.gems_collected ?? 0) < 100; run++) {
        finishStory(new Bot({ gemsIn: [0, 1, 2, 3, 4] }));
    }

    // Standing guard against the first chamber's guards
    const parrier = new Bot({ parries: 50 });
    expect(parrier.play(s => s.stats.totalBlocksEver >= 50, 400)).toBe(true);
    parrier.game.finishRun();
    record(parrier);

    const earnable = ACHIEVEMENTS.filter(a => a.gameId === definition.id);
    expect(earnable).toHaveLength(13);
    const missed = earnable.filter(a => !((best[a.requirement.type] ?? 0) >= a.requirement.value));
    expect(missed.map(a => a.id)).toEqual([]);
}, 2_400_000);
