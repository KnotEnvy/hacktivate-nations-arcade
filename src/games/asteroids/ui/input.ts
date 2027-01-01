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
const FIRE = ['Space', 'KeyJ'];
const WARP = ['ShiftLeft', 'ShiftRight', 'KeyK'];
const CONFIRM = ['Space', 'Enter', 'KeyJ'];
const AUTO = ['KeyF'];
const PICKS = [
  ['Digit1', 'Numpad1'],
  ['Digit2', 'Numpad2'],
  ['Digit3', 'Numpad3'],
];
const CODES = [
  ...LEFT,
  ...RIGHT,
  ...UP,
  ...DOWN,
  ...CONFIRM,
  ...WARP,
  ...AUTO,
  ...PICKS.flat(),
];

export interface Intent {
  play: Controls;
  confirm: boolean;
  /** Switches auto-fire on or off. */
  auto: boolean;
  /** Card picked by number key, or -1. */
  pick: number;
  step: number;
  tap: { x: number; y: number } | null;
  hover: { x: number; y: number } | null;
}

export class Input {
  private readonly tracker = new PressTracker();
  private lastPointer = { x: -1, y: -1 };

  /** Swallows anything already held, so it cannot act on a fresh screen. */
  prime(source: InputSource): void {
    this.tracker.reset();
    this.tracker.update(source, CODES, 0);
    this.lastPointer = { ...this.tracker.pointerPosition() };
  }

  read(source: InputSource, dt: number): Intent {
    const t = this.tracker;
    t.update(source, CODES, dt);
    const held = (codes: string[]) => codes.some(c => t.isDown(c));
    const pointer = t.pointerPosition();
    const moved =
      pointer.x !== this.lastPointer.x || pointer.y !== this.lastPointer.y;
    this.lastPointer = pointer;
    return {
      play: {
        left: held(LEFT),
        right: held(RIGHT),
        thrust: held(UP),
        brake: held(DOWN),
        fire: held(FIRE),
        warp: t.anyJustPressed(WARP),
      },
      confirm: t.anyJustPressed(CONFIRM),
      auto: t.anyJustPressed(AUTO),
      pick: PICKS.findIndex(codes => t.anyJustPressed(codes)),
      step:
        (t.anyJustPressed(RIGHT) ? 1 : 0) - (t.anyJustPressed(LEFT) ? 1 : 0),
      tap: t.tapped(0.6, 24) ? pointer : null,
      hover: moved && !t.isTouch() ? pointer : null,
    };
  }
}
