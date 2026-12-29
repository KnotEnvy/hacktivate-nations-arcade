// Games look at input once a frame, so a press shorter than a frame would come
// and go unseen. A lane keeps each press of one control (a key, a mouse button,
// the fingers) on show until an update has had the chance to see it, and gives a
// second press queued behind it one "up" frame first, so it reads as a new one.

export interface Point {
  x: number;
  y: number;
}

export interface Press {
  /** The finger; keys and mouse buttons have only one. */
  id: number;
  at: Point;
  /** Presses that overlap share a group and are seen together. */
  group: number;
  down: boolean;
  seen: boolean;
}

const NOWHERE: Point = { x: 0, y: 0 };

export class PressLane {
  private presses: Press[] = [];
  /** The next update must see this control up. */
  private gap = false;
  private group = 0;
  /** Where a press that was only ever on show after its release happened. */
  private ghost: Point | null = null;

  /**
   * @param latch false releases at once, for a game that queues DOM events
   * itself and would otherwise hear a short press twice.
   */
  constructor(private readonly latch: () => boolean = () => true) {}

  /** Physically down, whatever the game is being shown. */
  isHeld(id = 0): boolean {
    return this.presses.some(p => p.id === id && p.down);
  }

  heldIds(): number[] {
    return this.presses.filter(p => p.down).map(p => p.id);
  }

  press(id = 0, at: Point = NOWHERE): void {
    const held = this.presses.find(p => p.id === id && p.down);
    if (held) {
      held.at = at;
      return;
    }
    if (!this.presses.some(p => p.down)) this.group += 1;
    this.presses.push({ id, at, group: this.group, down: true, seen: false });
  }

  move(id: number, at: Point): void {
    const held = this.presses.find(p => p.id === id && p.down);
    if (held) held.at = at;
  }

  release(id = 0, at?: Point): void {
    const held = this.presses.find(p => p.id === id && p.down);
    if (!held) return;
    held.down = false;
    if (at) held.at = at;
    if (!this.latch()) {
      this.presses = this.presses.filter(p => p !== held);
    } else if (held.seen) {
      this.remove(held);
    }
  }

  /** A gesture the browser took over is not a tap. */
  cancel(id = 0): void {
    const held = this.presses.find(p => p.id === id && p.down);
    if (held) this.remove(held);
  }

  private remove(press: Press): void {
    this.presses = this.presses.filter(p => p !== press);
    if (press.seen && !this.presses.some(p => p.group === press.group)) {
      this.gap = true;
    }
  }

  /** What the game is shown this frame. */
  shown(): Press[] {
    if (this.gap || this.presses.length === 0) return [];
    const { group } = this.presses[0];
    return this.presses.filter(p => p.group === group);
  }

  isDown(): boolean {
    return this.shown().length > 0;
  }

  /**
   * The place of a press the game is being shown after the fact: on the frame
   * it reads down, and on the frame it reads released.
   */
  heldOver(): Point | null {
    if (this.gap) return this.ghost;
    const first = this.presses[0];
    return first && !first.down ? first.at : null;
  }

  /** Call after each update: what was on show has now been seen. */
  endFrame(): void {
    if (this.gap) {
      this.gap = false;
      this.ghost = null;
      return;
    }
    for (const press of this.shown()) {
      press.seen = true;
      if (!press.down) {
        this.ghost = press.at;
        this.remove(press);
      }
    }
  }

  clear(): void {
    this.presses = [];
    this.gap = false;
    this.ghost = null;
  }
}
