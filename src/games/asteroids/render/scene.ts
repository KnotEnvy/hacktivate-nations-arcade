// Everything that moves: drawn onto the phosphor so it leaves a trace.
import { MINE, MOTHERSHIP, POWERS, SHIP, VIEW, WELL } from '../data/constants';
import { WARN_AT } from '../sim/camper';
import { nodeAt } from '../sim/hazards';
import type { Drop, Incoming, Mine, Rock, Saucer, Ship } from '../sim/types';
import type { World } from '../sim/world';
import type { Beam, Point } from './beam';
import { INK } from './palette';

/** Hit timers start at 0.1; only the first frames go white. */
const BLINK = 0.07;

export const SHIP_LINES: Point[] = [
  [17, 0],
  [-12, -12],
  [-5, 0],
  [-12, 12],
];

const ring = (n: number, r: number, turn = 0): Point[] =>
  Array.from({ length: n }, (_, i) => {
    const a = turn + (i / n) * Math.PI * 2;
    return [Math.cos(a) * r, Math.sin(a) * r];
  });

function outline(rock: Rock): Point[] {
  return rock.shape.map((k, i) => {
    const a = (i / rock.shape.length) * Math.PI * 2;
    return [Math.cos(a) * rock.r * k, Math.sin(a) * rock.r * k];
  });
}

/** The mark that sets an elite rock apart, whatever its colour. */
function drawTrait(beam: Beam, rock: Rock, w: World, time: number): void {
  const r = rock.r;
  if (rock.trait === 'volatile') {
    // a throbbing core with four spokes
    const core = r * (0.34 + Math.sin(time * 9) * 0.07);
    beam.circle(rock.x, rock.y, core, INK.mine, 2.2);
    for (let i = 0; i < 4; i++) {
      beam.shape(
        [
          [core + 3, 0],
          [r * 0.68, 0],
        ],
        rock.x,
        rock.y,
        rock.angle + (i * Math.PI) / 2,
        INK.mine,
        false,
        2
      );
    }
    return;
  }
  // an eye that watches the ship, and a brow pointing at it
  const a = Math.atan2(w.ship.y - rock.y, w.ship.x - rock.x);
  beam.circle(rock.x, rock.y, r * 0.3, INK.foe, 2);
  beam.circle(
    rock.x + Math.cos(a) * r * 0.14,
    rock.y + Math.sin(a) * r * 0.14,
    r * 0.09,
    INK.foe,
    2.4
  );
  beam.shape(
    [
      [r * 0.46, -r * 0.24],
      [r * 0.7, 0],
      [r * 0.46, r * 0.24],
    ],
    rock.x,
    rock.y,
    a,
    INK.foe,
    false,
    2
  );
}

function drawRock(beam: Beam, rock: Rock, w: World, time: number): void {
  // fading in: thin, faint and harmless
  if (rock.birth > 0) {
    const alpha = 0.2 + Math.max(0, 0.9 - rock.birth) * 0.5;
    beam.shape(
      outline(rock),
      rock.x,
      rock.y,
      rock.angle,
      INK.rock,
      true,
      1,
      1,
      alpha
    );
    return;
  }
  if (rock.trait !== 'plain') drawTrait(beam, rock, w, time);
  const color =
    rock.flash > BLINK
      ? '#ffffff'
      : rock.kind === 'crystal'
        ? INK.crystal
        : INK.rock;
  const points = outline(rock);
  const heavy =
    rock.kind === 'monolith' ? 2.8 : rock.size === 'large' ? 2.3 : 1.9;
  beam.shape(points, rock.x, rock.y, rock.angle, color, true, heavy);
  if (rock.kind === 'crystal') {
    // facets: a shape cue as well as a colour
    const facets = points.filter((_, i) => i % 2 === 1);
    beam.shape(facets, rock.x, rock.y, rock.angle, color, true, 1);
    for (let i = 1; i < points.length; i += 2) {
      beam.shape(
        [points[i], [0, 0]],
        rock.x,
        rock.y,
        rock.angle,
        color,
        false,
        0.8,
        1,
        0.6
      );
    }
    return;
  }
  if (rock.kind === 'monolith') {
    beam.shape(
      points,
      rock.x,
      rock.y,
      -rock.angle * 1.6,
      color,
      true,
      1,
      0.62,
      0.7
    );
    beam.shape(ring(3, rock.r * 0.3), rock.x, rock.y, rock.angle * 2, color);
    // cracks open as it weakens
    const cracks = Math.floor((1 - rock.hp / rock.maxHp) * 8);
    for (let i = 0; i < cracks; i++) {
      const a = i * 2.4;
      const r = rock.r;
      beam.shape(
        [
          [Math.cos(a) * r * 0.25, Math.sin(a) * r * 0.25],
          [Math.cos(a + 0.3) * r * 0.55, Math.sin(a + 0.3) * r * 0.55],
          [Math.cos(a + 0.1) * r * 0.85, Math.sin(a + 0.1) * r * 0.85],
        ],
        rock.x,
        rock.y,
        rock.angle,
        INK.text,
        false,
        1.2
      );
    }
    return;
  }
  if (rock.size === 'large' && rock.trait === 'plain') {
    // a crater, so big rocks read as solid
    const c = points[0];
    beam.shape(
      ring(5, rock.r * 0.18),
      rock.x + c[0] * 0.1,
      rock.y + rock.r * 0.2,
      rock.angle,
      color,
      true,
      1
    );
  }
}

const SAUCER_LINES: Record<Saucer['kind'], Point[][]> = {
  // a wide, lazy lens with a dome
  drifter: [
    [
      [-22, 0],
      [-9, -7],
      [9, -7],
      [22, 0],
      [9, 9],
      [-9, 9],
      [-22, 0],
      [22, 0],
    ],
    [
      [-8, -7],
      [-5, -15],
      [5, -15],
      [8, -7],
    ],
  ],
  // a sharp little dart of a thing
  hunter: [
    [
      [0, -12],
      [14, 0],
      [0, 7],
      [-14, 0],
      [0, -12],
      [0, 7],
    ],
    [
      [-14, 0],
      [-18, 9],
      [-6, 4],
    ],
    [
      [14, 0],
      [18, 9],
      [6, 4],
    ],
  ],
  // a round body with two grabbing hooks
  thief: [
    ring(8, 11).concat([ring(8, 11)[0]]),
    [
      [-9, 7],
      [-16, 13],
      [-10, 19],
      [-6, 14],
    ],
    [
      [9, 7],
      [16, 13],
      [10, 19],
      [6, 14],
    ],
  ],
};

function drawSaucer(beam: Beam, s: Saucer): void {
  const color = s.flash > BLINK ? '#ffffff' : INK.saucer;
  for (const run of SAUCER_LINES[s.kind]) {
    beam.shape(run, s.x, s.y, 0, color, false);
  }
  if (s.kind === 'drifter') {
    for (let i = -1; i <= 1; i++) {
      const on = Math.floor(s.t * 6 + i) % 3 === 0;
      beam.circle(s.x + i * 9, s.y + 3, on ? 2 : 1, color, 1.2);
    }
  }
  if (s.kind === 'thief' && s.loot) {
    beam.text(POWERS[s.loot].letter, s.x, s.y - 28, 20, INK.power);
  }
  // a stalker wears a second ring
  if (s.stalker) beam.circle(s.x, s.y, s.r + 7, INK.foe, 1.4);
  if (s.telegraph > 0) {
    beam.circle(
      s.x,
      s.y,
      s.r + 14 * (1 - s.telegraph),
      INK.foe,
      1.2,
      s.telegraph
    );
  }
}

function drawMothership(beam: Beam, w: World, time: number): void {
  const m = w.mothership;
  if (!m) return;
  const color = m.flash > BLINK ? '#ffffff' : INK.saucer;
  const r = MOTHERSHIP.r;
  beam.shape(ring(6, r), m.x, m.y, 0, color, true, 2.6);
  beam.shape(ring(6, r * 0.66), m.x, m.y, Math.PI / 6, color);
  const outer = ring(6, r);
  const inner = ring(6, r * 0.66, Math.PI / 6);
  for (let i = 0; i < 6; i++) {
    beam.shape([outer[i], inner[i]], m.x, m.y, 0, color, false, 1);
  }
  const open = m.nodes.length === 0;
  // the eye: shuttered while sealed, wide and pulsing once exposed
  if (open) {
    const pulse = 14 + Math.sin(time * 8) * 3;
    beam.circle(m.x, m.y, pulse, INK.foe, 2.4);
    beam.circle(m.x, m.y, pulse * 0.45, INK.foe, 2);
  } else {
    beam.line(
      [
        [m.x - 14, m.y - 6],
        [m.x + 14, m.y - 6],
      ],
      color
    );
    beam.line(
      [
        [m.x - 14, m.y + 6],
        [m.x + 14, m.y + 6],
      ],
      color
    );
  }
  for (const node of m.nodes) {
    const at = nodeAt(m, node);
    const ink = node.flash > BLINK ? '#ffffff' : INK.crystal;
    beam.line(
      [
        [m.x + (at.x - m.x) * 0.55, m.y + (at.y - m.y) * 0.55],
        [at.x, at.y],
      ],
      ink,
      false,
      0.8,
      0.5
    );
    beam.shape(ring(6, MOTHERSHIP.nodeRadius), at.x, at.y, m.angle * 2, ink);
    beam.shape(
      [
        [-6, 0],
        [6, 0],
      ],
      at.x,
      at.y,
      m.angle * 2,
      ink,
      false
    );
  }
  if (m.telegraph > 0) {
    beam.circle(
      m.x,
      m.y,
      r + 40 * (1 - m.telegraph),
      INK.foe,
      1.4,
      m.telegraph
    );
  }
}

function drawMine(beam: Beam, m: Mine): void {
  const armed = m.fuse >= 0;
  const lit = armed && Math.floor(m.fuse * 12) % 2 === 0;
  const color = lit ? '#ffffff' : INK.mine;
  const spikes: Point[] = Array.from({ length: 12 }, (_, i) => {
    const a = (i / 12) * Math.PI * 2;
    const r = i % 2 ? MINE.r * 0.55 : MINE.r * 1.35;
    return [Math.cos(a) * r, Math.sin(a) * r];
  });
  beam.shape(spikes, m.x, m.y, m.t * 0.6, color);
  beam.circle(m.x, m.y, 2, color);
  if (armed) {
    // the blast to come, drawn as a broken circle
    for (let i = 0; i < 16; i += 2) {
      beam.ctx.beginPath();
      beam.ctx.arc(
        m.x,
        m.y,
        MINE.blast,
        (i / 16) * Math.PI * 2,
        ((i + 1) / 16) * Math.PI * 2
      );
      beam.ink(INK.mine, 1.2, 0.8);
    }
  }
}

function drawWell(beam: Beam, w: World): void {
  const well = w.well;
  if (!well) return;
  for (let i = 0; i < 6; i++) {
    const k = 1 - ((well.t * 0.28 + i / 6) % 1);
    const r = WELL.core + k * (WELL.reach - 90);
    beam.circle(well.x, well.y, r, INK.well, 1, (1 - k) * 0.6 + 0.08);
  }
  for (let arm = 0; arm < 4; arm++) {
    const points: Point[] = Array.from({ length: 14 }, (_, i) => {
      const r = WELL.core + i * 9;
      const a = (arm / 4) * Math.PI * 2 + well.t * 0.9 + i * 0.22;
      return [well.x + Math.cos(a) * r, well.y + Math.sin(a) * r];
    });
    beam.line(points, INK.well, false, 1, 0.45);
  }
  beam.circle(well.x, well.y, WELL.core, INK.well, 3);
  beam.shape(ring(3, WELL.core * 0.55), well.x, well.y, well.t * 3, INK.well);
}

export const hexagon = (r: number): Point[] => ring(6, r, -Math.PI / 2);

function drawDrop(beam: Beam, d: Drop): void {
  // the last three seconds blink
  if (d.life < 3 && Math.floor(d.life * 8) % 2) return;
  const bob = 1 + Math.sin(d.t * 5) * 0.08;
  beam.shape(hexagon(19), d.x, d.y, 0, INK.power, true, 1.7, bob);
  beam.text(POWERS[d.kind].letter, d.x, d.y, 20, INK.text);
}

function drawShip(beam: Beam, w: World, p: Ship, time: number): void {
  if (!p.alive) return;
  // blinking while nothing can touch it
  const hidden = p.invulnerable > 0 && Math.floor(time * 10) % 2 === 0;
  if (!hidden) {
    beam.shape(SHIP_LINES, p.x, p.y, p.angle, INK.ship, true, 2);
    beam.shape(
      [
        [6, 0],
        [-5, 0],
      ],
      p.x,
      p.y,
      p.angle,
      INK.ship,
      false,
      1.2
    );
  }
  if (p.thrusting) {
    const long = 15 + Math.random() * 10 + w.upgrades.burner * 4;
    beam.shape(
      [
        [-8, -5],
        [-long, 0],
        [-8, 5],
      ],
      p.x,
      p.y,
      p.angle,
      INK.flame,
      false
    );
  }
  if (p.braking) {
    for (const side of [-1, 1]) {
      beam.shape(
        [
          [9, side * 5],
          [17, side * 12],
        ],
        p.x,
        p.y,
        p.angle,
        INK.flame,
        false
      );
    }
  }
  if (p.shield > 0 && (p.shield > 2 || Math.floor(p.shield * 8) % 2 === 0)) {
    beam.shape(hexagon(SHIP.radius + 13), p.x, p.y, time, INK.crystal);
  }
  if (w.upgrades.deflector && p.deflectorClock <= 0) {
    for (let i = 0; i < 3; i++) {
      const a = time * 2 + (i / 3) * Math.PI * 2;
      beam.ctx.beginPath();
      beam.ctx.arc(p.x, p.y, SHIP.radius + 9, a, a + 0.7);
      beam.ink(INK.crystal, 1.2, 0.8);
    }
  }
}

/** Chevrons at the edge, a beat before something comes through it. */
function drawIncoming(beam: Beam, i: Incoming, time: number): void {
  if (Math.floor(time * 8) % 2) return;
  const dir = i.left ? 1 : -1;
  const edge = i.left ? 6 : VIEW.w - 6;
  const color = i.what === 'meteor' ? INK.rock : INK.saucer;
  for (let n = 0; n < 2; n++) {
    const x = edge + dir * n * 12;
    beam.line(
      [
        [x, i.y - 13],
        [x + dir * 11, i.y],
        [x, i.y + 13],
      ],
      color,
      false,
      2.4
    );
  }
  if (i.what === 'meteor') return;
  for (const run of SAUCER_LINES[i.what]) {
    beam.shape(run, edge + dir * 52, i.y, 0, color, false, 1.2, 0.8, 0.7);
  }
}

/** A ring that closes on a ship that has stayed put too long. */
function drawLoiter(beam: Beam, w: World): void {
  const k = w.loitering;
  if (k < WARN_AT || !w.ship.alive) return;
  const r = 24 + (1 - k) * 110;
  for (let i = 0; i < 12; i++) {
    beam.ctx.beginPath();
    beam.ctx.arc(
      w.ship.x,
      w.ship.y,
      r,
      (i / 12) * Math.PI * 2,
      ((i + 0.55) / 12) * Math.PI * 2
    );
    beam.ink(INK.foe, 1.8, 0.9);
  }
}

export function drawScene(beam: Beam, w: World, time: number): void {
  drawWell(beam, w);
  for (const rock of w.rocks) {
    drawRock(beam, rock, w, time);
    // the wrap seam: show the part that is already on the far side
    if (rock.meteor) continue;
    const ox = rock.x < rock.r ? VIEW.w + rock.r * 2 : 0;
    if (ox) drawRock(beam, { ...rock, x: rock.x + ox }, w, time);
  }
  for (const mine of w.mines) drawMine(beam, mine);
  drawMothership(beam, w, time);
  for (const s of w.saucers) drawSaucer(beam, s);
  for (const d of w.drops) drawDrop(beam, d);
  for (const s of w.shots) {
    const k = 0.016 + s.damage * 0.002;
    beam.line(
      [
        [s.x - s.vx * k, s.y - s.vy * k],
        [s.x, s.y],
      ],
      INK.shot,
      false,
      1.4 + s.damage * 0.7 + s.pierce * 0.3
    );
  }
  // hostile fire is a diamond, never a line
  for (const s of w.foeShots) {
    beam.line(
      [
        [s.x - 5, s.y],
        [s.x, s.y - 5],
        [s.x + 5, s.y],
        [s.x, s.y + 5],
      ],
      INK.foe,
      true,
      2
    );
  }
  for (const i of w.incoming) drawIncoming(beam, i, time);
  drawLoiter(beam, w);
  drawShip(beam, w, w.ship, time);
}

/**
 * The ship and its shots, drawn again sharp over the tube's glow: a dark rim to
 * cut them out of whatever is behind, then a white-hot core.
 */
export function drawCraft(beam: Beam, w: World, time: number): void {
  const ctx = beam.ctx;
  ctx.save();
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1;

  for (const s of w.shots) {
    const k = 0.016 + s.damage * 0.002;
    ctx.beginPath();
    ctx.moveTo(s.x - s.vx * k, s.y - s.vy * k);
    ctx.lineTo(s.x, s.y);
    ctx.strokeStyle = '#010806';
    ctx.lineWidth = 8;
    ctx.stroke();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3.5;
    ctx.stroke();
  }

  const p = w.ship;
  const blinkedOut = p.invulnerable > 0 && Math.floor(time * 10) % 2 === 0;
  if (p.alive && !blinkedOut) {
    ctx.translate(p.x, p.y);
    ctx.rotate(p.angle);
    ctx.beginPath();
    beam.trace(SHIP_LINES, true);
    ctx.strokeStyle = '#010806';
    ctx.lineWidth = 8;
    ctx.stroke();
    ctx.fillStyle = '#2f8fb0';
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.6;
    ctx.stroke();
  }
  ctx.restore();
}
