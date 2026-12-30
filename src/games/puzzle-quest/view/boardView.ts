// The window the game is played in: where each pane of glass is right now,
// which may lag a beat behind where the rules say it is.

import { dimScenery, mark } from '@/games/shared/fx/comfort';
import { getPlayerSettings } from '@/lib/playerSettings';
import { CELLS, SIZE, colOf, rowOf, type Board, type CascadeStep, type Gem } from '../logic/board';
import { gemSprite, specialSprite } from '../render/gems';
import { LayerCache, stamp, type Layer } from '../render/cache';
import { goldBorder, quatrefoil } from '../render/ornaments';
import { GEM_COLORS, GOLD_LIGHT, LEAD } from '../render/theme';

type Ctx = CanvasRenderingContext2D;

export const CELL = 52;
export const BOARD_X = 192;
export const BOARD_Y = 56;
export const BOARD_PX = CELL * SIZE;

const GRAVITY = 4600;
const SWAP_TIME = 0.13;
const CLEAR_TIME = 0.15;

export const cellX = (i: number): number => BOARD_X + colOf(i) * CELL + CELL / 2;
export const cellY = (i: number): number => BOARD_Y + rowOf(i) * CELL + CELL / 2;

export function cellAt(x: number, y: number): number | null {
  const col = Math.floor((x - BOARD_X) / CELL);
  const row = Math.floor((y - BOARD_Y) / CELL);
  return col >= 0 && col < SIZE && row >= 0 && row < SIZE ? row * SIZE + col : null;
}

interface Tile {
  gem: Gem;
  /** Centre of the piece, logical pixels. */
  x: number;
  y: number;
  vy: number;
  /** Seconds of squash left after landing. */
  land: number;
  flash: number;
}

interface Dying {
  gem: Gem;
  x: number;
  y: number;
  t: number;
}

const cache = new LayerCache(4);

/** `gilt` is how far the frame reaches past the panes on each side. */
const frameLayer = (gilt: number): Layer =>
  cache.get(`frame:${gilt}`, BOARD_PX + gilt * 2, BOARD_PX + gilt * 2, c => {
    const lead = Math.min(3, Math.floor(gilt / 3));
    goldBorder(c, 1, 1, BOARD_PX + gilt * 2 - 2, BOARD_PX + gilt * 2 - 2, gilt - lead - 1);
    c.fillStyle = LEAD;
    c.fillRect(gilt - lead, gilt - lead, BOARD_PX + lead * 2, BOARD_PX + lead * 2);
    for (let i = 0; i < CELLS; i++) {
      const x = gilt + colOf(i) * CELL;
      const y = gilt + rowOf(i) * CELL;
      const dark = (rowOf(i) + colOf(i)) % 2 === 0;
      c.fillStyle = dark ? '#171d3f' : '#1f2752';
      c.fillRect(x + 1, y + 1, CELL - 2, CELL - 2);
      // Each square is its own quarry of old glass.
      c.fillStyle = dark ? 'rgba(90,110,200,0.10)' : 'rgba(140,160,240,0.10)';
      c.beginPath();
      c.moveTo(x + 1, y + 1);
      c.lineTo(x + CELL - 1, y + 1);
      c.lineTo(x + 1, y + CELL - 1);
      c.closePath();
      c.fill();
      c.strokeStyle = 'rgba(215,167,60,0.22)';
      c.lineWidth = 1;
      c.strokeRect(x + 2.5, y + 2.5, CELL - 5, CELL - 5);
    }
    if (gilt < 16) return;
    const m = BOARD_PX + 32;
    for (const [x, y] of [[8, 8], [m - 8, 8], [8, m - 8], [m - 8, m - 8]]) quatrefoil(c, x, y, 9, GOLD_LIGHT);
    for (const [x, y] of [[m / 2, 7], [m / 2, m - 7], [7, m / 2], [m - 7, m / 2]]) quatrefoil(c, x, y, 7, GOLD_LIGHT);
  });

export class BoardView {
  private tiles: Tile[] = [];
  private dying: Dying[] = [];
  private swapping: { a: number; b: number; t: number; back: boolean } | null = null;
  private clearing = 0;

  constructor(board: Board) {
    this.sync(board);
  }

  /** Snap to the rules' board, keeping pieces that are already in place. */
  sync(board: Board): void {
    this.tiles = board.cells.map((gem, i) => ({
      gem,
      x: cellX(i),
      y: cellY(i),
      vy: 0,
      land: 0,
      flash: 0,
    }));
    this.dying.length = 0;
    this.swapping = null;
    this.clearing = 0;
  }

  gemAt(i: number): Gem {
    return this.tiles[i].gem;
  }

  /** Slide two pieces past each other; `back` returns them (a refused swap). */
  swap(a: number, b: number, back = false): void {
    this.swapping = { a, b, t: 0, back };
  }

  step(step: CascadeStep): void {
    for (const { index } of step.cleared) {
      const tile = this.tiles[index];
      this.dying.push({ gem: tile.gem, x: tile.x, y: tile.y, t: 0 });
    }
    this.clearing = CLEAR_TIME;
    const next: Array<Tile | undefined> = this.tiles.slice();
    for (const { index } of step.cleared) next[index] = undefined;
    for (const { index, gem } of step.created) {
      next[index] = { gem, x: cellX(index), y: cellY(index), vy: 0, land: 0, flash: 0.35 };
    }
    for (const fall of step.falls) {
      const tile = next[fall.from]!;
      next[fall.to] = tile;
      next[fall.from] = undefined;
    }
    for (const spawn of step.spawns) {
      next[spawn.to] = {
        gem: spawn.gem,
        x: cellX(spawn.to),
        y: cellY(spawn.to) - spawn.drop * CELL,
        vy: 0,
        land: 0,
        flash: 0,
      };
    }
    this.tiles = next as Tile[];
  }

  transform(cells: ReadonlyArray<{ index: number; gem: Gem }>): void {
    for (const { index, gem } of cells) {
      this.tiles[index].gem = gem;
      this.tiles[index].flash = 0.35;
    }
  }

  reshuffle(cells: readonly Gem[]): void {
    const from = new Map(this.tiles.map(t => [t.gem.id, t]));
    this.tiles = cells.map((gem, i) => {
      const old = from.get(gem.id);
      return { gem, x: cellX(i), y: old ? cellY(i) - CELL * (1 + (colOf(i) % 3)) : cellY(i) - CELL * 4, vy: 0, land: 0, flash: 0 };
    });
  }

  /** Advances motion. True while something is still on its way. */
  update(dt: number, onLand: () => void): boolean {
    let busy = false;
    let landed = false;
    for (const d of this.dying) d.t += dt;
    this.dying = this.dying.filter(d => d.t < CLEAR_TIME + 0.02);
    for (const tile of this.tiles) {
      if (tile.flash > 0) tile.flash = Math.max(0, tile.flash - dt);
      if (tile.land > 0) tile.land = Math.max(0, tile.land - dt);
    }
    if (this.swapping) {
      const s = this.swapping;
      s.t += dt;
      if (s.t >= SWAP_TIME * (s.back ? 2 : 1)) {
        if (!s.back) {
          const t = this.tiles[s.a];
          this.tiles[s.a] = this.tiles[s.b];
          this.tiles[s.b] = t;
        }
        for (const i of [s.a, s.b]) {
          this.tiles[i].x = cellX(i);
          this.tiles[i].y = cellY(i);
        }
        this.swapping = null;
      } else {
        const phase = s.t / SWAP_TIME;
        const k = phase > 1 ? 2 - phase : phase;
        const e = k * k * (3 - 2 * k);
        const [a, b] = [this.tiles[s.a], this.tiles[s.b]];
        a.x = cellX(s.a) + (cellX(s.b) - cellX(s.a)) * e;
        a.y = cellY(s.a) + (cellY(s.b) - cellY(s.a)) * e;
        b.x = cellX(s.b) + (cellX(s.a) - cellX(s.b)) * e;
        b.y = cellY(s.b) + (cellY(s.a) - cellY(s.b)) * e;
        return true;
      }
    }
    // Pieces wait a moment for the cleared glass to break before they drop.
    if (this.clearing > 0) {
      this.clearing -= dt;
      if (this.clearing > CLEAR_TIME * 0.4) return true;
      busy = true;
    }
    for (let i = 0; i < this.tiles.length; i++) {
      const tile = this.tiles[i];
      const rest = cellY(i);
      if (tile.y >= rest) continue;
      busy = true;
      tile.vy += GRAVITY * dt;
      tile.y += tile.vy * dt;
      if (tile.y >= rest) {
        tile.y = rest;
        if (tile.vy > 420) landed = true;
        tile.land = tile.vy > 300 ? 0.12 : 0;
        tile.vy = 0;
      }
    }
    if (landed) onLand();
    return busy;
  }

  draw(c: Ctx, time: number, gilt = 16): void {
    stamp(c, frameLayer(gilt), BOARD_X - gilt, BOARD_Y - gilt);
    c.save();
    c.beginPath();
    c.rect(BOARD_X, BOARD_Y, BOARD_PX, BOARD_PX);
    c.clip();
    // High contrast: the old glass goes dark so the pieces stand off it.
    dimScenery(c, BOARD_X, BOARD_Y, BOARD_PX, BOARD_PX, 0.65);
    const { reducedMotion, flashes } = getPlayerSettings();
    for (const tile of this.tiles) {
      const squash = tile.land > 0 && !reducedMotion ? Math.sin((tile.land / 0.12) * Math.PI) * 0.14 : 0;
      const w = CELL * (1 + squash);
      const h = CELL * (1 - squash);
      const x = tile.x - w / 2;
      const y = tile.y - h / 2 + (CELL - h) / 2;
      const { type, special } = tile.gem;
      c.drawImage(gemSprite(type).canvas, x, y, w, h);
      if (special !== 'none') {
        const pulse = reducedMotion ? 1 : 1 + Math.sin(time * 5 + tile.x) * 0.04;
        c.drawImage(specialSprite(special).canvas, tile.x - (w * pulse) / 2, tile.y - (h * pulse) / 2, w * pulse, h * pulse);
      }
      if (tile.flash > 0) {
        c.beginPath();
        c.arc(tile.x, tile.y, CELL * 0.46, 0, Math.PI * 2);
        if (flashes) {
          c.globalAlpha = Math.min(1, tile.flash * 2.6);
          c.fillStyle = 'rgba(255,240,190,0.55)';
          c.fill();
          c.globalAlpha = 1;
        } else {
          // Flashes off: new glass is ringed instead of lit.
          c.strokeStyle = GOLD_LIGHT;
          c.lineWidth = 3;
          c.stroke();
        }
      }
      if (special !== 'none') mark(c, 'pickup', tile.x, tile.y, CELL * 0.45);
      else if (type === 'blot') mark(c, 'danger', tile.x, tile.y, CELL * 0.42);
    }
    for (const d of this.dying) {
      const k = Math.min(1, d.t / CLEAR_TIME);
      const swell = reducedMotion ? 0 : 0.25 * Math.sin(k * Math.PI);
      const size = CELL * (1 + swell - k * k);
      if (size <= 0) continue;
      c.drawImage(gemSprite(d.gem.type).canvas, d.x - size / 2, d.y - size / 2, size, size);
      // The pane shrinking says it went; the light over it is the flash.
      if (!flashes) continue;
      c.globalAlpha = (1 - k) * 0.85;
      c.fillStyle = GEM_COLORS[d.gem.type].lit;
      c.beginPath();
      c.arc(d.x, d.y, size * 0.4, 0, Math.PI * 2);
      c.fill();
      c.globalAlpha = 1;
    }
    c.restore();
  }
}
