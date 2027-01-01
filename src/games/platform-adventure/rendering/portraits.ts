// Head-and-shoulders drawings for whoever is speaking. Drawn in a 100x100 box.
import type { CollectibleType } from '../entities/Collectible';
import type { Speaker } from '../levels/StoryData';
import { crystalShard, disc, fillPoly, glow, rgba, stroke } from './paint';
import { drawItemIcon, drawOwl } from './props';
import type { Theme } from './theme';

export const SPEAKER_COLOR: Record<Speaker, string> = {
    narrator: '#a9e8ff', kael: '#f3e6c4', korrin: '#d9c8ff', shadow: '#ff7ad8', captain: '#8fe8ff',
    seeker: '#ffc58a', owl: '#ffd978', spectral: '#c49bff', journal: '#e8dcc0', inscription: '#9fe8d8', item: '#bfefff',
};

export const SPEAKER_NAME: Record<Speaker, string> = {
    narrator: 'The Caverns', kael: 'Kael', korrin: 'Korrin', shadow: 'The Shadow', captain: 'The Captain',
    seeker: 'The Fallen Seeker', owl: 'The Golden Owl', spectral: 'Spectral Voice', journal: 'Journal', inscription: 'Inscription', item: 'Found',
};

interface Face {
    skin: string;
    shade: string;
    cloth: string;
    clothShade: string;
    eye: string;
    /** The colour of the iris; the pupil's own when absent. */
    iris?: string;
}

type Points = Array<[number, number]>;

/** Shoulders and a neck, lit from the speaker's side. */
function shoulders(ctx: CanvasRenderingContext2D, face: Face, light = '#ffffff'): void {
    fillPoly(ctx, [[4, 100], [14, 80], [36, 69], [64, 69], [86, 80], [96, 100]], face.cloth);
    fillPoly(ctx, [[4, 100], [14, 80], [36, 69], [46, 100]], face.clothShade);
    stroke(ctx, [[64, 69], [86, 80], [95, 99]], rgba(light, 0.4), 1.8);
    fillPoly(ctx, [[42, 56], [58, 56], [60, 74], [50, 80], [40, 74]], face.shade);
    fillPoly(ctx, [[50, 58], [58, 56], [60, 74], [52, 79]], rgba(face.skin, 0.55));
}

/** A head turned a little to the light: skull, jaw, ear, nose and the shade side. */
function head(ctx: CanvasRenderingContext2D, face: Face, gaunt = 0, light = '#ffffff'): void {
    const g = gaunt;
    const skull: Points = [
        [30, 38], [31, 28], [36, 20], [44, 15], [54, 14], [62, 17], [68, 24], [71, 34], [70, 46 - g / 2],
        [67, 54 - g], [61, 63], [54, 68], [47, 68], [40, 63], [34, 54 - g], [31, 46 - g / 2],
    ];
    fillPoly(ctx, [[29, 39], [26, 37], [25, 46], [28, 52], [32, 50]], face.shade);
    fillPoly(ctx, skull, face.skin);
    fillPoly(ctx, [
        [30, 38], [31, 28], [36, 20], [44, 15], [47, 22], [41, 36], [42, 52], [47, 68], [40, 63], [34, 54 - g], [31, 46 - g / 2],
    ], face.shade);
    // Cheekbone and the hollow under it
    if (g > 0) fillPoly(ctx, [[60, 50], [67, 47], [66, 55 - g], [61, 61]], rgba(face.shade, 0.7));
    // Nose: a shaded side, a lit bridge, a nostril
    stroke(ctx, [[51, 38], [49, 49], [52, 53], [56, 52]], face.shade, 1.9);
    stroke(ctx, [[54, 39], [54, 48]], 'rgba(255,255,255,0.2)', 1.6);
    disc(ctx, 56, 52, 1, rgba('#000000', 0.25));
    // The speaker's light along the near cheek and jaw
    stroke(ctx, [[68, 24], [71, 34], [70, 46 - g / 2], [67, 54 - g], [61, 63]], rgba(light, 0.55), 1.6);
}

function eyes(ctx: CanvasRenderingContext2D, face: Face, y = 42, lidded = false, lid = '#2a1a16'): void {
    for (const x of [42, 60]) {
        if (lidded) {
            stroke(ctx, [[x - 5, y - 0.4], [x, y + 1.2], [x + 5, y - 0.2]], lid, 2.2);
            continue;
        }
        fillPoly(ctx, [[x - 5.6, y + 0.4], [x - 2, y - 2.7], [x + 2.6, y - 2.7], [x + 5.6, y], [x + 2, y + 2.5], [x - 2.6, y + 2.5]], '#f3ede4');
        disc(ctx, x + 0.5, y - 0.2, 2.6, face.iris ?? face.eye);
        disc(ctx, x + 0.5, y - 0.2, 1.25, face.eye);
        disc(ctx, x + 1.6, y - 1.2, 0.75, '#ffffff');
        stroke(ctx, [[x - 5.9, y + 0.3], [x - 2, y - 3], [x + 2.7, y - 3], [x + 5.9, y - 0.2]], lid, 1.5);
    }
}

/** The tousled hair Kael and his Shadow share: a mass behind, a fringe in front. */
function tousled(ctx: CanvasRenderingContext2D, color: string, light: string | null): void {
    fillPoly(ctx, [
        [29, 44], [26, 28], [33, 14], [48, 7], [63, 9], [73, 19], [75, 34], [72, 44], [69, 30], [63, 23],
        [57, 29], [51, 21], [45, 30], [39, 24], [35, 33], [33, 45],
    ], color);
    fillPoly(ctx, [[33, 14], [29, 6], [40, 10]], color);
    fillPoly(ctx, [[60, 9], [68, 4], [69, 14]], color);
    if (light) {
        stroke(ctx, [[37, 15], [47, 11], [58, 13]], light, 2);
        stroke(ctx, [[62, 16], [69, 22], [71, 31]], light, 1.6);
        stroke(ctx, [[42, 24], [44, 28]], light, 1.3);
    }
}

export function drawPortrait(
    ctx: CanvasRenderingContext2D,
    speaker: Speaker,
    x: number,
    y: number,
    size: number,
    time: number,
    theme: Theme,
    item?: CollectibleType,
): void {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(size / 100, size / 100);
    ctx.beginPath();
    ctx.rect(0, 0, 100, 100);
    ctx.fillStyle = '#0b0e17';
    ctx.fill();
    ctx.clip();
    glow(ctx, SPEAKER_COLOR[speaker], 50, 46, 64, 0.28);
    const blink = time % 3.7 < 0.13;

    switch (speaker) {
        case 'kael': {
            const light = SPEAKER_COLOR.kael;
            const face: Face = { skin: '#e8b895', shade: '#c08a6c', cloth: '#3d77a8', clothShade: '#27506f', eye: '#1e120c', iris: '#7a5232' };
            shoulders(ctx, face, light);
            head(ctx, face, 0, light);
            tousled(ctx, '#6b3f2a', 'rgba(214,150,96,0.55)');
            eyes(ctx, face, 42, blink);
            // Brows set low: he has decided to go
            stroke(ctx, [[35.5, 34.5], [41, 34.6], [47, 36.6]], '#5a3322', 2.8);
            stroke(ctx, [[54, 36.6], [60, 34.8], [66.5, 35]], '#5a3322', 2.8);
            stroke(ctx, [[45, 57.4], [50, 58.4], [56, 57]], '#8a4a3a', 1.9);
            stroke(ctx, [[47.5, 61], [53.5, 60.6]], 'rgba(0,0,0,0.14)', 1.6);
            stroke(ctx, [[62, 47], [65.5, 53]], '#b5705a', 1.3);
            // The scarf, wound twice and knotted to one side
            fillPoly(ctx, [[22, 80], [33, 68], [50, 72], [67, 67], [79, 78], [75, 91], [50, 97], [27, 91]], '#f3e6c4');
            fillPoly(ctx, [[22, 80], [33, 68], [44, 71], [40, 94], [27, 91]], '#d8c9a2');
            stroke(ctx, [[30, 79], [50, 85], [73, 78]], '#b9aa84', 2);
            stroke(ctx, [[36, 71], [50, 76], [65, 70]], '#b9aa84', 1.6);
            fillPoly(ctx, [[61, 83], [72, 81], [78, 100], [64, 100]], '#f3e6c4');
            stroke(ctx, [[66, 84], [69, 99]], '#b9aa84', 1.5);
            stroke(ctx, [[67, 67], [79, 78], [76, 90]], rgba(light, 0.5), 1.6);
            break;
        }
        case 'korrin': {
            const light = SPEAKER_COLOR.korrin;
            const white = '#e8e6ef';
            const grey = '#b4b1c4';
            const face: Face = { skin: '#d9ac8c', shade: '#b0856c', cloth: '#5a4670', clothShade: '#3d3050', eye: '#1e1420', iris: '#6f7fa0' };
            shoulders(ctx, face, light);
            // A cowl thrown back, edged in old gold
            fillPoly(ctx, [[16, 90], [30, 72], [50, 80], [70, 72], [84, 90], [80, 100], [20, 100]], '#6e5888');
            fillPoly(ctx, [[16, 90], [30, 72], [42, 77], [38, 100], [20, 100]], '#4f3e66');
            stroke(ctx, [[18, 91], [30, 74], [50, 82], [70, 74], [82, 91]], '#c9b88a', 1.8);
            head(ctx, face, 3, light);
            // What hair is left, worn long over the ears
            fillPoly(ctx, [[31, 52], [25, 46], [23, 33], [27, 24], [33, 21], [34, 35], [33, 47]], white);
            fillPoly(ctx, [[69, 52], [75, 46], [77, 33], [73, 24], [67, 21], [67, 35], [68, 47]], white);
            stroke(ctx, [[27, 28], [27, 44]], grey, 1.3);
            stroke(ctx, [[73, 28], [73, 44]], grey, 1.3);
            // A lined brow and an age spot on the crown
            stroke(ctx, [[41, 26.5], [50, 25.5], [60, 26.5]], 'rgba(90,50,40,0.28)', 1.1);
            stroke(ctx, [[43, 30.5], [50, 29.8], [58, 30.5]], 'rgba(90,50,40,0.24)', 1.1);
            disc(ctx, 57, 19.5, 1.4, 'rgba(120,70,50,0.3)');
            eyes(ctx, face, 41.5, blink, '#3a2a30');
            // Tired under the eyes, and kind at their corners
            stroke(ctx, [[37.5, 46], [42, 47.2], [46.5, 46]], 'rgba(120,70,60,0.4)', 1.1);
            stroke(ctx, [[55.5, 46], [60, 47.2], [64.5, 46]], 'rgba(120,70,60,0.4)', 1.1);
            stroke(ctx, [[66, 40], [69, 38.5]], 'rgba(90,50,40,0.4)', 1);
            stroke(ctx, [[66.5, 42.5], [69.5, 43]], 'rgba(90,50,40,0.4)', 1);
            // Brows like hoarfrost
            stroke(ctx, [[34.5, 36.5], [40, 34], [47.5, 36]], white, 4);
            stroke(ctx, [[53.5, 36], [61, 34], [67, 36.5]], white, 4);
            stroke(ctx, [[34, 37.5], [32, 39.5]], white, 2);
            stroke(ctx, [[67.5, 37.5], [69.5, 39.5]], white, 2);
            // The beard, and the moustache that hides his mouth
            fillPoly(ctx, [[32, 52], [39, 57], [50, 55], [61, 57], [68, 52], [69, 66], [64, 82], [57, 97], [50, 90], [43, 98], [36, 82], [31, 66]], white);
            fillPoly(ctx, [[32, 52], [39, 57], [45, 56], [43, 98], [36, 82], [31, 66]], '#cfcce0');
            stroke(ctx, [[45, 64], [43, 84]], grey, 1.5);
            stroke(ctx, [[50, 62], [50, 86]], grey, 1.3);
            stroke(ctx, [[56, 64], [58, 82]], grey, 1.5);
            fillPoly(ctx, [[50, 54.5], [43, 53.5], [35, 60], [40, 62], [47, 59.5]], white);
            fillPoly(ctx, [[50, 54.5], [57, 53.5], [65, 60], [60, 62], [53, 59.5]], white);
            stroke(ctx, [[47, 59.5], [50, 58.6], [53, 59.5]], '#8a5a50', 1.5);
            stroke(ctx, [[68, 52], [69, 66], [64, 82]], rgba(light, 0.45), 1.6);
            break;
        }
        case 'shadow': {
            const face: Face = { skin: '#2e1a48', shade: '#1c0f30', cloth: '#22123f', clothShade: '#140a28', eye: '#ff6ad5' };
            for (let i = 0; i < 6; i++) {
                const rise = (time * 14 + i * 19) % 100;
                disc(ctx, 14 + ((i * 37) % 74), 100 - rise, 7 - rise * 0.05, 'rgba(90,40,150,0.35)');
            }
            shoulders(ctx, face, face.eye);
            head(ctx, face, 0, face.eye);
            tousled(ctx, '#0d0618', 'rgba(180,120,255,0.3)');
            glow(ctx, face.eye, 42, 42, 10, 1);
            glow(ctx, face.eye, 60, 42, 10, 1);
            // Kael's eyes, with nothing behind them but light
            for (const x of [42, 60]) {
                fillPoly(ctx, [[x - 5.6, 42.4], [x - 2, 39.3], [x + 2.6, 39.3], [x + 5.6, 42], [x + 2, 44.5], [x - 2.6, 44.5]], '#ffd0f0');
            }
            stroke(ctx, [[35.5, 35.5], [41, 34.4], [47, 37]], '#0d0618', 2.8);
            stroke(ctx, [[54, 37], [60, 34.6], [66.5, 35.6]], '#0d0618', 2.8);
            stroke(ctx, [[43, 56], [50, 58.4], [58, 55]], face.eye, 1.8);
            break;
        }
        case 'captain': {
            const face: Face = { skin: '#77859c', shade: '#525d72', cloth: '#57606f', clothShade: '#3a414e', eye: '#ffffff' };
            fillPoly(ctx, [[4, 100], [14, 66], [34, 62], [30, 100]], '#5c1f2c');
            fillPoly(ctx, [[96, 100], [86, 66], [66, 62], [70, 100]], '#5c1f2c');
            shoulders(ctx, face);
            head(ctx, face, 4);
            crystalShard(ctx, 38, 32, 11, 26, '#8fe8ff', -0.5);
            crystalShard(ctx, 52, 26, 12, 30, '#bff4ff', 0.05);
            crystalShard(ctx, 66, 34, 10, 24, '#8fe8ff', 0.55);
            fillPoly(ctx, [[52, 28], [68, 36], [67, 52], [56, 62], [50, 44]], rgba('#8fe8ff', 0.75));
            glow(ctx, '#bff4ff', 59, 42, 12, 1);
            disc(ctx, 59, 42, 3, '#ffffff');
            stroke(ctx, [[37, 43], [47, 43]], '#1c2230', 3);
            stroke(ctx, [[43, 56], [56, 55]], '#2a3244', 2.4);
            break;
        }
        case 'seeker': {
            const face: Face = { skin: '#c9a184', shade: '#9a7862', cloth: '#6a5a7a', clothShade: '#4a3d58', eye: '#241826' };
            shoulders(ctx, face);
            head(ctx, face, 5);
            fillPoly(ctx, [[24, 74], [26, 30], [40, 12], [62, 12], [75, 30], [77, 74], [68, 62], [68, 34], [56, 24], [42, 25], [33, 35], [34, 62]], '#4a3a52');
            eyes(ctx, face, 43, true, '#241826');
            stroke(ctx, [[36, 37], [46, 40]], '#5a3c34', 2);
            stroke(ctx, [[55, 40], [65, 37]], '#5a3c34', 2);
            stroke(ctx, [[45, 57], [55, 55]], '#7a4a40', 2);
            stroke(ctx, [[62, 48], [66, 58]], '#8a3a3a', 1.6);
            break;
        }
        case 'owl':
            ctx.save();
            drawOwl(ctx, 50, 58, time, 1.7);
            ctx.restore();
            break;
        case 'spectral':
        case 'narrator': {
            const hue = speaker === 'spectral' ? theme.crystal2 : theme.crystal;
            const bob = Math.sin(time * 2) * 3;
            glow(ctx, hue, 50, 50 + bob, 46, 0.7);
            crystalShard(ctx, 34, 84, 12, 36, hue, -0.35);
            crystalShard(ctx, 66, 84, 12, 32, hue, 0.35);
            crystalShard(ctx, 50, 86 + bob, 20, 68, hue, 0);
            if (speaker === 'spectral') {
                stroke(ctx, [[41, 46 + bob], [47, 49 + bob]], '#ffffff', 2.4);
                stroke(ctx, [[53, 49 + bob], [59, 46 + bob]], '#ffffff', 2.4);
            }
            break;
        }
        case 'journal':
            fillPoly(ctx, [[12, 74], [14, 30], [48, 38], [50, 82]], '#e8dcc0');
            fillPoly(ctx, [[88, 74], [86, 30], [52, 38], [50, 82]], '#d8c9a6');
            for (let i = 0; i < 5; i++) {
                stroke(ctx, [[19, 41 + i * 7], [43, 47 + i * 7]], '#7a6a52', 1.6);
                stroke(ctx, [[57, 47 + i * 7], [81, 41 + i * 7]], '#7a6a52', 1.6);
            }
            stroke(ctx, [[12, 74], [50, 82], [88, 74]], '#6b4a34', 4);
            break;
        case 'inscription':
            fillPoly(ctx, [[22, 92], [22, 24], [34, 12], [66, 12], [78, 24], [78, 92]], theme.rock);
            stroke(ctx, [[22, 92], [22, 24], [34, 12], [66, 12], [78, 24], [78, 92]], theme.rockLip, 3);
            for (let row = 0; row < 5; row++) {
                for (let col = 0; col < 4; col++) {
                    const rx = 31 + col * 11;
                    const ry = 25 + row * 12;
                    const kink = ((row * 3 + col * 5) % 7) - 3;
                    stroke(ctx, [[rx, ry], [rx + 5, ry + kink], [rx + 2, ry + 7]], rgba(theme.crystal, 0.9), 2);
                }
            }
            break;
        case 'item':
            ctx.translate(50, 52);
            ctx.scale(2.4, 2.4);
            drawItemIcon(ctx, item ?? 'gem', 0, 0, time, theme);
            break;
    }
    ctx.restore();
}
