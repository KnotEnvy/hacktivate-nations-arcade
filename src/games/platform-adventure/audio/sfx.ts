// The cavern's own sounds: stone, crystal, steel and water.
import type { Services } from '@/lib/types';
import type { SfxLayer, SfxRecipe } from '@/services/sfxSynth';

const noise = (decay: number, type: BiquadFilterType, freq: number, gain: number, extra: Partial<SfxLayer> = {}, to?: number): SfxLayer =>
    ({ wave: 'noise', decay, gain, filter: { type, freq, to, q: 1.1 }, ...extra });

const tone = (wave: OscillatorType, freq: number, decay: number, gain: number, extra: Partial<SfxLayer> = {}): SfxLayer =>
    ({ wave, freq, decay, gain, ...extra });

/** A struck crystal: a fundamental with two inharmonic partials. */
const crystal = (freq: number, decay: number, gain: number, delay = 0): SfxLayer[] => [
    tone('sine', freq, decay, gain, { delay }),
    tone('sine', freq * 2.76, decay * 0.45, gain * 0.35, { delay }),
    tone('sine', freq * 5.4, decay * 0.2, gain * 0.15, { delay }),
];

const recipe = (...layers: SfxLayer[]): SfxRecipe => ({ layers });
/** The same, for what is heard at every stride and stroke. */
const often = (...layers: SfxLayer[]): SfxRecipe => ({ layers, repeats: true });

export const RECIPES = {
    // Leather on rock: the heel, the grit under it, and a little of the cave.
    stepStone: often(tone('sine', 150, 0.055, 0.3, { to: 84 }), noise(0.04, 'bandpass', 1150, 0.34), noise(0.05, 'bandpass', 2300, 0.12, { delay: 0.03 }), noise(0.16, 'bandpass', 620, 0.07, { delay: 0.05 })),
    stepLedge: often(tone('triangle', 255, 0.06, 0.2, { to: 205 }), noise(0.04, 'bandpass', 1700, 0.3), noise(0.05, 'bandpass', 900, 0.12, { delay: 0.03 })),
    jump: recipe(noise(0.12, 'bandpass', 500, 0.2, { attack: 0.02 }, 1500), tone('sine', 150, 0.08, 0.14, { to: 260 })),
    landSoft: recipe(noise(0.08, 'lowpass', 700, 0.3), tone('sine', 120, 0.07, 0.2, { to: 70 })),
    landHard: recipe(noise(0.22, 'lowpass', 500, 0.5), tone('sine', 100, 0.2, 0.45, { to: 40 }), noise(0.3, 'highpass', 2500, 0.08, { delay: 0.04 })),
    mantle: recipe(noise(0.16, 'bandpass', 900, 0.22, { attack: 0.03 }, 500), tone('sine', 180, 0.06, 0.1, { delay: 0.1 })),
    dash: recipe(noise(0.2, 'highpass', 700, 0.3, { attack: 0.01 }, 4200), tone('sine', 420, 0.12, 0.1, { to: 900 })),
    swingBlade: often(noise(0.14, 'bandpass', 900, 0.34, { attack: 0.02 }, 3600)),
    swingFist: often(noise(0.08, 'lowpass', 800, 0.24, { attack: 0.015 }, 1600)),
    bite: often(noise(0.045, 'bandpass', 1900, 0.38, {}, 1100), tone('sine', 175, 0.15, 0.55, { to: 52 }), tone('triangle', 330, 0.09, 0.4, { to: 185 }), noise(0.13, 'lowpass', 900, 0.42, { delay: 0.012 }, 340), tone('sine', 1320, 0.06, 0.06)),
    punchHit: recipe(tone('sine', 190, 0.15, 0.62, { to: 48 }), noise(0.035, 'bandpass', 1700, 0.5), noise(0.12, 'lowpass', 900, 0.45, { delay: 0.008 }, 260)),
    clash: recipe(noise(0.05, 'highpass', 3000, 0.3), tone('square', 1320, 0.12, 0.12, { to: 1180 }), tone('triangle', 2093, 0.22, 0.14), tone('triangle', 2637, 0.16, 0.09)),
    // A blow stopped by armour: the plate gives, then rings dully.
    clank: often(noise(0.035, 'bandpass', 2000, 0.42), tone('triangle', 1130, 0.1, 0.24, { to: 1112 }), tone('sine', 1690, 0.08, 0.17, { to: 1670 }), tone('sine', 2440, 0.05, 0.09), tone('sine', 140, 0.1, 0.34, { to: 62 }), noise(0.1, 'bandpass', 640, 0.28, { delay: 0.015 }, 380), tone('triangle', 410, 0.1, 0.12)),
    parry: recipe(noise(0.06, 'highpass', 4000, 0.3), ...crystal(1568, 0.45, 0.24), ...crystal(2349, 0.35, 0.14, 0.03)),
    hurt: recipe(noise(0.16, 'lowpass', 1400, 0.4), tone('sawtooth', 220, 0.22, 0.24, { to: 90 })),
    die: recipe(tone('sawtooth', 196, 0.9, 0.22, { to: 49 }), tone('sine', 98, 1.1, 0.3, { to: 45 }), noise(0.8, 'lowpass', 900, 0.2, {}, 120)),
    guardAlert: recipe(tone('sawtooth', 147, 0.22, 0.14, { attack: 0.03, to: 175 }), tone('square', 294, 0.12, 0.05, { delay: 0.06 })),
    windup: recipe(tone('triangle', 330, 0.12, 0.16, { attack: 0.18, to: 660 }), noise(0.08, 'bandpass', 2600, 0.1, { attack: 0.12 })),
    // Armour folding onto stone, before the crystal lets go of him.
    // Armour and all going down on the stone: knees, then the rest, plates last. Only a breath of crystal after it.
    guardFall: recipe(
        tone('sine', 150, 0.26, 0.6, { to: 44 }), noise(0.22, 'lowpass', 800, 0.6, {}, 180), noise(0.05, 'bandpass', 1300, 0.3),
        tone('sine', 112, 0.3, 0.62, { delay: 0.2, to: 38 }), noise(0.26, 'lowpass', 620, 0.6, { delay: 0.2 }, 130),
        tone('triangle', 612, 0.07, 0.16, { delay: 0.22 }), tone('triangle', 873, 0.05, 0.12, { delay: 0.24 }), tone('triangle', 706, 0.05, 0.09, { delay: 0.33 }),
        noise(0.06, 'bandpass', 1100, 0.24, { delay: 0.34 }), tone('sine', 523, 0.4, 0.045, { delay: 0.3 }),
    ),
    bossRise: recipe(tone('sawtooth', 73, 1.1, 0.24, { attack: 0.25 }), tone('sawtooth', 110, 0.9, 0.14, { attack: 0.35 }), noise(0.9, 'lowpass', 300, 0.3, { attack: 0.3 })),
    bossFall: recipe(tone('sine', 82, 1.6, 0.5, { to: 30 }), noise(1.2, 'lowpass', 1800, 0.4, {}, 100), ...crystal(659, 1.2, 0.18, 0.25), ...crystal(988, 1.1, 0.14, 0.45)),
    gem: recipe(...crystal(880, 0.4, 0.26)),
    timeCrystal: recipe(...crystal(1175, 0.16, 0.2), ...crystal(1175, 0.16, 0.18, 0.1), ...crystal(1568, 0.3, 0.18, 0.2)),
    potion: recipe(tone('sine', 392, 0.1, 0.2, { to: 523 }), tone('sine', 523, 0.1, 0.2, { delay: 0.09, to: 698 }), tone('sine', 698, 0.25, 0.18, { delay: 0.18, to: 784 })),
    relic: recipe(tone('triangle', 262, 0.9, 0.16, { attack: 0.08 }), tone('triangle', 330, 0.9, 0.13, { attack: 0.12, delay: 0.1 }), tone('triangle', 392, 1, 0.12, { attack: 0.16, delay: 0.2 }), ...crystal(1047, 0.9, 0.12, 0.35)),
    owl: recipe(tone('triangle', 196, 2.2, 0.2, { attack: 0.3 }), tone('triangle', 294, 2.2, 0.16, { attack: 0.4, delay: 0.2 }), tone('triangle', 494, 2, 0.14, { attack: 0.5, delay: 0.5 }), ...crystal(1175, 1.6, 0.16, 0.7), ...crystal(1568, 1.5, 0.13, 1)),
    secret: recipe(...crystal(659, 0.4, 0.16), ...crystal(831, 0.4, 0.16, 0.09), ...crystal(988, 0.4, 0.16, 0.18), ...crystal(1319, 0.7, 0.16, 0.27), noise(0.6, 'bandpass', 600, 0.14, { attack: 0.1 }, 2400)),
    hum: recipe(tone('sine', 220, 1.6, 0.14, { attack: 0.5 }), tone('sine', 331, 1.6, 0.09, { attack: 0.7 }), tone('sine', 443, 1.4, 0.06, { attack: 0.9 })),
    plate: recipe(noise(0.08, 'lowpass', 1200, 0.3), tone('square', 98, 0.1, 0.2, { to: 65 })),
    gate: recipe(noise(0.7, 'lowpass', 260, 0.6, { attack: 0.08, hold: 0.25 }), noise(0.5, 'bandpass', 1300, 0.1, { attack: 0.1 }), tone('sine', 55, 0.3, 0.4, { delay: 0.75, to: 35 })),
    spikes: recipe(noise(0.09, 'highpass', 3200, 0.3, {}, 6000), tone('triangle', 1800, 0.09, 0.08, { to: 2600 })),
    snap: recipe(noise(0.08, 'bandpass', 2000, 0.34), tone('square', 240, 0.07, 0.14, { to: 120 }), tone('triangle', 1400, 0.14, 0.08)),
    crack: recipe(noise(0.05, 'bandpass', 800, 0.3), noise(0.05, 'bandpass', 1200, 0.24, { delay: 0.12 }), noise(0.06, 'bandpass', 700, 0.3, { delay: 0.27 })),
    crumble: recipe(noise(0.5, 'lowpass', 900, 0.45, {}, 150), tone('sine', 90, 0.3, 0.2, { to: 40 })),
    drip: recipe(tone('sine', 1400, 0.09, 0.14, { to: 2300 }), tone('sine', 700, 0.25, 0.05, { delay: 0.05 })),
    uiMove: recipe(...crystal(1319, 0.07, 0.1)),
    uiPick: recipe(...crystal(988, 0.14, 0.16), ...crystal(1480, 0.2, 0.12, 0.06)),
    uiNo: recipe(tone('square', 140, 0.14, 0.12, { to: 110 })),
    tally: recipe(...crystal(1760, 0.08, 0.09)),
    // Speech blips are heard over the music: a body and an overtone each
    voiceLow: recipe(tone('triangle', 165, 0.05, 0.26, { attack: 0.004 }), tone('sine', 330, 0.035, 0.1, { attack: 0.004 })),
    voiceMid: recipe(tone('triangle', 262, 0.045, 0.22, { attack: 0.004 }), tone('sine', 524, 0.03, 0.08, { attack: 0.004 })),
    voiceHigh: recipe(tone('sine', 523, 0.05, 0.17, { attack: 0.004 }), tone('sine', 1046, 0.03, 0.05, { attack: 0.004 })),
} satisfies Record<string, SfxRecipe>;

export type SoundId = keyof typeof RECIPES;

/** Major pentatonic steps, so a trail of gems plays a rising line. */
const LADDER = [1, 9 / 8, 5 / 4, 3 / 2, 5 / 3, 2, 9 / 4, 5 / 2];

export class CavernSound {
    private ladder = 0;
    private ladderLeft = 0;
    private dripLeft = 3;

    constructor(private readonly services: () => Services | undefined) {}

    play(id: SoundId, options: { volume?: number; rate?: number; pan?: number } = {}): void {
        const jitter = 0.96 + Math.random() * 0.08;
        this.services()?.audio?.playSfx?.(RECIPES[id], { ...options, rate: (options.rate ?? 1) * jitter });
    }

    gem(): void {
        this.services()?.audio?.playSfx?.(RECIPES.gem, { rate: LADDER[this.ladder] });
        this.ladder = Math.min(LADDER.length - 1, this.ladder + 1);
        this.ladderLeft = 2.5;
    }

    /** Water finding its way down, somewhere off to one side. */
    ambience(dt: number): void {
        this.ladderLeft -= dt;
        if (this.ladderLeft <= 0) this.ladder = 0;
        this.dripLeft -= dt;
        if (this.dripLeft > 0) return;
        this.dripLeft = 1.8 + Math.random() * 4.5;
        this.play('drip', { volume: 0.25 + Math.random() * 0.35, rate: 0.7 + Math.random() * 0.7, pan: Math.random() * 1.6 - 0.8 });
    }
}
