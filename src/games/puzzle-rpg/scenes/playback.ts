// Turns a resolved turn into motion. The rules have already run; this keeps a
// picture of how things stood and walks it forward event by event.

import { HitStop, ParticlePool, Shake } from '@/games/shared/fx/juice';
import { getPlayerSettings } from '@/lib/playerSettings';
import type { Sounds, SfxName } from '../audio/sfx';
import type { BattleEvent, BattleState, Foe, Tile } from '../battle/types';
import { COLS, ROWS, cellAt } from '../battle/path';
import { ENEMIES } from '../content/enemies';
import { ELEMENT_INFO } from '../content/elements';
import { INK } from '../render/paint';
import { BOARD, cellCentre, foeSpots, heroSpot, type Grid, type Spot } from './layout';

export interface Shown {
  heroes: Array<{ hp: number; shield: number; charge: number }>;
  foes: Foe[];
  tiles: Array<Tile | null>;
}

export const snapshot = (s: BattleState): Shown => ({
  heroes: s.heroes.map(h => ({ hp: h.hp, shield: h.shield, charge: h.charge })),
  foes: s.foes.filter(f => f.hp > 0).map(f => ({ ...f })),
  tiles: s.tiles.map(t => ({ ...t })),
});

const LENGTH: Record<BattleEvent['t'], number> = {
  clear: 0.24, wake: 0.2, hit: 0.1, heal: 0.12, ward: 0.04, mark: 0.08,
  hold: 0.1, burn: 0.16, fall: 0.26, act: 0.3, hurt: 0.12, down: 0.2,
  rouse: 0.2, board: 0.16, gust: 0.22, summon: 0.2, phase: 1.6, end: 0.9, open: 0.12,
};

export interface Floater {
  x: number;
  y: number;
  value: string;
  color: string;
  size: number;
  life: number;
}

export interface Streak {
  from: Spot;
  to: Spot;
  color: string;
  age: number;
}

export class Effects {
  /**
   * Where this layout puts things. Stage positions are given on the 4:3 page
   * and pass through `place`; the board is wherever `grid` says it is.
   */
  place: (x: number, y: number) => Spot = (x, y) => ({ x, y });
  grid: Grid = BOARD;
  readonly particles = new ParticlePool(220);
  readonly shake = new Shake(9, 0.012);
  readonly freeze = new HitStop();
  floaters: Floater[] = [];
  streaks: Streak[] = [];
  flare: number[] = [0, 0, 0, 0];
  /** Seconds each hero still has left recoiling. */
  recoil: number[] = [0, 0, 0, 0];
  lunge = new Map<number, number>();
  struck = new Map<number, number>();
  fading: Array<{ foe: Foe; spot: Spot; age: number }> = [];
  banner: { text: string; life: number } | null = null;

  float(sx: number, sy: number, value: string, color: string, size = 18): void {
    const { x, y } = this.place(sx, sy);
    // Stack numbers that would land on each other.
    const near = this.floaters.filter(f => Math.abs(f.x - x) < 30 && f.life > 0.55).length;
    this.floaters.push({ x, y: y - near * 17, value, color, size, life: 0.95 });
    if (this.floaters.length > 24) this.floaters.shift();
  }

  /** Sparks from somewhere on the stage. */
  splash(x: number, y: number, color: string, count: number): void {
    const at = this.place(x, y);
    this.burst(at.x, at.y, color, count, 1);
  }

  /** Sparks from a square of the board. */
  splashCell(cell: number, color: string, count: number): void {
    const at = cellCentre(cell, this.grid);
    this.burst(at.x, at.y, color, count, this.grid.cell / BOARD.cell);
  }

  streak(from: Spot, to: Spot, color: string): void {
    this.streaks.push({ from: this.place(from.x, from.y), to: this.place(to.x, to.y), color, age: 0 });
  }

  /** Forget whatever is in flight: it was thrown on a page that has changed. */
  clear(): void {
    this.particles.clear();
    this.floaters = [];
    this.streaks = [];
  }

  private burst(x: number, y: number, color: string, count: number, k: number): void {
    if (getPlayerSettings().reducedMotion) count = Math.ceil(count / 3);
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = (40 + Math.random() * 170) * k;
      this.particles.spawn({
        x,
        y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v - 40 * k,
        gravity: 320 * k,
        drag: 2,
        life: 0.35 + Math.random() * 0.4,
        size: (1.5 + Math.random() * 3.5) * k,
        color,
      });
    }
  }

  update(dt: number): void {
    this.particles.update(dt);
    this.shake.update(dt);
    for (const f of this.floaters) {
      f.life -= dt;
      f.y -= dt * 26;
    }
    this.floaters = this.floaters.filter(f => f.life > 0);
    for (const s of this.streaks) s.age += dt;
    this.streaks = this.streaks.filter(s => s.age < 0.28);
    for (const f of this.fading) f.age += dt;
    this.fading = this.fading.filter(f => f.age < 0.7);
    this.flare = this.flare.map(v => Math.max(0, v - dt * 1.8));
    this.recoil = this.recoil.map(v => Math.max(0, v - dt));
    for (const map of [this.lunge, this.struck]) {
      for (const [k, v] of map) {
        if (v <= dt) map.delete(k);
        else map.set(k, v - dt);
      }
    }
    if (this.banner && (this.banner.life -= dt) <= 0) this.banner = null;
  }
}

const ACT_SOUND: Partial<Record<string, SfxName>> = {
  blot: 'drip', chain: 'bell', shroud: 'gloom', cinder: 'brush', gust: 'brush',
  guard: 'ward', veil: 'lift', mend: 'flute', summon: 'gloom', drain: 'gloom',
};

const ACT_WORD: Partial<Record<string, string>> = {
  blot: 'Ink!', chain: 'Chains', shroud: 'Night falls', cinder: 'Cinders',
  gust: 'Wind rises', guard: 'Guard', veil: 'Veil', mend: 'Mends',
  summon: 'Calls', drain: 'Drains',
};

export class Playback {
  private time = 0;
  private index = 0;
  private readonly starts: number[] = [];
  private readonly total: number;
  private taint: Tile['k'] = 'blot';
  speed = 1;
  /** Cells emptied by the stroke, for the fall that follows. */
  readonly cleared: number[] = [];

  constructor(
    private readonly events: BattleEvent[],
    readonly shown: Shown,
    private readonly state: BattleState,
    private readonly fx: Effects,
    private readonly sounds: Sounds
  ) {
    let t = 0;
    for (const e of events) {
      this.starts.push(t);
      t += LENGTH[e.t];
    }
    this.total = t + 0.15;
  }

  /** Returns true once everything has been shown. */
  update(dt: number): boolean {
    this.time += dt * this.speed;
    while (this.index < this.events.length && this.starts[this.index] <= this.time) {
      this.apply(this.events[this.index++]);
    }
    return this.time >= this.total;
  }

  private foeAt(uid: number): Spot {
    const i = this.shown.foes.findIndex(f => f.uid === uid);
    return foeSpots(this.shown.foes.map(f => f.id))[Math.max(0, i)] ?? { x: 590, y: 234 };
  }

  private apply(e: BattleEvent): void {
    const { fx, shown, state, sounds } = this;
    switch (e.t) {
      case 'clear': {
        for (const cell of e.cells) {
          const tile = shown.tiles[cell];
          if (!tile) continue;
          fx.splashCell(cell, ELEMENT_INFO[tile.e].color, 4);
          shown.tiles[cell] = null;
          this.cleared.push(cell);
        }
        for (const cell of e.washed) shown.tiles[cell] = { ...shown.tiles[cell]!, k: 'plain' };
        sounds.play('brush');
        break;
      }
      case 'wake': {
        fx.flare[e.hero] = 1;
        const h = state.heroes[e.hero];
        shown.heroes[e.hero].charge = Math.min(h.need, shown.heroes[e.hero].charge + e.runes);
        const at = heroSpot(e.hero);
        fx.float(at.x, at.y - 138, e.great ? 'Great!' : `${e.runes}`, ELEMENT_INFO[h.element].color, 24);
        sounds.step(e.runes + e.hero);
        break;
      }
      case 'hit': {
        const at = this.foeAt(e.foe);
        const from = heroSpot(e.hero);
        const color = ELEMENT_INFO[state.heroes[e.hero].element].color;
        fx.streak({ x: from.x + 34, y: from.y - 82 }, { x: at.x, y: at.y - 60 }, color);
        const foe = shown.foes.find(f => f.uid === e.foe);
        if (!foe) break;
        if (e.veiled) {
          foe.veil = Math.max(0, foe.veil - 1);
          fx.float(at.x, at.y - 84, 'veiled', INK.paper, 20);
          sounds.play('lift');
          break;
        }
        foe.hp = Math.max(0, foe.hp - e.dmg);
        fx.struck.set(e.foe, 0.2);
        fx.splash(at.x, at.y - 46, color, 8);
        fx.float(at.x + (Math.random() - 0.5) * 26, at.y - 84, `${e.dmg}`, e.glanced ? INK.paperDim : INK.paper, e.glanced ? 20 : e.dmg >= 60 ? 32 : 24);
        if (e.glanced && !fx.floaters.some(f => f.value === 'glances')) fx.float(at.x, at.y - 118, 'glances', INK.danger, 22);
        const heavy = e.dmg / foe.maxHp;
        fx.shake.add(Math.min(0.5, 0.1 + heavy));
        if (heavy > 0.3) fx.freeze.trigger(0.07);
        sounds.play('knock', 0.8, 0.9 + Math.random() * 0.3);
        break;
      }
      case 'burn': {
        const at = this.foeAt(e.foe);
        const foe = shown.foes.find(f => f.uid === e.foe);
        if (foe) foe.hp = Math.max(0, foe.hp - e.dmg);
        fx.float(at.x, at.y - 70, `${e.dmg}`, '#ff9a55', 22);
        fx.splash(at.x, at.y - 40, '#ff8a3c', 8);
        break;
      }
      case 'fall': {
        const at = this.foeAt(e.foe);
        const foe = shown.foes.find(f => f.uid === e.foe);
        if (foe) fx.fading.push({ foe: { ...foe }, spot: at, age: 0 });
        fx.splash(at.x, at.y - 40, '#1b1528', 26);
        fx.splash(at.x, at.y - 40, INK.lamp, 14);
        shown.foes = shown.foes.filter(f => f.uid !== e.foe);
        fx.freeze.trigger(0.1);
        sounds.play('lamp', 0.7);
        break;
      }
      case 'heal': {
        const h = shown.heroes[e.hero];
        h.hp += e.n;
        const at = heroSpot(e.hero);
        fx.float(at.x, at.y - 108, `+${e.n}`, INK.good, 22);
        fx.splash(at.x, at.y - 40, INK.good, 5);
        sounds.play('flute', 0.55);
        break;
      }
      case 'ward': {
        shown.heroes[e.hero].shield += e.n;
        sounds.play('ward', 0.35);
        break;
      }
      case 'open': {
        const at = this.foeAt(e.foe);
        const open = e.tone > 1;
        fx.float(at.x, at.y - 144, open ? 'Opening!' : 'Warded', open ? INK.lampHot : INK.danger, 24);
        break;
      }
      case 'mark': {
        const at = this.foeAt(e.foe);
        fx.float(at.x, at.y - 116, 'marked', ELEMENT_INFO.moon.color, 20);
        const foe = shown.foes.find(f => f.uid === e.foe);
        if (foe) foe.mark = 2;
        break;
      }
      case 'hold': {
        const at = this.foeAt(e.foe);
        fx.float(at.x, at.y - 116, 'held', ELEMENT_INFO.tide.color, 20);
        const foe = shown.foes.find(f => f.uid === e.foe);
        if (foe) foe.wait++;
        break;
      }
      case 'act': {
        const at = this.foeAt(e.foe);
        fx.lunge.set(e.foe, 0.32);
        if (e.kind === 'blot') this.taint = 'blot';
        if (e.kind === 'cinder') this.taint = 'cinder';
        if (e.kind === 'chain') this.taint = 'chain';
        if (e.kind === 'shroud') this.taint = 'dark';
        const word = ACT_WORD[e.kind];
        if (word) fx.float(at.x, at.y - 130, word, INK.danger, 22);
        const foe = shown.foes.find(f => f.uid === e.foe);
        const now = state.foes.find(f => f.uid === e.foe);
        if (foe && now) {
          foe.shield = now.shield;
          foe.veil = now.veil;
          if (e.kind === 'mend') for (const f of shown.foes) f.hp = state.foes.find(x => x.uid === f.uid)?.hp ?? f.hp;
        }
        const sound = ACT_SOUND[e.kind];
        if (sound) sounds.play(sound);
        break;
      }
      case 'hurt': {
        const h = shown.heroes[e.hero];
        h.shield = Math.max(0, h.shield - e.soaked);
        h.hp = Math.max(0, h.hp - e.dmg);
        const at = heroSpot(e.hero);
        if (e.dmg) {
          fx.recoil[e.hero] = 0.45;
          fx.float(at.x, at.y - 112, `-${e.dmg}`, INK.danger, 26);
          fx.splash(at.x, at.y - 44, '#c8362a', 7);
          fx.shake.add(0.25);
          sounds.play('hurt', 0.8);
        } else {
          fx.float(at.x, at.y - 112, 'blocked', '#e8dcc4', 20);
          sounds.play('wood');
        }
        break;
      }
      case 'down':
        sounds.play('gloom');
        break;
      case 'rouse':
        shown.heroes[e.hero].hp = state.heroes[e.hero].hp;
        fx.flare[e.hero] = 1;
        sounds.play('lamp');
        break;
      case 'board':
        for (const cell of e.cells) {
          const tile = shown.tiles[cell];
          if (tile) shown.tiles[cell] = { ...tile, k: this.taint, t: 3 };
        }
        break;
      case 'gust': {
        for (let x = 0; x < COLS; x++) fx.splashCell(cellAt(x, e.row), '#d8fff2', 3);
        sounds.play('brush', 1, 0.7);
        break;
      }
      case 'summon': {
        const foe = state.foes.find(f => f.uid === e.foe);
        if (foe) shown.foes.push({ ...foe });
        sounds.play('gloom', 0.7);
        break;
      }
      case 'phase': {
        const foe = state.foes.find(f => f.uid === e.foe);
        const called = foe?.id === 'keeper' && e.phase === 2;
        fx.banner = {
          text: called ? 'Ysolde calls the night to stand with her.' : (foe && ENEMIES[foe.id].turning?.banner) || '',
          life: 3,
        };
        sounds.play('bell');
        fx.shake.add(0.5);
        break;
      }
      case 'end':
        sounds.play(e.result === 'win' ? 'bell' : 'gloom');
        break;
    }
  }

  /** How far above its resting place each cell starts, in rows. */
  drops(): number[] {
    const out = new Array<number>(COLS * ROWS).fill(0);
    const gone = new Set(this.cleared);
    for (let x = 0; x < COLS; x++) {
      const kept: number[] = [];
      for (let y = ROWS - 1; y >= 0; y--) if (!gone.has(cellAt(x, y))) kept.push(y);
      const fresh = ROWS - kept.length;
      for (let j = 0; j < ROWS; j++) {
        const row = ROWS - 1 - j;
        out[cellAt(x, row)] = j < kept.length ? row - kept[j] : fresh;
      }
    }
    return out;
  }
}
