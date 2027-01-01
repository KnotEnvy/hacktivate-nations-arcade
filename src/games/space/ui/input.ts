// Turns keys, pointer and fingers into one intent per frame.
import {
  PressTracker,
  type InputSource,
} from '@/games/shared/input/PressTracker';
import type { Controls } from '../sim/types';

const LEFT = ['ArrowLeft', 'KeyA'];
const RIGHT = ['ArrowRight', 'KeyD'];
const UP = ['ArrowUp', 'KeyW'];
const DOWN = ['ArrowDown', 'KeyS'];
const FIRE = ['Space', 'KeyJ', 'KeyZ'];
const CONFIRM = ['Space', 'Enter', 'KeyJ', 'KeyZ'];
const BACK = ['KeyX', 'Escape'];
const CODES = [...LEFT, ...RIGHT, ...UP, ...DOWN, ...CONFIRM, ...BACK, 'KeyB'];

/** A finger moves the ship a little further than it travels itself. */
const DRAG_GAIN = 1.35;

export interface Intent {
  play: Controls;
  confirm: boolean;
  back: boolean;
  dx: number;
  dy: number;
  tap: { x: number; y: number } | null;
  hover: { x: number; y: number } | null;
}

export class Input {
  private readonly tracker = new PressTracker();
  private finger: { id: number; x: number; y: number } | null = null;
  private fingers = 0;
  private lastPointer = { x: -1, y: -1 };
  touch = false;

  /** Swallows anything already held, so it cannot act on a fresh screen. */
  prime(source: InputSource): void {
    this.tracker.reset();
    this.tracker.update(source, CODES, 0);
    this.finger = null;
    this.fingers = source.getTouches().length;
    this.lastPointer = { ...this.tracker.pointerPosition() };
  }

  /** The canvas changed shape: a held finger's old spot means nothing now. */
  liftFinger(): void {
    this.finger = null;
  }

  /** `stretch` is how far the picture is spread down, as a finger sees it. */
  read(source: InputSource, dt: number, stretch = 1): Intent {
    const t = this.tracker;
    t.update(source, CODES, dt);
    const held = (codes: string[]) => codes.some(c => t.isDown(c));

    const touches = source.getTouches();
    let dragX = 0;
    let dragY = 0;
    if (touches.length) this.touch = true;
    const same = touches.find(o => o.id === this.finger?.id);
    if (same && this.finger) {
      dragX = (same.x - this.finger.x) * DRAG_GAIN;
      dragY = ((same.y - this.finger.y) * DRAG_GAIN) / stretch;
    }
    const lead = same ?? touches[0];
    this.finger = lead ? { id: lead.id, x: lead.x, y: lead.y } : null;
    // A second finger tapping the screen calls the bomb.
    const secondFinger = touches.length >= 2 && this.fingers < 2;
    this.fingers = touches.length;

    const pointer = t.pointerPosition();
    const moved =
      pointer.x !== this.lastPointer.x || pointer.y !== this.lastPointer.y;
    this.lastPointer = pointer;

    return {
      play: {
        left: held(LEFT),
        right: held(RIGHT),
        up: held(UP),
        down: held(DOWN),
        fire: held(FIRE) || this.touch,
        bomb: t.justPressed('KeyB') || secondFinger,
        dragX,
        dragY,
      },
      confirm: t.anyJustPressed(CONFIRM),
      back: t.anyJustPressed(BACK),
      dx: (t.anyJustPressed(RIGHT) ? 1 : 0) - (t.anyJustPressed(LEFT) ? 1 : 0),
      dy: (t.anyJustPressed(DOWN) ? 1 : 0) - (t.anyJustPressed(UP) ? 1 : 0),
      tap: t.tapped(0.6, 24) ? pointer : null,
      hover: moved && !this.touch ? pointer : null,
    };
  }
}
