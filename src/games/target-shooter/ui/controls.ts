// Turns the arcade's input into this game's: fresh presses that are never lost
// however quick, fingers tracked one by one, and keys and pads as one.

import type { InputManager } from '@/services/InputManager';
import type { Vec } from '../core/types';

export const MOVE_KEYS = {
  left: ['ArrowLeft', 'KeyA'],
  right: ['ArrowRight', 'KeyD'],
  up: ['ArrowUp', 'KeyW'],
  down: ['ArrowDown', 'KeyS'],
} as const;

export const FIRE_KEYS = ['Space', 'Enter', 'NumpadEnter', 'KeyJ'];
export const RELOAD_KEYS = ['KeyR'];
export const BREATH_KEYS = ['ShiftLeft', 'ShiftRight', 'KeyK'];
export const BACK_KEYS = ['KeyX', 'Backspace'];

const KEYS = [
  ...MOVE_KEYS.left,
  ...MOVE_KEYS.right,
  ...MOVE_KEYS.up,
  ...MOVE_KEYS.down,
  ...FIRE_KEYS,
  ...RELOAD_KEYS,
  ...BREATH_KEYS,
  ...BACK_KEYS,
];

export interface Finger {
  id: number;
  x: number;
  y: number;
  startX: number;
  startY: number;
  held: number;
  /** Lifted during this frame. */
  ended: boolean;
  fresh: boolean;
}

export interface Frame {
  /** Keys that went down since the last frame. */
  pressed: Set<string>;
  down: Set<string>;
  move: Vec;
  /** The mouse, and whether it moved or clicked this frame. */
  mouse: Vec;
  mouseMoved: boolean;
  leftPressed: boolean;
  leftReleased: boolean;
  rightPressed: boolean;
  fingers: Finger[];
}

type Queued =
  | { type: 'key'; code: string }
  | { type: 'mouse'; button: number; x: number; y: number; down: boolean }
  | {
      type: 'touch';
      id: number;
      x: number;
      y: number;
      phase: 'start' | 'move' | 'end';
    };

export class Controls {
  private queue: Queued[] = [];
  private readonly down = new Set<string>();
  private readonly buttons = new Set<number>();
  private readonly fingers = new Map<number, Finger>();
  private mouse: Vec = { x: 400, y: 320 };
  private listening: Array<() => void> = [];
  /** Held keys and buttons that must be let go before they count again. */
  private readonly stale = new Set<string>();
  private starting = true;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly input: () => InputManager | undefined
  ) {
    this.listen();
  }

  private point(clientX: number, clientY: number): Vec {
    const rect = this.canvas.getBoundingClientRect();
    return {
      x: ((clientX - rect.left) * this.canvas.width) / (rect.width || 800),
      y: ((clientY - rect.top) * this.canvas.height) / (rect.height || 600),
    };
  }

  /**
   * A click or tap can begin and end between two frames, which polling would
   * miss, so presses are also noted as they happen.
   */
  private listen(): void {
    const add = <K extends keyof HTMLElementEventMap>(
      type: K,
      fn: (e: HTMLElementEventMap[K]) => void
    ) => {
      this.canvas.addEventListener(type, fn, { passive: false });
      this.listening.push(() => this.canvas.removeEventListener(type, fn));
    };
    add('mousedown', e => {
      const p = this.point(e.clientX, e.clientY);
      this.queue.push({ type: 'mouse', button: e.button, ...p, down: true });
    });
    const up = (e: MouseEvent) => {
      // Only a release of our own press: a click or tap on the arcade's buttons
      // is not the player picking up a mouse.
      const ours =
        this.buttons.has(e.button) ||
        this.queue.some(q => q.type === 'mouse' && q.button === e.button);
      if (!ours) return;
      const p = this.point(e.clientX, e.clientY);
      this.queue.push({ type: 'mouse', button: e.button, ...p, down: false });
    };
    document.addEventListener('mouseup', up);
    this.listening.push(() => document.removeEventListener('mouseup', up));

    const touch = (phase: 'start' | 'move' | 'end') => (e: TouchEvent) => {
      e.preventDefault();
      for (const t of Array.from(e.changedTouches)) {
        this.queue.push({
          type: 'touch',
          id: t.identifier,
          phase,
          ...this.point(t.clientX, t.clientY),
        });
      }
    };
    add('touchstart', touch('start'));
    add('touchmove', touch('move'));
    add('touchend', touch('end'));
    add('touchcancel', touch('end'));

    const key = (e: KeyboardEvent) => {
      // A key the arcade's own buttons claimed never reaches the game.
      if (!e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) {
        this.queue.push({ type: 'key', code: e.code });
      }
    };
    document.addEventListener('keydown', key);
    this.listening.push(() => document.removeEventListener('keydown', key));
  }

  /** Forget what is held: after a pause, a restart or a change of screen. */
  reset(): void {
    this.queue = [];
    this.down.clear();
    this.buttons.clear();
    this.fingers.clear();
    this.stale.clear();
    this.starting = true;
  }

  destroy(): void {
    this.listening.forEach(off => off());
    this.listening = [];
    this.reset();
  }

  poll(dt: number): Frame {
    const input = this.input();
    const pressed = new Set<string>();
    let leftPressed = false;
    let leftReleased = false;
    let rightPressed = false;
    let mouseMoved = false;

    for (const f of this.fingers.values()) {
      if (f.ended) this.fingers.delete(f.id);
      else {
        f.fresh = false;
        f.held += dt;
      }
    }

    const press = (code: string) => {
      if (!this.down.has(code)) pressed.add(code);
      this.down.add(code);
    };
    const button = (index: number, isDown: boolean) => {
      if (isDown && !this.buttons.has(index)) {
        this.buttons.add(index);
        if (index === 0) leftPressed = true;
        if (index === 2) rightPressed = true;
      } else if (!isDown && this.buttons.delete(index) && index === 0) {
        leftReleased = true;
      }
    };
    const finger = (
      id: number,
      x: number,
      y: number,
      phase: 'start' | 'move' | 'end'
    ) => {
      let f = this.fingers.get(id);
      if (!f) {
        if (phase === 'end') return;
        f = {
          id,
          x,
          y,
          startX: x,
          startY: y,
          held: 0,
          ended: false,
          fresh: true,
        };
        this.fingers.set(id, f);
      }
      f.x = x;
      f.y = y;
      if (phase === 'end') f.ended = true;
    };

    const seen = new Set<number>();
    for (const q of this.queue) {
      if (q.type === 'key') press(q.code);
      else if (q.type === 'mouse') {
        this.mouse = { x: q.x, y: q.y };
        mouseMoved = true;
        button(q.button, q.down);
      } else {
        seen.add(q.id);
        finger(q.id, q.x, q.y, q.phase);
      }
    }
    const tapped = new Set(pressed);
    const clicked = this.queue.some(q => q.type === 'mouse' && q.down);
    this.queue = [];

    if (input) {
      for (const code of KEYS) {
        if (input.isKeyPressed(code)) press(code);
        else if (!tapped.has(code)) this.down.delete(code);
      }
      for (const index of [0, 2]) {
        const isDown = input.isMousePressed(index);
        // A click shorter than a frame has already been counted above.
        if (isDown || !clicked) button(index, isDown);
      }
      const touches = input.getTouches();
      for (const t of touches) {
        seen.add(t.id);
        finger(t.id, t.x, t.y, this.fingers.has(t.id) ? 'move' : 'start');
      }
      for (const f of this.fingers.values()) {
        if (!seen.has(f.id) && !touches.some(t => t.id === f.id)) {
          f.ended = true;
        }
      }
      // A touch also raises mouse events in some browsers; ignore them.
      if (this.fingers.size === 0) {
        const m = input.getMousePosition();
        if (Math.hypot(m.x - this.mouse.x, m.y - this.mouse.y) > 0.5) {
          if (m.x !== 0 || m.y !== 0) {
            this.mouse = { x: m.x, y: m.y };
            mouseMoved = true;
          }
        }
      }
    }

    // Whatever is already held on the first frame is not a press.
    if (this.starting) {
      this.starting = false;
      for (const code of this.down) this.stale.add(code);
      pressed.clear();
      leftPressed = rightPressed = false;
    }
    for (const code of this.stale) {
      if (this.down.has(code)) pressed.delete(code);
      else this.stale.delete(code);
    }

    const axis = (neg: readonly string[], pos: readonly string[]) =>
      (pos.some(c => this.down.has(c)) ? 1 : 0) -
      (neg.some(c => this.down.has(c)) ? 1 : 0);

    return {
      pressed,
      down: new Set(this.down),
      move: {
        x: axis(MOVE_KEYS.left, MOVE_KEYS.right),
        y: axis(MOVE_KEYS.up, MOVE_KEYS.down),
      },
      mouse: { ...this.mouse },
      mouseMoved,
      leftPressed,
      leftReleased,
      rightPressed,
      fingers: [...this.fingers.values()],
    };
  }
}
