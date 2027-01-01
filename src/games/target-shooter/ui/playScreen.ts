// A show on the range: turns the player's hands into rifle input, turns what
// happens into sound, sparks and words, and draws the booth around it.

import { dimScenery, mark, screenFlash } from '@/games/shared/fx/comfort';
import { HitStop, Shake } from '@/games/shared/fx/juice';
import type { Tune } from '../audio/band';
import { comboPay, idleInput, type FrameInput } from '../core/drill';
import { DailyShow, EndlessShow, type Show } from '../core/show';
import type { DrillEvent, LoseReason, Vec } from '../core/types';
import { drawRibbons } from '../render/booth';
import { Crowd } from '../render/crowd';
import {
  drawFlash,
  drawReload,
  drawRifle,
  drawSights,
  muzzleAt,
} from '../render/gun';
import {
  drawAmmo,
  drawBreath,
  drawHint,
  drawTopHud,
  drawTouchButtons,
  drawWind,
  type HudView,
} from '../render/hud';
import { drawTallGear, drawTallPlaques } from '../render/hudTall';
import {
  BRASS_HI,
  CREAM,
  DECOY_RED,
  GOOD,
  INK,
  text,
  board,
  formatScore,
  rrect,
  bar,
  BRASS_STOPS,
  type Ctx,
} from '../render/kit';
import {
  counterY,
  stageFor,
  thumbButtons,
  toBooth,
  type Stage,
} from '../render/layout';
import { MACHINES } from '../render/machines';
import { MachineShow } from '../render/machines/wreck';
import { call, drawCall, type Call } from '../render/moments';
import { drawRange } from '../render/range';
import { warmSprites } from '../render/sprites';
import { drawTallBack, marquee } from '../render/tall';
import {
  BACK_KEYS,
  BREATH_KEYS,
  FIRE_KEYS,
  RELOAD_KEYS,
  type Finger,
  type Frame,
} from './controls';
import type { Host, Screen, ShowRequest } from './host';
import { drawFront, drawSky, type Scene } from './scenery';
import { medalScores } from '../state/progress';

/** How far above the finger the sights float in offset aiming. */
export const TOUCH_LIFT = 110;
/** A press this close before the rifle is ready is remembered. */
const BUFFER = 0.1;
/** Pause on the last frame before the card comes up. */
const LINGER = 1.3;
/** Longer when a contraption is coming down. */
const COLLAPSE = 2.8;
/** Advice is said once and then gets out of the way. */
const HINT_LASTS = 4.5;
const CONFETTI = ['#f0b429', '#c2495a', '#4fa3a0', '#f6e7c8', '#8a6cc0'];

type Role = 'aim' | 'reload' | 'breath' | 'tap';

/** Chains worth stopping to call out. */
const milestone = (combo: number): boolean =>
  combo > 0 && (combo === 5 || combo % 10 === 0 || combo === 15);

interface Held {
  role: Role;
  x: number;
  y: number;
  moved: number;
}

const near = (x: number, y: number, b: { x: number; y: number; r: number }) =>
  Math.hypot(x - b.x, y - b.y) <= b.r + 14;

const LOSE_WORDS: Record<LoseReason, string> = {
  time: 'Out of time',
  shells: 'Out of shells',
  strikes: 'Three decoys',
};

export class PlayScreen implements Screen {
  readonly name = 'play' as const;
  private readonly shake = new Shake(9, 0.012, 2.4);
  private readonly stop = new HitStop();
  private readonly lamps = new Map<string, number>();
  private readonly crowd = new Crowd();
  private machine: MachineShow | null = null;
  private missed = 0;
  private readonly held = new Map<number, Held>();
  private recoil = 0;
  private flash = 0;
  private turn = 0;
  private excite = 0;
  private hurt = 0;
  private banner: Call | null = null;
  private goalPulse = 0;
  private chainPulse = 0;
  private lastProgress = 0;
  private readonly hintAge = new Map<string, number>();
  private note: { text: string; left: number } | null = null;
  private leaving = 0;
  private linger = LINGER;
  private sent = false;
  private buffered = 0;
  private quiet = false;
  private lastSecond = 99;
  private steadied = false;
  private touchPoint: Vec | null = null;
  private reloadHeld = false;
  private breathHeld = false;
  private shownRun: unknown = null;
  private readonly firstTime: boolean;

  constructor(
    private readonly host: Host,
    readonly show: Show,
    private readonly request: ShowRequest
  ) {
    host.effects.clear();
    this.firstTime =
      request.mode === 'drill' && !host.save.drills[request.def.id]?.plays;
    this.arrive();
  }

  /** A new drill within the show: clear the floor and paint its targets. */
  private arrive(): void {
    const run = this.show.run;
    this.shownRun = run;
    this.lamps.clear();
    this.host.effects.clear();
    const machine = MACHINES[run.def.id];
    this.machine = machine ? new MachineShow(machine, run) : null;
    if (machine) this.linger = COLLAPSE;
    const kinds = new Set(run.targets.map(t => t.kind));
    for (const phase of run.def.phases) {
      for (const stream of phase.streams) {
        if ('kinds' in stream) stream.kinds.forEach(k => kinds.add(k));
        else if ('items' in stream)
          stream.items.forEach(i => kinds.add(i.kind));
        else kinds.add('star');
      }
    }
    warmSprites(kinds);
  }

  // -------------------------------------------------------------- input --

  private read(frame: Frame): FrameInput {
    const kind = this.host.kind;
    const input = idleInput(kind);
    this.reloadHeld = false;
    this.breathHeld = false;
    if (kind === 'mouse') {
      input.point = toBooth(this.stage, frame.mouse.x, frame.mouse.y);
      if (frame.leftPressed) input.fire = true;
      if (frame.rightPressed) input.reload = true;
    }
    this.readFingers(frame.fingers, input);
    input.move = frame.move;
    if (FIRE_KEYS.some(k => frame.pressed.has(k))) input.fire = true;
    if (RELOAD_KEYS.some(k => frame.pressed.has(k))) input.reload = true;
    if (BREATH_KEYS.some(k => frame.down.has(k))) input.breath = true;
    return input;
  }

  private readFingers(fingers: readonly Finger[], input: FrameInput): void {
    const drag = this.host.save.touchAim === 'drag';
    const stage = this.stage;
    const buttons = thumbButtons(stage);
    const live = new Set<number>();
    for (const f of fingers) {
      live.add(f.id);
      let held = this.held.get(f.id);
      const fresh = !held;
      if (!held) {
        const role: Role = near(f.startX, f.startY, buttons.load)
          ? 'reload'
          : near(f.startX, f.startY, buttons.hold)
            ? 'breath'
            : [...this.held.values()].some(h => h.role === 'aim')
              ? 'tap'
              : 'aim';
        held = { role, x: f.startX, y: f.startY, moved: 0 };
        this.held.set(f.id, held);
      }
      const dx = f.x - held.x;
      const dy = f.y - held.y;
      held.x = f.x;
      held.y = f.y;
      held.moved += Math.hypot(dx, dy);

      if (held.role === 'reload') {
        if (fresh) input.reload = true;
        this.reloadHeld = !f.ended;
      } else if (held.role === 'breath') {
        if (!f.ended) input.breath = this.breathHeld = true;
      } else if (held.role === 'tap') {
        if (fresh) input.fire = true;
      } else if (drag) {
        const from = input.point ?? this.show.run.aim;
        input.point = {
          x: from.x + (dx * 1.3) / stage.s,
          y: from.y + (dy * 1.3) / stage.s,
        };
        if (f.ended && f.held < 0.3 && held.moved < 18) input.fire = true;
      } else {
        const at = toBooth(stage, f.x, f.y);
        this.touchPoint = f.ended ? null : at;
        input.point = { x: at.x, y: at.y - TOUCH_LIFT };
        if (f.ended) input.fire = true;
      }
      if (f.ended) this.held.delete(f.id);
    }
    for (const id of this.held.keys()) {
      if (!live.has(id)) this.held.delete(id);
    }
    if (!fingers.length) this.touchPoint = null;
  }

  // ------------------------------------------------------------- update --

  update(dt: number, frame: Frame): void {
    const { host, show } = this;
    this.tick(dt);

    if (BACK_KEYS.some(k => frame.pressed.has(k)) && !show.over) {
      if (this.leaving > 0) {
        host.abandon(this.request);
        return;
      }
      this.leaving = 2;
      host.audio.play('menu');
    }

    if (show.over) {
      this.linger -= dt;
      if (this.linger <= 0 && !this.sent) {
        this.sent = true;
        host.finish(show, this.request);
      }
      return;
    }

    const input = this.read(frame);
    const rifle = show.run.rifle;
    // Remember a press that came a moment before the action finished.
    if (input.fire && !rifle.reload && rifle.cooldown > 0) {
      if (rifle.cooldown <= BUFFER + 0.02) this.buffered = BUFFER + 0.05;
      input.fire = false;
    }
    if (this.buffered > 0) {
      this.buffered -= dt;
      if (rifle.canFire) {
        input.fire = true;
        this.buffered = 0;
      }
    }
    if (input.breath && rifle.breath < 0.8) this.steadied = true;

    const step = this.stop.filter(dt);
    const events = show.step(step, input);
    // Several targets falling at once show one total, not a pile of numbers.
    const hits = events.filter(e => e.type === 'hit');
    this.quiet = hits.length > 2;
    for (const event of events) this.react(event);
    if (this.quiet) {
      let total = 0;
      let x = 0;
      let y = 0;
      for (const hit of hits) {
        if (hit.type !== 'hit') continue;
        total += hit.points;
        x += hit.x / hits.length;
        y += hit.y / hits.length;
      }
      host.effects.float(
        x,
        y - 40,
        `${hits.length} DOWN +${total}`,
        '#ffd35c',
        30
      );
    }
    if (show.run !== this.shownRun) this.arrive();

    const clock = this.clock;
    const second = Math.ceil(clock);
    if (second <= 5 && second < this.lastSecond && !show.over && second > 0) {
      host.audio.play('tick');
    }
    this.lastSecond = second;
  }

  tune(): Tune {
    if (this.machine) {
      const { ruin } = this.machine.state(false);
      return { name: 'contraption', ruin, level: 0.85 };
    }
    return { name: 'fair', ruin: 0, level: this.show.over ? 0.3 : 0.6 };
  }

  private tick(dt: number): void {
    this.crowd.update(dt);
    if (this.machine?.update(dt, this.host.effects)) {
      this.host.audio.play('clatter');
      this.shake.add(0.12);
    }
    this.recoil = Math.max(0, this.recoil - dt * 6);
    this.flash = Math.max(0, this.flash - dt * 13);
    this.hurt = Math.max(0, this.hurt - dt * 1.6);
    const combo = Math.min(1, this.show.run.combo / 16);
    this.excite = Math.max(combo, this.excite - dt * 0.6);
    this.leaving = Math.max(0, this.leaving - dt);
    this.goalPulse = Math.max(0, this.goalPulse - dt * 4);
    this.chainPulse = Math.max(0, this.chainPulse - dt * 2.5);
    const progress = this.show.run.progress;
    if (progress > this.lastProgress) this.goalPulse = 1;
    this.lastProgress = progress;
    const advice = this.advice();
    if (advice) {
      this.hintAge.set(advice, (this.hintAge.get(advice) ?? 0) + dt);
    }
    this.host.effects.boost = this.stage.tall ? 1.25 : 1;
    this.shake.update(dt);
    this.host.effects.update(dt);
    if (this.host.effects.takeLandings()) {
      this.host.audio.play('casing', { volume: 0.7 });
    }
    for (const [key, left] of this.lamps) {
      if (left <= dt) this.lamps.delete(key);
      else this.lamps.set(key, left - dt);
    }
    if (this.banner && (this.banner.left -= dt) <= 0) this.banner = null;
    if (this.note && (this.note.left -= dt) <= 0) this.note = null;
  }

  private get stage(): Stage {
    return stageFor(this.host.height);
  }

  private say(
    value: string,
    seconds = 1.5,
    color = CREAM,
    kicker?: string,
    grand = false
  ): void {
    this.banner = call(value, seconds, color, kicker, grand);
  }

  private react(e: DrillEvent): void {
    const { effects, audio } = this.host;
    const run = this.show.run;
    const load = run.rifle.load;
    const pan = (x: number) => ({ pan: (x - 400) / 520 });
    switch (e.type) {
      case 'fire': {
        audio.report(load.id);
        audio.play('lever', { volume: 0.6, when: this.later(0.09) });
        this.recoil = 1;
        this.flash = 1;
        this.turn += 1.3;
        this.shake.add(load.kick / 110);
        const muzzle = muzzleAt(load.id, run.aim);
        effects.smoke(muzzle.x, muzzle.y - 8, 5, 8);
        effects.casing(414 + (run.aim.x - 400) * 0.12, 556);
        effects.streak(muzzle, { x: e.x, y: e.y }, false);
        break;
      }
      case 'hit': {
        const { target, x, y } = e;
        audio.struck(target.kind, x, e.combo, e.destroyed);
        this.missed = 0;
        this.crowd.watch(x);
        if (e.precision === 'bull') this.crowd.react('clap', 0.55);
        if (target.key) this.machine?.struck();
        if (e.destroyed && target.gone) {
          this.machine?.lost(target, x, y);
          if (target.key) this.crowd.react('cheer', 0.45);
        }
        const bull = e.precision === 'bull';
        if (e.destroyed && target.gone) {
          effects.wreck(target, x, y, 400);
          this.shake.add(target.key ? 0.3 : 0.1);
          if (target.key) this.stop.trigger(0.07);
          // A part of the machine going is the bigger news of the two.
          if (target.key && this.machine) {
            effects.ring(x, y, target.r * 1.5, '#ff9a5c', true);
            effects.burst('chip', x, y, 14, '#c9973d', 320, 7);
          }
        } else {
          effects.burst('spark', x, y, 12, BRASS_HI, 280, 3);
          this.shake.add(0.07);
        }
        if (bull || e.bank) effects.ring(x, y, target.r, '#ffd35c', true);
        if (!this.quiet && e.points > 0)
          effects.float(
            x,
            y - target.r - 12,
            `${e.bank ? 'BANK ' : bull ? 'BULL ' : ''}+${e.points}`,
            e.bank || bull ? '#ffd35c' : CREAM,
            bull || e.bank ? 29 : 22
          );
        this.excite = Math.min(1, this.excite + 0.12);
        if (milestone(e.combo)) {
          this.say(
            `${e.combo} in a row!`,
            1.2,
            '#ffd35c',
            `pays x${comboPay(e.combo).toFixed(2)}`,
            e.combo % 10 === 0
          );
          this.chainPulse = 1;
        }
        if (e.combo > 0 && e.combo % 10 === 0) {
          audio.play('cheer', { volume: 0.55 });
          this.excite = 1;
          this.crowd.react('cheer', 1, 'Bravo!');
        }
        break;
      }
      case 'decoy':
        audio.play('decoy', pan(e.x));
        audio.struck(e.target.kind, e.x, 0, true);
        effects.wreck(e.target, e.x, e.y, 400);
        effects.burst('chip', e.x, e.y, 18, DECOY_RED, 300, 6);
        effects.ring(e.x, e.y, e.target.r * 1.4, DECOY_RED);
        effects.float(e.x, e.y - 30, `DECOY ${e.points}`, '#ff8a90', 32);
        this.shake.add(0.45);
        this.hurt = 0.55;
        this.crowd.watch(e.x);
        this.crowd.react('gasp', 1, 'Oh no!');
        break;
      case 'miss':
        this.crowd.watch(e.x);
        if ((this.missed += 1) === 3) this.crowd.react('sigh', 0.8);
        audio.play('miss', pan(e.x));
        effects.mark(e.x, e.y);
        break;
      case 'block':
        audio.play('ricochet', { ...pan(e.x), rate: 1.5, volume: 0.4 });
        effects.burst('spark', e.x, e.y, 9, BRASS_HI, 220, 3);
        break;
      case 'ricochet':
        audio.play('ricochet', pan(e.from.x));
        effects.streak(e.from, e.to, true);
        break;
      case 'drop':
        audio.play('crank', { rate: 1.5 });
        effects.float(e.x, e.y + 24, 'CUT!', '#ffd35c', 28);
        this.shake.add(0.3);
        this.crowd.react('cheer', 0.8);
        break;
      case 'wrong':
        audio.play('deny');
        effects.float(e.x, e.y - 36, 'WRONG BELL', '#ff8a90', 22);
        break;
      case 'dry':
        audio.play('dry');
        this.note = { text: 'Out of rounds: reload', left: 1 };
        break;
      case 'reload-start':
        audio.play('lever', { rate: 0.8 });
        break;
      case 'reload-done':
        if (e.quality === 'plain') audio.play('loaded');
        else {
          audio.play('clean', { rate: e.quality === 'dead' ? 1.18 : 1 });
          effects.float(
            400,
            428,
            e.quality === 'dead' ? 'DEAD CENTRE +1 SHELL' : 'CLEAN LOAD +10%',
            e.quality === 'dead' ? '#ffd35c' : GOOD,
            24
          );
        }
        break;
      case 'jam': {
        audio.play('jam');
        // Above the sights and the gauge, where the player is looking.
        const at = this.show.run.reticle;
        // With the gauge over the sights the word goes over that, unless the
        // plaques are in the way.
        const above = this.host.kind === 'touch' || at.y > 400;
        const y = !above ? at.y - 52 : at.y > 220 ? at.y - 96 : at.y + 56;
        effects.float(
          Math.max(80, Math.min(720, at.x)),
          Math.max(110, Math.min(420, y)),
          'JAM',
          '#ff8a90',
          26
        );
        this.shake.add(0.2);
        break;
      }
      case 'gasp':
        audio.play('gasp');
        break;
      case 'pop':
        audio.play('pop', { ...pan(e.x), volume: 0.6 });
        break;
      case 'launch':
        audio.play('launch', pan(e.x));
        break;
      case 'tell':
        audio.play('tell', { ...pan(e.x), volume: 0.6 });
        this.lamps.set(`${e.x},${e.y}`, 0.35);
        break;
      case 'star':
        audio.play('star', pan(e.x));
        break;
      case 'phase':
        audio.play('crank');
        this.say(
          e.banner,
          1.8,
          CREAM,
          this.machine
            ? e.index === 0
              ? `BOSS: ${run.def.name}`
              : `PHASE ${e.index + 1} of ${run.def.phases.length}`
            : undefined,
          Boolean(this.machine) && e.index > 0
        );
        if (e.index > 0) {
          audio.play('steam');
          this.crowd.react('cheer', 0.8);
        }
        break;
      case 'wave':
        audio.play('crank');
        if (this.show instanceof EndlessShow) {
          this.say(`Wave ${e.wave}: ${this.show.waveName}`, 1.6);
        }
        break;
      case 'bonus-time':
        audio.play('clean');
        effects.float(640, 100, `+${e.seconds}s`, GOOD, 28);
        break;
      case 'win':
        audio.play('cheer');
        this.say(
          'Cleared!',
          this.machine ? 2.6 : 2,
          '#ffd35c',
          this.machine ? `${run.def.name} is down` : `${run.hits} hits`,
          true
        );
        this.excite = 1;
        this.crowd.react('cheer', 1, 'Hurrah!');
        for (let i = 0; i < CONFETTI.length; i++) {
          effects.burst('chip', 160 + i * 120, 110, 14, CONFETTI[i], 260, 6);
        }
        if (this.machine) {
          audio.play('steam');
          this.shake.add(0.9);
        }
        break;
      case 'lose':
        audio.play('deny');
        audio.play('jam', { rate: 0.7 });
        this.crowd.react('sigh', 1);
        this.say(
          this.show instanceof EndlessShow
            ? 'Lights out'
            : LOSE_WORDS[e.reason],
          2,
          '#ff8a90',
          `${formatScore(this.show.score)} this round`
        );
        break;
      case 'wind':
        break;
    }
  }

  private later(seconds: number): number | undefined {
    const now = this.host.audioNow();
    return now === undefined ? undefined : now + seconds;
  }

  // -------------------------------------------------------------- drawing --

  private get clock(): number {
    return this.show instanceof EndlessShow
      ? this.show.clock
      : this.show.run.timeLeft;
  }

  private hud(): HudView {
    const { show } = this;
    const run = show.run;
    const endless = show instanceof EndlessShow ? show : null;
    const daily = show instanceof DailyShow ? show : null;
    const what = run.def.boss ? 'PARTS' : run.def.banksOnly ? 'BANKS' : 'HITS';
    return {
      run,
      over: this.host.over,
      score: show.score,
      banked: this.host.banked,
      goal: `${run.progress}/${run.goal}`,
      goalLabel: endless
        ? `WAVE ${endless.wave}`
        : daily
          ? `DRILL ${daily.index + 1}/3 ${what}`
          : what,
      progress: run.goal ? run.progress / run.goal : 0,
      clock: this.clock,
      // Time left to beat par; it leaves the plaque once that has gone.
      par: endless ? 0 : Math.max(0, run.def.par * run.timeFactor - run.clock),
      time: this.host.time,
      touch: this.host.kind === 'touch',
      goalPulse: screenFlash(this.goalPulse),
      chainPulse: screenFlash(this.chainPulse),
      showStrikes:
        !endless &&
        run.def.phases.some(p =>
          p.streams.some(s =>
            'items' in s
              ? s.items.some(i => i.decoy)
              : 'decoys' in s && Boolean(s.decoys)
          )
        ),
    };
  }

  /** One short line, only while it is news to this player. */
  private hint(): string | null {
    const touch = this.host.kind === 'touch';
    if (this.leaving > 0) {
      return touch
        ? 'Tap back again to leave this drill'
        : 'Press again to leave this drill';
    }
    if (this.note) return this.note.text;
    const advice = this.advice();
    return advice && (this.hintAge.get(advice) ?? 0) < HINT_LASTS
      ? advice
      : null;
  }

  /** What there is to tell, whether or not it has already been told. */
  private advice(): string | null {
    if (this.show.over) return null;
    const { host } = this;
    const run = this.show.run;
    const rifle = run.rifle;
    const touch = host.kind === 'touch';
    const keys = host.kind === 'keys';
    const newcomer = host.save.life.drills === 0;
    const reload = rifle.reload;
    if (reload && !reload.tried && host.save.life.reloads < 3) {
      return touch
        ? 'Tap RELOAD again while the needle is on the brass'
        : keys
          ? 'Press R again while the needle is on the brass'
          : 'Press R or right-click again on the brass';
    }
    // What is different about this drill, the first time it is played.
    if (this.firstTime && run.time < 6 && run.def.tip) return run.def.tip;
    if (!newcomer) return null;
    if (run.hits < 3) {
      if (touch) {
        return host.save.touchAim === 'drag'
          ? 'Drag to aim. Tap to fire.'
          : 'Drag to aim. Lift your finger to fire.';
      }
      if (keys) return 'Arrows aim. Space fires.';
      return run.def.id === 'warm-up'
        ? 'Aim at the tin and click'
        : 'Aim at a target and click';
    }
    if (rifle.inMag <= 2 && !reload) {
      return touch ? 'Tap RELOAD to reload' : 'R or right-click reloads';
    }
    if (run.hits >= 9 && !this.steadied) {
      return touch ? 'Hold STEADY to steady your aim' : 'Hold Shift to steady';
    }
    return null;
  }

  render(ctx: Ctx): void {
    const { host, show } = this;
    const run = show.run;
    const { still } = host;
    const stage = this.stage;
    const scene: Scene = {
      booth: run.def.booth,
      time: host.time,
      still,
      excite: this.excite,
      crowd: this.crowd,
      wind: run.wind,
      tall: stage.tall,
    };
    const id = run.rifle.load.id;
    const reload = run.rifle.reload;
    const loading = reload
      ? Math.sin(Math.PI * Math.min(1, reload.t / reload.duration))
      : 0;
    const hint = host.over ? null : this.hint();

    if (stage.tall) drawTallBack(ctx, run.def.booth, stage);
    ctx.save();
    if (!still) this.shake.apply(ctx, 400, stage.tall ? stage.oy + 272 : 300);
    ctx.translate(stage.ox, stage.oy);
    ctx.scale(stage.s, stage.s);
    drawSky(ctx, scene);
    // The booth drops back behind the targets.
    dimScenery(ctx, 0, 0, 800, 600, 0.4);
    host.effects.drawMarks(ctx);
    drawRange(ctx, {
      run,
      time: host.time,
      highContrast: host.contrast,
      still,
      lamps: this.lamps,
      machine: this.machine,
    });
    host.effects.drawWrecks(ctx);
    this.machine?.drawDebris(ctx);
    this.crowd.drawShout(ctx);
    // On a desktop the hint takes the name plate's place while it is up.
    drawFront(ctx, scene, stage.tall || !hint);
    drawRibbons(ctx, run.wind, host.time, still);
    drawRifle(ctx, id, run.aim, this.recoil, loading, stage.tall);
    drawFlash(ctx, id, run.aim, this.flash, this.turn);
    host.effects.draw(ctx);
    mark(ctx, 'player', run.aim.x, run.aim.y, 15);
    ctx.restore();

    if (this.hurt > 0) {
      ctx.strokeStyle = DECOY_RED;
      ctx.globalAlpha = screenFlash(this.hurt);
      ctx.lineWidth = 26;
      ctx.strokeRect(0, 0, 800, stage.height);
      ctx.globalAlpha = 1;
    }

    const hud = this.hud();
    if (stage.tall) {
      this.drawSign(ctx, stage);
      drawTallPlaques(ctx, hud);
      drawTallGear(ctx, hud, stage);
    } else {
      drawTopHud(ctx, hud);
      drawAmmo(ctx, hud);
      drawBreath(ctx, hud);
      if (run.def.wind || Math.abs(run.wind) >= 0.25) {
        drawWind(ctx, run.wind, hud.touch);
      }
    }
    if (hud.touch && !hud.over) {
      drawTouchButtons(
        ctx,
        hud,
        this.reloadHeld,
        this.breathHeld,
        thumbButtons(stage)
      );
    }

    if (!show.over && !host.over) {
      ctx.save();
      ctx.translate(stage.ox, stage.oy);
      ctx.scale(stage.s, stage.s);
      const at = run.reticle;
      if (hud.touch && this.touchPoint) {
        ctx.strokeStyle = 'rgba(255, 231, 163, 0.55)';
        ctx.lineWidth = 2;
        ctx.setLineDash([4, 7]);
        ctx.beginPath();
        ctx.moveTo(this.touchPoint.x, this.touchPoint.y - 30);
        ctx.lineTo(at.x, at.y + 28);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      drawSights(ctx, {
        at,
        rifle: run.rifle,
        time: host.time,
        bloom: this.recoil,
        still,
      });
      drawReload(ctx, at, run.rifle, hud.touch);
      ctx.restore();
    }

    if (show instanceof DailyShow && show.between > 0) {
      ctx.save();
      ctx.translate(stage.ox, stage.oy);
      ctx.scale(stage.s, stage.s);
      this.drawNext(ctx, show);
      ctx.restore();
    }

    if (this.banner) {
      // Upright, there is sky for it; in the booth it sits under the awning.
      const y = stage.tall
        ? Math.max(268, Math.round((204 + stage.oy + 60) / 2))
        : this.banner.kicker
          ? 138
          : 124;
      drawCall(ctx, this.banner, y, stage.tall, host.time);
    }
    if (hint) {
      drawHint(
        ctx,
        hint,
        1,
        stage.tall ? counterY(stage) + 30 : 448,
        stage.tall
      );
    }
  }

  /**
   * The sky between the plaques and the awning: the drill's name in lights and
   * what the medals ask. Only where there is room for it.
   */
  private drawSign(ctx: Ctx, stage: Stage): void {
    const room = stage.oy - 214;
    if (room < 150 || this.banner) return;
    const { host, show, request } = this;
    const run = show.run;
    const y = 222 + Math.max(0, room - 236) / 2;
    const title = show instanceof EndlessShow ? 'Midnight Run' : run.def.name;
    marquee(ctx, title, y, 118, {
      time: host.time,
      still: host.still,
      excite: this.excite,
      size: 44,
    });
    if (room < 216) return;
    const at = y + 138;
    if (request.mode !== 'drill') {
      const line =
        show instanceof EndlessShow
          ? `Wave ${show.wave}: ${show.waveName}`
          : show instanceof DailyShow
            ? `Daily Gauntlet, drill ${show.index + 1} of 3`
            : '';
      text(ctx, line, 400, at + 26, { size: 30, outline: true, maxWidth: 740 });
      return;
    }
    // How this round stands against the next medal up.
    const [silver, gold] = medalScores(run.def.id, host.kind);
    const goal = show.score < silver ? silver : gold;
    const name = show.score < silver ? 'Silver' : 'Gold';
    const part = Math.min(1, show.score / goal);
    ctx.fillStyle = INK;
    rrect(ctx, 90, at, 620, 22, 10);
    ctx.fill();
    if (part > 0.01) {
      bar(ctx, 94, at + 4, Math.max(14, 612 * part), 14, BRASS_STOPS, 6);
    }
    text(
      ctx,
      show.score >= gold
        ? `Past the gold mark, ${formatScore(gold)}`
        : `${name} at ${formatScore(goal)}`,
      400,
      at + 50,
      { size: 30, outline: true, color: BRASS_HI, maxWidth: 740 }
    );
  }

  private drawNext(ctx: Ctx, show: DailyShow): void {
    const next = show.plan.drills[show.index + 1];
    if (!next) return;
    board(ctx, 190, 208, 420, 120, { fill: INK });
    text(ctx, `Next up, ${show.index + 2} of 3`, 400, 244, {
      size: 22,
      color: BRASS_HI,
    });
    text(ctx, next.name, 400, 288, { size: 34, display: true });
  }
}
