import { Bag } from './bag';
import {
  COLS,
  HIDDEN_ROWS,
  createBoard,
  dropDistance,
  fits,
  fullRows,
  isEmpty,
  place,
  removeRows,
  type Placed,
} from './board';
import { gravitySeconds, levelFor } from './modes';
import {
  boxSize,
  kickOffsets,
  type Cell,
  type Kind,
  type Rotation,
} from './pieces';
import { Scorer, type Award } from './scoring';

export const LOCK_DELAY = 0.5;
/** Moves and turns that may restart the lock delay, per row reached. */
export const LOCK_RESETS = 15;
const UP_KICKS = 2;
const SOFT_FACTOR = 20;
const SOFT_FLOOR = 0.03;
/** A drop pressed just as the last piece locked by itself was meant for it. */
export const DROP_GUARD = 0.1;

/** 'sink' is one row of soft drop, for a finger dragging downward. */
export type Command =
  | 'left'
  | 'right'
  | 'cw'
  | 'ccw'
  | 'hold'
  | 'drop'
  | 'sink';

export type RoundEvent =
  | { type: 'move'; dir: -1 | 1 }
  | { type: 'rotate'; kicked: boolean }
  | { type: 'hold' }
  | { type: 'denied' }
  | { type: 'soft' }
  | { type: 'hardDrop'; distance: number; cells: Cell[]; kind: Kind }
  | { type: 'lock'; cells: Cell[]; kind: Kind }
  | {
      type: 'clear';
      rows: number[];
      contents: (Kind | null)[][];
      twist: Kind | null;
      perfect: boolean;
      award: Award;
    }
  | { type: 'twist'; kind: Kind; points: number }
  | { type: 'levelUp'; level: number }
  | { type: 'spawn'; kind: Kind }
  | { type: 'topOut' };

/** One run of falling pieces: all the rules, no drawing and no input devices. */
export class Round {
  readonly board = createBoard();
  readonly scorer = new Scorer();
  piece: Placed | null = null;
  held: Kind | null = null;
  holdUsed = false;
  score = 0;
  lines = 0;
  level = 1;
  pieces = 0;
  quads = 0;
  twists = 0;
  perfects = 0;
  over = false;

  private readonly bag: Bag;
  private events: RoundEvent[] = [];
  private fall = 0;
  private lockClock = 0;
  private resets = 0;
  private lowest = 0;
  private upKicks = 0;
  private turnedLast = false;
  private softWas = false;
  private sinceAutoLock = Infinity;

  constructor(rng: () => number) {
    this.bag = new Bag(rng);
  }

  start(): RoundEvent[] {
    this.spawn(this.bag.next());
    return this.flush();
  }

  queue(n: number): Kind[] {
    return this.bag.peek(n);
  }

  get grounded(): boolean {
    return !!this.piece && !this.fitsAt(0, 1);
  }

  /** 0 to 1 while a resting piece is about to set. */
  get lockProgress(): number {
    return this.grounded ? Math.min(1, this.lockClock / LOCK_DELAY) : 0;
  }

  ghostY(): number {
    return this.piece ? this.piece.y + dropDistance(this.board, this.piece) : 0;
  }

  update(dt: number, commands: Command[], soft: boolean): RoundEvent[] {
    if (this.over || !this.piece) return [];
    this.sinceAutoLock += dt;
    for (const command of commands) {
      if (this.over) break;
      this.apply(command);
    }
    if (!this.over) this.sink(dt, soft);
    this.softWas = soft;
    return this.flush();
  }

  private flush(): RoundEvent[] {
    const out = this.events;
    this.events = [];
    return out;
  }

  private fitsAt(dx: number, dy: number): boolean {
    const p = this.piece!;
    return fits(this.board, { ...p, x: p.x + dx, y: p.y + dy });
  }

  private apply(command: Command): void {
    if (command === 'left') this.shift(-1);
    else if (command === 'right') this.shift(1);
    else if (command === 'cw') this.rotate(1);
    else if (command === 'ccw') this.rotate(-1);
    else if (command === 'hold') this.hold();
    else if (command === 'drop') this.hardDrop();
    else if (this.fitsAt(0, 1)) this.descend(true);
  }

  private descend(soft: boolean): void {
    const p = this.piece!;
    p.y++;
    this.turnedLast = false;
    if (soft) {
      this.score += 1;
      this.events.push({ type: 'soft' });
    }
    if (p.y > this.lowest) {
      this.lowest = p.y;
      this.resets = 0;
      this.lockClock = 0;
    }
  }

  private shift(dir: -1 | 1): void {
    if (!this.fitsAt(dir, 0)) return;
    this.piece!.x += dir;
    this.turnedLast = false;
    this.nudged();
    this.events.push({ type: 'move', dir });
  }

  private rotate(dir: 1 | -1): void {
    const p = this.piece!;
    if (p.kind === 'O') {
      this.events.push({ type: 'rotate', kicked: false });
      return;
    }
    const rot = ((p.rot + dir + 4) % 4) as Rotation;
    for (const [dx, dy] of kickOffsets(dir)) {
      if (dy < 0 && this.upKicks >= UP_KICKS) continue;
      const turned = { ...p, rot, x: p.x + dx, y: p.y + dy };
      if (!fits(this.board, turned)) continue;
      this.piece = turned;
      if (dy < 0) this.upKicks++;
      this.turnedLast = true;
      this.nudged();
      this.events.push({ type: 'rotate', kicked: dx !== 0 || dy !== 0 });
      return;
    }
  }

  /** A move or turn after touching down buys a little more time, within limits. */
  private nudged(): void {
    if (this.lockClock > 0 && this.resets < LOCK_RESETS) {
      this.lockClock = 0;
      this.resets++;
    }
  }

  private hold(): void {
    if (this.holdUsed) {
      this.events.push({ type: 'denied' });
      return;
    }
    const swap = this.held;
    this.held = this.piece!.kind;
    this.holdUsed = true;
    this.events.push({ type: 'hold' });
    this.spawn(swap ?? this.bag.next());
  }

  private hardDrop(): void {
    if (this.sinceAutoLock < DROP_GUARD) return;
    const p = this.piece!;
    const distance = dropDistance(this.board, p);
    p.y += distance;
    if (distance > 0) this.turnedLast = false;
    this.score += distance * 2;
    this.events.push({
      type: 'hardDrop',
      distance,
      kind: p.kind,
      cells: this.cells(),
    });
    this.lock(false);
  }

  private cells(): Cell[] {
    const probe = createBoard();
    return place(probe, this.piece!);
  }

  private sink(dt: number, soft: boolean): void {
    const gravity = gravitySeconds(this.level);
    const step = soft
      ? Math.min(gravity, Math.max(SOFT_FLOOR, gravity / SOFT_FACTOR))
      : gravity;
    // The first row of a soft drop answers the press at once.
    if (soft && !this.softWas) this.fall = Math.max(this.fall, step);
    this.fall += dt;
    while (this.fall >= step && this.fitsAt(0, 1)) {
      this.fall -= step;
      this.descend(soft);
    }
    if (this.fitsAt(0, 1)) return;
    this.fall = 0;
    this.lockClock += dt;
    if (this.lockClock >= LOCK_DELAY) this.lock(true);
  }

  private lock(auto: boolean): void {
    const p = this.piece!;
    // A twist: turned into a slot it cannot slide or lift out of.
    const twist =
      this.turnedLast &&
      !this.fitsAt(-1, 0) &&
      !this.fitsAt(1, 0) &&
      !this.fitsAt(0, -1);
    const cells = place(this.board, p);
    this.pieces++;
    this.holdUsed = false;
    if (auto) this.sinceAutoLock = 0;
    this.events.push({ type: 'lock', cells, kind: p.kind });

    if (cells.every(([, y]) => y < HIDDEN_ROWS)) {
      this.topOut();
      return;
    }

    const rows = fullRows(this.board);
    const contents = rows.map(y => [...this.board[y]]);
    removeRows(this.board, rows);
    const perfect = rows.length > 0 && isEmpty(this.board);
    const award = this.scorer.lock({
      lines: rows.length,
      twist,
      perfect,
      level: this.level,
    });
    this.score += award.points;
    this.lines += rows.length;
    if (rows.length === 4) this.quads++;
    if (twist) this.twists++;
    if (perfect) this.perfects++;

    if (rows.length) {
      this.events.push({
        type: 'clear',
        rows,
        contents,
        twist: twist ? p.kind : null,
        perfect,
        award,
      });
    } else if (twist) {
      this.events.push({ type: 'twist', kind: p.kind, points: award.points });
    }

    const level = levelFor(this.lines);
    if (level > this.level) {
      this.level = level;
      this.events.push({ type: 'levelUp', level });
    }
    this.spawn(this.bag.next());
  }

  private spawn(kind: Kind): void {
    const piece: Placed = {
      kind,
      rot: 0,
      x: Math.floor((COLS - boxSize(kind)) / 2),
      y: HIDDEN_ROWS - 1,
    };
    this.piece = piece;
    this.fall = 0;
    this.lockClock = 0;
    this.resets = 0;
    this.upKicks = 0;
    this.turnedLast = false;
    if (!fits(this.board, piece)) {
      this.topOut();
      return;
    }
    // Step straight into view when there is room.
    if (this.fitsAt(0, 1)) piece.y++;
    this.lowest = piece.y;
    this.events.push({ type: 'spawn', kind });
  }

  private topOut(): void {
    this.over = true;
    this.events.push({ type: 'topOut' });
  }
}
