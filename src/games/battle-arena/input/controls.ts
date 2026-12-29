// Turns held keys and pointers into edges and combat intents. Nothing counts
// until everything has been let go once, so the press that started the run
// cannot also act on the first screen.

import {
  PressTracker,
  type InputSource,
} from '@/games/shared/input/PressTracker';

export const KEYS = {
  left: ['ArrowLeft', 'KeyA'],
  right: ['ArrowRight', 'KeyD'],
  up: ['ArrowUp', 'KeyW'],
  down: ['ArrowDown', 'KeyS'],
  attack: ['KeyJ', 'KeyZ'],
  heavy: ['KeyK', 'KeyX'],
  dodge: ['Space', 'ShiftLeft', 'ShiftRight'],
  parry: ['KeyL', 'KeyC'],
  sig: ['KeyI', 'KeyV', 'KeyE'],
  lock: ['KeyQ'],
  confirm: ['Enter', 'NumpadEnter', 'Space', 'KeyJ', 'KeyZ'],
  back: ['Backspace', 'KeyX', 'KeyK'],
} as const;

export type Action = keyof typeof KEYS;

const ALL_CODES = [...new Set(Object.values(KEYS).flat())] as string[];

/** Seconds a mouse stays in charge of aiming after it last moved. */
const AIM_HOLD = 2.5;

export class Controls {
  private readonly tracker = new PressTracker();
  private armed = false;
  private lastMouse = { x: 0, y: 0 };
  private mouseAge = AIM_HOLD;
  private source: InputSource | null = null;

  update(input: InputSource, dt: number): void {
    this.source = input;
    this.tracker.update(input, ALL_CODES, dt);
    const m = input.getMousePosition();
    const moved =
      Math.hypot(m.x - this.lastMouse.x, m.y - this.lastMouse.y) > 2;
    this.lastMouse = { x: m.x, y: m.y };
    this.mouseAge = moved ? 0 : this.mouseAge + dt;
    if (!this.armed) {
      this.armed =
        !this.tracker.pointerDown() &&
        !input.isMousePressed(2) &&
        ALL_CODES.every(c => !this.tracker.isDown(c));
    }
  }

  pressed(action: Action): boolean {
    return this.armed && this.tracker.anyJustPressed(KEYS[action]);
  }

  held(action: Action): boolean {
    return this.armed && KEYS[action].some(c => this.tracker.isDown(c));
  }

  axis(): { x: number; y: number } {
    const x = (this.held('right') ? 1 : 0) - (this.held('left') ? 1 : 0);
    const y = (this.held('down') ? 1 : 0) - (this.held('up') ? 1 : 0);
    const len = Math.hypot(x, y) || 1;
    return { x: x / len, y: y / len };
  }

  get pointer(): { x: number; y: number } {
    return this.tracker.pointerPosition();
  }

  get touch(): boolean {
    return this.tracker.isTouch();
  }

  /** A tap or click on the frame it happened. */
  get clicked(): boolean {
    return this.armed && this.tracker.pointerJustPressed();
  }

  get rightClicked(): boolean {
    return this.armed && this.tracker.rightJustPressed();
  }

  get rightHeld(): boolean {
    return this.armed && !!this.source?.isMousePressed(2);
  }

  get mouseHeld(): boolean {
    return this.armed && this.tracker.pointerDown();
  }

  /** True while the mouse was the last thing used to point. */
  get aiming(): boolean {
    return !this.tracker.isTouch() && this.mouseAge < AIM_HOLD;
  }

  get pointerMoved(): boolean {
    return this.mouseAge === 0;
  }

  reset(): void {
    this.tracker.reset();
    this.armed = false;
    this.mouseAge = AIM_HOLD;
  }
}
