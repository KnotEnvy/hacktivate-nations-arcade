// The player's hands on one sheet: what is picked up, where it hovers, and how
// fast the clock runs. Turns intentions into world commands.

import { orient, grip } from '../content/pieces';
import { TOWERS } from '../content/towers';
import type { SfxName } from '../audio/sfx';
import { startWave, stepBattle } from '../sim/battle';
import { colOf, rowOf, cellAt } from '../sim/board';
import {
  COLS,
  ROWS,
  type Branch,
  type Crest,
  type Paint,
  type Piece,
  type SimEvent,
  type TargetMode,
  type Tower,
  type TowerKind,
} from '../sim/types';
import {
  buildTower,
  canLay,
  checkCells,
  chooseCrest,
  findPiece,
  footprint,
  hammer,
  layPiece,
  reroll,
  rotatePiece,
  sellTower,
  setTargetMode,
  shelve,
  towerAt,
  undo,
  upgradeTower,
  type Outcome,
  type Placement,
  type World,
} from '../sim/world';

export type Selection =
  | { kind: 'none' }
  | { kind: 'piece'; uid: number }
  | { kind: 'cell'; cell: number };

export interface BattleHooks {
  sound(name: SfxName): void;
  /** A build command changed the sheet between waves. */
  changed(world: World): void;
  /** A block went down on these squares, for the drawing to land it. */
  laid(cells: readonly number[], paint: Paint): void;
  marched(world: World): void;
  event(event: SimEvent): void;
  cleared(world: World): void;
  finished(world: World): void;
}

const STEP = 1 / 60;
const MODES: TargetMode[] = ['first', 'strong', 'close', 'weak'];

export interface Ghost {
  piece: Piece;
  cells: number[];
  check: Placement;
}

export class Battle {
  selection: Selection = { kind: 'none' };
  /** The square the held block is aimed at (its grip), or the key cursor. */
  aim: [number, number] = [6, 5];
  /** Whether the held block is shown on the sheet yet. */
  aimed = false;
  speed: 1 | 2 | 3 = 1;
  held = false;
  hammering = false;
  message: { text: string; bad: boolean; t: number } | null = null;
  private clock = 0;
  private cache: { key: string; ghost: Ghost | null } = {
    key: '',
    ghost: null,
  };

  constructor(
    readonly world: World,
    private readonly hooks: BattleHooks
  ) {}

  say(text: string, bad = false): void {
    this.message = { text, bad, t: 0 };
  }

  private refuse(why: string): void {
    this.say(why, true);
    this.hooks.sound('nope');
  }

  private run(outcome: Outcome, sound: SfxName): boolean {
    if (!outcome.ok) {
      this.refuse(outcome.why);
      return false;
    }
    this.message = null;
    this.hooks.sound(sound);
    this.hooks.changed(this.world);
    return true;
  }

  // ---- Choosing and aiming ---------------------------------------------

  heldPiece(): Piece | undefined {
    const s = this.selection;
    return s.kind === 'piece' ? findPiece(this.world, s.uid) : undefined;
  }

  tower(): Tower | undefined {
    const s = this.selection;
    return s.kind === 'cell' ? towerAt(this.world, s.cell) : undefined;
  }

  clear(): void {
    this.selection = { kind: 'none' };
    this.hammering = false;
    this.aimed = false;
  }

  pick(index: number): void {
    const piece = this.world.hand[index];
    if (piece) this.take(piece);
  }

  /** Pick a block up; pressing the one already held turns it. */
  private take(piece: Piece): void {
    const allowed = canLay(this.world);
    if (!allowed.ok) return this.refuse(allowed.why);
    this.hammering = false;
    if (this.selection.kind === 'piece' && this.selection.uid === piece.uid) {
      return this.rotate();
    }
    this.selection = { kind: 'piece', uid: piece.uid };
    this.hooks.sound('pick');
  }

  /** The shelf: swaps in the held block, or hands back the one set aside. */
  pressShelf(): void {
    const held = this.heldPiece();
    const shelved = this.world.shelf;
    if (held && held !== shelved) this.setAside();
    else if (shelved) this.take(shelved);
    else this.say('Hold a block, then set it here');
  }

  setAside(): void {
    const held = this.heldPiece();
    if (!held || held === this.world.shelf) return;
    if (this.run(shelve(this.world, held.uid), 'turn')) this.clear();
  }

  /** Step through the drawer and the shelf, for pads and keys. */
  nextPiece(): void {
    const { hand, shelf } = this.world;
    const all = shelf ? [...hand, shelf] : hand;
    const held = this.heldPiece();
    const next = all[(held ? all.indexOf(held) + 1 : 0) % all.length];
    if (next) this.take(next);
  }

  rotate(): void {
    const piece = this.heldPiece();
    if (!piece) return;
    rotatePiece(this.world, piece.uid);
    this.hooks.sound('turn');
  }

  aimAt(col: number, row: number): void {
    this.aim = [
      Math.max(0, Math.min(COLS - 1, col)),
      Math.max(0, Math.min(ROWS - 1, row)),
    ];
    this.aimed = true;
  }

  nudge(dc: number, dr: number): void {
    // The first press shows the block where it is; later ones move it.
    if (!this.aimed && this.selection.kind === 'piece') this.aimed = true;
    else this.aimAt(this.aim[0] + dc, this.aim[1] + dr);
  }

  /** Where the held block would land, or null when nothing is aimed. */
  ghost(): Ghost | null {
    const piece = this.heldPiece();
    if (!piece || !this.aimed) return null;
    const w = this.world;
    // Marching toys move, so a standing block is re-checked ten times a second.
    const moving = w.phase === 'wave' ? Math.floor(w.time * 10) : 0;
    const key = `${piece.uid}:${piece.rot}:${this.aim}:${w.version}:${moving}:${w.lays}`;
    if (this.cache.key === key) return this.cache.ghost;
    const shape = orient(piece.shape, piece.rot);
    const [gc, gr] = grip(shape);
    const width = Math.max(...shape.map(c => c[0])) + 1;
    const height = Math.max(...shape.map(c => c[1])) + 1;
    const col = Math.max(0, Math.min(COLS - width, this.aim[0] - gc));
    const row = Math.max(0, Math.min(ROWS - height, this.aim[1] - gr));
    const cells = footprint(piece.shape, piece.rot, col, row) ?? [];
    const allowed = canLay(w);
    const check: Placement = allowed.ok
      ? checkCells(w, cells)
      : { ok: false, why: allowed.why };
    this.cache = { key, ghost: { piece, cells, check } };
    return this.cache.ghost;
  }

  /** Lay the held block where it hovers. */
  place(): boolean {
    const ghost = this.ghost();
    if (!ghost) return false;
    const { piece, cells } = ghost;
    const col = Math.min(...cells.map(colOf));
    const row = Math.min(...cells.map(rowOf));
    const before = this.world.bastions.length;
    const outcome = layPiece(this.world, piece.uid, col, row);
    if (!this.run(outcome, 'lay')) return false;
    this.hooks.laid(cells, piece.paint);
    if (this.world.bastions.length > before) {
      this.hooks.sound('fuse');
      this.say('Bastion! Pick its crest');
    }
    this.clear();
    return true;
  }

  /** A click or tap on a square of the sheet. */
  press(col: number, row: number): void {
    const cell = cellAt(col, row);
    if (this.hammering) {
      if (this.run(hammer(this.world, cell), 'sell')) this.hammering = false;
      return;
    }
    if (this.selection.kind === 'piece') {
      this.aimAt(col, row);
      return;
    }
    this.aim = [col, row];
    if (this.world.blocks[cell]) {
      this.selection = { kind: 'cell', cell };
      this.hooks.sound('pick');
    } else {
      this.clear();
    }
  }

  // ---- Towers -----------------------------------------------------------

  build(kind: TowerKind): void {
    if (this.selection.kind !== 'cell') return;
    this.run(buildTower(this.world, kind, this.selection.cell), 'build');
  }

  upgrade(branch: Branch | null = null): void {
    const tower = this.tower();
    if (!tower) return;
    this.run(upgradeTower(this.world, tower.id, branch), 'upgrade');
  }

  /** The U and I keys: level two, then finish A or B. */
  improve(second: boolean): void {
    const tower = this.tower();
    if (!tower) return;
    if (tower.level === 1 && !second) this.upgrade();
    else if (tower.level === 2) this.upgrade(second ? 'b' : 'a');
    else this.refuse(second ? 'Upgrade it first' : 'Fully built');
  }

  sell(): void {
    const tower = this.tower();
    if (tower) this.run(sellTower(this.world, tower.id), 'sell');
  }

  cycleAim(): void {
    const tower = this.tower();
    if (!tower) return;
    const next = MODES[(MODES.indexOf(tower.mode) + 1) % MODES.length];
    setTargetMode(this.world, tower.id, next);
    this.say(`${TOWERS[tower.kind].name} aims: ${next}`);
    this.hooks.sound('pick');
    this.hooks.changed(this.world);
  }

  // ---- The drawer and the clock ------------------------------------------

  march(): void {
    const outcome = startWave(this.world);
    if (!outcome.ok) return this.refuse(outcome.why);
    this.held = false;
    this.message = null;
    this.clock = 0;
    // A block still in hand goes back to the drawer, so the wave can be watched.
    if (this.selection.kind === 'piece' || this.hammering) this.clear();
    this.hooks.sound('march');
    this.hooks.marched(this.world);
  }

  undo(): void {
    if (this.run(undo(this.world), 'turn')) {
      this.hammering = false;
      // The square under a selection may be bare paper again.
      const s = this.selection;
      if (s.kind === 'cell' && !this.world.blocks[s.cell]) this.clear();
      else if (s.kind === 'piece' && !this.heldPiece()) this.clear();
    }
  }

  reroll(): void {
    if (this.run(reroll(this.world), 'scratch')) this.clear();
  }

  toggleHammer(): void {
    if (this.world.hammers <= 0) return this.refuse('Hammer already used');
    const on = !this.hammering;
    this.clear();
    this.hammering = on;
    if (on) this.say('Tap a block square to pull it up');
  }

  crest(crest: Crest): void {
    this.run(chooseCrest(this.world, crest), 'fuse');
  }

  setSpeed(speed?: 1 | 2 | 3): void {
    this.speed = speed ?? (((this.speed % 3) + 1) as 1 | 2 | 3);
    this.held = false;
    this.hooks.sound('pick');
  }

  hold(): void {
    this.held = !this.held;
    this.say(this.held ? 'Held: build, then carry on' : 'Marching');
    this.hooks.sound('pick');
  }

  // ---- Time --------------------------------------------------------------

  update(dt: number): void {
    if (this.message && (this.message.t += dt) > 2.6) this.message = null;
    const world = this.world;
    if (world.phase !== 'wave' || this.held || world.pending) {
      this.drain();
      return;
    }
    this.clock += Math.min(dt, 0.1) * this.speed;
    while (this.clock >= STEP && world.phase === 'wave') {
      this.clock -= STEP;
      stepBattle(world, STEP);
    }
    this.drain();
    const after = world.phase as World['phase'];
    if (after === 'build') {
      this.clock = 0;
      this.hooks.cleared(world);
    } else if (after === 'won' || after === 'lost') {
      this.clear();
      this.hooks.finished(world);
    }
  }

  private drain(): void {
    const events = this.world.events;
    if (!events.length) return;
    for (const event of events) this.hooks.event(event);
    events.length = 0;
  }
}
