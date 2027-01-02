// The bowler's hands: where to stand, where to aim, how much hook, and the
// swing meter. Keys, mouse and touch all end up here.

import type { PressTracker } from '@/games/shared/input/PressTracker';
import { LANE_HALF } from '../logic/oil';
import { ARROW_Z } from '../logic/physics';
import { boardOf, boardX } from '../logic/boards';
import { project, unproject } from '../render/camera';
import type { Setting } from '../render/hud';
import { buttonAt, type Button } from '../ui/buttons';

export const CONFIRM = ['Space', 'Enter'];
/** A press held this long throws on release; a shorter tap leaves the swing going. */
const HOLD = 0.25;
/** Seconds for the meter to climb from empty to full. */
const SWEEP = 1.05;
const SETTINGS: Setting[] = ['stand', 'aim', 'spin'];
/** A drag starting nearer than this far down the lane moves the feet. */
const FEET_Z = 113.3;

/** The part of the picture that is the lane, for dragging. */
export interface LaneArea {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

export const WIDE_LANE: LaneArea = { left: 208, right: 596, top: 200, bottom: 600 };

export type ControlEvent =
  | { kind: 'swing' }
  | { kind: 'throw'; power: number }
  | { kind: 'cancel' }
  | { kind: 'ball' }
  | { kind: 'tick' };

const clampBoard = (n: number): number => Math.max(3, Math.min(37, n));
export const snap = (x: number): number => boardX(clampBoard(boardOf(x)));

export class Controls {
  stance = boardX(18);
  target = boardX(17);
  hook = 2;
  selected: Setting = 'stand';
  meter: number | null = null;
  private direction = 1;
  private holding = false;
  private held = 0;
  private drag: 'stance' | 'aim' | null = null;
  private repeatFor: string | null = null;
  private repeatIn = 0;

  reset(): void {
    this.stance = boardX(18);
    this.target = boardX(17);
    this.hook = 2;
    this.selected = 'stand';
    this.rest();
  }

  /** Lets go of the swing and any drag, keeping the chosen line. */
  rest(): void {
    this.meter = null;
    this.holding = false;
    this.drag = null;
    this.repeatFor = null;
  }

  /** `direction` is the way the arrow points: -1 left, 1 right. */
  private nudge(setting: Setting, direction: -1 | 1): boolean {
    this.selected = setting;
    if (setting === 'spin') {
      // Positive hook bends left.
      const next = Math.max(-5, Math.min(5, this.hook - direction));
      const moved = next !== this.hook;
      this.hook = next;
      return moved;
    }
    const key = setting === 'stand' ? 'stance' : 'target';
    const next = boardX(clampBoard(boardOf(this[key]) - direction));
    const moved = next !== this[key];
    this[key] = next;
    return moved;
  }

  private dragTo(x: number, y: number): void {
    const at = unproject(x, y);
    if (this.drag === 'stance') {
      this.stance = snap(at.x);
    } else if (this.drag === 'aim' && at.z > 40) {
      // Carry the line through the finger down to the arrows.
      const through = this.stance + ((at.x - this.stance) * ARROW_Z) / at.z;
      this.target = snap(Math.max(-LANE_HALF, Math.min(LANE_HALF, through)));
    }
  }

  /** The finger let go of the lane, as when the phone turns under it. */
  drop(): void {
    this.drag = null;
    this.repeatFor = null;
  }

  /** One frame of input while lining up a ball. */
  aim(press: PressTracker, dt: number, buttons: Button[], lane: LaneArea = WIDE_LANE): ControlEvent | null {
    const key = (codes: string[]) => press.anyJustPressed(codes);
    if (key(CONFIRM)) return this.swing();
    if (key(['KeyB'])) return { kind: 'ball' };
    let tick = false;

    const move = (key(['ArrowDown', 'KeyS']) ? 1 : 0) - (key(['ArrowUp', 'KeyW']) ? 1 : 0);
    if (move) {
      this.selected = SETTINGS[(SETTINGS.indexOf(this.selected) + move + SETTINGS.length) % SETTINGS.length];
      tick = true;
    }

    // Left and right, with a repeat when held.
    const left = press.isDown('ArrowLeft') || press.isDown('KeyA');
    const right = press.isDown('ArrowRight') || press.isDown('KeyD');
    if (key(['ArrowLeft', 'KeyA'])) tick = this.startRepeat('left', -1) || tick;
    else if (key(['ArrowRight', 'KeyD'])) tick = this.startRepeat('right', 1) || tick;

    if (press.pointerJustPressed()) {
      const at = press.pointerPosition();
      const hit = buttonAt(buttons, at.x, at.y);
      if (hit?.id === 'bowl') return this.swing();
      if (hit?.id === 'ball') return { kind: 'ball' };
      if (hit) {
        const setting = hit.id.slice(0, -1) as Setting;
        tick = this.startRepeat(hit.id, hit.id.endsWith('+') ? 1 : -1, setting) || tick;
      } else if (at.y > lane.top && at.y < lane.bottom && at.x > lane.left && at.x < lane.right) {
        this.drag = at.y > project(0, 0, FEET_Z).y ? 'stance' : 'aim';
      }
    }
    if (this.drag) {
      if (press.pointerDown()) {
        const before = this.stance + this.target * 100;
        const at = press.pointerPosition();
        this.dragTo(at.x, at.y);
        this.selected = this.drag === 'stance' ? 'stand' : 'aim';
        tick = tick || before !== this.stance + this.target * 100;
      } else {
        this.drag = null;
      }
    }

    if (this.repeatFor) {
      const still =
        this.repeatFor === 'left' ? left : this.repeatFor === 'right' ? right : press.pointerDown();
      if (!still) {
        this.repeatFor = null;
      } else {
        this.repeatIn -= dt;
        if (this.repeatIn <= 0) {
          this.repeatIn = 0.08;
          tick = this.nudge(this.repeatSetting, this.repeatStep) || tick;
        }
      }
    }
    return tick ? { kind: 'tick' } : null;
  }

  private repeatSetting: Setting = 'stand';
  private repeatStep: -1 | 1 = 1;

  private startRepeat(source: string, step: number, setting: Setting = this.selected): boolean {
    this.repeatFor = source;
    this.repeatIn = 0.32;
    this.repeatSetting = setting;
    this.repeatStep = step > 0 ? 1 : -1;
    return this.nudge(setting, this.repeatStep);
  }

  private swing(): ControlEvent {
    this.rest();
    this.meter = 0;
    this.direction = 1;
    this.holding = true;
    this.held = 0;
    return { kind: 'swing' };
  }

  /** One frame of the swing: run the meter and watch for the release. */
  swinging(press: PressTracker, dt: number): ControlEvent | null {
    if (this.meter === null) return null;
    if (press.justPressed('Backspace') || press.rightJustPressed()) {
      this.meter = null;
      return { kind: 'cancel' };
    }
    const down = press.pointerDown() || CONFIRM.some(c => press.isDown(c));
    if (this.holding) {
      if (down) {
        this.held += dt;
      } else {
        this.holding = false;
        if (this.held >= HOLD) return this.throwNow();
      }
    } else if (press.pointerJustPressed() || press.anyJustPressed(CONFIRM)) {
      return this.throwNow();
    }
    this.meter += (this.direction * dt) / SWEEP;
    if (this.meter >= 1) {
      this.meter = 1;
      this.direction = -1;
    } else if (this.meter <= 0) {
      this.meter = 0;
      this.direction = 1;
    }
    return null;
  }

  private throwNow(): ControlEvent {
    const power = this.meter ?? 0;
    this.meter = null;
    this.holding = false;
    return { kind: 'throw', power };
  }
}
