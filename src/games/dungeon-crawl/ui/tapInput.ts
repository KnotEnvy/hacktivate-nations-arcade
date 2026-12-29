// The game's view of input: the real keyboard plus keys that taps and clicks
// on the canvas stand in for, so menus and HUD slots need no second code path.

import { PressTracker, InputSource } from '@/games/shared/input/PressTracker';
import type { UiHits } from './hits';

export interface KeySource {
  isKeyPressed(code: string): boolean;
  isLeftPressed(): boolean;
  isRightPressed(): boolean;
  isUpPressed(): boolean;
  isDownPressed(): boolean;
}

type Base = KeySource & Partial<InputSource>;

/**
 * Tab opens the character sheet. Left alone the browser also moves focus off
 * the canvas, which the run shell reads as "pause". Returns the remover.
 */
export function keepTabOnGame(canvas: HTMLCanvasElement, playing: () => boolean): () => void {
  const onKey = (event: KeyboardEvent): void => {
    const onGame = event.target === canvas || event.target === document.body;
    if (event.code === 'Tab' && onGame && playing()) event.preventDefault();
  };
  window.addEventListener('keydown', onKey);
  return () => window.removeEventListener('keydown', onKey);
}

/** A finger wobbles more than a mouse; this is about 13 CSS px on a phone. */
const TAP_DRIFT = 28;
const TAP_SECONDS = 0.6;

export class TapInput implements KeySource {
  private tracker = new PressTracker();
  private pulses = new Set<string>();
  private held: string | null = null;
  /** The hold button the current press started on, if any. */
  private armed: string | null = null;

  constructor(private base: () => Base | undefined) {}

  /**
   * Read the pointer once per frame. Returns the point of a completed tap, and
   * keeps a 'hold' region's key down while a press that began on it lasts.
   * A finger already down when the button appears never counts: the only hold
   * button retires a hero, and it sits where the play HUD has its slots.
   */
  poll(dt: number, hits: UiHits): { x: number; y: number } | null {
    this.pulses.clear();
    this.held = null;
    const input = this.base();
    if (!input?.getTouches || !input.getMousePosition || !input.isMousePressed) return null;
    this.tracker.update(input as InputSource, [], dt);
    if (this.tracker.isTouch()) hits.touch = true;
    if (!this.tracker.pointerDown()) {
      this.armed = null;
    } else {
      const at = this.tracker.pointerDownPosition();
      const action = hits.at(at.x, at.y);
      const code = action?.kind === 'hold' ? action.code : null;
      if (this.tracker.pointerJustPressed()) this.armed = code;
      if (code !== null && code === this.armed) this.held = code;
    }
    if (!this.tracker.tapped(TAP_SECONDS, TAP_DRIFT)) return null;
    return this.tracker.pointerDownPosition();
  }

  press(code: string): void {
    this.pulses.add(code);
  }

  reset(): void {
    this.tracker.reset();
    this.pulses.clear();
    this.held = null;
    this.armed = null;
  }

  isKeyPressed(code: string): boolean {
    return this.pulses.has(code) || this.held === code || !!this.base()?.isKeyPressed(code);
  }

  isLeftPressed(): boolean {
    return this.pulses.has('ArrowLeft') || !!this.base()?.isLeftPressed();
  }

  isRightPressed(): boolean {
    return this.pulses.has('ArrowRight') || !!this.base()?.isRightPressed();
  }

  isUpPressed(): boolean {
    return this.pulses.has('ArrowUp') || !!this.base()?.isUpPressed();
  }

  isDownPressed(): boolean {
    return this.pulses.has('ArrowDown') || !!this.base()?.isDownPressed();
  }
}
