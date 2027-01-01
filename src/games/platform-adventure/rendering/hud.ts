// Health, clock, score and gems while playing; the boss bar and short cues.
import { getPlayerSettings } from '@/lib/playerSettings';
import { VIEW_W } from '../core/config';
import type { Speaker, StoryEvent } from '../levels/StoryData';
import type { LevelSession } from '../systems/level';
import { crystalShard, disc, fillPoly, glow, stroke, wrapText } from './paint';
import { SPEAKER_COLOR, SPEAKER_NAME } from './portraits';
import { BAD, INK, outlined, panel, text, type Rect } from './ui';
import { TALL_TAP, view } from './view';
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
export const captionLow = (hud: HudState, headY: number): boolean => hud.bark !== null || headY < (view.tall ? 380 : 250);

/**
 * The sizes of everything drawn over the chamber. Upright, the canvas is shown
 * at under half its size, so each is large enough to read and to find there.
 */
interface Sizes {
    /** Captions, shouts and the chamber's speech: width, type, row pitch, name. */
    words: { w: number; size: number; line: number; name: number; pad: number };
    /** Where the cues under the top bar begin. */
    cues: number;
}

const WIDE: Sizes = { words: { w: 660, size: 25, line: 31, name: 20, pad: 40 }, cues: 100 };
const TALL: Sizes = { words: { w: 760, size: 28, line: 36, name: 28, pad: 52 }, cues: 150 };

const sizes = (): Sizes => (view.tall ? TALL : WIDE);

/**
 * Chamber text on a wide screen is a strip, not a box: it is read while
 * moving, so it keeps to the top edge of the play, in smaller type on a
 * thinner ground, and is only as deep as its words.
 */
const STRIP = { w: 700, size: 20, line: 25, name: 13, pad: 25, foot: 7 };

/** A line of chamber text, read while moving. Returns where it was drawn. */
export function drawCaption(
    ctx: CanvasRenderingContext2D,
    line: StoryEvent,
    body: string,
    visible: number,
    low: boolean,
    /** A toast has the row under the top bar. */
    crowded = false,
): Rect {
    const tall = view.tall;
    const { w, size, line: pitch, name, pad } = tall ? sizes().words : STRIP;
    ctx.font = sansFont(size, 700);
    const rows = wrapText(ctx, body, w - 30);
    // A tap on it turns the page, so upright it is never thinner than a thumb
    const h = tall ? Math.max(TALL_TAP, pad + rows.length * pitch) : pad + rows.length * pitch + STRIP.foot;
    const x = (VIEW_W - w) / 2;
    // Low, it stays above the boss's bar
    const high = tall ? sizes().cues : crowded ? 116 : 92;
    const y = low ? view.h - h - (tall ? 84 : 48) : high;
    const color = SPEAKER_COLOR[line.speaker];
    panel(ctx, { x, y, w, h }, color, tall ? 'rgba(6,8,16,0.8)' : 'rgba(6,8,16,0.68)', tall ? 12 : 9);
    text(ctx, line.title ?? SPEAKER_NAME[line.speaker], VIEW_W / 2, y + (tall ? pad / 2 - 1 : 13), name, color, 'sans', 'center', 800);
    let left = visible;
    rows.forEach((row, i) => {
        if (left <= 0) return;
        text(ctx, row.slice(0, left), VIEW_W / 2, y + pad + (tall ? 8 : 11) + i * pitch, size, INK);
        left -= row.length + 1;
    });
    return { x, y, w, h };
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
    const tall = view.tall;
    const calm = getPlayerSettings().reducedMotion;

    const slots = player.maxHealth;
    const pitch = tall ? 40 : 26;
    const bar = tall ? 64 : 46;
    panel(ctx, { x: 12, y: 12, w: (tall ? 38 : 30) + slots * pitch, h: bar }, '#5a7a96');
    for (let i = 0; i < slots; i++) {
        const pulse = hud.hurtPulse > 0 && i === player.health && !calm ? 1 + hud.hurtPulse * 1.6 : 1;
        heart(ctx, (tall ? 50 : 40) + i * pitch, 12 + bar / 2, i < player.health, pulse * (tall ? 1.5 : 1));
    }
    abilities(ctx, session);

    // The clock is the run's real enemy: large, and it warns by shape too
    const low = run.time < 30;
    const half = tall ? 100 : 74;
    panel(ctx, { x: VIEW_W / 2 - half, y: 12, w: half * 2, h: bar }, low ? BAD : '#5a7a96');
    const minutes = Math.floor(run.time / 60);
    const seconds = Math.floor(run.time % 60).toString().padStart(2, '0');
    const beat = low && !calm ? 1 + Math.max(0, Math.sin(hud.time * 7)) * 0.08 : 1;
    const mid = 13 + bar / 2;
    text(ctx, `${minutes}:${seconds}`, VIEW_W / 2 + (tall ? 18 : 12), mid, Math.round((tall ? 40 : 28) * beat), low ? BAD : '#ffffff', 'mono', 'center', 800);
    // Hourglass
    const hx = VIEW_W / 2 - (tall ? 68 : 50);
    const hg = tall ? 10 : 7;
    const hh = tall ? 14 : 10;
    stroke(ctx, [[hx - hg, mid - hh - 1], [hx + hg, mid - hh - 1], [hx - hg, mid + hh - 1], [hx + hg, mid + hh - 1], [hx - hg, mid - hh - 1]], low ? BAD : '#cfe4ff', tall ? 3 : 2);

    const gemScale = calm ? 1 : 1 + hud.gemPulse * 1.5;
    if (tall) {
        panel(ctx, { x: VIEW_W - 260, y: 12, w: 248, h: 112 }, '#5a7a96');
        text(ctx, run.score.toLocaleString('en-US'), VIEW_W - 28, 44, 36, '#ffffff', 'mono', 'right', 800);
        const count = `${run.level.gems}/${gemsInLevel}`;
        text(ctx, count, VIEW_W - 28, 92, 28, '#cfe4ff', 'mono', 'right');
        // The gem sits against its count, so the two read as one
        crystalShard(ctx, VIEW_W - 52 - ctx.measureText(count).width, 105, 12 * gemScale, 26 * gemScale, '#8ff3e8', 0.1);
    } else {
        panel(ctx, { x: VIEW_W - 182, y: 12, w: 170, h: 72 }, '#5a7a96');
        text(ctx, run.score.toLocaleString('en-US'), VIEW_W - 26, 34, 26, '#ffffff', 'mono', 'right', 800);
        crystalShard(ctx, VIEW_W - 150, 72, 9 * gemScale, 18 * gemScale, '#8ff3e8', 0.1);
        text(ctx, `${run.level.gems}/${gemsInLevel}`, VIEW_W - 26, 63, 20, '#cfe4ff', 'mono', 'right');
    }

    bossBar(ctx, session);
    cues(ctx, session, hud, promptLow);
}

/** What Kael carries, and whether his hand is on it. */
function abilities(ctx: CanvasRenderingContext2D, session: LevelSession): void {
    const { inventory, inCombatMode } = session.player;
    // Drawn on a 36-unit chip about (0, 82); upright, each chip is half as large again
    const k = view.tall ? 1.5 : 1;
    let at = view.tall ? 39 : 30;
    const chip = (on: boolean, draw: (x: number) => void): void => {
        ctx.save();
        ctx.translate(at, view.tall ? 111 : 82);
        ctx.scale(k, k);
        ctx.translate(0, -82);
        panel(ctx, { x: -18, y: 64, w: 36, h: 36 }, on ? '#8ff3e8' : '#425372', on ? 'rgba(30,74,86,0.94)' : 'rgba(8,12,22,0.85)', 7);
        draw(0);
        ctx.restore();
        at += 42 * k;
    };
    chip(inCombatMode, x => {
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
        chip(!inCombatMode, x => {
            fillPoly(ctx, [[x - 3, 72], [x + 4, 72], [x + 4, 84], [x + 11, 87], [x + 11, 92], [x - 3, 92]], '#c99a6e');
            stroke(ctx, [[x - 4, 78], [x - 12, 75]], '#8fe4ff', 2);
            stroke(ctx, [[x - 4, 84], [x - 11, 84]], '#8fe4ff', 2);
        });
    }
    if (inventory.hasHeart) {
        chip(true, x => {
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
    const tall = view.tall;
    const w = tall ? 560 : 420;
    const thick = tall ? 18 : 12;
    const x = (VIEW_W - w) / 2;
    const y = view.h - (tall ? 32 : 22);
    outlined(ctx, shadow ? 'THE SHADOW' : 'THE CAPTAIN', VIEW_W / 2, y - (tall ? 24 : 18), tall ? 28 : 20, shadow ? '#ffa8e6' : '#bff4ff', 'display');
    panel(ctx, { x: x - 6, y: y - 4, w: w + 12, h: thick + 10 }, shadow ? '#ff7ad8' : '#8fe8ff', 'rgba(8,8,16,0.9)', 6);
    const share = Math.max(0, boss.health / boss.maxHealth);
    ctx.fillStyle = shadow ? '#c24bd8' : '#4fc6e8';
    ctx.fillRect(x, y + 1, w * share, thick);
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.fillRect(x, y + 1, w * share, thick / 3);
    // One notch per wound it can still take
    for (let i = 1; i < boss.maxHealth; i++) {
        ctx.fillStyle = 'rgba(0,0,0,0.6)';
        ctx.fillRect(x + (w * i) / boss.maxHealth - 1, y + 1, 2, thick);
    }
}

function cues(ctx: CanvasRenderingContext2D, session: LevelSession, hud: HudState, promptLow: boolean): void {
    // Words sit under the top bar, clear of the fight on the floor
    const tall = view.tall;
    const top = sizes().cues;
    if (hud.banner) {
        const enter = Math.min(1, (2.6 - hud.banner.left) * 6);
        ctx.globalAlpha = Math.min(1, hud.banner.left * 2, enter);
        ctx.fillStyle = 'rgba(4,6,12,0.66)';
        ctx.fillRect(0, tall ? 214 : 130, VIEW_W, tall ? 84 : 62);
        outlined(ctx, hud.banner.text, VIEW_W / 2, tall ? 257 : 162, tall ? 40 : 30, '#ffffff', 'display');
        ctx.globalAlpha = 1;
    }
    if (hud.toast) {
        ctx.globalAlpha = Math.min(1, hud.toast.left * 2);
        if (tall) {
            // As wide as its words, so a long one is not cut
            ctx.font = sansFont(28, 700);
            const w = Math.min(VIEW_W - 24, Math.max(380, ctx.measureText(hud.toast.text).width + 56));
            panel(ctx, { x: (VIEW_W - w) / 2, y: top, w, h: 56 }, '#f0d78a');
            outlined(ctx, hud.toast.text, VIEW_W / 2, top + 29, 28, '#ffeeb8');
        } else {
            panel(ctx, { x: VIEW_W / 2 - 190, y: 68, w: 380, h: 44 }, '#f0d78a');
            outlined(ctx, hud.toast.text, VIEW_W / 2, 91, 20, '#ffeeb8');
        }
        ctx.globalAlpha = 1;
    }
    if (hud.bark) {
        const { w, size, line: pitch, name, pad } = sizes().words;
        ctx.globalAlpha = Math.min(1, hud.bark.left * 2);
        ctx.font = sansFont(size, 700);
        const lines = wrapText(ctx, hud.bark.text, w - 30);
        const height = pad + lines.length * pitch;
        const y = tall && hud.toast ? top + 64 : top;
        panel(ctx, { x: (VIEW_W - w) / 2, y, w, h: height }, SPEAKER_COLOR[hud.bark.speaker], 'rgba(6,8,16,0.82)');
        text(ctx, SPEAKER_NAME[hud.bark.speaker], VIEW_W / 2, y + pad / 2 - 1, name, SPEAKER_COLOR[hud.bark.speaker], 'sans', 'center', 800);
        lines.forEach((line, i) => text(ctx, line, VIEW_W / 2, y + pad + 8 + i * pitch, size));
        ctx.globalAlpha = 1;
    } else if (hud.hint && !hud.toast && !hud.banner && !session.story.blocking) {
        outlined(ctx, hud.hint, VIEW_W / 2, promptLow ? view.h - (tall ? 44 : 24) : tall ? top + 26 : top - 14, tall ? 28 : 21, '#eaf8ff');
    }
}
