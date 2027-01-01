// Tap regions. Each screen records them as it draws, so a region can never
// disagree with what the player is looking at.

export type UiAction =
  /** Press a key for one frame. */
  | { kind: 'key'; code: string }
  /** Keep a key down while the pointer stays on the region. */
  | { kind: 'hold'; code: string }
  /** Move the current screen's cursor. */
  | { kind: 'select'; index: number };

interface Region {
  x: number;
  y: number;
  w: number;
  h: number;
  action: UiAction;
}

export class UiHits {
  private regions: Region[] = [];
  /** The last pointer was a finger: screens word their hints for touch. */
  touch = false;
  /** The canvas being drawn on: 600, or taller on an upright phone. */
  height = 600;

  /** An upright phone: the pages and the HUD take their tall layouts. */
  get tall(): boolean {
    return this.height > 600;
  }

  clear(): void {
    this.regions = [];
  }

  add(x: number, y: number, w: number, h: number, action: UiAction): void {
    this.regions.push({ x, y, w, h, action });
  }

  /** Topmost region under the point. */
  at(x: number, y: number): UiAction | null {
    for (let i = this.regions.length - 1; i >= 0; i--) {
      const r = this.regions[i];
      if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) return r.action;
    }
    return null;
  }

  all(): readonly Region[] {
    return this.regions;
  }
}
