// What the car itself does in the big moments: sparks off the tyres in a drift,
// the shove of a boost and the parts a wreck throws. Looks only; the race never
// asks about any of it. All of it is drawn from the clock, so nothing piles up.

import { idleTime } from '@/games/shared/fx/comfort';
import { getPlayerSettings } from '@/lib/playerSettings';
import { disc, poly, stroke, type Ctx } from './canvas';
import { DRIFT_COLOURS } from './hud';

/** Seconds a new turbo charge rings out from the wheels, and a boost shoves. */
export const POP_TIME = 0.3;
export const KICK_TIME = 0.45;

/** Where the rear wheels meet the road, metres out from the middle of the car. */
const TRACK = 0.86;

/**
 * Sparks at both rear wheels, in the colour of the turbo stored so far. Drawn in
 * the car's own frame: (0, 0) is the road under it and `s` its pixels per metre.
 * With Reduce motion a steady glow carries the colour on its own.
 */
export function driftSparks(g: Ctx, s: number, tier: number, side: number, time: number, pop: number): void {
  const colour = DRIFT_COLOURS[tier];
  const calm = getPlayerSettings().reducedMotion;
  const reach = (0.42 + tier * 0.22) * s;
  for (const wheel of [-1, 1]) {
    const x = wheel * TRACK * s;
    if (tier) {
      g.globalAlpha = 0.4;
      disc(g, x, -0.08 * s, (0.3 + tier * 0.1) * s, colour, (0.14 + tier * 0.04) * s);
      g.globalAlpha = 1;
    }
    if (!calm) {
      for (let i = 0; i < 3 + tier * 2; i++) {
        const phase = (time * 5.5 + i * 0.37 + wheel * 0.21) % 1;
        // Thrown outward and back, away from the way the car is sliding.
        const out = (wheel * 0.5 - side * 0.7) * reach * (0.4 + phase);
        const up = reach * (0.35 + (i % 3) * 0.22) * Math.sin(phase * Math.PI);
        const from = phase * 0.65;
        stroke(
          g,
          [x + out * from, -up * 0.7 - 0.04 * s, x + out, -up + phase * phase * 0.3 * s],
          i % 3 === 0 ? '#fff6dc' : colour,
          Math.max(2, (0.075 - phase * 0.04) * s)
        );
      }
      if (pop > 0) {
        const t = 1 - pop / POP_TIME;
        g.strokeStyle = colour;
        g.globalAlpha = 1 - t;
        g.lineWidth = Math.max(2, 0.12 * s * (1 - t));
        g.beginPath();
        g.ellipse(x, -0.1 * s, (0.25 + t * 1.1) * s, (0.12 + t * 0.5) * s, 0, 0, Math.PI * 2);
        g.stroke();
        g.globalAlpha = 1;
      }
    }
  }
}

/** How much the view leans in just after the nitro fires. */
export function kickScale(since: number): number {
  const { reducedMotion, screenShake } = getPlayerSettings();
  if (reducedMotion || !screenShake || since >= KICK_TIME) return 1;
  const t = since / KICK_TIME;
  return 1 + 0.06 * Math.sin(Math.min(1, t * 2.5) * (Math.PI / 2)) * (1 - t);
}

/** Wheels and panels leaving a wrecked car, from where it came apart. */
export function wreckParts(g: Ctx, x: number, y: number, s: number, since: number): void {
  if (getPlayerSettings().reducedMotion || since > 1.5) return;
  const parts = [
    [-3.4, 5.2, 9], [3.1, 6.1, -11], [-1.6, 7.4, 6], [2.0, 4.4, -7], [0.4, 8.2, 13],
  ];
  const t = idleTime(since);
  g.globalAlpha = Math.min(1, (1.5 - since) * 2.5);
  parts.forEach(([vx, vy, spin], i) => {
    const px = x + vx * t * s * 1.4;
    const py = y - (vy * t - 9 * t * t) * s * 0.75 - 0.5 * s;
    if (i < 2) {
      disc(g, px, py, 0.34 * s, '#171130', 0.34 * s);
      disc(g, px, py, 0.14 * s, '#c9c2e0');
      return;
    }
    g.save();
    g.translate(px, py);
    g.rotate(spin * t);
    poly(g, [-0.5 * s, -0.12 * s, 0.4 * s, -0.22 * s, 0.5 * s, 0.14 * s, -0.36 * s, 0.2 * s], i % 2 ? '#ff5a6e' : '#2a1c48');
    g.restore();
  });
  g.globalAlpha = 1;
}
