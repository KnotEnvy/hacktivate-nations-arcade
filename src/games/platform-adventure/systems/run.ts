// One run's score, clock and deeds. Pure, so the rules can be tested alone.
import { SCORING, SPEEDRUN_SECONDS, TIMER, TIME_LORD_SECONDS } from '../core/config';
import type { LifetimeStats } from './persistence';

export type SeekerChoice = 'torch' | 'left' | 'carried';

export interface LevelTally {
    damages: number;
    blocks: number;
    scoredBlocks: number;
    gems: number;
    guards: number;
    seconds: number;
    swordDrawn: boolean;
}

export interface Deeds {
    captain: boolean;
    shadow: boolean;
    owl: boolean;
    flawless: boolean;
    allGems: boolean;
    pacifist: boolean;
    timeLord: boolean;
    speedrun: boolean;
}

/** A run's figures at one moment, to go back to. */
export interface RunMark {
    score: number;
    time: number;
    gems: number;
    guards: number;
    secrets: number;
    seekerChoice: SeekerChoice | null;
    level: LevelTally;
}

export interface BreakdownLine {
    label: string;
    value: number;
}

const freshTally = (): LevelTally => ({
    damages: 0, blocks: 0, scoredBlocks: 0, gems: 0, guards: 0, seconds: 0, swordDrawn: false,
});

const freshDeeds = (): Deeds => ({
    captain: false, shadow: false, owl: false, flawless: false,
    allGems: false, pacifist: false, timeLord: false, speedrun: false,
});

export class Run {
    score = 0;
    time: number = TIMER.start;
    gems = 0;
    guardsDefeated = 0;
    deaths = 0;
    timePenalty = 0;
    secrets = 0;
    levelsCompleted = 0;
    /** Seconds spent playing: cutscenes, menus and dialogue excluded. */
    playSeconds = 0;
    fromFirstLevel = true;
    seekerChoice: SeekerChoice | null = null;
    deeds: Deeds = freshDeeds();
    level: LevelTally = freshTally();
    private entry: RunMark = {
        score: 0, time: 0, gems: 0, guards: 0, secrets: 0, seekerChoice: null, level: freshTally(),
    };

    constructor(startLevel = 0) {
        this.fromFirstLevel = startLevel === 0;
    }

    enterLevel(timeBonus: number): void {
        this.time = Math.min(TIMER.max, this.time + timeBonus);
        this.level = freshTally();
        this.entry = this.mark();
    }

    mark(): RunMark {
        return {
            score: this.score, time: this.time, gems: this.gems, guards: this.guardsDefeated,
            secrets: this.secrets, seekerChoice: this.seekerChoice, level: { ...this.level },
        };
    }

    /** Back to a marked moment. `deathCost` seconds are taken for a death. */
    rewind(mark: RunMark, deathCost = 0): void {
        this.score = mark.score;
        this.time = Math.max(30, mark.time - deathCost);
        this.gems = mark.gems;
        this.guardsDefeated = mark.guards;
        this.secrets = mark.secrets;
        this.seekerChoice = mark.seekerChoice;
        this.timePenalty += deathCost;
        this.level = { ...mark.level };
    }

    /** Back to how the level began. */
    retryLevel(deathCost = 0): void {
        this.rewind(this.entry, deathCost);
    }

    tick(dt: number): void {
        this.time = Math.max(0, this.time - dt);
        this.level.seconds += dt;
        this.playSeconds += dt;
    }

    gem(): void {
        this.gems++;
        this.level.gems++;
        this.score += SCORING.GEM_VALUE;
    }

    guardDown(): void {
        this.guardsDefeated++;
        this.level.guards++;
        this.score += SCORING.GUARD_KILL;
    }

    block(scored: boolean): void {
        this.level.blocks++;
        if (!scored) return;
        this.level.scoredBlocks++;
        this.score += SCORING.PERFECT_BLOCK;
    }

    private get speedy(): boolean {
        return this.level.seconds < SCORING.SPEED_THRESHOLD;
    }

    private timeScore(): number {
        return Math.floor(this.time) * SCORING.TIME_VALUE * (this.speedy ? SCORING.SPEED_MULTIPLIER : 1);
    }

    breakdown(totalGems: number): BreakdownLine[] {
        const t = this.level;
        const lines: BreakdownLine[] = [
            { label: `Gems ${t.gems}/${totalGems}`, value: t.gems * SCORING.GEM_VALUE },
            { label: this.speedy ? 'Time left (x2 speed)' : 'Time left', value: this.timeScore() },
        ];
        if (t.guards > 0) lines.push({ label: `Guards defeated ${t.guards}`, value: t.guards * SCORING.GUARD_KILL });
        if (t.scoredBlocks > 0) lines.push({ label: `Blocks ${t.scoredBlocks}`, value: t.scoredBlocks * SCORING.PERFECT_BLOCK });
        if (t.damages === 0) lines.push({ label: 'Flawless', value: SCORING.NO_HIT_BONUS });
        if (totalGems > 0 && t.gems >= totalGems) lines.push({ label: 'Every gem', value: SCORING.ALL_GEMS_BONUS });
        return lines;
    }

    /** The bonus paid for the last chamber, when the Owl is taken. */
    finalBonus(totalGems: number): number {
        const t = this.level;
        let bonus = this.timeScore() + t.scoredBlocks * SCORING.PERFECT_BLOCK;
        if (t.damages === 0) bonus += SCORING.NO_HIT_BONUS;
        if (totalGems > 0 && t.gems >= totalGems) bonus += SCORING.ALL_GEMS_BONUS;
        return bonus;
    }

    /** Record what this level earned, as it is finished. */
    completeLevel(index: number, totalGems: number): void {
        const t = this.level;
        this.levelsCompleted++;
        if (t.damages === 0) this.deeds.flawless = true;
        if (this.time >= TIME_LORD_SECONDS) this.deeds.timeLord = true;
        if (totalGems > 0 && t.gems >= totalGems) this.deeds.allGems = true;
        if (index === 0 && !t.swordDrawn) this.deeds.pacifist = true;
    }

    takeOwl(totalGems: number): number {
        const bonus = this.finalBonus(totalGems) + SCORING.OWL;
        this.completeLevel(4, totalGems);
        this.score += bonus;
        this.deeds.owl = true;
        if (this.fromFirstLevel && this.playSeconds < SPEEDRUN_SECONDS) this.deeds.speedrun = true;
        return bonus;
    }

    /** Every number achievements and the server read, by their agreed names. */
    metrics(stats: LifetimeStats): Record<string, number | boolean> {
        const d = this.deeds;
        return {
            levels_completed: this.levelsCompleted,
            gems_collected: stats.totalGemsEver,
            run_gems: this.gems,
            guards_defeated: this.guardsDefeated,
            deaths: this.deaths,
            found_owl: d.owl,
            time_remaining: Math.floor(this.time),
            captain_defeated: Number(d.captain),
            shadow_defeated: Number(d.shadow),
            blocks_total: stats.totalBlocksEver,
            owl_found: Number(d.owl),
            flawless_level: Number(d.flawless),
            all_gems_level: Number(d.allGems),
            speedrun_complete: Number(d.speedrun),
            time_bonus: Number(d.timeLord),
            pacifist_level1: Number(d.pacifist),
            secrets_found: this.secrets,
        };
    }
}
