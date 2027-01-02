// Sky and the two skylines behind the road, painted once per section and then
// scrolled with the bends.

import { getPlayerSettings } from '@/lib/playerSettings';
import { createRng } from '@/games/shared/fx/juice';
import { STAGES, type Look } from '../content/stages';
import { box, disc, makeLayer, mix, poly, WIDTH, type Ctx } from './canvas';
import { HORIZON, type View } from './view';

type Rng = () => number;

const SKY_H = 430;
const SPAN = 1600;
const FAR_H = 200;
const NEAR_H = 170;
const FAR_TOP = HORIZON - 150;
const NEAR_TOP = HORIZON - 78;

interface Layers {
  sky: HTMLCanvasElement | null;
  far: HTMLCanvasElement | null;
  near: HTMLCanvasElement | null;
}

/** Runs `paint` twice so shapes that cross the seam wrap cleanly. */
function wrapped(x: number, width: number, paint: (x: number) => void): void {
  paint(x);
  if (x + width > SPAN) paint(x - SPAN);
}

function sun(g: Ctx, x: number, y: number, r: number, colour: string, low: string): void {
  const halo = g.createRadialGradient(x, y, r * 0.5, x, y, r * 3.2);
  halo.addColorStop(0, `${colour}88`);
  halo.addColorStop(1, `${colour}00`);
  g.fillStyle = halo;
  g.fillRect(x - r * 3.2, y - r * 3.2, r * 6.4, r * 6.4);
  g.save();
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.clip();
  const body = g.createLinearGradient(0, y - r, 0, y + r);
  body.addColorStop(0, colour);
  body.addColorStop(1, low);
  g.fillStyle = body;
  // Slats that widen toward the sea, the way a low sun breaks into bands.
  let top = y - r;
  let gap = 0;
  while (top < y + r) {
    const run = top < y - r * 0.1 ? r : Math.max(4, r * 0.2 - gap);
    g.fillRect(x - r, top, r * 2, run);
    top += run;
    if (top >= y - r * 0.1) {
      gap += 1.3;
      top += gap;
    }
  }
  g.restore();
}

function paintSky(g: Ctx, look: Look, rng: Rng, aurora: boolean): void {
  const sky = g.createLinearGradient(0, 0, 0, HORIZON + 6);
  sky.addColorStop(0, look.skyTop);
  sky.addColorStop(0.62, look.skyMid);
  sky.addColorStop(1, look.skyLow);
  g.fillStyle = sky;
  g.fillRect(0, 0, WIDTH, HORIZON + 6);
  g.fillStyle = look.fog;
  g.fillRect(0, HORIZON + 6, WIDTH, SKY_H - HORIZON - 6);
  if (look.stars) {
    for (let i = 0; i < 150; i++) {
      const y = rng() * rng() * 190;
      disc(g, rng() * WIDTH, y, 0.4 + rng() * 1.1, `rgba(255,250,235,${0.35 + rng() * 0.6 - y / 500})`);
    }
  }
  if (aurora) {
    for (let band = 0; band < 3; band++) {
      for (let x = 0; x < WIDTH; x += 5) {
        const y = 50 + band * 28 + Math.sin(x / 90 + band * 2.1) * 22 + Math.sin(x / 37) * 6;
        const tail = g.createLinearGradient(0, y - 40, 0, y + 14);
        tail.addColorStop(0, 'rgba(90,255,190,0)');
        tail.addColorStop(0.75, band === 1 ? 'rgba(120,180,255,0.16)' : 'rgba(90,255,190,0.17)');
        tail.addColorStop(1, 'rgba(90,255,190,0)');
        g.fillStyle = tail;
        g.fillRect(x, y - 40, 5, 54);
      }
    }
  }
  if (look.sun) sun(g, 540, HORIZON - 56, 66, look.sun, mix(look.sun, '#ff3f7f', 0.75));
  else {
    // A thin moon instead.
    disc(g, 610, 74, 30, 'rgba(235,240,255,0.14)');
    disc(g, 610, 74, 20, '#eef2ff');
    disc(g, 601, 69, 18, look.skyTop);
  }
  // Long evening clouds, lit from beneath.
  for (let i = 0; i < 9; i++) {
    const x = rng() * WIDTH;
    const y = 60 + rng() * 140;
    const w = 60 + rng() * 130;
    const glow = mix(look.skyMid, look.skyLow, 0.6);
    disc(g, x, y + 3, w, `${glow}55`, 4 + rng() * 3);
    disc(g, x + w * 0.2, y - 2, w * 0.66, `${mix(look.skyTop, look.skyMid, 0.5)}88`, 5);
  }
}

function skylineCity(g: Ctx, rng: Rng, colour: string, base: number, tall: number, lights: number): void {
  for (let x = 0; x < SPAN; ) {
    const w = 22 + rng() * 40;
    const h = tall * (0.3 + rng() * rng() * 0.9);
    const seed = Math.floor(rng() * 1e6);
    wrapped(x, w, at => {
      const r = createRng(seed);
      g.fillStyle = colour;
      g.fillRect(at, base - h, w, h + 80);
      if (r() < 0.3) g.fillRect(at + w * 0.4, base - h - 16, 3, 16);
      for (let wy = base - h + 6; wy < base - 6; wy += 8) {
        for (let wx = at + 4; wx < at + w - 5; wx += 7) {
          if (r() < lights) {
            g.fillStyle = r() < 0.7 ? '#ffd98a' : r() < 0.5 ? '#7ce7ff' : '#ff7ac0';
            g.fillRect(wx, wy, 2.5, 3.5);
          }
        }
      }
      if (r() < 0.18) box(g, at + 4, base - h * 0.7, w - 8, 5, 2, r() < 0.5 ? '#ff5fb0' : '#5ff0ff');
    });
    x += w + 2 + rng() * 8;
  }
}

function ridge(g: Ctx, rng: Rng, colour: string, base: number, tall: number, sharp: boolean, cap: string | null): void {
  for (let x = 0; x < SPAN; x += 90 + rng() * 120) {
    const w = 150 + rng() * 190;
    const h = tall * (0.45 + rng() * 0.55);
    wrapped(x, w, at => {
      const mid = at + w * 0.48;
      if (sharp) {
        poly(g, [at, base + 70, at, base, at + w * 0.28, base - h * 0.62, at + w * 0.36, base - h * 0.55, mid, base - h, at + w * 0.66, base - h * 0.5, at + w * 0.74, base - h * 0.6, at + w, base, at + w, base + 70], colour);
        if (cap) {
          poly(g, [mid - w * 0.09, base - h * 0.74, mid, base - h, mid + w * 0.11, base - h * 0.68, mid + w * 0.04, base - h * 0.75, mid - w * 0.01, base - h * 0.66, mid - w * 0.04, base - h * 0.77], cap);
        }
      } else {
        g.fillStyle = colour;
        g.beginPath();
        g.moveTo(at, base + 70);
        g.lineTo(at, base);
        g.bezierCurveTo(at + w * 0.2, base - h * 0.3, at + w * 0.3, base - h, mid, base - h);
        g.bezierCurveTo(at + w * 0.7, base - h, at + w * 0.78, base - h * 0.25, at + w, base);
        g.lineTo(at + w, base + 70);
        g.fill();
      }
    });
  }
}

function palmShadow(g: Ctx, x: number, y: number, h: number, colour: string, rng: Rng): void {
  const lean = (rng() - 0.5) * h * 0.3;
  g.strokeStyle = colour;
  g.lineWidth = 2.6;
  g.beginPath();
  g.moveTo(x, y);
  g.quadraticCurveTo(x + lean * 0.2, y - h * 0.6, x + lean, y - h);
  for (let i = 0; i < 6; i++) {
    const a = -Math.PI + (i / 5) * Math.PI;
    g.moveTo(x + lean, y - h);
    g.quadraticCurveTo(x + lean + Math.cos(a) * h * 0.25, y - h + Math.sin(a) * h * 0.3, x + lean + Math.cos(a) * h * 0.42, y - h + Math.sin(a) * h * 0.1 + h * 0.14);
  }
  g.stroke();
}

function conifer(g: Ctx, x: number, y: number, h: number, colour: string): void {
  poly(g, [x - h * 0.28, y, x, y - h, x + h * 0.28, y], colour);
}

function paintFar(g: Ctx, look: Look, rng: Rng): void {
  const base = HORIZON - FAR_TOP + 2;
  const hazy = mix(look.far, look.skyLow, 0.28);
  if (look.skyline === 'city') skylineCity(g, rng, hazy, base, 108, 0.22);
  else if (look.skyline === 'isles') ridge(g, rng, hazy, base, 74, false, null);
  else {
    ridge(g, rng, hazy, base, 140, true, look.skyline === 'snow' ? '#dcecff' : '#aab4ea');
    ridge(g, rng, mix(look.far, look.near, 0.45), base, 82, true, look.skyline === 'snow' ? '#c4dbf6' : null);
  }
}

function paintNear(g: Ctx, look: Look, rng: Rng): void {
  const base = HORIZON - NEAR_TOP + 3;
  if (look.skyline === 'city') {
    skylineCity(g, rng, look.near, base, 62, 0.34);
    return;
  }
  if (look.skyline === 'isles') {
    ridge(g, rng, look.near, base, 34, false, null);
    for (let i = 0; i < 26; i++) palmShadow(g, rng() * (SPAN - 60) + 30, base - 4, 24 + rng() * 26, look.near, rng);
    for (let i = 0; i < 40; i++) {
      const x = rng() * SPAN;
      disc(g, x, base - 3 - rng() * 12, 1.2, '#ffe6a8');
    }
    return;
  }
  ridge(g, rng, look.near, base, 38, false, null);
  const tree = look.skyline === 'snow' ? mix(look.near, '#cfe3ff', 0.18) : look.near;
  for (let x = 8; x < SPAN - 8; x += 7 + rng() * 13) conifer(g, x, base + 2, 14 + rng() * 26, tree);
  g.fillStyle = look.near;
  g.fillRect(0, base, SPAN, NEAR_H - base);
}

export class Backdrop {
  private readonly sets = new Map<number, Layers>();
  private scroll = 0;
  private current = 0;
  private previous = 0;
  private fade = 1;
  private lift = 0;

  reset(): void {
    this.scroll = 0;
    this.current = this.previous = 0;
    this.fade = 1;
    this.lift = 0;
  }

  /** Follows the top of the road, so the skyline stays on a crest and not above it. */
  settle(crest: number, view: View): void {
    const target = Math.max(-18, Math.min(110, (crest - view.horizon) / view.sky - 4));
    this.lift += (target - this.lift) * 0.12;
  }

  update(dt: number, stage: number, turn: number): void {
    const drift = getPlayerSettings().reducedMotion ? 0 : turn * dt;
    this.scroll = (((this.scroll + drift) % (SPAN * 100)) + SPAN * 100) % (SPAN * 100);
    if (stage !== this.current) {
      this.previous = this.current;
      this.current = stage;
      this.fade = 0;
    }
    this.fade = Math.min(1, this.fade + dt / 2);
  }

  private set(stage: number): Layers {
    let set = this.sets.get(stage);
    if (set) return set;
    for (const key of this.sets.keys()) {
      if (key !== this.current && key !== this.previous) this.sets.delete(key);
    }
    const look = STAGES[stage].look;
    const rng = createRng(400 + stage * 31);
    set = {
      sky: makeLayer(WIDTH, SKY_H, g => paintSky(g, look, rng, look.skyline === 'snow')),
      far: makeLayer(SPAN, FAR_H, g => paintFar(g, look, rng)),
      near: makeLayer(SPAN, NEAR_H, g => paintNear(g, look, rng)),
    };
    this.sets.set(stage, set);
    return set;
  }

  private paint(g: Ctx, set: Layers, stage: number, top: number): void {
    const lift = Math.round(this.lift);
    if (lift > top) {
      g.fillStyle = STAGES[stage].look.skyTop;
      g.fillRect(0, top, WIDTH, lift + 1 - top);
    }
    if (set.sky) g.drawImage(set.sky, 0, lift, WIDTH, SKY_H);
    for (const [layer, rate, top, height] of [
      [set.far, 0.35, FAR_TOP, FAR_H],
      [set.near, 1, NEAR_TOP, NEAR_H],
    ] as const) {
      if (!layer) continue;
      const x = -((this.scroll * rate) % SPAN);
      g.drawImage(layer, x, top + lift, SPAN, height);
      if (x + SPAN < WIDTH) g.drawImage(layer, x + SPAN, top + lift, SPAN, height);
    }
  }

  /** The sky is painted once at 4:3 and grown about the road's vanishing point. */
  draw(g: Ctx, view: View): void {
    const grow = view.sky;
    const down = view.horizon - HORIZON * grow;
    // Where the top of the canvas falls in the sky's own coordinates.
    const top = Math.floor(Math.min(0, -down / grow));
    g.save();
    if (view.tall) {
      g.translate((WIDTH / 2) * (1 - grow), down);
      g.scale(grow, grow);
    }
    if (this.fade < 1) {
      this.paint(g, this.set(this.previous), this.previous, top);
      g.globalAlpha = this.fade;
    }
    this.paint(g, this.set(this.current), this.current, top);
    g.restore();
  }
}
