// A pose is nine vectors in the fighter's own frame: forward, right, up.
// Stored flat so blending allocates nothing.

export const HIP = 0;
export const CHEST = 3;
export const HEAD = 6;
export const HR = 9;
export const HL = 12;
export const FR = 15;
export const FL = 18;
/** Direction the right-hand weapon points. */
export const WR = 21;
export const WL = 24;
export const SIZE = 27;

export type Pose = Float32Array;
type V = [number, number, number];

export interface PoseSpec {
  hip?: V;
  chest?: V;
  head?: V;
  hr?: V;
  hl?: V;
  fr?: V;
  fl?: V;
  wr?: V;
  wl?: V;
}

const OFFSETS: Array<[keyof PoseSpec, number]> = [
  ['hip', HIP],
  ['chest', CHEST],
  ['head', HEAD],
  ['hr', HR],
  ['hl', HL],
  ['fr', FR],
  ['fl', FL],
  ['wr', WR],
  ['wl', WL],
];

export function pose(spec: PoseSpec, base?: Pose): Pose {
  const out = base ? Float32Array.from(base) : new Float32Array(SIZE);
  for (const [key, at] of OFFSETS) {
    const v = spec[key];
    if (v) out.set(v, at);
  }
  return out;
}

export function copyPose(out: Pose, from: Pose): Pose {
  out.set(from);
  return out;
}

export function blend(out: Pose, a: Pose, b: Pose, t: number): Pose {
  for (let i = 0; i < SIZE; i++) out[i] = a[i] + (b[i] - a[i]) * t;
  return out;
}

/** Turns the whole body about its own side-to-side axis (a roll). */
export function tumble(p: Pose, angle: number, pivot: number): void {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  for (let i = 0; i < SIZE; i += 3) {
    const vector = i >= WR;
    const f = p[i];
    const z = p[i + 2] - (vector ? 0 : pivot);
    p[i] = f * c + z * s;
    p[i + 2] = -f * s + z * c + (vector ? 0 : pivot);
  }
}
