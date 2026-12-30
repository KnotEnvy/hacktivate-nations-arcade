// A puzzle room. Ink flows on pale paper, lantern light crosses a dark floor,
// stones slide over a raked court.

import { blink, dimScenery } from '@/games/shared/fx/comfort';
import { ParticlePool } from '@/games/shared/fx/juice';
import { PUZZLE_BY_ID } from '../content/puzzles';
import { puzzleById } from '../puzzles/generate';
import { NODE_BY_ID } from '../content/regions';
import { claim, claimHeld, claimHelped, puzzleXp } from '../progress/campaign';
import { pour, type Chute } from '../puzzles/ink';
import { shine, type Hue, type LanternState } from '../puzzles/lanterns';
import { mirrorPuzzle, PuzzleSession } from '../puzzles/session';
import { slide, type Dir } from '../puzzles/wards';
import { paperLantern } from '../render/heroes';
import { alpha, blot, brush, circle, darkness, glow, grain, INK, paper, paragraph, poly, sheet, tag, text, wrap, type Ctx, type Light, still, type Point } from '../render/paint';
import { rewardLines, type RewardLine } from './reward';
import { Screen, type Button, type Host } from './common';
import { MapScreen } from './map';
import { puzzleReward } from './open';
import { TowerScreen } from './tower';

const AREA = { x: 24, y: 92, w: 508, h: 482 };
/**
 * Upright: the board takes the width of the page, between the room's words and
 * its buttons. `most` is the largest a square is drawn.
 */
const boardArea = (tall: number | null) =>
  tall ? { x: 10, y: 260, w: 780, h: tall - 560, most: 140 } : { ...AREA, most: 82 };
const FAMILY = {
  wards: { name: 'Sliding wards', goal: 'Each stone to its own seal. Stones slide till stopped.' },
  lanterns: { name: 'Lantern light', goal: 'Light each lantern in its colour. Not the moths.' },
  ink: { name: 'Ink flow', goal: 'Each bowl its own ink. No spills. Wet the gold.' },
} as const;
const HUES: Record<Hue, string> = { white: '#ffe2a8', red: '#ff6a5a', blue: '#6ab8ff' };
const INKS = { 1: '#17131d', 2: '#b83d28' } as const;
const WARD_COLORS = ['#ff9a62', '#6fc3ee', '#a6dc7e', '#c9a8ff'];

export function wardMark(ctx: Ctx, ward: number, x: number, y: number, r: number, color: string): void {
  if (ward === 0) {
    ctx.strokeStyle = color;
    ctx.lineWidth = r * 0.34;
    ctx.beginPath();
    ctx.arc(x, y, r * 0.8, 0, Math.PI * 2);
    ctx.stroke();
  } else if (ward === 1) {
    poly(ctx, [[x, y - r], [x + r, y + r * 0.75], [x - r, y + r * 0.75]], color);
  } else if (ward === 2) {
    poly(ctx, [[x - r * 0.75, y - r * 0.75], [x + r * 0.75, y - r * 0.75], [x + r * 0.75, y + r * 0.75], [x - r * 0.75, y + r * 0.75]], color);
  } else {
    brush(ctx, [[x - r, y], [x + r, y]], r * 0.55, color, 2, 0);
    brush(ctx, [[x, y - r], [x, y + r]], r * 0.55, color, 3, 0);
  }
}

export class PuzzleScreen extends Screen {
  readonly session: PuzzleSession;
  private cursor = 0;
  private selected: number | null = null;
  private note = '';
  private marked: number | null = null;
  /** Where each stone is drawn, in cells, part way through a slide. */
  private drawn: Array<[number, number]> = [];
  private grab: { ward: number; x: number; y: number } | null = null;
  private solvedAt: number | null = null;
  private lines: RewardLine[] = [];
  private readonly sparks = new ParticlePool(120);
  /** Seconds in which a second press really spends the treasure. */
  private sure = 0;
  /** A ward room before the first push ever made: say how it is done. */
  private teachPush = false;

  constructor(host: Host) {
    super(host);
    const save = host.save.puzzle!;
    const def = puzzleById(save.id)!;
    this.session = new PuzzleSession(save.mirrored ? mirrorPuzzle(def) : def, save.state === null ? undefined : save);
    this.animateWards(0);
    host.save.place = 'puzzle';
    this.store();
    this.note = save.made ? 'Treasure held back.' : save.hints ? this.session.def.nudge : '';
    this.teachPush = this.session.data.family === 'wards' && !host.save.tips.includes('push');
    this.focus('board');
  }

  // --- geometry ---------------------------------------------------------

  private get grid() {
    const { w, h } = this.session.data.board;
    const area = boardArea(this.host.tall);
    const size = Math.floor(Math.min(area.w / w, area.h / h, area.most));
    return { w, h, size, x: area.x + (area.w - w * size) / 2, y: area.y + (area.h - h * size) / 2 };
  }

  override resized(): void {
    super.resized();
    this.grab = null;
  }

  centre(cell: number): Point {
    const g = this.grid;
    return [g.x + ((cell % g.w) + 0.5) * g.size, g.y + (Math.floor(cell / g.w) + 0.5) * g.size];
  }

  private cellUnder(x: number, y: number): number | null {
    const g = this.grid;
    const cx = Math.floor((x - g.x) / g.size);
    const cy = Math.floor((y - g.y) / g.size);
    return cx >= 0 && cy >= 0 && cx < g.w && cy < g.h ? cy * g.w + cx : null;
  }

  // --- moves ------------------------------------------------------------

  private store(): void {
    if (this.host.save.puzzle) Object.assign(this.host.save.puzzle, this.session.serialize());
    this.host.persist();
  }

  private after(changed: boolean, sound: 'wood' | 'stone' | 'drip' | 'lift'): void {
    if (!changed) {
      this.host.sounds.play('knock', 0.4, 1.4);
      return;
    }
    this.host.sounds.play(sound, 0.8);
    this.marked = null;
    this.store();
    if (this.session.solved()) this.win();
  }

  tap(cell: number): void {
    const before = this.litCount();
    this.after(this.session.tap(cell), this.session.data.family === 'ink' ? 'drip' : 'wood');
    if (this.litCount() > before) this.host.sounds.play('lamp', 0.7, 1 + this.litCount() * 0.12);
  }

  push(ward: number, dir: Dir): void {
    const moved = this.session.slide(ward, dir);
    if (moved && this.teachPush) {
      this.teachPush = false;
      this.host.save.tips.push('push');
    }
    this.after(moved, 'stone');
  }

  /** The words in the note box; the push lesson follows whichever hand is in use. */
  get notice(): string {
    if (this.note || !this.teachPush || this.solvedAt !== null) return this.note;
    const { input } = this.host;
    if (input.keyboard) return 'To push: move onto a stone, press Space, then an arrow.';
    if (input.touch) return 'To push: drag a stone the way it should go.';
    return 'To push: drag a stone, or click it and pick an arrow.';
  }

  private litCount(): number {
    const d = this.session.data;
    return d.family === 'lanterns' ? shine(d.board, this.session.state as LanternState).lit.size : 0;
  }

  private undo(): void {
    if (this.session.undo()) this.after(true, 'lift');
  }

  private reset(): void {
    if (this.session.reset()) {
      this.note = '';
      this.after(true, 'lift');
    }
  }

  private hint(): void {
    // The third ask costs the room its treasure, so it is asked twice.
    if (this.session.hints >= 2 && this.session.made === 0 && this.sure <= 0) {
      this.sure = 4;
      this.note = 'A made move forfeits the treasure. Press again.';
      this.host.sounds.play('knock', 0.6);
      return;
    }
    this.sure = 0;
    const hint = this.session.hint();
    this.note = hint.text;
    this.marked = hint.cell ?? null;
    this.host.sounds.play('flute', 0.5);
    this.store();
  }

  private win(): void {
    if (this.solvedAt !== null) return;
    this.solvedAt = this.age;
    const { save } = this.host;
    const at = save.puzzle!;
    const helped = this.session.made > 0;
    const clean = !helped && this.session.hints < 2;
    const first = !helped && !save.solved.includes(at.id);
    if (first && PUZZLE_BY_ID.has(at.id)) save.solved.push(at.id);
    if (clean && first) save.stats.cleanPuzzles++;
    const node = at.node === 'tower' ? undefined : NODE_BY_ID.get(at.node);
    const lit = Boolean(node && save.cleared.includes(node.id));
    const held = Boolean(node && save.helped.includes(node.id));
    const oil = node ? 12 + node.region * 6 : 40;
    const xp = puzzleReward(at.id, at.node);
    const score = (250 + 25 * Math.round((puzzleXp(at.id) - 24) / 3)) * (clean ? 1 : 0.5);
    const waits = { value: 'Solve it unaided for its treasure.', color: INK.paperDim };
    if (node && lit && !held) {
      // A room already lit pays nothing again, or hints would print experience.
      this.lines = [{ value: 'Already lit.', color: INK.paperDim }];
    } else if (node && helped) {
      this.lines = [...rewardLines(claimHelped(save, node, xp)), waits];
      if (lit) this.lines = [waits];
    } else if (node) {
      this.host.award(score);
      this.lines = rewardLines(held ? claimHeld(save, node, xp, oil) : claim(save, node, xp, oil));
    } else {
      const share = helped ? Math.round(xp / 3) : xp;
      if (!helped) this.host.award(score);
      save.xp += share;
      save.oil += helped ? 0 : oil;
      save.stats.towerBest = Math.max(save.stats.towerBest, save.tower.floor);
      save.tower.floor++;
      this.lines = [{ value: `${share} experience`, color: INK.paper }];
      if (!helped) this.lines.push({ value: `${oil} lamp oil`, color: INK.coin });
    }
    save.puzzle = null;
    save.place = node ? 'map' : 'town';
    this.host.persist();
    this.host.sounds.play('bell');
    this.host.sounds.play('lamp');
    for (let i = 0; i < 90; i++) {
      const g = this.grid;
      this.sparks.spawn({
        x: g.x + Math.random() * g.w * g.size,
        y: g.y + Math.random() * g.h * g.size,
        vx: (Math.random() - 0.5) * 50,
        vy: -30 - Math.random() * 70,
        life: 1.2 + Math.random() * 1.4,
        size: 1.5 + Math.random() * 2.5,
      });
    }
  }

  private leave(): void {
    const { save } = this.host;
    const tower = save.puzzle?.node === 'tower' || (this.solvedAt !== null && save.place === 'town');
    save.place = tower ? 'town' : 'map';
    this.host.persist();
    this.host.go(tower ? new TowerScreen(this.host) : new MapScreen(this.host));
  }

  // --- input ------------------------------------------------------------

  buttons(): Button[] {
    const { tall } = this.host;
    /** A place on the 4:3 page, or along the foot of an upright one. */
    const spot = (wide: [number, number, number, number], x: number, w: number) => {
      const [wx, wy, ww, wh] = wide;
      return tall ? { x, y: tall - 136, w, h: 128 } : { x: wx, y: wy, w: ww, h: wh };
    };
    if (this.solvedAt !== null) {
      return [{ id: 'on', ...spot([572, 500, 196, 52], 200, 400), label: 'Onward', tone: 'light', run: () => this.leave() }];
    }
    const hint = this.session.hints === 0 ? 'Hint' : this.session.hints === 1 ? 'Show me' : this.sure > 0 ? 'Yes, make it' : 'Make a move';
    const list: Button[] = [
      { id: 'undo', ...spot([546, 446, 116, 44], 8, 196), label: 'Undo', disabled: !this.session.history.length, run: () => this.undo() },
      { id: 'reset', ...spot([674, 446, 116, 44], 212, 196), label: 'Reset', disabled: !this.session.history.length, run: () => this.reset() },
      { id: 'hint', ...spot([546, 498, 244, 44], 416, 376), label: hint, run: () => this.hint() },
      // Up in the header, far from Hint: a missed press must not walk out.
      { id: 'leave', ...(tall ? { x: 616, y: 8, w: 176, h: 112 } : { x: 424, y: 22, w: 108, h: 44 }), label: 'Leave', run: () => this.leave() },
    ];
    if (this.session.data.family === 'wards' && this.selected !== null) {
      const at = this.session.state as number[];
      const [x, y] = this.centre(at[this.selected]);
      // Upright the arrows are a thumb wide, set far enough apart not to overlap.
      const hit = tall ? 110 : 34;
      const reach = Math.max(this.grid.size * 0.72, tall ? 80 : 0);
      ([[0, -1], [1, 0], [0, 1], [-1, 0]] as const).forEach(([dx, dy], dir) => {
        const ward = this.selected!;
        if (slide((this.session.data as { board: Parameters<typeof slide>[0] }).board, at, ward, dir as Dir) === at[ward]) return;
        list.push({ id: `way:${dir}`, x: x + dx * reach - hit / 2, y: y + dy * reach - hit / 2, w: hit, h: hit, bare: true, run: () => this.push(ward, dir as Dir) });
      });
    }
    return list;
  }

  update(dt: number): void {
    this.age += dt;
    this.sure = Math.max(0, this.sure - dt);
    this.sparks.update(dt);
    this.animateWards(dt);
    if (this.solvedAt !== null) {
      if (this.age - this.solvedAt > 0.6) this.handleButtons();
      return;
    }
    const { input } = this.host;
    if (input.key('KeyU', 'KeyZ')) return this.undo();
    if (input.key('KeyR')) return this.reset();
    if (input.key('KeyH', 'KeyC')) return this.hint();
    if (input.back()) {
      if (this.selected !== null) this.selected = null;
      else this.undo();
      return;
    }
    if (input.key('KeyM')) return this.leave();
    this.pointerMoves();
    this.keyMoves();
  }

  private pointerMoves(): void {
    const { input } = this.host;
    const wards = this.session.data.family === 'wards';
    if (input.pressed && this.buttons().some(b => !b.disabled && input.x >= b.x && input.x <= b.x + b.w && input.y >= b.y && input.y <= b.y + b.h)) {
      this.handleButtons(false, false);
      return;
    }
    const cell = this.cellUnder(input.x, input.y);
    if (input.pressed && cell !== null) {
      this.cursor = cell;
      if (wards) {
        const ward = (this.session.state as number[]).indexOf(cell);
        if (ward >= 0) {
          this.selected = ward;
          this.grab = { ward, x: input.x, y: input.y };
        }
      } else this.tap(cell);
      return;
    }
    if (this.grab && !input.down && !input.released) this.grab = null;
    if (this.grab) {
      const dx = input.x - this.grab.x;
      const dy = input.y - this.grab.y;
      if (Math.max(Math.abs(dx), Math.abs(dy)) > this.grid.size * 0.4) {
        const dir: Dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 1 : 3) : dy > 0 ? 2 : 0;
        this.push(this.grab.ward, dir);
        this.grab = null;
      } else if (input.released) this.grab = null;
      return;
    }
    this.handleButtons(false, false);
  }

  private keyMoves(): void {
    const { input } = this.host;
    const g = this.grid;
    const dir = input.arrow();
    const wards = this.session.data.family === 'wards';
    if (dir) {
      if (wards && this.selected !== null) {
        const d: Dir = dir[1] < 0 ? 0 : dir[0] > 0 ? 1 : dir[1] > 0 ? 2 : 3;
        this.push(this.selected, d);
        this.cursor = (this.session.state as number[])[this.selected] ?? this.cursor;
        return;
      }
      const x = Math.max(0, Math.min(g.w - 1, (this.cursor % g.w) + dir[0]));
      const y = Math.max(0, Math.min(g.h - 1, Math.floor(this.cursor / g.w) + dir[1]));
      this.cursor = y * g.w + x;
      this.host.sounds.play('lift', 0.4);
      return;
    }
    if (input.confirm()) {
      if (wards) {
        const ward = (this.session.state as number[]).indexOf(this.cursor);
        this.selected = ward >= 0 && ward !== this.selected ? ward : null;
        this.host.sounds.play('wood', 0.5);
      } else this.tap(this.cursor);
    }
  }

  private animateWards(dt: number): void {
    if (this.session.data.family !== 'wards') return;
    const { w } = this.session.data.board;
    (this.session.state as number[]).forEach((cell, i) => {
      const to: [number, number] = [cell % w, Math.floor(cell / w)];
      const at = this.drawn[i] ?? to;
      const step = dt * 16;
      this.drawn[i] = [
        at[0] + Math.max(-step, Math.min(step, to[0] - at[0])),
        at[1] + Math.max(-step, Math.min(step, to[1] - at[1])),
      ];
    });
  }

  // --- drawing ------------------------------------------------------------

  draw(ctx: Ctx): void {
    const d = this.session.data;
    const { tall } = this.host;
    const height = tall ?? 600;
    // Paper, floor and lamplight change only when a piece does.
    const key = `puzzle:${this.session.def.id}:${this.session.def.rows.join('')}:${d.family === 'wards' ? '' : JSON.stringify(this.session.state)}`;
    still(ctx, key, g => this.drawGround(g), height);
    if (d.family === 'ink') this.drawInk(ctx);
    else if (d.family === 'lanterns') this.drawLanterns(ctx);
    else this.drawWards(ctx);

    if (this.host.input.keyboard && this.solvedAt === null) {
      const [x, y] = this.centre(this.cursor);
      const r = this.grid.size * 0.5;
      const ink = d.family === 'ink' ? '#8a4a10' : INK.lampHot;
      for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        brush(ctx, [[x + sx * r, y + sy * r * 0.5], [x + sx * r, y + sy * r], [x + sx * r * 0.5, y + sy * r]], 4, ink, 3, 0);
      }
    }
    if (this.marked !== null) {
      const [x, y] = this.centre(this.marked);
      const r = this.grid.size * (0.56 + Math.sin(this.host.clock * 6) * 0.05);
      glow(ctx, x, y, r * 1.5, INK.lamp, 0.55);
      ctx.strokeStyle = INK.lamp;
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.stroke();
    }

    if (tall) this.drawTallWords(ctx, tall);
    else this.drawPanel(ctx);

    this.sparks.forEach((p, t) => {
      glow(ctx, p.x, p.y, p.size * 6, INK.lamp, t * 0.6);
      circle(ctx, p.x, p.y, p.size * t, INK.lampHot);
    });

    if (this.solvedAt !== null) this.drawSolved(ctx, tall);
    this.drawButtons(ctx);
  }

  /** The room's name, its goal, its spares and what it has to say, beside the board. */
  private drawPanel(ctx: Ctx): void {
    const family = FAMILY[this.session.data.family];
    text(ctx, this.session.def.title, 24, 44, { size: 28 });
    text(ctx, family.name, 24, 74, { size: 20, weight: 500, color: INK.lamp });

    tag(ctx, 546, 18, 244, 418, 'dark');
    const y = 48 + paragraph(ctx, family.goal, 558, 48, 224, { size: 20, weight: 500, leading: 25 });
    this.drawTray(ctx, 558, y + 4);
    const notice = this.notice;
    if (notice) {
      const lines = wrap(ctx, notice, 212, 20, 600);
      const top = 428 - lines.length * 24 - 18;
      tag(ctx, 554, top, 228, lines.length * 24 + 18, 'light');
      lines.forEach((line, i) => text(ctx, line, 566, top + 27 + i * 24, { size: 20, color: INK.black, shadow: false }));
    }
  }

  /** The same, above and below a board the width of an upright phone. */
  private drawTallWords(ctx: Ctx, tall: number): void {
    const family = FAMILY[this.session.data.family];
    text(ctx, this.session.def.title, 20, 52, { size: 42, maxWidth: 580 });
    text(ctx, family.name, 20, 92, { size: 30, weight: 500, color: INK.lamp });
    paragraph(ctx, family.goal, 20, 136, 764, { size: 28, weight: 500, leading: 34 });
    this.drawTray(ctx, 20, 190);
    const notice = this.solvedAt === null ? this.notice : '';
    if (!notice) return;
    const lines = wrap(ctx, notice, 740, 30, 600);
    const h = lines.length * 36 + 24;
    const top = tall - 146 - h;
    tag(ctx, 12, top, 776, h, 'light');
    lines.forEach((line, i) => text(ctx, line, 32, top + 41 + i * 36, { size: 30, color: INK.black, shadow: false }));
  }

  private drawSolved(ctx: Ctx, tall: number | null): void {
    const t = Math.min(1, (this.age - this.solvedAt!) * 2);
    const size = tall ? 30 : 20;
    const rows = this.lines.map(reward => ({ color: reward.color, lines: wrap(ctx, reward.value, tall ? 720 : 226, size, 600) }));
    const h = tall ? 90 + rows.reduce((n, r) => n + r.lines.length * 38, 0) : 318;
    const slip = tall ? { x: 12, y: tall - 146 - h, w: 776 } : { x: 546, y: 250, w: 244 };
    const mid = slip.x + slip.w / 2;
    ctx.save();
    ctx.globalAlpha = t;
    tag(ctx, slip.x, slip.y, slip.w, h, 'lit');
    text(ctx, 'Solved', mid, slip.y + (tall ? 54 : 42), { size: tall ? 44 : 32, align: 'center', color: INK.lampHot });
    let line = slip.y + (tall ? 102 : 78);
    for (const row of rows) {
      for (const words of row.lines) {
        text(ctx, words, mid, line, { size, align: 'center', color: row.color });
        line += tall ? 38 : 25;
      }
      line += tall ? 0 : 4;
    }
    ctx.restore();
  }

  /** What is left to place, or how many pushes so far. */
  private drawTray(ctx: Ctx, x: number, y: number): void {
    const stock = this.session.stock();
    const d = this.session.data;
    const tall = this.host.tall !== null;
    const label = { size: tall ? 30 : 20, color: INK.paperDim };
    /** Upright the spares sit in a line after their name; else under it. */
    const icon = tall ? { x: x + 300, y: y + 24, size: 52, step: 70 } : { x: x + 20, y: y + 46, size: 34, step: 44 };
    const textY = y + (tall ? 34 : 16);
    if (d.family === 'lanterns') {
      text(ctx, d.board.spare ? 'Spare screens' : 'No spare screens', x, textY, label);
      const left = stock.screen ?? 0;
      for (let i = 0; i < d.board.spare; i++) {
        ctx.save();
        if (i >= left) ctx.globalAlpha = 0.2;
        this.drawScreen(ctx, icon.x + i * icon.step, icon.y, icon.size, '/', 'spare');
        ctx.restore();
      }
    } else if (d.family === 'ink') {
      text(ctx, 'Chutes', x, textY, label);
      let at = icon.x;
      (['>', '<', 'Y'] as Chute[]).forEach(c => {
        if (!d.board.spare[c]) return;
        this.drawChute(ctx, at, icon.y, icon.size, c, INK.paper);
        text(ctx, `${stock[c]}`, at + (tall ? 36 : 24), icon.y + (tall ? 12 : 8), { size: tall ? 32 : 22, mono: true, color: stock[c] ? INK.paper : INK.faint });
        at += tall ? 110 : 76;
      });
    } else {
      text(ctx, `Pushes: ${this.session.moves}`, x, textY, { ...label, mono: true });
    }
  }

  private drawScreen(ctx: Ctx, x: number, y: number, size: number, dir: '/' | '\\', kind: 'fixed' | 'turn' | 'spare' | 'half'): void {
    const r = size * 0.4;
    const sign = dir === '/' ? -1 : 1;
    const a: Point = [x - r, y - r * sign];
    const b: Point = [x + r, y + r * sign];
    brush(ctx, [a, b], size * 0.2, '#0a0810', 4, 0);
    const paperColor = kind === 'spare' ? '#ffd79a' : kind === 'half' ? 'rgba(180,230,240,0.55)' : '#e8e0cc';
    brush(ctx, [[a[0] * 0.92 + b[0] * 0.08, a[1] * 0.92 + b[1] * 0.08], [a[0] * 0.08 + b[0] * 0.92, a[1] * 0.08 + b[1] * 0.92]], size * 0.11, paperColor, 5, 0);
    if (kind === 'half') brush(ctx, [a, b], size * 0.035, '#0a0810', 6, 0);
    if (kind === 'turn') {
      circle(ctx, x, y, size * 0.11, '#ff9a55');
      circle(ctx, x, y, size * 0.05, '#2a140a');
    }
    for (const [px, py] of [a, b]) circle(ctx, px, py, size * 0.07, '#8a6a46');
  }

  private drawChute(ctx: Ctx, x: number, y: number, size: number, c: Chute, color: string): void {
    const r = size * 0.38;
    if (c === 'Y') {
      brush(ctx, [[x - r * 1.1, y + r * 0.7], [x, y - r * 0.5], [x + r * 1.1, y + r * 0.7]], size * 0.17, color, 7, 0.4);
      brush(ctx, [[x, y - r * 0.5], [x, y - r]], size * 0.14, color, 8, 0);
      return;
    }
    const s = c === '>' ? 1 : -1;
    brush(ctx, [[x - s * r, y - r * 0.7], [x + s * r, y + r * 0.55]], size * 0.17, color, 9, 0.4);
    poly(ctx, [[x + s * r * 1.3, y + r * 0.1], [x + s * r * 1.12, y + r * 1], [x + s * r * 0.45, y + r * 0.82]], color);
  }

  /** What lies under the pieces, lit by wherever the light now reaches. */
  private drawGround(ctx: Ctx): void {
    const d = this.session.data;
    const height = this.host.tall ?? 600;
    ctx.drawImage(paper('puzzle', '#17141f', 83, height), 0, 0, 800, height);
    if (d.family !== 'lanterns') {
      dimScenery(ctx, 0, 0, 800, height, 0.45);
      return;
    }
    const s = this.grid.size;
    const light = shine(d.board, this.session.state as LanternState);
    this.floor(ctx, '#262032', 'rgba(190,172,226,0.3)');
    const lights: Light[] = light.beams.map(b => {
      const [x, y] = this.centre(b.to);
      return { x, y, r: s * 0.95 };
    });
    d.board.cells.forEach((c, cell) => {
      if ('^>v<'.includes(c) || (light.lit.has(cell) && c !== 'X')) {
        const [x, y] = this.centre(cell);
        lights.push({ x, y, r: s * 1.6 });
      }
    });
    // And a lamp over the room's words, wherever they are.
    lights.push(this.host.tall ? { x: 300, y: 110, r: 420 } : { x: 663, y: 220, r: 260 });
    darkness(ctx, 0, 0, 800, height, 0.55, lights);
  }

  private drawInk(ctx: Ctx): void {
    const d = this.session.data;
    if (d.family !== 'ink') return;
    const g = this.grid;
    const placed = this.session.state as Record<number, Chute>;
    const flow = pour(d.board, placed);
    const sheetImage = sheet(`inkboard:${g.w}x${g.h}:${g.size}`, g.w * g.size + 36, g.h * g.size + 36, c => {
      const w = g.w * g.size + 36;
      const h = g.h * g.size + 36;
      poly(c, [[4, 6], [w * 0.5, 2], [w - 5, 7], [w - 2, h * 0.5], [w - 6, h - 4], [w * 0.5, h - 2], [5, h - 7], [2, h * 0.5]], '#d8cdb2');
      for (let i = 0; i < 24; i++) blot(c, 18 + ((i * 97) % (w - 36)), 18 + ((i * 61) % (h - 36)), 20 + (i % 5) * 9, 16 + (i % 3) * 8, 'rgba(150,120,80,0.05)', i, 0.3);
      grain(c, w, h, 12, 0.6);
      for (let x = 0; x < g.w; x++) for (let y = 0; y < g.h - 1; y++) circle(c, 18 + (x + 0.5) * g.size, 18 + (y + 0.5) * g.size, 2.4, 'rgba(60,44,30,0.28)');
    });
    ctx.drawImage(sheetImage, g.x - 18, g.y - 18, g.w * g.size + 36, g.h * g.size + 36);

    const s = g.size;
    d.board.cells.forEach((c, cell) => {
      const [x, y] = this.centre(cell);
      if (c === '#') {
        blot(ctx, x, y, s * 0.42, s * 0.4, '#6d5f4a', cell + 3, 0.1);
        brush(ctx, [[x - s * 0.3, y - s * 0.2], [x + s * 0.3, y - s * 0.24]], s * 0.08, '#4a3f30', cell, 0.6);
        brush(ctx, [[x - s * 0.3, y + s * 0.14], [x + s * 0.3, y + s * 0.1]], s * 0.08, '#4a3f30', cell + 1, 0.6);
      } else if (c === '*') {
        const wet = flow.streams.some(t => t.to === cell);
        ctx.strokeStyle = wet ? '#a86b00' : '#c99a2e';
        ctx.lineWidth = wet ? 6 : 3.5;
        ctx.strokeRect(x - s * 0.3, y - s * 0.3, s * 0.6, s * 0.6);
        circle(ctx, x, y, s * 0.09, wet ? '#a86b00' : '#c99a2e');
      }
    });

    // The ink itself, with beads running down it.
    flow.streams.forEach((t, i) => {
      const a = this.centre(t.from);
      const b = this.centre(t.to);
      brush(ctx, [a, [(a[0] + b[0]) / 2 + Math.sin(i * 3.1) * 3, (a[1] + b[1]) / 2], b], s * 0.17, INKS[t.ink], t.to * 7 + t.ink, 0.5);
      const k = (this.host.clock * 1.6 + i * 0.37) % 1;
      circle(ctx, a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, s * 0.055, t.ink === 1 ? '#6a6284' : '#ff9a7a');
    });

    d.board.cells.forEach((c, cell) => {
      const [x, y] = this.centre(cell);
      if (c === 'A' || c === 'B') {
        const colour = INKS[c === 'A' ? 1 : 2];
        blot(ctx, x, y - s * 0.06, s * 0.3, s * 0.3, colour, cell, 0.05);
        brush(ctx, [[x - s * 0.22, y - s * 0.34], [x + s * 0.22, y - s * 0.34]], s * 0.12, '#4a3826', cell, 0);
        brush(ctx, [[x, y + s * 0.16], [x, y + s * 0.5]], s * 0.16, colour, cell + 1, 0);
        this.inkMark(ctx, x, y - s * 0.06, s * 0.11, c === 'A' ? 1 : 2);
      } else if (c === '>' || c === '<' || c === 'Y') {
        this.drawChute(ctx, x, y, s * 0.92, c, '#4a3a28');
      } else if (c === 'a' || c === 'b') {
        const want = c === 'a' ? 1 : 2;
        const got = flow.filled.get(cell);
        const right = got?.size === 1 && got.has(want);
        ctx.fillStyle = '#4c3b2c';
        ctx.beginPath();
        ctx.moveTo(x - s * 0.4, y - s * 0.12);
        ctx.quadraticCurveTo(x, y + s * 0.62, x + s * 0.4, y - s * 0.12);
        ctx.fill();
        blot(ctx, x, y - s * 0.12, s * 0.38, s * 0.09, got ? INKS[got.has(2) && got.size === 1 ? 2 : 1] : '#2c2118', cell, 0.02);
        this.inkMark(ctx, x, y + s * 0.13, s * 0.1, want);
        if (right) {
          glow(ctx, x, y, s * 0.7, '#ffb000', 0.45);
          brush(ctx, [[x - s * 0.14, y - s * 0.3], [x - s * 0.02, y - s * 0.2], [x + s * 0.2, y - s * 0.42]], s * 0.08, '#2f7a45', 5, 0);
        } else if (got) {
          this.cross(ctx, x, y - s * 0.3, s * 0.13);
        }
      }
      if (placed[cell]) this.drawChute(ctx, x, y, s * 0.92, placed[cell], '#1f4a66');
    });
    for (const cell of flow.spills) {
      const [x, y] = this.centre(cell);
      blot(ctx, x, y + s * 0.3, s * 0.26, s * 0.12, 'rgba(120,30,20,0.75)', cell, 0.4);
      this.cross(ctx, x, y + s * 0.3, s * 0.12);
    }
  }

  /** Black ink is a dot, red ink a diamond: never told apart by colour alone. */
  private inkMark(ctx: Ctx, x: number, y: number, r: number, ink: 1 | 2): void {
    if (ink === 1) circle(ctx, x, y, r, '#f3ead6');
    else poly(ctx, [[x, y - r * 1.4], [x + r * 1.2, y], [x, y + r * 1.4], [x - r * 1.2, y]], '#f3ead6');
  }

  private cross(ctx: Ctx, x: number, y: number, r: number): void {
    brush(ctx, [[x - r, y - r], [x + r, y + r]], r * 0.6, '#e0372a', 3, 0);
    brush(ctx, [[x + r, y - r], [x - r, y + r]], r * 0.6, '#e0372a', 4, 0);
  }

  private floor(ctx: Ctx, tone: string, line: string): void {
    const g = this.grid;
    const image = sheet(`floor:${g.w}x${g.h}:${g.size}:${tone}`, g.w * g.size + 24, g.h * g.size + 24, c => {
      const w = g.w * g.size + 24;
      const h = g.h * g.size + 24;
      poly(c, [[3, 4], [w * 0.5, 1], [w - 4, 5], [w - 1, h * 0.5], [w - 5, h - 3], [w * 0.5, h - 1], [4, h - 5], [1, h * 0.5]], tone);
      grain(c, w, h, 21, 0.8);
      for (let i = 0; i <= g.w; i++) brush(c, [[12 + i * g.size, 12], [12 + i * g.size, h - 12]], 2, line, i + 2, 0.4);
      for (let i = 0; i <= g.h; i++) brush(c, [[12, 12 + i * g.size], [w - 12, 12 + i * g.size]], 2, line, i + 9, 0.4);
    });
    ctx.drawImage(image, g.x - 12, g.y - 12, g.w * g.size + 24, g.h * g.size + 24);
  }

  private drawLanterns(ctx: Ctx): void {
    const d = this.session.data;
    if (d.family !== 'lanterns') return;
    const g = this.grid;
    const s = g.size;
    const state = this.session.state as LanternState;
    const light = shine(d.board, state);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    const pulse = blink(0.85 + Math.sin(this.host.clock * 5) * 0.15);
    for (const [width, a] of [[s * 0.3, 0.12], [s * 0.13, 0.28], [3, 0.95]] as const) {
      ctx.lineWidth = width;
      for (const b of light.beams) {
        const from = this.centre(b.from);
        const to = this.centre(b.to);
        ctx.strokeStyle = alpha(HUES[b.hue], a * pulse);
        ctx.beginPath();
        ctx.moveTo(from[0], from[1]);
        ctx.lineTo(to[0], to[1]);
        ctx.stroke();
      }
    }
    ctx.restore();

    d.board.cells.forEach((c, cell) => {
      const [x, y] = this.centre(cell);
      if (c === '#') {
        blot(ctx, x, y + 2, s * 0.43, s * 0.4, '#57506a', cell, 0.14);
        blot(ctx, x, y + 1, s * 0.39, s * 0.36, '#0b0911', cell + 1, 0.14);
        brush(ctx, [[x - s * 0.22, y - s * 0.12], [x + s * 0.1, y - s * 0.26]], s * 0.07, '#57506a', cell + 2, 1);
      } else if ('^>v<'.includes(c)) {
        const dir = '^>v<'.indexOf(c);
        const [dx, dy] = [[0, -1], [1, 0], [0, 1], [-1, 0]][dir];
        glow(ctx, x, y, s * 0.8, INK.lamp, 0.9);
        circle(ctx, x, y, s * 0.3, '#6b4024');
        circle(ctx, x, y, s * 0.2, '#ffd98a');
        circle(ctx, x, y, s * 0.1, '#fffbe8');
        poly(ctx, [[x + dx * s * 0.48, y + dy * s * 0.48], [x + dx * s * 0.26 - dy * s * 0.14, y + dy * s * 0.26 + dx * s * 0.14], [x + dx * s * 0.26 + dy * s * 0.14, y + dy * s * 0.26 - dx * s * 0.14]], '#fff1cf');
      } else if (c === '/' || c === '\\') {
        this.drawScreen(ctx, x, y, s, c, 'fixed');
      } else if (c === 'p' || c === 'q') {
        this.drawScreen(ctx, x, y, s, state.turned[cell], 'turn');
      } else if (c === 'm' || c === 'n') {
        this.drawScreen(ctx, x, y, s, c === 'm' ? '/' : '\\', 'half');
      } else if (c === 'r' || c === 'u') {
        const colour = c === 'r' ? '#ff5a48' : '#4aa4ff';
        // A torn square of dyed paper hung on a cord.
        brush(ctx, [[x, y - s * 0.48], [x, y - s * 0.3]], 2, '#cfc3a4', cell, 0);
        const torn: Point[] = [[-0.3, -0.32], [0.02, -0.29], [0.31, -0.33], [0.27, 0.02], [0.32, 0.3], [-0.02, 0.27], [-0.31, 0.32], [-0.27, -0.01]].map(([px, py]) => [x + px * s, y + py * s] as Point);
        poly(ctx, torn, alpha(colour, 0.55));
        brush(ctx, [...torn, torn[0]], 3.4, colour, cell + 1, 0.4);
        text(ctx, c === 'r' ? 'R' : 'B', x, y + (this.host.tall ? 10 : 7), { size: this.host.tall ? 30 : 20, align: 'center', weight: 800 });
      } else if ('LRUX'.includes(c)) {
        const hues = light.lit.get(cell);
        const on = c === 'R' ? !!hues?.has('red') : c === 'U' ? !!hues?.has('blue') : !!hues;
        if (c === 'X') {
          this.drawMoth(ctx, x, y, s, Boolean(hues), cell);
          if (hues) this.cross(ctx, x, y, s * 0.18);
        } else {
          if (on) glow(ctx, x, y, s * 0.95, c === 'R' ? '#ff5a48' : c === 'U' ? '#4aa4ff' : INK.lamp, 0.9);
          paperLantern(ctx, x, y - s * 0.05, s * 0.23, on);
          if (c !== 'L') {
            const colour = c === 'R' ? '#ff5a48' : '#4aa4ff';
            circle(ctx, x + s * 0.28, y + s * 0.24, s * 0.14, colour);
            const big = this.host.tall !== null;
            text(ctx, c === 'R' ? 'R' : 'B', x + s * 0.28, y + s * 0.24 + (big ? 10 : 7), { size: big ? 28 : 20, align: 'center', weight: 800 });
          }
        }
      }
      if (state.placed[cell]) this.drawScreen(ctx, x, y, s, state.placed[cell], 'spare');
    });
  }

  /** A moth roosting on a dark lantern: it must stay that way. */
  private drawMoth(ctx: Ctx, x: number, y: number, s: number, woken: boolean, seed: number): void {
    paperLantern(ctx, x, y + s * 0.04, s * 0.2, false);
    const wing = woken ? '#e0564a' : '#d9d0ee';
    const at = (dx: number, dy: number): Point => [x + dx * s, y + dy * s];
    for (const side of [-1, 1]) {
      poly(ctx, [at(0, -0.06), at(side * 0.42, -0.3), at(side * 0.36, -0.06), at(side * 0.22, 0.04)], wing);
      poly(ctx, [at(0, 0.02), at(side * 0.3, 0.1), at(side * 0.2, 0.28), at(side * 0.05, 0.18)], wing);
      circle(ctx, x + side * s * 0.27, y - s * 0.14, s * 0.045, '#2a2238');
      brush(ctx, [at(side * 0.02, -0.14), at(side * 0.12, -0.34), at(side * 0.2, -0.38)], 1.8, wing, seed + side, 0);
    }
    brush(ctx, [at(0, -0.16), at(0, 0.18)], s * 0.09, '#2a2238', seed, 0);
  }

  private drawWards(ctx: Ctx): void {
    const d = this.session.data;
    if (d.family !== 'wards') return;
    const g = this.grid;
    const s = g.size;
    this.floor(ctx, '#4a4458', 'rgba(14,10,22,0.55)');
    const at = this.session.state as number[];
    d.board.seals.forEach((cell, i) => {
      const [x, y] = this.centre(cell);
      const home = at[i] === cell;
      glow(ctx, x, y, s * 0.7, WARD_COLORS[i], home ? 0.9 : 0.35);
      blot(ctx, x, y, s * 0.37, s * 0.37, '#1a1624', cell, 0.05);
      wardMark(ctx, i, x, y, s * 0.2, WARD_COLORS[i]);
    });
    d.board.wall.forEach((wall, cell) => {
      const [x, y] = this.centre(cell);
      if (wall) {
        blot(ctx, x, y + 3, s * 0.46, s * 0.43, '#77708a', cell, 0.14);
        blot(ctx, x, y + 2, s * 0.42, s * 0.39, '#08060e', cell + 1, 0.14);
        brush(ctx, [[x - s * 0.24, y - s * 0.1], [x + s * 0.08, y - s * 0.26]], s * 0.08, '#5a5270', cell + 2, 1);
      } else if (d.board.pool[cell]) {
        blot(ctx, x, y, s * 0.42, s * 0.34, '#090712', cell, 0.3);
        blot(ctx, x - s * 0.1, y - s * 0.08, s * 0.14, s * 0.07, 'rgba(170,190,255,0.45)', cell + 1, 0.3);
        circle(ctx, x + s * 0.3, y + s * 0.24, s * 0.06, '#090712');
      }
    });
    at.forEach((cell, i) => {
      const [cx, cy] = this.drawn[i];
      const x = g.x + (cx + 0.5) * s;
      const y = g.y + (cy + 0.5) * s;
      const home = cell === d.board.seals[i];
      if (this.selected === i && this.solvedAt === null) glow(ctx, x, y, s * 0.95, INK.lampHot, 0.7);
      blot(ctx, x, y + s * 0.09, s * 0.4, s * 0.37, 'rgba(0,0,0,0.55)', i + 3, 0.06);
      blot(ctx, x, y - s * 0.02, s * 0.39, s * 0.37, home ? WARD_COLORS[i] : '#b4abc4', i + 4, 0.06);
      blot(ctx, x, y - s * 0.05, s * 0.32, s * 0.29, home ? '#2a2036' : '#1d1928', i + 5, 0.07);
      wardMark(ctx, i, x, y - s * 0.05, s * 0.16, WARD_COLORS[i]);
    });
    if (this.selected !== null && this.solvedAt === null) {
      for (const b of this.buttons()) {
        if (!b.id.startsWith('way:')) continue;
        const [dx, dy] = [[0, -1], [1, 0], [0, 1], [-1, 0]][Number(b.id.slice(4))];
        const x = b.x + b.w / 2;
        const y = b.y + b.h / 2;
        const z = this.host.tall ? 2.2 : 1;
        circle(ctx, x, y, 13 * z, this.isHot(b) ? INK.lamp : 'rgba(239,230,210,0.82)');
        poly(ctx, [[x + dx * 8 * z, y + dy * 8 * z], [x - dx * 4 * z - dy * 6 * z, y - dy * 4 * z + dx * 6 * z], [x - dx * 4 * z + dy * 6 * z, y - dy * 4 * z - dx * 6 * z]], INK.black);
      }
    }
  }
}
