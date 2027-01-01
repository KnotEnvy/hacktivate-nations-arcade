// Geometry of a hole, as data. Coordinates are canvas pixels.

export interface Vec {
  x: number;
  y: number;
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Wall {
  a: Vec;
  b: Vec;
  /** Half thickness. */
  r: number;
  /** A low kerb an airborne ball can clear. */
  low?: boolean;
}

/** Ground that is not plain felt. */
export type Surface = 'water' | 'sand' | 'ice';

export interface Patch {
  kind: Surface;
  /** Polygon; water drawn as organic shapes still collides as this polygon. */
  poly: Vec[];
}

/** A slope that pushes the ball: the gravity vector it feels on it. */
export type Slope =
  | { kind: 'ramp'; rect: Rect; gx: number; gy: number }
  /** A round mound (push > 0) or a dished bowl (push < 0). */
  | { kind: 'mound'; x: number; y: number; r: number; push: number };

export interface Bumper {
  x: number;
  y: number;
  r: number;
  /** Adds speed on contact, as a pinball bumper does. */
  kick?: boolean;
}

/** A booster strip the ball jumps from, if it is rolling fast enough. */
export interface Jump {
  rect: Rect;
  /** Unit direction of travel that launches. */
  dx: number;
  dy: number;
  minSpeed: number;
}

/** A pipe: roll into one end, drop out of the other. */
export interface Tunnel {
  in: Vec;
  out: Vec;
  /** Exit direction in radians. */
  angle: number;
  minSpeed?: number;
  maxSpeed?: number;
}

export type Mechanism =
  /** Arms turning flat on the felt. */
  | {
      kind: 'paddle';
      x: number;
      y: number;
      length: number;
      arms: number;
      /** Radians per second; negative turns anticlockwise. */
      speed: number;
      phase?: number;
    }
  /** A block sliding to and fro between two points. */
  | {
      kind: 'slider';
      from: Vec;
      to: Vec;
      w: number;
      h: number;
      period: number;
      phase?: number;
      look: 'block' | 'gate' | 'crate' | 'gnome';
    }
  /** A doorway that opens and shuts on a rhythm (windmill sails, portcullis). */
  | {
      kind: 'door';
      a: Vec;
      b: Vec;
      period: number;
      /** Share of the period the doorway is open. */
      open: number;
      phase?: number;
      look: 'windmill' | 'portcullis' | 'drawbridge';
    }
  /** A weight swinging across the lane. */
  | {
      kind: 'pendulum';
      x: number;
      y: number;
      length: number;
      /** Centre of the swing in radians, and how far it travels each way. */
      angle: number;
      swing: number;
      period: number;
      r: number;
      phase?: number;
    }
  /** A disc that carries the ball round with it. */
  | { kind: 'turntable'; x: number; y: number; r: number; speed: number }
  /** A toy train running a loop of track. */
  | {
      kind: 'train';
      track: Vec[];
      cars: number;
      /** Pixels per second. */
      speed: number;
      phase?: number;
    };

export type ThemeId =
  | 'garden'
  | 'toybox'
  | 'pond'
  | 'desert'
  | 'arcade'
  | 'castle'
  | 'tulip'
  | 'night'
  | 'toytown';

export interface Hole {
  name: string;
  theme: ThemeId;
  par: number;
  /** Strokes or fewer for each medal; bronze is always one over par. */
  gold: number;
  silver: number;
  /** One short line about the hole, shown as it opens. */
  tip: string;
  /** The intro tag goes at the bottom, where it hides less of the hole. */
  bannerLow?: boolean;
  tee: Vec;
  cup: Vec;
  /** The felt, as one or more polygons. Edges become rails. */
  greens: Vec[][];
  walls?: Wall[];
  patches?: Patch[];
  /** Strips of dry felt laid over water. */
  bridges?: Rect[];
  slopes?: Slope[];
  bumpers?: Bumper[];
  jumps?: Jump[];
  tunnels?: Tunnel[];
  mechanisms?: Mechanism[];
}
