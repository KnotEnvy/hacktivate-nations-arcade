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
}

function shoulders(ctx: CanvasRenderingContext2D, face: Face): void {
    fillPoly(ctx, [[10, 100], [18, 78], [38, 68], [62, 68], [82, 78], [90, 100]], face.cloth);
    fillPoly(ctx, [[10, 100], [18, 78], [38, 68], [46, 100]], face.clothShade);
}

function head(ctx: CanvasRenderingContext2D, face: Face, gaunt = 0): void {
    fillPoly(ctx, [[43, 58], [57, 58], [58, 74], [50, 78], [42, 74]], face.shade);
    fillPoly(ctx, [[31, 34], [34, 24], [50, 18], [66, 24], [69, 36], [67, 50 - gaunt], [59, 63], [50, 67], [41, 63], [33, 50 - gaunt]], face.skin);
    fillPoly(ctx, [[31, 34], [34, 24], [45, 20], [41, 40], [44, 62], [41, 63], [33, 50 - gaunt]], face.shade);
}

function eyes(ctx: CanvasRenderingContext2D, color: string, y = 42, lidded = false): void {
    for (const x of [42, 59]) {
        if (lidded) stroke(ctx, [[x - 4, y], [x + 4, y + 1]], color, 2.4);
        else disc(ctx, x, y, 2.6, color);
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
            const face: Face = { skin: '#e8b895', shade: '#c08a6c', cloth: '#3d77a8', clothShade: '#27506f', eye: '#2a1a12' };
            shoulders(ctx, face);
            head(ctx, face);
            fillPoly(ctx, [[28, 44], [27, 26], [38, 13], [58, 11], [72, 22], [72, 42], [66, 33], [55, 28], [46, 32], [37, 30], [33, 46]], '#6b3f2a');
            eyes(ctx, face.eye, 42, blink);
            stroke(ctx, [[36, 36], [47, 38]], '#5a3322', 2.6);
            stroke(ctx, [[54, 38], [65, 36]], '#5a3322', 2.6);
            stroke(ctx, [[45, 56], [56, 56]], '#7a4a3a', 2);
            stroke(ctx, [[61, 46], [65, 54]], '#a86a55', 1.4);
            fillPoly(ctx, [[30, 70], [50, 64], [72, 70], [68, 82], [50, 86], [32, 80]], '#f3e6c4');
            stroke(ctx, [[34, 76], [50, 79], [68, 74]], '#cbbd96', 2);
            break;
        }
        case 'korrin': {
            const face: Face = { skin: '#d9ac8c', shade: '#b0856c', cloth: '#5a4670', clothShade: '#3d3050', eye: '#1e1420' };
            shoulders(ctx, face);
            head(ctx, face, 3);
            eyes(ctx, face.eye, 41, blink);
            stroke(ctx, [[35, 35], [47, 36]], '#e8e6ef', 4);
            stroke(ctx, [[54, 36], [66, 35]], '#e8e6ef', 4);
            fillPoly(ctx, [[34, 50], [44, 55], [50, 53], [57, 55], [67, 50], [65, 74], [56, 92], [50, 86], [44, 93], [36, 74]], '#e8e6ef');
            stroke(ctx, [[46, 64], [44, 82]], '#b9b6c6', 1.6);
            stroke(ctx, [[56, 64], [58, 80]], '#b9b6c6', 1.6);
            stroke(ctx, [[44, 57], [56, 57]], '#8a5a50', 2);
            fillPoly(ctx, [[31, 46], [29, 30], [34, 24], [33, 40]], '#e8e6ef');
            fillPoly(ctx, [[69, 46], [71, 30], [66, 24], [67, 40]], '#e8e6ef');
            break;
        }
        case 'shadow': {
            const face: Face = { skin: '#2e1a48', shade: '#1c0f30', cloth: '#22123f', clothShade: '#140a28', eye: '#ff6ad5' };
            for (let i = 0; i < 6; i++) {
                const rise = (time * 14 + i * 19) % 100;
                disc(ctx, 14 + ((i * 37) % 74), 100 - rise, 7 - rise * 0.05, 'rgba(90,40,150,0.35)');
            }
            shoulders(ctx, face);
            head(ctx, face);
            fillPoly(ctx, [[28, 44], [27, 26], [38, 13], [58, 11], [72, 22], [72, 42], [66, 33], [55, 28], [46, 32], [37, 30], [33, 46]], '#0d0618');
            glow(ctx, face.eye, 42, 42, 9, 1);
            glow(ctx, face.eye, 59, 42, 9, 1);
            eyes(ctx, '#ffd0f0', 42, false);
            stroke(ctx, [[42, 55], [50, 57], [59, 54]], face.eye, 1.8);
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
            eyes(ctx, face.eye, 43, true);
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
