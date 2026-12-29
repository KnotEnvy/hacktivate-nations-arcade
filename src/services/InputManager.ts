// ===== src/services/InputManager.ts =====
import { PressLane, type Point } from './pressLane';

const isFormField = (target: EventTarget | null): boolean =>
  target instanceof HTMLElement &&
  (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName));

/** Space or Enter on a button or link belongs to that control, not the game. */
export const isControlActivation = (e: KeyboardEvent): boolean =>
  /^(Space|Enter|NumpadEnter)$/.test(e.code) &&
  e.target instanceof Element &&
  e.target.closest(
    'button, a[href], summary, [role="button"], [role="menuitem"], [role="tab"]'
  ) !== null;

export class InputManager {
  private latch = true;
  private readonly keys = new Map<string, PressLane>();
  private readonly buttons = new Map<number, PressLane>();
  private readonly fingers = this.lane();
  private mouse: Point = { x: 0, y: 0 };

  private canvas: HTMLCanvasElement | null = null;
  private active = true;
  private listeners: Array<() => void> = [];

  init(canvas: HTMLCanvasElement): void {
    this.canvas = canvas;
    this.setupEventListeners();
  }

  private lane(): PressLane {
    return new PressLane(() => this.latch);
  }

  private laneFor<K>(lanes: Map<K, PressLane>, name: K): PressLane {
    let lane = lanes.get(name);
    if (!lane) lanes.set(name, (lane = this.lane()));
    return lane;
  }

  /** Every control's lane, fingers included. */
  private lanes(): PressLane[] {
    return [...this.keys.values(), ...this.buttons.values(), this.fingers];
  }

  // The canvas is usually CSS-scaled, so map page coordinates back into its
  // own resolution, or taps on a small screen miss what they hit.
  private toCanvas(clientX: number, clientY: number): Point {
    const canvas = this.canvas!;
    const rect = canvas.getBoundingClientRect();
    const scaleX = rect.width > 0 ? canvas.width / rect.width : 1;
    const scaleY = rect.height > 0 ? canvas.height / rect.height : 1;
    return {
      x: (clientX - rect.left) * scaleX,
      y: (clientY - rect.top) * scaleY,
    };
  }

  private setupEventListeners(): void {
    const canvas = this.canvas;
    if (!canvas) return;

    // Keyboard events
    const onKeyDown = (e: KeyboardEvent) => {
      // Leave browser shortcuts, form fields and a stopped run alone.
      if (!this.active || e.ctrlKey || e.metaKey || e.altKey) return;
      if (isFormField(e.target)) return;
      if (isControlActivation(e)) {
        // Window-level game listeners must not hear it either.
        e.stopPropagation();
        return;
      }
      // Tab must keep moving focus, and Escape and F-keys stay the browser's.
      if (!/^(Tab|Escape|F\d+)$/.test(e.code)) e.preventDefault();
      // A key already held when the run went live is not a new press.
      if (e.repeat && !this.keys.get(e.code)?.isHeld()) return;
      this.laneFor(this.keys, e.code).press();
    };

    const onKeyUp = (e: KeyboardEvent) => {
      this.keys.get(e.code)?.release();
    };

    // Mouse events
    const onMouseMove = (e: MouseEvent) => {
      this.mouse = this.toCanvas(e.clientX, e.clientY);
      this.buttons.forEach(lane => lane.move(0, this.mouse));
    };

    const onMouseDown = (e: MouseEvent) => {
      // A click without a preceding move still has to land where it happened.
      onMouseMove(e);
      if (this.active) this.laneFor(this.buttons, e.button).press(0, this.mouse);
    };

    // A drag that leaves the canvas is still followed while a button is down.
    const onDrag = (e: MouseEvent) => {
      if (e.target === canvas) return;
      if ([...this.buttons.values()].some(lane => lane.isHeld())) onMouseMove(e);
    };

    const onMouseUp = (e: MouseEvent) => {
      const lane = this.buttons.get(e.button);
      if (!lane?.isHeld()) return;
      onMouseMove(e);
      lane.release();
    };

    // Touch events. Only fingers that started here count: one resting on the
    // touch pad is not ours.
    const onTouchStart = (e: TouchEvent) => {
      e.preventDefault();
      if (!this.active) return;
      const mine = new Set(Array.from(e.targetTouches, t => t.identifier));
      for (const t of Array.from(e.changedTouches ?? e.targetTouches)) {
        if (!mine.has(t.identifier)) continue;
        this.fingers.press(t.identifier, this.toCanvas(t.clientX, t.clientY));
      }
    };

    const onTouchMove = (e: TouchEvent) => {
      e.preventDefault();
      for (const t of Array.from(e.targetTouches)) {
        this.fingers.move(t.identifier, this.toCanvas(t.clientX, t.clientY));
      }
    };

    const onTouchEnd = (e: TouchEvent) => {
      e.preventDefault();
      for (const t of Array.from(e.changedTouches ?? [])) {
        this.fingers.release(t.identifier, this.toCanvas(t.clientX, t.clientY));
      }
      // Anything no longer on the glass is up, however we missed hearing it.
      const still = new Set(Array.from(e.targetTouches, t => t.identifier));
      for (const id of this.fingers.heldIds()) {
        if (!still.has(id)) this.fingers.release(id);
      }
    };

    const onTouchCancel = (e: TouchEvent) => {
      e.preventDefault();
      for (const t of Array.from(e.changedTouches ?? [])) {
        this.fingers.cancel(t.identifier);
      }
      const still = new Set(Array.from(e.targetTouches, t => t.identifier));
      for (const id of this.fingers.heldIds()) {
        if (!still.has(id)) this.fingers.cancel(id);
      }
    };

    const onRelease = () => this.releaseAll();
    const onVisibility = () => {
      if (document.hidden) this.releaseAll();
    };

    // Add all listeners
    window.addEventListener('blur', onRelease);
    document.addEventListener('visibilitychange', onVisibility);
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('keyup', onKeyUp);
    canvas.addEventListener('mousemove', onMouseMove);
    canvas.addEventListener('mousedown', onMouseDown);
    // mousemove and mouseup on the document too: a button released after the
    // pointer has left the canvas must still count as released, or the game
    // sees a press that never ends.
    document.addEventListener('mousemove', onDrag);
    document.addEventListener('mouseup', onMouseUp);
    canvas.addEventListener('touchstart', onTouchStart);
    canvas.addEventListener('touchmove', onTouchMove);
    canvas.addEventListener('touchend', onTouchEnd);
    canvas.addEventListener('touchcancel', onTouchCancel);

    // Store cleanup functions
    this.listeners = [
      () => window.removeEventListener('blur', onRelease),
      () => document.removeEventListener('visibilitychange', onVisibility),
      () => document.removeEventListener('keydown', onKeyDown),
      () => document.removeEventListener('keyup', onKeyUp),
      () => canvas.removeEventListener('mousemove', onMouseMove),
      () => canvas.removeEventListener('mousedown', onMouseDown),
      () => document.removeEventListener('mousemove', onDrag),
      () => document.removeEventListener('mouseup', onMouseUp),
      () => canvas.removeEventListener('touchstart', onTouchStart),
      () => canvas.removeEventListener('touchmove', onTouchMove),
      () => canvas.removeEventListener('touchend', onTouchEnd),
      () => canvas.removeEventListener('touchcancel', onTouchCancel),
    ];
  }

  /** Forget everything held down, so nothing sticks after focus is lost. */
  releaseAll(): void {
    this.lanes().forEach(lane => lane.clear());
  }

  /** The shell turns input off while a run is not being played. */
  setActive(active: boolean): void {
    this.active = active;
    if (!active) this.releaseAll();
  }

  /**
   * Off for a game that queues DOM events itself (`ownEvents` in its
   * definition): holding a short press over would make it act twice.
   */
  setLatching(latch: boolean): void {
    this.latch = latch;
  }

  /** Call after each game update: what it was shown has now been seen. */
  endFrame(): void {
    this.lanes().forEach(lane => lane.endFrame());
  }

  // Public API for games
  isKeyPressed(code: string): boolean {
    return this.keys.get(code)?.isDown() ?? false;
  }

  isMousePressed(button: number = 0): boolean {
    return this.buttons.get(button)?.isDown() ?? false;
  }

  isMouseDown(button: number = 0): boolean {
    return this.isMousePressed(button);
  }

  /** The pointer, or where a click being held over for the game landed. */
  getMousePosition(): { x: number; y: number } {
    let over = this.buttons.get(0)?.heldOver() ?? null;
    this.buttons.forEach(lane => (over ??= lane.heldOver()));
    const { x, y } = over ?? this.mouse;
    return { x, y };
  }

  getTouches(): Array<{ id: number; x: number; y: number }> {
    return this.fingers.shown().map(({ id, at }) => ({ id, x: at.x, y: at.y }));
  }

  isTouchActive(): boolean {
    return this.fingers.isDown();
  }

  // Convenience methods
  isActionPressed(): boolean {
    return this.isKeyPressed('Space') || 
           this.isKeyPressed('Enter') || 
           this.isMousePressed() || 
           this.isTouchActive();
  }

  isLeftPressed(): boolean {
    return this.isKeyPressed('ArrowLeft') || this.isKeyPressed('KeyA');
  }

  isRightPressed(): boolean {
    return this.isKeyPressed('ArrowRight') || this.isKeyPressed('KeyD');
  }

  isUpPressed(): boolean {
    return this.isKeyPressed('ArrowUp') || this.isKeyPressed('KeyW');
  }

  isDownPressed(): boolean {
    return this.isKeyPressed('ArrowDown') || this.isKeyPressed('KeyS');
  }

  destroy(): void {
    this.listeners.forEach(cleanup => cleanup());
    this.listeners = [];
  }
}
