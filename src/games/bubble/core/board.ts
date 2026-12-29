// Which bubble sits where, what a landing pops and what then hangs loose.
// Everything resolves at once; the run paces how it is shown.

import { colsIn, hexDistance, key, neighbors, type Cell } from './geometry';

export const COLORS = [
  'red',
  'orange',
  'yellow',
  'green',
  'blue',
  'purple',
] as const;
export type Color = (typeof COLORS)[number];

export type Special = 'bomb' | 'rainbow' | 'lightning' | 'freeze' | 'star';

/** A grid bubble. Stone never matches; it only falls. */
export type Kind = Color | 'stone';

/** What leaves the launcher. */
export type Shot = Color | Special;

export const isColor = (value: string): value is Color =>
  (COLORS as readonly string[]).includes(value);

export interface Placed extends Cell {
  kind: Kind;
}

export interface Outcome {
  /** Popped bubbles, nearest the landing first. */
  popped: Array<Placed & { dist: number }>;
  dropped: Placed[];
}

export class Board {
  private readonly cells = new Map<number, Placed>();

  get size(): number {
    return this.cells.size;
  }

  get(r: number, c: number): Placed | undefined {
    return this.cells.get(key(r, c));
  }

  set(r: number, c: number, kind: Kind): void {
    this.cells.set(key(r, c), { r, c, kind });
  }

  remove(r: number, c: number): void {
    this.cells.delete(key(r, c));
  }

  clear(): void {
    this.cells.clear();
  }

  all(): Placed[] {
    return [...this.cells.values()];
  }

  clone(): Board {
    const copy = new Board();
    for (const b of this.cells.values()) copy.set(b.r, b.c, b.kind);
    return copy;
  }

  colors(): Color[] {
    const seen = new Set<Kind>();
    for (const b of this.cells.values()) seen.add(b.kind);
    return COLORS.filter(color => seen.has(color));
  }

  /** Bubbles still to be freed: everything that is not stone. */
  get colored(): number {
    let n = 0;
    for (const b of this.cells.values()) if (b.kind !== 'stone') n++;
    return n;
  }

  get lowestRow(): number {
    let row = -1;
    for (const b of this.cells.values()) if (b.r > row) row = b.r;
    return row;
  }

  /** A landing cell must hang from the ceiling or touch a bubble. */
  attaches({ r, c }: Cell): boolean {
    if (this.get(r, c)) return false;
    return r === 0 || neighbors(r, c).some(n => this.get(n.r, n.c));
  }

  cluster(r: number, c: number): Placed[] {
    const start = this.get(r, c);
    if (!start) return [];
    const out = [start];
    const seen = new Set([key(r, c)]);
    for (let i = 0; i < out.length; i++) {
      for (const n of neighbors(out[i].r, out[i].c)) {
        const next = this.get(n.r, n.c);
        if (!next || next.kind !== start.kind || seen.has(key(n.r, n.c))) {
          continue;
        }
        seen.add(key(n.r, n.c));
        out.push(next);
      }
    }
    return out;
  }

  /** Bubbles with no chain up to the ceiling. */
  floating(): Placed[] {
    const held = new Set<number>();
    const queue: Placed[] = [];
    for (let c = 0; c < colsIn(0); c++) {
      const b = this.get(0, c);
      if (b) {
        held.add(key(0, c));
        queue.push(b);
      }
    }
    for (let i = 0; i < queue.length; i++) {
      for (const n of neighbors(queue[i].r, queue[i].c)) {
        const next = this.get(n.r, n.c);
        if (next && !held.has(key(n.r, n.c))) {
          held.add(key(n.r, n.c));
          queue.push(next);
        }
      }
    }
    return this.all().filter(b => !held.has(key(b.r, b.c)));
  }

  private special(type: Special, at: Cell, struck: Placed | null): Placed[] {
    const all = this.all();
    if (type === 'bomb') return all.filter(b => hexDistance(at, b) <= 2);
    if (type === 'lightning') return all.filter(b => b.r === at.r);
    if (type === 'freeze') return all.filter(b => hexDistance(at, b) <= 1);
    if (type === 'star') {
      // Six straight rays, three bubbles long.
      return all.filter(b => {
        const d = hexDistance(at, b);
        return d <= 3 && onRay(at, b);
      });
    }
    // Prism: every bubble of the colour it struck.
    let color = struck && struck.kind !== 'stone' ? struck.kind : null;
    if (!color) {
      let best = 0;
      for (const candidate of this.colors()) {
        const n = all.filter(b => b.kind === candidate).length;
        if (n > best) {
          best = n;
          color = candidate;
        }
      }
    }
    return all.filter(b => b.kind === color);
  }

  /** Land a shot in `cell` and resolve it. `struck` is what it flew into. */
  land(shot: Shot, cell: Cell, struck: Placed | null = null): Outcome {
    let popped: Placed[] = [];
    if (isColor(shot)) {
      this.set(cell.r, cell.c, shot);
      const group = this.cluster(cell.r, cell.c);
      if (group.length >= 3) popped = group;
    } else {
      // Specials act on the board and vanish with what they pop.
      popped = this.special(shot, cell, struck);
      popped.push({ r: cell.r, c: cell.c, kind: 'stone' });
    }
    if (!popped.length) return { popped: [], dropped: [] };
    for (const b of popped) this.remove(b.r, b.c);
    const dropped = this.floating();
    for (const b of dropped) this.remove(b.r, b.c);
    return {
      popped: popped
        .map(b => ({ ...b, dist: hexDistance(cell, b) }))
        .sort((a, b) => a.dist - b.dist),
      dropped,
    };
  }
}

function onRay(a: Cell, b: Cell): boolean {
  const q = (cell: Cell) => cell.c - (cell.r - (cell.r & 1)) / 2;
  const dq = q(b) - q(a);
  const dr = b.r - a.r;
  return dq === 0 || dr === 0 || dq + dr === 0;
}
