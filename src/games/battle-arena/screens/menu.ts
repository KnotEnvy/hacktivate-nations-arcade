// Focus and hit areas for the in-game menus, shared by keys, pad, mouse and
// touch.

export interface Hot {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface MenuInput {
  left: boolean;
  right: boolean;
  up: boolean;
  down: boolean;
  confirm: boolean;
  pointer: { x: number; y: number };
  moved: boolean;
  clicked: boolean;
}

const inside = (h: Hot, p: { x: number; y: number }): boolean =>
  p.x >= h.x && p.x <= h.x + h.w && p.y >= h.y && p.y <= h.y + h.h;

/** The nearest area in a direction, preferring ones that line up. */
function step(hots: Hot[], from: Hot, dx: number, dy: number): Hot {
  let best = from;
  let bestScore = Infinity;
  for (const h of hots) {
    if (h === from) continue;
    const x = h.x + h.w / 2 - (from.x + from.w / 2);
    const y = h.y + h.h / 2 - (from.y + from.h / 2);
    const along = x * dx + y * dy;
    if (along <= 4) continue;
    const across = Math.abs(x * dy - y * dx);
    const score = along + across * 2.2;
    if (score < bestScore) {
      best = h;
      bestScore = score;
    }
  }
  return best;
}

export class Menu {
  focus = '';

  /** Returns the id chosen this frame, or null. */
  update(hots: Hot[], input: MenuInput): string | null {
    if (!hots.length) return null;
    let current = hots.find(h => h.id === this.focus);
    if (!current) {
      current = hots[0];
      this.focus = current.id;
    }
    if (input.moved || input.clicked) {
      const over = hots.find(h => inside(h, input.pointer));
      if (over) {
        this.focus = over.id;
        current = over;
        if (input.clicked) return over.id;
      }
    }
    const dx = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    const dy = dx ? 0 : (input.down ? 1 : 0) - (input.up ? 1 : 0);
    if (dx || dy) {
      this.focus = step(hots, current, dx, dy).id;
      return null;
    }
    return input.confirm ? current.id : null;
  }
}
