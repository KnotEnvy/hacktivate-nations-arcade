// Draws one posed fighter: thick limbs, an ink line round every part, parts
// painted back to front. The same routine makes silhouettes (the player's
// halo, dodge ghosts) by painting every part in one colour, a little fatter.

import type { BossId, KindId } from '../sim/types';
import type { Stance } from './animate';
import type { Palette } from './palettes';
import { CHEST, FL, FR, HEAD, HIP, HL, HR, WL, WR, type Pose } from './pose';
import { BODY, CX, CY, INK, SQUASH } from './view';

export interface Figure {
  kind: KindId;
  x: number;
  y: number;
  scale: number;
  palette: Palette;
  /** Set to paint the whole figure one colour. */
  silhouette: string | null;
  /** Extra line width for silhouettes. */
  grow: number;
  /** Trailing scarf or cape points in screen space, if the fighter has one. */
  trail: Float32Array | null;
  /** A champion's own headpiece. */
  crest?: BossId | null;
}

let ctx: CanvasRenderingContext2D;
let fig: Figure;
let cos = 1;
let sin = 0;
let unit = 1;
let lift = 0;
let px = 0;
let py = 0;

/** Projects a point of the fighter's frame into px, py. */
function at(f: number, r: number, z: number): void {
  const wy = sin * f + cos * r;
  px = CX + fig.x + (cos * f - sin * r) * unit;
  py = CY + (fig.y + wy * unit) * SQUASH - (z * unit + lift);
}

const paint = (color: string): string => fig.silhouette ?? color;

/** A thick rounded stroke from a to b with its ink edge. */
function limb(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  width: number,
  color: string
): void {
  const w = width * unit;
  ctx.beginPath();
  ctx.moveTo(ax, ay);
  ctx.lineTo(bx, by);
  if (fig.silhouette) {
    ctx.strokeStyle = fig.silhouette;
    ctx.lineWidth = w + 3 + fig.grow;
    ctx.stroke();
    return;
  }
  ctx.strokeStyle = INK;
  ctx.lineWidth = w + 3.6;
  ctx.stroke();
  ctx.strokeStyle = color;
  ctx.lineWidth = w;
  ctx.stroke();
}

function disc(x: number, y: number, r: number, color: string): void {
  ctx.beginPath();
  ctx.arc(
    x,
    y,
    r * unit + (fig.silhouette ? (fig.grow + 3) / 2 : 0),
    0,
    Math.PI * 2
  );
  ctx.fillStyle = paint(color);
  ctx.fill();
  if (!fig.silhouette) {
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.9;
    ctx.stroke();
  }
}

const pts: number[] = [];

/** Fills the projected local points given as flat f, r, z triples. */
function shape(color: string, ...local: number[]): void {
  pts.length = 0;
  for (let i = 0; i < local.length; i += 3) {
    at(local[i], local[i + 1], local[i + 2]);
    pts.push(px, py);
  }
  ctx.beginPath();
  ctx.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
  ctx.closePath();
  if (fig.silhouette) {
    ctx.strokeStyle = fig.silhouette;
    ctx.lineWidth = fig.grow + 3;
    ctx.stroke();
  } else {
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3.4;
    ctx.stroke();
  }
  ctx.fillStyle = paint(color);
  ctx.fill();
}

/** Two bones: where the elbow or knee goes between root and end. */
const joint = [0, 0, 0];
function bend(
  p: Pose,
  a: number[],
  end: number,
  length: number,
  df: number,
  dr: number,
  dz: number
): void {
  const ex = p[end];
  const ey = p[end + 1];
  const ez = p[end + 2];
  const d = Math.hypot(ex - a[0], ey - a[1], ez - a[2]);
  const h = Math.sqrt(Math.max(0, (length / 2) ** 2 - (d / 2) ** 2));
  const n = Math.hypot(df, dr, dz) || 1;
  joint[0] = (a[0] + ex) / 2 + (df / n) * h;
  joint[1] = (a[1] + ey) / 2 + (dr / n) * h;
  joint[2] = (a[2] + ez) / 2 + (dz / n) * h;
}

const root = [0, 0, 0];

function leg(p: Pose, side: 1 | -1): void {
  const foot = side === 1 ? FR : FL;
  const { palette } = fig;
  root[0] = p[HIP];
  root[1] = p[HIP + 1] + side * 5.5;
  root[2] = p[HIP + 2];
  bend(p, root, foot, 25, 1, side * 0.25, 0);
  at(root[0], root[1], root[2]);
  const hx = px;
  const hy = py;
  at(joint[0], joint[1], joint[2]);
  const kx = px;
  const ky = py;
  at(p[foot], p[foot + 1], p[foot + 2]);
  const bulk = fig.kind === 'brugg' ? 1.25 : fig.kind === 'sable' ? 0.85 : 1;
  const baggy = fig.kind === 'pell' ? 1.3 : bulk;
  limb(hx, hy, kx, ky, 9 * baggy, palette.pants);
  limb(kx, ky, px, py, 7.5 * bulk, palette.pants);
  const fx = px;
  const fy = py;
  at(p[foot] + 5, p[foot + 1], p[foot + 2] - 0.5);
  limb(fx, fy, px, py, 7 * bulk, INK);
}

const BULK: Record<KindId, number> = {
  vela: 1,
  brugg: 1.4,
  sable: 0.82,
  oryx: 0.95,
  juno: 1.1,
  pell: 1.06,
};

function weapon(p: Pose, side: 1 | -1, stance: Stance): void {
  const hand = side === 1 ? HR : HL;
  const dir = side === 1 ? WR : WL;
  const { palette, kind } = fig;
  const hf = p[hand];
  const hr = p[hand + 1];
  const hz = p[hand + 2];
  const n = Math.hypot(p[dir], p[dir + 1], p[dir + 2]) || 1;
  const df = p[dir] / n;
  const dr = p[dir + 1] / n;
  const dz = p[dir + 2] / n;
  // Across the blade, mostly level.
  const flat = Math.hypot(df, dr);
  const sf = flat < 0.05 ? 0 : -dr / flat;
  const sr = flat < 0.05 ? 1 : df / flat;
  const along = (d: number, s = 0, up = 0) =>
    [hf + df * d + sf * s, hr + dr * d + sr * s, hz + dz * d + up] as const;
  const line = (
    a: readonly [number, number, number],
    b: readonly [number, number, number],
    width: number,
    color: string
  ) => {
    at(a[0], a[1], a[2]);
    const x = px;
    const y = py;
    at(b[0], b[1], b[2]);
    limb(x, y, px, py, width, color);
  };

  if (kind === 'vela') {
    if (side === 1) {
      shape(
        palette.metal,
        ...along(5, -2.6),
        ...along(21, -3.4, 1),
        ...along(33, 1, 3),
        ...along(20, 2.6),
        ...along(5, 2.6)
      );
      line(along(4, -5.5), along(4, 5.5), 2.6, palette.trim);
      line(along(-3), along(4), 3, palette.wood);
    } else {
      at(hf + 3, hr, hz);
      const x = px;
      const y = py;
      disc(x, y, 10.5, palette.trim);
      disc(x, y, 7.5, palette.pants);
      disc(x, y, 2.8, palette.metal);
    }
  } else if (kind === 'brugg') {
    if (side !== 1) return;
    line(along(-9), along(27), 4.6, palette.wood);
    line(along(30, -9), along(30, 9), 15, palette.wood);
    line(along(30, -6.5), along(30, -5.5), 15.6, palette.metal);
    line(along(30, 5.5), along(30, 6.5), 15.6, palette.metal);
  } else if (kind === 'sable') {
    shape(
      palette.metal,
      ...along(3, -2.4),
      ...along(13, -3, 1),
      ...along(21, 1.5, 3.5),
      ...along(12, 2),
      ...along(3, 2.4)
    );
    line(along(-3), along(3), 3, palette.trim);
  } else if (kind === 'oryx') {
    if (side !== 1) return;
    line(along(-23), along(37), 3.4, palette.wood);
    shape(
      palette.metal,
      ...along(36, 0),
      ...along(41, -5),
      ...along(53, 0),
      ...along(41, 5)
    );
    line(along(34), along(30, -5, -6), 2.4, '#e0462f');
    line(along(34), along(31, 4, -8), 2.4, '#e0462f');
  } else if (kind === 'juno') {
    if (side !== 1) return;
    const reach = Math.max(17, stance.extend);
    at(hf, hr, hz);
    const x0 = px;
    const y0 = py;
    const end = along(reach);
    at(end[0], end[1], Math.max(8, end[2]));
    const x1 = px;
    const y1 = py;
    const sag = reach < 40 ? 7 : 3;
    const links = Math.max(3, Math.round(reach / 9));
    for (let i = 1; i < links; i++) {
      const k = i / links;
      disc(
        x0 + (x1 - x0) * k,
        y0 + (y1 - y0) * k + Math.sin(k * Math.PI) * sag,
        2.1,
        palette.metal
      );
    }
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      disc(
        x1 + Math.cos(a) * 8 * unit,
        y1 + Math.sin(a) * 8 * unit,
        2.2,
        palette.metal
      );
    }
    disc(x1, y1, 8, palette.wood);
    disc(x1, y1, 3.5, palette.metal);
  }
}

function arm(p: Pose, side: 1 | -1, stance: Stance): void {
  const hand = side === 1 ? HR : HL;
  const { palette, kind } = fig;
  const bulk = BULK[kind];
  root[0] = p[CHEST];
  root[1] = p[CHEST + 1] + side * 9.5 * bulk;
  root[2] = p[CHEST + 2] + 1.5;
  bend(p, root, hand, 25, -0.7, side, -0.35);
  at(root[0], root[1], root[2]);
  const ax = px;
  const ay = py;
  at(joint[0], joint[1], joint[2]);
  const ex = px;
  const ey = py;
  at(p[hand], p[hand + 1], p[hand + 2]);
  const hx = px;
  const hy = py;
  const bare = kind === 'brugg' || kind === 'pell' || kind === 'juno';
  limb(ax, ay, ex, ey, 7.2 * bulk, bare ? palette.skin : palette.cloth);
  limb(ex, ey, hx, hy, 6 * bulk, palette.skin);
  // Bracers and wraps.
  limb(
    ex + (hx - ex) * 0.35,
    ey + (hy - ey) * 0.35,
    ex + (hx - ex) * 0.75,
    ey + (hy - ey) * 0.75,
    6.6 * bulk,
    kind === 'pell' ? palette.cloth : palette.trim
  );
  disc(ax, ay, 5 * bulk, kind === 'brugg' ? palette.trim : palette.light);
  const weaponFirst = kind === 'brugg' || kind === 'oryx';
  if (weaponFirst) weapon(p, side, stance);
  if (kind === 'pell') {
    disc(hx, hy, 6.6, palette.cloth);
    disc(hx - 1.6 * unit, hy - 1.8 * unit, 2.6, palette.light);
  } else disc(hx, hy, 3.9 * bulk, palette.skin);
  if (!weaponFirst) weapon(p, side, stance);
}

function torso(p: Pose): void {
  const { palette, kind } = fig;
  const bulk = BULK[kind];
  at(p[HIP], p[HIP + 1], p[HIP + 2]);
  const hx = px;
  const hy = py;
  at(p[CHEST], p[CHEST + 1], p[CHEST + 2]);
  const cx = px;
  const cy = py;
  limb(
    hx,
    hy,
    cx,
    cy,
    17 * bulk,
    kind === 'pell' ? palette.skin : palette.cloth
  );
  at(p[CHEST], p[CHEST + 1] - 7 * bulk, p[CHEST + 2] + 1);
  const lx = px;
  const ly = py;
  at(p[CHEST], p[CHEST + 1] + 7 * bulk, p[CHEST + 2] + 1);
  limb(
    lx,
    ly,
    px,
    py,
    11 * bulk,
    kind === 'pell' ? palette.skin : palette.cloth
  );
  if (fig.silhouette) return;
  // Light from the upper left.
  ctx.beginPath();
  ctx.moveTo(hx - 4 * unit, hy - 4 * unit);
  ctx.lineTo(cx - 4.5 * unit, cy - 2 * unit);
  ctx.strokeStyle = kind === 'pell' ? '#ffffff44' : palette.light;
  ctx.lineWidth = 4.5 * unit;
  ctx.stroke();
  const hf = p[HIP];
  const hr = p[HIP + 1];
  const hz = p[HIP + 2];
  const wide = 8.5 * bulk;
  // Skirt flaps and belt.
  if (kind === 'vela' || kind === 'oryx') {
    shape(
      kind === 'vela' ? palette.trim : palette.cloth,
      ...[hf + 3, hr - wide, hz + 2],
      ...[hf + 3, hr + wide, hz + 2],
      ...[hf + 6, hr + wide - 1, hz - (kind === 'oryx' ? 13 : 9)],
      ...[hf + 7, hr, hz - (kind === 'oryx' ? 10 : 12)],
      ...[hf + 6, hr - wide + 1, hz - (kind === 'oryx' ? 13 : 9)]
    );
  }
  if (kind === 'brugg' || kind === 'juno') {
    shape(
      kind === 'juno' ? palette.wood : palette.trim,
      ...[hf + 8, hr - 7, hz + 8],
      ...[hf + 8, hr + 7, hz + 8],
      ...[hf + 9, hr + 8, hz - 11],
      ...[hf + 9, hr - 8, hz - 11]
    );
  }
  at(hf, hr - wide, hz + 1);
  const bx = px;
  const by = py;
  at(hf, hr + wide, hz + 1);
  limb(bx, by, px, py, 4.6, kind === 'vela' ? palette.pants : palette.trim);
  if (sin > -0.25 && kind !== 'brugg' && kind !== 'juno') {
    // A sash across the chest, seen from the front.
    at(p[CHEST] + 8, p[CHEST + 1] - 7, p[CHEST + 2] + 3);
    const x = px;
    const y = py;
    at(hf + 8, hr + 6, hz + 3);
    limb(x, y, px, py, 3.2, palette.trim);
  }
}

/** Solenne's sun, standing behind the head. */
function halo(f: number, r: number, z: number): void {
  at(f - 4, r, z + 8);
  const x = px;
  const y = py;
  const grow = fig.silhouette ? fig.grow / 2 : 0;
  ctx.beginPath();
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    const radius = (i % 2 ? 15 : 25) * unit + grow;
    ctx.lineTo(x + Math.cos(a) * radius, y + Math.sin(a) * radius);
  }
  ctx.closePath();
  ctx.fillStyle = paint('#ff7f6e');
  if (!fig.silhouette) {
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3;
    ctx.stroke();
  }
  ctx.fill();
  disc(x, y, 12, '#fff4d8');
}

function antlers(f: number, r: number, z: number): void {
  for (const s of [-1, 1]) {
    at(f, r + s * 7, z + 8);
    const ax = px;
    const ay = py;
    at(f - 3, r + s * 22, z + 19);
    const bx = px;
    const by = py;
    at(f - 2, r + s * 24, z + 34);
    const cx = px;
    const cy = py;
    at(f + 7, r + s * 27, z + 27);
    const dx = px;
    const dy = py;
    at(f - 4, r + s * 12, z + 30);
    limb(ax, ay, bx, by, 6.5, fig.palette.trim);
    limb(bx, by, px, py, 4, fig.palette.trim);
    limb(bx, by, cx, cy, 4.5, fig.palette.trim);
    limb(bx, by, dx, dy, 3.5, fig.palette.trim);
  }
}

/** Panes of glass that circle the Mirage's head. */
function shards(f: number, r: number, z: number): void {
  for (const [side, high, size] of [
    [-19, 14, 7],
    [0, 27, 10],
    [19, 14, 7],
  ]) {
    at(f - 3, r + side, z + high);
    const x = px;
    const y = py;
    const s = size * unit + (fig.silhouette ? fig.grow / 2 : 0);
    ctx.beginPath();
    ctx.moveTo(x, y - s);
    ctx.lineTo(x + s * 0.5, y);
    ctx.lineTo(x, y + s);
    ctx.lineTo(x - s * 0.5, y);
    ctx.closePath();
    ctx.fillStyle = paint(fig.palette.metal);
    if (!fig.silhouette) {
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.4;
      ctx.stroke();
    }
    ctx.fill();
  }
}

function head(p: Pose, lying: boolean): void {
  const { palette, kind, crest } = fig;
  const f = p[HEAD];
  const r = p[HEAD + 1];
  const z = p[HEAD + 2];
  if (crest === 'sunqueen') halo(f, r, z);
  else if (crest === 'ironstag') antlers(f, r, z);
  else if (crest === 'mirage') shards(f, r, z);
  at(f, r, z);
  const x = px;
  const y = py;
  const facing = sin > -0.35 && !lying;
  const eyes = () => {
    if (!facing || fig.silhouette) return;
    ctx.fillStyle = INK;
    for (const side of [-3.4, 3.4]) {
      at(f + 8, r + side, z - 0.5);
      // Skip an eye that has turned past the edge of the head.
      if (Math.abs(px - x) > 8.5 * unit) continue;
      ctx.fillRect(px - 1.3 * unit, py - 1.6 * unit, 2.6 * unit, 3.2 * unit);
    }
  };

  if (kind === 'brugg') {
    disc(x, y, 11, palette.wood);
    for (const s of [-1, 1]) {
      at(f, r + s * 9, z + 4);
      const ax = px;
      const ay = py;
      at(f + 1, r + s * 19, z + 8);
      const bx = px;
      const by = py;
      at(f + 6, r + s * 18, z + 20);
      limb(ax, ay, bx, by, 5.5, palette.trim);
      limb(bx, by, px, py, 3.6, palette.trim);
    }
    if (facing) {
      at(f + 6, r, z - 1);
      disc(px, py, 6.6, palette.skin);
      eyes();
      shape(
        palette.hair,
        ...[f + 9, r - 7, z - 2],
        ...[f + 9, r + 7, z - 2],
        ...[f + 10, r + 4, z - 14],
        ...[f + 10, r, z - 18],
        ...[f + 10, r - 4, z - 14]
      );
    }
    return;
  }
  if (kind === 'sable') {
    for (const s of [-1, 1]) {
      shape(
        palette.cloth,
        ...[f - 1, r + s * 2, z + 7],
        ...[f - 3, r + s * 12, z + 21],
        ...[f, r + s * 10, z + 2]
      );
    }
    shape(
      palette.cloth,
      ...[f - 3, r - 6, z + 6],
      ...[f - 19, r, z + 3],
      ...[f - 3, r + 6, z - 4]
    );
    disc(x, y, 9.6, palette.cloth);
    if (facing) {
      at(f + 4.5, r, z - 1);
      disc(px, py, 6.2, palette.skin);
      eyes();
      shape(
        palette.trim,
        ...[f + 9, r - 7, z - 3],
        ...[f + 9, r + 7, z - 3],
        ...[f + 9, r, z - 10]
      );
    }
    return;
  }

  disc(x, y, 9.4, palette.skin);
  if (kind === 'juno') {
    at(f - 7, r, z + 6);
    disc(px, py, 7, palette.hair);
    at(f - 1, r, z + 5);
    disc(px, py, 8.6, palette.hair);
    eyes();
    for (const s of [-4.2, 4.2]) {
      at(f + 7.5, r + s, z + 5);
      disc(px, py, 3.6, palette.metal);
      disc(px, py, 1.8, '#3c6f78');
    }
  } else if (kind === 'pell') {
    at(f - 2, r, z + 12);
    disc(px, py, 5.4, palette.hair);
    at(f - 2.5, r, z + 5);
    disc(px, py, 8.2, palette.hair);
    eyes();
    at(f + 7, r - 7, z + 3.5);
    const ax = px;
    const ay = py;
    at(f + 7, r + 7, z + 3.5);
    limb(ax, ay, px, py, 3, palette.cloth);
  } else if (crest === 'sunqueen') {
    eyes();
    at(f - 4, r, z + 7);
    disc(px, py, 7.5, palette.hair);
  } else if (kind === 'oryx') {
    eyes();
    if (!fig.silhouette) {
      ctx.fillStyle = palette.hair;
      ctx.fillRect(x - 7 * unit, y - 7 * unit, 14 * unit, 4 * unit);
    }
    // The wide conical hat.
    at(f, r, z + 5);
    const hx = px;
    const hy = py;
    const rx = 19 * unit + (fig.silhouette ? fig.grow / 2 : 0);
    ctx.beginPath();
    ctx.moveTo(hx - rx, hy);
    ctx.quadraticCurveTo(hx, hy + rx * 0.62, hx + rx, hy);
    ctx.lineTo(hx, hy - 13 * unit);
    ctx.closePath();
    if (!fig.silhouette) {
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3.4;
      ctx.stroke();
    }
    ctx.fillStyle = paint('#e3c27d');
    ctx.fill();
    if (!fig.silhouette) {
      ctx.beginPath();
      ctx.moveTo(hx - rx * 0.55, hy - 5.2 * unit);
      ctx.quadraticCurveTo(hx, hy + rx * 0.2, hx + rx * 0.55, hy - 5.2 * unit);
      ctx.strokeStyle = palette.cloth;
      ctx.lineWidth = 3 * unit;
      ctx.stroke();
    }
  } else {
    // Vela: open helm and a swept crest.
    ctx.beginPath();
    ctx.arc(x, y - 1.5 * unit, 10 * unit, Math.PI * 0.98, Math.PI * 2.02);
    ctx.closePath();
    ctx.fillStyle = paint(palette.metal);
    ctx.fill();
    if (!fig.silhouette) {
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.9;
      ctx.stroke();
    }
    eyes();
    if (facing) {
      at(f + 9, r, z + 6);
      const ax = px;
      const ay = py;
      at(f + 9, r, z - 2);
      limb(ax, ay, px, py, 2.4, palette.metal);
    }
    shape(
      palette.cloth,
      ...[f + 8, r, z + 8],
      ...[f + 2, r, z + 19],
      ...[f - 10, r, z + 18],
      ...[f - 18, r, z + 6],
      ...[f - 10, r, z + 11],
      ...[f - 3, r, z + 10]
    );
  }
}

function trail(): void {
  const t = fig.trail;
  if (!t) return;
  const { palette, kind } = fig;
  const n = t.length / 2;
  const widest = kind === 'vela' ? 17 : kind === 'oryx' ? 9 : 7;
  for (let i = 1; i < n; i++) {
    const k = i / (n - 1);
    const w =
      kind === 'vela' ? widest * (0.75 + k * 0.35) : widest * (1 - k * 0.55);
    limb(
      t[(i - 1) * 2],
      t[(i - 1) * 2 + 1],
      t[i * 2],
      t[i * 2 + 1],
      w,
      kind === 'sable' ? palette.light : palette.cloth
    );
  }
}

interface Part {
  depth: number;
  id: number;
}
const parts: Part[] = Array.from({ length: 7 }, (_, id) => ({ depth: 0, id }));
const order: Part[] = [...parts];

export function drawFigure(
  context: CanvasRenderingContext2D,
  figure: Figure,
  p: Pose,
  stance: Stance
): void {
  ctx = context;
  fig = figure;
  cos = Math.cos(stance.face);
  sin = Math.sin(stance.face);
  unit = BODY * figure.scale;
  lift = stance.lift * figure.scale;

  const depth = (f: number, r: number) => sin * f + cos * r;
  parts[0].depth = depth(p[FR] * 0.5, 5.5);
  parts[1].depth = depth(p[FL] * 0.5, -5.5);
  parts[2].depth = depth(p[CHEST] * 0.3, 0) + 0.5;
  parts[3].depth = depth(p[HR] * 0.8, p[HR + 1] * 0.8);
  parts[4].depth = depth(p[HL] * 0.8, p[HL + 1] * 0.8);
  parts[5].depth = depth(p[CHEST] * 0.3, 0) + 2.5;
  parts[6].depth = depth(-10, 0);
  // Legs always sit behind the body they carry.
  parts[0].depth = Math.min(parts[0].depth, parts[2].depth - 0.2);
  parts[1].depth = Math.min(parts[1].depth, parts[2].depth - 0.2);

  for (let i = 0; i < parts.length; i++) order[i] = parts[i];
  for (let i = 1; i < order.length; i++) {
    const item = order[i];
    let j = i - 1;
    while (j >= 0 && order[j].depth > item.depth) {
      order[j + 1] = order[j];
      j--;
    }
    order[j + 1] = item;
  }

  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const part of order) {
    switch (part.id) {
      case 0:
        leg(p, 1);
        break;
      case 1:
        leg(p, -1);
        break;
      case 2:
        torso(p);
        break;
      case 3:
        arm(p, 1, stance);
        break;
      case 4:
        arm(p, -1, stance);
        break;
      case 5:
        head(p, stance.lying);
        break;
      default:
        trail();
    }
  }
}
