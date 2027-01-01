// ===== src/games/tapdodge/entities/Obstacle.ts =====
//
// Five hazards, five silhouettes that never change between zones, so a rule
// learned on the Cloud Deck still holds in the Stormwall:
//
//   crate    a square, X-braced box                     blocks its lane
//   spike    a triangle hazard bolted to a plate        blocks its lane
//   wall     a barrier segment, hazard stripes, lit top blocks its lane
//   drifter  a rounded drone with a scanning eye; it    blocks its lane
//            patrols INSIDE its lane and never leaves it
//   laser    a barrier across the whole road: HIGH an   duck under / jump
//            open frame on tall posts, LOW a spiked     over
//            fence, each tagged with the move
//
// Hazards are solid bodies in one hot-pink signal colour, lit from the upper
// left, each standing on its own shadow. None of them glows. The game's
// collision pass reads and writes the bookkeeping fields below.

import { blink, idleTime, markBox } from '@/games/shared/fx/comfort';
import { roundRectPath, sansFont } from '@/games/shared/hud/canvasUi';
import { chevronPair, platePath } from '../systems/icons';
import { HAZARD } from '../systems/palette';
import { HAZARD_SIZE, HazardKind, LaserBand } from '../systems/PatternSpawner';
import { LANE_W, ROAD_W, ROAD_X, Rect, laneCenter } from '../systems/layout';

/** A pass this close (hitbox edge to hitbox edge) is a near miss. */
export const NEAR_MISS_PX = 14;

export class Obstacle {
  readonly kind: HazardKind;
  readonly lane: number;
  readonly rowId: number;
  readonly band: LaserBand | null;
  readonly w: number;
  readonly h: number;
  x: number;
  y: number;

  // Collision bookkeeping, owned by the game's pass.
  /** Nearest hitbox gap to the ship seen so far, px. */
  closest = Infinity;
  /** Overlapped the ship at any point (hit, absorbed, or ghosted). */
  touched = false;
  /** Its back edge has gone below the ship. */
  passed = false;
  /** Already paid as a near miss: a pass pays once. */
  nearMissed = false;
  /** Laser only: the ship held the right dodge while the beam crossed. */
  dodged = false;
  destroyed = false;
  /** Near-miss edge flash, seconds left. */
  flash = 0;
  flashSide: 'left' | 'right' | 'top' | 'bottom' = 'bottom';

  private readonly baseX: number;
  private readonly amp: number;
  private patrol: number;
  private scan: number;

  constructor(
    kind: HazardKind,
    lane: number,
    rowId: number,
    bottomY: number,
    band: LaserBand | null = null,
    phase = 0
  ) {
    const size = HAZARD_SIZE[kind];
    this.kind = kind;
    this.lane = lane;
    this.rowId = rowId;
    this.band = kind === 'laser' ? (band ?? 'high') : null;
    this.w = size.w;
    this.h = size.h;
    this.x = kind === 'laser' ? ROAD_X : laneCenter(lane) - size.w / 2;
    this.y = bottomY - size.h;
    this.baseX = this.x;
    // A drifter's whole patrol fits inside its lane with 6px to spare.
    this.amp = kind === 'drifter' ? (LANE_W - size.w) / 2 - 6 : 0;
    this.patrol = phase;
    this.scan = phase * 1.7;
    if (kind === 'drifter') this.x = this.baseX + Math.sin(phase) * this.amp;
  }

  update(dy: number, dt: number): void {
    this.y += dy;
    if (this.kind === 'drifter') {
      this.patrol += dt * 2.4;
      this.x = this.baseX + Math.sin(this.patrol) * this.amp;
    }
    this.scan += dt * 3.2;
    if (this.flash > 0) this.flash = Math.max(0, this.flash - dt);
  }

  isDestructible(): boolean {
    return (
      this.kind === 'crate' || this.kind === 'spike' || this.kind === 'drifter'
    );
  }

  hitbox(): Rect {
    switch (this.kind) {
      case 'crate':
        return { x: this.x + 4, y: this.y + 4, w: this.w - 8, h: this.h - 8 };
      case 'spike':
        return { x: this.x + 8, y: this.y + 4, w: this.w - 16, h: this.h - 8 };
      case 'wall':
        return { x: this.x, y: this.y + 2, w: this.w, h: this.h - 4 };
      case 'drifter':
        return { x: this.x + 4, y: this.y + 4, w: this.w - 8, h: this.h - 8 };
      case 'laser':
        return { x: ROAD_X, y: this.y + 2, w: ROAD_W, h: this.h - 4 };
    }
  }

  // ------------------------------------------------------------ render

  /**
   * `compact`: a phone screen, where the beam's HIGH/LOW must be bigger.
   * `inside`: a road with no shoulders, so the tags sit on the beam's ends.
   */
  render(ctx: CanvasRenderingContext2D, compact = false, inside = false): void {
    if (this.destroyed) return;
    ctx.save();
    if (!this.stamp(ctx, compact, inside)) this.paint(ctx, compact, inside);
    ctx.restore();
    if (this.flash > 0) this.renderFlash(ctx);
    const box = this.hitbox();
    markBox(ctx, 'danger', box.x, box.y, box.w, box.h);
  }

  private paint(
    ctx: CanvasRenderingContext2D,
    compact: boolean,
    inside: boolean
  ): void {
    switch (this.kind) {
      case 'crate':
        this.renderCrate(ctx);
        break;
      case 'spike':
        this.renderSpike(ctx);
        break;
      case 'wall':
        this.renderWall(ctx);
        break;
      case 'drifter':
        this.renderDrifter(ctx);
        break;
      case 'laser':
        this.renderLaser(ctx, compact, inside);
        break;
    }
  }

  /**
   * Hazards that never change are painted once, at the screen's own
   * resolution, and stamped whole device pixels at a time. Returns false
   * where that cannot be done (the drifter moves; a test canvas has no real
   * transform), and the caller paints the hazard directly.
   */
  private stamp(
    ctx: CanvasRenderingContext2D,
    compact: boolean,
    inside: boolean
  ): boolean {
    if (this.kind === 'drifter') return false;
    const real = realMatrix(ctx);
    if (!real) return false;
    const box = this.artBox();
    const scale = Math.round(real.s * 1000) / 1000;
    const key = `${this.kind}|${this.band ?? ''}|${compact ? 1 : 0}|${inside ? 1 : 0}|${scale}`;
    let art = STAMPS.get(key);
    if (art === undefined) {
      if (STAMPS.size >= 32) STAMPS.clear();
      art = this.paintStamp(box, scale, compact, inside);
      STAMPS.set(key, art);
    }
    if (!art) return false;
    const dx = (Math.round(real.s * box.x + real.e) - real.e) / real.s;
    const dy = (Math.round(real.s * box.y + real.f) - real.f) / real.s;
    ctx.drawImage(art, dx, dy, art.width / real.s, art.height / real.s);
    return true;
  }

  /** Everything the hazard draws, shadow and tags included, in road units. */
  private artBox(): Rect {
    if (this.kind !== 'laser') {
      return { x: this.x - 2, y: this.y - 2, w: this.w + 14, h: this.h + 14 };
    }
    const cy = this.y + this.h / 2;
    return { x: ROAD_X - 98, y: cy - 58, w: ROAD_W + 196, h: 120 };
  }

  private paintStamp(
    box: Rect,
    scale: number,
    compact: boolean,
    inside: boolean
  ): HTMLCanvasElement | null {
    if (typeof document === 'undefined') return null;
    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil(box.w * scale);
    canvas.height = Math.ceil(box.h * scale);
    const art = canvas.getContext('2d');
    if (!art) return null;
    art.scale(scale, scale);
    art.translate(-box.x, -box.y);
    this.paint(art, compact, inside);
    return canvas;
  }

  // Every hazard is a solid thing standing on the road, seen from above and
  // a little behind: a lit top, the face it shows the ship, and the shadow it
  // lays on the surface. The drawing stays inside the hazard's own box, so
  // what looks solid is what is solid.

  private renderCrate(ctx: CanvasRenderingContext2D): void {
    const { x, y, w, h } = this;
    const face = 13;
    const top = h - face;
    shadow(ctx, x + 4, y + 7, w, h, 4);

    // The face toward the ship: dark, with one lit bar.
    ctx.fillStyle = HAZARD.body;
    ctx.fillRect(x, y + top, w, face);
    ctx.fillStyle = HAZARD.signalDeep;
    ctx.fillRect(x, y + top, w, 2);
    ctx.fillStyle = HAZARD.signal;
    ctx.fillRect(x + 9, y + top + 5, w - 18, 4);
    ctx.fillStyle = HAZARD.hot;
    ctx.fillRect(x + 9, y + top + 5, w - 18, 1);

    // The lid: a braced plate, lit from the upper left.
    const lid = ctx.createLinearGradient(x, y, x + w, y + top);
    lid.addColorStop(0, HAZARD.plateLight);
    lid.addColorStop(1, HAZARD.plate);
    ctx.fillStyle = lid;
    ctx.fillRect(x, y, w, top);
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, w, top);
    ctx.clip();
    for (const [width, color] of [
      [8, HAZARD.signalDeep],
      [5, HAZARD.signal],
      [1.5, HAZARD.hot],
    ] as const) {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.moveTo(x + 4, y + 4);
      ctx.lineTo(x + w - 4, y + top - 4);
      ctx.moveTo(x + w - 4, y + 4);
      ctx.lineTo(x + 4, y + top - 4);
      ctx.stroke();
    }
    ctx.restore();
    ctx.strokeStyle = HAZARD.signal;
    ctx.lineWidth = 4;
    ctx.strokeRect(x + 2, y + 2, w - 4, top - 4);
    // The two edges that catch the light.
    ctx.fillStyle = HAZARD.hot;
    ctx.fillRect(x, y, w, 2);
    ctx.fillRect(x, y, 2, top);
    ctx.fillStyle = HAZARD.plate;
    for (const [bx, by] of [
      [x + 5, y + 5],
      [x + w - 9, y + 5],
      [x + 5, y + top - 9],
      [x + w - 9, y + top - 9],
    ]) {
      ctx.fillRect(bx, by, 4, 4);
    }
  }

  private renderSpike(ctx: CanvasRenderingContext2D): void {
    const { x, y, w, h } = this;
    shadow(ctx, x + 6, y + 8, w - 4, h - 4, 8);
    // The plate it is bolted to.
    roundRectPath(ctx, x + 2, y + 2, w - 4, h - 4, 7);
    const plate = ctx.createLinearGradient(x, y, x, y + h);
    plate.addColorStop(0, HAZARD.steelLight);
    plate.addColorStop(1, HAZARD.steel);
    ctx.fillStyle = plate;
    ctx.fill();
    ctx.strokeStyle = HAZARD.signalDeep;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = HAZARD.steelLight;
    for (const [bx, by] of [
      [x + 8, y + 8],
      [x + w - 11, y + 8],
      [x + 8, y + h - 11],
      [x + w - 11, y + h - 11],
    ]) {
      ctx.fillRect(bx, by, 3, 3);
    }
    // The point faces the ship: whatever comes down the road comes at you.
    // Three facets meet at a ridge, so it stands up off its plate.
    const ax = x + 9;
    const bx = x + w - 9;
    const ay = y + 10;
    const cx = x + w / 2;
    const cy = y + h - 6;
    const py = y + 25;
    const facet = (
      x1: number,
      y1: number,
      x2: number,
      y2: number,
      color: string
    ) => {
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.lineTo(cx, py);
      ctx.closePath();
      ctx.fillStyle = color;
      ctx.fill();
    };
    facet(ax, ay, bx, ay, HAZARD.signalSoft);
    facet(ax, ay, cx, cy, HAZARD.signal);
    facet(bx, ay, cx, cy, HAZARD.signalDeep);
    ctx.strokeStyle = HAZARD.hot;
    ctx.lineWidth = 1.5;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(cx, py);
    ctx.lineTo(cx, cy);
    ctx.moveTo(ax, ay);
    ctx.lineTo(bx, ay);
    ctx.stroke();
  }

  private renderWall(ctx: CanvasRenderingContext2D): void {
    const { x, y, w, h } = this;
    const cap = 9;
    shadow(ctx, x + 4, y + 6, w, h, 2);
    // The face: hazard stripes.
    ctx.fillStyle = HAZARD.body;
    ctx.fillRect(x, y + cap, w, h - cap);
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y + cap, w, h - cap - 2);
    ctx.clip();
    ctx.fillStyle = HAZARD.signal;
    const run = h - cap;
    for (let sx = x - run; sx < x + w; sx += 18) {
      ctx.beginPath();
      ctx.moveTo(sx, y + h);
      ctx.lineTo(sx + 9, y + h);
      ctx.lineTo(sx + 9 + run, y + cap);
      ctx.lineTo(sx + run, y + cap);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
    // The lit top of the barrier, and a hard line at its foot.
    const lit = ctx.createLinearGradient(0, y, 0, y + cap);
    lit.addColorStop(0, HAZARD.hot);
    lit.addColorStop(1, HAZARD.signalSoft);
    ctx.fillStyle = lit;
    ctx.fillRect(x, y, w, cap);
    ctx.fillStyle = HAZARD.signalDeep;
    ctx.fillRect(x, y + cap, w, 1.5);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
    ctx.fillRect(x, y + h - 2, w, 2);
    // A post at each end.
    for (const px of [x, x + w - 7]) {
      ctx.fillStyle = HAZARD.steel;
      ctx.fillRect(px, y + cap, 7, h - cap);
      ctx.fillStyle = HAZARD.steelLight;
      ctx.fillRect(px, y, 7, cap);
    }
  }

  private renderDrifter(ctx: CanvasRenderingContext2D): void {
    const cx = this.x + this.w / 2;
    const cy = this.y + this.h / 2;
    // It hovers: the shadow is well clear of it.
    ctx.fillStyle = 'rgba(0, 0, 0, 0.34)';
    ctx.beginPath();
    ctx.ellipse(cx + 5, cy + 15, 22, 9, 0, 0, Math.PI * 2);
    ctx.fill();
    // Arms out to four rotors, each a disc of blur with a blade that turns.
    ctx.strokeStyle = HAZARD.steelLight;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx - 20, cy - 13);
    ctx.lineTo(cx + 20, cy + 13);
    ctx.moveTo(cx + 20, cy - 13);
    ctx.lineTo(cx - 20, cy + 13);
    ctx.stroke();
    for (const [rx, ry] of [
      [-20, -13],
      [20, -13],
      [-20, 13],
      [20, 13],
    ]) {
      ctx.fillStyle = 'rgba(150, 170, 215, 0.22)';
      ctx.beginPath();
      ctx.arc(cx + rx, cy + ry, 6.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = HAZARD.steelLight;
      ctx.lineWidth = 1.5;
      ctx.stroke();
      const a = idleTime(this.scan) * 5 + rx;
      ctx.strokeStyle = '#c9d4f0';
      ctx.beginPath();
      ctx.moveTo(cx + rx - Math.cos(a) * 5, cy + ry - Math.sin(a) * 5);
      ctx.lineTo(cx + rx + Math.cos(a) * 5, cy + ry + Math.sin(a) * 5);
      ctx.stroke();
    }
    // The hull: lit above, dark below, ringed in the signal colour.
    roundRectPath(ctx, cx - 19, cy - 12, 38, 24, 11);
    const hull = ctx.createLinearGradient(0, cy - 12, 0, cy + 12);
    hull.addColorStop(0, '#59638a');
    hull.addColorStop(0.5, HAZARD.steelLight);
    hull.addColorStop(1, HAZARD.body);
    ctx.fillStyle = hull;
    ctx.fill();
    ctx.strokeStyle = HAZARD.signal;
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
    ctx.fillRect(cx - 11, cy - 9.5, 22, 1.5);
    // The eye slot, and the eye sweeping across it.
    roundRectPath(ctx, cx - 13, cy - 3.5, 26, 7, 3.5);
    ctx.fillStyle = '#07060c';
    ctx.fill();
    const ex = cx + Math.sin(idleTime(this.scan)) * 9;
    ctx.fillStyle = HAZARD.signal;
    ctx.beginPath();
    ctx.arc(ex, cy, 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = HAZARD.hot;
    ctx.beginPath();
    ctx.arc(ex - 0.6, cy - 0.6, 1.3, 0, Math.PI * 2);
    ctx.fill();
  }

  // The two beams differ by shape, not colour: LOW is a solid spiked fence
  // standing on the road, HIGH an open frame held up with air underneath.
  private renderLaser(
    ctx: CanvasRenderingContext2D,
    compact: boolean,
    inside: boolean
  ): void {
    const high = this.band === 'high';
    const cy = this.y + this.h / 2;
    const x0 = ROAD_X;
    const x1 = ROAD_X + ROAD_W;

    if (high) this.renderGate(ctx, cy, x0, x1);
    else this.renderFence(ctx, cy, x0, x1);

    // The tell: a chevron pair in every lane, pointing the way to go.
    ctx.strokeStyle = HAZARD.signal;
    const dir = high ? 'down' : 'up';
    const ty = high ? cy + 36 : cy - 28;
    for (let lane = 0; lane < 5; lane++) {
      chevronPair(ctx, laneCenter(lane), ty, 14, dir, 2.5);
    }

    // The band marker on both shoulders, naming the move. LOW is a filled
    // plate at road level, HIGH an outlined one raised above its beam.
    const pw = inside ? 94 : compact ? 82 : 56;
    const ph = inside ? 56 : compact ? 48 : 32;
    // Inside the road a LOW tag sits below its beam, clear of the chevrons.
    const py = high ? cy - ph + 4 : inside ? cy - 6 : cy - ph / 2;
    const at = inside
      ? [x0 + 2, x1 - pw - 2]
      : compact
        ? [x0 - 91, x1 + 9]
        : [x0 - 66, x1 + 10];
    for (const tx of at) {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.4)';
      ctx.fillRect(tx + 3, py + (high ? 9 : 4), pw, ph);
      platePath(ctx, tx, py, pw, ph, 5);
      ctx.fillStyle = high ? HAZARD.body : HAZARD.signal;
      ctx.fill();
      ctx.strokeStyle = HAZARD.signal;
      ctx.lineWidth = high ? 2 : 1.5;
      ctx.stroke();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = high ? HAZARD.signalSoft : HAZARD.body;
      ctx.font = sansFont(inside ? 23 : compact ? 16 : 10, 800);
      ctx.fillText(high ? 'HIGH' : 'LOW', tx + pw / 2, py + ph * 0.28);
      ctx.fillStyle = high ? '#ffffff' : HAZARD.body;
      ctx.font = sansFont(inside ? 28 : compact ? 22 : 14, 800);
      ctx.fillText(high ? 'DUCK' : 'JUMP', tx + pw / 2, py + ph * 0.7);
    }
  }

  private renderFence(
    ctx: CanvasRenderingContext2D,
    cy: number,
    x0: number,
    x1: number
  ): void {
    // A tight shadow: it is sitting on the road.
    ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
    ctx.fillRect(x0, cy + 7, x1 - x0, 5);
    // The rail, lit along its top.
    ctx.fillStyle = HAZARD.signalDeep;
    ctx.fillRect(x0, cy - 1, x1 - x0, 8);
    ctx.fillStyle = HAZARD.signal;
    ctx.fillRect(x0, cy - 1, x1 - x0, 5);
    // Spikes: each one lit on the left and dark on the right.
    ctx.fillStyle = HAZARD.signalDeep;
    ctx.beginPath();
    for (let x = x0 + 8; x + 14 <= x1; x += 20) {
      ctx.moveTo(x + 7, cy - 1);
      ctx.lineTo(x + 7, cy - 14);
      ctx.lineTo(x + 14, cy - 1);
    }
    ctx.fill();
    ctx.fillStyle = HAZARD.signalSoft;
    ctx.beginPath();
    for (let x = x0 + 8; x + 14 <= x1; x += 20) {
      ctx.moveTo(x, cy - 1);
      ctx.lineTo(x + 7, cy - 14);
      ctx.lineTo(x + 7, cy - 1);
    }
    ctx.fill();
    ctx.fillStyle = HAZARD.hot;
    ctx.fillRect(x0, cy - 1, x1 - x0, 2);
    for (const x of [x0, x1]) {
      ctx.fillStyle = HAZARD.steel;
      ctx.fillRect(x - 7, cy - 1, 14, 10);
      ctx.fillStyle = HAZARD.steelLight;
      ctx.fillRect(x - 7, cy - 7, 14, 6);
    }
  }

  private renderGate(
    ctx: CanvasRenderingContext2D,
    cy: number,
    x0: number,
    x1: number
  ): void {
    // Its shadow falls well below it: there is room underneath.
    ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
    ctx.fillRect(x0, cy + 18, x1 - x0, 3);
    ctx.fillRect(x0, cy + 27, x1 - x0, 3);

    // An open truss: two rails and the braces between them.
    ctx.strokeStyle = HAZARD.signalDeep;
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (let x = x0 + 8; x + 16 <= x1; x += 28) {
      ctx.moveTo(x, cy + 5);
      ctx.lineTo(x + 16, cy - 13);
    }
    ctx.stroke();
    for (const ry of [cy + 5, cy - 13]) {
      ctx.fillStyle = HAZARD.signalDeep;
      ctx.fillRect(x0, ry - 1, x1 - x0, 4);
      ctx.fillStyle = HAZARD.signal;
      ctx.fillRect(x0, ry - 2.5, x1 - x0, 4);
      ctx.fillStyle = HAZARD.hot;
      ctx.fillRect(x0, ry - 2.5, x1 - x0, 1.2);
    }

    // Tall pylons on the rails, each with a lamp on its cap.
    for (const x of [x0, x1]) {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.4)';
      ctx.fillRect(x - 4, cy + 22, 14, 6);
      ctx.fillStyle = HAZARD.steel;
      ctx.fillRect(x - 7, cy - 18, 14, 40);
      ctx.fillStyle = HAZARD.steelLight;
      ctx.fillRect(x - 7, cy - 30, 14, 12);
      ctx.fillStyle = HAZARD.signal;
      ctx.fillRect(x - 4, cy - 27, 8, 5);
      ctx.fillStyle = HAZARD.hot;
      ctx.fillRect(x - 4, cy - 27, 8, 1.5);
    }
  }

  private renderFlash(ctx: CanvasRenderingContext2D): void {
    // With flashes off the near-miss edge is a quiet line, not a white wink.
    const k = blink(Math.min(1, this.flash / 0.25), 0.45);
    const b = this.hitbox();
    ctx.save();
    ctx.strokeStyle = `rgba(255, 255, 255, ${k.toFixed(3)})`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    if (this.flashSide === 'left') {
      ctx.moveTo(b.x, b.y);
      ctx.lineTo(b.x, b.y + b.h);
    } else if (this.flashSide === 'right') {
      ctx.moveTo(b.x + b.w, b.y);
      ctx.lineTo(b.x + b.w, b.y + b.h);
    } else if (this.flashSide === 'top') {
      ctx.moveTo(b.x, b.y);
      ctx.lineTo(b.x + b.w, b.y);
    } else {
      ctx.moveTo(b.x, b.y + b.h);
      ctx.lineTo(b.x + b.w, b.y + b.h);
    }
    ctx.stroke();
    ctx.restore();
  }
}

/** Painted hazards, by kind and screen scale. Null: this browser cannot. */
const STAMPS = new Map<string, HTMLCanvasElement | null>();

/**
 * The transform really in force, in device pixels; the sharp surface reports
 * a logical one. Null when it is not a plain scale and shift.
 */
function realMatrix(
  ctx: CanvasRenderingContext2D
): { s: number; e: number; f: number } | null {
  try {
    const proto =
      typeof CanvasRenderingContext2D === 'undefined'
        ? null
        : CanvasRenderingContext2D.prototype;
    const m = proto?.getTransform?.call(ctx);
    if (!m || m.b !== 0 || m.c !== 0) return null;
    if (!(m.a > 0) || Math.abs(m.a - m.d) > 1e-6) return null;
    if (!Number.isFinite(m.e) || !Number.isFinite(m.f)) return null;
    return { s: m.a, e: m.e, f: m.f };
  } catch {
    return null;
  }
}

/** The patch of road a hazard darkens: a soft-cornered slab, never a glow. */
function shadow(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  roundRectPath(ctx, x, y, w, h, r);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.38)';
  ctx.fill();
}
