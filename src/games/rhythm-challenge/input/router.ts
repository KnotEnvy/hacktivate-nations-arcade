/**
 * Turns keys, mouse and touch into one time-stamped queue. DOM events carry
 * the moment of the strike; the shell's polled state is merged in so gamepads
 * and scripted players work the same way.
 */
import type { Services } from '@/lib/types';

export type PointerPhase = 'down' | 'move' | 'up';

export type RawEvent =
  | { type: 'key'; code: string; down: boolean; stamp: number }
  | {
      type: 'pointer';
      phase: PointerPhase;
      id: number;
      x: number;
      y: number;
      stamp: number;
      touch: boolean;
    };

export const MOUSE_ID = -1;
/** Events left over from a stopped run are dropped. */
const STALE = 0.6;

interface Pointer {
  x: number;
  y: number;
  /** Seen by the poll, so the poll may also lift it. */
  polled: boolean;
}

export class InputRouter {
  private queue: RawEvent[] = [];
  private readonly held = new Set<string>();
  private readonly polled = new Set<string>();
  private readonly blocked = new Set<string>();
  private readonly pointers = new Map<number, Pointer>();
  private readonly teardown: (() => void)[] = [];
  private mouse = { x: -1, y: -1 };
  private lastTouch = -10;
  /** Keys worth polling. */
  codes: string[] = [];
  /** Any key, for rebinding; only DOM events can offer it. */
  capture: ((code: string) => void) | null = null;

  constructor(
    private readonly input: Services['input'],
    private readonly canvas: HTMLCanvasElement,
    private readonly perf: () => number
  ) {}

  attach(): void {
    const on = <K extends keyof DocumentEventMap>(
      target: Document | HTMLCanvasElement | Window,
      name: K | 'blur',
      fn: (e: DocumentEventMap[K]) => void
    ) => {
      target.addEventListener(name, fn as EventListener);
      this.teardown.push(() =>
        target.removeEventListener(name, fn as EventListener)
      );
    };
    on(document, 'keydown', e => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      const t = e.target;
      if (
        t instanceof HTMLElement &&
        (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))
      ) {
        return;
      }
      if (this.capture) {
        this.capture(e.code);
        return;
      }
      this.key(e.code, true, e.timeStamp / 1000);
    });
    on(document, 'keyup', e => this.key(e.code, false, e.timeStamp / 1000));
    on(this.canvas, 'touchstart', e => this.touches('down', e));
    on(this.canvas, 'touchmove', e => this.touches('move', e));
    on(this.canvas, 'touchend', e => this.touches('up', e));
    on(this.canvas, 'touchcancel', e => this.touches('up', e));
    on(this.canvas, 'mousedown', e => {
      if (e.button !== 0 || this.perf() - this.lastTouch < 0.8) return;
      const at = this.toCanvas(e.clientX, e.clientY);
      this.pointer('down', MOUSE_ID, at.x, at.y, e.timeStamp / 1000, false);
    });
    on(document, 'mouseup', e => {
      const p = this.pointers.get(MOUSE_ID);
      if (e.button !== 0 || !p) return;
      this.pointer('up', MOUSE_ID, p.x, p.y, e.timeStamp / 1000, false);
    });
    on(window, 'blur', () => this.releaseAll());
  }

  detach(): void {
    this.teardown.splice(0).forEach(fn => fn());
    this.capture = null;
    this.queue = [];
  }

  private toCanvas(clientX: number, clientY: number) {
    const rect = this.canvas.getBoundingClientRect();
    // The canvas's own units: 800x600, or taller on an upright phone.
    const { width, height } = this.canvas;
    return {
      x: (clientX - rect.left) * (rect.width > 0 ? width / rect.width : 1),
      y: (clientY - rect.top) * (rect.height > 0 ? height / rect.height : 1),
    };
  }

  private touches(phase: PointerPhase, e: TouchEvent): void {
    this.lastTouch = this.perf();
    for (const touch of Array.from(e.changedTouches)) {
      const at = this.toCanvas(touch.clientX, touch.clientY);
      this.pointer(
        phase,
        touch.identifier,
        at.x,
        at.y,
        e.timeStamp / 1000,
        true
      );
    }
  }

  key(code: string, down: boolean, stamp: number): void {
    if (down) {
      if (this.held.has(code) || this.blocked.has(code)) return;
      this.held.add(code);
    } else {
      this.blocked.delete(code);
      this.polled.delete(code);
      if (!this.held.delete(code)) return;
    }
    this.queue.push({ type: 'key', code, down, stamp });
  }

  pointer(
    phase: PointerPhase,
    id: number,
    x: number,
    y: number,
    stamp: number,
    touch: boolean
  ): void {
    const known = this.pointers.get(id);
    if (phase === 'down') {
      if (known) return;
      this.pointers.set(id, { x, y, polled: false });
    } else if (phase === 'move') {
      if (known) {
        known.x = x;
        known.y = y;
      } else if (id !== MOUSE_ID) {
        return;
      }
    } else if (!this.pointers.delete(id)) {
      return;
    }
    this.queue.push({ type: 'pointer', phase, id, x, y, stamp, touch });
  }

  /** Merge in the shell's held state. Call once a frame. */
  poll(): void {
    const now = this.perf();
    for (const code of this.codes) {
      if (this.input.isKeyPressed(code)) {
        if (!this.held.has(code) && !this.blocked.has(code)) {
          this.key(code, true, now);
          this.polled.add(code);
        } else if (this.held.has(code)) {
          this.polled.add(code);
        }
      } else {
        if (this.polled.has(code)) this.key(code, false, now);
        this.blocked.delete(code);
      }
    }
    this.pollPointers(now);
  }

  private pollPointers(now: number): void {
    const seen = new Set<number>();
    const merge = (id: number, x: number, y: number, touch: boolean) => {
      seen.add(id);
      const known = this.pointers.get(id);
      if (!known) {
        this.pointer('down', id, x, y, now, touch);
      } else if (Math.abs(known.x - x) + Math.abs(known.y - y) > 0.5) {
        this.pointer('move', id, x, y, now, touch);
      }
      const p = this.pointers.get(id);
      if (p) p.polled = true;
    };
    for (const t of this.input.getTouches?.() ?? []) {
      merge(t.id, t.x, t.y, true);
    }
    const mouse = this.input.getMousePosition?.() ?? { x: -1, y: -1 };
    if (this.input.isMousePressed?.()) {
      merge(MOUSE_ID, mouse.x, mouse.y, false);
    } else if (mouse.x !== this.mouse.x || mouse.y !== this.mouse.y) {
      // Hovering.
      if (!this.pointers.has(MOUSE_ID) && now - this.lastTouch > 0.8) {
        this.pointer('move', MOUSE_ID, mouse.x, mouse.y, now, false);
      }
    }
    this.mouse = mouse;
    for (const [id, p] of this.pointers) {
      if (p.polled && !seen.has(id)) {
        this.pointer('up', id, p.x, p.y, now, id !== MOUSE_ID);
      }
    }
  }

  drain(): RawEvent[] {
    const cutoff = this.perf() - STALE;
    const out = this.queue.filter(e => e.stamp >= cutoff);
    this.queue = [];
    return out;
  }

  /** Forget the queue and ignore whatever is down until it is let go. */
  flush(): void {
    this.queue = [];
    for (const code of this.codes) {
      if (this.held.has(code) || this.input.isKeyPressed(code)) {
        this.blocked.add(code);
      }
    }
    this.held.clear();
    this.polled.clear();
    this.pointers.clear();
  }

  releaseAll(): void {
    const now = this.perf();
    for (const code of [...this.held]) this.key(code, false, now);
    for (const [id, p] of [...this.pointers]) {
      this.pointer('up', id, p.x, p.y, now, id !== MOUSE_ID);
    }
  }
}
