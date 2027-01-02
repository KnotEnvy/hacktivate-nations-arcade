// Everything that moves: drawn onto the phosphor so it leaves a trace.
import { idleTime, mark } from '@/games/shared/fx/comfort';
import { getPlayerSettings } from '@/lib/playerSettings';
import { MINE, MOTHERSHIP, POWERS, SHIP, VIEW, WELL } from '../data/constants';
import { WARN_AT } from '../sim/camper';
import { nodeAt } from '../sim/hazards';
import type { Drop, Incoming, Mine, Rock, Saucer, Ship } from '../sim/types';
import type { World } from '../sim/world';
import type { Beam, Point } from './beam';
import { INK } from './palette';

/** Hit timers start at 0.1; only the first frames go white. */
const BLINK = 0.07;
const flashing = () => getPlayerSettings().flashes;
const struck = (timer: number) => timer > BLINK && flashing();
/** A strobe: the off beats are skipped only while flashes are on. */
const offBeat = (rate: number, time: number) =>
  flashing() && Math.floor(time * rate) % 2 !== 0;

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

/**
 * A rock's outline and inner lines, each cut once and kept with its shape: one
 * path costs far less than its edges. Nothing where there is no Path2D.
 */
const cuts = new WeakMap<number[], Map<string, Path2D>>();
function cutOf(
  rock: Rock,
  key: string,
  runs: Point[][],
  closed = false
): Path2D | null {
  if (typeof Path2D === 'undefined') return null;
  let own = cuts.get(rock.shape);
  if (!own) cuts.set(rock.shape, (own = new Map()));
  let path = own.get(key);
  if (!path) {
    path = new Path2D();
    for (const run of runs) {
      run.forEach(([x, y], i) => (i ? path!.lineTo(x, y) : path!.moveTo(x, y)));
      if (closed) path.closePath();
    }
    own.set(key, path);
  }
  return path;
}

/** The hot colour of a fresh break. */
export const EMBER = '#fff8dc';

/** A struck rock splits toward its middle, further with every hit. */
function crackRuns(rock: Rock, count: number): Point[][] {
  const at = (a: number, reach: number): Point => [
    Math.cos(a) * rock.r * reach,
    Math.sin(a) * rock.r * reach,
  ];
  return Array.from({ length: count }, (_, i) => {
    const a = rock.id * 2.4 + i * 2.2;
    return [
      [at(a, 0.86), at(a + 0.34, 0.52), at(a - 0.12, 0.12)],
      [at(a + 0.34, 0.52), at(a + 0.72, 0.62)],
    ];
  }).flat();
}

/**
 * The inner edges of a cut stone, fainter than its outline so that the outline
 * stays the thing to steer clear of. Taken from the rock's own shape, so each
 * one keeps its cut as it tumbles.
 */
function facetRuns(rock: Rock, points: Point[]): Point[][] {
  const turn = rock.shape[1] * 11;
  const apex: Point = [
    Math.cos(turn) * rock.r * 0.32,
    Math.sin(turn) * rock.r * 0.32,
  ];
  const ridge: Point = [-apex[0] * 0.9, -apex[1] * 0.9];
  const runs: Point[][] = [[apex, ridge]];
  points.forEach((point, i) => {
    if (i % 3 === 0) runs.push([apex, point]);
    else if (i % 3 === 2) runs.push([ridge, point]);
  });
  return runs;
}

/** The mark that sets an elite rock apart, whatever its colour. */
function drawTrait(beam: Beam, rock: Rock, w: World, time: number): void {
  const r = rock.r;
  if (rock.trait === 'volatile') {
    // a throbbing core with four spokes
    const core = r * (0.34 + Math.sin(idleTime(time) * 9) * 0.07);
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
  const points = outline(rock);
  // a small stone is all outline: a body would only bloom into a blob
  const small = rock.size === 'small';
  const tint = rock.kind === 'crystal' ? INK.crystal : INK.rock;
  const color = struck(rock.flash)
    ? '#ffffff'
    : rock.kind === 'crystal'
      ? INK.crystal
      : INK.rock;
  const heavy =
    rock.kind === 'monolith'
      ? 3
      : rock.size === 'large'
        ? 2.6
        : small
          ? 1.8
          : 2.1;
  const body = small ? null : tint;
  // what is scored into its face: facets on a plain stone, cracks once struck
  const marks: Array<[string, Point[][], string, number, number]> = [];
  if (rock.kind === 'stone' && rock.trait === 'plain' && !small) {
    marks.push(['facets', facetRuns(rock, points), color, 1.1, 0.42]);
  }
  if (rock.kind !== 'monolith' && rock.hp < rock.maxHp) {
    const count = Math.min(4, 1 + Math.floor((1 - rock.hp / rock.maxHp) * 3));
    marks.push([`cracks${count}`, crackRuns(rock, count), EMBER, 1.3, 1]);
  }
  const edge = cutOf(rock, 'edge', [points], true);
  if (edge) {
    const inner = marks.map(([key, runs, ink, width, alpha]) => ({
      path: cutOf(rock, key, runs)!,
      color: ink,
      width,
      alpha,
    }));
    beam.solid(edge, rock.x, rock.y, rock.angle, color, heavy, body, inner);
  } else {
    if (body) beam.fill(points, rock.x, rock.y, rock.angle, body, 0.04);
    beam.shape(points, rock.x, rock.y, rock.angle, color, true, heavy);
    for (const [, runs, ink, width, alpha] of marks) {
      for (const run of runs) {
        beam.shape(
          run,
          rock.x,
          rock.y,
          rock.angle,
          ink,
          false,
          width,
          1,
          alpha
        );
      }
    }
  }
  if (rock.trait !== 'plain') drawTrait(beam, rock, w, time);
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

function drawSaucerHull(beam: Beam, s: Saucer): void {
  const color = struck(s.flash) ? '#ffffff' : INK.saucer;
  beam.fill(SAUCER_LINES[s.kind][0], s.x, s.y, 0, INK.saucer, 0.1);
  for (const run of SAUCER_LINES[s.kind]) {
    beam.shape(run, s.x, s.y, 0, color, false, 2);
  }
  if (s.kind === 'drifter') {
    for (let i = -1; i <= 1; i++) {
      const on = Math.floor(idleTime(s.t) * 6 + i) % 3 === 0;
      beam.circle(s.x + i * 9, s.y + 3, on ? 2 : 1, color, 1.2);
    }
  }
  if (s.kind === 'thief' && s.loot) {
    beam.text(POWERS[s.loot].letter, s.x, s.y - 28, 20, INK.power);
  }
}

function drawSaucer(beam: Beam, s: Saucer): void {
  beam.standing(s.x, s.y, upright => drawSaucerHull(upright, s));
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
  const color = struck(m.flash) ? '#ffffff' : INK.saucer;
  const r = MOTHERSHIP.r;
  beam.fill(ring(6, r), m.x, m.y, 0, INK.saucer, 0.07);
  beam.shape(ring(6, r), m.x, m.y, 0, color, true, 3);
  beam.shape(ring(6, r * 0.66), m.x, m.y, Math.PI / 6, color);
  const outer = ring(6, r);
  const inner = ring(6, r * 0.66, Math.PI / 6);
  for (let i = 0; i < 6; i++) {
    beam.shape([outer[i], inner[i]], m.x, m.y, 0, color, false, 1);
  }
  const open = m.nodes.length === 0;
  // the eye: shuttered while sealed, wide and pulsing once exposed
  if (open) {
    const pulse = 14 + Math.sin(idleTime(time) * 8) * 3;
    beam.circle(m.x, m.y, pulse, INK.foe, 2.4);
    beam.circle(m.x, m.y, pulse * 0.45, INK.foe, 2);
  } else {
    beam.standing(m.x, m.y, upright => {
      for (const dy of [-6, 6]) {
        upright.line(
          [
            [m.x - 14, m.y + dy],
            [m.x + 14, m.y + dy],
          ],
          color
        );
      }
    });
  }
  for (const node of m.nodes) {
    const at = nodeAt(m, node);
    const ink = struck(node.flash) ? '#ffffff' : INK.crystal;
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
  // Armed: strobing white, or steady white with flashes off.
  const lit = armed && !offBeat(12, m.fuse);
  const color = lit ? '#ffffff' : INK.mine;
  const spikes: Point[] = Array.from({ length: 12 }, (_, i) => {
    const a = (i / 12) * Math.PI * 2;
    const r = i % 2 ? MINE.r * 0.55 : MINE.r * 1.35;
    return [Math.cos(a) * r, Math.sin(a) * r];
  });
  beam.shape(spikes, m.x, m.y, idleTime(m.t) * 0.6, color);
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
  const spin = idleTime(well.t);
  for (let i = 0; i < 6; i++) {
    const k = 1 - ((spin * 0.28 + i / 6) % 1);
    const r = WELL.core + k * (WELL.reach - 90);
    beam.circle(well.x, well.y, r, INK.well, 1, (1 - k) * 0.6 + 0.08);
  }
  for (let arm = 0; arm < 4; arm++) {
    const points: Point[] = Array.from({ length: 14 }, (_, i) => {
      const r = WELL.core + i * 9;
      const a = (arm / 4) * Math.PI * 2 + spin * 0.9 + i * 0.22;
      return [well.x + Math.cos(a) * r, well.y + Math.sin(a) * r];
    });
    beam.line(points, INK.well, false, 1, 0.45);
  }
  beam.circle(well.x, well.y, WELL.core, INK.well, 3);
  beam.shape(ring(3, WELL.core * 0.55), well.x, well.y, spin * 3, INK.well);
}

export const hexagon = (r: number): Point[] => ring(6, r, -Math.PI / 2);

/** A soft light painted once, or nothing where there is no canvas. */
function sprite(
  size: number,
  paint: (ctx: CanvasRenderingContext2D) => void
): () => HTMLCanvasElement | null {
  let art: HTMLCanvasElement | null = null;
  return () => {
    if (art || typeof document === 'undefined') return art;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size * 2;
    const ctx = canvas.getContext('2d');
    if (!ctx?.createRadialGradient) return null;
    ctx.save();
    ctx.translate(size, size);
    ctx.scale(2, 2);
    paint(ctx);
    ctx.restore();
    return (art = canvas);
  };
}

function light(
  ctx: CanvasRenderingContext2D,
  reach: number,
  stops: Array<[number, string]>
): void {
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, reach);
  for (const [at, color] of stops) g.addColorStop(at, color);
  ctx.fillStyle = g;
  ctx.fillRect(-reach, -reach, reach * 2, reach * 2);
}

/** What a pickup sits in: its own glow, and two rings of dashes. */
const aura = sprite(84, ctx => {
  light(ctx, 42, [
    [0, 'rgba(208, 176, 255, 0)'],
    [0.36, 'rgba(208, 176, 255, 0.06)'],
    [0.56, 'rgba(225, 130, 255, 0.34)'],
    [1, 'rgba(255, 90, 220, 0)'],
  ]);
  ctx.lineCap = 'round';
  for (const [r, dashes, color] of [
    [27, 6, INK.power],
    [35, 3, '#ff7ae0'],
  ] as const) {
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.6;
    for (let i = 0; i < dashes; i++) {
      const a = (i / dashes) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(0, 0, r, a, a + Math.PI / dashes);
      ctx.stroke();
    }
  }
});

/** The ship's own light, which no rock has. */
const shipGlow = sprite(96, ctx => {
  light(ctx, 48, [
    [0, 'rgba(70, 190, 255, 0.55)'],
    [0.45, 'rgba(50, 150, 255, 0.24)'],
    [1, 'rgba(40, 110, 255, 0)'],
  ]);
});

/** The ship is drawn a little larger than it ever was; what can hit it is not. */
const HULL = 1.22;

function drawDrop(beam: Beam, d: Drop): void {
  // the last three seconds blink, or shrink with flashes off
  if (d.life < 3 && offBeat(8, d.life)) return;
  const fading = d.life < 3 && !flashing() ? 0.55 + d.life * 0.15 : 1;
  const bob = fading * (1 + Math.sin(idleTime(d.t) * 5) * 0.08);
  beam.standing(d.x, d.y, upright => {
    upright.shape(hexagon(19), d.x, d.y, 0, INK.power, true, 1.7, bob);
    upright.text(POWERS[d.kind].letter, d.x, d.y, 20, INK.text);
  });
}

/** Blinking while nothing can touch it. */
const blinkedOut = (p: Ship, time: number) =>
  p.invulnerable > 0 && flashing() && Math.floor(time * 10) % 2 === 0;

function drawShip(beam: Beam, w: World, p: Ship, time: number): void {
  if (!p.alive) return;
  // With flashes off the ship stays put, inside a broken ring that says so.
  if (p.invulnerable > 0 && !flashing()) {
    for (let i = 0; i < 8; i++) {
      beam.ctx.beginPath();
      const a = (i / 8) * Math.PI * 2;
      beam.ctx.arc(p.x, p.y, SHIP.radius + 16, a, a + 0.35);
      beam.ink(INK.ship, 1.2, 0.8);
    }
  }
  if (!blinkedOut(p, time)) {
    beam.shape(SHIP_LINES, p.x, p.y, p.angle, INK.ship, true, 2, HULL);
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
      1.2,
      HULL
    );
  }
  if (p.thrusting) {
    const long = 18 + Math.random() * 14 + w.upgrades.burner * 4;
    for (const [wide, reach] of [
      [6, long],
      [3, long * 0.6],
    ]) {
      beam.shape(
        [
          [-8, -wide],
          [-reach, 0],
          [-8, wide],
        ],
        p.x,
        p.y,
        p.angle,
        INK.flame,
        false,
        2,
        HULL
      );
    }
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
        false,
        1.7,
        HULL
      );
    }
  }
  if (p.shield > 0 && (p.shield > 2 || !offBeat(8, p.shield))) {
    // Running out: it blinks, or closes in with flashes off.
    const reach = !flashing() && p.shield <= 2 ? 4 + p.shield * 4.5 : 13;
    beam.shape(
      hexagon(SHIP.radius + reach),
      p.x,
      p.y,
      idleTime(time),
      INK.crystal
    );
  }
  if (w.upgrades.deflector && p.deflectorClock <= 0) {
    for (let i = 0; i < 3; i++) {
      const a = idleTime(time) * 2 + (i / 3) * Math.PI * 2;
      beam.ctx.beginPath();
      beam.ctx.arc(p.x, p.y, SHIP.radius + 9, a, a + 0.7);
      beam.ink(INK.crystal, 1.2, 0.8);
    }
  }
}

/** Chevrons at the edge, a beat before something comes through it. */
function drawIncoming(beam: Beam, i: Incoming, time: number): void {
  if (offBeat(8, time)) return;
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
  const lines = SAUCER_LINES[i.what];
  beam.standing(edge + dir * 52, i.y, upright => {
    for (const run of lines) {
      upright.shape(run, edge + dir * 52, i.y, 0, color, false, 1.2, 0.8, 0.7);
    }
  });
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
  // each pickup's aura, laid on once a frame so it never builds up into a blob
  const halo = w.drops.length ? aura() : null;
  if (halo) {
    for (const d of w.drops) {
      if (d.life < 3 && offBeat(8, d.life)) continue;
      const reach = 42 * (1 + Math.sin(idleTime(d.t) * 5) * 0.08);
      ctx.save();
      ctx.translate(d.x, d.y);
      ctx.rotate(idleTime(d.t) * 1.4);
      ctx.drawImage(halo, -reach, -reach, reach * 2, reach * 2);
      ctx.restore();
    }
  }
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
  if (p.alive && !blinkedOut(p, time)) {
    const glow = getPlayerSettings().highContrast ? null : shipGlow();
    if (glow) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.drawImage(glow, p.x - 48, p.y - 48, 96, 96);
      ctx.globalCompositeOperation = 'source-over';
    }
    ctx.translate(p.x, p.y);
    ctx.rotate(p.angle);
    ctx.scale(HULL, HULL);
    ctx.beginPath();
    beam.trace(SHIP_LINES, true);
    ctx.strokeStyle = '#010806';
    ctx.lineWidth = 7;
    ctx.stroke();
    ctx.fillStyle = '#1f9fe0';
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.4;
    ctx.stroke();
  }
  ctx.restore();
}

/** High contrast: the ship ringed, what hurts cornered, what pays dashed. */
export function drawMarks(beam: Beam, w: World): void {
  const ctx = beam.ctx;
  if (w.ship.alive) mark(ctx, 'player', w.ship.x, w.ship.y, SHIP.radius + 14);
  for (const s of w.foeShots) mark(ctx, 'danger', s.x, s.y, 10);
  for (const m of w.mines) mark(ctx, 'danger', m.x, m.y, MINE.r * 1.35 + 5);
  for (const s of w.saucers) mark(ctx, 'danger', s.x, s.y, s.r + 8);
  for (const r of w.rocks) {
    if (r.birth <= 0) mark(ctx, 'danger', r.x, r.y, r.r + 4);
  }
  if (w.mothership) {
    const m = w.mothership;
    mark(ctx, 'danger', m.x, m.y, MOTHERSHIP.r + 6);
  }
  for (const d of w.drops) mark(ctx, 'pickup', d.x, d.y, 27);
}
