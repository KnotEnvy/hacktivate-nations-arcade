// Health, clock, score and gems while playing; the boss bar and short cues.
import { getPlayerSettings } from '@/lib/playerSettings';
import { VIEW_H, VIEW_W } from '../core/config';
import type { Speaker, StoryEvent } from '../levels/StoryData';
import type { LevelSession } from '../systems/level';
import { crystalShard, disc, fillPoly, glow, stroke, wrapText } from './paint';
import { SPEAKER_COLOR, SPEAKER_NAME } from './portraits';
import { BAD, INK, outlined, panel, text, type Rect } from './ui';
import { sansFont } from '@/games/shared/hud/canvasUi';

export interface HudState {
    time: number;
    banner: { text: string; left: number } | null;
    bark: { speaker: Speaker; text: string; left: number } | null;
    toast: { text: string; left: number } | null;
    /** The chamber's name, shown while play already runs. */
    card: { level: number; left: number } | null;
    /** Contextual prompt, already worded for the device. */
    hint: string | null;
    hurtPulse: number;
    gemPulse: number;
}

export const freshHud = (): HudState => ({
    time: 0, banner: null, bark: null, toast: null, card: null, hint: null, hurtPulse: 0, gemPulse: 0,
});

export function updateHud(hud: HudState, dt: number): void {
    hud.time += dt;
    hud.hurtPulse = Math.max(0, hud.hurtPulse - dt);
    hud.gemPulse = Math.max(0, hud.gemPulse - dt);
    for (const key of ['banner', 'bark', 'toast', 'card'] as const) {
        const item = hud[key];
        if (item && (item.left -= dt) <= 0) hud[key] = null;
    }
}

function heart(ctx: CanvasRenderingContext2D, x: number, y: number, full: boolean, scale: number): void {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    const shape: Array<[number, number]> = [[0, -13], [9, -4], [6, 9], [0, 14], [-6, 9], [-9, -4]];
    if (full) {
        fillPoly(ctx, shape, '#8ff3e8');
        fillPoly(ctx, [[0, -13], [0, 14], [-6, 9], [-9, -4]], '#46c9c4');
        stroke(ctx, [[-4, -5], [0, -10]], '#ffffff', 2);
    } else {
        // Empty is hollow and cracked, so it differs by more than colour
        fillPoly(ctx, shape, '#141b29');
        stroke(ctx, [...shape, shape[0]], '#6d7c99', 1.5);
        stroke(ctx, [[-4, -4], [2, 2], [-2, 8]], '#6d7c99', 1.5);
    }
    ctx.restore();
}

/** Chamber text goes low when Kael (or a shout) has the top of the screen. */
export const captionLow = (hud: HudState, headY: number): boolean => hud.bark !== null || headY < 250;

const CAPTION_W = 660;
const CAPTION_SIZE = 25;
const CAPTION_LINE = 31;

/** A line of chamber text, read while moving. Returns where it was drawn. */
export function drawCaption(
    ctx: CanvasRenderingContext2D,
    line: StoryEvent,
    body: string,
    visible: number,
    low: boolean,
): Rect {
    ctx.font = sansFont(CAPTION_SIZE, 700);
    const rows = wrapText(ctx, body, CAPTION_W - 30);
    const h = 40 + rows.length * CAPTION_LINE;
    const x = (VIEW_W - CAPTION_W) / 2;
    const y = low ? VIEW_H - h - 48 : 116;
    const color = SPEAKER_COLOR[line.speaker];
    panel(ctx, { x, y, w: CAPTION_W, h }, color, 'rgba(6,8,16,0.8)');
    text(ctx, line.title ?? SPEAKER_NAME[line.speaker], VIEW_W / 2, y + 19, 20, color, 'sans', 'center', 800);
    let left = visible;
    rows.forEach((row, i) => {
        if (left <= 0) return;
        text(ctx, row.slice(0, left), VIEW_W / 2, y + 48 + i * CAPTION_LINE, CAPTION_SIZE, INK);
        left -= row.length + 1;
    });
    return { x, y, w: CAPTION_W, h };
}

export function drawHud(
    ctx: CanvasRenderingContext2D,
    session: LevelSession,
    hud: HudState,
    gemsInLevel: number,
    /** Chamber text is using the top, so the prompt moves to the foot. */
    promptLow: boolean,
): void {
    const { player, run } = session;

    const slots = player.maxHealth;
    panel(ctx, { x: 12, y: 12, w: 30 + slots * 26, h: 46 }, '#5a7a96');
    for (let i = 0; i < slots; i++) {
        const pulse = hud.hurtPulse > 0 && i === player.health && !getPlayerSettings().reducedMotion ? 1 + hud.hurtPulse * 1.6 : 1;
        heart(ctx, 40 + i * 26, 35, i < player.health, pulse);
    }
    abilities(ctx, session);

    // The clock is the run's real enemy: large, and it warns by shape too
    const low = run.time < 30;
    panel(ctx, { x: VIEW_W / 2 - 74, y: 12, w: 148, h: 46 }, low ? BAD : '#5a7a96');
    const minutes = Math.floor(run.time / 60);
    const seconds = Math.floor(run.time % 60).toString().padStart(2, '0');
    const beat = low && !getPlayerSettings().reducedMotion ? 1 + Math.max(0, Math.sin(hud.time * 7)) * 0.08 : 1;
    text(ctx, `${minutes}:${seconds}`, VIEW_W / 2 + 12, 36, Math.round(28 * beat), low ? BAD : '#ffffff', 'mono', 'center', 800);
    // Hourglass
    const hx = VIEW_W / 2 - 50;
    stroke(ctx, [[hx - 7, 25], [hx + 7, 25], [hx - 7, 45], [hx + 7, 45], [hx - 7, 25]], low ? BAD : '#cfe4ff', 2);

    panel(ctx, { x: VIEW_W - 182, y: 12, w: 170, h: 72 }, '#5a7a96');
    text(ctx, run.score.toLocaleString('en-US'), VIEW_W - 26, 34, 26, '#ffffff', 'mono', 'right', 800);
    const gemScale = getPlayerSettings().reducedMotion ? 1 : 1 + hud.gemPulse * 1.5;
    crystalShard(ctx, VIEW_W - 150, 72, 9 * gemScale, 18 * gemScale, '#8ff3e8', 0.1);
    text(ctx, `${run.level.gems}/${gemsInLevel}`, VIEW_W - 26, 63, 20, '#cfe4ff', 'mono', 'right');

    bossBar(ctx, session);
    cues(ctx, session, hud, promptLow);
}

/** What Kael carries, and whether his hand is on it. */
function abilities(ctx: CanvasRenderingContext2D, session: LevelSession): void {
    const { inventory, inCombatMode } = session.player;
    let x = 30;
    const chip = (on: boolean, draw: () => void): void => {
        panel(ctx, { x: x - 18, y: 64, w: 36, h: 36 }, on ? '#8ff3e8' : '#425372', on ? 'rgba(30,74,86,0.94)' : 'rgba(8,12,22,0.85)', 7);
        draw();
        x += 42;
    };
    chip(inCombatMode, () => {
        if (inventory.hasBlade) {
            stroke(ctx, [[x - 8, 90], [x + 9, 73]], '#d9f6ff', 3.5);
            stroke(ctx, [[x - 9, 81], [x - 1, 89]], '#d2b98a', 3);
        } else {
            // A fist
            fillPoly(ctx, [[x - 9, 76], [x + 7, 76], [x + 9, 86], [x + 3, 91], [x - 9, 89]], '#e8b895');
            for (let i = 0; i < 3; i++) stroke(ctx, [[x - 5 + i * 4.5, 76], [x - 5 + i * 4.5, 81]], '#8a5a44', 1.2);
        }
    });
    if (inventory.hasBoots) {
        chip(!inCombatMode, () => {
            fillPoly(ctx, [[x - 3, 72], [x + 4, 72], [x + 4, 84], [x + 11, 87], [x + 11, 92], [x - 3, 92]], '#c99a6e');
            stroke(ctx, [[x - 4, 78], [x - 12, 75]], '#8fe4ff', 2);
            stroke(ctx, [[x - 4, 84], [x - 11, 84]], '#8fe4ff', 2);
        });
    }
    if (inventory.hasHeart) {
        chip(true, () => {
            glow(ctx, '#ff7ac8', x, 82, 16, 0.8);
            disc(ctx, x - 4, 79, 5, '#ff7ac8');
            disc(ctx, x + 4, 79, 5, '#ff7ac8');
            fillPoly(ctx, [[x - 9, 81], [x + 9, 81], [x, 92]], '#ff7ac8');
        });
    }
}

function bossBar(ctx: CanvasRenderingContext2D, session: LevelSession): void {
    const boss = session.boss;
    if (!boss) return;
    const shadow = boss.type === 'shadow';
    const w = 420;
    const x = (VIEW_W - w) / 2;
    const y = VIEW_H - 22;
    outlined(ctx, shadow ? 'THE SHADOW' : 'THE CAPTAIN', VIEW_W / 2, y - 18, 20, shadow ? '#ffa8e6' : '#bff4ff', 'display');
    panel(ctx, { x: x - 6, y: y - 4, w: w + 12, h: 22 }, shadow ? '#ff7ad8' : '#8fe8ff', 'rgba(8,8,16,0.9)', 6);
    const share = Math.max(0, boss.health / boss.maxHealth);
    ctx.fillStyle = shadow ? '#c24bd8' : '#4fc6e8';
    ctx.fillRect(x, y + 1, w * share, 12);
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.fillRect(x, y + 1, w * share, 4);
    // One notch per wound it can still take
    for (let i = 1; i < boss.maxHealth; i++) {
        ctx.fillStyle = 'rgba(0,0,0,0.6)';
        ctx.fillRect(x + (w * i) / boss.maxHealth - 1, y + 1, 2, 12);
    }
}

function cues(ctx: CanvasRenderingContext2D, session: LevelSession, hud: HudState, promptLow: boolean): void {
    // Words sit under the top bar, clear of the fight on the floor
    const top = 100;
    if (hud.banner) {
        const enter = Math.min(1, (2.6 - hud.banner.left) * 6);
        ctx.globalAlpha = Math.min(1, hud.banner.left * 2, enter);
        ctx.fillStyle = 'rgba(4,6,12,0.66)';
        ctx.fillRect(0, 130, VIEW_W, 62);
        outlined(ctx, hud.banner.text, VIEW_W / 2, 162, 30, '#ffffff', 'display');
        ctx.globalAlpha = 1;
    }
    if (hud.toast) {
        ctx.globalAlpha = Math.min(1, hud.toast.left * 2);
        panel(ctx, { x: VIEW_W / 2 - 190, y: 68, w: 380, h: 44 }, '#f0d78a');
        outlined(ctx, hud.toast.text, VIEW_W / 2, 91, 20, '#ffeeb8');
        ctx.globalAlpha = 1;
    }
    if (hud.bark) {
        ctx.globalAlpha = Math.min(1, hud.bark.left * 2);
        ctx.font = sansFont(25, 700);
        const lines = wrapText(ctx, hud.bark.text, 630);
        const height = 40 + lines.length * 31;
        panel(ctx, { x: 70, y: top, w: 660, h: height }, SPEAKER_COLOR[hud.bark.speaker], 'rgba(6,8,16,0.82)');
        text(ctx, SPEAKER_NAME[hud.bark.speaker], VIEW_W / 2, top + 19, 20, SPEAKER_COLOR[hud.bark.speaker], 'sans', 'center', 800);
        lines.forEach((line, i) => text(ctx, line, VIEW_W / 2, top + 48 + i * 31, 25));
        ctx.globalAlpha = 1;
    } else if (hud.hint && !hud.toast && !hud.banner && !session.story.blocking) {
        outlined(ctx, hud.hint, VIEW_W / 2, promptLow ? VIEW_H - 24 : top - 14, 21, '#eaf8ff');
    }
}
