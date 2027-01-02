// Keys, pointer and the shell's touch pad (which sends keys) turned into one
// intent per frame.

import {
  PressTracker,
  type InputSource,
} from '@/games/shared/input/PressTracker';
import { idleCommand, type Command } from '../sim/types';

const KEYS = {
  left: ['ArrowLeft', 'KeyA'],
  right: ['ArrowRight', 'KeyD'],
  up: ['ArrowUp', 'KeyW'],
  down: ['ArrowDown', 'KeyS'],
  shoot: ['Space', 'KeyK'],
  pass: ['KeyX', 'KeyJ'],
  poke: ['KeyZ', 'KeyI'],
  sprint: ['KeyC', 'KeyL', 'ShiftLeft', 'ShiftRight'],
  confirm: ['Space', 'Enter', 'NumpadEnter'],
  back: ['Backspace', 'KeyX', 'KeyB'],
} as const;

const ALL = Array.from(new Set(Object.values(KEYS).flat()));

export interface Point {
  x: number;
  y: number;
}

export interface Intent {
  up: boolean;
  down: boolean;
  left: boolean;
  right: boolean;
  confirm: boolean;
  back: boolean;
  /** A click or tap that just landed. */
  tap: Point | null;
  /** Where the mouse is, when it has moved. */
  hover: Point | null;
  command: Command;
}

export class Controls {
  private readonly tracker = new PressTracker();
  private readonly intent: Intent = {
    up: false,
    down: false,
    left: false,
    right: false,
    confirm: false,
    back: false,
    tap: null,
    hover: null,
    command: idleCommand(),
  };
  private lastMouse: Point = { x: -1, y: -1 };
  private skip = true;
  private readonly stale = new Set<string>();
  /** A finger or button still down from the last screen. */
  private staleTap = false;

  /** Ignore whatever is already held: it is not a press on the new screen. */
  prime(): void {
    this.tracker.reset();
    this.skip = true;
  }

  read(input: InputSource, dt: number): Intent {
    const t = this.tracker;
    t.update(input, ALL, dt);
    if (this.skip) {
      this.skip = false;
      this.stale.clear();
      for (const code of ALL) if (t.isDown(code)) this.stale.add(code);
      this.staleTap = t.pointerDown();
    }
    if (!t.pointerDown()) this.staleTap = false;
    for (const code of this.stale) if (!t.isDown(code)) this.stale.delete(code);

    const down = (codes: readonly string[]) =>
      codes.some(c => t.isDown(c) && !this.stale.has(c));
    const hit = (codes: readonly string[]) =>
      codes.some(c => t.justPressed(c) && !this.stale.has(c));

    const i = this.intent;
    i.up = hit(KEYS.up);
    i.down = hit(KEYS.down);
    i.left = hit(KEYS.left);
    i.right = hit(KEYS.right);
    i.confirm = hit(KEYS.confirm);
    i.back = hit(KEYS.back);
    i.tap =
      t.pointerJustPressed() && !this.staleTap ? t.pointerPosition() : null;

    i.hover = null;
    if (!t.isTouch()) {
      const at = t.pointerPosition();
      if (at.x !== this.lastMouse.x || at.y !== this.lastMouse.y) {
        this.lastMouse = at;
        i.hover = at;
      }
    }

    const c = i.command;
    c.mx = (down(KEYS.right) ? 1 : 0) - (down(KEYS.left) ? 1 : 0);
    c.my = (down(KEYS.down) ? 1 : 0) - (down(KEYS.up) ? 1 : 0);
    c.sprint = down(KEYS.sprint);
    c.shootHeld = down(KEYS.shoot);
    c.shootPressed = hit(KEYS.shoot);
    c.passPressed = hit(KEYS.pass);
    c.pokePressed = hit(KEYS.poke);
    return i;
  }
}

/**
 * The stick on a turned rink. Toward the top of the screen is toward the far
 * net, and right is the far net's right: the command is turned back into rink
 * directions before the match sees it, so passes and shots follow the thumb.
 */
export const turnCommand = (c: Command): Command => ({
  ...c,
  // No minus zero: a heading of -0 and of 0 must not differ.
  mx: -c.my || 0,
  my: c.mx || 0,
});
