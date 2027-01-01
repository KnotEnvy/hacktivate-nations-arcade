// What every screen shares: the pointer and keys as edges, a set of buttons
// that work by click, tap, arrows or pad, and the handle back to the game.

import { getPlayerSettings } from '@/lib/playerSettings';
import { PressTracker, type InputSource } from '@/games/shared/input/PressTracker';
import type { Sounds } from '../audio/sfx';
import { glow, INK, tag, text, type Ctx } from '../render/paint';
import type { SaveData } from '../progress/save';

export const KEY_CODES = [
  'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
  'KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE', 'KeyZ', 'KeyC',
  'Space', 'Enter', 'NumpadEnter', 'Backspace', 'KeyX', 'KeyU', 'KeyR', 'KeyH', 'KeyT', 'KeyM',
  'Digit1', 'Digit2', 'Digit3', 'Digit4',
  'Numpad1', 'Numpad2', 'Numpad3', 'Numpad4', 'Numpad6', 'Numpad7', 'Numpad8', 'Numpad9',
] as const;

export class Input {
  private readonly tracker = new PressTracker();
  /** Ignore everything until whatever started the run has been let go. */
  private armed = false;
  x = 0;
  y = 0;
  prevX = 0;
  prevY = 0;
  down = false;
  pressed = false;
  released = false;
  /** Whether keys or the pointer spoke last; decides if focus is drawn. */
  keyboard = false;
  private readonly coarse =
    typeof window !== 'undefined' &&
    window.matchMedia?.('(pointer: coarse)')?.matches === true;

  /** Whether prompts should speak of fingers rather than keys or a mouse. */
  get touch(): boolean {
    return !this.keyboard && (this.coarse || this.tracker.isTouch());
  }

  update(source: InputSource, dt: number): void {
    this.tracker.update(source, KEY_CODES, dt);
    if (!this.armed) {
      const busy =
        this.tracker.pointerDown() || KEY_CODES.some(k => this.tracker.isDown(k));
      this.armed = !busy;
      this.pressed = this.released = this.down = false;
      return;
    }
    const at = this.tracker.pointerPosition();
    this.pressed = this.tracker.pointerJustPressed();
    this.released = this.tracker.pointerJustReleased();
    this.down = this.tracker.pointerDown();
    this.prevX = this.pressed ? at.x : this.x;
    this.prevY = this.pressed ? at.y : this.y;
    const moved = Math.abs(at.x - this.x) + Math.abs(at.y - this.y) > 1;
    this.x = at.x;
    this.y = at.y;
    if (this.pressed || (moved && !this.tracker.isTouch())) this.keyboard = false;
    if (KEY_CODES.some(k => this.tracker.justPressed(k))) this.keyboard = true;
  }

  key(...codes: string[]): boolean {
    return this.armed && codes.some(c => this.tracker.justPressed(c));
  }

  held(code: string): boolean {
    return this.armed && this.tracker.isDown(code);
  }

  confirm(): boolean {
    return this.key('Space', 'Enter', 'NumpadEnter');
  }

  back(): boolean {
    return this.key('Backspace', 'KeyX');
  }

  /** The direction tapped this frame, as a unit step. */
  arrow(): [number, number] | null {
    if (this.key('ArrowUp', 'KeyW', 'Numpad8')) return [0, -1];
    if (this.key('ArrowDown', 'KeyS', 'Numpad2')) return [0, 1];
    if (this.key('ArrowLeft', 'KeyA', 'Numpad4')) return [-1, 0];
    if (this.key('ArrowRight', 'KeyD', 'Numpad6')) return [1, 0];
    return null;
  }

  disarm(): void {
    this.armed = false;
    this.tracker.reset();
    this.pressed = this.released = this.down = false;
  }
}

export interface Button {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  label?: string;
  sub?: string;
  disabled?: boolean;
  tone?: 'dark' | 'light' | 'lit';
  /** Drawn by the screen itself; this only takes the input. */
  bare?: boolean;
  run: () => void;
}

export const inside = (
  b: { x: number; y: number; w: number; h: number },
  x: number,
  y: number
): boolean => x >= b.x && y >= b.y && x <= b.x + b.w && y <= b.y + b.h;

/** The next button in the direction pressed, favouring what lies straight on. */
export function neighbourButton(
  buttons: readonly Button[],
  from: Button,
  dx: number,
  dy: number
): Button | null {
  let best: Button | null = null;
  let score = Infinity;
  for (const b of buttons) {
    if (b === from || b.disabled) continue;
    const ox = b.x + b.w / 2 - (from.x + from.w / 2);
    const oy = b.y + b.h / 2 - (from.y + from.h / 2);
    const along = ox * dx + oy * dy;
    if (along <= 2) continue;
    const across = Math.abs(ox * dy) + Math.abs(oy * dx);
    const s = along + across * 2.2;
    if (s < score) {
      score = s;
      best = b;
    }
  }
  return best;
}

export interface Host {
  save: SaveData;
  input: Input;
  sounds: Sounds;
  /** Seconds since the game began, for idle motion. */
  readonly clock: number;
  /** The canvas height when the page stands upright on a phone, else null. */
  readonly tall: number | null;
  persist(): void;
  go(screen: Screen): void;
  /** Enter wherever the save says the player is. */
  enter(): void;
  award(score: number, pickups?: number): void;
  stat(type: string, value: number): void;
  /** Bank the session with the arcade. */
  bank(outcome: 'completed' | 'died'): void;
  /** The run has ended: no button works any more, so none is drawn. */
  readonly over: boolean;
  seed(): number;
}

export abstract class Screen {
  private focusId: string | null = null;
  private pressedId: string | null = null;
  protected age = 0;

  constructor(protected readonly host: Host) {}

  abstract buttons(): Button[];
  abstract draw(ctx: Ctx): void;

  update(dt: number): void {
    this.age += dt;
    this.handleButtons();
  }

  /** The page changed shape: drop whatever was half done at the old one. */
  resized(): void {
    this.pressedId = null;
  }

  /** True if a button took this frame's input. */
  protected handleButtons(arrows = true, confirm = true): boolean {
    const { input } = this.host;
    const all = this.buttons();
    if (input.pressed) {
      this.pressedId =
        all.find(b => !b.disabled && inside(b, input.x, input.y))?.id ?? null;
      if (this.pressedId) return true;
    }
    if (input.released && this.pressedId) {
      const hit = all.find(b => b.id === this.pressedId);
      this.pressedId = null;
      if (hit && !hit.disabled && inside(hit, input.x, input.y)) {
        this.fire(hit);
      }
      return true;
    }
    const focus = all.find(b => b.id === this.focusId && !b.disabled);
    if (arrows) {
      const dir = input.arrow();
      if (dir) {
        const next = focus
          ? neighbourButton(all, focus, dir[0], dir[1])
          : all.find(b => !b.disabled);
        if (next) this.focusId = next.id;
        return true;
      }
    }
    if (confirm && input.confirm()) {
      const hit = focus ?? all.find(b => !b.disabled);
      if (hit) {
        this.focusId = hit.id;
        this.fire(hit);
        return true;
      }
    }
    return false;
  }

  private fire(b: Button): void {
    this.host.sounds.play('wood', 0.7);
    b.run();
  }

  focus(id: string): void {
    this.focusId = id;
  }

  get focused(): string | null {
    return this.focusId;
  }

  protected isHot(b: Button): boolean {
    const { input } = this.host;
    if (b.disabled) return false;
    if (input.keyboard) {
      const all = this.buttons();
      const focus = all.find(x => x.id === this.focusId && !x.disabled);
      return (focus ?? all.find(x => !x.disabled))?.id === b.id;
    }
    return inside(b, input.x, input.y);
  }

  protected drawButtons(ctx: Ctx): void {
    if (this.host.over) return;
    for (const b of this.buttons()) {
      const hot = this.isHot(b);
      if (b.bare) {
        if (hot && this.host.input.keyboard) {
          glow(ctx, b.x + b.w / 2, b.y + b.h / 2, Math.max(b.w, b.h) * 0.75, INK.lamp, 0.45);
        }
        continue;
      }
      const tone = hot ? 'lit' : (b.tone ?? 'dark');
      ctx.save();
      if (b.disabled) ctx.globalAlpha = getPlayerSettings().highContrast ? 0.75 : 0.45;
      if (hot) glow(ctx, b.x + b.w / 2, b.y + b.h / 2, b.w * 0.6, INK.lamp, 0.3);
      tag(ctx, b.x, b.y, b.w, b.h, tone);
      const color = tone === 'light' ? INK.black : INK.paper;
      const mid = b.y + b.h / 2;
      // Two lines need a tall button; otherwise the label alone speaks.
      const sub = b.sub && b.h >= 60 ? b.sub : null;
      // Upright, the same words are set larger for a 320px screen.
      const tall = this.host.tall !== null;
      if (b.label) {
        text(ctx, b.label, b.x + b.w / 2, mid + (sub ? (tall ? -6 : -4) : tall ? 11 : 7), {
          size: tall ? 32 : 21,
          align: 'center',
          color,
          shadow: tone !== 'light',
        });
      }
      if (sub) {
        text(ctx, sub, b.x + b.w / 2, mid + (tall ? 30 : 21), {
          size: tall ? 28 : 20,
          weight: 500,
          align: 'center',
          color: tone === 'light' ? '#4a4252' : INK.paperDim,
          shadow: false,
        });
      }
      ctx.restore();
    }
  }
}
