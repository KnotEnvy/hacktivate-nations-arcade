// Focus and activation for the in-game menus: arrows or WASD move, a fresh
// press confirms, and mouse or touch can press any item directly.

import type { PressTracker } from '@/games/shared/input/PressTracker';

type Ctx = CanvasRenderingContext2D;

export interface Item {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  /** Still focusable, so the reason it is shut can be read. */
  disabled?: boolean;
  draw(ctx: Ctx, focused: boolean): void;
}

export interface Screen {
  items: Item[];
  /** Item focused when the screen opens. */
  first?: string;
  /** Item activated by the back keys. */
  back?: string;
  paint(ctx: Ctx, focus: Item | undefined): void;
}

export type MenuEvent = { type: 'activate' | 'deny'; id: string } | { type: 'move' } | null;

const CONFIRM = ['Space', 'Enter', 'KeyZ', 'KeyJ', 'KeyX'];
const BACK = ['Backspace', 'KeyC', 'KeyL'];
const DIRECTIONS: Record<string, readonly [number, number]> = {
  ArrowLeft: [-1, 0],
  KeyA: [-1, 0],
  ArrowRight: [1, 0],
  KeyD: [1, 0],
  ArrowUp: [0, -1],
  KeyW: [0, -1],
  ArrowDown: [0, 1],
  KeyS: [0, 1],
};

const inside = (item: Item, p: { x: number; y: number }): boolean =>
  p.x >= item.x && p.x <= item.x + item.w && p.y >= item.y && p.y <= item.y + item.h;

/**
 * The nearest item in a direction, favouring ones roughly in line. With nothing
 * further that way, the far end of the same line: menus wrap.
 */
function neighbour(items: Item[], from: Item, dx: number, dy: number): Item | undefined {
  let best: Item | undefined;
  let bestCost = Infinity;
  let round: Item | undefined;
  let roundCost = Infinity;
  for (const item of items) {
    if (item === from) continue;
    const ox = item.x + item.w / 2 - (from.x + from.w / 2);
    const oy = item.y + item.h / 2 - (from.y + from.h / 2);
    const along = ox * dx + oy * dy;
    const across = Math.abs(ox * dy) + Math.abs(oy * dx);
    const cost = along + across * 2.5;
    if (along > 4) {
      if (cost < bestCost) {
        best = item;
        bestCost = cost;
      }
    } else if (along < -4 && cost < roundCost) {
      // Behind, so `along` is negative and the farthest costs least.
      round = item;
      roundCost = cost;
    }
  }
  return best ?? round;
}

export class Menu {
  private focus = '';
  private pointer = { x: -1, y: -1 };
  private pressedOn = '';

  open(screen: Screen): void {
    this.focus = screen.first ?? screen.items[0]?.id ?? '';
    this.pressedOn = '';
  }

  focused(screen: Screen): Item | undefined {
    return screen.items.find(i => i.id === this.focus) ?? screen.items[0];
  }

  private activate(item: Item | undefined): MenuEvent {
    if (!item) return null;
    return { type: item.disabled ? 'deny' : 'activate', id: item.id };
  }

  update(screen: Screen, keys: ReadonlySet<string>, press: PressTracker): MenuEvent {
    const current = this.focused(screen);
    if (!current) return null;
    this.focus = current.id;

    const at = press.pointerPosition();
    const moved = at.x !== this.pointer.x || at.y !== this.pointer.y;
    this.pointer = at;
    const under = screen.items.find(i => inside(i, at));
    if (press.pointerJustPressed()) {
      this.pressedOn = under?.id ?? '';
      if (under) this.focus = under.id;
    } else if (moved && under && !press.isTouch() && under.id !== this.focus) {
      this.focus = under.id;
      return { type: 'move' };
    }
    if (press.pointerJustReleased()) {
      const hit = under && under.id === this.pressedOn ? under : undefined;
      this.pressedOn = '';
      if (hit) return this.activate(hit);
    }

    for (const code of keys) {
      if (BACK.includes(code) && screen.back) {
        return this.activate(screen.items.find(i => i.id === screen.back));
      }
      if (CONFIRM.includes(code)) return this.activate(current);
      const dir = DIRECTIONS[code];
      if (dir) {
        const next = neighbour(screen.items, current, dir[0], dir[1]);
        if (next) {
          this.focus = next.id;
          return { type: 'move' };
        }
      }
    }
    return null;
  }
}
